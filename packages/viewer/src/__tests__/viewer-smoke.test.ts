import { describe, expect, it } from 'vitest';
import { createViewer, mountViewer } from '../components/viewer';
import { exportToPDF, printReport } from '../export';

describe('Viewer package smoke test', () => {
  it('exports the pure-JS viewer and report actions', () => {
    expect(typeof createViewer).toBe('function');
    expect(typeof mountViewer).toBe('function');
    expect(typeof exportToPDF).toBe('function');
    expect(typeof printReport).toBe('function');
  });
});
