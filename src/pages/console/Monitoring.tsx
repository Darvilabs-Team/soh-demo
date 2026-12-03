import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Line, LineChart, ResponsiveContainer, YAxis } from 'recharts'
import {
  Activity, AlertTriangle, BellRing, Bluetooth, BrainCircuit, CheckCircle2, ChevronRight, ClipboardCheck, Droplet, Filter, Gauge, HeartPulse,
  Phone, Plus, RefreshCw, Scale, Search, Siren, Smartphone, Sparkles, TrendingUp, Video, Watch, Wifi,
} from '../../components/icons'
import {
  AIBadge, Avatar, Badge, Button, Card, CardHeader, Checkbox, Confidence, Drawer, EmptyState, Field, Input, Modal, PageHeader, Progress,
  Segmented, Select, Skeleton, SkeletonRows, Stat, StatusBadge, Table, Td, Tabs, Textarea, Toggle,
} from '../../components/ui'
import { api } from '../../lib/api'
import { PATIENTS } from '../../lib/data'
import { useCareScope } from '../../lib/careScope'
import { useAction, useAsync, useSession, useToast } from '../../lib/hooks'
import { ago, cn, onTone } from '../../lib/utils'
import { assignCarePlan, resyncIntegration, rpmRoster, type CarePlan, type DeviceKind, type Integration, type RpmRow } from '../../lib/mock/care'

type Alert = Awaited<ReturnType<typeof api.rpmOverview>>['alerts'][number]
const patientOf = (id: string) => PATIENTS.find((p) => p.id === id)!

const SEV = {
  critical: { bar: 'bg-rose-500', chip: 'bg-rose-50 text-rose-600 ring-rose-200', icon: <Siren />, label: 'Critical' },
  warning: { bar: 'bg-amber-500', chip: 'bg-amber-50 text-amber-700 ring-amber-200', icon: <AlertTriangle />, label: 'Warning' },
  info: { bar: 'bg-sky-400', chip: 'bg-sky-50 text-sky-700 ring-sky-200', icon: <BellRing />, label: 'Info' },
} as const

const DEVICE_ICON: Record<DeviceKind, { icon: ReactNode; label: string }> = {
  bp: { icon: <Gauge />, label: 'BP monitor' },
  scale: { icon: <Scale />, label: 'Smart scale' },
  watch: { icon: <Watch />, label: 'Smartwatch' },
  glucose: { icon: <Droplet />, label: 'Glucometer / CGM' },
  oximeter: { icon: <Activity />, label: 'Pulse oximeter' },
  phone: { icon: <Smartphone />, label: 'Phone app' },
}

