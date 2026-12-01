// Structured clinical lists (SRS 3.23), medication reconciliation, care plans
// (3.30), consent status (3.25) and break-the-glass access (3.31) for the
// patient chart. Kept apart from PatientChart.tsx so the chart file stays readable.

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  AlertTriangle, BellRing, Check, CheckCircle2, ClipboardList, FileText, FlaskConical, History, Lock, LockKeyhole, Pause, Pill, Play, Plus, Search,
  ShieldAlert, ShieldCheck, Sparkles, Syringe, Target, Thermometer, Timer, X, MoreHorizontal, Activity, Languages,
} from '../../../components/icons'
import { AIBadge, Badge, Button, Card, CardHeader, Confidence, Field, HumanReviewNote, Input, Modal, Progress, Segmented, Select, Textarea, Toggle } from '../../../components/ui'
import { MenuCatcher, MenuPanel } from '../../../components/motion'
import { useSession, useToast, ROLE_USER } from '../../../lib/hooks'
import type { Patient } from '../../../lib/data'
import { cn, fmtDate, fmtTime, ago } from '../../../lib/utils'
import {
  addAllergy, addImmunization, addProblem, addTask, completeReconciliation, nudgeTask, reconciliationSources, recordVitals, removeAllergy, setPlanStatus,
  setProblemStatus, stopMedication, toggleTask, useCarePlan, useClinicalLists, type Allergy, type CareTask, type Problem, type RecItem, type TaskKind,
} from '../../../lib/mock/clinicalLists'
import { BG_REASONS, PURPOSES, RESTRICTED, breakGlass, endBreakGlass, expireBreakGlass, setConsent, useBreakGlass, useConsents } from '../../../lib/mock/access'
import { isOffline } from '../../../lib/mock/offline'

const d = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'short', year: 'numeric' })
const offlineNote = (toast: ReturnType<typeof useToast>, online: string) => (isOffline() ? toast.info('Saved on this device · will sync when you reconnect') : toast.success(online))

// =============================================================================
// Clinical lists
// =============================================================================
export function ClinicalLists({ p }: { p: Patient }) {
  const l = useClinicalLists(p.id)
  const [modal, setModal] = useState<null | 'problem' | 'allergy' | 'imm' | 'vitals' | 'rec'>(null)
  return (
    <div className="space-y-5">
      <div className="grid xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 space-y-5 min-w-0">
          <Problems p={p} list={l.problems} onAdd={() => setModal('problem')} />
          <Medications p={p} meds={l.meds} reconciledAt={l.reconciledAt} reconciledBy={l.reconciledBy} onReconcile={() => setModal('rec')} />
        </div>
        <div className="space-y-5">
          <Allergies p={p} list={l.allergies} onAdd={() => setModal('allergy')} />
          <Immunizations list={l.immunizations} onAdd={() => setModal('imm')} />
        </div>
      </div>
      <Vitals rows={l.vitals} onRecord={() => setModal('vitals')} />
      <AddProblemModal open={modal === 'problem'} onClose={() => setModal(null)} p={p} />
      <AddAllergyModal open={modal === 'allergy'} onClose={() => setModal(null)} p={p} />
      <AddImmunizationModal open={modal === 'imm'} onClose={() => setModal(null)} p={p} />
      <VitalsModal open={modal === 'vitals'} onClose={() => setModal(null)} p={p} last={l.vitals[l.vitals.length - 1]} />
      <ReconcileModal open={modal === 'rec'} onClose={() => setModal(null)} p={p} />
    </div>
  )
}

const LINK_ICON: Record<string, ReactNode> = { note: <FileText />, rx: <Pill />, lab: <FlaskConical />, ai: <Sparkles /> }
function LinkChip({ kind, label }: { kind: string; label: string }) {
  return <span className={cn('inline-flex items-center gap-1 h-5 px-1.5 rounded-md text-[11px] [&>svg]:size-3 border', kind === 'ai' ? 'border-ai/25 text-ai bg-ai/5' : 'border-line text-muted')}>{LINK_ICON[kind]}{label}</span>
}

