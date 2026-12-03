import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Check, CheckCircle2, Info, Loader2, MonitorSmartphone, Moon, Sparkles, Sun, X } from './icons'
import { AnimatedNumber, parseFigure } from './motion'
import { DUR, EASE, SPRING, dialogVariants, drawerVariants, scrimVariants, sheetVariants, toastVariants } from '../lib/motion'
import { cn, gradFor, initials } from '../lib/utils'
import { avatarPhotoFor } from '../lib/media'
import { useToastState } from '../lib/hooks'
import { useTheme, type Theme } from '../lib/theme'

// ---------------- Button ----------------
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ai' | 'dark' | 'outline'
const btnStyles: Record<BtnVariant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-600',
  secondary: 'bg-surface text-ink border border-stone-300/80 hover:bg-stone-50 hover:border-stone-400/80',
  outline: 'bg-transparent text-brand-700 border border-brand-200 hover:bg-brand-50',
  ghost: 'text-ink/70 hover:text-ink hover:bg-ink/5',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  ai: 'ai-gradient text-white hover:brightness-105',
  dark: 'bg-panel text-white hover:bg-panel-2',
}
export function Button({ variant = 'primary', size = 'md', loading, icon, className, children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: ReactNode }) {
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 font-medium rounded-lg transition-colors duration-150 whitespace-nowrap select-none disabled:opacity-55 disabled:pointer-events-none cursor-pointer',
        size === 'sm' && 'h-8 px-3 text-[12.5px] rounded-md',
        size === 'md' && 'h-9.5 px-3.5 text-[13.5px]',
        size === 'lg' && 'h-11 px-5 text-[14.5px]',
        btnStyles[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  )
}
export function IconButton({ className, children, label, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button aria-label={label} title={label} className={cn('inline-flex items-center justify-center size-8.5 rounded-lg text-ink/70 hover:text-ink hover:bg-ink/5 transition cursor-pointer', className)} {...rest}>
      {children}
    </button>
  )
}

