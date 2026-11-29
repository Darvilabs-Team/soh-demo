// Shared building blocks for the SOH platform super-admin console.
import { useEffect, useState, type ReactNode } from 'react'
import { ShieldCheck } from '../../../components/icons'
import { Button, Field, Input, Modal, Textarea } from '../../../components/ui'
import { cn } from '../../../lib/utils'
import { ROLE_USER, useSession } from '../../../lib/hooks'
import { tenantsSync } from '../../../lib/mock/platform'

export const AXIS = { tick: { fontSize: 12, fill: 'var(--chart-axis)' }, axisLine: false, tickLine: false } as const
export const GRID = { vertical: false, stroke: 'var(--chart-grid)', strokeDasharray: '4 4' } as const
export const C2 = '#6d5dfc'
export const C3 = '#f5a524'
export const C4 = '#94a3b8'

type TipP = { active?: boolean; payload?: { name?: string; value?: number | string; color?: string; dataKey?: string }[]; label?: string | number }
/** Custom white rounded tooltip. `fmt` formats a value; `unit` appended otherwise. */
export function chartTip(fmt?: (v: number, key?: string) => string, unit = '') {
  return function Tip(p: unknown) {
    const pp = p as TipP
    if (!pp.active || !pp.payload?.length) return null
    return (
      <div className="rounded-xl bg-surface shadow-pop border border-line px-3 py-2 text-[12px]">
        <div className="font-semibold mb-1">{pp.label}</div>
        {pp.payload.map((x) => (
          <div key={String(x.dataKey ?? x.name)} className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ background: x.color }} />{x.name}: <b className="tabular-nums">{typeof x.value === 'number' ? (fmt ? fmt(x.value, x.dataKey) : `${x.value.toLocaleString('en-US')}${unit}`) : x.value}</b>
          </div>
        ))}
      </div>
    )
  }
}

/** Monogram chip for a tenant (no logos — tenants are white-labelled). */
export function TenantMark({ id, size = 32 }: { id: string; size?: number }) {
  const t = tenantsSync().find((x) => x.id === id)
  const label = (t?.short ?? id).replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  const hues = ['#0e7c86', '#6d5dfc', '#b45309', '#0b5cad', '#be185d', '#15803d', '#334155', '#7c3aed']
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return <span className="inline-grid place-items-center shrink-0 rounded-lg text-white font-semibold tracking-tight" style={{ width: size, height: size, background: hues[h % hues.length], fontSize: size * 0.36 }}>{label}</span>
}
export function TenantCell({ id, sub }: { id: string; sub?: ReactNode }) {
  const t = tenantsSync().find((x) => x.id === id)
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <TenantMark id={id} size={28} />
      <div className="min-w-0">
        <div className="text-[13.5px] font-medium truncate">{t?.short ?? id}</div>
        {sub !== undefined ? <div className="text-[11.5px] text-muted truncate">{sub}</div> : t && <div className="text-[11.5px] text-muted truncate">{t.city} · {t.cc}</div>}
      </div>
    </div>
  )
}

export const Dot = ({ tone }: { tone: 'ok' | 'warn' | 'bad' | 'muted' | 'info' }) => (
  <span className={cn('inline-block size-2 rounded-full shrink-0', tone === 'ok' && 'bg-emerald-500', tone === 'warn' && 'bg-amber-500', tone === 'bad' && 'bg-rose-500', tone === 'muted' && 'bg-stone-300', tone === 'info' && 'bg-sky-500')} />
)

export const healthTone = (h: number) => (h >= 85 ? 'text-emerald-700 bg-emerald-50 ring-emerald-200' : h >= 75 ? 'text-amber-800 bg-amber-50 ring-amber-200' : 'text-rose-700 bg-rose-50 ring-rose-200')
export function HealthPill({ v }: { v: number }) {
  return <span className={cn('inline-flex items-center justify-center min-w-[38px] h-6 px-1.5 rounded-md text-[12px] font-semibold tabular-nums ring-1 ring-inset', healthTone(v))}>{v}</span>
}

