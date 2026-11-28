import { useMemo, useState } from 'react'
import {
  AlertTriangle, ArrowLeft, Ban, Bell, CalendarDays, Check, CheckCircle2, ChevronRight, CircleDot, ClipboardList, Download, ExternalLink, FileSignature, FileText, GanttChart, GraduationCap, LifeBuoy, Lock, Plus, Rocket, ShieldAlert, TestTube2, Upload, Users,
} from 'lucide-react'
import { Avatar, Badge, Button, Card, CardHeader, Drawer, EmptyState, Field, Input, Modal, Progress, Select, StatusBadge, Table, Tabs, Td, Textarea } from '../../../components/ui'
import { useToast } from '../../../lib/hooks'
import { cn } from '../../../lib/utils'
import { H, STAGES, daysUntil, op, openCritical, wsRag, type Doc, type HyperTicket, type Project, type ProjTask, type RiskItem, type TaskStatus, type TrainingSession, type UatCase } from '../../../lib/mock/operator'
import { ConfirmTyped, HospitalCell, MiniStat, RagBadge, RagDot, fmtD, fmtDY } from './kit'
import OnbMigration from './OnbMigration'

type Tab = 'checklist' | 'timeline' | 'migration' | 'training' | 'uat' | 'risks' | 'docs' | 'hypercare'
const STATUS_LABEL: Record<TaskStatus, string> = { done: 'Done', 'in-progress': 'In progress', blocked: 'Blocked', 'not-started': 'Not started' }

