/* @vitest-environment jsdom */
import { renderHook, act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePanelSearch } from '../components/panels/usePanelSearch';

describe('usePanelSearch', () => {
  const items = ['Apple', 'Banana', 'Cherry', 'Date'];

  const matchFn = (item: string, query: string) => {
    return item.toLowerCase().includes(query);
  };

  it('returns all items when query is empty', () => {
    const { result } = renderHook(() =>
      usePanelSearch(items, { matchFn })
    );

    expect(result.current.query).toBe('');
    expect(result.current.debouncedQuery).toBe('');
    expect(result.current.filteredItems).toEqual(items);
  });

  it('updates query immediately', () => {
    const { result } = renderHook(() =>
      usePanelSearch(items, { matchFn })
    );

    act(() => {
      result.current.setQuery('app');
    });

    expect(result.current.query).toBe('app');
  });

  it('debounces query and filters items', async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() =>
      usePanelSearch(items, { matchFn, debounceMs: 150 })
    );

    act(() => {
      result.current.setQuery('  APPLE  ');
    });

    expect(result.current.query).toBe('  APPLE  ');
    expect(result.current.debouncedQuery).toBe('');
    expect(result.current.filteredItems).toEqual(items);

    act(() => {
      vi.advanceTimersByTime(150);
    });

    expect(result.current.debouncedQuery).toBe('apple');
    expect(result.current.filteredItems).toEqual(['Apple']);

    vi.useRealTimers();
  });

  it('clears previous timeout on rapid typing', async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() =>
      usePanelSearch(items, { matchFn, debounceMs: 150 })
    );

    act(() => {
      result.current.setQuery('a');
    });

    act(() => {
      vi.advanceTimersByTime(100);
    });

    act(() => {
      result.current.setQuery('ap');
    });

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(result.current.debouncedQuery).toBe('');

    act(() => {
      vi.advanceTimersByTime(50);
    });

    expect(result.current.debouncedQuery).toBe('ap');
    expect(result.current.filteredItems).toEqual(['Apple']);

    vi.useRealTimers();
  });

  it('handles empty items array', () => {
    const { result } = renderHook(() =>
      usePanelSearch([], { matchFn })
    );

    expect(result.current.filteredItems).toEqual([]);
  });

  it('uses custom debounceMs', async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() =>
      usePanelSearch(items, { matchFn, debounceMs: 300 })
    );

    act(() => {
      result.current.setQuery('ban');
    });

    act(() => {
      vi.advanceTimersByTime(299);
    });

    expect(result.current.debouncedQuery).toBe('');

    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(result.current.debouncedQuery).toBe('ban');
    expect(result.current.filteredItems).toEqual(['Banana']);

    vi.useRealTimers();
  });
});
