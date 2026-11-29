import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  BadgeDollarSign, BadgePercent, BookOpen, Boxes, Building2, Check, CheckCircle2, CircleDollarSign, Gauge, HandCoins, Package, Plus, Receipt, Send, TrendingUp, Users, XCircle,
} from '../../../components/icons'
import { Badge, Button, Card, CardHeader, Drawer, Field, Input, Modal, PageHeader, PhaseBadge, Select, Skeleton, Stat, Table, Tabs, Td, Textarea, Toggle } from '../../../components/ui'
import { VENDOR, useAsync, useToast } from '../../../lib/hooks'
import { cn } from '../../../lib/utils'
import { NETWORK } from '../../../lib/mock/network'
import {
  ADDONS, DAYS_IN_MONTH, DAY_OF_MONTH, FX, H, METRICS, PLANS, PRICE_BOOKS, TAX, addon, daysUntil, fmtCur, mrrLocal, mrrNpr, nprShort, op, overageRate, plan, priceBook, revenueFor, toNpr, usageFor, vendorCost,
  type CreditNote, type Cur, type Invoice, type PlanId, type Subscription,
} from '../../../lib/mock/operator'
import { AXIS, ConfirmTyped, GRID, HospitalCell, Meter, MiniStat, fmtD, fmtDY, tip } from './kit'
import BillingInvoices from './BillingInvoices'

type Tab = 'plans' | 'subscriptions' | 'usage' | 'invoices' | 'vendor' | 'credits'
const TABS: Tab[] = ['plans', 'subscriptions', 'usage', 'invoices', 'vendor', 'credits']
const fmtN = (n: number) => n.toLocaleString('en-IN')

export default function PlansBilling() {
  const [sp, setSp] = useSearchParams()
  const t0 = sp.get('tab') as Tab | null
  const tab: Tab = t0 && TABS.includes(t0) ? t0 : 'plans'
  const setTab = (t: Tab) => setSp({ tab: t }, { replace: true })
  const { data, loading, setData } = useAsync(() => op.billing())
  const subs = data?.subs ?? []
  const mrr = subs.reduce((a, s) => a + mrrNpr(s), 0)
  const overageNpr = subs.filter((s) => s.status === 'active' || s.status === 'pilot').reduce((a, s) => a + revenueFor(s.hospitalId).usage, 0)
  const vendor = NETWORK.reduce((a, h) => a + vendorCost(h.id).total, 0)
  const gross = NETWORK.reduce((a, h) => { const r = revenueFor(h.id); return a + r.subscription + r.usage + r.callCentre + r.setup }, 0)
  const ar = (data?.invoices ?? []).filter((i) => i.status !== 'paid').reduce((a, i) => a + toNpr(i.total - i.paid, i.cur), 0)

  return (
    <>
      <PageHeader eyebrow="Commercial" title="Plans & hospital billing"
        subtitle={`What SOH sells to hospitals, what each hospital uses, what we invoice them — and what we pay ${VENDOR.name} for the platform.`}
        actions={<>
          <Button variant="secondary" icon={<BadgePercent className="size-4" />} onClick={() => setTab('credits')}>Credits & discounts</Button>
          <Button icon={<Receipt className="size-4" />} onClick={() => setTab('invoices')}>Invoice run</Button>
        </>} />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {loading ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[124px] rounded-2xl" />) : <>
          <Stat label="MRR (NPR equiv.)" value={nprShort(mrr)} icon={<TrendingUp />} delta={{ value: '6.1% MoM', up: true }} hint={`ARR ${nprShort(mrr * 12)}`} />
          <Stat label="Usage overage forecast" value={nprShort(overageNpr)} icon={<Gauge />} tone="ai" hint={`Day ${DAY_OF_MONTH} of ${DAYS_IN_MONTH}`} />
          <Stat label="Receivables" value={nprShort(ar)} icon={<HandCoins />} tone="warning" hint={`${(data?.invoices ?? []).filter((i) => i.status === 'overdue').length} overdue invoices`} />
          <Stat label={`Platform cost (${VENDOR.short})`} value={nprShort(vendor)} icon={<CircleDollarSign />} tone="danger" hint={`${((1 - vendor / gross) * 100).toFixed(1)}% gross margin`} />
        </>}
      </div>

      <Tabs value={tab} onChange={setTab} className="mb-6" tabs={[
        { id: 'plans', label: 'Plans & price books' }, { id: 'subscriptions', label: 'Subscriptions', count: subs.length }, { id: 'usage', label: 'Usage' },
        { id: 'invoices', label: 'Invoices', count: data?.invoices.filter((i) => i.status !== 'paid').length }, { id: 'vendor', label: 'Vendor cost & margin' },
        { id: 'credits', label: 'Credits & discounts', count: data?.credits.filter((c) => c.status === 'pending').length },
      ]} />

      {loading || !data ? <Skeleton className="h-[480px] rounded-2xl" /> : <>
        {tab === 'plans' && <Plans subs={subs} />}
        {tab === 'subscriptions' && <Subscriptions subs={subs} onChange={(s) => setData((d) => d && { ...d, subs: d.subs.map((x) => (x.hospitalId === s.hospitalId ? s : x)) })} />}
        {tab === 'usage' && <Usage subs={subs} />}
        {tab === 'invoices' && <BillingInvoices invoices={data.invoices} onChange={(i) => setData((d) => d && { ...d, invoices: d.invoices.map((x) => (x.id === i.id ? i : x)) })} onIssued={(l: Invoice[]) => setData((d) => d && { ...d, invoices: [...l, ...d.invoices] })} />}
        {tab === 'vendor' && <Vendor />}
        {tab === 'credits' && <Credits credits={data.credits} invoices={data.invoices} onChange={(list) => setData((d) => d && { ...d, credits: list })} />}
      </>}
    </>
  )
}