/** Mini horizontal meter with used/entitled and an over-limit state. */
export function Meter({ used, ent, className }: { used: number; ent: number; className?: string }) {
  const pct = ent ? (used / ent) * 100 : 0
  const over = ent > 0 && used > ent
  return (
    <div className={cn('h-1.5 rounded-full bg-stone-100 overflow-hidden', className)}>
      <div className={cn('h-full rounded-full', over ? 'bg-rose-500' : pct > 85 ? 'bg-amber-500' : 'bg-brand')} style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  )
}

/** Destructive action guard: the operator must type a phrase and give a reason. */
export function TypedConfirm({ open, onClose, title, body, phrase, confirmLabel, onConfirm, reasonLabel = 'Reason (recorded in the platform audit log)', tone = 'danger', requireReason = true }: {
  open: boolean; onClose: () => void; title: ReactNode; body: ReactNode; phrase: string; confirmLabel: string; onConfirm: (reason: string) => Promise<unknown>; reasonLabel?: string; tone?: 'danger' | 'primary'; requireReason?: boolean
}) {
  const [typed, setTyped] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const { role } = useSession()
  const who = role ? ROLE_USER[role].name : 'you'
  useEffect(() => { if (open) { setTyped(''); setReason('') } }, [open])
  const ok = typed.trim() === phrase && (!requireReason || reason.trim().length >= 8)
  return (
    <Modal open={open} onClose={() => !busy && onClose()} title={title} size="md"
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button variant={tone === 'danger' ? 'danger' : 'primary'} disabled={!ok} loading={busy} onClick={async () => { setBusy(true); try { await onConfirm(reason); onClose() } finally { setBusy(false) } }}>{confirmLabel}</Button></>}>
      <div className="space-y-4">
        <div className="text-[13.5px] text-ink/80 leading-relaxed">{body}</div>
        {requireReason && <Field label={reasonLabel}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Approved by CFO per ticket FIN-2291" className="min-h-[72px]" /></Field>}
        <Field label={<>Type <code className="px-1.5 py-0.5 rounded bg-stone-100 text-[12.5px] font-mono">{phrase}</code> to confirm</>}>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} className="font-mono" />
        </Field>
        <p className="flex items-center gap-1.5 text-[12px] text-muted"><ShieldCheck className="size-3.5" /> Signed with your FIDO2 session · recorded as {who} in the platform audit log.</p>
      </div>
    </Modal>
  )
}

export function downloadCsv(name: string, head: string[], rows: (string | number | boolean | undefined)[][]) {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = [head.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  URL.revokeObjectURL(url)
}

export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t) }, [ms])
  return now
}
export const mmss = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60
  return h ? `${h}h ${String(m).padStart(2, '0')}m ${String(ss).padStart(2, '0')}s` : `${m}m ${String(ss).padStart(2, '0')}s`
}

/** Small key/value row used in detail panels. */
export function KV({ k, v, mono }: { k: ReactNode; v: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-line last:border-0 text-[13px]">
      <span className="text-muted shrink-0">{k}</span>
      <span className={cn('text-right font-medium min-w-0 break-words', mono && 'font-mono text-[12.5px]')}>{v}</span>
    </div>
  )
}

/** PHI discipline banner — repeated where an operator could expect patient data. */
export function NoPhiNote({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <p className={cn('flex items-start gap-1.5 text-[12px] text-muted', className)}>
      <ShieldCheck className="size-3.5 mt-px text-emerald-600 shrink-0" />
      <span>{children ?? 'Aggregates only. Patient-level data needs a hospital-approved support access grant.'}</span>
    </p>
  )
}

export const sevTone = (s: string) => (s === 'Sev1' || s === 'critical' ? 'danger' : s === 'Sev2' || s === 'high' ? 'warning' : s === 'Sev3' || s === 'medium' ? 'info' : 'neutral') as 'danger' | 'warning' | 'info' | 'neutral'
