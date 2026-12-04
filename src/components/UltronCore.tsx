'use client';

import React, { useEffect, useRef } from 'react';

export type CoreState = 'idle' | 'wake' | 'listening' | 'thinking' | 'speaking' | 'meeting';

interface UltronCoreProps {
  state: CoreState;
  audioLevel?: number; // 0..1
  onClick?: () => void;
}

export function UltronCore({ state, audioLevel = 0, onClick }: UltronCoreProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<CoreState>(state);
  const audioRef = useRef<number>(audioLevel);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    audioRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let t = 0;

    const render = () => {
      t += 0.035;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = 260;
      if (canvas.width !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const currentState = stateRef.current;
      const level = audioRef.current;

      const isListening = currentState === 'listening' || currentState === 'meeting';
      const isSpeaking = currentState === 'speaking';
      const isThinking = currentState === 'thinking';
      const isWake = currentState === 'wake';

      const dynamicBoost = isSpeaking
        ? 0.25 + level * 0.75 + Math.abs(Math.sin(t * 4.5)) * 0.25
        : isListening
          ? 0.35 + Math.sin(t * 3.5) * 0.15 + level * 0.5
          : isThinking
            ? 0.2 + Math.sin(t * 5) * 0.15
            : 0.08 + Math.sin(t * 1.4) * 0.04;

      // Ambient outer cyan glow ring
      const outerRadius = 96 + dynamicBoost * 10;
      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
      ctx.strokeStyle = isThinking
        ? 'rgba(0, 240, 255, 0.7)'
        : isWake
          ? 'rgba(0, 240, 255, 0.45)'
          : 'rgba(0, 240, 255, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -t * 18;
      ctx.stroke();
      ctx.setLineDash([]);

      // Reactive radial waveform spikes when listening or speaking
      const bars = 64;
      const baseWaveR = 66;
      for (let i = 0; i < bars; i++) {
        const angle = (i / bars) * Math.PI * 2 + (isThinking ? t * 0.8 : t * 0.15);
        const wave = isSpeaking
          ? (Math.sin(i * 0.8 + t * 8) * 0.5 + 0.5) * (10 + level * 28)
          : isListening
            ? (Math.sin(i * 0.5 + t * 5) * 0.5 + 0.5) * (8 + level * 18)
            : isThinking
              ? (Math.sin(i * 0.35 - t * 6) * 0.5 + 0.5) * 10
              : (Math.sin(i * 0.4 + t * 2) * 0.5 + 0.5) * 4;

        const r1 = baseWaveR;
        const r2 = baseWaveR + 4 + wave;
        const x1 = cx + Math.cos(angle) * r1;
        const y1 = cy + Math.sin(angle) * r1;
        const x2 = cx + Math.cos(angle) * r2;
        const y2 = cy + Math.sin(angle) * r2;

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle =
          isThinking && i % 3 === 0
            ? 'rgba(0, 240, 255, 0.85)'
            : `rgba(255, 48, 70, ${0.38 + dynamicBoost * 0.55})`;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // Red radial aura
      const auraGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 82 + dynamicBoost * 24);
      auraGrad.addColorStop(0, 'rgba(255, 220, 225, 0.95)');
      auraGrad.addColorStop(0.28, 'rgba(255, 48, 70, 0.85)');
      auraGrad.addColorStop(0.65, 'rgba(255, 48, 70, 0.22)');
      auraGrad.addColorStop(1, 'rgba(255, 48, 70, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 82 + dynamicBoost * 24, 0, Math.PI * 2);
      ctx.fill();

      // Inner core sphere
      const coreR = 32 + dynamicBoost * 11;
      const coreGrad = ctx.createRadialGradient(cx - 5, cy - 6, 3, cx, cy, coreR);
      coreGrad.addColorStop(0, '#ffffff');
      coreGrad.addColorStop(0.35, '#ff6b7b');
      coreGrad.addColorStop(0.85, '#ff3046');
      coreGrad.addColorStop(1, '#7a0918');

      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fillStyle = coreGrad;
      ctx.shadowColor = '#ff3046';
      ctx.shadowBlur = isSpeaking ? 38 : isListening ? 30 : 20;
      ctx.fill();
      ctx.shadowBlur = 0;

      // Inner geometric Ultron eye / reticle
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.65)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR + 8, t, t + Math.PI * 0.65);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, coreR + 8, t + Math.PI, t + Math.PI * 1.65);
      ctx.stroke();

      ctx.restore();
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, []);

  const stateLabel =
    state === 'listening'
      ? 'LISTENING TO BOSS'
      : state === 'speaking'
        ? 'ULTRON TRANSMITTING'
        : state === 'thinking'
          ? 'PROCESSING NEURAL CORE'
          : state === 'meeting'
            ? 'MEETING INTERCEPT ACTIVE'
            : state === 'wake'
              ? 'STANDBY — SAY "HEY ULTRON"'
              : 'CORE ONLINE';

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      <button
        type="button"
        onClick={onClick}
        aria-label="Ultron Core"
        className="relative flex items-center justify-center rounded-full focus:outline-none group cursor-pointer"
      >
        {/* Outer subtle CSS rotating ring */}
        <div
          className={`pointer-events-none absolute h-[236px] w-[236px] rounded-full border border-[#ff3046]/20 transition-transform duration-500 ${
            state === 'listening' || state === 'speaking' ? 'scale-105 border-[#ff3046]/50' : ''
          }`}
        />
        <div className="pointer-events-none absolute h-[254px] w-[254px] rounded-full border border-dashed border-[#00f0ff]/15 animate-spin-slow" />

        <canvas
          ref={canvasRef}
          className="h-[260px] w-[260px] transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </button>

      <div className="mt-1 flex items-center gap-2 rounded-full border border-white/10 bg-black/70 px-3.5 py-1 backdrop-blur-md">
        <span
          className={`h-2 w-2 rounded-full ${
            state === 'thinking'
              ? 'bg-[#00f0ff] animate-pulse shadow-[0_0_10px_#00f0ff]'
              : state === 'listening' || state === 'speaking' || state === 'meeting'
                ? 'bg-[#ff3046] animate-ping shadow-[0_0_10px_#ff3046]'
                : state === 'wake'
                  ? 'bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]'
                  : 'bg-[#ff3046]'
          }`}
        />
        <span className="font-mono text-[11px] tracking-[0.2em] text-zinc-300">
          {stateLabel}
        </span>
      </div>
    </div>
  );
}
