import { useMemo, useState, type ReactNode } from 'react'
import { Area, Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  ArrowRight, BadgePercent, Bell, Check, Crown, FlaskConical, HeartPulse, Minus, Pencil, Pill, Plus, Repeat, Search, Sparkles, TrendingDown, Trash2, Users, Video, Wallet,
} from 'lucide-react'
import {
  Avatar, Badge, Button, Card, CardHeader, Drawer, EmptyState, Field, Input, PageHeader, PhaseBadge, Progress, Segmented, Select, Skeleton, SkeletonRows, Stat,
  StatusBadge, Table, Td, Toggle,
} from '../../components/ui'
import { api } from '../../lib/api'
import { useAction, useAsync, useToast } from '../../lib/hooks'
import { cn, deepTone, fmtDate, fmtDay, inkOn, money } from '../../lib/utils'
import type { PLANS } from '../../lib/data'
import { defaultBenefits, memberships, type Member, type PlanBenefits } from '../../lib/mock/commerce'

type Plan = (typeof PLANS)[number]

type TipProps = { active?: boolean; payload?: { name?: string | number; value?: number | string; color?: string }[]; label?: string | number }
function ChartTip({ active, payload, label }: TipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl bg-surface border border-line shadow-pop px-3.5 py-2.5 text-[12.5px] min-w-[160px]">
      <div className="font-semibold text-ink mb-1.5">{label}</div>
      {payload.map((p) => (
        <div key={String(p.name)} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-muted"><span className="size-2 rounded-full" style={{ background: p.color }} />{p.name}</span>
          <span className="tabular-nums font-medium text-ink">{Number(p.value).toLocaleString('en-IN')}</span>
        </div>
      ))}
    </div>
  )
}
const axis = { fontSize: 12, fill: 'var(--chart-axis)' }
const periodLabel = (p: string) => (p === 'month' ? '/ month' : p === 'year' ? '/ year' : p === 'quarter' ? '/ quarter' : 'per programme')
const COLORS = ['#0e7c86', '#e5484d', '#f5a524', '#6d5dfc', '#d6409f', '#0b5cad', '#15803d', 'var(--chart-series-dim)']

function benefitPerks(b: PlanBenefits): string[] {
  const out: string[] = []
  if (b.videoCredits) out.push(`${b.videoCredits} video consult${b.videoCredits > 1 ? 's' : ''} / cycle`)
  if (b.textUnlimited) out.push('Unlimited text consults')
  if (b.rpm) out.push('Remote monitoring included')
  if (b.pharmacyPct) out.push(`${b.pharmacyPct}% off pharmacy`)
  if (b.labPct) out.push(`${b.labPct}% off lab tests`)
  if (b.homeCollection) out.push('Free home sample collection')
  if (b.concierge) out.push('24×7 concierge access')
  return out
}

