import { useMemo, useState } from 'react'
import {
  AlertTriangle, Archive, Bell, CheckCircle2, ChevronRight, CircleDot, ClipboardCheck, FileText, FolderSearch, Hash, Loader2, Lock, Radio, Send, ServerCog, ShieldCheck, UserX,
} from '../../../../components/icons'
import { Badge, Button, Card, CardHeader, Drawer, EmptyState, Field, Input, Modal, Progress, Select, SkeletonRows, Textarea, Toggle } from '../../../../components/ui'
import { useAsync, useToast } from '../../../../lib/hooks'
import { RETENTION } from '../../../../lib/mock/admin'
import {
  accessReviews, ANOMALIES, CAMPAIGNS, CHAIN, decideReview, FRAMEWORKS, investigations, openCase, remindManager, saveSiem, siemTargets, STAFF_NAMES, testSiem, updateCase, verifyChain,
  type Anomaly, type AuditX, type Case, type Framework, type ReviewManager, type Siem,
} from '../../../../lib/mock/auditx'
import { PATIENTS } from '../../../../lib/data'
import { ago, cn, fmtDate, fmtTime } from '../../../../lib/utils'
import { Actor, FlagBadges, maskName, OutcomeBadge, When } from './shared'
import { Mounted, useExitValue } from '../../../../components/motion'

