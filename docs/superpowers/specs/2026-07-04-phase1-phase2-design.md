# Phase 1-2 功能设计规格

> 日期: 2026-07-04
> 状态: Draft
> 范围: RunningSum 性能优化、文本条件替换、左侧面板搜索一致性、模板导入 UI

## 概述

本规格文档描述四个独立功能的详细设计。这些功能从原 Phase 1/Phase 2 计划中筛选而来，排除了已完成项（RunningSum 基础实现、图表快照管线）和无需要项（Panel 容器、图表质量排查）。

### 功能清单

| # | 功能 | 包 | 目标 |
|---|------|-----|------|
| 1 | RunningSum 性能优化 | core | O(n²) → O(n)，前缀和缓存 |
| 2 | 文本条件替换 | core + designer | 扩展条件格式模型支持文本内容替换 |
| 3 | 左侧面板搜索一致性 | designer | 提取 `usePanelSearch` hook 统一搜索基础设施 |
| 4 | 模板导入 UI | designer | 工具栏"打开"按钮，JSON 文件加载 |

---

## 功能 1：RunningSum 性能优化

### 问题

当前 `AggregateRuntime` 是无状态的。每次 `evaluateFunction('RUNNINGSUM', ...)` 调用时，从 `rowsByBand` 切片 `[0..rowIndex]` 并重新计算 SUM。对于 n 行数据，总计算量为 O(n²)。

### 方案：前缀和缓存

在 `AggregateRuntime` 内部引入前缀和缓存。首次调用某 `(bandName, expression)` 组合时 O(n) 构建前缀和数组，后续行 O(1) 查询。

### 数据结构

```typescript
// aggregate-runtime.ts 新增
interface PrefixCacheEntry {
  prefixSums: number[];  // prefixSums[i] = SUM(expr(rows[0]), ..., expr(rows[i]))
}

class AggregateRuntime {
  // 新增：lazily built per (bandName, expression)
  private prefixCache = new Map<string, PrefixCacheEntry>();
}
```

### 执行流程

```
RUNNINGSUM({source.Salary}) 在第 i 行被调用
  → cacheKey = `${bandName}::${expression}`
  → 检查 prefixCache[cacheKey]
    → 未命中：遍历 rowsByBand[source]，逐行计算表达式值，构建 prefixSums 数组 → O(n)
    → 命中：直接返回 prefixSums[i] → O(1)
```

### 性能对比

| 数据行数 | 当前 O(n²) | 优化后 O(n) | 提升 |
|---------|-----------|------------|------|
| 100 | ~5,000 次运算 | ~200 次 | 25x |
| 1,000 | ~500,000 次 | ~2,000 次 | 250x |
| 10,000 | ~50,000,000 次 | ~20,000 次 | 2,500x |

### 改动范围

| 文件 | 改动 |
|------|------|
| `packages/core/src/aggregate-engine/aggregate-runtime.ts` | 新增 `prefixCache` 字段和 `buildPrefixSums` 私有方法；修改 `evaluateFunction` 中 RUNNINGSUM 分支 |
| `packages/core/src/__tests__/` | 新增/更新 RunningSum 测试用例，含大数据量性能断言 |

### 边界情况

- **分组场景**：分组时 `rowsByBand` 只包含当前组的行，前缀和自然限定在组内，无需额外处理
- **表达式变化**：不同行可能引用不同字段，cache key 包含完整表达式字符串
- **负数/零值**：前缀和天然支持
- **空数据源**：返回 0，与当前行为一致
- **外部接口不变**：`AggregateRuntimeOptions` 和 `evaluateFunction` 签名不变

### 测试策略

1. 功能正确性：RUNNINGSUM 在不同行数（0、1、10、100）下的结果与优化前一致
2. 分组场景：RUNNINGSUM 在分组数据中按组独立累计
3. 性能断言：1000 行数据的 RUNNINGSUM 总调用耗时 < 某阈值（如 50ms）
4. 缓存命中：相同表达式的第二次调用不触发重新计算

---

## 功能 2：文本条件替换

### 问题

条件格式系统仅支持样式覆盖（字体、背景色、边框、对齐、enabled），不支持文本内容替换。用户当前只能用 `IF()` 表达式变通。

