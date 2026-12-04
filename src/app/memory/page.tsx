'use client';

import React, { useMemo, useState } from 'react';
import {
  BrainCircuit,
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useUltron } from '@/components/UltronProvider';
import type { MemoryCategory } from '@/types/ultron';

const CATEGORIES: Array<{ value: MemoryCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'name', label: 'Name' },
  { value: 'goals', label: 'Goals' },
  { value: 'preferences', label: 'Preferences' },
  { value: 'people', label: 'People' },
  { value: 'tasks', label: 'Tasks' },
  { value: 'meetings', label: 'Meetings' },
  { value: 'general', label: 'General' },
];

export default function MemoryPage() {
  const { memories, addMemory, updateMemory, deleteMemory } = useUltron();

  const [filterCat, setFilterCat] = useState<MemoryCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [newCat, setNewCat] = useState<MemoryCategory>('preferences');
  const [newContent, setNewContent] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCat, setEditCat] = useState<MemoryCategory>('general');
  const [editContent, setEditContent] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return memories.filter((m) => {
      if (filterCat !== 'all' && m.category !== filterCat) return false;
      if (q && !m.content.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [memories, filterCat, search]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    addMemory(newCat, newContent, 'manual');
    setNewContent('');
  };

  const startEdit = (id: string, category: MemoryCategory, content: string) => {
    setEditingId(id);
    setEditCat(category);
    setEditContent(content);
  };

  const saveEdit = () => {
    if (!editingId || !editContent.trim()) return;
    updateMemory(editingId, editCat, editContent);
    setEditingId(null);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-[#ff3046]" />
            <h1 className="font-[family-name:var(--font-orbitron)] text-xl font-bold tracking-wider text-white">
              MEMORY MATRIX
            </h1>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Facts Ultron remembers about you. Relevant memories are injected into every request.
          </p>
        </div>
        <span className="rounded-full border border-[#00f0ff]/30 bg-[#00f0ff]/10 px-3 py-1 font-mono text-xs text-[#00f0ff]">
          {memories.length} STORED
        </span>
      </div>

      {/* Add Memory Form */}
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-white/15 bg-zinc-950/80 p-4 space-y-3"
      >
        <div className="font-mono text-[11px] uppercase tracking-widest text-zinc-400">
          Add Memory Manually
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={newCat}
            onChange={(e) => setNewCat(e.target.value as MemoryCategory)}
            className="rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-zinc-200 focus:border-[#00f0ff]/60 focus:outline-none"
          >
            {CATEGORIES.filter((c) => c.value !== 'all').map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="e.g. My name is Narendra, I prefer concise Hinglish briefs..."
            className="flex-1 rounded-xl border border-white/15 bg-black px-3.5 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-[#ff3046]/60 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newContent.trim()}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#ff3046] px-4 py-2 text-xs font-semibold text-white hover:bg-[#ff475b] disabled:opacity-40 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Save
          </button>
        </div>
      </form>

      {/* Search & Category Filters */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-zinc-950 px-3 py-2">
          <Search className="h-4 w-4 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search memories..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setFilterCat(c.value)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                filterCat === c.value
                  ? 'bg-[#ff3046]/20 border border-[#ff3046]/60 text-[#ff3046]'
                  : 'bg-white/5 border border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Memory Cards */}
      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-zinc-950/60 p-10 text-center text-sm text-zinc-500">
            No memories found. Talk to Ultron or add one above.
          </div>
        ) : (
          filtered.map((mem) => (
            <div
              key={mem.id}
              className="rounded-xl border border-white/10 bg-zinc-950/80 p-3.5 hover:border-white/20 transition-colors"
            >
              {editingId === mem.id ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={editCat}
                    onChange={(e) => setEditCat(e.target.value as MemoryCategory)}
                    className="rounded-lg border border-white/15 bg-black px-2.5 py-1.5 text-xs text-zinc-200"
                  >
                    {CATEGORIES.filter((c) => c.value !== 'all').map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="flex-1 rounded-lg border border-[#00f0ff]/40 bg-black px-3 py-1.5 text-sm text-white focus:outline-none"
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={saveEdit}
                      className="rounded-lg bg-[#00f0ff]/20 border border-[#00f0ff]/50 p-2 text-[#00f0ff] hover:bg-[#00f0ff]/30 cursor-pointer"
                      aria-label="Save edit"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg border border-white/15 p-2 text-zinc-400 hover:text-white cursor-pointer"
                      aria-label="Cancel edit"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-[#00f0ff]/30 bg-[#00f0ff]/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#00f0ff]">
                        {mem.category}
                      </span>
                      <span className="font-mono text-[10px] text-zinc-600 uppercase">
                        {mem.source} • {new Date(mem.updatedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-sm text-zinc-200">{mem.content}</p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(mem.id, mem.category, mem.content)}
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-white/5 hover:text-[#00f0ff] cursor-pointer"
                      aria-label="Edit memory"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMemory(mem.id)}
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-white/5 hover:text-[#ff3046] cursor-pointer"
                      aria-label="Delete memory"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
