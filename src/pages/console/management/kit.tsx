import { useState, type ReactNode } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, YAxis } from 'recharts'
import { ArrowDownRight, ArrowUpRight, Building2, Filter, Layers, Users, Wallet } from '../../../components/icons'
import { Badge, Card, Drawer, Progress, Select, Skeleton, Segmented } from '../../../components/ui'
import { cn, money } from '../../../lib/utils'
import { DEPTS, LOCS, PAYERS, PERIODS, drill as drillApi, type Drill, type Filters, type Kpi, type MeasureKind, type Period } from '../../../lib/mock/insights'

// ---------------- formatting ----------------
export const crore = (n: number) => (Math.abs(n) >= 10000000 ? `Rs. ${(n / 10000000).toFixed(2)} Cr` : Math.abs(n) >= 100000 ? `Rs. ${(n / 100000).toFixed(1)} L` : money(n))
export const short = (n: number) => (Math.abs(n) >= 10000000 ? `${(n / 10000000).toFixed(1)}Cr` : Math.abs(n) >= 100000 ? `${(n / 100000).toFixed(0)}L` : Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(0)}k` : String(n))
export const num = (n: number) => Math.round(n).toLocaleString('en-IN')
export const fmtMeasure = (v: number | string, kind: MeasureKind | 'text') => {
  if (typeof v === 'string' || kind === 'text') return String(v)
  if (kind === 'money') return money(v)
  if (kind === 'int') return num(v)
  if (kind === 'pct') return `${v.toFixed(1)}%`
  if (kind === 'min') return `${v.toFixed(1)} min`
  if (kind === 'days') return `${v.toFixed(1)} d`
  return v.toFixed(1)
}

// ---------------- chart bits ----------------
export const axis = { fontSize: 12, fill: 'var(--chart-axis)' }
export const gridEl = <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
type TipProps = { active?: boolean; payload?: { name?: string | number; value?: number | string | (number | string)[]; color?: string; dataKey?: string | number }[]; label?: string | number; fmt?: (v: number, name: string) => string }
export function ChartTip({ active, payload, label, fmt = (v) => num(v) }: TipProps) {
  if (!active || !payload?.length) return null
  const items = payload.filter((p) => p.value !== null && p.value !== undefined && !Array.isArray(p.value))
  return (
    <div className="rounded-xl bg-surface border border-line shadow-pop px-3.5 py-2.5 text-[12.5px] min-w-[170px]">
      {label !== undefined && <div className="font-semibold text-ink mb-1.5">{label}</div>}
      {items.map((p) => (
        <div key={String(p.dataKey ?? p.name)} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-muted"><span className="size-2 rounded-full" style={{ background: p.color }} />{p.name}</span>
          <span className="tabular-nums font-medium text-ink">{fmt(Number(p.value), String(p.name))}</span>
        </div>
      ))}
    </div>
  )
}
export function Legend({ items, className }: { items: [string, string][]; className?: string }) {
  return <div className={cn('flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted', className)}>{items.map(([n, c]) => <span key={n} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: c }} />{n}</span>)}</div>
}
export function Sparkline({ data, good, id }: { data: number[]; good: boolean; id: string }) {
  const c = good ? 'var(--brand)' : '#e5484d'
  return (
    <div className="h-10 w-full">
      <ResponsiveContainer>
        <AreaChart data={data.map((v, i) => ({ i, v }))} margin={{ top: 4, bottom: 2, left: 0, right: 0 }}>
          <defs><linearGradient id={`sp-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={0.25} /><stop offset="100%" stopColor={c} stopOpacity={0} /></linearGradient></defs>
          <YAxis hide domain={[(min: number) => min - (Math.max(...data) - Math.min(...data)) * 0.15, (max: number) => max + (Math.max(...data) - Math.min(...data)) * 0.1]} />
          <Area type="monotone" dataKey="v" stroke={c} strokeWidth={1.75} fill={`url(#sp-${id})`} dot={false} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function KpiCard({ k, onClick }: { k: Kpi; onClick?: () => void }) {
  const up = k.variance >= 0
  return (
    <button type="button" onClick={onClick} className="text-left bg-surface rounded-2xl border border-line shadow-card p-4 sm:p-5 hover:border-stone-300 hover:shadow-pop/40 transition cursor-pointer group min-w-0">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12.5px] font-medium text-muted leading-tight">{k.label}</span>
        <span className={cn('inline-flex items-center gap-0.5 text-[11.5px] font-semibold rounded-md px-1.5 h-5 shrink-0', k.good ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700')}>
          {up ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}{k.varianceDisplay}
        </span>
      </div>
      <div className="mt-2 text-[22px] sm:text-[26px] font-semibold tracking-tight tabular-nums text-ink leading-none">{k.display}</div>
      <div className="mt-1.5 text-[12px] text-muted truncate">Target {k.targetDisplay}</div>
      <div className="mt-2 -mx-1"><Sparkline data={k.spark} good={k.good} id={k.id} /></div>
      <div className="text-[11.5px] text-muted truncate group-hover:text-brand transition">{k.hint}</div>
    </button>
  )
}

export function MiniStat({ label, value, sub, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'bad' | 'ai' }) {
  return (
    <div className="rounded-xl border border-line p-3.5 min-w-0">
      <div className="text-[12px] text-muted truncate">{label}</div>
      <div className={cn('text-[20px] font-semibold tabular-nums tracking-tight mt-1', tone === 'ai' && 'text-ai')}>{value}</div>
      {sub && <div className={cn('text-[11.5px] mt-0.5', tone === 'good' ? 'text-emerald-600' : tone === 'bad' ? 'text-rose-600' : 'text-muted')}>{sub}</div>}
    </div>
  )
}

export function ChartBox({ h = 260, loading, children, className }: { h?: number; loading?: boolean; children: ReactNode; className?: string }) {
  return <div className={cn('px-2 sm:px-3 pb-4', className)} style={{ height: h }}>{loading ? <Skeleton className="h-full rounded-xl mx-2" /> : <ResponsiveContainer>{children as React.ReactElement}</ResponsiveContainer>}</div>
}

// ---------------- filter bar ----------------
export function FilterBar({ f, set, compact }: { f: Filters; set: (f: Filters) => void; compact?: boolean }) {
  const active = (f.loc !== 'all' ? 1 : 0) + (f.dept !== 'all' ? 1 : 0) + (f.payer !== 'all' ? 1 : 0)
  return (
    <div className="flex flex-col xl:flex-row xl:items-center gap-3">
      <div className="flex items-center gap-3 flex-wrap">
        <Segmented value={f.period} onChange={(period: Period) => set({ ...f, period })} options={(['mtd', 'qtd', 'ytd'] as Period[]).map((p) => ({ id: p, label: PERIODS[p].label }))} />
        {!compact && <span className="text-[12.5px] text-muted">{PERIODS[f.period].range}</span>}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 xl:ml-auto xl:w-[600px]">
        <SelectWithIcon icon={<Building2 />} value={f.loc} onChange={(v) => set({ ...f, loc: v as Filters['loc'] })} label="Location">
          <option value="all">All locations</option>{LOCS.map((l) => <option key={l.id} value={l.id}>{l.short}</option>)}
        </SelectWithIcon>
        <SelectWithIcon icon={<Layers />} value={f.dept} onChange={(v) => set({ ...f, dept: v })} label="Department">
          <option value="all">All departments</option>{DEPTS.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}
        </SelectWithIcon>
        <SelectWithIcon icon={<Wallet />} value={f.payer} onChange={(v) => set({ ...f, payer: v as Filters['payer'] })} label="Payer">
          <option value="all">All payers</option>{PAYERS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </SelectWithIcon>
      </div>
      {active > 0 && <button type="button" onClick={() => set({ ...f, loc: 'all', dept: 'all', payer: 'all' })} className="text-[12.5px] text-brand font-medium inline-flex items-center gap-1 cursor-pointer hover:underline shrink-0"><Filter className="size-3.5" />Clear {active} filter{active > 1 ? 's' : ''}</button>}
    </div>
  )
}
function SelectWithIcon({ icon, value, onChange, label, children }: { icon: ReactNode; value: string; onChange: (v: string) => void; label: string; children: ReactNode }) {
  return (
    <div className="relative">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none [&>svg]:size-4">{icon}</span>
      <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="pl-9">{children}</Select>
    </div>
  )
}

// ---------------- drill-down drawer ----------------
export function useDrill(f: Filters) {
  const [state, setState] = useState<{ open: boolean; loading: boolean; data?: Drill }>({ open: false, loading: false })
  const open = async (kind: string, key: string) => {
    setState({ open: true, loading: true })
    const data = await drillApi(kind, key, f)
    setState({ open: true, loading: false, data })
  }
  const el = <DrillDrawer state={state} onClose={() => setState({ open: false, loading: false })} />
  return { open, el }
}
function DrillDrawer({ state, onClose }: { state: { open: boolean; loading: boolean; data?: Drill }; onClose: () => void }) {
  const d = state.data
  const total = d ? d.rows.reduce((a, r) => a + r.value, 0) : 0
  const max = d ? Math.max(...d.rows.map((r) => r.value), 1) : 1
  const fmt = (v: number) => (d?.unit === 'money' ? money(v) : d?.unit === 'pct' ? `${v}%` : num(v))
  return (
    <Drawer open={state.open} onClose={onClose} title={state.loading || !d ? 'Loading breakdown…' : d.title} subtitle={d && !state.loading ? d.subtitle : undefined} width={500}>
      {state.loading || !d ? <div className="space-y-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div> : (
        <div>
          {d.unit !== 'pct' && <div className="rounded-2xl bg-stone-50 border border-line p-4 mb-4"><div className="text-[12px] text-muted">Total</div><div className="text-2xl font-semibold tabular-nums mt-0.5">{fmt(total)}</div></div>}
          <div className="space-y-3">
            {d.rows.map((r) => (
              <div key={r.label}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <div className="min-w-0"><div className="font-medium truncate">{r.label}</div>{r.sub && <div className="text-[12px] text-muted truncate">{r.sub}</div>}</div>
                  <div className="text-right shrink-0"><div className="tabular-nums font-medium">{fmt(r.value)}</div>{d.unit !== 'pct' && total > 0 && <div className="text-[11.5px] text-muted tabular-nums">{((r.value / total) * 100).toFixed(1)}%</div>}</div>
                </div>
                <Progress value={(r.value / max) * 100} className="mt-1.5 h-1.5" />
              </div>
            ))}
          </div>
          {d.note && <p className="mt-5 text-[12.5px] text-muted rounded-xl bg-amber-50/60 border border-amber-100 p-3">{d.note}</p>}
          <p className="mt-5 text-[11.5px] text-muted flex items-center gap-1.5"><Users className="size-3.5" />Aggregate figures — no patient-identifiable data shown.</p>
        </div>
      )}
    </Drawer>
  )
}

export function SectionCard({ title, subtitle, icon, action, children, className }: { title: ReactNode; subtitle?: ReactNode; icon?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cn('animate-fade-up min-w-0', className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pt-5 pb-3">
        <div className="flex items-start gap-3 min-w-0">
          {icon && <div className="mt-0.5 size-8 shrink-0 rounded-lg bg-brand-50 text-brand grid place-items-center [&>svg]:size-4">{icon}</div>}
          <div className="min-w-0">
            <h3 className="font-semibold text-[15px] text-ink tracking-tight">{title}</h3>
            {subtitle && <p className="text-[13px] text-muted mt-0.5">{subtitle}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </Card>
  )
}
export const ClickHint = () => <Badge tone="neutral" className="text-[11px]">Click a bar to drill down</Badge>
