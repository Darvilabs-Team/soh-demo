import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Bot, Building2, CheckCircle2, Clock, Download, FileOutput, Globe2, KeyRound, LifeBuoy, Search, ShieldAlert, Siren, Video, XCircle } from '../../../../components/icons'
import { AIBadge, Badge, Button, Card, CardHeader, Confidence, EmptyState, Field, Input, Modal, Segmented, Select, Skeleton, SkeletonRows, Textarea } from '../../../../components/ui'
import { useAsync, useToast } from '../../../../lib/hooks'
import { adminApi } from '../../../../lib/mock/admin'
import {
  bgStatus, CAT_LABEL, currentActor, decideExport, decideSupport, DPO, exportRequests, LARGE_EXPORT, reviewBreakGlass, supportSessions,
  type AuditCat, type AuditX, type BgReview, type ExportReq, type SupportSession,
} from '../../../../lib/mock/auditx'
import { ago, cn, fmtDate, fmtTime } from '../../../../lib/utils'
import { Actor, DiffView, FlagBadges, LiveTag, maskName, MiniStat, OutcomeBadge, PagedTable, When } from './shared'
import { Mounted } from '../../../../components/motion'

type Open = (e: AuditX) => void
const patientCell = (e: AuditX, redact: boolean) => e.patient ? <div className="whitespace-nowrap"><div className="text-[13px] font-medium flex items-center gap-1.5">{redact ? maskName(e.patient.name) : e.patient.name}{e.patient.vip && <Badge tone="dark" className="h-5 text-[10.5px]">VIP</Badge>}</div><div className="text-[11.5px] text-muted font-mono">{e.patient.mrn}</div></div> : <span className="text-muted">—</span>
const resourceText = (e: AuditX, redact: boolean) => (redact && e.patient ? e.resource.replace(e.patient.name, maskName(e.patient.name)) : e.resource)

// ---------------------------------------------------------------------------
export function EventsTab({ rows, onOpen, redact }: { rows: AuditX[]; onOpen: Open; redact: boolean }) {
  const [cat, setCat] = useState<AuditCat | 'all'>('all')
  const [outcome, setOutcome] = useState('all')
  const [q, setQ] = useState('')
  const [onlyFlagged, setOnlyFlagged] = useState(false)
  const list = useMemo(() => rows.filter((e) => (cat === 'all' || e.cat === cat) && (outcome === 'all' || (outcome === 'failed' ? ['failed', 'denied', 'rejected'].includes(e.outcome) : e.outcome === outcome)) && (!onlyFlagged || e.flags?.length)
    && (!q || `${e.actor} ${e.action} ${e.resource} ${e.ip} ${e.patient?.mrn ?? ''} ${e.model ?? ''} ${e.id}`.toLowerCase().includes(q.toLowerCase()))), [rows, cat, outcome, q, onlyFlagged])
  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center gap-3 px-5 pb-4">
        <div className="grid grid-cols-2 sm:flex gap-3">
          <Select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value as AuditCat | 'all')} className="sm:w-48"><option value="all">All categories</option>{(Object.keys(CAT_LABEL) as AuditCat[]).map((c) => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}</Select>
          <Select aria-label="Outcome" value={outcome} onChange={(e) => setOutcome(e.target.value)} className="sm:w-40"><option value="all">Any outcome</option><option value="success">Success</option><option value="viewed">Viewed</option><option value="failed">Failed / denied</option><option value="exported">Exported</option><option value="modified">Modified</option></Select>
        </div>
        <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer select-none"><input type="checkbox" checked={onlyFlagged} onChange={(e) => setOnlyFlagged(e.target.checked)} className="size-4 accent-[var(--brand)]" />Flagged only</label>
        <div className="flex-1" />
        <Input icon={<Search />} placeholder="Actor, action, MRN, IP, event ID" value={q} onChange={(e) => setQ(e.target.value)} className="lg:w-80" />
      </div>
      <PagedTable rows={list} onOpen={onOpen} rowClass={(e) => !!e.flags?.length && 'bg-rose-50/40'}
        empty={<EmptyState icon={<Search />} title="No events match" body="Try another category or clear the search." action={<Button variant="secondary" onClick={() => { setCat('all'); setOutcome('all'); setQ(''); setOnlyFlagged(false) }}>Reset filters</Button>} />}
        head={['Time', 'Actor', 'Action', 'Resource', 'Category', 'Outcome', 'IP']}
        cells={(e) => [<When at={e.at} />, <Actor e={e} />,
          <div className="min-w-[220px]"><div className="text-[13px] flex items-center gap-1.5 flex-wrap">{e.action} <LiveTag e={e} /></div><div className="mt-1"><FlagBadges flags={e.flags} /></div></div>,
          <span className="text-[13px] text-muted block min-w-[160px]">{resourceText(e, redact)}</span>,
          e.ai ? <AIBadge className="whitespace-nowrap">{e.model}</AIBadge> : <Badge>{CAT_LABEL[e.cat]}</Badge>, <OutcomeBadge o={e.outcome} />, <code className="font-mono text-[12px] text-muted whitespace-nowrap">{e.ip}</code>]} />
    </>
  )
}

