/* @vitest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import type { ReportComponent, TableComponent } from '@report-designer/core';
import { createDefaultTemplate } from '@report-designer/core';
import { Canvas } from '../components/Canvas';
import { DesignerPropertyPanel } from '../components/panels/DesignerPropertyPanel';
import { useDesignerStore } from '../store/designer-store';

vi.mock('@monaco-editor/react', () => ({
  default: (props: Record<string, unknown>) => (
    <textarea
      aria-label={props['aria-label'] as string}
      value={props.value as string}
      onChange={(event) => (props.onChange as (value: string | undefined) => void)(event.target.value)}
    />
  ),
}));

function tableComponent(): TableComponent {
  return {
    id: 'table-1',
    type: 'table',
    x: 10,
    y: 10,
    width: 90,
    height: 30,
    dataSource: 'orders',
    columns: [
      { id: 'c1', header: 'Name', field: 'name', width: 30, cellType: 'text' },
      { id: 'c2', header: 'Qty', field: 'qty', width: 30, cellType: 'text' },
      { id: 'c3', header: 'Amount', field: 'amount', width: 30, cellType: 'text' },
    ],
    rowCount: 3,
    columnCount: 3,
    canBreak: true,
    cells: [{ row: 1, column: 1, text: 'Subtotal' }],
    rowHeight: 8,
    showBorder: true,
  };
}

function loadWith(component: ReportComponent) {
  const template = createDefaultTemplate('Phase 34 Cell Selection');
  template.pages[0].bands.find(band => band.type === 'data')!.components.push(component);
  useDesignerStore.getState().loadTemplate(template);
}

function tableById(id = 'table-1') {
  return useDesignerStore.getState().template.pages[0].bands
    .flatMap(band => band.components)
    .find(component => component.id === id) as TableComponent;
}

function tableCell(row: number, column: number, id = 'table-1') {
  return tableById(id).rows?.[row]?.cells[column];
}

function clickCell(row: number, column: number, shiftKey = false) {
  const cell = screen.getByTestId(`designer-table-cell-${row}-${column}`);
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: vi.fn(() => cell),
  });
  fireEvent.mouseDown(cell, { button: 0, clientX: 20, clientY: 20, shiftKey });
}

function selectDisplay(label: string) {
  const target = screen.getByLabelText(label);
  return target.closest('.ant-select')?.querySelector('.ant-select-selection-item')?.textContent ?? '';
}

function openSelect(label: string) {
  const target = screen.getByLabelText(label);
  const formItem = target.closest('.ant-form-item');
  const trigger = (
    target.closest('.ant-select-selector')
    ?? target.closest('.ant-select')?.querySelector('.ant-select-selector')
    ?? target.parentElement?.querySelector('.ant-select-selector')
    ?? formItem?.querySelector('.ant-select-selector')
    ?? target
  ) as HTMLElement | null;
  if (!trigger) throw new Error(`Unable to find select trigger for ${label}`);
  fireEvent.mouseDown(trigger);
}

async function chooseSelectOption(label: string, optionText: string) {
  openSelect(label);
  fireEvent.click(await screen.findByText(optionText));
}

function segmentedSelectedCount(label: string) {
  const target = screen.getByLabelText(label);
  const root = target.closest('.ant-segmented');
  return root?.querySelectorAll('.ant-segmented-item-selected').length ?? 0;
}

function clickSegmentedItem(label: string, index: number) {
  const target = screen.getByLabelText(label);
  const root = target.closest('.ant-segmented');
  const item = root?.querySelectorAll<HTMLElement>('.ant-segmented-item')[index];
  if (!item) throw new Error(`Unable to find segmented item ${index} for ${label}`);
  fireEvent.click(item);
}

describe('phase 34 table cell selection', () => {
  it('selects a table cell and shows cell properties', () => {
    loadWith(tableComponent());
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);

    expect(useDesignerStore.getState().selectedTableCell).toMatchObject({
      tableId: 'table-1',
      startRow: 1,
      startColumn: 1,
      endRow: 1,
      endColumn: 1,
    });
    expect(screen.getByTestId('designer-table-cell-properties')).toBeInTheDocument();
    expect(screen.getByLabelText('文本内容')).toHaveValue('Subtotal');
  });

  it('extends selection to a rectangle with shift click', () => {
    loadWith(tableComponent());
    render(<Canvas />);

    clickCell(1, 0);
    clickCell(2, 2, true);

    expect(useDesignerStore.getState().selectedTableCell).toMatchObject({
      tableId: 'table-1',
      startRow: 1,
      startColumn: 0,
      endRow: 2,
      endColumn: 2,
    });
    expect(screen.getByTestId('designer-table-cell-2-2')).toHaveStyle({ backgroundColor: '#e6f4ff' });
  });

  it('updates selected table cell text from the property panel', () => {
    loadWith(tableComponent());
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);
    fireEvent.change(screen.getByLabelText('文本内容'), { target: { value: 'Total' } });

    expect(tableCell(1, 1)?.text).toBe('Total');
  });

  it('shows and updates the selected table cell column width from the property panel', () => {
    const table = tableComponent();
    table.rows = [
      {
        id: 'row_1',
        height: 8,
        cells: [
          { id: 'cell_1_1', text: 'Name' },
          { id: 'cell_1_2', text: 'Qty', width: 24 },
          { id: 'cell_1_3', text: 'Amount' },
        ],
      },
      {
        id: 'row_2',
        height: 8,
        cells: [
          { id: 'cell_2_1', text: 'A' },
          { id: 'cell_2_2', text: 'Subtotal' },
          { id: 'cell_2_3', text: '10' },
        ],
      },
    ];
    loadWith(table);
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);
    expect((screen.getByLabelText('列宽') as HTMLInputElement).value).toBe('');

    fireEvent.change(screen.getByLabelText('列宽'), { target: { value: '26' } });
    expect(tableCell(1, 1)?.width).toBe(26);

    clickCell(0, 1);
    expect((screen.getByLabelText('列宽') as HTMLInputElement).value).toBe('24.0');
  });

  it('edits selected table cell text inline from a canvas double click', async () => {
    loadWith(tableComponent());
    render(<Canvas />);

    fireEvent.doubleClick(screen.getByTestId('designer-table-cell-1-1'));

    const editor = await screen.findByLabelText('单元格文本');
    expect(editor).toHaveValue('Subtotal');
    fireEvent.change(editor, { target: { value: 'Inline Total' } });
    fireEvent.blur(editor);

    await waitFor(() => {
      expect(tableCell(1, 1)?.text).toBe('Inline Total');
      expect(screen.queryByLabelText('单元格文本')).not.toBeInTheDocument();
    });
  });

  it('opens the expression editor for selected table cell text', async () => {
    loadWith(tableComponent());
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);
    fireEvent.click(screen.getByRole('button', { name: '打开表达式编辑器：文本内容' }));
    fireEvent.change(await screen.findByLabelText('表达式'), {
      target: { value: '{orders.Total}' },
    });
    const confirmButton = document.querySelector('.ant-modal-footer .ant-btn-primary') as HTMLElement | null;
    if (!confirmButton) throw new Error('Expression editor confirm button was not found');
    fireEvent.click(confirmButton);

    await waitFor(() => expect(tableCell(1, 1)?.text).toBe('{orders.Total}'));
  });

  it('updates selected table cell appearance from the property panel', () => {
    loadWith(tableComponent());
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);
    fireEvent.change(screen.getByLabelText('边框宽度'), { target: { value: '0.4' } });
    fireEvent.change(screen.getByLabelText('上'), { target: { value: '2' } });

    expect(tableCell(1, 1)).toMatchObject({
      border: { width: 0.4 },
      padding: { top: 2 },
    });
  });

  it('toggles wrapping for the selected table cell from the property panel', () => {
    loadWith(tableComponent());
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);
    expect(screen.getByLabelText('自动换行')).not.toBeChecked();

    fireEvent.click(screen.getByLabelText('自动换行'));
    expect(tableCell(1, 1)?.wrap).toBe(true);

    fireEvent.click(screen.getByLabelText('自动换行'));
    expect(tableCell(1, 1)?.wrap).toBe(false);
  });

  it('shows unset table cell border and padding as blank editor defaults without writing inherited values', () => {
    loadWith(tableComponent());
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);

    expect(selectDisplay('边框样式')).toBe('');
    expect((screen.getByLabelText('边框宽度') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('上') as HTMLInputElement).value).toBe('');
    expect(screen.getByLabelText('边框上边')).not.toBeChecked();
    expect(screen.getByLabelText('边框右边')).not.toBeChecked();
    expect(screen.getByLabelText('边框下边')).not.toBeChecked();
    expect(screen.getByLabelText('边框左边')).not.toBeChecked();
    expect(screen.getByText('应用边')).toBeInTheDocument();
    expect(screen.queryByText('边框边')).not.toBeInTheDocument();
    expect(screen.getByTestId('border-editor-sides')).toHaveStyle({ flexWrap: 'nowrap' });
    expect(tableCell(1, 1)?.border).toBeUndefined();
    expect(tableCell(1, 1)?.padding).toBeUndefined();
  });

  it('shows inherited table cell typography and alignment as unset until edited locally', () => {
    loadWith({
      ...tableComponent(),
      font: { family: 'Arial', size: 12, color: '#334455' },
      textAlign: 'right',
      verticalAlign: 'bottom',
    } as TableComponent);
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);

    expect(selectDisplay('字体系列')).toBe('');
    expect((screen.getByLabelText('字号') as HTMLInputElement).value).toBe('');
    expect(screen.getByLabelText('字体颜色')).toHaveValue('');
    expect(screen.getByRole('button', { name: '加粗' })).not.toHaveClass('ant-btn-primary');
    expect(segmentedSelectedCount('水平对齐')).toBe(0);
    expect(segmentedSelectedCount('垂直对齐')).toBe(0);
    expect(tableCell(1, 1)?.font).toBeUndefined();
    expect(tableCell(1, 1)?.textAlign).toBeUndefined();
    expect(tableCell(1, 1)?.verticalAlign).toBeUndefined();

    fireEvent.change(screen.getByLabelText('字号'), { target: { value: '14' } });
    clickSegmentedItem('水平对齐', 1);
    clickSegmentedItem('垂直对齐', 1);

    expect(tableCell(1, 1)?.font).toEqual({ size: 14 });
    expect(tableCell(1, 1)?.textAlign).toBe('center');
    expect(tableCell(1, 1)?.verticalAlign).toBe('middle');
  });

  it('clears selected table cell font fields back to unset after editing', () => {
    loadWith(tableComponent());
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);
    fireEvent.change(screen.getByLabelText('字号'), { target: { value: '14' } });
    fireEvent.change(screen.getByLabelText('字体颜色'), { target: { value: '#112233' } });
    fireEvent.click(screen.getByRole('button', { name: '加粗' }));
    expect(tableCell(1, 1)?.font).toMatchObject({ size: 14, color: '#112233', bold: true });

    fireEvent.change(screen.getByLabelText('字号'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('字体颜色'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: '加粗' }));

    expect(tableCell(1, 1)?.font).toBeUndefined();
  });

  it('keeps inherited table row typography and alignment visually unset', () => {
    loadWith({
      ...tableComponent(),
      font: { family: 'Arial', size: 12, color: '#334455' },
      textAlign: 'right',
      verticalAlign: 'bottom',
    } as TableComponent);
    useDesignerStore.getState().selectTableRow({ tableId: 'table-1', bandId: useDesignerStore.getState().template.pages[0].bands.find(band => band.type === 'data')!.id, row: 1 });
    render(<DesignerPropertyPanel />);

    expect(selectDisplay('字体系列')).toBe('');
    expect((screen.getByLabelText('字号') as HTMLInputElement).value).toBe('');
    expect(screen.getByLabelText('字体颜色')).toHaveValue('');
    expect(segmentedSelectedCount('水平对齐')).toBe(0);
    expect(segmentedSelectedCount('垂直对齐')).toBe(0);
    expect(tableById().rows?.[1].font).toBeUndefined();
    expect(tableById().rows?.[1].textAlign).toBeUndefined();
    expect(tableById().rows?.[1].verticalAlign).toBeUndefined();
  });

  it('clears selected table cell padding back to unset after editing', () => {
    loadWith(tableComponent());
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);
    fireEvent.change(screen.getByLabelText('上'), { target: { value: '2' } });
    expect(tableCell(1, 1)?.padding).toMatchObject({ top: 2 });

    fireEvent.change(screen.getByLabelText('上'), { target: { value: '' } });
    expect(tableCell(1, 1)?.padding).toBeUndefined();
  });

  it('updates selected table cell border sides independently', () => {
    loadWith(tableComponent());
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);
    fireEvent.click(screen.getByLabelText('边框左边'));

    expect(tableCell(1, 1)?.border?.sides).toMatchObject({
      top: false,
      right: false,
      bottom: false,
      left: true,
    });
  });

  it('distinguishes inherited border from explicit no-border on selected table cells', async () => {
    loadWith({
      ...tableComponent(),
      border: { style: 'solid', width: 0.2, color: '#333333', sides: { top: true, right: true, bottom: true, left: true } },
    } as TableComponent);
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);
    expect(selectDisplay('边框样式')).toBe('');
    expect(tableCell(1, 1)?.border).toBeUndefined();

    await chooseSelectOption('边框样式', '无');

    expect(tableCell(1, 1)?.border).toMatchObject({
      style: 'none',
      width: 0,
      sides: { top: false, right: false, bottom: false, left: false },
    });
  });

  it('keeps the inherited border style and sides when only the width is edited', () => {
    loadWith({
      ...tableComponent(),
      border: { style: 'solid', width: 0.2, color: '#333333', sides: { top: true, right: true, bottom: true, left: true } },
    } as TableComponent);
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);
    fireEvent.change(screen.getByLabelText('边框宽度'), { target: { value: '0.6' } });

    expect(tableCell(1, 1)?.border).toMatchObject({
      style: 'solid',
      width: 0.6,
      color: '#333333',
      sides: { top: true, right: true, bottom: true, left: true },
    });
  });

  it('produces a visible border when a style is picked on an inheriting cell', async () => {
    loadWith(tableComponent());
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(0, 0);
    await chooseSelectOption('边框样式', '实线');

    const border = tableCell(0, 0)?.border;
    expect(border?.style).toBe('solid');
    expect(border?.width).toBeGreaterThan(0);
    expect(border?.sides).toMatchObject({ top: true, right: true, bottom: true, left: true });
  });

  it('resets a customized cell border back to inherited', () => {
    loadWith({
      ...tableComponent(),
      border: { style: 'solid', width: 0.2, color: '#333333', sides: { top: true, right: true, bottom: true, left: true } },
    } as TableComponent);
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);
    fireEvent.change(screen.getByLabelText('边框宽度'), { target: { value: '0.6' } });
    expect(tableCell(1, 1)?.border).toBeTruthy();

    fireEvent.click(screen.getByLabelText('继承'));

    expect(tableCell(1, 1)?.border).toBeUndefined();
  });

  it('explains that top and left edges belong to neighbouring cells only for inner cells', () => {
    loadWith({
      ...tableComponent(),
      border: { style: 'solid', width: 0.2, color: '#333333', sides: { top: true, right: true, bottom: true, left: true } },
    } as TableComponent);
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    const hint = '内部单元格的上/左边框由相邻单元格的下/右边框绘制，需调整请选中相邻单元格';
    clickCell(1, 1);
    expect(screen.getByText(hint)).toBeInTheDocument();

    clickCell(0, 0);
    expect(screen.queryByText(hint)).not.toBeInTheDocument();
  });

  it('updates selected table row border sides independently', () => {
    loadWith(tableComponent());
    useDesignerStore.getState().selectTableRow({ tableId: 'table-1', bandId: useDesignerStore.getState().template.pages[0].bands.find(band => band.type === 'data')!.id, row: 1 });
    render(<DesignerPropertyPanel />);

    fireEvent.click(screen.getByLabelText('边框上边'));

    expect(tableById().rows?.[1].border?.sides).toMatchObject({
      top: true,
      right: false,
      bottom: false,
      left: false,
    });
  });

  it('renders selected table cell styles on the design canvas', () => {
    loadWith({
      ...tableComponent(),
      cells: [{
        row: 1,
        column: 1,
        text: 'Styled',
        backgroundColor: '#fffbe6',
        textAlign: 'right',
        verticalAlign: 'middle',
        padding: { top: 1, right: 2, bottom: 1, left: 3 },
        border: { style: 'dashed', width: 0.4, color: '#faad14', sides: { top: true, right: true, bottom: true, left: true } },
      }],
    } as TableComponent);
    render(<Canvas />);

    expect(screen.getByTestId('designer-table-cell-1-1')).toHaveStyle({
      backgroundColor: '#fffbe6',
      textAlign: 'right',
      alignItems: 'center',
    });
    expect(screen.getByTestId('designer-table-border-line-1-1-right')).toHaveStyle({
      borderLeftStyle: 'dashed',
      borderLeftColor: '#faad14',
      zIndex: '3',
    });
    expect(screen.getByTestId('designer-table-border-line-1-1-bottom')).toHaveStyle({
      borderTopStyle: 'dashed',
      borderTopColor: '#faad14',
      zIndex: '3',
    });
  });

  it('applies cell appearance updates to every selected cell in the range', () => {
    loadWith(tableComponent());
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 0);
    clickCell(2, 2, true);
    fireEvent.change(screen.getByLabelText('边框宽度'), { target: { value: '0.5' } });

    const updatedCells = tableById().rows
      ?.flatMap((row, rowIndex) => row.cells.map((cell, columnIndex) => ({ cell, key: `${rowIndex}-${columnIndex}` })))
      .filter(item => item.cell.border?.width === 0.5)
      .map(item => item.key)
      .sort();
    expect(updatedCells).toEqual([
      '1-0',
      '1-1',
      '1-2',
      '2-0',
      '2-1',
      '2-2',
    ]);
  });

  it('updates selected table cell font from the property panel', () => {
    loadWith(tableComponent());
    render(
      <>
        <Canvas />
        <DesignerPropertyPanel />
      </>,
    );

    clickCell(1, 1);
    fireEvent.change(screen.getByLabelText('字号'), { target: { value: '14' } });
    fireEvent.change(screen.getByLabelText('字体颜色'), { target: { value: '#112233' } });
    fireEvent.click(screen.getByRole('button', { name: '加粗' }));
    fireEvent.click(screen.getByRole('button', { name: '斜体' }));
    fireEvent.click(screen.getByRole('button', { name: '下划线' }));
    fireEvent.click(screen.getByRole('button', { name: '删除线' }));

    expect(tableCell(1, 1)?.font).toMatchObject({
      size: 14,
      color: '#112233',
      bold: true,
      italic: true,
      underline: true,
      strikethrough: true,
    });
  });
});
