<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import type { EventLogEntry, ReportTemplate } from '@report-designer/core';
import {
  ReportDesigner,
  ReportViewer,
  type DesignerEventNavigationTarget,
  type DesignerLocale,
} from '@report-designer/vue';
import { sampleReports, sampleSelectOptions } from '../../example/src/templates';
import {
  expressionExtensions,
  expressionFunctions,
  expressionVariables,
} from '../../example/src/expression-extensions';

const messages: Record<DesignerLocale, {
  samples: string;
  openDesigner: string;
  returnPreview: string;
}> = {
  'zh-CN': {
    samples: '报表示例',
    openDesigner: '打开设计器',
    returnPreview: '返回预览',
  },
  'en-US': {
    samples: 'Report Samples',
    openDesigner: 'Open Designer',
    returnPreview: 'Return to Preview',
  },
};

const localeOptions: Array<{ value: DesignerLocale; label: string }> = [
  { value: 'zh-CN', label: '中文' },
  { value: 'en-US', label: 'English' },
];

const sampleKey = ref(sampleReports[0].key);
const viewMode = ref<'preview' | 'designer'>('preview');
const locale = ref<DesignerLocale>('zh-CN');
const eventNavigationTarget = ref<DesignerEventNavigationTarget | undefined>(undefined);
const drafts = reactive<Record<string, ReportTemplate>>({});

const openDropdown = ref<'sample' | 'locale' | null>(null);
const headerRef = ref<HTMLElement | null>(null);

const labels = computed(() => messages[locale.value]);
const selected = computed(() => sampleReports.find((r) => r.key === sampleKey.value) ?? sampleReports[0]);
const selectedSampleLabel = computed(() => {
  for (const group of sampleSelectOptions) {
    const found = group.options.find((opt) => opt.value === sampleKey.value);
    if (found) return found.label;
  }
  return selected.value.template.name;
});
const selectedLocaleLabel = computed(
  () => localeOptions.find((opt) => opt.value === locale.value)?.label ?? locale.value,
);
const currentTemplate = computed<ReportTemplate>({
  get: () => drafts[selected.value.key] ?? selected.value.template,
  set: (next) => {
    drafts[selected.value.key] = next;
  },
});

function toggleDropdown(kind: 'sample' | 'locale') {
  openDropdown.value = openDropdown.value === kind ? null : kind;
}

function chooseSample(value: string) {
  sampleKey.value = value;
  openDropdown.value = null;
}

function chooseLocale(value: DesignerLocale) {
  locale.value = value;
  openDropdown.value = null;
}

function handleDocumentMouseDown(ev: MouseEvent) {
  if (!openDropdown.value) return;
  const target = ev.target as Node | null;
  if (target && headerRef.value?.contains(target)) return;
  openDropdown.value = null;
}

function handleDocumentKeyDown(ev: KeyboardEvent) {
  if (ev.key === 'Escape' && openDropdown.value) {
    openDropdown.value = null;
  }
}

onMounted(() => {
  document.addEventListener('mousedown', handleDocumentMouseDown);
  document.addEventListener('keydown', handleDocumentKeyDown);
});

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleDocumentMouseDown);
  document.removeEventListener('keydown', handleDocumentKeyDown);
});

function handleEventLogSelect(entry: EventLogEntry) {
  eventNavigationTarget.value = {
    ownerType: entry.ownerType,
    ownerId: entry.ownerId,
    eventName: entry.eventName,
    line: entry.line,
    column: entry.column,
    nonce: Date.now(),
  };
  viewMode.value = 'designer';
}
</script>

<template>
  <div class="vue-demo-shell">
    <header ref="headerRef" class="vue-demo-header">
      <span class="vue-demo-badge">Vue 3</span>
      <span class="vue-demo-title">{{ labels.samples }}</span>

      <div class="vue-select-wrap" style="min-width: 220px">
        <button
          type="button"
          class="vue-demo-select"
          :class="{ 'is-open': openDropdown === 'sample' }"
          role="combobox"
          aria-haspopup="listbox"
          :aria-expanded="String(openDropdown === 'sample')"
          data-testid="vue-sample-select"
          @click="toggleDropdown('sample')"
        >
          <span class="vue-select-label">{{ selectedSampleLabel }}</span>
          <span class="vue-select-chevron" aria-hidden="true">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
          </span>
        </button>
        <div v-if="openDropdown === 'sample'" class="vue-select-popover" role="listbox">
          <div v-for="group in sampleSelectOptions" :key="group.label" class="vue-select-group">
            <div class="vue-select-group-label">{{ group.label }}</div>
            <button
              v-for="opt in group.options"
              :key="opt.value"
              type="button"
              role="option"
              class="vue-select-option"
              :class="{ 'is-selected': opt.value === sampleKey }"
              :aria-selected="String(opt.value === sampleKey)"
              @click="chooseSample(opt.value)"
            >
              <span>{{ opt.label }}</span>
              <svg v-if="opt.value === sampleKey" class="vue-select-check" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
            </button>
          </div>
        </div>
      </div>

      <span class="vue-demo-sub">{{ currentTemplate.name }}</span>

      <div class="vue-demo-actions">
        <div class="vue-select-wrap" style="min-width: 96px">
          <button
            type="button"
            class="vue-demo-select"
            :class="{ 'is-open': openDropdown === 'locale' }"
            role="combobox"
            aria-haspopup="listbox"
            :aria-expanded="String(openDropdown === 'locale')"
            data-testid="vue-locale-select"
            @click="toggleDropdown('locale')"
          >
            <span class="vue-select-label">{{ selectedLocaleLabel }}</span>
            <span class="vue-select-chevron" aria-hidden="true">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
            </span>
          </button>
          <div v-if="openDropdown === 'locale'" class="vue-select-popover vue-select-popover-right" role="listbox">
            <button
              v-for="opt in localeOptions"
              :key="opt.value"
              type="button"
              role="option"
              class="vue-select-option"
              :class="{ 'is-selected': opt.value === locale }"
              :aria-selected="String(opt.value === locale)"
              @click="chooseLocale(opt.value)"
            >
              <span>{{ opt.label }}</span>
              <svg v-if="opt.value === locale" class="vue-select-check" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
            </button>
          </div>
        </div>

        <button
          v-if="viewMode === 'preview'"
          type="button"
          class="vue-demo-btn vue-demo-btn-primary"
          data-testid="vue-open-designer"
          @click="viewMode = 'designer'"
        >
          {{ labels.openDesigner }}
        </button>
        <button
          v-else
          type="button"
          class="vue-demo-btn"
          data-testid="vue-return-preview"
          @click="viewMode = 'preview'"
        >
          {{ labels.returnPreview }}
        </button>
      </div>
    </header>

    <main class="vue-demo-stage">
      <ReportViewer
        v-if="viewMode === 'preview'"
        :template="currentTemplate"
        :data="selected.data"
        :expression-functions="expressionFunctions"
        :expression-variables="expressionVariables"
        :locale="locale"
        @event-log-select="handleEventLogSelect"
      />
      <ReportDesigner
        v-else
        :key="selected.key"
        v-model:template="currentTemplate"
        :data="selected.data"
        :expression-extensions="expressionExtensions"
        :expression-functions="expressionFunctions"
        :expression-variables="expressionVariables"
        :locale="locale"
        :event-navigation-target="eventNavigationTarget"
        @close="viewMode = 'preview'"
      />
    </main>
  </div>
