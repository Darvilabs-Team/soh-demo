import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  AlertCircle, ArrowDownLeft, ArrowUpRight, Banknote, Building2, CheckCircle2, ChevronRight, Clock, Copy, CreditCard, Download, Eye, FileText, Gift, Landmark, Link2, Mail,
  MessageCircle, Minus, Plus, Printer, Receipt, RefreshCcw, Search, Smartphone, Undo2, Wallet, Zap,
} from '../../components/icons'
import {
  Avatar, Badge, Button, Card, CardHeader, Drawer, EmptyState, Field, Input, Modal, PageHeader, Progress, Segmented, Select, SkeletonRows, Skeleton, Stat,
  StatusBadge, Table, Tabs, Td, Textarea, Toggle,
} from '../../components/ui'
import { BrandMark } from '../../components/ConsoleShell'
import { api } from '../../lib/api'
import { useAction, useAsync, useBrand, useSession, useToast } from '../../lib/hooks'
import { cn, fmtDate, money } from '../../lib/utils'
import { ORG, PATIENTS, PROVIDERS, type Invoice } from '../../lib/data'
import {
  BILLABLE_SERVICES, DISCOUNT_RULES, TAX_OPTIONS, billing, invoiceSubtotal, invoiceTotal, patientName, patientOf, type Gateway, type LedgerEntry,
} from '../../lib/mock/commerce'
import { Mounted } from '../../components/motion'

// ---------------------------------------------------------------------------
type TipProps = { active?: boolean; payload?: { name?: string | number; value?: number | string; color?: string }[]; label?: string | number; fmt?: (v: number) => string }
function ChartTip({ active, payload, label, fmt = (v) => String(v) }: TipProps) {
  if (!active || !payload?.length) return null
  const total = payload.reduce((s, p) => s + Number(p.value ?? 0), 0)
  return (
    <div className="rounded-xl bg-surface border border-line shadow-pop px-3.5 py-2.5 text-[12.5px] min-w-[170px]">
      <div className="font-semibold text-ink mb-1.5">{label}</div>
      {payload.map((p) => (
        <div key={String(p.name)} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-muted"><span className="size-2 rounded-full" style={{ background: p.color }} />{p.name}</span>
          <span className="tabular-nums font-medium text-ink">{fmt(Number(p.value))}</span>
        </div>
      ))}
      {payload.length > 1 && <div className="flex justify-between border-t border-line mt-1.5 pt-1.5 font-semibold"><span>Total</span><span className="tabular-nums">{fmt(total)}</span></div>}
    </div>
  )
}
const axis = { fontSize: 12, fill: 'var(--chart-axis)' }
const kfmt = (v: number) => money(v * 1000)
const compact = (n: number) => (n >= 10000000 ? `${(n / 10000000).toFixed(2)} Cr` : n >= 100000 ? `${(n / 100000).toFixed(1)} L` : n.toLocaleString('en-IN'))

type Status = 'all' | Invoice['status']
const STATUS_TABS: { id: Status; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'due', label: 'Due' }, { id: 'overdue', label: 'Overdue' }, { id: 'paid', label: 'Paid' }, { id: 'partial', label: 'Partial' }, { id: 'refunded', label: 'Refunded' },
]

const paidAmount = (i: Invoice) => (i.status === 'paid' || i.status === 'refunded' ? invoiceTotal(i) : i.status === 'partial' ? Math.round((invoiceTotal(i) * 0.4) / 100) * 100 : 0)
const balanceOf = (i: Invoice) => (i.status === 'due' || i.status === 'overdue' ? invoiceTotal(i) : i.status === 'partial' ? invoiceTotal(i) - paidAmount(i) : 0)

function GatewayMark({ name, color, size = 32 }: { name: string; color?: string; size?: number }) {
  const c = color ?? (name === 'Offline' ? '#475569' : name === 'Internal' ? 'var(--brand)' : '#94a3b8')
  return <span className="grid place-items-center rounded-lg text-white font-bold shrink-0" style={{ width: size, height: size, background: c, fontSize: size * 0.42 }}>{name[0]}</span>
}

