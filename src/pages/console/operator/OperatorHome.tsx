import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  AlertTriangle, ArrowRight, BadgeDollarSign, Building2, CalendarClock, CheckCircle2, CircleDollarSign, ClipboardCheck, FileText, Headset, Layers, PhoneCall, Plug, Receipt, Rocket, TrendingDown, Users, Video,
} from '../../../components/icons'
import { Badge, Button, Card, CardHeader, Drawer, PageHeader, Progress, Segmented, Skeleton, Stat, Table, Td } from '../../../components/ui'
import { ROLE_USER, OPERATOR, VENDOR, useAsync, useToast } from '../../../lib/hooks'
import { cn } from '../../../lib/utils'
import { NETWORK } from '../../../lib/mock/network'
import { ACTIVITY, FX, H, STAGES, daysUntil, nprShort, op, subOf, type OpTask, type Risk } from '../../../lib/mock/operator'
import { AXIS, GRID, HospitalCell, RagBadge, fmtD, tip } from './kit'

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }
const SIGNAL_ICON = { adoption: <TrendingDown className="size-3.5" />, overdue: <Receipt className="size-3.5" />, integration: <Plug className="size-3.5" />, renewal: <CalendarClock className="size-3.5" />, onboarding: <Rocket className="size-3.5" /> }
const TASK_ICON: Record<OpTask['kind'], React.ReactNode> = { call: <PhoneCall className="size-4" />, review: <ClipboardCheck className="size-4" />, approve: <CheckCircle2 className="size-4" />, meeting: <Users className="size-4" />, billing: <FileText className="size-4" /> }

