import type {
  DataField,
  DataFieldDescriptionEntry,
  DataFieldDescriptions,
  DataGroupMeta,
  DataSource,
  JsonDictionary,
  JsonFieldType,
  ReportTemplate,
} from '../template-model/types';
import { getJsonValueByPath } from './json-path';

export interface ApplyDataFieldDescriptionsOptions {
  /**
   * When true, incoming description entries overwrite existing labels/descriptions.
   * When false (default), incoming entries only fill in missing values so user edits are preserved.
   */
  overwrite?: boolean;
}

function normalizeDescriptionEntry(entry: DataFieldDescriptionEntry | undefined): {
  label?: string;
  description?: string;
  type?: JsonFieldType;
} | undefined {
  if (entry === undefined || entry === null) {
    return undefined;
  }
  if (typeof entry === 'string') {
    const trimmed = entry.trim();
    return trimmed ? { label: trimmed } : undefined;
  }
  const label = entry.label?.trim() || undefined;
  const description = entry.description?.trim() || undefined;
  const type = entry.type;
  if (!label && !description && !type) {
    return undefined;
  }
  return { label, description, type };
}

function cloneGroupDescriptions(
  groups?: Record<string, DataGroupMeta>,
): Record<string, DataGroupMeta> | undefined {
  if (!groups) {
    return undefined;
  }
  const cloned: Record<string, DataGroupMeta> = {};
  for (const [key, meta] of Object.entries(groups)) {
    if (!key || !meta) continue;
    const label = meta.label?.trim() || undefined;
    const description = meta.description?.trim() || undefined;
    if (label || description) {
      cloned[key] = {
        ...(label ? { label } : {}),
        ...(description ? { description } : {}),
      };
    }
  }
  return Object.keys(cloned).length > 0 ? cloned : undefined;
}

export function applyDataFieldDescriptions(
  dataSources: DataSource[],
  descriptions?: DataFieldDescriptions,
  options: ApplyDataFieldDescriptionsOptions = {},
): DataSource[] {
  if (!descriptions || Object.keys(descriptions).length === 0) {
    return dataSources.map(cloneDataSource);
  }

  const overwrite = Boolean(options.overwrite);
  const normalizedEntries = new Map<string, { label?: string; description?: string; type?: JsonFieldType }>();
  for (const [rawKey, rawVal] of Object.entries(descriptions)) {
    const key = rawKey.trim();
    const norm = normalizeDescriptionEntry(rawVal);
    if (key && norm) {
      normalizedEntries.set(key, norm);
    }
  }

  if (normalizedEntries.size === 0) {
    return dataSources.map(cloneDataSource);
  }

  const pickMeta = (existing: string | undefined, incoming: string | undefined): string | undefined => {
    if (overwrite) {
      return incoming ?? existing;
    }
    return existing || incoming;
  };

  return dataSources.map(source => {
    const cloned = cloneDataSource(source);
    const sourceEntry = normalizedEntries.get(cloned.id);
    if (sourceEntry) {
      const nextLabel = pickMeta(cloned.label, sourceEntry.label);
      const nextDesc = pickMeta(cloned.description, sourceEntry.description);
      if (nextLabel) cloned.label = nextLabel;
      if (nextDesc) cloned.description = nextDesc;
    }

    const baseFields = cloned.fields?.length ? cloned.fields : (cloned.schema ?? []);
    const groupPaths = new Set<string>(Object.keys(cloned.groupDescriptions ?? {}));

    const updatedFields = baseFields.map(field => {
      const segments = field.name.split('.').filter(Boolean);
      for (let i = 1; i < segments.length; i += 1) {
        groupPaths.add(segments.slice(0, i).join('.'));
      }
      const fieldEntry = normalizedEntries.get(`${cloned.id}.${field.name}`)
        ?? (cloned.id === 'root' || dataSources.length === 1 ? normalizedEntries.get(field.name) : undefined);
      if (!fieldEntry) {
        return field;
      }
      const nextLabel = pickMeta(field.label, fieldEntry.label);
      const nextDesc = pickMeta(field.description, fieldEntry.description);
      const nextType = overwrite ? (fieldEntry.type ?? field.type) : (field.type || fieldEntry.type);
      return {
        ...field,
        ...(nextLabel ? { label: nextLabel } : {}),
        ...(nextDesc ? { description: nextDesc } : {}),
        ...(nextType ? { type: nextType } : {}),
      };
    });

    const nextGroups: Record<string, DataGroupMeta> = { ...(cloned.groupDescriptions ?? {}) };
    for (const groupPath of groupPaths) {
      const groupEntry = normalizedEntries.get(`${cloned.id}.${groupPath}`)
        ?? (cloned.id === 'root' || dataSources.length === 1 ? normalizedEntries.get(groupPath) : undefined);
      if (!groupEntry) continue;
      const existing = nextGroups[groupPath];
      const nextLabel = pickMeta(existing?.label, groupEntry.label);
      const nextDesc = pickMeta(existing?.description, groupEntry.description);
      if (nextLabel || nextDesc) {
        nextGroups[groupPath] = {
          ...(nextLabel ? { label: nextLabel } : {}),
          ...(nextDesc ? { description: nextDesc } : {}),
        };
      }
    }

    cloned.fields = updatedFields;
    if (cloned.schema) {
      cloned.schema = updatedFields.map(f => ({ ...f }));
    }
    cloned.groupDescriptions = cloneGroupDescriptions(nextGroups);
    return cloned;
  });
}