function RowMenu({ items }: { items: { label: string; onClick: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="p-1 rounded-md text-muted hover:text-ink hover:bg-stone-100 cursor-pointer" aria-label="More actions"><MoreHorizontal className="size-4" /></button>
      <MenuCatcher open={open} onClose={() => setOpen(false)} />
      <MenuPanel open={open} className="absolute right-0 top-8 z-30 w-52 bg-surface rounded-xl shadow-pop border border-line py-1">
        {items.map((i) => <button key={i.label} onClick={() => { setOpen(false); i.onClick() }} className={cn('w-full text-left px-3 py-2 text-[13px] hover:bg-stone-50 cursor-pointer', i.danger && 'text-rose-600')}>{i.label}</button>)}
      </MenuPanel>
    </div>
  )
}

function Problems({ p, list, onAdd }: { p: Patient; list: Problem[]; onAdd: () => void }) {
  const toast = useToast()
  const [show, setShow] = useState<'current' | 'resolved'>('current')
  const rows = list.filter((x) => (show === 'current' ? x.status !== 'resolved' : x.status === 'resolved'))
  return (
    <Card>
      <CardHeader title="Problem list" icon={<ClipboardList />} subtitle="Coded with ICD-10 · linked to the notes, prescriptions and results behind each problem"
        action={<div className="flex items-center gap-2"><Segmented value={show} onChange={setShow} options={[{ id: 'current', label: 'Current' }, { id: 'resolved', label: 'Resolved' }]} /><Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={onAdd}>Add</Button></div>} />
      <ul className="px-5 pb-4 divide-y divide-line">
        {rows.map((x) => (
          <li key={x.id} className="py-3 flex items-start gap-3">
            <span className={cn('mt-1.5 size-2 rounded-full shrink-0', x.status === 'active' ? 'bg-amber-500' : x.status === 'chronic' ? 'bg-brand' : 'bg-stone-300')} />
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-[13.5px] font-medium">{x.name}</span>
                <span className="text-[11.5px] font-mono text-muted">{x.icd}</span>
              </div>
              <div className="text-[12px] text-muted mt-0.5">{x.status === 'resolved' ? `Resolved ${d(x.resolved!)}` : `${x.status === 'chronic' ? 'Chronic' : 'Active'} · since ${d(x.onset)}`}</div>
              {x.links.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1">{x.links.map((k) => <LinkChip key={k.label} {...k} />)}</div>}
            </div>
            <RowMenu items={x.status === 'resolved'
              ? [{ label: 'Reactivate', onClick: () => setProblemStatus(p.id, x.id, 'active').then(() => offlineNote(toast, 'Problem reactivated')) }]
              : [
                { label: x.status === 'chronic' ? 'Mark as active' : 'Mark as chronic', onClick: () => setProblemStatus(p.id, x.id, x.status === 'chronic' ? 'active' : 'chronic').then(() => offlineNote(toast, 'Problem updated')) },
                { label: 'Mark resolved', onClick: () => setProblemStatus(p.id, x.id, 'resolved').then(() => offlineNote(toast, `${x.name} marked resolved`)) },
              ]} />
          </li>
        ))}
        {!rows.length && <li className="py-6 text-center text-[13px] text-muted">{show === 'current' ? 'No current problems recorded.' : 'No resolved problems.'}</li>}
      </ul>
    </Card>
  )
}

function Medications({ p, meds, reconciledAt, reconciledBy, onReconcile }: { p: Patient; meds: ReturnType<typeof useClinicalLists>['meds']; reconciledAt?: string; reconciledBy?: string; onReconcile: () => void }) {
  const toast = useToast()
  const [show, setShow] = useState<'active' | 'history'>('active')
  const [stop, setStop] = useState<string | null>(null)
  const [reason, setReason] = useState('Course completed')
  const [busy, setBusy] = useState(false)
  const rows = meds.filter((m) => (show === 'active' ? m.status === 'active' : m.status !== 'active'))
  const target = meds.find((m) => m.id === stop)
  return (
    <Card>
      <CardHeader title="Medications" icon={<Pill />} subtitle={reconciledAt ? <span className="inline-flex items-center gap-1"><CheckCircle2 className="size-3.5 text-emerald-600" /> Reconciled {ago(reconciledAt)} by {reconciledBy}</span> : 'Not reconciled this visit'}
        action={<div className="flex items-center gap-2"><Segmented value={show} onChange={setShow} options={[{ id: 'active', label: 'Active' }, { id: 'history', label: 'History' }]} /><Button size="sm" variant="secondary" icon={<Sparkles className="size-4" />} onClick={onReconcile}>Reconcile</Button></div>} />
      <ul className="px-5 pb-4 divide-y divide-line">
        {rows.map((m) => (
          <li key={m.id} className="py-3 flex items-start gap-3">
            <span className={cn('mt-0.5 size-7 rounded-lg grid place-items-center shrink-0 [&>svg]:size-3.5', m.status === 'active' ? 'bg-brand-50 text-brand' : 'bg-stone-100 text-muted')}><Pill /></span>
            <div className="flex-1 min-w-0">
              <div className={cn('text-[13.5px] font-medium', m.status !== 'active' && 'text-muted')}>{m.drug}</div>
              <div className="text-[12px] text-muted">{m.dose} · {m.freq} · {m.route} · {m.prescriber}</div>
              <div className="text-[12px] text-muted">{m.status === 'active' ? `Started ${d(m.start)}` : `${d(m.start)} – ${m.end ? d(m.end) : '—'}${m.reason ? ` · ${m.reason}` : ''}`}</div>
            </div>
            {m.status === 'active' && <RowMenu items={[{ label: 'Discontinue…', danger: true, onClick: () => { setStop(m.id); setReason('Course completed') } }]} />}
          </li>
        ))}
        {!rows.length && <li className="py-6 text-center text-[13px] text-muted">{show === 'active' ? 'No active medications.' : 'No previous medications.'}</li>}
      </ul>
      <Modal open={!!target} onClose={() => setStop(null)} size="sm" title="Discontinue medication" subtitle={target?.drug}
        footer={<><Button variant="ghost" onClick={() => setStop(null)}>Cancel</Button><Button variant="danger" loading={busy} onClick={async () => { setBusy(true); await stopMedication(p.id, target!.id, reason); setBusy(false); setStop(null); offlineNote(toast, `${target!.drug} discontinued · patient app updated`) }}>Discontinue</Button></>}>
        <Field label="Reason"><Select value={reason} onChange={(e) => setReason(e.target.value)}>{['Course completed', 'Adverse effect', 'Not effective', 'Patient preference', 'Replaced by another medicine', 'Entered in error'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
        <p className="text-[12.5px] text-muted mt-3">The medicine moves to history with today's end date. It stays visible to the care team and in the patient's record.</p>
      </Modal>
    </Card>
  )
}

function Allergies({ p, list, onAdd }: { p: Patient; list: Allergy[]; onAdd: () => void }) {
  const toast = useToast()
  return (
    <Card>
      <CardHeader title="Allergies" icon={<ShieldAlert />} subtitle={list.length ? `${list.length} recorded` : 'No known drug allergies'} action={<Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={onAdd}>Add</Button>} />
      <ul className="px-5 pb-4 space-y-2">
        {list.map((a) => (
          <li key={a.id} className={cn('rounded-xl border p-3', a.severity === 'severe' ? 'border-rose-200 bg-rose-50/50' : 'border-line')}>
            <div className="flex items-center gap-2">
              <span className="text-[13.5px] font-semibold flex-1">{a.allergen}</span>
              <Badge tone={a.severity === 'severe' ? 'danger' : a.severity === 'moderate' ? 'warning' : 'neutral'}>{a.severity}</Badge>
              <RowMenu items={[{ label: 'Entered in error', danger: true, onClick: () => removeAllergy(p.id, a.id).then(() => offlineNote(toast, 'Allergy removed · reason recorded in audit trail')) }]} />
            </div>
            <div className="text-[12.5px] text-ink/80 mt-0.5">{a.reaction}</div>
            <div className="text-[11.5px] text-muted mt-1"><span className="capitalize">{a.type}</span> · {a.source} · {d(a.recorded)}</div>
          </li>
        ))}
        {!list.length && <li className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-[13px] text-emerald-800">NKDA · confirmed with patient</li>}
      </ul>
    </Card>
  )
}

function Immunizations({ list, onAdd }: { list: ReturnType<typeof useClinicalLists>['immunizations']; onAdd: () => void }) {
  const overdue = list.filter((i) => i.nextDue && new Date(i.nextDue).getTime() < Date.now())
  return (
    <Card>
      <CardHeader title="Immunisations" icon={<Syringe />} subtitle={overdue.length ? <span className="text-amber-700">{overdue.length} due now</span> : 'Up to date'} action={<Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={onAdd}>Record</Button>} />
      <ul className="px-5 pb-4 divide-y divide-line">
        {list.map((i) => {
          const due = i.nextDue && new Date(i.nextDue).getTime() < Date.now()
          return (
            <li key={i.id} className="py-2.5">
              <div className="flex items-center gap-2"><span className="text-[13px] font-medium flex-1">{i.vaccine}</span>{due && <Badge tone="warning">Due</Badge>}</div>
              <div className="text-[12px] text-muted">{d(i.date)} · {i.dose}{i.lot && ` · Lot ${i.lot}`}</div>
              {i.nextDue && !due && <div className="text-[11.5px] text-muted">Next due {d(i.nextDue)}</div>}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

type VKey = 'bp' | 'pulse' | 'weight' | 'spo2' | 'temp'
const VMETA: Record<VKey, { label: string; unit: string }> = { bp: { label: 'Blood pressure', unit: 'mmHg' }, pulse: { label: 'Pulse', unit: 'bpm' }, weight: { label: 'Weight', unit: 'kg' }, spo2: { label: 'SpO₂', unit: '%' }, temp: { label: 'Temperature', unit: '°C' } }
function Vitals({ rows, onRecord }: { rows: ReturnType<typeof useClinicalLists>['vitals']; onRecord: () => void }) {
  const [k, setK] = useState<VKey>('bp')
  const data = rows.map((r) => ({ date: fmtDate(r.at, { day: 'numeric', month: 'short' }), sys: r.bpSys, dia: r.bpDia, pulse: r.pulse, weight: r.weight, spo2: r.spo2, temp: r.temp }))
  const last = rows[rows.length - 1]
  const bmi = last ? Math.round((last.weight / (last.height / 100) ** 2) * 10) / 10 : 0
  return (
    <Card>
      <CardHeader title="Vital signs" icon={<Activity />} subtitle="Clinic measurements over time · home readings are under Monitoring"
        action={<Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={onRecord}>Record vitals</Button>} />
      <div className="px-5 pb-5 grid lg:grid-cols-[1fr_300px] gap-5">
        <div className="min-w-0">
          <div className="overflow-x-auto mb-3"><Segmented value={k} onChange={setK} options={(Object.keys(VMETA) as VKey[]).map((x) => ({ id: x, label: VMETA[x].label }))} className="whitespace-nowrap" /></div>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} domain={['dataMin - 4', 'dataMax + 4']} />
                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12 }} />
                {k === 'bp' ? <>
                  <Line type="monotone" dataKey="sys" name="Systolic" stroke="var(--brand)" strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
                  <Line type="monotone" dataKey="dia" name="Diastolic" stroke="var(--brand)" strokeOpacity={0.45} strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
                </> : <Line type="monotone" dataKey={k} name={VMETA[k].label} stroke="var(--brand)" strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        {last && (
          <div className="rounded-xl border border-line divide-y divide-line self-start">
            <div className="px-4 py-2.5 text-[12px] text-muted">Latest · {d(last.at)} {fmtTime(last.at)}</div>
            {[
              ['Blood pressure', `${last.bpSys}/${last.bpDia}`, 'mmHg', last.bpSys >= 135],
              ['Pulse', last.pulse, 'bpm', last.pulse > 90],
              ['Temperature', last.temp, '°C', last.temp >= 37.8],
              ['SpO₂', last.spo2, '%', last.spo2 < 94],
              ['Weight', last.weight, 'kg', false],
              ['Height · BMI', `${last.height} cm`, `BMI ${bmi}`, false],
            ].map(([l, v, u, flag]) => (
              <div key={l as string} className="flex items-center justify-between px-4 py-2 text-[13px]">
                <span className="text-muted">{l}</span>
                <span className={cn('tabular-nums font-medium', flag === true && 'text-rose-600')}>{v} <span className="text-muted font-normal text-[12px]">{u}</span></span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  )
}

// ---- Modals ---------------------------------------------------------------
const PROBLEM_CODES: [string, string][] = [
  ['Essential hypertension', 'I10'], ['Type 2 diabetes mellitus without complications', 'E11.9'], ['Hyperlipidaemia, unspecified', 'E78.5'], ['Chronic kidney disease, stage 3a', 'N18.31'],
  ['Atrial fibrillation, unspecified', 'I48.91'], ['Gastro-oesophageal reflux disease', 'K21.9'], ['Primary osteoarthritis, right knee', 'M17.11'], ['Major depressive disorder, single episode', 'F32.9'],
  ['Asthma, unspecified', 'J45.909'], ['Hypothyroidism, unspecified', 'E03.9'], ['Iron-deficiency anaemia', 'D50.9'], ['Low back pain', 'M54.50'], ['Postural dizziness', 'R42'],
  ['Obesity, unspecified', 'E66.9'], ['Vitamin D deficiency', 'E55.9'], ['Migraine without aura', 'G43.009'],
]
function AddProblemModal({ open, onClose, p }: { open: boolean; onClose: () => void; p: Patient }) {
  const toast = useToast()
  const [q, setQ] = useState('')
  const [pick, setPick] = useState<[string, string] | null>(null)
  const [status, setStatus] = useState<Problem['status']>('active')
  const [onset, setOnset] = useState(new Date().toISOString().slice(0, 10))
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) { setQ(''); setPick(null); setStatus('active') } }, [open])
  const hits = PROBLEM_CODES.filter(([n, c]) => !q || (n + c).toLowerCase().includes(q.toLowerCase())).slice(0, 6)
  return (
    <Modal open={open} onClose={onClose} title="Add problem" subtitle={p.name}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!pick} loading={busy} onClick={async () => {
        setBusy(true); await addProblem(p.id, { name: pick![0], icd: pick![1], status, onset: new Date(onset).toISOString() }); setBusy(false); offlineNote(toast, `${pick![0]} added to problem list`); onClose()
      }}>Add to list</Button></>}>
      {!pick ? (
        <Field label="Search diagnosis or ICD-10 code">
          <Input icon={<Search />} autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. hypertension or I10" />
          <div className="mt-2 rounded-xl border border-line divide-y divide-line overflow-hidden">
            {hits.map((h) => (
              <button key={h[1]} onClick={() => setPick(h)} className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-stone-50 cursor-pointer">
                <span className="flex-1 text-[13.5px]">{h[0]}</span><span className="text-[12px] font-mono text-muted">{h[1]}</span>
              </button>
            ))}
            {!hits.length && <div className="px-3 py-4 text-[13px] text-muted">No match in ICD-10 · try a broader term</div>}
          </div>
        </Field>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-line px-4 py-3 flex items-center gap-3"><span className="flex-1 text-[14px] font-medium">{pick[0]}</span><span className="text-[12px] font-mono text-muted">{pick[1]}</span><button onClick={() => setPick(null)} className="text-[12.5px] text-muted hover:text-ink cursor-pointer">Change</button></div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Status"><Select value={status} onChange={(e) => setStatus(e.target.value as Problem['status'])}><option value="active">Active</option><option value="chronic">Chronic</option></Select></Field>
            <Field label="Onset"><Input type="date" value={onset} onChange={(e) => setOnset(e.target.value)} /></Field>
          </div>
        </div>
      )}
    </Modal>
  )
}

function AddAllergyModal({ open, onClose, p }: { open: boolean; onClose: () => void; p: Patient }) {
  const toast = useToast()
  const [f, setF] = useState({ allergen: '', reaction: '', severity: 'moderate' as Allergy['severity'], type: 'drug' as Allergy['type'], source: 'Patient-reported' })
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) setF({ allergen: '', reaction: '', severity: 'moderate', type: 'drug', source: 'Patient-reported' }) }, [open])
  return (
    <Modal open={open} onClose={onClose} title="Record allergy" subtitle={`${p.name} · prescribing checks use this list immediately`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!f.allergen || !f.reaction} loading={busy} onClick={async () => { setBusy(true); await addAllergy(p.id, f); setBusy(false); offlineNote(toast, `${f.allergen} allergy recorded`); onClose() }}>Save allergy</Button></>}>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Allergen"><Input autoFocus value={f.allergen} onChange={(e) => setF({ ...f, allergen: e.target.value })} placeholder="e.g. Sulfa drugs" list="allergens" /></Field>
        <datalist id="allergens">{['Penicillin', 'Sulfa drugs', 'Aspirin', 'NSAIDs', 'Iodine contrast', 'Peanuts', 'Shellfish', 'Latex', 'Codeine'].map((x) => <option key={x} value={x} />)}</datalist>
        <Field label="Type"><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as Allergy['type'] })}><option value="drug">Drug</option><option value="food">Food</option><option value="environmental">Environmental</option></Select></Field>
        <Field label="Reaction" className="sm:col-span-2"><Input value={f.reaction} onChange={(e) => setF({ ...f, reaction: e.target.value })} placeholder="e.g. Rash, swelling, breathing difficulty" /></Field>
        <Field label="Severity"><Select value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value as Allergy['severity'] })}><option value="mild">Mild</option><option value="moderate">Moderate</option><option value="severe">Severe</option></Select></Field>
        <Field label="Source"><Select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>{['Patient-reported', 'Family-reported', 'Observed in clinic', 'From external record (Health ID)'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
      </div>
    </Modal>
  )
}

function AddImmunizationModal({ open, onClose, p }: { open: boolean; onClose: () => void; p: Patient }) {
  const toast = useToast()
  const { role } = useSession()
  const [f, setF] = useState({ vaccine: 'Tetanus-diphtheria (Td)', dose: 'Booster', lot: '', date: new Date().toISOString().slice(0, 10) })
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} title="Record immunisation" subtitle={p.name}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={async () => {
        setBusy(true)
        await addImmunization(p.id, { vaccine: f.vaccine, dose: f.dose, lot: f.lot || undefined, date: new Date(f.date).toISOString(), by: role ? ROLE_USER[role].name : 'Clinic', nextDue: f.vaccine.startsWith('Influenza') ? new Date(Date.now() + 365 * 864e5).toISOString() : f.vaccine.startsWith('Tetanus') ? new Date(Date.now() + 3650 * 864e5).toISOString() : undefined })
        setBusy(false); offlineNote(toast, `${f.vaccine} recorded · certificate added to patient app`); onClose()
      }}>Save</Button></>}>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Vaccine" className="sm:col-span-2"><Select value={f.vaccine} onChange={(e) => setF({ ...f, vaccine: e.target.value })}>{['Tetanus-diphtheria (Td)', 'Influenza (quadrivalent)', 'Hepatitis B', 'Pneumococcal (PCV20)', 'COVID-19 booster', 'Typhoid conjugate', 'HPV', 'MMR'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Dose"><Select value={f.dose} onChange={(e) => setF({ ...f, dose: e.target.value })}>{['Booster', 'Single dose', '1 of 3', '2 of 3', '3 of 3', 'Annual'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Date given"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Lot number" className="sm:col-span-2"><Input value={f.lot} onChange={(e) => setF({ ...f, lot: e.target.value })} placeholder="Optional" /></Field>
      </div>
    </Modal>
  )
}