// ---------------- Card ----------------
export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('bg-surface rounded-xl border border-line shadow-card', className)} {...rest}>{children}</div>
}
export function CardHeader({ title, subtitle, action, icon, className }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-x-4 gap-y-2.5 px-5 pt-4.5 pb-3', className)}>
      <div className="flex items-start gap-2.5 min-w-0">
        {icon && <div className="mt-0.5 size-7.5 shrink-0 rounded-md bg-stone-100 text-ink/75 grid place-items-center [&>svg]:size-4">{icon}</div>}
        <div className="min-w-0">
          <h3 className="font-semibold text-[14.5px] text-ink tracking-tight">{title}</h3>
          {subtitle && <p className="text-[12.5px] text-muted mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  )
}

// ---------------- Badge ----------------
type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'ai' | 'dark'
const tones: Record<Tone, string> = {
  neutral: 'bg-stone-100 text-stone-700 ring-stone-200',
  brand: 'bg-brand-50 text-brand-700 ring-brand-200',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-800 ring-amber-200',
  danger: 'bg-rose-50 text-rose-700 ring-rose-200',
  info: 'bg-sky-50 text-sky-700 ring-sky-200',
  ai: 'bg-ai-50 text-ai ring-ai-100',
  dark: 'bg-panel text-white ring-panel',
}
/**
 * `cn` only joins classes, so a caller's `hidden` would lose to a built-in
 * `inline-flex`. Leave the built-in display out when the caller hides the
 * element (e.g. `hidden sm:inline-flex`), so the caller's classes decide.
 */
const inlineFlexUnlessHidden = (className?: string) => (/(^|\s)hidden(\s|$)/.test(className ?? '') ? '' : 'inline-flex')

export function Badge({ tone = 'neutral', children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn(inlineFlexUnlessHidden(className), 'items-center gap-1.5 h-6 px-2 rounded-md text-[12px] font-medium ring-1 ring-inset whitespace-nowrap', tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}
export const statusTone = (s: string): Tone =>
  ({
    completed: 'success', paid: 'success', active: 'success', delivered: 'success', 'report-ready': 'success', live: 'success', signed: 'success', accepted: 'success',
    scheduled: 'info', confirmed: 'info', open: 'info', placed: 'info', processing: 'info', 'sample-collected': 'info', dispatched: 'info',
    'checked-in': 'brand', 'in-progress': 'brand', 'in-care': 'brand', shared: 'brand', exported: 'brand',
    waiting: 'warning', due: 'warning', partial: 'warning', 'awaiting-patient': 'warning', requested: 'warning', invited: 'warning', moderate: 'warning', warning: 'warning', priority: 'warning', onboarding: 'warning', modified: 'warning',
    cancelled: 'neutral', closed: 'neutral', refunded: 'neutral', disabled: 'neutral', routine: 'neutral', viewed: 'neutral', low: 'success', info: 'info',
    overdue: 'danger', high: 'danger', critical: 'danger', urgent: 'danger', rejected: 'danger',
  } as Record<string, Tone>)[s] ?? 'neutral'
export const label = (s: string) => s.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())
export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={statusTone(status)} dot>{label(status)}</Badge>
}

// ---------------- AI labelling (human-in-the-loop) ----------------
export function AIBadge({ children = 'Assisted', className }: { children?: ReactNode; className?: string }) {
  return (
    <span className={cn(inlineFlexUnlessHidden(className), 'items-center gap-1.5 h-5.5 px-2 rounded text-[11px] font-medium bg-ai-50 text-ai ring-1 ring-inset ring-ai-100 whitespace-nowrap', className)}>
      <span className="size-1.5 rounded-full bg-ai/75" /> {children}
    </span>
  )
}
export function Confidence({ value, className }: { value: number; className?: string }) {
  const pct = Math.round(value * 100)
  const color = pct >= 85 ? 'bg-emerald-600' : pct >= 70 ? 'bg-amber-500' : 'bg-stone-400'
  return (
    <div className={cn('flex items-center gap-2', className)} title={`Model confidence ${pct}%`}>
      <div className="h-1.5 w-14 rounded-full bg-stone-100 overflow-hidden"><div className={cn('h-full rounded-full', color)} style={{ width: `${pct}%` }} /></div>
      <span className="text-[12px] tabular-nums text-muted font-medium">{pct}%</span>
    </div>
  )
}
export function HumanReviewNote({ className }: { className?: string }) {
  return (
    <p className={cn('flex items-center gap-1.5 text-[12px] text-muted', className)}>
      <span className="size-1.5 rounded-full bg-ai/70 shrink-0" /> Clinician verification required before patient release.
    </p>
  )
}

// ---------------- Avatar ----------------
export function Avatar({ name, size = 36, ring, online, className }: { name: string; size?: number; ring?: boolean; online?: boolean; className?: string }) {
  const photo = avatarPhotoFor(name)
  return (
    <span
      className={cn(
        'relative inline-grid place-items-center shrink-0 rounded-full text-white font-semibold select-none',
        photo && 'bg-stone-200 ring-1 ring-inset ring-black/10',
        ring && 'ring-2 ring-surface',
        className,
      )}
      style={{ width: size, height: size, background: photo ? undefined : gradFor(name), fontSize: size * 0.36 }}
    >
      {photo ? (
        <img src={photo} alt={name} loading="lazy" className="size-full rounded-full object-cover" />
      ) : (
        initials(name)
      )}
      {online !== undefined && <span className={cn('absolute bottom-0 right-0 rounded-full ring-2 ring-surface', online ? 'bg-emerald-500' : 'bg-stone-300')} style={{ width: size * 0.28, height: size * 0.28 }} />}
    </span>
  )
}

// ---------------- Form controls ----------------
export function Field({ label: l, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="block text-[13px] font-medium text-ink/80 mb-1.5">{l}</span>
      {children}
      {hint && <span className="block text-[12px] text-muted mt-1">{hint}</span>}
    </label>
  )
}
const inputCls = 'w-full h-9.5 px-3 rounded-lg border border-stone-300/85 bg-surface text-sm text-ink placeholder:text-stone-400 outline-none transition focus:border-brand focus:ring-3 focus:ring-brand/10'
export function Input({ className, icon, ...rest }: InputHTMLAttributes<HTMLInputElement> & { icon?: ReactNode }) {
  if (icon)
    return (
      <div className={cn('relative', className)}>
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 [&>svg]:size-4">{icon}</span>
        <input className={cn(inputCls, 'pl-9')} {...rest} />
      </div>
    )
  return <input className={cn(inputCls, className)} {...rest} />
}
export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(inputCls, 'h-auto py-2.5 min-h-[90px] resize-y leading-relaxed', className)} {...rest} />
}
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(inputCls, 'pr-8 appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%2712%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%2366727a%27 stroke-width=%272.5%27%3E%3Cpath d=%27m6 9 6 6 6-6%27/%3E%3C/svg%3E")] bg-no-repeat bg-[right_0.75rem_center] cursor-pointer', className)} {...rest}>
      {children}
    </select>
  )
}
export function Toggle({ checked, onChange, label: l, description }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; description?: ReactNode }) {
  return (
    <label className="flex items-start justify-between gap-4 cursor-pointer select-none">
      {(l || description) && (
        <span>
          {l && <span className="block text-sm font-medium text-ink">{l}</span>}
          {description && <span className="block text-[13px] text-muted mt-0.5">{description}</span>}
        </span>
      )}
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={cn('relative shrink-0 h-6 w-11 rounded-full transition-colors cursor-pointer', checked ? 'bg-brand' : 'bg-stone-300')}>
        <span className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} />
      </button>
    </label>
  )
}
export function Checkbox({ checked, onChange, label: l }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode }) {
  return (
    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 rounded accent-[var(--brand)] cursor-pointer" />
      {l}
    </label>
  )
}

