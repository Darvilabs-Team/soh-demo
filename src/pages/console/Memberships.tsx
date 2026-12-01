import { useMemo, useState, type ReactNode } from 'react'
import { Area, Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  ArrowRight, BadgePercent, Bell, Check, ChevronRight, Crown, FileText, FlaskConical, HeartPulse, Minus, Package, Pause, Pencil, PiggyBank, Pill, Play, Plus, Receipt, Repeat,
  Search, Sparkles, Stethoscope, TrendingDown, Trash2, UserPlus, Users, Video, Wallet, X,
} from '../../components/icons'
import {
  Avatar, Badge, Button, Card, CardHeader, Drawer, EmptyState, Field, Input, Modal, PageHeader, PhaseBadge, Progress, Segmented, Select, Skeleton, SkeletonRows, Stat,
  StatusBadge, Table, Tabs, Td, Textarea, Toggle,
} from '../../components/ui'
import { api } from '../../lib/api'
import { DEPARTMENTS, type PLANS } from '../../lib/data'
import { useAction, useAsync, useToast } from '../../lib/hooks'
import { cn, deepTone, fmtDate, fmtDay, inkOn, money } from '../../lib/utils'
import { defaultBenefits, memberships, memberships2, type CoveredPerson, type Member, type MemberDetail, type PlanBenefits } from '../../lib/mock/commerce'
import { createHealthcareBundle, useHospitalOps, type HealthcareBundle } from '../../lib/mock/hospitalOps'
import { Mounted } from '../../components/motion'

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
  const ops = useHospitalOps()
  const [catalog, setCatalog] = useState<'plans' | 'bundles'>('plans')
  const [editing, setEditing] = useState<Plan | 'new' | null>(null)
  const [bundleOpen, setBundleOpen] = useState(false)
  const [, force] = useState(0)

  const totalSoldBundles = ops.bundles.reduce((s, b) => s + b.enrolledCount, 0)
  const totalBundleRev = ops.bundles.reduce((s, b) => s + b.enrolledCount * b.price, 0)

  return (
    <div>
      <PageHeader
        eyebrow={<span className="inline-flex items-center gap-2">Commerce <PhaseBadge /></span>}
        title="Memberships & healthcare bundles"
        subtitle="Recurring care memberships alongside fixed-price clinical healthcare bundle packages (diagnostics, consults & recovery programmes)."
        actions={
          catalog === 'bundles' ? (
            <Button icon={<Plus className="size-4" />} onClick={() => setBundleOpen(true)}>Create bundle package</Button>
          ) : (
            <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Create plan</Button>
          )
        }
      />

      <div className="mb-5">
        <Segmented
          value={catalog}
          onChange={setCatalog}
          options={[
            { id: 'plans', label: <><Crown className="size-3.5" /> Subscription memberships ({plans.data?.length ?? 5})</> },
            { id: 'bundles', label: <><Package className="size-3.5" /> Healthcare bundle packages ({ops.bundles.length})</> },
          ]}
        />
      </div>

      {catalog === 'bundles' ? (
        <div className="space-y-6 animate-fade-up">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Stat label="Active bundle packages" value={ops.bundles.length} icon={<Package />} hint="across 3 departments" />
            <Stat label="Packages purchased" value={totalSoldBundles.toLocaleString('en-IN')} icon={<Users />} tone="success" delta={{ value: '14%', up: true }} hint="last 90 days" />
            <Stat label="Bundle package revenue" value={`Rs. ${(totalBundleRev / 100000).toFixed(1)} L`} icon={<Wallet />} tone="ai" hint="prepaid diagnostic + consult" />
            <Stat label="Avg. patient saving" value="28%" icon={<BadgePercent />} tone="warning" hint="vs standalone itemised MRP" />
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {ops.bundles.map((b) => (
              <BundleConsoleCard key={b.id} b={b} />
            ))}
          </div>

          <Card>
            <CardHeader title="Recent bundle package vouchers" subtitle="Prepaid clinical bundles redeemed across OPD, lab and radiology" icon={<Receipt />} />
            <Table head={['Voucher', 'Patient', 'Healthcare bundle', 'Purchased', 'Expires', 'Utilisation', 'Paid']}>
              {ops.bundlePurchases.map((bp) => (
                <tr key={bp.id} className="hover:bg-stone-50/70">
                  <Td className="font-mono text-[12.5px] font-semibold text-brand">{bp.voucherCode}</Td>
                  <Td className="font-medium">{bp.patientName}</Td>
                  <Td>{bp.bundleName}</Td>
                  <Td className="text-muted">{fmtDate(bp.purchasedAt)}</Td>
                  <Td className="text-muted">{fmtDate(bp.expiresAt)}</Td>
                  <Td>
                    <div className="flex items-center gap-2 w-36">
                      <Progress value={(bp.itemsUsed / bp.itemsTotal) * 100} />
                      <span className="text-[12px] tabular-nums text-muted">{bp.itemsUsed}/{bp.itemsTotal}</span>
                    </div>
                  </Td>
                  <Td className="tabular-nums font-semibold">{money(bp.pricePaid)}</Td>
                </tr>
              ))}
            </Table>
          </Card>

          <CreateBundleModal open={bundleOpen} onClose={() => setBundleOpen(false)} />
        </div>
      ) : (
        <>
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
        </>
      )}

      <Mounted value={editing}>{(editing, isOpen) => (
        <PlanBuilder open={isOpen} plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={(all) => { plans.setData(all); setEditing(null); force((x) => x + 1) }} />
      )}</Mounted>
    </div>
  )
}

