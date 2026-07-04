import { useState, useMemo, useRef, useEffect, useCallback } from 'react';

interface UsePanelSearchOptions<T> {
  matchFn: (item: T, normalizedQuery: string) => boolean;
  debounceMs?: number;
}

interface UsePanelSearchReturn<T> {
  query: string;
  setQuery: (value: string) => void;
  debouncedQuery: string;
  filteredItems: T[];
}

export function usePanelSearch<T>(
  items: T[],
  options: UsePanelSearchOptions<T>,
): UsePanelSearchReturn<T> {
  const { matchFn, debounceMs = 150 } = options;
  const [query, setQueryRaw] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setQuery = useCallback((value: string) => {
    setQueryRaw(value);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setDebouncedQuery(value.trim().toLowerCase());
    }, debounceMs);
  }, [debounceMs]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const filteredItems = useMemo(() => {
    const q = debouncedQuery;
    if (!q) return items;
    return items.filter(item => matchFn(item, q));
  }, [items, debouncedQuery, matchFn]);

  return { query, setQuery, debouncedQuery, filteredItems };
}