// ---------------------------------------------------------------------------
export default function Billing() {
  const { role } = useSession()
  const r = role ?? 'provider'
  const isAdmin = r === 'admin'
  const isTeam = r === 'team'
  const isProvider = r === 'provider'

  const invs = useAsync(async () => [...billing.created(), ...(await api.invoices())], [])
  const kpis = useAsync(() => billing.kpis(), [])
  const revenue = useAsync(() => api.revenue(), [])
  const [tab, setTab] = useState<'invoices' | 'ledger' | 'gateways'>('invoices')
  const [status, setStatus] = useState<Status>('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Invoice | null>(null)
  const [creating, setCreating] = useState(false)
  const [refunded, setRefunded] = useState<Record<string, number>>({})
  const [ledgerKey, setLedgerKey] = useState(0)

  const scoped = useMemo(() => {
    const all = invs.data ?? []
    if (!isProvider) return all
    return all.filter((i) => i.items.some((x) => x.label.includes('Ananya')) || patientOf(i.patientId)?.provider === 'p1')
  }, [invs.data, isProvider])

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return scoped
      .filter((i) => status === 'all' || i.status === status)
      .filter((i) => !s || (i.id + patientName(i.patientId) + (i.gateway ?? '') + (i.method ?? '') + i.items.map((x) => x.label).join(' ')).toLowerCase().includes(s))
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [scoped, status, q])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: scoped.length }
    scoped.forEach((i) => (c[i.status] = (c[i.status] ?? 0) + 1))
    return c
  }, [scoped])

  const update = (inv: Invoice) => {
    invs.setData((d) => d?.map((x) => (x.id === inv.id ? inv : x)))
    setOpen(inv)
    setLedgerKey((k) => k + 1)
  }

  // Nurses get a view-only list of payment status: no amounts, totals, revenue or payment actions.
  const tabs = [
    { id: 'invoices' as const, label: isTeam ? 'Payment status' : 'Invoices', count: scoped.length },
    ...(isTeam ? [] : [{ id: 'ledger' as const, label: 'Credits & refunds' }]),
    ...(isAdmin ? [{ id: 'gateways' as const, label: 'Payment gateways' }] : []),
  ]

  return (
    <div>
      <PageHeader
        eyebrow="Commerce"
        title={isProvider ? 'Earnings & billing' : isTeam ? 'Billing & payment status' : 'Billing & payments'}
        subtitle={isProvider ? 'Your consultation earnings, upcoming payout and invoices raised for your patients.' : isTeam ? 'See whether each patient’s visit is paid, awaiting payment or refunded. Payments are taken by the billing counter or online by the patient.' : 'Revenue, invoices, refunds and payment gateways across all Meridian locations.'}
        actions={isTeam ? <Badge tone="neutral"><Eye className="size-3" /> View only</Badge> : (
          <>
            {isAdmin && <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => exportCsv(rows)}>Export</Button>}
            <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Create invoice</Button>
          </>
        )}
      />

      {isProvider && <ProviderEarnings />}
      {isTeam && <StatusSummary counts={counts} loading={invs.loading} active={status} onPick={setStatus} />}
      {isAdmin && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-up">
            {kpis.loading || !kpis.data ? Array.from({ length: 4 }).map((_, i) => <Card key={i} className="p-5"><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-32 mt-4" /><Skeleton className="h-3 w-20 mt-3" /></Card>) : (
              <>
                <Stat label="Collected MTD" value={`Rs. ${compact(kpis.data.collectedMtd)}`} icon={<Wallet />} delta={{ value: kpis.data.collectedDelta, up: true }} hint="vs last month" />
                <Stat label="Outstanding" value={`Rs. ${compact(kpis.data.outstanding)}`} icon={<Receipt />} tone="warning" hint={`${kpis.data.overdueCount} invoices overdue`} />
                <Stat label="Refunds MTD" value={money(kpis.data.refunds)} icon={<Undo2 />} tone="danger" delta={{ value: '0.8%', up: false, good: true }} hint={`${kpis.data.refundCount} refunds`} />
                <Stat label="Membership credits used" value={`Rs. ${compact(kpis.data.creditsUsed)}`} icon={<Gift />} tone="ai" hint={`${kpis.data.creditMembers} members`} />
              </>
            )}
          </div>
          <div className="grid lg:grid-cols-3 gap-4 mt-4 animate-fade-up">
            <Card className="lg:col-span-2">
              <CardHeader title="Revenue by service line" subtitle="Last 12 months · all locations" icon={<ArrowUpRight />} action={<Badge tone="success">+18.2% YoY</Badge>} />
              <div className="flex flex-wrap gap-4 px-5 text-[12.5px] text-muted">
                {SERIES.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: s.color }} />{s.name}</span>)}
              </div>
              <div className="h-[280px] px-2 pb-3 pt-2">
                {revenue.loading ? <Skeleton className="h-full mx-3 rounded-xl" /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={revenue.data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                      <defs>
                        {SERIES.map((s) => (
                          <linearGradient key={s.key} id={`rv-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={s.color} stopOpacity={0.35} />
                            <stop offset="100%" stopColor={s.color} stopOpacity={0.04} />
                          </linearGradient>
                        ))}
                      </defs>
                      <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
                      <XAxis dataKey="month" tick={axis} axisLine={false} tickLine={false} />
                      <YAxis tick={axis} axisLine={false} tickLine={false} width={52} tickFormatter={(v) => `${(v / 1000).toFixed(1)}M`} />
                      <Tooltip content={<ChartTip fmt={kfmt} />} />
                      {SERIES.map((s) => <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stackId="1" stroke={s.color} strokeWidth={1.6} fill={`url(#rv-${s.key})`} />)}
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>
            <PaymentMix onOpenGateways={() => setTab('gateways')} />
          </div>
        </>
      )}

      <Card className="mt-6 animate-fade-up">
        <Tabs className="px-3" tabs={tabs} value={tab} onChange={setTab} />
        {tab === 'invoices' && (
          <>
            <div className="flex flex-col md:flex-row md:items-center gap-3 justify-between px-5 py-4">
              <div className="flex gap-1.5 overflow-x-auto scroll-thin -mx-1 px-1">
                {STATUS_TABS.map((s) => (
                  <button key={s.id} onClick={() => setStatus(s.id)} className={cn('h-8 px-3 rounded-lg text-[13px] font-medium whitespace-nowrap transition cursor-pointer inline-flex items-center gap-1.5', status === s.id ? 'bg-panel text-white' : 'text-muted hover:text-ink hover:bg-stone-100')}>
                    {s.label}<span className={cn('text-[11px] tabular-nums', status === s.id ? 'text-white/60' : 'text-stone-400')}>{counts[s.id] ?? 0}</span>
                  </button>
                ))}
              </div>
              <Input icon={<Search />} placeholder={isTeam ? 'Search patient, invoice or service…' : 'Search invoice, patient, gateway…'} value={q} onChange={(e) => setQ(e.target.value)} className="md:w-72" />
            </div>
            {invs.loading ? <SkeletonRows rows={6} /> : rows.length === 0 ? (
              <EmptyState icon={<Receipt />} title="No invoices match" body="Try a different status or clear the search to see all invoices." action={<Button variant="secondary" onClick={() => { setQ(''); setStatus('all') }}>Clear filters</Button>} />
            ) : isTeam ? (
              <StatusTable rows={rows} onOpen={setOpen} />
            ) : (
              <Table head={['Invoice', 'Patient', 'Date', 'Amount', 'Status', 'Gateway', 'Method', '']}>
                {rows.map((i) => {
                  const p = patientOf(i.patientId)
                  const refundAmt = refunded[i.id]
                  return (
                    <tr key={i.id} onClick={() => setOpen(i)} className="hover:bg-stone-50/70 cursor-pointer transition group">
                      <Td><div className="font-medium text-ink tabular-nums">{i.id}</div><div className="text-[12px] text-muted truncate max-w-[220px]">{i.items[0]?.label}{i.items.length > 1 && ` +${i.items.length - 1}`}</div></Td>
                      <Td>
                        <div className="flex items-center gap-2.5 min-w-[180px]">
                          <Avatar name={patientName(i.patientId)} size={30} />
                          <div><div className="font-medium text-ink">{patientName(i.patientId)}</div><div className="text-[12px] text-muted">{p?.mrn}{p?.membership && <span className="text-brand-700"> · {p.membership}</span>}</div></div>
                        </div>
                      </Td>
                      <Td className="text-muted whitespace-nowrap">{fmtDate(i.date)}</Td>
                      <Td className="tabular-nums font-medium whitespace-nowrap">{money(invoiceTotal(i))}{i.discount > 0 && <div className="text-[11.5px] text-emerald-700 font-normal">−{money(i.discount)} discount</div>}</Td>
                      <Td>
                        <StatusBadge status={i.status} />
                        {refundAmt !== undefined && refundAmt < invoiceTotal(i) && <div className="text-[11.5px] text-muted mt-1">Partial · {money(refundAmt)}</div>}
                      </Td>
                      <Td>{i.gateway ? <span className="flex items-center gap-2 whitespace-nowrap"><GatewayMark name={i.gateway} size={22} />{i.gateway}</span> : <span className="text-stone-400">—</span>}</Td>
                      <Td className="text-muted whitespace-nowrap">{i.method ?? 'Awaiting payment'}</Td>
                      <Td className="text-right">
                        <ChevronRight className="size-4 text-stone-300 group-hover:text-ink transition inline" />
                      </Td>
                    </tr>
                  )
                })}
              </Table>
            )}
          </>
        )}
        {tab === 'ledger' && !isTeam && <Ledger key={ledgerKey} />}
        {tab === 'gateways' && <Gateways />}
      </Card>

      <Mounted value={open}>{(open, isOpen) => isTeam
        ? <StatusDrawer open={isOpen} inv={open} onClose={() => setOpen(null)} />
        : <InvoiceDrawer open={isOpen} inv={open} refundedAmount={refunded[open.id]} onClose={() => setOpen(null)} onUpdate={update} onRefunded={(id, amt) => setRefunded((m) => ({ ...m, [id]: amt }))} canRefund={!isProvider} />}</Mounted>
      {!isTeam && <CreateInvoiceModal open={creating} onClose={() => setCreating(false)} onCreated={(inv) => { invs.setData((d) => [inv, ...(d ?? [])]); setStatus('all'); setCreating(false); setOpen(inv) }} />}
    </div>
  )
}

const SERIES = [
  { key: 'inPerson', name: 'In-person', color: 'var(--brand)' },
  { key: 'video', name: 'Video', color: '#6d5dfc' },
  { key: 'rpm', name: 'RPM', color: '#f5a524' },
  { key: 'text', name: 'Text', color: '#94a3b8' },
]

function exportCsv(rows: Invoice[]) {
  const head = ['Invoice', 'Patient', 'Date', 'Subtotal', 'Discount', 'Tax', 'Total', 'Status', 'Gateway', 'Method']
  const lines = rows.map((i) => [i.id, patientName(i.patientId), fmtDate(i.date), invoiceSubtotal(i), i.discount, i.tax, invoiceTotal(i), i.status, i.gateway ?? '', i.method ?? ''].map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
  const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `invoices-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

// ---------------------------------------------------------------------------
function PaymentMix({ onOpenGateways }: { onOpenGateways: () => void }) {
  const g = useAsync(() => billing.gateways(), [])
  const live = (g.data ?? []).filter((x) => x.volume > 0)
  const total = live.reduce((s, x) => s + x.volume, 0)
  return (
    <Card>
      <CardHeader title="Payment mix" subtitle="Share of collections by gateway · MTD" icon={<CreditCard />} />
      <div className="px-5 pb-5 space-y-3.5">
        {g.loading ? <SkeletonRows rows={4} /> : live.map((x) => (
          <div key={x.id}>
            <div className="flex items-center justify-between text-[13px] mb-1.5">
              <span className="flex items-center gap-2 font-medium"><GatewayMark name={x.name} color={x.color} size={20} />{x.name}</span>
              <span className="tabular-nums text-muted">{money(x.volume)} · <span className="text-ink font-medium">{Math.round((x.volume / total) * 100)}%</span></span>
            </div>
            <div className="h-1.5 rounded-full bg-stone-100 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${(x.volume / total) * 100}%`, background: x.color }} /></div>
          </div>
        ))}
        <div className="flex items-center justify-between pt-3 border-t border-line">
          <span className="text-[12.5px] text-muted">Offline (cash · cheque · POS) <span className="text-ink font-medium tabular-nums">Rs. 7.6 L</span></span>
          <Button size="sm" variant="ghost" onClick={onOpenGateways}>Manage <ChevronRight className="size-3.5" /></Button>
        </div>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
