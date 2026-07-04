import { describe, expect, it } from 'vitest';
import { evalExpression } from '../src';
import { evaluateConditionalText } from '../src/conditional-format';
import type { ConditionRule, TextComponent } from '../src/template-model/types';

const baseCtx = {
  resolveField: (source: string, field: string) => {
    if (source === 'data' && field === 'Status') return 'OK';
    if (source === 'data' && field === 'Amount') return 500;
    if (source === 'data' && field === 'Remark') return 'Express shipping';
    return null;
  },
  rowIndex: 0,
};

function makeTextComponent(conditions: ConditionRule[]): TextComponent {
  return {
    id: 't1',
    type: 'text',
    x: 0, y: 0, width: 50, height: 8,
    text: 'Default Text',
    font: { family: 'Arial', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#000000' },
    textAlign: 'left',
    verticalAlign: 'top',
    border: { style: 'none', width: 0, color: '#000000', sides: { top: false, right: false, bottom: false, left: false } },
    canGrow: false,
    canShrink: false,
    conditions,
  } as TextComponent;
}

describe('Text conditional replacement', () => {
  it('returns undefined when no conditions match', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '{data.Amount} > 1000',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '"High Value"' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBeUndefined();
  });

  it('returns replacement text when condition matches', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '{data.Status} = "OK"',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '"已审核"' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBe('已审核');
  });

  it('supports field references in textExpression', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '{data.Status} = "OK"',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '{data.Remark}' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBe('Express shipping');
  });

  it('supports function calls in textExpression', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: 'IF({data.Amount} > 100, "大额", "普通")' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBe('大额');
  });

  it('takes the last matching rule textExpression', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '"First"' },
      },
      {
        id: 'r2',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '"Second"' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBe('Second');
  });

  it('respects breakIfTrue', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        breakIfTrue: true,
        overrides: { textExpression: '"First"' },
      },
      {
        id: 'r2',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '"Second"' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBe('First');
  });

  it('skips rules without textExpression', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { font: { bold: true } },  // no textExpression
      },
      {
        id: 'r2',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '"Matched"' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBe('Matched');
  });

  it('returns undefined when textExpression is empty string', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBeUndefined();
  });

  it('returns undefined on expression evaluation error', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: 'UNKNOWN_FUNC()' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBeUndefined();
  });

  it('skips disabled rules', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: false,
        overrides: { textExpression: '"Should not appear"' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBeUndefined();
  });
});
