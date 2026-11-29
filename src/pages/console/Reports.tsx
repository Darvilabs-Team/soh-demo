import { useMemo, useState, type ReactNode } from 'react'
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  BarChart3, CalendarClock, Clock, CreditCard, Download, FileText, Gauge, Mail, MapPin, Percent, Sparkles, Star, Timer, Trophy, UserPlus, Users, Video, WifiOff, X,
} from '../../components/icons'
import {
  AIBadge, Avatar, Badge, Button, Card, CardHeader, Checkbox, Field, HumanReviewNote, Input, Modal, PageHeader, Progress, Segmented, Select, Skeleton, Stat, Table, Tabs, Td,
} from '../../components/ui'
import { api } from '../../lib/api'
import { useAction, useAsync, useSession, useToast } from '../../lib/hooks'
import { cn, fmtDay, fmtTime, money } from '../../lib/utils'
import { ORG } from '../../lib/data'
import { reports, type Range } from '../../lib/mock/commerce'

type Cat = 'overview' | 'billing' | 'video' | 'registrations' | 'discounts' | 'ai'

type TipProps = { active?: boolean; payload?: { name?: string | number; value?: number | string; color?: string }[]; label?: string | number; fmt?: (v: number, name: string) => string }
function ChartTip({ active, payload, label, fmt = (v) => v.toLocaleString('en-IN') }: TipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl bg-surface border border-line shadow-pop px-3.5 py-2.5 text-[12.5px] min-w-[170px]">
      <div className="font-semibold text-ink mb-1.5">{label}</div>
      {payload.map((p) => (
        <div key={String(p.name)} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-muted"><span className="size-2 rounded-full" style={{ background: p.color }} />{p.name}</span>
          <span className="tabular-nums font-medium text-ink">{fmt(Number(p.value), String(p.name))}</span>
        </div>
      ))}
    </div>
  )
}
const axis = { fontSize: 12, fill: 'var(--chart-axis)' }
const grid = <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
const LOC_K: Record<string, number> = { all: 1, loc1: 0.58, loc2: 0.17, loc3: 0.25 }
const RANGE_LABEL: Record<Range, string> = { '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days', '12m': 'Last 12 months' }
const lakh = (n: number) => (n >= 10000000 ? `Rs. ${(n / 10000000).toFixed(2)} Cr` : n >= 100000 ? `Rs. ${(n / 100000).toFixed(1)} L` : money(n))

function Legend({ items }: { items: [string, string][] }) {
  return <div className="flex flex-wrap gap-4 px-5 text-[12.5px] text-muted">{items.map(([n, c]) => <span key={n} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: c }} />{n}</span>)}</div>
}
function Tile({ icon, label, value, sub, tone = 'brand' }: { icon: ReactNode; label: string; value: ReactNode; sub?: ReactNode; tone?: 'brand' | 'ai' | 'warning' | 'success' }) {
  const t = { brand: 'bg-brand-50 text-brand', ai: 'bg-ai-50 text-ai', warning: 'bg-amber-50 text-amber-600', success: 'bg-emerald-50 text-emerald-600' }[tone]
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="flex items-center gap-2 text-[12.5px] text-muted"><span className={cn('size-6 rounded-md grid place-items-center [&>svg]:size-3.5', t)}>{icon}</span>{label}</div>
      <div className="text-[22px] font-semibold tabular-nums mt-2 tracking-tight">{value}</div>
      {sub && <div className="text-[12px] text-muted mt-0.5">{sub}</div>}
    </div>
  )
}

