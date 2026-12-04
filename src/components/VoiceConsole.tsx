'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  BrainCircuit,
  CalendarCheck,
  CalendarPlus,
  Ear,
  Mic,
  MicOff,
  Radio,
  Send,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { UltronCore, type CoreState } from '@/components/UltronCore';
import { useUltron } from '@/components/UltronProvider';
import { generateId, selectRelevantMemories } from '@/lib/memory-store';
import {
  type BrowserSpeechRecognition,
  type SpeakController,
  extractWakeCommand,
  getSpeechRecognitionCtor,
  playUltronChime,
  speakWithUltron,
} from '@/lib/voice';
import type { ChatActionCalendarProposal, ChatMessage, MemoryCategory } from '@/types/ultron';

type SpeechLang = 'en-IN' | 'hi-IN' | 'en-US';

const emptySubscribe = () => () => {};

export function VoiceConsole() {
  const {
    memories,
    addExtractedMemories,
    chatHistory,
    appendChatMessage,
    updateChatMessage,
    clearChatHistory,
    authStatus,
  } = useUltron();

  const [coreState, setCoreState] = useState<CoreState>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [textInput, setTextInput] = useState('');
  const [wakeEnabled, setWakeEnabled] = useState(false);
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(true);
  const [speechLang, setSpeechLang] = useState<SpeechLang>('en-IN');
  const speechSupported = useSyncExternalStore(
    emptySubscribe,
    () => Boolean(getSpeechRecognitionCtor()),
    () => true
  );
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const activeRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const wakeRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const speakCtrlRef = useRef<SpeakController | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const coreStateRef = useRef<CoreState>('idle');
  const wakeEnabledRef = useRef<boolean>(false);

  useEffect(() => {
    coreStateRef.current = coreState;
  }, [coreState]);

  useEffect(() => {
    wakeEnabledRef.current = wakeEnabled;
  }, [wakeEnabled]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, interimTranscript]);

  const stopSpeaking = useCallback(() => {
    speakCtrlRef.current?.stop();
    speakCtrlRef.current = null;
  }, []);

  const stopActiveListening = useCallback(() => {
    if (activeRecRef.current) {
      try {
        activeRecRef.current.abort();
      } catch {
        // ignore
      }
      activeRecRef.current = null;
    }
    setInterimTranscript('');
  }, []);

  const stopWakeListener = useCallback(() => {
    if (wakeRecRef.current) {
      try {
        wakeRecRef.current.onend = null;
        wakeRecRef.current.abort();
      } catch {
        // ignore
      }
      wakeRecRef.current = null;
    }
  }, []);

  const sendPrompt = useCallback(
    async (rawText: string) => {
      const prompt = rawText.trim();
      if (!prompt) return;

      stopSpeaking();
      stopActiveListening();

      const userMsg: ChatMessage = {
        id: generateId('msg'),
        role: 'user',
        text: prompt,
        timestamp: new Date().toISOString(),
      };
      appendChatMessage(userMsg);
      setCoreState('thinking');
      setStatusBanner(null);

      try {
        const relevantMemories = selectRelevantMemories(memories, prompt, 25);
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';

        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: prompt,
            history: chatHistory.slice(-10).map((m) => ({ role: m.role, text: m.text })),
            memories: relevantMemories,
            timeZone,
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          error?: string;
          newMemories?: Array<{ category: MemoryCategory; content: string }>;
          calendarProposal?: {
            summary: string;
            startIso: string;
            endIso: string;
            description?: string;
            needsUpgrade?: boolean;
            googleConnected?: boolean;
          } | null;
        };

        if (!res.ok || data.error) {
          throw new Error(data.error || 'Ultron core request failed.');
        }

        const replyText = data.reply || 'Systems nominal, Boss.';
        const saved =
          data.newMemories && data.newMemories.length > 0
            ? addExtractedMemories(data.newMemories, 'auto')
            : [];

        let calendarAction: ChatActionCalendarProposal | undefined;
        if (data.calendarProposal) {
          calendarAction = {
            type: 'calendar_create',
            summary: data.calendarProposal.summary,
            startIso: data.calendarProposal.startIso,
            endIso: data.calendarProposal.endIso,
            description: data.calendarProposal.description,
            status: data.calendarProposal.needsUpgrade ? 'needs_upgrade' : 'pending',
          };

          if (data.calendarProposal.googleConnected && !data.calendarProposal.needsUpgrade) {
            try {
              const calRes = await fetch('/api/google/calendar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  summary: data.calendarProposal.summary,
                  startIso: data.calendarProposal.startIso,
                  endIso: data.calendarProposal.endIso,
                  description: data.calendarProposal.description,
                  timeZone,
                }),
              });
              if (calRes.ok) {
                const calData = (await calRes.json()) as { event?: { htmlLink?: string } };
                calendarAction = {
                  ...calendarAction,
                  status: 'created',
                  htmlLink: calData.event?.htmlLink,
                };
              }
            } catch {
              // Keep pending button if auto-create fails
            }
          }
        }

        const ultronMsg: ChatMessage = {
          id: generateId('msg'),
          role: 'ultron',
          text: replyText,
          timestamp: new Date().toISOString(),
          savedMemories: saved.map((m) => ({ category: m.category, content: m.content })),
          action: calendarAction,
        };
        appendChatMessage(ultronMsg);

        if (voiceOutputEnabled) {
          setCoreState('speaking');
          speakCtrlRef.current = await speakWithUltron(replyText, {
            onStart: () => setCoreState('speaking'),
            onLevel: (lvl) => setAudioLevel(lvl),
            onFallbackNotice: (notice) => {
              if (notice.includes('ElevenLabs')) {
                setStatusBanner('Using device voice fallback (add ELEVENLABS keys for custom voice).');
              }
            },
            onEnd: () => {
              setAudioLevel(0);
              setCoreState(wakeEnabledRef.current ? 'wake' : 'idle');
            },
          });
        } else {
          setCoreState(wakeEnabledRef.current ? 'wake' : 'idle');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Neural link error.';
        appendChatMessage({
          id: generateId('msg'),
          role: 'ultron',
          text: `Boss, hit a snag: ${msg}`,
          timestamp: new Date().toISOString(),
        });
        setCoreState(wakeEnabledRef.current ? 'wake' : 'idle');
      }
    },
    [
      addExtractedMemories,
      appendChatMessage,
      chatHistory,
      memories,
      stopActiveListening,
      stopSpeaking,
      voiceOutputEnabled,
    ]
  );

  const startCommandListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setStatusBanner('Web Speech API is unavailable in this browser. Type below or try Chrome/Edge.');
      return;
    }

    stopSpeaking();
    stopWakeListener();
    stopActiveListening();

    const rec = new Ctor();
    rec.lang = speechLang;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    activeRecRef.current = rec;

    let finalTranscript = '';

    rec.onstart = () => {
      setCoreState('listening');
      setAudioLevel(0.45);
    };

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const txt = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalTranscript += ` ${txt}`;
        } else {
          interim += txt;
        }
      }
      setInterimTranscript((finalTranscript + ' ' + interim).trim());
      setAudioLevel(0.65 + Math.random() * 0.3);
    };

    rec.onerror = (ev) => {
      if (ev.error !== 'aborted' && ev.error !== 'no-speech') {
        setStatusBanner(`Mic error: ${ev.error}`);
      }
      activeRecRef.current = null;
      setInterimTranscript('');
      setAudioLevel(0);
      setCoreState(wakeEnabledRef.current ? 'wake' : 'idle');
    };

    rec.onend = () => {
      activeRecRef.current = null;
      const captured = finalTranscript.trim();
      setInterimTranscript('');
      setAudioLevel(0);
      if (captured) {
        sendPrompt(captured);
      } else {
        setCoreState(wakeEnabledRef.current ? 'wake' : 'idle');
      }
    };

    try {
      rec.start();
    } catch {
      setCoreState(wakeEnabledRef.current ? 'wake' : 'idle');
    }
  }, [sendPrompt, speechLang, stopActiveListening, stopSpeaking, stopWakeListener]);

  // Wake phrase ("Hey Ultron") passive background listener when app is open
  useEffect(() => {
    if (!wakeEnabled) {
      stopWakeListener();
      return;
    }

    if (coreState === 'listening' || coreState === 'thinking' || coreState === 'speaking') {
      stopWakeListener();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    let cancelled = false;

    const launchWake = () => {
      if (cancelled || !wakeEnabledRef.current) return;
      if (coreStateRef.current !== 'wake' && coreStateRef.current !== 'idle') return;

      const wakeRec = new Ctor();
      wakeRec.lang = speechLang;
      wakeRec.continuous = true;
      wakeRec.interimResults = true;
      wakeRecRef.current = wakeRec;

      wakeRec.onstart = () => {
        if (!cancelled) setCoreState('wake');
      };

      wakeRec.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const chunk = event.results[i][0]?.transcript || '';
          const { triggered, command } = extractWakeCommand(chunk);
          if (triggered) {
            playUltronChime();
            stopWakeListener();
            if (command.length >= 3 && event.results[i].isFinal) {
              sendPrompt(command);
            } else {
              startCommandListening();
            }
            return;
          }
        }
      };

      wakeRec.onerror = () => {
        // Auto-restart handled by onend
      };

      wakeRec.onend = () => {
        wakeRecRef.current = null;
        if (
          !cancelled &&
          wakeEnabledRef.current &&
          (coreStateRef.current === 'wake' || coreStateRef.current === 'idle')
        ) {
          setTimeout(launchWake, 350);
        }
      };

      try {
        wakeRec.start();
      } catch {
        // Ignore duplicate start race
      }
    };

    launchWake();

    return () => {
      cancelled = true;
      stopWakeListener();
    };
  }, [
    coreState,
    sendPrompt,
    speechLang,
    startCommandListening,
    stopWakeListener,
    wakeEnabled,
  ]);

  const handleMicToggle = () => {
    if (coreState === 'listening') {
      activeRecRef.current?.stop();
      return;
    }
    if (coreState === 'speaking') {
      stopSpeaking();
      setCoreState(wakeEnabled ? 'wake' : 'idle');
      return;
    }
    startCommandListening();
  };

  const handleConfirmCalendarEvent = async (
    msgId: string,
    proposal: ChatActionCalendarProposal
  ) => {
    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
      const res = await fetch('/api/google/calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summary: proposal.summary,
          startIso: proposal.startIso,
          endIso: proposal.endIso,
          description: proposal.description,
          timeZone,
        }),
      });
      const data = (await res.json()) as {
        needsUpgrade?: boolean;
        error?: string;
        event?: { htmlLink?: string };
      };
      if (res.status === 403 && data.needsUpgrade) {
        updateChatMessage(msgId, (prev) => ({
          ...prev,
          action: { ...proposal, status: 'needs_upgrade' },
        }));
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Failed to schedule event.');
      updateChatMessage(msgId, (prev) => ({
        ...prev,
        action: {
          ...proposal,
          status: 'created',
          htmlLink: data.event?.htmlLink,
        },
      }));
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Calendar error');
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col items-center px-4 pt-4 pb-6">
      {/* Top Quick Status & Controls Bar */}
      <div className="flex w-full flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !wakeEnabled;
              setWakeEnabled(next);
              if (!next && coreState === 'wake') setCoreState('idle');
              if (next && coreState === 'idle') setCoreState('wake');
            }}
            disabled={!speechSupported}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
              wakeEnabled
                ? 'border-[#00f0ff]/60 bg-[#00f0ff]/15 text-[#00f0ff] shadow-[0_0_14px_rgba(0,240,255,0.25)]'
                : 'border-white/15 bg-white/5 text-zinc-400 hover:text-white'
            }`}
          >
            <Ear className="h-3.5 w-3.5" />
            {wakeEnabled ? '"Hey Ultron" ON' : 'Wake Phrase OFF'}
          </button>

          <select
            value={speechLang}
            onChange={(e) => setSpeechLang(e.target.value as SpeechLang)}
            aria-label="Speech language"
            className="rounded-full border border-white/15 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 focus:border-[#00f0ff]/60 focus:outline-none"
          >
            <option value="en-IN">English + Hinglish (IN)</option>
            <option value="hi-IN">Hindi / Hinglish</option>
            <option value="en-US">English (US)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (voiceOutputEnabled) stopSpeaking();
              setVoiceOutputEnabled((v) => !v);
            }}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-all cursor-pointer ${
              voiceOutputEnabled
                ? 'border-[#ff3046]/40 bg-[#ff3046]/10 text-[#ff3046]'
                : 'border-white/15 bg-white/5 text-zinc-400'
            }`}
          >
            {voiceOutputEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            Voice {voiceOutputEnabled ? 'ON' : 'MUTED'}
          </button>

          <Link
            href="/brief"
            className="flex items-center gap-1.5 rounded-full border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-3 py-1.5 text-xs font-medium text-[#00f0ff] hover:bg-[#00f0ff]/20 transition-colors"
          >
            <Sun className="h-3.5 w-3.5" />
            Morning Brief
          </Link>

          <Link
            href="/meeting"
            className="flex items-center gap-1.5 rounded-full border border-[#ff3046]/40 bg-[#ff3046]/10 px-3 py-1.5 text-xs font-medium text-[#ff3046] hover:bg-[#ff3046]/20 transition-colors"
          >
            <Radio className="h-3.5 w-3.5" />
            Meeting Mode
          </Link>
        </div>
      </div>

      {/* Animated Centerpiece Red Core */}
      <div className="my-2 flex flex-col items-center">
        <UltronCore state={coreState} audioLevel={audioLevel} onClick={handleMicToggle} />

        {/* Live Transcript Preview */}
        {interimTranscript && (
          <div className="mt-3 max-w-lg rounded-xl border border-[#ff3046]/30 bg-black/80 px-4 py-2 text-center text-sm text-zinc-200 shadow-[0_0_20px_rgba(255,48,70,0.18)]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#ff3046] block mb-0.5">
              Voice Capture
            </span>
            “{interimTranscript}”
          </div>
        )}

        {/* Big Mic Button */}
        <div className="mt-5 flex items-center gap-4">
          <button
            type="button"
            onClick={handleMicToggle}
            className={`relative flex h-20 w-20 items-center justify-center rounded-full border-2 transition-all duration-300 cursor-pointer ${
              coreState === 'listening'
                ? 'border-[#ff3046] bg-[#ff3046] text-white scale-110 shadow-[0_0_40px_rgba(255,48,70,0.8)]'
                : coreState === 'speaking'
                  ? 'border-[#00f0ff] bg-[#00f0ff]/20 text-[#00f0ff] shadow-[0_0_30px_rgba(0,240,255,0.5)]'
                  : 'border-[#ff3046]/70 bg-gradient-to-b from-[#ff3046]/25 to-black text-[#ff3046] hover:border-[#ff3046] hover:shadow-[0_0_30px_rgba(255,48,70,0.55)] active:scale-95'
            }`}
            aria-label={coreState === 'listening' ? 'Stop listening' : 'Talk to Ultron'}
          >
            {coreState === 'listening' ? (
              <Square className="h-7 w-7 fill-current" />
            ) : coreState === 'speaking' ? (
              <MicOff className="h-7 w-7" />
            ) : (
              <Mic className="h-8 w-8" />
            )}
          </button>
        </div>
        <p className="mt-2 font-mono text-[11px] tracking-wider text-zinc-500">
          {coreState === 'listening'
            ? 'TAP TO SEND • SPEAK ENGLISH OR HINGLISH'
            : coreState === 'speaking'
              ? 'TAP TO INTERRUPT'
              : 'TAP MIC TO SPEAK'}
        </p>
      </div>

      {/* Status / Warning Banner */}
      {statusBanner && (
        <div className="mt-2 w-full max-w-2xl rounded-lg border border-[#00f0ff]/30 bg-[#00f0ff]/5 px-3.5 py-2 text-xs text-[#00f0ff] flex items-center justify-between">
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="ml-3 text-zinc-400 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Text Command Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!textInput.trim() || coreState === 'thinking') return;
          const v = textInput;
          setTextInput('');
          sendPrompt(v);
        }}
        className="mt-4 flex w-full max-w-2xl items-center gap-2 rounded-2xl border border-white/15 bg-zinc-950/90 p-2 focus-within:border-[#ff3046]/60 focus-within:shadow-[0_0_20px_rgba(255,48,70,0.2)] transition-all"
      >
        <input
          type="text"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder='Command Ultron (e.g. "Meeting kal 4 baje set karo" or "What is on my schedule?")'
          className="flex-1 bg-transparent px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!textInput.trim() || coreState === 'thinking'}
          className="flex items-center gap-1.5 rounded-xl bg-[#ff3046] px-4 py-2 text-xs font-semibold tracking-wide text-white hover:bg-[#ff475b] disabled:opacity-40 transition-colors cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          SEND
        </button>
      </form>

      {/* Quick Prompts */}
      <div className="mt-3 flex w-full max-w-2xl flex-wrap justify-center gap-2">
        {[
          'Aaj ka schedule kya hai?',
          'Meeting kal 4 baje set karo',
          'Mera YouTube channel kaisa chal raha hai?',
          'Remember my goal is 100K subs this year',
        ].map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => sendPrompt(sample)}
            className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] text-zinc-400 hover:border-[#00f0ff]/40 hover:text-[#00f0ff] transition-colors cursor-pointer"
          >
            {sample}
          </button>
        ))}
      </div>

      {/* Chat History Below */}
      <section className="mt-6 w-full max-w-2xl rounded-2xl border border-white/10 bg-zinc-950/75 backdrop-blur-md">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#ff3046]" />
            <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-zinc-300">
              Transmission Log ({chatHistory.length})
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/memory"
              className="flex items-center gap-1 text-[11px] font-mono text-[#00f0ff] hover:underline"
            >
              <BrainCircuit className="h-3.5 w-3.5" />
              {memories.length} Memories
            </Link>
            {chatHistory.length > 0 && (
              <button
                type="button"
                onClick={clearChatHistory}
                className="flex items-center gap-1 text-[11px] text-zinc-500 hover:text-[#ff3046] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-4 space-y-4">
          {chatHistory.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-zinc-400">
                Core is online, <span className="text-[#ff3046] font-semibold">Boss</span>.
              </p>
              <p className="mt-1 text-xs text-zinc-600">
                Tap the mic, enable &ldquo;Hey Ultron&rdquo;, or type a command above.
              </p>
            </div>
          ) : (
            chatHistory.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#00f0ff]/12 border border-[#00f0ff]/30 text-zinc-100'
                      : 'bg-[#ff3046]/10 border border-[#ff3046]/30 text-zinc-100'
                  }`}
                >
                  <div className="mb-1 flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider">
                    <span
                      className={
                        msg.role === 'user' ? 'text-[#00f0ff]' : 'text-[#ff3046]'
                      }
                    >
                      {msg.role === 'user' ? 'BOSS' : 'ULTRON'}
                    </span>
                    <span className="text-zinc-600">
                      {new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap">{msg.text}</p>

                  {/* Auto-saved Memory Chips */}
                  {msg.savedMemories && msg.savedMemories.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-white/10 pt-2">
                      {msg.savedMemories.map((m, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 rounded-full border border-[#00f0ff]/30 bg-[#00f0ff]/10 px-2 py-0.5 text-[10px] text-[#00f0ff]"
                        >
                          <BrainCircuit className="h-2.5 w-2.5" />
                          Saved [{m.category}]: {m.content}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Calendar Event Proposal Card */}
                  {msg.action?.type === 'calendar_create' && (
                    <div className="mt-3 rounded-xl border border-white/15 bg-black/60 p-3 text-xs">
                      <div className="flex items-center gap-2 font-semibold text-white">
                        <CalendarPlus className="h-4 w-4 text-[#00f0ff]" />
                        <span>{msg.action.summary}</span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-zinc-400">
                        {new Date(msg.action.startIso).toLocaleString()}
                      </p>

                      {msg.action.status === 'created' ? (
                        <div className="mt-2 flex items-center gap-2 text-emerald-400">
                          <CalendarCheck className="h-3.5 w-3.5" />
                          <span>Added to Google Calendar</span>
                          {msg.action.htmlLink && (
                            <a
                              href={msg.action.htmlLink}
                              target="_blank"
                              rel="noreferrer"
                              className="underline text-[#00f0ff] ml-1"
                            >
                              Open
                            </a>
                          )}
                        </div>
                      ) : !authStatus?.connected ? (
                        <a
                          href="/api/auth/google/login?upgrade=calendar_write&returnTo=/"
                          className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#00f0ff]/20 border border-[#00f0ff]/50 px-3 py-1.5 text-[11px] font-medium text-[#00f0ff] hover:bg-[#00f0ff]/30"
                        >
                          Connect Google Calendar to Create Event
                        </a>
                      ) : msg.action.status === 'needs_upgrade' && !authStatus.hasCalendarWrite ? (
                        <a
                          href="/api/auth/google/login?upgrade=calendar_write&returnTo=/"
                          className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#00f0ff]/20 border border-[#00f0ff]/50 px-3 py-1.5 text-[11px] font-medium text-[#00f0ff] hover:bg-[#00f0ff]/30"
                        >
                          Grant Calendar Write Permission
                        </a>
                      ) : (
                        <div className="mt-2.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleConfirmCalendarEvent(
                                msg.id,
                                msg.action as ChatActionCalendarProposal
                              )
                            }
                            className="rounded-lg bg-[#ff3046] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#ff475b] cursor-pointer"
                          >
                            Approve & Create Event
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateChatMessage(msg.id, (prev) => ({
                                ...prev,
                                action: {
                                  ...(msg.action as ChatActionCalendarProposal),
                                  status: 'cancelled',
                                },
                              }))
                            }
                            className="rounded-lg border border-white/15 px-3 py-1.5 text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          <div ref={chatEndRef} />
        </div>
      </section>
    </div>
  );
}
