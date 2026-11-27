import { fireEvent, within } from '@testing-library/dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDesigner, type DesignerInstance, type DesignerOptions } from '../designer';

describe('Phase 0 designer shell (pure JS)', () => {
  let host: HTMLDivElement | null = null;
  let instance: DesignerInstance | null = null;

  afterEach(() => {
    instance?.destroy();
    instance = null;
    host?.remove();
    host = null;
  });

  const mount = (options: DesignerOptions = {}) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    instance = createDesigner(host, options);
    return { host, instance, queries: within(host) };
  };

  it('renders shell regions', () => {
    const { queries } = mount();

    expect(queries.getByTestId('designer-quick-access')).toBeTruthy();
    expect(queries.getByTestId('designer-close-button')).toBeTruthy();
    expect(queries.getByTestId('designer-ribbon')).toBeTruthy();
    expect(queries.getByTestId('designer-left-panel')).toBeTruthy();
    expect(queries.getByTestId('designer-canvas-frame')).toBeTruthy();
    expect(queries.getByTestId('designer-property-grid')).toBeTruthy();
    expect(queries.getByTestId('designer-status-bar')).toBeTruthy();
  });

  it('localizes status bar copy to Chinese', () => {
    const { queries } = mount({ locale: 'zh-CN' });

    expect(queries.getByText('无选择')).toBeTruthy();
    expect(queries.getByText(/第 1 页，共 1 页/)).toBeTruthy();
    expect(queries.getAllByText(/边距/).length).toBeGreaterThan(0);
    expect(queries.getAllByText(/网格/).length).toBeGreaterThan(0);
    expect(queries.getByText('吸附开启')).toBeTruthy();
  });

  it('calls onClose from the quick access close button by default', () => {
    const onClose = vi.fn();
    const { queries } = mount({ onClose });

    fireEvent.click(queries.getByTestId('designer-close-button'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('hides the quick access close button when showClose is false', () => {
    const { queries } = mount({ showClose: false, onClose: () => undefined });

    expect(queries.queryByTestId('designer-close-button')).toBeNull();
  });
});