// ---------------------------------------------------------------------------
export function PhiTab({ rows, onOpen }: { rows: AuditX[]; onOpen: Open }) {
  const phi = rows.filter((e) => e.cat === 'phi')
  const [mode, setMode] = useState<'all' | 'flagged' | 'vip'>('all')
  const list = phi.filter((e) => mode === 'all' || (mode === 'flagged' ? e.flags?.length : e.patient?.vip))
  const week = phi.filter((e) => Date.parse(e.at) > Date.now() - 7 * 86400e3)
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-5 pb-4">
        <MiniStat label="Record accesses (7 days)" value={week.length.toLocaleString()} hint="purpose-of-use captured on 100%" />
        <MiniStat label="Unique patients" value={new Set(week.map((e) => e.patient?.mrn).filter(Boolean)).size} />
        <MiniStat label="VIP-protected views" value={week.filter((e) => e.patient?.vip).length} tone="warning" hint="each requires a justification" />
        <MiniStat label="Flagged" value={phi.filter((e) => e.flags?.length).length} tone="danger" hint="sent to investigations" />
      </div>
      <div className="px-5 pb-4 overflow-x-auto scroll-thin"><Segmented value={mode} onChange={setMode} options={[{ id: 'all', label: 'All access' }, { id: 'flagged', label: 'Flagged' }, { id: 'vip', label: 'VIP records' }]} /></div>
      <PagedTable rows={list} onOpen={onOpen} rowClass={(e) => !!e.flags?.length && 'bg-rose-50/40'} head={['Time', 'Who', 'Patient', 'What', 'Why (purpose of use)', 'From where']}
        cells={(e) => [<When at={e.at} />, <Actor e={e} />, patientCell(e, false),
          <div className="min-w-[180px]"><div className="text-[13px]">{e.action} <LiveTag e={e} /></div><div className="mt-1"><FlagBadges flags={e.flags} /></div></div>,
          <span className="text-[12.5px] text-muted block min-w-[200px]">{e.reason ?? (e.outcome === 'denied' ? 'Blocked by role-based access' : 'Care relationship (attending)')}</span>,
          <div className="whitespace-nowrap text-[12.5px]"><div>{e.geo ?? '—'}</div><div className="text-muted font-mono text-[11.5px]">{e.ip}{e.device ? ` · ${e.device.split(' (')[1]?.replace(')', '') ?? e.device.split(' · ')[0]}` : ''}</div></div>]} />
    </>
  )
}