</template>

<style scoped>
.vue-demo-shell {
  display: flex;
  flex-direction: column;
  height: 100vh;
  min-width: 900px;
  background: #eef1f5;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Microsoft YaHei', sans-serif;
}
.vue-demo-header {
  height: 44px;
  padding: 0 12px;
  display: flex;
  align-items: center;
  gap: 10px;
  background: #f8fafc;
  border-bottom: 1px solid #cfd6df;
  flex-shrink: 0;
  position: relative;
  z-index: 40;
}
.vue-demo-badge {
  font-size: 11px;
  font-weight: 600;
  color: #047857;
  background: #d1fae5;
  padding: 2px 8px;
  border-radius: 999px;
  flex-shrink: 0;
}
.vue-demo-title {
  font-weight: 600;
  font-size: 13px;
  color: #0f172a;
  white-space: nowrap;
  flex-shrink: 0;
}
.vue-demo-sub {
  font-size: 12px;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.vue-select-wrap {
  position: relative;
  flex-shrink: 0;
}
.vue-demo-select {
  width: 100%;
  height: 28px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 0 8px 0 10px;
  font-size: 12px;
  background: #ffffff;
  color: #0f172a;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  outline: none;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  transition: border-color 140ms ease, box-shadow 140ms ease, background-color 140ms ease;
}
.vue-demo-select:hover {
  border-color: #4096ff;
  background: #fafcff;
}
.vue-demo-select:focus-visible,
.vue-demo-select.is-open {
  border-color: #1677ff;
  box-shadow: 0 0 0 2px rgba(22, 119, 255, 0.16);
}
.vue-select-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.vue-select-chevron {
  display: inline-flex;
  align-items: center;
  color: #64748b;
  transition: transform 150ms ease, color 140ms ease;
}
.vue-demo-select.is-open .vue-select-chevron {
  transform: rotate(180deg);
  color: #1677ff;
}
.vue-select-popover {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  min-width: 100%;
  max-height: 320px;
  overflow-y: auto;
  padding: 4px;
  border-radius: 8px;
  border: 1px solid #d5dde7;
  background: #ffffff;
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.16), 0 2px 6px rgba(15, 23, 42, 0.06);
  z-index: 1200;
}
.vue-select-popover-right {
  left: auto;
  right: 0;
  min-width: 112px;
}
.vue-select-group + .vue-select-group {
  margin-top: 4px;
  padding-top: 4px;
  border-top: 1px solid #f1f5f9;
}
.vue-select-group-label {
  padding: 4px 8px 2px;
  font-size: 11px;
  font-weight: 600;
  color: #94a3b8;
  user-select: none;
}
.vue-select-option {
  width: 100%;
  min-height: 28px;
  padding: 4px 8px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: #1f2937;
  font-size: 12px;
  text-align: left;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 100ms ease, color 100ms ease;
}
.vue-select-option:hover {
  background: #f1f5f9;
}
.vue-select-option.is-selected {
  background: #e6f4ff;
  color: #0958d9;
  font-weight: 500;
}
.vue-select-check {
  flex: none;
  color: #1677ff;
}
.vue-demo-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.vue-demo-btn {
  height: 28px;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #0f172a;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
}
.vue-demo-btn:hover {
  border-color: #4096ff;
  color: #1677ff;
  background: #f5f9ff;
}
.vue-demo-btn-primary {
  background: #1677ff;
  border-color: #1677ff;
  color: #ffffff;
}
.vue-demo-btn-primary:hover {
  background: #4096ff;
  border-color: #4096ff;
  color: #ffffff;
}
.vue-demo-stage {
  flex: 1;
  min-height: 0;
  position: relative;
}
</style>
