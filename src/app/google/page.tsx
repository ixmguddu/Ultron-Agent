'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  Check,
  Copy,
  ExternalLink,
  Link2,
  LogOut,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Video,
} from 'lucide-react';
import { useUltron } from '@/components/UltronProvider';
import type {
  CalendarEventItem,
  YouTubeChannelStats,
  YouTubeCoachData,
  YouTubeCommentItem,
  YouTubeVideoItem,
} from '@/types/ultron';

export default function GooglePage() {
  const { authStatus, refreshAuthStatus, memories } = useUltron();

  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [channel, setChannel] = useState<YouTubeChannelStats | null>(null);
  const [videos, setVideos] = useState<YouTubeVideoItem[]>([]);
  const [comments, setComments] = useState<YouTubeCommentItem[]>([]);
  const [coach, setCoach] = useState<YouTubeCoachData | null>(null);
  const [approvedIds, setApprovedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [loadingData, setLoadingData] = useState(false);
  const [loadingCoach, setLoadingCoach] = useState(false);
  const [creatingEvent, setCreatingEvent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [eventSummary, setEventSummary] = useState('');
  const [eventStart, setEventStart] = useState('');
  const [eventDurationMin, setEventDurationMin] = useState('30');

  const loadGoogleData = useCallback(async () => {
    if (!authStatus?.connected) return;
    setLoadingData(true);
    setError(null);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
      const [calRes, ytRes] = await Promise.all([
        fetch(`/api/google/calendar?timeZone=${encodeURIComponent(tz)}`),
        fetch('/api/google/youtube'),
      ]);

      if (calRes.ok) {
        const calData = (await calRes.json()) as { events?: CalendarEventItem[] };
        setEvents(calData.events || []);
      }
      if (ytRes.ok) {
        const ytData = (await ytRes.json()) as {
          channel: YouTubeChannelStats | null;
          videos: YouTubeVideoItem[];
          comments: YouTubeCommentItem[];
        };
        setChannel(ytData.channel);
        setVideos(ytData.videos || []);
        setComments(ytData.comments || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Google data.');
    } finally {
      setLoadingData(false);
    }
  }, [authStatus?.connected]);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  useEffect(() => {
    if (!authStatus?.connected) return;
    const timer = setTimeout(() => {
      void loadGoogleData();
    }, 0);
    return () => clearTimeout(timer);
  }, [authStatus?.connected, loadGoogleData]);

  const handleDisconnect = async () => {
    await fetch('/api/auth/google/logout', { method: 'POST' });
    setChannel(null);
    setVideos([]);
    setComments([]);
    setEvents([]);
    setCoach(null);
    await refreshAuthStatus();
  };

  const handleGenerateCoach = async () => {
    setLoadingCoach(true);
    setError(null);
    try {
      const res = await fetch('/api/google/youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memories: memories.slice(0, 15) }),
      });
      const data = (await res.json()) as {
        coach?: YouTubeCoachData;
        error?: string;
      };
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to generate YouTube coaching.');
      }
      setCoach(data.coach || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Coach failed.');
    } finally {
      setLoadingCoach(false);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventSummary.trim() || !eventStart) return;
    setCreatingEvent(true);
    setError(null);
    setNotice(null);
    try {
      const start = new Date(eventStart);
      const end = new Date(start.getTime() + Number(eventDurationMin || 30) * 60_000);
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';

      const res = await fetch('/api/google/calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summary: eventSummary.trim(),
          startIso: start.toISOString(),
          endIso: end.toISOString(),
          timeZone,
        }),
      });
      const data = (await res.json()) as {
        needsUpgrade?: boolean;
        error?: string;
        event?: CalendarEventItem;
      };
      if (res.status === 403 && data.needsUpgrade) {
        setError('Calendar write permission required. Click "Enable Calendar Event Creation" above.');
        return;
      }
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Event creation failed.');
      }
      setNotice(`Scheduled "${eventSummary.trim()}" on Google Calendar.`);
      setEventSummary('');
      await loadGoogleData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create event.');
    } finally {
      setCreatingEvent(false);
    }
  };

  const copyDraft = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setApprovedIds((prev) => ({ ...prev, [id]: true }));
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#00f0ff]" />
            <h1 className="font-[family-name:var(--font-orbitron)] text-xl font-bold tracking-wider text-white">
              GOOGLE COMMAND CENTER
            </h1>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Read-only OAuth first for YouTube &amp; Calendar, with explicit approval before posting or writing.
          </p>
        </div>

        {/* Server Environment Readiness Pills */}
        {authStatus && (
          <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
            <span
              className={`rounded-full border px-2.5 py-1 ${
                authStatus.envConfigured.gemini
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                  : 'border-[#ff3046]/40 bg-[#ff3046]/10 text-[#ff3046]'
              }`}
            >
              GEMINI {authStatus.envConfigured.gemini ? 'READY' : 'MISSING'}
            </span>
            <span
              className={`rounded-full border px-2.5 py-1 ${
                authStatus.envConfigured.elevenlabs
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-400'
              }`}
            >
              ELEVENLABS {authStatus.envConfigured.elevenlabs ? 'READY' : 'FALLBACK'}
            </span>
            <span
              className={`rounded-full border px-2.5 py-1 ${
                authStatus.envConfigured.googleOAuth
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                  : 'border-[#ff3046]/40 bg-[#ff3046]/10 text-[#ff3046]'
              }`}
            >
              OAUTH {authStatus.envConfigured.googleOAuth ? 'READY' : 'MISSING'}
            </span>
          </div>
        )}
      </div>

      {/* OAuth Connection Card */}
      <div className="rounded-2xl border border-white/15 bg-zinc-950/85 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="font-mono text-xs uppercase tracking-wider text-zinc-400">
            Google Account Link
          </div>
          {authStatus?.connected ? (
            <div>
              <div className="text-sm font-semibold text-white">
                {authStatus.name || authStatus.email}{' '}
                <span className="font-mono text-xs text-[#00f0ff]">({authStatus.email})</span>
              </div>
              <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[10px]">
                <span className="rounded bg-[#00f0ff]/10 border border-[#00f0ff]/30 px-2 py-0.5 text-[#00f0ff]">
                  YouTube Read-Only
                </span>
                <span className="rounded bg-[#00f0ff]/10 border border-[#00f0ff]/30 px-2 py-0.5 text-[#00f0ff]">
                  Calendar Read-Only
                </span>
                {authStatus.hasCalendarWrite && (
                  <span className="rounded bg-emerald-500/15 border border-emerald-500/40 px-2 py-0.5 text-emerald-400">
                    Calendar Write Enabled
                  </span>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-zinc-400">
              Sign in with Google using read-only scopes first (`youtube.readonly`, `calendar.readonly`).
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!authStatus?.connected ? (
            <a
              href="/api/auth/google/login?returnTo=/google"
              className="flex items-center gap-2 rounded-full bg-[#ff3046] px-5 py-2.5 text-xs font-semibold tracking-wide text-white shadow-[0_0_20px_rgba(255,48,70,0.4)] hover:bg-[#ff475b]"
            >
              <Link2 className="h-4 w-4" />
              Connect Google (Read-Only)
            </a>
          ) : (
            <>
              {!authStatus.hasCalendarWrite && (
                <a
                  href="/api/auth/google/login?upgrade=calendar_write&returnTo=/google"
                  className="flex items-center gap-1.5 rounded-full border border-[#00f0ff]/50 bg-[#00f0ff]/10 px-4 py-2 text-xs font-medium text-[#00f0ff] hover:bg-[#00f0ff]/20"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Enable Calendar Event Creation
                </a>
              )}
              <button
                type="button"
                onClick={handleDisconnect}
                className="flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-xs text-zinc-400 hover:border-[#ff3046]/50 hover:text-[#ff3046] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#ff3046]/40 bg-[#ff3046]/10 px-4 py-3 text-xs text-[#ff3046]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-400">
          {notice}
        </div>
      )}

      {authStatus?.connected && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Calendar Section */}
          <section className="rounded-2xl border border-white/10 bg-zinc-950/80 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#00f0ff]">
                <Calendar className="h-4 w-4" />
                Today&apos;s Meetings
              </div>
              {loadingData && <span className="text-[11px] text-zinc-500">Syncing...</span>}
            </div>

            {events.length === 0 ? (
              <p className="text-xs text-zinc-500">No meetings scheduled for today.</p>
            ) : (
              <div className="space-y-2">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-white/10 bg-black/60 p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-sm font-medium text-white">{ev.summary}</div>
                      <div className="font-mono text-[11px] text-zinc-400">
                        {new Date(ev.start).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        –{' '}
                        {new Date(ev.end).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                    {ev.htmlLink && (
                      <a
                        href={ev.htmlLink}
                        target="_blank"
                        rel="noreferrer"
                        className="text-zinc-500 hover:text-[#00f0ff]"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Quick Event Form */}
            <form onSubmit={handleCreateEvent} className="border-t border-white/10 pt-4 space-y-2.5">
              <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                Create Calendar Event (or tell Ultron by voice)
              </div>
              <input
                type="text"
                value={eventSummary}
                onChange={(e) => setEventSummary(e.target.value)}
                placeholder="Meeting title"
                className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-600"
              />
              <div className="flex gap-2">
                <input
                  type="datetime-local"
                  value={eventStart}
                  onChange={(e) => setEventStart(e.target.value)}
                  className="flex-1 rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white"
                />
                <select
                  value={eventDurationMin}
                  onChange={(e) => setEventDurationMin(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black px-2.5 py-2 text-xs text-white"
                >
                  <option value="15">15 min</option>
                  <option value="30">30 min</option>
                  <option value="60">60 min</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={creatingEvent || !eventSummary.trim() || !eventStart}
                className="w-full rounded-xl bg-[#ff3046] py-2 text-xs font-semibold text-white hover:bg-[#ff475b] disabled:opacity-40 cursor-pointer"
              >
                {creatingEvent ? 'Creating...' : 'Create Event'}
              </button>
            </form>
          </section>

          {/* YouTube Section */}
          <section className="rounded-2xl border border-white/10 bg-zinc-950/80 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#ff3046]">
                <Video className="h-4 w-4" />
                YouTube Studio Intel
              </div>
              {channel && (
                <button
                  type="button"
                  onClick={handleGenerateCoach}
                  disabled={loadingCoach}
                  className="flex items-center gap-1.5 rounded-full border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-3 py-1 text-[11px] font-medium text-[#00f0ff] hover:bg-[#00f0ff]/20 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {loadingCoach ? 'Generating...' : 'AI Ideas & Draft Replies'}
                </button>
              )}
            </div>

            {!channel ? (
              <p className="text-xs text-zinc-500">
                No YouTube channel found on this Google account.
              </p>
            ) : (
              <>
                <div className="rounded-xl border border-white/10 bg-black/60 p-3 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-white">{channel.title}</div>
                    <div className="font-mono text-[11px] text-zinc-400">
                      {Number(channel.subscriberCount).toLocaleString()} subs •{' '}
                      {Number(channel.viewCount).toLocaleString()} views • {channel.videoCount} videos
                    </div>
                  </div>
                </div>

                {/* Latest Videos */}
                <div className="space-y-2">
                  <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                    Latest Videos
                  </div>
                  {videos.slice(0, 3).map((v) => (
                    <div
                      key={v.id}
                      className="rounded-xl border border-white/10 bg-black/50 p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-zinc-100">{v.title}</div>
                        <div className="font-mono text-[10px] text-zinc-500">
                          {Number(v.viewCount).toLocaleString()} views • {v.likeCount} likes •{' '}
                          {v.commentCount} comments
                        </div>
                      </div>
                      <a
                        href={`https://youtube.com/watch?v=${v.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-zinc-500 hover:text-[#ff3046] shrink-0"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  ))}
                </div>

                {/* Top Comments */}
                {comments.length > 0 && !coach && (
                  <div className="space-y-2">
                    <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                      Top Comments
                    </div>
                    {comments.slice(0, 3).map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-white/10 bg-black/50 p-2.5 text-xs space-y-1"
                      >
                        <div className="font-mono text-[10px] text-[#00f0ff]">
                          {c.authorDisplayName}
                        </div>
                        <p className="text-zinc-300 line-clamp-2">{c.textDisplay}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Gemini Video Ideas & Approval-Gated Draft Comment Replies */}
                {coach && (
                  <div className="space-y-4 border-t border-white/10 pt-4">
                    <div className="space-y-2">
                      <div className="font-mono text-[10px] uppercase tracking-widest text-[#00f0ff]">
                        Suggested Video Ideas &amp; Titles
                      </div>
                      {coach.ideas.map((idea, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-[#00f0ff]/25 bg-[#00f0ff]/5 p-3 text-xs space-y-1"
                        >
                          <div className="font-semibold text-white">{idea.title}</div>
                          <div className="text-zinc-400">Hook: {idea.hook}</div>
                          <div className="text-zinc-500">Angle: {idea.angle}</div>
                        </div>
                      ))}
                    </div>

                    {coach.commentDrafts.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-[#ff3046]">
                          <MessageSquare className="h-3.5 w-3.5" />
                          Draft Comment Replies (Approve Before Posting)
                        </div>
                        {coach.commentDrafts.map((draft) => (
                          <div
                            key={draft.commentId}
                            className="rounded-xl border border-white/15 bg-black/70 p-3 text-xs space-y-2"
                          >
                            <div className="text-zinc-400">
                              <span className="text-[#00f0ff] font-mono">{draft.author}:</span>{' '}
                              &ldquo;{draft.originalComment}&rdquo;
                            </div>
                            <div className="rounded-lg border border-[#ff3046]/25 bg-[#ff3046]/5 p-2 text-zinc-100">
                              {draft.draftReply}
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => copyDraft(draft.commentId, draft.draftReply)}
                                className="flex items-center gap-1 rounded-lg bg-[#ff3046] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#ff475b] cursor-pointer"
                              >
                                {copiedIdsIcon(copiedId === draft.commentId)}
                                {approvedIds[draft.commentId]
                                  ? 'Approved & Copied'
                                  : 'Approve & Copy Reply'}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function copiedIdsIcon(copied: boolean) {
  return copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />;
}
