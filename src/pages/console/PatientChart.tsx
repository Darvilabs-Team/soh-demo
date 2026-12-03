import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  Activity, AlertTriangle, ArrowLeft, BadgeCheck, Building2, CalendarPlus, Check, CheckCircle2, ChevronDown, ChevronRight, ClipboardList, Copy, Crown, Download, FileText,
  FlaskConical, Fingerprint, HeartPulse, Loader2, Lock, Mail, MessageSquareText, Pencil, Phone, Pill, Plus, Receipt, RefreshCw, Search, Send, ShieldAlert,
  Sparkles, Stethoscope, Trash2, Upload, Users, Video, X, Droplet, Footprints, Scale, Wind, Gauge, MapPin, Ban, ExternalLink, ListChecks,
} from '../../components/icons'
import {
  AIBadge, Avatar, Badge, Button, Card, CardHeader, Checkbox, Confidence, Drawer, EmptyState, Field, HumanReviewNote, Input, Modal, Progress,
  Segmented, Select, Skeleton, SkeletonRows, StatusBadge, Table, Tabs, Td, Textarea, Toggle,
} from '../../components/ui'
import { api } from '../../lib/api'
import { DOCUMENTS, PRESCRIPTIONS, PROVIDERS, RPM_ALERTS, rpmFor, type Mode, type Patient } from '../../lib/data'
import { useAsync, useSession, useToast } from '../../lib/hooks'
import { useCareScope } from '../../lib/careScope'
import { OutsideCare } from './chart/OutsideCare'
import { cn, fmtDate, fmtDay, fmtTime, money, ago } from '../../lib/utils'
import {
  CARE_TEAM, DOC_EXTRACTS, DRUGS, LAB_PANELS, LAB_TRENDS, NOTE_TEMPLATES, QUESTIONNAIRES, QUESTIONNAIRE_RESULTS, aiPatientSummary, assignQuestionnaire,
  deletePatient, exportRecord, orderLab, savePatientSettings, saveNote, signPrescription, uploadDocument, CATEGORIES,
} from '../../lib/mock/patients'
import { getPatientReferral, useHospitalOps } from '../../lib/mock/hospitalOps'
import { ClinicianGoalsCard } from './MonitoringPatient'
import { SignaturePad } from './Patients'
import { BodyTwinWorkspace } from '../../components/BodyTwinWorkspace'
import { BreakGlassBanner, CarePlanTab, ClinicalLists, ConsentCard, RestrictedGate, useRestriction } from './chart/Clinical'
import { ALERT_TYPE_LABEL, OVERRIDE_REASONS, SAFETY_SOURCE, drugSafetyCheck, recordOverride, useClinicalLists, type SafetyAlert } from '../../lib/mock/clinicalLists'
import { enqueue, isOffline } from '../../lib/mock/offline'

type Tab = 'overview' | 'lists' | 'careplan' | 'twin' | 'encounters' | 'rx' | 'labs' | 'documents' | 'monitoring' | 'billing' | 'referrals' | 'questionnaires' | 'settings'
type Records = Awaited<ReturnType<typeof api.patientRecords>>
type Note = Records['notes'][number] & { soap?: { S: string; O: string; A: string; P: string } }
type Rx = Records['prescriptions'][number]
type Doc = Records['documents'][number]

const provName = (id: string) => PROVIDERS.find((p) => p.id === id)?.name ?? id
const ICD_GUESS: Record<string, string> = {
  'Heart failure (HFrEF)': 'I50.22', Hypertension: 'I10', 'Type 2 diabetes': 'E11.65', 'CKD stage 3a': 'N18.31', Dyslipidemia: 'E78.5', 'Coronary artery disease': 'I25.10',
  'Post-CABG': 'Z95.1', COPD: 'J44.9', 'Atrial fibrillation': 'I48.91', Hypothyroidism: 'E03.9', 'Atopic dermatitis': 'L20.9', 'Childhood asthma': 'J45.909',
  'Osteoarthritis — right knee': 'M17.11', 'Obstructive sleep apnea': 'G47.33', 'Gestational diabetes': 'O24.419', 'Acne vulgaris': 'L70.0', 'Iron-deficiency anemia': 'D50.9',
  'Post-stroke rehabilitation': 'I69.398', 'Pregnancy — 28 weeks': 'Z34.83',
}

export default function PatientChart() {
  const { id = 'u1' } = useParams()
  const nav = useNavigate()
  const { role } = useSession()
  useHospitalOps()
  // Doctors may open only the charts of patients under their own care; the record is never fetched otherwise.
  const care = useCareScope()
  const outsideCare = !care.canSee(id)
  const { data: p, loading, setData: setP } = useAsync(async () => (outsideCare ? undefined : api.patient(id)), [id, outsideCare])
  const rec = useAsync(async () => (outsideCare ? undefined : api.patientRecords(id)), [id, outsideCare])
  const [tab, setTab] = useState<Tab>('overview')
  const gate = useRestriction(id)
  const [modal, setModal] = useState<null | 'nhid' | 'book' | 'refer' | 'rx' | 'lab' | 'note'>(null)
  const [notes, setNotes] = useState<Note[]>([])
  const [rxs, setRxs] = useState<Rx[]>([])
  const [docs, setDocs] = useState<Doc[]>([])
  useEffect(() => { if (rec.data) { setNotes(rec.data.notes as Note[]); setRxs(rec.data.prescriptions); setDocs(rec.data.documents) } }, [rec.data])

  if (outsideCare) return <OutsideCare patientId={id} />
  if (loading) return <ChartSkeleton />
  if (!p) return <Card><EmptyState icon={<Users />} title="Patient not found" action={<Button onClick={() => nav('/app/patients')}>Back to patients</Button>} /></Card>
  if (gate.locked) return (
    <div>
      <button onClick={() => nav('/app/patients')} className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink mb-4 cursor-pointer"><ArrowLeft className="size-4" /> All patients</button>
      <Card className="p-5 flex items-center gap-4 mb-5">
        <Avatar name={p.name} size={52} />
        <div className="min-w-0 flex-1"><div className="font-display text-[22px] font-semibold leading-tight">{p.name}</div><div className="text-[13px] text-muted tabular-nums">{p.mrn} · {p.age} y · {p.sex === 'F' ? 'Female' : 'Male'}</div></div>
        <Badge tone="neutral"><Lock className="size-3" /> Restricted</Badge>
      </Card>
      <RestrictedGate p={p} />
    </div>
  )

  const r = rec.data
  const upcoming = (r?.appointments ?? []).filter((a) => new Date(a.start).getTime() > Date.now() - 3600000 && a.status !== 'cancelled' && a.status !== 'completed').sort((a, b) => a.start.localeCompare(b.start))
  const startVideo = () => { const v = upcoming.find((a) => a.mode === 'video'); nav(v ? `/app/video/${v.id}` : '/app/video') }

  const tabs: { id: Tab; label: ReactNode; count?: number }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'lists', label: 'Clinical lists' },
    { id: 'encounters', label: 'Encounters & notes', count: notes.length },
    { id: 'rx', label: 'Prescriptions', count: rxs.length },
    { id: 'labs', label: 'Labs', count: r?.labs.length },
    { id: 'careplan', label: 'Care plan' },
    { id: 'twin', label: '3D Body Twin' },
    { id: 'documents', label: 'Documents', count: docs.length },
    { id: 'monitoring', label: 'Monitoring' },
    { id: 'billing', label: 'Billing', count: r?.invoices.length },
    { id: 'referrals', label: 'Referrals', count: r?.referrals.length },
    { id: 'questionnaires', label: 'Questionnaires' },
    { id: 'settings', label: 'Settings' },
  ]

  return (
    <div>
      <button onClick={() => nav('/app/patients')} className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink mb-4 cursor-pointer"><ArrowLeft className="size-4" /> All patients</button>
      <BreakGlassBanner pid={p.id} />
      <Header p={p} onLink={() => setModal('nhid')} actions={{
        video: startVideo, text: () => nav('/app/messages'), book: () => setModal('book'), refer: () => setModal('refer'),
        rx: () => { setTab('rx'); setModal('rx') }, lab: () => { setTab('labs'); setModal('lab') },
      }} role={role} />

      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mt-6 mb-6" />

      <div className="animate-fade-up" key={tab}>
        {!r ? <Card><SkeletonRows rows={6} /></Card> : (
          <>
            {tab === 'overview' && <Overview p={p} r={r} rxs={rxs} upcoming={upcoming} onTab={setTab} />}
            {tab === 'lists' && <ClinicalLists p={p} />}
            {tab === 'careplan' && <CarePlanTab p={p} />}
            {tab === 'twin' && <BodyTwinWorkspace mode="clinician" patientId={p.id} initialSex={p.sex === 'F' ? 'F' : 'M'} patientName={p.name} />}
            {tab === 'encounters' && <Encounters notes={notes} onNew={() => setModal('note')} />}
            {tab === 'rx' && <Prescriptions rxs={rxs} onNew={() => setModal('rx')} />}
            {tab === 'labs' && <Labs labs={r.labs} onOrder={() => setModal('lab')} />}
            {tab === 'documents' && <Documents docs={docs} onAdd={(d) => { DOCUMENTS.unshift(d); setDocs((x) => [d, ...x]) }} />}
            {tab === 'monitoring' && <Monitoring p={p} onEnroll={async () => setP(await api.updatePatient(p.id, { rpm: true }))} />}
            {tab === 'billing' && <Billing statusOnly={role === 'team'} invoices={r.invoices} onChange={(inv) => rec.setData((x) => x && { ...x, invoices: x.invoices.map((i) => (i.id === inv.id ? inv : i)) })} />}
            {tab === 'referrals' && <Referrals list={r.referrals} onNew={() => setModal('refer')} />}
            {tab === 'questionnaires' && <Questionnaires p={p} />}
            {tab === 'settings' && <Settings p={p} onSaved={setP} />}
          </>
        )}
      </div>

      <LinkNhidModal open={modal === 'nhid'} onClose={() => setModal(null)} p={p} onLinked={(nhid) => setP({ ...p, nhid })} />
      <BookModal open={modal === 'book'} onClose={() => setModal(null)} p={p} onBooked={(a) => rec.setData((x) => x && { ...x, appointments: [a, ...x.appointments] })} />
      <ReferModal open={modal === 'refer'} onClose={() => setModal(null)} p={p} onCreated={(rf) => { rec.setData((x) => x && { ...x, referrals: [rf, ...x.referrals] }); setTab('referrals') }} />
      <RxModal open={modal === 'rx'} onClose={() => setModal(null)} p={p} current={rxs.filter((x) => x.status === 'active').flatMap((x) => x.items.map((i) => i.drug))}
        onSigned={(rx) => { PRESCRIPTIONS.unshift(rx); setRxs((x) => [rx, ...x]) }} />
      <LabOrderModal open={modal === 'lab'} onClose={() => setModal(null)} p={p} />
      <NoteModal open={modal === 'note'} onClose={() => setModal(null)} p={p} onSaved={(n) => setNotes((x) => [n, ...x])} />
    </div>
  )
}

