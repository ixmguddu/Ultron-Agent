'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  DEFAULT_WATCHLIST,
  generateId,
  loadChatHistory,
  loadMeetings,
  loadMemories,
  loadWatchlist,
  mergeNewMemories,
  saveChatHistory,
  saveMeetings,
  saveMemories,
  saveWatchlist,
} from '@/lib/memory-store';
import type {
  ChatMessage,
  GoogleAuthStatus,
  MeetingRecord,
  MemoryCategory,
  MemoryItem,
} from '@/types/ultron';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface UltronContextValue {
  memories: MemoryItem[];
  addMemory: (category: MemoryCategory, content: string, source?: MemoryItem['source']) => void;
  updateMemory: (id: string, category: MemoryCategory, content: string) => void;
  deleteMemory: (id: string) => void;
  addExtractedMemories: (
    items: Array<{ category: MemoryCategory; content: string }>,
    source?: MemoryItem['source']
  ) => MemoryItem[];
  chatHistory: ChatMessage[];
  appendChatMessage: (msg: ChatMessage) => void;
  updateChatMessage: (id: string, updater: (prev: ChatMessage) => ChatMessage) => void;
  clearChatHistory: () => void;
  watchlist: string[];
  setWatchlistItems: (items: string[]) => void;
  meetings: MeetingRecord[];
  addMeetingRecord: (record: MeetingRecord) => void;
  deleteMeetingRecord: (id: string) => void;
  authStatus: GoogleAuthStatus | null;
  refreshAuthStatus: () => Promise<void>;
  canInstallPwa: boolean;
  triggerInstallPwa: () => Promise<void>;
}

const UltronContext = createContext<UltronContextValue | null>(null);

export function UltronProvider({ children }: { children: React.ReactNode }) {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>(DEFAULT_WATCHLIST);
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [authStatus, setAuthStatus] = useState<GoogleAuthStatus | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as GoogleAuthStatus;
        setAuthStatus(data);
      }
    } catch {
      // Ignore network hiccup
    }
  }, []);

  useEffect(() => {
    const hydrateTimer = setTimeout(() => {
      setMemories(loadMemories());
      setChatHistory(loadChatHistory());
      setWatchlist(loadWatchlist());
      setMeetings(loadMeetings());
      setHydrated(true);
      void refreshAuthStatus();
    }, 0);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => {
      clearTimeout(hydrateTimer);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, [refreshAuthStatus]);

  useEffect(() => {
    if (!hydrated) return;
    saveMemories(memories);
  }, [memories, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveChatHistory(chatHistory);
  }, [chatHistory, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveWatchlist(watchlist);
  }, [watchlist, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveMeetings(meetings);
  }, [meetings, hydrated]);

  const addMemory = useCallback(
    (category: MemoryCategory, content: string, source: MemoryItem['source'] = 'manual') => {
      const clean = content.trim();
      if (!clean) return;
      const now = new Date().toISOString();
      setMemories((prev) => [
        {
          id: generateId('mem'),
          category,
          content: clean,
          source,
          createdAt: now,
          updatedAt: now,
        },
        ...prev,
      ]);
    },
    []
  );

  const updateMemory = useCallback(
    (id: string, category: MemoryCategory, content: string) => {
      const clean = content.trim();
      if (!clean) return;
      const now = new Date().toISOString();
      setMemories((prev) =>
        prev.map((m) => (m.id === id ? { ...m, category, content: clean, updatedAt: now } : m))
      );
    },
    []
  );

  const deleteMemory = useCallback((id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const addExtractedMemories = useCallback(
    (
      items: Array<{ category: MemoryCategory; content: string }>,
      source: MemoryItem['source'] = 'auto'
    ) => {
      let addedItems: MemoryItem[] = [];
      setMemories((prev) => {
        const res = mergeNewMemories(prev, items, source);
        addedItems = res.added;
        return res.updated;
      });
      return addedItems;
    },
    []
  );

  const appendChatMessage = useCallback((msg: ChatMessage) => {
    setChatHistory((prev) => [...prev, msg]);
  }, []);

  const updateChatMessage = useCallback(
    (id: string, updater: (prev: ChatMessage) => ChatMessage) => {
      setChatHistory((prev) => prev.map((m) => (m.id === id ? updater(m) : m)));
    },
    []
  );

  const clearChatHistory = useCallback(() => {
    setChatHistory([]);
  }, []);

  const setWatchlistItems = useCallback((items: string[]) => {
    const cleaned = items.map((i) => i.trim().toUpperCase()).filter(Boolean);
    setWatchlist(cleaned.length > 0 ? cleaned : DEFAULT_WATCHLIST);
  }, []);

  const addMeetingRecord = useCallback((record: MeetingRecord) => {
    setMeetings((prev) => [record, ...prev]);
  }, []);

  const deleteMeetingRecord = useCallback((id: string) => {
    setMeetings((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const triggerInstallPwa = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }, [installPrompt]);

  return (
    <UltronContext.Provider
      value={{
        memories,
        addMemory,
        updateMemory,
        deleteMemory,
        addExtractedMemories,
        chatHistory,
        appendChatMessage,
        updateChatMessage,
        clearChatHistory,
        watchlist,
        setWatchlistItems,
        meetings,
        addMeetingRecord,
        deleteMeetingRecord,
        authStatus,
        refreshAuthStatus,
        canInstallPwa: Boolean(installPrompt),
        triggerInstallPwa,
      }}
    >
      {children}
    </UltronContext.Provider>
  );
}

export function useUltron(): UltronContextValue {
  const ctx = useContext(UltronContext);
  if (!ctx) {
    throw new Error('useUltron must be used inside UltronProvider');
  }
  return ctx;
}