export function extractDataFieldDescriptions(dataSources: DataSource[]): DataFieldDescriptions {
  const result: DataFieldDescriptions = {};
  const isSingleRoot = dataSources.length === 1 && dataSources[0]?.id === 'root';

  const toEntry = (label?: string, description?: string): DataFieldDescriptionEntry | undefined => {
    const cleanLabel = label?.trim() || undefined;
    const cleanDesc = description?.trim() || undefined;
    if (!cleanLabel && !cleanDesc) return undefined;
    if (cleanLabel && !cleanDesc) return cleanLabel;
    return {
      ...(cleanLabel ? { label: cleanLabel } : {}),
      ...(cleanDesc ? { description: cleanDesc } : {}),
    };
  };

  for (const ds of dataSources) {
    const dsEntry = toEntry(ds.label, ds.description);
    if (dsEntry) {
      result[ds.id] = dsEntry;
    }
    const prefix = isSingleRoot || ds.id === 'root' ? '' : `${ds.id}.`;
    for (const [groupPath, meta] of Object.entries(ds.groupDescriptions ?? {})) {
      const entry = toEntry(meta?.label, meta?.description);
      if (entry) {
        result[`${prefix}${groupPath}`] = entry;
      }
    }
    for (const field of ds.fields ?? ds.schema ?? []) {
      const entry = toEntry(field.label, field.description);
      if (entry) {
        result[`${prefix}${field.name}`] = entry;
      }
    }
  }

  return result;
}

export function inferJsonDictionary(data: unknown): JsonDictionary {
  const dataSources: DataSource[] = [];
  const normalizedData = normalizeJsonInput(data);
  if (!isPlainObject(normalizedData)) {
    return { dataSources };
  }

  visitRootSource(normalizedData, dataSources);
  return { dataSources };
}