// ---------------- Tabs / Segmented ----------------
export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { id: T; label: ReactNode; count?: number }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cn('flex items-center gap-1 border-b border-line overflow-x-auto scroll-thin', className)}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
        const i = tabs.findIndex((t) => t.id === value)
        const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]
        e.preventDefault(); onChange(n.id)
        requestAnimationFrame(() => (e.currentTarget.querySelector('[aria-selected="true"]') as HTMLElement | null)?.focus())
      }}>
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={value === t.id} tabIndex={value === t.id ? 0 : -1} onClick={() => onChange(t.id)} className={cn('relative px-3.5 h-10 text-sm font-medium whitespace-nowrap transition cursor-pointer', value === t.id ? 'text-ink' : 'text-muted hover:text-ink')}>
          <span className="inline-flex items-center gap-2">
            {t.label}
            {t.count !== undefined && <span className={cn('text-[11px] px-1.5 rounded-md tabular-nums', value === t.id ? 'bg-panel text-white' : 'bg-stone-100 text-stone-600')}>{t.count}</span>}
          </span>
          {value === t.id && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand" />}
        </button>
      ))}
    </div>
  )
}
export function Segmented<T extends string>({ options, value, onChange, className }: { options: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cn('inline-flex p-1 rounded-xl bg-stone-100 border border-line', className)}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} className={cn('h-8 px-3 rounded-lg text-[13px] font-medium transition cursor-pointer inline-flex items-center gap-1.5', value === o.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ---------------- Overlays ----------------
// Shared dialog behaviour: Escape closes, Tab stays inside, focus moves in on open
// and returns to the trigger on close, and the page behind stops scrolling.
function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusables = () => Array.from(ref.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])') ?? []).filter((el) => el.offsetParent !== null)
    requestAnimationFrame(() => {
      if (ref.current && !ref.current.contains(document.activeElement)) {
        const f = focusables()
        ;(f.find((el) => el.getAttribute('aria-label') !== 'Close') ?? f[0] ?? ref.current).focus()
      }
    })
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); return }
      if (e.key !== 'Tab' || !ref.current) return
      const f = focusables(); if (!f.length) return
      const first = f[0], last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', h)
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = overflow; prev?.focus?.() }
  }, [open])
  return ref
}
/**
 * True below the `sm` breakpoint, where a dialog becomes a bottom sheet.
 * Read at render rather than from a CSS class because the two cases need
 * different variants, not different styling.
 */
function useIsSheet() {
  const [sheet, setSheet] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)')
    const on = () => setSheet(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return sheet
}

/**
 * The dialog and drawer below stay mounted while closed so AnimatePresence can
 * play their exit. `useDialog` still receives `open`, so focus trapping and
 * scroll locking are unchanged — only the unmount is deferred.
 *
 * On phones the dialog docks to the bottom edge and slides, which is the
 * gesture a sheet should have; from `sm` up it is a floating panel that scales
 * in. Two variant sets rather than one compromise.
 */
