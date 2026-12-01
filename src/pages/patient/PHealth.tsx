import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  Activity, AlertTriangle, ArrowRight, Bell, BookHeart, CalendarCheck, Check, CheckCircle2, ChevronRight, CircleDot, Droplet, Footprints, Gauge, HeartPulse,
  Link2, MessageSquareHeart, Pill, Plus, Scale, Search, Sparkles, Target, Watch, Wind,
} from '../../components/icons'
import {
  AIBadge, Avatar, Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, Progress, Segmented, Skeleton, Toggle,
} from '../../components/ui'
import { PortalHero, usePortalMember } from '../../components/PatientShell'
import { DOMAIN_META } from '../../components/DailyHealthLogger'
import { twinApi, useTwinStore, type DeviceIconKind } from '../../lib/mock/bodyTwin'
import { api } from '../../lib/api'
import { fromAiLang, toAiLang, useAction, useAsync, useLang, useToast } from '../../lib/hooks'
import { pidOf } from '../../lib/mock/portal1'
import { getPatientGoals, toggleGoalCheckInToday, useHospitalOps } from '../../lib/mock/hospitalOps'
import { AiLangSwitch, coachInLang, ListenButton } from '../../lib/mock/portal3'
import { ago, cn, fmtDate } from '../../lib/utils'
import * as M from '../../lib/mock/portal2'
import { useExitValue } from '../../components/motion'
import { toggleTask, useCarePlan } from '../../lib/mock/clinicalLists'

type Point = { date: string; value: number }
type Tracker = { key: string; label: string; unit: string; data: Point[]; min: number; max: number }

const ICONS: Record<string, React.ReactNode> = {
  weight: <Scale />, systolic: <HeartPulse />, heartRate: <Activity />, spo2: <Wind />, glucose: <Droplet />, steps: <Footprints />,
}
const fmtVal = (t: Tracker, v: number) => (t.key === 'steps' ? Math.round(v).toLocaleString('en-IN') : t.key === 'weight' ? v.toFixed(1) : String(Math.round(v)))
const statusOf = (t: Tracker, v: number) => (v > t.max ? 'high' : v < t.min ? 'low' : 'ok')