// ---------------------------------------------------------------------------
export default function Memberships() {
  const plans = useAsync(() => api.plans(), [])
  const stats = useAsync(() => memberships.analytics(), [])
  const [editing, setEditing] = useState<Plan | 'new' | null>(null)
  const [, force] = useState(0)

  return (
    <div>
      <PageHeader
        eyebrow={<span className="inline-flex items-center gap-2">Commerce <PhaseBadge /></span>}
        title="Membership plans"
        subtitle="Subscription care plans with consult credits, monitoring and discounts that apply automatically at every point of service."
        actions={<Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Create plan</Button>}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-up">
        {stats.loading || !stats.data ? Array.from({ length: 4 }).map((_, i) => <Card key={i} className="p-5"><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-28 mt-4" /><Skeleton className="h-3 w-16 mt-3" /></Card>) : (
          <>
            <Stat label="Monthly recurring revenue" value={`Rs. ${(stats.data.mrr / 100000).toFixed(1)} L`} icon={<Wallet />} delta={{ value: stats.data.mrrDelta, up: true }} hint="vs last month" />
            <Stat label="Active members" value={(plans.data ?? []).reduce((s, p) => s + p.members, 0).toLocaleString('en-IN')} icon={<Users />} tone="ai" hint={`ARPM ${money(stats.data.arpm)}`} />
            <Stat label="Monthly churn" value={`${stats.data.churn}%`} icon={<TrendingDown />} tone="success" delta={{ value: '0.4 pts', up: false, good: true }} hint="industry 3.5%" />
            <Stat label="Renewal rate" value={`${stats.data.renewal}%`} icon={<Repeat />} tone="warning" delta={{ value: '1.8 pts', up: true }} hint="last 90 days" />
          </>
        )}
      </div>

      <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-4 mt-6 animate-fade-up">
        {plans.loading ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-80 rounded-2xl" />) : plans.data?.map((p) => <PlanCard key={p.id} p={p} onEdit={() => setEditing(p)} />)}
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mt-6 animate-fade-up">
        <Card className="lg:col-span-2">
          <CardHeader title="Members over time" subtitle="Active members with monthly joins and cancellations" icon={<Users />} />
          <div className="flex flex-wrap gap-4 px-5 text-[12.5px] text-muted">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-brand" />Active members</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: '#6d5dfc' }} />New</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: '#94a3b8' }} />Churned</span>
          </div>
          <div className="h-[280px] px-2 pb-3 pt-2">
            {stats.loading ? <Skeleton className="h-full mx-3 rounded-xl" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={stats.data?.growth} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs><linearGradient id="mem" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--brand)" stopOpacity={0.28} /><stop offset="100%" stopColor="var(--brand)" stopOpacity={0.02} /></linearGradient></defs>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
                  <XAxis dataKey="month" tick={axis} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="l" tick={axis} axisLine={false} tickLine={false} width={44} />
                  <YAxis yAxisId="r" orientation="right" tick={axis} axisLine={false} tickLine={false} width={36} />
                  <Tooltip content={<ChartTip />} cursor={{ fill: 'rgba(11,29,38,0.03)' }} />
                  <Bar yAxisId="r" dataKey="newMembers" name="New" fill="#6d5dfc" radius={[4, 4, 0, 0]} barSize={10} />
                  <Bar yAxisId="r" dataKey="churned" name="Churned" fill="#94a3b8" radius={[4, 4, 0, 0]} barSize={10} />
                  <Area yAxisId="l" type="monotone" dataKey="members" name="Active members" stroke="var(--brand)" strokeWidth={2} fill="url(#mem)" />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="Benefit utilisation" subtitle="Share of members using each benefit this cycle" icon={<Sparkles />} />
          <div className="px-5 pb-5 space-y-3.5">
            {stats.loading ? <SkeletonRows rows={4} /> : stats.data?.utilisation.map((u) => (
              <div key={u.label}>
                <div className="flex justify-between text-[13px] mb-1.5"><span className="font-medium">{u.label}</span><span className="tabular-nums text-muted">{u.pct}%</span></div>
                <Progress value={u.pct} tone={u.pct >= 70 ? 'brand' : u.pct >= 50 ? 'ai' : 'warning'} />
              </div>
            ))}
            <p className="text-[12px] text-muted pt-2 border-t border-line">Low concierge usage — consider a WhatsApp nudge campaign to Family Care members.</p>
          </div>
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mt-6">
        <MembersTable plans={plans.data ?? []} />
        <PointOfService />
      </div>

      {editing && (
        <PlanBuilder plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={(all) => { plans.setData(all); setEditing(null); force((x) => x + 1) }} />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
function PlanCard({ p, onEdit }: { p: Plan; onEdit: () => void }) {
  const b = memberships.benefits(p.id)
  return (
    <Card className="overflow-hidden flex flex-col group hover:shadow-pop transition-shadow">
      <div className="relative p-5 text-white" style={{ background: `linear-gradient(135deg, ${deepTone(p.color)}, color-mix(in oklab, ${deepTone(p.color)} 60%, #0b1d26))` }}>
        <div className="flex items-start justify-between">
          <Crown className="size-5 opacity-80" />
          {p.family && <span className="text-[10.5px] font-bold uppercase tracking-wider bg-white/20 rounded-md px-2 py-0.5">Family · up to {b.maxMembers}</span>}
        </div>
        <div className="mt-6 font-semibold text-[17px] leading-tight">{p.name}</div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5"><span className="font-display text-[24px] 2xl:text-[28px] leading-none tabular-nums whitespace-nowrap">{money(p.price)}</span><span className="text-[12px] text-white/70">{periodLabel(p.period)}</span></div>
      </div>
      <div className="p-5 flex-1 flex flex-col">
        <div className="flex items-center justify-between text-[13px]">
          <span className="flex items-center gap-1.5 text-muted"><Users className="size-3.5" /><span className="text-ink font-semibold tabular-nums">{p.members.toLocaleString('en-IN')}</span> members</span>
          {b.autoRenew && <Badge tone="success">Auto-renew</Badge>}
        </div>
        <ul className="mt-4 space-y-2 text-[13px] flex-1">
          {p.perks.slice(0, 4).map((x) => <li key={x} className="flex gap-2"><Check className="size-4 shrink-0 mt-px" style={{ color: p.color }} />{x}</li>)}
          {p.perks.length > 4 && <li className="text-muted text-[12px] pl-6">+{p.perks.length - 4} more benefits</li>}
        </ul>
        <div className="flex flex-wrap gap-1.5 mt-4">
          {b.videoCredits > 0 && <Badge><Video className="size-3" />{b.videoCredits}</Badge>}
          {b.rpm && <Badge><HeartPulse className="size-3" />RPM</Badge>}
          {b.pharmacyPct > 0 && <Badge><Pill className="size-3" />{b.pharmacyPct}%</Badge>}
          {b.labPct > 0 && <Badge><FlaskConical className="size-3" />{b.labPct}%</Badge>}
        </div>
        <Button variant="secondary" size="sm" className="mt-4 w-full" icon={<Pencil className="size-3.5" />} onClick={onEdit}>Edit plan</Button>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
function Stepper({ value, onChange, min = 0, max = 30 }: { value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <div className="inline-flex items-center rounded-xl border border-line">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} className="size-9 grid place-items-center text-muted hover:text-ink cursor-pointer disabled:opacity-30" disabled={value <= min}><Minus className="size-4" /></button>
      <span className="w-8 text-center tabular-nums font-semibold text-sm">{value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} className="size-9 grid place-items-center text-muted hover:text-ink cursor-pointer disabled:opacity-30" disabled={value >= max}><Plus className="size-4" /></button>
    </div>
  )
}
function Slider({ value, onChange, max = 50 }: { value: number; onChange: (v: number) => void; max?: number }) {
  return (
    <div className="flex items-center gap-3">
      <input type="range" min={0} max={max} step={5} value={value} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 accent-[var(--brand)] cursor-pointer" />
      <span className="w-12 text-right tabular-nums font-semibold text-sm">{value}%</span>
    </div>
  )
}
function BenefitRow({ icon, title, desc, children }: { icon: ReactNode; title: string; desc: string; children: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 py-3.5">
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <span className="size-8 rounded-lg bg-brand-50 text-brand grid place-items-center shrink-0 [&>svg]:size-4">{icon}</span>
        <div><div className="text-[13.5px] font-medium">{title}</div><div className="text-[12px] text-muted">{desc}</div></div>
      </div>
      <div className="sm:w-48 shrink-0 sm:flex sm:justify-end">{children}</div>
    </div>
  )
}

function PlanBuilder({ plan, onClose, onSaved }: { plan: Plan | null; onClose: () => void; onSaved: (all: Plan[]) => void }) {
  const [name, setName] = useState(plan?.name ?? 'Senior Wellness')
  const [price, setPrice] = useState(String(plan?.price ?? 1999))
  const [period, setPeriod] = useState(plan?.period ?? 'month')
  const [color, setColor] = useState(plan?.color ?? COLORS[5])
  const [family, setFamily] = useState(plan?.family ?? false)
  const [b, setB] = useState<PlanBenefits>(plan ? memberships.benefits(plan.id) : defaultBenefits())
  const autoPerks = benefitPerks(b)
  const [extra, setExtra] = useState<string[]>(() => (plan ? plan.perks.filter((x) => !benefitPerks(memberships.benefits(plan.id)).includes(x)) : ['Annual health check']))
  const [draft, setDraft] = useState('')
  const set = <K extends keyof PlanBenefits>(k: K, v: PlanBenefits[K]) => setB((x) => ({ ...x, [k]: v }))
  const toast = useToast()
  const [save, saving] = useAction(api.savePlan, { success: `${name} ${plan ? 'updated' : 'published'} · members see changes on next renewal` })
  const perks = [...extra, ...autoPerks.filter((x) => !extra.includes(x))]
  const submit = async () => {
    if (!name.trim() || !(Number(price) > 0)) { toast.error('Add a plan name and price'); return }
    const all = await save({ id: plan?.id ?? '', name, price: Number(price), period, members: plan?.members ?? 0, color, perks, family })
    const saved = all.find((x) => (plan ? x.id === plan.id : x.name === name))
    if (saved) memberships.setBenefits(saved.id, { ...b, maxMembers: family ? b.maxMembers : 1 })
    onSaved(all)
  }
  return (
    <Drawer open onClose={onClose} width={720} title={plan ? `Edit ${plan.name}` : 'Create membership plan'} subtitle="Benefits are enforced automatically by billing, pharmacy and lab ordering."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={saving} onClick={submit}>{plan ? 'Save changes' : 'Publish plan'}</Button></>}>
      <div className="grid md:grid-cols-[1fr_220px] gap-6">
        <div className="space-y-6 min-w-0">
          <section className="space-y-3">
            <Field label="Plan name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Price (Rs.)"><Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
              <Field label="Billing period"><Select value={period} onChange={(e) => setPeriod(e.target.value)}><option value="month">Monthly</option><option value="quarter">Quarterly</option><option value="year">Yearly</option><option value="programme">One-time programme</option></Select></Field>
            </div>
            <Field label="Colour">
              <div className="flex gap-2 flex-wrap">{COLORS.map((c) => <button key={c} type="button" onClick={() => setColor(c)} className={cn('size-8 rounded-full cursor-pointer transition grid place-items-center', color === c && 'ring-2 ring-offset-2 ring-scrim/40')} style={{ background: c }}>{color === c && <Check className="size-4" style={{ color: inkOn(c) }} />}</button>)}</div>
            </Field>
          </section>

          <section className="rounded-2xl border border-line p-4">
            <Toggle checked={family} onChange={setFamily} label="Family plan" description="One subscription shared across household members" />
            {family && <div className="flex items-center justify-between mt-4 pt-4 border-t border-line"><span className="text-[13px] text-muted">Maximum members</span><Stepper value={b.maxMembers} onChange={(v) => set('maxMembers', v)} min={2} max={8} /></div>}
          </section>

          <section>
            <div className="text-[12px] uppercase tracking-wider text-muted font-semibold mb-1">Benefits builder</div>
            <div className="divide-y divide-line">
              <BenefitRow icon={<Video />} title="Video consult credits" desc="Per billing cycle, per member"><Stepper value={b.videoCredits} onChange={(v) => set('videoCredits', v)} /></BenefitRow>
              <BenefitRow icon={<Sparkles />} title="Unlimited text consults" desc="Async messaging with care team"><Toggle checked={b.textUnlimited} onChange={(v) => set('textUnlimited', v)} /></BenefitRow>
              <BenefitRow icon={<HeartPulse />} title="Remote monitoring included" desc="Devices, nurse review and alerts"><Toggle checked={b.rpm} onChange={(v) => set('rpm', v)} /></BenefitRow>
              <BenefitRow icon={<Pill />} title="Pharmacy discount" desc="Applied on partner pharmacy orders"><div className="w-full"><Slider value={b.pharmacyPct} onChange={(v) => set('pharmacyPct', v)} /></div></BenefitRow>
              <BenefitRow icon={<FlaskConical />} title="Lab discount" desc="Applied on lab and imaging bookings"><div className="w-full"><Slider value={b.labPct} onChange={(v) => set('labPct', v)} /></div></BenefitRow>
              <BenefitRow icon={<Bell />} title="Free home sample collection" desc="Waives the Rs. 200 visit fee"><Toggle checked={b.homeCollection} onChange={(v) => set('homeCollection', v)} /></BenefitRow>
              <BenefitRow icon={<Crown />} title="24×7 concierge access" desc="Dedicated coordinator via chat & phone"><Toggle checked={b.concierge} onChange={(v) => set('concierge', v)} /></BenefitRow>
              <BenefitRow icon={<Repeat />} title="Auto-renew" desc="Charge saved method at period end"><Toggle checked={b.autoRenew} onChange={(v) => set('autoRenew', v)} /></BenefitRow>
            </div>
          </section>

          <section>
            <div className="text-[12px] uppercase tracking-wider text-muted font-semibold mb-2">Additional perks</div>
            <div className="space-y-1.5">
              {extra.map((x) => (
                <div key={x} className="flex items-center gap-2 rounded-xl bg-stone-50 border border-line pl-3 pr-1 h-9 text-[13px]">
                  <Check className="size-3.5 text-brand" /><span className="flex-1 truncate">{x}</span>
                  <button onClick={() => setExtra((e) => e.filter((y) => y !== x))} className="size-7 grid place-items-center rounded-lg text-muted hover:text-rose-600 cursor-pointer"><Trash2 className="size-3.5" /></button>
                </div>
              ))}
            </div>
            <form className="flex gap-2 mt-2" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { setExtra((x) => [...x, draft.trim()]); setDraft('') } }}>
              <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. Free annual eye exam" className="flex-1" />
              <Button type="submit" variant="secondary" icon={<Plus className="size-4" />}>Add</Button>
            </form>
          </section>
        </div>

        <div className="md:sticky md:top-0 self-start">
          <div className="text-[12px] uppercase tracking-wider text-muted font-semibold mb-2">Patient preview</div>
          <div className="rounded-2xl overflow-hidden border border-line shadow-card">
            <div className="p-4 text-white" style={{ background: `linear-gradient(135deg, ${deepTone(color)}, color-mix(in oklab, ${deepTone(color)} 60%, #0b1d26))` }}>
              <Crown className="size-4 opacity-80" />
              <div className="mt-4 font-semibold">{name || 'Untitled plan'}</div>
              <div className="font-display text-2xl tabular-nums">{money(Number(price) || 0)}<span className="text-[11px] font-sans text-white/70 ml-1">{periodLabel(period)}</span></div>
              {family && <div className="text-[11px] mt-1 text-white/80">Covers up to {b.maxMembers} family members</div>}
            </div>
            <ul className="p-4 space-y-1.5 text-[12.5px] bg-surface">
              {perks.map((x) => <li key={x} className="flex gap-1.5"><Check className="size-3.5 shrink-0 mt-0.5" style={{ color }} />{x}</li>)}
            </ul>
          </div>
        </div>
      </div>
    </Drawer>
  )
}

// ---------------------------------------------------------------------------
function MembersTable({ plans }: { plans: Plan[] }) {
  const m = useAsync(() => memberships.members(), [])
  const [plan, setPlan] = useState('all')
  const [q, setQ] = useState('')
  const [reminded, setReminded] = useState<string | null>(null)
  const toast = useToast()
  const rows = useMemo(() => (m.data ?? []).filter((x) => (plan === 'all' || x.planId === plan) && x.name.toLowerCase().includes(q.toLowerCase())), [m.data, plan, q])
  const planOf = (id: string) => plans.find((p) => p.id === id)
  const toggle = async (x: Member, v: boolean) => {
    m.setData((d) => d?.map((y) => (y.id === x.id ? { ...y, autoRenew: v } : y)))
    await memberships.toggleAutoRenew(x.id, v)
    toast.success(`Auto-renew ${v ? 'enabled' : 'turned off'} for ${x.name}`)
  }
  const remind = async (x: Member) => {
    setReminded(x.id)
    await memberships.sendRenewalReminder(x.id)
    setReminded(null)
    toast.success(`Renewal reminder sent to ${x.name} via WhatsApp & email`)
  }
  return (
    <Card className="lg:col-span-2 animate-fade-up">
      <CardHeader title="Members" subtitle="Plan usage, family coverage and renewals" icon={<Users />} />
      <div className="flex flex-col sm:flex-row gap-2 px-5 pb-4">
        <Input icon={<Search />} placeholder="Search members" value={q} onChange={(e) => setQ(e.target.value)} className="sm:w-64" />
        <Select value={plan} onChange={(e) => setPlan(e.target.value)} className="sm:w-52"><option value="all">All plans</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
      </div>
      {m.loading ? <SkeletonRows rows={6} /> : rows.length === 0 ? <EmptyState icon={<Users />} title="No members found" body="Try another plan or search term." /> : (
        <Table head={['Member', 'Plan', 'Family', 'Usage', 'Renews', 'Auto-renew', '']}>
          {rows.map((x) => {
            const p = planOf(x.planId)
            const b = memberships.benefits(x.planId)
            const renewSoon = new Date(x.renews).getTime() - Date.now() < 7 * 86400000
            return (
              <tr key={x.id} className="hover:bg-stone-50/70">
                <Td><div className="flex items-center gap-2.5 min-w-[190px]"><Avatar name={x.name} size={30} /><div><div className="font-medium">{x.name}</div><div className="text-[12px] text-muted">{x.city} · since {fmtDate(x.joined, { month: 'short', year: 'numeric' })}</div></div></div></Td>
                <Td><span className="flex items-center gap-2 whitespace-nowrap"><span className="size-2.5 rounded-full" style={{ background: p?.color }} />{p?.name}</span></Td>
                <Td>
                  <div className="flex items-center gap-2">
                    <div className="flex -space-x-1.5">{Array.from({ length: Math.min(x.family, 4) }).map((_, i) => <span key={i} className="size-5 rounded-full ring-2 ring-surface" style={{ background: p?.color, opacity: 1 - i * 0.18 }} />)}</div>
                    <span className="text-[12.5px] text-muted tabular-nums">{x.family}/{b.maxMembers}</span>
                  </div>
                </Td>
                <Td>
                  <div className="w-36">
                    <div className="text-[12.5px] mb-1 tabular-nums"><span className="font-medium">{x.used}/{x.credits}</span> <span className="text-muted">video consults</span></div>
                    <Progress value={(x.used / x.credits) * 100} tone={x.used >= x.credits ? 'warning' : 'brand'} className="h-1.5" />
                  </div>
                </Td>
                <Td className="whitespace-nowrap">{x.status === 'cancelled' ? <StatusBadge status="cancelled" /> : x.status === 'overdue' ? <StatusBadge status="overdue" /> : <span className={cn('text-[13px]', renewSoon ? 'text-amber-700 font-medium' : 'text-muted')}>{fmtDay(x.renews)}</span>}</Td>
                <Td><Toggle checked={x.autoRenew} onChange={(v) => toggle(x, v)} /></Td>
                <Td className="text-right">{(renewSoon || x.status === 'overdue') && x.status !== 'cancelled' && !x.autoRenew ? <Button size="sm" variant="outline" loading={reminded === x.id} onClick={() => remind(x)}>Remind</Button> : null}</Td>
              </tr>
            )
          })}
        </Table>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------------------
function PointOfService() {
  const steps = [
    { icon: <Users />, t: 'Patient checks in', s: 'Rajesh K. Shrestha · MRN-204118' },
    { icon: <Crown />, t: 'Plan detected', s: 'Heart Care Plus · active · renews in 9 days' },
    { icon: <BadgePercent />, t: 'Benefits applied', s: 'Video credit used · 30% off echo' },
  ]
  const items = [
    { l: 'Video consultation — Dr. Ananya Sharma', a: 1500, d: 1500, why: '1 of 1 video credits' },
    { l: 'Echocardiogram (2D)', a: 4500, d: 1350, why: '30% plan discount' },
    { l: 'NT-proBNP (home collection)', a: 2400, d: 720, why: '30% lab discount' },
  ]
  const sub = items.reduce((s, i) => s + i.a, 0)
  const disc = items.reduce((s, i) => s + i.d, 0)
  return (
    <Card className="animate-fade-up overflow-hidden">
      <CardHeader title="Benefits applied at point of service" subtitle="No codes, no manual discounts — billing reads the plan" icon={<Sparkles />} />
      <div className="px-5">
        <ol className="flex items-start gap-1">
          {steps.map((s, i) => (
            <li key={s.t} className="flex-1 flex items-start gap-1">
              <div className="flex-1 text-center">
                <span className="mx-auto size-9 rounded-xl bg-brand-50 text-brand grid place-items-center [&>svg]:size-4">{s.icon}</span>
                <div className="text-[12px] font-medium mt-1.5 leading-tight">{s.t}</div>
              </div>
              {i < steps.length - 1 && <ArrowRight className="size-3.5 text-stone-300 mt-3 shrink-0" />}
            </li>
          ))}
        </ol>
      </div>
      <div className="m-5 rounded-2xl border border-line bg-stone-50/60">
        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
          <div className="text-[13px] font-semibold">INV-24-11148</div>
          <Badge tone="brand"><Crown className="size-3" />Heart Care Plus</Badge>
        </div>
        <div className="px-4 py-3 space-y-2.5 text-[12.5px]">
          {items.map((i) => (
            <div key={i.l}>
              <div className="flex justify-between gap-2"><span className="truncate">{i.l}</span><span className="tabular-nums">{money(i.a)}</span></div>
              <div className="flex justify-between gap-2 text-emerald-700"><span className="flex items-center gap-1"><Sparkles className="size-3" />{i.why}</span><span className="tabular-nums">−{money(i.d)}</span></div>
            </div>
          ))}
          <div className="border-t border-line pt-2 flex justify-between text-muted"><span>Subtotal</span><span className="tabular-nums line-through">{money(sub)}</span></div>
          <div className="flex justify-between font-semibold text-[15px]"><span>Patient pays</span><span className="tabular-nums">{money(sub - disc)}</span></div>
        </div>
        <div className="px-4 py-2.5 border-t border-line text-[12px] text-emerald-800 bg-emerald-50 rounded-b-2xl flex items-center gap-1.5"><Check className="size-3.5" />Saved {money(disc)} ({Math.round((disc / sub) * 100)}%) — shown on the patient's receipt</div>
      </div>
    </Card>
  )
}