export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const ref = useDialog(open, onClose)
  const tid = useId()
  const sheet = useIsSheet()
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6">
          <motion.div
            aria-hidden onClick={onClose}
            variants={scrimVariants} initial="initial" animate="animate" exit="exit"
            className="absolute inset-0 bg-scrim/40 backdrop-blur-[2px]"
          />
          <motion.div
            ref={ref} role="dialog" aria-modal="true" aria-labelledby={tid} tabIndex={-1}
            variants={sheet ? sheetVariants : dialogVariants}
            initial="initial" animate="animate" exit="exit"
            className={cn('relative w-full bg-surface rounded-t-2xl sm:rounded-2xl border border-line shadow-pop outline-none max-h-[92vh] flex flex-col', size === 'sm' && 'sm:max-w-md', size === 'md' && 'sm:max-w-xl', size === 'lg' && 'sm:max-w-3xl', size === 'xl' && 'sm:max-w-5xl')}
          >
            <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-3.5">
              <div>
                <h2 id={tid} className="text-[17px] font-semibold tracking-tight">{title}</h2>
                {subtitle && <p className="text-[13px] text-muted mt-0.5">{subtitle}</p>}
              </div>
              <IconButton label="Close" onClick={onClose} className="-mr-2 -mt-1"><X className="size-4.5" /></IconButton>
            </div>
            <div className="px-6 pb-5 overflow-y-auto scroll-thin">{children}</div>
            {footer && <div className="px-6 py-3.5 border-t border-line flex flex-wrap items-center justify-end gap-2 bg-stone-50/60 rounded-b-2xl">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
export function Drawer({ open, onClose, title, subtitle, children, footer, width = 520 }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; width?: number }) {
  const ref = useDialog(open, onClose)
  const tid = useId()
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div
            aria-hidden onClick={onClose}
            variants={scrimVariants} initial="initial" animate="animate" exit="exit"
            className="absolute inset-0 bg-scrim/30 backdrop-blur-[1px]"
          />
          <motion.aside
            ref={ref} role="dialog" aria-modal="true" aria-labelledby={tid} tabIndex={-1}
            variants={drawerVariants} initial="initial" animate="animate" exit="exit"
            className="absolute right-0 top-0 h-full w-full bg-surface shadow-pop flex flex-col outline-none"
            /* Never the full width of the screen. On a phone a 640px drawer is
               simply the whole page, with no scrim left to tap and no sense of
               being an overlay at all - the close button becomes the only way
               out. Holding back 3rem keeps that affordance at every size
               without needing a breakpoint. */
            style={{ maxWidth: `min(${width}px, calc(100vw - 3rem))` }}
          >
            <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-line">
              <div>
                <h2 id={tid} className="text-lg font-semibold tracking-tight">{title}</h2>
                {subtitle && <p className="text-sm text-muted mt-0.5">{subtitle}</p>}
              </div>
              <IconButton label="Close" onClick={onClose} className="-mr-2"><X className="size-5" /></IconButton>
            </div>
            {/* Drawer body content arrives a beat after the panel, so the panel
                reads as the thing that moved rather than the text inside it. */}
            <motion.div
              className="flex-1 overflow-y-auto scroll-thin px-6 py-5"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              transition={{ duration: DUR.base, delay: 0.08, ease: EASE.standard }}
            >
              {children}
            </motion.div>
            {footer && <div className="px-6 py-4 border-t border-line flex flex-wrap items-center justify-end gap-2">{footer}</div>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

// ---------------- Toaster ----------------
export function Toaster() {
  const { toasts, dismiss } = useToastState()
  return createPortal(
    <div aria-live="polite" aria-relevant="additions" className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2 w-[min(380px,calc(100vw-2.5rem))]">
      {/* `layout` on each toast lets the survivors slide up when one in the
          middle of the stack is dismissed, instead of snapping. */}
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id} layout
            role={t.kind === 'error' ? 'alert' : 'status'}
            variants={toastVariants} initial="initial" animate="animate" exit="exit"
            transition={SPRING.snappy}
            className="flex items-start gap-3 p-3.5 pr-2 rounded-2xl bg-panel text-white shadow-pop"
          >
            <span className="mt-0.5" aria-hidden>
              {t.kind === 'success' && <CheckCircle2 className="size-5 text-emerald-400" />}
              {t.kind === 'error' && <AlertTriangle className="size-5 text-rose-400" />}
              {t.kind === 'info' && <Info className="size-5 text-sky-300" />}
              {t.kind === 'ai' && <Sparkles className="size-5 text-violet-300" />}
            </span>
            <p className="text-sm leading-snug flex-1 pt-0.5">{t.text}</p>
            <button type="button" aria-label="Dismiss notification" onClick={() => dismiss(t.id)} className="p-1 text-white/50 hover:text-white cursor-pointer"><X className="size-4" /></button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  )
}

// ---------------- Misc ----------------
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} />
}
export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-5">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex-1 space-y-2"><Skeleton className="h-3 w-1/3" /><Skeleton className="h-3 w-2/3" /></div>
        </div>
      ))}
    </div>
  )
}
export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('size-5 animate-spin text-brand', className)} />
}
export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5 animate-fade-up">
      <div>
        {eyebrow && <div className="text-[12px] font-medium text-muted mb-1">{eyebrow}</div>}
        <h1 className="text-[23px] md:text-[26px] leading-[1.18] tracking-[-0.02em] font-semibold text-ink">{title}</h1>
        {subtitle && <p className="text-[13.5px] text-muted mt-1 max-w-2xl leading-relaxed">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
/**
 * Counts a stat up when it scrolls into view — but only when the value really
 * is a figure. `value` is a ReactNode and in this codebase it is sometimes a
 * string like "3 of 12" or an element; anything parseFigure cannot read
 * cleanly is rendered untouched rather than mangled.
 */
function StatFigure({ value }: { value: ReactNode }) {
  if (typeof value === 'number') return <AnimatedNumber value={value} />
  if (typeof value !== 'string') return <>{value}</>
  const f = parseFigure(value)
  if (!f) return <>{value}</>
  return <AnimatedNumber value={f.value} decimals={f.decimals} grouped={f.grouped} prefix={f.prefix} suffix={f.suffix} />
}

export function Stat({ label: l, value, delta, icon, tone = 'brand', hint }: { label: ReactNode; value: ReactNode; delta?: { value: string; up?: boolean; good?: boolean }; icon?: ReactNode; tone?: 'brand' | 'ai' | 'danger' | 'warning' | 'success'; hint?: ReactNode }) {
  const toneCls = { brand: 'bg-stone-100 text-ink/70', ai: 'bg-ai-50 text-ai', danger: 'bg-rose-50 text-rose-600', warning: 'bg-amber-50 text-amber-700', success: 'bg-emerald-50 text-emerald-700' }[tone]
  return (
    <Card className="p-4.5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12.5px] font-medium text-muted">{l}</span>
        {icon && <span className={cn('size-7 rounded-md grid place-items-center [&>svg]:size-3.5', toneCls)}>{icon}</span>}
      </div>
      <div className="mt-2 text-[24px] font-semibold tracking-tight tabular-nums text-ink leading-none"><StatFigure value={value} /></div>
      <div className="mt-2 flex items-center gap-1.5 text-[12px]">
        {delta && <span className={cn('font-semibold', (delta.good ?? delta.up) ? 'text-emerald-700' : 'text-rose-600')}>{delta.up ? '↑' : '↓'} {delta.value}</span>}
        {hint && <span className="text-muted truncate">{hint}</span>}
      </div>
    </Card>
  )
}
export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: ReactNode; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="text-center py-14 px-6">
      <div className="mx-auto size-12 rounded-2xl bg-brand-50 text-brand grid place-items-center [&>svg]:size-6">{icon}</div>
      <h3 className="mt-4 font-semibold">{title}</h3>
      {body && <p className="text-sm text-muted mt-1 max-w-sm mx-auto">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
export function Progress({ value, className, tone = 'brand' }: { value: number; className?: string; tone?: 'brand' | 'ai' | 'success' | 'warning' | 'danger' }) {
  const c = { brand: 'bg-brand', ai: 'ai-gradient', success: 'bg-emerald-500', warning: 'bg-amber-500', danger: 'bg-rose-500' }[tone]
  return <div className={cn('h-2 rounded-full bg-stone-100 overflow-hidden', className)}><div className={cn('h-full rounded-full transition-all duration-700', c)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>
}
/** Phases no longer shown — the demo presents every module as available. Kept so older call sites compile. */
export function PhaseBadge(_: { phase?: number }) { return null
}
function _LegacyPhaseBadge({ phase = 2 }: { phase?: number }) {
  return <Badge tone="ai" className="uppercase tracking-wide text-[10.5px]">Phase {phase}</Badge>
}
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex items-center h-5 px-1.5 rounded border border-white/15 bg-white/5 text-[11px] font-medium text-white/60">{children}</kbd>
}
export function Table({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-x-auto scroll-thin', className)}>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[12px] uppercase tracking-wide text-muted border-b border-line">
            {head.map((h, i) => <th key={i} className="font-medium px-5 py-3 whitespace-nowrap">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  )
}
export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => <td className={cn('px-5 py-3.5 align-middle', className)}>{children}</td>

// ---------------- Appearance switcher ----------------
// Three pieces, same state: `ThemeToggle` (header, one tap flips light ⇄ dark),
// `ThemeSegment` (compact three-way, for dropdown menus) and `ThemeChoice`
// (the full picker on settings pages). "System" follows the device setting.
const THEME_OPTS: { id: Theme; label: string; short: string; hint: string; icon: ReactNode }[] = [
  { id: 'light', label: 'Light', short: 'Light', hint: 'Bright clinical surfaces', icon: <Sun className="size-4" /> },
  { id: 'dark', label: 'Dark', short: 'Dark', hint: 'Low light & night shifts', icon: <Moon className="size-4" /> },
  { id: 'system', label: 'Follow system', short: 'Auto', hint: 'Match this device', icon: <MonitorSmartphone className="size-4" /> },
]

export function ThemeToggle({ className, tone = 'light' }: { className?: string; tone?: 'light' | 'dark' }) {
  const { theme, resolved, toggle } = useTheme()
  const next = resolved === 'dark' ? 'light' : 'dark'
  return (
    <button
      onClick={toggle}
      aria-label={`Switch to ${next} appearance`}
      title={`${theme === 'system' ? 'Following system' : resolved === 'dark' ? 'Dark' : 'Light'} appearance · switch to ${next}`}
      className={cn('size-10 grid place-items-center rounded-xl transition cursor-pointer',
        tone === 'dark' ? 'text-white/70 hover:text-white hover:bg-white/10' : 'text-ink/70 hover:text-ink hover:bg-ink/5', className)}
    >
      <span className="relative block size-5">
        <Sun className={cn('absolute inset-0 size-5 transition-all duration-300', resolved === 'dark' ? 'opacity-0 -rotate-90 scale-50' : 'opacity-100 rotate-0 scale-100')} />
        <Moon className={cn('absolute inset-0 size-5 transition-all duration-300', resolved === 'dark' ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 rotate-90 scale-50')} />
      </span>
    </button>
  )
}

/** Compact Light / Dark / Auto control, sized for a dropdown menu row. */
export function ThemeSegment({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme()
  return (
    <div role="radiogroup" aria-label="Appearance" className={cn('inline-flex p-0.5 rounded-lg bg-stone-100 border border-line w-full', className)}>
      {THEME_OPTS.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={theme === o.id} onClick={() => setTheme(o.id)} title={o.hint}
          className={cn('flex-1 h-7 rounded-md text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition cursor-pointer',
            theme === o.id ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink')}>
          <span className="[&>svg]:size-3.5">{o.icon}</span>{o.short}
        </button>
      ))}
    </div>
  )
}

/** Three-way appearance picker for settings pages. */
export function ThemeChoice({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme()
  return (
    <div className={cn('grid sm:grid-cols-3 gap-2.5', className)}>
      {THEME_OPTS.map((o) => {
        const on = theme === o.id
        return (
          <button key={o.id} type="button" onClick={() => setTheme(o.id)} aria-pressed={on}
            className={cn('text-left p-3 rounded-xl border transition cursor-pointer', on ? 'border-brand bg-brand-50/60 ring-2 ring-brand/15' : 'border-line bg-surface hover:border-stone-300')}>
            <span className="flex items-center gap-2">
              <span className={cn('size-7 rounded-lg grid place-items-center', on ? 'bg-brand text-white' : 'bg-stone-100 text-muted')}>{o.icon}</span>
              <span className="text-[13.5px] font-medium">{o.label}</span>
              {on && <Check className="size-4 text-brand ml-auto" />}
            </span>
            <span className="block text-[12px] text-muted mt-1.5">{o.hint}</span>
            <span aria-hidden className={cn('mt-2.5 h-8 rounded-lg border flex items-center gap-1 px-1.5',
              o.id === 'dark' ? 'bg-[#0f1b21] border-[#22343b]' : o.id === 'light' ? 'bg-white border-stone-200' : 'bg-gradient-to-r from-white to-[#0f1b21] border-stone-200')}>
              <span className="h-1.5 w-6 rounded-full bg-brand" />
              <span className={cn('h-1.5 w-8 rounded-full', o.id === 'dark' ? 'bg-white/25' : 'bg-stone-300')} />
            </span>
          </button>
        )
      })}
    </div>
  )
}
