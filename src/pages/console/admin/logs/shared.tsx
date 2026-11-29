import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bot, Check, Copy, CreditCard, Fingerprint, Headset, MessageSquareText, Network, Terminal, Watch, Webhook } from '../../../../components/icons'
import { Badge } from '../../../../components/ui'
import { useToast } from '../../../../lib/hooks'
import type { LogSource, LogStatus } from '../../../../lib/mock/logs'
import { cn } from '../../../../lib/utils'
import { MenuPanel } from '../../../../components/motion'

export const SOURCE_ICON: Record<LogSource, ReactNode> = {
  api: <Terminal />, webhooks: <Webhook />, hl7: <Network />, payments: <CreditCard />, messaging: <MessageSquareText />, nhid: <Fingerprint />, devices: <Watch />, ai: <Bot />, telephony: <Headset />,
}
export const SOURCE_TINT: Record<LogSource, string> = {
  api: 'bg-sky-50 text-sky-700', webhooks: 'bg-indigo-50 text-indigo-700', hl7: 'bg-brand-50 text-brand-700', payments: 'bg-emerald-50 text-emerald-700',
  messaging: 'bg-amber-50 text-amber-700', nhid: 'bg-rose-50 text-rose-700', devices: 'bg-stone-100 text-stone-700', ai: 'bg-ai-50 text-ai', telephony: 'bg-orange-50 text-orange-700',
}
export function SourceGlyph({ s, className }: { s: LogSource; className?: string }) {
  return <span className={cn('size-7 shrink-0 rounded-lg grid place-items-center [&>svg]:size-3.5', SOURCE_TINT[s], className)}>{SOURCE_ICON[s]}</span>
}

const STATUS_TONE: Record<LogStatus, 'success' | 'danger' | 'warning' | 'info'> = { success: 'success', failed: 'danger', retrying: 'warning', pending: 'info' }
const STATUS_LABEL: Record<LogStatus, string> = { success: 'Success', failed: 'Failed', retrying: 'Retrying', pending: 'Pending' }
export function LogStatusBadge({ s }: { s: LogStatus }) {
  return <Badge tone={STATUS_TONE[s]} dot>{STATUS_LABEL[s]}</Badge>
}

/** Generic tone for sub-statuses (payment, message, consent, ACK). */
export function SubStatus({ v }: { v: string }) {
  const k = /^\d{3}\b/.test(v) ? v.slice(0, 3) : v.toLowerCase()
  const tone = /^(success|delivered|read|matched|verified|granted|aa|accepted|200|201|204)$/.test(k) ? 'success'
    : /^(failed|mismatch|denied|ar|ae|rejected|revoked|expired|4\d\d|5\d\d)$/.test(k) ? 'danger'
      : /^(initiated|queued|pending|requested|pending review|modified)$/.test(k) ? 'warning'
        : /^(refunded|sent|n\/a|—|not shown)$/.test(k) ? 'neutral' : 'info'
  return <Badge tone={tone}>{v}</Badge>
}

