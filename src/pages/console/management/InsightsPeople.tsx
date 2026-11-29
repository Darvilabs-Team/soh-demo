import { Bar, BarChart, Cell, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { Accessibility, Briefcase, Clock, Crown, Globe2, Languages, Map, Megaphone, MessageCircleWarning, Moon, Smartphone, Sparkles, Star, ThumbsDown, ThumbsUp, Timer, TrendingUp, UserPlus, Users } from '../../../components/icons'
import { AIBadge, Badge, Card, PhaseBadge, Progress, Skeleton, StatusBadge, Table, Td } from '../../../components/ui'
import { useAsync } from '../../../lib/hooks'
import { cn, money } from '../../../lib/utils'
import { getExperience, getGrowth, getWorkforce, type Filters } from '../../../lib/mock/insights'
import { ContactCentre } from './InsightsCore'
import { ChartBox, ChartTip, ClickHint, Legend, MiniStat, SectionCard, axis, crore, gridEl, num, short, useDrill } from './kit'

const LoadingGrid = () => (
  <div className="space-y-4">
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[84px] rounded-xl" />)}</div>
    <div className="grid lg:grid-cols-2 gap-4"><Skeleton className="h-80 rounded-2xl" /><Skeleton className="h-80 rounded-2xl" /></div>
  </div>
)

// ===========================================================================
// PATIENT EXPERIENCE
// ===========================================================================
export function ExperienceTab({ f }: { f: Filters }) {
  const { data: d, loading } = useAsync(() => getExperience(f), [f.period, f.loc, f.dept, f.payer])
  const drill = useDrill(f)
  if (loading || !d) return <LoadingGrid />
  const maxImpact = Math.max(...d.drivers.map((x) => Math.abs(x.impact)))
  const compTotal = d.complaints.reduce((a, c) => a + c.count, 0)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-fade-up">
        <MiniStat label="Net Promoter Score" value={d.nps} sub={`${num(d.responses)} responses · target 70`} tone={d.nps >= 70 ? 'good' : 'bad'} />
        <MiniStat label="Promoters / detractors" value={`${Math.round((d.promoters / d.responses) * 100)}% / ${Math.round((d.detractors / d.responses) * 100)}%`} sub={`${num(d.passives)} passives`} />
        <MiniStat label="Complaints" value={num(compTotal)} sub={`${((compTotal / Math.max(1, d.s.consults)) * 1000).toFixed(1)} per 1,000 consults`} />
        <MiniStat label="App monthly active users" value={num(d.adoption.mau)} sub={`+${d.adoption.mauGrowth}% vs last month`} tone="good" />
      </div>

      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-4">
        <SectionCard title="NPS trend" subtitle="30-day rolling, post-visit survey (SMS, WhatsApp, app)" icon={<Star />}>
          <ChartBox h={240}>
            <LineChart data={d.npsTrend} margin={{ left: 0, right: 12, top: 8 }}>
              {gridEl}
              <XAxis dataKey="month" tick={axis} axisLine={false} tickLine={false} />
              <YAxis tick={axis} axisLine={false} tickLine={false} width={32} domain={[50, 85]} />
              <Tooltip content={<ChartTip />} />
              <ReferenceLine y={d.npsTrend[0].target} stroke="#f5a524" strokeDasharray="4 4" label={{ value: 'Target', fontSize: 11, fill: 'var(--chart-label-warn)', position: 'insideTopLeft' }} />
              <Line dataKey="nps" name="NPS" stroke="var(--brand)" strokeWidth={2} dot={{ r: 2.5 }} />
            </LineChart>
          </ChartBox>
          <p className="px-5 pb-4 -mt-2 text-[11.5px] text-muted">October dip coincides with Dashain staffing and longer evening waits.</p>
        </SectionCard>
        <SectionCard title="What drives NPS" subtitle="Key-driver regression on survey items" icon={<TrendingUp />}>
          <div className="px-5 pb-5 space-y-3">
            {d.drivers.map((x) => (
              <div key={x.driver} className="grid grid-cols-[1fr_44px] gap-3 items-center text-[13px]">
                <div className="min-w-0">
                  <div className="flex justify-between gap-2"><span className="truncate">{x.driver}</span><span className={cn('tabular-nums font-medium', x.impact >= 0 ? 'text-emerald-600' : 'text-rose-600')}>{x.impact >= 0 ? '+' : '−'}{Math.abs(x.impact).toFixed(2)}</span></div>
                  <div className="mt-1 grid grid-cols-2 gap-px h-1.5">
                    <div className="flex justify-end bg-stone-100 rounded-l-full overflow-hidden">{x.impact < 0 && <div className="bg-rose-400 h-full" style={{ width: `${(Math.abs(x.impact) / maxImpact) * 100}%` }} />}</div>
                    <div className="bg-stone-100 rounded-r-full overflow-hidden">{x.impact >= 0 && <div className="bg-emerald-500 h-full" style={{ width: `${(x.impact / maxImpact) * 100}%` }} />}</div>
                  </div>
                </div>
                <span className="text-right tabular-nums text-muted">{x.score}</span>
              </div>
            ))}
            <p className="text-[11.5px] text-muted">Bars: impact on likelihood to recommend. Right: average item score (of 5).</p>
          </div>
        </SectionCard>
      </div>

      <div className="grid lg:grid-cols-[1fr_1.3fr] gap-4">
        <SectionCard title="CSAT by channel" subtitle="Average rating out of 5" icon={<ThumbsUp />}>
          <ChartBox h={220}>
            <BarChart data={d.csat} margin={{ left: 0, right: 12, top: 8 }}>
              {gridEl}
              <XAxis dataKey="ch" tick={axis} axisLine={false} tickLine={false} />
              <YAxis tick={axis} axisLine={false} tickLine={false} width={28} domain={[3.5, 5]} />
              <Tooltip content={<ChartTip fmt={(v) => v.toFixed(1)} />} cursor={{ fill: 'var(--chart-cursor)' }} />
              <Bar dataKey="v" name="CSAT" fill="var(--brand)" radius={[5, 5, 0, 0]} barSize={34} />
            </BarChart>
          </ChartBox>
        </SectionCard>
        <SectionCard title="Complaints by category" subtitle="Click a row for the location split" icon={<MessageCircleWarning />}>
          <Table head={['Category', 'Complaints', 'Median resolution', '']}>
            {d.complaints.map((c) => (
              <tr key={c.cat} className="hover:bg-stone-50/70 cursor-pointer" onClick={() => drill.open('complaint', `${c.cat}|${c.count}`)}>
                <Td className="font-medium whitespace-nowrap">{c.cat}</Td><Td className="tabular-nums">{c.count}</Td>
                <Td className={cn('tabular-nums whitespace-nowrap', c.days > 5 ? 'text-rose-600 font-medium' : 'text-muted')}>{c.days} days</Td>
                <Td><div className="w-24"><Progress value={(c.count / compTotal) * 100 * 2.5} className="h-1.5" tone={c.days > 5 ? 'warning' : 'brand'} /></div></Td>
              </tr>
            ))}
          </Table>
        </SectionCard>
      </div>

      <Card className="ai-border animate-fade-up">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5 pb-3">
          <div className="flex items-center gap-2"><AIBadge>Review sentiment themes</AIBadge><span className="text-[12.5px] text-muted">Google reviews, app store, survey free text · 2,410 comments</span></div>
          <Badge tone="neutral">Clustered by AI · quotes de-identified</Badge>
        </div>
        <div className="px-5 pb-5 grid sm:grid-cols-2 xl:grid-cols-5 gap-3">
          {d.themes.map((t) => (
            <div key={t.theme} className={cn('rounded-xl border p-3.5', t.sentiment === 'positive' ? 'border-emerald-100 bg-emerald-50/40' : 'border-rose-100 bg-rose-50/40')}>
              <div className="flex items-center justify-between gap-2">{t.sentiment === 'positive' ? <ThumbsUp className="size-4 text-emerald-600" /> : <ThumbsDown className="size-4 text-rose-600" />}<span className="text-[12px] tabular-nums text-muted">{t.mentions} mentions</span></div>
              <div className="mt-2 text-[13px] font-semibold leading-snug">{t.theme}</div>
              <div className="mt-1.5 text-[12px] text-muted italic">“{t.quote}”</div>
            </div>
          ))}
        </div>
      </Card>

      <ContactCentre c={d.contact} />

      <div className="grid lg:grid-cols-2 gap-4">
        <SectionCard title="Digital adoption" subtitle="Patient portal & app" icon={<Smartphone />}>
          <div className="px-5 pb-5">
            <div className="grid grid-cols-2 gap-3">
              <MiniStat label="New portal registrations" value={num(d.adoption.registrations)} />
              <MiniStat label="Bookings made digitally" value={`${d.adoption.digitalBooking}%`} />
              <MiniStat label="Paid online" value={`${d.adoption.ePayment}%`} sub="eSewa, Khalti, ConnectIPS, cards" />
              <MiniStat label="App MAU" value={num(d.adoption.mau)} />
            </div>
            <div className="mt-4 flex items-center gap-2 text-[13px] font-medium"><Languages className="size-4 text-muted" />Interface language</div>
            <div className="mt-2 flex h-3 rounded-full overflow-hidden">{d.adoption.languages.map((l, i) => <div key={l.lang} style={{ width: `${l.pct}%`, background: ['var(--brand)', '#6d5dfc', '#f5a524'][i] }} />)}</div>
            <Legend className="mt-2" items={d.adoption.languages.map((l, i) => [`${l.lang} ${l.pct}%`, ['var(--brand)', '#6d5dfc', '#f5a524'][i]] as [string, string])} />
          </div>
        </SectionCard>
        <SectionCard title="Accessibility & inclusion" subtitle="Patients using assistive features" icon={<Accessibility />}>
          <div className="px-5 pb-5 grid grid-cols-2 gap-3">
            {d.access.map((a) => <MiniStat key={a.label} label={a.label} value={a.value} />)}
          </div>
        </SectionCard>
      </div>
      {drill.el}
    </div>
  )
}