export default function PHealth() {
  const { member } = usePortalMember()
  const { data, loading, setData } = useAsync(() => api.rpmPatient('u1'), [])
  const [detail, setDetail] = useState<Tracker | null>(null)
  const [logOpen, setLogOpen] = useState(false)
  const [libOpen, setLibOpen] = useState(false)
  const [extra, setExtra] = useState<string[]>([])
  const first = member.name.split(' ')[0]

  const trackers: Tracker[] = useMemo(() => data ? Object.entries(data.trackers).map(([key, t]) => ({ key, ...t })) : [], [data])

  const addReading = (key: string, value: number) => {
    if (!data) return
    const next = structuredClone(data)
    const t = next.trackers[key as keyof typeof next.trackers]
    t.data[t.data.length - 1] = { ...t.data[t.data.length - 1], value }
    setData(next)
  }

  return (
    <div>
      <PageHeader
        eyebrow="My health · Remote monitoring"
        title={member.relation === 'Self' ? 'How you’re doing today' : `How ${first} is doing today`}
        subtitle="Readings from your devices go securely to your care team. A cardiac nurse reviews them every day."
        actions={<>
          <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setLibOpen(true)}>Add tracker</Button>
          <Button icon={<Plus className="size-4" />} onClick={() => setLogOpen(true)}>Log a reading</Button>
        </>}
      />

      <CarePlan loading={loading} enrolled={data?.enrolled} />

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6 mt-6">
        <div className="space-y-6 min-w-0">
          <TodayPlan />
          <PatientGoalsSection pid={pidOf(member)} />
          <section>
            <div className="flex items-center justify-between mb-3"><h2 className="font-semibold text-[17px]">Today’s readings</h2><span className="text-[12.5px] text-muted">Tap a tracker for trends</span></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {loading ? [0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-40 rounded-2xl" />) : trackers.map((t, i) => <TrackerCard key={t.key} t={t} i={i} onOpen={() => setDetail(t)} />)}
              {extra.map((name) => (
                <Card key={name} className="p-5 border-dashed animate-fade-up">
                  <div className="flex items-center justify-between"><span className="text-[13px] font-medium text-muted">{name}</span><Badge tone="info">New</Badge></div>
                  <div className="mt-3 text-[15px] font-semibold">No readings yet</div>
                  <p className="text-[12.5px] text-muted mt-1">Your care team will set your personal range within 24 hours.</p>
                  <Button size="sm" variant="outline" className="mt-3" onClick={() => setLogOpen(true)}>Log first reading</Button>
                </Card>
              ))}
            </div>
          </section>

          <CoachCard />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Journal />
            <Reminders />
          </div>
        </div>

        <div className="space-y-6">
          <Feedback />
          <Devices />
        </div>
      </div>

      <TrackerDetail t={detail} onClose={() => setDetail(null)} />
      {data && <LogModal open={logOpen} onClose={() => setLogOpen(false)} trackers={trackers} onSaved={addReading} />}
      <LibraryModal open={libOpen} onClose={() => setLibOpen(false)} existing={[...trackers.map((t) => t.label), ...extra]} onAdd={(n) => setExtra((x) => [...x, n])} />
    </div>
  )
}

// ------------------------------------------------------------------ Care plan
function CarePlan({ loading, enrolled }: { loading: boolean; enrolled?: string }) {
  return (
    <PortalHero className="p-6 md:p-7 animate-fade-up">
      <div className="relative grid md:grid-cols-[1.3fr_1fr_auto] gap-6 items-center">
        <div>
          <div className="flex items-center gap-2"><span className="inline-flex items-center h-6 px-2 rounded-md text-[12px] font-medium bg-white/10 ring-1 ring-inset ring-white/15">Enrolled care plan</span><span className="inline-flex items-center gap-1.5 text-[12px] text-emerald-300"><span className="size-2 rounded-full bg-emerald-400 animate-pulse" /> Monitoring active</span></div>
          <h2 className="font-display text-[28px] md:text-[32px] mt-3 leading-tight">Heart Failure Monitoring</h2>
          <p className="text-white/65 text-[14px] mt-1">{loading || !enrolled ? 'Loading…' : `Since ${fmtDate(enrolled)} · daily weight, BP, heart rate & oxygen`}</p>
        </div>
        <div>
          <div className="text-[12px] uppercase tracking-wider text-white/50 font-semibold mb-2">Your care team</div>
          <div className="space-y-2">
            {M.CARE_TEAM.map((c) => (
              <div key={c.name} className="flex items-center gap-2.5"><Avatar name={c.name} size={28} ring /><div className="leading-tight"><div className="text-[13.5px] font-medium">{c.name}</div><div className="text-[11.5px] text-white/55">{c.role}</div></div></div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl bg-white/8 ring-1 ring-white/10 p-4 min-w-[180px]">
          <div className="flex items-center gap-2 text-[12px] text-white/60"><CalendarCheck className="size-4" /> Next review</div>
          <div className="font-semibold text-[17px] mt-1">In 3 days</div>
          <div className="text-[12.5px] text-white/60">Video · Dr. Ananya Sharma</div>
          <div className="mt-3 h-px bg-white/10" />
          <div className="mt-3 text-[12px] text-white/60">Adherence this week</div>
          <div className="font-semibold tabular-nums">6 / 7 days</div>
        </div>
      </div>
    </PortalHero>
  )
}

// ------------------------------------------------------------------ Care plan tasks (SRS 3.30)
function TodayPlan() {
  const plan = useCarePlan('u1')
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  if (!plan) return null
  const today = plan.tasks.filter((t) => new Date(t.due).toDateString() === new Date().toDateString())
  const later = plan.tasks.filter((t) => !today.includes(t))
  const done = today.filter((t) => t.done).length
  const phase = plan.phases.find((p) => !p.done)
  return (
    <Card className="animate-fade-up">
      <CardHeader title="Today’s plan" icon={<CheckCircle2 />} subtitle={`${done} of ${today.length} done${phase ? ` · now in “${phase.label}”` : ''}`}
        action={<div className="w-24"><Progress value={today.length ? (done / today.length) * 100 : 0} tone="success" /></div>} />
      <ul className="px-3 pb-3">
        {today.map((t) => (
          <li key={t.id}>
            <button disabled={busy === t.id} onClick={async () => { setBusy(t.id); await toggleTask('u1', t.id); setBusy(null); if (!t.done) toast.success(t.streak >= 2 ? `Nice — ${t.streak + 1} days in a row` : 'Marked as done · your care team can see it') }}
              className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-stone-50 text-left cursor-pointer">
              <span className={cn('size-5 rounded-full border-2 grid place-items-center shrink-0 transition', t.done ? 'bg-brand border-brand text-white' : 'border-stone-300')}>{t.done && <Check className="size-3" />}</span>
              <span className="flex-1 min-w-0"><span className={cn('block text-[14px]', t.done && 'text-muted line-through decoration-stone-300')}>{t.title}</span><span className="block text-[12px] text-muted">{t.cadence}</span></span>
              {t.streak > 2 && <span className="text-[12px] text-muted tabular-nums shrink-0">{t.streak}-day streak</span>}
            </button>
          </li>
        ))}
        {later.map((t) => (
          <li key={t.id} className="flex items-center gap-3 px-2 py-2.5 text-[13px] text-muted"><CalendarCheck className="size-4 shrink-0 ml-0.5" /><span className="flex-1">{t.title}</span><span className="text-[12px]">{fmtDate(t.due, { weekday: 'short', day: 'numeric', month: 'short' })}</span></li>
        ))}
      </ul>
    </Card>
  )
}

// ------------------------------------------------------------------ Trackers
function Sparkline({ data, min, max, warn }: { data: Point[]; min: number; max: number; warn: boolean }) {
  const pts = data.slice(-14)
  const vals = pts.map((p) => p.value)
  const lo = Math.min(...vals, min), hi = Math.max(...vals, max)
  const w = 120, h = 36
  const path = pts.map((p, i) => `${(i / (pts.length - 1)) * w},${h - ((p.value - lo) / (hi - lo || 1)) * h}`).join(' ')
  const bandTop = h - ((max - lo) / (hi - lo || 1)) * h, bandBot = h - ((min - lo) / (hi - lo || 1)) * h
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-9 overflow-visible" preserveAspectRatio="none">
      <rect x={0} y={bandTop} width={w} height={Math.max(0, bandBot - bandTop)} fill="var(--brand)" opacity={0.07} />
      <polyline points={path} fill="none" stroke={warn ? '#f5a524' : 'var(--brand)'} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
function TrackerCard({ t, i, onOpen }: { t: Tracker; i: number; onOpen: () => void }) {
  const v = t.data[t.data.length - 1].value
  const prev = t.data[t.data.length - 8]?.value ?? v
  const s = statusOf(t, v)
  const warn = s !== 'ok'
  const diff = v - prev
  return (
    <button onClick={onOpen} className="text-left cursor-pointer group animate-fade-up" style={{ animationDelay: `${i * 50}ms` }}>
      <Card className={cn('p-5 h-full transition group-hover:shadow-pop group-hover:-translate-y-0.5', warn && 'ring-1 ring-amber-200')}>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-[13px] font-medium text-muted"><span className={cn('size-7 rounded-lg grid place-items-center [&>svg]:size-4', warn ? 'bg-amber-50 text-amber-600' : 'bg-brand-50 text-brand')}>{ICONS[t.key]}</span>{t.label}</span>
          <ChevronRight className="size-4 text-stone-300 group-hover:text-ink transition" />
        </div>
        <div className="mt-3 flex items-baseline gap-1.5"><span className="text-[28px] font-semibold tabular-nums tracking-tight">{fmtVal(t, v)}</span><span className="text-[13px] text-muted">{t.unit}</span></div>
        <div className="mt-1 flex items-center gap-2 text-[12px]">
          {warn ? <Badge tone="warning" dot>{s === 'high' ? 'Above' : 'Below'} your range</Badge> : <Badge tone="success" dot>In your range</Badge>}
          <span className="text-muted tabular-nums">{diff >= 0 ? '+' : ''}{fmtVal(t, diff)} vs last week</span>
        </div>
        <div className="mt-3"><Sparkline data={t.data} min={t.min} max={t.max} warn={warn} /></div>
        <div className="text-[11.5px] text-muted mt-1">Your range {fmtVal(t, t.min)}–{fmtVal(t, t.max)} {t.unit}</div>
      </Card>
    </button>
  )
}
function ChartTip({ active, payload, unit }: { active?: boolean; payload?: { value: number; payload: Point }[]; unit: string }) {
  if (!active || !payload?.length) return null
  return <div className="rounded-xl bg-surface shadow-pop border border-line px-3 py-2 text-[12.5px]"><div className="text-muted">{fmtDate(payload[0].payload.date, { day: 'numeric', month: 'short' })}</div><div className="font-semibold tabular-nums">{payload[0].value} {unit}</div></div>
}
function TrackerDetail({ t: live, onClose }: { t: Tracker | null; onClose: () => void }) {
  // Held so the panel still has something to draw while it animates out;
  // `live` is the real prop and is what decides whether it is open.
  const t = useExitValue(live)
  const [range, setRange] = useState<'7' | '30'>('7')
  if (!t) return null
  const pts = t.data.slice(range === '7' ? -7 : -30)
  const vals = pts.map((p) => p.value)
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length
  const out = pts.filter((p) => statusOf(t, p.value) !== 'ok').length
  return (
    <Modal open={!!live} onClose={onClose} size="lg" title={t.label} subtitle={`Personal range set by your care team: ${fmtVal(t, t.min)}–${fmtVal(t, t.max)} ${t.unit}`}>
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <Segmented value={range} onChange={setRange} options={[{ id: '7', label: '7 days' }, { id: '30', label: '30 days' }]} />
        <div className="flex gap-5 text-[13px]">
          <div><div className="text-muted text-[12px]">Average</div><b className="tabular-nums">{fmtVal(t, avg)} {t.unit}</b></div>
          <div><div className="text-muted text-[12px]">Lowest</div><b className="tabular-nums">{fmtVal(t, Math.min(...vals))}</b></div>
          <div><div className="text-muted text-[12px]">Highest</div><b className="tabular-nums">{fmtVal(t, Math.max(...vals))}</b></div>
        </div>
      </div>
      <div className="h-64 -mx-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={pts} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs><linearGradient id="trk" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="var(--brand)" stopOpacity={0.25} /><stop offset="100%" stopColor="var(--brand)" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="4 4" vertical={false} />
            <ReferenceArea y1={t.min} y2={t.max} fill="var(--brand)" fillOpacity={0.05} />
            <XAxis dataKey="date" tickFormatter={(d) => fmtDate(d, { day: 'numeric', month: 'short' })} tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} minTickGap={24} />
            <YAxis domain={['auto', 'auto']} tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} width={44} />
            <Tooltip content={<ChartTip unit={t.unit} />} />
            <Area type="monotone" dataKey="value" stroke="var(--brand)" strokeWidth={2} fill="url(#trk)" dot={{ r: 2.5, fill: 'var(--brand)' }} activeDot={{ r: 5 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className={cn('mt-4 rounded-xl p-4 text-[13.5px] flex gap-2.5', out ? 'bg-amber-50 text-amber-900 border border-amber-100' : 'bg-emerald-50 text-emerald-900 border border-emerald-100')}>
        {out ? <AlertTriangle className="size-4 mt-0.5 shrink-0" /> : <CheckCircle2 className="size-4 mt-0.5 shrink-0" />}
        {out ? `${out} reading${out > 1 ? 's' : ''} outside your range in this period. Your care team has been notified and is already following up.` : 'All readings were within your personal range. Keep it up!'}
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ Log reading
function LogModal({ open, onClose, trackers, onSaved }: { open: boolean; onClose: () => void; trackers: Tracker[]; onSaved: (k: string, v: number) => void }) {
  const [key, setKey] = useState(trackers[0]?.key ?? 'weight')
  const [value, setValue] = useState('')
  const [time, setTime] = useState(() => new Date().toTimeString().slice(0, 5))
  const [result, setResult] = useState<null | { s: string; v: number }>(null)
  const [save, saving] = useAction(M.logReading)
  const t = trackers.find((x) => x.key === key)!
  const num = parseFloat(value)
  const close = () => { onClose(); setTimeout(() => { setResult(null); setValue('') }, 200) }
  const submit = async () => {
    await save(key, num)
    onSaved(key, num)
    setResult({ s: statusOf(t, num), v: num })
  }
  return (
    <Modal open={open} onClose={close} size="sm" title={result ? 'Reading saved' : 'Log a reading'} subtitle={result ? undefined : 'Shared instantly with your care team'}
      footer={result ? <Button onClick={close}>Done</Button> : <><Button variant="ghost" onClick={close}>Cancel</Button><Button loading={saving} disabled={!value || isNaN(num)} onClick={submit}>Save reading</Button></>}>
      {result ? (
        <div className="text-center py-2 animate-fade-up">
          <div className={cn('mx-auto size-16 rounded-full grid place-items-center', result.s === 'ok' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600')}>{result.s === 'ok' ? <CheckCircle2 className="size-8" /> : <AlertTriangle className="size-8" />}</div>
          <div className="mt-4 text-[30px] font-semibold tabular-nums">{fmtVal(t, result.v)} <span className="text-base text-muted font-normal">{t.unit}</span></div>
          <p className="mt-1 font-medium">{result.s === 'ok' ? 'Great — that’s within your range.' : `That’s ${result.s === 'high' ? 'above' : 'below'} your personal range.`}</p>
          <p className="text-[13px] text-muted mt-1 max-w-xs mx-auto">{result.s === 'ok' ? 'No action needed. Keep logging at the same time each day.' : 'Your cardiac nurse has been alerted and may call you. If you feel breathless at rest or have chest pain, call 102.'}</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {trackers.map((x) => (
              <button key={x.key} onClick={() => setKey(x.key)} className={cn('rounded-xl border p-2.5 text-center text-[12px] font-medium transition cursor-pointer [&_svg]:size-4', key === x.key ? 'border-brand bg-brand-50 text-brand-700' : 'border-line hover:border-stone-300 text-ink/70')}>
                <span className="mx-auto mb-1 grid place-items-center">{ICONS[x.key]}</span>{x.label.replace('Resting ', '').replace('Fasting ', '')}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <Field label={`Value (${t.unit})`}><Input autoFocus type="number" inputMode="decimal" placeholder={fmtVal(t, t.data[t.data.length - 1].value)} value={value} onChange={(e) => setValue(e.target.value)} /></Field>
            <Field label="Time"><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
          </div>
          {value && !isNaN(num) && (
            <div className={cn('text-[13px] rounded-xl px-3 py-2 animate-fade-up', statusOf(t, num) === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800')}>
              {statusOf(t, num) === 'ok' ? 'Within your range' : `Outside your range (${fmtVal(t, t.min)}–${fmtVal(t, t.max)})`}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

// ------------------------------------------------------------------ Library
function LibraryModal({ open, onClose, existing, onAdd }: { open: boolean; onClose: () => void; existing: string[]; onAdd: (n: string) => void }) {
  const { data } = useAsync(() => api.trackerLibrary(), [])
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState<string | null>(null)
  const toast = useToast()
  const list = (data ?? []).filter((n) => n.toLowerCase().includes(q.toLowerCase()))
  const add = async (n: string) => { setAdding(n); await M.addTracker(n); setAdding(null); onAdd(n); toast.success(`${n} tracker added · your care team will set your range`) }
  return (
    <Modal open={open} onClose={onClose} title="Add a tracker" subtitle="Choose from 36 clinically validated trackers">
      <Input icon={<Search />} placeholder="Search trackers" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mt-4 grid sm:grid-cols-2 gap-2 max-h-[50vh] overflow-y-auto scroll-thin pr-1">
        {!data ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />) : list.map((n) => {
          const has = existing.some((e) => e.toLowerCase().includes(n.toLowerCase()) || n.toLowerCase().includes(e.toLowerCase().replace('resting ', '').replace('fasting ', '')))
          return (
            <div key={n} className="flex items-center justify-between rounded-xl border border-line px-3.5 h-12">
              <span className="text-sm font-medium">{n}</span>
              {has ? <span className="text-[12px] text-emerald-700 inline-flex items-center gap-1"><Check className="size-4" /> Tracking</span> : <Button size="sm" variant="outline" loading={adding === n} onClick={() => add(n)}>Add</Button>}
            </div>
          )
        })}
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ AI coach
function CoachCard() {
  const [tip, setTip] = useState<string | null>(null)
  const load = async () => { setTip(null); setTip(await api.coachTip()) }
  const L = useLang()
  const lang = toAiLang(L.ai)
  const shown = tip ? coachInLang(tip, lang) : null
  useEffect(() => { load() }, [])
  return (
    <Card className="ai-border p-5 md:p-6 animate-fade-up">
      <div className="flex items-start gap-4">
        <div className="size-11 rounded-2xl ai-gradient text-white grid place-items-center shrink-0"><Sparkles className="size-5" /></div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap"><h3 className="font-semibold">Your weekly coaching insight</h3><AIBadge>AI coach</AIBadge><AiLangSwitch className="ml-auto" value={lang} onChange={(l) => L.setAi(fromAiLang(l))} /></div>
          {shown ? <p key={lang} className="text-[15px] leading-relaxed mt-2 animate-fade-up">{shown}</p> : <div className="space-y-2 mt-3"><Skeleton className="h-3" /><Skeleton className="h-3 w-4/5" /></div>}
          <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
            <p className="text-[12px] text-muted max-w-md">General wellbeing guidance generated by AI from your readings. It is not medical advice — follow your care team’s instructions.</p>
            <div className="flex items-center gap-2">{shown && <ListenButton text={shown} lang={lang} />}<Button size="sm" variant="ghost" icon={<Sparkles className="size-4" />} onClick={load} disabled={!tip}>Refresh</Button></div>
          </div>
        </div>
      </div>
    </Card>
  )
}

// ------------------------------------------------------------------ Journal (Linked with /portal/log & Dashboard)
function Journal() {
  const nav = useNavigate()
  const store = useTwinStore()
  return (
    <Card className="animate-fade-up">
      <CardHeader
        title="Daily health journal"
        subtitle="Meals, stress & mood, sleep, hydration & symptoms"
        icon={<BookHeart />}
        action={
          <Button size="sm" variant="outline" icon={<Plus className="size-4" />} onClick={() => nav('/portal/log')}>
            Log entry
          </Button>
        }
      />
      <div className="px-5 pb-5 space-y-2.5">
        {store.logs.slice(0, 4).map((l) => {
          const dMeta = DOMAIN_META[l.logDomain ?? 'symptom']
          return (
            <div key={l.id} className="flex items-start gap-3 rounded-xl border border-line p-3 bg-stone-50/30">
              <span className={cn('inline-flex items-center gap-1 px-2 h-6 rounded-md text-[11px] font-semibold ring-1 ring-inset shrink-0 mt-0.5', dMeta.chipCls)}>
                {dMeta.short}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold truncate">{l.label}</span>
                  <span className="text-[11px] text-muted shrink-0">{l.timestamp}</span>
                </div>
                {l.metaChip && <div className="text-[11.5px] font-medium text-ink/70 mt-0.5">{l.metaChip}</div>}
                <p className="text-[12px] text-muted leading-snug mt-0.5 line-clamp-1">{l.detail}</p>
              </div>
            </div>
          )
        })}
        <Button size="sm" variant="ghost" className="w-full" onClick={() => nav('/portal/log')}>
          Open full Daily Health Log ({store.logs.length}) <ArrowRight className="size-3.5" />
        </Button>
      </div>
    </Card>
  )
}

// ------------------------------------------------------------------ Reminders
function Reminders() {
  const [list, setList] = useState(() => M.REMINDERS.map((r) => ({ ...r })))
  const toast = useToast()
  const icon = (k: string) => k === 'med' ? <Pill className="size-4" /> : k === 'measure' ? <Activity className="size-4" /> : <Footprints className="size-4" />
  return (
    <Card className="animate-fade-up">
      <CardHeader title="Reminders" subtitle={`${list.filter((r) => r.on).length} active · push & SMS`} icon={<Bell />} />
      <div className="px-5 pb-4 divide-y divide-line">
        {list.map((r) => (
          <div key={r.id} className="py-3 flex items-center gap-3">
            <span className={cn('size-8 rounded-lg grid place-items-center shrink-0', r.on ? 'bg-brand-50 text-brand' : 'bg-stone-100 text-stone-400')}>{icon(r.kind)}</span>
            <div className="flex-1 min-w-0"><div className="text-sm font-medium">{r.title}</div><div className="text-[12px] text-muted truncate">{r.detail}</div></div>
            <Toggle checked={r.on} onChange={(v) => { setList((l) => l.map((x) => x.id === r.id ? { ...x, on: v } : x)); toast.info(`${r.title} reminder ${v ? 'on' : 'paused'}`) }} />
          </div>
        ))}
      </div>
    </Card>
  )
}

// ------------------------------------------------------------------ Provider feedback
function Feedback() {
  return (
    <Card className="animate-fade-up">
      <CardHeader title="Notes from your care team" subtitle="Feedback on your readings" icon={<MessageSquareHeart />} />
      <div className="px-5 pb-5 space-y-3">
        {M.PROVIDER_FEEDBACK.map((f) => (
          <div key={f.id} className={cn('rounded-2xl p-4 border', f.tone === 'action' ? 'bg-amber-50/60 border-amber-100' : f.tone === 'praise' ? 'bg-emerald-50/60 border-emerald-100' : 'bg-stone-50 border-line')}>
            <div className="flex items-center gap-2.5"><Avatar name={f.from} size={28} /><div className="leading-tight"><div className="text-[13px] font-semibold">{f.from}</div><div className="text-[11.5px] text-muted">{ago(f.at)}</div></div>{f.tone === 'action' && <Badge tone="warning" className="ml-auto">Action</Badge>}</div>
            <p className="text-[13.5px] leading-relaxed mt-2.5">{f.text}</p>
          </div>
        ))}
      </div>
    </Card>
  )
}

// ------------------------------------------------------------------ Devices (Linked with /portal/devices & 3D Body Twin)
const HEALTH_DEV_ICON: Record<DeviceIconKind, React.ReactNode> = {
  watch: <Watch className="size-5" />,
  'bp-scale': <Gauge className="size-5" />,
  band: <Activity className="size-5" />,
  ring: <CircleDot className="size-5" />,
  cgm: <Droplet className="size-5" />,
}
function Devices() {
  const nav = useNavigate()
  const toast = useToast()
  const store = useTwinStore()
  const connectedCount = store.devices.filter((d) => d.connected).length
  return (
    <Card className="animate-fade-up">
      <CardHeader
        title="Connected devices"
        subtitle={`${connectedCount} of ${store.devices.length} streaming into RPM & 3D Twin`}
        icon={<Link2 />}
        action={
          <Button size="sm" variant="ghost" onClick={() => nav('/portal/devices')}>
            Hub <ArrowRight className="size-3.5" />
          </Button>
        }
      />
      <div className="px-5 pb-5 space-y-2.5">
        {store.devices.map((d) => (
          <div
            key={d.id}
            className={cn(
              'flex items-center gap-3 rounded-xl border p-3 transition',
              d.connected ? 'border-brand/35 bg-brand-50/20' : 'border-line bg-surface',
            )}
          >
            <span className={cn('size-10 rounded-xl grid place-items-center shrink-0', d.connected ? 'bg-brand text-white' : 'bg-stone-100 text-stone-500')}>
              {HEALTH_DEV_ICON[d.iconKind]}
            </span>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{d.name}</div>
              <div className="text-[12px] text-muted truncate">
                {d.connected ? `${d.metrics[0]?.label}: ${d.metrics[0]?.value} · ${d.lastSync}` : `${d.brand} · Paused`}
              </div>
            </div>
            <Toggle
              checked={d.connected}
              onChange={async () => {
                await twinApi.toggleDevice(d.id)
                toast.info(d.connected ? `${d.name} paused` : `${d.name} streaming into My Health & 3D Twin`)
              }}
            />
          </div>
        ))}
        {store.devices.length === 0 && <EmptyState icon={<Link2 />} title="No devices yet" />}
        <div className="pt-2 flex items-center justify-between gap-2">
          <Button size="sm" variant="secondary" className="flex-1" onClick={() => nav('/portal/devices')}>
            Manage devices
          </Button>
          <Button size="sm" variant="outline" icon={<Sparkles className="size-3.5 text-ai" />} onClick={() => nav('/portal/body-map')}>
            3D Twin
          </Button>
        </div>
      </div>
    </Card>
  )
}

function PatientGoalsSection({ pid }: { pid: string }) {
  useHospitalOps()
  const toast = useToast()
  const goals = getPatientGoals(pid)
  if (goals.length === 0) return null

  return (
    <Card className="p-5 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2.5">
          <span className="size-9 rounded-xl bg-brand-50 text-brand grid place-items-center shrink-0">
            <Target className="size-4.5" />
          </span>
          <div>
            <h2 className="font-semibold text-[16px]">Personalized goals from your doctor</h2>
            <p className="text-[12.5px] text-muted">Targets set by your Meridian clinicians · check off daily progress</p>
          </div>
        </div>
        <Badge tone="brand">{goals.filter((g) => g.completedToday).length}/{goals.length} checked today</Badge>
      </div>

      <div className="grid md:grid-cols-2 gap-3.5">
        {goals.map((g) => (
          <div key={g.id} className={cn('rounded-2xl border p-4 flex flex-col justify-between gap-3 transition', g.completedToday ? 'border-emerald-200 bg-emerald-50/35' : 'border-line bg-surface')}>
            <div>
              <div className="flex items-center justify-between gap-2">
                <Badge tone={g.status === 'needs-attention' ? 'warning' : 'brand'}>{g.category}</Badge>
                <span className="text-[11.5px] text-muted">Set by {g.prescribedBy}</span>
              </div>
              <div className="font-semibold text-[14.5px] mt-2">{g.title}</div>
              <div className="text-[12.5px] text-muted mt-0.5">
                Target: <b className="text-ink">{g.targetLabel}</b> · {g.currentLabel}
              </div>
              {g.clinicianNote && <p className="mt-2 text-[12px] text-ink/75 leading-relaxed bg-stone-50 border border-line/70 rounded-xl px-3 py-2">{g.clinicianNote}</p>}
            </div>

            <div className="space-y-2.5">
              <div>
                <div className="flex justify-between text-[11.5px] text-muted mb-1">
                  <span>Goal progress</span>
                  <span className="tabular-nums font-semibold text-ink">{g.progressPct}%</span>
                </div>
                <Progress value={g.progressPct} tone={g.completedToday ? 'success' : g.status === 'needs-attention' ? 'warning' : 'brand'} />
              </div>
              <Button
                size="sm"
                variant={g.completedToday ? 'secondary' : 'primary'}
                className="w-full"
                icon={<Check className="size-3.5" />}
                onClick={async () => {
                  await toggleGoalCheckInToday(pid, g.id)
                  toast.success(g.completedToday ? 'Daily check-in unmarked' : `Logged progress for "${g.title}" · shared with ${g.prescribedBy}`)
                }}
              >
                {g.completedToday ? 'Completed today' : 'Mark today’s target done'}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