function VitalsModal({ open, onClose, p, last }: { open: boolean; onClose: () => void; p: Patient; last?: ReturnType<typeof useClinicalLists>['vitals'][number] }) {
  const toast = useToast()
  const init = () => ({ bpSys: String(last?.bpSys ?? 120), bpDia: String(last?.bpDia ?? 80), pulse: String(last?.pulse ?? 72), temp: String(last?.temp ?? 36.7), spo2: String(last?.spo2 ?? 98), weight: String(last?.weight ?? 70), height: String(last?.height ?? 168) })
  const [f, setF] = useState(init)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) setF(init()) }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const n = (k: keyof typeof f) => Number(f[k])
  const flags = [n('bpSys') >= 140 && 'Systolic above 140', n('pulse') > 100 && 'Tachycardia', n('spo2') < 94 && 'SpO₂ below 94%', n('temp') >= 38 && 'Fever', last && Math.abs(n('weight') - last.weight) >= 2 && `Weight ${n('weight') > last.weight ? 'up' : 'down'} ${Math.abs(Math.round((n('weight') - last.weight) * 10) / 10)} kg since last visit`].filter(Boolean) as string[]
  const fld = (k: keyof typeof f, label: string, unit: string, step = '1') => <Field label={label}><div className="relative"><Input type="number" step={step} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} className="pr-12 tabular-nums" /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-muted">{unit}</span></div></Field>
  return (
    <Modal open={open} onClose={onClose} title="Record vital signs" subtitle={`${p.name} · ${fmtTime(new Date().toISOString())}`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} icon={<Thermometer className="size-4" />} onClick={async () => {
        setBusy(true); await recordVitals(p.id, { bpSys: n('bpSys'), bpDia: n('bpDia'), pulse: n('pulse'), temp: n('temp'), spo2: n('spo2'), weight: n('weight'), height: n('height') }); setBusy(false)
        offlineNote(toast, flags.length ? `Vitals saved · ${flags.length} flagged for review` : 'Vitals saved'); onClose()
      }}>Save vitals</Button></>}>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {fld('bpSys', 'Systolic', 'mmHg')}{fld('bpDia', 'Diastolic', 'mmHg')}{fld('pulse', 'Pulse', 'bpm')}
        {fld('temp', 'Temperature', '°C', '0.1')}{fld('spo2', 'SpO₂', '%')}{fld('weight', 'Weight', 'kg', '0.1')}
      </div>
      {flags.length > 0 && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-[12.5px] text-amber-900 space-y-0.5">{flags.map((x) => <div key={x} className="flex items-center gap-2"><AlertTriangle className="size-3.5" />{x}</div>)}</div>}
    </Modal>
  )
}