export function mergeInferredDataSources(template: ReportTemplate, data: unknown | undefined): ReportTemplate {
  const currentRoot = template.dataSources.find(source => source.id === 'root');
  if (!data) {
    return currentRoot ? { ...template, dataSources: [cloneDataSource(currentRoot)] } : { ...template, dataSources: [] };
  }

  const inferred = inferJsonDictionary(data).dataSources;
  if (inferred.length === 0) {
    return currentRoot ? { ...template, dataSources: [cloneDataSource(currentRoot)] } : { ...template, dataSources: [] };
  }

  const inferredRoot = cloneDataSource(inferred[0]);
  if (currentRoot?.label) inferredRoot.label = currentRoot.label;
  if (currentRoot?.description) inferredRoot.description = currentRoot.description;
  const preservedGroups = cloneGroupDescriptions(currentRoot?.groupDescriptions);
  if (preservedGroups) inferredRoot.groupDescriptions = preservedGroups;
  const mergedFields = mergeFields(currentRoot?.fields ?? currentRoot?.schema ?? [], inferredRoot.fields ?? []);
  inferredRoot.fields = mergedFields;
  inferredRoot.schema = mergeFields(currentRoot?.schema ?? [], mergedFields);
  const preservedCalcCols = (template.dataSources ?? []).flatMap(ds => ds.calculatedColumns ?? []);
  if (preservedCalcCols.length > 0) {
    const seen = new Set<string>();
    inferredRoot.calculatedColumns = preservedCalcCols
      .filter((col) => {
        const key = col.id || col.name;
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map(col => ({ ...col }));
  }

  return {
    ...template,
    dataSources: [inferredRoot],
  };
}

export function expandJsonDataBySources(
  data: unknown,
  dataSources: DataSource[],
): Record<string, Record<string, unknown>[]> {
  const expanded: Record<string, Record<string, unknown>[]> = {};
  const normalizedData = normalizeJsonInput(data);

  if (isPlainObject(normalizedData)) {
    expanded.root = [flattenRow(normalizedData, 'root')];
    collectArrayRows(normalizedData, '', expanded);
  }

  for (const source of dataSources) {
    if (expanded[source.id]) {
      continue;
    }
    const rows = getRowsByPath(data, source.path ?? source.id);
    if (rows.length > 0) {
      expanded[source.id] = rows.map(row => flattenRow(row, source.id));
    }
  }

  return expanded;
}

export function normalizeJsonInput(data: unknown): Record<string, unknown> | undefined {
  if (Array.isArray(data)) {
    return { items: data };
  }
  return isPlainObject(data) ? data : undefined;
}

function visitRootSource(data: Record<string, unknown>, dataSources: DataSource[]): void {
  const source: DataSource = {
    id: 'root',
    name: 'root',
    type: 'json',
    path: 'root',
    fields: [],
  };
  dataSources.push(source);

  const fieldSamples = new Map<string, unknown[]>();
  collectFields(data, '', fieldSamples);

  source.fields = Array.from(fieldSamples.entries()).map(([fieldName, samples]) => createDataField(source, fieldName, samples));
}

function collectFields(
  value: unknown,
  prefix: string,
  fieldSamples: Map<string, unknown[]>,
): void {
  if (Array.isArray(value)) {
    if (value.length === 0 && prefix) {
      const samples = fieldSamples.get(prefix) ?? [];
      samples.push(undefined);
      fieldSamples.set(prefix, samples);
      return;
    }
    for (const child of value) {
      collectFields(child, prefix, fieldSamples);
    }
    return;
  }

  if (!isPlainObject(value)) {
    if (!prefix) {
      return;
    }
    const samples = fieldSamples.get(prefix) ?? [];
    samples.push(value);
    fieldSamples.set(prefix, samples);
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    const fieldName = prefix ? `${prefix}.${key}` : key;
    collectFields(child, fieldName, fieldSamples);
  }
}

function createDataField(source: DataSource, fieldName: string, samples: unknown[]): DataField {
  return {
    id: fieldName,
    name: fieldName,
    path: fieldName,
    type: inferFieldType(samples),
    nullable: samples.some((sample) => sample === null || sample === undefined || sample === ''),
  };
}

function getRowsByPath(data: unknown, path: string): Record<string, unknown>[] {
  const normalizedData = normalizeJsonInput(data);
  if (!normalizedData) {
    return [];
  }
  const normalizedPath = path === 'root' ? '' : path.startsWith('root.') ? path.slice(5) : path;
  const value = normalizedPath ? getJsonValueByPath(normalizedData, normalizedPath) : normalizedData;
  return Array.isArray(value) ? value.filter(isPlainObject) : [];
}

function flattenRow(row: Record<string, unknown>, sourceId: string): Record<string, unknown> {
  const flattened: Record<string, unknown> = { ...row };

  const visit = (value: Record<string, unknown>, prefix: string) => {
    for (const [key, child] of Object.entries(value)) {
      const fieldName = prefix ? `${prefix}.${key}` : key;
      if (Array.isArray(child)) {
        continue;
      }
      if (isPlainObject(child)) {
        visit(child, fieldName);
        continue;
      }
      flattened[fieldName] = child;
      if (sourceId !== 'root') {
        flattened[`${sourceId}.${fieldName}`] = child;
      }
    }
  };

  visit(row, '');
  return flattened;
}

function collectArrayRows(value: unknown, prefix: string, expanded: Record<string, Record<string, unknown>[]>): void {
  if (Array.isArray(value)) {
    if (prefix) {
      const rows = value.filter(isPlainObject);
      if (rows.length > 0) {
        expanded[prefix] = rows.map(row => flattenRow(row, prefix));
      }
    }
    value.forEach(child => collectArrayRows(child, prefix, expanded));
    return;
  }

  if (!isPlainObject(value)) {
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    const childPath = prefix ? `${prefix}.${key}` : key;
    collectArrayRows(child, childPath, expanded);
  }
}

function cloneDataSource(source: DataSource): DataSource {
  const groupDescriptions = cloneGroupDescriptions(source.groupDescriptions);
  return {
    ...source,
    ...(groupDescriptions ? { groupDescriptions } : { groupDescriptions: undefined }),
    fields: source.fields?.map(field => ({ ...field })),
    schema: source.schema?.map(field => ({ ...field })),
    calculatedColumns: source.calculatedColumns?.map(col => ({ ...col })),
  };
}

function mergeFields(current: DataField[], inferred: DataField[]): DataField[] {
  const byName = new Map(current.map(field => [field.name, { ...field }]));
  for (const field of inferred) {
    const existing = byName.get(field.name);
    if (!existing) {
      byName.set(field.name, { ...field });
    } else {
      byName.set(field.name, {
        ...field,
        ...existing,
        label: existing.label || field.label,
        description: existing.description || field.description,
      });
    }
  }
  return Array.from(byName.values());
}

function inferFieldType(samples: unknown[]): JsonFieldType {
  const meaningful = samples.filter((sample) => sample !== null && sample !== undefined && sample !== '');
  if (meaningful.length === 0) {
    return samples.some((sample) => sample === '') ? 'string' : 'null';
  }

  if (meaningful.every((sample) => typeof sample === 'boolean')) {
    return 'boolean';
  }

  if (meaningful.every((sample) => typeof sample === 'number' && Number.isFinite(sample))) {
    return 'number';
  }

  if (meaningful.every(isDateLikeValue)) {
    return 'date';
  }

  return 'string';
}

const STRICT_DATE_STRING_REGEX = /^(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T\s]\d{1,2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:?\d{2})?)?|\d{1,2}\/\d{1,2}\/\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?|(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s+\d{1,2}\s+[A-Za-z]{3}\s+\d{4}\b.*)$/i;

function isDateLikeValue(value: unknown): boolean {
  if (value instanceof Date) {
    return !Number.isNaN(value.getTime());
  }

  if (typeof value !== 'string') {
    return false;
  }

  const trimmed = value.trim();
  return STRICT_DATE_STRING_REGEX.test(trimmed) && !Number.isNaN(Date.parse(trimmed));
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);
}
