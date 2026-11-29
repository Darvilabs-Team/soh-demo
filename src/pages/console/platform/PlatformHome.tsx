import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  Activity, ArrowRight, BellRing, CheckCircle2, Cpu, FileSignature, Gauge, GitBranch, Globe2, HardDrive, KeyRound, Lock, Plug, Radio, Rocket, ServerCog, ShieldAlert, Sparkles, XCircle,
} from '../../../components/icons'
import { AIBadge, Badge, Button, Card, CardHeader, PageHeader, Progress, Segmented, Skeleton, Table, Td } from '../../../components/ui'
import { OPERATOR, VENDOR, useAsync, useToast } from '../../../lib/hooks'
import { ago, cn, fmtDate } from '../../../lib/utils'
import * as P from '../../../lib/mock/platform'
import { AXIS, C2, Dot, GRID, HealthPill, NoPhiNote, TenantCell, chartTip } from './kit'

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }
const KIND_ICON: Record<P.FleetAlert['kind'], React.ReactNode> = {
  integration: <Plug />, cert: <KeyRound />, secret: <Lock />, capacity: <Cpu />, contract: <FileSignature />, compliance: <ShieldAlert />, incident: <Activity />,
}
const ALERT_DONE: Record<string, string> = {
  al2: 'CAA fix instructions sent to Deccan W&C IT via the SOH CSM — re-check scheduled every 6 h',
  al3: 'Rotation runbook RB-ABDM-03 started — new secret staged in Secrets Manager, cut-over Thu 02:00 IST',
  al4: 'SOH CSM asked to forward new Entra ID metadata to Meridian Head of IT — email-OTP fallback armed',
  al5: 'Capacity change CHG-31102 raised: +2 g5.2xlarge ap-south-1, +1 me-central-1',
  al6: 'Legal pinged on the SSL Wireless DPA — go-live gate stays closed until signed',
  al7: `Capacity plan shared with ${OPERATOR.name} (EPA §6.2 review booked)`,
}

