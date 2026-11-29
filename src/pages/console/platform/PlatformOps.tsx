import { useState } from 'react'
import { Area, AreaChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Activity, AlertOctagon, CalendarClock, CheckCircle2, ChevronDown, Database, Globe, HardDrive, Layers, Megaphone, PhoneCall, Plus, Radio, ServerCog, Siren, Timer, Users } from '../../../components/icons'
import { Avatar, Badge, Button, Card, CardHeader, Checkbox, Field, Input, Modal, PageHeader, Progress, Select, Skeleton, Table, Tabs, Td, Textarea } from '../../../components/ui'
import { OPERATOR, VENDOR, useAsync, useToast } from '../../../lib/hooks'
import { ago, cn, fmtDate, fmtTime } from '../../../lib/utils'
import * as P from '../../../lib/mock/platform'
import { AXIS, C2, C3, Dot, GRID, NoPhiNote, chartTip, sevTone } from './kit'

type Tab = 'status' | 'incidents' | 'oncall' | 'resilience'
const svcTone = (s: P.SvcStatus) => (s === 'operational' ? 'ok' : s === 'degraded' ? 'warn' : s === 'outage' ? 'bad' : 'info') as 'ok' | 'warn' | 'bad' | 'info'
const svcLabel: Record<P.SvcStatus, string> = { operational: 'Operational', degraded: 'Degraded', outage: 'Outage', maintenance: 'Maintenance' }
const dt = (iso: string) => `${fmtDate(iso, { day: 'numeric', month: 'short' })} ${fmtTime(iso)}`