function ProviderEarnings() {
  const e = useAsync(() => billing.providerEarnings(), [])
  if (e.loading || !e.data) return <div className="grid lg:grid-cols-3 gap-4"><Skeleton className="h-56 rounded-2xl lg:col-span-2" /><Skeleton className="h-56 rounded-2xl" /></div>
  const d = e.data
  const growth = ((d.mtd - d.lastMonth) / d.lastMonth) * 100
  const splitTotal = d.split.reduce((s, x) => s + x.value, 0)
  const colors = ['#6d5dfc', 'var(--brand)', '#94a3b8', '#f5a524']
  return (
    <div className="grid lg:grid-cols-3 gap-4 animate-fade-up">
      <div className="lg:col-span-2 relative overflow-hidden rounded-2xl bg-panel text-white p-6 grain">
        <div className="relative flex flex-col sm:flex-row sm:items-start justify-between gap-6">
          <div>
            <div className="text-[12px] uppercase tracking-[0.14em] text-white/50 font-semibold">Your earnings · this month</div>
            <div className="font-display text-[44px] leading-none mt-3 tabular-nums">{money(d.mtd)}</div>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-[13px]">
              <span className="text-emerald-300 font-semibold">▲ {growth.toFixed(1)}%</span><span className="text-white/50">vs {money(d.lastMonth)} last month</span>
            </div>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-1 gap-3 sm:text-right text-[13px]">
            <div><div className="text-white/50">Next payout</div><div className="font-semibold mt-0.5">{fmtDate(d.payoutDate, { day: 'numeric', month: 'short' })} · {money(d.pendingPayout)}</div></div>
            <div><div className="text-white/50">Consults</div><div className="font-semibold mt-0.5 tabular-nums">{d.consults}</div></div>
            <div><div className="text-white/50">Avg. fee</div><div className="font-semibold mt-0.5 tabular-nums">{money(d.avgFee)}</div></div>
          </div>
        </div>
        <div className="relative h-28 mt-4 -mx-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={d.daily} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
              <defs><linearGradient id="earn" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--brand)" stopOpacity={0.6} /><stop offset="100%" stopColor="var(--brand)" stopOpacity={0} /></linearGradient></defs>
              <Tooltip content={<ChartTip fmt={money} />} />
              <Area type="monotone" dataKey="value" name="Earned" stroke="var(--brand)" strokeWidth={2} fill="url(#earn)" style={{ filter: 'brightness(1.5)' }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      <Card>
        <CardHeader title="Earnings by service" subtitle="Month to date, after platform fee" icon={<Wallet />} />
        <div className="px-5 pb-5 space-y-4">
          {d.split.map((s, i) => (
            <div key={s.name}>
              <div className="flex justify-between text-[13px] mb-1.5"><span className="font-medium">{s.name}</span><span className="tabular-nums text-muted">{money(s.value)}</span></div>
              <div className="h-2 rounded-full bg-stone-100 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${(s.value / splitTotal) * 100}%`, background: colors[i] }} /></div>
            </div>
          ))}
          <p className="text-[12px] text-muted pt-2 border-t border-line">Payouts settle to your registered bank account every Monday. Platform fee 12% is already deducted.</p>
        </div>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Nurse view: payment status only. Counts of visits by status, never amounts.
const STATUS_TILES: { id: Exclude<Status, 'all'>; label: string; hint: string; icon: ReactNode; tone: string }[] = [
  { id: 'paid', label: 'Paid', hint: 'Settled in full', icon: <CheckCircle2 />, tone: 'bg-emerald-50 text-emerald-700' },
  { id: 'due', label: 'Awaiting payment', hint: 'Link sent or pay at counter', icon: <Clock />, tone: 'bg-amber-50 text-amber-700' },
  { id: 'overdue', label: 'Overdue', hint: 'Past the due date', icon: <AlertCircle />, tone: 'bg-rose-50 text-rose-700' },
  { id: 'partial', label: 'Part paid', hint: 'Balance still open', icon: <Receipt />, tone: 'bg-sky-50 text-sky-700' },
  { id: 'refunded', label: 'Refunded', hint: 'Returned to the patient', icon: <Undo2 />, tone: 'bg-stone-100 text-stone-700' },
]
const STATUS_TEXT: Record<Invoice['status'], string> = { paid: 'Paid', due: 'Awaiting payment', overdue: 'Overdue', partial: 'Part paid', refunded: 'Refunded' }

function StatusSummary({ counts, loading, active, onPick }: { counts: Record<string, number>; loading: boolean; active: Status; onPick: (s: Status) => void }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 animate-fade-up">
      {STATUS_TILES.map((t) => (
        <button key={t.id} type="button" onClick={() => onPick(active === t.id ? 'all' : t.id)} aria-pressed={active === t.id}
          className={cn('text-left rounded-2xl border bg-surface p-4 transition cursor-pointer hover:border-stone-300', active === t.id ? 'border-brand ring-2 ring-brand/15' : 'border-line')}>
          <span className={cn('size-8 rounded-lg grid place-items-center [&>svg]:size-4', t.tone)}>{t.icon}</span>
          <div className="mt-3 text-[13px] font-medium text-muted">{t.label}</div>
          {loading ? <Skeleton className="h-7 w-10 mt-1" /> : <div className="font-display text-[26px] font-semibold leading-tight tabular-nums">{counts[t.id] ?? 0}</div>}
          <div className="text-[11.5px] text-muted mt-0.5">{t.hint}</div>
        </button>
      ))}
    </div>
  )
}

function StatusTable({ rows, onOpen }: { rows: Invoice[]; onOpen: (i: Invoice) => void }) {
  return (
    <Table head={['Patient', 'Visit', 'Date', 'Payment status', 'Paid via', '']}>
      {rows.map((i) => {
        const p = patientOf(i.patientId)
        return (
          <tr key={i.id} onClick={() => onOpen(i)} className="hover:bg-stone-50/70 cursor-pointer transition group">
            <Td>
              <div className="flex items-center gap-2.5 min-w-[180px]">
                <Avatar name={patientName(i.patientId)} size={30} />
                <div><div className="font-medium text-ink">{patientName(i.patientId)}</div><div className="text-[12px] text-muted tabular-nums">{p?.mrn} · {i.id}</div></div>
              </div>
            </Td>
            <Td><div className="text-[13px] truncate max-w-[260px]">{i.items[0]?.label}</div>{i.items.length > 1 && <div className="text-[12px] text-muted">+{i.items.length - 1} more item{i.items.length > 2 ? 's' : ''}</div>}</Td>
            <Td className="text-muted whitespace-nowrap">{fmtDate(i.date)}</Td>
            <Td><StatusBadge status={i.status} /></Td>
            <Td className="text-muted whitespace-nowrap text-[13px]">{i.method ?? '—'}</Td>
            <Td className="text-right"><ChevronRight className="size-4 text-stone-300 group-hover:text-ink transition inline" /></Td>
          </tr>
        )
      })}
    </Table>
  )
}

function StatusDrawer({ open, inv, onClose }: { open: boolean; inv: Invoice; onClose: () => void }) {
  const p = patientOf(inv.patientId)
  const settled = inv.status === 'paid' || inv.status === 'refunded'
  return (
    <Drawer open={open} onClose={onClose} width={480} title={<span className="flex items-center gap-2">{patientName(inv.patientId)} <StatusBadge status={inv.status} /></span>} subtitle={`${p?.mrn ?? ''} · ${inv.id} · ${fmtDate(inv.date)}`}
      footer={<Button variant="secondary" className="ml-auto" onClick={onClose}>Close</Button>}>
      <div className="space-y-5">
        <div className={cn('rounded-2xl p-4 flex items-start gap-3', settled ? 'bg-emerald-50/70 text-emerald-900' : inv.status === 'overdue' ? 'bg-rose-50/70 text-rose-900' : 'bg-amber-50/70 text-amber-900')}>
          {settled ? <CheckCircle2 className="size-5 shrink-0 mt-0.5" /> : <Clock className="size-5 shrink-0 mt-0.5" />}
          <div>
            <div className="font-semibold text-[14.5px]">{STATUS_TEXT[inv.status]}</div>
            <div className="text-[13px] opacity-80 mt-0.5">
              {inv.status === 'paid' ? `Paid${inv.method ? ` via ${inv.method}` : ''}. Nothing to collect.`
                : inv.status === 'refunded' ? 'The payment was returned to the patient’s original payment method.'
                  : inv.status === 'partial' ? 'Part of this bill is paid. Send the patient to the billing counter for the rest.'
                    : inv.status === 'overdue' ? 'Past its due date. Send the patient to the billing counter, or they can pay from the payment link.'
                      : 'A payment link has been sent. The patient can pay online or at the billing counter.'}
            </div>
          </div>
        </div>
        <div>
          <div className="text-[12px] uppercase tracking-wider text-muted font-semibold mb-2">Visit</div>
          <ul className="rounded-2xl border border-line divide-y divide-line">
            {inv.items.map((x, k) => <li key={k} className="px-4 py-3 text-[13.5px]">{x.label}</li>)}
          </ul>
        </div>
        <div className="grid grid-cols-2 gap-3 text-[13px]">
          <div className="rounded-xl bg-stone-50 border border-line p-3"><div className="text-[12px] text-muted">Billed on</div><div className="font-medium mt-0.5">{fmtDate(inv.date)}</div></div>
          <div className="rounded-xl bg-stone-50 border border-line p-3"><div className="text-[12px] text-muted">Paid via</div><div className="font-medium mt-0.5">{inv.method ?? (settled ? '—' : 'Not yet paid')}</div></div>
        </div>
        <p className="text-[12px] text-muted flex items-start gap-1.5"><Eye className="size-3.5 shrink-0 mt-0.5" /> View only. Amounts, payments and refunds are handled by the billing team.</p>
      </div>
    </Drawer>
  )
}

// ---------------------------------------------------------------------------
function FakeQr({ seed, size = 84 }: { seed: string; size?: number }) {
  const n = 21
  let h = 2166136261
  const cells: boolean[] = []
  for (let i = 0; i < n * n; i++) { h ^= seed.charCodeAt(i % seed.length) + i; h = Math.imul(h, 16777619) >>> 0; cells.push((h & 7) < 3) }
  const finder = (x: number, y: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7)
  const c = size / n
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="rounded-md">
      <rect width={size} height={size} fill="#fff" />
      {cells.map((on, i) => { const x = i % n, y = Math.floor(i / n); return on && !finder(x, y) ? <rect key={i} x={x * c} y={y * c} width={c} height={c} fill="#0b1d26" /> : null })}
      {[[0, 0], [n - 7, 0], [0, n - 7]].map(([x, y]) => (
        <g key={`${x}${y}`}>
          <rect x={x * c} y={y * c} width={7 * c} height={7 * c} fill="#0b1d26" />
          <rect x={(x + 1) * c} y={(y + 1) * c} width={5 * c} height={5 * c} fill="#fff" />
          <rect x={(x + 2) * c} y={(y + 2) * c} width={3 * c} height={3 * c} fill="#0b1d26" />
        </g>
      ))}
    </svg>
  )
}