export const fmtMs = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(ms >= 10000 ? 0 : 1)} s` : `${ms} ms`)
export const fmtClock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
export const fmtStamp = (iso: string) => {
  const d = new Date(iso)
  return `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}.${String(d.getMilliseconds()).padStart(3, '0')}`
}
export const shortId = (s: string, n = 10) => (s.length > n + 4 ? `${s.slice(0, n)}…` : s)
export const amount = (n: number, cur: 'NPR' | 'INR') => `${cur === 'INR' ? '\u20b9' : 'Rs.'}\u00a0${n.toLocaleString('en-IN')}`

/** Render «PHI» segments masked (or highlighted when revealed). */
export function Phi({ text, revealed }: { text: string; revealed: boolean }) {
  const parts = text.split(/(\u00ab[^\u00bb]*\u00bb)/g)
  return (
    <>
      {parts.map((p, i) => {
        if (!p.startsWith('\u00ab')) return p
        const v = p.slice(1, -1)
        return revealed
          ? <mark key={i} className="bg-amber-200/40 text-inherit rounded-[3px] px-0.5" title="PHI — revealed and audited">{v}</mark>
          : <span key={i} className="rounded-[3px] px-0.5 bg-white/10 text-amber-200/90 tracking-tight" title="PHI masked — Reveal requires a reason and is audited">{maskForDisplay(v)}</span>
      })}
    </>
  )
}
function maskForDisplay(v: string) {
  if (/^\+?\d[\d\s-]{6,}$/.test(v)) return v.slice(0, 4) + '\u2022'.repeat(Math.max(3, v.length - 7)) + v.slice(-3)
  if (/^MRN-/.test(v)) return 'MRN-\u2022\u2022\u2022' + v.slice(-3)
  if (v.includes('@')) return v[0] + '\u2022\u2022\u2022\u2022@' + v.split('@')[1]
  return v.replace(/[A-Za-z0-9]+/g, (w) => (w.length <= 1 ? '\u2022' : w[0] + '\u2022'.repeat(Math.min(6, w.length - 1))))
}
export const unwrapPhi = (s: string, revealed: boolean) => (revealed ? s.replace(/[\u00ab\u00bb]/g, '') : s.replace(/\u00ab([^\u00bb]*)\u00bb/g, (_, v: string) => maskForDisplay(v)))

/** Minimal JSON highlighter that keeps PHI masking inside string tokens. */
export function JsonView({ text, revealed }: { text: string; revealed: boolean }) {
  if (!text) return <span className="text-white/60 italic">(empty body)</span>
  const out: ReactNode[] = []
  const re = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/g
  let last = 0
  let m: RegExpExecArray | null
  let k = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    if (m[1]) out.push(<span key={k++} className={m[2] ? 'text-sky-300' : 'text-emerald-200'}><Phi text={m[1]} revealed={revealed} /></span>, m[2] ?? '')
    else if (m[3]) out.push(<span key={k++} className="text-violet-300">{m[3]}</span>)
    else out.push(<span key={k++} className="text-amber-200">{m[4]}</span>)
    last = re.lastIndex
  }
  out.push(text.slice(last))
  return <>{out}</>
}

export function CopyBtn({ text, label = 'Copy', what, className }: { text: string; label?: string; what?: string; className?: string }) {
  const toast = useToast()
  const [ok, setOk] = useState(false)
  const t = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(t.current), [])
  return (
    <button type="button" className={cn('inline-flex items-center gap-1 h-7 px-2 rounded-lg text-[12px] font-medium text-muted hover:text-ink hover:bg-ink/5 transition cursor-pointer', className)}
      onClick={(e) => {
        e.stopPropagation()
        navigator.clipboard?.writeText(text).catch(() => {})
        setOk(true); window.clearTimeout(t.current); t.current = window.setTimeout(() => setOk(false), 1400)
        if (what) toast.success(what)
      }}>
      {ok ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}{label}
    </button>
  )
}

/** Small anchored popover menu (closes on outside click / Escape). */
export function Popover({ trigger, children, align = 'right', width = 280 }: { trigger: (open: boolean, toggle: () => void) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right'; width?: number }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [open])
  return (
    <div ref={ref} className="relative">
      {trigger(open, () => setOpen((o) => !o))}
      <MenuPanel
        open={open} role="menu" origin={align === 'right' ? 'top-right' : 'top-left'}
        className={cn('absolute z-40 mt-2 rounded-2xl bg-surface border border-line shadow-pop p-1.5 max-w-[calc(100vw-2rem)]', align === 'right' ? 'right-0' : 'left-0')}
        style={{ width }}
      >
        {children(() => setOpen(false))}
      </MenuPanel>
    </div>
  )
}
export function MenuItem({ icon, children, hint, onClick, active }: { icon?: ReactNode; children: ReactNode; hint?: ReactNode; onClick: () => void; active?: boolean }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} className={cn('w-full flex items-start gap-2.5 px-3 py-2 rounded-xl text-left text-[13px] hover:bg-stone-50 cursor-pointer', active && 'bg-brand-50')}>
      {icon && <span className="mt-0.5 text-muted [&>svg]:size-4">{icon}</span>}
      <span className="flex-1 min-w-0"><span className="block font-medium text-ink">{children}</span>{hint && <span className="block text-[11.5px] text-muted mt-0.5">{hint}</span>}</span>
    </button>
  )
}

export function ChartTip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null
  const total = payload.reduce((s, p) => s + p.value, 0)
  return (
    <div className="rounded-xl bg-surface shadow-pop border border-line px-3 py-2 text-[12px] min-w-[150px]">
      <div className="font-semibold mb-1">{label}</div>
      {payload.map((p) => <div key={p.name} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: p.color }} /><span className="flex-1">{p.name}</span><b className="tabular-nums">{p.value.toLocaleString()}</b></div>)}
      <div className="flex justify-between border-t border-line mt-1 pt-1 text-muted"><span>Total</span><span className="tabular-nums">{total.toLocaleString()}</span></div>
    </div>
  )
}