### 方案：扩展 ConditionRule 模型

在 `ConditionRule.overrides` 中增加 `textExpression` 字段。条件满足时，用该表达式的求值结果替换文本组件的显示内容。复用现有的条件格式评估管线。

### 模型变更

```typescript
// packages/core/src/conditional-format/types.ts
export interface ConditionRuleOverrides {
  font?: Partial<FontConfig>;
  backgroundColor?: string;
  border?: Partial<BorderConfig>;
  textAlign?: TextAlign;
  verticalAlign?: VerticalAlign;
  enabled?: boolean;
  textExpression?: string;  // 新增：条件满足时替换文本内容
}
```

`textExpression` 是一个表达式字符串（与 `TextComponent.text` 同类型），支持字段引用、函数调用、字面量等所有表达式语法。示例：

- `"已审核"` → 静态文本
- `{Orders.Remark}` → 字段值
- `IF({Orders.Amount} > 1000, "大额", "普通")` → 条件表达式

### 求值管线变更

```
resolveText(component, context, rowsByBand, ...)
  ├── evalExpression(component.text, ctx) → baseText           // 原有逻辑
  ├── applyConditionalFormatsToStyle(...)  → resolvedStyle      // 原有逻辑
  └── evaluateConditionalText(component, ctx) → textOverride    // 新增
      └── 遍历 component.conditionalFormats
          └── 对每个 format.rules，检查 rule.overrides.textExpression 是否存在
              └── evaluateConditionRule(rule, ctx) === true
                  └── evalExpression(rule.overrides.textExpression, ctx) → return
  └── return textOverride ?? baseText
```

### 新增函数

```typescript
// packages/core/src/conditional-format/index.ts
export function evaluateConditionalText(
  component: ReportComponent,
  ctx: EvalContext,
): string | undefined;
```

遍历组件的 `conditionalFormats`，找到第一个条件满足且 `textExpression` 非空的规则，返回其表达式求值结果。多条规则满足时取最后一条（与样式覆盖的"后覆盖前"语义一致）。`breakIfTrue: true` 的规则满足后停止后续评估。

### 改动范围

| 文件 | 改动 |
|------|------|
| `packages/core/src/conditional-format/types.ts` | `ConditionRuleOverrides` 增加 `textExpression` |
| `packages/core/src/conditional-format/index.ts` | 新增 `evaluateConditionalText()` 函数 |
| `packages/core/src/layout-engine/layout-band.ts` | `resolveText` 中调用 `evaluateConditionalText`，优先级：事件覆盖 > 条件文本 > 原始 text |
| `packages/designer/src/components/properties/` | 条件格式编辑器 UI 增加"替换文本"输入框 |
| `packages/designer/src/i18n/` | 中英文翻译 |
| `packages/core/src/__tests__/` | 条件文本替换测试 |
| `packages/designer/src/__tests__/` | 条件格式编辑器 UI 测试 |

### 设计器 UI

在现有条件格式规则编辑区域的"覆盖"部分，新增可选字段：

```
┌─ 条件规则 ─────────────────────────────────┐
│ 条件类型: [表达式 ▼]                        │
│ 表达式:   [IF({Orders.Status}="OK", 1, 0)] │
│ 覆盖:                                      │
│   ☑ 字体颜色: [红色]                        │
│   ☑ 背景色:   [#FFFFCC]                    │
│   ☑ 替换文本: [{Orders.Remark}]     ← 新增  │
│   □ 边框                                   │
└────────────────────────────────────────────┘
```

- `textExpression` 仅对文本类组件（text、richtext、table cell）生效
- 当选中目标组件不是文本类时，隐藏此字段
- 支持表达式编辑器弹窗（复用现有的 `ExpressionEditor`）

### 优先级规则

1. 事件引擎 `execution.value` — 最高
2. 条件格式 `textExpression` — 次之
3. 组件原始 `text` — 最低

### 边界情况

- **非文本组件**：`evaluateConditionalText` 仅在 `resolveText` 中调用，非文本组件不受影响
- **表达式求值失败**：catch 错误，回退到原始文本，不中断报表渲染
- **空字符串**：`textExpression` 为 `""` 时视为未设置，回退到原始文本
- **多条规则**：取最后一条满足条件的规则的 `textExpression`