// ---------------------------------------------------------------------------
export function LoginsTab({ rows, onOpen }: { rows: AuditX[]; onOpen: Open }) {
  const list = rows.filter((e) => e.cat === 'login')
  const ok = list.filter((e) => e.outcome === 'success' && e.action === 'Signed in')
  const mfaOk = ok.filter((e) => e.mfa && !/none/i.test(e.mfa))
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-5 pb-4">
        <MiniStat label="Successful sign-ins" value={ok.length} hint="last 30 days (sample)" />
        <MiniStat label="Failed / blocked" value={list.filter((e) => e.outcome !== 'success').length} tone="warning" />
        <MiniStat label="MFA coverage" value={`${Math.round((mfaOk.length / Math.max(1, ok.length)) * 1000) / 10}%`} tone={mfaOk.length === ok.length ? 'success' : 'warning'} hint="1 user not enrolled (Billing)" />
        <MiniStat label="Impossible travel" value={list.filter((e) => e.flags?.includes('impossible-travel')).length} tone="danger" hint="blocked by conditional access" />
      </div>
      <PagedTable rows={list} onOpen={onOpen} rowClass={(e) => e.flags?.some((f) => f !== 'no-mfa') && 'bg-rose-50/40'} head={['Time', 'User', 'Result', 'MFA method', 'Device', 'Location', 'IP', 'Flags']}
        cells={(e) => [<When at={e.at} />, <Actor e={e} />,
          <div className="min-w-[160px]"><OutcomeBadge o={e.outcome} /><div className="text-[11.5px] text-muted mt-1">{e.action}</div></div>,
          <span className={cn('text-[12.5px] whitespace-nowrap', /none|denied/i.test(e.mfa ?? '') && 'text-rose-700 font-medium')}>{e.mfa ?? '—'}</span>,
          <span className="text-[12.5px] text-muted whitespace-nowrap">{e.device ?? '—'}</span>,
          <span className="text-[12.5px] whitespace-nowrap inline-flex items-center gap-1"><Globe2 className="size-3.5 text-muted" />{e.geo ?? '—'}</span>,
          <code className="font-mono text-[12px] text-muted whitespace-nowrap">{e.ip}</code>, <FlagBadges flags={e.flags} />]} />
    </>
  )
}

// ---------------------------------------------------------------------------
export function AdminTab({ rows, onOpen }: { rows: AuditX[]; onOpen: Open }) {
  const list = rows.filter((e) => e.cat === 'admin' && e.diff)
  const [sel, setSel] = useState<string | null>(null)
  return (
    <PagedTable rows={list} head={['Time', 'Changed by', 'Change', 'Before → after', '']}
      cells={(e) => [<When at={e.at} />, <Actor e={e} />,
        <div className="min-w-[200px]"><div className="text-[13px] font-medium">{e.action} <LiveTag e={e} /></div><div className="text-[12px] text-muted">{e.resource}</div></div>,
        <div className="min-w-[300px] max-w-[460px]">{sel === e.id ? <DiffView diff={e.diff!} /> : <div className="font-mono text-[12px] space-y-0.5">{e.diff!.slice(0, 2).map((d) => <div key={d.field} className="truncate"><span className="text-muted">{d.field}:</span> <span className="text-rose-700 line-through decoration-rose-300">{d.before}</span> → <span className="text-emerald-700">{d.after}</span></div>)}</div>}</div>,
        <div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => setSel(sel === e.id ? null : e.id)}>{sel === e.id ? 'Collapse' : 'Diff'}</Button><Button size="sm" variant="ghost" onClick={() => onOpen(e)}>Details</Button></div>]} />
  )
}