export default function PlatformOps() {
  const toast = useToast()
  const o = useAsync(() => P.ops())
  const [tab, setTab] = useState<Tab>('status')
  const [declare, setDeclare] = useState(false)
  const [sched, setSched] = useState(false)
  const d = o.data
  const active = d?.incidents.filter((i) => i.status !== 'resolved') ?? []
  const degraded = d?.services.filter((s) => Object.values(s.regions).some((r) => r !== 'operational')).length ?? 0

  return (
    <>
      <PageHeader eyebrow={`${VENDOR.name} · Health & incidents`} title="Platform health" subtitle="Service status by region, SLOs and error budgets, incidents from detection to post-mortem, on-call, maintenance, backups and capacity."
        actions={<>
          <Button variant="secondary" icon={<CalendarClock className="size-4" />} onClick={() => setSched(true)}>Schedule maintenance</Button>
          <Button variant="danger" icon={<Siren className="size-4" />} onClick={() => setDeclare(true)}>Declare incident</Button>
        </>} />

      {d && (
        <div className={cn('mb-6 flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl p-4 animate-fade-up', active.length ? 'bg-amber-50 ring-1 ring-inset ring-amber-200' : 'bg-emerald-50 ring-1 ring-inset ring-emerald-200')}>
          {active.length ? <AlertOctagon className="size-5 text-amber-700 shrink-0" /> : <CheckCircle2 className="size-5 text-emerald-700 shrink-0" />}
          <div className="flex-1 text-[13.5px]"><b>{active.length ? `${active.length} active incident${active.length > 1 ? 's' : ''}, ${degraded} services degraded` : 'All systems operational'}</b> — {active.map((a) => `${a.id} ${a.sev} (${a.service}, ${a.tenants.map(P.tenantName).join(', ')})`).join(' · ')}</div>
          <Button size="sm" variant="secondary" onClick={() => setTab('incidents')}>View incidents</Button>
        </div>
      )}

      <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[{ id: 'status', label: 'Status & SLOs' }, { id: 'incidents', label: 'Incidents', count: active.length }, { id: 'oncall', label: 'On-call & maintenance' }, { id: 'resilience', label: 'Backups, queues & capacity' }]} />

      {!d ? <Card className="p-5"><Skeleton className="h-80" /></Card> : <div className="animate-fade-up">
        {tab === 'status' && <div className="space-y-6">
          <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-4">
            {d.slos.map((s) => {
              const burn = s.usedMin / s.budgetMin
              return (
                <Card key={s.id} className="p-4">
                  <div className="text-[12.5px] text-muted min-h-[34px]">{s.name}</div>
                  <div className="flex items-baseline gap-2 mt-1"><span className="text-2xl font-semibold tabular-nums">{s.actual}%</span><span className="text-[12px] text-muted">/ {s.target}%</span></div>
                  <Progress value={Math.min(100, burn * 100)} tone={burn > 1 ? 'danger' : burn > 0.75 ? 'warning' : 'success'} className="mt-2 h-1.5" />
                  <div className={cn('text-[11.5px] mt-1.5', burn > 1 ? 'text-rose-600 font-semibold' : 'text-muted')}>{burn > 1 ? `Budget exhausted (${Math.round(burn * 100)}%) — feature freeze on Messaging` : `${Math.round((1 - burn) * 100)}% error budget left · ${s.window}`}</div>
                </Card>
              )
            })}
          </div>
          <Card>
            <CardHeader icon={<ServerCog />} title="Service status" subtitle="Synthetic probes every 30 s per region" action={<Button size="sm" variant="ghost" icon={<Globe className="size-3.5" />} onClick={() => toast.info('Public status page status.arclight.cloud — hospital-scoped pages are published per incident')}>Status page</Button>} />
            <Table head={['Service', 'ap-south-1 (Mumbai)', 'me-central-1 (UAE)', 'p95', 'Error rate', 'Uptime 30 d', 'Owner']}>
              {d.services.map((s) => (
                <tr key={s.id}>
                  <Td className="min-w-[200px]"><div className="font-medium">{s.name}</div><div className="text-[11.5px] text-muted">{s.desc}</div></Td>
                  {(['ap-south-1', 'me-central-1'] as P.RegionId[]).map((r) => <Td key={r}><span className="inline-flex items-center gap-2 text-[12.5px] whitespace-nowrap"><Dot tone={svcTone(s.regions[r])} />{svcLabel[s.regions[r]]}</span></Td>)}
                  <Td className="tabular-nums whitespace-nowrap">{s.p95 >= 1000 ? `${(s.p95 / 1000).toFixed(1)} s` : `${s.p95} ms`}</Td>
                  <Td className={cn('tabular-nums', s.errRate > 1 && 'text-amber-700 font-semibold')}>{s.errRate}%</Td>
                  <Td className="tabular-nums">{s.uptime30}%</Td>
                  <Td className="text-[12.5px]">{s.owner}</Td>
                </tr>
              ))}
            </Table>
          </Card>
          <div className="grid xl:grid-cols-2 gap-6">
            <Card>
              <CardHeader title="API latency, last 24 h" subtitle="All regions · dashed = 400 ms SLO" />
              <div className="h-56 px-2 pb-4">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={d.hours} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="h" {...AXIS} interval={3} />
                    <YAxis {...AXIS} unit="ms" width={60} />
                    <Tooltip content={chartTip((v) => `${v} ms`)} />
                    <ReferenceLine y={400} stroke={C3} strokeDasharray="4 4" />
                    <Line type="monotone" dataKey="p95" name="p95" stroke="var(--brand)" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="p99" name="p99" stroke={C2} strokeWidth={1.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <CardHeader title="5xx error rate, last 24 h" subtitle="Rise in the last 2 h is the Narayani FHIR bridge (INC-2614)" />
              <div className="h-56 px-2 pb-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={d.hours} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                    <defs><linearGradient id="errg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C3} stopOpacity={0.35} /><stop offset="100%" stopColor={C3} stopOpacity={0} /></linearGradient></defs>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="h" {...AXIS} interval={3} />
                    <YAxis {...AXIS} unit="%" width={50} />
                    <Tooltip content={chartTip((v) => `${v}%`)} />
                    <Area type="monotone" dataKey="err" name="Error rate" stroke={C3} strokeWidth={2} fill="url(#errg)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        </div>}

        {tab === 'incidents' && <Incidents incidents={d.incidents} onChange={(i) => o.setData((x) => x && { ...x, incidents: x.incidents.map((y) => (y.id === i.id ? i : y)) })} />}

        {tab === 'oncall' && <OnCallMaint oncall={d.oncall} maint={d.maintenance} onSchedule={() => setSched(true)} />}

        {tab === 'resilience' && <Resilience backups={d.backups} queues={d.queues} capacity={d.capacity} />}
      </div>}

      <DeclareModal open={declare} onClose={() => setDeclare(false)} onDone={(id) => { setDeclare(false); setTab('incidents'); toast.success(`${id} declared — on-call paged, war room #inc-${id.toLowerCase()} opened`) }} />
      <ScheduleModal open={sched} onClose={() => setSched(false)} onDone={(m) => { o.setData((x) => x && { ...x, maintenance: [...x.maintenance, m] }); setSched(false); setTab('oncall'); toast.success(`${m.id} scheduled${m.notified ? ` — ${m.tenants.length} hospital admins and ${OPERATOR.short} notified` : ''}`) }} />
    </>
  )
}