### 测试策略

1. 基础替换：条件满足时文本被替换为 `textExpression` 的求值结果
2. 条件不满足时保持原始文本
3. 表达式引用字段：`{source.FieldName}` 正确求值
4. 表达式包含函数：`IF()`、`CONCAT()` 等正常工作
5. 多条规则优先级：后规则覆盖前规则
6. `breakIfTrue` 行为验证
7. 非文本组件不受影响
8. 表达式求值失败时回退

---

## 功能 3：左侧面板搜索一致性

### 问题

三个左侧面板 tab（组件面板、数据字典、报表树）共享 `PanelSearchBox` 组件，但搜索逻辑各自独立实现：变量名不统一（`query` vs `searchTerm`）、无防抖、过滤函数各自编写。

### 方案：提取 `usePanelSearch` Hook

新建 `usePanelSearch` hook，统一状态管理、normalize、防抖。各 tab 通过 `matchFn` 参数注入自己的匹配逻辑。

### Hook 接口

```typescript
// packages/designer/src/components/panels/usePanelSearch.ts

interface UsePanelSearchOptions<T> {
  /** 将搜索词匹配到目标项的函数 */
  matchFn: (item: T, normalizedQuery: string) => boolean;
  /** 防抖延迟，默认 150ms */
  debounceMs?: number;
}

interface UsePanelSearchReturn<T> {
  /** 绑定到 PanelSearchBox 的值 */
  query: string;
  /** 绑定到 PanelSearchBox 的 onChange */
  setQuery: (value: string) => void;
  /** 经过防抖和 normalize 后的实际过滤词 */
  debouncedQuery: string;
  /** 过滤后的列表 */
  filteredItems: T[];
}

export function usePanelSearch<T>(
  items: T[],
  options: UsePanelSearchOptions<T>,
): UsePanelSearchReturn<T>;
```

### 各 Tab 接入

**组件面板（Palette）**：

```typescript
const { query, setQuery, filteredItems } = usePanelSearch(
  flatComponentTypes,
  {
    matchFn: (item, q) => {
      const label = t(item.labelKey).toLowerCase();
      return label.includes(q) || item.type.includes(q);
    },
  },
);
```

**数据字典（Data Dictionary）**：

```typescript
const { query, setQuery, filteredItems } = usePanelSearch(
  dataDictionaryNodes,
  {
    matchFn: (node, q) => {
      const text = node.searchText ?? node.title;
      return text.toLowerCase().includes(q);
    },
  },
);
```

**报表树（Report Tree）**：

```typescript
const { query, setQuery, debouncedQuery } = usePanelSearch(
  templateComponents,
  {
    matchFn: (comp, q) => matchesSearch(
      [comp.name, comp.id, comp.type], q
    ) || tableStructureMatches(comp, q),
  },
);
```

### 统一行为

| 行为 | 当前 | 统一后 |
|------|------|--------|
| 状态变量名 | `query` / `searchTerm` 混用 | 统一为 `query` |
| 防抖 | 无（即时过滤） | 150ms 防抖 |
| 空白字符处理 | 各 tab 自行 `trim()` | hook 内部统一 normalize |
| 清空搜索 | 各 tab 各自逻辑 | hook 的 `setQuery('')` 统一重置 |

### 不改什么

- **`PanelSearchBox` 组件**：已统一，不动
- **过滤算法**：各 tab 的匹配逻辑不同（flat/tree/dictionary），保留各自的 `matchFn`
- **自动展开机制**：字典和报表树的展开逻辑不同，各自实现

### 改动范围

| 文件 | 改动 |
|------|------|
| `packages/designer/src/components/panels/usePanelSearch.ts` | **新建** hook |
| `packages/designer/src/components/LeftPanel.tsx` | Palette / Dictionary / Tree 三个 tab 接入 hook |
| `packages/designer/src/__tests__/` | hook 单元测试 + 各 tab 集成测试 |

### 测试策略

1. 防抖：快速输入时只在停止输入 150ms 后触发过滤
2. Normalize：前后空格被 trim，大小写不敏感
3. 清空：`setQuery('')` 后 `filteredItems` 恢复全量
4. 各 tab 匹配正确性

