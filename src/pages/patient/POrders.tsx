import { useState } from 'react'
import {
  Bike, Check, CheckCircle2, Clock, FlaskConical, Home, MapPin, MessageCircle, Package, Phone, Pill, ShieldCheck, ShoppingBag, Smartphone, Star, Store, Truck,
} from 'lucide-react'
import {
  Badge, Button, Card, CardHeader, Checkbox, EmptyState, Modal, PageHeader, PhaseBadge, Segmented, SkeletonRows, StatusBadge, Tabs, Toggle,
} from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import { api } from '../../lib/api'
import { PRESCRIPTIONS, type Order } from '../../lib/data'
import { useAction, useAsync, useToast } from '../../lib/hooks'
import { ago, cn, fmtDate, fmtDay, fmtTime, money } from '../../lib/utils'
import * as M from '../../lib/mock/portal2'

type Tab = 'meds' | 'lab' | 'orders'
const DISCOUNT = 0.1
const inMins = (m: number) => new Date(Date.now() + m * 60000).toISOString()

export default function POrders() {
  const { member } = usePortalMember()
  const [tab, setTab] = useState<Tab>('meds')
  const { data, loading, setData } = useAsync(() => api.orders(), [])
  const mine = (data ?? []).filter((o) => o.patientId === 'u1')
  const active = mine.filter((o) => !['delivered', 'report-ready'].includes(o.status))
  const placed = (o: Order) => { setData((d) => [o, ...(d ?? [])]); setTab('orders') }

  return (
    <div>
      <PageHeader
        eyebrow={<span className="inline-flex items-center gap-2">Pharmacy & lab <PhaseBadge /></span>}
        title="Medicines & tests, delivered"
        subtitle={`Order from your e-prescription or book a home sample collection${member.relation !== 'Self' ? ` for ${member.name.split(' ')[0]}` : ''}. Membership discounts apply automatically.`}
      />
      <Tabs<Tab> value={tab} onChange={setTab} className="mb-5" tabs={[{ id: 'meds', label: 'Order medicines' }, { id: 'lab', label: 'Book a lab test' }, { id: 'orders', label: 'My orders', count: active.length || undefined }]} />
      {tab === 'meds' && <MedsFlow onPlaced={placed} />}
      {tab === 'lab' && <LabFlow onPlaced={placed} />}
      {tab === 'orders' && (
        <div className="grid xl:grid-cols-[1fr_340px] gap-6">
          <div className="space-y-4 min-w-0">
            {loading ? <Card><SkeletonRows rows={3} /></Card> : active.length === 0 ? <Card><EmptyState icon={<Package />} title="No active orders" body="Orders you place will appear here with live tracking." /></Card> : active.map((o) => <ActiveOrder key={o.id} o={o} />)}
            <Card className="animate-fade-up">
              <CardHeader title="Past orders" icon={<ShoppingBag />} />
              <div className="divide-y divide-line">
                {[...mine.filter((o) => ['delivered', 'report-ready'].includes(o.status)), ...PAST].map((o) => (
                  <div key={o.id} className="px-5 py-3.5 flex items-center gap-3">
                    <span className="size-9 rounded-lg bg-stone-100 grid place-items-center text-ink/70">{o.kind === 'lab' ? <FlaskConical className="size-4" /> : <Pill className="size-4" />}</span>
                    <div className="flex-1 min-w-0"><div className="text-sm font-medium truncate">{o.items.join(', ')}</div><div className="text-[12px] text-muted">{o.id} · {o.partner} · {fmtDate(o.created)}</div></div>
                    <div className="text-right"><div className="text-sm tabular-nums font-medium">{money(o.total)}</div><StatusBadge status={o.status} /></div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
          <NotifyPrefs />
        </div>
      )}
    </div>
  )
}
const PAST: Order[] = [
  { id: 'PH-87702', kind: 'pharmacy', patientId: 'u1', partner: 'MedPlus Pharmacy', items: ['Sacubitril/Valsartan 49/51 mg ×60', 'Atorvastatin 40 mg ×30'], created: new Date(Date.now() - 34 * 864e5).toISOString(), status: 'delivered', eta: '', total: 3720 },
  { id: 'LB-43310', kind: 'lab', patientId: 'u1', partner: 'Meridian Diagnostics', items: ['Cardiac & metabolic panel'], created: new Date(Date.now() - 8 * 864e5).toISOString(), status: 'report-ready', eta: '', total: 3570, homeCollection: true },
]

// ------------------------------------------------------------------ Medicines
function MedsFlow({ onPlaced }: { onPlaced: (o: Order) => void }) {
  const rx = PRESCRIPTIONS.find((r) => r.status === 'active')!
  const [sel, setSel] = useState<string[]>(rx.items.map((i) => i.drug))
  const [partner, setPartner] = useState(M.PHARMACY_OFFERS[0].partner)
  const [addr, setAddr] = useState(M.ADDRESSES[0].id)
  const [method, setMethod] = useState<'esewa' | 'khalti' | 'card' | 'cod'>('esewa')
  const [done, setDone] = useState<Order | null>(null)
  const [place, pending] = useAction(api.placeOrder, { success: (o) => `Order ${o.id} placed` })
  const offer = M.PHARMACY_OFFERS.find((o) => o.partner === partner)!
  const sub = Math.round(sel.reduce((a, d) => a + (M.DRUG_PRICES[d] ?? 500), 0) * offer.factor)
  const disc = Math.round(sub * DISCOUNT)
  const tot = sub - disc + offer.delivery
  const submit = async () => {
    const items = rx.items.filter((i) => sel.includes(i.drug)).map((i) => `${i.drug} ${i.strength} ×${i.freq.includes('Twice') ? 60 : 30}`)
    const o = await place({ kind: 'pharmacy', patientId: 'u1', partner, items, eta: inMins(offer.etaMins), total: tot })
    setDone(o)
  }
  return (
    <div className="grid lg:grid-cols-[1fr_360px] gap-6">
      <div className="space-y-5 min-w-0">
        <Card className="animate-fade-up">
          <CardHeader title="1. Choose medicines" subtitle={`From e-prescription ${rx.id.toUpperCase()} · Dr. Ananya Sharma · ${fmtDate(rx.date)}`} icon={<Pill />} action={<Badge tone="success" dot>Verified Rx</Badge>} />
          <div className="divide-y divide-line">
            {rx.items.map((i) => {
              const on = sel.includes(i.drug)
              return (
                <label key={i.drug} className={cn('flex items-center gap-3 px-5 py-3.5 cursor-pointer transition', on ? 'bg-brand-50/40' : 'hover:bg-stone-50')}>
                  <Checkbox checked={on} onChange={(v) => setSel((x) => v ? [...x, i.drug] : x.filter((y) => y !== i.drug))} />
                  <div className="flex-1 min-w-0"><div className="font-medium text-sm">{i.drug} <span className="text-muted font-normal">{i.strength}</span></div><div className="text-[12px] text-muted">{i.dose} · {i.freq} · {i.freq.includes('Twice') ? 60 : 30} tablets</div></div>
                  <span className="tabular-nums text-sm">{money(M.DRUG_PRICES[i.drug] ?? 500)}</span>
                </label>
              )
            })}
          </div>
        </Card>
        <Card className="animate-fade-up">
          <CardHeader title="2. Choose a pharmacy" subtitle="Partner pharmacies near you" icon={<Store />} />
          <div className="px-5 pb-5 grid md:grid-cols-3 gap-3">
            {M.PHARMACY_OFFERS.map((o) => {
              const price = Math.round(sel.reduce((a, d) => a + (M.DRUG_PRICES[d] ?? 500), 0) * o.factor * (1 - DISCOUNT)) + o.delivery
              return (
                <button key={o.partner} onClick={() => setPartner(o.partner)} className={cn('text-left rounded-2xl border p-4 transition cursor-pointer', partner === o.partner ? 'border-brand bg-brand-50 ring-4 ring-brand/10' : 'border-line hover:border-stone-300')}>
                  <div className="flex items-center justify-between"><span className="font-semibold text-[14px]">{o.partner}</span>{partner === o.partner && <CheckCircle2 className="size-5 text-brand" />}</div>
                  <div className="text-[12px] text-muted mt-0.5 flex items-center gap-1"><Star className="size-3 fill-amber-400 text-amber-400" /> {o.rating} · {o.note}</div>
                  <div className="mt-3 text-[20px] font-semibold tabular-nums">{money(price)}</div>
                  <div className="text-[12px] text-muted flex items-center gap-1"><Clock className="size-3.5" />{o.eta}</div>
                </button>
              )
            })}
          </div>
        </Card>
        <Card className="animate-fade-up">
          <CardHeader title="3. Delivery address" icon={<MapPin />} />
          <div className="px-5 pb-5 grid sm:grid-cols-2 gap-3">
            {M.ADDRESSES.map((a) => (
              <button key={a.id} onClick={() => setAddr(a.id)} className={cn('text-left rounded-2xl border p-4 transition cursor-pointer flex gap-3', addr === a.id ? 'border-brand bg-brand-50' : 'border-line hover:border-stone-300')}>
                <span className="size-9 rounded-xl bg-surface border border-line grid place-items-center shrink-0">{a.label === 'Home' ? <Home className="size-4" /> : <Store className="size-4" />}</span>
                <div><div className="font-semibold text-sm">{a.label}</div><div className="text-[12.5px] text-muted">{a.line}</div><div className="text-[12px] text-muted">{a.phone}</div></div>
              </button>
            ))}
          </div>
        </Card>
      </div>
      <div>
        <Card className="p-5 lg:sticky lg:top-32 animate-fade-up">
          <h3 className="font-semibold">Order summary</h3>
          <div className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted">{sel.length} medicines · {partner.split(' ')[0]}</span><span className="tabular-nums">{money(sub)}</span></div>
            <div className="flex justify-between text-emerald-700"><span>Heart Care Plus · 10% off</span><span className="tabular-nums">− {money(disc)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Delivery</span><span className="tabular-nums">{offer.delivery ? money(offer.delivery) : 'Free'}</span></div>
            <div className="h-px bg-line" />
            <div className="flex justify-between font-semibold text-lg"><span>Total</span><span className="tabular-nums">{money(tot)}</span></div>
          </div>
          <div className="mt-4">
            <div className="text-[13px] font-medium text-ink/80 mb-2">Pay with</div>
            <Segmented className="w-full" value={method} onChange={setMethod} options={[{ id: 'esewa', label: 'eSewa' }, { id: 'khalti', label: 'Khalti' }, { id: 'card', label: 'Card' }, { id: 'cod', label: 'On delivery' }]} />
          </div>
          <Button size="lg" className="w-full mt-5" disabled={!sel.length} loading={pending} icon={<ShieldCheck className="size-4" />} onClick={submit}>Place order · {money(tot)}</Button>
          <p className="text-[12px] text-muted mt-3 text-center">Pharmacist verifies your prescription before dispatch.</p>
        </Card>
      </div>
      <SuccessModal o={done} onClose={() => { const o = done!; setDone(null); onPlaced(o) }} />
    </div>
  )
}

// ------------------------------------------------------------------ Lab
function LabFlow({ onPlaced }: { onPlaced: (o: Order) => void }) {
  const [sel, setSel] = useState<string[]>(['lt1', 'lt3', 'lt5'])
  const [home, setHome] = useState(true)
  const [day, setDay] = useState(1)
  const [slot, setSlot] = useState(M.COLLECTION_SLOTS[1])
  const [addr, setAddr] = useState(M.ADDRESSES[0].id)
  const [done, setDone] = useState<Order | null>(null)
  const [place, pending] = useAction(api.placeOrder, { success: (o) => `Lab booking ${o.id} confirmed` })
  const tests = M.LAB_CATALOG.filter((t) => sel.includes(t.id))
  const sub = tests.reduce((a, t) => a + t.price, 0)
  const disc = Math.round(sub * 0.15)
  const tot = sub - disc
  const fasting = tests.some((t) => t.fasting)
  const days = [1, 2, 3, 4].map((d) => new Date(Date.now() + d * 864e5).toISOString())
  const submit = async () => {
    const d = new Date(days[day - 1]); const [h, m] = slot.split(' – ')[0].split(':').map(Number); d.setHours(h, m, 0, 0)
    const o = await place({ kind: 'lab', patientId: 'u1', partner: 'Meridian Diagnostics', items: tests.map((t) => t.name), eta: d.toISOString(), total: tot, homeCollection: home })
    setDone(o)
  }
  return (
    <div className="grid lg:grid-cols-[1fr_360px] gap-6">
      <div className="space-y-5 min-w-0">
        <Card className="animate-fade-up">
          <CardHeader title="Choose tests" subtitle="Recommended for your care plan are marked" icon={<FlaskConical />} />
          <div className="px-5 pb-5 grid sm:grid-cols-2 gap-2.5">
            {M.LAB_CATALOG.map((t) => {
              const on = sel.includes(t.id)
              return (
                <button key={t.id} onClick={() => setSel((x) => on ? x.filter((y) => y !== t.id) : [...x, t.id])} className={cn('text-left rounded-2xl border p-3.5 transition cursor-pointer flex gap-3', on ? 'border-brand bg-brand-50' : 'border-line hover:border-stone-300')}>
                  <span className={cn('size-5 mt-0.5 rounded-md grid place-items-center shrink-0', on ? 'bg-brand text-white' : 'border border-stone-300')}>{on && <Check className="size-3.5" />}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap"><span className="font-semibold text-[14px]">{t.name}</span>{t.popular && <Badge tone="brand" className="h-5 text-[10.5px]">For you</Badge>}</div>
                    <div className="text-[12px] text-muted">{t.desc}</div>
                    <div className="text-[12px] text-muted mt-1">Report in {t.tat}{t.fasting ? ' · fasting' : ''}</div>
                  </div>
                  <span className="text-sm tabular-nums font-medium">{money(t.price)}</span>
                </button>
              )
            })}
          </div>
        </Card>
        <Card className="animate-fade-up">
          <CardHeader title="Sample collection" icon={<Home />} action={<Toggle checked={home} onChange={setHome} label={<span className="text-[13px]">Home collection</span>} />} />
          <div className="px-5 pb-5 space-y-4">
            <div className="grid grid-cols-4 gap-2">
              {days.map((d, i) => (
                <button key={d} onClick={() => setDay(i + 1)} className={cn('rounded-xl border py-2.5 text-center transition cursor-pointer', day === i + 1 ? 'border-brand bg-brand text-white' : 'border-line hover:border-stone-300')}>
                  <div className={cn('text-[11px]', day === i + 1 ? 'text-white/75' : 'text-muted')}>{fmtDay(d).split(' ')[0]}</div><div className="font-semibold tabular-nums">{new Date(d).getDate()}</div>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {M.COLLECTION_SLOTS.map((s) => <button key={s} onClick={() => setSlot(s)} className={cn('h-9 px-3.5 rounded-xl border text-[13px] tabular-nums transition cursor-pointer', slot === s ? 'border-brand bg-brand-50 text-brand-700 font-semibold' : 'border-line hover:border-stone-300')}>{s}</button>)}
            </div>
            {home ? (
              <div className="grid sm:grid-cols-2 gap-2.5">
                {M.ADDRESSES.map((a) => <button key={a.id} onClick={() => setAddr(a.id)} className={cn('text-left rounded-xl border p-3 text-[13px] transition cursor-pointer', addr === a.id ? 'border-brand bg-brand-50' : 'border-line')}><b>{a.label}</b><div className="text-muted">{a.line}</div></button>)}
              </div>
            ) : <div className="rounded-xl bg-stone-50 border border-line p-3 text-[13px] flex gap-2"><MapPin className="size-4 text-brand shrink-0" />Walk in at Meridian Diagnostics, Heart Institute ground floor · no queue with booking</div>}
            {fasting && <div className="rounded-xl bg-amber-50 border border-amber-100 text-amber-900 text-[13px] p-3">Some tests need 10–12 hours fasting. Water is fine. Take your morning medicines after the sample.</div>}
          </div>
        </Card>
      </div>
      <div>
        <Card className="p-5 lg:sticky lg:top-32 animate-fade-up">
          <h3 className="font-semibold">Booking summary</h3>
          <div className="mt-3 space-y-1.5">{tests.map((t) => <div key={t.id} className="flex justify-between text-[13px]"><span className="truncate pr-2">{t.name}</span><span className="tabular-nums">{money(t.price)}</span></div>)}</div>
          <div className="mt-3 pt-3 border-t border-line space-y-2 text-sm">
            <div className="flex justify-between text-emerald-700"><span>Membership · 15% off</span><span className="tabular-nums">− {money(disc)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Home collection</span><span>{home ? 'Free with plan' : '—'}</span></div>
            <div className="flex justify-between font-semibold text-lg pt-1"><span>Total</span><span className="tabular-nums">{money(tot)}</span></div>
          </div>
          <div className="mt-3 text-[12.5px] text-muted flex items-center gap-1.5"><Clock className="size-4" />{fmtDay(days[day - 1])} · {slot}</div>
          <Button size="lg" className="w-full mt-5" disabled={!tests.length} loading={pending} onClick={submit}>Confirm & pay {money(tot)}</Button>
        </Card>
      </div>
      <SuccessModal o={done} onClose={() => { const o = done!; setDone(null); onPlaced(o) }} />
    </div>
  )
}

function SuccessModal({ o, onClose }: { o: Order | null; onClose: () => void }) {
  if (!o) return null
  return (
    <Modal open onClose={onClose} size="sm" title="" footer={<Button onClick={onClose}>Track order</Button>}>
      <div className="text-center -mt-4">
        <div className="mx-auto size-16 rounded-full bg-emerald-50 text-emerald-600 grid place-items-center animate-fade-up"><CheckCircle2 className="size-9" /></div>
        <h3 className="font-display text-2xl mt-4">{o.kind === 'lab' ? 'Collection booked' : 'Order placed'}</h3>
        <p className="text-sm text-muted mt-1">{o.id} · {o.partner}</p>
        <p className="text-sm mt-3">{o.kind === 'lab' ? `Phlebotomist arrives ${fmtDay(o.eta)} at ${fmtTime(o.eta)}` : `Arriving ${fmtDay(o.eta)} by ${fmtTime(o.eta)}`}</p>
        <p className="text-[12px] text-muted mt-2">Updates will be sent via app, SMS and WhatsApp.</p>
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ Tracking
const PH_STEPS = [['placed', 'Placed'], ['confirmed', 'Rx verified'], ['dispatched', 'Out for delivery'], ['delivered', 'Delivered']] as const
const LB_STEPS = [['placed', 'Booked'], ['confirmed', 'Confirmed'], ['sample-collected', 'Sample collected'], ['processing', 'Processing'], ['report-ready', 'Report ready']] as const
function ActiveOrder({ o }: { o: Order }) {
  const toast = useToast()
  const steps = o.kind === 'lab' ? LB_STEPS : PH_STEPS
  const idx = Math.max(0, steps.findIndex(([s]) => s === o.status))
  return (
    <Card className="overflow-hidden animate-fade-up">
      <div className="p-5 flex flex-wrap items-start gap-3 justify-between">
        <div className="flex gap-3">
          <span className={cn('size-11 rounded-2xl grid place-items-center', o.kind === 'lab' ? 'bg-ai-50 text-ai' : 'bg-brand-50 text-brand')}>{o.kind === 'lab' ? <FlaskConical className="size-5" /> : <Package className="size-5" />}</span>
          <div><div className="font-semibold">{o.kind === 'lab' ? 'Lab tests' : 'Medicines'} · {o.id}</div><div className="text-[13px] text-muted">{o.partner} · placed {ago(o.created)}</div></div>
        </div>
        <div className="text-right"><div className="text-[12px] text-muted">{o.kind === 'lab' ? (o.homeCollection ? 'Home collection' : 'Walk-in') : 'Arriving'}</div><div className="font-semibold">{fmtDay(o.eta)} · {fmtTime(o.eta)}</div></div>
      </div>
      {o.kind === 'pharmacy' && o.status === 'dispatched' && <DeliveryMap />}
      <div className="px-5 py-5">
        <div className="flex">
          {steps.map(([s, l], i) => (
            <div key={s} className="flex-1 flex flex-col items-center relative">
              {i > 0 && <span className={cn('absolute top-3 right-1/2 w-full h-0.5', i <= idx ? 'bg-brand' : 'bg-stone-200')} />}
              <span className={cn('relative z-10 size-6 rounded-full grid place-items-center', i < idx ? 'bg-brand text-white' : i === idx ? 'bg-brand text-white animate-pulse-ring' : 'bg-surface border-2 border-stone-200')}>{i <= idx && <Check className="size-3.5" />}</span>
              <span className={cn('text-[11.5px] mt-2 text-center leading-tight', i <= idx ? 'text-ink font-medium' : 'text-muted')}>{l}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="px-5 py-3.5 border-t border-line bg-stone-50/60 flex flex-wrap items-center justify-between gap-3">
        <div className="text-[13px] text-muted truncate max-w-full">{o.items.join(' · ')}</div>
        <div className="flex gap-2">
          {o.kind === 'pharmacy' && o.status === 'dispatched' && <Button size="sm" variant="secondary" icon={<Phone className="size-4" />} onClick={() => toast.info('Calling rider Suman (+977 98411 •• 210) via masked number')}>Call rider</Button>}
          <Button size="sm" variant="ghost" icon={<MessageCircle className="size-4" />} onClick={() => toast.info('Support chat opened with ' + o.partner)}>Help</Button>
        </div>
      </div>
    </Card>
  )
}
function DeliveryMap() {
  const route = 'M40,150 C110,150 120,70 200,80 S300,140 360,60 L470,50'
  return (
    <div className="relative mx-5 rounded-2xl overflow-hidden border border-line bg-[var(--map-bg)] h-48">
      <svg viewBox="0 0 520 200" className="absolute inset-0 w-full h-full" preserveAspectRatio="xMidYMid slice">
        <defs><pattern id="blocks" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="var(--map-bg)" /><rect x="4" y="4" width="32" height="32" rx="6" fill="var(--map-block)" /></pattern></defs>
        <rect width="520" height="200" fill="url(#blocks)" />
        <path d="M0,110 L520,95" stroke="var(--map-road)" strokeWidth="14" />
        <path d="M250,0 L230,200" stroke="var(--map-road)" strokeWidth="12" />
        <path d="M420,0 L440,200" stroke="var(--map-road)" strokeWidth="10" />
        <path d={route} fill="none" stroke="var(--brand)" strokeOpacity="0.25" strokeWidth="8" strokeLinecap="round" />
        <path d={route} fill="none" stroke="var(--brand)" strokeWidth="3.5" strokeDasharray="6 8" strokeLinecap="round">
          <animate attributeName="stroke-dashoffset" from="0" to="-56" dur="1.6s" repeatCount="indefinite" />
        </path>
        <g><circle cx="40" cy="150" r="10" fill="var(--map-pin)" stroke="var(--brand)" strokeWidth="3" /></g>
        <g transform="translate(470,50)"><circle r="14" fill="var(--brand)" opacity="0.18"><animate attributeName="r" values="10;20;10" dur="2s" repeatCount="indefinite" /></circle><circle r="8" fill="var(--brand)" /></g>
        <g>
          <circle r="11" fill="var(--color-ink)"><animateMotion dur="14s" repeatCount="indefinite" keyPoints="0;0.62;0.62" keyTimes="0;0.7;1" calcMode="linear" path={route} /></circle>
        </g>
      </svg>
      <div className="absolute left-3 top-3 bg-surface/95 backdrop-blur rounded-xl shadow-card px-3 py-2 flex items-center gap-2.5">
        <span className="size-8 rounded-full bg-panel text-white grid place-items-center"><Bike className="size-4" /></span>
        <div className="leading-tight"><div className="text-[13px] font-semibold">Suman is on the way</div><div className="text-[11.5px] text-muted">2.4 km away · ~18 min</div></div>
      </div>
      <div className="absolute right-3 bottom-3 bg-surface/95 rounded-xl shadow-card px-3 py-1.5 text-[12px] flex items-center gap-1.5"><Home className="size-3.5 text-brand" /> Baluwatar-4</div>
      <div className="absolute left-3 bottom-3 bg-surface/95 rounded-xl shadow-card px-3 py-1.5 text-[12px] flex items-center gap-1.5"><Truck className="size-3.5 text-muted" /> MedPlus, Lazimpat</div>
    </div>
  )
}

function NotifyPrefs() {
  const [p, setP] = useState({ app: true, sms: true, whatsapp: true })
  const toast = useToast()
  const set = (k: keyof typeof p, v: boolean) => { setP({ ...p, [k]: v }); toast.info(`${k === 'app' ? 'App' : k === 'sms' ? 'SMS' : 'WhatsApp'} order updates ${v ? 'on' : 'off'}`) }
  return (
    <Card className="p-5 h-fit animate-fade-up">
      <h3 className="font-semibold">Order updates</h3>
      <p className="text-[13px] text-muted mt-0.5">How we tell you about dispatch, collection and reports</p>
      <div className="mt-4 space-y-3">
        <div className="rounded-xl border border-line px-4 py-3"><Toggle checked={p.app} onChange={(v) => set('app', v)} label={<span className="inline-flex items-center gap-2"><Smartphone className="size-4 text-muted" />App notifications</span>} /></div>
        <div className="rounded-xl border border-line px-4 py-3"><Toggle checked={p.sms} onChange={(v) => set('sms', v)} label={<span className="inline-flex items-center gap-2"><MessageCircle className="size-4 text-muted" />SMS</span>} description="+977 98010 •• 841" /></div>
        <div className="rounded-xl border border-line px-4 py-3"><Toggle checked={p.whatsapp} onChange={(v) => set('whatsapp', v)} label={<span className="inline-flex items-center gap-2"><span className="size-4 rounded-full bg-[#25d366] inline-block" />WhatsApp</span>} description="Includes live rider location" /></div>
      </div>
    </Card>
  )
}
