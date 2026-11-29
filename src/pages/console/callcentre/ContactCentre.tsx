import { useMemo, useState } from 'react'
import { AlertTriangle, Ear, Gauge, Headphones, Hourglass, Megaphone, MessageSquare, Mic, Pause, PhoneCall, PhoneMissed, Play, Radio, Timer, Users, Volume2, X } from '../../../components/icons'
import { Area, AreaChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge, Button, Card, CardHeader, Field, Modal, PageHeader, Select, Skeleton, Tabs, Textarea } from '../../../components/ui'
import { useAsync, useToast } from '../../../lib/hooks'
import { ccApi, agentsSnapshot, queueSnapshot, type AgentState, type CcAgent } from '../../../lib/mock/callcentre'
import { NETWORK, hospitalById } from '../../../lib/mock/network'
import { cn } from '../../../lib/utils'
import { CampaignsTab, QualityTab, ReportsTab } from './ccQuality'
import { PlaybooksTab, RoutingTab } from './ccRouting'
import { HospitalTag, StateChip, mmss, useTick } from './shared'

type Tab = 'wallboard' | 'agents' | 'routing' | 'playbooks' | 'quality' | 'campaigns' | 'reports'

export default function ContactCentre() {
  const [tab, setTab] = useState<Tab>('wallboard')
  const [live, setLive] = useState(true)
  const init = useAsync(() => ccApi.wallboard(0), [])
  const tick = useTick(5000, live)
  const queues = useMemo(() => queueSnapshot(tick), [tick])
  const agents = useMemo(() => agentsSnapshot(tick), [tick])
  const waiting = queues.reduce((s, q) => s + q.waiting, 0)
  return (
    <div>
      <PageHeader eyebrow="Second Option Health · Network operations" title="Contact centre"
        subtitle="One shared contact centre answering every hospital's number. Live queues, agents, routing, playbooks, quality, outbound and what each hospital is billed."
        actions={<>
          <Badge tone={live ? 'success' : 'neutral'} dot>{live ? 'Live · every 5 s' : 'Paused'}</Badge>
          <Button variant="secondary" size="sm" icon={live ? <Pause className="size-3.5" /> : <Play className="size-3.5" />} onClick={() => setLive((l) => !l)}>{live ? 'Pause' : 'Resume'}</Button>
        </>} />
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[
        { id: 'wallboard', label: 'Wallboard', count: waiting },
        { id: 'agents', label: 'Agents', count: agents.filter((a) => a.state !== 'offline').length },
        { id: 'routing', label: 'Routing & IVR' },
        { id: 'playbooks', label: 'Hospital playbooks' },
        { id: 'quality', label: 'Quality' },
        { id: 'campaigns', label: 'Campaigns' },
        { id: 'reports', label: 'Reports & billing' },
      ]} />
      {init.loading ? (
        <div className="space-y-4"><div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div><Skeleton className="h-80 rounded-2xl" /></div>
      ) : (
        <>
          {tab === 'wallboard' && <Wallboard tick={tick} />}
          {tab === 'agents' && <AgentsTab agents={agents} />}
          {tab === 'routing' && <RoutingTab />}
          {tab === 'playbooks' && <PlaybooksTab />}
          {tab === 'quality' && <QualityTab />}
          {tab === 'campaigns' && <CampaignsTab />}
          {tab === 'reports' && <ReportsTab />}
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- wallboard
function Tile({ label, value, hint, icon, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; icon: React.ReactNode; tone?: 'bad' | 'warn' | 'good' }) {
  return (
    <Card className={cn('p-4 animate-fade-up', tone === 'bad' && 'ring-2 ring-rose-200 bg-rose-50/40')}>
      <div className="flex items-start justify-between gap-2"><span className="text-[12.5px] font-medium text-muted">{label}</span><span className={cn('size-7 rounded-lg grid place-items-center [&>svg]:size-3.5', tone === 'bad' ? 'bg-rose-100 text-rose-600' : tone === 'warn' ? 'bg-amber-50 text-amber-600' : tone === 'good' ? 'bg-emerald-50 text-emerald-600' : 'bg-brand-50 text-brand')}>{icon}</span></div>
      <div className={cn('mt-1.5 font-display text-[30px] leading-none tabular-nums font-semibold', tone === 'bad' && 'text-rose-600')}>{value}</div>
      {hint && <div className="mt-1.5 text-[12px] text-muted">{hint}</div>}
    </Card>
  )
}
function Wallboard({ tick }: { tick: number }) {
  const queues = queueSnapshot(tick)
  const agents = agentsSnapshot(tick)
  const count = (s: AgentState) => agents.filter((a) => a.state === s).length
  const waiting = queues.reduce((s, q) => s + q.waiting, 0)
  const longest = Math.max(...queues.map((q) => q.longestSec))
  const offered = queues.reduce((s, q) => s + q.offered, 0)
  const abandoned = queues.reduce((s, q) => s + q.abandoned, 0)
  const sl = Math.round(queues.reduce((s, q) => s + q.slaPct * q.offered, 0) / offered)
  const asa = 19 + (tick % 5)
  const aht = Math.round(queues.reduce((s, q) => s + q.aht * q.offered, 0) / offered)
  const skillAgg = new Map<string, { waiting: number; agents: number }>()
  queues.forEach((q) => q.skills.forEach((s) => { const e = skillAgg.get(s.skill) ?? { waiting: 0, agents: 0 }; e.waiting += s.waiting; skillAgg.set(s.skill, e) }))
  skillAgg.forEach((v, k) => { v.agents = agents.filter((a) => a.state === 'available' && [...a.languages, ...a.topics].includes(k as never)).length })
  const trend = Array.from({ length: 16 }, (_, i) => ({ t: `${8 + Math.floor(i / 2)}:${i % 2 ? '30' : '00'}`, sl: Math.round(86 + Math.sin(i * 0.7) * 6 - (i > 3 && i < 7 ? 7 : 0)), calls: Math.round(60 + Math.sin(i * 0.5) * 30 + (i > 3 && i < 7 ? 40 : 0)) }))
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile label="Calls waiting" value={waiting} hint={`${queues.filter((q) => q.waiting).length} hospitals with a queue`} icon={<PhoneCall />} tone={waiting > 18 ? 'bad' : undefined} />
        <Tile label="Longest wait" value={mmss(longest)} hint={hospitalById(queues.find((q) => q.longestSec === longest)?.hospitalId ?? '')?.short} icon={<Hourglass />} tone={longest > 120 ? 'bad' : longest > 60 ? 'warn' : 'good'} />
        <Tile label="Service level" value={`${sl}%`} hint="Answered within 20 s · target 80%" icon={<Gauge />} tone={sl < 80 ? 'bad' : 'good'} />
        <Tile label="Abandoned" value={`${((abandoned / offered) * 100).toFixed(1)}%`} hint={`${abandoned} of ${offered.toLocaleString('en-IN')} offered`} icon={<PhoneMissed />} tone={abandoned / offered > 0.05 ? 'warn' : 'good'} />
        <Card className="p-4 col-span-2 animate-fade-up">
          <div className="flex items-center justify-between"><span className="text-[12.5px] font-medium text-muted">Agents</span><span className="text-[12px] text-muted">{agents.filter((a) => a.state !== 'offline').length} logged in</span></div>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {([['available', 'Available'], ['on-call', 'On call'], ['acw', 'ACW'], ['break', 'Break / training']] as const).map(([s, l]) => (
              <div key={s}><div className="font-display text-[28px] leading-none tabular-nums font-semibold">{s === 'break' ? count('break') + count('training') : count(s)}</div><div className="text-[12px] text-muted mt-1 flex items-center gap-1.5"><span className={cn('size-1.5 rounded-full', s === 'available' ? 'bg-emerald-500' : s === 'on-call' ? 'bg-rose-500' : s === 'acw' ? 'bg-amber-500' : 'bg-stone-400')} />{l}</div></div>
            ))}
          </div>
        </Card>
        <Tile label="ASA" value={`${asa}s`} hint="Average speed of answer" icon={<Timer />} tone="good" />
        <Tile label="AHT" value={mmss(aht)} hint="Talk + hold + ACW" icon={<Headphones />} />
      </div>
      <div className="grid xl:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
        <Card className="animate-fade-up overflow-hidden">
          <CardHeader title="Queues by hospital" subtitle="Red rows breach the hospital's SLA (80% in 20 s) or have a caller waiting over 2 minutes" icon={<Radio />} />
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full text-sm min-w-[720px]">
              <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted border-y border-line">{['Hospital', 'Waiting', 'Longest', 'SLA today', 'Offered', 'Answered', 'Abandoned', 'AHT'].map((h) => <th key={h} className="font-medium px-4 py-2.5 whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {[...queues].sort((a, b) => a.slaPct - b.slaPct).map((q) => {
                  const breach = q.slaPct < 80 || q.longestSec > 120
                  return (
                    <tr key={q.hospitalId} className={cn(breach && 'bg-rose-50/60')}>
                      <td className="px-4 py-2.5"><div className="flex items-center gap-2"><HospitalTag id={q.hospitalId} />{breach && <AlertTriangle className="size-3.5 text-rose-600" />}</div></td>
                      <td className="px-4 py-2.5 tabular-nums font-semibold">{q.waiting}</td>
                      <td className={cn('px-4 py-2.5 tabular-nums', q.longestSec > 120 ? 'text-rose-600 font-semibold' : q.longestSec > 60 && 'text-amber-600')}>{q.waiting ? mmss(q.longestSec) : '—'}</td>
                      <td className="px-4 py-2.5"><div className="flex items-center gap-2"><div className="w-16 h-1.5 rounded-full bg-stone-100 overflow-hidden"><div className={cn('h-full rounded-full', q.slaPct < 80 ? 'bg-rose-500' : q.slaPct < 90 ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${q.slaPct}%` }} /></div><span className={cn('tabular-nums', q.slaPct < 80 && 'text-rose-600 font-semibold')}>{q.slaPct}%</span></div></td>
                      <td className="px-4 py-2.5 tabular-nums">{q.offered}</td>
                      <td className="px-4 py-2.5 tabular-nums">{q.answered}</td>
                      <td className="px-4 py-2.5 tabular-nums">{q.abandoned} <span className="text-muted text-[12px]">({((q.abandoned / q.offered) * 100).toFixed(1)}%)</span></td>
                      <td className="px-4 py-2.5 tabular-nums">{mmss(q.aht)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-line text-[12px] text-muted">Not routed to agents: {NETWORK.filter((h) => h.status === 'onboarding').map((h) => h.short).join(', ')} (number porting in progress) · {NETWORK.filter((h) => h.status === 'suspended').map((h) => h.short).join(', ')} (closure message)</div>
        </Card>
        <div className="space-y-5">
          <Card className="animate-fade-up">
            <CardHeader title="Skill queues" subtitle="Waiting vs agents available with that skill" icon={<Users />} />
            <div className="px-5 pb-4 space-y-2.5">
              {[...skillAgg.entries()].sort((a, b) => b[1].waiting - a[1].waiting).map(([k, v]) => (
                <div key={k} className="flex items-center gap-3 text-[13px]">
                  <span className="w-36 truncate">{k}</span>
                  <div className="flex-1 h-2 rounded-full bg-stone-100 overflow-hidden"><div className={cn('h-full rounded-full', v.waiting > v.agents * 2 ? 'bg-rose-500' : 'bg-brand')} style={{ width: `${Math.min(100, v.waiting * 12)}%` }} /></div>
                  <span className="tabular-nums w-16 text-right"><b>{v.waiting}</b> <span className="text-muted">/ {v.agents} ag</span></span>
                </div>
              ))}
            </div>
          </Card>
          <Card className="animate-fade-up">
            <CardHeader title="Service level today" subtitle="Half-hourly, all hospitals" icon={<Gauge />} />
            <div className="h-44 px-2 pb-3">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend} margin={{ top: 6, right: 12, left: -18, bottom: 0 }}>
                  <defs><linearGradient id="slg" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="var(--brand)" stopOpacity={0.25} /><stop offset="100%" stopColor="var(--brand)" stopOpacity={0} /></linearGradient></defs>
                  <XAxis dataKey="t" tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} interval={3} />
                  <YAxis domain={[60, 100]} tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid var(--color-line)', background: 'var(--color-surface)', color: 'var(--color-ink)', fontSize: 12 }} formatter={(v) => [`${v}%`, 'Service level']} />
                  <ReferenceLine y={80} stroke="#f43f5e" strokeDasharray="4 4" />
                  <Area dataKey="sl" stroke="var(--brand)" strokeWidth={2} fill="url(#slg)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- agents
const SNIPPETS: Record<string, string[]> = {
  'h-meridian': ['Caller: I need to move my echo appointment to next week.', 'Agent: Of course. Dr. Sharma has Tuesday 10:30 or Wednesday 14:00.'],
  'h-ganga': ['Caller: Is cashless available under PM-JAY for angiography?', 'Agent: Let me check Ganga Heart’s insurance policy for you.'],
  'h-narayani': ['Caller: The bill shows a deduction I don’t understand.', 'Agent: I understand. I’ll raise this with the billing desk right now.'],
  'h-himal': ['Caller: What time does the ortho OPD open on Friday?', 'Agent: Dr. Bishal KC sees patients from 9:00 to 13:00.'],
  'h-deccan': ['Caller: Can my husband stay overnight after delivery?', 'Agent: Yes, partners can stay 24×7 at Deccan.'],
  'h-koshi': ['Caller: I want to book with the cardiologist.', 'Agent: Dr. Manoj Mandal is available Sunday to Thursday.'],
}
function AgentsTab({ agents }: { agents: CcAgent[] }) {
  const toast = useToast()
  const [monitor, setMonitor] = useState<{ agent: CcAgent; mode: 'listen' | 'whisper' | 'barge' } | null>(null)
  const [msgTo, setMsgTo] = useState<CcAgent | null>(null)
  const [msg, setMsg] = useState('')
  const [overrides, setOverrides] = useState<Record<string, AgentState>>({})
  const [filter, setFilter] = useState<'all' | AgentState>('all')
  const list = agents.map((a) => (overrides[a.id] ? { ...a, state: overrides[a.id], call: overrides[a.id] === 'on-call' ? a.call : undefined } : a)).filter((a) => filter === 'all' || a.state === filter)
  const act = async (a: CcAgent, mode: 'listen' | 'whisper' | 'barge') => {
    await ccApi.supervise({ agentId: a.id, action: mode })
    setMonitor({ agent: a, mode })
    toast.info(mode === 'listen' ? `Silent monitoring ${a.name}: neither party hears you` : mode === 'whisper' ? `Whispering to ${a.name}: only the agent hears you` : `Barged into ${a.name}'s call: all parties hear you`)
  }
  const live = monitor ? agents.find((a) => a.id === monitor.agent.id) ?? monitor.agent : null
  return (
    <div className="space-y-4">
      {monitor && live && (
        <Card className="overflow-hidden animate-fade-up !border-0">
          <div className="bg-panel text-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="size-9 rounded-xl bg-rose-500 grid place-items-center animate-pulse">{monitor.mode === 'listen' ? <Ear className="size-4" /> : monitor.mode === 'whisper' ? <Mic className="size-4" /> : <Volume2 className="size-4" />}</span>
              <div className="min-w-0">
                <div className="font-semibold">{monitor.mode === 'listen' ? 'Silent monitor' : monitor.mode === 'whisper' ? 'Whisper (coach)' : 'Barge-in'} · {live.name}</div>
                <div className="text-[12.5px] text-white/60 flex items-center gap-2">{live.call ? <><HospitalTag id={live.call.hospitalId} /> · {mmss(live.call.sec)}</> : 'Call ended'}</div>
              </div>
              <div className="ml-auto flex flex-wrap gap-2">
                {(['listen', 'whisper', 'barge'] as const).map((m) => <Button key={m} size="sm" variant={monitor.mode === m ? 'secondary' : 'dark'} className={cn(monitor.mode !== m && '!bg-white/10')} onClick={() => act(live, m)}>{m === 'listen' ? 'Listen' : m === 'whisper' ? 'Whisper' : 'Barge'}</Button>)}
                <Button size="sm" variant="danger" icon={<X className="size-3.5" />} onClick={() => setMonitor(null)}>Stop</Button>
              </div>
            </div>
            {live.call && <div className="mt-3 rounded-xl bg-white/5 p-3 space-y-1 text-[13px]">{(SNIPPETS[live.call.hospitalId] ?? SNIPPETS['h-meridian']).map((s) => <div key={s} className={cn(s.startsWith('Agent') ? 'text-white' : 'text-white/70')}>{s}</div>)}<div className="text-[11.5px] text-white/60 pt-1">Live transcript · supervisor view · recording continues</div></div>}
          </div>
        </Card>
      )}
      <Card className="animate-fade-up overflow-hidden">
        <div className="px-4 sm:px-5 py-3 flex flex-wrap items-center gap-2 border-b border-line">
          <span className="font-semibold text-[15px] mr-auto">Agent roster</span>
          <Select aria-label="Filter by state" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="!w-44 !h-9">
            {['all', 'available', 'on-call', 'acw', 'break', 'training', 'offline'].map((s) => <option key={s} value={s}>{s === 'all' ? 'All states' : s === 'acw' ? 'After-call work' : s.replace('-', ' ').replace(/^./, (c) => c.toUpperCase())}</option>)}
          </Select>
          <Button size="sm" variant="secondary" icon={<Megaphone className="size-3.5" />} onClick={() => setMsgTo({ ...agents[0], id: 'all', name: 'all agents' })}>Broadcast</Button>
        </div>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full text-sm min-w-[1180px]">
            <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted border-b border-line">{['Agent', 'State', 'Current call', 'Skills', 'Handled', 'AHT', 'CSAT', 'Adherence', 'Supervisor'].map((h) => <th key={h} className="font-medium px-4 py-2.5 whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {list.map((a) => (
                <tr key={a.id} className="align-top">
                  <td className="px-4 py-3"><div className="font-medium whitespace-nowrap">{a.name}</div><div className="text-[12px] text-muted">{a.team} · ext {a.ext}</div></td>
                  <td className="px-4 py-3"><StateChip state={a.state} /><div className="text-[11.5px] text-muted tabular-nums mt-1">{a.state === 'offline' ? 'Shift 14:00' : mmss(a.sinceSec)}</div></td>
                  <td className="px-4 py-3">{a.call ? <div><HospitalTag id={a.call.hospitalId} /><div className={cn('text-[12px] tabular-nums', a.call.sec > 420 ? 'text-rose-600 font-semibold' : 'text-muted')}>{a.call.dir === 'in' ? 'Inbound' : 'Outbound'} · {mmss(a.call.sec)}</div></div> : <span className="text-muted">—</span>}</td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-1 w-[250px]">{[...a.languages, ...a.topics].map((s) => <span key={s} className="whitespace-nowrap text-[11px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-600">{s}</span>)}</div></td>
                  <td className="px-4 py-3 tabular-nums">{a.handled}</td>
                  <td className="px-4 py-3 tabular-nums">{a.aht ? mmss(a.aht) : '—'}</td>
                  <td className="px-4 py-3 tabular-nums">{a.csat ? a.csat.toFixed(1) : '—'}</td>
                  <td className={cn('px-4 py-3 tabular-nums', a.adherence > 0 && a.adherence < 93 && 'text-amber-600')}>{a.adherence ? `${a.adherence}%` : '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      <Button size="sm" variant="secondary" disabled={!a.call} onClick={() => act(a, 'listen')} icon={<Ear className="size-3.5" />}>Listen</Button>
                      <Button size="sm" variant="ghost" disabled={!a.call} onClick={() => act(a, 'whisper')}>Whisper</Button>
                      <Button size="sm" variant="ghost" disabled={!a.call} onClick={() => act(a, 'barge')}>Barge</Button>
                      <Select aria-label={`Force state for ${a.name}`} value="" disabled={a.state === 'offline'} onChange={async (e) => { const s = e.target.value as AgentState; if (!s) return; await ccApi.supervise({ agentId: a.id, action: `force:${s}` }); setOverrides((o) => ({ ...o, [a.id]: s })); toast.success(`${a.name} set to ${s === 'acw' ? 'After-call work' : s} by supervisor · logged`) }} className="!w-28 !h-8 !text-[12.5px]">
                        <option value="">Force…</option><option value="available">Available</option><option value="break">Break</option><option value="training">Training</option><option value="offline">Log out</option>
                      </Select>
                      <Button size="sm" variant="ghost" onClick={() => setMsgTo(a)} icon={<MessageSquare className="size-3.5" />} aria-label={`Message ${a.name}`} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Modal open={!!msgTo} onClose={() => setMsgTo(null)} title={`Message ${msgTo?.name ?? ''}`} subtitle="Appears as a banner on the agent desk"
        footer={<><Button variant="ghost" onClick={() => setMsgTo(null)}>Cancel</Button><Button disabled={!msg.trim()} onClick={async () => { await ccApi.supervise({ agentId: msgTo!.id, action: 'message' }); toast.success(`Message sent to ${msgTo!.name}`); setMsg(''); setMsgTo(null) }}>Send</Button></>}>
        <Field label="Message"><Textarea value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="e.g. Narayani billing queue is breaching, please log into Billing" /></Field>
        <div className="mt-2 flex flex-wrap gap-1.5">{['Narayani billing queue breaching: log into Billing', 'Ganga Heart: use the updated PM-JAY script from today', 'Take your break now, cover arranged'].map((t) => <button key={t} type="button" onClick={() => setMsg(t)} className="text-[12px] h-7 px-2.5 rounded-lg border border-line cursor-pointer hover:border-brand-200">{t}</button>)}</div>
      </Modal>
    </div>
  )
}