export default function PlatformHome() {
  const nav = useNavigate()
  const toast = useToast()
  const fleet = useAsync(() => P.fleet())
  const tenants = useAsync(() => P.tenants())
  const alerts = useAsync(() => P.alerts())
  const [busy, setBusy] = useState<string | null>(null)
  const [sort, setSort] = useState<'health' | 'p95' | 'patients'>('health')
  const f = fleet.data

  const rows = useMemo(() => {
    const list = [...(tenants.data ?? [])]
    if (sort === 'health') list.sort((a, b) => a.health - b.health)
    if (sort === 'p95') list.sort((a, b) => b.p95 - a.p95)
    if (sort === 'patients') list.sort((a, b) => b.activePatients - a.activePatients)
    return list
  }, [tenants.data, sort])

  const act = async (a: P.FleetAlert) => {
    if (a.kind === 'integration') { nav('/app/platform/ops'); return }
    setBusy(a.id)
    await P.resolveAlert(a.id)
    alerts.setData((x) => x?.filter((y) => y.id !== a.id))
    setBusy(null)
    toast.success(ALERT_DONE[a.id] ?? 'Done')
  }
  const ag = f?.agreement

  return (
    <>
      <PageHeader
        eyebrow={`${VENDOR.name} · Platform operations · ${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`}
        title={`${greeting()}, Priya`}
        subtitle={f ? `We host ${f.counts.total} hospitals for ${OPERATOR.name} in ${f.countries} countries across 2 AWS regions. ${alerts.data?.filter((a) => a.severity === 'critical').length ?? 0} items need engineering before ${new Date().getHours() < 14 ? 'the 14:00 ops review' : 'tomorrow’s 09:30 ops stand-up'}.` : 'Loading fleet overview…'}
        actions={<>
          <Button variant="secondary" icon={<Rocket className="size-4" />} onClick={() => nav('/app/platform/releases')}>Release train</Button>
          <Button icon={<Radio className="size-4" />} onClick={() => nav('/app/platform/ops')}>Status & incidents</Button>
        </>}
      />

      {/* Reliability hero */}
      {!f || !ag ? <Skeleton className="h-[232px] rounded-3xl mb-6" /> : (
        <div className="relative overflow-hidden rounded-3xl bg-panel text-white p-6 md:p-7 mb-6 grain animate-fade-up">
          <div className="relative grid lg:grid-cols-[1.25fr_1fr] gap-6">
            <div className="min-w-0">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-white/50">Platform availability · 30 days</div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-display text-5xl font-semibold tabular-nums">{f.uptime30.toFixed(3)}%</span>
                <span className="text-white/60 text-sm tabular-nums">90 d {f.uptime90.toFixed(3)}% · SLO {f.sloTarget}%</span>
              </div>
              <div className="mt-2 text-[13px] text-white/60 tabular-nums">{f.downtime30Min} min user-facing downtime · error budget {Math.round((1 - f.downtime30Min / 21.6) * 100)}% left · MTTR {f.mttrMin} min · {f.deploys30} deploys, {f.changeFailRate}% change-fail rate</div>
              <div className="h-24 mt-3 -mx-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={f.uptimeDaily} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                    <XAxis dataKey="d" tick={{ fontSize: 11, fill: 'rgba(255,255,255,.45)' }} axisLine={false} tickLine={false} interval={6} />
                    <YAxis hide domain={[98.8, 100]} />
                    <Tooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} content={chartTip((v) => `${v.toFixed(2)}%`)} />
                    <Bar dataKey="v" name="Availability" fill="var(--brand)" radius={[3, 3, 0, 0]} barSize={7} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 content-start">
              <HeroTile label="Hospitals hosted" value={<>{f.counts.live}<span className="text-white/60 text-base"> live</span></>} sub={<><span className="text-sky-300">{f.counts.pilot} pilot</span> · <span className="text-amber-300">{f.counts.onboarding} onboarding</span> · <span className="text-rose-300">{f.counts.suspended} suspended</span></>} />
              <HeroTile label="API p95 · error rate" value={<>{f.p95}<span className="text-white/60 text-base"> ms</span></>} sub={<>{f.errorRate}% 5xx · target &lt; {f.p95Target} ms</>} />
              <HeroTile label={`${OPERATOR.short} agreement · tenants`} value={<>{ag.hosted}<span className="text-white/60 text-base"> / {ag.tenantCap}</span></>} sub={<>{ag.ref} · renews {fmtDate(ag.renewal, { month: 'short', year: 'numeric' })}</>} />
              <HeroTile label="Licensed seats vs cap" value={<>{P.num(f.seats.purchased)}<span className="text-white/60 text-base"> / {P.num(ag.seatCap)}</span></>} sub={<>{P.num(f.seats.used)} in use · SLA {ag.sla.split(',')[0]}</>} />
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {!f ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[124px] rounded-2xl" />) : <>
          <MiniCard icon={<Activity />} tone="warning" label="Open incidents" value={f.openIncidents} hint="1 Sev3 · 1 Sev4 · no Sev1/2" onClick={() => nav('/app/platform/ops')} />
          <MiniCard icon={<Sparkles />} tone="ai" label="AI notes drafted (30 d)" value={P.num(f.ai.notes)} hint={`${Math.round(f.ai.acceptance * 100)}% accepted or modified by clinicians`} onClick={() => nav('/app/platform/ai')} />
          <MiniCard icon={<Cpu />} tone="ai" label="Inference cost (30 d)" value={P.usd(Math.round(f.ai.cost))} hint={`${P.compact(f.ai.tokens)} tokens · ${P.num(f.ai.gpuHours)} GPU h`} onClick={() => nav('/app/platform/ai')} />
          <MiniCard icon={<HardDrive />} tone="brand" label="Cloud cost (30 d)" value={P.usd(f.infraCost)} hint={`$${(f.infraCost / f.seats.used).toFixed(2)} per active seat`} onClick={() => nav('/app/platform/ops')} />
        </>}
      </div>

      <div className="grid xl:grid-cols-[1.5fr_1fr] gap-6 mb-6">
        <Card className="animate-fade-up">
          <CardHeader icon={<BellRing />} title="Needs engineering" subtitle="Integrations, certificates, secrets, capacity and contract signals across the fleet" action={alerts.data && <Badge tone={alerts.data.some((a) => a.severity === 'critical') ? 'danger' : 'neutral'}>{alerts.data.length} open</Badge>} />
          <div className="px-5 pb-5 space-y-2.5">
            {!alerts.data ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />) : alerts.data.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-emerald-700 bg-emerald-50 rounded-xl p-4"><CheckCircle2 className="size-4" /> All clear — nothing needs action right now.</div>
            ) : alerts.data.map((a) => {
              const t = a.tenantId ? P.tenantsSync().find((x) => x.id === a.tenantId) : undefined
              return (
                <div key={a.id} className="flex flex-col sm:flex-row sm:items-start gap-3 p-3.5 rounded-xl border border-line">
                  <span className={cn('size-9 shrink-0 rounded-lg grid place-items-center [&>svg]:size-4', a.severity === 'critical' ? 'bg-rose-50 text-rose-600' : a.severity === 'warning' ? 'bg-amber-50 text-amber-700' : 'bg-sky-50 text-sky-700')}>{KIND_ICON[a.kind]}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-sm font-semibold">{a.title}</span>
                      {t ? <button onClick={() => nav(`/app/tenants?t=${t.id}`)} className="text-[12px] text-brand font-medium hover:underline cursor-pointer">{t.short}</button> : <span className="text-[12px] text-muted">Platform-wide</span>}
                      {a.due && <span className="text-[11.5px] text-muted">· due {fmtDate(a.due, { day: 'numeric', month: 'short' })}</span>}
                    </div>
                    <p className="text-[12.5px] text-muted mt-1 leading-relaxed">{a.detail}</p>
                  </div>
                  <Button size="sm" variant={a.severity === 'critical' ? 'primary' : 'secondary'} loading={busy === a.id} onClick={() => act(a)} className="self-start">{a.action}</Button>
                </div>
              )
            })}
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="animate-fade-up">
            <CardHeader icon={<Globe2 />} title="Regions & data residency" subtitle="Where each hospital's data lives" />
            <div className="px-5 pb-5 space-y-3">
              {!f ? <Skeleton className="h-40" /> : f.regions.map((r) => (
                <div key={r.id} className="rounded-xl border border-line p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 text-sm font-semibold"><span className="font-mono text-[12.5px]">{r.id}</span> · {r.name}</div>
                    <Badge tone={r.status === 'operational' ? 'success' : 'warning'} dot>{r.status === 'operational' ? 'Operational' : 'Degraded'}</Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                    {[[r.tenants, 'hospitals'], [r.dedicated, 'dedicated DB'], [`${r.p95} ms`, 'p95']].map(([v, l]) => (
                      <div key={l as string} className="rounded-lg bg-stone-50 py-2"><div className="text-[15px] font-semibold tabular-nums">{v}</div><div className="text-[11px] text-muted">{l}</div></div>
                    ))}
                  </div>
                  <p className="text-[12px] text-muted mt-2.5 leading-relaxed">{r.residency}. DR: {r.dr}.</p>
                </div>
              ))}
            </div>
          </Card>
          <Card className="animate-fade-up">
            <CardHeader icon={<GitBranch />} title="Recent deploys" action={<Button size="sm" variant="ghost" onClick={() => nav('/app/platform/releases')}>All <ArrowRight className="size-3.5" /></Button>} />
            <ul className="px-5 pb-5 space-y-2.5">
              {!f ? <Skeleton className="h-32" /> : f.deploys.map((d) => (
                <li key={d.what} className="flex items-start gap-2.5 text-[13px]">
                  {d.ok ? <CheckCircle2 className="size-4 text-emerald-600 mt-0.5 shrink-0" /> : <XCircle className="size-4 text-rose-500 mt-0.5 shrink-0" />}
                  <div className="min-w-0 flex-1"><div className="font-medium">{d.what}</div><div className="text-[11.5px] text-muted">{d.who} · {ago(d.at)}</div></div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <Card className="mb-6 animate-fade-up">
        <CardHeader icon={<Gauge />} title="Hospital tenant health" subtitle="Technical health: uptime, latency, integration errors, support load and AI acceptance"
          action={<Segmented value={sort} onChange={setSort} options={[{ id: 'health', label: 'At risk' }, { id: 'p95', label: 'Slowest' }, { id: 'patients', label: 'Largest' }]} />} />
        {f && (
          <div className="px-5 pb-4 flex flex-wrap gap-2">
            {f.healthBands.map((b) => <span key={b.band} className="inline-flex items-center gap-2 h-8 px-3 rounded-lg bg-stone-50 border border-line text-[12.5px]"><Dot tone={b.tone} />{b.band}<b className="tabular-nums">{b.n}</b></span>)}
          </div>
        )}
        {!tenants.data ? <div className="p-5 space-y-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div> : (
          <Table head={['Hospital', 'Status', 'Health', 'Region · DB', 'Version', 'p95', 'Uptime 30 d', 'Last incident', 'Active patients', '']}>
            {rows.map((t) => (
              <tr key={t.id} className="hover:bg-stone-50/70 cursor-pointer" onClick={() => nav(`/app/tenants?t=${t.id}`)}>
                <Td className="min-w-[210px]"><TenantCell id={t.id} sub={`${t.city}, ${t.country} · ${t.kind}`} /></Td>
                <Td><Badge tone={t.status === 'live' ? 'success' : t.status === 'pilot' ? 'info' : t.status === 'onboarding' ? 'warning' : 'danger'} dot>{t.status === 'onboarding' ? `Onboarding ${t.onboardingPct}%` : t.status === 'live' ? 'Live' : t.status === 'pilot' ? 'Pilot' : 'Suspended'}</Badge></Td>
                <Td><HealthPill v={t.health} /></Td>
                <Td className="whitespace-nowrap"><span className="font-mono text-[12px]">{t.region}</span><div className="text-[11px] text-muted">{t.db === 'dedicated' ? 'Dedicated · BYOK' : 'Shared · KMS'}</div></Td>
                <Td className="whitespace-nowrap font-mono text-[12px]">{t.version}{t.pinned && <Lock className="inline size-3 ml-1 text-amber-600" />}</Td>
                <Td className={cn('tabular-nums whitespace-nowrap', t.p95 > 300 && 'text-amber-700 font-semibold')}>{t.p95 ? `${t.p95} ms` : '—'}</Td>
                <Td className="tabular-nums">{t.status === 'live' ? `${t.uptime30.toFixed(2)}%` : '—'}</Td>
                <Td className="text-[12.5px] min-w-[170px]">{t.lastIncident ? <><span className="font-mono text-[12px]">{t.lastIncident.id}</span> <span className="text-muted">· {fmtDate(t.lastIncident.at, { day: 'numeric', month: 'short' })}</span></> : <span className="text-muted">None in 90 d</span>}</Td>
                <Td className="tabular-nums">{t.activePatients ? P.num(t.activePatients) : '—'}</Td>
                <Td><ArrowRight className="size-4 text-stone-400" /></Td>
              </tr>
            ))}
          </Table>
        )}
        <div className="px-5 py-3 border-t border-line"><NoPhiNote>Counts only. {VENDOR.short} staff see no patient data without a hospital-approved, time-limited support grant.</NoPhiNote></div>
      </Card>

      <div className="grid xl:grid-cols-2 gap-6">
        <Card className="animate-fade-up">
          <CardHeader icon={<ServerCog />} title="API latency, 30 days" subtitle="Spikes: INC-2603 (auth, 21 d ago) and INC-2611 (TURN, 9 d ago)"
            action={<Button size="sm" variant="ghost" onClick={() => nav('/app/platform/ops')}>SLOs <ArrowRight className="size-3.5" /></Button>} />
          <div className="px-3 pb-4">
            {!f ? <Skeleton className="h-56 mx-2" /> : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={f.p95Daily} margin={{ top: 4, right: 8, left: -14, bottom: 0 }}>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="d" {...AXIS} interval={6} />
                    <YAxis {...AXIS} unit="ms" width={58} />
                    <Tooltip content={chartTip((v) => `${v} ms`)} />
                    <ReferenceLine y={400} stroke="#f5a524" strokeDasharray="4 4" />
                    <Line type="monotone" dataKey="p95" name="p95" stroke="var(--brand)" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="p50" name="p50" stroke={C2} strokeWidth={1.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </Card>

        <Card className="animate-fade-up">
          <CardHeader icon={<Sparkles />} title={<span className="flex items-center gap-2">AI inference <AIBadge>Fleet</AIBadge></span>} subtitle="Notes drafted per day — every note signed off by a clinician"
            action={<Button size="sm" variant="ghost" onClick={() => nav('/app/platform/ai')}>Governance <ArrowRight className="size-3.5" /></Button>} />
          <div className="px-5 pb-5">
            {!f ? <Skeleton className="h-56" /> : <>
              <div className="grid grid-cols-3 gap-3 mb-3">
                {[[P.num(f.ai.notes), 'notes, 30 d'], [P.usd(Math.round(f.ai.cost)), 'inference cost'], [`$${(f.ai.cost / f.ai.notes).toFixed(3)}`, 'per note']].map(([v, l]) => (
                  <div key={l} className="rounded-xl bg-ai-50 p-2.5 text-center"><div className="font-semibold text-ai tabular-nums">{v}</div><div className="text-[11px] text-muted">{l}</div></div>
                ))}
              </div>
              <div className="h-36 -mx-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={f.aiDaily} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                    <defs><linearGradient id="aig" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C2} stopOpacity={0.3} /><stop offset="100%" stopColor={C2} stopOpacity={0} /></linearGradient></defs>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="d" {...AXIS} interval={6} />
                    <YAxis {...AXIS} />
                    <Tooltip content={chartTip()} />
                    <Area type="monotone" dataKey="notes" name="Notes drafted" stroke={C2} strokeWidth={2} fill="url(#aig)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              {ag && <div className="mt-3"><div className="flex justify-between text-[12px] text-muted"><span>Monthly AI note allowance in the {OPERATOR.short} agreement</span><span className="tabular-nums">{P.num(f.ai.notes)} / {P.num(ag.aiNoteCapMonthly)}</span></div><Progress value={(f.ai.notes / ag.aiNoteCapMonthly) * 100} tone="ai" className="mt-1.5 h-1.5" /></div>}
            </>}
          </div>
        </Card>
      </div>
    </>
  )
}

function HeroTile({ label, value, sub }: { label: string; value: React.ReactNode; sub: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white/[0.07] ring-1 ring-white/10 p-3.5 min-w-0">
      <div className="text-[11.5px] text-white/50">{label}</div>
      <div className="text-2xl font-semibold tabular-nums mt-0.5">{value}</div>
      <div className="text-[11.5px] text-white/55 mt-0.5 leading-snug">{sub}</div>
    </div>
  )
}
function MiniCard({ icon, label, value, hint, tone, onClick }: { icon: React.ReactNode; label: string; value: React.ReactNode; hint: string; tone: 'brand' | 'ai' | 'warning'; onClick: () => void }) {
  const toneCls = { brand: 'bg-brand-50 text-brand', ai: 'bg-ai-50 text-ai', warning: 'bg-amber-50 text-amber-600' }[tone]
  return (
    <button onClick={onClick} className="text-left bg-surface rounded-2xl border border-line shadow-card p-5 hover:border-stone-300 transition cursor-pointer min-w-0">
      <div className="flex items-start justify-between gap-2"><span className="text-[13px] font-medium text-muted">{label}</span><span className={cn('size-8 shrink-0 rounded-lg grid place-items-center [&>svg]:size-4', toneCls)}>{icon}</span></div>
      <div className="mt-2 text-[26px] font-semibold tracking-tight tabular-nums">{value}</div>
      <div className="mt-1 text-[12.5px] text-muted truncate">{hint}</div>
    </button>
  )
}
