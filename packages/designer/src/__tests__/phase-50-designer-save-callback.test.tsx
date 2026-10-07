import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createDefaultTemplate } from '@report-designer/core';
import { describe, expect, it, vi } from 'vitest';
import { Designer } from '../components/Designer';

function readBlobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

function captureJsonDownloads() {
  const blobs = new Map<string, Blob>();
  const downloads: { fileName: string; text: () => Promise<string> }[] = [];
  const descriptors = [
    Object.getOwnPropertyDescriptor(URL, 'createObjectURL'),
    Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL'),
  ];
  let counter = 0;

  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: (blob: Blob) => {
      counter += 1;
      const url = `blob:designer/${counter}`;
      blobs.set(url, blob);
      return url;
    },
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: () => {},
  });

  const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    const blob = blobs.get(this.getAttribute('href') ?? '');
    downloads.push({ fileName: this.download, text: () => readBlobText(blob as Blob) });
  });

  return {
    downloads,
    restore: () => {
      clickSpy.mockRestore();
      ['createObjectURL', 'revokeObjectURL'].forEach((key, index) => {
        const descriptor = descriptors[index];
        if (descriptor) Object.defineProperty(URL, key, descriptor);
        else Reflect.deleteProperty(URL, key);
      });
    },
  };
}

describe('Phase 50 designer save callback', () => {
  it('calls host onSave from the built-in quick access save button', async () => {
    const template = createDefaultTemplate('Callback Save');
    const onSave = vi.fn();

    render(<Designer template={template} locale="en-US" onSave={onSave} />);

    await waitFor(() => {
      expect(screen.getByTestId('designer-quick-access')).toHaveTextContent('Callback Save');
    });
    const quickAccess = screen.getByTestId('designer-quick-access');
    const saveButton = quickAccess.querySelector('svg[data-icon="save"]')?.closest('button');
    expect(saveButton).toBeTruthy();

    fireEvent.click(saveButton as HTMLButtonElement);

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0].name).toBe('Callback Save');
  });

  it('downloads the template as JSON from every save-as button without calling onSave', async () => {
    const capture = captureJsonDownloads();
    const onSave = vi.fn();

    try {
      render(<Designer template={createDefaultTemplate('Local Copy')} locale="en-US" onSave={onSave} />);
      await waitFor(() => expect(screen.getByTestId('designer-quick-access')).toHaveTextContent('Local Copy'));

      const saveAsButtons = screen.getAllByRole('button', { name: 'Save as JSON' });
      expect(saveAsButtons).toHaveLength(2);

      saveAsButtons.forEach((button) => fireEvent.click(button));

      expect(capture.downloads.map(item => item.fileName)).toEqual(['Local Copy.json', 'Local Copy.json']);
      expect(JSON.parse(await capture.downloads[0].text()).name).toBe('Local Copy');
      expect(onSave).not.toHaveBeenCalled();
    } finally {
      capture.restore();
    }
  });

  it('falls back to a local JSON download from the save button when the host has no onSave', async () => {
    const capture = captureJsonDownloads();

    try {
      render(<Designer template={createDefaultTemplate('No Host')} locale="en-US" />);
      await waitFor(() => expect(screen.getByTestId('designer-quick-access')).toHaveTextContent('No Host'));

      const saveButton = screen.getByTestId('designer-quick-access').querySelector('svg[data-icon="save"]')?.closest('button');
      fireEvent.click(saveButton as HTMLButtonElement);

      expect(capture.downloads.map(item => item.fileName)).toEqual(['No Host.json']);
      expect(JSON.parse(await capture.downloads[0].text()).name).toBe('No Host');
    } finally {
      capture.restore();
    }
  });
});
