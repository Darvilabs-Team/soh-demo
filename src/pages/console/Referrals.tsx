import { useMemo, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight, Building2, CalendarCheck, Check, CheckCircle2, Clock, FileText, Handshake, KanbanSquare, List, MessageSquareText, Network, Paperclip,
  Plus, Route, Send, ShieldCheck, Timer, UserCheck, Users,
} from '../../components/icons'
import {
  Avatar, Badge, Button, Card, CardHeader, Checkbox, Drawer, EmptyState, Field, Input, Modal, PageHeader, Progress, Segmented, Select, Skeleton,
  SkeletonRows, Stat, StatusBadge, Table, Td, Textarea, Toggle,
} from '../../components/ui'
import { api } from '../../lib/api'
import { PATIENTS, type Referral } from '../../lib/data'
import { useCareScope } from '../../lib/careScope'
import { useAction, useAsync, useSession, useToast } from '../../lib/hooks'
import { ago, cn, fmtDate } from '../../lib/utils'
import { COORDINATORS, FACILITIES, JOURNEYS, REFERRAL_DOCS, SPECIALTIES, assignCoordinator, captureOutcome, messageReferralPatient, referralMetrics } from '../../lib/mock/care'

type Stage = Referral['stage']
const STAGES: { id: Stage; label: string; hint: string; dot: string }[] = [
  { id: 'requested', label: 'Requested', hint: 'Awaiting triage & records', dot: 'bg-amber-500' },
  { id: 'scheduled', label: 'Scheduled', hint: 'Appointment confirmed', dot: 'bg-sky-500' },
  { id: 'in-care', label: 'In care', hint: 'Seen by specialist', dot: 'bg-brand' },
  { id: 'completed', label: 'Completed', hint: 'Outcome received', dot: 'bg-emerald-500' },
]
const patientOf = (id: string) => PATIENTS.find((p) => p.id === id) ?? PATIENTS[0]
const isPartner = (f: string) => !FACILITIES.internal.includes(f)

