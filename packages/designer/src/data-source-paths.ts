import type { DataField, DataSource } from '@report-designer/core';
import { formatGroupDisplayLabel } from './data-source-fields';

export interface ArrayPathOption {
  value: string;
  label: string;
}

export function getRootDataSource(dataSources: DataSource[]): DataSource | undefined {
  return dataSources.find(source => source.id === 'root') ?? dataSources[0];
}

export function getRootFields(dataSources: DataSource[]): DataField[] {
  const source = getRootDataSource(dataSources);
  const baseFields = source?.schema?.length ? source.schema : source?.fields ?? [];
  const calcFields: DataField[] = (dataSources ?? []).flatMap(ds =>
    (ds.calculatedColumns ?? []).map(col => ({
      id: col.id,
      name: col.name,
      path: col.name,
      type: col.type ?? 'number',
      label: col.label ?? col.name,
    })),
  );
  if (calcFields.length === 0) return baseFields;
  const seen = new Set(baseFields.map(f => f.name));
  return [...baseFields, ...calcFields.filter(f => !seen.has(f.name))];
}

export function getFieldsForPath(dataSources: DataSource[], arrayPath?: string): DataField[] {
  const fields = getRootFields(dataSources);
  const normalizedPath = normalizeArrayPath(arrayPath);
  if (!normalizedPath || normalizedPath === 'root') {
    return fields;
  }
  const directSource = dataSources.find(source => source.id === normalizedPath);
  if (directSource?.fields?.length || directSource?.schema?.length) {
    const directFields = directSource.schema?.length ? directSource.schema : directSource.fields ?? [];
    const directCalcs: DataField[] = (directSource.calculatedColumns ?? []).map(col => ({
      id: col.id,
      name: col.name,
      path: col.name,
      type: col.type ?? 'number',
      label: col.label ?? col.name,
    }));
    const combined = [...directFields, ...directCalcs.filter(c => !directFields.some(f => f.name === c.name))];
    if (combined.some(field => !field.name.startsWith(`${normalizedPath}.`))) {
      return combined;
    }
  }
  const prefix = `${normalizedPath}.`;
  const scopedFields = fields
    .filter(field => field.name.startsWith(prefix))
    .map(field => ({
      ...field,
      name: field.name.slice(prefix.length),
      path: field.path?.startsWith(prefix) ? field.path.slice(prefix.length) : field.path,
    }));
  const explicitScopedCalcs: DataField[] = (dataSources ?? []).flatMap(ds =>
    (ds.calculatedColumns ?? [])
      .filter(col => col.dataSourceId === normalizedPath)
      .map(col => {
        const cleanName = col.name.startsWith(prefix) ? col.name.slice(prefix.length) : col.name;
        return {
          id: col.id,
          name: cleanName,
          path: cleanName,
          type: col.type ?? 'number',
          label: col.label ?? cleanName,
        };
      }),
  );
  const seen = new Set(scopedFields.map(f => f.name));
  return [...scopedFields, ...explicitScopedCalcs.filter(f => !seen.has(f.name))];
}

export function createArrayPathOptions(
  dataSources: DataSource[],
  rowsByPath: Record<string, unknown[]> = {},
  existingPaths: string[] = [],
): ArrayPathOption[] {
  const paths = new Set<string>();
  Object.keys(rowsByPath).forEach(path => {
    if (path && path !== 'root') {
      paths.add(path);
    }
  });
  existingPaths.forEach(path => {
    if (path && path !== 'root') {
      paths.add(path);
    }
  });

  for (const field of getRootFields(dataSources)) {
    const segments = field.name.split('.').filter(Boolean);
    for (let length = 1; length < segments.length; length += 1) {
      const candidate = segments.slice(0, length).join('.');
      if (length === 1 || Object.prototype.hasOwnProperty.call(rowsByPath, candidate)) {
        paths.add(candidate);
      }
    }
  }

  return Array.from(paths)
    .sort((left, right) => left.localeCompare(right))
    .map(path => ({
      value: path,
      label: formatGroupDisplayLabel(dataSources, path),
    }));
}

function normalizeArrayPath(path?: string): string | undefined {
  if (!path) {
    return undefined;
  }
  return path.startsWith('root.') ? path.slice(5) : path;
}
