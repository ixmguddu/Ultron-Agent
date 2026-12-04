'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BrainCircuit,
  CalendarClock,
  Download,
  Mic,
  Radio,
  Sun,
} from 'lucide-react';
import { useUltron } from '@/components/UltronProvider';

const NAV_ITEMS = [
  { href: '/', label: 'Core', icon: Mic },
  { href: '/brief', label: 'Brief', icon: Sun },
  { href: '/meeting', label: 'Meeting', icon: Radio },
  { href: '/memory', label: 'Memory', icon: BrainCircuit },
  { href: '/google', label: 'Google', icon: CalendarClock },
];

export function Navbar() {
  const pathname = usePathname();
  const { authStatus, canInstallPwa, triggerInstallPwa } = useUltron();

  return (
    <>
      {/* Top HUD Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2.5 group">
            <span className="relative flex h-3.5 w-3.5 items-center justify-center">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#ff3046] opacity-70" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#ff3046] shadow-[0_0_12px_#ff3046]" />
            </span>
            <span className="font-[family-name:var(--font-orbitron)] text-base font-bold tracking-[0.22em] text-white group-hover:text-[#ff3046] transition-colors">
              ULTRON
            </span>
            <span className="hidden sm:inline-block rounded border border-[#00f0ff]/30 bg-[#00f0ff]/10 px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-[#00f0ff]">
              MK-II
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium tracking-wide transition-all ${
                    active
                      ? 'bg-[#ff3046]/20 text-[#ff3046] border border-[#ff3046]/50 shadow-[0_0_16px_rgba(255,48,70,0.25)]'
                      : 'text-zinc-400 hover:text-white hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {canInstallPwa && (
              <button
                onClick={triggerInstallPwa}
                className="flex items-center gap-1.5 rounded-full border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-3 py-1 text-xs font-medium text-[#00f0ff] hover:bg-[#00f0ff]/20 transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Install App
              </button>
            )}
            <Link
              href="/google"
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-mono transition-colors ${
                authStatus?.connected
                  ? 'border-[#00f0ff]/40 bg-[#00f0ff]/10 text-[#00f0ff]'
                  : 'border-white/15 bg-white/5 text-zinc-400 hover:text-white'
              }`}
              title={authStatus?.email || 'Connect Google Account'}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  authStatus?.connected ? 'bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]' : 'bg-zinc-500'
                }`}
              />
              {authStatus?.connected ? 'LINKED' : 'GOOGLE'}
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-black/90 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-medium tracking-wider transition-colors ${
                  active ? 'text-[#ff3046]' : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'drop-shadow-[0_0_8px_#ff3046]' : ''}`} />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