export default function Referrals() {
  const { role } = useSession()
  const toast = useToast()
  const refs = useAsync(() => api.referrals(), [])
  const metrics = useAsync(() => referralMetrics(), [])
  const [view, setView] = useState<'board' | 'list'>('board')
  const [openId, setOpenId] = useState<string | null>(null)
  const [newOpen, setNewOpen] = useState(false)
  const [dragId, setDragId] = useState<string | null>(null)
  const [over, setOver] = useState<Stage | null>(null)
  const [focusOutcome, setFocusOutcome] = useState(false)

  // A doctor's board shows only referrals for patients under their care.
  const care = useCareScope()
  const list = (refs.data ?? []).filter((r) => care.canSee(r.patientId))
  const open = list.filter((r) => r.stage !== 'completed').length
  const current = list.find((r) => r.id === openId) ?? null

  const patch = (r: Referral) => refs.setData((d) => d?.map((x) => (x.id === r.id ? r : x)))

  const move = async (rid: string, stage: Stage) => {
    const r = list.find((x) => x.id === rid)
    if (!r || r.stage === stage) return
    refs.setData((d) => d?.map((x) => (x.id === rid ? { ...x, stage } : x)))
    try {
      const updated = await api.moveReferral(rid, stage)
      patch(updated)
      toast.success(`${patientOf(r.patientId).name.split(' ')[0]} → ${STAGES.find((s) => s.id === stage)!.label} · patient notified`)
      if (stage === 'completed') { setOpenId(rid); setFocusOutcome(true) }
    } catch {
      refs.reload()
    }
  }

  const onDrop = (e: DragEvent, stage: Stage) => {
    e.preventDefault()
    const rid = e.dataTransfer.getData('text/plain') || dragId
    setOver(null)
    setDragId(null)
    if (rid) move(rid, stage)
  }

  return (
    <div>
      <PageHeader
        eyebrow="Care concierge"
        title="Referrals & patient journeys"
        subtitle={role === 'concierge' ? 'Your coordination desk — keep every referral moving and every patient inside the Meridian network.' : 'Orchestrate specialist referrals across internal departments and the partner network.'}
        actions={
          <>
            <Segmented value={view} onChange={setView} options={[{ id: 'board', label: <><KanbanSquare className="size-3.5" /> Board</> }, { id: 'list', label: <><List className="size-3.5" /> List</> }]} />
            <Button icon={<Plus className="size-4" />} onClick={() => setNewOpen(true)}>New referral</Button>
          </>
        }
      />

      {/* metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6 animate-fade-up">
        {refs.loading || metrics.loading ? Array.from({ length: 4 }).map((_, i) => <Card key={i} className="p-5"><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-16 mt-3" /><Skeleton className="h-3 w-28 mt-3" /></Card>) : (
          <>
            <Stat label="Open referrals" value={open} icon={<Send />} hint={`${list.filter((r) => r.urgency === 'urgent' && r.stage !== 'completed').length} urgent · ${list.filter((r) => r.coordinator === 'Unassigned').length} unassigned`} />
            <Stat label="Avg time to appointment" value={`${metrics.data!.avgDaysToAppt} d`} icon={<Timer />} tone="success" delta={{ value: '0.8 d', up: false, good: true }} hint="vs last month" />
            <Stat label="Completion rate" value={`${Math.round(metrics.data!.completionRate * 100)}%`} icon={<CheckCircle2 />} tone="success" delta={{ value: '4 pts', up: true }} hint="outcome captured" />
            <Stat label="Leakage prevented" value={`${Math.round(metrics.data!.leakagePrevented * 100)}%`} icon={<ShieldCheck />} tone="ai" hint="kept in-network or partner" />
          </>
        )}
      </div>

      <JourneyStrip />

      {refs.loading ? <Card><SkeletonRows rows={6} /></Card> : view === 'board' ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 animate-fade-up">
          {STAGES.map((s) => {
            const col = list.filter((r) => r.stage === s.id)
            return (
              <div
                key={s.id}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(s.id) }}
                onDragLeave={() => setOver((o) => (o === s.id ? null : o))}
                onDrop={(e) => onDrop(e, s.id)}
                className={cn('rounded-2xl bg-stone-100/70 border border-line p-3 min-h-[280px] transition', over === s.id && 'border-brand bg-brand-50/60 ring-4 ring-brand/10')}
              >
                <div className="flex items-center justify-between px-1.5 pb-3">
                  <div className="flex items-center gap-2">
                    <span className={cn('size-2 rounded-full', s.dot)} />
                    <span className="text-[13.5px] font-semibold">{s.label}</span>
                    <span className="text-[12px] tabular-nums text-muted bg-surface rounded-md px-1.5 ring-1 ring-line">{col.length}</span>
                  </div>
                  <span className="text-[11.5px] text-muted hidden 2xl:block">{s.hint}</span>
                </div>
                <div className="space-y-2.5">
                  {col.map((r) => (
                    <RefCard key={r.id} r={r} dragging={dragId === r.id} onDragStart={(e) => { e.dataTransfer.setData('text/plain', r.id); e.dataTransfer.effectAllowed = 'move'; setDragId(r.id) }} onDragEnd={() => { setDragId(null); setOver(null) }} onClick={() => { setFocusOutcome(false); setOpenId(r.id) }} />
                  ))}
                  {col.length === 0 && <div className="rounded-xl border border-dashed border-stone-300 py-8 text-center text-[12.5px] text-muted">Drop a referral here</div>}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <Card className="animate-fade-up">
          <Table head={['Patient', 'Specialty', 'Facility', 'Urgency', 'Stage', 'Coordinator', 'Created', '']}>
            {list.map((r) => {
              const p = patientOf(r.patientId)
              const done = r.steps.filter((s) => s.done).length
              return (
                <tr key={r.id} onClick={() => { setFocusOutcome(false); setOpenId(r.id) }} className="hover:bg-stone-50/70 cursor-pointer">
                  <Td><div className="flex items-center gap-3 min-w-[190px]"><Avatar name={p.name} size={32} /><div><div className="font-medium">{p.name}</div><div className="text-[12px] text-muted">{r.reason}</div></div></div></Td>
                  <Td className="whitespace-nowrap">{r.specialty}<div className="text-[12px] text-muted">{r.to}</div></Td>
                  <Td className="whitespace-nowrap"><span className="inline-flex items-center gap-1.5">{isPartner(r.facility) ? <Handshake className="size-3.5 text-ai" /> : <Building2 className="size-3.5 text-brand" />}{r.facility}</span></Td>
                  <Td><StatusBadge status={r.urgency} /></Td>
                  <Td><div className="w-28"><StatusBadge status={r.stage} /><Progress value={(done / r.steps.length) * 100} className="h-1 mt-1.5" /></div></Td>
                  <Td className="whitespace-nowrap text-[13px]">{r.coordinator === 'Unassigned' ? <span className="text-amber-700">Unassigned</span> : r.coordinator}</Td>
                  <Td className="whitespace-nowrap text-[12.5px] text-muted">{ago(r.created)}</Td>
                  <Td><ArrowRight className="size-4 text-stone-400" /></Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      )}

      <ReferralDrawer r={current} focusOutcome={focusOutcome} onClose={() => setOpenId(null)} onPatch={patch} onMove={move} />
      <NewReferralModal open={newOpen} onClose={() => setNewOpen(false)} onCreated={(r) => refs.setData((d) => [r, ...(d ?? [])])} />
    </div>
  )
}

// ---------------------------------------------------------------- card
function RefCard({ r, dragging, onDragStart, onDragEnd, onClick }: { r: Referral; dragging: boolean; onDragStart: (e: DragEvent) => void; onDragEnd: () => void; onClick: () => void }) {
  const p = patientOf(r.patientId)
  const done = r.steps.filter((s) => s.done).length
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onClick}
      className={cn('group rounded-xl bg-surface border border-line shadow-card p-3.5 cursor-grab active:cursor-grabbing hover:border-stone-300 hover:-translate-y-px transition', dragging && 'opacity-40 rotate-1')}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <Avatar name={p.name} size={30} />
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold truncate">{p.name}</div>
            <div className="text-[12px] text-muted truncate">{r.specialty} · {r.to}</div>
          </div>
        </div>
        {r.urgency !== 'routine' && <StatusBadge status={r.urgency} />}
      </div>
      <p className="text-[12.5px] text-ink/70 mt-2.5 line-clamp-2">{r.reason}</p>
      <div className="mt-2.5 flex items-center gap-1.5 text-[12px] text-ink/70">
        {isPartner(r.facility) ? <Handshake className="size-3.5 text-ai shrink-0" /> : <Building2 className="size-3.5 text-brand shrink-0" />}
        <span className="truncate">{r.facility}</span>
        {isPartner(r.facility) && <Badge tone="ai" className="h-5 text-[10.5px] ml-auto">Partner</Badge>}
      </div>
      <Progress value={(done / r.steps.length) * 100} className="h-1 mt-3" />
      <div className="mt-2.5 flex items-center justify-between text-[11.5px] text-muted">
        <span className={cn('inline-flex items-center gap-1 truncate', r.coordinator === 'Unassigned' && 'text-amber-700 font-medium')}><UserCheck className="size-3" />{r.coordinator}</span>
        <span className="inline-flex items-center gap-1 tabular-nums shrink-0"><Clock className="size-3" />{ago(r.created)}</span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- journeys
function JourneyStrip() {
  const nav = useNavigate()
  return (
    <Card className="mb-6 animate-fade-up">
      <CardHeader icon={<Route />} title="Patient journeys" subtitle="End-to-end: symptom check → consult → Rx → lab → referral → follow-up" />
      <div className="flex gap-4 overflow-x-auto scroll-thin px-5 pb-5 snap-x">
        {JOURNEYS.map((j) => {
          const p = patientOf(j.patientId)
          const pct = Math.round(((j.current + 0.5) / j.steps.length) * 100)
          return (
            <button key={j.patientId} onClick={() => nav(`/app/patients/${j.patientId}`)} className="snap-start shrink-0 w-[300px] sm:w-[340px] text-left rounded-2xl border border-line p-4 hover:border-stone-300 hover:shadow-card transition cursor-pointer">
              <div className="flex items-center gap-3">
                <Avatar name={p.name} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-semibold truncate">{p.name}</div>
                  <div className="text-[12px] text-muted truncate">{j.title}</div>
                </div>
                <span className="text-[13px] font-semibold tabular-nums text-brand">{pct}%</span>
              </div>
              <div className="mt-4 flex items-center">
                {j.steps.map((s, i) => (
                  <div key={i} className="flex items-center flex-1 last:flex-none">
                    <span title={s.label} className={cn('size-5 rounded-full grid place-items-center shrink-0 text-[10px] font-semibold', i < j.current ? 'bg-brand text-white' : i === j.current ? 'bg-surface text-brand ring-2 ring-brand animate-pulse' : 'bg-stone-100 text-stone-400')}>
                      {i < j.current ? <Check className="size-3" /> : i + 1}
                    </span>
                    {i < j.steps.length - 1 && <span className={cn('h-0.5 flex-1 mx-0.5 rounded-full', i < j.current ? 'bg-brand' : 'bg-stone-200')} />}
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between text-[12px]">
                <span className="text-muted">Now: <b className="text-ink font-medium">{j.steps[j.current].label}</b></span>
                <span className="text-muted">Next: {j.steps[j.current + 1]?.label ?? '—'}</span>
              </div>
            </button>
          )
        })}
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------- drawer
function ReferralDrawer({ r, focusOutcome, onClose, onPatch, onMove }: { r: Referral | null; focusOutcome: boolean; onClose: () => void; onPatch: (r: Referral) => void; onMove: (id: string, s: Stage) => Promise<void> }) {
  const toast = useToast()
  const [coord, setCoord] = useState('')
  const [msg, setMsg] = useState('')
  const [channel, setChannel] = useState<'whatsapp' | 'sms' | 'app'>('whatsapp')
  const [outcome, setOutcome] = useState({ result: 'Treatment plan received', summary: '', followUp: true, attach: true })
  const [outcomeSaved, setOutcomeSaved] = useState<string[]>([])
  const [assign, assigning] = useAction(assignCoordinator, { success: (x) => `Assigned to ${x.name}` })
  const [send, sending] = useAction(messageReferralPatient, { success: (x) => `Message sent via ${x.channel === 'whatsapp' ? 'WhatsApp' : x.channel === 'sms' ? 'SMS' : 'in-app'}` })
  const [saveOutcome, savingOutcome] = useAction(captureOutcome, { success: 'Outcome captured · referring provider notified' })
  const [lastId, setLastId] = useState<string | null>(null)
  if (r && r.id !== lastId) { setLastId(r.id); setCoord(r.coordinator === 'Unassigned' ? COORDINATORS[0] : r.coordinator); setMsg('') }
  if (!r) return null
  const p = patientOf(r.patientId)
  const docs = REFERRAL_DOCS[r.id] ?? REFERRAL_DOCS.default
  const showOutcome = r.stage === 'in-care' || r.stage === 'completed'
  const captured = outcomeSaved.includes(r.id) || (r.stage === 'completed' && !focusOutcome)
  const timeline = [
    ...r.steps.filter((s) => s.done && s.at).map((s) => ({ at: s.at!, text: s.label, who: s.label.includes('created') ? 'Dr. Ananya Sharma' : r.coordinator })),
    { at: r.created, text: `Referral reason: ${r.reason}`, who: 'Referring provider' },
  ].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <Drawer
      open={!!r}
      onClose={onClose}
      width={600}
      title={<span className="flex items-center gap-2">{p.name} <StatusBadge status={r.stage} /></span>}
      subtitle={`${r.specialty} · ${r.to} · ${r.facility}`}
      footer={
        <>
          <Select value={r.stage} onChange={(e) => onMove(r.id, e.target.value as Stage)} className="w-40 mr-auto">
            {STAGES.map((s) => <option key={s.id} value={s.id}>Move to: {s.label}</option>)}
          </Select>
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </>
      }
    >
      <div className="space-y-7">
        <div className="flex flex-wrap gap-2">
          <StatusBadge status={r.urgency} />
          <Badge tone={isPartner(r.facility) ? 'ai' : 'brand'}>{isPartner(r.facility) ? 'Partner network' : 'Internal'}</Badge>
          <Badge tone="neutral">{p.mrn}</Badge>
          {p.nhid && <Badge tone="info"><Network className="size-3" /> NHID {p.nhid}</Badge>}
        </div>

        <section>
          <h4 className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-3">Journey</h4>
          <ol className="space-y-0">
            {r.steps.map((s, i) => {
              const curr = !s.done && (i === 0 || r.steps[i - 1].done)
              return (
                <li key={i} className="relative pl-9 pb-4 last:pb-0">
                  {i < r.steps.length - 1 && <span className={cn('absolute left-[11px] top-6 bottom-0 w-0.5', s.done ? 'bg-brand' : 'bg-stone-200')} />}
                  <span className={cn('absolute left-0 top-0 size-6 rounded-full grid place-items-center', s.done ? 'bg-brand text-white' : curr ? 'bg-surface ring-2 ring-brand text-brand' : 'bg-stone-100 text-stone-400')}>
                    {s.done ? <Check className="size-3.5" /> : <span className="text-[11px] font-semibold">{i + 1}</span>}
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn('text-[13.5px]', s.done ? 'font-medium' : curr ? 'font-medium text-brand-700' : 'text-muted')}>{s.label}</span>
                    <span className="text-[12px] text-muted tabular-nums">{s.at ? fmtDate(s.at, { day: 'numeric', month: 'short' }) : curr ? 'In progress' : 'Pending'}</span>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>

        {showOutcome && (
          <section className={cn('rounded-2xl border p-4', focusOutcome && !captured ? 'border-brand ring-4 ring-brand/10' : 'border-line')}>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h4 className="text-[14px] font-semibold flex items-center gap-2"><CheckCircle2 className="size-4 text-emerald-600" /> Outcome capture</h4>
              {captured && <Badge tone="success" dot>Captured</Badge>}
            </div>
            {captured ? (
              <p className="text-[13px] text-ink/75">Outcome recorded and shared back to the referring provider. Follow-up task {outcome.followUp ? 'created' : 'not required'}.</p>
            ) : (
              <div className="space-y-3">
                <Field label="Outcome">
                  <Select value={outcome.result} onChange={(e) => setOutcome((o) => ({ ...o, result: e.target.value }))}>
                    {['Treatment plan received', 'Procedure performed', 'Diagnosis confirmed', 'Returned to referrer — no intervention', 'Patient declined', 'Admitted'].map((o) => <option key={o}>{o}</option>)}
                  </Select>
                </Field>
                <Field label="Specialist summary"><Textarea value={outcome.summary} onChange={(e) => setOutcome((o) => ({ ...o, summary: e.target.value }))} placeholder="Key findings, recommendations and medication changes" /></Field>
                <div className="flex flex-col gap-2">
                  <Checkbox checked={outcome.followUp} onChange={(v) => setOutcome((o) => ({ ...o, followUp: v }))} label="Book follow-up with referring provider" />
                  <Checkbox checked={outcome.attach} onChange={(v) => setOutcome((o) => ({ ...o, attach: v }))} label="Attach specialist report to patient record" />
                </div>
                <div className="flex justify-end">
                  <Button size="sm" loading={savingOutcome} onClick={async () => {
                    await saveOutcome(r.id, outcome)
                    setOutcomeSaved((x) => [...x, r.id])
                    if (r.stage !== 'completed') await onMove(r.id, 'completed')
                  }}>Save outcome{r.stage !== 'completed' ? ' & complete' : ''}</Button>
                </div>
              </div>
            )}
          </section>
        )}

        <section>
          <h4 className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-3">Documents shared via Health ID</h4>
          <ul className="rounded-2xl border border-line divide-y divide-line">
            {docs.map((d) => (
              <li key={d.name} className="flex items-center gap-3 px-4 py-3">
                <span className="size-8 rounded-lg bg-brand-50 text-brand grid place-items-center"><FileText className="size-4" /></span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-medium truncate">{d.name}</div>
                  <div className="text-[12px] text-muted">{d.type} · {d.size}</div>
                </div>
                <Badge tone="success"><ShieldCheck className="size-3" /> Consented</Badge>
              </li>
            ))}
          </ul>
        </section>

        <section className="grid sm:grid-cols-[1fr_auto] gap-2 items-end">
          <Field label="Coordinator">
            <Select value={coord} onChange={(e) => setCoord(e.target.value)}>
              {COORDINATORS.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
          <Button variant="secondary" loading={assigning} icon={<Users className="size-4" />} onClick={async () => { await assign(r.id, coord); onPatch({ ...r, coordinator: coord }) }}>Assign</Button>
        </section>

        <section>
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-[12px] font-semibold uppercase tracking-wide text-muted">Message patient</h4>
            <Segmented value={channel} onChange={setChannel} options={[{ id: 'whatsapp', label: 'WhatsApp' }, { id: 'sms', label: 'SMS' }, { id: 'app', label: 'In-app' }]} />
          </div>
          <Textarea value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={`Namaste ${p.name.split(' ')[0]} ji, your ${r.specialty.toLowerCase()} appointment…`} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {['Appointment confirmed — details attached', 'Please bring your previous reports', 'Your records have been shared securely'].map((t) => (
              <button key={t} onClick={() => setMsg(t)} className="h-7 px-2.5 rounded-lg border border-line text-[12px] text-ink/70 hover:bg-brand-50 hover:border-brand-200 cursor-pointer">{t}</button>
            ))}
          </div>
          <div className="mt-3 flex justify-end">
            <Button size="sm" loading={sending} disabled={!msg.trim()} icon={<MessageSquareText className="size-3.5" />} onClick={async () => { await send(r.id, msg, channel); setMsg(''); toast.info('Delivery receipts will appear in the support inbox') }}>Send</Button>
          </div>
        </section>

        <section>
          <h4 className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-3">Activity</h4>
          <ul className="space-y-3">
            {timeline.map((t, i) => (
              <li key={i} className="flex gap-3 text-[13px]">
                <span className="mt-1.5 size-1.5 rounded-full bg-stone-400 shrink-0" />
                <div className="min-w-0"><div className="text-ink/85">{t.text}</div><div className="text-[12px] text-muted">{t.who} · {fmtDate(t.at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</div></div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Drawer>
  )
}

// ---------------------------------------------------------------- new referral
function NewReferralModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (r: Referral) => void }) {
  const care = useCareScope()
  const [f, setF] = useState({ patientId: 'u1', specialty: 'Cardiology', network: 'internal' as 'internal' | 'partner', facility: FACILITIES.internal[0], to: '', urgency: 'routine' as Referral['urgency'], reason: '' })
  const [records, setRecords] = useState<string[]>(['Clinical summary', 'Latest labs'])
  const [share, setShare] = useState(true)
  const [run, pending] = useAction((x: Partial<Referral>) => api.createReferral(x), { success: (r) => `Referral created for ${patientOf(r.patientId).name}${share ? ' · records shared via Health ID' : ''}` })
  const p = patientOf(f.patientId)
  const facilities = FACILITIES[f.network]
  const recordOpts = useMemo(() => ['Clinical summary', 'Latest labs', 'Imaging reports', 'Medication list', 'Discharge summary', 'ECG / Echo'], [])
  const valid = f.reason.trim().length > 3

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="New referral"
      subtitle="Route to an internal department or the partner network. The patient is notified automatically."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button loading={pending} disabled={!valid} icon={<Send className="size-4" />} onClick={async () => {
            const r = await run({ patientId: f.patientId, specialty: f.specialty, facility: f.facility, to: f.to || `${f.specialty} OPD`, urgency: f.urgency, reason: f.reason })
            if (share) r.steps[1] = { ...r.steps[1], done: true, at: new Date().toISOString(), label: 'Records shared via NHID' }
            onCreated(r)
            setF((x) => ({ ...x, reason: '', to: '' }))
            onClose()
          }}>Create referral</Button>
        </>
      }
    >
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Patient">
          <Select value={f.patientId} onChange={(e) => setF({ ...f, patientId: e.target.value })}>
            {PATIENTS.filter((x) => care.canSee(x.id)).map((x) => <option key={x.id} value={x.id}>{x.name} · {x.mrn}</option>)}
          </Select>
        </Field>
        <Field label="Specialty">
          <Select value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })}>
            {SPECIALTIES.map((s) => <option key={s}>{s}</option>)}
          </Select>
        </Field>
      </div>
      <div className="mt-4">
        <div className="text-[13px] font-medium text-ink/80 mb-1.5">Network</div>
        <div className="grid grid-cols-2 gap-2">
          {(['internal', 'partner'] as const).map((n) => (
            <button key={n} onClick={() => setF({ ...f, network: n, facility: FACILITIES[n][0] })} className={cn('rounded-xl border p-3 text-left transition cursor-pointer', f.network === n ? 'border-brand bg-brand-50 ring-4 ring-brand/10' : 'border-line hover:border-stone-300')}>
              <span className="flex items-center gap-2 text-[13.5px] font-medium">{n === 'internal' ? <Building2 className="size-4 text-brand" /> : <Handshake className="size-4 text-ai" />}{n === 'internal' ? 'Meridian internal' : 'Partner network'}</span>
              <span className="block text-[12px] text-muted mt-0.5">{n === 'internal' ? '3 campuses · zero leakage' : '5 accredited partners · SLA tracked'}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="grid sm:grid-cols-2 gap-4 mt-4">
        <Field label="Facility">
          <Select value={f.facility} onChange={(e) => setF({ ...f, facility: e.target.value })}>
            {facilities.map((x) => <option key={x}>{x}</option>)}
          </Select>
        </Field>
        <Field label="Specialist / unit" hint="Optional — leave blank to let the facility allocate"><Input value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} placeholder={`${f.specialty} OPD`} /></Field>
      </div>
      <div className="mt-4">
        <div className="text-[13px] font-medium text-ink/80 mb-1.5">Urgency</div>
        <Segmented value={f.urgency} onChange={(v) => setF({ ...f, urgency: v })} options={[{ id: 'routine', label: 'Routine · 7d' }, { id: 'priority', label: 'Priority · 72h' }, { id: 'urgent', label: 'Urgent · 24h' }]} />
      </div>
      <Field label="Reason for referral" className="mt-4"><Textarea value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Clinical question, relevant history and what you need from the specialist" /></Field>
      <div className="mt-4">
        <div className="text-[13px] font-medium text-ink/80 mb-2 flex items-center gap-1.5"><Paperclip className="size-3.5" /> Attach records</div>
        <div className="grid sm:grid-cols-3 gap-2">
          {recordOpts.map((x) => <Checkbox key={x} label={x} checked={records.includes(x)} onChange={(v) => setRecords((r) => (v ? [...r, x] : r.filter((y) => y !== x)))} />)}
        </div>
      </div>
      <div className="mt-5 rounded-2xl border border-line p-4">
        <Toggle checked={share} onChange={setShare} label={<span className="inline-flex items-center gap-1.5"><Network className="size-4 text-brand" /> Share via National Health ID</span>} description={p.nhid ? `Consent request sent to ${p.name.split(' ')[0]} on ${p.nhid} · ${records.length} records` : `${p.name.split(' ')[0]} has no linked Health ID — records will be shared by secure link instead`} />
      </div>
      <div className="mt-3 flex items-center gap-2 text-[12.5px] text-muted"><CalendarCheck className="size-3.5" /> Concierge will confirm the appointment and update the patient within the urgency SLA.</div>
    </Modal>
  )
}