function BundleConsoleCard({ b }: { b: HealthcareBundle }) {
  const savePct = Math.round(((b.mrp - b.price) / b.mrp) * 100)
  return (
    <Card className="overflow-hidden flex flex-col hover:shadow-pop transition">
      <div className="p-5 text-white" style={{ background: `linear-gradient(135deg, ${deepTone(b.color)}, color-mix(in oklab, ${deepTone(b.color)} 55%, #0b1d26))` }}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider bg-white/15 px-2.5 py-0.5 rounded-md">{b.department}</span>
          {b.popular && <span className="text-[11px] font-semibold bg-amber-400 text-ink px-2 py-0.5 rounded-md">Most booked</span>}
        </div>
        <h3 className="font-display text-[21px] font-semibold leading-snug mt-3">{b.name}</h3>
        <p className="text-[12.5px] text-white/75 mt-1">{b.tagline}</p>
        <div className="mt-4 flex items-baseline gap-2">
          <span className="font-display text-[28px] font-semibold tabular-nums">{money(b.price)}</span>
          <span className="text-[13px] text-white/60 line-through tabular-nums">{money(b.mrp)}</span>
          <span className="text-[11.5px] font-semibold bg-emerald-400/20 text-emerald-200 px-2 py-0.5 rounded-md">Save {savePct}%</span>
          <span className="ml-auto text-[12px] text-white/70">Valid {b.validityDays} days</span>
        </div>
      </div>
      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <ul className="space-y-2 text-[13px]">
          {b.includes.map((inc) => (
            <li key={inc.label} className="flex items-start justify-between gap-3">
              <span className="flex items-start gap-2">
                <Check className="size-4 shrink-0 mt-0.5" style={{ color: b.color }} />
                <span>{inc.label}</span>
              </span>
              <Badge tone="neutral">{inc.qty}</Badge>
            </li>
          ))}
        </ul>
        <div className="pt-3 border-t border-line flex items-center justify-between text-[12.5px] text-muted">
          <span><b className="text-ink tabular-nums">{b.enrolledCount.toLocaleString('en-IN')}</b> packages sold</span>
          <span>Auto-issues lab, scan &amp; consult vouchers</span>
        </div>
      </div>
    </Card>
  )
}

function CreateBundleModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const [name, setName] = useState('Comprehensive Diabetes & Renal Bundle')
  const [dept, setDept] = useState<string>('Endocrinology')
  const [tagline, setTagline] = useState('Quarterly HbA1c, renal panel, retinal check & endocrinologist review.')
  const [price, setPrice] = useState('5400')
  const [mrp, setMrp] = useState('7600')
  const [validity, setValidity] = useState('60')
  const [busy, setBusy] = useState(false)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create healthcare bundle package"
      subtitle="Fixed-price clinical package combining consultations, lab panels, imaging and nursing care."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            loading={busy}
            disabled={!name.trim() || !(Number(price) > 0)}
            onClick={async () => {
              setBusy(true)
              await createHealthcareBundle({
                name: name.trim(),
                department: dept,
                tagline: tagline.trim(),
                price: Number(price),
                mrp: Math.max(Number(price), Number(mrp) || Number(price)),
                validityDays: Number(validity) || 45,
                color: '#0e7c86',
                includes: [
                  { kind: 'lab', label: 'HbA1c, Fasting Glucose, Lipid & Microalbumin Panel', qty: '38 markers' },
                  { kind: 'consult', label: 'Specialist Consultation + Dietitian Session', qty: '2 visits' },
                  { kind: 'nursing', label: 'Foot & Neuropathy Nursing Assessment', qty: 'Included' },
                ],
              })
              setBusy(false)
              toast.success(`${name} published to patient portal`)
              onClose()
            }}
          >
            Publish bundle
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <Field label="Bundle package name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Department"><Select value={dept} onChange={(e) => setDept(e.target.value)}>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</Select></Field>
          <Field label="Validity (days)"><Input type="number" value={validity} onChange={(e) => setValidity(e.target.value)} /></Field>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Bundle price (Rs.)"><Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
          <Field label="Standalone MRP (Rs.)"><Input type="number" value={mrp} onChange={(e) => setMrp(e.target.value)} /></Field>
        </div>
        <Field label="Clinical summary"><Textarea value={tagline} onChange={(e) => setTagline(e.target.value)} className="min-h-[68px]" /></Field>
      </div>
    </Modal>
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

function PlanBuilder({ open, plan, onClose, onSaved }: { open: boolean; plan: Plan | null; onClose: () => void; onSaved: (all: Plan[]) => void }) {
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
    <Drawer open={open} onClose={onClose} width={720} title={plan ? `Edit ${plan.name}` : 'Create membership plan'} subtitle="Benefits are enforced automatically by billing, pharmacy and lab ordering."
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
  const [open, setOpen] = useState<Member | null>(null)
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
              <tr key={x.id} className="hover:bg-stone-50/70 cursor-pointer" onClick={() => setOpen(x)}>
                <Td><div className="flex items-center gap-2.5 min-w-[190px]"><Avatar name={x.name} size={30} /><div><div className="font-medium flex items-center gap-2">{x.name}{memberships2.pausedUntil(x.id) && <Badge tone="warning"><Pause className="size-3" />Paused</Badge>}</div><div className="text-[12px] text-muted">{x.city} · since {fmtDate(x.joined, { month: 'short', year: 'numeric' })}</div></div></div></Td>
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
                <Td><span onClick={(e) => e.stopPropagation()}><Toggle checked={x.autoRenew} onChange={(v) => toggle(x, v)} /></span></Td>
                <Td className="text-right"><div className="flex items-center justify-end gap-2 whitespace-nowrap">{(renewSoon || x.status === 'overdue') && x.status !== 'cancelled' && !x.autoRenew ? <Button size="sm" variant="outline" loading={reminded === x.id} onClick={(e) => { e.stopPropagation(); remind(x) }}>Remind</Button> : null}<ChevronRight className="size-4 text-stone-300" /></div></Td>
              </tr>
            )
          })}
        </Table>
      )}
      <Mounted value={open}>{(open, isOpen) => <MemberDrawer open={isOpen} m={open} plan={planOf(open.planId)} plans={plans} onClose={() => setOpen(null)} onChanged={(nm) => { m.setData((d) => d?.map((y) => (y.id === nm.id ? nm : y))); setOpen(nm) }} />}</Mounted>
    </Card>
  )
}

// ---------------------------------------------------------------------------
type MemTab = 'usage' | 'family' | 'billing' | 'activity'