---

## 功能 4：模板导入 UI

### 问题

模板导出（JSON 下载）已有 `template-save.ts` 实现，但没有导入/打开 UI。

### 方案：工具栏"打开"按钮

在 Ribbon 工具栏中添加"打开"按钮，与"保存"按钮对称。点击后弹出文件选择器，读取 JSON 文件，校验后通过 `loadTemplate` 加载到设计器。

### 交互流程

```
用户点击"打开"
  → 当前模板有未保存修改？
    → 是：弹出确认弹窗 "当前模板未保存，是否继续？"
      → 用户选"否"：取消
      → 用户选"是"：继续
    → 否：继续
  → 创建隐藏 <input type="file" accept=".json,application/json">
  → 触发 click
  → 用户选择文件
  → FileReader.readAsText(file)
  → 文件大小 > 10MB？
    → 是：message.error('文件过大')
    → 否：继续
  → JSON.parse(text)
  → 解析失败？
    → 是：message.error('JSON 解析失败')
    → 否：继续
  → validateTemplate(parsed)（复用 core 的 schema 校验）
  → 校验失败？
    → 是：message.error('模板格式无效')
    → 否：loadTemplate(parsed) → 设计器加载
  → 清理 input 元素
```

### 新增模块

```typescript
// packages/designer/src/components/template-open.ts

export interface OpenTemplateOptions {
  /** 当前模板是否有未保存修改 */
  hasUnsavedChanges?: boolean;
  /** 确认弹窗消息（国际化） */
  confirmMessage?: string;
}

export function openTemplate(
  loadTemplate: (template: ReportTemplate) => void,
  options?: OpenTemplateOptions,
): void;
```

### Ribbon 集成

在 `DesignerRibbon.tsx` 的文件 tab 中，"保存"按钮旁添加"打开"按钮：

```
┌─────┐ ┌─────┐ ┌─────┐
│ 新建 │ │ 打开 │ │ 保存 │
│ 📄  │ │ 📂  │ │ 💾  │
└─────┘ └─────┘ └─────┘
```

`DesignerShell.tsx` 的快速访问工具栏同步添加。

### 改动范围

| 文件 | 改动 |
|------|------|
| `packages/designer/src/components/template-open.ts` | **新建**，封装文件读取 + 解析 + 校验 + 加载 |
| `packages/designer/src/components/ribbon/DesignerRibbon.tsx` | 添加"打开"按钮 |
| `packages/designer/src/components/shell/DesignerShell.tsx` | 快速访问工具栏同步添加"打开"按钮 |
| `packages/designer/src/i18n/` | `openTemplate` 中英文翻译 |
| `packages/designer/src/__tests__/` | 模板导入逻辑测试 |

### 错误处理

| 场景 | 行为 |
|------|------|
| 用户取消文件选择 | 静默退出 |
| 文件不是 JSON | `message.error('文件格式无效')` |
| JSON 解析失败 | `message.error('JSON 解析失败')` |
| 模板校验失败 | `message.error('模板格式无效')` |
| 文件 > 10MB | `message.error('文件过大')` |
| 有未保存修改 | `Modal.confirm` 弹窗确认 |

### 与现有代码的关系

- **`template-save.ts`**：保持不动
- **`designer-store.ts` 的 `loadTemplate`**：直接复用
- **`Designer.tsx` 的 `template` prop**：外部宿主仍可通过 prop 传入模板，"打开"是内部加载路径，两者并存

### 测试策略

1. 正常导入：选择有效 JSON → loadTemplate 被调用
2. 无效 JSON：解析失败 → 显示错误消息
3. 无效模板：校验失败 → 显示错误消息
4. 取消选择：不触发任何操作
5. 未保存确认：有未保存修改时弹窗

---

## 不在本次范围内

以下功能在原 Phase 1/2 评估中被排除：

- **图表打印/PDF 质量**：快照管线已存在，暂不排查
- **Panel 容器增强**：用户认为不需要
- **RunningSum 基础实现**：已完整实现，本次只做性能优化
- **多数据源支持**：推迟到后续版本
- **批量打印**：推迟到后续版本
- **Box Plot 样式**：推迟到后续版本
