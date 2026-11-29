import { useMemo, useState, type ReactNode } from 'react'
import { AlertTriangle, Bot, Building2, CheckCircle2, ChevronLeft, ChevronRight, Copy, Hash, Lock, ShieldAlert, Sparkles, UserRound } from '../../../../components/icons'
import { AIBadge, Badge, Button, Confidence, Drawer, EmptyState, StatusBadge } from '../../../../components/ui'
import { useToast } from '../../../../lib/hooks'
import { explainability } from '../../../../lib/mock/admin'
import { CAT_LABEL, type AuditX, type Flag } from '../../../../lib/mock/auditx'
import { ago, cn, fmtDate, fmtTime } from '../../../../lib/utils'

export type ChainMap = Map<string, { hash: string; prev: string; seq: number }>

export const FLAG_LABEL: Record<Flag, string> = {
  'impossible-travel': 'Impossible travel', 'after-hours': 'After hours', vip: 'VIP record', bulk: 'Bulk access', 'no-relationship': 'No care relationship', 'brute-force': 'Brute force', 'no-mfa': 'No MFA',
}
export function FlagBadges({ flags }: { flags?: Flag[] }) {
  if (!flags?.length) return null
  return <div className="flex flex-wrap gap-1">{flags.map((f) => <Badge key={f} tone={f === 'no-mfa' ? 'warning' : 'danger'} className="text-[11px] h-5"><AlertTriangle className="size-3" />{FLAG_LABEL[f]}</Badge>)}</div>
}

export function OutcomeBadge({ o }: { o: string }) {
  if (o === 'success') return <Badge tone="success" dot>Success</Badge>
  if (o === 'failed') return <Badge tone="danger" dot>Failed</Badge>
  if (o === 'denied') return <Badge tone="danger" dot>Denied</Badge>
  if (o === 'pending') return <Badge tone="warning" dot>Pending</Badge>
  return <StatusBadge status={o} />
}

export const maskName = (n: string) => n.split(' ').map((w) => (w.length <= 2 ? w : w[0] + '•'.repeat(Math.min(5, w.length - 1)))).join(' ')

export function Actor({ e }: { e: AuditX }) {
  const sys = e.actor === 'System'
  return (
    <div className="flex items-center gap-2.5 min-w-[180px]">
      {sys ? <span className="size-7 shrink-0 rounded-full ai-gradient grid place-items-center text-white"><Bot className="size-3.5" /></span>
        : e.org ? <span className={cn('size-7 shrink-0 rounded-full grid place-items-center', e.org === 'vendor' ? 'bg-violet-50 text-violet-700' : 'bg-sky-50 text-sky-700')}><Building2 className="size-3.5" /></span>
          : <span className="size-7 shrink-0 rounded-full bg-stone-100 grid place-items-center text-ink/70"><UserRound className="size-3.5" /></span>}
      <div className="min-w-0">
        <div className="text-[13px] font-medium whitespace-nowrap">{e.actor}</div>
        <div className="text-[11.5px] text-muted whitespace-nowrap">{e.role}{e.dept ? ` · ${e.dept}` : ''}{e.org && <span className={cn('ml-1.5 font-medium', e.org === 'vendor' ? 'text-violet-700' : 'text-sky-700')}>{e.org === 'vendor' ? 'Vendor' : 'Operator'}</span>}</div>
      </div>
    </div>
  )
}
export function When({ at }: { at: string }) {
  return <div className="whitespace-nowrap"><div className="text-[13px] font-medium tabular-nums">{fmtDate(at, { day: 'numeric', month: 'short' })} · {fmtTime(at)}</div><div className="text-[11.5px] text-muted">{ago(at)}</div></div>
}
export function LiveTag({ e }: { e: AuditX }) {
  return e.live ? <Badge tone="brand" className="text-[10.5px] h-5 uppercase tracking-wide">This session</Badge> : null
}

