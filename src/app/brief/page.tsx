'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Calendar,
  ExternalLink,
  Plus,
  RefreshCw,
  Sun,
  TrendingUp,
  Volume2,
  X,
  Video,
} from 'lucide-react';
import { useUltron } from '@/components/UltronProvider';
import { type SpeakController, speakWithUltron } from '@/lib/voice';
import type { MorningBriefData } from '@/types/ultron';

export default function BriefPage() {
  const { watchlist, setWatchlistItems, memories, authStatus } = useUltron();

  const [tickerInput, setTickerInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [brief, setBrief] = useState<MorningBriefData | null>(null);

  const speakRef = useRef<SpeakController | null>(null);

  const addTicker = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = tickerInput.trim().toUpperCase();
    if (!clean || watchlist.includes(clean)) return;
    setWatchlistItems([...watchlist, clean]);
    setTickerInput('');
  };

  const removeTicker = (ticker: string) => {
    setWatchlistItems(watchlist.filter((t) => t !== ticker));
  };

  const generateBrief = async () => {
    setLoading(true);
    setError(null);
    speakRef.current?.stop();
    setSpeaking(false);

    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
      const res = await fetch('/api/brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          watchlist,
          memories: memories.slice(0, 12),
          timeZone,
        }),
      });
      const data = (await res.json()) as MorningBriefData & { error?: string };
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to generate Morning Brief.');
      }
      setBrief(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Morning brief failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSpeakBrief = async () => {
    if (!brief) return;
    if (speaking) {
      speakRef.current?.stop();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    speakRef.current = await speakWithUltron(brief.spokenSummary, {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sun className="h-5 w-5 text-[#ff3046]" />
            <h1 className="font-[family-name:var(--font-orbitron)] text-xl font-bold tracking-wider text-white">
              MORNING BRIEF
            </h1>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            One-tap pre-market briefing: Calendar + YouTube numbers + Google Search grounded stock watchlist.
          </p>
        </div>

        <button
          type="button"
          onClick={generateBrief}
          disabled={loading}
          className="flex items-center gap-2 rounded-full bg-[#ff3046] px-5 py-2.5 text-xs font-semibold tracking-wider text-white shadow-[0_0_24px_rgba(255,48,70,0.45)] hover:bg-[#ff475b] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'SCANNING MARKETS...' : 'RUN MORNING BRIEF'}
        </button>
      </div>

      {/* Watchlist Editor */}
      <div className="rounded-2xl border border-white/15 bg-zinc-950/80 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[11px] uppercase tracking-widest text-zinc-400">
            Stock Watchlist
          </span>
          <span className="font-mono text-[10px] text-zinc-600">
            Use NSE/BSE or US tickers (e.g. RELIANCE.NS, NVDA)
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {watchlist.map((ticker) => (
            <span
              key={ticker}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-3 py-1 font-mono text-xs text-[#00f0ff]"
            >
              {ticker}
              <button
                type="button"
                onClick={() => removeTicker(ticker)}
                className="text-zinc-400 hover:text-[#ff3046] cursor-pointer"
                aria-label={`Remove ${ticker}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>

        <form onSubmit={addTicker} className="flex gap-2">
          <input
            type="text"
            value={tickerInput}
            onChange={(e) => setTickerInput(e.target.value)}
            placeholder="Add ticker (e.g. TATAMOTORS.NS, MSFT)"
            className="flex-1 rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-[#00f0ff]/50 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!tickerInput.trim()}
            className="flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs text-white hover:border-[#00f0ff]/50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-[#ff3046]/40 bg-[#ff3046]/10 px-4 py-3 text-xs text-[#ff3046]">
          {error}
        </div>
      )}

      {brief && (
        <div className="space-y-4">
          {/* Mandatory Investment Disclaimer Banner */}
          <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{brief.disclaimer}</span>
          </div>

          {/* Ultron Intro + Speak Action */}
          <div className="rounded-2xl border border-[#ff3046]/30 bg-gradient-to-br from-[#ff3046]/10 to-zinc-950 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-widest text-[#ff3046]">
                ULTRON BRIEFING • {new Date(brief.generatedAt).toLocaleTimeString()}
              </div>
              <p className="mt-1 text-sm text-zinc-100">{brief.ultronIntro}</p>
            </div>
            <button
              type="button"
              onClick={handleSpeakBrief}
              className="shrink-0 flex items-center gap-1.5 rounded-full border border-[#00f0ff]/50 bg-[#00f0ff]/15 px-4 py-2 text-xs font-semibold text-[#00f0ff] hover:bg-[#00f0ff]/25 cursor-pointer"
            >
              <Volume2 className="h-4 w-4" />
              {speaking ? 'STOP AUDIO' : 'READ ALOUD'}
            </button>
          </div>

          {/* Calendar + YouTube Snapshot Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-white/10 bg-zinc-950/80 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#00f0ff]">
                  <Calendar className="h-4 w-4" />
                  Today&apos;s Calendar
                </div>
                {!authStatus?.connected && (
                  <Link href="/google" className="text-[11px] text-[#ff3046] underline">
                    Connect Google
                  </Link>
                )}
              </div>
              {brief.calendarEvents.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  {authStatus?.connected
                    ? 'Clear schedule today, Boss.'
                    : 'Connect Google OAuth to pull today’s meetings.'}
                </p>
              ) : (
                <ul className="space-y-2">
                  {brief.calendarEvents.map((ev) => (
                    <li
                      key={ev.id}
                      className="rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-xs"
                    >
                      <div className="font-medium text-white">{ev.summary}</div>
                      <div className="font-mono text-[10px] text-zinc-400">
                        {new Date(ev.start).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-zinc-950/80 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#ff3046]">
                  <Video className="h-4 w-4" />
                  YouTube Numbers
                </div>
                {!authStatus?.connected && (
                  <Link href="/google" className="text-[11px] text-[#00f0ff] underline">
                    Connect Google
                  </Link>
                )}
              </div>
              {!brief.youtubeStats ? (
                <p className="text-xs text-zinc-500">
                  {authStatus?.connected
                    ? 'No YouTube channel detected on linked account.'
                    : 'Connect Google OAuth to view channel telemetry.'}
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="text-sm font-semibold text-white">
                    {brief.youtubeStats.title}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-white/10 bg-black/60 p-2">
                      <div className="font-mono text-sm font-bold text-[#ff3046]">
                        {Number(brief.youtubeStats.subscriberCount).toLocaleString()}
                      </div>
                      <div className="text-[10px] text-zinc-500">SUBS</div>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-black/60 p-2">
                      <div className="font-mono text-sm font-bold text-[#00f0ff]">
                        {Number(brief.youtubeStats.viewCount).toLocaleString()}
                      </div>
                      <div className="text-[10px] text-zinc-500">VIEWS</div>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-black/60 p-2">
                      <div className="font-mono text-sm font-bold text-white">
                        {brief.youtubeStats.videoCount}
                      </div>
                      <div className="text-[10px] text-zinc-500">VIDEOS</div>
                    </div>
                  </div>
                  {brief.latestVideo && (
                    <p className="text-xs text-zinc-400">
                      Latest: <span className="text-zinc-200">{brief.latestVideo.title}</span> (
                      {Number(brief.latestVideo.viewCount).toLocaleString()} views)
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Grounded Market Brief */}
          <div className="rounded-2xl border border-white/15 bg-zinc-950/85 p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#00f0ff]">
                <TrendingUp className="h-4 w-4" />
                Market &amp; Watchlist Brief (Google Search Grounded)
              </div>
              <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-mono text-amber-300">
                General info, not investment advice
              </span>
            </div>

            <div className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
              {brief.marketBrief}
            </div>

            {brief.groundingSources.length > 0 && (
              <div className="border-t border-white/10 pt-3 space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                  Live Grounding Sources
                </div>
                <div className="flex flex-wrap gap-2">
                  {brief.groundingSources.map((src) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/70 px-2.5 py-1 text-[11px] text-[#00f0ff] hover:border-[#00f0ff]/40"
                    >
                      <span className="max-w-[200px] truncate">{src.title}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