// ===========================================================================
// WORKFORCE & AI ROI
// ===========================================================================
export function WorkforceTab({ f }: { f: Filters }) {
  const { data: d, loading } = useAsync(() => getWorkforce(f), [f.period, f.loc, f.dept, f.payer])
  const drill = useDrill(f)
  if (loading || !d) return <LoadingGrid />
  const sc = d.scribe
  const roiX = d.roi.annualValue / d.roi.annualLicence
  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-panel text-white p-5 sm:p-6 grain animate-fade-up">
        <div className="relative grid lg:grid-cols-[1.2fr_2fr] gap-6 items-center">
          <div>
            <div className="flex items-center gap-2"><AIBadge className="bg-white/10 text-violet-200 ring-white/15">AI Scribe return on investment</AIBadge></div>
            <div className="mt-3 flex items-baseline gap-2"><span className="font-display text-5xl font-semibold tabular-nums">{num(sc.hours)}</span><span className="text-white/60">clinician hours saved</span></div>
            <p className="mt-2 text-[13px] text-white/60">{num(sc.notes)} notes drafted × {sc.minutesPerNote} min saved per note vs the 2025 manual-documentation time study. Every note clinician-signed.</p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ['Value of time returned', crore(sc.value), `at Rs. ${num(sc.clinicianRate)} / clinician hour`],
              ['Extra appointment capacity', num(sc.slots), '15-minute slots'],
              ['Annualised ROI', `${roiX.toFixed(1)}×`, `${crore(d.roi.annualValue)} value / ${crore(d.roi.annualLicence)} licence`],
              ['Note acceptance', `${sc.accepted}%`, `${sc.edits} edits per note`],
            ].map(([l, v, s]) => (
              <div key={l} className="rounded-2xl bg-white/[0.07] ring-1 ring-white/10 p-3.5 min-w-0">
                <div className="text-[11.5px] text-white/50">{l}</div>
                <div className="text-xl font-semibold tabular-nums mt-1">{v}</div>
                <div className="text-[11px] text-white/60 mt-0.5">{s}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <SectionCard title="Documentation hours saved" subtitle="Per month · Nov projected to month-end" icon={<Timer />}>
          <ChartBox h={240}>
            <BarChart data={sc.monthly} margin={{ left: 0, right: 12, top: 8 }}>
              {gridEl}
              <XAxis dataKey="month" tick={axis} axisLine={false} tickLine={false} />
              <YAxis tick={axis} axisLine={false} tickLine={false} width={40} />
              <Tooltip content={<ChartTip fmt={(v) => `${num(v)} h`} />} cursor={{ fill: 'var(--chart-cursor)' }} />
              <Bar dataKey="hours" name="Hours saved" radius={[4, 4, 0, 0]} barSize={20}>{sc.monthly.map((m, i) => <Cell key={m.month} fill={i === sc.monthly.length - 1 ? '#6d5dfc' : '#c9c2fe'} />)}</Bar>
            </BarChart>
          </ChartBox>
        </SectionCard>
        <SectionCard title="After-hours charting" subtitle="Minutes of EHR work after 20:00 per clinician-day (burnout proxy)" icon={<Moon />} action={<Badge tone="success">−56% in 12 months</Badge>}>
          <ChartBox h={240}>
            <LineChart data={d.afterHoursTrend} margin={{ left: 0, right: 12, top: 8 }}>
              {gridEl}
              <XAxis dataKey="month" tick={axis} axisLine={false} tickLine={false} />
              <YAxis tick={axis} axisLine={false} tickLine={false} width={32} />
              <Tooltip content={<ChartTip fmt={(v) => `${v} min`} />} />
              <Line dataKey="minutes" name="After-hours" stroke="#f5a524" strokeWidth={2} dot={{ r: 2.5 }} />
            </LineChart>
          </ChartBox>
        </SectionCard>
      </div>

      <SectionCard title="Clinician productivity & AI adoption" subtitle="By department · click a row for clinician utilisation" icon={<Users />}>
        <Table head={['Department', 'Clinicians', 'Consults / clinician-day', 'Revenue / hour', 'AI Scribe adoption', 'After-hours min/day']}>
          {d.deptRows.map((r) => (
            <tr key={r.dept} className="hover:bg-stone-50/70 cursor-pointer" onClick={() => drill.open('util', r.dept)}>
              <Td className="font-medium whitespace-nowrap">{r.full}</Td>
              <Td className="tabular-nums">{r.clinicians}</Td>
              <Td className="tabular-nums">{r.consultsPerDay}</Td>
              <Td className="tabular-nums">{money(r.revPerHour)}</Td>
              <Td><div className="flex items-center gap-2 w-36"><Progress value={r.ai} tone="ai" className="flex-1 h-1.5" /><span className="text-[12px] tabular-nums text-muted">{r.ai}%</span></div></Td>
              <Td className={cn('tabular-nums', r.afterHours > 22 ? 'text-rose-600 font-medium' : 'text-muted')}>{r.afterHours}</Td>
            </tr>
          ))}
        </Table>
      </SectionCard>

      <div className="grid lg:grid-cols-[1.3fr_1fr] gap-4">
        <SectionCard title="Licence utilisation" subtitle="Enterprise plan · renews 1 April 2027" icon={<Briefcase />}>
          <div className="px-5 pb-5 space-y-3.5">
            {d.licences.map((l) => (
              <div key={l.name}>
                <div className="flex justify-between gap-3 text-[13px]"><span>{l.name}</span><span className="tabular-nums text-muted">{num(l.used)} / {num(l.total)}{l.active ? ` · ${num(l.active)} active 30 d` : ''}</span></div>
                <Progress value={(l.used / l.total) * 100} className="mt-1 h-1.5" tone={l.name.startsWith('AI') ? 'ai' : l.used / l.total > 0.9 ? 'warning' : 'brand'} />
              </div>
            ))}
            <p className="text-[12px] text-muted">9 provider seats assigned but inactive for 30 days — reclaim to save Rs. 2.2 L / year.</p>
          </div>
        </SectionCard>
        <SectionCard title="Wellbeing signals" subtitle="Aggregated, never shown per person" icon={<Clock />}>
          <div className="px-5 pb-5 grid grid-cols-2 gap-3">
            <MiniStat label="After-hours charting" value={`${d.burnout.afterHours} min`} sub="per clinician-day" tone="good" />
            <MiniStat label="Inbox items / day" value={d.burnout.inboxPerDay} sub="results, messages, refills" />
            <MiniStat label="Overtime" value={`${d.burnout.overtime}%`} sub="of rostered hours" />
            <MiniStat label="Pulse survey" value={`${d.burnout.wellbeing} / 5`} sub="Oct, 74% response" />
          </div>
        </SectionCard>
      </div>
      {drill.el}
    </div>
  )
}

