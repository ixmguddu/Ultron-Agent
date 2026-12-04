'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  BrainCircuit,
  CheckCircle2,
  Mic,
  Pause,
  Play,
  Radio,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { UltronCore } from '@/components/UltronCore';
import { useUltron } from '@/components/UltronProvider';
import { generateId } from '@/lib/memory-store';
import {
  type BrowserSpeechRecognition,
  getSpeechRecognitionCtor,
} from '@/lib/voice';
import type { MemoryCategory } from '@/types/ultron';

export default function MeetingPage() {
  const { memories, addExtractedMemories, meetings, addMeetingRecord, deleteMeetingRecord } =
    useUltron();

  const [title, setTitle] = useState('');
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [summarizing, setSummarizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState<'en-IN' | 'hi-IN' | 'en-US'>('en-IN');

  const recRef = useRef<BrowserSpeechRecognition | null>(null);
  const activeRef = useRef(false);
  const pausedRef = useRef(false);

  useEffect(() => {
    activeRef.current = isRecording;
    pausedRef.current = isPaused;
  }, [isRecording, isPaused]);

  useEffect(() => {
    if (!isRecording || isPaused) return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isRecording, isPaused]);

  const stopRecognizer = () => {
    if (recRef.current) {
      try {
        recRef.current.onend = null;
        recRef.current.abort();
      } catch {
        // ignore
      }
      recRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopRecognizer();
  }, []);

  const startMeetingListener = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError('Web Speech API unavailable here. You can paste a transcript below and summarize.');
      return;
    }
    setError(null);
    setIsRecording(true);
    setIsPaused(false);
    activeRef.current = true;
    pausedRef.current = false;

    const launch = () => {
      if (!activeRef.current || pausedRef.current) return;
      const rec = new Ctor();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      recRef.current = rec;

      rec.onresult = (event) => {
        let interimPart = '';
        let finalPart = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const text = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalPart += `${text.trim()} `;
          } else {
            interimPart += text;
          }
        }
        if (finalPart.trim()) {
          setTranscript((prev) => (prev ? `${prev}\n${finalPart.trim()}` : finalPart.trim()));
        }
        setInterim(interimPart);
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed') {
          setError('Microphone permission denied.');
          setIsRecording(false);
          activeRef.current = false;
        }
      };

      rec.onend = () => {
        recRef.current = null;
        setInterim('');
        if (activeRef.current && !pausedRef.current) {
          setTimeout(launch, 300);
        }
      };

      try {
        rec.start();
      } catch {
        // ignore
      }
    };

    launch();
  };

  const togglePause = () => {
    if (!isRecording) return;
    if (isPaused) {
      setIsPaused(false);
      pausedRef.current = false;
      startMeetingListener();
    } else {
      setIsPaused(true);
      pausedRef.current = true;
      stopRecognizer();
    }
  };

  const handleStopAndSummarize = async () => {
    setIsRecording(false);
    setIsPaused(false);
    activeRef.current = false;
    stopRecognizer();

    const fullText = `${transcript}\n${interim}`.trim();
    if (!fullText) {
      setError('No speech captured yet. Speak on speaker or paste notes first.');
      return;
    }

    setSummarizing(true);
    setError(null);
    try {
      const meetingTitle =
        title.trim() || `Meeting ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

      const res = await fetch('/api/meeting/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: meetingTitle,
          transcript: fullText,
          memories: memories.slice(0, 15),
        }),
      });

      const data = (await res.json()) as {
        summary?: string;
        actionItems?: string[];
        memoryFacts?: Array<{ category: MemoryCategory; content: string }>;
        error?: string;
      };

      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to summarize meeting.');
      }

      const summaryText = data.summary || 'Summary ready.';
      const actionItems = data.actionItems || [];

      addMeetingRecord({
        id: generateId('mtg'),
        title: meetingTitle,
        transcript: fullText,
        summary: summaryText,
        actionItems,
        createdAt: new Date().toISOString(),
        durationSeconds: seconds,
      });

      const factsToSave: Array<{ category: MemoryCategory; content: string }> = [
        {
          category: 'meetings',
          content: `${meetingTitle}: ${summaryText}`,
        },
        ...actionItems.slice(0, 4).map((item) => ({
          category: 'tasks' as MemoryCategory,
          content: `[${meetingTitle}] ${item}`,
        })),
        ...(data.memoryFacts || []),
      ];

      addExtractedMemories(factsToSave, 'meeting');
      setTitle('');
      setTranscript('');
      setInterim('');
      setSeconds(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Summarization failed.');
    } finally {
      setSummarizing(false);
    }
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Radio className="h-5 w-5 text-[#ff3046]" />
            <h1 className="font-[family-name:var(--font-orbitron)] text-xl font-bold tracking-wider text-white">
              MEETING MODE
            </h1>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Put your call on speaker. Ultron listens, extracts action items, and saves them to Memory.
          </p>
        </div>

        <select
          value={lang}
          onChange={(e) => setLang(e.target.value as 'en-IN' | 'hi-IN' | 'en-US')}
          className="rounded-full border border-white/15 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300"
        >
          <option value="en-IN">English + Hinglish (IN)</option>
          <option value="hi-IN">Hindi / Hinglish</option>
          <option value="en-US">English (US)</option>
        </select>
      </div>

      {/* Live Meeting Recorder Card */}
      <div className="rounded-2xl border border-white/15 bg-zinc-950/80 p-5 flex flex-col items-center gap-4">
        <UltronCore
          state={summarizing ? 'thinking' : isRecording && !isPaused ? 'meeting' : 'idle'}
          audioLevel={isRecording && !isPaused ? 0.65 : 0}
        />

        <div className="font-mono text-2xl font-bold tracking-widest text-white">
          {formatDuration(seconds)}
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Meeting title (optional, e.g. Product Sync with Rahul)"
          className="w-full max-w-md rounded-xl border border-white/15 bg-black px-3.5 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-[#00f0ff]/60 focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-center gap-3">
          {!isRecording ? (
            <button
              type="button"
              onClick={startMeetingListener}
              disabled={summarizing}
              className="flex items-center gap-2 rounded-full bg-[#ff3046] px-6 py-3 text-xs font-semibold tracking-wider text-white shadow-[0_0_24px_rgba(255,48,70,0.45)] hover:bg-[#ff475b] cursor-pointer"
            >
              <Mic className="h-4 w-4" />
              START LISTENING
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={togglePause}
                className="flex items-center gap-2 rounded-full border border-[#00f0ff]/50 bg-[#00f0ff]/10 px-5 py-2.5 text-xs font-semibold text-[#00f0ff] cursor-pointer"
              >
                {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                {isPaused ? 'RESUME' : 'PAUSE'}
              </button>
              <button
                type="button"
                onClick={handleStopAndSummarize}
                className="flex items-center gap-2 rounded-full bg-[#ff3046] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#ff475b] cursor-pointer"
              >
                <Square className="h-4 w-4 fill-current" />
                STOP & SUMMARIZE
              </button>
            </>
          )}
        </div>

        {error && (
          <div className="w-full rounded-xl border border-[#ff3046]/40 bg-[#ff3046]/10 px-3.5 py-2 text-xs text-[#ff3046]">
            {error}
          </div>
        )}

        <div className="w-full space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
              Live Transcript (Editable)
            </span>
            {!isRecording && transcript.trim() && (
              <button
                type="button"
                onClick={handleStopAndSummarize}
                disabled={summarizing}
                className="flex items-center gap-1.5 rounded-lg border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-3 py-1 text-xs text-[#00f0ff] hover:bg-[#00f0ff]/20 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {summarizing ? 'Summarizing...' : 'Summarize & Save to Memory'}
              </button>
            )}
          </div>
          <textarea
            rows={5}
            value={interim ? `${transcript}\n${interim}`.trim() : transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Captured speaker audio will appear here in real time, or paste notes..."
            className="w-full rounded-xl border border-white/10 bg-black/80 p-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-[#00f0ff]/50 focus:outline-none"
          />
        </div>
      </div>

      {/* Past Meeting Summaries */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <BrainCircuit className="h-4 w-4 text-[#00f0ff]" />
          <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-zinc-300">
            Saved Meeting Intelligence ({meetings.length})
          </h2>
        </div>

        {meetings.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-zinc-950/50 p-8 text-center text-sm text-zinc-500">
            No meeting summaries yet. Start Meeting Mode to record and summarize.
          </div>
        ) : (
          meetings.map((mtg) => (
            <div
              key={mtg.id}
              className="rounded-2xl border border-white/10 bg-zinc-950/80 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-white">{mtg.title}</h3>
                  <p className="font-mono text-[11px] text-zinc-500">
                    {new Date(mtg.createdAt).toLocaleString()} • {formatDuration(mtg.durationSeconds)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteMeetingRecord(mtg.id)}
                  className="rounded-lg p-1.5 text-zinc-500 hover:text-[#ff3046] cursor-pointer"
                  aria-label="Delete meeting record"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <p className="text-sm text-zinc-300 leading-relaxed">{mtg.summary}</p>

              {mtg.actionItems.length > 0 && (
                <div className="rounded-xl border border-[#00f0ff]/20 bg-[#00f0ff]/5 p-3 space-y-1.5">
                  <div className="font-mono text-[10px] uppercase tracking-widest text-[#00f0ff]">
                    Action Items
                  </div>
                  {mtg.actionItems.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs text-zinc-200">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#ff3046] mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </section>
    </div>
  );
}