function InvoiceDoc({ inv, refundedAmount }: { inv: Invoice; refundedAmount?: number }) {
  const { brand } = useBrand()
  const p = patientOf(inv.patientId)
  const sub = invoiceSubtotal(inv)
  const total = invoiceTotal(inv)
  const paid = paidAmount(inv)
  const bal = balanceOf(inv)
  const due = new Date(new Date(inv.date).getTime() + 7 * 86400000).toISOString()
  const stamp = inv.status === 'paid' ? 'PAID' : inv.status === 'refunded' ? 'REFUNDED' : inv.status === 'overdue' ? 'OVERDUE' : null
  return (
    <div id="invoice-print" className="relative rounded-2xl border border-line bg-surface overflow-hidden">
      <div className="h-1.5 bg-brand" />
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandMark size={42} />
            <div>
              <div className="font-semibold text-ink leading-tight">{brand.name}</div>
              <div className="text-[12px] text-muted">{ORG.locations[0].address} · {brand.domain}</div>
              <div className="text-[11.5px] text-muted">PAN 604 118 772 · Reg. 2214/067</div>
            </div>
          </div>
          <div className="text-right">
            <div className="font-display text-2xl text-ink">Invoice</div>
            <div className="text-[12.5px] text-muted tabular-nums">{inv.id}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-6 text-[13px]">
          <div className="col-span-2 sm:col-span-1">
            <div className="text-[11px] uppercase tracking-wider text-muted font-semibold mb-1">Billed to</div>
            <div className="font-medium text-ink">{patientName(inv.patientId)}</div>
            <div className="text-muted">{p?.mrn} · {p?.city}</div>
            <div className="text-muted">{p?.phone}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-muted font-semibold mb-1">Issued</div>
            <div className="text-ink">{fmtDate(inv.date)}</div>
            <div className="text-[11px] uppercase tracking-wider text-muted font-semibold mt-2 mb-1">Due</div>
            <div className={cn(inv.status === 'overdue' ? 'text-rose-600 font-medium' : 'text-ink')}>{fmtDate(due)}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-muted font-semibold mb-1">Status</div>
            <StatusBadge status={inv.status} />
            {p?.membership && <><div className="text-[11px] uppercase tracking-wider text-muted font-semibold mt-2 mb-1">Membership</div><div className="text-brand-700 font-medium">{p.membership}</div></>}
          </div>
        </div>

        <table className="w-full mt-6 text-[13.5px]">
          <thead><tr className="text-[11px] uppercase tracking-wider text-muted border-b border-line"><th className="text-left font-semibold py-2">Description</th><th className="text-right font-semibold py-2 w-12">Qty</th><th className="text-right font-semibold py-2 w-28">Amount</th></tr></thead>
          <tbody>
            {inv.items.map((it, i) => (
              <tr key={i} className="border-b border-line/70"><td className="py-2.5 text-ink">{it.label}</td><td className="py-2.5 text-right text-muted">1</td><td className="py-2.5 text-right tabular-nums">{money(it.amount)}</td></tr>
            ))}
          </tbody>
        </table>

        <div className="flex flex-col sm:flex-row justify-between gap-6 mt-4">
          <div className="flex items-center gap-3 order-2 sm:order-1">
            {bal > 0 ? (
              <>
                <FakeQr seed={inv.id} />
                <div className="text-[12px] text-muted max-w-[160px]">Scan with eSewa, Khalti, Fonepay or any UPI app to pay <span className="text-ink font-medium">{money(bal)}</span></div>
              </>
            ) : (
              <div className="text-[12px] text-muted max-w-[220px]">{inv.method ? <>Paid via <span className="text-ink font-medium">{inv.method}</span>{inv.gateway && ` · ${inv.gateway}`}</> : 'Thank you for choosing ' + brand.short + '.'}</div>
            )}
          </div>
          <dl className="sm:w-64 text-[13.5px] space-y-1.5 order-1 sm:order-2">
            <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular-nums">{money(sub)}</dd></div>
            {inv.discount > 0 && <div className="flex justify-between text-emerald-700"><dt>{p?.membership ? `${p.membership} discount` : 'Discount'}</dt><dd className="tabular-nums">−{money(inv.discount)}</dd></div>}
            <div className="flex justify-between"><dt className="text-muted">Tax {inv.tax === 0 && '(exempt)'}</dt><dd className="tabular-nums">{money(inv.tax)}</dd></div>
            <div className="flex justify-between pt-2 mt-1 border-t border-line font-semibold text-[15px]"><dt>Total</dt><dd className="tabular-nums">{money(total)}</dd></div>
            {paid > 0 && <div className="flex justify-between text-muted"><dt>Paid</dt><dd className="tabular-nums">−{money(paid)}</dd></div>}
            {inv.status === 'refunded' && <div className="flex justify-between text-muted"><dt>Refunded</dt><dd className="tabular-nums">{money(refundedAmount ?? total)}</dd></div>}
            <div className="flex justify-between font-semibold"><dt>Balance due</dt><dd className={cn('tabular-nums', bal > 0 ? 'text-amber-700' : 'text-emerald-700')}>{money(bal)}</dd></div>
          </dl>
        </div>
        <p className="text-[11px] text-muted mt-6 pt-4 border-t border-dashed border-line">Healthcare services are exempt from VAT under the Value Added Tax Act. This is a computer-generated invoice and does not require a signature. Queries: billing@{brand.domain}</p>
      </div>
      {stamp && <div className={cn('absolute top-24 right-6 rotate-[-12deg] border-2 rounded-lg px-3 py-1 font-bold tracking-[0.2em] text-sm opacity-70 pointer-events-none', stamp === 'PAID' ? 'border-emerald-500 text-emerald-600' : stamp === 'OVERDUE' ? 'border-rose-500 text-rose-600' : 'border-stone-400 text-stone-500')}>{stamp}</div>}
    </div>
  )
}