function MemberDrawer({ open, m, plan, plans, onClose, onChanged }: { open: boolean; m: Member; plan?: Plan; plans: Plan[]; onClose: () => void; onChanged: (m: Member) => void }) {
  const [tab, setTab] = useState<MemTab>('usage')
  const [switching, setSwitching] = useState(false)
  const [pausing, setPausing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [adding, setAdding] = useState(false)
  const d = useAsync<MemberDetail>(() => memberships2.detail(m.id, plan?.name ?? 'Plan', plan?.price ?? 0), [m.id, m.planId])
  const b = memberships.benefits(m.planId)
  const paused = memberships2.pausedUntil(m.id)
  const toast = useToast()
  const seats = b.maxMembers

  const addCovered = async (c: Omit<CoveredPerson, 'usedCredits'>) => {
    const next = await memberships2.addCovered(m.id, c)
    d.setData((x) => (x ? { ...x, covered: next } : x))
    onChanged({ ...m, family: next.length + 1 })
    toast.success(`${c.name} added to ${plan?.name} · benefits active immediately`)
  }
  const removeCovered = async (name: string) => {
    const next = await memberships2.removeCovered(m.id, name)
    d.setData((x) => (x ? { ...x, covered: next } : x))
    onChanged({ ...m, family: next.length + 1 })
    toast.info(`${name} removed from the plan`)
  }

  return (
    <Drawer open={open} onClose={onClose} width={660}
      title={<span className="flex items-center gap-2">{m.name}{paused ? <Badge tone="warning"><Pause className="size-3" />Paused</Badge> : <StatusBadge status={m.status} />}</span>}
      subtitle={`${plan?.name ?? 'Plan'} · ${m.city} · member since ${fmtDate(m.joined, { month: 'long', year: 'numeric' })}`}
      footer={<>
        {m.status !== 'cancelled' && <Button variant="ghost" className="text-rose-600 hover:bg-rose-50 mr-auto" icon={<X className="size-4" />} onClick={() => setCancelling(true)}>Cancel plan</Button>}
        {m.status !== 'cancelled' && (
          paused
            ? <Button variant="secondary" icon={<Play className="size-4" />} onClick={async () => { await memberships2.pause(m.id, 0); onChanged({ ...m }); toast.success(`${m.name}'s plan resumed`) }}>Resume</Button>
            : <Button variant="secondary" icon={<Pause className="size-4" />} onClick={() => setPausing(true)}>Pause</Button>
        )}
        <Button icon={<Repeat className="size-4" />} onClick={() => setSwitching(true)}>Change plan</Button>
      </>}>
      <div className="space-y-5">
        <div className="rounded-2xl p-4 text-white" style={{ background: `linear-gradient(135deg, ${deepTone(plan?.color ?? '#0e7c86')}, color-mix(in oklab, ${deepTone(plan?.color ?? '#0e7c86')} 55%, #0b1d26))` }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] text-white/70 font-semibold"><Crown className="size-3.5 text-amber-300" />{plan?.name}</div>
              <div className="font-display text-[26px] tabular-nums mt-1">{money(plan?.price ?? 0)}<span className="text-[12px] font-sans text-white/70 ml-1">{periodLabel(plan?.period ?? 'month')}</span></div>
            </div>
            <div className="text-right text-[12px] text-white/75">
              <div className="uppercase tracking-wider text-[10px] text-white/50">{paused ? 'Paused until' : m.autoRenew ? 'Auto-renews' : 'Ends'}</div>
              <div className="text-white font-medium text-[13px]">{fmtDate(paused ?? m.renews)}</div>
              <div className="mt-1.5">Lifetime value {money(m.ltv)}</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-4">
            {b.videoCredits > 0 && <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11.5px]">{b.videoCredits} video credits</span>}
            {b.rpm && <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11.5px]">RPM included</span>}
            {b.pharmacyPct > 0 && <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11.5px]">{b.pharmacyPct}% pharmacy</span>}
            {b.labPct > 0 && <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11.5px]">{b.labPct}% lab</span>}
            {b.concierge && <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11.5px]">Concierge</span>}
          </div>
        </div>

        <Tabs<MemTab> value={tab} onChange={setTab} tabs={[
          { id: 'usage', label: 'Usage' }, { id: 'family', label: 'Family', count: d.data?.covered.length }, { id: 'billing', label: 'Billing' }, { id: 'activity', label: 'Activity' },
        ]} />

        {d.loading || !d.data ? <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div> : (
          <>
            {tab === 'usage' && (
              <div className="space-y-5">
                <div className="space-y-3.5">
                  {d.data.usage.map((u) => (
                    <div key={u.label}>
                      <div className="flex justify-between text-[13.5px] mb-1.5"><span>{u.label}</span><span className="tabular-nums"><b>{u.used}</b><span className="text-muted"> / {u.total > 900 ? '∞' : u.total} {u.unit}</span></span></div>
                      <Progress value={u.total > 900 ? 42 : (u.used / u.total) * 100} tone={u.total <= 900 && u.used >= u.total ? 'warning' : 'brand'} />
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl border border-line p-4">
                  <div className="flex items-center justify-between"><span className="text-[12px] uppercase tracking-wider text-muted font-semibold flex items-center gap-1.5"><PiggyBank className="size-3.5" />Value delivered</span><span className="font-display text-[22px] tabular-nums">{money(d.data.savedTotal)}</span></div>
                  <div className="mt-3 flex h-2.5 rounded-full overflow-hidden">
                    {d.data.savedBreakdown.map((x, i) => <div key={x.label} style={{ width: `${(x.value / Math.max(1, d.data!.savedTotal)) * 100}%`, background: COLORS[i % COLORS.length] }} />)}
                  </div>
                  <div className="mt-3 grid sm:grid-cols-2 gap-x-4 gap-y-1.5">
                    {d.data.savedBreakdown.map((x, i) => <div key={x.label} className="flex items-center gap-2 text-[12.5px]"><span className="size-2.5 rounded-full shrink-0" style={{ background: COLORS[i % COLORS.length] }} /><span className="text-muted truncate">{x.label}</span><b className="ml-auto tabular-nums">{money(x.value)}</b></div>)}
                  </div>
                  <p className="text-[12px] text-muted mt-3 pt-3 border-t border-line">Against {money(m.ltv)} paid in, this member is {d.data.savedTotal > m.ltv ? 'net positive on benefits — a strong retention case' : 'still below break-even on benefits used'}.</p>
                </div>
              </div>
            )}

            {tab === 'family' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[13px] text-muted">{d.data.covered.length + 1} of {seats} seat{seats > 1 ? 's' : ''} used</div>
                  {seats > 1 && <Button size="sm" variant="secondary" icon={<UserPlus className="size-3.5" />} disabled={d.data.covered.length + 1 >= seats} onClick={() => setAdding(true)}>Add member</Button>}
                </div>
                {seats <= 1 ? (
                  <EmptyState icon={<Users />} title="Individual plan" body={`${plan?.name} covers one person. Switch to a family plan to add dependants.`} action={<Button size="sm" onClick={() => setSwitching(true)}>Change plan</Button>} />
                ) : (
                  <div className="rounded-2xl border border-line divide-y divide-line">
                    <div className="px-4 py-3 flex items-center gap-3">
                      <Avatar name={m.name} size={34} />
                      <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium">{m.name}</div><div className="text-[12px] text-muted">Primary member · {m.used}/{m.credits} credits used</div></div>
                      <Badge tone="brand">Primary</Badge>
                    </div>
                    {d.data.covered.map((c) => (
                      <div key={c.name} className="px-4 py-3 flex items-center gap-3">
                        <Avatar name={c.name} size={34} />
                        <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium truncate">{c.name}</div><div className="text-[12px] text-muted">{c.relation} · {c.age} yrs · {c.usedCredits} credit{c.usedCredits === 1 ? '' : 's'} used</div></div>
                        <Button size="sm" variant="ghost" className="text-muted hover:text-rose-600" icon={<Trash2 className="size-3.5" />} onClick={() => removeCovered(c.name)}>Remove</Button>
                      </div>
                    ))}
                    {Array.from({ length: Math.max(0, seats - d.data.covered.length - 1) }).map((_, i) => (
                      <button key={i} onClick={() => setAdding(true)} className="w-full px-4 py-3 flex items-center gap-3 text-left cursor-pointer hover:bg-stone-50 transition">
                        <span className="size-[34px] rounded-full border-2 border-dashed border-stone-300 grid place-items-center text-stone-400"><Plus className="size-4" /></span>
                        <span className="text-[13px] text-muted">Empty seat — benefits are shared across the household</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'billing' && (
              <div className="rounded-2xl border border-line overflow-hidden">
                <div className="px-4 py-3 bg-stone-50 border-b border-line flex items-center justify-between">
                  <span className="text-[12px] uppercase tracking-wider text-muted font-semibold flex items-center gap-1.5"><Receipt className="size-3.5" />Membership invoices</span>
                  <span className="text-[12.5px] text-muted tabular-nums">{money(m.ltv)} lifetime</span>
                </div>
                <div className="divide-y divide-line">
                  {d.data.invoices.map((inv) => (
                    <div key={inv.id} className="px-4 py-3 flex items-center gap-3">
                      <span className="size-9 rounded-xl bg-stone-100 grid place-items-center text-ink/60 shrink-0"><FileText className="size-4" /></span>
                      <div className="flex-1 min-w-0"><div className="text-[13px] font-medium">{inv.id}</div><div className="text-[12px] text-muted truncate">{inv.period} · {inv.method}</div></div>
                      <div className="text-right"><div className="text-[13px] tabular-nums font-medium">{money(inv.amount)}</div><div className="text-[11.5px] text-muted">{fmtDate(inv.date)}</div></div>
                      <StatusBadge status={inv.status} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'activity' && (
              <ol className="relative space-y-4">
                {d.data.events.map((e, i) => (
                  <li key={i} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span className={cn('size-2.5 rounded-full mt-1.5', e.kind === 'plan' ? 'bg-brand' : e.kind === 'billing' ? 'bg-amber-400' : 'bg-ai')} />
                      {i < d.data!.events.length - 1 && <span className="w-px flex-1 bg-stone-200 mt-1" />}
                    </div>
                    <div className="pb-1"><div className="text-[13.5px]">{e.text}</div><div className="text-[12px] text-muted">{fmtDate(e.at)}{new Date(e.at).getTime() > Date.now() && ' · upcoming'}</div></div>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>

      <ChangePlanModal open={switching} m={m} plans={plans} current={plan} onClose={() => setSwitching(false)} onDone={(nm) => { onChanged(nm); setSwitching(false) }} />
      <PausePlanModal open={pausing} m={m} onClose={() => setPausing(false)} onDone={(nm) => { onChanged(nm); setPausing(false) }} />
      <CancelPlanModal open={cancelling} m={m} plan={plan} onClose={() => setCancelling(false)} onDone={(nm) => { onChanged(nm); setCancelling(false) }} />
      <AddCoveredModal open={adding} planName={plan?.name ?? 'the plan'} onClose={() => setAdding(false)} onAdd={async (c) => { await addCovered(c); setAdding(false) }} />
    </Drawer>
  )
}

function ChangePlanModal({ open, m, plans, current, onClose, onDone }: { open: boolean; m: Member; plans: Plan[]; current?: Plan; onClose: () => void; onDone: (m: Member) => void }) {
  const [pick, setPick] = useState(m.planId)
  const target = plans.find((p) => p.id === pick)
  const up = (target?.price ?? 0) > (current?.price ?? 0)
  const prorata = Math.round(Math.abs((target?.price ?? 0) - (current?.price ?? 0)) * 0.6)
  const [run, pending] = useAction(memberships2.changePlan, { success: `${m.name} moved to ${target?.name} · benefits updated at every point of service` })
  return (
    <Modal open={open} onClose={onClose} size="lg" title={`Change ${m.name.split(' ')[0]}'s plan`} subtitle="Benefits take effect immediately; billing is pro-rated."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} disabled={pick === m.planId} onClick={async () => onDone(await run(m.id, pick, memberships.benefits(pick).videoCredits))}>{up ? 'Upgrade' : 'Switch'} plan</Button></>}>
      <div className="space-y-3">
        <div className="grid sm:grid-cols-2 gap-2.5">
          {plans.map((p) => {
            const b = memberships.benefits(p.id)
            const on = pick === p.id
            return (
              <button key={p.id} onClick={() => setPick(p.id)} className={cn('text-left rounded-2xl border p-3.5 transition cursor-pointer', on ? 'border-brand bg-brand-50/50 ring-4 ring-brand/10' : 'border-line hover:border-stone-300')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[13.5px] flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: p.color }} />{p.name}</span>
                  {p.id === m.planId && <Badge tone="dark">Current</Badge>}
                </div>
                <div className="text-[18px] font-semibold tabular-nums mt-1.5">{money(p.price)}<span className="text-[11px] font-normal text-muted ml-1">{periodLabel(p.period)}</span></div>
                <div className="text-[12px] text-muted mt-1">{[b.videoCredits && `${b.videoCredits} credits`, b.rpm && 'RPM', b.pharmacyPct && `${b.pharmacyPct}% pharmacy`, b.maxMembers > 1 && `${b.maxMembers} seats`].filter(Boolean).join(' · ')}</div>
              </button>
            )
          })}
        </div>
        {pick !== m.planId && (
          <div className="rounded-2xl bg-stone-50 border border-line p-4 text-[13.5px] space-y-1.5">
            <div className="flex justify-between"><span className="text-muted">{current?.name} → {target?.name}</span><span>{up ? 'Upgrade' : 'Downgrade'}</span></div>
            <div className="flex justify-between"><span className="text-muted">Pro-rated {up ? 'charge today' : 'credit'}</span><span className="tabular-nums">{up ? money(prorata) : `−${money(prorata)}`}</span></div>
            <div className="flex justify-between"><span className="text-muted">Next full charge</span><span className="tabular-nums">{money(target?.price ?? 0)} on {fmtDay(m.renews)}</span></div>
            {memberships.benefits(pick).maxMembers < m.family && <div className="text-amber-700 pt-1.5 border-t border-line">{target?.name} covers {memberships.benefits(pick).maxMembers} people — {m.family - memberships.benefits(pick).maxMembers} dependant(s) will lose cover at the next cycle.</div>}
          </div>
        )}
      </div>
    </Modal>
  )
}

function PausePlanModal({ open, m, onClose, onDone }: { open: boolean; m: Member; onClose: () => void; onDone: (m: Member) => void }) {
  const [months, setMonths] = useState(2)
  const [run, pending] = useAction(memberships2.pause, { success: (r) => `Plan paused for ${r.months} months · resumes ${fmtDate(r.until)}` })
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Pause membership" subtitle={m.name}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} onClick={async () => { await run(m.id, months); onDone({ ...m, renews: new Date(Date.now() + months * 30 * 864e5).toISOString() }) }}>Pause for {months} months</Button></>}>
      <div className="space-y-4">
        <p className="text-[13.5px] text-muted">Billing stops and benefits are suspended for the pause. Remote monitoring keeps running — patient safety is never paused.</p>
        <Segmented value={String(months)} onChange={(v) => setMonths(Number(v))} className="w-full [&>button]:flex-1 [&>button]:justify-center" options={[{ id: '1', label: '1 month' }, { id: '2', label: '2 months' }, { id: '3', label: '3 months' }]} />
        <div className="rounded-xl bg-stone-50 border border-line px-4 py-3 text-[13px] flex justify-between"><span className="text-muted">Billing resumes</span><b>{fmtDate(new Date(Date.now() + months * 30 * 864e5).toISOString())}</b></div>
      </div>
    </Modal>
  )
}

function CancelPlanModal({ open, m, plan, onClose, onDone }: { open: boolean; m: Member; plan?: Plan; onClose: () => void; onDone: (m: Member) => void }) {
  const REASONS = ['Too expensive', 'Not using the benefits', 'Moving away from the area', 'Switching to employer cover', 'Unhappy with service', 'Other']
  const [reason, setReason] = useState(REASONS[0])
  const [note, setNote] = useState('')
  const [run, pending] = useAction(memberships2.setStatus, { success: `${m.name}'s plan cancelled · benefits run to the end of the paid period` })
  return (
    <Modal open={open} onClose={onClose} title="Cancel membership" subtitle={`${m.name} · ${plan?.name}`}
      footer={<><Button variant="ghost" onClick={onClose}>Keep plan</Button><Button variant="danger" loading={pending} onClick={async () => { const r = await run(m.id, 'cancelled', note || reason); onDone(r.member) }}>Cancel membership</Button></>}>
      <div className="space-y-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-900">
          Benefits stay active until {fmtDate(m.renews)}. Auto-renew is switched off and the member keeps access to their records. A retention offer can be sent instead.
        </div>
        <Field label="Reason"><Select value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</Select></Field>
        <Field label="Notes" hint="Feeds the churn report"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything the member said that the team should know" /></Field>
      </div>
    </Modal>
  )
}

function AddCoveredModal({ open, planName, onClose, onAdd }: { open: boolean; planName: string; onClose: () => void; onAdd: (c: Omit<CoveredPerson, 'usedCredits'>) => Promise<void> }) {
  const [f, setF] = useState({ name: '', relation: 'Spouse', age: '34' })
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Add a family member" subtitle={`Shares the benefits of ${planName}`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!f.name.trim() || !(Number(f.age) > 0)} onClick={async () => { setBusy(true); await onAdd({ name: f.name.trim(), relation: f.relation, age: Number(f.age) }); setBusy(false); setF({ name: '', relation: 'Spouse', age: '34' }) }}>Add to plan</Button></>}>
      <div className="space-y-3">
        <Field label="Full name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Hari Prasad Shrestha" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Relationship"><Select value={f.relation} onChange={(e) => setF({ ...f, relation: e.target.value })}>{['Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Other dependant'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
          <Field label="Age"><Input type="number" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value })} /></Field>
        </div>
        <p className="text-[12.5px] text-muted">They receive a portal invite by SMS and consent to delegated access before any record is shared.</p>
      </div>
    </Modal>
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