function ChartSkeleton() {
  return (
    <div className="space-y-6">
      <Card className="p-6 flex gap-5"><Skeleton className="size-20 rounded-full" /><div className="flex-1 space-y-3"><Skeleton className="h-7 w-1/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-4 w-2/3" /></div></Card>
      <div className="grid md:grid-cols-3 gap-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>
    </div>
  )
}

// ---------------- Header ----------------
function Header({ p, onLink, actions, role }: { p: Patient; onLink: () => void; actions: Record<'video' | 'text' | 'book' | 'refer' | 'rx' | 'lab', () => void>; role: string | null }) {
  const toast = useToast()
  const allergies = useClinicalLists(p.id).allergies.map((a) => a.allergen)
  const qa: [string, ReactNode, () => void, boolean?][] = [
    ['Start video', <Video className="size-4" />, actions.video],
    ['Text', <MessageSquareText className="size-4" />, actions.text],
    ['Book', <CalendarPlus className="size-4" />, actions.book],
    ['Refer', <Send className="size-4" />, actions.refer],
    ['Prescribe', <Pill className="size-4" />, actions.rx, role === 'provider' || role === 'admin'],
    ['Order lab', <FlaskConical className="size-4" />, actions.lab],
  ]
  return (
    <Card className="overflow-hidden animate-fade-up">
      <div className="p-5 md:p-6 flex flex-col lg:flex-row gap-6">
        <div className="flex gap-4 md:gap-5 flex-1 min-w-0">
          <Avatar name={p.name} size={72} className="ring-4 ring-brand-50" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-[26px] md:text-[30px] font-semibold leading-tight">{p.name}</h1>
              <Badge tone={p.risk === 'high' ? 'danger' : p.risk === 'moderate' ? 'warning' : 'success'} dot>{p.risk === 'high' ? 'High' : p.risk === 'moderate' ? 'Moderate' : 'Low'} risk</Badge>
              {p.status === 'disabled' && <Badge tone="neutral"><Ban className="size-3" /> Disabled</Badge>}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
              <button onClick={() => { navigator.clipboard?.writeText(p.mrn); toast.info(`${p.mrn} copied`) }} className="inline-flex items-center gap-1 tabular-nums hover:text-ink cursor-pointer">{p.mrn}<Copy className="size-3" /></button>
              <span>{p.age} y · {p.sex === 'F' ? 'Female' : 'Male'}</span>
              <span className="inline-flex items-center gap-1"><Droplet className="size-3.5 text-rose-500" />{p.blood}</span>
              <span className="inline-flex items-center gap-1"><Phone className="size-3.5" />{p.phone}</span>
              <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{p.city}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {allergies.length ? allergies.map((a) => <span key={a} className="inline-flex items-center gap-1 h-6 px-2 rounded-md text-[12px] font-semibold bg-rose-600 text-white"><ShieldAlert className="size-3" /> {a}</span>)
                : <span className="inline-flex items-center gap-1 h-6 px-2 rounded-md text-[12px] font-medium bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200">NKDA</span>}
              {p.conditions.map((c) => <Badge key={c}>{c}</Badge>)}
            </div>
            {(() => {
              const ref = getPatientReferral(p.id)
              if (!ref || ref.source === 'self') return null
              return (
                <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-xl bg-brand-50/70 border border-brand-200/80 px-3 py-1.5 text-[12px] text-ink/85">
                  {ref.source === 'hospital' ? <Building2 className="size-3.5 text-brand" /> : <Stethoscope className="size-3.5 text-brand" />}
                  <span>
                    Enrolled via <b className="text-ink">{ref.source === 'hospital' ? 'Hospital referral' : 'Doctor referral'}</b>:{' '}
                    {[ref.referrerName, ref.referrerFacility].filter(Boolean).join(' · ')}
                    {ref.referrerCode && <span className="font-mono text-muted ml-1.5">({ref.referrerCode})</span>}
                  </span>
                </div>
              )
            })()}
          </div>
        </div>
        <div className="lg:w-[340px] shrink-0 grid grid-cols-2 gap-px bg-line rounded-2xl overflow-hidden border border-line self-start">
          <div className="bg-surface p-3">
            <div className="text-[11.5px] text-muted">National Health ID</div>
            {p.nhid ? <div className="mt-1 flex items-center gap-1.5 text-[13px] font-medium text-emerald-700"><BadgeCheck className="size-4" /><span className="tabular-nums truncate">{p.nhid}</span></div>
              : <button onClick={onLink} className="mt-1 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand hover:underline cursor-pointer"><Fingerprint className="size-4" /> Link Health ID</button>}
          </div>
          <div className="bg-surface p-3"><div className="text-[11.5px] text-muted">Membership</div><div className="mt-1 text-[13px] font-medium flex items-center gap-1.5">{p.membership ? <><Crown className="size-4 text-ai" />{p.membership}</> : <span className="text-muted">None</span>}</div></div>
          <div className="bg-surface p-3"><div className="text-[11.5px] text-muted">Assigned provider</div><div className="mt-1 text-[13px] font-medium truncate">{provName(p.provider)}</div></div>
          <div className="bg-surface p-3"><div className="text-[11.5px] text-muted">Category · last visit</div><div className="mt-1 text-[13px] font-medium truncate">{p.category} · {ago(p.lastVisit)}</div></div>
        </div>
      </div>
      <div className="px-5 md:px-6 py-3 border-t border-line bg-stone-50/50 flex flex-wrap gap-2">
        {qa.filter((x) => x[3] !== false).map(([l, icon, fn], i) => <Button key={l} size="sm" variant={i === 0 ? 'primary' : 'secondary'} icon={icon} onClick={fn}>{l}</Button>)}
      </div>
    </Card>
  )
}

