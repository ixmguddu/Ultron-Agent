export interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

export interface SpeechRecognitionResultList {
  readonly length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

export interface SpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultList;
}

export interface SpeechRecognitionErrorEvent extends Event {
  readonly error: string;
  readonly message: string;
}

export interface BrowserSpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: ((this: BrowserSpeechRecognition, ev: Event) => unknown) | null;
  onend: ((this: BrowserSpeechRecognition, ev: Event) => unknown) | null;
  onerror: ((this: BrowserSpeechRecognition, ev: SpeechRecognitionErrorEvent) => unknown) | null;
  onresult: ((this: BrowserSpeechRecognition, ev: SpeechRecognitionEvent) => unknown) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function playUltronChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(520, now);
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.14);
    gain1.gain.setValueAtTime(0.08, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.24);

    setTimeout(() => ctx.close().catch(() => undefined), 350);
  } catch {
    // Ignore audio context restrictions
  }
}

export interface SpeakController {
  stop: () => void;
}

export function extractWakeCommand(transcript: string): {
  triggered: boolean;
  command: string;
} {
  const lower = transcript.toLowerCase();
  const wakePatterns = [
    /\bhey\s+ultron\b/i,
    /\bhey\s+altron\b/i,
    /\bok\s+ultron\b/i,
    /\bokay\s+ultron\b/i,
    /\bultron\b/i,
  ];
  for (const regex of wakePatterns) {
    const match = regex.exec(lower);
    if (match) {
      const after = transcript.slice(match.index + match[0].length).replace(/^[,.\s:;-]+/, '').trim();
      return { triggered: true, command: after };
    }
  }
  return { triggered: false, command: '' };
}

export async function speakWithUltron(
  text: string,
  callbacks: {
    onStart?: () => void;
    onLevel?: (level: number) => void;
    onEnd?: () => void;
    onFallbackNotice?: (msg: string) => void;
  }
): Promise<SpeakController> {
  let stopped = false;
  let activeAudio: HTMLAudioElement | null = null;
  let animFrame = 0;
  let pulseTimer: ReturnType<typeof setInterval> | null = null;
  let objectUrl: string | null = null;
  const abortController = new AbortController();

  const cleanup = () => {
    if (animFrame) cancelAnimationFrame(animFrame);
    if (pulseTimer) clearInterval(pulseTimer);
    if (activeAudio) {
      activeAudio.pause();
      activeAudio.src = '';
      activeAudio = null;
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    callbacks.onLevel?.(0);
    callbacks.onEnd?.();
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    abortController.abort();
    cleanup();
  };

  const speakBrowserFallback = (reason?: string) => {
    if (stopped || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      cleanup();
      return;
    }
    if (reason) callbacks.onFallbackNotice?.(reason);
    callbacks.onStart?.();
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.02;
    utter.pitch = 0.88;
    utter.lang = 'en-IN';

    pulseTimer = setInterval(() => {
      callbacks.onLevel?.(0.3 + Math.random() * 0.55);
    }, 90);

    utter.onend = () => {
      if (!stopped) {
        stopped = true;
        cleanup();
      }
    };
    utter.onerror = () => {
      if (!stopped) {
        stopped = true;
        cleanup();
      }
    };
    window.speechSynthesis.speak(utter);
  };

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: abortController.signal,
    });

    if (!res.ok || !res.body) {
      const info = await res.json().catch(() => ({}));
      speakBrowserFallback(info.error);
      return { stop };
    }

    const audio = new Audio();
    activeAudio = audio;
    let started = false;

    const startAnalyser = () => {
      if (started) return;
      started = true;
      callbacks.onStart?.();

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(audio);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        analyser.connect(ctx.destination);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          if (stopped) {
            ctx.close().catch(() => undefined);
            return;
          }
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length / 255;
          callbacks.onLevel?.(Math.min(1, avg * 2.2));
          animFrame = requestAnimationFrame(tick);
        };
        animFrame = requestAnimationFrame(tick);
      } catch {
        pulseTimer = setInterval(() => {
          callbacks.onLevel?.(0.35 + Math.random() * 0.55);
        }, 85);
      }
    };

    audio.onplay = startAnalyser;
    audio.onended = () => {
      if (!stopped) {
        stopped = true;
        cleanup();
      }
    };
    audio.onerror = () => {
      if (!stopped) {
        stopped = true;
        cleanup();
      }
    };

    const supportsMseMpeg =
      typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported('audio/mpeg');

    if (supportsMseMpeg) {
      const mediaSource = new MediaSource();
      objectUrl = URL.createObjectURL(mediaSource);
      audio.src = objectUrl;

      mediaSource.addEventListener('sourceopen', async () => {
        if (stopped) return;
        try {
          const sourceBuffer = mediaSource.addSourceBuffer('audio/mpeg');
          const reader = res.body!.getReader();
          const queue: Uint8Array[] = [];
          let streamDone = false;

          const appendNext = () => {
            if (stopped || sourceBuffer.updating) return;
            if (queue.length > 0) {
              const chunk = queue.shift()!;
              const copy = new Uint8Array(chunk.byteLength);
              copy.set(chunk);
              sourceBuffer.appendBuffer(copy);
            } else if (streamDone && mediaSource.readyState === 'open') {
              mediaSource.endOfStream();
            }
          };

          sourceBuffer.addEventListener('updateend', appendNext);

          // Kick off playback as soon as first bytes arrive
          let playAttempted = false;
          while (!stopped) {
            const { done, value } = await reader.read();
            if (done) {
              streamDone = true;
              appendNext();
              break;
            }
            if (value && value.length > 0) {
              queue.push(value);
              appendNext();
              if (!playAttempted) {
                playAttempted = true;
                audio.play().catch(() => undefined);
              }
            }
          }
        } catch {
          if (!stopped) {
            stopped = true;
            cleanup();
          }
        }
      });
    } else {
      const blob = await res.blob();
      if (stopped) return { stop };
      objectUrl = URL.createObjectURL(blob);
      audio.src = objectUrl;
      await audio.play();
    }

    return { stop };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError' || stopped) {
      return { stop };
    }
    speakBrowserFallback();
    return { stop };
  }
}
