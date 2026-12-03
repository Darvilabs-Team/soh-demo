// Building blocks for the video call screens: the doctor's call room and the
// nurse's intake room share the same stage, tiles and controls.

import type { ReactNode } from 'react'
import { X } from './icons'
import { Avatar } from './ui'
import { MenuCatcher, MenuPanel } from './motion'
import { webcamFeedFor } from '../lib/media'
import { cn, gradFor } from '../lib/utils'

export function CallOverlay({ dark, children }: { dark?: boolean; children: ReactNode }) {
  return <div className={cn('fixed inset-0 z-40 flex flex-col', dark ? 'bg-panel' : 'bg-canvas')}>{children}</div>
}

export function NetBars({ n }: { n: number }) {
  return (
    <span className="inline-flex items-end gap-[2px] h-3" title={`Network quality ${n}/4`}>
      {[1, 2, 3, 4].map((i) => <span key={i} className={cn('w-[3px] rounded-sm transition-colors', i <= n ? (n <= 1 ? 'bg-amber-400' : 'bg-emerald-400') : 'bg-white/20')} style={{ height: `${i * 25}%` }} />)}
    </span>
  )
}

export function PatientTile({ name, speaking, degraded }: { name: string; speaking: boolean; degraded: boolean }) {
  const feed = webcamFeedFor(name)
  return (
    <div className={cn('absolute inset-0 transition duration-700', degraded && 'saturate-50')}>
      {feed ? (
        <div className={cn('absolute inset-0 transition', degraded && 'blur-[4px]')}>
          <img src={feed} alt={name} className="size-full object-cover object-top" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/20" />
        </div>
      ) : (
        <>
          <div className="absolute -inset-20 opacity-60 blur-3xl" style={{ background: gradFor(name) }} />
          <div className="absolute inset-0 bg-gradient-to-b from-scrim/30 via-scrim/40 to-scrim/80" />
          <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(rgb(255 255 255) 1px, transparent 1px)', backgroundSize: '18px 18px' }} />
          <div className={cn('absolute inset-0 grid place-items-center transition', degraded && 'blur-[3px]')}>
            <div className="relative">
              {speaking && <>
                <span className="absolute -inset-3 rounded-full ring-2 ring-white/25 animate-ping" style={{ animationDuration: '1.6s' }} />
                <span className="absolute -inset-1.5 rounded-full ring-4 ring-brand-400/70" />
              </>}
              <Avatar name={name} size={128} className="ring-4 ring-white/10 shadow-2xl" />
            </div>
          </div>
        </>
      )}
      {degraded && <div className="absolute left-4 top-4 text-[12px] text-white/85 bg-black/45 backdrop-blur px-2.5 py-1 rounded-md">Low bandwidth · switched to audio-first</div>}
    </div>
  )
}

export function SmallTile({ name, role, speaking, onRemove }: { name: string; role: string; speaking?: boolean; onRemove?: () => void }) {
  const feed = webcamFeedFor(name)
  return (
    <div className={cn('group relative aspect-video rounded-xl overflow-hidden ring-1 shadow-pop animate-fade-up', speaking ? 'ring-2 ring-brand-400' : 'ring-white/15')}>
      {feed ? (
        <>
          <img src={feed} alt={name} className="size-full object-cover object-top" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
        </>
      ) : (
        <>
          <div className="absolute inset-0 opacity-70" style={{ background: gradFor(name) }} />
          <div className="absolute inset-0 bg-scrim/45" />
          <div className="absolute inset-0 grid place-items-center"><Avatar name={name} size={34} /></div>
        </>
      )}
      <span className="absolute left-2 bottom-1.5 right-2 text-[10.5px] text-white truncate"><span className="font-semibold">{name}</span> <span className="text-white/70">· {role}</span></span>
      {onRemove && <button onClick={onRemove} className="absolute right-1 top-1 size-6 rounded-md bg-black/40 text-white/80 grid place-items-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition cursor-pointer" aria-label={`Remove ${name}`}><X className="size-3.5" /></button>}
    </div>
  )
}

export function Ctl({ icon, label, onClick, off, active, rec, badge }: { icon: ReactNode; label: string; onClick: () => void; off?: boolean; active?: boolean; rec?: boolean; badge?: number }) {
  return (
    <button onClick={onClick} className="shrink-0 flex flex-col items-center gap-1 w-[60px] cursor-pointer group" aria-label={label} title={label}>
      <span className={cn('relative size-11 rounded-2xl grid place-items-center transition [&>svg]:size-[18px]',
        rec ? 'bg-rose-600 text-white' : off ? 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30' : active ? 'bg-brand text-white' : 'bg-white/[0.08] text-white hover:bg-white/[0.15]')}>
        {icon}
        {!!badge && <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-ink text-[10.5px] font-bold grid place-items-center">{badge}</span>}
      </span>
      <span className="text-[10.5px] text-white/55 group-hover:text-white/85 whitespace-nowrap">{label}</span>
    </button>
  )
}

/**
 * Takes `open` rather than being mounted conditionally: the exit animation
 * needs the element to survive until it has played. Anchored above the call
 * toolbar, so it unfolds upward from its button.
 */
export function CallPopover({ open, children, onClose, title }: { open: boolean; children: ReactNode; onClose: () => void; title: string }) {
  return (
    <>
      <MenuCatcher open={open} onClose={onClose} className="z-10" />
      <MenuPanel open={open} origin="bottom" className="absolute z-20 bottom-full mb-3 left-1/2 -translate-x-1/2 w-[min(380px,calc(100vw-2rem))] rounded-2xl bg-panel-2 text-white ring-1 ring-white/10 shadow-pop p-4">
        <div className="flex items-center justify-between mb-3"><span className="text-[13px] font-semibold">{title}</span><button onClick={onClose} className="text-white/50 hover:text-white cursor-pointer" aria-label="Close"><X className="size-4" /></button></div>
        {children}
      </MenuPanel>
    </>
  )
}