export default function OperatorHome() {
  const nav = useNavigate()
  const toast = useToast()
  const { data, loading, setData } = useAsync(() => op.home())
  const [chan, setChan] = useState<'network' | 'hospital'>('network')
  const [risk, setRisk] = useState<Risk | null>(null)
  const [nudging, setNudging] = useState(false)
  const me = ROLE_USER.operator
  const rev = data?.rev
  const totals = rev?.total
  const gross = totals ? totals.subscription + totals.usage + totals.callCentre + totals.setup : 0
  const margin = totals ? gross - totals.vendor : 0

  const byHospital = useMemo(() => ACTIVITY.filter((a) => a.patients > 0).sort((a, b) => b.patients - a.patients).map((a) => ({ name: H(a.hospitalId).short, ...a.consults })), [])
  const toggle = async (t: OpTask) => {
    setData((d) => d && { ...d, tasks: d.tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)) })
    await op.toggleTask(t.id)
  }
  const doNudge = async () => {
    if (!risk) return
    setNudging(true)
    await op.nudgeRisk(risk.hospitalId)
    setNudging(false)
    toast.success(`Action logged for ${H(risk.hospitalId).short} — ${risk.owner} notified on Slack and email`)
    setRisk(null)
  }

  return (
    <>
      <PageHeader
        eyebrow={`${OPERATOR.name} · ${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`}
        title={`${greeting()}, ${me.name.split(' ')[0]}`}
        subtitle={data ? `${data.counts.live + data.counts.pilot} hospitals live across Nepal, India, Bangladesh and UAE, ${data.projects.filter((p) => p.stage < 8).length} in onboarding. ${data.risks.filter((r) => r.severity !== 'moderate').length} accounts need attention before Friday.` : 'Loading your network…'}
        actions={<>
          <Button variant="secondary" icon={<Rocket className="size-4" />} onClick={() => nav('/app/onboarding')}>Onboarding pipeline</Button>
          <Button icon={<Receipt className="size-4" />} onClick={() => nav('/app/plans-billing?tab=invoices')}>Invoice run</Button>
        </>}
      />

      {/* Revenue hero */}
      {loading || !totals ? <Skeleton className="h-[230px] rounded-3xl mb-6" /> : (
        <div className="relative overflow-hidden rounded-3xl bg-panel text-white p-6 md:p-7 mb-6 grain animate-fade-up">
          <div className="relative grid lg:grid-cols-[1.1fr_1.4fr] gap-6 items-center">
            <div>
              <div className="text-[12px] font-semibold uppercase tracking-wider text-brand-200">SOH revenue · {new Date().toLocaleDateString('en-GB', { month: 'long' })} forecast (NPR)</div>
              <div className="font-display text-[40px] md:text-[46px] leading-none mt-2 tabular-nums">{nprShort(gross)}</div>
              <div className="mt-2 text-white/60 text-[13.5px]">INR, BDT and AED tenants converted at month-end treasury rates · ₹1 = Rs. {FX.INR.toFixed(2)} · ৳1 = Rs. {FX.BDT.toFixed(2)} · AED 1 = Rs. {FX.AED.toFixed(2)}</div>
              <div className="mt-5 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-2 rounded-xl bg-emerald-400/15 ring-1 ring-emerald-300/30 px-3 py-1.5 text-[13px]"><CircleDollarSign className="size-4 text-emerald-300" /> Gross margin <b className="tabular-nums">{nprShort(margin)}</b> · {((margin / gross) * 100).toFixed(1)}%</span>
                <span className="inline-flex items-center gap-2 rounded-xl bg-white/[0.07] ring-1 ring-white/10 px-3 py-1.5 text-[13px]">MRR <b className="tabular-nums">{nprShort(data!.mrr)}</b> · ARR {nprShort(data!.mrr * 12)}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                ['Subscriptions', totals.subscription, 'Plans + add-ons, net of discounts'],
                ['Usage overage', totals.usage, 'SMS, AI Scribe, video, WhatsApp'],
                ['Call-centre fees', totals.callCentre, 'Retainers + Rs. 40 / booking'],
                [`Owed to ${VENDOR.short}`, -totals.vendor, 'Platform fees + metered infra'],
              ].map(([l, v, h]) => (
                <div key={l as string} className="rounded-2xl bg-white/[0.07] ring-1 ring-white/10 p-3.5 min-w-0">
                  <div className="text-[11.5px] text-white/50 truncate">{l}</div>
                  <div className={cn('font-semibold tabular-nums mt-1 text-[17px] truncate', (v as number) < 0 && 'text-rose-300')}>{(v as number) < 0 ? '−' : ''}{nprShort(Math.abs(v as number))}</div>
                  <div className="text-[11px] text-white/60 mt-1 leading-snug">{h}</div>
                </div>
              ))}
              <div className="col-span-2 sm:col-span-4 h-[70px] -mx-1">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={rev!.trend} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
                    <defs><linearGradient id="opRev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5eead4" stopOpacity={0.45} /><stop offset="100%" stopColor="#5eead4" stopOpacity={0} /></linearGradient></defs>
                    <YAxis hide domain={['dataMin', 'dataMax']} />
                    <Tooltip {...tip} formatter={(v) => nprShort(Number(v))} labelStyle={{ color: 'var(--color-ink)' }} />
                    <Area type="monotone" dataKey="subscription" name="Subscriptions" stroke="#5eead4" strokeWidth={2} fill="url(#opRev)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {loading || !data ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[124px] rounded-2xl" />) : <>
          <Stat label="Hospitals on the network" value={NETWORK.length} icon={<Building2 />} hint={`${data.counts.live} live · ${data.counts.pilot} pilot · ${data.counts.onboarding} onboarding · ${data.counts.suspended} suspended`} />
          <Stat label="Patients served this month" value={data.patients.toLocaleString('en-IN')} icon={<Users />} delta={{ value: '8.4% vs Oct', up: true }} hint={`${data.newPatients.toLocaleString('en-IN')} new`} />
          <Stat label="Consults this month" value={data.channels.reduce((a, c) => a + c.value, 0).toLocaleString('en-IN')} icon={<Video />} tone="ai" delta={{ value: '11.2%', up: true }} hint={`${Math.round((data.channels.find((c) => c.id === 'video')!.value / data.channels.reduce((a, c) => a + c.value, 0)) * 100)}% video`} />
          <Stat label="Overdue receivables" value={nprShort(data.overdue.amount)} icon={<BadgeDollarSign />} tone="danger" hint={`${data.overdue.hospitals} hospitals · oldest ${data.overdue.oldestDays} days`} />
        </>}
      </div>

      <div className="grid xl:grid-cols-[1.5fr_1fr] gap-6 mb-6">
        <Card className="animate-fade-up min-w-0">
          <CardHeader title="Revenue vs what SOH owes the vendor" subtitle={`Last 6 months, NPR · margin after ${VENDOR.name} platform fees`} icon={<BadgeDollarSign />}
            action={<Button size="sm" variant="ghost" onClick={() => nav('/app/plans-billing?tab=vendor')}>Cost view <ArrowRight className="size-3.5" /></Button>} />
          <div className="h-[280px] px-2 pb-4">
            {loading || !rev ? <Skeleton className="h-full mx-3" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={rev.trend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid {...GRID} />
                  <XAxis dataKey="month" tick={AXIS} axisLine={false} tickLine={false} />
                  <YAxis tick={AXIS} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => `${(v / 1e5).toFixed(0)}L`} />
                  <Tooltip {...tip} formatter={(v, n) => [nprShort(Number(v)), n]} />
                  <Bar dataKey="subscription" name="Subscriptions" stackId="r" fill="var(--brand)" radius={[0, 0, 0, 0]} barSize={28} />
                  <Bar dataKey="usage" name="Usage overage" stackId="r" fill="#6d5dfc" barSize={28} />
                  <Bar dataKey="callCentre" name="Call-centre fees" stackId="r" fill="#f5a524" radius={[6, 6, 0, 0]} barSize={28} />
                  <Line dataKey="vendor" name={`Owed to ${VENDOR.short}`} stroke="#e5484d" strokeWidth={2} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 px-5 pb-5 text-[12px] text-muted">
            {[['var(--brand)', 'Subscriptions'], ['#6d5dfc', 'Usage overage'], ['#f5a524', 'Call-centre fees'], ['#e5484d', `Owed to ${VENDOR.short}`]].map(([c, l]) => <span key={l} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: c }} />{l}</span>)}
          </div>
        </Card>

        <Card className="animate-fade-up min-w-0">
          <CardHeader title="Consults by channel" subtitle="All hospitals, this month" icon={<Video />}
            action={<Segmented value={chan} onChange={setChan} options={[{ id: 'network', label: 'Mix' }, { id: 'hospital', label: 'By hospital' }]} />} />
          {loading || !data ? <Skeleton className="h-[260px] mx-5 mb-5" /> : chan === 'network' ? (
            <div className="px-5 pb-5 flex flex-col sm:flex-row items-center gap-4">
              <div className="size-[170px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.channels} dataKey="value" nameKey="label" innerRadius={52} outerRadius={80} paddingAngle={2} stroke="none">
                      {data.channels.map((c) => <Cell key={c.id} fill={c.color} />)}
                    </Pie>
                    <Tooltip {...tip} formatter={(v) => Number(v).toLocaleString('en-IN')} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1 w-full space-y-2.5">
                {data.channels.map((c) => {
                  const total = data.channels.reduce((a, x) => a + x.value, 0)
                  return (
                    <div key={c.id}>
                      <div className="flex items-center justify-between text-[13px]"><span className="inline-flex items-center gap-2"><span className="size-2.5 rounded-sm" style={{ background: c.color }} />{c.label}</span><span className="tabular-nums font-medium">{c.value.toLocaleString('en-IN')} <span className="text-muted font-normal">· {((c.value / total) * 100).toFixed(0)}%</span></span></div>
                    </div>
                  )
                })}
                <p className="text-[12px] text-muted pt-1">Phone = bookings made by the SOH contact centre on behalf of hospitals.</p>
              </div>
            </div>
          ) : (
            <div className="h-[260px] px-2 pb-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byHospital} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" tick={{ ...AXIS, fontSize: 11 }} width={96} axisLine={false} tickLine={false} />
                  <Tooltip {...tip} formatter={(v) => Number(v).toLocaleString('en-IN')} />
                  <Bar dataKey="inPerson" name="In-person" stackId="c" fill="var(--brand)" barSize={12} />
                  <Bar dataKey="video" name="Video" stackId="c" fill="#6d5dfc" />
                  <Bar dataKey="text" name="Text" stackId="c" fill="#22b8cf" />
                  <Bar dataKey="whatsapp" name="WhatsApp" stackId="c" fill="#16a34a" />
                  <Bar dataKey="phone" name="Phone" stackId="c" fill="#f5a524" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <div className="grid xl:grid-cols-[1.5fr_1fr] gap-6 mb-6">
        <Card className="animate-fade-up min-w-0">
          <CardHeader title="Onboarding pipeline" subtitle="Active projects and go-live dates" icon={<Rocket />}
            action={<Button size="sm" variant="ghost" onClick={() => nav('/app/onboarding')}>Board <ArrowRight className="size-3.5" /></Button>} />
          {loading || !data ? <div className="px-5 pb-5 space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div> : (
            <Table head={['Hospital', 'Stage', 'Go-live', 'Blockers', 'Health']}>
              {data.projects.map((p) => {
                const blocked = p.tasks.filter((t) => t.status === 'blocked').length
                const late = p.tasks.filter((t) => t.status !== 'done' && daysUntil(t.due) < 0).length
                const gd = daysUntil(p.targetGoLive)
                return (
                  <tr key={p.hospitalId} className="hover:bg-stone-50/70 cursor-pointer" onClick={() => nav(`/app/onboarding?project=${p.hospitalId}`)}>
                    <Td><HospitalCell id={p.hospitalId} sub={`PM ${p.pm}`} /></Td>
                    <Td>
                      <div className="text-[13px] font-medium whitespace-nowrap">{STAGES[p.stage]}</div>
                      <Progress value={((p.stage + 1) / STAGES.length) * 100} className="h-1.5 mt-1.5 w-28" />
                    </Td>
                    <Td className="whitespace-nowrap tabular-nums">
                      <div className="text-[13px]">{fmtD(p.targetGoLive)}</div>
                      <div className={cn('text-[12px]', p.stage >= 7 ? 'text-emerald-600' : gd < 14 ? 'text-amber-600' : 'text-muted')}>{p.stage >= 7 ? `Live ${-gd}d ago` : `in ${gd} days`}{p.targetGoLive !== p.originalGoLive && p.stage < 7 && ' · slipped'}</div>
                    </Td>
                    <Td className="whitespace-nowrap">{blocked || late ? <div className="flex gap-1.5">{blocked > 0 && <Badge tone="danger">{blocked} blocked</Badge>}{late > 0 && <Badge tone="warning">{late} overdue</Badge>}</div> : <Badge tone="success">None</Badge>}</Td>
                    <Td><RagBadge rag={p.health} /></Td>
                  </tr>
                )
              })}
            </Table>
          )}
        </Card>

        <Card className="animate-fade-up min-w-0">
          <CardHeader title="Contact centre today" subtitle="Shared SOH centre answering for every hospital" icon={<Headset />}
            action={<Button size="sm" variant="ghost" onClick={() => nav('/app/contact-centre')}>Open <ArrowRight className="size-3.5" /></Button>} />
          {loading || !data ? <Skeleton className="h-[280px] mx-5 mb-5" /> : (
            <div className="px-5 pb-5">
              <div className="grid grid-cols-2 gap-3">
                {[
                  ['Calls today', data.cc.callsToday.toLocaleString('en-IN'), `${data.cc.whatsappThreads} WhatsApp threads`],
                  ['Answered', `${data.cc.answeredPct}%`, `${data.cc.abandonedPct}% abandoned`],
                  ['Avg speed of answer', `${data.cc.asaSec}s`, `Longest wait ${data.cc.longestWaitSec}s`],
                  ['Bookings for hospitals', data.cc.bookings.toLocaleString('en-IN'), `${data.cc.agentsOnline}/${data.cc.agentsTotal} agents online`],
                ].map(([l, v, h]) => (
                  <button key={l} onClick={() => nav('/app/contact-centre')} className="text-left rounded-xl border border-line p-3 hover:border-stone-300 hover:bg-stone-50 transition cursor-pointer min-w-0">
                    <div className="text-[12px] text-muted truncate">{l}</div>
                    <div className="text-[20px] font-semibold tabular-nums mt-0.5">{v}</div>
                    <div className="text-[11.5px] text-muted truncate">{h}</div>
                  </button>
                ))}
              </div>
              <div className="h-[80px] mt-3 -mx-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.cc.hourly} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                    <XAxis dataKey="h" tick={{ ...AXIS, fontSize: 10 }} axisLine={false} tickLine={false} interval={3} />
                    <Tooltip {...tip} formatter={(v) => [`${v} calls`, 'Volume']} labelFormatter={(l) => `${l}:00 NPT`} />
                    <Bar dataKey="calls" fill="var(--brand)" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 space-y-1.5">
                {data.cc.byHospital.slice(0, 4).map((b) => (
                  <div key={b.hospitalId} className="flex items-center justify-between text-[13px]"><span className="truncate">{H(b.hospitalId).short}</span><span className="tabular-nums text-muted">{b.calls} calls · <span className="text-ink font-medium">{b.bookings} booked</span></span></div>
                ))}
              </div>
              <div className="mt-3 text-[12px] text-muted">Service level {data.cc.slaPct}% answered within 20 s (target 85%)</div>
            </div>
          )}
        </Card>
      </div>

      <div className="grid xl:grid-cols-[1.5fr_1fr] gap-6">
        <Card className="animate-fade-up min-w-0">
          <CardHeader title="Hospitals at risk" subtitle="Low adoption, overdue invoices, failing integrations, renewals within 60 days" icon={<AlertTriangle />} />
          <div className="px-5 pb-5 space-y-2.5">
            {loading || !data ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />) : data.risks.map((r) => {
              const s = subOf(r.hospitalId)
              return (
                <button key={r.hospitalId} onClick={() => setRisk(r)} className="w-full text-left flex flex-col sm:flex-row sm:items-center gap-3 p-3.5 rounded-xl border border-line hover:border-stone-300 hover:bg-stone-50 transition cursor-pointer">
                  <div className="flex items-center gap-3 sm:w-[210px] shrink-0 min-w-0">
                    <span className={cn('size-2.5 rounded-full shrink-0', r.severity === 'critical' ? 'bg-rose-500' : r.severity === 'high' ? 'bg-amber-500' : 'bg-sky-500')} />
                    <HospitalCell id={r.hospitalId} sub={`${s.plan} · ${s.status}`} size="sm" />
                  </div>
                  <div className="flex-1 min-w-0 flex flex-wrap gap-1.5">
                    {r.signals.map((sg, i) => (
                      <span key={i} className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] ring-1 ring-inset', sg.kind === 'overdue' ? 'bg-rose-50 text-rose-700 ring-rose-200' : sg.kind === 'integration' ? 'bg-violet-50 text-violet-700 ring-violet-200' : sg.kind === 'renewal' ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-stone-100 text-stone-700 ring-stone-200')}>{SIGNAL_ICON[sg.kind]}{sg.text}</span>
                    ))}
                  </div>
                  <ArrowRight className="size-4 text-stone-400 shrink-0 hidden sm:block" />
                </button>
              )
            })}
          </div>
        </Card>

        <Card className="animate-fade-up min-w-0">
          <CardHeader title="Today" subtitle={data ? `${data.tasks.filter((t) => t.done).length} of ${data.tasks.length} done` : ' '} icon={<Layers />} />
          <div className="px-3 pb-4">
            {loading || !data ? <div className="px-2 space-y-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div> : data.tasks.map((t) => (
              <div key={t.id} className="flex items-start gap-3 px-2 py-2.5 rounded-xl hover:bg-stone-50">
                <input type="checkbox" aria-label={`Mark ${t.title} done`} checked={t.done} onChange={() => toggle(t)} className="mt-1 size-4 rounded accent-[var(--brand)] cursor-pointer" />
                <button onClick={() => nav(t.link)} className="flex-1 min-w-0 text-left cursor-pointer group">
                  <div className={cn('text-[13.5px] font-medium group-hover:text-brand', t.done && 'line-through text-muted')}>{t.title}</div>
                  <div className="text-[12px] text-muted">{t.detail}</div>
                </button>
                <span className="flex items-center gap-1.5 text-[12px] text-muted tabular-nums shrink-0"><span className="text-stone-400">{TASK_ICON[t.kind]}</span>{t.at}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Drawer open={!!risk} onClose={() => setRisk(null)} title={risk ? H(risk.hospitalId).name : ''} subtitle={risk ? `${risk.severity === 'critical' ? 'Critical' : risk.severity === 'high' ? 'High' : 'Moderate'} risk · account owner ${risk.owner}` : ''}
        footer={risk && <><Button variant="secondary" onClick={() => nav('/app/tenants')}>Open in Tenants</Button><Button loading={nudging} onClick={doNudge}>Log action & notify owner</Button></>}>
        {risk && (() => {
          const s = subOf(risk.hospitalId); const a = ACTIVITY.find((x) => x.hospitalId === risk.hospitalId)
          return (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3">
                {[['Plan', `${s.plan} · ${s.termMonths} mo`], ['Renewal', `${fmtD(s.renewal)} (${daysUntil(s.renewal)}d)`], ['Seats used', `${s.seatsUsed} / ${s.seats}`], ['Weekly active', `${a?.weeklyActive ?? 0}%`], ['Auto-renew', s.autoRenew ? 'On' : 'Off'], ['Contract', s.contractRef]].map(([l, v]) => (
                  <div key={l} className="rounded-xl border border-line p-3"><div className="text-[12px] text-muted">{l}</div><div className="text-sm font-medium mt-0.5 tabular-nums">{v}</div></div>
                ))}
              </div>
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Signals</div>
                <ul className="space-y-2">{risk.signals.map((sg, i) => <li key={i} className="flex gap-2.5 text-sm"><span className="mt-0.5 text-stone-500">{SIGNAL_ICON[sg.kind]}</span>{sg.text}</li>)}</ul>
              </div>
              <div className="rounded-xl bg-brand-50 ring-1 ring-brand-100 p-4">
                <div className="text-[12px] font-semibold uppercase tracking-wide text-brand-700">Next action</div>
                <div className="text-sm mt-1">{risk.action}</div>
                <div className="text-[12px] text-muted mt-1">Owner: {risk.owner}</div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => nav('/app/plans-billing?tab=subscriptions')}>Subscription</Button>
                <Button size="sm" variant="secondary" onClick={() => nav('/app/plans-billing?tab=invoices')}>Invoices</Button>
                <Button size="sm" variant="secondary" onClick={() => nav('/app/plans-billing?tab=usage')}>Usage</Button>
              </div>
            </div>
          )
        })()}
      </Drawer>
    </>
  )
}
