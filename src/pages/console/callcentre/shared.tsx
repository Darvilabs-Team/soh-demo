import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { hospitalById, type NetworkHospital } from '../../../lib/mock/network'
import type { AgentState } from '../../../lib/mock/callcentre'
import { HospitalMark } from '../../../components/HospitalLogo'
import { cn } from '../../../lib/utils'
import { MenuCatcher, MenuPanel } from '../../../components/motion'

/** Re-render every `ms`; interval is cleared on unmount. */
export function useNow(ms = 1000, enabled = true) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!enabled) return
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms, enabled])
  return now
}
/** Monotonic tick counter for simulations; cleaned up on unmount. */
export function useTick(ms: number, enabled = true) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const t = setInterval(() => setTick((x) => x + 1), ms)
    return () => clearInterval(t)
  }, [ms, enabled])
  return tick
}
/** setTimeout that is cancelled on unmount. */
export function useTimeouts() {
  const ids = useRef<number[]>([])
  useEffect(() => () => ids.current.forEach((i) => clearTimeout(i)), [])
  return (fn: () => void, ms: number) => { ids.current.push(window.setTimeout(fn, ms)) }
}

export const mmss = (s: number) => {
  s = Math.max(0, Math.floor(s))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

export const STATE_META: Record<AgentState, { label: string; dot: string; chip: string }> = {
  available: { label: 'Available', dot: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  ringing: { label: 'Ringing', dot: 'bg-sky-500 animate-pulse', chip: 'bg-sky-50 text-sky-700 ring-sky-200' },
  'on-call': { label: 'On call', dot: 'bg-rose-500', chip: 'bg-rose-50 text-rose-700 ring-rose-200' },
  acw: { label: 'After-call work', dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-800 ring-amber-200' },
  break: { label: 'Break', dot: 'bg-stone-400', chip: 'bg-stone-100 text-stone-700 ring-stone-200' },
  training: { label: 'Training', dot: 'bg-violet-500', chip: 'bg-violet-50 text-violet-700 ring-violet-200' },
  offline: { label: 'Logged out', dot: 'bg-stone-300', chip: 'bg-stone-50 text-stone-500 ring-stone-200' },
}
export function StateChip({ state, className }: { state: AgentState; className?: string }) {
  const m = STATE_META[state]
  return (
    <span className={cn('inline-flex items-center gap-1.5 h-6 px-2 rounded-md text-[12px] font-medium ring-1 ring-inset whitespace-nowrap', m.chip, className)}>
      <span className={cn('size-1.5 rounded-full', m.dot)} />{m.label}
    </span>
  )
}

/** Hospital identity chip in the hospital's own brand colour (not the console brand). */
export function HospitalTag({ id, h: hh, size = 'sm', full }: { id?: string; h?: NetworkHospital; size?: 'sm' | 'md'; full?: boolean }) {
  const h = hh ?? hospitalById(id ?? '')
  if (!h) return null
  return (
    <span className={cn('inline-flex items-center gap-1.5 min-w-0 font-medium', size === 'sm' ? 'text-[12.5px]' : 'text-[14px]')}>
      <HospitalMark id={h.id} brandColor={h.brand} shortName={h.short} size={size === 'sm' ? 18 : 24} rounded="sm" />
      <span className="truncate">{full ? h.name : h.short}</span>
    </span>
  )
}

export function MiniStat({ label, value, hint, tone }: { label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: 'good' | 'bad' | 'warn' }) {
  return (
    <div className="min-w-0">
      <div className="text-[11.5px] text-muted truncate">{label}</div>
      <div className={cn('text-[17px] font-semibold tabular-nums leading-tight', tone === 'good' && 'text-emerald-600', tone === 'bad' && 'text-rose-600', tone === 'warn' && 'text-amber-600')}>{value}</div>
      {hint && <div className="text-[11px] text-muted truncate">{hint}</div>}
    </div>
  )
}

/** Waveform-like bar for recordings; `progress` 0..1. */
export function Waveform({ seed, progress = 0, onSeek, bars = 90, className, pciFrom }: { seed: string; progress?: number; onSeek?: (p: number) => void; bars?: number; className?: string; pciFrom?: number }) {
  const s = [...seed].reduce((a, c) => a + c.charCodeAt(0), 0)
  return (
    <div
      className={cn('flex items-center gap-[2px] h-12 select-none', onSeek && 'cursor-pointer', className)}
      onClick={(e) => { if (!onSeek) return; const r = e.currentTarget.getBoundingClientRect(); onSeek(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))) }}
      role={onSeek ? 'slider' : undefined}
      aria-label={onSeek ? 'Seek recording' : undefined}
      aria-valuenow={Math.round(progress * 100)}
    >
      {Array.from({ length: bars }).map((_, i) => {
        const v = Math.abs(Math.sin(i * 0.37 + s) * 0.6 + Math.sin(i * 0.13 + s * 0.5) * 0.4)
        const silent = pciFrom !== undefined && i / bars >= pciFrom && i / bars < pciFrom + 0.08
        return <span key={i} className={cn('flex-1 rounded-full transition-colors', silent ? 'bg-amber-300' : i / bars <= progress ? 'bg-brand' : 'bg-stone-200')} style={{ height: silent ? 3 : `${18 + v * 82}%` }} />
      })}
    </div>
  )
}

export const SENTIMENT_META = {
  positive: { label: 'Positive', cls: 'text-emerald-600', bar: 'bg-emerald-500', v: 90 },
  neutral: { label: 'Neutral', cls: 'text-sky-600', bar: 'bg-sky-500', v: 62 },
  concerned: { label: 'Concerned', cls: 'text-amber-600', bar: 'bg-amber-500', v: 38 },
  negative: { label: 'Frustrated', cls: 'text-rose-600', bar: 'bg-rose-500', v: 15 },
} as const

/** Popover menu portalled to <body> so page-level stacking contexts can't cover it. */
export function Dropdown({ open, onClose, children, className, anchor, align = 'right' }: { open: boolean; onClose: () => void; children: ReactNode; className?: string; anchor: RefObject<HTMLElement | null>; align?: 'left' | 'right' }) {
  const [pos, setPos] = useState<{ top: number; left?: number; right?: number } | null>(null)
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const r = anchor.current?.getBoundingClientRect()
      if (!r) return
      setPos(align === 'right' ? { top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) } : { top: r.bottom + 8, left: Math.max(8, r.left) })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [open, anchor, align])
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  // Only `pos` gates the render now: the menu has to stay mounted while it is
  // closing so its exit animation can play. `pos` keeps its last value after
  // close, which is what the exiting panel should animate from.
  if (!pos) return null
  return createPortal(
    <>
      <MenuCatcher open={open} onClose={onClose} className="z-[60]" />
      <MenuPanel
        open={open} role="menu" origin="top" style={pos}
        className={cn('fixed z-[61] bg-surface rounded-2xl border border-line shadow-pop p-1.5 max-h-[70vh] overflow-y-auto scroll-thin', className)}
      >
        {children}
      </MenuPanel>
    </>,
    document.body,
  )
}
