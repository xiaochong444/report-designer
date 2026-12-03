import type { DataField, DataGroupMeta, DataSource } from '@report-designer/core';

export interface FieldPathTreeNode {
  key: string;
  label: string;
  rawName: string;
  hasCustomLabel: boolean;
  description?: string;
  path: string;
  searchText: string;
  sourceId: string;
  field?: DataField;
  children?: FieldPathTreeNode[];
}

export function formatDataFieldExpression(sourceId: string, fieldName: string): string {
  if (sourceId && sourceId !== 'root' && !fieldName.startsWith(`${sourceId}.`)) {
    return `{${sourceId}.${fieldName}}`;
  }
  return `{${fieldName}}`;
}

export function formatDataFieldLabel(sourceId: string, fieldName: string): string {
  return sourceId === 'root' ? fieldName : `${sourceId}.${fieldName}`;
}

export function getDataSourceDisplayLabel(source: DataSource, fallbackRootLabel?: string): string {
  if (source.label && source.label.trim()) {
    return source.label.trim();
  }
  if (source.id === 'root' && (!source.name || source.name === 'root')) {
    return fallbackRootLabel ?? 'root';
  }
  return source.name || source.id;
}

export function getGroupMeta(
  dataSources: DataSource[],
  groupPath: string,
  sourceId?: string,
): DataGroupMeta | undefined {
  if (!groupPath) return undefined;
  const direct = dataSources.find(ds => ds.id === groupPath);
  if (direct && (direct.label || direct.description)) {
    return { label: direct.label, description: direct.description };
  }
  const preferred = sourceId ? dataSources.find(ds => ds.id === sourceId) : undefined;
  const candidates = preferred
    ? [preferred, ...dataSources.filter(ds => ds.id !== preferred.id)]
    : dataSources;
  for (const ds of candidates) {
    const meta = ds.groupDescriptions?.[groupPath];
    if (meta && (meta.label || meta.description)) {
      return meta;
    }
  }
  return undefined;
}

export function formatGroupDisplayLabel(
  dataSources: DataSource[],
  groupPath: string,
  sourceId?: string,
): string {
  const meta = getGroupMeta(dataSources, groupPath, sourceId);
  if (meta?.label && meta.label.trim() && meta.label.trim() !== groupPath) {
    return `${meta.label.trim()} (${groupPath})`;
  }
  return groupPath;
}

export function formatDataFieldDisplayName(
  field: Pick<DataField, 'name' | 'label'>,
  displayPath?: string,
): string {
  const fallback = displayPath ?? field.name;
  const trimmed = field.label?.trim();
  const leafName = field.name.split('.').at(-1) ?? field.name;
  if (trimmed && trimmed !== field.name && trimmed !== leafName) {
    return `${trimmed} (${fallback})`;
  }
  return fallback;
}

export function collectFieldGroupPaths(source: DataSource): string[] {
  const paths = new Set<string>();
  for (const field of source.schema ?? source.fields ?? []) {
    const segments = field.name.split('.').filter(Boolean);
    for (let i = 1; i < segments.length; i += 1) {
      paths.add(segments.slice(0, i).join('.'));
    }
  }
  for (const key of Object.keys(source.groupDescriptions ?? {})) {
    if (key.trim()) paths.add(key.trim());
  }
  return Array.from(paths).sort((a, b) => a.localeCompare(b));
}

export function buildFieldPathTree(source: DataSource): FieldPathTreeNode[] {
  const roots: FieldPathTreeNode[] = [];
  const rootBySegment = new Map<string, FieldPathTreeNode>();
  const sourceSearch = `${source.id} ${source.name ?? ''} ${source.label ?? ''} ${source.description ?? ''}`;

  for (const field of source.schema ?? source.fields ?? []) {
    const segments = field.name.split('.').filter(Boolean);
    if (segments.length === 0) {
      continue;
    }

    let siblings = roots;
    let siblingMap = rootBySegment;
    let currentPath = '';

    segments.forEach((segment, index) => {
      currentPath = currentPath ? `${currentPath}.${segment}` : segment;
      const isLeaf = index === segments.length - 1;
      const key = `${source.id}.${currentPath}`;
      let node = siblingMap.get(segment);

      if (!node) {
        const groupMeta = isLeaf ? undefined : source.groupDescriptions?.[currentPath];
        const customLabel = isLeaf ? field.label?.trim() : groupMeta?.label?.trim();
        const hasCustomLabel = Boolean(customLabel && customLabel !== segment && customLabel !== currentPath);
        const description = isLeaf ? field.description?.trim() : groupMeta?.description?.trim();
        node = {
          key,
          label: hasCustomLabel ? customLabel! : segment,
          rawName: segment,
          hasCustomLabel,
          description: description || undefined,
          path: currentPath,
          sourceId: source.id,
          searchText: `${sourceSearch} ${currentPath} ${customLabel ?? ''} ${description ?? ''} ${isLeaf ? (field.type ?? '') : ''}`.toLowerCase(),
          children: isLeaf ? undefined : [],
        };
        siblings.push(node);
        siblingMap.set(segment, node);
      }

      if (isLeaf) {
        const customLabel = field.label?.trim();
        const hasCustomLabel = Boolean(customLabel && customLabel !== segment && customLabel !== field.name);
        const description = field.description?.trim() || undefined;
        node.field = field;
        node.label = hasCustomLabel ? customLabel! : segment;
        node.rawName = segment;
        node.hasCustomLabel = hasCustomLabel;
        node.description = description;
        node.searchText = `${sourceSearch} ${field.name} ${customLabel ?? ''} ${description ?? ''} ${field.type ?? ''}`.toLowerCase();
        return;
      }

      node.children ??= [];
      const map = new Map(node.children.map(child => [child.path.split('.').at(-1) ?? child.path, child]));
      siblingMap = map;
      siblings = node.children;
    });
  }

  return roots;
}