function InvoiceDrawer({ open, inv, onClose, onUpdate, onRefunded, refundedAmount, canRefund }: { open: boolean; inv: Invoice; onClose: () => void; onUpdate: (i: Invoice) => void; onRefunded: (id: string, amt: number) => void; refundedAmount?: number; canRefund: boolean }) {
  const toast = useToast()
  const [modal, setModal] = useState<null | 'link' | 'offline' | 'refund' | 'credit'>(null)
  const [pdf, setPdf] = useState(false)
  const bal = balanceOf(inv)
  const downloadPdf = async () => {
    setPdf(true)
    toast.info(`Generating ${inv.id}.pdf…`)
    await new Promise((r) => setTimeout(r, 1100))
    setPdf(false)
    toast.success(`${inv.id}.pdf saved to Downloads`)
  }
  return (
    <Drawer open={open} onClose={onClose} width={640} title={<span className="flex items-center gap-2">{inv.id} <StatusBadge status={inv.status} /></span>} subtitle={`${patientName(inv.patientId)} · ${fmtDate(inv.date)}`}
      footer={
        <div className="flex flex-wrap gap-2 w-full justify-between">
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" icon={<Download className="size-4" />} loading={pdf} onClick={downloadPdf}>PDF</Button>
            <Button variant="secondary" size="sm" icon={<Printer className="size-4" />} onClick={() => window.print()}>Print</Button>
          </div>
          <div className="flex gap-2">
            {canRefund && (inv.status === 'paid' || inv.status === 'partial') && <Button variant="ghost" size="sm" icon={<Undo2 className="size-4" />} onClick={() => setModal('refund')}>Refund</Button>}
            {bal > 0 && <Button size="sm" icon={<Banknote className="size-4" />} onClick={() => setModal('offline')}>Record payment</Button>}
          </div>
        </div>
      }>
      <style>{`@media print { body * { visibility: hidden !important; } #invoice-print, #invoice-print * { visibility: visible !important; } #invoice-print { position: fixed; inset: 0; border: 0; } }`}</style>
      {bal > 0 && (
        <div className="grid grid-cols-3 gap-2 mb-5">
          <ActionTile icon={<Smartphone />} label="Payment link" sub="SMS · WhatsApp · email" onClick={() => setModal('link')} />
          <ActionTile icon={<Banknote />} label="Offline payment" sub="Cash · cheque · POS" onClick={() => setModal('offline')} />
          <ActionTile icon={<Gift />} label="Apply credit" sub="Membership balance" onClick={() => setModal('credit')} />
        </div>
      )}
      <InvoiceDoc inv={inv} refundedAmount={refundedAmount} />
      <div className="mt-5">
        <div className="text-[12px] uppercase tracking-wider text-muted font-semibold mb-2">Activity</div>
        <ol className="space-y-3 text-[13px]">
          {[
            { t: 'Invoice issued', s: `by ${inv.items[0]?.label.includes('Dr.') ? 'consultation workflow' : 'Front desk'} · ${fmtDate(inv.date)}`, on: true },
            ...(inv.discount > 0 ? [{ t: `Discount applied · ${money(inv.discount)}`, s: 'Membership rule matched automatically', on: true }] : []),
            ...(inv.method ? [{ t: `Payment received · ${inv.method}`, s: inv.gateway === 'Offline' ? 'Recorded at front desk' : `Captured by ${inv.gateway}`, on: true }] : [{ t: 'Awaiting payment', s: 'Reminder scheduled for 9:00 AM tomorrow', on: false }]),
            ...(inv.status === 'refunded' ? [{ t: `Refund processed · ${money(refundedAmount ?? invoiceTotal(inv))}`, s: 'To original payment method · 3–5 business days', on: true }] : []),
          ].map((e, i) => (
            <li key={i} className="flex gap-3">
              <span className={cn('mt-1.5 size-2 rounded-full shrink-0', e.on ? 'bg-brand' : 'bg-stone-300')} />
              <div><div className="font-medium text-ink">{e.t}</div><div className="text-muted text-[12px]">{e.s}</div></div>
            </li>
          ))}
        </ol>
      </div>
      <PaymentLinkModal open={modal === 'link'} inv={inv} onClose={() => setModal(null)} />
      <OfflinePaymentModal open={modal === 'offline'} inv={inv} onClose={() => setModal(null)} onDone={(i) => { setModal(null); onUpdate(i) }} />
      <RefundModal open={modal === 'refund'} inv={inv} onClose={() => setModal(null)} onDone={(i, amt) => { setModal(null); onRefunded(i.id, amt); onUpdate(i) }} />
      <CreditModal open={modal === 'credit'} inv={inv} onClose={() => setModal(null)} onDone={(i) => { setModal(null); onUpdate(i) }} />
    </Drawer>
  )
}