// ---------------------------------------------------------------------------
export function ExportsTab({ rows, onOpen, canApprove, onRequest }: { rows: AuditX[]; onOpen: Open; canApprove: boolean; onRequest: () => void }) {
  const toast = useToast()
  const reqs = useAsync(() => exportRequests(), [rows.length])
  const [busy, setBusy] = useState<string | null>(null)
  const list = rows.filter((e) => e.cat === 'export')
  const act = async (r: ExportReq, s: 'approved' | 'denied') => {
    setBusy(r.id + s)
    reqs.setData(await decideExport(r.id, s))
    setBusy(null)
    toast.success(s === 'approved' ? `${r.id} approved — ${r.requester.split(' (')[0]} can now download it (link valid 24 h)` : `${r.id} denied — requester notified`)
  }
  return (
    <>
      <div className="px-5 pb-4">
        <div className="rounded-xl border border-line overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-stone-50/60 border-b border-line">
            <div className="text-[13px] font-semibold flex items-center gap-1.5"><FileOutput className="size-4 text-brand" />Export requests <span className="text-muted font-normal">· exports over {LARGE_EXPORT.toLocaleString()} rows need {DPO.split(' (')[0]} (DPO) approval</span></div>
            <Button size="sm" icon={<Download className="size-3.5" />} onClick={onRequest}>Request export</Button>
          </div>
          {reqs.loading ? <SkeletonRows rows={2} /> : (
            <ul className="divide-y divide-line">
              {reqs.data!.map((r) => (
                <li key={r.id} className="flex flex-col md:flex-row md:items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium flex flex-wrap items-center gap-2"><code className="font-mono">{r.id}</code>{r.scope}<Badge tone={r.status === 'pending' ? 'warning' : r.status === 'denied' ? 'danger' : 'success'} dot>{r.status === 'ready' ? 'Approved · ready' : r.status}</Badge></div>
                    <div className="text-[12px] text-muted mt-0.5">{r.requester} · {r.rows.toLocaleString()} rows · {r.format} · {ago(r.requested)} · “{r.reason}”{r.approver ? ` · ${r.approver}` : ''}</div>
                  </div>
                  {r.status === 'pending' && (canApprove && r.requester !== currentActor().actor ? (
                    <div className="flex gap-2"><Button size="sm" variant="secondary" loading={busy === r.id + 'denied'} onClick={() => act(r, 'denied')}>Deny</Button><Button size="sm" loading={busy === r.id + 'approved'} onClick={() => act(r, 'approved')}>Approve</Button></div>
                  ) : <span className="text-[12px] text-muted inline-flex items-center gap-1"><Clock className="size-3.5" />{canApprove ? 'Four-eyes: a different approver is required' : 'Awaiting DPO'}</span>)}
                  {r.status === 'ready' && <Button size="sm" variant="secondary" icon={<Download className="size-3.5" />} onClick={() => toast.success(`${r.id}: ${r.rows.toLocaleString()} rows downloaded — PHI masked, watermarked with your name`)}>Download</Button>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <PagedTable rows={list} onOpen={onOpen} head={['Time', 'Who', 'What', 'Records', 'Destination', 'Reason']}
        cells={(e) => [<When at={e.at} />, <Actor e={e} />, <div className="min-w-[220px] text-[13px]">{e.action} <LiveTag e={e} /><div className="text-[12px] text-muted">{e.resource}</div></div>,
          <span className="tabular-nums text-[13px]">{e.records?.toLocaleString() ?? '—'}</span>, <span className="text-[12.5px] whitespace-nowrap">{e.destination ?? '—'}</span>,
          <span className="text-[12.5px] text-muted block min-w-[200px]">{e.reason ?? '—'}{e.detail ? <span className="block text-[11.5px]">{e.detail}</span> : null}</span>]} />
    </>
  )
}

// ---------------------------------------------------------------------------
export function AccessTab({ rows, onOpen, canAct }: { rows: AuditX[]; onOpen: Open; canAct: boolean }) {
  const toast = useToast()
  const bg = rows.filter((e) => e.cat === 'breakglass' && e.action.startsWith('Break-glass:'))
  const [, force] = useState(0)
  const [rev, setRev] = useState<AuditX | null>(null)
  const ss = useAsync(() => supportSessions())
  const [busy, setBusy] = useState<string | null>(null)
  const decide = async (s: SupportSession, d: 'active' | 'denied' | 'revoked') => {
    setBusy(s.id + d)
    ss.setData(await decideSupport(s.id, d))
    setBusy(null)
    toast.success(d === 'active' ? `${s.ticket} approved — ${s.engineer.split(' (')[0]} has ${s.window} of scoped, recorded access` : d === 'revoked' ? `${s.ticket} revoked — session terminated immediately` : `${s.ticket} denied — requester notified`)
  }
  return (
    <div className="px-5 pb-5 space-y-6">
      <section>
        <h4 className="text-[14px] font-semibold flex items-center gap-2 mb-1"><Siren className="size-4 text-rose-600" />Break-glass (emergency access)</h4>
        <p className="text-[12.5px] text-muted mb-3">Clinicians can open a restricted record in an emergency after stating a justification. Every use is reviewed after the fact by the privacy office.</p>
        <div className="grid lg:grid-cols-3 gap-3">
          {bg.map((e) => {
            const st = bgStatus(e.id, e.at)
            return (
              <Card key={e.id} className="p-4 flex flex-col">
                <div className="flex flex-wrap items-start justify-between gap-2"><Actor e={e} />{st.status === 'pending' ? <Badge tone="warning" dot>Review pending</Badge> : st.status === 'appropriate' ? <Badge tone="success" dot>Appropriate</Badge> : <Badge tone="danger" dot>Inappropriate</Badge>}</div>
                <div className="mt-3 text-[13px]"><span className="text-muted">Patient:</span> <b className="font-medium">{e.patient?.name}</b> <span className="font-mono text-[12px] text-muted">{e.patient?.mrn}</span></div>
                <div className="text-[12px] text-muted mt-0.5">{fmtDate(e.at, { day: 'numeric', month: 'short' })} · {fmtTime(e.at)} · {e.geo} · access window 60 min</div>
                <blockquote className="mt-3 text-[12.5px] text-ink/80 border-l-2 border-rose-200 pl-3 italic flex-1">“{e.reason}”</blockquote>
                {st.status !== 'pending' && <p className="text-[11.5px] text-muted mt-2">Reviewed by {st.by} · {ago(st.at!)}{st.note ? ` — ${st.note}` : ''}</p>}
                <div className="flex gap-2 mt-3">
                  <Button size="sm" variant="ghost" onClick={() => onOpen(e)}>Event</Button>
                  {st.status === 'pending' && canAct && <Button size="sm" className="ml-auto" onClick={() => setRev(e)}>Complete review</Button>}
                </div>
              </Card>
            )
          })}
        </div>
      </section>
      <section>
        <h4 className="text-[14px] font-semibold flex items-center gap-2 mb-1"><LifeBuoy className="size-4 text-brand" />Vendor & operator support access</h4>
        <p className="text-[12.5px] text-muted mb-3">Second Option Health (operator) and Arclight (technology vendor) staff have no standing access. Each session needs a ticket, a scope, a time box and your approval, and is screen-recorded.</p>
        {ss.loading ? <SkeletonRows rows={3} /> : (
          <div className="rounded-xl border border-line divide-y divide-line">
            {ss.data!.map((s) => (
              <div key={s.id} className="flex flex-col lg:flex-row lg:items-center gap-3 px-4 py-3">
                <span className={cn('size-9 shrink-0 rounded-xl grid place-items-center', s.engineer.includes('Arclight') ? 'bg-violet-50 text-violet-700' : 'bg-sky-50 text-sky-700')}><Building2 className="size-4" /></span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium flex flex-wrap items-center gap-2">{s.engineer}<code className="font-mono text-[12px] text-muted">{s.ticket}</code>
                    <Badge tone={s.status === 'active' ? 'success' : s.status === 'pending' ? 'warning' : s.status === 'denied' || s.status === 'revoked' ? 'danger' : 'neutral'} dot>{s.status === 'active' ? 'Active now' : s.status}</Badge></div>
                  <div className="text-[12.5px] text-ink/75 mt-0.5">{s.reason}</div>
                  <div className="text-[12px] text-muted mt-0.5">Scope: {s.scope} · window {s.window} · requested {ago(s.requested)}{s.approver ? ` · ${s.status === 'denied' ? 'denied' : 'approved'} by ${s.approver}` : ''}{s.recording ? <> · <Video className="inline size-3.5 -mt-0.5" /> {s.recording}</> : null}</div>
                </div>
                {canAct && s.status === 'pending' && <div className="flex gap-2"><Button size="sm" variant="secondary" loading={busy === s.id + 'denied'} onClick={() => decide(s, 'denied')}>Deny</Button><Button size="sm" loading={busy === s.id + 'active'} onClick={() => decide(s, 'active')}>Approve {s.window}</Button></div>}
                {canAct && s.status === 'active' && <Button size="sm" variant="danger" loading={busy === s.id + 'revoked'} onClick={() => decide(s, 'revoked')}>Revoke now</Button>}
              </div>
            ))}
          </div>
        )}
      </section>
      <Mounted value={rev}>{(rev, isOpen) => <BgReviewModal open={isOpen} e={rev} onClose={() => setRev(null)} onDone={(st) => { setRev(null); force((x) => x + 1); toast.success(`Break-glass review recorded as ${st}`) }} />}</Mounted>
    </div>
  )
}

function BgReviewModal({ open, e, onClose, onDone }: { open: boolean; e: AuditX; onClose: () => void; onDone: (s: BgReview) => void }) {
  const [st, setSt] = useState<BgReview>('appropriate')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} title="Post-hoc break-glass review" subtitle={`${e.actor} → ${e.patient?.name} · ${fmtDate(e.at)} ${fmtTime(e.at)}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={note.trim().length < 10} loading={busy} onClick={async () => { setBusy(true); await reviewBreakGlass(e, st, note.trim()); setBusy(false); onDone(st) }}>Record review</Button></>}>
      <div className="space-y-4">
        <blockquote className="text-[13px] text-ink/80 border-l-2 border-rose-200 pl-3 italic">“{e.reason}”</blockquote>
        <Field label="Finding"><Segmented value={st} onChange={setSt} options={[{ id: 'appropriate', label: <><CheckCircle2 className="size-3.5" />Appropriate</> }, { id: 'inappropriate', label: <><XCircle className="size-3.5" />Inappropriate</> }]} /></Field>
        <Field label="Evidence checked" hint="At least 10 characters"><Textarea rows={3} value={note} onChange={(x) => setNote(x.target.value)} placeholder="e.g. ED triage record 02:31 confirms transfer; attending paged twice with no answer." /></Field>
        {st === 'inappropriate' && <p className="text-[12.5px] text-rose-700 flex gap-1.5"><ShieldAlert className="size-4 shrink-0" />An investigation case will be opened and the user’s manager notified.</p>}
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
export function AiTab({ rows, onOpen, redact }: { rows: AuditX[]; onOpen: Open; redact: boolean }) {
  const gov = useAsync(() => adminApi.aiGovernance())
  const list = rows.filter((e) => e.cat === 'ai')
  const [o, setO] = useState<'all' | 'accepted' | 'modified' | 'rejected'>('all')
  const g = gov.data
  return (
    <>
      <div className="grid xl:grid-cols-[1.4fr_1fr] gap-4 px-5 pb-4">
        <div className="rounded-xl border border-line p-4">
          <div className="text-[13px] font-semibold mb-2 flex items-center gap-2"><Bot className="size-4 text-ai" />Clinician decisions on AI output · last 8 weeks <AIBadge>Human in the loop</AIBadge></div>
          <div className="h-44">
            {!g ? <Skeleton className="h-full" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={g.weeks} margin={{ top: 4, right: 8, left: -20, bottom: 0 }} barSize={18}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
                  <XAxis dataKey="week" tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} unit="%" />
                  <Tooltip cursor={{ fill: 'rgba(11,29,38,0.03)' }} content={(p) => { const pp = p as unknown as { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }; return pp.active && pp.payload?.length ? <div className="rounded-xl bg-surface shadow-pop border border-line px-3 py-2 text-[12px]"><div className="font-semibold mb-1">{pp.label}</div>{pp.payload.map((x) => <div key={x.name} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: x.color }} />{x.name}: <b className="tabular-nums">{x.value}%</b></div>)}</div> : null }} />
                  <Bar dataKey="accepted" name="Accepted" stackId="a" fill="var(--brand)" />
                  <Bar dataKey="modified" name="Modified" stackId="a" fill="#6d5dfc" />
                  <Bar dataKey="rejected" name="Rejected" stackId="a" fill="#f5a524" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-line divide-y divide-line">
          {!g ? <SkeletonRows rows={3} /> : g.models.map((m) => (
            <div key={m.name} className="flex items-center gap-3 px-4 py-2.5">
              <div className="flex-1 min-w-0"><div className="text-[13px] font-medium">{m.name}</div><div className="text-[11.5px] text-muted">{m.use} · {m.calls.toLocaleString()} calls</div></div>
              <Confidence value={m.accept} />{m.drift === 'stable' ? <Badge tone="success">Stable</Badge> : <Badge tone="warning">Drift watch</Badge>}
            </div>
          ))}
        </div>
      </div>
      <div className="px-5 pb-4 overflow-x-auto scroll-thin"><Segmented value={o} onChange={setO} options={[{ id: 'all', label: 'All decisions' }, { id: 'accepted', label: 'Accepted' }, { id: 'modified', label: 'Modified' }, { id: 'rejected', label: 'Rejected' }]} /></div>
      <PagedTable rows={list.filter((e) => o === 'all' || e.outcome === o)} onOpen={onOpen} head={['Time', 'Clinician', 'AI output', 'Model', 'Decision', 'Patient']}
        cells={(e) => [<When at={e.at} />, <Actor e={e} />, <div className="text-[13px] min-w-[200px]">{e.action} <LiveTag e={e} /></div>, <AIBadge className="whitespace-nowrap">{e.model ?? 'AI'}</AIBadge>, <OutcomeBadge o={e.outcome} />, patientCell(e, redact)]} />
    </>
  )
}

// ---------------------------------------------------------------------------
export function ExportModal({ open, onClose, defaultScope, total, onDone }: { open: boolean; onClose: () => void; defaultScope: string; total: number; onDone: (r: ExportReq) => void }) {
  const toast = useToast()
  const [scope, setScope] = useState(defaultScope)
  const [range, setRange] = useState('30')
  const [format, setFormat] = useState('CSV')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const rows = Math.round(range === '30' ? total * 412 : range === '90' ? total * 1236 : total * 14)
  const large = rows > LARGE_EXPORT
  const go = async () => {
    setBusy(true)
    const { requestExport } = await import('../../../../lib/mock/auditx')
    const r = await requestExport({ scope: `${scope} · last ${range === '1' ? '24 hours' : range + ' days'}`, rows, format, reason: reason.trim() })
    setBusy(false); setReason(''); onClose(); onDone(r)
    toast.success(large ? `${r.id} submitted — ${DPO.split(' (')[0]} (DPO) has been asked to approve` : `${r.id}: ${rows.toLocaleString()} rows exported — this export is itself recorded in the audit trail`)
  }
  return (
    <Modal open={open} onClose={onClose} title="Export audit events" subtitle="Exports are PHI-masked, watermarked with your name and recorded in the audit trail."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={<KeyRound className="size-4" />} disabled={reason.trim().length < 10} loading={busy} onClick={go}>{large ? 'Submit for approval' : 'Export now'}</Button></>}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="Scope" className="sm:col-span-3"><Select value={scope} onChange={(e) => setScope(e.target.value)}>{['All events', 'PHI access', 'Logins & sessions', 'Admin & configuration changes', 'Data exports & sharing', 'Break-glass & support access', 'AI decisions'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
          <Field label="Period"><Select value={range} onChange={(e) => setRange(e.target.value)}><option value="1">Last 24 hours</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></Select></Field>
          <Field label="Format"><Select value={format} onChange={(e) => setFormat(e.target.value)}><option>CSV</option><option>NDJSON</option><option>CEF</option></Select></Field>
          <div className="rounded-xl bg-stone-50 px-3 py-2"><div className="text-[11.5px] text-muted">Estimated rows</div><div className="font-semibold tabular-nums">{rows.toLocaleString()}</div></div>
        </div>
        <Field label="Reason" hint="Required · stored with the export record"><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Quarterly HIPAA information-system activity review" /></Field>
        <div className={cn('rounded-xl px-4 py-3 text-[12.5px] flex gap-2', large ? 'bg-amber-50 text-amber-900 ring-1 ring-inset ring-amber-200' : 'bg-emerald-50 text-emerald-900')}>
          {large ? <><ShieldAlert className="size-4 shrink-0" />Over {LARGE_EXPORT.toLocaleString()} rows: needs approval from {DPO} before download (four-eyes rule).</> : <><CheckCircle2 className="size-4 shrink-0" />Below the approval threshold — available immediately.</>}
        </div>
      </div>
    </Modal>
  )
}
