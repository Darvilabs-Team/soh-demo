import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  ArrowLeft, BellRing, CalendarClock, Check, CheckCircle2, Clock, Eye, EyeOff, MessageSquareText, Pause, Pencil, Phone, Play, Plus, Receipt, RefreshCw,
  Search, Smartphone, Sparkles, Target, Trash2, Video, X,
} from '../../components/icons'
import {
  AIBadge, Avatar, Badge, Button, Card, CardHeader, Checkbox, Confidence, EmptyState, Field, HumanReviewNote, Input, Modal, Progress, Segmented, Select,
  Skeleton, SkeletonRows, Textarea, Toggle,
} from '../../components/ui'
import { api } from '../../lib/api'
import { PATIENTS, RPM, at } from '../../lib/data'
import { ROLE_USER, useAction, useAsync, useSession, useToast } from '../../lib/hooks'
import { useCareScope } from '../../lib/careScope'
import { OutsideCare } from './chart/OutsideCare'
import { ago, cn, fmtDate, money } from '../../lib/utils'
import { addReviewNote, addTrackers, fullTrackerLibrary, reviewNotes, saveSubscription, saveThresholds, type ReviewNote } from '../../lib/mock/care'
import { useTwinStore } from '../../lib/mock/bodyTwin'
import { getPatientGoals, removePatientGoal, upsertPatientGoal, useHospitalOps, type PatientGoal } from '../../lib/mock/hospitalOps'

type TrackerKey = keyof typeof RPM.u1.trackers
type Tracker = (typeof RPM.u1.trackers)[TrackerKey]
const KEYS: TrackerKey[] = ['weight', 'systolic', 'heartRate', 'spo2', 'glucose', 'steps']
const BOUNDS: Record<TrackerKey, [number, number, number]> = {
  weight: [60, 100, 0.5], systolic: [80, 200, 1], heartRate: [40, 140, 1], spo2: [80, 100, 1], glucose: [50, 300, 1], steps: [0, 20000, 500],
}
const SHORT: Record<TrackerKey, string> = { weight: 'Weight', systolic: 'BP', heartRate: 'Heart rate', spo2: 'SpO₂', glucose: 'Glucose', steps: 'Steps' }
const fmtV = (k: TrackerKey, v: number) => (k === 'steps' ? Math.round(v).toLocaleString('en-IN') : k === 'weight' ? v.toFixed(1) : String(Math.round(v)))
const dayLabel = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

export default function MonitoringPatient() {
  const { id = 'u1' } = useParams()
  const care = useCareScope()
  if (!care.canSee(id)) return <OutsideCare patientId={id} back="Remote monitoring" backTo="/app/monitoring" />
  return <MonitoringPatientView id={id} />
}