function ActionTile({ icon, label, sub, onClick }: { icon: ReactNode; label: string; sub: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="text-left rounded-xl border border-line p-3 hover:border-brand-200 hover:bg-brand-50/60 transition cursor-pointer group">
      <span className="size-8 rounded-lg bg-brand-50 text-brand grid place-items-center [&>svg]:size-4 group-hover:bg-surface">{icon}</span>
      <div className="text-[13px] font-medium mt-2">{label}</div>
      <div className="text-[11.5px] text-muted">{sub}</div>
    </button>
  )
}

// ---------------------------------------------------------------------------
function PaymentLinkModal({ open, inv, onClose }: { open: boolean; inv: Invoice; onClose: () => void }) {
  const p = patientOf(inv.patientId)
  const [ch, setCh] = useState<'sms' | 'whatsapp' | 'email'>('whatsapp')
  const [to, setTo] = useState('')
  const [sent, setSent] = useState<string | null>(null)
  const toast = useToast()
  const dest = to || (ch === 'email' ? p?.email ?? '' : p?.phone ?? '')
  const [send, sending] = useAction(billing.sendPaymentLink, { success: (r) => `Payment link sent via ${r.channel === 'whatsapp' ? 'WhatsApp' : r.channel.toUpperCase().replace('EMAIL', 'email')} to ${r.to}` })
  const close = () => { setSent(null); setTo(''); onClose() }
  return (
    <Modal open={open} onClose={close} title="Send payment link" subtitle={`${money(balanceOf(inv))} · ${inv.id}`}
      footer={sent ? <Button onClick={close}>Done</Button> : <><Button variant="ghost" onClick={close}>Cancel</Button><Button loading={sending} icon={<Zap className="size-4" />} disabled={!dest} onClick={async () => { const r = await send(inv.id, ch, dest); setSent(r.link) }}>Send link</Button></>}>
      <div className="space-y-4">
        <Segmented value={ch} onChange={(v) => { setCh(v); setTo('') }} options={[{ id: 'whatsapp', label: <><MessageCircle className="size-3.5" />WhatsApp</> }, { id: 'sms', label: <><Smartphone className="size-3.5" />SMS</> }, { id: 'email', label: <><Mail className="size-3.5" />Email</> }]} />
        <Field label={ch === 'email' ? 'Email address' : 'Mobile number'}><Input value={dest} onChange={(e) => setTo(e.target.value)} /></Field>
        <div className="rounded-2xl bg-stone-100 p-4">
          <div className={cn('max-w-[320px] rounded-2xl rounded-tl-md p-3 text-[13px] leading-relaxed shadow-xs', ch === 'whatsapp' ? 'bg-[var(--wa-out)] text-[var(--wa-ink)]' : 'bg-surface')}>
            Namaste {patientName(inv.patientId).split(' ')[0]}, your invoice {inv.id} of <b>{money(balanceOf(inv))}</b> from {ORG.short} is ready. Pay securely with eSewa, Khalti, card or UPI:
            <div className="text-sky-700 underline mt-1">pay.meridian.health/i/{inv.id.slice(-5)}…</div>
            <div className={cn('text-[11px] text-right mt-1', ch === 'whatsapp' ? 'text-[var(--wa-meta-out)]' : 'text-muted')}>Link valid for 72 hours</div>
          </div>
        </div>
        {sent && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[13px] text-emerald-800">
            <CheckCircle2 className="size-4" /><span className="flex-1 truncate">{sent}</span>
            <button className="cursor-pointer" onClick={() => { navigator.clipboard?.writeText('https://' + sent); toast.success('Link copied') }}><Copy className="size-4" /></button>
          </div>
        )}
      </div>
    </Modal>
  )
}

const OFFLINE = [
  { id: 'Cash', icon: <Banknote className="size-4" />, ref: 'Receipt book no.' },
  { id: 'Cheque', icon: <FileText className="size-4" />, ref: 'Cheque no. & bank' },
  { id: 'Bank transfer', icon: <Landmark className="size-4" />, ref: 'Transaction reference' },
  { id: 'POS', icon: <CreditCard className="size-4" />, ref: 'POS approval code' },
]
function OfflinePaymentModal({ open, inv, onClose, onDone }: { open: boolean; inv: Invoice; onClose: () => void; onDone: (i: Invoice) => void }) {
  const [method, setMethod] = useState('Cash')
  const [amount, setAmount] = useState('')
  const [ref, setRef] = useState('')
  const [note, setNote] = useState('')
  const bal = balanceOf(inv)
  const amt = amount === '' ? bal : Number(amount)
  const [run, pending] = useAction(api.recordOfflinePayment, { success: `${money(amt)} recorded against ${inv.id}` })
  const meta = OFFLINE.find((o) => o.id === method)!
  const submit = async () => {
    const r = await run(inv.id, `${method}${ref ? ` · ${ref}` : ''}`)
    onDone(amt < bal ? { ...r, status: 'partial' } : r)
    setAmount(''); setRef(''); setNote('')
  }
  return (
    <Modal open={open} onClose={onClose} title="Record offline payment" subtitle={`Balance ${money(bal)} · ${patientName(inv.patientId)}`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} disabled={!(amt > 0) || amt > bal || (method !== 'Cash' && !ref)} onClick={submit}>Record {money(amt || 0)}</Button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {OFFLINE.map((o) => (
            <button key={o.id} onClick={() => setMethod(o.id)} className={cn('flex flex-col items-center gap-1.5 rounded-xl border py-3 text-[13px] font-medium transition cursor-pointer', method === o.id ? 'border-brand bg-brand-50 text-brand-700 ring-4 ring-brand/10' : 'border-line hover:border-stone-300')}>{o.icon}{o.id}</button>
          ))}
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Amount received" hint={amt < bal && amt > 0 ? `Invoice will be marked partial · ${money(bal - amt)} remains` : 'Full balance'}><Input type="number" value={amount} placeholder={String(bal)} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label={meta.ref} hint={method === 'Cash' ? 'Optional' : 'Required'}><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder={method === 'POS' ? 'e.g. 882140' : method === 'Cheque' ? 'e.g. 004417 · NIC Asia' : ''} /></Field>
        </div>
        <Field label="Note"><Textarea rows={2} className="min-h-[70px]" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Visible on the receipt" /></Field>
        <p className="text-[12px] text-muted flex items-center gap-1.5"><Building2 className="size-3.5" />Received at {ORG.locations[2].name} · counter 2 · Grace Thomas</p>
      </div>
    </Modal>
  )
}