function Incidents({ incidents, onChange }: { incidents: P.Incident[]; onChange: (i: P.Incident) => void }) {
  const toast = useToast()
  const [update, setUpdate] = useState<P.Incident | null>(null)
  const [status, setStatus] = useState<P.Incident['status']>('mitigated')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const active = incidents.filter((i) => i.status !== 'resolved')
  const past = incidents.filter((i) => i.status === 'resolved')
  const STEPS: [keyof P.Incident, string][] = [['detected', 'Detected'], ['acknowledged', 'Acknowledged'], ['mitigated', 'Mitigated'], ['resolved', 'Resolved']]
  return (
    <div className="space-y-6">
      {active.map((i) => (
        <Card key={i.id}>
          <div className="p-5">
            <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-[13px] font-semibold">{i.id}</span><Badge tone={sevTone(i.sev)}>{i.sev}</Badge><Badge tone="warning" dot>{i.status}</Badge>{i.statusPage ? <Badge tone="info">On status page</Badge> : <Badge>Not published</Badge>}<span className="ml-auto text-[12px] text-muted">IC {i.commander} · open {ago(i.detected)}</span></div>
            <h3 className="text-[16px] font-semibold mt-2">{i.title}</h3>
            <div className="text-[12.5px] text-muted mt-1">{i.service} · <span className="font-mono">{i.region}</span> · affected: {i.tenants.map(P.tenantName).join(', ')}</div>
            <div className="mt-4 grid grid-cols-4 gap-2">
              {STEPS.map(([k, l]) => {
                const at = i[k] as string | undefined
                return <div key={k} className={cn('rounded-xl p-2.5 text-center', at ? 'bg-brand-50' : 'bg-stone-50')}><div className={cn('text-[11.5px] font-medium', at ? 'text-brand-700' : 'text-muted')}>{l}</div><div className="text-[12px] tabular-nums mt-0.5">{at ? fmtTime(at) : '—'}</div></div>
              })}
            </div>
            <ol className="mt-4 space-y-2.5 border-l-2 border-line pl-4">
              {i.timeline.map((t) => <li key={t.at + t.text} className="text-[13px]"><span className="text-[11.5px] text-muted tabular-nums">{fmtTime(t.at)} · {t.by}</span><div>{t.text}</div></li>)}
            </ol>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => { setUpdate(i); setStatus(i.status === 'identified' ? 'mitigated' : 'resolved'); setNote('') }}>Post update</Button>
              {!i.statusPage && <Button size="sm" variant="secondary" icon={<Megaphone className="size-3.5" />} loading={busy === i.id} onClick={async () => { setBusy(i.id); await P.publishStatus(i.id); onChange({ ...i, statusPage: true }); setBusy(null); toast.success(`${i.id} published to the status page for ${i.tenants.map(P.tenantName).join(', ')}`) }}>Publish to status page</Button>}
              <Button size="sm" variant="ghost" icon={<PhoneCall className="size-3.5" />} onClick={() => toast.info(`Bridge dialled: ${i.commander} + SOH CSM + hospital IT`)}>Open bridge</Button>
            </div>
          </div>
        </Card>
      ))}
      <Card>
        <CardHeader icon={<Activity />} title="Past incidents (90 days)" subtitle={`${past.reduce((s, i) => s + i.downtimeMin, 0)} min user-facing downtime · every Sev1–3 has a published post-mortem`} />
        <div className="divide-y divide-line">
          {past.map((i) => (
            <div key={i.id}>
              <button className="w-full text-left px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 cursor-pointer hover:bg-stone-50/70" onClick={() => setOpen(open === i.id ? null : i.id)}>
                <span className="font-mono text-[12.5px] w-20 shrink-0">{i.id}</span>
                <Badge tone={sevTone(i.sev)} className="w-fit">{i.sev}</Badge>
                <span className="flex-1 text-[13.5px] font-medium">{i.title}</span>
                <span className="text-[12px] text-muted whitespace-nowrap">{fmtDate(i.detected)} · {i.downtimeMin} min · {i.tenants.length} hospitals</span>
                <ChevronDown className={cn('size-4 text-stone-400 transition', open === i.id && 'rotate-180')} />
              </button>
              {open === i.id && i.postmortem && (
                <div className="px-5 pb-5 grid md:grid-cols-2 gap-4 text-[13px]">
                  <div><div className="font-semibold mb-1">Root cause</div><p className="text-ink/80">{i.postmortem.rootCause}</p><div className="text-[12px] text-muted mt-2">IC {i.commander} · resolved {i.resolved ? dt(i.resolved) : '—'} · affected {i.tenants.map(P.tenantName).join(', ')}</div></div>
                  <div><div className="font-semibold mb-1">Corrective actions</div><ul className="space-y-1.5">{i.postmortem.actions.map((a) => <li key={a.text} className="flex gap-2">{a.done ? <CheckCircle2 className="size-4 text-emerald-600 shrink-0" /> : <Timer className="size-4 text-amber-600 shrink-0" />}<span>{a.text} <span className="text-muted">· {a.owner}</span></span></li>)}</ul></div>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>
      <NoPhiNote>Incident records name hospitals and services, never patients.</NoPhiNote>

      <Modal open={!!update} onClose={() => setUpdate(null)} title={`Update ${update?.id}`} subtitle="Posted to the incident timeline; published to the status page if enabled"
        footer={<><Button variant="ghost" onClick={() => setUpdate(null)}>Cancel</Button><Button disabled={note.trim().length < 8} loading={busy === 'upd'} onClick={async () => { if (!update) return; setBusy('upd'); const n = await P.updateIncident(update.id, status, note, 'Priya Nair'); onChange(n); setBusy(null); setUpdate(null); toast.success(`${n.id} → ${status}`) }}>Post update</Button></>}>
        <div className="space-y-4">
          <Field label="New status"><Select value={status} onChange={(e) => setStatus(e.target.value as P.Incident['status'])}>{['investigating', 'identified', 'mitigated', 'monitoring', 'resolved'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
          <Field label="Update"><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Hospital IT restarted MLLP listener; replaying 412 queued messages, error rate back under 0.5%." /></Field>
        </div>
      </Modal>
    </div>
  )
}

function OnCallMaint({ oncall, maint, onSchedule }: { oncall: typeof P.ONCALL; maint: P.Maint[]; onSchedule: () => void }) {
  const toast = useToast()
  const [sent, setSent] = useState<string[]>([])
  return (
    <div className="grid xl:grid-cols-[1fr_1.3fr] gap-6">
      <Card>
        <CardHeader icon={<Users />} title="On-call rota" subtitle="Follow-the-sun: Kathmandu, Bengaluru, Dubai" />
        <div className="px-5 pb-5 space-y-3">
          {oncall.map((w, i) => (
            <div key={w.week} className={cn('rounded-xl border p-3.5', i === 0 ? 'border-brand-200 bg-brand-50/40' : 'border-line')}>
              <div className="flex items-center justify-between"><span className="text-sm font-semibold">{w.week}</span><span className="text-[12px] text-muted">{fmtDate(w.from, { day: 'numeric', month: 'short' })} – {fmtDate(w.to, { day: 'numeric', month: 'short' })}</span></div>
              <div className="grid grid-cols-2 gap-2 mt-2.5">
                {[['Primary', w.primary], ['Secondary', w.secondary], ['Incident manager', w.im], ['Clinical AI', w.ai]].map(([l, n]) => (
                  <div key={l} className="flex items-center gap-2 min-w-0"><Avatar name={n} size={26} /><div className="min-w-0"><div className="text-[12.5px] font-medium truncate">{n}</div><div className="text-[11px] text-muted">{l}</div></div></div>
                ))}
              </div>
              {i === 0 && <Button size="sm" variant="secondary" className="mt-3" icon={<PhoneCall className="size-3.5" />} onClick={() => toast.success(`${w.primary} paged via PagerDuty — ack expected within 5 min`)}>Page primary</Button>}
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <CardHeader icon={<CalendarClock />} title="Maintenance windows" subtitle="Hospital admins and SOH are notified 72 h ahead" action={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={onSchedule}>Schedule</Button>} />
        <Table head={['Window', 'Start', 'Duration', 'Impact', 'Hospitals', 'Notice']}>
          {maint.map((m) => (
            <tr key={m.id}>
              <Td className="min-w-[220px]"><div className="flex items-center gap-2"><span className="font-mono text-[12px] text-muted">{m.id}</span>{m.status === 'in-progress' && <Badge tone="info" dot>In progress</Badge>}</div><div className="text-[13px] font-medium mt-0.5">{m.title}</div></Td>
              <Td className="whitespace-nowrap text-[12.5px]">{dt(m.start)}</Td>
              <Td className="tabular-nums">{m.durationMin} min</Td>
              <Td className="text-[12.5px] min-w-[160px]">{m.impact}</Td>
              <Td className="tabular-nums">{m.tenants.length || '—'}</Td>
              <Td>{m.notified || sent.includes(m.id) ? <Badge tone="success" dot>Sent</Badge> : <Button size="sm" variant="secondary" onClick={() => { setSent((x) => [...x, m.id]); toast.success(`Notice for ${m.id} sent to ${m.tenants.length} hospital admin(s) and ${OPERATOR.short} — in English and local language`) }}>Notify</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  )
}

function Resilience({ backups, queues, capacity }: { backups: typeof P.BACKUPS; queues: typeof P.QUEUES; capacity: typeof P.CAPACITY }) {
  const toast = useToast()
  const [drill, setDrill] = useState(false)
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader icon={<Database />} title="Backups & DR drills" subtitle="RPO/RTO achieved in the last restore test vs. contracted targets"
          action={<Button size="sm" loading={drill} onClick={async () => { setDrill(true); const r = await P.runDrill(); setDrill(false); toast.success(`Restore drill passed — shared cluster restored to sandbox: RPO ${r.rpo} min, RTO ${r.rto} min`) }}>Run restore drill</Button>} />
        <Table head={['Scope', 'Method', 'RPO target / achieved', 'RTO target / achieved', 'Last test', 'Result']}>
          {backups.map((b) => (
            <tr key={b.scope}>
              <Td className="font-medium min-w-[200px]">{b.scope}</Td>
              <Td className="text-[12.5px] min-w-[220px]">{b.method}</Td>
              <Td className="tabular-nums whitespace-nowrap">{b.rpoTarget} min / <b className="text-emerald-700">{b.rpoAchieved} min</b></Td>
              <Td className="tabular-nums whitespace-nowrap">{b.rtoTarget} min / <b className="text-emerald-700">{b.rtoAchieved} min</b></Td>
              <Td className="whitespace-nowrap text-[12.5px]">{fmtDate(b.lastRestore)}</Td>
              <Td>{b.result === 'pass' ? <Badge tone="success" dot>Pass</Badge> : <Badge tone="warning" dot>Pass with findings</Badge>}</Td>
            </tr>
          ))}
        </Table>
        <p className="px-5 py-3 text-[12px] text-muted border-t border-line">Region drill finding: DNS TTL on two hospital custom domains was 3600 s, slowing failover. Fixed to 300 s.</p>
      </Card>
      <div className="grid xl:grid-cols-2 gap-6">
        <Card>
          <CardHeader icon={<Layers />} title="Queue depths" subtitle="Live, refreshed every 15 s" />
          <div className="px-5 pb-5 space-y-3">
            {queues.map((q) => {
              const pct = (q.depth / q.max) * 100
              return (
                <div key={q.name}>
                  <div className="flex justify-between gap-3 text-[13px]"><span className="font-mono text-[12.5px] truncate">{q.name}</span><span className="tabular-nums text-muted shrink-0">{P.num(q.depth)} · oldest {q.age}</span></div>
                  <Progress value={pct} tone={pct > 40 ? 'warning' : 'brand'} className="mt-1.5 h-1.5" />
                </div>
              )
            })}
          </div>
        </Card>
        <Card>
          <CardHeader icon={<HardDrive />} title="Capacity" subtitle="Current utilisation and 90-day forecast (incl. Dhaka Heart & Al Noor go-lives)" />
          <div className="px-5 pb-5 space-y-3.5">
            {capacity.map((c) => (
              <div key={c.res}>
                <div className="flex justify-between text-[13px]"><span>{c.res}</span><span className={cn('tabular-nums', c.forecast >= 85 ? 'text-amber-700 font-semibold' : 'text-muted')}>{c.used}% → {c.forecast}%</span></div>
                <div className="relative h-2 rounded-full bg-stone-100 mt-1.5 overflow-hidden">
                  <div className="absolute inset-y-0 left-0 rounded-full bg-brand-200" style={{ width: `${c.forecast}%` }} />
                  <div className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: `${c.used}%` }} />
                </div>
              </div>
            ))}
            <Button size="sm" variant="secondary" onClick={() => toast.success('Capacity change CHG-31102 raised for ASR GPU pool')}>Raise capacity change</Button>
          </div>
        </Card>
      </div>
    </div>
  )
}

function DeclareModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (id: string) => void }) {
  const [f, setF] = useState({ title: '', sev: 'Sev3', service: P.SERVICES[0].name, region: 'ap-south-1', tenants: [] as string[] })
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} title="Declare incident" subtitle="Pages on-call, opens a war room and starts the timeline" size="lg"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" icon={<Radio className="size-4" />} disabled={f.title.length < 8} loading={busy} onClick={async () => { setBusy(true); await P.fakeCall(1000); setBusy(false); onDone('INC-2615') }}>Declare & page</Button></>}>
      <div className="space-y-4">
        <Field label="What is happening?"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Patient portal sign-in slow in ap-south-1" /></Field>
        <div className="grid sm:grid-cols-3 gap-4">
          <Field label="Severity"><Select value={f.sev} onChange={(e) => setF({ ...f, sev: e.target.value })}>{['Sev1', 'Sev2', 'Sev3', 'Sev4'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
          <Field label="Service"><Select value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })}>{P.SERVICES.map((s) => <option key={s.id}>{s.name}</option>)}</Select></Field>
          <Field label="Region"><Select value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })}><option>ap-south-1</option><option>me-central-1</option><option value="all">All regions</option></Select></Field>
        </div>
        <Field label="Affected hospitals">
          <div className="grid sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto scroll-thin">
            {P.tenantsSync().map((t) => <Checkbox key={t.id} checked={f.tenants.includes(t.id)} onChange={(v) => setF({ ...f, tenants: v ? [...f.tenants, t.id] : f.tenants.filter((x) => x !== t.id) })} label={<span className="text-[13px]">{t.short}</span>} />)}
          </div>
        </Field>
      </div>
    </Modal>
  )
}

function ScheduleModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (m: P.Maint) => void }) {
  const [f, setF] = useState({ title: '', region: 'ap-south-1' as P.RegionId | 'all', date: '', time: '02:00', duration: 30, impact: '', notify: true })
  const [busy, setBusy] = useState(false)
  const tenants = P.tenantsSync().filter((t) => f.region === 'all' || t.region === f.region).map((t) => t.id)
  return (
    <Modal open={open} onClose={onClose} title="Schedule maintenance" subtitle="Low-traffic windows: 01:00–04:00 local hospital time"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={f.title.length < 6 || !f.date} loading={busy} onClick={async () => { setBusy(true); const m = await P.scheduleMaintenance({ title: f.title, region: f.region, start: new Date(`${f.date}T${f.time}`).toISOString(), durationMin: f.duration, impact: f.impact || 'No user impact expected', tenants, notified: f.notify }); setBusy(false); onDone(m) }}>Schedule</Button></>}>
      <div className="space-y-4">
        <Field label="Change"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Redis 7.2 → 7.4 (session store)" /></Field>
        <div className="grid sm:grid-cols-3 gap-4">
          <Field label="Region"><Select value={f.region} onChange={(e) => setF({ ...f, region: e.target.value as P.RegionId | 'all' })}><option>ap-south-1</option><option>me-central-1</option><option value="all">All regions</option></Select></Field>
          <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Start (NPT)"><Input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field>
        </div>
        <div className="grid sm:grid-cols-[120px_1fr] gap-4">
          <Field label="Minutes"><Input type="number" min={5} value={f.duration} onChange={(e) => setF({ ...f, duration: Number(e.target.value) || 30 })} /></Field>
          <Field label="Expected impact"><Input value={f.impact} onChange={(e) => setF({ ...f, impact: e.target.value })} placeholder="≤ 30 s reconnect for active sessions" /></Field>
        </div>
        <Checkbox checked={f.notify} onChange={(v) => setF({ ...f, notify: v })} label={`Notify ${tenants.length} hospital admins and ${OPERATOR.short} (72 h and 1 h before)`} />
      </div>
    </Modal>
  )
}