export default function OnbProject({ project: p, onBack, onChange }: { project: Project; onBack: () => void; onChange: (p: Project) => void }) {
  const toast = useToast()
  const h = H(p.hospitalId)
  const [tab, setTab] = useState<Tab>('checklist')
  const [gate, setGate] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [going, setGoing] = useState(false)
  const [advancing, setAdvancing] = useState(false)
  const crit = openCritical(p)
  const doneN = p.tasks.filter((t) => t.status === 'done').length
  const uatFail = p.uat.filter((u) => u.status === 'fail' && (u.severity === 'critical' || u.severity === 'high')).length
  const trainedPct = (() => { const c = p.training.filter((t) => t.status === 'completed' && !t.role.includes('SOH')); const inv = c.reduce((a, t) => a + t.invited, 0); return inv ? (c.reduce((a, t) => a + t.attended, 0) / inv) * 100 : 0 })()
  const signoff = p.tasks.find((t) => t.title.startsWith('Go-live readiness sign-off'))!
  const checks = [
    { ok: crit.length === 0, label: 'All critical checklist items closed', detail: crit.length ? `${crit.length} critical items open` : 'All closed' },
    { ok: uatFail === 0 && p.uat.some((u) => u.status !== 'not-run'), label: 'No open critical/high UAT defects', detail: p.uat.every((u) => u.status === 'not-run') ? 'UAT not started' : uatFail ? `${uatFail} failing critical/high cases` : `${p.uat.filter((u) => u.status === 'pass').length} of ${p.uat.length} passed` },
    { ok: signoff.status === 'done', label: 'Hospital readiness sign-off received', detail: signoff.status === 'done' ? `Signed by ${p.sponsor.name}` : `Awaiting ${p.sponsor.name}` },
    { ok: trainedPct >= 80, label: 'At least 80% of invited staff trained', detail: `${trainedPct.toFixed(0)}% attendance in completed sessions` },
  ]
  const gateOk = checks.every((c) => c.ok)
  const live = p.stage >= 7

  const advance = async () => {
    if (p.stage >= 6) { setGate(true); return }
    setAdvancing(true)
    const np = await op.moveStage(p.hospitalId, p.stage + 1)
    setAdvancing(false); onChange(np)
    toast.success(`${h.short} moved to ${STAGES[np.stage]}`)
  }
  const goLive = async () => {
    setGoing(true)
    try {
      const np = await op.markGoLive(p.hospitalId)
      onChange(np); setConfirm(false); setGate(false)
      toast.success(`${h.short} is live — online booking switched on, 30-day hypercare started`)
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Go-live failed') }
    setGoing(false)
  }
  const updateTask = async (t: ProjTask, patch: Partial<ProjTask>) => {
    onChange({ ...p, tasks: p.tasks.map((x) => (x.id === t.id ? { ...x, ...patch } : x)) })
    const np = await op.updateTask(p.hospitalId, t.id, patch)
    onChange(np)
  }

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'checklist', label: 'Go-live checklist', count: p.tasks.length },
    { id: 'timeline', label: 'Timeline' },
    { id: 'migration', label: 'Data migration' },
    { id: 'training', label: 'Training', count: p.training.length },
    { id: 'uat', label: 'UAT', count: p.uat.length },
    { id: 'risks', label: 'Risks & issues', count: p.risks.filter((r) => r.status !== 'closed').length },
    { id: 'docs', label: 'Documents', count: p.docs.length },
    { id: 'hypercare', label: 'Hypercare', count: p.tickets.filter((t) => t.status !== 'resolved').length },
  ]

  return (
    <>
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink mb-4 cursor-pointer"><ArrowLeft className="size-4" />Onboarding pipeline</button>

      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6 animate-fade-up">
        <div className="flex items-start gap-4 min-w-0">
          <span className="size-14 rounded-2xl grid place-items-center text-white text-lg font-semibold shrink-0" style={{ background: h.brand }}>{h.short.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>
          <div className="min-w-0">
            <div className="text-[12px] font-semibold uppercase tracking-[0.12em] text-brand mb-1">Onboarding project · {h.plan} · {h.city}, {h.country}</div>
            <h1 className="font-display text-[26px] md:text-[32px] leading-[1.1] font-semibold">{h.name}</h1>
            <p className="text-[14px] text-muted mt-1.5 max-w-2xl">{p.summary}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <RagBadge rag={p.health} />
          {!live && p.stage < 6 && <Button variant="secondary" loading={advancing} onClick={advance} icon={<ChevronRight className="size-4" />}>{`Move to ${STAGES[p.stage + 1]}`}</Button>}
          {!live ? <Button icon={<Rocket className="size-4" />} onClick={() => setGate(true)}>Mark go-live</Button> : <Badge tone="success" dot className="h-8 px-3">Live since {fmtD(p.liveAt ?? p.targetGoLive)}</Badge>}
        </div>
      </div>

      {/* Stage stepper */}
      <Card className="p-4 mb-6 animate-fade-up overflow-hidden">
        <div className="overflow-x-auto scroll-thin">
          <ol className="flex items-center min-w-[860px]">
            {STAGES.map((s, i) => (
              <li key={s} className="flex items-center flex-1 last:flex-none">
                <div className="flex items-center gap-2">
                  <span className={cn('size-7 rounded-full grid place-items-center text-[12px] font-semibold shrink-0', i < p.stage ? 'bg-brand text-white' : i === p.stage ? 'bg-brand-50 text-brand ring-2 ring-brand' : 'bg-stone-100 text-stone-400')}>{i < p.stage ? <Check className="size-3.5" /> : i + 1}</span>
                  <span className={cn('text-[12.5px] whitespace-nowrap', i === p.stage ? 'font-semibold text-ink' : i < p.stage ? 'text-ink/70' : 'text-muted')}>{s}{s === 'Hypercare' && ' (30d)'}</span>
                </div>
                {i < STAGES.length - 1 && <span className={cn('h-px flex-1 mx-2 min-w-4', i < p.stage ? 'bg-brand' : 'bg-line')} />}
              </li>
            ))}
          </ol>
        </div>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        <MiniStat label="Checklist" value={`${doneN}/${p.tasks.length}`} hint={`${Math.round((doneN / p.tasks.length) * 100)}% complete`} />
        <MiniStat label="Critical open" value={crit.length} tone={crit.length ? 'danger' : 'success'} hint="Blocks go-live" />
        <MiniStat label={live ? 'Went live' : 'Target go-live'} value={fmtD(live ? p.liveAt ?? p.targetGoLive : p.targetGoLive)} hint={live ? `Hypercare day ${Math.min(30, -daysUntil(p.liveAt ?? p.targetGoLive))} of 30` : p.targetGoLive !== p.originalGoLive ? `Slipped from ${fmtD(p.originalGoLive)}` : `in ${daysUntil(p.targetGoLive)} days`} tone={p.targetGoLive !== p.originalGoLive && !live ? 'warning' : undefined} />
        <MiniStat label="UAT" value={`${p.uat.filter((u) => u.status === 'pass').length}/${p.uat.length}`} hint={`${p.uat.filter((u) => u.status === 'fail').length} failing`} />
        <div className="col-span-2 lg:col-span-1 rounded-xl border border-line p-3.5 min-w-0">
          <div className="text-[12px] text-muted">Project team</div>
          <div className="mt-1.5 space-y-1 text-[12.5px]">
            <div className="truncate"><span className="text-muted">SOH PM</span> {p.pm}</div>
            <div className="truncate"><span className="text-muted">Sponsor</span> {p.sponsor.name}</div>
            <div className="truncate"><span className="text-muted">IT</span> {p.itLead.name}</div>
          </div>
        </div>
      </div>

      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-5" />

      {tab === 'checklist' && <Checklist p={p} onUpdate={updateTask} />}
      {tab === 'timeline' && <Timeline p={p} />}
      {tab === 'migration' && <OnbMigration p={p} onChange={onChange} />}
      {tab === 'training' && <Training p={p} onChange={onChange} />}
      {tab === 'uat' && <Uat p={p} onChange={onChange} />}
      {tab === 'risks' && <Risks p={p} onChange={onChange} />}
      {tab === 'docs' && <Docs p={p} />}
      {tab === 'hypercare' && <Hypercare p={p} onChange={onChange} />}

      {/* Go-live readiness gate */}
      <Modal open={gate} onClose={() => setGate(false)} size="lg" title="Go-live readiness gate" subtitle={`${h.name} · target ${fmtDY(p.targetGoLive)}`}
        footer={<><Button variant="secondary" onClick={() => setGate(false)}>Close</Button>{gateOk ? <Button icon={<Rocket className="size-4" />} onClick={() => setConfirm(true)}>Proceed to go-live</Button> : <Button disabled icon={<Lock className="size-4" />}>Gate closed — {checks.filter((c) => !c.ok).length} checks failing</Button>}</>}>
        <div className={cn('rounded-xl p-3.5 mb-4 flex gap-3 text-[13.5px]', gateOk ? 'bg-emerald-50 ring-1 ring-emerald-200 text-emerald-900' : 'bg-rose-50 ring-1 ring-rose-200 text-rose-900')}>
          {gateOk ? <CheckCircle2 className="size-5 shrink-0" /> : <ShieldAlert className="size-5 shrink-0" />}
          <div>{gateOk ? 'All readiness checks pass. Go-live will switch on online booking, patient notifications and the call-centre DID routing.' : 'Go-live is refused while critical items are open. Close them or get them re-classified by the hospital sponsor and SOH Head of Onboarding.'}</div>
        </div>
        <div className="space-y-2 mb-5">
          {checks.map((c) => (
            <div key={c.label} className="flex items-center gap-3 rounded-xl border border-line p-3">
              {c.ok ? <CheckCircle2 className="size-5 text-emerald-600 shrink-0" /> : <Ban className="size-5 text-rose-600 shrink-0" />}
              <div className="flex-1 min-w-0"><div className="text-sm font-medium">{c.label}</div><div className="text-[12.5px] text-muted">{c.detail}</div></div>
            </div>
          ))}
        </div>
        {crit.length > 0 && <>
          <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Open critical items</div>
          <div className="rounded-xl border border-line divide-y divide-line max-h-[260px] overflow-y-auto scroll-thin">
            {crit.map((t) => (
              <div key={t.id} className="flex items-start gap-3 p-3 text-[13px]">
                <StatusBadge status={t.status === 'blocked' ? 'critical' : t.status} />
                <div className="flex-1 min-w-0"><div className="font-medium">{t.title}</div>{t.blocker && <div className="text-rose-700 text-[12px] mt-0.5">{t.blocker}</div>}<div className="text-[12px] text-muted">{t.owner} · {t.side} · due {fmtD(t.due)}</div></div>
              </div>
            ))}
          </div>
        </>}
      </Modal>
      <ConfirmTyped open={confirm} onClose={() => setConfirm(false)} danger={false} loading={going} onConfirm={goLive}
        title={`Go live: ${h.short}`} phrase={`GO LIVE ${h.short.split(' ')[0].toUpperCase()}`} cta="Go live now"
        body={<>This switches on online booking and patient notifications for <b>{h.name}</b>, routes {('did' in h ? (h as { did: string }).did : 'the hospital DID')} to the SOH contact centre, starts 30-day hypercare and starts subscription billing.</>} />
    </>
  )
}