const REASONS = ['Consultation cancelled by hospital', 'Provider unavailable', 'Duplicate charge', 'Service not rendered', 'Video call quality issue', 'Billing error', 'Goodwill gesture']
function RefundModal({ open, inv, onClose, onDone }: { open: boolean; inv: Invoice; onClose: () => void; onDone: (i: Invoice, amt: number) => void }) {
  const total = paidAmount(inv)
  const [mode, setMode] = useState<'full' | 'partial'>('full')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState(REASONS[0])
  const [note, setNote] = useState('')
  const amt = mode === 'full' ? total : Number(amount)
  const [run, pending] = useAction(async () => {
    const r = await api.refund(inv.id)
    await billing.logRefund({ invoiceId: inv.id, patientId: inv.patientId, amount: amt, reason: note ? `${reason} — ${note}` : reason, by: 'You', method: inv.method ?? 'Original method' })
    return r
  }, { success: `Refund of ${money(amt || 0)} initiated to ${inv.method ?? 'original method'}` })
  return (
    <Modal open={open} onClose={onClose} title="Issue refund" subtitle={`${inv.id} · paid ${money(total)} via ${inv.method ?? '—'}`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" loading={pending} disabled={!(amt > 0) || amt > total} onClick={async () => { const r = await run(); onDone(r, amt) }}>Refund {money(amt || 0)}</Button></>}>
      <div className="space-y-4">
        <Segmented value={mode} onChange={setMode} options={[{ id: 'full', label: 'Full refund' }, { id: 'partial', label: 'Partial amount' }]} />
        {mode === 'partial' && <Field label="Refund amount" hint={`Up to ${money(total)}`}><Input type="number" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></Field>}
        <Field label="Reason"><Select value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</Select></Field>
        <Field label="Internal note"><Textarea rows={2} className="min-h-[70px]" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Recorded in the audit log" /></Field>
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-[12.5px] text-amber-900">Refunds go back to the original payment method ({inv.gateway ?? 'gateway'}) and typically settle in 3–5 business days. This action is recorded in the audit trail.</div>
      </div>
    </Modal>
  )
}

function CreditModal({ open, inv, onClose, onDone }: { open: boolean; inv: Invoice; onClose: () => void; onDone: (i: Invoice) => void }) {
  const p = patientOf(inv.patientId)
  const available = p?.membership ? 4000 : 0
  const bal = balanceOf(inv)
  const [amount, setAmount] = useState('')
  const amt = amount === '' ? Math.min(available, bal) : Number(amount)
  const [run, pending] = useAction(() => billing.applyCredit(inv, amt, `${p?.membership ?? 'Wallet'} credit applied at desk`), { success: `${money(amt)} credit applied to ${inv.id}` })
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Apply membership credit" subtitle={patientName(inv.patientId)}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} disabled={!available || !(amt > 0) || amt > Math.min(available, bal)} onClick={async () => { await run(); onDone({ ...inv, discount: inv.discount + amt, status: amt >= bal ? 'paid' : inv.status, method: amt >= bal ? 'Membership credit' : inv.method, gateway: amt >= bal ? 'Internal' : inv.gateway }) }}>Apply credit</Button></>}>
      {available ? (
        <div className="space-y-4">
          <div className="rounded-2xl p-4 bg-brand-50 border border-brand-100">
            <div className="text-[12px] text-brand-700 font-semibold uppercase tracking-wider">{p?.membership}</div>
            <div className="flex items-end justify-between mt-1"><div className="font-display text-3xl tabular-nums">{money(available)}</div><div className="text-[12px] text-muted">credit balance</div></div>
            <div className="text-[12px] text-muted mt-1">+ 1 video consult credit remaining this cycle</div>
          </div>
          <Field label="Amount to apply" hint={`Invoice balance ${money(bal)}`}><Input type="number" value={amount} placeholder={String(Math.min(available, bal))} onChange={(e) => setAmount(e.target.value)} /></Field>
        </div>
      ) : <EmptyState icon={<Gift />} title="No credits available" body="This patient has no active membership or wallet balance." />}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
function CreateInvoiceModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (i: Invoice) => void }) {
  const [pid, setPid] = useState('u1')
  const [prov, setProv] = useState('p1')
  const [qty, setQty] = useState<Record<string, number>>({ s3: 1 })
  const [rule, setRule] = useState('member')
  const [tax, setTax] = useState('exempt')
  const [sendLink, setSendLink] = useState(true)
  const p = PATIENTS.find((x) => x.id === pid)!
  const provider = PROVIDERS.find((x) => x.id === prov)!
  const lines = BILLABLE_SERVICES.filter((s) => (qty[s.id] ?? 0) > 0)
  const sub = lines.reduce((s, l) => s + l.amount * qty[l.id], 0)
  const r = DISCOUNT_RULES.find((d) => d.id === rule)!
  const disc = Math.round((sub * r.pct) / 100)
  const t = TAX_OPTIONS.find((x) => x.id === tax)!
  const taxAmt = Math.round(((sub - disc) * t.pct) / 100)
  const [run, pending] = useAction(billing.createInvoice, { success: (i) => `${i.id} created${sendLink ? ` · payment link sent to ${p.phone}` : ''}` })
  const setQ = (id: string, d: number) => setQty((q) => ({ ...q, [id]: Math.max(0, (q[id] ?? 0) + d) }))
  const pickPatient = (id: string) => {
    setPid(id)
    const np = PATIENTS.find((x) => x.id === id)!
    setRule(np.membership ? 'member' : np.age >= 60 ? 'senior' : 'none')
  }
  const submit = async () => {
    const items = lines.flatMap((l) => Array.from({ length: qty[l.id] }, () => ({ label: l.id === 's1' || l.id === 's2' || l.id === 's3' ? `${l.label} — ${provider.name}` : l.label, amount: l.amount })))
    const inv = await run({ patientId: pid, items, discount: disc, tax: taxAmt })
    setQty({ s3: 1 })
    onCreated(inv)
  }
  return (
    <Modal open={open} onClose={onClose} size="xl" title="Create invoice" subtitle="Pick billable services — membership and statutory discounts are applied automatically."
      footer={<><Toggle checked={sendLink} onChange={setSendLink} /><span className="text-[13px] text-muted mr-auto">Send payment link via WhatsApp</span><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} disabled={!lines.length} onClick={submit}>Create invoice · {money(sub - disc + taxAmt)}</Button></>}>
      <div className="grid lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Patient"><Select value={pid} onChange={(e) => pickPatient(e.target.value)}>{PATIENTS.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.mrn}</option>)}</Select></Field>
            <Field label="Rendering provider"><Select value={prov} onChange={(e) => setProv(e.target.value)}>{PROVIDERS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
          </div>
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-1.5">Billable services</div>
            <div className="rounded-xl border border-line divide-y divide-line max-h-[320px] overflow-y-auto scroll-thin">
              {BILLABLE_SERVICES.map((s) => {
                const n = qty[s.id] ?? 0
                return (
                  <div key={s.id} className={cn('flex items-center gap-3 px-3.5 py-2.5 transition', n > 0 && 'bg-brand-50/50')}>
                    <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium truncate">{s.label}</div><div className="text-[12px] text-muted">{s.dept}</div></div>
                    <div className="tabular-nums text-[13px] text-muted w-20 text-right">{money(s.amount)}</div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => setQ(s.id, -1)} disabled={!n} className="size-7 grid place-items-center rounded-lg border border-line hover:bg-surface disabled:opacity-30 cursor-pointer"><Minus className="size-3.5" /></button>
                      <span className="w-6 text-center tabular-nums text-[13px] font-medium">{n}</span>
                      <button onClick={() => setQ(s.id, 1)} className="size-7 grid place-items-center rounded-lg border border-line hover:bg-surface cursor-pointer"><Plus className="size-3.5" /></button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
        <div className="lg:col-span-2 space-y-4">
          <Field label="Discount rule" hint={r.note || undefined}>
            <Select value={rule} onChange={(e) => setRule(e.target.value)}>{DISCOUNT_RULES.map((d) => <option key={d.id} value={d.id}>{d.label}{d.pct ? ` · ${d.pct}%` : ''}</option>)}</Select>
          </Field>
          {p.membership && rule === 'member' && <div className="flex items-center gap-2 text-[12.5px] rounded-xl bg-brand-50 text-brand-700 px-3 py-2"><Gift className="size-4" />{p.membership} membership detected</div>}
          <Field label="Tax"><Select value={tax} onChange={(e) => setTax(e.target.value)}>{TAX_OPTIONS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</Select></Field>
          <div className="rounded-2xl bg-stone-50 border border-line p-4 text-[13.5px] space-y-2">
            {lines.length === 0 ? <div className="text-muted text-center py-3">Add at least one service</div> : lines.map((l) => <div key={l.id} className="flex justify-between gap-3"><span className="truncate text-muted">{l.label}{qty[l.id] > 1 && ` ×${qty[l.id]}`}</span><span className="tabular-nums">{money(l.amount * qty[l.id])}</span></div>)}
            <div className="border-t border-line pt-2 flex justify-between"><span className="text-muted">Subtotal</span><span className="tabular-nums">{money(sub)}</span></div>
            {disc > 0 && <div className="flex justify-between text-emerald-700"><span>{r.label} ({r.pct}%)</span><span className="tabular-nums">−{money(disc)}</span></div>}
            <div className="flex justify-between"><span className="text-muted">Tax ({t.pct}%)</span><span className="tabular-nums">{money(taxAmt)}</span></div>
            <div className="border-t border-line pt-2 flex justify-between font-semibold text-[16px]"><span>Total</span><span className="tabular-nums">{money(sub - disc + taxAmt)}</span></div>
          </div>
        </div>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
function Ledger() {
  const l = useAsync(() => billing.ledger(), [])
  const nav = useNavigate()
  const [kind, setKind] = useState<'all' | LedgerEntry['kind']>('all')
  const data = (l.data ?? []).filter((e) => kind === 'all' || e.kind === kind)
  const refunds = (l.data ?? []).filter((e) => e.kind === 'refund')
  const credits = (l.data ?? []).filter((e) => e.kind === 'credit')
  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-5">
        <MiniStat icon={<ArrowDownLeft />} label="Refunds processed" value={money(refunds.filter((r) => r.status === 'processed').reduce((s, r) => s + r.amount, 0))} sub={`${refunds.filter((r) => r.status === 'processed').length} refunds`} />
        <MiniStat icon={<RefreshCcw />} label="Refunds pending" value={money(refunds.filter((r) => r.status === 'pending').reduce((s, r) => s + r.amount, 0))} sub="Awaiting gateway settlement" tone="warning" />
        <MiniStat icon={<Gift />} label="Credits & benefits applied" value={money(credits.reduce((s, r) => s + r.amount, 0))} sub={`${credits.length} applications`} tone="ai" />
      </div>
      <div className="px-5 pb-3"><Segmented value={kind} onChange={setKind} options={[{ id: 'all', label: 'All' }, { id: 'refund', label: 'Refunds' }, { id: 'credit', label: 'Credits' }]} /></div>
      {l.loading ? <SkeletonRows rows={5} /> : (
        <Table head={['Date', 'Type', 'Patient', 'Invoice', 'Reason', 'Method', 'Amount', 'Status']}>
          {data.map((e) => (
            <tr key={e.id} className="hover:bg-stone-50/70">
              <Td className="text-muted whitespace-nowrap">{fmtDate(e.at, { day: 'numeric', month: 'short' })}</Td>
              <Td>{e.kind === 'refund' ? <Badge tone="danger">Refund</Badge> : <Badge tone="ai">Credit</Badge>}</Td>
              <Td><button className="font-medium hover:text-brand cursor-pointer whitespace-nowrap" onClick={() => nav(`/app/patients/${e.patientId}`)}>{patientName(e.patientId)}</button></Td>
              <Td className="tabular-nums text-muted">{e.invoiceId}</Td>
              <Td className="max-w-[260px]"><div className="truncate">{e.reason}</div><div className="text-[12px] text-muted">by {e.by}</div></Td>
              <Td className="text-muted whitespace-nowrap">{e.method}</Td>
              <Td className={cn('tabular-nums font-medium whitespace-nowrap', e.kind === 'refund' ? 'text-rose-600' : 'text-emerald-700')}>{e.kind === 'refund' ? '−' : ''}{money(e.amount)}</Td>
              <Td><StatusBadge status={e.status === 'processed' ? 'completed' : e.status === 'applied' ? 'active' : 'requested'} /></Td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  )
}

function MiniStat({ icon, label, value, sub, tone = 'brand' }: { icon: ReactNode; label: string; value: string; sub: string; tone?: 'brand' | 'warning' | 'ai' }) {
  const t = { brand: 'bg-brand-50 text-brand', warning: 'bg-amber-50 text-amber-600', ai: 'bg-ai-50 text-ai' }[tone]
  return (
    <div className="rounded-xl border border-line p-4 flex items-start gap-3">
      <span className={cn('size-9 rounded-lg grid place-items-center [&>svg]:size-4 shrink-0', t)}>{icon}</span>
      <div><div className="text-[12.5px] text-muted">{label}</div><div className="font-semibold text-lg tabular-nums">{value}</div><div className="text-[12px] text-muted">{sub}</div></div>
    </div>
  )
}

// ---------------------------------------------------------------------------
function Gateways() {
  const g = useAsync(() => billing.gateways(), [])
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const toggle = async (x: Gateway, on: boolean) => {
    setBusy(x.id)
    const r = await billing.toggleGateway(x.id, on)
    g.setData((d) => d?.map((y) => (y.id === r.id ? r : y)))
    setBusy(null)
    toast.success(`${x.name} ${on ? 'enabled for checkout' : 'disabled — hidden from patients'}`)
  }
  const test = async (x: Gateway) => {
    setBusy('t' + x.id)
    const r = await billing.testGateway(x.id)
    setBusy(null)
    if (r.ok) toast.success(`${x.name} sandbox charge succeeded · ${r.latency} ms`)
    else toast.error(`${x.name} is disabled — enable it to run a test charge`)
  }
  if (g.loading) return <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-52 rounded-2xl" />)}</div>
  return (
    <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4 p-5">
      {g.data?.map((x) => (
        <div key={x.id} className={cn('rounded-2xl border border-line p-5 transition', x.status === 'disabled' && 'bg-stone-50/70')}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <GatewayMark name={x.name} color={x.color} size={40} />
              <div><div className="font-semibold">{x.name}</div><div className="text-[12px] text-muted">{x.kind} · {x.region}</div></div>
            </div>
            <Toggle checked={x.status !== 'disabled'} onChange={(v) => busy !== x.id && toggle(x, v)} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-4">
            <Badge tone={x.status === 'live' ? 'success' : x.status === 'degraded' ? 'warning' : 'neutral'} dot>{x.status === 'live' ? 'Live' : x.status === 'degraded' ? 'Degraded' : 'Disabled'}</Badge>
            {x.currencies.map((c) => <Badge key={c}>{c}</Badge>)}
          </div>
          <div className="mt-4">
            <div className="flex justify-between text-[12.5px] mb-1.5"><span className="text-muted">Success rate (7d)</span><span className="font-semibold tabular-nums">{x.successRate}%</span></div>
            <Progress value={x.successRate} tone={x.successRate >= 95 ? 'success' : 'warning'} />
          </div>
          <div className="grid grid-cols-2 gap-2 mt-4 text-[12.5px]">
            <div><div className="text-muted">Volume MTD</div><div className="font-medium tabular-nums">{x.volume ? money(x.volume) : '—'}</div></div>
            <div><div className="text-muted">Settlement</div><div className="font-medium">{x.settlement}</div></div>
          </div>
          <div className="text-[12px] text-muted mt-3 truncate">{x.methods.join(' · ')}</div>
          <Button size="sm" variant="secondary" className="w-full mt-4" loading={busy === 't' + x.id} onClick={() => test(x)}>Run test charge</Button>
        </div>
      ))}
    </div>
  )
}