const SRC: { k: keyof RecItem['sources']; label: string }[] = [{ k: 'chart', label: 'Chart' }, { k: 'patient', label: 'Patient' }, { k: 'pharmacy', label: 'Pharmacy' }, { k: 'external', label: 'Health ID' }]
type RecDecision = 'continue' | 'stop' | 'add' | 'ignore'
function ReconcileModal({ open, onClose, p }: { open: boolean; onClose: () => void; p: Patient }) {
  const toast = useToast()
  const [items, setItems] = useState<RecItem[] | null>(null)
  const [dec, setDec] = useState<Record<string, RecDecision>>({})
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    setItems(null)
    reconciliationSources(p.id).then((r) => { setItems(r); setDec(Object.fromEntries(r.map((x) => [x.id, x.suggestion === 'stop' ? 'stop' : x.suggestion === 'review' ? 'add' : 'continue']))) })
  }, [open, p.id])
  const flagged = items?.filter((x) => x.issue).length ?? 0
  return (
    <Modal open={open} onClose={onClose} size="xl" title="Medication reconciliation" subtitle={`${p.name} · chart compared with patient report, pharmacy dispensing and records received through the Health ID`}
      footer={<><span className="mr-auto text-[12.5px] text-muted">{items ? `${items.length} medicines · ${flagged} need a decision` : ''}</span><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!items} loading={busy} icon={<Check className="size-4" />} onClick={async () => {
        setBusy(true); await completeReconciliation(p.id, dec); setBusy(false); toast.success('Reconciliation signed · medication list updated'); onClose()
      }}>Sign reconciliation</Button></>}>
      {!items ? (
        <div className="py-12 flex flex-col items-center gap-3 text-[13px] text-muted">
          <span className="size-10 rounded-xl ai-gradient text-white grid place-items-center"><Sparkles className="size-5 animate-pulse" /></span>
          Comparing four sources…
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2"><AIBadge>AI comparison</AIBadge><Confidence value={0.91} /><span className="text-[12.5px] text-muted">Suggestions are pre-selected. You decide each one.</span></div>
          <div className="rounded-xl border border-line divide-y divide-line">
            {items.map((x) => (
              <div key={x.id} className={cn('px-4 py-3', x.issue && x.suggestion !== 'continue' && 'bg-amber-50/40')}>
                <div className="flex flex-wrap items-start gap-3">
                  <div className="flex-1 min-w-[220px]">
                    <div className="text-[13.5px] font-medium">{x.drug}</div>
                    <div className="text-[12px] text-muted">{x.detail}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    {SRC.map((s) => <span key={s.k} title={s.label} className={cn('h-5 px-1.5 rounded text-[10.5px] font-medium grid place-items-center', x.sources[s.k] ? 'bg-brand-50 text-brand-700' : 'bg-stone-100 text-stone-400 line-through')}>{s.label}</span>)}
                  </div>
                  <Segmented value={dec[x.id]} onChange={(v) => setDec((o) => ({ ...o, [x.id]: v }))}
                    options={x.sources.chart ? [{ id: 'continue', label: 'Continue' }, { id: 'stop', label: 'Stop' }] : [{ id: 'add', label: 'Add to chart' }, { id: 'stop', label: 'Advise stop' }, { id: 'ignore', label: 'Ignore' }]} />
                </div>
                {x.issue && <p className="mt-2 text-[12.5px] text-ink/80 flex gap-2"><Sparkles className="size-3.5 text-ai shrink-0 mt-0.5" />{x.issue}</p>}
              </div>
            ))}
          </div>
          <HumanReviewNote />
        </div>
      )}
    </Modal>
  )
}