/** Paginated table — 25 rows per page, keyboard-openable rows. */
export function PagedTable<T extends { id: string }>({ rows, head, cells, onOpen, empty, pageSize = 25, rowClass }: {
  rows: T[]; head: ReactNode[]; cells: (r: T) => ReactNode[]; onOpen?: (r: T) => void; empty?: ReactNode; pageSize?: number; rowClass?: (r: T) => string | false | undefined
}) {
  const [page, setPage] = useState(0)
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const p = Math.min(page, pages - 1)
  const slice = useMemo(() => rows.slice(p * pageSize, (p + 1) * pageSize), [rows, p, pageSize])
  if (!rows.length) return <>{empty ?? <EmptyState icon={<Lock />} title="No events" body="Nothing matches the current filters." />}</>
  return (
    <div>
      <div className="overflow-x-auto scroll-thin">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted border-y border-line bg-stone-50/50">{head.map((h, i) => <th key={i} className="font-medium px-4 py-2.5 whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {slice.map((r) => (
              <tr key={r.id} onClick={onOpen ? () => onOpen(r) : undefined} tabIndex={onOpen ? 0 : undefined} onKeyDown={(e) => onOpen && e.key === 'Enter' && onOpen(r)} className={cn(onOpen && 'cursor-pointer hover:bg-stone-50/80', rowClass?.(r))}>
                {cells(r).map((c, i) => <td key={i} className="px-4 py-3 align-middle">{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-line text-[12.5px] text-muted">
        <span className="tabular-nums">{p * pageSize + 1}–{Math.min(rows.length, (p + 1) * pageSize)} of {rows.length.toLocaleString()}</span>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="secondary" disabled={p === 0} onClick={() => setPage(p - 1)} aria-label="Previous page" icon={<ChevronLeft className="size-4" />} />
          <span className="px-2 tabular-nums">Page {p + 1} / {pages}</span>
          <Button size="sm" variant="secondary" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} aria-label="Next page" icon={<ChevronRight className="size-4" />} />
        </div>
      </div>
    </div>
  )
}

export function AuditDrawer({ open, e, chain, onClose, redact }: { open: boolean; e: AuditX; chain: ChainMap; onClose: () => void; redact: boolean }) {
  const toast = useToast()
  const h = chain.get(e.id)
  const x = e.ai && e.model ? explainability({ ...e, outcome: (['accepted', 'modified', 'rejected'].includes(e.outcome) ? e.outcome : 'viewed') as 'viewed' }) : null
  const json = {
    id: e.id, seq: h?.seq, timestamp: e.at, category: e.cat,
    actor: { name: e.actor, role: e.role, dept: e.dept, org: e.org ?? 'hospital', ip: e.ip, geo: e.geo, device: e.device, mfa: e.mfa, session: e.session },
    action: e.action, resource: redact && e.patient ? e.resource.replace(e.patient.name, maskName(e.patient.name)) : e.resource, outcome: e.outcome,
    ...(e.patient ? { patient: { mrn: e.patient.mrn, name: redact ? maskName(e.patient.name) : e.patient.name, vip: !!e.patient.vip } } : {}),
    ...(e.reason ? { purpose_of_use: e.reason } : {}), ...(e.diff ? { change: e.diff } : {}), ...(e.records ? { records: e.records, destination: e.destination } : {}),
    ...(e.flags ? { anomaly_flags: e.flags } : {}), ...(e.ai ? { ai: { model: e.model, human_review: true } } : {}),
    integrity: h ? { alg: 'sha256', hash: h.hash, prev: h.prev, storage: 'WORM (object lock, compliance mode)' } : undefined,
  }
  return (
    <Drawer open={open} onClose={onClose} width={640} title={e.action} subtitle={`${fmtDate(e.at)} · ${fmtTime(e.at)} · ${e.actor}`}
      footer={<><Button variant="secondary" icon={<Copy className="size-4" />} onClick={() => { navigator.clipboard?.writeText(JSON.stringify(json, null, 2)).catch(() => {}); toast.success('Event JSON copied') }}>Copy JSON</Button><Button onClick={onClose}>Done</Button></>}>
      <div className="space-y-6">
        <div className="flex flex-wrap gap-2"><OutcomeBadge o={e.outcome} /><Badge>{CAT_LABEL[e.cat]}</Badge>{e.ai && <AIBadge>{e.model}</AIBadge>}<Badge><Lock className="size-3" /> Immutable</Badge><LiveTag e={e} /></div>
        {e.flags?.length ? (
          <div className="rounded-xl bg-rose-50 ring-1 ring-inset ring-rose-200 px-4 py-3 text-[13px] text-rose-900 flex gap-2.5"><ShieldAlert className="size-4 mt-0.5 shrink-0" /><div><b>Flagged by behavioural model{e.anomalyId ? ` (${e.anomalyId})` : ''}.</b> <FlagBadges flags={e.flags} />{e.detail && <p className="mt-1.5">{e.detail}</p>}</div></div>
        ) : null}
        <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 rounded-xl border border-line p-4 text-[13px]">
          {([
            ['Actor', `${e.actor} · ${e.role}`], ['Organisation', e.org === 'vendor' ? 'Technology vendor' : e.org === 'operator' ? 'Network operator' : e.actor === 'System' ? 'Platform service' : 'Hospital staff'],
            ['Resource', json.resource], e.patient && ['Patient', `${redact ? maskName(e.patient.name) : e.patient.name} · ${e.patient.mrn}${e.patient.vip ? ' · VIP-protected' : ''}`],
            e.reason && ['Purpose / justification', e.reason], ['Source IP', e.ip], e.geo && ['Location', e.geo], e.device && ['Device', e.device], e.mfa && ['MFA', e.mfa], e.session && ['Session', e.session],
            e.records && ['Records', `${e.records.toLocaleString()}${e.destination ? ` → ${e.destination}` : ''}`], e.detail && !e.flags?.length && ['Detail', e.detail],
          ].filter(Boolean) as [string, string][]).map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[11px] uppercase tracking-wider text-muted font-semibold">{k}</dt><dd className="mt-0.5 break-words">{v}</dd></div>)}
        </dl>
        {e.diff && (
          <section>
            <h4 className="text-[13px] font-semibold mb-2">Change (before → after)</h4>
            <DiffView diff={e.diff} />
          </section>
        )}
        {h && (
          <section>
            <h4 className="text-[13px] font-semibold mb-2 flex items-center gap-1.5"><Hash className="size-4 text-brand" /> Hash chain · block #{Math.ceil(h.seq / 1000).toLocaleString()}, event #{h.seq.toLocaleString()}</h4>
            <div className="rounded-xl border border-line overflow-hidden text-[12px]">
              <div className="flex items-center gap-3 px-4 py-2.5 bg-stone-50/60"><span className="text-[11px] uppercase tracking-wider text-muted w-10">prev</span><code className="font-mono text-muted truncate">{h.prev.slice(0, 24)}…{h.prev.slice(-8)}</code></div>
              <div className="flex items-center gap-3 px-4 py-2.5 border-t border-line"><span className="text-[11px] uppercase tracking-wider text-muted w-10">this</span><code className="font-mono truncate">{h.hash.slice(0, 24)}…{h.hash.slice(-8)}</code><span className="ml-auto inline-flex items-center gap-1 text-emerald-700 font-medium whitespace-nowrap"><CheckCircle2 className="size-3.5" /> Valid</span></div>
            </div>
          </section>
        )}
        {x && (
          <section className="rounded-2xl ai-border p-5">
            <div className="flex items-center justify-between mb-4"><h4 className="text-[14px] font-semibold flex items-center gap-1.5"><Sparkles className="size-4 text-ai" /> Explainability</h4><Confidence value={x.confidence} /></div>
            <dl className="space-y-3 text-[13px]">
              <div><dt className="text-[11.5px] uppercase tracking-wider text-muted font-semibold mb-1">Model version</dt><dd className="font-mono text-[12px]">{x.version}</dd></div>
              <div><dt className="text-[11.5px] uppercase tracking-wider text-muted font-semibold mb-1">Input context</dt><dd className="text-ink/80">{redact ? 'Withheld — clinical content is visible to the privacy office only.' : x.input}</dd></div>
              {!redact && <div><dt className="text-[11.5px] uppercase tracking-wider text-muted font-semibold mb-1">Model output</dt><dd className="whitespace-pre-line bg-ai-50/60 rounded-xl p-3 text-ink/85">{x.output}</dd></div>}
              <div><dt className="text-[11.5px] uppercase tracking-wider text-muted font-semibold mb-1">Clinician decision</dt><dd className="flex items-center gap-2"><OutcomeBadge o={e.outcome} /><span className="text-ink/80">{e.actor}</span></dd></div>
              {!redact && x.diff.length > 0 && <div><dt className="text-[11.5px] uppercase tracking-wider text-muted font-semibold mb-1">Clinician edits</dt><dd className="rounded-xl border border-line overflow-hidden font-mono text-[12px]">{x.diff.map((dd, i) => <div key={i} className={cn('flex gap-2 px-3 py-1.5', dd.type === 'add' ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900 line-through decoration-rose-300')}><span className="w-3">{dd.type === 'add' ? '+' : '−'}</span><span className="whitespace-pre-wrap">{dd.text}</span></div>)}</dd></div>}
            </dl>
          </section>
        )}
        <section>
          <h4 className="text-[13px] font-semibold mb-2">Full event</h4>
          <pre className="rounded-xl bg-panel text-[12px] leading-relaxed text-emerald-200/90 p-4 overflow-x-auto scroll-thin font-mono">{JSON.stringify(json, null, 2)}</pre>
        </section>
      </div>
    </Drawer>
  )
}

export function DiffView({ diff }: { diff: { field: string; before: string; after: string }[] }) {
  return (
    <div className="rounded-xl border border-line overflow-hidden font-mono text-[12px] divide-y divide-line">
      {diff.map((d) => (
        <div key={d.field} className="grid sm:grid-cols-[160px_1fr]">
          <div className="px-3 py-2 text-muted bg-stone-50/60 break-all">{d.field}</div>
          <div>
            <div className="px-3 py-1.5 bg-rose-50 text-rose-900 break-all"><span className="select-none mr-2">−</span>{d.before}</div>
            <div className="px-3 py-1.5 bg-emerald-50 text-emerald-900 break-all"><span className="select-none mr-2">+</span>{d.after}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function MiniStat({ label, value, tone, hint }: { label: string; value: ReactNode; tone?: 'danger' | 'warning' | 'success'; hint?: ReactNode }) {
  return (
    <div className={cn('rounded-xl p-3.5', tone === 'danger' ? 'bg-rose-50' : tone === 'warning' ? 'bg-amber-50' : tone === 'success' ? 'bg-emerald-50' : 'bg-stone-50')}>
      <div className="text-[12px] text-muted">{label}</div>
      <div className={cn('text-xl font-semibold tabular-nums mt-0.5', tone === 'danger' ? 'text-rose-700' : tone === 'warning' ? 'text-amber-800' : tone === 'success' ? 'text-emerald-800' : 'text-ink')}>{value}</div>
      {hint && <div className="text-[11.5px] text-muted mt-0.5">{hint}</div>}
    </div>
  )
}
