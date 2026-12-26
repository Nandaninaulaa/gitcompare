'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { LeaderboardEntry } from '@/types/analytics';
import {
  getLeaderboard,
  addToLeaderboard,
  removeFromLeaderboard,
  clearLeaderboard,
} from '@/services/analytics-service';
import {
  fetchRefreshedLeaderboardEntry,
  pruneCompareSelection,
  toggleCompareSelection,
} from '@/lib/leaderboard-actions';

export type LeaderboardSortField = keyof LeaderboardEntry;
export type LeaderboardSortDirection = 'asc' | 'desc';

export function useLeaderboard() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [sortBy, setSortBy] = useState<LeaderboardSortField>('score');
  const [sortDirection, setSortDirection] = useState<LeaderboardSortDirection>('desc');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [refreshingUsers, setRefreshingUsers] = useState<Record<string, boolean>>({});
  const [refreshErrors, setRefreshErrors] = useState<Record<string, string>>({});
  const [refreshAllActive, setRefreshAllActive] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const controllersRef = useRef<Set<AbortController>>(new Set());

  useEffect(() => {
    // Load after mount so the first client render matches the server HTML.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is unavailable during SSR
    setEntries(getLeaderboard());
  }, []);

  useEffect(() => {
    const controllers = controllersRef.current;
    return () => {
      for (const controller of controllers) {
        controller.abort();
      }
      controllers.clear();
    };
  }, []);

  const add = useCallback((entry: LeaderboardEntry) => {
    const updated = addToLeaderboard(entry);
    setEntries(updated);
  }, []);

  const remove = useCallback((username: string) => {
    const updated = removeFromLeaderboard(username);
    setEntries(updated);
    setSelectedUsers((prev) => pruneCompareSelection(prev, updated.map((e) => e.username)));
    setRefreshErrors((prev) => {
      const next = { ...prev };
      delete next[username];
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    const updated = clearLeaderboard();
    setEntries(updated);
    setSelectedUsers([]);
    setRefreshErrors({});
    setStatusMessage('Cleared all saved leaderboard profiles.');
  }, []);

  const toggleSelection = useCallback((username: string) => {
    setSelectedUsers((prev) => {
      const next = toggleCompareSelection(prev, username);
      if (next === prev && !prev.some((u) => u.toLowerCase() === username.toLowerCase())) {
        setStatusMessage('You can select up to 2 developers to compare.');
      } else {
        setStatusMessage(`${next.length} of 2 developers selected for comparison.`);
      }
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedUsers([]);
    setStatusMessage('Selection cleared.');
  }, []);

  const refreshEntry = useCallback(async (username: string): Promise<boolean> => {
    const controller = new AbortController();
    controllersRef.current.add(controller);
    setRefreshingUsers((prev) => ({ ...prev, [username]: true }));
    setRefreshErrors((prev) => {
      const next = { ...prev };
      delete next[username];
      return next;
    });

    try {
      const refreshed = await fetchRefreshedLeaderboardEntry(username, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return false;
      const updated = addToLeaderboard(refreshed);
      setEntries(updated);
      setStatusMessage(`Refreshed @${refreshed.username} (score ${refreshed.score}).`);
      return true;
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return false;
      }
      const message = err instanceof Error ? err.message : `Failed to refresh @${username}.`;
      setRefreshErrors((prev) => ({ ...prev, [username]: message }));
      setStatusMessage(`Could not refresh @${username}: ${message}`);
      return false;
    } finally {
      controllersRef.current.delete(controller);
      if (!controller.signal.aborted) {
        setRefreshingUsers((prev) => {
          const next = { ...prev };
          delete next[username];
          return next;
        });
      }
    }
  }, []);

  const refreshAll = useCallback(async () => {
    if (refreshAllActive || entries.length === 0) return;
    setRefreshAllActive(true);
    let succeeded = 0;
    let failed = 0;
    const usernames = entries.map((e) => e.username);
    try {
      for (const username of usernames) {
        const ok = await refreshEntry(username);
        if (ok) succeeded += 1;
        else failed += 1;
      }
      setStatusMessage(
        failed > 0
          ? `Refreshed ${succeeded} of ${usernames.length} profiles (${failed} failed).`
          : `Refreshed all ${succeeded} saved profiles.`,
      );
    } finally {
      setRefreshAllActive(false);
    }
  }, [entries, refreshAllActive, refreshEntry]);

  const toggleSortDirection = useCallback(() => {
    setSortDirection((current) => (current === 'desc' ? 'asc' : 'desc'));
  }, []);

  const sorted = [...entries].sort((a, b) => {
    const valA = a[sortBy];
    const valB = b[sortBy];
    let comparison = 0;

    if (typeof valA === 'number' && typeof valB === 'number') {
      comparison = valA - valB;
    } else {
      comparison = String(valA).localeCompare(String(valB));
    }

    return sortDirection === 'asc' ? comparison : -comparison;
  });

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filtered = normalizedQuery
    ? sorted.filter((e) => e.username.toLowerCase().includes(normalizedQuery))
    : sorted;

  return {
    entries: filtered,
    savedEntries: sorted,
    add,
    remove,
    clear,
    sortBy,
    setSortBy,
    sortDirection,
    setSortDirection,
    toggleSortDirection,
    searchQuery,
    setSearchQuery,
    selectedUsers,
    toggleSelection,
    clearSelection,
    refreshEntry,
    refreshAll,
    refreshingUsers,
    refreshErrors,
    refreshAllActive,
    statusMessage,
    total: entries.length,
  };
}