// ===========================================================================
// GROWTH
// ===========================================================================
export function GrowthTab({ f }: { f: Filters }) {
  const { data: d, loading } = useAsync(() => getGrowth(f), [f.period, f.loc, f.dept, f.payer])
  const drill = useDrill(f)
  if (loading || !d) return <LoadingGrid />
  const maxP = Math.max(...d.catchment.map((c) => c.patients))
  const camp = d.campaigns
  const memMrr = d.memberships.reduce((a, m) => a + m.mrr, 0)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-fade-up">
        <MiniStat label="New patients" value={num(d.newPatients)} sub="28.6% of consults" tone="good" />
        <MiniStat label="Corporate lives covered" value={num(d.contracts.reduce((a, c) => a + c.lives, 0))} sub={`${d.contracts.length} contracts`} />
        <MiniStat label="Campaign-attributed revenue" value={crore(camp.reduce((a, c) => a + c.revenue, 0))} sub={`ROAS ${(camp.reduce((a, c) => a + c.revenue, 0) / Math.max(1, camp.reduce((a, c) => a + c.spend, 0))).toFixed(1)}×`} />
        <MiniStat label="Outside Kathmandu Valley" value={`${Math.round((1 - (d.catchment[0].patients + d.catchment[1].patients + d.catchment[2].patients) / d.catchment.reduce((a, c) => a + c.patients, 0)) * 100)}%`} sub="of patients — virtual reach" tone="good" />
      </div>

      <div className="grid lg:grid-cols-[1.2fr_1fr] gap-4">
        <SectionCard title="New vs returning patients" subtitle="Consulting patients per month" icon={<UserPlus />}>
          <Legend className="px-5" items={[['New', 'var(--brand)'], ['Returning', 'var(--chart-series-muted)']]} />
          <ChartBox h={250}>
            <BarChart data={d.newVsReturning} margin={{ left: 0, right: 12, top: 8 }}>
              {gridEl}
              <XAxis dataKey="month" tick={axis} axisLine={false} tickLine={false} />
              <YAxis tick={axis} axisLine={false} tickLine={false} width={40} tickFormatter={short} />
              <Tooltip content={<ChartTip />} cursor={{ fill: 'var(--chart-cursor)' }} />
              <Bar dataKey="new" name="New" stackId="p" fill="var(--brand)" barSize={20} />
              <Bar dataKey="returning" name="Returning" stackId="p" fill="var(--chart-series-muted)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartBox>
        </SectionCard>
        <SectionCard title="Catchment" subtitle="Patients by district · click for channel mix" icon={<Map />} action={<ClickHint />}>
          <div className="px-5 pb-5 grid grid-cols-2 sm:grid-cols-3 gap-2">
            {d.catchment.map((c) => {
              const t = c.patients / maxP
              return (
                <button key={c.d} type="button" onClick={() => drill.open('district', `${c.d}|${c.patients}`)} className="text-left rounded-xl p-2.5 border border-line hover:border-brand-200 cursor-pointer transition min-w-0" style={{ background: `color-mix(in oklab, var(--brand) ${Math.round(4 + t * 30)}%, var(--surface-mix))` }}>
                  <div className="text-[12px] font-medium truncate">{c.d}</div>
                  <div className="text-[11px] text-muted truncate">{c.p === '—' ? (c.d.startsWith('Outside') ? 'UK, Gulf, Australia' : 'All other') : `${c.p} Province`}</div>
                  <div className="mt-1 flex items-baseline justify-between gap-1"><span className="text-[15px] font-semibold tabular-nums">{num(c.patients)}</span><span className="text-[11px] text-emerald-700 tabular-nums">+{c.growth}%</span></div>
                </button>
              )
            })}
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Corporate contracts" subtitle="Employee health contracts · revenue in period" icon={<Briefcase />}>
        <Table head={['Client', 'Lives', 'Utilisation', 'Revenue', 'Renewal', 'Status']}>
          {d.contracts.map((c) => (
            <tr key={c.name}>
              <Td className="font-medium whitespace-nowrap">{c.name}</Td><Td className="tabular-nums">{num(c.lives)}</Td>
              <Td><div className="flex items-center gap-2 w-28"><Progress value={c.util * 2} className="flex-1 h-1.5" /><span className="text-[12px] tabular-nums text-muted">{c.util}%</span></div></Td>
              <Td className="tabular-nums">{crore(c.revenue)}</Td><Td className="text-muted whitespace-nowrap">{c.renewal}</Td><Td><StatusBadge status={c.status} /></Td>
            </tr>
          ))}
        </Table>
      </SectionCard>

      <div className="grid lg:grid-cols-[1.3fr_1fr] gap-4">
        <SectionCard title="Campaign attribution" subtitle="Last-touch, booking within 14 days of click" icon={<Megaphone />}>
          <Table head={['Channel', 'Leads', 'Bookings', 'Conv.', 'Revenue', 'Cost / booking', 'ROAS']}>
            {camp.map((c) => (
              <tr key={c.ch}>
                <Td className="font-medium whitespace-nowrap">{c.ch}</Td><Td className="tabular-nums">{num(c.leads)}</Td><Td className="tabular-nums">{num(c.bookings)}</Td>
                <Td className="tabular-nums text-muted">{Math.round((c.bookings / Math.max(1, c.leads)) * 100)}%</Td><Td className="tabular-nums">{crore(c.revenue)}</Td>
                <Td className="tabular-nums text-muted">{c.spend ? money(c.spend / Math.max(1, c.bookings)) : '—'}</Td>
                <Td className="tabular-nums font-medium">{c.spend ? `${(c.revenue / c.spend).toFixed(1)}×` : 'Organic'}</Td>
              </tr>
            ))}
          </Table>
        </SectionCard>
        <SectionCard title={<span className="flex items-center gap-2">Memberships <PhaseBadge /></span>} subtitle={`${num(d.memberships.reduce((a, m) => a + m.members, 0))} members · ${crore(memMrr)} monthly recurring`} icon={<Crown />}>
          <div className="px-5 pb-5 space-y-3">
            {d.memberships.map((m) => (
              <div key={m.name} className="flex items-center gap-3">
                <span className="size-2.5 rounded-full shrink-0" style={{ background: m.color }} />
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between gap-2 text-[13px]"><span className="font-medium truncate">{m.name}</span><span className="tabular-nums">{num(m.members)}</span></div>
                  <div className="text-[11.5px] text-muted">{money(m.price)} / {m.period} · churn {m.churn}% / mo · MRR {crore(m.mrr)}</div>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
      <p className="text-[12px] text-muted flex items-center gap-1.5"><Globe2 className="size-3.5" />Districts from patient-provided address; diaspora = video consults paid with international cards. <Sparkles className="size-3.5 text-ai ml-2" />Attribution model is rules-based, not AI.</p>
      {drill.el}
    </div>
  )
}
