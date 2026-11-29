import { Area, Bar, BarChart, Cell, ComposedChart, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { Activity, AlertTriangle, PhoneCall, BedDouble, Building2, CalendarClock, ClipboardCheck, Clock, Coins, CreditCard, Gauge, HeartPulse, LineChart as LineIcon, MessageSquareText, Pill, Receipt, Scale, Send, ShieldCheck, Sparkles, Wallet } from '../../../components/icons'
import { AIBadge, Badge, Card, Progress, Skeleton, Table, Td } from '../../../components/ui'
import { useAsync } from '../../../lib/hooks'
import { cn, money } from '../../../lib/utils'
import { CHANNELS, CH_SHORT, PERIODS, contactCentre, getClinical, getFinance, getOperations, type Filters } from '../../../lib/mock/insights'
import { ChartBox, ChartTip, ClickHint, Legend, MiniStat, SectionCard, axis, crore, gridEl, num, short, useDrill } from './kit'

const LoadingGrid = () => (
  <div className="space-y-4">
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-[84px] rounded-xl" />)}</div>
    <div className="grid lg:grid-cols-2 gap-4"><Skeleton className="h-80 rounded-2xl" /><Skeleton className="h-80 rounded-2xl" /></div>
  </div>
)
const moneyTip = (v: number) => money(v)
const pctTip = (v: number) => `${v}%`
const CH_COLOR = Object.fromEntries(CHANNELS.map((c) => [c.id, c.color])) as Record<string, string>

// ===========================================================================
// FINANCE
// ===========================================================================
export function FinanceTab({ f }: { f: Filters }) {
  const { data: d, loading } = useAsync(() => getFinance(f), [f.period, f.loc, f.dept, f.payer])
  const drill = useDrill(f)
  if (loading || !d) return <LoadingGrid />
  const s = d.s
  const waterfall = [
    { name: 'Gross', base: 0, v: s.gross, c: '#94a3b8' },
    { name: 'Discounts', base: s.gross - s.discounts, v: s.discounts, c: '#f5a524' },
    { name: 'Refunds', base: s.gross - s.discounts - s.refunds, v: s.refunds, c: '#f5a524' },
    { name: 'Write-offs', base: s.net, v: s.writeOffs, c: '#e5484d' },
    { name: 'Net', base: 0, v: s.net, c: 'var(--brand)' },
  ]
  const maxCh = Math.max(...s.channels.map((c) => c.net))
  const bva = d.budgetVsActual
  const ytdA = bva.reduce((a, b) => a + b.actual, 0), ytdB = bva.reduce((a, b) => a + b.budget, 0)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-fade-up">
        <MiniStat label="Gross charges" value={crore(s.gross)} sub={`${num(s.consults)} consults + RPM + packages`} />
        <MiniStat label="Net revenue" value={crore(s.net)} sub={`${((s.net / s.gross) * 100).toFixed(1)}% of gross`} tone="good" />
        <MiniStat label="Collected" value={crore(d.collected)} sub={`Net collection rate ${s.ncr}%`} tone={s.ncr >= 97 ? 'good' : 'bad'} />
        <MiniStat label="AR outstanding" value={crore(d.ar.total)} sub={`${s.arDays} AR days · target ≤ 35`} tone={s.arDays <= 35 ? 'good' : 'bad'} />
        <MiniStat label="Discounts" value={crore(s.discounts)} sub={`${((s.discounts / s.gross) * 100).toFixed(1)}% of gross`} />
        <MiniStat label="Write-offs" value={crore(s.writeOffs)} sub={`${((s.writeOffs / s.gross) * 100).toFixed(1)}% · bad debt + denials`} />
        <MiniStat label="Refunds" value={crore(s.refunds)} sub={`${d.refundReasons.reduce((a, r) => a + r.count, 0)} refunds`} />
        <MiniStat label="Revenue / clinician hour" value={money(d.revPerClinHour)} sub={`${num(d.clinHours)} consult hours`} />
      </div>

      <div className="grid xl:grid-cols-[1.4fr_1fr] gap-4">
        <SectionCard title="Revenue by service line & channel" subtitle={`Net · ${PERIODS[f.period].range}`} icon={<CreditCard />} action={<ClickHint />}>
          <Legend className="px-5" items={CHANNELS.map((c) => [CH_SHORT[c.id], c.color])} />
          <ChartBox h={Math.max(220, d.serviceLines.length * 34 + 40)}>
            <BarChart data={d.serviceLines} layout="vertical" margin={{ left: 4, right: 12, top: 8 }} onClick={(e) => e?.activeLabel && drill.open('serviceLine', String(e.activeLabel))} style={{ cursor: 'pointer' }}>
              <XAxis type="number" tick={axis} axisLine={false} tickLine={false} tickFormatter={short} />
              <YAxis type="category" dataKey="name" tick={{ ...axis, fill: 'var(--color-muted)' }} axisLine={false} tickLine={false} width={86} />
              <Tooltip content={<ChartTip fmt={moneyTip} />} cursor={{ fill: 'var(--chart-cursor)' }} />
              {CHANNELS.map((c, i) => <Bar key={c.id} dataKey={c.id} name={CH_SHORT[c.id]} stackId="a" fill={c.color} barSize={16} radius={i === CHANNELS.length - 1 ? [0, 5, 5, 0] : 0} />)}
            </BarChart>
          </ChartBox>
        </SectionCard>
        <div className="space-y-4 min-w-0">
          <SectionCard title="By channel" subtitle="Volume, average fee and net" icon={<Wallet />}>
            <div className="px-5 pb-5 space-y-3">
              {s.channels.map((c) => (
                <button key={c.id} type="button" onClick={() => drill.open('channel', c.id)} className="w-full text-left group cursor-pointer">
                  <div className="flex items-baseline justify-between gap-3 text-[13px]">
                    <span className="font-medium group-hover:text-brand truncate">{c.name}</span>
                    <span className="tabular-nums font-semibold">{crore(c.net)}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-stone-100 overflow-hidden"><div className="h-full rounded-full transition-all" style={{ width: `${(c.net / maxCh) * 100}%`, background: CH_COLOR[c.id] }} /></div>
                  <div className="mt-0.5 text-[11.5px] text-muted tabular-nums">{num(c.count)} {c.id === 'rpm' ? 'patient-months' : c.id === 'packages' ? 'packages' : 'consults'} · avg {money(c.avgFee)}</div>
                </button>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <SectionCard title="Gross to net" subtitle="Discounts, refunds and write-offs" icon={<Scale />}>
          <ChartBox h={240}>
            <BarChart data={waterfall} margin={{ left: 0, right: 12, top: 8 }}>
              {gridEl}
              <XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} />
              <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={short} width={48} />
              <Tooltip cursor={{ fill: 'var(--chart-cursor)' }} content={({ active, payload, label }) => active && payload?.length ? <ChartTip active label={label} payload={[{ name: 'Amount', value: Number(payload[1]?.value ?? 0), color: String((payload[1]?.payload as { c: string })?.c) }]} fmt={moneyTip} /> : null} />
              <Bar dataKey="base" stackId="w" fill="transparent" />
              <Bar dataKey="v" stackId="w" radius={[5, 5, 0, 0]} barSize={38}>{waterfall.map((w) => <Cell key={w.name} fill={w.c} />)}</Bar>
            </BarChart>
          </ChartBox>
        </SectionCard>
        <SectionCard title="AR ageing" subtitle={`${crore(d.ar.total)} outstanding · balance as of today`} icon={<CalendarClock />} action={<ClickHint />}>
          <ChartBox h={240}>
            <BarChart data={d.ar.buckets} margin={{ left: 0, right: 12, top: 8 }} onClick={(e) => e?.activeLabel && drill.open('ar', String(e.activeLabel))} style={{ cursor: 'pointer' }}>
              {gridEl}
              <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} />
              <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={short} width={48} />
              <Tooltip content={<ChartTip fmt={moneyTip} />} cursor={{ fill: 'var(--chart-cursor)' }} />
              <Bar dataKey="value" name="Outstanding" radius={[5, 5, 0, 0]} barSize={42}>{d.ar.buckets.map((b, i) => <Cell key={b.id} fill={['var(--brand)', '#94a3b8', '#f5a524', '#e5484d'][i]} />)}</Bar>
            </BarChart>
          </ChartBox>
        </SectionCard>
      </div>

      <div className="grid lg:grid-cols-[1fr_1.2fr] gap-4">
        <SectionCard title="Payer mix & collections" subtitle="Click a payer for sub-payers" icon={<Coins />}>
          <div className="px-5 pb-5">
            <div className="flex h-3 rounded-full overflow-hidden">{d.payerMix.map((p) => <div key={p.id} style={{ width: `${(p.value / s.net) * 100}%`, background: p.color }} />)}</div>
            <div className="mt-4 divide-y divide-line">
              {d.payerMix.map((p) => (
                <button key={p.id} type="button" onClick={() => drill.open('payer', p.id)} className="w-full grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_90px_70px_70px] gap-x-3 items-center py-2.5 text-left text-[13px] cursor-pointer group">
                  <span className="flex items-center gap-2 min-w-0"><span className="size-2.5 rounded-sm shrink-0" style={{ background: p.color }} /><span className="truncate font-medium group-hover:text-brand">{p.name}</span></span>
                  <span className="tabular-nums text-right font-medium">{crore(p.value)}</span>
                  <span className={cn('tabular-nums text-right hidden sm:block', p.ncr < 95 ? 'text-rose-600' : 'text-muted')}>{p.ncr}%</span>
                  <span className={cn('tabular-nums text-right hidden sm:block', p.arDays > 60 ? 'text-rose-600' : 'text-muted')}>{p.arDays} d</span>
                </button>
              ))}
            </div>
            <div className="hidden sm:grid grid-cols-[1fr_90px_70px_70px] gap-x-3 text-[11px] uppercase tracking-wide text-muted pt-1 border-t border-line"><span /><span className="text-right">Net</span><span className="text-right">NCR</span><span className="text-right">AR days</span></div>
          </div>
        </SectionCard>
        <SectionCard title="Budget vs actual" subtitle={`FY 2083/84 to date · ${crore(ytdA)} vs ${crore(ytdB)} (${ytdA >= ytdB ? '+' : '−'}${Math.abs(((ytdA - ytdB) / ytdB) * 100).toFixed(1)}%)`} icon={<Receipt />}>
          <Legend className="px-5" items={[['Actual (net)', 'var(--brand)'], ['Budget', 'var(--chart-ref)']]} />
          <ChartBox h={240}>
            <BarChart data={bva} margin={{ left: 0, right: 12, top: 8 }} barGap={2}>
              {gridEl}
              <XAxis dataKey="month" tick={axis} axisLine={false} tickLine={false} />
              <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={short} width={48} />
              <Tooltip content={<ChartTip fmt={moneyTip} />} cursor={{ fill: 'var(--chart-cursor)' }} />
              <Bar dataKey="budget" name="Budget" fill="var(--chart-ref)" radius={[4, 4, 0, 0]} barSize={18} />
              <Bar dataKey="actual" name="Actual" fill="var(--brand)" radius={[4, 4, 0, 0]} barSize={18} />
            </BarChart>
          </ChartBox>
          <p className="px-5 pb-4 -mt-2 text-[11.5px] text-muted">*Jul from 17 Jul (1 Shrawan). Oct below budget: Dashain closures 11–25 Oct.</p>
        </SectionCard>
      </div>

      <SectionCard title="Net revenue forecast to fiscal year-end" subtitle={`Projected FY 2083/84: ${crore(d.fyForecast)} vs budget ${crore(d.fyBudget)} · 80% confidence band`} icon={<LineIcon />} action={<Badge tone={d.fyForecast >= d.fyBudget ? 'success' : 'warning'}>{d.fyForecast >= d.fyBudget ? 'On track' : 'Below budget'}</Badge>}>
        <Legend className="px-5" items={[['Actual', 'var(--brand)'], ['Forecast', '#6d5dfc'], ['80% band', 'var(--chart-band)']]} />
        <ChartBox h={280}>
          <ComposedChart data={d.forecast} margin={{ left: 0, right: 12, top: 8 }}>
            {gridEl}
            <XAxis dataKey="month" tick={axis} axisLine={false} tickLine={false} interval="preserveStartEnd" />
            <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={short} width={48} domain={['auto', 'auto']} />
            <Tooltip content={<ChartTip fmt={moneyTip} />} />
            <Area dataKey="band" name="Band" stroke="none" fill="var(--chart-band)" fillOpacity={0.8} isAnimationActive={false} />
            <Line dataKey="actual" name="Actual" stroke="var(--brand)" strokeWidth={2} dot={false} connectNulls={false} />
            <Line dataKey="forecast" name="Forecast" stroke="#6d5dfc" strokeWidth={2} strokeDasharray="5 4" dot={false} />
            <ReferenceLine x="Nov" stroke="var(--chart-ref)" strokeDasharray="3 3" label={{ value: 'Today', fontSize: 11, fill: 'var(--chart-axis)', position: 'insideTopRight' }} />
          </ComposedChart>
        </ChartBox>
      </SectionCard>

      <div className="grid lg:grid-cols-2 gap-4">
        <SectionCard title="Cost-to-serve per consult" subtitle="Fully loaded: clinician time, platform, gateway (1.2%), overhead" icon={<Gauge />}>
          <Table head={['Channel', 'Cost', 'Avg fee', 'Contribution']}>
            {d.costToServe.map((c) => (
              <tr key={c.channel}><Td className="font-medium whitespace-nowrap">{c.channel}</Td><Td className="tabular-nums">{money(c.cost)}</Td><Td className="tabular-nums">{money(c.fee)}</Td>
                <Td><div className="flex items-center gap-2 w-32"><Progress value={((c.fee - c.cost) / c.fee) * 100} className="flex-1 h-1.5" tone="success" /><span className="text-[12px] tabular-nums text-muted">{Math.round(((c.fee - c.cost) / c.fee) * 100)}%</span></div></Td></tr>
            ))}
          </Table>
        </SectionCard>
        <SectionCard title="Refunds by reason" subtitle={`${crore(s.refunds)} · ${((s.refunds / s.gross) * 100).toFixed(2)}% of gross`} icon={<Receipt />}>
          <div className="px-5 pb-5 space-y-3">
            {d.refundReasons.map((r) => (
              <div key={r.reason}>
                <div className="flex justify-between gap-3 text-[13px]"><span>{r.reason}</span><span className="tabular-nums font-medium whitespace-nowrap">{money(r.value)} <span className="text-muted font-normal">· {r.count}</span></span></div>
                <Progress value={(r.value / s.refunds) * 100} className="mt-1 h-1.5" tone="warning" />
              </div>
            ))}
            <p className="text-[12px] text-muted pt-1">Median refund turnaround 2.4 days; 96% returned to the original gateway (eSewa, Khalti, card).</p>
          </div>
        </SectionCard>
      </div>
      {drill.el}
    </div>
  )
}

// ===========================================================================
// OPERATIONS
// ===========================================================================
const heatColor = (v: number) => (v >= 90 ? 'bg-brand text-white' : v >= 75 ? 'bg-brand-400 text-white' : v >= 60 ? 'bg-brand-200 text-brand-700' : v >= 40 ? 'bg-brand-100 text-brand-700' : 'bg-stone-100 text-stone-500')
export function OperationsTab({ f }: { f: Filters }) {
  const { data: d, loading } = useAsync(() => getOperations(f), [f.period, f.loc, f.dept, f.payer])
  const drill = useDrill(f)
  if (loading || !d) return <LoadingGrid />
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-fade-up">
        <MiniStat label="Slot fill rate" value={`${d.slotFill}%`} sub="Target 90%" tone={d.slotFill >= 90 ? 'good' : 'bad'} />
        <MiniStat label="No-show rate" value={`${d.noShow}%`} sub="Target ≤ 6%" tone={d.noShow <= 6 ? 'good' : 'bad'} />
        <MiniStat label="Late cancellations (< 2 h)" value={`${d.lateCancel}%`} sub="Slots re-offered: 62%" />
        <MiniStat label="Average wait (virtual)" value={`${d.avgWait} min`} sub="Target ≤ 5 min" tone={d.avgWait <= 5 ? 'good' : 'bad'} />
        <MiniStat label="Consultations" value={num(d.s.consults)} sub={PERIODS[f.period].range} />
        <MiniStat label="Text SLA met" value={`${d.textSla.met}%`} sub={`First reply ≤ ${d.textSla.target}`} tone={d.textSla.met >= 95 ? 'good' : 'bad'} />
        <MiniStat label="Referrals retained" value={`${(100 - d.leak.externalPct).toFixed(1)}%`} sub={`${num(d.leak.internal)} of ${num(d.leak.total)} internal`} />
        <MiniStat label="Median consult" value="14.2 min" sub="Video · in-person 17.5 min" />
      </div>

      <div className="grid lg:grid-cols-[1fr_1.5fr] gap-4">
        <SectionCard title="Utilisation by location" subtitle="Booked ÷ available slot-minutes" icon={<Building2 />} action={<ClickHint />}>
          <ChartBox h={250}>
            <BarChart data={d.byLoc} margin={{ left: 0, right: 12, top: 8 }} onClick={(e) => e?.activeLabel && drill.open('location', String(e.activeLabel))} style={{ cursor: 'pointer' }}>
              {gridEl}
              <XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} />
              <YAxis tick={axis} axisLine={false} tickLine={false} domain={[0, 100]} width={36} />
              <Tooltip content={<ChartTip fmt={(v, n) => (n === 'Consults' ? num(v) : `${v}%`)} />} cursor={{ fill: 'var(--chart-cursor)' }} />
              <ReferenceLine y={85} stroke="#f5a524" strokeDasharray="4 4" label={{ value: 'Target 85%', fontSize: 11, fill: 'var(--chart-label-warn)', position: 'insideTopLeft' }} />
              <Bar dataKey="util" name="Utilisation" radius={[5, 5, 0, 0]} barSize={40}>{d.byLoc.map((l) => <Cell key={l.id} fill={l.util >= 85 ? 'var(--brand)' : '#f5a524'} />)}</Bar>
            </BarChart>
          </ChartBox>
        </SectionCard>
        <SectionCard title="Utilisation by department" subtitle={f.loc === 'all' ? 'All locations' : d.byLoc.find((l) => l.id === f.loc)?.name} icon={<Activity />} action={<ClickHint />}>
          <ChartBox h={Math.max(200, d.deptUtil.length * 26 + 30)}>
            <BarChart data={d.deptUtil} layout="vertical" margin={{ left: 4, right: 16 }} onClick={(e) => e?.activeLabel && drill.open('util', String(e.activeLabel))} style={{ cursor: 'pointer' }}>
              <XAxis type="number" hide domain={[0, 100]} />
              <YAxis type="category" dataKey="name" tick={{ ...axis, fill: 'var(--color-muted)' }} axisLine={false} tickLine={false} width={86} />
              <Tooltip content={<ChartTip fmt={pctTip} />} cursor={{ fill: 'var(--chart-cursor)' }} />
              <Bar dataKey="util" name="Utilisation" radius={[0, 5, 5, 0]} barSize={13}>{d.deptUtil.map((x) => <Cell key={x.name} fill={x.util >= 85 ? 'var(--brand)' : x.util >= 70 ? '#94a3b8' : '#f5a524'} />)}</Bar>
            </BarChart>
          </ChartBox>
        </SectionCard>
      </div>

      <SectionCard title="Capacity heatmap" subtitle="Average slot utilisation by weekday × hour. Saturday is the public weekly holiday; Friday half-day." icon={<CalendarClock />}>
        <div className="px-5 pb-5 overflow-x-auto scroll-thin">
          <div className="min-w-[640px]">
            <div className="grid grid-cols-[44px_repeat(13,1fr)] gap-1 text-[11px] text-muted mb-1">
              <span />{d.heat[0].cells.map((c) => <span key={c.hour} className="text-center tabular-nums">{c.hour > 12 ? c.hour - 12 : c.hour}{c.hour >= 12 ? 'p' : 'a'}</span>)}
            </div>
            {d.heat.map((r) => (
              <div key={r.day} className="grid grid-cols-[44px_repeat(13,1fr)] gap-1 mb-1">
                <span className="text-[12px] text-muted self-center">{r.day}</span>
                {r.cells.map((c) => <div key={c.hour} title={`${r.day} ${c.hour}:00 — ${c.v}% utilised`} className={cn('h-8 rounded-md grid place-items-center text-[10.5px] font-medium tabular-nums', heatColor(c.v))}>{c.v}</div>)}
              </div>
            ))}
            <div className="flex items-center gap-2 mt-3 text-[11.5px] text-muted">Less<span className="size-3 rounded bg-stone-100" /><span className="size-3 rounded bg-brand-100" /><span className="size-3 rounded bg-brand-200" /><span className="size-3 rounded bg-brand-400" /><span className="size-3 rounded bg-brand" />More · Peak 10:00–13:00 Sun–Thu; Saturday OPD blocks run below 50%.</div>
          </div>
        </div>
      </SectionCard>

      <div className="grid lg:grid-cols-3 gap-4">
        <SectionCard title="Virtual waiting room" subtitle={`Average wait by hour · ${d.avgWait} min overall`} icon={<Clock />} className="lg:col-span-2">
          <ChartBox h={230}>
            <LineChart data={d.waitByHour} margin={{ left: 0, right: 12, top: 8 }}>
              {gridEl}
              <XAxis dataKey="hour" tick={axis} axisLine={false} tickLine={false} />
              <YAxis tick={axis} axisLine={false} tickLine={false} width={32} />
              <Tooltip content={<ChartTip fmt={(v) => `${v} min`} />} />
              <ReferenceLine y={5} stroke="#f5a524" strokeDasharray="4 4" />
              <Line dataKey="wait" name="Avg wait" stroke="var(--brand)" strokeWidth={2} dot={{ r: 2.5 }} />
            </LineChart>
          </ChartBox>
        </SectionCard>
        <SectionCard title="Text-consult SLA" subtitle={`First clinician reply ≤ ${d.textSla.target}`} icon={<MessageSquareText />}>
          <div className="px-5 pb-5">
            <div className="flex items-baseline gap-2"><span className="font-display text-4xl font-semibold tabular-nums">{d.textSla.met}%</span><span className="text-muted text-sm">met</span></div>
            <Progress value={d.textSla.met} className="mt-3" tone={d.textSla.met >= 95 ? 'success' : 'warning'} />
            <dl className="mt-4 space-y-2 text-[13px]">
              <div className="flex justify-between"><dt className="text-muted">Median first reply</dt><dd className="font-medium">{d.textSla.median}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Breached</dt><dd className="font-medium tabular-nums">{num(d.textSla.breached)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Breaches after 18:00</dt><dd className="font-medium">{d.textSla.afterHours}%</dd></div>
              <div className="flex justify-between"><dt className="text-muted">AI reply drafts used</dt><dd className="font-medium">64%</dd></div>
            </dl>
          </div>
        </SectionCard>
      </div>

      <ContactCentre c={d.contact} />

      <div className="grid lg:grid-cols-[1.3fr_1fr] gap-4">
        <SectionCard title="Referral leakage" subtitle={`${num(d.leak.external)} external (${d.leak.externalPct}%) · est. ${crore(d.leak.lostRevenue)} not retained · ${crore(d.leak.retainedRevenue)} retained`} icon={<Send />} action={<ClickHint />}>
          <ChartBox h={240}>
            <BarChart data={d.leak.bySpecialty} layout="vertical" margin={{ left: 4, right: 16 }} onClick={(e) => e?.activeLabel && drill.open('leak', String(e.activeLabel))} style={{ cursor: 'pointer' }}>
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="name" tick={{ ...axis, fill: 'var(--color-muted)' }} axisLine={false} tickLine={false} width={128} />
              <Tooltip content={<ChartTip fmt={(v, n) => (n === 'Est. value' ? money(v) : num(v))} />} cursor={{ fill: 'var(--chart-cursor)' }} />
              <Bar dataKey="external" name="External referrals" fill="#f5a524" radius={[0, 5, 5, 0]} barSize={14} />
            </BarChart>
          </ChartBox>
        </SectionCard>
        <div className="space-y-4 min-w-0">
          <SectionCard title="No-shows & duration" subtitle="By channel" icon={<Gauge />}>
            <Table head={['Channel', 'No-show', 'Median', 'p90']}>
              {d.duration.map((x, i) => <tr key={x.ch}><Td className="font-medium whitespace-nowrap">{x.ch}</Td><Td className="tabular-nums">{i < 2 ? `${d.noShowByChannel[i].v}%` : '—'}</Td><Td className="tabular-nums">{x.median} min</Td><Td className="tabular-nums text-muted">{x.p90} min</Td></tr>)}
            </Table>
          </SectionCard>
          <SectionCard title="Inpatient capacity" subtitle="Midnight census · today" icon={<BedDouble />}>
            <div className="px-5 pb-5 space-y-3">
              {d.beds.map((b) => (
                <div key={b.name}>
                  <div className="flex justify-between text-[13px]"><span className="font-medium">{b.name}</span><span className="tabular-nums text-muted">{b.occupied}/{b.beds} · ALOS {b.alos} d</span></div>
                  <Progress value={(b.occupied / b.beds) * 100} className="mt-1 h-1.5" tone={b.occupied / b.beds > 0.85 ? 'warning' : 'brand'} />
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>
      {drill.el}
    </div>
  )
}

// ===========================================================================
// CLINICAL QUALITY & SAFETY
// ===========================================================================
export function ClinicalTab({ f }: { f: Filters }) {
  const { data: d, loading } = useAsync(() => getClinical(f), [f.period, f.loc, f.dept, f.payer])
  if (loading || !d) return <LoadingGrid />
  const r = d.rpm
  const incTotal = d.incidents.reduce((a, x) => a + x.nearMiss + x.noHarm + x.low + x.moderate, 0)
  const ai = d.aiSafety
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-fade-up">
        <MiniStat label="RPM enrolled" value={num(r.enrolled)} sub={`${num(r.patientDays)} patient-days`} />
        <MiniStat label="Reading adherence" value={`${r.adherence}%`} sub="≥ 16 reading days / 30" tone="good" />
        <MiniStat label="Alerts / 100 patient-days" value={r.alertsPer100} sub={`${num(r.alerts)} alerts · ${r.escalations} escalated`} />
        <MiniStat label="Time to acknowledge" value={`${r.ttaMedian} min`} sub={`Critical: ${r.ttaCritical} min median`} tone="good" />
      </div>

      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-4">
        <SectionCard title="30-day readmissions — RPM cohort vs baseline" subtitle="All-cause, patients enrolled ≥ 30 days; baseline = matched pre-RPM cohort 2024" icon={<HeartPulse />} action={<Badge tone="success">−{(r.baseline - r.readmit).toFixed(1)} pts</Badge>}>
          <Legend className="px-5" items={[['RPM cohort', 'var(--brand)'], ['Baseline 14.9%', '#94a3b8']]} />
          <ChartBox h={240}>
            <LineChart data={d.readmitTrend} margin={{ left: 0, right: 12, top: 8 }}>
              {gridEl}
              <XAxis dataKey="month" tick={axis} axisLine={false} tickLine={false} />
              <YAxis tick={axis} axisLine={false} tickLine={false} width={32} domain={[0, 18]} />
              <Tooltip content={<ChartTip fmt={pctTip} />} />
              <Line dataKey="baseline" name="Baseline" stroke="#94a3b8" strokeDasharray="5 4" strokeWidth={1.5} dot={false} />
              <Line dataKey="cohort" name="RPM cohort" stroke="var(--brand)" strokeWidth={2} dot={{ r: 2.5 }} />
            </LineChart>
          </ChartBox>
        </SectionCard>
        <SectionCard title="RPM programmes" subtitle="Enrolment, adherence, readmissions" icon={<Activity />}>
          <Table head={['Programme', 'Enrolled', 'Adherence', 'Readmit', 'Baseline']}>
            {d.programmes.map((p) => <tr key={p.name}><Td className="font-medium whitespace-nowrap">{p.name}</Td><Td className="tabular-nums">{num(p.enrolled)}</Td><Td className="tabular-nums">{p.adherence}%</Td><Td className="tabular-nums font-medium text-emerald-700">{p.readmit}%</Td><Td className="tabular-nums text-muted">{p.baseline}%</Td></tr>)}
          </Table>
        </SectionCard>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <SectionCard title="Care-gap closure" subtitle="Patients due vs closed, rolling 12 months" icon={<ClipboardCheck />}>
          <div className="px-5 pb-5 space-y-3.5">
            {d.careGaps.map((g) => { const p = (g.closed / Math.max(1, g.eligible)) * 100; return (
              <div key={g.gap}>
                <div className="flex justify-between gap-3 text-[13px]"><span>{g.gap}</span><span className="tabular-nums whitespace-nowrap"><b className="font-semibold">{p.toFixed(0)}%</b> <span className="text-muted">· {num(g.closed)}/{num(g.eligible)}</span></span></div>
                <Progress value={p} className="mt-1 h-1.5" tone={p >= 80 ? 'success' : p >= 65 ? 'brand' : 'warning'} />
              </div>
            ) })}
          </div>
        </SectionCard>
        <SectionCard title="Clinical incidents" subtitle={`${incTotal} reported · 0 severe · RCA closed 81%`} icon={<AlertTriangle />}>
          <Legend className="px-5" items={[['Near miss', '#94a3b8'], ['No harm', 'var(--brand)'], ['Low harm', '#f5a524'], ['Moderate', '#e5484d']]} />
          <ChartBox h={240}>
            <BarChart data={d.incidents} layout="vertical" margin={{ left: 4, right: 16, top: 6 }}>
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="cat" tick={{ ...axis, fill: 'var(--color-muted)' }} axisLine={false} tickLine={false} width={130} />
              <Tooltip content={<ChartTip />} cursor={{ fill: 'var(--chart-cursor)' }} />
              <Bar dataKey="nearMiss" name="Near miss" stackId="i" fill="#94a3b8" barSize={13} />
              <Bar dataKey="noHarm" name="No harm" stackId="i" fill="var(--brand)" />
              <Bar dataKey="low" name="Low harm" stackId="i" fill="#f5a524" />
              <Bar dataKey="moderate" name="Moderate" stackId="i" fill="#e5484d" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ChartBox>
        </SectionCard>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="p-5 ai-border animate-fade-up min-w-0">
          <div className="flex items-center justify-between gap-2"><AIBadge>AI safety</AIBadge><Badge tone="success" dot>{ai.reviewed}% human-reviewed</Badge></div>
          <div className="mt-4 flex items-baseline gap-2"><span className="font-display text-4xl font-semibold tabular-nums">{num(ai.outputs)}</span><span className="text-muted text-sm">AI outputs</span></div>
          <div className="mt-4 flex h-2.5 rounded-full overflow-hidden"><div className="bg-emerald-500" style={{ width: `${ai.accepted}%` }} /><div className="bg-amber-400" style={{ width: `${ai.modified}%` }} /><div className="bg-rose-500" style={{ width: `${ai.rejected}%` }} /></div>
          <div className="mt-2 grid grid-cols-3 text-[12px]"><span><b className="tabular-nums">{ai.accepted}%</b> <span className="text-muted">accepted</span></span><span><b className="tabular-nums">{ai.modified}%</b> <span className="text-muted">modified</span></span><span><b className="tabular-nums">{ai.rejected}%</b> <span className="text-muted">rejected</span></span></div>
          <dl className="mt-4 space-y-2 text-[13px] border-t border-line pt-3">
            <div className="flex justify-between"><dt className="text-muted">Symptom-checker sessions</dt><dd className="tabular-nums font-medium">{num(ai.triageSessions)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Under-triage cases reviewed</dt><dd className="tabular-nums font-medium">{ai.underTriageReviewed}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Confirmed under-triage</dt><dd className="tabular-nums font-medium">{ai.underTriageConfirmed} · harm {ai.harm}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Over-triage rate</dt><dd className="tabular-nums font-medium">{ai.overTriage}%</dd></div>
          </dl>
          <p className="mt-3 text-[11.5px] text-muted flex gap-1.5"><Sparkles className="size-3.5 text-ai shrink-0 mt-0.5" />No AI output reaches a patient without clinician accept / modify / reject.</p>
        </Card>
        <SectionCard title="Documentation completeness" subtitle="All consult notes" icon={<ShieldCheck />}>
          <div className="px-5 pb-5 space-y-3">
            {([['Signed within 24 h', d.documentation.signed24h], ['Signed within 72 h', d.documentation.signed72h], ['Required fields complete', d.documentation.complete], ['Coded at sign-off', d.documentation.coded]] as const).map(([l, v]) => (
              <div key={l}><div className="flex justify-between text-[13px]"><span>{l}</span><span className="tabular-nums font-medium">{v}%</span></div><Progress value={v} className="mt-1 h-1.5" tone={v >= 97 ? 'success' : 'brand'} /></div>
            ))}
            <p className="text-[12px] text-muted">Late addenda {d.documentation.addenda}% of notes · audited weekly by HIM.</p>
          </div>
        </SectionCard>
        <SectionCard title="Prescription safety" subtitle="Interventions at e-prescribing" icon={<Pill />}>
          <Table head={['Alert', 'Fired', 'Acted on']}>
            {d.rxSafety.map((x) => <tr key={x.type}><Td className="text-[13px]">{x.type}</Td><Td className="tabular-nums">{num(x.count)}</Td><Td className="tabular-nums">{x.count ? Math.round((x.accepted / x.count) * 100) : 0}%</Td></tr>)}
          </Table>
        </SectionCard>
      </div>
    </div>
  )
}

// ===========================================================================
// CONTACT CENTRE (operated by the platform)
// ===========================================================================
export function ContactCentre({ c }: { c: ReturnType<typeof contactCentre> }) {
  return (
    <SectionCard title={`Contact centre (operated by ${c.operator})`} subtitle={`Shared ${c.hours} centre answering this hospital's calls and WhatsApp · ${c.languages}`} icon={<PhoneCall />}
      action={<Badge tone={c.slaPct >= 80 ? 'success' : 'warning'} dot>SLA {c.slaPct >= 80 ? 'met' : 'missed'}</Badge>}>
      <div className="px-5 pb-5 grid grid-cols-2 lg:grid-cols-5 gap-3">
        <MiniStat label="Calls & chats received" value={num(c.calls)} sub={`${num(c.whatsapp)} via WhatsApp`} />
        <MiniStat label="Answered within SLA" value={`${c.slaPct}%`} sub={`Target ${c.slaTarget}`} tone={c.slaPct >= 80 ? 'good' : 'bad'} />
        <MiniStat label="Abandoned" value={num(c.abandoned)} sub={`${((c.abandoned / Math.max(1, c.calls)) * 100).toFixed(1)}% · avg answer ${c.asa} s`} />
        <MiniStat label="Bookings made" value={num(c.bookings)} sub={`${c.conversion}% of answered contacts`} />
        <MiniStat label="Revenue attributed" value={crore(c.revenue)} sub="Booked consults, gross" tone="good" />
      </div>
    </SectionCard>
  )
}
