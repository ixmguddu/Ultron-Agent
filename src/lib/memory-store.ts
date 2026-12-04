import type { ChatMessage, MeetingRecord, MemoryCategory, MemoryItem } from '@/types/ultron';

const MEMORY_KEY = 'ultron_memories_v1';
const CHAT_KEY = 'ultron_chat_history_v1';
const WATCHLIST_KEY = 'ultron_watchlist_v1';
const MEETINGS_KEY = 'ultron_meetings_v1';

export const DEFAULT_WATCHLIST = ['RELIANCE.NS', 'TCS.NS', 'HDFCBANK.NS', 'NVDA', 'AAPL'];

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function loadMemories(): MemoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MEMORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMemories(memories: MemoryItem[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(MEMORY_KEY, JSON.stringify(memories));
}

export function mergeNewMemories(
  existing: MemoryItem[],
  incoming: Array<{ category: MemoryCategory; content: string }>,
  source: MemoryItem['source'] = 'auto'
): { updated: MemoryItem[]; added: MemoryItem[] } {
  const now = new Date().toISOString();
  const next = [...existing];
  const added: MemoryItem[] = [];

  for (const item of incoming) {
    const clean = item.content.trim();
    if (!clean) continue;
    const duplicate = next.find(
      (m) => m.content.toLowerCase() === clean.toLowerCase()
    );
    if (duplicate) continue;

    const created: MemoryItem = {
      id: generateId('mem'),
      category: item.category || 'general',
      content: clean,
      source,
      createdAt: now,
      updatedAt: now,
    };
    next.unshift(created);
    added.push(created);
  }

  return { updated: next, added };
}

/**
 * Selects the most relevant memories for a given prompt plus core identity/preference facts.
 * Ensures relevant memories are always sent with every request without bloating tokens.
 */
export function selectRelevantMemories(
  memories: MemoryItem[],
  query: string,
  limit = 25
): MemoryItem[] {
  if (memories.length <= limit) return memories;

  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);

  const scored = memories.map((mem) => {
    let score = 0;
    if (mem.category === 'name' || mem.category === 'preferences' || mem.category === 'goals') {
      score += 3;
    }
    if (mem.category === 'tasks') score += 2;

    const lower = mem.content.toLowerCase();
    for (const token of tokens) {
      if (lower.includes(token)) score += 4;
    }
    return { mem, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.mem);
}

export function loadChatHistory(): ChatMessage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CHAT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveChatHistory(messages: ChatMessage[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(CHAT_KEY, JSON.stringify(messages.slice(-80)));
}

export function loadWatchlist(): string[] {
  if (typeof window === 'undefined') return DEFAULT_WATCHLIST;
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    if (!raw) return DEFAULT_WATCHLIST;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_WATCHLIST;
  } catch {
    return DEFAULT_WATCHLIST;
  }
}

export function saveWatchlist(watchlist: string[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
}

export function loadMeetings(): MeetingRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MEETINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMeetings(meetings: MeetingRecord[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(MEETINGS_KEY, JSON.stringify(meetings.slice(0, 40)));
}
