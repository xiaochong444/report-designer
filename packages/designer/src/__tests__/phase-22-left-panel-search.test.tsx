/* @vitest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { createDefaultTemplate, type ReportComponent, type ReportTemplate } from '@report-designer/core';
import { Designer } from '../components/Designer';

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

Object.defineProperty(window, 'ResizeObserver', {
  writable: true,
  value: ResizeObserverMock,
});

function textComponent(id: string, name: string): ReportComponent {
  return {
    id,
    name,
    type: 'text',
    x: 0,
    y: 0,
    width: 40,
    height: 8,
    text: name,
    font: { family: 'Arial', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#000000' },
    textAlign: 'left',
    verticalAlign: 'top',
    border: { style: 'none', width: 0, color: '#000000', sides: { top: false, right: false, bottom: false, left: false } },
    canGrow: false,
    canShrink: false,
  } as ReportComponent;
}

function makeTemplate(): ReportTemplate {
  const template = createDefaultTemplate('Grouped Employees');
  template.dataSources = [{
    id: 'root',
    name: 'root',
    type: 'json',
    schema: [
      { name: 'employees.name', type: 'string' },
      { name: 'employees.department', type: 'string' },
      { name: 'employees.salary', type: 'number', label: 'Annual Pay' },
    ],
  }];
  const dataBand = template.pages[0].bands.find(band => band.type === 'data')!;
  const footerBand = template.pages[0].bands.find(band => band.type === 'pageFooter')!;
  dataBand.components = [textComponent('text-revenue', 'RevenueText')];
  footerBand.components = [textComponent('text-footer', 'FooterText')];
  return template;
}

function expectAntdSearch(input: HTMLElement) {
  const searchRoot = input.closest('.ant-input-search');
  expect(searchRoot).toBeTruthy();
  expect(searchRoot).toHaveClass('rd-panel-search');
  expect(searchRoot?.querySelector('.ant-input-search-btn')).toBeTruthy();
}

describe('Phase 22 left panel search consistency', () => {
  it('uses the shared search shell for components, dictionary, and report tree', async () => {
    render(<Designer template={makeTemplate()} locale="en-US" />);

    expectAntdSearch(await screen.findByPlaceholderText('Search report tree'));

    fireEvent.click(screen.getByRole('tab', { name: /Components/ }));
    expectAntdSearch(await screen.findByPlaceholderText('Search components'));

    fireEvent.click(screen.getByRole('tab', { name: /Dictionary/ }));
    expectAntdSearch(await screen.findByPlaceholderText('Search data sources and fields'));
  });

  it('filters report tree nodes by band and component names while keeping ancestors visible', async () => {
    render(<Designer template={makeTemplate()} locale="en-US" />);

    const reportTree = await screen.findByTestId('report-tree');
    const search = screen.getByPlaceholderText('Search report tree');

    fireEvent.change(search, { target: { value: 'RevenueText' } });

    expect(await screen.findByTestId('report-tree-component-text-revenue')).toBeInTheDocument();
    expect(within(reportTree).getByText('DataBand1')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByTestId('report-tree-component-text-footer')).not.toBeInTheDocument();
    });

    fireEvent.change(search, { target: { value: 'PageFooterBand1' } });

    expect(await screen.findByTestId('report-tree-component-text-footer')).toBeInTheDocument();
    expect(within(reportTree).getByText('PageFooterBand1')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByTestId('report-tree-component-text-revenue')).not.toBeInTheDocument();
    });
  });

  it('keeps dictionary display-name filtering with the shared search shell', async () => {
    render(<Designer template={makeTemplate()} locale="en-US" />);

    fireEvent.click(screen.getByRole('tab', { name: /Dictionary/ }));
    const search = await screen.findByPlaceholderText('Search data sources and fields');
    fireEvent.change(search, { target: { value: 'employees' } });

    await waitFor(() => {
      expect(screen.getByText('employees')).toBeInTheDocument();
      expect(screen.queryByText('Staff Records [employees]')).not.toBeInTheDocument();
      expect(screen.getByText('Annual Pay')).toBeInTheDocument();
    });

    fireEvent.change(search, { target: { value: 'Annual Pay' } });

    await waitFor(() => {
      expect(screen.getByText('Annual Pay')).toBeInTheDocument();
      expect(screen.queryByText('department')).not.toBeInTheDocument();
    });
    expect(search.closest('.rd-panel-search')).toBeTruthy();
  });

  it('keeps the dictionary tree collapsed by default and expands search results', async () => {
    render(<Designer template={makeTemplate()} locale="en-US" />);

    fireEvent.click(screen.getByRole('tab', { name: /Dictionary/ }));
    const dictionary = await screen.findByTestId('dictionary-tree');
    const search = await screen.findByPlaceholderText('Search data sources and fields');

    expect(within(dictionary).getByText('Data sources')).toBeInTheDocument();
    expect(within(dictionary).getByText('System variables')).toBeInTheDocument();
    expect(within(dictionary).queryByText('Staff Records [employees]')).not.toBeInTheDocument();
    expect(within(dictionary).queryByText('Annual Pay')).not.toBeInTheDocument();
    expect(within(dictionary).queryByText('{Now}')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'Annual Pay' } });

    await waitFor(() => {
      expect(within(dictionary).getByText('Annual Pay')).toBeInTheDocument();
    });
  });

  it('renders inferred object fields as one nested JSON tree without showing nested arrays as data sources', async () => {
    const template = createDefaultTemplate('Nested Dictionary');
    template.dataSources = [
      {
        id: 'root',
        name: 'root',
        type: 'json',
        fields: [
          { name: 'orderNo', type: 'string' },
          { name: 'customer.name', type: 'string' },
          { name: 'items.product.name', type: 'string' },
          { name: 'items.product.code', type: 'string' },
          { name: 'items.qty', type: 'number' },
        ],
      },
    ] as any;

    render(<Designer template={template} locale="en-US" />);

    fireEvent.click(screen.getByRole('tab', { name: /Dictionary/ }));
    const dictionary = await screen.findByTestId('dictionary-tree');
    const search = await screen.findByPlaceholderText('Search data sources and fields');

    expect(within(dictionary).queryByText('root [root]')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'items' } });
    await waitFor(() => {
      expect(within(dictionary).getByText('items')).toBeInTheDocument();
    });
    expect(within(dictionary).queryByText('items [items]')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'customer' } });
    await waitFor(() => {
      expect(within(dictionary).getByText('customer')).toBeInTheDocument();
    });

    fireEvent.change(search, { target: { value: 'product' } });
    await waitFor(() => {
      expect(within(dictionary).getByText('product')).toBeInTheDocument();
    });
    expect(within(dictionary).queryByText('product.name')).not.toBeInTheDocument();
  });

  it('uses the same expression catalog as the expression editor', async () => {
    render(
      <Designer
        template={makeTemplate()}
        locale="en-US"
        expressionExtensions={{
          functions: [
            {
              name: 'DISCOUNT',
              category: 'money',
              description: {
                'zh-CN': '按折扣率计算金额',
                'en-US': 'Calculates discounted amount.',
              },
              signature: 'DISCOUNT(price, rate)',
              detail: 'DISCOUNT(price, rate)',
              insertText: 'DISCOUNT(${1:price}, ${2:rate})',
              examples: ['DISCOUNT({items.salesAmount}, 0.9)'],
              evaluate: ([price, rate]) => Number(price) * Number(rate),
            },
          ],
        }}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /Dictionary/ }));
    const dictionary = await screen.findByTestId('dictionary-tree');
    const search = await screen.findByPlaceholderText('Search data sources and fields');

    fireEvent.change(search, { target: { value: 'Now' } });
    await waitFor(() => {
      expect(within(dictionary).getByText('{Now}')).toBeInTheDocument();
    });

    fireEvent.change(search, { target: { value: 'ReportName' } });
    await waitFor(() => {
      expect(within(dictionary).getByText('{ReportName}')).toBeInTheDocument();
    });

    fireEvent.change(search, { target: { value: 'DATEADD' } });
    await waitFor(() => {
      expect(within(dictionary).getByText('Date')).toBeInTheDocument();
      expect(within(dictionary).getByText('DATEADD')).toBeInTheDocument();
    });

    fireEvent.change(search, { target: { value: 'DISCOUNT' } });
    await waitFor(() => {
      expect(within(dictionary).getByText('Money uppercase')).toBeInTheDocument();
      expect(within(dictionary).getByText('DISCOUNT')).toBeInTheDocument();
    });

    fireEvent.change(search, { target: { value: 'N2' } });
    await waitFor(() => {
      expect(within(dictionary).getByText('FORMAT("N2", value)')).toBeInTheDocument();
    });
  });
});