// =============================================================================
// Care plan (SRS 3.30)
// =============================================================================
const KIND_TONE: Record<TaskKind, string> = { medication: 'bg-brand-50 text-brand-700', lifestyle: 'bg-emerald-50 text-emerald-700', monitoring: 'bg-sky-50 text-sky-700', 'follow-up': 'bg-stone-100 text-ink/70' }
export function CarePlanTab({ p }: { p: Patient }) {
  const toast = useToast()
  const plan = useCarePlan(p.id)
  const [assign, setAssign] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  if (!plan) return null
  const weakest = [...plan.tasks].filter((t) => t.history.length >= 7).sort((a, b) => a.adherence - b.adherence)[0]
  return (
    <div className="grid xl:grid-cols-3 gap-5">
      <div className="xl:col-span-2 space-y-5 min-w-0">
        <Card className="p-5">
          <div className="flex flex-wrap items-start gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-[16px]">{plan.title}</h3>{plan.status === 'paused' ? <Badge tone="warning">Paused</Badge> : <Badge tone="success" dot>Active</Badge>}</div>
              <div className="text-[12.5px] text-muted mt-1">{plan.linkedTo.problem}{plan.linkedTo.membership && ` · ${plan.linkedTo.membership} membership`} · owned by {plan.owner}</div>
              <div className="text-[12.5px] text-muted">Started {d(plan.started)} · next review {d(plan.review)}</div>
            </div>
            <Button size="sm" variant="secondary" loading={busy === 'status'} icon={plan.status === 'active' ? <Pause className="size-4" /> : <Play className="size-4" />} onClick={async () => { setBusy('status'); await setPlanStatus(p.id, plan.status === 'active' ? 'paused' : 'active'); setBusy(null); toast.success(plan.status === 'active' ? 'Plan paused · patient reminders stopped' : 'Plan resumed') }}>{plan.status === 'active' ? 'Pause' : 'Resume'}</Button>
          </div>
          <ol className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-px bg-line rounded-xl overflow-hidden border border-line">
            {plan.phases.map((ph, i) => {
              const current = !ph.done && (i === 0 || plan.phases[i - 1].done)
              return (
                <li key={ph.label} className={cn('bg-surface px-3 py-2.5', current && 'bg-brand-50/60')}>
                  <div className="flex items-center gap-1.5 text-[11.5px] text-muted">{ph.done ? <CheckCircle2 className="size-3.5 text-emerald-600" /> : <span className={cn('size-2 rounded-full', current ? 'bg-brand' : 'bg-stone-300')} />}{ph.when}</div>
                  <div className={cn('text-[13px] mt-0.5', current ? 'font-semibold' : 'font-medium', !ph.done && !current && 'text-muted')}>{ph.label}</div>
                </li>
              )
            })}
          </ol>
        </Card>

        <Card>
          <CardHeader title="Patient tasks" icon={<ClipboardList />} subtitle="Shown in the patient app with reminders · last 14 days" action={<Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setAssign(true)}>Assign task</Button>} />
          <ul className="px-5 pb-4 divide-y divide-line">
            {plan.tasks.map((t) => (
              <li key={t.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="flex-1 min-w-[200px]">
                  <div className="flex items-center gap-2"><span className="text-[13.5px] font-medium">{t.title}</span><span className={cn('h-5 px-1.5 rounded text-[10.5px] font-medium capitalize grid place-items-center', KIND_TONE[t.kind])}>{t.kind}</span></div>
                  <div className="text-[12px] text-muted">{t.cadence}{t.streak > 1 && ` · ${t.streak}-day streak`}{t.done && ' · done today'}</div>
                </div>
                <div className="flex gap-[3px]" title="Last 14 days">
                  {Array.from({ length: 14 }).map((_, i) => { const h = t.history[t.history.length - 14 + i]; return <span key={i} className={cn('w-[7px] h-4 rounded-[2px]', h === undefined ? 'bg-stone-100' : h ? 'bg-brand/70' : 'bg-rose-300')} /> })}
                </div>
                <span className={cn('w-10 text-right text-[12.5px] tabular-nums font-medium', t.adherence < 80 ? 'text-amber-700' : 'text-ink/80')}>{t.adherence}%</span>
                <Button size="sm" variant="ghost" loading={busy === t.id} icon={<BellRing className="size-3.5" />} onClick={async () => { setBusy(t.id); const r = await nudgeTask(p.id, t.id); setBusy(null); toast.success(`Reminder sent on ${r.channel} · "${r.task}"`) }}>Nudge</Button>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="space-y-5">
        <Card>
          <CardHeader title="Goals" icon={<Target />} />
          <div className="px-5 pb-5 space-y-4">
            {plan.goals.map((g) => (
              <div key={g.id}>
                <div className="flex items-baseline justify-between gap-2"><span className="text-[13px] font-medium">{g.label}</span><span className="text-[12px] tabular-nums text-muted shrink-0">{g.current}</span></div>
                <Progress value={g.progress} tone={g.progress >= 85 ? 'success' : g.progress >= 60 ? 'brand' : 'warning'} className="mt-1.5" />
                <div className="text-[11.5px] text-muted mt-1">Target {g.target}</div>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Weekly adherence" icon={<Activity />} subtitle={`${plan.adherence[plan.adherence.length - 1].pct}% this week`} />
          <div className="px-3 pb-4 h-[150px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={plan.adherence} margin={{ top: 4, right: 8, bottom: 0, left: -24 }}>
                <defs><linearGradient id="adh" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--brand)" stopOpacity={0.22} /><stop offset="100%" stopColor="var(--brand)" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 10.5, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                <YAxis domain={[50, 100]} tick={{ fontSize: 10.5, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12 }} formatter={(v) => [`${v}%`, 'Adherence']} />
                <Area type="monotone" dataKey="pct" stroke="var(--brand)" strokeWidth={2} fill="url(#adh)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        {weakest && (
          <Card className="p-4 ai-border">
            <div className="flex items-center gap-2"><AIBadge>Adherence insight</AIBadge><Confidence value={0.84} className="ml-auto" /></div>
            <p className="text-[13px] mt-2 leading-relaxed">"{weakest.title}" is the task most often missed ({weakest.adherence}%). Misses cluster on weekends. A Saturday-morning WhatsApp reminder from the care team usually helps.</p>
            <HumanReviewNote className="mt-2" />
          </Card>
        )}
        <Card>
          <CardHeader title="Interventions" icon={<ListIcon />} />
          <ul className="px-5 pb-5 space-y-1.5 text-[13px]">{plan.interventions.map((i) => <li key={i} className="flex gap-2"><span className="mt-2 size-1 rounded-full bg-brand shrink-0" />{i}</li>)}</ul>
        </Card>
      </div>
      <AssignTaskModal open={assign} onClose={() => setAssign(false)} pid={p.id} />
    </div>
  )
}
const ListIcon = () => <FileText />

function AssignTaskModal({ open, onClose, pid }: { open: boolean; onClose: () => void; pid: string }) {
  const toast = useToast()
  const [f, setF] = useState<{ title: string; kind: TaskKind; cadence: string }>({ title: 'Check blood pressure at home', kind: 'monitoring', cadence: 'Daily · 7:00' })
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} title="Assign task to patient" subtitle="Appears in the patient app with reminders on their preferred channel"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!f.title} loading={busy} onClick={async () => { setBusy(true); await addTask(pid, { ...f, due: new Date().toISOString() } as Omit<CareTask, 'id' | 'done' | 'streak' | 'adherence' | 'history'>); setBusy(false); toast.success('Task assigned · patient notified'); onClose() }}>Assign</Button></>}>
      <div className="space-y-3">
        <Field label="Task"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as TaskKind })}>{(['medication', 'lifestyle', 'monitoring', 'follow-up'] as TaskKind[]).map((k) => <option key={k} value={k} className="capitalize">{k}</option>)}</Select></Field>
          <Field label="How often"><Select value={f.cadence} onChange={(e) => setF({ ...f, cadence: e.target.value })}>{['Daily · 7:00', 'Daily · 20:00', 'Twice a week', 'Weekly', 'Once'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        </div>
      </div>
    </Modal>
  )
}