// ------------------------------------------------------------------ checklist
function Checklist({ p, onUpdate }: { p: Project; onUpdate: (t: ProjTask, patch: Partial<ProjTask>) => void }) {
  const toast = useToast()
  const [filter, setFilter] = useState<'all' | 'open' | 'blocked' | 'critical' | 'SOH' | 'Hospital'>(p.stage < 8 && p.stage > 0 ? 'open' : 'all')
  const [edit, setEdit] = useState<ProjTask | null>(null)
  const [draft, setDraft] = useState<{ status: TaskStatus; blocker: string; note: string }>({ status: 'not-started', blocker: '', note: '' })
  const [saving, setSaving] = useState(false)
  const shown = p.tasks.filter((t) => filter === 'all' || (filter === 'open' && t.status !== 'done') || (filter === 'blocked' && t.status === 'blocked') || (filter === 'critical' && t.critical && t.status !== 'done') || t.side === filter)
  const wsList = p.workstreams.filter((w) => shown.some((t) => t.ws === w.id))
  const openEdit = (t: ProjTask) => { setEdit(t); setDraft({ status: t.status, blocker: t.blocker ?? '', note: t.note ?? '' }) }
  const save = async () => {
    if (!edit) return
    if (draft.status === 'blocked' && draft.blocker.trim().length < 5) { toast.error('Describe the blocker so the owner knows what to fix'); return }
    setSaving(true)
    await onUpdate(edit, { status: draft.status, blocker: draft.status === 'blocked' ? draft.blocker : undefined, note: draft.note || undefined })
    setSaving(false); setEdit(null); toast.success('Task updated — change logged to project history')
  }
  return (
    <>
      <div className="flex flex-wrap gap-2 mb-4">
        {(['all', 'open', 'blocked', 'critical', 'SOH', 'Hospital'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={cn('h-8 px-3 rounded-lg text-[13px] font-medium border transition cursor-pointer', filter === f ? 'bg-panel text-white border-panel' : 'bg-surface border-line text-ink/70 hover:border-stone-300')}>
            {f === 'all' ? 'All tasks' : f === 'open' ? 'Open' : f === 'blocked' ? 'Blocked' : f === 'critical' ? 'Critical open' : `${f} side`}
          </button>
        ))}
      </div>
      <div className="space-y-4">
        {wsList.map((w) => {
          const ts = shown.filter((t) => t.ws === w.id)
          const all = p.tasks.filter((t) => t.ws === w.id)
          const rag = wsRag(p, w.id)
          return (
            <Card key={w.id} className="animate-fade-up overflow-hidden">
              <div className="flex flex-wrap items-center gap-3 px-5 py-3.5 border-b border-line bg-stone-50/60">
                <RagDot rag={rag} />
                <div className="font-semibold text-[14.5px]">{w.name}</div>
                <span className="text-[12px] text-muted tabular-nums">{all.filter((t) => t.status === 'done').length}/{all.length} done · {fmtD(new Date(Date.now() + w.start * 864e5).toISOString())} → {fmtD(new Date(Date.now() + w.end * 864e5).toISOString())}</span>
                <div className="ml-auto w-28"><Progress value={(all.filter((t) => t.status === 'done').length / all.length) * 100} className="h-1.5" tone={rag === 'red' ? 'danger' : rag === 'amber' ? 'warning' : 'brand'} /></div>
              </div>
              <div className="divide-y divide-line">
                {ts.map((t) => {
                  const late = t.status !== 'done' && daysUntil(t.due) < 0
                  return (
                    <div key={t.id} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-5 py-3 hover:bg-stone-50/60">
                      <button aria-label={t.status === 'done' ? 'Reopen task' : 'Mark done'} onClick={() => onUpdate(t, { status: t.status === 'done' ? 'in-progress' : 'done', blocker: undefined })}
                        className={cn('size-5 rounded-md border grid place-items-center shrink-0 cursor-pointer transition hidden sm:grid', t.status === 'done' ? 'bg-brand border-brand text-white' : 'border-stone-300 hover:border-brand')}>{t.status === 'done' && <Check className="size-3.5" />}</button>
                      <button onClick={() => openEdit(t)} className="flex-1 min-w-0 text-left cursor-pointer">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn('text-[13.5px] font-medium', t.status === 'done' && 'text-muted line-through decoration-stone-300')}>{t.title}</span>
                          {t.critical && <Badge tone="danger" className="h-5 text-[10.5px] uppercase tracking-wide">Critical</Badge>}
                        </div>
                        {t.blocker && <div className="text-[12.5px] text-rose-700 mt-0.5 flex gap-1.5"><AlertTriangle className="size-3.5 mt-0.5 shrink-0" />{t.blocker}</div>}
                        {t.note && !t.blocker && <div className="text-[12.5px] text-muted mt-0.5">{t.note}</div>}
                      </button>
                      <div className="flex items-center gap-3 sm:gap-4 text-[12.5px] sm:shrink-0 min-w-0">
                        <span className="flex items-center gap-1.5 flex-1 sm:flex-none sm:w-[200px] min-w-0"><Avatar name={t.owner} size={22} /><span className="truncate">{t.owner}</span><Badge tone={t.side === 'SOH' ? 'brand' : 'neutral'} className="h-5 text-[10.5px]">{t.side}</Badge></span>
                        <span className={cn('w-[56px] shrink-0 tabular-nums', late ? 'text-rose-600 font-medium' : 'text-muted')}>{fmtD(t.due)}</span>
                        <span className="sm:w-[100px] shrink-0"><StatusBadge status={t.status === 'blocked' ? 'critical' : t.status === 'not-started' ? 'scheduled' : t.status === 'done' ? 'completed' : t.status} /></span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>
          )
        })}
        {!wsList.length && <Card><EmptyState icon={<CheckCircle2 />} title="Nothing here" body="No tasks match this filter." /></Card>}
      </div>
      <Drawer open={!!edit} onClose={() => setEdit(null)} title={edit?.title ?? ''} subtitle={edit ? `${p.workstreams.find((w) => w.id === edit.ws)?.name} · ${edit.critical ? 'Critical for go-live' : 'Non-critical'}` : ''}
        footer={<><Button variant="secondary" icon={<Bell className="size-4" />} onClick={() => { toast.success(`Reminder sent to ${edit?.owner} by email and WhatsApp`) }}>Remind owner</Button><Button loading={saving} onClick={save}>Save</Button></>}>
        {edit && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-line p-3"><div className="text-[12px] text-muted">Owner</div><div className="text-sm font-medium mt-0.5">{edit.owner}</div><div className="text-[12px] text-muted">{edit.side} side</div></div>
              <div className="rounded-xl border border-line p-3"><div className="text-[12px] text-muted">Due</div><div className="text-sm font-medium mt-0.5">{fmtDY(edit.due)}</div><div className={cn('text-[12px]', daysUntil(edit.due) < 0 && edit.status !== 'done' ? 'text-rose-600' : 'text-muted')}>{daysUntil(edit.due) < 0 ? `${-daysUntil(edit.due)} days ago` : `in ${daysUntil(edit.due)} days`}</div></div>
            </div>
            <Field label="Status"><Select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as TaskStatus })}>{(Object.keys(STATUS_LABEL) as TaskStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</Select></Field>
            {draft.status === 'blocked' && <Field label="Blocker" hint="Visible to the hospital sponsor in the weekly status report"><Textarea rows={3} value={draft.blocker} onChange={(e) => setDraft({ ...draft, blocker: e.target.value })} placeholder="What is blocking, who must act, by when" /></Field>}
            <Field label="Note"><Textarea rows={3} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} placeholder="Progress note" /></Field>
            <div>
              <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">History</div>
              <ul className="space-y-2 text-[13px]">
                <li className="flex gap-2"><CircleDot className="size-3.5 mt-1 text-stone-400" /><span>Created from SOH implementation template v7 · <span className="text-muted">{fmtD(p.kickoff)}</span></span></li>
                <li className="flex gap-2"><CircleDot className="size-3.5 mt-1 text-stone-400" /><span>Assigned to {edit.owner} by {p.pm}</span></li>
                {edit.status !== 'not-started' && <li className="flex gap-2"><CircleDot className="size-3.5 mt-1 text-stone-400" /><span>Status → {STATUS_LABEL[edit.status]}</span></li>}
              </ul>
            </div>
          </div>
        )}
      </Drawer>
    </>
  )
}