function MonitoringPatientView({ id }: { id: string }) {
  const nav = useNavigate()
  const toast = useToast()
  const rpm = useAsync(() => api.rpmPatient(id), [id])
  const patient = useAsync(async () => (await api.patient(id)) ?? PATIENTS[0], [id])
  const notes = useAsync(() => reviewNotes(id), [id])
  const twinStore = useTwinStore(id)
  const liveDevNames = twinStore.devices.filter((d) => d.connected).map((d) => d.name)
  const [sel, setSel] = useState<TrackerKey>('weight')
  const [thr, setThr] = useState<Record<TrackerKey, { min: number; max: number }> | null>(null)
  const [extra, setExtra] = useState<string[]>([])
  const [addOpen, setAddOpen] = useState(false)

  useEffect(() => {
    if (rpm.data && !thr) setThr(Object.fromEntries(KEYS.map((k) => [k, { min: rpm.data!.trackers[k].min, max: rpm.data!.trackers[k].max }])) as Record<TrackerKey, { min: number; max: number }>)
  }, [rpm.data, thr])

  const p = patient.data
  const data = rpm.data

  return (
    <div>
      <button onClick={() => nav('/app/monitoring')} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink cursor-pointer"><ArrowLeft className="size-4" /> Remote monitoring</button>

      {/* Header */}
      <Card className="p-5 sm:p-6 mb-6 animate-fade-up">
        {!p || !data ? (
          <div className="flex items-center gap-4"><Skeleton className="size-14 rounded-full" /><div className="space-y-2 flex-1"><Skeleton className="h-5 w-56" /><Skeleton className="h-3 w-80" /></div></div>
        ) : (
          <div className="flex flex-col lg:flex-row lg:items-center gap-5">
            <div className="flex items-start gap-4 flex-1 min-w-0">
              <Avatar name={p.name} size={56} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-[26px] leading-tight font-semibold">{p.name}</h1>
                  <Badge tone={p.risk === 'high' ? 'danger' : p.risk === 'moderate' ? 'warning' : 'success'} dot>{p.risk} risk</Badge>
                </div>
                <div className="text-[13.5px] text-muted mt-1">{p.age} yrs · {p.sex === 'M' ? 'Male' : 'Female'} · {p.mrn} · {p.conditions.join(', ')}</div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Badge tone="brand">{data.plan}</Badge>
                  {(liveDevNames.length > 0 ? liveDevNames : data.devices).map((d) => <Badge key={d} tone="neutral"><Smartphone className="size-3" />{d}</Badge>)}
                  <span className="text-[12.5px] text-muted">Enrolled {fmtDate(data.enrolled)} · last sync {liveDevNames.length > 0 ? '4m ago' : 'paused'}</span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={<Phone className="size-4" />} onClick={() => toast.info(`Calling ${p.phone} · call will be logged toward RPM time`)}>Call</Button>
              <Button variant="secondary" icon={<MessageSquareText className="size-4" />} onClick={() => nav('/app/messages')}>Message</Button>
              <Button icon={<Video className="size-4" />} onClick={() => nav('/app/video')}>Start video</Button>
            </div>
          </div>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 space-y-6 min-w-0">
          <AiCallout />
          <MainChart data={data} thr={thr} sel={sel} setSel={setSel} />
          <SmallMultiples data={data} thr={thr} sel={sel} setSel={setSel} extra={extra} onAdd={() => setAddOpen(true)} />
          <ReviewTimeline notes={notes.data} loading={notes.loading} pid={id} onAdded={(n) => notes.setData((x) => [n, ...(x ?? [])])} patientName={p?.name.split(' ')[0] ?? 'patient'} />
        </div>
        <div className="space-y-6 min-w-0">
          <ClinicianGoalsCard patientId={id} patientName={p?.name ?? 'Patient'} />
          <BillingTime />
          <ThresholdEditor data={data} thr={thr} setThr={setThr} sel={sel} setSel={setSel} pid={id} />
          <Subscription pid={id} />
        </div>
      </div>

      <AddTrackerModal open={addOpen} onClose={() => setAddOpen(false)} existing={[...(data ? KEYS.map((k) => data.trackers[k].label) : []), ...extra]} onAdded={(names) => setExtra((x) => [...x, ...names])} pid={id} />
    </div>
  )
}

// ---------------------------------------------------------------- AI callout
function AiCallout() {
  const [state, setState] = useState<'pending' | 'accepted' | 'dismissed'>('pending')
  const [run, pending] = useAction(async () => { await new Promise((r) => setTimeout(r, 900)); return true }, { success: 'Care task created · diuretic protocol review and video consult within 24h' })
  if (state === 'dismissed') return null
  return (
    <Card className="ai-border p-5 sm:p-6 relative overflow-hidden animate-fade-up">
      <div className="absolute -right-16 -top-16 size-48 rounded-full bg-ai/10 blur-3xl pointer-events-none" />
      <div className="flex flex-wrap items-center gap-2">
        <AIBadge>AI anomaly detection</AIBadge>
        <Badge tone="danger" dot>Critical</Badge>
        <span className="text-[12px] text-muted">Sentinel v1.4 · 22m ago</span>
      </div>
      <h3 className="mt-3 text-[18px] sm:text-[19px] font-semibold tracking-tight leading-snug">Weight +2.1 kg in 5 days – predicted decompensation risk <span className="tabular-nums text-rose-600">0.91</span></h3>
      <p className="text-[13.5px] text-ink/75 mt-2 max-w-2xl">Concurrent resting heart rate rise (+10 bpm), SpO₂ drift (−3%) and a 50% drop in daily steps. Pattern matches prior acute-on-chronic HFrEF episodes in this cohort.</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <div><div className="text-[11.5px] text-muted uppercase tracking-wide font-medium mb-1">Confidence</div><Confidence value={0.91} /></div>
        <div className="flex flex-wrap gap-1.5">
          {['Weight ▲ 2.1 kg', 'HR ▲ 10 bpm', 'SpO₂ ▼ 3%', 'Steps ▼ 50%'].map((s) => <span key={s} className="h-6 px-2 rounded-md bg-surface/80 ring-1 ring-inset ring-line text-[12px] font-medium tabular-nums inline-flex items-center">{s}</span>)}
        </div>
      </div>
      <div className="mt-5 pt-4 border-t border-line flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        {state === 'accepted' ? (
          <span className="inline-flex items-center gap-2 text-[13px] font-medium text-emerald-700"><CheckCircle2 className="size-4" /> Accepted by you · care task created and logged to audit</span>
        ) : <HumanReviewNote />}
        {state === 'pending' && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={() => setState('dismissed')}>Reject</Button>
            <Button size="sm" variant="secondary" onClick={() => setState('accepted')}>Modify</Button>
            <Button size="sm" variant="ai" loading={pending} icon={<Check className="size-3.5" />} onClick={async () => { await run(); setState('accepted') }}>Accept & create task</Button>
          </div>
        )}
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------- chart
function ChartTip({ active, payload, unit, k }: { active?: boolean; payload?: { payload: { date: string; value: number } }[]; unit: string; k: TrackerKey }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-xl bg-surface border border-line shadow-pop px-3 py-2 text-[12.5px]">
      <div className="text-muted">{fmtDate(d.date, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
      <div className="font-semibold tabular-nums text-ink">{fmtV(k, d.value)} <span className="text-muted font-normal">{unit}</span></div>
    </div>
  )
}

function MainChart({ data, thr, sel, setSel }: { data?: typeof RPM.u1; thr: Record<TrackerKey, { min: number; max: number }> | null; sel: TrackerKey; setSel: (k: TrackerKey) => void }) {
  if (!data || !thr) return <Card className="p-6"><Skeleton className="h-6 w-48" /><Skeleton className="h-72 mt-5 rounded-xl" /></Card>
  const t: Tracker = data.trackers[sel]
  const { min, max } = thr[sel]
  const vals = t.data.map((d) => d.value)
  const latest = vals[vals.length - 1]
  const avg7 = vals.slice(-7).reduce((a, b) => a + b, 0) / 7
  const delta5 = latest - vals[vals.length - 6]
  const anomalies = t.data.filter((d) => d.value < min || d.value > max)
  const lo = Math.min(min, ...vals), hi = Math.max(max, ...vals)
  const pad = (hi - lo) * 0.12
  const domain: [number, number] = [Math.floor((lo - pad) * 10) / 10, Math.ceil((hi + pad) * 10) / 10]
  const firstAnom = anomalies[0]?.date

  return (
    <Card className="animate-fade-up">
      <div className="px-5 pt-5 flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold text-[15px] tracking-tight">{t.label} · 30 days</h3>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-5 gap-y-1">
            <span className={cn('text-[30px] font-semibold tabular-nums tracking-tight', (latest > max || latest < min) && 'text-rose-600')}>{fmtV(sel, latest)}<span className="text-[14px] text-muted font-medium ml-1">{t.unit}</span></span>
            <span className="text-[13px] text-muted">7-day avg <b className="text-ink tabular-nums font-semibold">{fmtV(sel, avg7)}</b></span>
            <span className="text-[13px] text-muted">5-day change <b className={cn('tabular-nums font-semibold', Math.abs(delta5) > (max - min) * 0.15 ? 'text-rose-600' : 'text-ink')}>{delta5 > 0 ? '+' : ''}{sel === 'steps' ? Math.round(delta5).toLocaleString('en-IN') : delta5.toFixed(1)}</b></span>
          </div>
        </div>
        <Segmented className="overflow-x-auto max-w-full self-start" value={sel} onChange={setSel} options={KEYS.map((k) => ({ id: k, label: SHORT[k] }))} />
      </div>
      <div className="h-[300px] px-2 pt-4 pb-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={t.data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="rpmFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.18} />
                <stop offset="100%" stopColor="var(--brand)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
            <XAxis dataKey="date" tickFormatter={dayLabel} tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} minTickGap={28} />
            <YAxis domain={domain} tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} width={48} tickFormatter={(v: number) => (sel === 'steps' ? `${Math.round(v / 1000)}k` : String(Math.round(v * 10) / 10))} />
            <ReferenceArea y1={min} y2={max} fill="var(--brand)" fillOpacity={0.06} stroke="var(--brand)" strokeOpacity={0.25} strokeDasharray="4 4" ifOverflow="extendDomain" />
            {firstAnom && <ReferenceArea x1={firstAnom} x2={t.data[t.data.length - 1].date} fill="#e5484d" fillOpacity={0.05} />}
            <Tooltip content={<ChartTip unit={t.unit} k={sel} />} cursor={{ stroke: 'var(--chart-ref)', strokeDasharray: '3 3' }} />
            <Area
              type="monotone" dataKey="value" stroke="var(--brand)" strokeWidth={2} fill="url(#rpmFill)" isAnimationActive
              dot={(props: { cx?: number; cy?: number; index?: number; payload?: { value: number } }) => {
                const v = props.payload?.value ?? 0
                const out = v < min || v > max
                if (!out || props.cx === undefined || props.cy === undefined) return <g key={props.index} />
                return (
                  <g key={props.index}>
                    <circle cx={props.cx} cy={props.cy} r={8} fill="#e5484d" fillOpacity={0.15} />
                    <circle cx={props.cx} cy={props.cy} r={4} fill="#e5484d" stroke="var(--color-surface)" strokeWidth={1.5} />
                  </g>
                )
              }}
              activeDot={{ r: 5, stroke: 'var(--color-surface)', strokeWidth: 2, fill: 'var(--brand)' }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="px-5 py-3 border-t border-line flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-5 rounded-sm bg-brand/10 border border-dashed border-brand/40" /> Personal threshold {fmtV(sel, min)}–{fmtV(sel, max)} {t.unit}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-rose-500" /> {anomalies.length} out-of-range reading{anomalies.length === 1 ? '' : 's'}</span>
        {firstAnom && <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-5 rounded-sm bg-rose-500/10" /> Anomaly window from {dayLabel(firstAnom)}</span>}
      </div>
    </Card>
  )
}

function SmallMultiples({ data, thr, sel, setSel, extra, onAdd }: { data?: typeof RPM.u1; thr: Record<TrackerKey, { min: number; max: number }> | null; sel: TrackerKey; setSel: (k: TrackerKey) => void; extra: string[]; onAdd: () => void }) {
  return (
    <Card className="animate-fade-up">
      <CardHeader title="All trackers" subtitle={`${KEYS.length + extra.length} active · tap to focus the chart`} action={<Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} onClick={onAdd}>Add tracker</Button>} />
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 p-5 pt-1">
        {!data || !thr ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />) : (
          <>
            {KEYS.map((k) => {
              const t = data.trackers[k]
              const last = t.data[t.data.length - 1].value
              const out = last < thr[k].min || last > thr[k].max
              return (
                <button key={k} onClick={() => setSel(k)} className={cn('text-left rounded-xl border p-3 transition cursor-pointer', sel === k ? 'border-brand ring-4 ring-brand/10 bg-brand-50/40' : 'border-line hover:border-stone-300')}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-medium text-muted truncate">{t.label}</span>
                    {out && <span className="size-2 rounded-full bg-rose-500 shrink-0" />}
                  </div>
                  <div className={cn('text-[18px] font-semibold tabular-nums mt-0.5', out && 'text-rose-600')}>{fmtV(k, last)} <span className="text-[11.5px] text-muted font-medium">{t.unit}</span></div>
                  <div className="h-10 -mx-1 mt-1">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={t.data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
                        <YAxis hide domain={['dataMin', 'dataMax']} />
                        <Area type="monotone" dataKey="value" stroke={out ? '#e5484d' : 'var(--brand)'} strokeWidth={1.5} fill={out ? '#e5484d' : 'var(--brand)'} fillOpacity={0.08} dot={false} isAnimationActive={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </button>
              )
            })}
            {extra.map((name) => (
              <div key={name} className="rounded-xl border border-dashed border-line p-3 bg-stone-50/60">
                <div className="flex items-center justify-between gap-2"><span className="text-[12.5px] font-medium text-muted truncate">{name}</span><Badge tone="info" className="h-5 text-[10.5px]">New</Badge></div>
                <div className="text-[13px] text-ink/70 mt-2">Awaiting first reading</div>
                <div className="text-[11.5px] text-muted mt-1">Patient notified to start logging</div>
              </div>
            ))}
          </>
        )}
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------- thresholds
function ThresholdEditor({ data, thr, setThr, sel, setSel, pid }: {
  data?: typeof RPM.u1; thr: Record<TrackerKey, { min: number; max: number }> | null; setThr: (t: Record<TrackerKey, { min: number; max: number }>) => void; sel: TrackerKey; setSel: (k: TrackerKey) => void; pid: string
}) {
  const [channels, setChannels] = useState({ sms: true, whatsapp: true, push: true })
  const [dirty, setDirty] = useState(false)
  const [run, pending] = useAction(saveThresholds, { success: 'Personal thresholds saved · alerting rules updated' })
  if (!data || !thr) return <Card className="p-5"><SkeletonRows rows={4} /></Card>
  const set = (k: TrackerKey, side: 'min' | 'max', v: number) => {
    const cur = thr[k]
    const next = side === 'min' ? { min: Math.min(v, cur.max - BOUNDS[k][2]), max: cur.max } : { min: cur.min, max: Math.max(v, cur.min + BOUNDS[k][2]) }
    setThr({ ...thr, [k]: next })
    setDirty(true)
  }
  return (
    <Card className="animate-fade-up">
      <CardHeader icon={<BellRing />} title="Personal thresholds" subtitle="Alert when readings leave this band" />
      <div className="px-5 space-y-1">
        {KEYS.map((k) => {
          const t = data.trackers[k]
          const [lo, hi, step] = BOUNDS[k]
          const open = sel === k
          return (
            <div key={k} className={cn('rounded-xl transition', open ? 'bg-stone-50 p-3 -mx-1' : 'px-2 py-2')}>
              <button onClick={() => setSel(k)} className="w-full flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-[13.5px] font-medium">{t.label}</span>
                <span className="text-[12.5px] tabular-nums text-muted">{fmtV(k, thr[k].min)} – {fmtV(k, thr[k].max)} {t.unit}</span>
              </button>
              {open && (
                <div className="mt-3 space-y-2.5">
                  {(['min', 'max'] as const).map((side) => (
                    <label key={side} className="flex items-center gap-3">
                      <span className="w-8 text-[11.5px] uppercase tracking-wide text-muted font-semibold">{side}</span>
                      <input type="range" min={lo} max={hi} step={step} value={thr[k][side]} onChange={(e) => set(k, side, Number(e.target.value))} className="flex-1 accent-[var(--brand)] cursor-pointer" />
                      <span className="w-14 text-right text-[13px] font-semibold tabular-nums">{fmtV(k, thr[k][side])}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="px-5 pt-4">
        <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Alert channels</div>
        <div className="grid grid-cols-3 gap-2">
          {([['sms', 'SMS'], ['whatsapp', 'WhatsApp'], ['push', 'Push']] as const).map(([k, l]) => (
            <button key={k} onClick={() => { setChannels((c) => ({ ...c, [k]: !c[k] })); setDirty(true) }} className={cn('h-9 rounded-xl border text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition cursor-pointer', channels[k] ? 'border-brand bg-brand-50 text-brand-700' : 'border-line text-muted hover:border-stone-300')}>
              {channels[k] ? <Check className="size-3.5" /> : <X className="size-3.5" />}{l}
            </button>
          ))}
        </div>
        <p className="text-[12px] text-muted mt-2">Care team receives critical alerts on all channels regardless of patient preference.</p>
      </div>
      <div className="px-5 py-4 mt-4 border-t border-line flex items-center justify-between gap-2">
        <span className="text-[12px] text-muted">{dirty ? 'Unsaved changes' : 'Synced with alerting engine'}</span>
        <Button size="sm" loading={pending} disabled={!dirty} onClick={async () => { await run(pid, { thr, channels }); setDirty(false) }}>Save thresholds</Button>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------- billing time
function BillingTime() {
  const toast = useToast()
  const [logged, setLogged] = useState(14 * 60 + 20)
  const [running, setRunning] = useState(false)
  const [session, setSession] = useState(0)
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setSession((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [running])
  const total = logged + session
  const mins = total / 60
  const pct = Math.min(100, (mins / 20) * 100)
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  const reached = mins >= 20
  return (
    <Card className="p-5 animate-fade-up">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-[15px] tracking-tight flex items-center gap-2"><Receipt className="size-4 text-brand" /> RPM billing time</h3>
          <p className="text-[12.5px] text-muted mt-0.5">{new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })} · interactive minutes</p>
        </div>
        <Badge tone={reached ? 'success' : 'warning'} dot>{reached ? '99457 met' : 'In progress'}</Badge>
      </div>
      <div className="mt-4 flex items-baseline gap-2">
        <span className="font-display text-[40px] leading-none font-semibold tabular-nums">{Math.floor(mins)}</span>
        <span className="text-muted text-sm">/ 20 min toward CPT 99457</span>
      </div>
      <Progress value={pct} tone={reached ? 'success' : 'brand'} className="mt-3" />
      <div className="mt-2 text-[12px] text-muted">{reached ? `${Math.floor(mins - 20)} min toward 99458 (each additional 20 min)` : `${Math.ceil(20 - mins)} min remaining to bill this month`}</div>
      <div className="mt-4 rounded-xl bg-stone-50 border border-line p-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className={cn('size-2.5 rounded-full', running ? 'bg-rose-500 animate-pulse' : 'bg-stone-300')} />
          <span className="text-[13px]">{running ? 'Timing review session' : 'Session timer'}</span>
          <span className="font-mono text-[13px] tabular-nums font-semibold">{mmss(session)}</span>
        </div>
        <div className="flex gap-1.5">
          <Button size="sm" variant={running ? 'secondary' : 'primary'} icon={running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />} onClick={() => setRunning((r) => !r)}>{running ? 'Pause' : 'Start'}</Button>
          {session > 0 && !running && <Button size="sm" variant="secondary" onClick={() => { setLogged((l) => l + session); setSession(0); toast.success(`Logged ${mmss(session)} of RPM review time`) }}>Log</Button>}
        </div>
      </div>
      <ul className="mt-4 space-y-2 text-[12.5px]">
        <li className="flex items-center justify-between"><span className="text-muted">99454 · device readings ≥ 16 days</span><span className="inline-flex items-center gap-1 font-medium text-emerald-700"><CheckCircle2 className="size-3.5" /> 28 days</span></li>
        <li className="flex items-center justify-between"><span className="text-muted">99091 · data review (30 min)</span><span className="font-medium tabular-nums">22 / 30 min</span></li>
        <li className="flex items-center justify-between"><span className="text-muted">Interactive calls this month</span><span className="font-medium tabular-nums">3</span></li>
      </ul>
    </Card>
  )
}

// ---------------------------------------------------------------- subscription & reminders
function Subscription({ pid }: { pid: string }) {
  const [auto, setAuto] = useState(true)
  const [reminders, setReminders] = useState([
    { id: 'w', label: 'Morning weight', time: '07:00', days: 'Daily', on: true },
    { id: 'bp', label: 'Blood pressure', time: '07:15 · 19:00', days: 'Daily', on: true },
    { id: 'med', label: 'Medication check-in', time: '08:00 · 20:00', days: 'Daily', on: true },
    { id: 'sym', label: 'Symptom diary', time: '21:00', days: 'Mon · Wed · Fri', on: false },
  ])
  const [run, pending] = useAction(saveSubscription, { success: 'Reminders & renewal preferences saved' })
  const renewal = at(12)
  return (
    <Card className="animate-fade-up">
      <CardHeader icon={<CalendarClock />} title="Reminders & subscription" subtitle="Delivered via app push and WhatsApp" />
      <div className="px-5">
        <div className="rounded-2xl bg-panel text-white p-4 relative overflow-hidden grain">
          <div className="text-[12px] text-white/60">RPM add-on · Heart Care Plus</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-[20px] font-semibold tabular-nums">{money(2500)}<span className="text-[12.5px] text-white/60 font-normal"> / month</span></span>
            <Badge tone="success" className="bg-emerald-400/15 text-emerald-300 ring-emerald-400/30">Active</Badge>
          </div>
          <div className="mt-3 flex items-center gap-2 text-[12.5px] text-white/75"><RefreshCw className="size-3.5" /> Next renewal {fmtDate(renewal)} · Card •• 4021</div>
        </div>
        <div className="mt-4"><Toggle checked={auto} onChange={setAuto} label="Auto-renew" description={auto ? 'Patient reminded 3 days before renewal' : 'Patient will receive a payment link on renewal date'} /></div>
      </div>
      <div className="px-5 pt-5">
        <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Reading reminders</div>
        <ul className="divide-y divide-line">
          {reminders.map((r) => (
            <li key={r.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium">{r.label}</div>
                <div className="text-[12px] text-muted inline-flex items-center gap-1"><Clock className="size-3" /> {r.time} · {r.days}</div>
              </div>
              <Toggle checked={r.on} onChange={(v) => setReminders((x) => x.map((y) => (y.id === r.id ? { ...y, on: v } : y)))} />
            </li>
          ))}
        </ul>
      </div>
      <div className="px-5 py-4 mt-2 border-t border-line flex justify-end">
        <Button size="sm" variant="secondary" loading={pending} onClick={() => run(pid, { auto, reminders })}>Save preferences</Button>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------- review notes
function ReviewTimeline({ notes, loading, pid, onAdded, patientName }: { notes?: ReviewNote[]; loading: boolean; pid: string; onAdded: (n: ReviewNote) => void; patientName: string }) {
  const { role } = useSession()
  const me = ROLE_USER[role ?? 'provider']
  const [text, setText] = useState('')
  const [visible, setVisible] = useState(true)
  const [composing, setComposing] = useState(false)
  const [run, pending] = useAction(addReviewNote, { success: (n) => (n.visibleToPatient ? `Review note published · ${patientName} notified in the app` : 'Internal review note saved') })
  return (
    <Card className="animate-fade-up">
      <CardHeader icon={<MessageSquareText />} title="Provider feedback & review notes" subtitle="Notes marked visible appear in the patient's Health tab" action={!composing && <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setComposing(true)}>Add review note</Button>} />
      {composing && (
        <div className="mx-5 mb-4 rounded-2xl border border-line p-4 bg-stone-50/60 animate-fade-up">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={`Feedback for ${patientName}, or an internal review note…`} autoFocus />
          <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <Toggle checked={visible} onChange={setVisible} label={<span className="inline-flex items-center gap-1.5">{visible ? <Eye className="size-4 text-brand" /> : <EyeOff className="size-4 text-muted" />} Visible to patient</span>} />
            <div className="flex gap-2 justify-end">
              <Button size="sm" variant="ghost" onClick={() => { setComposing(false); setText('') }}>Cancel</Button>
              <Button size="sm" loading={pending} disabled={text.trim().length < 3} onClick={async () => { const n = await run(pid, text.trim(), visible, me.name, me.title); onAdded(n); setText(''); setComposing(false) }}>Post note</Button>
            </div>
          </div>
        </div>
      )}
      {loading || !notes ? <SkeletonRows rows={3} /> : notes.length === 0 ? <EmptyState icon={<MessageSquareText />} title="No review notes yet" /> : (
        <ol className="px-5 pb-5 relative">
          {notes.map((n, i) => (
            <li key={n.id} className="relative pl-9 pb-5 last:pb-0">
              {i < notes.length - 1 && <span className="absolute left-[15px] top-8 bottom-0 w-px bg-line" />}
              <span className="absolute left-0 top-0">
                {n.kind === 'ai' ? <span className="size-8 rounded-full ai-gradient grid place-items-center text-white"><Sparkles className="size-3.5" /></span> : <Avatar name={n.author} size={32} />}
              </span>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[13.5px] font-medium">{n.author}</span>
                <span className="text-[12px] text-muted">{n.role} · {ago(n.at)}</span>
                {n.kind === 'ai' && <AIBadge />}
                {n.visibleToPatient ? <Badge tone="brand"><Eye className="size-3" /> Visible to patient</Badge> : <Badge tone="neutral"><EyeOff className="size-3" /> Internal</Badge>}
              </div>
              <p className="text-[13.5px] text-ink/80 mt-1.5 leading-relaxed">{n.text}</p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------- add tracker
function AddTrackerModal({ open, onClose, existing, onAdded, pid }: { open: boolean; onClose: () => void; existing: string[]; onAdded: (n: string[]) => void; pid: string }) {
  const lib = useAsync(async () => fullTrackerLibrary(await api.trackerLibrary()), [])
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('All')
  const [picked, setPicked] = useState<string[]>([])
  const [run, pending] = useAction(addTrackers, { success: (r) => `${r.added.length} tracker${r.added.length === 1 ? '' : 's'} added · patient app updated` })
  const cats = useMemo(() => ['All', ...Array.from(new Set((lib.data ?? []).map((t) => t.category)))], [lib.data])
  const list = (lib.data ?? []).filter((t) => (cat === 'All' || t.category === cat) && t.name.toLowerCase().includes(q.toLowerCase()))
  const has = (n: string) => existing.some((e) => e.toLowerCase() === n.toLowerCase())
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Add tracker"
      subtitle={`${lib.data?.length ?? 72} trackers available · readings sync from devices or manual logging`}
      footer={
        <>
          <span className="mr-auto text-[13px] text-muted">{picked.length} selected</span>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button loading={pending} disabled={!picked.length} onClick={async () => { await run(pid, picked); onAdded(picked); setPicked([]); onClose() }}>Add {picked.length || ''} tracker{picked.length === 1 ? '' : 's'}</Button>
        </>
      }
    >
      <Input icon={<Search />} placeholder="Search 72 trackers — e.g. peak flow, INR, fetal kicks" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mt-3 flex gap-1.5 overflow-x-auto scroll-thin pb-1">
        {cats.map((c) => (
          <button key={c} onClick={() => setCat(c)} className={cn('h-7 px-2.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap transition cursor-pointer', cat === c ? 'bg-panel text-white' : 'bg-stone-100 text-ink/70 hover:bg-stone-200')}>{c}</button>
        ))}
      </div>
      {lib.loading ? <SkeletonRows rows={4} /> : (
        <div className="mt-4 grid sm:grid-cols-2 gap-1.5 max-h-[46vh] overflow-y-auto scroll-thin pr-1">
          {list.map((t) => {
            const already = has(t.name)
            const on = picked.includes(t.name)
            return (
              <div key={t.name} className={cn('flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition', on ? 'border-brand bg-brand-50/60' : 'border-line', already && 'opacity-60')}>
                {already ? <span className="text-sm">{t.name}</span> : <Checkbox checked={on} onChange={(v) => setPicked((x) => (v ? [...x, t.name] : x.filter((y) => y !== t.name)))} label={t.name} />}
                <span className="text-[11.5px] text-muted whitespace-nowrap">{already ? 'Active' : t.category}</span>
              </div>
            )
          })}
          {list.length === 0 && <div className="sm:col-span-2"><EmptyState icon={<Search />} title="No trackers match" body="Try another search term or category." /></div>}
        </div>
      )}
    </Modal>
  )
}

const GOAL_CATS: PatientGoal['category'][] = ['Weight & fluid', 'Blood pressure', 'Activity', 'Glycaemic', 'Nutrition & meds']

export function ClinicianGoalsCard({ patientId, patientName }: { patientId: string; patientName: string }) {
  useHospitalOps()
  const { role } = useSession()
  const toast = useToast()
  const goals = getPatientGoals(patientId)
  const [editing, setEditing] = useState<PatientGoal | 'new' | null>(null)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<PatientGoal['category']>('Weight & fluid')
  const [targetLabel, setTargetLabel] = useState('')
  const [currentLabel, setCurrentLabel] = useState('')
  const [progressPct, setProgressPct] = useState('75')
  const [clinicianNote, setClinicianNote] = useState('')
  const [saving, setSaving] = useState(false)

  const openEditor = (g: PatientGoal | 'new') => {
    setEditing(g)
    if (g === 'new') {
      setTitle('Evening ankle swelling check & leg elevation')
      setCategory('Weight & fluid')
      setTargetLabel('20 min elevation daily · zero pitting')
      setCurrentLabel('Baseline mild evening edema')
      setProgressPct('65')
      setClinicianNote('Elevate legs above heart level after afternoon walk; message nurse if shoe tightness increases.')
    } else {
      setTitle(g.title)
      setCategory(g.category)
      setTargetLabel(g.targetLabel)
      setCurrentLabel(g.currentLabel)
      setProgressPct(String(g.progressPct))
      setClinicianNote(g.clinicianNote)
    }
  }

  return (
    <Card className="animate-fade-up">
      <CardHeader
        icon={<Target />}
        title="Personalized patient goals"
        subtitle={`Prescribed for ${patientName.split(' ')[0]} · synced to Patient Portal`}
        action={
          <Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} onClick={() => openEditor('new')}>
            Prescribe goal
          </Button>
        }
      />
      <div className="px-5 pb-5 space-y-3">
        {goals.length === 0 ? (
          <p className="text-[13px] text-muted py-2">No personalized goals prescribed yet. Add a clinical or lifestyle target for this patient.</p>
        ) : (
          goals.map((g) => (
            <div key={g.id} className="rounded-2xl border border-line p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge tone={g.status === 'needs-attention' ? 'warning' : 'brand'}>{g.category}</Badge>
                    {g.completedToday && <Badge tone="success" dot>Checked in today</Badge>}
                  </div>
                  <div className="font-semibold text-[13.5px] mt-1">{g.title}</div>
                  <div className="text-[12px] text-muted">Target: <b className="text-ink">{g.targetLabel}</b> · Current: {g.currentLabel}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Edit goal"
                    onClick={() => openEditor(g)}
                    className="size-7 rounded-lg hover:bg-stone-100 text-muted hover:text-ink grid place-items-center cursor-pointer"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove goal"
                    onClick={async () => {
                      await removePatientGoal(patientId, g.id)
                      toast.info('Goal removed from patient plan')
                    }}
                    className="size-7 rounded-lg hover:bg-rose-50 text-muted hover:text-rose-600 grid place-items-center cursor-pointer"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[11.5px] text-muted mb-1">
                  <span>By {g.prescribedBy}</span>
                  <span className="tabular-nums font-medium text-ink">{g.progressPct}%</span>
                </div>
                <Progress value={g.progressPct} tone={g.status === 'needs-attention' ? 'warning' : 'brand'} />
              </div>
              {g.clinicianNote && <p className="text-[12px] text-muted leading-snug">{g.clinicianNote}</p>}
            </div>
          ))
        )}
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Prescribe personalized goal' : 'Update patient goal'}
        subtitle={`Appears immediately on ${patientName}'s Home & My Health screens`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              loading={saving}
              disabled={!title.trim() || !targetLabel.trim()}
              onClick={async () => {
                setSaving(true)
                const pct = Math.min(100, Math.max(0, Number(progressPct) || 70))
                await upsertPatientGoal(patientId, {
                  id: editing && editing !== 'new' ? editing.id : undefined,
                  patientId,
                  title: title.trim(),
                  category,
                  targetLabel: targetLabel.trim(),
                  currentLabel: currentLabel.trim() || 'Tracking active',
                  progressPct: pct,
                  status: pct < 65 ? 'needs-attention' : pct >= 95 ? 'achieved' : 'on-track',
                  dueDate: at(14, '09:00'),
                  prescribedBy: ROLE_USER[role ?? 'provider']?.name ?? 'Dr. Ananya Sharma',
                  clinicianNote: clinicianNote.trim(),
                })
                setSaving(false)
                setEditing(null)
                toast.success(`Goal saved & pushed to ${patientName.split(' ')[0]}'s portal`)
              }}
            >
              Save &amp; push to patient
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <Field label="Goal title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Clinical category">
              <Select value={category} onChange={(e) => setCategory(e.target.value as PatientGoal['category'])}>
                {GOAL_CATS.map((c) => <option key={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Progress (%)"><Input type="number" min={0} max={100} value={progressPct} onChange={(e) => setProgressPct(e.target.value)} /></Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Target threshold / habit"><Input value={targetLabel} onChange={(e) => setTargetLabel(e.target.value)} /></Field>
            <Field label="Current baseline"><Input value={currentLabel} onChange={(e) => setCurrentLabel(e.target.value)} /></Field>
          </div>
          <Field label="Clinician guidance note (shown to patient)">
            <Textarea value={clinicianNote} onChange={(e) => setClinicianNote(e.target.value)} className="min-h-[68px]" />
          </Field>
        </div>
      </Modal>
    </Card>
  )
}
