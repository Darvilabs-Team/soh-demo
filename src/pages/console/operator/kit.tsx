// Shared bits for the operator (SOH) business screens.
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { Badge, Button, Field, Input, Modal } from '../../../components/ui'
import { cn } from '../../../lib/utils'
import { H, type Rag } from '../../../lib/mock/operator'

export const AXIS = { fontSize: 12, fill: 'var(--chart-axis)' }
export const GRID = { stroke: 'var(--chart-grid)', strokeDasharray: '3 3', vertical: false }
export const tip = { contentStyle: { borderRadius: 12, border: '1px solid var(--color-line)', background: 'var(--color-surface)', color: 'var(--color-ink)', boxShadow: '0 8px 24px -8px rgb(0 0 0 / .35)', fontSize: 12.5 } }

/** Coloured monogram + name for a hospital (or prospect). */
export function HospitalCell({ id, sub, link = false, size = 'md' }: { id: string; sub?: ReactNode; link?: boolean; size?: 'sm' | 'md' }) {
  const nav = useNavigate()
  const h = H(id)
  const mono = h.short.replace(/[^A-Za-z ]/g, '').split(' ').map((w) => w[0]).slice(0, 2).join('')
  const body = (
    <span className="flex items-center gap-2.5 min-w-0">
      <span className={cn('shrink-0 rounded-lg grid place-items-center text-white font-semibold', size === 'sm' ? 'size-7 text-[10.5px]' : 'size-8 text-[11.5px]')} style={{ background: h.brand }}>{mono}</span>
      <span className="min-w-0 text-left">
        <span className={cn('block font-medium truncate', link && 'group-hover:text-brand')}>{h.short}</span>
        <span className="block text-[12px] text-muted truncate">{sub ?? `${h.city}, ${h.country}`}</span>
      </span>
    </span>
  )
  if (!link) return body
  return <button type="button" onClick={() => nav('/app/tenants')} title={`Open ${h.name} in Tenants`} className="group cursor-pointer min-w-0">{body}</button>
}

export const RAG_TONE: Record<Rag, 'success' | 'warning' | 'danger'> = { green: 'success', amber: 'warning', red: 'danger' }
export function RagDot({ rag, className }: { rag: Rag; className?: string }) {
  return <span className={cn('inline-block size-2.5 rounded-full shrink-0', rag === 'green' ? 'bg-emerald-500' : rag === 'amber' ? 'bg-amber-500' : 'bg-rose-500', className)} />
}
export function RagBadge({ rag }: { rag: Rag }) {
  return <Badge tone={RAG_TONE[rag]} dot>{rag === 'green' ? 'On track' : rag === 'amber' ? 'At risk' : 'Off track'}</Badge>
}

/** Small horizontal meter used in usage tables. */
export function Meter({ value, max, forecast, className }: { value: number; max: number; forecast?: number; className?: string }) {
  const pct = max ? (value / max) * 100 : 0
  const fpct = max && forecast !== undefined ? (forecast / max) * 100 : 0
  const tone = fpct > 100 || pct > 100 ? 'bg-rose-500' : fpct > 85 || pct > 85 ? 'bg-amber-500' : 'bg-brand'
  return (
    <div className={cn('relative h-2 rounded-full bg-stone-100 overflow-hidden', className)}>
      {forecast !== undefined && <div className="absolute inset-y-0 left-0 bg-stone-200 rounded-full" style={{ width: `${Math.min(100, fpct)}%` }} />}
      <div className={cn('absolute inset-y-0 left-0 rounded-full transition-all duration-700', tone)} style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  )
}

/** Typed confirmation for risky actions. */
export function ConfirmTyped({ open, onClose, title, body, phrase, cta, onConfirm, loading, danger = true }: {
  open: boolean; onClose: () => void; title: ReactNode; body: ReactNode; phrase: string; cta: string; onConfirm: () => void; loading?: boolean; danger?: boolean
}) {
  const [v, setV] = useState('')
  const ok = v.trim().toUpperCase() === phrase.toUpperCase()
  return (
    <Modal open={open} onClose={() => { setV(''); onClose() }} title={title} size="sm"
      footer={<><Button variant="secondary" onClick={() => { setV(''); onClose() }}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} disabled={!ok} loading={loading} onClick={onConfirm}>{cta}</Button></>}>
      <div className="flex gap-3 rounded-xl bg-amber-50 ring-1 ring-amber-200 p-3 text-[13.5px] text-amber-900 mb-4">
        <AlertTriangle className="size-4 mt-0.5 shrink-0" /><div>{body}</div>
      </div>
      <Field label={<>Type <span className="font-mono font-semibold text-ink">{phrase}</span> to confirm</>}>
        <Input value={v} onChange={(e) => setV(e.target.value)} placeholder={phrase} autoFocus />
      </Field>
    </Modal>
  )
}

export function MiniStat({ label, value, hint, tone }: { label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: 'danger' | 'warning' | 'success' }) {
  return (
    <div className="rounded-xl border border-line p-3.5 min-w-0">
      <div className="text-[12px] text-muted truncate">{label}</div>
      <div className={cn('text-[19px] font-semibold tabular-nums mt-0.5 truncate', tone === 'danger' && 'text-rose-600', tone === 'warning' && 'text-amber-600', tone === 'success' && 'text-emerald-600')}>{value}</div>
      {hint && <div className="text-[11.5px] text-muted mt-0.5 truncate">{hint}</div>}
    </div>
  )
}

export const fmtD = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
export const fmtDY = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
export const pct = (n: number, d = 0) => `${n.toFixed(d)}%`