// ---------------------------------------------------------------------------
export default function Reports() {
  const { role } = useSession()
  const isProvider = role === 'provider'
  const [range, setRange] = useState<Range>('30d')
  const [loc, setLoc] = useState('all')
  const [cat, setCat] = useState<Cat>('overview')
  const [scheduling, setScheduling] = useState(false)
  const toast = useToast()

  const d = useAsync(() => reports.data(range, isProvider ? 'loc3' : loc), [range, loc, isProvider])
  const summary = useAsync(() => api.reportsSummary(), [])
  const revenue = useAsync(() => api.revenue(), [])

  const revK = (isProvider ? 0.127 : LOC_K[loc] ?? 1) * 1000
  const months = range === '12m' ? 12 : range === '90d' ? 3 : 6
  const revData = useMemo(() => (revenue.data ?? []).slice(-months).map((r) => ({ month: r.month, video: Math.round(r.video * revK), inPerson: Math.round(r.inPerson * revK), text: Math.round(r.text * revK), rpm: Math.round(r.rpm * revK) })), [revenue.data, months, revK])
  const regScale = range === '7d' ? 0.25 : range === '30d' ? 1 : range === '90d' ? 3 : 12
  const regData = useMemo(() => (summary.data?.registrations ?? []).map((r) => ({ ...r, self: Math.round(r.self * (LOC_K[loc] ?? 1) * regScale / 3), assisted: Math.round(r.assisted * (LOC_K[loc] ?? 1) * regScale / 3), bulk: Math.round(r.bulk * (LOC_K[loc] ?? 1) * regScale / 3) })), [summary.data, loc, regScale])

  const me = d.data?.leaderboard.find((p) => p.id === 'p1')
  const myRank = d.data ? d.data.leaderboard.findIndex((p) => p.id === 'p1') + 1 : 0

  const cats: { id: Cat; label: string }[] = isProvider
    ? [{ id: 'overview', label: 'My overview' }, { id: 'video', label: 'Video consultations' }, { id: 'ai', label: 'Clinical / AI' }, { id: 'billing', label: 'My earnings' }]
    : [{ id: 'overview', label: 'Overview' }, { id: 'billing', label: 'Billing' }, { id: 'video', label: 'Video consultations' }, { id: 'registrations', label: 'Registrations' }, { id: 'discounts', label: 'Discounts' }, { id: 'ai', label: 'Clinical / AI' }]

  const show = (c: Cat) => cat === 'overview' || cat === c

  const exportCsv = () => {
    if (!d.data) return
    const rows: (string | number)[][] = [[`${ORG.short} — ${cats.find((c) => c.id === cat)?.label} report`, RANGE_LABEL[range], loc === 'all' ? 'All locations' : ORG.locations.find((l) => l.id === loc)?.name ?? ''], []]
    if (show('billing')) { rows.push(['Month', 'In-person', 'Video', 'Text', 'RPM', 'Total']); revData.forEach((r) => rows.push([r.month, r.inPerson, r.video, r.text, r.rpm, r.inPerson + r.video + r.text + r.rpm])); rows.push([]) }
    if (show('video')) { rows.push(['Period', 'Video calls', 'Drop rate %', 'Satisfaction']); d.data.video.forEach((v) => rows.push([v.label, v.calls, v.drop, v.satisfaction])); rows.push([]) }
    if (show('registrations') && !isProvider) { rows.push(['Week', 'Self', 'Assisted', 'Bulk']); regData.forEach((r) => rows.push([r.week, r.self, r.assisted, r.bulk])); rows.push([]) }
    if (show('discounts') && !isProvider) { rows.push(['Discount', 'Type', 'Uses', 'Value', 'Avg per use']); d.data.discountRows.forEach((r) => rows.push([r.name, r.type, r.uses, r.value, r.avg])); rows.push([]) }
    if (show('ai')) { const a = d.data.ai; rows.push(['AI metric', 'Value']); rows.push(['Notes generated', a.notes], ['Acceptance rate %', a.acceptance], ['Avg edits per note', a.avgEdits], ['Clinician hours saved', a.timeSaved], ['Code suggestion accuracy %', a.codeAccuracy]); rows.push([]) }
    if (cat === 'overview') { rows.push(['Provider', 'Department', 'Consults', 'Revenue', 'Rating', 'AI acceptance %']); d.data.leaderboard.forEach((p) => rows.push([p.name, p.dept, p.consults, p.revenue, p.rating, p.aiAcceptance])) }
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${ORG.short.toLowerCase()}-${cat}-report-${range}-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    toast.success(`Exported ${a.download}`)
  }

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence"
        title={isProvider ? 'My performance' : 'Reports & analytics'}
        subtitle={isProvider ? 'Your consultations, patient satisfaction, AI Scribe usage and earnings — compared with the department.' : 'Billing, video consultations, registrations, discounts and AI quality across every Meridian location.'}
        actions={<>
          <Button variant="secondary" icon={<Download className="size-4" />} onClick={exportCsv} disabled={!d.data}>Export CSV</Button>
          <Button icon={<CalendarClock className="size-4" />} onClick={() => setScheduling(true)}>Schedule report</Button>
        </>}
      />

      <div className="flex flex-col lg:flex-row lg:items-center gap-3 justify-between mb-5 animate-fade-up">
        <Segmented value={range} onChange={setRange} options={[{ id: '7d', label: '7d' }, { id: '30d', label: '30d' }, { id: '90d', label: '90d' }, { id: '12m', label: '12m' }]} />
        {!isProvider ? (
          <div className="flex items-center gap-2">
            <MapPin className="size-4 text-muted" />
            <Select value={loc} onChange={(e) => setLoc(e.target.value)} className="sm:w-64"><option value="all">All locations</option>{ORG.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>
          </div>
        ) : <span className="text-[13px] text-muted flex items-center gap-1.5"><MapPin className="size-4" />Meridian Heart Institute · Cardiology</span>}
      </div>

      <Card className="mb-5 animate-fade-up"><Tabs className="px-3 border-b-0" tabs={cats} value={cat} onChange={setCat} /></Card>

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-up">
        {d.loading || !d.data ? Array.from({ length: 4 }).map((_, i) => <Card key={i} className="p-5"><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-28 mt-4" /><Skeleton className="h-3 w-16 mt-3" /></Card>) : isProvider && me ? (
          <>
            <Stat label="My consultations" value={me.consults.toLocaleString('en-IN')} icon={<Users />} delta={{ value: '9.1%', up: true }} hint={RANGE_LABEL[range].toLowerCase()} />
            <Stat label="My earnings" value={lakh(me.revenue)} icon={<CreditCard />} tone="success" delta={{ value: '11.6%', up: true }} hint={`rank #${myRank} of ${d.data.leaderboard.length}`} />
            <Stat label="Patient satisfaction" value={`${me.rating} / 5`} icon={<Star />} tone="warning" hint="1,284 reviews" />
            <Stat label="AI notes accepted" value={`${me.aiAcceptance}%`} icon={<Sparkles />} tone="ai" delta={{ value: '4 pts', up: true }} hint="above dept. avg" />
          </>
        ) : (
          <>
            <Stat label="Revenue" value={lakh(d.data.totals.revenue)} icon={<CreditCard />} delta={{ value: '12.4%', up: true }} hint={RANGE_LABEL[range].toLowerCase()} />
            <Stat label="New registrations" value={d.data.totals.registrations.toLocaleString('en-IN')} icon={<UserPlus />} tone="success" delta={{ value: '8.2%', up: true }} hint={`${d.data.totals.newPatients.toLocaleString('en-IN')} first visits`} />
            <Stat label="Video consultations" value={d.data.totals.calls.toLocaleString('en-IN')} icon={<Video />} tone="ai" delta={{ value: '15.7%', up: true }} hint={`${d.data.quality.dropRate}% drop rate`} />
            <Stat label="AI notes generated" value={d.data.totals.notes.toLocaleString('en-IN')} icon={<Sparkles />} tone="warning" hint={`${d.data.ai.acceptance}% accepted`} />
          </>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-4 mt-4">
        {/* Billing */}
        {show('billing') && (
          <Card className={cn('animate-fade-up', cat === 'billing' && 'lg:col-span-2')}>
            <CardHeader title={isProvider ? 'My earnings by service line' : 'Revenue by service line'} subtitle={`Monthly · last ${months} months`} icon={<CreditCard />} action={<Badge tone="success">+18.2% YoY</Badge>} />
            <Legend items={[['In-person', 'var(--brand)'], ['Video', '#6d5dfc'], ['RPM', '#f5a524'], ['Text', '#94a3b8']]} />
            <div className="h-[260px] px-2 pb-3 pt-2">
              {revenue.loading ? <Skeleton className="h-full mx-3 rounded-xl" /> : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    {grid}
                    <XAxis dataKey="month" tick={axis} axisLine={false} tickLine={false} />
                    <YAxis tick={axis} axisLine={false} tickLine={false} width={52} tickFormatter={(v) => (v >= 100000 ? `${(v / 100000).toFixed(0)}L` : `${Math.round(v / 1000)}k`)} />
                    <Tooltip content={<ChartTip fmt={(v) => money(v)} />} cursor={{ fill: 'rgba(11,29,38,0.03)' }} />
                    <Bar dataKey="inPerson" name="In-person" stackId="a" fill="var(--brand)" />
                    <Bar dataKey="video" name="Video" stackId="a" fill="#6d5dfc" />
                    <Bar dataKey="rpm" name="RPM" stackId="a" fill="#f5a524" />
                    <Bar dataKey="text" name="Text" stackId="a" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
        )}

        {/* Video */}
        {show('video') && (
          <Card className={cn('animate-fade-up', cat === 'video' && 'lg:col-span-2')}>
            <CardHeader title="Video call volume & quality" subtitle={`${RANGE_LABEL[range]} · calls vs drop rate`} icon={<Video />} />
            <Legend items={[['Calls', '#6d5dfc'], ['Drop rate %', '#f5a524']]} />
            <div className="h-[220px] px-2 pt-2">
              {d.loading ? <Skeleton className="h-full mx-3 rounded-xl" /> : (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={d.data?.video} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                    <defs><linearGradient id="vc" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6d5dfc" stopOpacity={0.3} /><stop offset="100%" stopColor="#6d5dfc" stopOpacity={0.02} /></linearGradient></defs>
                    {grid}
                    <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="l" tick={axis} axisLine={false} tickLine={false} width={44} />
                    <YAxis yAxisId="r" orientation="right" tick={axis} axisLine={false} tickLine={false} width={34} domain={[0, 2]} />
                    <Tooltip content={<ChartTip fmt={(v, n) => (n.includes('%') ? `${v}%` : v.toLocaleString('en-IN'))} />} />
                    <Area yAxisId="l" type="monotone" dataKey="calls" name="Calls" stroke="#6d5dfc" strokeWidth={2} fill="url(#vc)" />
                    <Line yAxisId="r" type="monotone" dataKey="drop" name="Drop rate %" stroke="#f5a524" strokeWidth={2} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-5">
              <Tile icon={<Clock />} label="Avg. duration" value={d.data?.quality.avgDuration ?? '—'} sub="per consult" />
              <Tile icon={<WifiOff />} label="Drop rate" value={`${d.data?.quality.dropRate ?? '—'}%`} sub="target < 1%" tone="success" />
              <Tile icon={<Star />} label="Satisfaction" value={`${d.data?.quality.satisfaction ?? '—'} / 5`} sub="post-call survey" tone="warning" />
              <Tile icon={<Gauge />} label="HD sessions" value={`${d.data?.quality.hdShare ?? '—'}%`} sub={`join in ${d.data?.quality.avgJoin ?? '—'}`} tone="ai" />
            </div>
          </Card>
        )}

        {/* Registrations */}
        {!isProvider && show('registrations') && (
          <Card className={cn('animate-fade-up', cat === 'registrations' && 'lg:col-span-2')}>
            <CardHeader title="Registrations by channel" subtitle="Weekly · self-registered, staff-assisted and bulk imports" icon={<UserPlus />} />
            <Legend items={[['Self', 'var(--brand)'], ['Assisted', '#6d5dfc'], ['Bulk import', '#f5a524']]} />
            <div className={cn('grid gap-4 px-2 pb-4 pt-2', cat === 'registrations' && 'lg:grid-cols-[1fr_280px]')}>
              <div className="h-[240px]">
                {summary.loading ? <Skeleton className="h-full mx-3 rounded-xl" /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={regData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                      {grid}
                      <XAxis dataKey="week" tick={axis} axisLine={false} tickLine={false} />
                      <YAxis tick={axis} axisLine={false} tickLine={false} width={40} />
                      <Tooltip content={<ChartTip />} cursor={{ fill: 'rgba(11,29,38,0.03)' }} />
                      <Bar dataKey="self" name="Self" stackId="r" fill="var(--brand)" />
                      <Bar dataKey="assisted" name="Assisted" stackId="r" fill="#6d5dfc" />
                      <Bar dataKey="bulk" name="Bulk import" stackId="r" fill="#f5a524" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
              {cat === 'registrations' && (
                <div className="px-3 space-y-3">
                  <div className="text-[12px] uppercase tracking-wider text-muted font-semibold">Entry point</div>
                  {d.data?.channels.map((c) => (
                    <div key={c.name}><div className="flex justify-between text-[13px] mb-1"><span>{c.name}</span><span className="tabular-nums text-muted">{c.value}%</span></div><Progress value={c.value * 2} className="h-1.5" /></div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        )}

        {/* Discounts */}
        {!isProvider && show('discounts') && (
          <Card className={cn('animate-fade-up', cat === 'discounts' && 'lg:col-span-2')}>
            <CardHeader title="Discount usage" subtitle={`${RANGE_LABEL[range]} · ${d.data ? money(d.data.discountRows.reduce((s, r) => s + r.value, 0)) : '—'} given`} icon={<Percent />} />
            {d.loading ? <div className="p-5"><Skeleton className="h-40 rounded-xl" /></div> : (
              <Table head={['Discount rule', 'Uses', 'Value', 'Avg / use', 'Trend']}>
                {d.data?.discountRows.map((r) => {
                  const max = Math.max(...(d.data?.discountRows.map((x) => x.value) ?? [1]))
                  return (
                    <tr key={r.name}>
                      <Td><div className="font-medium whitespace-nowrap">{r.name}</div><div className="text-[12px] text-muted">{r.type}</div></Td>
                      <Td className="tabular-nums">{r.uses.toLocaleString('en-IN')}</Td>
                      <Td><div className="tabular-nums font-medium whitespace-nowrap">{money(r.value)}</div><div className="h-1 rounded-full bg-stone-100 mt-1 w-24"><div className="h-full rounded-full bg-brand" style={{ width: `${(r.value / max) * 100}%` }} /></div></Td>
                      <Td className="tabular-nums text-muted">{money(r.avg)}</Td>
                      <Td><span className={cn('text-[12.5px] font-medium', r.trend.startsWith('+') ? 'text-emerald-700' : r.trend === 'New' ? 'text-ai' : 'text-rose-600')}>{r.trend}</span></Td>
                    </tr>
                  )
                })}
              </Table>
            )}
          </Card>
        )}

        {/* AI */}
        {show('ai') && (
          <Card className={cn('animate-fade-up', (cat === 'ai' || cat === 'overview') && 'lg:col-span-2')}>
            <CardHeader title={<span className="flex items-center gap-2">AI Scribe & coding quality <AIBadge>AI metrics</AIBadge></span>} subtitle="Every AI note and code suggestion is reviewed and signed by a clinician" icon={<Sparkles />} />
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 px-5">
              <Tile icon={<FileText />} label="Notes generated" value={(isProvider ? Math.round((d.data?.ai.notes ?? 0) * 0.42) : d.data?.ai.notes ?? 0).toLocaleString('en-IN')} sub="SOAP drafts" tone="ai" />
              <Tile icon={<Sparkles />} label="Acceptance rate" value={`${isProvider ? me?.aiAcceptance ?? 87 : d.data?.ai.acceptance ?? 87}%`} sub="accepted ± edits" tone="ai" />
              <Tile icon={<BarChart3 />} label="Avg. edits / note" value={isProvider ? '1.8' : d.data?.ai.avgEdits ?? '—'} sub="down from 3.1" />
              <Tile icon={<Timer />} label="Time saved" value={`${(isProvider ? Math.round((d.data?.ai.timeSaved ?? 0) * 0.42) : d.data?.ai.timeSaved ?? 0).toLocaleString('en-IN')} h`} sub="≈ 4.6 min per note" tone="success" />
              <Tile icon={<Gauge />} label="Code accuracy" value={`${d.data?.ai.codeAccuracy ?? '—'}%`} sub={`ICD ${d.data?.ai.icdAccuracy}% · CPT ${d.data?.ai.cptAccuracy}%`} tone="warning" />
            </div>
            <div className="grid md:grid-cols-[1fr_300px] gap-4 p-5">
              <div>
                <div className="text-[13px] font-medium mb-2">Acceptance trend</div>
                <div className="h-[180px] -ml-3">
                  {d.loading ? <Skeleton className="h-full rounded-xl ml-3" /> : (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={d.data?.ai.trend} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                        {grid}
                        <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} />
                        <YAxis tick={axis} axisLine={false} tickLine={false} width={40} domain={[70, 100]} unit="%" />
                        <Tooltip content={<ChartTip fmt={(v) => `${v}%`} />} />
                        <Line type="monotone" dataKey="acceptance" name="Acceptance" stroke="#6d5dfc" strokeWidth={2.2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
              <div>
                <div className="text-[13px] font-medium mb-3">Clinician review outcomes</div>
                <div className="space-y-3">
                  {d.data?.ai.outcomes.map((o, i) => (
                    <div key={o.name}><div className="flex justify-between text-[13px] mb-1"><span>{o.name}</span><span className="tabular-nums text-muted">{o.value}%</span></div><Progress value={o.value} tone={i === 0 ? 'success' : i === 1 ? 'ai' : 'warning'} className="h-1.5" /></div>
                  ))}
                </div>
                <HumanReviewNote className="mt-4" />
              </div>
            </div>
          </Card>
        )}

        {/* Leaderboard */}
        {cat === 'overview' && (
          <Card className="lg:col-span-2 animate-fade-up">
            <CardHeader title="Provider leaderboard" subtitle={isProvider ? `You rank #${myRank} by revenue this period` : 'Ranked by revenue · consults, ratings and AI adoption'} icon={<Trophy />} />
            {d.loading ? <div className="p-5"><Skeleton className="h-56 rounded-xl" /></div> : (
              <Table head={['#', 'Provider', 'Consults', 'Revenue', 'Rating', 'AI acceptance', 'On-time starts']}>
                {d.data?.leaderboard.map((p, i) => (
                  <tr key={p.id} className={cn(isProvider && p.id === 'p1' ? 'bg-brand-50/60' : 'hover:bg-stone-50/70')}>
                    <Td><span className={cn('size-7 rounded-lg grid place-items-center text-[12px] font-bold', i === 0 ? 'bg-amber-100 text-amber-700' : i === 1 ? 'bg-stone-200 text-stone-700' : i === 2 ? 'bg-orange-100 text-orange-700' : 'text-muted')}>{i + 1}</span></Td>
                    <Td><div className="flex items-center gap-2.5 min-w-[200px]"><Avatar name={p.name} size={30} /><div><div className="font-medium">{p.name}{isProvider && p.id === 'p1' && <Badge tone="brand" className="ml-2">You</Badge>}</div><div className="text-[12px] text-muted">{p.dept}</div></div></div></Td>
                    <Td className="tabular-nums">{p.consults.toLocaleString('en-IN')}</Td>
                    <Td className="tabular-nums font-medium whitespace-nowrap">{isProvider && p.id !== 'p1' ? '—' : money(p.revenue)}</Td>
                    <Td><span className="flex items-center gap-1 tabular-nums"><Star className="size-3.5 fill-amber-400 text-amber-400" />{p.rating}</span></Td>
                    <Td><div className="flex items-center gap-2 w-32"><Progress value={p.aiAcceptance} tone="ai" className="h-1.5 flex-1" /><span className="tabular-nums text-[12.5px] text-muted">{p.aiAcceptance}%</span></div></Td>
                    <Td className="tabular-nums text-muted">{p.onTime}%</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        )}
      </div>

      <ScheduleModal open={scheduling} onClose={() => setScheduling(false)} cats={cats.filter((c) => c.id !== 'overview')} defaultCat={cat} />
    </div>
  )
}

// ---------------------------------------------------------------------------
function ScheduleModal({ open, onClose, cats, defaultCat }: { open: boolean; onClose: () => void; cats: { id: Cat; label: string }[]; defaultCat: Cat }) {
  const existing = useAsync(() => reports.scheduled(), [open])
  const [name, setName] = useState('Weekly operations summary')
  const [recips, setRecips] = useState<string[]>(['anil.b@meridian.health', 'cfo@meridian.health'])
  const [draft, setDraft] = useState('')
  const [freq, setFreq] = useState<'daily' | 'weekly' | 'monthly'>('weekly')
  const [format, setFormat] = useState('PDF')
  const [sel, setSel] = useState<Cat[]>(defaultCat === 'overview' ? cats.map((c) => c.id) : [defaultCat])
  const [run, pending] = useAction(reports.schedule, { success: (r) => `“${r.name}” scheduled ${r.frequency} · next run ${fmtDay(r.next)} ${fmtTime(r.next)}` })
  const valid = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)
  const add = () => { const e = draft.trim().replace(/,$/, ''); if (valid(e) && !recips.includes(e)) { setRecips((r) => [...r, e]); setDraft('') } }
  return (
    <Modal open={open} onClose={onClose} size="lg" title="Schedule report" subtitle="Delivered by email as an encrypted attachment · links expire after 7 days"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} disabled={!recips.length || !sel.length || !name} onClick={async () => { await run({ name, recipients: recips, frequency: freq, format }); onClose() }}>Schedule</Button></>}>
      <div className="space-y-4">
        <Field label="Report name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Recipients" hint="Press Enter to add · only verified organisation domains receive patient-level data">
          <div className="flex flex-wrap items-center gap-1.5 min-h-10 rounded-xl border border-line px-2 py-1.5 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10">
            {recips.map((r) => <span key={r} className="inline-flex items-center gap-1 h-7 pl-2 pr-1 rounded-lg bg-stone-100 text-[12.5px]"><Mail className="size-3 text-muted" />{r}<button type="button" onClick={() => setRecips((x) => x.filter((y) => y !== r))} className="size-5 grid place-items-center rounded text-muted hover:text-ink cursor-pointer"><X className="size-3" /></button></span>)}
            <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() } }} onBlur={add} placeholder="name@meridian.health" className="flex-1 min-w-[160px] h-7 outline-none text-sm bg-transparent" />
          </div>
        </Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Frequency"><Segmented value={freq} onChange={setFreq} options={[{ id: 'daily', label: 'Daily' }, { id: 'weekly', label: 'Weekly' }, { id: 'monthly', label: 'Monthly' }]} /></Field>
          <Field label="Format"><Segmented value={format} onChange={setFormat} options={[{ id: 'PDF', label: 'PDF' }, { id: 'CSV', label: 'CSV' }, { id: 'XLSX', label: 'Excel' }]} /></Field>
        </div>
        <Field label="Include sections">
          <div className="grid sm:grid-cols-2 gap-2 mt-1">
            {cats.map((c) => <div key={c.id} className="rounded-xl border border-line px-3 py-2.5"><Checkbox checked={sel.includes(c.id)} onChange={(v) => setSel((s) => (v ? [...s, c.id] : s.filter((x) => x !== c.id)))} label={c.label} /></div>)}
          </div>
        </Field>
        <div>
          <div className="text-[12px] uppercase tracking-wider text-muted font-semibold mb-2">Already scheduled</div>
          <div className="rounded-xl border border-line divide-y divide-line">
            {existing.loading ? <div className="p-3"><Skeleton className="h-8" /></div> : existing.data?.map((s) => (
              <div key={s.id} className="flex items-center gap-3 px-3.5 py-2.5 text-[13px]">
                <CalendarClock className="size-4 text-brand" />
                <div className="flex-1 min-w-0"><div className="font-medium truncate">{s.name}</div><div className="text-[12px] text-muted">{s.frequency} · {s.recipients} recipients · next {fmtDay(s.next)}</div></div>
                <Badge tone="success" dot>Active</Badge>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  )
}