export default function Monitoring() {
  const { role } = useSession()
  const nurse = role === 'team'
  const toast = useToast()
  const nav = useNavigate()
  const overview = useAsync(() => api.rpmOverview(), [])
  const roster = useAsync(() => rpmRoster(), [])
  const [ackFor, setAckFor] = useState<Alert | null>(null)
  const [assignOpen, setAssignOpen] = useState<{ patientId?: string; planId?: string } | null>(null)
  // A doctor's queue and roster hold only patients under their care.
  const care = useCareScope()

  const alerts = (overview.data?.alerts ?? []).filter((a) => care.canSee(a.patientId))
  const critical = alerts.filter((a) => a.severity === 'critical').length
  const aiAlerts = alerts.filter((a) => a.ai).length
  const enrolledTotal = roster.data?.plans.reduce((s, p) => s + p.enrolled, 0) ?? 1538

  const removeAlert = (id: string) => overview.setData((d) => (d ? { ...d, alerts: d.alerts.filter((a) => a.id !== id) } : d))

  const kpis = (
    <div className={cn('grid gap-4 animate-fade-up', nurse ? 'grid-cols-2 lg:grid-cols-5' : 'grid-cols-2 lg:grid-cols-5')}>
      {overview.loading ? Array.from({ length: 5 }).map((_, i) => <Card key={i} className="p-5"><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-20 mt-3" /><Skeleton className="h-3 w-28 mt-3" /></Card>) : (
        <>
          <Stat label="Enrolled patients" value={enrolledTotal.toLocaleString('en-IN')} icon={<HeartPulse />} delta={{ value: '38 this week', up: true }} hint={`${overview.data?.enrolled.length ?? 0} on your panel`} />
          <Stat label="Devices online" value={(overview.data?.devicesOnline ?? 1462).toLocaleString('en-IN')} icon={<Wifi />} tone="success" hint="95.1% of paired devices" />
          <Stat label="Adherence (7d)" value={`${Math.round((overview.data?.adherence ?? 0.86) * 100)}%`} icon={<ClipboardCheck />} delta={{ value: '3 pts', up: true }} hint="readings on schedule" />
          <Stat label="Open critical alerts" value={critical} icon={<Siren />} tone="danger" hint={critical ? 'median response 7 min' : 'queue clear'} />
          <Stat label="AI predictive alerts" value={aiAlerts} icon={<BrainCircuit />} tone="ai" hint="Sentinel v1.4 · last 24h" />
        </>
      )}
    </div>
  )

  const triage = (
    <TriageQueue
      alerts={alerts}
      loading={overview.loading}
      prominent={nurse}
      onAck={setAckFor}
      onOpen={(pid) => nav(`/app/monitoring/${pid}`)}
      onVideo={() => nav('/app/video')}
      onEscalated={(a) => toast.success(`Escalated to Dr. ${patientOf(a.patientId).provider === 'p1' ? 'Ananya Sharma' : 'on-call physician'} · paged via app & SMS`)}
    />
  )
  const devices = <DeviceCard integrations={roster.data?.integrations} />
  const patients = <PatientRoster rows={roster.data?.rows.filter((r) => care.canSee(r.patientId))} plans={roster.data?.plans ?? []} alerts={alerts} onOpen={(pid) => nav(`/app/monitoring/${pid}`)} />
  const library = <PlanLibrary plans={roster.data?.plans} onAssign={(planId) => setAssignOpen({ planId })} />

  return (
    <div>
      <PageHeader
        eyebrow={nurse ? 'Nursing · RPM triage' : 'Remote patient monitoring'}
        title={nurse ? 'Triage queue' : 'Monitoring command centre'}
        subtitle={nurse
          ? `Good shift, Grace. ${alerts.length} alerts need review — ${critical} critical. Acknowledge with a note, call or escalate.`
          : 'Live readings from home devices, AI early-warning and nurse-led triage across every care programme.'}
        actions={
          <>
            <Button variant="secondary" icon={<RefreshCw className="size-4" />} onClick={() => { overview.reload(); roster.reload(); toast.info('Readings refreshed · 1,462 devices polled') }}>Refresh</Button>
            <Button icon={<Plus className="size-4" />} onClick={() => setAssignOpen({})}>Assign care plan</Button>
          </>
        }
      />

      {nurse ? (
        <div className="space-y-6">
          {triage}
          {kpis}
          {patients}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">{library}</div>
            {devices}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {kpis}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">{triage}</div>
            {devices}
          </div>
          {patients}
          {library}
        </div>
      )}

      <AckModal alert={ackFor} onClose={() => setAckFor(null)} onDone={(id) => { removeAlert(id); setAckFor(null) }} />
      <AssignModal state={assignOpen} plans={roster.data?.plans ?? []} onClose={() => setAssignOpen(null)} onAssigned={() => roster.reload()} />
    </div>
  )
}