// =============================================================================
// Consent status (SRS 3.25) — Settings tab
// =============================================================================
export function ConsentCard({ p }: { p: Patient }) {
  const toast = useToast()
  const { role } = useSession()
  const { state, history } = useConsents(p.id)
  const [ne, setNe] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  return (
    <Card>
      <CardHeader title="Consent" icon={<ShieldCheck />} subtitle="What the patient has agreed to · changes made here are recorded as verbal consent"
        action={<button onClick={() => setNe((x) => !x)} className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-ink cursor-pointer"><Languages className="size-4" />{ne ? 'English' : 'नेपाली'}</button>} />
      <ul className="px-5 divide-y divide-line">
        {PURPOSES.map((x) => {
          const s = state[x.id]
          return (
            <li key={x.id} className="py-3 flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] font-medium">{ne ? x.ne : x.title}</div>
                <div className="text-[12px] text-muted">{s.granted ? 'Granted' : 'Declined'} {d(s.at)} · {s.by} · {s.channel} · {s.version}</div>
              </div>
              {x.required ? <Badge tone="success">Required</Badge> : (
                <div className={cn(busy === x.id && 'opacity-50 pointer-events-none')}>
                  <Toggle checked={s.granted} onChange={async (v) => { setBusy(x.id); await setConsent(p.id, x.id, v, role ? ROLE_USER[role].name : 'Staff', 'Verbal, recorded by staff'); setBusy(null); toast.success(`${x.title}: ${v ? 'granted' : 'revoked'} · patient notified`) }} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <div className="px-5 py-3 border-t border-line">
        <button onClick={() => setShowHistory((s) => !s)} className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-brand cursor-pointer"><History className="size-3.5" />{showHistory ? 'Hide' : 'Show'} consent history ({history.length})</button>
        {showHistory && (
          <ul className="mt-2 space-y-1.5 text-[12.5px]">
            {history.map((h, i) => <li key={i} className="flex gap-2"><span className="text-muted tabular-nums w-24 shrink-0">{fmtDate(h.at, { day: 'numeric', month: 'short', year: '2-digit' })}</span><span><b className="font-medium">{PURPOSES.find((x) => x.id === h.purpose)!.title}</b> {h.granted ? 'granted' : 'revoked'} by {h.by} · {h.channel}</span></li>)}
            {!history.length && <li className="text-muted">Only the consents given at registration.</li>}
          </ul>
        )}
      </div>
    </Card>
  )
}

// =============================================================================
// Break-the-glass (SRS 3.31)
// =============================================================================
export function useRestriction(pid: string) {
  const { role } = useSession()
  const session = useBreakGlass(pid)
  const r = RESTRICTED[pid]
  const me = role ? ROLE_USER[role].name : ''
  const locked = !!r && !r.careTeam.includes(me) && !session
  return { restricted: !!r, locked, session, info: r }
}

export function RestrictedGate({ p }: { p: Patient }) {
  const { info } = useRestriction(p.id)
  const [open, setOpen] = useState(false)
  return (
    <Card className="p-8 md:p-10 text-center max-w-2xl mx-auto mt-2">
      <span className="mx-auto size-12 rounded-2xl bg-stone-100 text-ink/70 grid place-items-center"><LockKeyhole className="size-6" /></span>
      <h2 className="mt-4 font-semibold text-[18px]">{info?.label}</h2>
      <p className="mt-2 text-[13.5px] text-muted max-w-md mx-auto leading-relaxed">{info?.detail}</p>
      <div className="mt-4 text-[12.5px] text-muted">Care team: {info?.careTeam.join(' · ')}</div>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button variant="secondary" onClick={() => history.back()}>Go back</Button>
        <Button variant="danger" icon={<Lock className="size-4" />} onClick={() => setOpen(true)}>Emergency access</Button>
      </div>
      <p className="mt-5 text-[12px] text-muted">Emergency access is time-limited, notifies the patient and the privacy officer, and is reviewed within 24 hours.</p>
      <BreakGlassModal open={open} onClose={() => setOpen(false)} p={p} />
    </Card>
  )
}

function BreakGlassModal({ open, onClose, p }: { open: boolean; onClose: () => void; p: Patient }) {
  const toast = useToast()
  const { role } = useSession()
  const [reason, setReason] = useState(BG_REASONS[0])
  const [just, setJust] = useState('')
  const [mins, setMins] = useState<'15' | '30' | '60'>('30')
  const [busy, setBusy] = useState(false)
  const ok = just.trim().length >= 20
  return (
    <Modal open={open} onClose={onClose} title="Emergency access" subtitle={`${p.name} · ${p.mrn}`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" disabled={!ok} loading={busy} onClick={async () => {
        setBusy(true); const r = await breakGlass(p.id, role ? ROLE_USER[role].name : 'Staff', reason, just.trim(), Number(mins)); setBusy(false)
        toast.success(`Access granted for ${mins} minutes · notified ${r.notified.join(', ')}`); onClose()
      }}>Open record</Button></>}>
      <div className="space-y-4 text-left">
        <div className="rounded-xl border border-rose-200 bg-rose-50/60 px-3.5 py-3 text-[12.5px] text-rose-900 flex gap-2.5"><ShieldAlert className="size-4 shrink-0 mt-0.5" /><span>Everything you view is logged. The patient, the privacy officer and the practice administrator are notified now. Misuse is a disciplinary matter.</span></div>
        <Field label="Reason"><Select value={reason} onChange={(e) => setReason(e.target.value)}>{BG_REASONS.map((r) => <option key={r}>{r}</option>)}</Select></Field>
        <Field label="Clinical justification" hint={ok ? undefined : `${Math.max(0, 20 - just.trim().length)} more characters`}><Textarea value={just} onChange={(e) => setJust(e.target.value)} placeholder="e.g. Brought to ER unresponsive, need medication and allergy history before treatment" className="min-h-[90px]" /></Field>
        <Field label="Access window"><Segmented value={mins} onChange={setMins} options={[{ id: '15', label: '15 min' }, { id: '30', label: '30 min' }, { id: '60', label: '60 min' }]} /></Field>
      </div>
    </Modal>
  )
}

export function BreakGlassBanner({ pid }: { pid: string }) {
  const s = useBreakGlass(pid)
  const toast = useToast()
  const [now, setNow] = useState(Date.now())
  useEffect(() => { if (!s) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [s])
  const left = s ? Math.max(0, new Date(s.expiresAt).getTime() - now) : 0
  useEffect(() => { if (s && left === 0) { expireBreakGlass(pid); toast.info('Emergency access window ended') } }, [s, left, pid, toast])
  const mm = useMemo(() => `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`, [left])
  if (!s) return null
  return (
    <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-rose-900">
      <Timer className="size-4" />
      <span><b className="font-semibold">Emergency access</b> · {s.reason} · every view is logged</span>
      <span className="ml-auto tabular-nums font-semibold">{mm} left</span>
      <Button size="sm" variant="secondary" icon={<X className="size-3.5" />} onClick={async () => { await endBreakGlass(pid); toast.success('Emergency access ended') }}>End access</Button>
    </div>
  )
}