// ---------------------------------------------------------------------------
// Compliance frameworks
export const fwScore = (f: Framework) => { const met = f.controls.filter((c) => c.status === 'met').length; return { met, total: f.controls.length, pct: Math.round(((met + f.controls.filter((c) => c.status === 'partial').length * 0.5) / f.controls.length) * 100) } }
export function FrameworkCards() {
  const [open, setOpen] = useState<Framework | null>(null)
  return (
    <>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6 animate-fade-up">
        {FRAMEWORKS.map((f) => {
          const s = fwScore(f)
          const findings = f.controls.filter((c) => c.status !== 'met').length
          return (
            <Card key={f.id} className="p-5 flex flex-col cursor-pointer hover:border-stone-300 transition" onClick={() => setOpen(f)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen(f)}>
              <div className="flex items-start justify-between gap-2">
                <span className={cn('size-10 rounded-xl grid place-items-center', findings ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600')}><ShieldCheck className="size-5" /></span>
                {findings ? <Badge tone="warning" dot>{findings} open finding{findings > 1 ? 's' : ''}</Badge> : <Badge tone="success" dot>All controls met</Badge>}
              </div>
              <div className="mt-4 font-semibold text-[15px]">{f.name}</div>
              <p className="text-[12.5px] text-muted mt-0.5 line-clamp-2 min-h-[36px]">{f.full}</p>
              <div className="mt-3 flex items-center gap-3"><Progress value={s.pct} tone={s.pct === 100 ? 'success' : 'warning'} className="flex-1 h-1.5" /><span className="text-[12px] font-semibold tabular-nums">{s.pct}%</span></div>
              <div className="mt-2 flex justify-between text-[11.5px] text-muted"><span>{s.met} / {s.total} controls met</span><span>Reviewed {fmtDate(f.lastReview, { day: 'numeric', month: 'short' })}</span></div>
              <span className="mt-3 text-[12.5px] font-medium text-brand inline-flex items-center gap-1">Controls & evidence <ChevronRight className="size-3.5" /></span>
            </Card>
          )
        })}
      </div>
      <Mounted value={open}>{(open, isOpen) => <FrameworkDrawer open={isOpen} f={open} onClose={() => setOpen(null)} />}</Mounted>
    </>
  )
}
function FrameworkDrawer({ open, f, onClose }: { open: boolean; f: Framework; onClose: () => void }) {
  const toast = useToast()
  return (
    <Drawer open={open} onClose={onClose} width={680} title={f.name} subtitle={`${f.full} · ${f.jurisdiction}`}
      footer={<Button onClick={onClose}>Done</Button>}>
      <div className="grid grid-cols-3 gap-3 mb-5 text-[12.5px]">
        <div className="rounded-xl bg-stone-50 p-3"><div className="text-muted">Control owner</div><div className="font-medium mt-0.5">{f.owner}</div></div>
        <div className="rounded-xl bg-stone-50 p-3"><div className="text-muted">Last review</div><div className="font-medium mt-0.5">{fmtDate(f.lastReview)}</div></div>
        <div className="rounded-xl bg-stone-50 p-3"><div className="text-muted">Next review</div><div className="font-medium mt-0.5">{fmtDate(f.nextReview)}</div></div>
      </div>
      <ul className="space-y-3">
        {f.controls.map((c) => (
          <li key={c.ref} className="rounded-xl border border-line p-4">
            <div className="flex items-start justify-between gap-3">
              <div><code className="font-mono text-[12px] text-muted">{c.ref}</code><div className="text-[13.5px] font-medium mt-0.5">{c.name}</div></div>
              {c.status === 'met' ? <Badge tone="success" dot>Met</Badge> : c.status === 'partial' ? <Badge tone="warning" dot>Partial</Badge> : <Badge tone="danger" dot>Gap</Badge>}
            </div>
            {c.note && <p className="text-[12.5px] text-amber-800 mt-2 flex gap-1.5"><AlertTriangle className="size-3.5 mt-0.5 shrink-0" />{c.note}</p>}
            <div className="flex flex-wrap gap-1.5 mt-3">
              {c.evidence.map((ev) => <button key={ev} type="button" onClick={() => toast.info(`Opened evidence “${ev}” (read-only, access logged)`)} className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-brand-50 text-brand-700 text-[12px] font-medium hover:bg-brand-100 cursor-pointer"><FileText className="size-3.5" />{ev}</button>)}
            </div>
          </li>
        ))}
      </ul>
    </Drawer>
  )
}

// ---------------------------------------------------------------------------
// Access reviews
export function ReviewsTab({ canAct }: { canAct: boolean }) {
  const toast = useToast()
  const data = useAsync(() => accessReviews())
  const [open, setOpen] = useState<ReviewManager | null>(null)
  // Keeps the drawer's contents around while it slides out; see useExitValue.
  const shown = useExitValue(open)
  const [busy, setBusy] = useState<string | null>(null)
  const camp = CAMPAIGNS[0]
  const all = data.data?.flatMap((g) => g.items) ?? []
  const done = all.filter((i) => i.decision !== 'pending').length
  const revoked = all.filter((i) => i.decision === 'revoke').length
  const decide = async (g: ReviewManager, id: string, d: 'keep' | 'revoke') => {
    setBusy(id + d)
    const next = await decideReview(g.id, id, d)
    data.setData(next); setOpen(next.find((x) => x.id === g.id) ?? null); setBusy(null)
    const it = g.items.find((i) => i.id === id)!
    toast.success(d === 'revoke' ? `${it.user}: access revoked and deprovisioned from SSO` : `${it.user}: access attested`)
  }
  return (
    <div className="px-5 pb-5">
      <div className="rounded-2xl bg-panel text-white p-5 grain relative overflow-hidden mb-4">
        <div className="flex flex-col md:flex-row md:items-end gap-4 justify-between relative">
          <div>
            <div className="text-[12px] uppercase tracking-wider text-white/60 font-semibold">Active campaign</div>
            <div className="font-display text-2xl mt-1">{camp.name}</div>
            <div className="text-[13px] text-white/70 mt-1">Started {fmtDate(camp.started, { day: 'numeric', month: 'short' })} · due {fmtDate(camp.due, { day: 'numeric', month: 'short' })} ({Math.ceil((Date.parse(camp.due) - Date.now()) / 86400e3)} days left) · managers attest each user’s role</div>
          </div>
          <div className="flex gap-6">
            <div><div className="font-display text-3xl tabular-nums">{all.length ? Math.round((done / all.length) * 100) : 0}%</div><div className="text-[12px] text-white/60">complete</div></div>
            <div><div className="font-display text-3xl tabular-nums">{done}/{all.length}</div><div className="text-[12px] text-white/60">users reviewed</div></div>
            <div><div className="font-display text-3xl tabular-nums">{revoked}</div><div className="text-[12px] text-white/60">revoked</div></div>
          </div>
        </div>
        <Progress value={all.length ? (done / all.length) * 100 : 0} className="mt-4 bg-white/10" />
      </div>
      {data.loading ? <SkeletonRows rows={4} /> : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {data.data!.map((g) => {
            const d = g.items.filter((i) => i.decision !== 'pending').length
            const pct = Math.round((d / g.items.length) * 100)
            const flagged = g.items.filter((i) => i.flag && i.decision === 'pending').length
            return (
              <Card key={g.id} className="p-4">
                <div className="flex items-start justify-between gap-2"><div><div className="text-[13.5px] font-semibold">{g.dept}</div><div className="text-[12px] text-muted">Manager: {g.manager}</div></div>{pct === 100 ? <Badge tone="success" dot>Complete</Badge> : pct < 70 ? <Badge tone="danger" dot>Behind</Badge> : <Badge tone="warning" dot>In progress</Badge>}</div>
                <div className="flex items-center gap-3 mt-3"><Progress value={pct} tone={pct === 100 ? 'success' : pct < 70 ? 'danger' : 'brand'} className="flex-1 h-1.5" /><span className="text-[12px] tabular-nums font-semibold">{d}/{g.items.length}</span></div>
                {flagged > 0 && <p className="text-[12px] text-amber-800 mt-2 flex items-center gap-1"><AlertTriangle className="size-3.5" />{flagged} flagged (dormant or excess privilege)</p>}
                <div className="flex gap-2 mt-3">
                  <Button size="sm" variant="secondary" onClick={() => setOpen(g)}>Review users</Button>
                  {pct < 100 && canAct && <Button size="sm" variant="ghost" icon={<Bell className="size-3.5" />} onClick={async () => { const m = await remindManager(g.id); toast.success(`Reminder sent to ${m}`) }}>Remind</Button>}
                </div>
              </Card>
            )
          })}
        </div>
      )}
      <div className="mt-4 rounded-xl border border-line divide-y divide-line">
        {CAMPAIGNS.slice(1).map((c) => <div key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13px]"><ClipboardCheck className="size-4 text-emerald-600" /><span className="font-medium">{c.name}</span><span className="text-muted">closed {fmtDate(c.due, { day: 'numeric', month: 'short', year: 'numeric' })} · 100% complete · {c.revoked} accesses revoked</span><Badge tone="success" className="ml-auto">Evidence filed</Badge></div>)}
      </div>
      {shown && (
        <Drawer open={!!open} onClose={() => setOpen(null)} width={720} title={`${shown.dept} · access review`} subtitle={`Manager ${shown.manager} · ${shown.items.filter((i) => i.decision !== 'pending').length} of ${shown.items.length} reviewed`} footer={<Button onClick={() => setOpen(null)}>Done</Button>}>
          {!canAct && <p className="text-[12.5px] text-muted mb-3 flex items-center gap-1.5"><Lock className="size-3.5" />Read-only — attestations are made by the department manager or practice admin.</p>}
          <div className="rounded-xl border border-line divide-y divide-line">
            {[...shown.items].sort((a, b) => Number(!!b.flag) - Number(!!a.flag) || (a.decision === 'pending' ? -1 : 1)).map((i) => (
              <div key={i.id} className="flex flex-col sm:flex-row sm:items-center gap-2 px-4 py-3">
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-medium flex flex-wrap items-center gap-2">{i.user}{i.flag && <Badge tone={i.flag.startsWith('Dormant') ? 'danger' : 'warning'} className="h-5 text-[11px]">{i.flag}</Badge>}</div>
                  <div className="text-[12px] text-muted">{i.access} · last active {ago(i.lastActive)}</div>
                </div>
                {i.decision === 'pending' ? (canAct ? <div className="flex gap-2"><Button size="sm" variant="secondary" loading={busy === i.id + 'keep'} onClick={() => decide(shown, i.id, 'keep')}>Keep</Button><Button size="sm" variant="danger" icon={<UserX className="size-3.5" />} loading={busy === i.id + 'revoke'} onClick={() => decide(shown, i.id, 'revoke')}>Revoke</Button></div> : <Badge tone="warning">Pending</Badge>)
                  : i.decision === 'keep' ? <Badge tone="success" dot>Attested</Badge> : <Badge tone="danger" dot>Revoked</Badge>}
              </div>
            ))}
          </div>
        </Drawer>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Investigations
const CASE_FLOW: Case['status'][] = ['open', 'under review', 'awaiting response', 'closed']
export function InvestigationsTab({ rows, canAct, onOpenEvent, redact }: { rows: AuditX[]; canAct: boolean; onOpenEvent: (e: AuditX) => void; redact: boolean }) {
  const toast = useToast()
  const cases = useAsync(() => investigations())
  const [subjectType, setSubjectType] = useState<'user' | 'patient'>('user')
  const [subject, setSubject] = useState('Ravi Kumar')
  const [mrn, setMrn] = useState('MRN-204560')
  const [newCase, setNewCase] = useState<{ title: string; subject: string; anomalyId?: string } | null>(null)
  const [openC, setOpenC] = useState<Case | null>(null)
  const timeline = useMemo(() => (subjectType === 'user' ? rows.filter((e) => e.actor === subject || e.resource.includes(subject) || (subject === 'Grace Thomas' && e.actor.startsWith('grace.t'))) : rows.filter((e) => e.patient?.mrn === mrn)).slice(0, 60), [rows, subjectType, subject, mrn])
  const linked = (a: Anomaly) => cases.data?.find((c) => c.anomalyId === a.id)
  const users = Array.from(new Set([...STAFF_NAMES, ...ANOMALIES.map((a) => a.subject)])).sort()
  return (
    <div className="px-5 pb-5 space-y-6">
      <section>
        <h4 className="text-[14px] font-semibold mb-3 flex items-center gap-2"><Radio className="size-4 text-rose-600" />Anomalies flagged by the behavioural model</h4>
        <div className="grid lg:grid-cols-2 gap-3">
          {ANOMALIES.map((a) => {
            const c = linked(a)
            return (
              <Card key={a.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div><div className="flex items-center gap-2"><Badge tone="danger">Anomaly</Badge><code className="font-mono text-[12px] text-muted">{a.id}</code><span className="text-[12px] text-muted">{ago(a.at)}</span></div><div className="text-[13.5px] font-semibold mt-1.5">{a.title}</div></div>
                  <div className="text-right shrink-0"><div className="text-[11px] text-muted">Risk score</div><div className={cn('font-semibold tabular-nums', a.score > 0.85 ? 'text-rose-700' : 'text-amber-700')}>{a.score.toFixed(2)}</div></div>
                </div>
                <p className="text-[12.5px] text-muted mt-1.5">{a.detail}</p>
                <div className="mt-2"><FlagBadges flags={a.flags} /></div>
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <Button size="sm" variant="ghost" onClick={() => { setSubjectType('user'); setSubject(a.subject) }}>Timeline: {a.subject}</Button>
                  {c ? <Button size="sm" variant="secondary" className="ml-auto" onClick={() => setOpenC(c)}>{c.id} · {c.status}</Button>
                    : canAct && <Button size="sm" className="ml-auto" icon={<FolderSearch className="size-3.5" />} onClick={() => setNewCase({ title: a.title, subject: a.subject, anomalyId: a.id })}>Open investigation</Button>}
                </div>
              </Card>
            )
          })}
        </div>
      </section>

      <section>
        <h4 className="text-[14px] font-semibold mb-3">Cases</h4>
        {cases.loading ? <SkeletonRows rows={3} /> : (
          <div className="rounded-xl border border-line divide-y divide-line">
            {cases.data!.map((c) => (
              <button key={c.id} type="button" onClick={() => setOpenC(c)} className="w-full text-left flex flex-col sm:flex-row sm:items-center gap-2 px-4 py-3 hover:bg-stone-50 cursor-pointer">
                <code className="font-mono text-[12px] text-muted w-28 shrink-0">{c.id}</code>
                <div className="flex-1 min-w-0"><div className="text-[13px] font-medium">{c.title}</div><div className="text-[12px] text-muted">Subject: {c.subject} · owner {c.owner} · opened {fmtDate(c.opened, { day: 'numeric', month: 'short' })}</div></div>
                <Badge tone={c.status === 'closed' ? 'neutral' : c.status === 'open' ? 'danger' : 'warning'} dot>{c.status}{c.outcome ? ` · ${c.outcome}` : ''}</Badge>
              </button>
            ))}
          </div>
        )}
      </section>

      <section>
        <h4 className="text-[14px] font-semibold mb-3">Activity timeline</h4>
        <div className="flex flex-col sm:flex-row gap-3 mb-3">
          <Select aria-label="Subject type" value={subjectType} onChange={(e) => setSubjectType(e.target.value as 'user' | 'patient')} className="sm:w-40"><option value="user">Staff user</option><option value="patient">Patient MRN</option></Select>
          {subjectType === 'user'
            ? <Select aria-label="User" value={subject} onChange={(e) => setSubject(e.target.value)} className="sm:w-72">{users.map((u) => <option key={u}>{u}</option>)}</Select>
            : <Select aria-label="Patient" value={mrn} onChange={(e) => setMrn(e.target.value)} className="sm:w-72">{PATIENTS.map((p) => <option key={p.mrn} value={p.mrn}>{p.mrn} · {redact ? maskName(p.name) : p.name}</option>)}</Select>}
          {canAct && <Button variant="secondary" icon={<FolderSearch className="size-4" />} className="sm:ml-auto" onClick={() => setNewCase({ title: subjectType === 'user' ? `Review activity of ${subject}` : `Review access to ${mrn}`, subject: subjectType === 'user' ? subject : mrn })}>Open investigation</Button>}
        </div>
        {!timeline.length ? <EmptyState icon={<FolderSearch />} title="No activity in the retained window" body="Older events are in cold storage — request an archive restore." /> : (
          <ol className="relative border-l border-line ml-3">
            {timeline.map((e) => (
              <li key={e.id} className="ml-5 pb-4 last:pb-0">
                <span className={cn('absolute -left-[7px] mt-1.5 size-3.5 rounded-full ring-4 ring-surface', e.flags?.length ? 'bg-rose-500' : e.outcome === 'failed' || e.outcome === 'denied' ? 'bg-amber-500' : 'bg-brand')} />
                <button type="button" onClick={() => onOpenEvent(e)} className="text-left w-full rounded-xl hover:bg-stone-50 px-3 py-2 -mx-3 cursor-pointer">
                  <div className="flex flex-wrap items-center gap-2 text-[13px]"><span className="font-medium">{e.action}</span><OutcomeBadge o={e.outcome} /><FlagBadges flags={e.flags} /></div>
                  <div className="text-[12px] text-muted mt-0.5">{fmtDate(e.at, { day: 'numeric', month: 'short' })} {fmtTime(e.at)} · {subjectType === 'patient' ? e.actor : redact && e.patient ? e.resource.replace(e.patient.name, maskName(e.patient.name)) : e.resource} · {e.ip}{e.geo ? ` · ${e.geo}` : ''}</div>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <Mounted value={newCase}>{(newCase, isOpen) => <NewCaseModal open={isOpen} init={newCase} onClose={() => setNewCase(null)} onDone={(c) => { cases.setData((x) => [c, ...(x ?? [])]); setNewCase(null); setOpenC(c); toast.success(`${c.id} opened — you are the case owner`) }} />}</Mounted>
      <Mounted value={openC}>{(openC, isOpen) => <CaseDrawer open={isOpen} c={openC} canAct={canAct} onClose={() => setOpenC(null)} onChange={(c) => { cases.setData((x) => x?.map((y) => (y.id === c.id ? c : y))); setOpenC(c) }} />}</Mounted>
    </div>
  )
}
function NewCaseModal({ open, init, onClose, onDone }: { open: boolean; init: { title: string; subject: string; anomalyId?: string }; onClose: () => void; onDone: (c: Case) => void }) {
  const [title, setTitle] = useState(init.title)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} title="Open investigation" subtitle={`Subject: ${init.subject}${init.anomalyId ? ` · from ${init.anomalyId}` : ''}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={title.trim().length < 6} onClick={async () => { setBusy(true); const c = await openCase({ ...init, title: title.trim(), note: note.trim() }); setBusy(false); onDone(c) }}>Open case</Button></>}>
      <div className="space-y-4">
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Initial note" hint="The subject is not notified until you choose to contact them."><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Scope, evidence preserved, next steps…" /></Field>
        <p className="text-[12.5px] text-muted flex gap-1.5"><Lock className="size-3.5 mt-0.5 shrink-0" />Related audit events are placed on legal hold and cannot be purged by retention jobs while the case is open.</p>
      </div>
    </Modal>
  )
}
function CaseDrawer({ open, c, canAct, onClose, onChange }: { open: boolean; c: Case; canAct: boolean; onClose: () => void; onChange: (c: Case) => void }) {
  const toast = useToast()
  const [note, setNote] = useState('')
  const [outcome, setOutcome] = useState<NonNullable<Case['outcome']>>('substantiated')
  const [busy, setBusy] = useState<string | null>(null)
  const idx = CASE_FLOW.indexOf(c.status)
  const next = CASE_FLOW[idx + 1]
  const run = async (k: string, patch: Parameters<typeof updateCase>[1]) => { setBusy(k); const r = await updateCase(c.id, patch); setBusy(null); setNote(''); onChange(r); toast.success(patch.status ? `${c.id} → ${patch.status}` : 'Note added to case') }
  return (
    <Drawer open={open} onClose={onClose} width={600} title={c.title} subtitle={`${c.id} · subject ${c.subject} · owner ${c.owner}`} footer={<Button onClick={onClose}>Done</Button>}>
      <div className="flex items-center gap-1 mb-5 overflow-x-auto scroll-thin">
        {CASE_FLOW.map((s, i) => <div key={s} className="flex items-center gap-1 shrink-0"><span className={cn('inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[12px] font-medium capitalize', i < idx ? 'bg-emerald-50 text-emerald-700' : i === idx ? 'bg-panel text-white' : 'bg-stone-100 text-muted')}>{i < idx ? <CheckCircle2 className="size-3.5" /> : <CircleDot className="size-3.5" />}{s}</span>{i < CASE_FLOW.length - 1 && <ChevronRight className="size-3.5 text-muted" />}</div>)}
      </div>
      {c.outcome && <div className="rounded-xl bg-stone-50 px-4 py-3 text-[13px] mb-4">Outcome: <b className="capitalize">{c.outcome}</b></div>}
      <ol className="space-y-3 mb-5">
        {c.notes.map((n, i) => <li key={i} className="rounded-xl border border-line p-3"><div className="text-[12px] text-muted">{n.by} · {fmtDate(n.at, { day: 'numeric', month: 'short' })} {fmtTime(n.at)}</div><p className="text-[13px] mt-1">{n.text}</p></li>)}
      </ol>
      {canAct && c.status !== 'closed' && (
        <div className="space-y-3 rounded-xl border border-line p-4">
          <Field label="Add note"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Interview held, evidence reviewed…" /></Field>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={<Send className="size-3.5" />} disabled={note.trim().length < 4} loading={busy === 'note'} onClick={() => run('note', { note: note.trim() })}>Add note</Button>
            {next && next !== 'closed' && <Button size="sm" variant="secondary" loading={busy === 'adv'} onClick={() => run('adv', { status: next, note: note.trim() || `Moved to ${next}.` })}>Move to “{next}”</Button>}
          </div>
          <div className="flex flex-col sm:flex-row gap-2 pt-3 border-t border-line">
            <Select aria-label="Outcome" value={outcome} onChange={(e) => setOutcome(e.target.value as NonNullable<Case['outcome']>)} className="sm:w-64"><option value="substantiated">Substantiated</option><option value="policy breach — training">Policy breach — training</option><option value="unfounded">Unfounded</option></Select>
            <Button size="sm" variant="dark" loading={busy === 'close'} onClick={() => run('close', { status: 'closed', outcome, note: note.trim() || `Closed as ${outcome}.` })}>Close case</Button>
          </div>
        </div>
      )}
    </Drawer>
  )
}

// ---------------------------------------------------------------------------
// Retention & integrity
export function IntegrityTab({ canEdit }: { canEdit: boolean }) {
  const toast = useToast()
  const [prog, setProg] = useState<{ done: number; total: number } | null>(null)
  const [res, setRes] = useState<Awaited<ReturnType<typeof verifyChain>> | null>(null)
  const siem = useAsync(() => siemTargets())
  const [edit, setEdit] = useState<Siem | null>(null)
  const [testing, setTesting] = useState<string | null>(null)
  const verify = async () => {
    setRes(null); setProg({ done: 0, total: 1 })
    const r = await verifyChain((done, total) => setProg({ done, total }))
    setProg(null); setRes(r)
    toast.success(`Chain verified: ${r.blocks.toLocaleString()} blocks, ${r.events.toLocaleString()} events, 0 gaps`)
  }
  return (
    <div className="px-5 pb-5 space-y-6">
      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><span className="size-10 rounded-xl bg-brand-50 text-brand grid place-items-center"><Hash className="size-5" /></span><div><div className="font-semibold">Tamper-evident hash chain</div><div className="text-[12.5px] text-muted">SHA-256 over each event + previous hash · blocks of {CHAIN.blockSize.toLocaleString()}</div></div></div></div>
          <dl className="grid grid-cols-2 gap-3 mt-4 text-[12.5px]">
            <div className="rounded-xl bg-stone-50 p-3"><dt className="text-muted">Sealed events</dt><dd className="font-semibold tabular-nums mt-0.5">{CHAIN.sealedEvents.toLocaleString()}</dd></div>
            <div className="rounded-xl bg-stone-50 p-3"><dt className="text-muted">Genesis</dt><dd className="font-semibold mt-0.5">{fmtDate(CHAIN.genesis)}</dd></div>
            <div className="rounded-xl bg-stone-50 p-3 col-span-2"><dt className="text-muted">Anchoring</dt><dd className="font-medium mt-0.5">Every {CHAIN.anchoredEvery} to {CHAIN.tsa}</dd></div>
          </dl>
          {prog && <div className="mt-4"><div className="flex justify-between text-[12px] text-muted mb-1.5"><span className="inline-flex items-center gap-1.5"><Loader2 className="size-3.5 animate-spin" />Recomputing block hashes…</span><span className="tabular-nums">{prog.done.toLocaleString()} / {prog.total.toLocaleString()}</span></div><Progress value={(prog.done / prog.total) * 100} /></div>}
          {res && (
            <div className="mt-4 rounded-xl bg-emerald-50 ring-1 ring-inset ring-emerald-200 p-4 text-[12.5px] text-emerald-900 space-y-1">
              <div className="font-semibold flex items-center gap-1.5"><CheckCircle2 className="size-4" />Chain intact — {res.blocks.toLocaleString()} blocks verified in {(res.ms / 1000).toFixed(1)} s, {res.gaps} gaps, 0 reorders</div>
              <div>Last anchored hash <code className="font-mono break-all">{res.lastHash.slice(0, 32)}…</code></div>
              <div>Anchored {fmtDate(res.anchoredAt)} {fmtTime(res.anchoredAt)} · TSA token serial <code className="font-mono">{res.tsaSerial}</code></div>
            </div>
          )}
          <Button className="mt-4" icon={<ShieldCheck className="size-4" />} loading={!!prog} onClick={verify}>Verify chain</Button>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-3"><span className="size-10 rounded-xl bg-panel text-white grid place-items-center"><Archive className="size-5" /></span><div><div className="font-semibold">Immutable storage (WORM)</div><div className="text-[12.5px] text-muted">Object lock in compliance mode — nobody, including Arclight or Second Option Health, can delete or alter sealed segments</div></div></div>
          <dl className="grid grid-cols-2 gap-3 mt-4 text-[12.5px]">
            {[['Retention lock', '7 years'], ['Mode', 'Compliance (not governance)'], ['Legal holds', '2 active (INV-2026-014, EXR-0431)'], ['Replicas', 'ap-south-1 + ap-south-2'], ['Last segment sealed', ago(new Date(Date.now() - 11 * 60e3).toISOString())], ['Encryption', 'AES-256, hospital-managed KMS key']].map(([k, v]) => <div key={k} className="rounded-xl bg-stone-50 p-3"><dt className="text-muted">{k}</dt><dd className="font-medium mt-0.5">{v}</dd></div>)}
          </dl>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader icon={<ServerCog />} title="SIEM export" subtitle="Every audit event is streamed to the hospital SOC in near real time" action={!canEdit ? <Badge><Lock className="size-3" />Read-only</Badge> : undefined} />
        {siem.loading ? <SkeletonRows rows={3} /> : (
          <div className="divide-y divide-line border-t border-line">
            {siem.data!.map((s) => (
              <div key={s.id} className="flex flex-col lg:flex-row lg:items-center gap-3 px-5 py-4">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[13.5px] font-semibold">{s.name}{!s.enabled ? <Badge>Disabled</Badge> : s.lastStatus === 'ok' ? <Badge tone="success" dot>Delivering</Badge> : <Badge tone="warning" dot>Degraded</Badge>}</div>
                  <div className="text-[12px] text-muted font-mono break-all mt-0.5">{s.endpoint}</div>
                  <div className="text-[12px] text-muted mt-0.5">{s.format} · {s.extra} · {s.secret}</div>
                </div>
                <div className="grid grid-cols-3 gap-4 text-[12px] lg:w-[300px]">
                  <div><div className="text-muted">Last delivery</div><div className="font-medium">{ago(s.lastDelivery)}</div></div>
                  <div><div className="text-muted">Events/min</div><div className="font-medium tabular-nums">{s.eventsPerMin}</div></div>
                  <div><div className="text-muted">Lag</div><div className="font-medium">{s.lag}</div></div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" loading={testing === s.id} onClick={async () => { setTesting(s.id); const r = await testSiem(s.id); setTesting(null); r.ok ? toast.success(`Test event ${r.eventId} accepted by ${s.name} in ${r.ms} ms`) : toast.error(`${s.name} is disabled — enable it to send a test event`) }}>Send test</Button>
                  {canEdit && <Button size="sm" variant="secondary" onClick={() => setEdit({ ...s })}>Configure</Button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <CardHeader icon={<Archive />} title="Retention schedule" subtitle="Enforced by nightly lifecycle jobs; legal holds override deletion" />
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted border-y border-line"><th className="font-medium px-5 py-2.5">Data class</th><th className="font-medium px-5 py-2.5">Retention</th><th className="font-medium px-5 py-2.5">Basis</th><th className="font-medium px-5 py-2.5">At end</th></tr></thead>
            <tbody className="divide-y divide-line">
              {[...RETENTION, { data: 'Integration logs', period: '90 days hot · 7 years archived', basis: 'Contract & incident forensics', action: 'WORM storage' }].map((r) => (
                <tr key={r.data}><td className="px-5 py-3 font-medium whitespace-nowrap">{r.data}</td><td className="px-5 py-3 whitespace-nowrap">{r.period}</td><td className="px-5 py-3 text-muted min-w-[180px]">{r.basis}</td><td className="px-5 py-3"><Badge tone={r.action === 'Hard delete' ? 'danger' : r.action === 'WORM storage' ? 'dark' : 'neutral'}>{r.action}</Badge></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Mounted value={edit}>{(edit, isOpen) => <SiemModal open={isOpen} s={edit} onClose={() => setEdit(null)} onSaved={(list) => { siem.setData(list); setEdit(null); toast.success('SIEM configuration saved — change recorded with before/after diff') }} />}</Mounted>
    </div>
  )
}
function SiemModal({ open, s, onClose, onSaved }: { open: boolean; s: Siem; onClose: () => void; onSaved: (l: Siem[]) => void }) {
  const [v, setV] = useState(s)
  const [busy, setBusy] = useState(false)
  const valid = /^(https|tls):\/\/[^\s]+$/.test(v.endpoint)
  return (
    <Modal open={open} onClose={onClose} title={`Configure ${s.name}`} subtitle="Changes take effect within a minute and are audited."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!valid} loading={busy} onClick={async () => { setBusy(true); const l = await saveSiem(v); setBusy(false); onSaved(l) }}>Save</Button></>}>
      <div className="space-y-4">
        <Toggle checked={v.enabled} onChange={(b) => setV({ ...v, enabled: b })} label="Stream audit events" description="All categories, including PHI access (identifiers only, never clinical content)" />
        <Field label={s.kind === 'syslog' ? 'Collector (tls://host:port)' : 'Endpoint URL'} hint={valid ? undefined : 'Must start with https:// or tls://'}><Input value={v.endpoint} onChange={(e) => setV({ ...v, endpoint: e.target.value })} className="font-mono text-[12.5px]" /></Field>
        <Field label={s.kind === 'splunk' ? 'Index & sourcetype' : s.kind === 'syslog' ? 'Syslog options' : 'Data collection rule & stream'}><Input value={v.extra} onChange={(e) => setV({ ...v, extra: e.target.value })} /></Field>
        <Field label="Credential" hint="Stored in the hospital key vault; never shown in full"><Input value={v.secret} disabled /></Field>
      </div>
    </Modal>
  )
}