// ---------------------------------------------------------------- triage
function TriageQueue({ alerts, loading, prominent, onAck, onOpen, onVideo, onEscalated }: {
  alerts: Alert[]; loading: boolean; prominent: boolean; onAck: (a: Alert) => void; onOpen: (pid: string) => void; onVideo: () => void; onEscalated: (a: Alert) => void
}) {
  const [sev, setSev] = useState<'all' | 'critical' | 'warning' | 'info'>('all')
  const toast = useToast()
  const [calling, setCalling] = useState<string | null>(null)
  const [escalating, setEscalating] = useState<string | null>(null)
  const list = alerts.filter((a) => sev === 'all' || a.severity === sev)
  const count = (s: string) => alerts.filter((a) => a.severity === s).length

  return (
    <Card className={cn('animate-fade-up overflow-hidden', prominent && 'ring-1 ring-rose-100')}>
      <CardHeader
        icon={<Siren />}
        title="Alert triage queue"
        subtitle="Sorted by severity and AI-predicted risk · auto-escalates after 30 min"
        action={<Badge tone={count('critical') ? 'danger' : 'success'} dot>{count('critical') ? `${count('critical')} critical` : 'All clear'}</Badge>}
      />
      <Tabs
        className="px-3"
        value={sev}
        onChange={setSev}
        tabs={[
          { id: 'all', label: 'All', count: alerts.length },
          { id: 'critical', label: 'Critical', count: count('critical') },
          { id: 'warning', label: 'Warning', count: count('warning') },
          { id: 'info', label: 'Info', count: count('info') },
        ]}
      />
      {loading ? <SkeletonRows rows={4} /> : list.length === 0 ? (
        <EmptyState icon={<CheckCircle2 />} title="Queue is clear" body="Every alert in this view has been acknowledged. New readings stream in every few minutes." />
      ) : (
        <ul className={cn('divide-y divide-line', !prominent && 'max-h-[560px] overflow-y-auto scroll-thin')}>
          {list.map((a) => {
            const p = patientOf(a.patientId)
            const s = SEV[a.severity]
            return (
              <li key={a.id} className="relative pl-5 pr-4 sm:pr-5 py-4 hover:bg-stone-50/60 transition group">
                <span className={cn('absolute left-0 top-3 bottom-3 w-1 rounded-r-full', s.bar)} />
                <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                  <button onClick={() => onOpen(p.id)} className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer">
                    <span className={cn('size-9 shrink-0 rounded-xl grid place-items-center ring-1 ring-inset [&>svg]:size-4', s.chip)}>{s.icon}</span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-semibold text-[14.5px] text-ink">{a.metric}</span>
                        <span className="text-muted text-[13px]">·</span>
                        <span className="text-[13.5px] font-medium text-ink/80 group-hover:text-brand transition">{p.name}</span>
                        <span className="text-[12px] text-muted tabular-nums">{p.age}{p.sex} · {p.mrn}</span>
                      </span>
                      <span className="block text-[13.5px] text-ink/75 mt-1">{a.detail}</span>
                      <span className="mt-2 flex flex-wrap items-center gap-2">
                        <span className={cn('inline-flex items-center h-6 px-2 rounded-md text-[11.5px] font-semibold ring-1 ring-inset', s.chip)}>{s.label}</span>
                        {a.ai && <AIBadge>AI predicted</AIBadge>}
                        {a.ai && 'confidence' in a && typeof a.confidence === 'number' && <Confidence value={a.confidence} />}
                        <span className="text-[12px] text-muted tabular-nums">{ago(a.at)}</span>
                      </span>
                    </span>
                  </button>
                  <div className="flex flex-wrap items-center gap-1.5 sm:justify-end shrink-0 pl-12 sm:pl-0">
                    <Button size="sm" variant="primary" icon={<CheckCircle2 className="size-3.5" />} onClick={() => onAck(a)}>Acknowledge</Button>
                    <Button size="sm" variant="secondary" loading={calling === a.id} icon={<Phone className="size-3.5" />} onClick={async () => {
                      setCalling(a.id)
                      await new Promise((r) => setTimeout(r, 900))
                      setCalling(null)
                      toast.info(`Calling ${p.name.split(' ')[0]} on ${p.phone} · call recorded to chart`)
                    }}>Call</Button>
                    <Button size="sm" variant="secondary" icon={<Video className="size-3.5" />} onClick={onVideo}>Video</Button>
                    {a.severity !== 'info' && (
                      <Button size="sm" variant="ghost" loading={escalating === a.id} icon={<TrendingUp className="size-3.5" />} onClick={async () => {
                        setEscalating(a.id)
                        await new Promise((r) => setTimeout(r, 800))
                        setEscalating(null)
                        onEscalated(a)
                      }}>Escalate</Button>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function AckModal({ alert, onClose, onDone }: { alert: Alert | null; onClose: () => void; onDone: (id: string) => void }) {
  const [note, setNote] = useState('')
  const [followUp, setFollowUp] = useState(true)
  const [run, pending] = useAction((id: string, n: string) => api.acknowledgeAlert(id, n), { success: 'Alert acknowledged · note added to chart and audit log' })
  const quick = ['Spoke to patient — asymptomatic, recheck in 2h', 'Diuretic dose increased per protocol', 'Device mis-reading, re-measured normal', 'Booked video consult today']
  if (!alert) return null
  const p = patientOf(alert.patientId)
  return (
    <Modal
      open={!!alert}
      onClose={onClose}
      title="Acknowledge alert"
      subtitle={`${alert.metric} · ${p.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button loading={pending} icon={<CheckCircle2 className="size-4" />} onClick={async () => { await run(alert.id, note); setNote(''); onDone(alert.id) }}>Acknowledge</Button>
        </>
      }
    >
      <div className="rounded-2xl border border-line bg-stone-50/70 p-4 flex items-start gap-3">
        <Avatar name={p.name} size={40} />
        <div className="min-w-0">
          <div className="font-medium">{p.name}</div>
          <div className="text-[13px] text-muted">{alert.detail}</div>
          {alert.ai && 'confidence' in alert && typeof alert.confidence === 'number' && <div className="mt-2 flex items-center gap-2"><AIBadge>AI predicted</AIBadge><Confidence value={alert.confidence} /></div>}
        </div>
      </div>
      <Field label="Clinical note" className="mt-5">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you do, and what happens next?" />
      </Field>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {quick.map((q) => (
          <button key={q} onClick={() => setNote(q)} className="h-7 px-2.5 rounded-lg border border-line text-[12px] text-ink/75 hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700 transition cursor-pointer">{q}</button>
        ))}
      </div>
      <div className="mt-5"><Toggle checked={followUp} onChange={setFollowUp} label="Create follow-up task" description="Re-check readings in 4 hours and re-open if threshold still breached" /></div>
    </Modal>
  )
}

// ---------------------------------------------------------------- devices
function DeviceCard({ integrations }: { integrations?: Integration[] }) {
  const [list, setList] = useState<Integration[] | undefined>()
  const items = list ?? integrations
  const [syncing, setSyncing] = useState<string | null>(null)
  const toast = useToast()
  const total = items?.reduce((s, i) => s + i.syncs24h, 0) ?? 0
  return (
    <Card className="animate-fade-up flex flex-col">
      <CardHeader icon={<Bluetooth />} title="Device integrations" subtitle={items ? `${total.toLocaleString('en-IN')} syncs in 24h · 6 sources` : 'Loading sources…'} action={<Badge tone="success" dot>Live</Badge>} />
      {!items ? <SkeletonRows rows={5} /> : (
        <ul className="px-3 pb-3 space-y-1">
          {items.map((i) => (
            <li key={i.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-stone-50 transition">
              <span className="size-9 rounded-xl grid place-items-center text-[12px] font-bold shrink-0" style={onTone(i.color)}>{i.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[13.5px] font-medium truncate">{i.name}</span>
                  <span className={cn('size-1.5 rounded-full shrink-0', i.status === 'connected' ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse')} />
                </div>
                <div className="text-[12px] text-muted truncate">{i.kind} · {i.devices} devices · {i.latency} lag</div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[13px] font-semibold tabular-nums">{i.syncs24h.toLocaleString('en-IN')}</div>
                {i.status === 'degraded' ? (
                  <button disabled={syncing === i.id} onClick={async () => {
                    setSyncing(i.id)
                    const r = await resyncIntegration(i.id)
                    setSyncing(null)
                    setList((items ?? []).map((x) => (x.id === i.id ? { ...x, status: 'connected', latency: '1.8 min', lastSync: r.at } : x)))
                    toast.success(`${i.name} re-synced · backlog of 34 readings ingested`)
                  }} className="text-[11.5px] font-medium text-amber-700 hover:underline cursor-pointer inline-flex items-center gap-1">
                    <RefreshCw className={cn('size-3', syncing === i.id && 'animate-spin')} /> {syncing === i.id ? 'Syncing' : 'Resync'}
                  </button>
                ) : <div className="text-[11.5px] text-muted">{ago(i.lastSync)}</div>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto px-5 py-3 border-t border-line text-[12px] text-muted flex items-center gap-1.5"><Smartphone className="size-3.5" /> Readings ingest via the patient app, cloud APIs and BLE gateways</div>
    </Card>
  )
}

// ---------------------------------------------------------------- roster
function Spark({ data, flag }: { data: number[]; flag: RpmRow['primary']['flag'] }) {
  const color = flag === 'normal' ? 'var(--brand)' : flag === 'high' ? '#e5484d' : '#f5a524'
  return (
    <div className="h-8 w-28">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data.map((v, i) => ({ i, v }))} margin={{ top: 4, right: 2, bottom: 4, left: 2 }}>
          <YAxis hide domain={['dataMin', 'dataMax']} />
          <Line type="monotone" dataKey="v" stroke={color} strokeWidth={1.75} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function PatientRoster({ rows, plans, alerts, onOpen }: { rows?: RpmRow[]; plans: CarePlan[]; alerts: Alert[]; onOpen: (pid: string) => void }) {
  const [plan, setPlan] = useState('')
  const [risk, setRisk] = useState<'all' | 'high' | 'moderate' | 'low'>('all')
  const [q, setQ] = useState('')
  const filtered = useMemo(() => (rows ?? []).filter((r) => {
    const p = patientOf(r.patientId)
    return (!plan || r.plan === plan) && (risk === 'all' || p.risk === risk) && (!q || p.name.toLowerCase().includes(q.toLowerCase()))
  }), [rows, plan, risk, q])

  return (
    <Card className="animate-fade-up">
      <CardHeader icon={<HeartPulse />} title="Enrolled patients" subtitle="Latest readings, 14-day trends and adherence for your panel" />
      <div className="px-5 pb-4 flex flex-col lg:flex-row gap-3 lg:items-center">
        <Input icon={<Search />} placeholder="Search patient" value={q} onChange={(e) => setQ(e.target.value)} className="lg:w-64" />
        <div className="flex items-center gap-2">
          <Filter className="size-4 text-muted shrink-0" />
          <Select value={plan} onChange={(e) => setPlan(e.target.value)} className="lg:w-52">
            <option value="">All care plans</option>
            {plans.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
          </Select>
        </div>
        <Segmented className="self-start overflow-x-auto max-w-full" value={risk} onChange={setRisk} options={[{ id: 'all', label: 'All risk' }, { id: 'high', label: 'High' }, { id: 'moderate', label: 'Moderate' }, { id: 'low', label: 'Low' }]} />
        <span className="lg:ml-auto text-[12.5px] text-muted tabular-nums">{filtered.length} of {rows?.length ?? 0} patients</span>
      </div>
      {!rows ? <SkeletonRows rows={5} /> : filtered.length === 0 ? (
        <EmptyState icon={<Search />} title="No patients match" body="Try a different care plan or risk filter." />
      ) : (
        <Table head={['Patient', 'Care plan', 'Latest reading', '14-day trend', 'Adherence', 'Devices', 'Last sync', '']}>
          {filtered.map((r) => {
            const p = patientOf(r.patientId)
            const open = alerts.filter((a) => a.patientId === r.patientId && a.severity !== 'info').length
            const planColor = plans.find((x) => x.name === r.plan)?.color ?? '#94a3b8'
            return (
              <tr key={r.patientId} onClick={() => onOpen(r.patientId)} className="hover:bg-stone-50/70 cursor-pointer transition">
                <Td>
                  <div className="flex items-center gap-3 min-w-[200px]">
                    <Avatar name={p.name} size={36} />
                    <div className="min-w-0">
                      <div className="font-medium flex items-center gap-2">{p.name}{open > 0 && <span className="size-2 rounded-full bg-rose-500" title={`${open} open alerts`} />}</div>
                      <div className="text-[12px] text-muted">{p.age}{p.sex} · {p.conditions[0]}</div>
                    </div>
                  </div>
                </Td>
                <Td><span className="inline-flex items-center gap-2 whitespace-nowrap text-[13px]"><span className="size-2 rounded-full" style={{ background: planColor }} />{r.plan}</span></Td>
                <Td>
                  <div className="whitespace-nowrap">
                    <span className={cn('font-semibold tabular-nums', r.primary.flag === 'high' && 'text-rose-600', r.primary.flag === 'low' && 'text-amber-600')}>{r.primary.value}</span>
                    <span className="text-[12px] text-muted ml-1">{r.primary.unit}</span>
                    <div className="text-[12px] text-muted">{r.primary.label} · {r.secondary.label} {r.secondary.value}</div>
                  </div>
                </Td>
                <Td><Spark data={r.primary.trend} flag={r.primary.flag} /></Td>
                <Td>
                  <div className="flex items-center gap-2 w-32">
                    <Progress value={r.adherence * 100} tone={r.adherence >= 0.85 ? 'success' : r.adherence >= 0.75 ? 'warning' : 'danger'} className="flex-1 h-1.5" />
                    <span className="text-[12.5px] tabular-nums font-medium w-9 text-right">{Math.round(r.adherence * 100)}%</span>
                  </div>
                </Td>
                <Td>
                  <div className="flex items-center gap-1">
                    {r.devices.map((d) => <span key={d} title={DEVICE_ICON[d].label} className="size-7 rounded-lg bg-stone-100 text-ink/70 grid place-items-center [&>svg]:size-3.5">{DEVICE_ICON[d].icon}</span>)}
                  </div>
                </Td>
                <Td className="text-[12.5px] text-muted whitespace-nowrap">{ago(r.lastSync)}</Td>
                <Td><ChevronRight className="size-4 text-stone-400" /></Td>
              </tr>
            )
          })}
        </Table>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------- care plans
function PlanLibrary({ plans, onAssign }: { plans?: CarePlan[]; onAssign: (planId: string) => void }) {
  const [view, setView] = useState<CarePlan | null>(null)
  return (
    <Card className="animate-fade-up">
      <CardHeader icon={<ClipboardCheck />} title="Care-plan library" subtitle="Evidence-based programmes with trackers, personal thresholds and escalation paths" />
      {!plans ? <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4 p-5 pt-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}</div> : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4 p-5 pt-2">
          {plans.map((p) => (
            <div key={p.id} className="group relative rounded-2xl border border-line p-4 hover:border-stone-300 hover:shadow-card transition flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="size-10 rounded-xl grid place-items-center text-[12px] font-bold" style={onTone(p.color)}>{p.short}</span>
                  <div>
                    <div className="font-semibold text-[14.5px]">{p.name}</div>
                    <div className="text-[12px] text-muted tabular-nums">{p.enrolled} enrolled · {p.cadence}</div>
                  </div>
                </div>
              </div>
              <p className="text-[12.5px] text-muted mt-3 leading-relaxed">{p.description}</p>
              <ul className="mt-3 mb-4 space-y-1.5">
                {p.trackers.slice(0, 3).map((t) => (
                  <li key={t.name} className="flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="text-ink/80 truncate">{t.name}</span>
                    <span className="text-muted tabular-nums truncate text-right">{t.threshold}</span>
                  </li>
                ))}
                {p.trackers.length > 3 && <li className="text-[12px] text-muted">+{p.trackers.length - 3} more trackers</li>}
              </ul>
              <div className="mt-auto pt-3 border-t border-line flex items-center justify-between gap-2">
                <button onClick={() => setView(p)} className="text-[13px] font-medium text-ink/70 hover:text-ink cursor-pointer">View thresholds</button>
                <Button size="sm" variant="outline" icon={<Plus className="size-3.5" />} onClick={() => onAssign(p.id)}>Assign</Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <Drawer
        open={!!view}
        onClose={() => setView(null)}
        title={view ? `${view.name} programme` : ''}
        subtitle={view ? `${view.enrolled} patients enrolled · ${view.cadence} readings` : ''}
        footer={view && <Button icon={<Plus className="size-4" />} onClick={() => { const id = view.id; setView(null); onAssign(id) }}>Assign to patient</Button>}
      >
        {view && (
          <div className="space-y-6">
            <p className="text-sm text-ink/80 leading-relaxed">{view.description}</p>
            <div>
              <h4 className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Trackers & default thresholds</h4>
              <ul className="rounded-2xl border border-line divide-y divide-line">
                {view.trackers.map((t) => (
                  <li key={t.name} className="flex items-center justify-between gap-4 px-4 py-3">
                    <span className="text-sm font-medium">{t.name}</span>
                    <span className="text-[13px] text-muted tabular-nums text-right">{t.threshold}</span>
                  </li>
                ))}
              </ul>
              <p className="text-[12px] text-muted mt-2">Thresholds can be personalised per patient from their monitoring view.</p>
            </div>
            <div>
              <h4 className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Escalation pathway</h4>
              <div className="rounded-2xl bg-rose-50/60 border border-rose-100 p-4 text-sm text-ink/80 flex gap-3"><Siren className="size-4 text-rose-500 shrink-0 mt-0.5" />{view.escalation}</div>
            </div>
            <div className="rounded-2xl ai-border bg-ai-50/50 p-4">
              <div className="flex items-center gap-2"><AIBadge>Sentinel early warning</AIBadge></div>
              <p className="text-[13px] text-ink/75 mt-2">Predictive model trained on 2.1M de-identified readings flags deterioration 3–5 days before thresholds are crossed. All predictions route to a nurse for review.</p>
            </div>
          </div>
        )}
      </Drawer>
    </Card>
  )
}

function AssignModal({ state, plans, onClose, onAssigned }: { state: { patientId?: string; planId?: string } | null; plans: CarePlan[]; onClose: () => void; onAssigned: () => void }) {
  const open = !!state
  const care = useCareScope()
  const [patientId, setPatientId] = useState('')
  const [planId, setPlanId] = useState('')
  const [start, setStart] = useState(new Date().toISOString().slice(0, 10))
  const [devices, setDevices] = useState<string[]>(['Phone app'])
  const [notify, setNotify] = useState(true)
  const [key, setKey] = useState<unknown>(null)
  if (open && key !== state) {
    setKey(state)
    setPatientId(state?.patientId ?? '')
    setPlanId(state?.planId ?? plans[0]?.id ?? '')
  }
  const [run, pending] = useAction(assignCarePlan, { success: (r) => `${r.plan} plan assigned to ${r.patient} · onboarding kit sent` })
  const deviceOpts = ['Phone app', 'BP monitor (Omron)', 'Smart scale (Withings)', 'Pulse oximeter', 'Glucometer', 'Dexcom CGM', 'Apple Watch / Wear OS']

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Assign care plan"
      subtitle="Enrol a patient in a monitoring programme. Devices are shipped or paired from the patient app."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button loading={pending} disabled={!patientId || !planId} icon={<CheckCircle2 className="size-4" />} onClick={async () => { await run(patientId, planId, { start, devices }); onAssigned(); onClose() }}>Assign plan</Button>
        </>
      }
    >
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Patient">
          <Select value={patientId} onChange={(e) => setPatientId(e.target.value)}>
            <option value="">Select patient…</option>
            {PATIENTS.filter((p) => care.canSee(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.mrn}</option>)}
          </Select>
        </Field>
        <Field label="Start date"><Input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
      </div>
      <div className="mt-5">
        <div className="text-[13px] font-medium text-ink/80 mb-2">Programme</div>
        <div className="grid sm:grid-cols-3 gap-2">
          {plans.map((p) => (
            <button key={p.id} onClick={() => setPlanId(p.id)} className={cn('text-left rounded-xl border p-3 transition cursor-pointer', planId === p.id ? 'border-brand bg-brand-50 ring-4 ring-brand/10' : 'border-line hover:border-stone-300')}>
              <span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: p.color }} /><span className="text-[13.5px] font-medium">{p.name}</span></span>
              <span className="block text-[12px] text-muted mt-1">{p.trackers.length} trackers · {p.cadence}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-5">
        <div className="text-[13px] font-medium text-ink/80 mb-2">Devices</div>
        <div className="grid sm:grid-cols-2 gap-2">
          {deviceOpts.map((d) => <Checkbox key={d} label={d} checked={devices.includes(d)} onChange={(v) => setDevices((x) => (v ? [...x, d] : x.filter((y) => y !== d)))} />)}
        </div>
      </div>
      <div className="mt-5 rounded-2xl border border-line p-4">
        <Toggle checked={notify} onChange={setNotify} label="Send onboarding to patient" description="WhatsApp + app notification with device pairing guide and consent form" />
      </div>
      <div className="mt-4 flex items-center gap-2 text-[12.5px] text-muted"><Sparkles className="size-3.5 text-ai" /> Thresholds start from programme defaults and can be personalised once 7 days of baseline readings arrive.</div>
    </Modal>
  )
}