// ------------------------------------------------------------------ timeline (Gantt)
function Timeline({ p }: { p: Project }) {
  const min = Math.min(...p.workstreams.map((w) => w.start)) - 3
  const max = Math.max(...p.workstreams.map((w) => w.end)) + 3
  const span = max - min
  const x = (d: number) => ((d - min) / span) * 100
  const weeks = Array.from({ length: Math.ceil(span / 7) + 1 }, (_, i) => min + i * 7).filter((d) => d <= max)
  const goDay = daysUntil(p.targetGoLive)
  return (
    <Card className="animate-fade-up overflow-hidden">
      <CardHeader title="Implementation timeline" subtitle="Workstream bars coloured by RAG; fill shows tasks done" icon={<GanttChart />} />
      <div className="overflow-x-auto scroll-thin pb-4">
        <div className="min-w-[880px] px-5">
          <div className="grid grid-cols-[220px_1fr] text-[11.5px] text-muted border-b border-line pb-2">
            <div>Workstream</div>
            <div className="relative h-4">{weeks.filter((_, i) => weeks.length <= 12 || i % 2 === 0).map((d) => <span key={d} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${x(d)}%` }}>{fmtD(new Date(Date.now() + d * 864e5).toISOString())}</span>)}</div>
          </div>
          <div className="relative">
          {p.workstreams.map((w) => {
            const ts = p.tasks.filter((t) => t.ws === w.id)
            const frac = ts.filter((t) => t.status === 'done').length / ts.length
            const rag = wsRag(p, w.id)
            return (
              <div key={w.id} className="grid grid-cols-[220px_1fr] items-center py-2 border-b border-line/60">
                <div className="flex items-center gap-2 text-[13px] pr-3 min-w-0"><RagDot rag={rag} /><span className="truncate">{w.name}</span></div>
                <div className="relative h-7">
                  {weeks.map((d) => <span key={d} className="absolute inset-y-0 w-px bg-stone-100" style={{ left: `${x(d)}%` }} />)}
                  <div className={cn('absolute top-1 h-5 rounded-md overflow-hidden ring-1 ring-inset', rag === 'red' ? 'bg-rose-100 ring-rose-200' : rag === 'amber' ? 'bg-amber-100 ring-amber-200' : 'bg-brand-50 ring-brand-200')} style={{ left: `${x(w.start)}%`, width: `${Math.max(1.5, x(w.end) - x(w.start))}%` }}>
                    <div className={cn('h-full', rag === 'red' ? 'bg-rose-400' : rag === 'amber' ? 'bg-amber-400' : 'bg-brand')} style={{ width: `${frac * 100}%` }} />
                  </div>
                  <span className="absolute top-1.5 text-[11px] tabular-nums text-ink/70 whitespace-nowrap pl-1.5" style={{ left: `${x(w.end)}%` }}>{Math.round(frac * 100)}%</span>
                </div>
              </div>
            )
          })}
            <span className="absolute top-0 bottom-0 w-px bg-rose-500 pointer-events-none" style={{ left: `calc(220px + (100% - 220px) * ${x(0) / 100})` }} />
            <span className="absolute top-0 bottom-0 w-px border-l border-dashed border-brand pointer-events-none" style={{ left: `calc(220px + (100% - 220px) * ${x(goDay) / 100})` }} />
          </div>
          <div className="grid grid-cols-[220px_1fr] mt-1">
            <div />
            <div className="relative h-6">
              <span className="absolute top-1 -translate-x-1/2 text-[11px] font-semibold text-rose-600 bg-surface px-1" style={{ left: `${x(0)}%` }}>Today</span>
              <span className="absolute top-1 -translate-x-1/2 text-[11px] font-semibold text-brand-700 bg-surface px-1 whitespace-nowrap" style={{ left: `${x(goDay)}%` }}>◆ Go-live {fmtD(p.targetGoLive)}</span>
            </div>
          </div>
        </div>
      </div>
    </Card>
  )
}

// ------------------------------------------------------------------ training
function Training({ p, onChange }: { p: Project; onChange: (p: Project) => void }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ role: 'Doctors', title: 'AI Scribe refresher & note sign-off', date: new Date(Date.now() + 4 * 864e5).toISOString().slice(0, 10), trainer: 'Bikash Rai', mode: 'Remote' as TrainingSession['mode'], invited: 12 })
  const [busy, setBusy] = useState(false)
  const done = p.training.filter((t) => t.status === 'completed')
  const add = async () => {
    setBusy(true); await new Promise((r) => setTimeout(r, 700)); setBusy(false)
    onChange({ ...p, training: [...p.training, { id: `tr${p.training.length + 1}`, ...f, date: new Date(f.date + 'T09:00:00').toISOString(), attended: 0, status: 'scheduled' }] })
    setOpen(false); toast.success(`Session scheduled — calendar invites sent to ${f.invited} ${f.role.toLowerCase()}`)
  }
  return (
    <Card className="animate-fade-up">
      <CardHeader title="Training by role" subtitle={`${done.reduce((a, t) => a + t.attended, 0)} of ${done.reduce((a, t) => a + t.invited, 0)} invited attended`} icon={<GraduationCap />}
        action={<Button size="sm" icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>Schedule session</Button>} />
      <Table head={['Session', 'Role', 'Date', 'Trainer', 'Attendance', 'Quiz score', '']}>
        {p.training.map((t) => (
          <tr key={t.id}>
            <Td><div className="font-medium text-[13.5px]">{t.title}</div><div className="text-[12px] text-muted">{t.mode}</div></Td>
            <Td className="whitespace-nowrap">{t.role}</Td>
            <Td className="whitespace-nowrap tabular-nums">{fmtD(t.date)}</Td>
            <Td className="whitespace-nowrap">{t.trainer}</Td>
            <Td>{t.status === 'completed' ? <div className="w-32"><div className="flex justify-between text-[12px] tabular-nums"><span>{t.attended}/{t.invited}</span><span className="text-muted">{Math.round((t.attended / t.invited) * 100)}%</span></div><Progress value={(t.attended / t.invited) * 100} className="h-1.5 mt-1" tone={t.attended / t.invited < 0.8 ? 'warning' : 'success'} /></div> : <StatusBadge status="scheduled" />}</Td>
            <Td className="tabular-nums">{t.score ? `${t.score}%` : '—'}</Td>
            <Td>{t.status === 'completed' ? <Button size="sm" variant="ghost" onClick={() => toast.success(`Recording and quiz link sent to ${t.invited - t.attended} absentees`)}>Send to absentees</Button> : <Button size="sm" variant="ghost" onClick={() => toast.info(`Reminder queued for ${t.invited} invitees, 24 h before`)}>Remind</Button>}</Td>
          </tr>
        ))}
      </Table>
      <Modal open={open} onClose={() => setOpen(false)} title="Schedule training session" footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button loading={busy} onClick={add}>Schedule & invite</Button></>}>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Title" className="sm:col-span-2"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label="Role"><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{['Doctors', 'Nurses & front desk', 'Finance & admin', 'Super users', 'Call-centre agents (SOH)'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
          <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Trainer"><Select value={f.trainer} onChange={(e) => setF({ ...f, trainer: e.target.value })}>{['Bikash Rai', 'Pooja Adhikari', 'Manish Karki', p.pm].filter((v, i, a) => a.indexOf(v) === i).map((r) => <option key={r}>{r}</option>)}</Select></Field>
          <Field label="Mode"><Select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as TrainingSession['mode'] })}><option>Remote</option><option>On-site</option></Select></Field>
          <Field label="Invitees"><Input type="number" min={1} value={f.invited} onChange={(e) => setF({ ...f, invited: Math.max(1, Number(e.target.value) || 1) })} /></Field>
        </div>
      </Modal>
    </Card>
  )
}

// ------------------------------------------------------------------ UAT
function Uat({ p, onChange }: { p: Project; onChange: (p: Project) => void }) {
  const toast = useToast()
  const c = (s: UatCase['status']) => p.uat.filter((u) => u.status === s).length
  const set = async (u: UatCase, status: UatCase['status']) => {
    onChange({ ...p, uat: p.uat.map((x) => (x.id === u.id ? { ...x, status, ...(status === 'pass' ? { defect: undefined, severity: undefined } : {}) } : x)) })
    await op.updateUat(p.hospitalId, u.id, status)
    toast.success(`${u.id} marked ${status}`)
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <MiniStat label="Passed" value={c('pass')} tone="success" /><MiniStat label="Failed" value={c('fail')} tone={c('fail') ? 'danger' : undefined} />
        <MiniStat label="Blocked" value={c('blocked')} tone={c('blocked') ? 'warning' : undefined} /><MiniStat label="Not run" value={c('not-run')} />
      </div>
      <Card className="animate-fade-up">
        <CardHeader title="UAT test cases" subtitle="Executed by hospital testers in the UAT tenant; defects tracked in SOH Jira (DEF-)" icon={<TestTube2 />} />
        <Table head={['Case', 'Area', 'Scenario', 'Tester', 'Result', 'Defect', '']}>
          {p.uat.map((u) => (
            <tr key={u.id}>
              <Td className="font-mono text-[12.5px] whitespace-nowrap">{u.id}</Td>
              <Td className="whitespace-nowrap">{u.area}</Td>
              <Td className="min-w-[260px] text-[13.5px]">{u.title}</Td>
              <Td className="whitespace-nowrap">{u.tester}</Td>
              <Td><Badge tone={u.status === 'pass' ? 'success' : u.status === 'fail' ? 'danger' : u.status === 'blocked' ? 'warning' : 'neutral'} dot>{u.status === 'not-run' ? 'Not run' : u.status[0].toUpperCase() + u.status.slice(1)}</Badge></Td>
              <Td className="min-w-[220px] text-[12.5px]">{u.defect ? <><span className={cn('font-medium', u.severity === 'critical' ? 'text-rose-700' : 'text-amber-700')}>{u.severity}</span> · {u.defect}</> : <span className="text-muted">—</span>}</Td>
              <Td><div className="flex gap-1">
                <Button size="sm" variant="ghost" disabled={u.status === 'pass'} onClick={() => set(u, 'pass')}>Pass</Button>
                <Button size="sm" variant="ghost" disabled={u.status === 'fail'} onClick={() => set(u, 'fail')}>Fail</Button>
              </div></Td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  )
}

// ------------------------------------------------------------------ risks
function Risks({ p, onChange }: { p: Project; onChange: (p: Project) => void }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [f, setF] = useState<Omit<RiskItem, 'id' | 'raised'>>({ type: 'risk', title: '', impact: 'moderate', likelihood: 'moderate', owner: p.pm, mitigation: '', status: 'open' })
  const add = async () => {
    if (f.title.trim().length < 6) { toast.error('Describe the risk or issue'); return }
    setBusy(true); const r = await op.addRisk(p.hospitalId, f); setBusy(false)
    onChange({ ...p, risks: [r, ...p.risks] }); setOpen(false); setF({ ...f, title: '', mitigation: '' })
    toast.success(`${r.id} logged and shared with ${p.sponsor.name}`)
  }
  const close = (r: RiskItem) => { onChange({ ...p, risks: p.risks.map((x) => (x.id === r.id ? { ...x, status: 'closed' } : x)) }); toast.success(`${r.id} closed`) }
  return (
    <Card className="animate-fade-up">
      <CardHeader title="Risks & issues log" subtitle="Reviewed weekly with the sponsor" icon={<ShieldAlert />} action={<Button size="sm" icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>Log item</Button>} />
      <Table head={['ID', 'Type', 'Description', 'Impact', 'Owner', 'Mitigation', 'Status', '']}>
        {p.risks.map((r) => (
          <tr key={r.id} className={cn(r.status === 'closed' && 'opacity-60')}>
            <Td className="font-mono text-[12.5px] whitespace-nowrap">{r.id}</Td>
            <Td><Badge tone={r.type === 'issue' ? 'danger' : 'warning'}>{r.type === 'issue' ? 'Issue' : 'Risk'}</Badge></Td>
            <Td className="min-w-[240px] text-[13.5px]">{r.title}<div className="text-[12px] text-muted">Raised {fmtD(r.raised)}</div></Td>
            <Td><StatusBadge status={r.impact} />{r.likelihood && <div className="text-[11.5px] text-muted mt-1">likelihood {r.likelihood}</div>}</Td>
            <Td className="whitespace-nowrap">{r.owner}</Td>
            <Td className="min-w-[240px] text-[12.5px] text-muted">{r.mitigation}</Td>
            <Td><Badge tone={r.status === 'open' ? 'danger' : r.status === 'mitigating' ? 'warning' : 'neutral'} dot>{r.status[0].toUpperCase() + r.status.slice(1)}</Badge></Td>
            <Td>{r.status !== 'closed' && <Button size="sm" variant="ghost" onClick={() => close(r)}>Close</Button>}</Td>
          </tr>
        ))}
      </Table>
      <Modal open={open} onClose={() => setOpen(false)} title="Log risk or issue" footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button loading={busy} onClick={add}>Log</Button></>}>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Type"><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as RiskItem['type'] })}><option value="risk">Risk (may happen)</option><option value="issue">Issue (happening now)</option></Select></Field>
          <Field label="Impact"><Select value={f.impact} onChange={(e) => setF({ ...f, impact: e.target.value as RiskItem['impact'] })}><option value="high">High</option><option value="moderate">Moderate</option><option value="low">Low</option></Select></Field>
          <Field label="Description" className="sm:col-span-2"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Pharmacy formulary not received from hospital" /></Field>
          <Field label="Owner"><Input value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} /></Field>
          <Field label="Status"><Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as RiskItem['status'] })}><option value="open">Open</option><option value="mitigating">Mitigating</option></Select></Field>
          <Field label="Mitigation / next step" className="sm:col-span-2"><Textarea rows={3} value={f.mitigation} onChange={(e) => setF({ ...f, mitigation: e.target.value })} /></Field>
        </div>
      </Modal>
    </Card>
  )
}

// ------------------------------------------------------------------ documents
function Docs({ p }: { p: Project }) {
  const toast = useToast()
  const [doc, setDoc] = useState<Doc | null>(null)
  const [uploading, setUploading] = useState(false)
  const outline = useMemo(() => ({
    Contract: ['1. Definitions', '2. Subscription & seats', '3. Fees, invoicing & taxes', '4. Service levels & credits', '5. Data protection (see DPA)', '6. Term, renewal & termination', '7. Liability', 'Schedule A — Order form', 'Schedule B — SLA'],
    DPA: ['1. Roles: hospital = controller, SOH = processor, Arclight = sub-processor', '2. Categories of data & patients', '3. Security measures (Annex II)', '4. Sub-processors (AWS ap-south-1 / me-central-1)', '5. Breach notification within 48 h', '6. Data subject requests', '7. Return & deletion at exit'],
    BAA: ['1. Permitted uses of PHI', '2. Safeguards', '3. Reporting of breaches', '4. Subcontractors'],
    'Interface spec': ['1. Message types: ADT^A04, ADT^A08, ORU^R01, SIU^S12', '2. Transport: MLLP over site-to-site VPN', '3. Patient identifiers: PID-3 MRN, PID-19 national ID', '4. Error handling & ACK codes', '5. Test scripts & sample messages'],
    Runbook: ['T-7: freeze configuration', 'T-1: final migration delta', 'T-0 06:00: switch on booking', 'T-0 08:00: call-centre DID routing', 'Rollback criteria & steps'],
    'Sign-off': ['Readiness checklist', 'Open items accepted by hospital', 'Signatures'],
    SOW: ['Scope', 'Deliverables', 'Milestones & setup fee schedule (40/40/20)', 'Responsibilities matrix (RACI)'],
    Training: ['Doctors', 'Nurses', 'Front desk', 'Finance', 'Super users'],
  }), [])
  return (
    <Card className="animate-fade-up">
      <CardHeader title="Project documents" subtitle="Contracts, DPA, specs, runbooks" icon={<FileText />}
        action={<Button size="sm" variant="secondary" loading={uploading} icon={<Upload className="size-4" />} onClick={async () => { setUploading(true); await new Promise((r) => setTimeout(r, 1100)); setUploading(false); toast.success('Uploaded “Weekly status report — week 7.pdf” to project documents') }}>Upload</Button>} />
      <div className="divide-y divide-line">
        {p.docs.map((d) => (
          <button key={d.id} onClick={() => setDoc(d)} className="w-full flex items-center gap-3 px-5 py-3.5 text-left hover:bg-stone-50/70 cursor-pointer">
            <span className={cn('size-10 rounded-xl grid place-items-center shrink-0', d.status === 'signed' ? 'bg-emerald-50 text-emerald-600' : 'bg-stone-100 text-stone-500')}>{d.status === 'signed' ? <FileSignature className="size-5" /> : <FileText className="size-5" />}</span>
            <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium truncate">{d.name}</div><div className="text-[12px] text-muted">{d.kind} · {d.version} · {d.pages} pages · {d.size}</div></div>
            <div className="hidden sm:block text-[12px] text-muted text-right shrink-0">{d.by}<div>{fmtDY(d.updated)}</div></div>
            <Badge tone={d.status === 'signed' || d.status === 'approved' ? 'success' : d.status === 'in-review' ? 'info' : 'neutral'} dot>{d.status === 'in-review' ? 'In review' : d.status[0].toUpperCase() + d.status.slice(1)}</Badge>
          </button>
        ))}
      </div>
      <Drawer open={!!doc} onClose={() => setDoc(null)} title={doc?.name ?? ''} subtitle={doc ? `${doc.kind} · ${doc.version}` : ''}
        footer={<><Button variant="secondary" icon={<ExternalLink className="size-4" />} onClick={() => toast.info('Secure share link (expires in 7 days) copied to clipboard')}>Share link</Button><Button icon={<Download className="size-4" />} onClick={() => toast.success(`${doc?.name}.pdf downloaded (watermarked with your name)`)}>Download</Button></>}>
        {doc && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-line bg-stone-50 p-5">
              <div className="text-[11px] uppercase tracking-wider text-muted">{H(p.hospitalId).name} × Second Option Health</div>
              <div className="font-display text-xl mt-1">{doc.name}</div>
              <ol className="mt-4 space-y-1.5 text-[13px] text-ink/80">{outline[doc.kind].map((l) => <li key={l}>{l}</li>)}</ol>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl border border-line p-3"><div className="text-[12px] text-muted">Last updated</div><div className="font-medium">{fmtDY(doc.updated)}</div></div>
              <div className="rounded-xl border border-line p-3"><div className="text-[12px] text-muted">By</div><div className="font-medium">{doc.by}</div></div>
            </div>
            {doc.status === 'signed' && (
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Signatures</div>
                <div className="space-y-2">{[[p.sponsor.name, p.sponsor.role], ['Rohan Shrestha', 'Head of Hospital Onboarding, SOH']].map(([n, r]) => (
                  <div key={n} className="flex items-center gap-3 rounded-xl border border-line p-3"><Avatar name={n} size={30} /><div className="flex-1"><div className="text-sm font-medium">{n}</div><div className="text-[12px] text-muted">{r}</div></div><Badge tone="success" dot>e-signed</Badge></div>
                ))}</div>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </Card>
  )
}

// ------------------------------------------------------------------ hypercare
function Hypercare({ p, onChange }: { p: Project; onChange: (p: Project) => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  if (p.stage < 7) return <Card><EmptyState icon={<LifeBuoy />} title="Hypercare starts at go-live" body={`For 30 days after go-live SOH runs daily stand-ups with ${H(p.hospitalId).short}, P1 response within 2 hours and a named engineer on call. Tickets raised by hospital staff appear here.`} /></Card>
  const day = Math.min(30, -daysUntil(p.liveAt ?? p.targetGoLive))
  const set = async (t: HyperTicket, status: HyperTicket['status']) => {
    setBusy(t.id); await op.updateTicket(p.hospitalId, t.id, status); setBusy(null)
    onChange({ ...p, tickets: p.tickets.map((x) => (x.id === t.id ? { ...x, status } : x)) })
    toast.success(`${t.id} ${status === 'resolved' ? 'resolved — reporter notified' : 'picked up'}`)
  }
  return (
    <div className="space-y-4">
      <Card className="p-5 animate-fade-up">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><div className="text-sm font-semibold">Hypercare day {day} of 30</div><div className="text-[12.5px] text-muted">Daily stand-up 09:15 NPT · exit review {fmtD(new Date(new Date(p.liveAt ?? p.targetGoLive).getTime() + 30 * 864e5).toISOString())} · handover to {`Bishal Thapa (CSM)`}</div></div><Users className="size-5 text-stone-400" /></div>
        <Progress value={(day / 30) * 100} className="mt-3" />
      </Card>
      <Card className="animate-fade-up">
        <CardHeader title="Hypercare tickets" subtitle="P1 2 h · P2 8 h · P3 24 h response" icon={<ClipboardList />} />
        <Table head={['Ticket', 'Priority', 'Area', 'Raised by', 'Opened', 'Status', '']}>
          {p.tickets.map((t) => (
            <tr key={t.id}>
              <Td><div className="font-mono text-[12px] text-muted">{t.id}</div><div className="text-[13.5px] font-medium min-w-[240px]">{t.title}</div></Td>
              <Td><Badge tone={t.priority === 'P1' ? 'danger' : t.priority === 'P2' ? 'warning' : 'neutral'}>{t.priority}</Badge></Td>
              <Td>{t.area}</Td>
              <Td className="whitespace-nowrap">{t.by}</Td>
              <Td className="whitespace-nowrap">{fmtD(t.opened)}</Td>
              <Td><StatusBadge status={t.status === 'resolved' ? 'completed' : t.status} /></Td>
              <Td>{t.status !== 'resolved' && <Button size="sm" variant="ghost" loading={busy === t.id} onClick={() => set(t, t.status === 'open' ? 'in-progress' : 'resolved')}>{t.status === 'open' ? 'Pick up' : 'Resolve'}</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <div className="flex items-center gap-2 text-[12.5px] text-muted"><CalendarDays className="size-4" />Hypercare exit requires zero open P1/P2 and a CSAT ≥ 4.0 from the hospital sponsor.</div>
    </div>
  )
}