// ------------------------------------------------------------------ plans
function Plans({ subs }: { subs: Subscription[] }) {
  const toast = useToast()
  const [cur, setCur] = useState<Cur>('NPR')
  const [publish, setPublish] = useState(false)
  const [busy, setBusy] = useState(false)
  const [books, setBooks] = useState(PRICE_BOOKS)
  const [edit, setEdit] = useState<PlanId | null>(null)
  const pb = books.find((b) => b.cur === cur && b.status === 'active')!
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[13.5px] text-muted">Plan catalogue · list prices per month, exclusive of tax</div>
        <div className="inline-flex p-1 rounded-xl bg-stone-100 border border-line">
          {(['NPR', 'INR', 'BDT', 'AED'] as Cur[]).map((c) => <button key={c} onClick={() => setCur(c)} className={cn('h-8 px-3 rounded-lg text-[13px] font-medium cursor-pointer', cur === c ? 'bg-surface shadow-sm' : 'text-muted')}>{c}</button>)}
        </div>
      </div>
      <div className="grid lg:grid-cols-3 gap-4">
        {PLANS.map((p) => (
          <Card key={p.id} className={cn('p-5 flex flex-col animate-fade-up', p.id === 'Professional' && 'ring-2 ring-brand/30 border-brand-200')}>
            <div className="flex items-center justify-between"><div className="text-lg font-semibold">{p.id}</div>{p.id === 'Professional' && <Badge tone="brand">Most hospitals</Badge>}</div>
            <p className="text-[13px] text-muted mt-1 min-h-[38px]">{p.tagline}</p>
            <div className="mt-3"><span className="font-display text-[30px] tabular-nums">{fmtCur(pb.plans[p.id].monthly, cur)}</span><span className="text-muted text-sm"> / month</span></div>
            <div className="text-[12.5px] text-muted">Setup {fmtCur(pb.plans[p.id].setup, cur)} · min. term {p.minTermMonths} months · {NETWORK.filter((h) => h.plan === p.id).length} hospitals</div>
            <div className="mt-4 rounded-xl border border-line overflow-hidden">
              <table className="w-full text-[12.5px]">
                <thead><tr className="bg-stone-50 text-muted text-left"><th className="px-3 py-1.5 font-medium">Included</th><th className="px-3 py-1.5 font-medium text-right">Qty</th><th className="px-3 py-1.5 font-medium text-right">Overage</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {METRICS.map((m) => (
                    <tr key={m.id}><td className="px-3 py-1.5">{m.label}</td><td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">{fmtN(p.ent[m.id])}{m.id === 'storage' ? ' GB' : ''}</td><td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">{fmtCur(overageRate(p.id, m.id, cur), cur, overageRate(p.id, m.id, cur) < 10)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-4 space-y-1.5 text-[13px] flex-1">{p.modules.map((m) => <li key={m} className="flex gap-2"><Check className="size-4 text-brand shrink-0 mt-0.5" />{m}</li>)}</ul>
            <div className="mt-4 text-[12px] text-muted">{p.sla} · {p.support}</div>
            <Button variant="secondary" className="mt-4" onClick={() => setEdit(p.id)}>Edit plan</Button>
          </Card>
        ))}
      </div>

      <Card className="animate-fade-up">
        <CardHeader title="Price books" subtitle="One per country and currency; existing contracts keep their price until renewal" icon={<BookOpen />} />
        <Table head={['Country', 'Currency', 'Starter', 'Professional', 'Enterprise', 'Tax', 'Collection', 'Status', '']}>
          {books.map((b, i) => (
            <tr key={i}>
              <Td className="whitespace-nowrap font-medium">{b.country}</Td>
              <Td>{b.cur}</Td>
              {(['Starter', 'Professional', 'Enterprise'] as PlanId[]).map((p) => <Td key={p} className="tabular-nums whitespace-nowrap">{fmtCur(b.plans[p].monthly, b.cur)}</Td>)}
              <Td className="whitespace-nowrap text-[12.5px]">{TAX[b.cur].label} {Math.round(TAX[b.cur].rate * 100)}%</Td>
              <Td className="text-[12.5px] text-muted min-w-[220px]">{b.gateway}</Td>
              <Td><Badge tone={b.status === 'active' ? 'success' : 'ai'} dot>{b.status === 'active' ? `Active since ${fmtD(b.effective)}` : `Draft · from ${fmtD(b.effective)}`}</Badge></Td>
              <Td>{b.status === 'draft' && <Button size="sm" variant="secondary" onClick={() => setPublish(true)}>Publish</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>

      <div>
        <div className="flex items-center gap-2 mb-3"><Package className="size-4 text-brand" /><h3 className="font-semibold">Add-ons</h3></div>
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {ADDONS.map((a) => (
            <Card key={a.id} className="p-5 animate-fade-up">
              <div className="flex items-start justify-between gap-2"><div className="font-semibold">{a.name}</div>{a.phase2 && <PhaseBadge />}</div>
              <div className="text-[13px] text-brand-700 font-medium mt-1">{a.priceNpr}</div>
              <p className="text-[13px] text-muted mt-2">{a.desc}</p>
              <ul className="mt-3 space-y-1 text-[12.5px]">{a.includes.map((x) => <li key={x} className="flex gap-2"><Check className="size-3.5 text-brand mt-0.5 shrink-0" />{x}</li>)}</ul>
              <div className="mt-3 text-[12px] text-muted">{(() => { const n = subs.filter((x) => x.addOns.includes(a.id)); return n.length ? `${n.length} hospital${n.length > 1 ? 's' : ''}: ${n.map((x) => H(x.hospitalId).short).join(', ')}` : 'No hospitals yet' })()}</div>
            </Card>
          ))}
        </div>
      </div>

      <ConfirmTyped open={publish} onClose={() => setPublish(false)} loading={busy} danger={false} phrase="PUBLISH INR" cta="Publish price book"
        title="Publish India FY27 price book" body={<>New quotes for Indian hospitals will use the FY27 prices (+5%) from {fmtDY(PRICE_BOOKS[4].effective)}. Existing subscriptions (Ganga Heart, Deccan W&C, Coastal Kidney) keep their contracted price until renewal.</>}
        onConfirm={async () => { setBusy(true); await new Promise((r) => setTimeout(r, 900)); setBooks((b) => b.map((x) => (x.status === 'draft' ? { ...x, status: 'active', country: 'India — FY27' } : x))); setBusy(false); setPublish(false); toast.success('FY27 INR price book published — effective 1 April') }} />
      <EditPlan id={edit} onClose={() => setEdit(null)} />
    </div>
  )
}
function EditPlan({ id, onClose }: { id: PlanId | null; onClose: () => void }) {
  const toast = useToast()
  const p = id ? plan(id) : null
  const [busy, setBusy] = useState(false)
  const [vals, setVals] = useState<Record<string, number>>({})
  if (!p) return null
  const v = (k: string, d: number) => vals[k] ?? d
  return (
    <Modal open={!!id} onClose={() => { setVals({}); onClose() }} size="lg" title={`Edit ${p.id} plan`} subtitle="Changes apply to new subscriptions and renewals. Existing contracts keep their entitlements."
      footer={<><Button variant="secondary" onClick={() => { setVals({}); onClose() }}>Cancel</Button><Button loading={busy} onClick={async () => { setBusy(true); await new Promise((r) => setTimeout(r, 900)); setBusy(false); setVals({}); onClose(); toast.success(`${p.id} plan v2026.4 saved as draft — sent to Finance Director for approval`) }}>Save as draft</Button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="List price / month (NPR)"><Input type="number" value={v('price', p.priceNpr)} onChange={(e) => setVals({ ...vals, price: Number(e.target.value) })} /></Field>
        <Field label="Setup fee (NPR)"><Input type="number" value={v('setup', p.setupNpr)} onChange={(e) => setVals({ ...vals, setup: Number(e.target.value) })} /></Field>
        {METRICS.map((m) => (
          <Field key={m.id} label={`${m.label} included`} hint={`Overage Rs. ${p.overageNpr[m.id]} ${m.overageUnit}`}><Input type="number" value={v(m.id, p.ent[m.id])} onChange={(e) => setVals({ ...vals, [m.id]: Number(e.target.value) })} /></Field>
        ))}
      </div>
      <div className="mt-4 rounded-xl bg-stone-50 ring-1 ring-line p-3 text-[12.5px]">Vendor platform fee for this plan: <b>{nprShort(p.vendorFeeNpr)}</b> / hospital / month → list margin {(((v('price', p.priceNpr) - p.vendorFeeNpr) / v('price', p.priceNpr)) * 100).toFixed(0)}% before metered infrastructure.</div>
    </Modal>
  )
}

// ------------------------------------------------------------------ subscriptions
function Subscriptions({ subs, onChange }: { subs: Subscription[]; onChange: (s: Subscription) => void }) {
  const toast = useToast()
  const [sel, setSel] = useState<Subscription | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [newPlan, setNewPlan] = useState<PlanId>('Professional')
  const [seats, setSeats] = useState(0)
  const open = (s: Subscription) => { setSel(s); setNewPlan(s.plan); setSeats(s.seats) }
  const save = async (patch: Partial<Subscription>, msg: string, key: string) => {
    if (!sel) return
    setBusy(key); const s = await op.updateSub(sel.hospitalId, patch); setBusy(null); onChange(s); setSel(s); toast.success(msg)
  }
  return (
    <Card className="animate-fade-up">
      <CardHeader title="Hospital subscriptions" subtitle="Click a row to change plan, seats or renewal settings" icon={<Building2 />} />
      <Table head={['Hospital', 'Plan', 'Term', 'Start', 'Renewal', 'Seats', 'MRR', 'Status', 'Auto-renew']}>
        {subs.map((s) => {
          const h = H(s.hospitalId); const rd = daysUntil(s.renewal)
          return (
            <tr key={s.hospitalId} className="hover:bg-stone-50/70 cursor-pointer" onClick={() => open(s)}>
              <Td><HospitalCell id={s.hospitalId} sub={`${s.contractRef}`} /></Td>
              <Td><div className="font-medium">{s.plan}</div><div className="text-[12px] text-muted">{s.addOns.length ? s.addOns.map((a) => addon(a).name.split(' ')[0]).join(', ') : 'No add-ons'}</div></Td>
              <Td className="whitespace-nowrap">{s.termMonths} mo</Td>
              <Td className="whitespace-nowrap tabular-nums">{fmtD(s.start)}</Td>
              <Td className={cn('whitespace-nowrap tabular-nums', rd < 0 ? 'text-rose-600' : rd <= 60 ? 'text-amber-700 font-medium' : '')}>{fmtDY(s.renewal)}<div className="text-[11.5px]">{rd < 0 ? `lapsed ${-rd}d` : `in ${rd}d`}</div></Td>
              <Td className="tabular-nums whitespace-nowrap">{s.seatsUsed}/{s.seats}<Meter value={s.seatsUsed} max={s.seats} className="w-16 mt-1 h-1.5" /></Td>
              <Td className="tabular-nums whitespace-nowrap">{mrrLocal(s) ? fmtCur(mrrLocal(s), h.currency) : <span className="text-muted">Billing from {fmtD(s.billingStarts)}</span>}{h.currency !== 'NPR' && mrrLocal(s) > 0 && <div className="text-[11.5px] text-muted">{nprShort(mrrNpr(s))}</div>}{s.discountPct > 0 && <div className="text-[11.5px] text-emerald-700">−{s.discountPct}% contracted</div>}</Td>
              <Td><Badge tone={s.status === 'active' ? 'success' : s.status === 'pilot' ? 'info' : s.status === 'onboarding' ? 'warning' : 'danger'} dot>{s.status[0].toUpperCase() + s.status.slice(1)}</Badge></Td>
              <Td>{s.autoRenew ? <Badge tone="success">On</Badge> : <Badge tone="warning">Off</Badge>}</Td>
            </tr>
          )
        })}
      </Table>
      <Drawer open={!!sel} onClose={() => setSel(null)} width={560} title={sel ? H(sel.hospitalId).name : ''} subtitle={sel ? `${sel.plan} · ${sel.contractRef} · account owner ${sel.owner}` : ''}
        footer={sel && <Button variant="secondary" icon={<Send className="size-4" />} loading={busy === 'quote'} onClick={async () => { setBusy('quote'); await new Promise((r) => setTimeout(r, 900)); setBusy(null); toast.success(`Renewal quote Q-2026-${330 + subs.indexOf(sel)} sent to ${H(sel.hospitalId).short} finance for signature`) }}>Send renewal quote</Button>}>
        {sel && (() => {
          const h = H(sel.hospitalId); const cur = h.currency
          const delta = priceBook(cur).plans[newPlan].monthly - priceBook(cur).plans[sel.plan].monthly
          const remain = Math.max(0, DAYS_IN_MONTH - DAY_OF_MONTH)
          return (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3">
                <MiniStat label="MRR" value={mrrLocal(sel) ? fmtCur(mrrLocal(sel), cur) : '—'} hint={cur !== 'NPR' ? nprShort(mrrNpr(sel)) : undefined} />
                <MiniStat label="Renewal" value={fmtD(sel.renewal)} hint={`${sel.termMonths}-month term`} tone={daysUntil(sel.renewal) <= 60 ? 'warning' : undefined} />
                <MiniStat label="Seats" value={`${sel.seatsUsed} / ${sel.seats}`} hint={`${plan(sel.plan).ent.seats} included in plan`} />
                <MiniStat label="Billing starts" value={fmtD(sel.billingStarts)} hint={sel.status === 'onboarding' ? 'at go-live' : 'Started'} />
              </div>
              <Toggle checked={sel.autoRenew} onChange={(v) => save({ autoRenew: v }, `Auto-renew ${v ? 'enabled' : 'disabled'} for ${h.short}`, 'renew')} label="Auto-renew" description={`Renews for ${sel.termMonths} months on ${fmtDY(sel.renewal)} unless either party gives 60 days’ notice`} />
              <div className="rounded-xl border border-line p-4 space-y-3">
                <div className="font-medium text-sm">Change plan</div>
                <Select value={newPlan} onChange={(e) => setNewPlan(e.target.value as PlanId)}>{PLANS.map((p) => <option key={p.id} value={p.id}>{p.id} — {fmtCur(priceBook(cur).plans[p.id].monthly, cur)}/mo</option>)}</Select>
                {newPlan !== sel.plan && <div className="text-[12.5px] rounded-lg bg-stone-50 p-3">{delta > 0 ? 'Upgrade' : 'Downgrade'} effective {delta > 0 ? 'today' : 'at renewal'}. Prorated {delta > 0 ? 'charge' : 'credit'} for {remain} remaining days: <b>{fmtCur(Math.abs(delta) * remain / DAYS_IN_MONTH, cur)}</b>. New MRR {fmtCur(priceBook(cur).plans[newPlan].monthly * (1 - sel.discountPct / 100), cur)} before add-ons. Vendor platform fee changes from {nprShort(plan(sel.plan).vendorFeeNpr)} to {nprShort(plan(newPlan).vendorFeeNpr)}.</div>}
                <Button size="sm" disabled={newPlan === sel.plan} loading={busy === 'plan'} onClick={() => save({ plan: newPlan }, `${h.short} moved to ${newPlan} — order form sent for e-signature`, 'plan')}>Apply plan change</Button>
              </div>
              <div className="rounded-xl border border-line p-4 space-y-3">
                <div className="font-medium text-sm">Seats</div>
                <div className="flex items-center gap-3"><Input type="number" min={sel.seatsUsed} value={seats} onChange={(e) => setSeats(Math.max(0, Number(e.target.value) || 0))} className="w-32" /><span className="text-[12.5px] text-muted">{seats > plan(sel.plan).ent.seats ? `${seats - plan(sel.plan).ent.seats} above plan × ${fmtCur(overageRate(sel.plan, 'seats', cur), cur)} = ${fmtCur((seats - plan(sel.plan).ent.seats) * overageRate(sel.plan, 'seats', cur), cur)}/mo` : 'Within plan allowance'}</span></div>
                {seats < sel.seatsUsed && <div className="text-[12.5px] text-rose-600">Cannot go below {sel.seatsUsed} seats in use — deactivate users first.</div>}
                <Button size="sm" disabled={seats === sel.seats || seats < sel.seatsUsed} loading={busy === 'seats'} onClick={() => save({ seats }, `${h.short} now licensed for ${seats} seats`, 'seats')}>Update seats</Button>
              </div>
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Add-ons</div>
                <div className="flex flex-wrap gap-1.5">{sel.addOns.length ? sel.addOns.map((a) => <Badge key={a} tone="brand">{addon(a).name}{a === 'rpm' ? ` · ${sel.rpmPatients} patients` : ''}</Badge>) : <span className="text-[13px] text-muted">None</span>}</div>
              </div>
            </div>
          )
        })()}
      </Drawer>
    </Card>
  )
}

// ------------------------------------------------------------------ usage
function Usage({ subs }: { subs: Subscription[] }) {
  const toast = useToast()
  const billable = subs.filter((s) => s.status !== 'suspended')
  const [hid, setHid] = useState('h-meridian')
  const s = subs.find((x) => x.hospitalId === hid)!
  const h = H(hid)
  const rows = usageFor(hid)
  const network = useMemo(() => billable.map((x) => { const u = usageFor(x.hospitalId); const top = [...u].filter((r) => r.metric !== 'seats').sort((a, b) => b.forecast / b.entitled - a.forecast / a.entitled)[0]; return { s: x, total: u.reduce((a, r) => a + r.overageAmt, 0), top } }).sort((a, b) => toNpr(b.total, H(b.s.hospitalId).currency) - toNpr(a.total, H(a.s.hospitalId).currency)), [billable])
  return (
    <div className="grid xl:grid-cols-[1.4fr_1fr] gap-6">
      <Card className="animate-fade-up min-w-0">
        <CardHeader title="Usage vs entitlement" subtitle={`Day ${DAY_OF_MONTH} of ${DAYS_IN_MONTH} · grey = month-end forecast`} icon={<Gauge />} />
        <div className="px-5 pb-3 flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-56"><Select className="h-9" value={hid} onChange={(e) => setHid(e.target.value)}>{billable.map((x) => <option key={x.hospitalId} value={x.hospitalId}>{H(x.hospitalId).short}</option>)}</Select></div>
          <div className="text-[12.5px] text-muted">{h.name} · {s.plan} plan · overage billed in {h.currency}</div>
        </div>
        <div className="divide-y divide-line">
          {rows.map((r) => {
            const m = METRICS.find((x) => x.id === r.metric)!
            const pctF = r.entitled ? (r.forecast / r.entitled) * 100 : 0
            return (
              <div key={r.metric} className="px-5 py-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13.5px]">
                  <span className="font-medium">{m.label}</span>
                  <span className="tabular-nums text-muted"><span className="text-ink font-medium">{fmtN(r.used)}</span> / {fmtN(r.entitled)} {m.unit}{r.metric !== 'seats' && r.metric !== 'storage' && <> · forecast <span className={cn(pctF > 100 ? 'text-rose-600 font-medium' : pctF > 85 ? 'text-amber-700' : '')}>{fmtN(r.forecast)}</span></>}</span>
                </div>
                <Meter value={r.used} max={r.entitled} forecast={r.metric === 'seats' ? undefined : r.forecast} className="mt-2" />
                {r.overageAmt > 0 && <div className="text-[12.5px] text-rose-700 mt-1.5">Overage {fmtN(r.overageQty)} {m.unit} × {fmtCur(r.rate, h.currency, r.rate < 10)} {m.overageUnit} = <b>{fmtCur(r.overageAmt, h.currency)}</b></div>}
              </div>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-t border-line bg-stone-50/60 rounded-b-2xl">
          <div className="text-[13.5px]">Forecast overage this month: <b className="tabular-nums">{fmtCur(rows.reduce((a, r) => a + r.overageAmt, 0), h.currency)}</b></div>
          <Button size="sm" variant="secondary" icon={<Send className="size-3.5" />} onClick={() => toast.success(`Usage alert sent to ${h.short} admin: forecast overage and an add-on quote`)}>Send usage alert</Button>
        </div>
      </Card>
      <Card className="animate-fade-up min-w-0">
        <CardHeader title="Overage forecast by hospital" subtitle="Month-end, in each hospital’s currency" icon={<TrendingUp />} />
        <Table head={['Hospital', 'Highest metric', 'Overage']}>
          {network.map(({ s: x, total, top }) => (
            <tr key={x.hospitalId} className={cn('cursor-pointer hover:bg-stone-50/70', hid === x.hospitalId && 'bg-brand-50/40')} onClick={() => setHid(x.hospitalId)}>
              <Td><HospitalCell id={x.hospitalId} sub={x.plan} size="sm" /></Td>
              <Td className="whitespace-nowrap text-[12.5px]">{METRICS.find((m) => m.id === top.metric)!.label.split(' ')[0]} {top.metric === 'scribe' ? 'Scribe' : ''} <span className={cn('tabular-nums', top.forecast > top.entitled ? 'text-rose-600' : 'text-muted')}>{Math.round((top.forecast / top.entitled) * 100)}%</span></Td>
              <Td className="tabular-nums whitespace-nowrap">{total > 0 ? fmtCur(total, H(x.hospitalId).currency) : <span className="text-muted">—</span>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  )
}

// ------------------------------------------------------------------ vendor cost
function Vendor() {
  const rows = NETWORK.map((h) => { const r = revenueFor(h.id); const v = vendorCost(h.id); const rev = r.subscription + r.usage + r.callCentre + r.setup; return { h, rev, v, margin: rev - v.total } }).sort((a, b) => b.rev - a.rev)
  const tot = rows.reduce((a, r) => ({ rev: a.rev + r.rev, cost: a.cost + r.v.total }), { rev: 0, cost: 0 })
  const chart = rows.map((r) => ({ name: r.h.short, Revenue: r.rev, [`${VENDOR.short} cost`]: r.v.total }))
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MiniStat label="SOH revenue this month" value={nprShort(tot.rev)} hint="NPR equivalent" />
        <MiniStat label={`Owed to ${VENDOR.short}`} value={nprShort(tot.cost)} tone="danger" hint="Invoiced to SOH on the 5th, net 30" />
        <MiniStat label="Gross margin" value={nprShort(tot.rev - tot.cost)} tone="success" hint={`${(((tot.rev - tot.cost) / tot.rev) * 100).toFixed(1)}%`} />
        <MiniStat label="FX basis" value={`₹${FX.INR} · ৳${FX.BDT}`} hint={`AED ${FX.AED} → NPR`} />
      </div>
      <Card className="animate-fade-up">
        <CardHeader title="Revenue vs platform cost per hospital" subtitle={`${VENDOR.name} charges a fixed platform fee per tenant by plan plus metered AI, video, messaging and storage at cost + 8%`} icon={<BadgeDollarSign />} />
        <div className="h-[280px] px-2 pb-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="name" tick={{ ...AXIS, fontSize: 11 }} axisLine={false} tickLine={false} interval={0} angle={-30} textAnchor="end" height={60} />
              <YAxis tick={AXIS} axisLine={false} tickLine={false} width={50} tickFormatter={(v) => `${(v / 1e5).toFixed(0)}L`} />
              <Tooltip {...tip} formatter={(v) => nprShort(Number(v))} />
              <Bar dataKey="Revenue" fill="var(--brand)" radius={[4, 4, 0, 0]} barSize={14} />
              <Bar dataKey={`${VENDOR.short} cost`} fill="#e5484d" radius={[4, 4, 0, 0]} barSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card className="animate-fade-up">
        <CardHeader title="Cost breakdown (NPR)" icon={<Boxes />} />
        <Table head={['Hospital', 'SOH revenue', 'Platform fee', 'AI compute', 'Video', 'Messaging', 'Storage', 'Vendor total', 'Margin']}>
          {rows.map(({ h, rev, v, margin }) => (
            <tr key={h.id}>
              <Td><HospitalCell id={h.id} sub={`${h.plan} · ${h.status}`} size="sm" /></Td>
              <Td className="tabular-nums whitespace-nowrap">{nprShort(rev)}</Td>
              <Td className="tabular-nums whitespace-nowrap">{nprShort(v.platformFee)}</Td>
              <Td className="tabular-nums whitespace-nowrap">{nprShort(v.aiCompute)}</Td>
              <Td className="tabular-nums whitespace-nowrap">{nprShort(v.videoInfra)}</Td>
              <Td className="tabular-nums whitespace-nowrap">{nprShort(v.messaging)}</Td>
              <Td className="tabular-nums whitespace-nowrap">{nprShort(v.storage)}</Td>
              <Td className="tabular-nums whitespace-nowrap font-medium">{nprShort(v.total)}</Td>
              <Td className={cn('tabular-nums whitespace-nowrap font-medium', margin < 0 ? 'text-rose-600' : 'text-emerald-700')}>{margin < 0 ? '−' : ''}{nprShort(Math.abs(margin))}<div className="text-[11.5px] font-normal">{rev > 0 ? `${((margin / rev) * 100).toFixed(0)}%` : 'pre-revenue'}</div></Td>
            </tr>
          ))}
        </Table>
        <div className="px-5 py-4 text-[12.5px] text-muted border-t border-line">Onboarding tenants carry 25% of the platform fee until go-live; suspended tenants 20% (data retention). Negative margins on onboarding hospitals are recovered by setup-fee milestones.</div>
      </Card>
    </div>
  )
}

// ------------------------------------------------------------------ credits & discounts
function Credits({ credits, invoices, onChange }: { credits: CreditNote[]; invoices: Invoice[]; onChange: (l: CreditNote[]) => void }) {
  const toast = useToast()
  const [decide, setDecide] = useState<{ c: CreditNote; d: 'approved' | 'rejected' } | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [endorsed, setEndorsed] = useState<string[]>([])
  const [create, setCreate] = useState(false)
  const [f, setF] = useState({ hospitalId: 'h-sunrise', kind: 'goodwill' as CreditNote['kind'], amount: 15000, reason: '', invoiceId: '' })
  const mine = (c: CreditNote) => c.approver.startsWith('Rohan')
  const doDecide = async () => {
    if (!decide) return
    if (decide.d === 'rejected' && note.trim().length < 5) { toast.error('Add a reason for the requester'); return }
    setBusy(true); const r = await op.decideCredit(decide.c.id, decide.d, note); setBusy(false)
    onChange(credits.map((x) => (x.id === r.id ? r : x))); setDecide(null); setNote('')
    toast.success(decide.d === 'approved' ? `${r.id} approved — will apply to the next ${H(r.hospitalId).short} invoice` : `${r.id} rejected — ${r.requestedBy} notified`)
  }
  const cur = H(f.hospitalId).currency
  const needsFd = toNpr(f.amount, cur) > 50000
  const submit = async () => {
    if (f.reason.trim().length < 10) { toast.error('Explain the reason (shown on the credit note)'); return }
    if (!(f.amount > 0)) { toast.error('Enter an amount'); return }
    setBusy(true); const c = await op.createCredit({ hospitalId: f.hospitalId, kind: f.kind, amount: f.amount, cur, reason: f.reason, invoiceId: f.invoiceId || undefined }); setBusy(false)
    onChange([c, ...credits]); setCreate(false); setF({ ...f, reason: '' })
    toast.success(c.status === 'pending' ? `${c.id} sent to ${c.approver} for approval` : `${c.id} approved within your authority`)
  }
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <MiniStat label="Pending approval" value={credits.filter((c) => c.status === 'pending').length} tone="warning" />
        <MiniStat label="Approved this month (NPR)" value={nprShort(credits.filter((c) => c.status === 'approved' || c.status === 'applied').reduce((a, c) => a + toNpr(c.amount, c.cur), 0))} />
        <MiniStat label="Your authority" value="≤ Rs. 50,000" hint="Above → Finance Director" />
        <MiniStat label="Avg. contracted discount" value="4.3%" hint="across active subscriptions" />
      </div>
      <Card className="animate-fade-up">
        <CardHeader title="Credit notes & discounts" subtitle="Approved before they reach an invoice" icon={<BadgePercent />}
          action={<Button size="sm" icon={<Plus className="size-4" />} onClick={() => setCreate(true)}>New credit / discount</Button>} />
        <div className="divide-y divide-line">
          {credits.map((c) => (
            <div key={c.id} className="flex flex-col lg:flex-row lg:items-center gap-3 px-5 py-4">
              <div className="lg:w-[220px] shrink-0"><HospitalCell id={c.hospitalId} sub={`${c.id} · ${fmtD(c.requestedAt)}`} /></div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2"><Badge tone={c.kind === 'sla-credit' ? 'info' : c.kind === 'discount' ? 'brand' : c.kind === 'waiver' ? 'warning' : 'ai'}>{c.kind === 'sla-credit' ? 'SLA credit' : c.kind[0].toUpperCase() + c.kind.slice(1)}</Badge><span className="font-semibold tabular-nums">{fmtCur(c.amount, c.cur)}</span>{c.cur !== 'NPR' && <span className="text-[12px] text-muted">≈ {nprShort(toNpr(c.amount, c.cur))}</span>}</div>
                <p className="text-[13px] text-ink/80 mt-1">{c.reason}</p>
                <div className="text-[12px] text-muted mt-1">Requested by {c.requestedBy} · approver {c.approver}{c.approvalNote ? ` · “${c.approvalNote}”` : ''}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {c.status === 'pending' ? (mine(c) ? <>
                  <Button size="sm" variant="secondary" icon={<XCircle className="size-3.5" />} onClick={() => setDecide({ c, d: 'rejected' })}>Reject</Button>
                  <Button size="sm" icon={<CheckCircle2 className="size-3.5" />} onClick={() => setDecide({ c, d: 'approved' })}>Approve</Button>
                </> : endorsed.includes(c.id) ? <Badge tone="info" dot>Endorsed · awaiting Finance Director</Badge> : <Button size="sm" variant="secondary" icon={<Send className="size-3.5" />} onClick={() => { setEndorsed((e) => [...e, c.id]); toast.success(`Endorsed ${c.id} — Sabina Rai notified with your recommendation`) }}>Endorse to Finance Director</Button>)
                  : <Badge tone={c.status === 'approved' ? 'success' : c.status === 'applied' ? 'brand' : 'danger'} dot>{c.status[0].toUpperCase() + c.status.slice(1)}</Badge>}
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Modal open={!!decide} onClose={() => setDecide(null)} size="sm" title={decide?.d === 'approved' ? `Approve ${decide?.c.id}` : `Reject ${decide?.c.id}`} subtitle={decide ? `${H(decide.c.hospitalId).name} · ${fmtCur(decide.c.amount, decide.c.cur)}` : ''}
        footer={<><Button variant="secondary" onClick={() => setDecide(null)}>Cancel</Button><Button variant={decide?.d === 'rejected' ? 'danger' : 'primary'} loading={busy} onClick={doDecide}>{decide?.d === 'approved' ? 'Approve' : 'Reject'}</Button></>}>
        <Field label={decide?.d === 'rejected' ? 'Reason (sent to requester)' : 'Approval note (optional)'}><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </Modal>
      <Modal open={create} onClose={() => setCreate(false)} title="New credit note or discount" subtitle="Credits apply to the next invoice; discounts apply to the subscription from the next billing period."
        footer={<><Button variant="secondary" onClick={() => setCreate(false)}>Cancel</Button><Button loading={busy} onClick={submit}>{needsFd ? 'Send for approval' : 'Create'}</Button></>}>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Hospital"><Select value={f.hospitalId} onChange={(e) => setF({ ...f, hospitalId: e.target.value, invoiceId: '' })}>{NETWORK.map((h) => <option key={h.id} value={h.id}>{h.short}</option>)}</Select></Field>
          <Field label="Type"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as CreditNote['kind'] })}><option value="sla-credit">SLA credit</option><option value="goodwill">Goodwill credit</option><option value="discount">Discount</option><option value="waiver">Waiver</option></Select></Field>
          <Field label={`Amount (${cur})`} hint={cur !== 'NPR' ? `≈ ${nprShort(toNpr(f.amount, cur))}` : undefined}><Input type="number" min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: Number(e.target.value) })} /></Field>
          <Field label="Against invoice (optional)"><Select value={f.invoiceId} onChange={(e) => setF({ ...f, invoiceId: e.target.value })}><option value="">Next invoice</option>{invoices.filter((i) => i.hospitalId === f.hospitalId).slice(0, 4).map((i) => <option key={i.id} value={i.id}>{i.id} · {i.period}</option>)}</Select></Field>
          <Field label="Reason" className="sm:col-span-2"><Textarea rows={3} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. SMS reminders delayed 4 h on 21 Nov due to aggregator outage; 2% service credit per SLA §9.2" /></Field>
        </div>
        <div className={cn('mt-4 rounded-xl p-3 text-[12.5px] flex gap-2', needsFd ? 'bg-amber-50 ring-1 ring-amber-200 text-amber-900' : 'bg-emerald-50 ring-1 ring-emerald-200 text-emerald-900')}>
          {needsFd ? <Users className="size-4 shrink-0" /> : <Check className="size-4 shrink-0" />}
          {needsFd ? 'Above Rs. 50,000 equivalent — needs Finance Director (Sabina Rai) approval.' : 'Within your delegated authority — approved on creation.'}
        </div>
      </Modal>
    </>
  )
}