// ---------------- Charts helpers ----------------
function ChartTip({ active, payload, label, unit }: { active?: boolean; payload?: { value: number }[]; label?: string; unit?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-surface rounded-xl shadow-pop border border-line px-3 py-2 text-[12px]">
      <div className="text-muted">{label && fmtDate(label, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
      <div className="font-semibold tabular-nums text-ink">{payload[0].value} {unit}</div>
    </div>
  )
}
function Sparkline({ data, id, color = 'var(--brand)' }: { data: { date: string; value: number }[]; id: string; color?: string }) {
  return (
    <ResponsiveContainer width="100%" height={48}>
      <AreaChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.25} /><stop offset="100%" stopColor={color} stopOpacity={0} /></linearGradient></defs>
        <YAxis hide domain={['dataMin', 'dataMax']} />
        <Area type="monotone" dataKey="value" stroke={color} strokeWidth={1.75} fill={`url(#${id})`} dot={false} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

// ---------------- Overview ----------------
const VITAL_ICONS: Record<string, ReactNode> = { weight: <Scale />, systolic: <Gauge />, heartRate: <HeartPulse />, spo2: <Wind />, glucose: <Droplet />, steps: <Footprints /> }
function Overview({ p, r, rxs, upcoming, onTab }: { p: Patient; r: Records; rxs: Rx[]; upcoming: Records['appointments']; onTab: (t: Tab) => void }) {
  const tr = rpmFor(p.id).trackers
  const lists = useClinicalLists(p.id)
  const meds = lists.meds.filter((m) => m.status === 'active')
  const problems = lists.problems.filter((x) => x.status !== 'resolved')
  void rxs
  return (
    <div className="grid xl:grid-cols-3 gap-5">
      <div className="xl:col-span-2 space-y-5 min-w-0">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {(Object.keys(tr) as (keyof typeof tr)[]).map((k) => {
            const t = tr[k]
            const last = t.data[t.data.length - 1].value
            const prev = t.data[t.data.length - 8].value
            const delta = Math.round((last - prev) * 10) / 10
            const out = last > t.max || last < t.min
            return (
              <Card key={k} className={cn('p-4', out && 'ring-1 ring-rose-200')}>
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] text-muted flex items-center gap-1.5 [&>svg]:size-3.5">{VITAL_ICONS[k]}{t.label}</span>
                  {out && <span className="size-2 rounded-full bg-rose-500 animate-pulse" title="Out of range" />}
                </div>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="text-[22px] font-semibold tabular-nums tracking-tight">{k === 'steps' ? last.toLocaleString('en-IN') : last}</span>
                  <span className="text-[12px] text-muted">{t.unit}</span>
                  <span className={cn('ml-auto text-[11.5px] font-semibold tabular-nums', delta === 0 ? 'text-muted' : out ? 'text-rose-600' : 'text-muted')}>{delta > 0 ? '▲' : delta < 0 ? '▼' : ''} {Math.abs(delta)}</span>
                </div>
                <Sparkline data={t.data} id={`sp-${k}`} color={out ? '#e5484d' : 'var(--brand)'} />
                <div className="text-[11px] text-muted">30 days · target {t.min}–{t.max}</div>
              </Card>
            )
          })}
        </div>
        <AISummary p={p} />
        <ClinicianGoalsCard patientId={p.id} patientName={p.name} />
        <div className="grid md:grid-cols-2 gap-5">
          <Card>
            <CardHeader title="Active problems" icon={<ClipboardList />} subtitle={`${problems.length} on problem list`} action={<button onClick={() => onTab('lists')} className="text-[12.5px] font-medium text-brand cursor-pointer">Manage</button>} />
            <div className="px-5 pb-5 space-y-2">
              {problems.map((c) => (
                <div key={c.id} className="flex items-center gap-3 py-1.5">
                  <span className={cn('size-2 rounded-full shrink-0', c.status === 'active' ? 'bg-amber-500' : 'bg-brand')} />
                  <span className="flex-1 text-[13.5px] font-medium">{c.name}</span>
                  <span className="text-[11.5px] font-mono text-muted">{c.icd}</span>
                </div>
              ))}
              {!problems.length && <p className="text-[13px] text-muted">No active problems recorded.</p>}
            </div>
          </Card>
          <Card>
            <CardHeader title="Current medications" icon={<Pill />} subtitle={`${meds.length} active`} action={<button onClick={() => onTab('lists')} className="text-[12.5px] font-medium text-brand cursor-pointer">View all</button>} />
            <div className="px-5 pb-5 divide-y divide-line">
              {meds.slice(0, 5).map((m) => (
                <div key={m.id} className="py-2"><div className="text-[13.5px] font-medium">{m.drug}</div><div className="text-[12px] text-muted">{m.dose} · {m.freq}</div></div>
              ))}
            </div>
          </Card>
        </div>
      </div>
      <div className="space-y-5 min-w-0">
        <Card>
          <CardHeader title="Upcoming appointments" icon={<CalendarPlus />} />
          <div className="px-5 pb-5 space-y-2">
            {upcoming.slice(0, 4).map((a) => (
              <div key={a.id} className="flex items-center gap-3 p-3 rounded-xl border border-line">
                <div className="w-12 text-center shrink-0"><div className="text-[10.5px] uppercase font-semibold text-brand">{fmtDay(a.start).split(' ')[0]}</div><div className="text-[13px] font-semibold tabular-nums">{fmtTime(a.start)}</div></div>
                <div className="min-w-0 flex-1"><div className="text-[13px] font-medium truncate">{a.reason}</div><div className="text-[12px] text-muted truncate">{provName(a.providerId)}</div></div>
                {a.mode === 'video' ? <Video className="size-4 text-ai" /> : <Stethoscope className="size-4 text-brand" />}
              </div>
            ))}
            {!upcoming.length && <p className="text-[13px] text-muted">No upcoming appointments.</p>}
          </div>
        </Card>
        <Card>
          <CardHeader title="Care team" icon={<Users />} />
          <div className="px-5 pb-5 space-y-3">
            {[{ name: provName(p.provider), role: 'Primary provider' }, ...CARE_TEAM.filter((c) => c.name !== provName(p.provider)).slice(0, 3)].map((c) => (
              <div key={c.name} className="flex items-center gap-3"><Avatar name={c.name} size={32} /><div className="min-w-0"><div className="text-[13px] font-medium truncate">{c.name}</div><div className="text-[12px] text-muted">{c.role}</div></div></div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Recent labs" icon={<FlaskConical />} action={<button onClick={() => onTab('labs')} className="text-[12.5px] font-medium text-brand cursor-pointer">Open</button>} />
          <div className="px-5 pb-5 divide-y divide-line">
            {r.labs.slice(0, 4).map((l) => <div key={l.id} className="flex items-center justify-between py-2 text-[13px]"><span>{l.name}</span><span className={cn('tabular-nums font-medium', l.flag === 'high' && 'text-rose-600')}>{l.value} <span className="text-muted font-normal">{l.unit}</span></span></div>)}
          </div>
        </Card>
      </div>
    </div>
  )
}

function AISummary({ p }: { p: Patient }) {
  const toast = useToast()
  const [s, setS] = useState<Awaited<ReturnType<typeof aiPatientSummary>> | null>(null)
  const [loading, setLoading] = useState(true)
  const [state, setState] = useState<'pending' | 'accepted' | 'rejected'>('pending')
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const gen = async () => { setLoading(true); setState('pending'); const r = await aiPatientSummary(p.name, p.conditions); setS(r); setText(r.summary); setLoading(false) }
  useEffect(() => { gen() }, [p.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (state === 'rejected') return (
    <Card className="p-4 flex items-center justify-between text-[13px] text-muted"><span className="flex items-center gap-2"><Sparkles className="size-4 text-ai" /> AI summary dismissed — feedback recorded for model quality.</span><Button size="sm" variant="ghost" onClick={gen}>Regenerate</Button></Card>
  )
  return (
    <Card className="ai-border overflow-hidden">
      <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="size-8 rounded-lg ai-gradient text-white grid place-items-center"><Sparkles className="size-4" /></span>
          <div><h3 className="font-semibold text-[15px]">Patient summary</h3><p className="text-[12.5px] text-muted">{loading ? 'Reading chart, RPM data and labs…' : `Synthesised from ${s?.sources} sources · just now`}</p></div>
        </div>
        <div className="flex items-center gap-2"><AIBadge />{!loading && s && <Confidence value={s.confidence} />}</div>
      </div>
      <div className="px-5 pb-5">
        {loading ? <div className="space-y-2"><Skeleton className="h-3.5 w-full" /><Skeleton className="h-3.5 w-11/12" /><Skeleton className="h-3.5 w-4/5" /><div className="flex gap-2 pt-2"><Skeleton className="h-14 flex-1" /><Skeleton className="h-14 flex-1" /><Skeleton className="h-14 flex-1" /></div></div> : s && (
          <>
            {editing ? <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-[120px]" /> : <p className="text-[14px] leading-relaxed text-ink/90">{text}</p>}
            <div className="grid md:grid-cols-3 gap-2 mt-4">
              {s.points.map((pt) => (
                <div key={pt.label} className={cn('rounded-xl p-3 border', pt.tone === 'danger' ? 'bg-rose-50/60 border-rose-100' : pt.tone === 'warning' ? 'bg-amber-50/60 border-amber-100' : 'bg-sky-50/60 border-sky-100')}>
                  <div className={cn('text-[13px] font-semibold', pt.tone === 'danger' ? 'text-rose-700' : pt.tone === 'warning' ? 'text-amber-800' : 'text-sky-800')}>{pt.label}</div>
                  <div className="text-[12px] text-muted mt-0.5">{pt.detail}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {state === 'accepted' ? <Badge tone="success"><CheckCircle2 className="size-3" /> Accepted into chart by Dr. Ananya Sharma</Badge> : <>
                <Button size="sm" icon={<Check className="size-3.5" />} onClick={() => { setState('accepted'); setEditing(false); toast.success('Summary accepted and filed to chart · audit logged') }}>Accept</Button>
                <Button size="sm" variant="secondary" icon={<Pencil className="size-3.5" />} onClick={() => setEditing((e) => !e)}>{editing ? 'Done editing' : 'Modify'}</Button>
                <Button size="sm" variant="ghost" icon={<X className="size-3.5" />} onClick={() => setState('rejected')}>Reject</Button>
              </>}
              <button onClick={gen} className="ml-auto inline-flex items-center gap-1 text-[12.5px] text-muted hover:text-ink cursor-pointer"><RefreshCw className="size-3.5" /> Regenerate</button>
            </div>
            <HumanReviewNote className="mt-3" />
          </>
        )}
      </div>
    </Card>
  )
}

// ---------------- Encounters ----------------
const GENERIC_SOAP = {
  S: 'Patient reviewed for routine follow-up. Reports good adherence and no new symptoms. Home readings shared via app.',
  O: 'BP 132/80, HR 76, SpO₂ 97%. Examination unremarkable. Home BP log reviewed — 7-day average within target.',
  A: 'Condition stable on current therapy.',
  P: 'Continue current medications. Labs before next review. Follow-up in 6–8 weeks or sooner if symptoms change.',
}
function Encounters({ notes, onNew }: { notes: Note[]; onNew: () => void }) {
  const [open, setOpen] = useState<string | null>(notes[0]?.id ?? null)
  return (
    <Card>
      <CardHeader title="Encounters & clinical notes" subtitle="SOAP notes, consultation notes and AI Scribe drafts" icon={<FileText />} action={<Button size="sm" icon={<Plus className="size-4" />} onClick={onNew}>New note</Button>} />
      <div className="px-5 pb-5">
        <ol className="relative border-l border-line ml-3">
          {notes.map((n) => {
            const soap = n.soap ?? GENERIC_SOAP
            const isOpen = open === n.id
            return (
              <li key={n.id} className="pl-6 pb-5 last:pb-0 relative">
                <span className={cn('absolute -left-[7px] top-1.5 size-3.5 rounded-full ring-4 ring-surface', n.signed ? 'bg-brand' : 'bg-amber-400')} />
                <button onClick={() => setOpen(isOpen ? null : n.id)} className="w-full text-left cursor-pointer group">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[14px] group-hover:text-brand">{n.title}</span>
                    <Badge>{n.type}</Badge>
                    {n.ai && <AIBadge>AI Scribe</AIBadge>}
                    {n.signed ? <Badge tone="success"><Check className="size-3" />Signed</Badge> : <Badge tone="warning">Draft</Badge>}
                    <ChevronDown className={cn('size-4 text-muted ml-auto transition', isOpen && 'rotate-180')} />
                  </div>
                  <div className="text-[12.5px] text-muted mt-0.5">{fmtDate(n.date, { day: 'numeric', month: 'short', year: 'numeric' })} · {fmtTime(n.date)} · {provName(n.provider)}</div>
                </button>
                {isOpen && (
                  <div className="mt-3 grid md:grid-cols-2 gap-3 animate-fade-up">
                    {(['S', 'O', 'A', 'P'] as const).map((k) => (
                      <div key={k} className="rounded-xl border border-line p-3.5 bg-stone-50/40">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-brand mb-1">{{ S: 'Subjective', O: 'Objective', A: 'Assessment', P: 'Plan' }[k]}</div>
                        <p className="text-[13px] leading-relaxed whitespace-pre-line">{soap[k]}</p>
                      </div>
                    ))}
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      </div>
    </Card>
  )
}
function NoteModal({ open, onClose, p, onSaved }: { open: boolean; onClose: () => void; p: Patient; onSaved: (n: Note) => void }) {
  const toast = useToast()
  const tpls = Object.keys(NOTE_TEMPLATES) as (keyof typeof NOTE_TEMPLATES)[]
  const [tpl, setTpl] = useState(tpls[0])
  const [title, setTitle] = useState('')
  const [soap, setSoap] = useState(NOTE_TEMPLATES[tpls[0]])
  const [busy, setBusy] = useState<'draft' | 'sign' | null>(null)
  useEffect(() => { if (open) { setTpl(tpls[0]); setSoap(NOTE_TEMPLATES[tpls[0]]); setTitle('') } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (sign: boolean) => {
    setBusy(sign ? 'sign' : 'draft')
    const offline = isOffline()
    if (offline) enqueue({ kind: 'note', label: `${sign ? 'Signed note' : 'Draft note'} · ${title || tpl}`, patientId: p.id, priority: 'clinical' })
    const r = offline ? { id: `n-local-${Date.now()}` } : await saveNote(p.id)
    setBusy(null)
    if (offline) { onSaved({ id: r.id, patientId: p.id, date: new Date().toISOString(), provider: 'p1', type: tpl.includes('text') ? 'Advice note' : 'SOAP note', title: title || tpl, ai: false, signed: sign, soap } as Note); toast.info('Note saved on this device · syncs first when you reconnect'); onClose(); return }
    onSaved({ id: r.id, patientId: p.id, date: new Date().toISOString(), provider: 'p1', type: tpl.includes('text') ? 'Advice note' : 'SOAP note', title: title || tpl, ai: false, signed: sign, soap } as Note)
    toast.success(sign ? 'Note signed and filed to encounter' : 'Draft saved')
    onClose()
  }
  return (
    <Modal open={open} onClose={onClose} size="lg" title="New clinical note" subtitle={`${p.name} · standalone note (no encounter required)`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="secondary" loading={busy === 'draft'} onClick={() => save(false)}>Save draft</Button><Button loading={busy === 'sign'} icon={<Check className="size-4" />} onClick={() => save(true)}>Sign note</Button></>}>
      <div className="grid sm:grid-cols-2 gap-4 mb-4">
        <Field label="Template"><Select value={tpl} onChange={(e) => { const t = e.target.value as typeof tpl; setTpl(t); setSoap(NOTE_TEMPLATES[t]) }}>{tpls.map((t) => <option key={t}>{t}</option>)}</Select></Field>
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tpl} /></Field>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        {(['S', 'O', 'A', 'P'] as const).map((k) => (
          <Field key={k} label={{ S: 'Subjective', O: 'Objective', A: 'Assessment', P: 'Plan' }[k]}><Textarea value={soap[k]} onChange={(e) => setSoap((s) => ({ ...s, [k]: e.target.value }))} className="min-h-[110px] text-[13px]" /></Field>
        ))}
      </div>
    </Modal>
  )
}

// ---------------- Prescriptions ----------------
function Prescriptions({ rxs, onNew }: { rxs: Rx[]; onNew: () => void }) {
  const toast = useToast()
  const [show, setShow] = useState<'active' | 'past'>('active')
  const list = rxs.filter((r) => (show === 'active' ? r.status === 'active' : r.status !== 'active'))
  return (
    <Card>
      <CardHeader title="Prescriptions" subtitle="e-Prescriptions are signed digitally and sent to the patient app and chosen pharmacy" icon={<Pill />}
        action={<div className="flex items-center gap-2"><Segmented value={show} onChange={setShow} options={[{ id: 'active', label: 'Active' }, { id: 'past', label: 'Past' }]} /><Button size="sm" icon={<Plus className="size-4" />} onClick={onNew}>New e-Rx</Button></div>} />
      <div className="px-5 pb-5 space-y-4">
        {!list.length && <EmptyState icon={<Pill />} title={`No ${show} prescriptions`} />}
        {list.map((rx) => (
          <div key={rx.id} className="rounded-2xl border border-line overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 px-4 py-3 bg-stone-50/60 border-b border-line">
              <span className="font-mono text-[12.5px] font-medium">{rx.id.toUpperCase()}</span>
              <StatusBadge status={rx.status} />
              <span className="text-[12.5px] text-muted">{fmtDate(rx.date)} · {provName(rx.provider)}</span>
              <div className="ml-auto flex gap-1">
                <Button size="sm" variant="ghost" icon={<Download className="size-3.5" />} onClick={() => toast.success('Prescription PDF downloaded')}>PDF</Button>
                {rx.status === 'active' && <Button size="sm" variant="ghost" icon={<RefreshCw className="size-3.5" />} onClick={() => toast.success('Renewal sent to patient app · 90-day supply')}>Renew</Button>}
              </div>
            </div>
            <div className="divide-y divide-line">
              {rx.items.map((i) => (
                <div key={i.drug} className="grid grid-cols-2 md:grid-cols-[2fr_1fr_1.4fr_1fr] gap-2 px-4 py-2.5 text-[13px]">
                  <div><span className="font-medium">{i.drug}</span> <span className="text-muted">{i.strength}</span></div>
                  <div className="text-muted md:text-ink">{i.dose}</div>
                  <div>{i.freq}</div>
                  <div className="text-muted">{i.duration}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

type RxItem = { drug: string; strength: string; dose: string; freq: string; duration: string; notes?: string }
const SEV_TONE = { major: 'danger', moderate: 'warning', minor: 'neutral' } as const
function RxModal({ open, onClose, p, current, onSigned }: { open: boolean; onClose: () => void; p: Patient; current: string[]; onSigned: (rx: Rx) => void }) {
  const toast = useToast()
  const lists = useClinicalLists(p.id)
  const activeMeds = useMemo(() => [...new Set([...lists.meds.filter((m) => m.status === 'active').map((m) => m.drug), ...current])], [lists.meds, current])
  const allergies = lists.allergies.map((a) => a.allergen)
  const egfr = p.conditions.some((c) => /CKD/i.test(c)) ? 48 : 74
  const [q, setQ] = useState('')
  const [drug, setDrug] = useState<(typeof DRUGS)[number] | null>(null)
  const [item, setItem] = useState<RxItem>({ drug: '', strength: '', dose: '1 tablet', freq: 'Once daily', duration: '30 days' })
  const [items, setItems] = useState<RxItem[]>([])
  const [checking, setChecking] = useState(false)
  const [alerts, setAlerts] = useState<SafetyAlert[]>([])
  const [ovr, setOvr] = useState<Record<string, { open: boolean; reason: string; comment: string }>>({})
  const [signed, setSigned] = useState(false)
  const [busy, setBusy] = useState(false)
  const [overrides, setOverrides] = useState(0)
  useEffect(() => { if (open) { setQ(''); setDrug(null); setItems([]); setAlerts([]); setOvr({}); setSigned(false); setOverrides(0) } }, [open])
  // Re-run the safety check whenever the drug, strength, dose or frequency changes.
  const run = useRef(0)
  useEffect(() => {
    if (!drug) return
    const n = ++run.current
    setChecking(true)
    const t = setTimeout(async () => {
      const a = await drugSafetyCheck(item, { meds: [...activeMeds, ...items.map((i) => `${i.drug} ${i.strength}`)], allergies, egfr, age: p.age })
      if (n !== run.current) return
      setAlerts(a); setChecking(false)
      setOvr((o) => Object.fromEntries(a.map((x) => [x.id, o[x.id] ?? { open: false, reason: '', comment: '' }])))
    }, 250)
    return () => clearTimeout(t)
  }, [drug, item.strength, item.dose, item.freq]) // eslint-disable-line react-hooks/exhaustive-deps
  const matches = DRUGS.filter((d) => !q || (d.name + d.cls).toLowerCase().includes(q.toLowerCase())).slice(0, 6)
  const choose = (d: (typeof DRUGS)[number]) => { setDrug(d); setQ(''); setAlerts([]); setItem({ drug: d.name, strength: d.strengths[0], dose: d.name.includes('inhaler') ? '2 puffs' : '1 tablet', freq: 'Once daily', duration: '30 days' }) }
  const unresolved = alerts.filter((a) => a.severity === 'major' && !ovr[a.id]?.reason)
  const canAdd = !!drug && !checking && unresolved.length === 0
  const add = () => {
    const overridden = alerts.filter((a) => ovr[a.id]?.reason)
    overridden.forEach((a) => recordOverride(p.id, `${item.drug} ${item.strength}`, a, ovr[a.id].reason, ovr[a.id].comment))
    if (overridden.length) setOverrides((n) => n + overridden.length)
    setItems((x) => [...x, item]); setDrug(null); setAlerts([]); setOvr({})
  }
  return (
    <Modal open={open} onClose={onClose} size="lg" title="New e-prescription" subtitle={`${p.name} · ${p.age}${p.sex} · ${allergies.length ? `Allergies: ${allergies.join(', ')}` : 'NKDA'}`}
      footer={<>
        <span className="mr-auto text-[12.5px] text-muted">{items.length} item{items.length !== 1 && 's'}{overrides > 0 && ` · ${overrides} override${overrides > 1 ? 's' : ''} logged`} · signed as Dr. Ananya Sharma (NMC 11842)</span>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button disabled={!items.length || !signed} loading={busy} icon={<BadgeCheck className="size-4" />} onClick={async () => {
          setBusy(true)
          if (isOffline()) {
            enqueue({ kind: 'prescription', label: `e-Prescription · ${items.length} item${items.length > 1 ? 's' : ''}`, patientId: p.id, priority: 'clinical' })
            setBusy(false)
            onSigned({ id: `rx-local-${Date.now().toString(36)}`, patientId: p.id, date: new Date().toISOString(), provider: 'p1', status: 'active', items })
            toast.info('Signed on this device · sent to the pharmacy when you reconnect'); onClose(); return
          }
          const r = await signPrescription(p.id)
          setBusy(false)
          onSigned({ id: r.rxId.toLowerCase(), patientId: p.id, date: new Date().toISOString(), provider: 'p1', status: 'active', items })
          toast.success(`${r.rxId} signed · sent to ${r.sentTo}`)
          onClose()
        }}>Sign & send</Button>
      </>}>
      <div className="space-y-4">
        {!drug ? (
          <Field label="Search medication">
            <Input icon={<Search />} autoFocus placeholder="Drug name or class…" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="mt-2 rounded-xl border border-line divide-y divide-line overflow-hidden">
              {matches.map((d) => (
                <button key={d.name} onClick={() => choose(d)} className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-stone-50 cursor-pointer">
                  <span className="size-7 rounded-lg bg-brand-50 text-brand grid place-items-center"><Pill className="size-3.5" /></span>
                  <span className="flex-1"><span className="text-[13.5px] font-medium">{d.name}</span><span className="block text-[12px] text-muted">{d.cls} · {d.strengths.join(', ')}</span></span>
                  <ChevronRight className="size-4 text-stone-300" />
                </button>
              ))}
            </div>
          </Field>
        ) : (
          <div className="rounded-2xl border border-line p-4 space-y-3 animate-fade-up">
            <div className="flex items-center gap-2"><span className="font-semibold">{drug.name}</span><Badge>{drug.cls}</Badge><button onClick={() => { setDrug(null); setAlerts([]) }} className="ml-auto text-[12.5px] text-muted hover:text-ink cursor-pointer">Change</button></div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Field label="Strength"><Select value={item.strength} onChange={(e) => setItem({ ...item, strength: e.target.value })}>{drug.strengths.map((s) => <option key={s}>{s}</option>)}</Select></Field>
              <Field label="Dose"><Select value={item.dose} onChange={(e) => setItem({ ...item, dose: e.target.value })}>{['½ tablet', '1 tablet', '2 tablets', '1 capsule', '2 puffs', '5 mL'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
              <Field label="Frequency"><Select value={item.freq} onChange={(e) => setItem({ ...item, freq: e.target.value })}>{['Once daily', 'Once daily (morning)', 'Twice daily', 'Three times daily', 'At bedtime', 'As needed'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
              <Field label="Duration"><Select value={item.duration} onChange={(e) => setItem({ ...item, duration: e.target.value })}>{['5 days', '7 days', '14 days', '30 days', '90 days', 'Ongoing'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
            </div>
            {checking && <div className="flex items-center gap-2 text-[13px] text-muted"><Loader2 className="size-4 animate-spin" /> Checking allergies, {activeMeds.length + items.length} active medicines, duplicate therapy and dose range…</div>}
            {!checking && alerts.length === 0 && <div className="flex items-center gap-2 text-[13px] text-emerald-700"><CheckCircle2 className="size-4" /> No allergy, interaction, duplication or dose concerns</div>}
            {!checking && alerts.map((a) => {
              const o = ovr[a.id] ?? { open: false, reason: '', comment: '' }
              const set = (patch: Partial<typeof o>) => setOvr((x) => ({ ...x, [a.id]: { ...o, ...patch } }))
              return (
                <div key={a.id} className={cn('rounded-xl border', a.severity === 'major' ? 'border-rose-200 bg-rose-50/50' : a.severity === 'moderate' ? 'border-amber-200 bg-amber-50/50' : 'border-line bg-stone-50/50')}>
                  <div className="p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <AlertTriangle className={cn('size-4', a.severity === 'major' ? 'text-rose-600' : a.severity === 'moderate' ? 'text-amber-600' : 'text-muted')} />
                      <span className="text-[13.5px] font-semibold">{a.title}</span>
                      <Badge tone={SEV_TONE[a.severity]}>{a.severity}</Badge>
                      <span className="text-[11.5px] text-muted">{ALERT_TYPE_LABEL[a.type]}</span>
                      {o.reason && <Badge tone="neutral" className="ml-auto"><Check className="size-3" /> Reason given</Badge>}
                    </div>
                    {a.with && <div className="text-[12px] text-muted mt-1 pl-6">With {a.with}</div>}
                    <p className="text-[12.5px] text-ink/85 mt-1 pl-6">{a.detail}</p>
                    <p className="text-[12.5px] mt-1 pl-6"><span className="font-medium">Suggested:</span> {a.management}</p>
                    <div className="mt-2 pl-6 flex items-center gap-3">
                      <span className="text-[11.5px] text-muted">Evidence: {a.evidence}</span>
                      {!o.open && !o.reason && <button onClick={() => set({ open: true })} className="ml-auto text-[12.5px] font-medium text-ink/80 hover:text-ink underline underline-offset-2 cursor-pointer">Override{a.severity === 'major' ? ' (reason required)' : ''}</button>}
                    </div>
                  </div>
                  {(o.open || o.reason) && (
                    <div className="border-t border-line/70 px-3 py-3 pl-9 grid sm:grid-cols-2 gap-2">
                      <Select value={o.reason} onChange={(e) => set({ reason: e.target.value })}><option value="">Select override reason…</option>{OVERRIDE_REASONS.map((r) => <option key={r}>{r}</option>)}</Select>
                      <Input value={o.comment} onChange={(e) => set({ comment: e.target.value })} placeholder="Comment (optional)" />
                    </div>
                  )}
                </div>
              )
            })}
            {!checking && alerts.length > 0 && <div className="text-[11.5px] text-muted">Checked against {SAFETY_SOURCE.name} v{SAFETY_SOURCE.version} · {SAFETY_SOURCE.formulary} · {SAFETY_SOURCE.updated}. Overrides are written to the audit trail.</div>}
            <div className="flex items-center justify-end gap-3">
              {unresolved.length > 0 && !checking && <span className="text-[12px] text-rose-700">{unresolved.length > 1 ? `${unresolved.length} major alerts need` : 'Major alert needs'} an override reason</span>}
              <Button size="sm" disabled={!canAdd} icon={<Plus className="size-4" />} onClick={add}>Add to prescription</Button>
            </div>
          </div>
        )}
        {items.length > 0 && (
          <div className="rounded-2xl border border-line divide-y divide-line">
            {items.map((i, idx) => (
              <div key={idx} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                <Pill className="size-4 text-brand" /><span className="flex-1"><b className="font-medium">{i.drug} {i.strength}</b> · {i.dose} · {i.freq} · {i.duration}</span>
                <button onClick={() => setItems((x) => x.filter((_, j) => j !== idx))} className="p-1 text-muted hover:text-rose-600 cursor-pointer"><Trash2 className="size-4" /></button>
              </div>
            ))}
          </div>
        )}
        {items.length > 0 && <Field label="Prescriber e-signature"><SignaturePad onChange={setSigned} height={120} label="Sign to authorise" /></Field>}
      </div>
    </Modal>
  )
}

// ---------------- Labs ----------------
function Labs({ labs, onOrder }: { labs: Records['labs']; onOrder: () => void }) {
  const [sel, setSel] = useState(labs.find((l) => l.flag === 'high')?.name ?? labs[0]?.name)
  const lab = labs.find((l) => l.name === sel)
  const trend = LAB_TRENDS[sel ?? ''] ?? []
  const refNum = lab ? Number(lab.ref.replace(/[^\d.]/g, ' ').trim().split(/\s+/).pop()) : undefined
  return (
    <div className="grid xl:grid-cols-[1.2fr_1fr] gap-5">
      <Card className="overflow-hidden">
        <CardHeader title="Laboratory results" subtitle={`Latest panel · ${labs[0] ? fmtDate(labs[0].date) : ''} · Precision Labs (NABL)`} icon={<FlaskConical />} action={<Button size="sm" icon={<Plus className="size-4" />} onClick={onOrder}>Order lab</Button>} />
        <Table head={['Analyte', 'Result', 'Reference', 'Flag', '']}>
          {labs.map((l) => (
            <tr key={l.id} onClick={() => setSel(l.name)} className={cn('cursor-pointer', sel === l.name ? 'bg-brand-50/60' : 'hover:bg-stone-50/70')}>
              <Td className="font-medium">{l.name}</Td>
              <Td className={cn('tabular-nums font-semibold', l.flag === 'high' && 'text-rose-600')}>{l.value} <span className="font-normal text-muted">{l.unit}</span></Td>
              <Td className="text-muted tabular-nums">{l.ref}</Td>
              <Td>{l.flag === 'high' ? <Badge tone="danger">▲ High</Badge> : <Badge tone="success">Normal</Badge>}</Td>
              <Td><ChevronRight className={cn('size-4', sel === l.name ? 'text-brand' : 'text-stone-300')} /></Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card className="self-start">
        <CardHeader title={`${sel} trend`} subtitle={lab ? `Latest ${lab.value} ${lab.unit} · reference ${lab.ref}` : undefined} icon={<Activity />} />
        <div className="px-3 pb-5 h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend} margin={{ top: 10, right: 16, bottom: 0, left: -8 }}>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="date" tickFormatter={(d) => fmtDate(d, { month: 'short', year: '2-digit' })} tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} domain={['auto', 'auto']} />
              <Tooltip content={<ChartTip unit={lab?.unit} />} />
              {refNum !== undefined && !Number.isNaN(refNum) && <ReferenceLine y={refNum} stroke="#f5a524" strokeDasharray="4 4" label={{ value: 'ref', position: 'right', fontSize: 11, fill: '#f5a524' }} />}
              <Line type="monotone" dataKey="value" stroke="var(--brand)" strokeWidth={2} dot={{ r: 3.5, fill: 'white', strokeWidth: 2 }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  )
}
function LabOrderModal({ open, onClose, p }: { open: boolean; onClose: () => void; p: Patient }) {
  const toast = useToast()
  const [sel, setSel] = useState<string[]>([])
  const [home, setHome] = useState(true)
  const [urgent, setUrgent] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) setSel(['Renal function (RFT)', 'Electrolytes (Na, K, Cl)', 'NT-proBNP']) }, [open])
  return (
    <Modal open={open} onClose={onClose} title="Order lab tests" subtitle={`${p.name} · routed to Precision Labs`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!sel.length} loading={busy} onClick={async () => {
        setBusy(true); const r = await orderLab(p.id, sel); setBusy(false)
        toast.success(`${r.orderId} placed · ${sel.length} tests${home ? ' · home collection tomorrow 7–9 AM' : ''}`); onClose()
      }}>Place order</Button></>}>
      <div className="grid sm:grid-cols-2 gap-2">
        {LAB_PANELS.map((l) => (
          <label key={l} className={cn('flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer text-[13px]', sel.includes(l) ? 'border-brand bg-brand-50/60' : 'border-line hover:bg-stone-50')}>
            <input type="checkbox" checked={sel.includes(l)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, l] : s.filter((x) => x !== l)))} className="size-4 accent-[var(--brand)]" />{l}
          </label>
        ))}
      </div>
      <div className="mt-4 space-y-3 rounded-xl border border-line p-4">
        <Toggle checked={home} onChange={setHome} label="Home sample collection" description={`${p.city} · phlebotomist assigned automatically`} />
        <Toggle checked={urgent} onChange={setUrgent} label="Urgent (STAT)" description="Results within 4 hours, flagged to provider on arrival" />
      </div>
    </Modal>
  )
}

// ---------------- Documents ----------------
function Documents({ docs, onAdd }: { docs: Doc[]; onAdd: (d: Doc) => void }) {
  const toast = useToast()
  const [open, setOpen] = useState<Doc | null>(null)
  const [uploading, setUploading] = useState<string | null>(null)
  const [drag, setDrag] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  const upload = async (f?: File | null) => {
    if (!f) return
    setUploading(f.name)
    const d = await uploadDocument(f.name)
    setUploading(null)
    onAdd(d)
    toast.ai(`${f.name} uploaded · AI extracted 5 structured values for review`)
  }
  const extracts = open ? DOC_EXTRACTS[open.id] ?? [
    { field: 'Document type', value: 'Clinical report', confidence: 0.9 }, { field: 'Report date', value: fmtDate(open.date), confidence: 0.94 }, { field: 'Issuing facility', value: 'Meridian Central Lab', confidence: 0.81 },
    { field: 'Key finding', value: 'Within normal limits', confidence: 0.72 }, { field: 'Ordering clinician', value: 'Dr. Ananya Sharma', confidence: 0.88 },
  ] : []
  return (
    <div className="grid xl:grid-cols-[1fr_340px] gap-5">
      <Card className="overflow-hidden">
        <CardHeader title="Documents" subtitle="Reports, imaging and records — from patients, partner labs and the National Health ID network" icon={<FileText />} />
        <div className="divide-y divide-line border-t border-line">
          {uploading && <div className="flex items-center gap-3 px-5 py-3.5 bg-ai-50/40"><Loader2 className="size-5 text-ai animate-spin" /><div className="flex-1"><div className="text-[13.5px] font-medium">{uploading}</div><div className="text-[12px] text-ai">Uploading & extracting with AI…</div></div></div>}
          {docs.map((d) => (
            <button key={d.id} onClick={() => setOpen(d)} className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-stone-50/70 text-left cursor-pointer">
              <span className="size-10 rounded-xl bg-stone-100 grid place-items-center text-[10px] font-bold uppercase text-muted">{d.name.split('.').pop()}</span>
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] font-medium truncate">{d.name}</div>
                <div className="text-[12px] text-muted">{fmtDate(d.date)} · {d.size} · {d.source}</div>
              </div>
              {d.extracted ? <AIBadge>AI extracted</AIBadge> : <Badge>Image only</Badge>}
              <ChevronRight className="size-4 text-stone-300" />
            </button>
          ))}
        </div>
      </Card>
      <div onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files[0]) }} onClick={() => ref.current?.click()}
        className={cn('self-start rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition bg-surface', drag ? 'border-brand bg-brand-50' : 'border-stone-300 hover:border-brand-200')}>
        <input ref={ref} type="file" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
        <div className="mx-auto size-12 rounded-2xl bg-brand-50 text-brand grid place-items-center"><Upload className="size-5" /></div>
        <div className="mt-3 font-semibold text-[14px]">Upload document</div>
        <div className="text-[12.5px] text-muted mt-1">PDF, images or DICOM. AI extracts lab values, diagnoses and medications for clinician review.</div>
      </div>
      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''} subtitle={open ? `${open.source} · ${fmtDate(open.date)}` : undefined}
        footer={<><Button variant="ghost" icon={<Download className="size-4" />} className="mr-auto" onClick={() => toast.success('Download started')}>Original</Button><Button variant="secondary" onClick={() => setOpen(null)}>Reject</Button><Button icon={<Check className="size-4" />} onClick={() => { toast.success('Extracted values accepted into chart'); setOpen(null) }}>Accept values</Button></>}>
        {open && (
          <div className="space-y-5">
            <div className="h-44 rounded-2xl bg-gradient-to-br from-stone-100 to-stone-50 border border-line grid place-items-center relative overflow-hidden">
              <div className="w-28 h-36 bg-surface rounded-md shadow-card p-3 space-y-1.5">{Array.from({ length: 9 }).map((_, i) => <div key={i} className="h-1 rounded bg-stone-200" style={{ width: `${60 + ((i * 37) % 40)}%` }} />)}</div>
              <span className="absolute bottom-2 right-3 text-[11px] text-muted">Page 1 of 2</span>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2"><span className="text-[12px] font-semibold uppercase tracking-wider text-muted">Extracted values</span><AIBadge>Document AI</AIBadge></div>
              <div className="rounded-2xl border border-line divide-y divide-line">
                {extracts.map((x) => (
                  <div key={x.field} className="flex items-center gap-3 px-4 py-3">
                    <div className="flex-1 min-w-0"><div className="text-[12px] text-muted">{x.field}</div><div className="text-[13.5px] font-medium">{x.value}</div></div>
                    <Confidence value={x.confidence} />
                  </div>
                ))}
              </div>
              {!open.extracted && <p className="text-[12.5px] text-muted mt-2">DICOM imaging: values derived from attached radiology report.</p>}
            </div>
            <HumanReviewNote />
          </div>
        )}
      </Drawer>
    </div>
  )
}

// ---------------- Monitoring ----------------
function Monitoring({ p, onEnroll }: { p: Patient; onEnroll: () => Promise<void> }) {
  const nav = useNavigate()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const alerts = RPM_ALERTS.filter((a) => a.patientId === p.id)
  const tr = rpmFor(p.id).trackers
  if (!p.rpm) return (
    <Card><EmptyState icon={<HeartPulse />} title="Not enrolled in remote monitoring" body="Enrol to stream BP, weight, SpO₂ and glucose from connected devices with AI early-warning alerts." action={<Button loading={busy} onClick={async () => { setBusy(true); await onEnroll(); setBusy(false); toast.success('Enrolled in RPM · device kit dispatched') }}>Enrol in RPM</Button>} /></Card>
  )
  return (
    <div className="grid lg:grid-cols-3 gap-5">
      <Card className="lg:col-span-2 overflow-hidden">
        <div className="p-5 bg-panel text-white grain relative">
          <div className="flex flex-wrap items-center gap-2"><HeartPulse className="size-5" /><span className="font-semibold">{rpmFor(p.id).plan}</span><Badge tone="dark" className="!bg-white/10 !ring-white/15">Enrolled {fmtDate(rpmFor(p.id).enrolled)}</Badge></div>
          <div className="mt-2 text-[13px] text-white/60">Devices: {rpmFor(p.id).devices.join(' · ')}</div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <div><div className="font-display text-3xl font-semibold tabular-nums">92%</div><div className="text-[12px] text-white/55">Adherence (30 d)</div></div>
            <div><div className="font-display text-3xl font-semibold tabular-nums">29/30</div><div className="text-[12px] text-white/55">Days with readings</div></div>
            <div><div className="font-display text-3xl font-semibold tabular-nums">{alerts.length || 1}</div><div className="text-[12px] text-white/55">Open alerts</div></div>
          </div>
        </div>
        <div className="p-5 grid sm:grid-cols-2 gap-4">
          {(['weight', 'heartRate', 'systolic', 'spo2'] as const).map((k) => (
            <div key={k} className="rounded-xl border border-line p-3">
              <div className="flex items-center justify-between text-[12.5px]"><span className="text-muted">{tr[k].label}</span><span className="font-semibold tabular-nums">{tr[k].data[29].value} {tr[k].unit}</span></div>
              <Sparkline data={tr[k].data} id={`mon-${k}`} />
            </div>
          ))}
        </div>
        <div className="px-5 pb-5"><Button icon={<ExternalLink className="size-4" />} onClick={() => nav(`/app/monitoring/${p.id}`)}>Open monitoring workspace</Button></div>
      </Card>
      <Card className="self-start">
        <CardHeader title="Alerts" icon={<AlertTriangle />} />
        <div className="px-5 pb-5 space-y-2">
          {!alerts.length && <p className="text-[13px] text-muted py-2">No open alerts — all readings within personal thresholds.</p>}
          {alerts.map((a) => (
            <div key={a.id} className={cn('rounded-xl p-3 border', a.severity === 'critical' ? 'bg-rose-50/60 border-rose-200' : 'bg-amber-50/60 border-amber-200')}>
              <div className="flex items-center gap-2"><StatusBadge status={a.severity} /><span className="text-[13px] font-semibold">{a.metric}</span>{a.ai && <AIBadge className="ml-auto">Predictive</AIBadge>}</div>
              <p className="text-[12.5px] mt-1">{a.detail}</p>
              <div className="text-[11.5px] text-muted mt-1">{ago(a.at)}{a.ai && 'confidence' in a && a.confidence ? ` · ${Math.round(a.confidence * 100)}% confidence` : ''}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

// ---------------- Billing ----------------
function Billing({ invoices, onChange, statusOnly }: { invoices: Records['invoices']; onChange: (i: Records['invoices'][number]) => void; statusOnly: boolean }) {
  const nav = useNavigate()
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  // Nurses see whether each bill is paid — never amounts, balances or payment actions.
  if (statusOnly) {
    const open = invoices.filter((i) => i.status === 'due' || i.status === 'overdue' || i.status === 'partial').length
    return (
      <Card className="overflow-hidden">
        <CardHeader title="Payment status" subtitle={open ? `${open} bill${open > 1 ? 's' : ''} awaiting payment · patient pays online or at the billing counter` : 'All bills settled'} icon={<Receipt />}
          action={<Badge tone="neutral">View only</Badge>} />
        {!invoices.length ? <EmptyState icon={<Receipt />} title="No bills yet" body="Bills appear here after consultations, labs or subscriptions." /> : (
          <Table head={['Visit', 'Date', 'Paid via', 'Payment status']}>
            {invoices.map((i) => (
              <tr key={i.id}>
                <Td><div className="max-w-[320px] text-[13px]">{i.items.map((x) => x.label).join(', ')}</div><div className="text-[11.5px] text-muted font-mono">{i.id}</div></Td>
                <Td className="whitespace-nowrap">{fmtDate(i.date)}</Td>
                <Td className="text-[13px] text-muted whitespace-nowrap">{i.method ?? '—'}</Td>
                <Td><StatusBadge status={i.status} /></Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    )
  }
  const total = (i: Records['invoices'][number]) => i.items.reduce((s, x) => s + x.amount, 0) - i.discount + i.tax
  const due = invoices.filter((i) => i.status === 'due' || i.status === 'overdue').reduce((s, i) => s + total(i), 0)
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Invoices & payments" subtitle={due ? <>Outstanding balance <b className="text-rose-600 tabular-nums">{money(due)}</b></> : 'No outstanding balance'} icon={<Receipt />} action={<Button size="sm" variant="secondary" onClick={() => nav('/app/billing')}>Billing workspace</Button>} />
      {!invoices.length ? <EmptyState icon={<Receipt />} title="No invoices yet" body="Invoices appear here after consultations, labs or subscriptions." /> : (
        <Table head={['Invoice', 'Date', 'Items', 'Discount', 'Total', 'Method', 'Status', '']}>
          {invoices.map((i) => (
            <tr key={i.id}>
              <Td className="font-mono text-[12.5px] whitespace-nowrap">{i.id}</Td>
              <Td className="whitespace-nowrap">{fmtDate(i.date)}</Td>
              <Td><div className="max-w-[280px] text-[13px]">{i.items.map((x) => x.label).join(', ')}</div></Td>
              <Td className="tabular-nums text-emerald-700">{i.discount ? `−${money(i.discount)}` : '—'}</Td>
              <Td className="tabular-nums font-semibold whitespace-nowrap">{money(total(i))}</Td>
              <Td className="text-[13px] text-muted whitespace-nowrap">{i.method ?? '—'}</Td>
              <Td><StatusBadge status={i.status} /></Td>
              <Td>{(i.status === 'due' || i.status === 'overdue') && <Button size="sm" variant="secondary" loading={busy === i.id} onClick={async () => { setBusy(i.id); const r = await api.recordOfflinePayment(i.id, 'Cash'); setBusy(null); onChange(r); toast.success(`${money(total(i))} recorded as cash payment`) }}>Record payment</Button>}</Td>
            </tr>
          ))}
        </Table>
      )}
    </Card>
  )
}

// ---------------- Referrals ----------------
function Referrals({ list, onNew }: { list: Records['referrals']; onNew: () => void }) {
  const nav = useNavigate()
  return (
    <Card>
      <CardHeader title="Referrals & care journeys" icon={<Send />} action={<Button size="sm" icon={<Plus className="size-4" />} onClick={onNew}>New referral</Button>} />
      <div className="px-5 pb-5 space-y-3">
        {!list.length && <EmptyState icon={<Send />} title="No referrals" body="Refer to an internal specialist or partner facility — records are shared via the National Health ID." />}
        {list.map((r) => {
          const done = r.steps.filter((s) => s.done).length
          return (
            <button key={r.id} onClick={() => nav('/app/referrals')} className="w-full text-left rounded-2xl border border-line p-4 hover:border-stone-300 hover:shadow-card transition cursor-pointer">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[14px]">{r.specialty}</span><span className="text-muted text-[13px]">→ {r.to} · {r.facility}</span>
                <span className="ml-auto flex gap-1.5"><StatusBadge status={r.urgency} /><StatusBadge status={r.stage} /></span>
              </div>
              <p className="text-[13px] text-muted mt-1">{r.reason}</p>
              <div className="mt-3 flex items-center gap-1">{r.steps.map((s) => <span key={s.label} title={s.label} className={cn('h-1.5 flex-1 rounded-full', s.done ? 'bg-brand' : 'bg-stone-200')} />)}</div>
              <div className="mt-1.5 text-[12px] text-muted flex justify-between"><span>{r.steps[done - 1]?.label ?? 'Created'}</span><span>Coordinator: {r.coordinator}</span></div>
            </button>
          )
        })}
      </div>
    </Card>
  )
}

// ---------------- Questionnaires ----------------
function Questionnaires({ p }: { p: Patient }) {
  const toast = useToast()
  const [results, setResults] = useState(QUESTIONNAIRE_RESULTS.map((r) => ({ ...r })))
  const [busy, setBusy] = useState<string | null>(null)
  return (
    <div className="grid xl:grid-cols-[1.3fr_1fr] gap-5">
      <Card>
        <CardHeader title="Patient-reported outcomes" subtitle="Validated scores tracked over time" icon={<ListChecks />} />
        <div className="px-5 pb-5 space-y-3">
          {results.map((r) => (
            <div key={r.id} className="rounded-xl border border-line p-4">
              <div className="flex items-center gap-2"><span className="font-semibold text-[14px]">{r.name}</span><StatusBadge status={r.status === 'completed' ? 'completed' : 'requested'} /><span className="ml-auto text-[12px] text-muted">{r.status === 'completed' ? fmtDate(r.date) : `Sent ${ago(r.date)}`}</span></div>
              {r.status === 'completed' ? (
                <div className="mt-3 flex items-center gap-4">
                  <div className="font-display text-3xl font-semibold tabular-nums">{r.score}<span className="text-[14px] text-muted font-sans font-normal">/{r.max}</span></div>
                  <div className="flex-1"><Progress value={(r.score / r.max) * 100} /><div className="mt-1.5 flex justify-between text-[12px]"><span className="text-muted">{r.band}</span><span className={cn('font-semibold', (r.name === 'PHQ-9' ? r.trend < 0 : r.trend > 0) ? 'text-emerald-600' : 'text-rose-600')}>{r.trend > 0 ? '▲' : '▼'} {Math.abs(r.trend)} vs last</span></div></div>
                </div>
              ) : <p className="text-[13px] text-muted mt-2">Awaiting response from {p.name.split(' ')[0]} · reminder in 48 h</p>}
            </div>
          ))}
        </div>
      </Card>
      <Card className="self-start">
        <CardHeader title="Assign questionnaire" subtitle="Sent to patient app with push & SMS" icon={<ClipboardList />} />
        <div className="px-5 pb-5 divide-y divide-line">
          {QUESTIONNAIRES.map((q) => (
            <div key={q.id} className="flex items-center gap-3 py-3">
              <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium">{q.name}</div><div className="text-[12px] text-muted truncate">{q.full} · {q.items} items · ~{q.minutes} min</div></div>
              <Button size="sm" variant="secondary" loading={busy === q.id} onClick={async () => {
                setBusy(q.id); await assignQuestionnaire(p.id, q.name); setBusy(null)
                setResults((r) => [{ id: `qr${Date.now()}`, name: q.name, date: new Date().toISOString(), score: 0, max: 0, band: '', trend: 0, status: 'sent' }, ...r])
                toast.success(`${q.name} sent to ${p.name.split(' ')[0]}`)
              }}>Assign</Button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

// ---------------- Settings ----------------
function Settings({ p, onSaved }: { p: Patient; onSaved: (p: Patient) => void }) {
  const toast = useToast()
  const nav = useNavigate()
  const [cat, setCat] = useState(p.category)
  const [prov, setProv] = useState(p.provider)
  const [fb, setFb] = useState({ survey: true, nps: true, rating: true, channel: 'app' })
  const [busy, setBusy] = useState<string | null>(null)
  const [del, setDel] = useState(false)
  const [confirm, setConfirm] = useState('')
  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <Card>
        <CardHeader title="Care assignment" icon={<Stethoscope />} />
        <div className="px-5 pb-5 space-y-4">
          <Field label="Patient category"><Select value={cat} onChange={(e) => setCat(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Assigned provider"><Select value={prov} onChange={(e) => setProv(e.target.value)}>{PROVIDERS.map((x) => <option key={x.id} value={x.id}>{x.name} — {x.department}</option>)}</Select></Field>
          <div className="flex justify-end"><Button loading={busy === 'care'} onClick={async () => { setBusy('care'); onSaved(await api.updatePatient(p.id, { category: cat, provider: prov })); setBusy(null); toast.success('Care assignment updated · patient notified') }}>Save changes</Button></div>
        </div>
      </Card>
      <Card>
        <CardHeader title="Feedback settings" subtitle="What this patient is asked after each visit" icon={<MessageSquareText />} />
        <div className="px-5 pb-5 space-y-4">
          <Toggle checked={fb.survey} onChange={(v) => setFb({ ...fb, survey: v })} label="Post-visit survey" description="Short 3-question survey after each consultation" />
          <Toggle checked={fb.nps} onChange={(v) => setFb({ ...fb, nps: v })} label="Net Promoter Score" description="Quarterly 'how likely to recommend' question" />
          <Toggle checked={fb.rating} onChange={(v) => setFb({ ...fb, rating: v })} label="Provider rating" description="Star rating shown on public provider profile" />
          <Field label="Channel"><Select value={fb.channel} onChange={(e) => setFb({ ...fb, channel: e.target.value })}><option value="app">Patient app (push)</option><option value="sms">SMS</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option></Select></Field>
          <div className="flex justify-end"><Button variant="secondary" loading={busy === 'fb'} onClick={async () => { setBusy('fb'); await savePatientSettings(p.id); setBusy(null); toast.success('Feedback preferences saved') }}>Save</Button></div>
        </div>
      </Card>
      <ConsentCard p={p} />
      <Card>
        <CardHeader title="Export record" subtitle="Full longitudinal record for the patient or another facility" icon={<Download />} />
        <div className="px-5 pb-5 flex flex-wrap items-center gap-3">
          <Button variant="secondary" icon={<Download className="size-4" />} loading={busy === 'exp'} onClick={async () => {
            setBusy('exp'); const r = await exportRecord(p.id); setBusy(null)
            const blob = new Blob([JSON.stringify({ resourceType: 'Bundle', type: 'collection', meta: { generated: new Date().toISOString(), source: 'Meridian SOH' }, entry: [{ resource: { resourceType: 'Patient', id: p.id, identifier: [{ system: 'MRN', value: p.mrn }, ...(p.nhid ? [{ system: 'NHID', value: p.nhid }] : [])], name: [{ text: p.name }], gender: p.sex === 'F' ? 'female' : 'male', telecom: [{ system: 'phone', value: p.phone }, { system: 'email', value: p.email }] } }, ...p.conditions.map((c) => ({ resource: { resourceType: 'Condition', code: { text: c, coding: [{ system: 'ICD-10', code: ICD_GUESS[c] }] } } })), ...p.allergies.map((a) => ({ resource: { resourceType: 'AllergyIntolerance', code: { text: a } } }))] }, null, 2)], { type: 'application/fhir+json' })
            const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${p.mrn}-record.json`; a.click()
            toast.success(`Record exported as ${r.format} · logged to audit`)
          }}>Export (FHIR R4)</Button>
          <Button variant="ghost" icon={<Mail className="size-4" />} onClick={() => toast.success(`Secure download link emailed to ${p.email}`)}>Email to patient</Button>
        </div>
      </Card>
      <Card className="border-rose-200">
        <CardHeader title={<span className="text-rose-700">Danger zone</span>} icon={<ShieldAlert />} />
        <div className="px-5 pb-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div><div className="text-sm font-medium">{p.status === 'disabled' ? 'Re-enable patient' : 'Disable patient'}</div><div className="text-[13px] text-muted">Revokes portal & app access. Records are retained.</div></div>
            <Button variant="secondary" loading={busy === 'dis'} onClick={async () => { setBusy('dis'); onSaved(await api.updatePatient(p.id, { status: p.status === 'disabled' ? 'active' : 'disabled' })); setBusy(null); toast.success(p.status === 'disabled' ? 'Patient re-enabled' : 'Patient disabled · sessions revoked') }}>{p.status === 'disabled' ? 'Enable' : 'Disable'}</Button>
          </div>
          <div className="flex items-center justify-between gap-4">
            <div><div className="text-sm font-medium">Delete patient</div><div className="text-[13px] text-muted">Permanently erase personal data (right to erasure). Clinical audit trail is preserved.</div></div>
            <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={() => { setConfirm(''); setDel(true) }}>Delete</Button>
          </div>
        </div>
      </Card>
      <Modal open={del} onClose={() => setDel(false)} size="sm" title="Delete patient record?" subtitle="This cannot be undone."
        footer={<><Button variant="ghost" onClick={() => setDel(false)}>Cancel</Button><Button variant="danger" disabled={confirm !== p.mrn} loading={busy === 'del'} onClick={async () => { setBusy('del'); await deletePatient(p.id); setBusy(null); setDel(false); toast.success(`${p.name} deleted · erasure certificate generated`); nav('/app/patients') }}>Delete permanently</Button></>}>
        <div className="space-y-3">
          <div className="flex gap-3 p-3 rounded-xl bg-rose-50 text-rose-800 text-[13px]"><AlertTriangle className="size-5 shrink-0" />All demographics, documents and portal access for {p.name} will be erased. Signed clinical notes are retained in anonymised form per regulation.</div>
          <Field label={<>Type <span className="font-mono font-semibold">{p.mrn}</span> to confirm</>}><Input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={p.mrn} autoFocus /></Field>
        </div>
      </Modal>
    </div>
  )
}

// ---------------- Modals: NHID / Book / Refer ----------------
const NHID_STEPS = ['Validating Health ID format', 'Contacting National Health ID registry', 'Patient consent confirmed via OTP', 'Discovering linked facilities', 'Indexing shared records']
function LinkNhidModal({ open, onClose, p, onLinked }: { open: boolean; onClose: () => void; p: Patient; onLinked: (n: string) => void }) {
  const toast = useToast()
  const [nhid, setNhid] = useState('')
  const [consent, setConsent] = useState(false)
  const [phase, setPhase] = useState<'form' | 'verify' | 'done'>('form')
  const [stepIdx, setStepIdx] = useState(0)
  const [res, setRes] = useState<{ facilitiesFound: number; records: number } | null>(null)
  useEffect(() => { if (open) { setNhid(''); setConsent(false); setPhase('form'); setStepIdx(0); setRes(null) } }, [open])
  const valid = /^\d{2}-\d{4}-\d{4}-\d{4}$/.test(nhid)
  const fmt = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 14); return [d.slice(0, 2), d.slice(2, 6), d.slice(6, 10), d.slice(10, 14)].filter(Boolean).join('-') }
  const start = async () => {
    setPhase('verify'); setStepIdx(0)
    const t = setInterval(() => setStepIdx((i) => Math.min(NHID_STEPS.length - 1, i + 1)), 420)
    const r = await api.linkNhid(p.id, nhid)
    clearInterval(t)
    setStepIdx(NHID_STEPS.length)
    setRes(r)
    setTimeout(() => setPhase('done'), 350)
    onLinked(nhid)
    toast.success(`Health ID linked · ${r.records} records found across ${r.facilitiesFound} facilities`)
  }
  return (
    <Modal open={open} onClose={onClose} size="md" title="Link National Health ID" subtitle={`${p.name} · ${p.mrn}`}
      footer={phase === 'form' ? <><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!valid || !consent} icon={<Fingerprint className="size-4" />} onClick={start}>Verify & link</Button></> : phase === 'done' ? <Button onClick={onClose}>Done</Button> : undefined}>
      {phase === 'form' && (
        <div className="space-y-4">
          <Field label="Health ID number" hint="14 digits, printed on the patient's Health ID card"><Input icon={<Fingerprint />} value={nhid} onChange={(e) => setNhid(fmt(e.target.value))} placeholder="91-XXXX-XXXX-XXXX" className="[&_input]:tabular-nums [&_input]:tracking-wider" autoFocus /></Field>
          <div className="rounded-xl border border-line p-3.5 text-[13px] space-y-2">
            <div className="font-medium">An OTP will be sent to the mobile number registered with the Health ID.</div>
            <Checkbox checked={consent} onChange={setConsent} label="Patient has given verbal consent to link and discover records" />
          </div>
        </div>
      )}
      {phase !== 'form' && (
        <div className="py-2">
          <div className="mx-auto size-16 rounded-2xl grid place-items-center relative mb-5">
            {phase === 'done' ? <span className="size-16 rounded-2xl bg-emerald-50 text-emerald-600 grid place-items-center animate-fade-up"><BadgeCheck className="size-8" /></span> : (
              <><span className="absolute inset-0 rounded-2xl bg-brand/20 animate-pulse-ring" /><span className="size-16 rounded-2xl bg-brand text-white grid place-items-center relative"><Fingerprint className="size-8" /></span></>
            )}
          </div>
          <ol className="space-y-2.5 max-w-sm mx-auto">
            {NHID_STEPS.map((s, i) => (
              <li key={s} className={cn('flex items-center gap-3 text-[13.5px] transition', i > stepIdx && 'opacity-40')}>
                {i < stepIdx ? <CheckCircle2 className="size-5 text-emerald-500" /> : i === stepIdx ? <Loader2 className="size-5 text-brand animate-spin" /> : <span className="size-5 rounded-full border-2 border-stone-200" />}
                {s}
              </li>
            ))}
          </ol>
          {phase === 'done' && res && (
            <div className="mt-6 grid grid-cols-2 gap-3 animate-fade-up">
              <div className="rounded-xl bg-stone-50 p-3 text-center"><div className="text-2xl font-semibold tabular-nums">{res.facilitiesFound}</div><div className="text-[12px] text-muted">Facilities linked</div></div>
              <div className="rounded-xl bg-stone-50 p-3 text-center"><div className="text-2xl font-semibold tabular-nums">{res.records}</div><div className="text-[12px] text-muted">Records discovered</div></div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

function BookModal({ open, onClose, p, onBooked }: { open: boolean; onClose: () => void; p: Patient; onBooked: (a: Records['appointments'][number]) => void }) {
  const toast = useToast()
  const [prov, setProv] = useState(p.provider)
  const [mode, setMode] = useState<Mode>('video')
  const [day, setDay] = useState(1)
  const [slot, setSlot] = useState<string | null>(null)
  const [free, setFree] = useState(false)
  const [busy, setBusy] = useState(false)
  const statusOnly = useSession().role === 'team'
  useEffect(() => { if (open) { setProv(p.provider); setSlot(null); setDay(1); setFree(false) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const slots = useAsync(() => (open ? api.slots(prov, day) : Promise.resolve([])), [open, prov, day])
  const pr = PROVIDERS.find((x) => x.id === prov)!
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d }), [])
  return (
    <Modal open={open} onClose={onClose} size="md" title="Book appointment" subtitle={p.name}
      footer={<><span className="mr-auto text-[13px] text-muted tabular-nums">{statusOnly ? 'Payment link sent on booking' : free ? 'Free' : money(pr.fee)}</span><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!slot} loading={busy} onClick={async () => {
        setBusy(true)
        const d = new Date(); d.setDate(d.getDate() + day); const [h, m] = slot!.split(':').map(Number); d.setHours(h, m, 0, 0)
        const a = await api.book({ patientId: p.id, providerId: prov, start: d.toISOString(), duration: mode === 'in-person' ? 30 : 20, mode, reason: 'Follow-up', service: mode === 'video' ? 'Video consultation' : 'Follow-up consultation', fee: free ? 0 : pr.fee, paid: free })
        setBusy(false); onBooked(a); toast.success(`Booked ${fmtDay(a.start)} ${slot} with ${pr.name}`); onClose()
      }}>Book</Button></>}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Provider"><Select value={prov} onChange={(e) => { setProv(e.target.value); setSlot(null) }}>{PROVIDERS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
          <Field label="Mode"><Segmented value={mode} onChange={setMode} options={pr.modes.map((m) => ({ id: m, label: m === 'in-person' ? 'In-person' : m === 'video' ? 'Video' : 'Text' }))} /></Field>
        </div>
        <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1">
          {days.map((d, i) => <button key={i} onClick={() => { setDay(i); setSlot(null) }} className={cn('shrink-0 w-14 py-2 rounded-xl border text-center cursor-pointer', day === i ? 'bg-brand text-white border-brand' : 'border-line hover:bg-stone-50')}><div className="text-[10.5px] uppercase font-semibold opacity-75">{i === 0 ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short' })}</div><div className="font-semibold tabular-nums">{d.getDate()}</div></button>)}
        </div>
        <div className="grid grid-cols-4 gap-2">
          {slots.loading ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-9 rounded-xl" />) : (slots.data ?? []).map((s) => (
            <button key={s.time} disabled={!s.available} onClick={() => setSlot(s.time)} className={cn('h-9 rounded-xl border text-[13px] tabular-nums cursor-pointer disabled:cursor-not-allowed', !s.available ? 'bg-stone-100 border-transparent text-stone-600 line-through' : slot === s.time ? 'bg-brand text-white border-brand' : 'border-line hover:border-brand')}>{s.time}</button>
          ))}
        </div>
        {!statusOnly && <Toggle checked={free} onChange={setFree} label="Free appointment" description="Waive the fee for this visit" />}
      </div>
    </Modal>
  )
}

function ReferModal({ open, onClose, p, onCreated }: { open: boolean; onClose: () => void; p: Patient; onCreated: (r: Records['referrals'][number]) => void }) {
  const toast = useToast()
  const [f, setF] = useState({ specialty: 'Electrophysiology', to: 'Dr. Nikhil Batra', facility: 'Meridian Heart Institute', urgency: 'routine' as 'routine' | 'priority' | 'urgent', reason: '' })
  const [share, setShare] = useState(true)
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} title="New referral" subtitle={`${p.name} · coordinated by Care Concierge`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!f.reason} icon={<Send className="size-4" />} onClick={async () => {
        setBusy(true); const r = await api.createReferral({ ...f, patientId: p.id }); setBusy(false); onCreated(r); toast.success(`Referral to ${f.to} created${share ? ' · records shared via Health ID' : ''}`); onClose()
      }}>Send referral</Button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Specialty"><Select value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })}>{['Electrophysiology', 'Nephrology', 'Endocrinology', 'Pulmonology', 'Neurology', 'Physiotherapy', 'Radiology', 'Cardiac surgery'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
        <Field label="Urgency"><Segmented value={f.urgency} onChange={(v) => setF({ ...f, urgency: v })} options={[{ id: 'routine', label: 'Routine' }, { id: 'priority', label: 'Priority' }, { id: 'urgent', label: 'Urgent' }]} /></Field>
        <Field label="Refer to"><Input value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field>
        <Field label="Facility"><Input value={f.facility} onChange={(e) => setF({ ...f, facility: e.target.value })} /></Field>
        <Field label="Reason for referral" className="sm:col-span-2"><Textarea value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Clinical question, relevant history…" /></Field>
        <div className="sm:col-span-2"><Toggle checked={share} onChange={setShare} label="Share records via National Health ID" description="Latest notes, labs, echo and medication list" /></div>
      </div>
    </Modal>
  )
}
