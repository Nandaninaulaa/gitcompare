'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { saveComparisonHistory } from '@/lib/comparison-history';
import { ComparisonResult } from '@/types/comparison';

interface UseComparisonReturn {
  result: ComparisonResult | null;
  loading: boolean;
  error: string | null;
  compare: (userA: string, userB: string) => Promise<void>;
  reset: () => void;
}

export function useComparison(): UseComparisonReturn {
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const activeRequestIdRef = useRef(0);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const compare = useCallback(async (userA: string, userB: string) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestId = ++activeRequestIdRef.current;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch(
        `/api/github/compare?userA=${encodeURIComponent(userA)}&userB=${encodeURIComponent(userB)}`,
        { signal: controller.signal }
      );

      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: 'Failed to compare users' }));
        throw new Error(data.error || `Failed to compare users (${res.status})`);
      }

      const data: ComparisonResult = await res.json();
      if (requestId === activeRequestIdRef.current) {
        setResult(data);
        saveComparisonHistory(data.userA.user.login, data.userB.user.login);
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return;
      }
      if (requestId === activeRequestIdRef.current) {
        setError(err instanceof Error ? err.message : 'An unexpected error occurred');
      }
    } finally {
      if (requestId === activeRequestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const reset = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    activeRequestIdRef.current += 1;
    setResult(null);
    setError(null);
    setLoading(false);
  }, []);

  return { result, loading, error, compare, reset };
}
