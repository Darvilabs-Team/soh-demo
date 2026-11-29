import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Activity, AlertTriangle, Ban, Bell, Building2, CalendarClock, Check, CheckCircle2, ChevronRight, Clock, Download, FileCheck2, FileText, FlaskConical, Home, MapPin,
  MessageCircle, Network, Phone, Pill, Play, Plug, Plus, Receipt, RotateCcw, Search, Share2, Smartphone, Sparkles, Star, TestTube2, Timer, TrendingUp, Truck, Webhook, Zap,
} from '../../components/icons'
import {
  Avatar, Badge, Button, Card, CardHeader, Checkbox, Drawer, EmptyState, Field, Input, Modal, PageHeader, PhaseBadge, Segmented, Select, Skeleton, SkeletonRows,
  Stat, StatusBadge, Table, Tabs, Td, Textarea, label,
} from '../../components/ui'
import { api } from '../../lib/api'
import { useAction, useAsync, useSession, useToast } from '../../lib/hooks'
import { cn, fmtDay, fmtTime, money } from '../../lib/utils'
import { ORG, PATIENTS, PRESCRIPTIONS, type Order } from '../../lib/data'
import {
  CANCEL_REASONS, LAB_CATALOG, ORDER_PATIENT_ADDRESS, flowFor, labReports, memberships, orderExtras, orders as ordersMock, partners as partnersMock,
  patientName, patientOf, refundableAmount, type Analyte, type LabReport, type PartnerDetail, type PartnerRow,
} from '../../lib/mock/commerce'
import { Mounted } from '../../components/motion'

type Tab = 'pharmacy' | 'lab' | 'partners'

const stepLabel: Record<string, string> = {
  placed: 'Placed', confirmed: 'Confirmed', dispatched: 'Dispatched', delivered: 'Delivered', 'sample-collected': 'Sample collected', processing: 'Processing', 'report-ready': 'Report ready',
}

function etaText(o: Order) {
  if (o.status === 'delivered' || o.status === 'report-ready') return 'Completed'
  const m = Math.round((new Date(o.eta).getTime() - Date.now()) / 60000)
  if (m <= 0) return 'Due now'
  if (m < 60) return `${m} min`
  return `${fmtDay(o.eta)} · ${fmtTime(o.eta)}`
}

const memberPct = (pid: string, kind: 'pharmacy' | 'lab') => {
  const p = patientOf(pid)
  if (!p?.membership) return 0
  const map: Record<string, string> = { 'Family Care': 'm1', 'Heart Care Plus': 'm2', 'Diabetes Care': 'm3', 'Executive Health': 'm4', 'Mother & Baby': 'm5' }
  const b = memberships.benefits(map[p.membership] ?? '')
  return kind === 'pharmacy' ? b.pharmacyPct : b.labPct
}

// ---------------------------------------------------------------------------
export default function Orders() {
  const { role } = useSession()
  const canManagePartners = role === 'admin' || role === 'concierge'
  const all = useAsync(() => api.orders(), [])
  const partners = useAsync(async () => ordersMock.enrichPartners(await api.partners()), [])
  const [tab, setTab] = useState<Tab>('pharmacy')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Order | null>(null)
  const [rxOpen, setRxOpen] = useState(false)
  const [labOpen, setLabOpen] = useState(false)
  const [addPartner, setAddPartner] = useState(false)

  const list = useMemo(() => {
    const s = q.toLowerCase()
    return (all.data ?? []).filter((o) => o.kind === tab).filter((o) => !s || (o.id + patientName(o.patientId) + o.partner + o.items.join(' ')).toLowerCase().includes(s))
  }, [all.data, tab, q])
  const counts = useMemo(() => ({ pharmacy: (all.data ?? []).filter((o) => o.kind === 'pharmacy').length, lab: (all.data ?? []).filter((o) => o.kind === 'lab').length }), [all.data])
  const active = (all.data ?? []).filter((o) => o.status !== 'delivered' && o.status !== 'report-ready')

  const update = (o: Order) => { all.setData((d) => d?.map((x) => (x.id === o.id ? o : x))); setOpen(o) }
  const placed = (o: Order) => { all.setData((d) => [o, ...(d ?? [])]); setTab(o.kind); setOpen(o) }

  return (
    <div>
      <PageHeader
        eyebrow={<span className="inline-flex items-center gap-2">Commerce <PhaseBadge /></span>}
        title="Pharmacy & lab orders"
        subtitle="Send e-prescriptions to partner pharmacies, book lab tests with home sample collection and track every order to the patient's door."
        actions={
          <>
            <Button variant="secondary" icon={<TestTube2 className="size-4" />} onClick={() => setLabOpen(true)}>Book lab test</Button>
            <Button icon={<Pill className="size-4" />} onClick={() => setRxOpen(true)}>New order from e-prescription</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-up">
        <Stat label="Active orders" value={all.loading ? '—' : active.length} icon={<Truck />} hint={`${active.filter((o) => o.kind === 'lab').length} lab · ${active.filter((o) => o.kind === 'pharmacy').length} pharmacy`} />
        <Stat label="Avg. delivery time" value="2h 14m" icon={<Timer />} tone="success" delta={{ value: '18 min', up: false, good: true }} hint="vs last month" />
        <Stat label="Home collections today" value="38" icon={<Home />} tone="ai" hint="6 phlebotomists on route" />
        <Stat label="Member savings MTD" value="Rs. 1.9 L" icon={<Sparkles />} tone="warning" hint="Auto-applied at checkout" />
      </div>

      <Card className="mt-6 animate-fade-up">
        <Tabs className="px-3" value={tab} onChange={setTab} tabs={[
          { id: 'pharmacy', label: <span className="inline-flex items-center gap-1.5"><Pill className="size-4" />Pharmacy</span>, count: counts.pharmacy },
          { id: 'lab', label: <span className="inline-flex items-center gap-1.5"><FlaskConical className="size-4" />Lab</span>, count: counts.lab },
          { id: 'partners', label: <span className="inline-flex items-center gap-1.5"><Network className="size-4" />Partners</span>, count: partners.data?.length },
        ]} />
        {tab !== 'partners' ? (
          <>
            <div className="flex flex-col sm:flex-row gap-3 justify-between px-5 py-4">
              <Input icon={<Search />} placeholder="Search order, patient, partner, item…" value={q} onChange={(e) => setQ(e.target.value)} className="sm:w-80" />
              <div className="flex items-center gap-2 text-[12.5px] text-muted"><span className="relative flex size-2"><span className="absolute inline-flex size-full rounded-full bg-emerald-400 opacity-75 animate-ping" /><span className="relative size-2 rounded-full bg-emerald-500" /></span>Live tracking · partner webhooks connected</div>
            </div>
            {all.loading ? <SkeletonRows rows={4} /> : list.length === 0 ? (
              <EmptyState icon={tab === 'lab' ? <FlaskConical /> : <Pill />} title={q ? 'No matching orders' : `No ${tab} orders yet`} body="Orders placed from e-prescriptions and lab bookings appear here with live status." action={<Button onClick={() => (tab === 'lab' ? setLabOpen(true) : setRxOpen(true))}>{tab === 'lab' ? 'Book lab test' : 'New pharmacy order'}</Button>} />
            ) : (
              <div className="divide-y divide-line border-t border-line">
                {list.map((o) => <OrderRow key={o.id} o={o} onClick={() => setOpen(o)} />)}
              </div>
            )}
          </>
        ) : (
          <PartnersTab rows={partners.data} loading={partners.loading} canManage={canManagePartners} onAdd={() => setAddPartner(true)} orders={all.data ?? []} />
        )}
      </Card>

      <Mounted value={open}>{(open, isOpen) => <OrderDrawer open={isOpen} o={open} onClose={() => setOpen(null)} onUpdate={update} onPlaced={placed} />}</Mounted>
      <RxOrderModal open={rxOpen} onClose={() => setRxOpen(false)} onPlaced={(o) => { setRxOpen(false); placed(o) }} />
      <LabModal open={labOpen} onClose={() => setLabOpen(false)} onPlaced={(o) => { setLabOpen(false); placed(o) }} />
      <AddPartnerModal open={addPartner} onClose={() => setAddPartner(false)} onAdded={(p) => { partners.setData((d) => [...(d ?? []), p]); setAddPartner(false) }} />
    </div>
  )
}

// ---------------------------------------------------------------------------
function Stepper({ o, compact }: { o: Order; compact?: boolean }) {
  const flow = flowFor(o)
  const cur = flow.indexOf(o.status)
  return (
    <div className="flex items-start w-full">
      {flow.map((s, i) => (
        <div key={s} className={cn('flex items-start', i < flow.length - 1 && 'flex-1')}>
          <div className="flex flex-col items-center">
            <span className={cn('grid place-items-center rounded-full transition', compact ? 'size-4' : 'size-7', i < cur ? 'bg-brand text-white' : i === cur ? 'bg-brand text-white ring-4 ring-brand/15' : 'bg-surface border-2 border-stone-200 text-stone-300')}>
              {i < cur ? <Check className={compact ? 'size-2.5' : 'size-3.5'} strokeWidth={3} /> : i === cur ? <span className={cn('rounded-full bg-surface', compact ? 'size-1.5' : 'size-2')} /> : null}
            </span>
            {!compact && <span className={cn('text-[11.5px] mt-1.5 text-center leading-tight w-16', i <= cur ? 'text-ink font-medium' : 'text-muted')}>{stepLabel[s]}</span>}
          </div>
          {i < flow.length - 1 && <div className={cn('flex-1 h-0.5 rounded-full', compact ? 'mt-[7px] mx-0.5' : 'mt-3.5 mx-1', i < cur ? 'bg-brand' : 'bg-stone-200')} />}
        </div>
      ))}
    </div>
  )
}

function OrderRow({ o, onClick }: { o: Order; onClick: () => void }) {
  const p = patientOf(o.patientId)
  const cancelled = orderExtras.isCancelled(o.id)
  const done = o.status === 'delivered' || o.status === 'report-ready'
  return (
    <button onClick={onClick} className="w-full text-left grid grid-cols-1 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto] gap-4 items-center px-5 py-4 hover:bg-stone-50/70 transition cursor-pointer group">
      <div className="flex items-center gap-3 min-w-0">
        <Avatar name={patientName(o.patientId)} size={38} />
        <div className="min-w-0">
          <div className="flex items-center gap-2"><span className="font-medium truncate">{patientName(o.patientId)}</span>{p?.membership && <Badge tone="brand" className="hidden sm:inline-flex">{p.membership}</Badge>}</div>
          <div className="text-[12.5px] text-muted truncate">{o.id} · {o.items.length} item{o.items.length > 1 && 's'} · {o.items[0]}</div>
        </div>
      </div>
      <div className="min-w-0">
        <div className="text-[13px] font-medium truncate">{o.partner}</div>
        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
          <StatusBadge status={cancelled ? 'cancelled' : o.status} />
          {!cancelled && o.homeCollection && <Badge tone="ai"><Home className="size-3" />Home collection</Badge>}
          {!cancelled && o.kind === 'lab' && o.status === 'report-ready' && <Badge tone="success"><FileText className="size-3" />Report ready</Badge>}
        </div>
      </div>
      <div className="max-w-[300px] w-full">
        {cancelled ? <div className="text-[12.5px] text-muted">Cancelled · refund {money(orderExtras.cancellation(o.id)?.refund ?? 0)} issued</div>
          : <><Stepper o={o} compact /><div className="text-[12px] text-muted mt-1.5">{stepLabel[o.status]} · {done ? 'completed' : `next update ${o.kind === 'lab' ? 'from lab' : 'from rider'}`}</div></>}
      </div>
      <div className="flex items-center gap-4 lg:justify-end">
        <div className="lg:text-right">
          <div className={cn('text-[13px] font-semibold tabular-nums flex items-center gap-1 lg:justify-end', cancelled ? 'text-muted' : done ? 'text-emerald-700' : 'text-ink')}><Clock className="size-3.5" />{cancelled ? 'Cancelled' : etaText(o)}</div>
          <div className="text-[12px] text-muted tabular-nums">{money(o.total)}</div>
        </div>
        <ChevronRight className="size-4 text-stone-300 group-hover:text-ink transition" />
      </div>
    </button>
  )
}

// ---------------------------------------------------------------------------
const ROUTE = 'M 52 168 C 110 168, 120 120, 170 112 S 240 60, 290 86 S 360 150, 410 70'
function DeliveryMap({ o }: { o: Order }) {
  const ref = useRef<SVGPathElement>(null)
  const isLab = o.kind === 'lab'
  const start = o.status === 'dispatched' || o.status === 'confirmed' ? 0.48 : o.status === 'placed' ? 0 : 1
  const [prog, setProg] = useState(start)
  const [len, setLen] = useState(600)
  const [pt, setPt] = useState({ x: 52, y: 168 })
  const moving = (o.kind === 'pharmacy' && o.status === 'dispatched') || (isLab && o.homeCollection && o.status === 'confirmed')
  useEffect(() => { setProg(start) }, [o.status]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!moving) return
    const t = setInterval(() => setProg((p) => (p >= 0.93 ? 0.93 : p + 0.004)), 120)
    return () => clearInterval(t)
  }, [moving])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const L = el.getTotalLength()
    setLen(L)
    const p = el.getPointAtLength(L * prog)
    setPt({ x: p.x, y: p.y })
  }, [prog])
  const mins = Math.max(3, Math.round((1 - prog) * 46))
  return (
    <div className="rounded-2xl border border-line overflow-hidden bg-[var(--color-surface-2)]">
      <div className="relative">
        <svg viewBox="0 0 460 220" className="w-full h-auto block">
          <defs>
            <pattern id="streets" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M 40 0 L 0 0 0 40" fill="none" stroke="var(--color-line)" strokeWidth="1" /></pattern>
          </defs>
          <rect width="460" height="220" fill="url(#streets)" />
          <path d="M -10 30 C 80 60, 140 0, 240 22 S 380 10, 470 36" fill="none" stroke="var(--map-water)" strokeWidth="14" strokeLinecap="round" />
          {[[20, 60, 70, 40], [110, 140, 50, 50], [200, 120, 60, 36], [300, 150, 80, 46], [330, 40, 60, 30], [60, 190, 90, 24], [240, 170, 40, 40]].map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} rx="6" fill="var(--color-line)" />)}
          <rect x="140" y="40" width="70" height="44" rx="10" fill="var(--map-block)" />
          <path d="M 0 140 L 460 100" stroke="var(--map-road)" strokeWidth="9" /><path d="M 250 0 L 270 220" stroke="var(--map-road)" strokeWidth="9" />
          <path d={ROUTE} fill="none" stroke="var(--map-road)" strokeWidth="9" strokeLinecap="round" />
          <path ref={ref} d={ROUTE} fill="none" stroke="var(--brand)" strokeOpacity="0.3" strokeWidth="4" strokeDasharray="2 7" strokeLinecap="round" />
          <path d={ROUTE} fill="none" stroke="var(--brand)" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${len * prog} ${len}`} />
          <g transform="translate(52 168)"><circle r="13" fill="var(--map-pin)" stroke="var(--brand)" strokeWidth="2" /><text textAnchor="middle" y="4" fontSize="12" fontWeight="700" fill="var(--brand)">{isLab ? 'L' : 'Rx'}</text></g>
          <g transform="translate(410 70)"><circle r="16" fill="var(--brand)" opacity="0.15" /><circle r="9" fill="var(--brand)" /><circle r="3.5" fill="var(--map-pin)" /></g>
          {prog > 0 && prog < 1 && (
            <g transform={`translate(${pt.x} ${pt.y})`}>
              <circle r="16" fill="#6d5dfc" opacity="0.18"><animate attributeName="r" values="10;20;10" dur="1.8s" repeatCount="indefinite" /><animate attributeName="opacity" values="0.35;0;0.35" dur="1.8s" repeatCount="indefinite" /></circle>
              <circle r="8" fill="#6d5dfc" stroke="var(--map-road)" strokeWidth="3" />
            </g>
          )}
        </svg>
        <div className="absolute top-3 left-3 rounded-xl bg-surface/95 backdrop-blur shadow-card border border-line px-3 py-2 text-[12px]">
          <div className="text-muted">{isLab ? 'Phlebotomist' : 'Rider'}</div>
          <div className="font-semibold">{isLab ? 'Bimala Khadka' : 'Sujan Tamang'}</div>
        </div>
        <div className="absolute top-3 right-3 rounded-xl bg-panel text-white px-3 py-2 text-[12px] text-right">
          <div className="text-white/60">{moving ? 'Arriving in' : prog >= 1 ? 'Arrived' : 'Not started'}</div>
          <div className="font-semibold tabular-nums">{moving ? `~${mins} min` : prog >= 1 ? fmtTime(o.eta) : 'Awaiting pickup'}</div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 px-4 py-3 bg-surface border-t border-line text-[12.5px]">
        <span className="flex items-center gap-1.5 text-muted min-w-0"><MapPin className="size-3.5 shrink-0 text-brand" /><span className="truncate">{ORDER_PATIENT_ADDRESS[o.patientId] ?? patientOf(o.patientId)?.city}</span></span>
        <span className="text-muted whitespace-nowrap tabular-nums">{(4.6 * (1 - prog)).toFixed(1)} km left</span>
      </div>
    </div>
  )
}

const channelIcon = (c: string) => (c === 'WhatsApp' ? <MessageCircle className="size-3.5" /> : c === 'SMS' ? <Smartphone className="size-3.5" /> : <Bell className="size-3.5" />)

function OrderDrawer({ open, o, onClose, onUpdate, onPlaced }: { open: boolean; o: Order; onClose: () => void; onUpdate: (o: Order) => void; onPlaced: (o: Order) => void }) {
  const [contact, setContact] = useState(false)
  const [report, setReport] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelled, setCancelled] = useState(() => orderExtras.cancellation(o.id))
  const [advance, advancing] = useAction(ordersMock.advance, { success: (r) => `${r.id} · ${stepLabel[r.status]} — patient notified on app & WhatsApp` })
  const [repeat, repeating] = useAction(api.placeOrder, { success: (r) => `${r.id} placed again with ${r.partner}` })
  const tl = ordersMock.timeline(o)
  const notes = ordersMock.notifications(o)
  const done = o.status === 'delivered' || o.status === 'report-ready'
  const hasReport = o.kind === 'lab' && o.status === 'report-ready'
  const pct = memberPct(o.patientId, o.kind)
  const showMap = (o.kind === 'pharmacy' || o.homeCollection) && !cancelled
  return (
    <Drawer open={open} onClose={onClose} width={600} title={<span className="flex items-center gap-2">{o.id}{cancelled ? <StatusBadge status="cancelled" /> : <StatusBadge status={o.status} />}</span>} subtitle={`${patientName(o.patientId)} · ${o.partner}`}
      footer={cancelled ? (
        <Button variant="secondary" loading={repeating} icon={<RotateCcw className="size-4" />} onClick={async () => onPlaced(await repeat(orderExtras.repeat(o)))}>Place again</Button>
      ) : (
        <>
          {!done && <Button variant="ghost" className="text-rose-600 hover:bg-rose-50 mr-auto" icon={<Ban className="size-4" />} onClick={() => setCancelOpen(true)}>Cancel order</Button>}
          {hasReport && <Button variant="secondary" icon={<FileText className="size-4" />} onClick={() => setReport(true)}>View report</Button>}
          {done && !hasReport && <Button variant="secondary" loading={repeating} icon={<RotateCcw className="size-4" />} onClick={async () => onPlaced(await repeat(orderExtras.repeat(o)))}>Reorder</Button>}
          {!done && <Button variant="secondary" icon={<Phone className="size-4" />} onClick={() => setContact(true)}>Contact partner</Button>}
          {!done && <Button loading={advancing} icon={<Zap className="size-4" />} onClick={async () => onUpdate(await advance(o))}>Push next status</Button>}
          {done && !hasReport && <Button variant="secondary" icon={<Phone className="size-4" />} onClick={() => setContact(true)}>Contact partner</Button>}
        </>
      )}>
      <div className="space-y-6">
        {cancelled && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 flex gap-3">
            <AlertTriangle className="size-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-rose-900">Order cancelled</div>
              <div className="text-[12.5px] text-rose-800 mt-0.5">{cancelled.reason} · {fmtDay(cancelled.at)} {fmtTime(cancelled.at)} by {cancelled.by}</div>
              <div className="text-[12.5px] text-rose-800 mt-1">Refund {money(cancelled.refund)} → {cancelled.refundTo}{cancelled.refund < o.total && ` · ${money(o.total - cancelled.refund)} retained per partner policy`}</div>
            </div>
          </div>
        )}
        {!cancelled && <div className="pt-1"><Stepper o={o} /></div>}
        {showMap && <DeliveryMap o={o} />}
        {!showMap && !cancelled && (
          <div className="rounded-2xl border border-line p-4 flex items-center gap-4">
            <span className="size-11 rounded-xl bg-brand-50 text-brand grid place-items-center"><Building2 className="size-5" /></span>
            <div className="flex-1"><div className="font-medium">Clinic sample collection</div><div className="text-[12.5px] text-muted">{ORG.locations[0].name} · Lab desk, Ground floor</div></div>
            <Badge tone={done ? 'success' : 'info'}>{done ? 'Report filed' : etaText(o)}</Badge>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-line p-4">
            <div className="text-[12px] uppercase tracking-wider text-muted font-semibold mb-2">{o.kind === 'lab' ? 'Tests' : 'Items'}</div>
            <ul className="space-y-1.5 text-[13px]">{o.items.map((it) => <li key={it} className="flex gap-2"><span className="mt-1.5 size-1.5 rounded-full bg-brand shrink-0" />{it}</li>)}</ul>
            <div className="border-t border-line mt-3 pt-2.5 flex justify-between text-[13px]"><span className="text-muted">Total{pct ? ` · ${pct}% member discount` : ''}</span><span className="font-semibold tabular-nums">{money(o.total)}</span></div>
          </div>
          <div className="rounded-2xl border border-line p-4">
            <div className="text-[12px] uppercase tracking-wider text-muted font-semibold mb-2">Milestones</div>
            <ol className="relative space-y-3">
              {tl.map((s, i) => (
                <li key={s.status} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span className={cn('size-2.5 rounded-full mt-1', s.current ? 'bg-brand ring-4 ring-brand/15' : s.done ? 'bg-brand' : 'bg-stone-200')} />
                    {i < tl.length - 1 && <span className={cn('w-px flex-1 mt-1', s.done ? 'bg-brand-200' : 'bg-stone-200')} />}
                  </div>
                  <div className="pb-1 min-w-0">
                    <div className={cn('text-[13px] font-medium', !s.done && 'text-muted')}>{s.label}</div>
                    <div className="text-[11.5px] text-muted">{s.done ? `${fmtDay(s.at)} · ${fmtTime(s.at)}` : `Expected ${fmtTime(s.at)}`}{s.done && ` · ${s.note}`}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div>
          <div className="text-[12px] uppercase tracking-wider text-muted font-semibold mb-2">Notifications sent to patient</div>
          <div className="space-y-2">
            {notes.map((n, i) => (
              <div key={i} className="flex items-start gap-3 rounded-xl bg-stone-50 border border-line px-3.5 py-2.5">
                <span className={cn('size-7 rounded-lg grid place-items-center shrink-0', n.channel === 'WhatsApp' ? 'bg-emerald-100 text-emerald-700' : n.channel === 'SMS' ? 'bg-sky-100 text-sky-700' : 'bg-brand-100 text-brand-700')}>{channelIcon(n.channel)}</span>
                <div className="flex-1 min-w-0"><div className="text-[13px]">{n.text}</div><div className="text-[11.5px] text-muted mt-0.5">{n.channel} · {fmtTime(n.at)} · <span className="text-emerald-700">Delivered</span></div></div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <ContactPartnerModal open={contact} partner={o.partner} orderId={o.id} onClose={() => setContact(false)} />
      <Mounted value={report}>{(report, isOpen) => <LabReportModal open={isOpen} o={o} onClose={() => setReport(false)} />}</Mounted>
      <CancelOrderModal open={cancelOpen} o={o} onClose={() => setCancelOpen(false)} onCancelled={(c) => { setCancelled(c); setCancelOpen(false); onUpdate({ ...o }) }} />
    </Drawer>
  )
}

// ---------------------------------------------------------------------------
const flagTone: Record<Analyte['flag'], string> = {
  normal: 'text-ink', low: 'text-sky-700 font-semibold', high: 'text-amber-700 font-semibold', critical: 'text-rose-700 font-semibold',
}
const flagMark: Record<Analyte['flag'], string> = { normal: '', low: 'L', high: 'H', critical: 'C' }

function ReportTable({ r }: { r: LabReport }) {
  return (
    <div className="space-y-4">
      {r.panels.map((pan) => (
        <div key={pan.name} className="rounded-2xl border border-line overflow-hidden">
          <div className="px-4 py-2.5 bg-stone-50 border-b border-line text-[12px] uppercase tracking-wider font-semibold text-muted">{pan.name}</div>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-[11.5px] uppercase tracking-wider text-muted">
                <th className="text-left font-semibold px-4 py-2">Analyte</th>
                <th className="text-right font-semibold px-2 py-2">Result</th>
                <th className="text-left font-semibold px-2 py-2">Unit</th>
                <th className="text-left font-semibold px-2 py-2 hidden sm:table-cell">Reference</th>
                <th className="text-right font-semibold px-4 py-2 hidden sm:table-cell">Previous</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {pan.analytes.map((a) => (
                <tr key={a.name} className={cn(a.flag !== 'normal' && 'bg-amber-50/40')}>
                  <td className="px-4 py-2"><div className="font-medium">{a.name}</div><div className="text-[11px] text-muted tabular-nums">LOINC {a.loinc}</div></td>
                  <td className={cn('px-2 py-2 text-right tabular-nums whitespace-nowrap', flagTone[a.flag])}>{a.value}{flagMark[a.flag] && <sup className="ml-0.5">{flagMark[a.flag]}</sup>}</td>
                  <td className="px-2 py-2 text-muted whitespace-nowrap">{a.unit || '—'}</td>
                  <td className="px-2 py-2 text-muted whitespace-nowrap hidden sm:table-cell">{a.range}</td>
                  <td className="px-4 py-2 text-right text-muted tabular-nums hidden sm:table-cell">{a.prev ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}

function LabReportModal({ open, o, onClose }: { open: boolean; o: Order; onClose: () => void }) {
  const [r, setR] = useState<LabReport>(() => labReports.get(o))
  const [file, filing] = useAction(labReports.fileToChart, { success: (x) => `Filed to patient chart as ${x.chartRef}` })
  const [share, sharing] = useAction(labReports.share, { success: 'Report shared — patient notified on app & WhatsApp' })
  const [dl, downloading] = useAction(labReports.download, { success: (x) => `${x.file} (${x.size}) downloaded` })
  return (
    <Modal open={open} onClose={onClose} size="xl" title={<span className="flex items-center gap-2">Lab report · {o.id}{r.abnormal > 0 && <Badge tone="warning">{r.abnormal} outside range</Badge>}</span>}
      subtitle={`${patientName(o.patientId)} · ${o.partner} · accession ${r.accession}`}
      footer={<>
        <Button variant="ghost" loading={downloading} icon={<Download className="size-4" />} onClick={() => dl(o.id)}><span className="hidden sm:inline">Download </span>PDF</Button>
        <span className="flex-1" />
        <Button variant="secondary" loading={sharing} icon={<Share2 className="size-4" />} onClick={async () => { await share(o.id, 'WhatsApp'); setR(labReports.get(o)) }}>Share<span className="hidden sm:inline"> with patient</span></Button>
        <Button loading={filing} disabled={r.filed} icon={<FileCheck2 className="size-4" />} onClick={async () => { await file(o.id); setR(labReports.get(o)) }}>{r.filed ? 'Filed' : 'File'}<span className="hidden sm:inline"> to chart</span></Button>
      </>}>
      <div className="space-y-5">
        <div className="grid sm:grid-cols-4 gap-3 text-[12.5px]">
          {[['Collected', `${fmtDay(r.collected)} · ${fmtTime(r.collected)}`], ['Reported', `${fmtDay(r.reported)} · ${fmtTime(r.reported)}`], ['Method', r.method], ['Verified by', r.verifiedBy]].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-line px-3 py-2.5 min-w-0"><div className="text-muted text-[11px] uppercase tracking-wider">{k}</div><div className="font-medium mt-0.5 break-words">{v}</div></div>
          ))}
        </div>
        <ReportTable r={r} />
        <div className="rounded-2xl border border-line p-4">
          <div className="text-[12px] uppercase tracking-wider text-muted font-semibold mb-1.5">Interpretation</div>
          <p className="text-[13.5px] leading-relaxed">{r.interpretation}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
          {r.filed ? <Badge tone="success"><FileCheck2 className="size-3" />Filed to chart{r.filedAt && ` · ${fmtTime(r.filedAt)}`}</Badge> : <Badge tone="neutral">Not yet filed to the chart</Badge>}
          {r.sharedAt && <Badge tone="brand"><Share2 className="size-3" />Shared with patient · {fmtTime(r.sharedAt)}</Badge>}
          <span>L = below range · H = above range</span>
        </div>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
function CancelOrderModal({ open, o, onClose, onCancelled }: { open: boolean; o: Order; onClose: () => void; onCancelled: (c: NonNullable<ReturnType<typeof orderExtras.cancellation>>) => void }) {
  const { role } = useSession()
  const [reason, setReason] = useState(CANCEL_REASONS[0])
  const [note, setNote] = useState('')
  const [refundTo, setRefundTo] = useState(patientOf(o.patientId)?.membership ? 'Membership credit' : 'Original payment method')
  const refund = refundableAmount(o)
  const retained = o.total - refund
  const [run, pending] = useAction(orderExtras.cancel, { success: (c) => `${c.orderId} cancelled · ${money(c.refund)} refunded to ${c.refundTo}` })
  const by = role === 'admin' ? 'Anil Basnet' : role === 'concierge' ? 'Sunita Maharjan' : role === 'provider' ? 'Dr. Ananya Sharma' : 'Grace Thomas'
  return (
    <Modal open={open} onClose={onClose} title={`Cancel ${o.id}`} subtitle={`${patientName(o.patientId)} · ${o.partner}`}
      footer={<><Button variant="ghost" onClick={onClose}>Keep order</Button><Button variant="danger" loading={pending} onClick={async () => onCancelled(await run(o, note.trim() ? `${reason} — ${note.trim()}` : reason, refundTo, by))}>Cancel & refund {money(refund)}</Button></>}>
      <div className="space-y-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-900 flex gap-2.5">
          <AlertTriangle className="size-4 shrink-0 mt-0.5" />
          <span>{o.partner} will be notified immediately and the patient receives a cancellation message on app, SMS and WhatsApp. This cannot be undone — a new order would have to be placed.</span>
        </div>
        <Field label="Reason"><Select value={reason} onChange={(e) => setReason(e.target.value)}>{CANCEL_REASONS.map((r) => <option key={r}>{r}</option>)}</Select></Field>
        <Field label="Note for the partner" hint="Optional — included in the cancellation webhook"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. patient admitted this morning, please do not dispatch" /></Field>
        <Field label="Refund to"><Select value={refundTo} onChange={(e) => setRefundTo(e.target.value)}>
          <option>Original payment method</option>
          {patientOf(o.patientId)?.membership && <option>Membership credit</option>}
          <option>Patient wallet</option>
        </Select></Field>
        <div className="rounded-2xl bg-stone-50 border border-line p-4 text-[13.5px] space-y-1.5">
          <div className="flex justify-between"><span className="text-muted">Order value</span><span className="tabular-nums">{money(o.total)}</span></div>
          {retained > 0 && <div className="flex justify-between text-amber-700"><span>Retained · {o.kind === 'pharmacy' ? 'dispatched, restocking fee' : 'sample already collected'}</span><span className="tabular-nums">−{money(retained)}</span></div>}
          <div className="flex justify-between font-semibold border-t border-line pt-2"><span>Refund</span><span className="tabular-nums">{money(refund)}</span></div>
        </div>
      </div>
    </Modal>
  )
}

function ContactPartnerModal({ open, partner, orderId, onClose }: { open: boolean; partner: string; orderId: string; onClose: () => void }) {
  const [ch, setCh] = useState<'call' | 'whatsapp' | 'ticket'>('whatsapp')
  const [msg, setMsg] = useState(`Hi team, please share an updated ETA for ${orderId}. The patient is a cardiac patient — kindly prioritise.`)
  const [run, pending] = useAction(ordersMock.contactPartner, { success: (r) => (ch === 'call' ? `Calling ${r.partner} pharmacist desk…` : `Message sent to ${r.partner} · ticket ${r.ticket}`) })
  return (
    <Modal open={open} onClose={onClose} title={`Contact ${partner}`} subtitle={`Regarding ${orderId}`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} onClick={async () => { await run(partner, ch, msg); onClose() }}>{ch === 'call' ? 'Start call' : 'Send'}</Button></>}>
      <div className="space-y-4">
        <Segmented value={ch} onChange={setCh} options={[{ id: 'whatsapp', label: 'WhatsApp' }, { id: 'call', label: 'Call desk' }, { id: 'ticket', label: 'Raise ticket' }]} />
        {ch !== 'call' ? <Field label="Message"><Textarea value={msg} onChange={(e) => setMsg(e.target.value)} /></Field> : (
          <div className="rounded-xl border border-line p-4 flex items-center gap-3"><Avatar name="Prakash Shah" /><div className="flex-1"><div className="font-medium">Pharmacist on duty</div><div className="text-[12.5px] text-muted">Partner hotline · avg. answer 22s</div></div><Phone className="size-4 text-brand" /></div>
        )}
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
function RxOrderModal({ open, onClose, onPlaced }: { open: boolean; onClose: () => void; onPlaced: (o: Order) => void }) {
  const rxPatients = useMemo(() => PATIENTS.filter((p) => PRESCRIPTIONS.some((r) => r.patientId === p.id && r.status === 'active')), [])
  const others = PATIENTS.filter((p) => !rxPatients.includes(p)).slice(0, 4)
  const [pid, setPid] = useState(rxPatients[0]?.id ?? 'u1')
  const rxs = PRESCRIPTIONS.filter((r) => r.patientId === pid && r.status === 'active')
  const [rxId, setRxId] = useState(rxs[0]?.id ?? '')
  const rx = PRESCRIPTIONS.find((r) => r.id === rxId)
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const quotes = useAsync(() => (rxId ? ordersMock.quotes(rxId) : Promise.resolve([])), [rxId, open])
  const [partner, setPartner] = useState('MedPlus Pharmacy')
  const [addr, setAddr] = useState(ORDER_PATIENT_ADDRESS[pid] ?? '')
  const pct = memberPct(pid, 'pharmacy')
  const q = quotes.data?.find((x) => x.partner === partner)
  const items = rx?.items.filter((it) => picked[it.drug] !== false) ?? []
  const ratio = rx ? items.length / rx.items.length : 1
  const gross = Math.round((q?.price ?? 0) * ratio)
  const disc = Math.round((gross * pct) / 100)
  const total = gross - disc + (gross > 1500 ? 0 : 80)
  const cheapest = quotes.data?.reduce((a, b) => (a.price < b.price ? a : b))
  const fastest = quotes.data?.reduce((a, b) => (a.etaMins < b.etaMins ? a : b))
  const [run, pending] = useAction(api.placeOrder, { success: (o) => `${o.id} sent to ${o.partner} · ${patientName(o.patientId).split(' ')[0]} notified on WhatsApp` })
  const submit = async () => {
    const eta = new Date(Date.now() + (q?.etaMins ?? 120) * 60000).toISOString()
    const o = await run({ kind: 'pharmacy', patientId: pid, partner, items: items.map((it) => `${it.drug} ${it.strength} ×${it.freq.startsWith('Twice') ? 60 : 30}`), eta, total })
    onPlaced(o)
  }
  return (
    <Modal open={open} onClose={onClose} size="xl" title="New order from e-prescription" subtitle="Signed prescriptions are sent to the partner pharmacy with a verified digital signature."
      footer={<><span className="text-[13px] text-muted mr-auto hidden sm:block">{items.length} items · {partner}</span><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} disabled={!items.length || !q || !addr} onClick={submit}>Place order · {money(total)}</Button></>}>
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <Field label="Patient">
            <Select value={pid} onChange={(e) => { setPid(e.target.value); const r = PRESCRIPTIONS.find((x) => x.patientId === e.target.value && x.status === 'active'); setRxId(r?.id ?? ''); setPicked({}); setAddr(ORDER_PATIENT_ADDRESS[e.target.value] ?? '') }}>
              {rxPatients.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.mrn}</option>)}
              <optgroup label="No active e-prescription">{others.map((p) => <option key={p.id} value={p.id} disabled>{p.name}</option>)}</optgroup>
            </Select>
          </Field>
          {rx ? (
            <div className="rounded-2xl border border-line overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 bg-stone-50 border-b border-line">
                <div><div className="text-[13px] font-semibold">Prescription {rx.id.toUpperCase()}</div><div className="text-[12px] text-muted">Dr. Ananya Sharma · {fmtDay(rx.date)} · digitally signed</div></div>
                <StatusBadge status="active" />
              </div>
              <div className="divide-y divide-line">
                {rx.items.map((it) => (
                  <div key={it.drug} className="flex items-center gap-3 px-4 py-2.5">
                    <Checkbox checked={picked[it.drug] !== false} onChange={(v) => setPicked((p) => ({ ...p, [it.drug]: v }))} />
                    <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium">{it.drug} <span className="text-muted font-normal">{it.strength}</span></div><div className="text-[12px] text-muted">{it.dose} · {it.freq} · {it.duration}</div></div>
                  </div>
                ))}
              </div>
            </div>
          ) : <EmptyState icon={<Pill />} title="No active prescription" body="Sign an e-prescription from the patient chart first." />}
          <Field label="Delivery address" hint="Rider verifies with OTP at the door"><Input icon={<MapPin />} value={addr} onChange={(e) => setAddr(e.target.value)} /></Field>
        </div>
        <div className="space-y-4">
          <div className="text-[13px] font-medium text-ink/80">Compare partner pharmacies</div>
          {quotes.loading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div> : (
            <div className="space-y-2">
              {quotes.data?.map((x) => (
                <button key={x.partner} onClick={() => setPartner(x.partner)} className={cn('w-full text-left rounded-2xl border p-4 transition cursor-pointer', partner === x.partner ? 'border-brand ring-4 ring-brand/10 bg-brand-50/40' : 'border-line hover:border-stone-300')}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium flex items-center gap-2 flex-wrap">{x.partner}{cheapest?.partner === x.partner && <Badge tone="success">Lowest price</Badge>}{fastest?.partner === x.partner && <Badge tone="info">Fastest</Badge>}</div>
                      <div className="text-[12px] text-muted mt-1 flex flex-wrap gap-x-3"><span className="flex items-center gap-1"><Clock className="size-3" />{x.eta}</span><span>{x.distance}</span><span className="flex items-center gap-1"><Star className="size-3 fill-amber-400 text-amber-400" />{x.rating}</span><span className={x.stock.startsWith('All') ? 'text-emerald-700' : 'text-amber-700'}>{x.stock}</span></div>
                    </div>
                    <div className="text-right"><div className="font-semibold tabular-nums">{money(Math.round(x.price * ratio))}</div>{pct > 0 && <div className="text-[11.5px] text-emerald-700 tabular-nums">{money(Math.round(x.price * ratio * (1 - pct / 100)))} for members</div>}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
          <div className="rounded-2xl bg-stone-50 border border-line p-4 text-[13.5px] space-y-1.5">
            <div className="flex justify-between"><span className="text-muted">Medicines</span><span className="tabular-nums">{money(gross)}</span></div>
            {pct > 0 && <div className="flex justify-between text-emerald-700"><span className="flex items-center gap-1.5"><Sparkles className="size-3.5" />{patientOf(pid)?.membership} · {pct}% auto-applied</span><span className="tabular-nums">−{money(disc)}</span></div>}
            <div className="flex justify-between"><span className="text-muted">Delivery</span><span className="tabular-nums">{gross > 1500 ? 'Free' : money(80)}</span></div>
            <div className="flex justify-between font-semibold text-[16px] border-t border-line pt-2"><span>Total</span><span className="tabular-nums">{money(total)}</span></div>
          </div>
        </div>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
function LabModal({ open, onClose, onPlaced }: { open: boolean; onClose: () => void; onPlaced: (o: Order) => void }) {
  const [pid, setPid] = useState('u1')
  const [sel, setSel] = useState<string[]>(['t1', 't6', 't7'])
  const [group, setGroup] = useState('All')
  const [q, setQ] = useState('')
  const [where, setWhere] = useState<'home' | 'clinic'>('home')
  const [day, setDay] = useState(1)
  const [slot, setSlot] = useState('07:00')
  const [addr, setAddr] = useState(ORDER_PATIENT_ADDRESS.u1)
  const [loc, setLoc] = useState(ORG.locations[0].id)
  const slots = useAsync(() => ordersMock.labSlots(day), [day])
  const groups = ['All', ...Array.from(new Set(LAB_CATALOG.map((t) => t.group)))]
  const tests = LAB_CATALOG.filter((t) => (group === 'All' || t.group === group) && t.name.toLowerCase().includes(q.toLowerCase()))
  const chosen = LAB_CATALOG.filter((t) => sel.includes(t.id))
  const gross = chosen.reduce((s, t) => s + t.price, 0)
  const pct = memberPct(pid, 'lab')
  const disc = Math.round((gross * pct) / 100)
  const homeFee = where === 'home' && !patientOf(pid)?.membership ? 200 : 0
  const total = gross - disc + homeFee
  const fasting = chosen.some((t) => t.fasting)
  const [run, pending] = useAction(api.placeOrder, { success: (o) => `${o.id} booked · ${where === 'home' ? 'phlebotomist assigned' : 'clinic slot confirmed'} for ${fmtDay(o.eta)} ${fmtTime(o.eta)}` })
  const days = Array.from({ length: 5 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d })
  const submit = async () => {
    const d = new Date(); d.setDate(d.getDate() + day); const [h, m] = slot.split(':').map(Number); d.setHours(h, m, 0, 0)
    const o = await run({ kind: 'lab', patientId: pid, partner: 'Meridian Diagnostics', items: chosen.map((t) => t.name), eta: d.toISOString(), total, homeCollection: where === 'home' })
    onPlaced(o)
  }
  return (
    <Modal open={open} onClose={onClose} size="xl" title="Book lab test" subtitle="NABL-accredited partner labs · reports auto-file to the patient chart"
      footer={<><span className="text-[13px] text-muted mr-auto hidden sm:block">{chosen.length} tests · {fmtDay(days[day].toISOString())} {slot}</span><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} disabled={!chosen.length || !slot || (where === 'home' && !addr)} onClick={submit}>Confirm booking · {money(total)}</Button></>}>
      <div className="grid lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 space-y-3">
          <Field label="Patient"><Select value={pid} onChange={(e) => { setPid(e.target.value); setAddr(ORDER_PATIENT_ADDRESS[e.target.value] ?? patientOf(e.target.value)?.city ?? '') }}>{PATIENTS.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.mrn}{p.membership ? ` · ${p.membership}` : ''}</option>)}</Select></Field>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input icon={<Search />} placeholder="Search tests" value={q} onChange={(e) => setQ(e.target.value)} className="sm:w-56" />
            <div className="flex gap-1 overflow-x-auto scroll-thin">{groups.map((g) => <button key={g} onClick={() => setGroup(g)} className={cn('h-10 px-3 rounded-xl text-[12.5px] font-medium whitespace-nowrap cursor-pointer transition', group === g ? 'bg-panel text-white' : 'bg-stone-100 text-muted hover:text-ink')}>{g}</button>)}</div>
          </div>
          <div className="rounded-xl border border-line divide-y divide-line max-h-[300px] overflow-y-auto scroll-thin">
            {tests.map((t) => {
              const on = sel.includes(t.id)
              return (
                <button key={t.id} onClick={() => setSel((s) => (on ? s.filter((x) => x !== t.id) : [...s, t.id]))} className={cn('w-full flex items-center gap-3 px-3.5 py-2.5 text-left cursor-pointer transition', on ? 'bg-brand-50/60' : 'hover:bg-stone-50')}>
                  <span className={cn('size-5 rounded-md grid place-items-center border shrink-0', on ? 'bg-brand border-brand text-white' : 'border-stone-300')}>{on && <Check className="size-3.5" strokeWidth={3} />}</span>
                  <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium">{t.name}</div><div className="text-[12px] text-muted">{t.group} · {t.sample} · results in {t.tat}{t.fasting && ' · fasting'}</div></div>
                  <span className="tabular-nums text-[13px]">{money(t.price)}</span>
                </button>
              )
            })}
            {tests.length === 0 && <div className="text-center text-muted text-[13px] py-8">No tests match “{q}”</div>}
          </div>
        </div>
        <div className="lg:col-span-2 space-y-4">
          <Segmented value={where} onChange={setWhere} className="w-full [&>button]:flex-1 [&>button]:justify-center" options={[{ id: 'home', label: <><Home className="size-3.5" />Home collection</> }, { id: 'clinic', label: <><Building2 className="size-3.5" />At clinic</> }]} />
          {where === 'home' ? <Field label="Collection address"><Input icon={<MapPin />} value={addr} onChange={(e) => setAddr(e.target.value)} /></Field> : <Field label="Clinic"><Select value={loc} onChange={(e) => setLoc(e.target.value)}>{ORG.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>}
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-1.5 flex items-center gap-1.5"><CalendarClock className="size-4" />Slot</div>
            <div className="grid grid-cols-5 gap-1.5 mb-2">
              {days.map((d, i) => <button key={i} onClick={() => setDay(i)} className={cn('rounded-xl border py-1.5 text-center cursor-pointer transition', day === i ? 'border-brand bg-brand-50 text-brand-700' : 'border-line hover:border-stone-300')}><div className="text-[11px] text-muted">{i === 0 ? 'Today' : d.toLocaleDateString('en', { weekday: 'short' })}</div><div className="text-[14px] font-semibold">{d.getDate()}</div></button>)}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {slots.loading ? Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-8 rounded-lg" />) : slots.data?.map((s) => (
                <button key={s.time} disabled={!s.available} onClick={() => setSlot(s.time)} className={cn('h-8 rounded-lg text-[12.5px] tabular-nums font-medium border transition cursor-pointer disabled:cursor-not-allowed disabled:bg-stone-50 disabled:border-transparent disabled:text-stone-500 disabled:line-through', slot === s.time && s.available ? 'bg-brand text-white border-brand' : 'border-line hover:border-stone-300')}>{s.time}</button>
              ))}
            </div>
          </div>
          {fasting && <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[12.5px] text-amber-900">Includes a fasting test — patient will be reminded to fast 10–12 h before the slot.</div>}
          <div className="rounded-2xl bg-stone-50 border border-line p-4 text-[13.5px] space-y-1.5">
            <div className="flex justify-between"><span className="text-muted">{chosen.length} tests</span><span className="tabular-nums">{money(gross)}</span></div>
            {pct > 0 && <div className="flex justify-between text-emerald-700"><span className="flex items-center gap-1.5"><Sparkles className="size-3.5" />Member lab discount {pct}%</span><span className="tabular-nums">−{money(disc)}</span></div>}
            {where === 'home' && <div className="flex justify-between"><span className="text-muted">Home collection</span><span className="tabular-nums">{homeFee ? money(homeFee) : 'Included'}</span></div>}
            <div className="flex justify-between font-semibold text-[16px] border-t border-line pt-2"><span>Total</span><span className="tabular-nums">{money(total)}</span></div>
          </div>
        </div>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
function PartnersTab({ rows, loading, canManage, onAdd, orders: allOrders }: { rows?: PartnerRow[]; loading: boolean; canManage: boolean; onAdd: () => void; orders: Order[] }) {
  const toast = useToast()
  const [testing, setTesting] = useState<string | null>(null)
  const [open, setOpen] = useState<PartnerRow | null>(null)
  const test = async (p: PartnerRow) => {
    setTesting(p.name)
    const r = await ordersMock.testConnection(p.name)
    setTesting(null)
    if (r.ok) toast.success(`${p.name} · ${p.apiType} handshake OK · ${r.latency} ms`)
    else toast.error(`${p.name} has not completed API onboarding — credentials pending`)
  }
  const apiTone = { connected: 'success', degraded: 'warning', pending: 'neutral' } as const
  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4">
        <div className="text-[13px] text-muted">{rows?.filter((r) => r.status === 'live').length ?? '—'} live partners · contracted SLAs monitored every 5 minutes</div>
        {canManage && <Button size="sm" icon={<Plus className="size-4" />} onClick={onAdd}>Add partner</Button>}
      </div>
      {loading ? <SkeletonRows rows={5} /> : (
        <Table head={['Partner', 'Coverage', 'SLA', 'Orders', 'Avg. ETA', 'API connection', 'Status', '']}>
          {rows?.map((p) => (
            <tr key={p.name} className="hover:bg-stone-50/70 cursor-pointer" onClick={() => setOpen(p)}>
              <Td>
                <div className="flex items-center gap-3 min-w-[200px]">
                  <span className={cn('size-9 rounded-xl grid place-items-center shrink-0', p.type === 'Pharmacy' ? 'bg-brand-50 text-brand' : p.type === 'Lab' ? 'bg-ai-50 text-ai' : 'bg-amber-50 text-amber-600')}>{p.type === 'Pharmacy' ? <Pill className="size-4" /> : p.type === 'Lab' ? <FlaskConical className="size-4" /> : <Network className="size-4" />}</span>
                  <div><div className="font-medium flex items-center gap-2">{p.name}{partnersMock.isSuspended(p.name) && <Badge tone="danger">Suspended</Badge>}</div><div className="text-[12px] text-muted">{p.type} · {p.contact}</div></div>
                </div>
              </Td>
              <Td className="text-muted whitespace-nowrap">{p.coverage}</Td>
              <Td><span className={cn('tabular-nums font-medium', parseFloat(p.sla) >= 97 ? 'text-emerald-700' : parseFloat(p.sla) >= 95 ? 'text-amber-700' : 'text-muted')}>{p.sla}</span></Td>
              <Td className="tabular-nums">{p.orders.toLocaleString('en-IN')}</Td>
              <Td className="tabular-nums text-muted whitespace-nowrap">{p.avgEta}</Td>
              <Td><div className="whitespace-nowrap"><Badge tone={apiTone[p.api]} dot>{label(p.api)}</Badge><div className="text-[11.5px] text-muted mt-1">{p.apiType}{p.lastSync && ` · synced ${fmtTime(p.lastSync)}`}</div></div></Td>
              <Td><StatusBadge status={p.status} /></Td>
              <Td className="text-right"><div className="flex justify-end gap-2 whitespace-nowrap"><Button size="sm" variant="secondary" icon={<Plug className="size-3.5" />} loading={testing === p.name} onClick={(e) => { e.stopPropagation(); test(p) }}>Test</Button><ChevronRight className="size-4 text-stone-300 self-center" /></div></Td>
            </tr>
          ))}
        </Table>
      )}
      <Mounted value={open}>{(open, isOpen) => <PartnerDrawer open={isOpen} p={open} orders={allOrders} canManage={canManage} onClose={() => setOpen(null)} />}</Mounted>
    </div>
  )
}

// ---------------------------------------------------------------------------
function Sparkbars({ data }: { data: { month: string; pct: number }[] }) {
  const min = Math.min(...data.map((d) => d.pct)) - 1
  const max = Math.max(...data.map((d) => d.pct)) + 0.5
  return (
    <div className="flex items-end gap-2 h-20">
      {data.map((d) => (
        <div key={d.month} className="flex-1 flex flex-col items-center gap-1.5">
          <span className="text-[10.5px] text-muted tabular-nums">{d.pct}</span>
          <div className="w-full rounded-t-md bg-brand/80" style={{ height: `${Math.max(6, ((d.pct - min) / (max - min)) * 44)}px` }} />
          <span className="text-[10.5px] text-muted">{d.month}</span>
        </div>
      ))}
    </div>
  )
}

function PartnerDrawer({ open, p, orders: allOrders, canManage, onClose }: { open: boolean; p: PartnerRow; orders: Order[]; canManage: boolean; onClose: () => void }) {
  const toast = useToast()
  const d = useAsync(() => partnersMock.detail(p.name, allOrders), [p.name])
  const [suspended, setSuspended] = useState(partnersMock.isSuspended(p.name))
  const [run, pending] = useAction(partnersMock.setSuspended, { success: (r) => (r.suspended ? `${r.name} suspended — no new orders will route here` : `${r.name} reinstated · routing resumed`) })
  const hookTone = { ok: 'success', retried: 'warning', failed: 'danger' } as const
  return (
    <Drawer open={open} onClose={onClose} width={620} title={<span className="flex items-center gap-2">{p.name}{suspended ? <Badge tone="danger">Suspended</Badge> : <StatusBadge status={p.status} />}</span>} subtitle={`${p.type} · ${p.coverage}`}
      footer={canManage ? (
        <>
          <Button variant="secondary" icon={<Phone className="size-4" />} onClick={() => toast.info(`Dialling ${p.contact} · ${p.phone} through the hospital PBX`)}>Call {p.contact.split(' ')[0]}</Button>
          <Button variant={suspended ? 'primary' : 'danger'} loading={pending} icon={suspended ? <Play className="size-4" /> : <Ban className="size-4" />} onClick={async () => { const r = await run(p.name, !suspended); setSuspended(r.suspended) }}>
            {suspended ? 'Reinstate partner' : 'Suspend routing'}
          </Button>
        </>
      ) : <Button variant="secondary" onClick={onClose}>Close</Button>}>
      {d.loading || !d.data ? <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            {[['Catalogue', d.data.catalogue.toLocaleString('en-IN'), 'items'], ['Fill rate', `${d.data.fillRate}%`, 'last 30 days'], ['Orders', p.orders.toLocaleString('en-IN'), 'lifetime'], ['Avg. ETA', p.avgEta, 'door to door']].map(([k, v, h]) => (
              <div key={k} className="rounded-2xl border border-line p-3">
                <div className="text-[11px] uppercase tracking-wider text-muted">{k}</div>
                <div className="font-display text-[20px] tabular-nums mt-0.5">{v}</div>
                <div className="text-[11px] text-muted">{h}</div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-line p-4">
            <div className="flex items-center justify-between mb-2"><div className="text-[12px] uppercase tracking-wider text-muted font-semibold flex items-center gap-1.5"><TrendingUp className="size-3.5" />SLA attainment</div><Badge tone={parseFloat(p.sla) >= 97 ? 'success' : 'warning'}>Contracted {p.sla}</Badge></div>
            <Sparkbars data={d.data.slaTrend} />
          </div>

          <div className="rounded-2xl border border-line p-4">
            <div className="text-[12px] uppercase tracking-wider text-muted font-semibold mb-3 flex items-center gap-1.5"><Receipt className="size-3.5" />Contract</div>
            <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-[13px]">
              <div className="flex justify-between gap-3"><dt className="text-muted">Signed</dt><dd>{fmtDay(d.data.contract.signed)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Renews</dt><dd>{fmtDay(d.data.contract.renews)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Commission</dt><dd className="text-right">{d.data.contract.commission}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Relationship owner</dt><dd>{d.data.contract.owner}</dd></div>
            </dl>
            <p className="text-[12.5px] text-muted mt-3 pt-3 border-t border-line">{d.data.contract.terms}</p>
          </div>

          <div>
            <div className="text-[12px] uppercase tracking-wider text-muted font-semibold mb-2 flex items-center gap-1.5"><Activity className="size-3.5" />Recent orders</div>
            {d.data.recent.length === 0 ? <div className="text-[13px] text-muted rounded-xl border border-line px-4 py-6 text-center">No orders routed to this partner yet.</div> : (
              <div className="rounded-2xl border border-line divide-y divide-line">
                {d.data.recent.map((r) => (
                  <div key={r.id} className="px-4 py-2.5 flex items-center gap-3">
                    <div className="flex-1 min-w-0"><div className="text-[13px] font-medium truncate">{r.patient}</div><div className="text-[12px] text-muted truncate">{r.id} · {r.items}</div></div>
                    <StatusBadge status={r.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="text-[12px] uppercase tracking-wider text-muted font-semibold mb-2 flex items-center gap-1.5"><Webhook className="size-3.5" />Integration log · {p.apiType}</div>
            <div className="rounded-2xl border border-line divide-y divide-line">
              {d.data.webhooks.map((w, i) => (
                <div key={i} className="px-4 py-2 flex items-center gap-3 text-[12.5px]">
                  <code className="font-mono text-[12px] text-ink/80 flex-1 truncate">{w.event}</code>
                  <span className="text-muted tabular-nums">{w.ms} ms</span>
                  <span className="text-muted tabular-nums w-16 text-right">{fmtTime(w.at)}</span>
                  <Badge tone={hookTone[w.status]}>{w.status}</Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Drawer>
  )
}

function AddPartnerModal({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (p: PartnerRow) => void }) {
  const [f, setF] = useState({ name: '', type: 'Pharmacy', coverage: '', contact: '', phone: '', apiType: 'REST · webhooks' })
  const [run, pending] = useAction(ordersMock.addPartner, { success: (p) => `${p.name} added · onboarding checklist and API keys emailed to ${p.contact}` })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))
  const steps: [ReactNode, string][] = [[<CheckCircle2 key="a" className="size-4 text-emerald-600" />, 'Agreement & licence verification'], [<Clock key="b" className="size-4 text-amber-500" />, 'Sandbox API keys & webhook test'], [<Clock key="c" className="size-4 text-stone-400" />, 'Pricing catalogue sync'], [<Clock key="d" className="size-4 text-stone-400" />, 'Go-live sign-off']]
  return (
    <Modal open={open} onClose={onClose} title="Add partner" subtitle="Onboard a pharmacy, lab or imaging centre to the ordering network"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} disabled={!f.name || !f.contact} onClick={async () => { onAdded(await run(f)); setF({ name: '', type: 'Pharmacy', coverage: '', contact: '', phone: '', apiType: 'REST · webhooks' }) }}>Start onboarding</Button></>}>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Partner name" className="sm:col-span-2"><Input value={f.name} onChange={set('name')} placeholder="e.g. Nepal Pharma Hub" /></Field>
        <Field label="Type"><Select value={f.type} onChange={set('type')}><option>Pharmacy</option><option>Lab</option><option>Imaging</option></Select></Field>
        <Field label="Integration"><Select value={f.apiType} onChange={set('apiType')}><option>REST · webhooks</option><option>FHIR R4</option><option>HL7 v2 · LIS</option><option>Manual (portal)</option></Select></Field>
        <Field label="Coverage" className="sm:col-span-2"><Input value={f.coverage} onChange={set('coverage')} placeholder="e.g. 12 outlets · Kathmandu valley · same-day" /></Field>
        <Field label="Primary contact"><Input value={f.contact} onChange={set('contact')} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={set('phone')} placeholder="+977" /></Field>
      </div>
      <div className="mt-5 rounded-2xl border border-line p-4">
        <div className="text-[12px] uppercase tracking-wider text-muted font-semibold mb-2">Onboarding steps</div>
        <ul className="space-y-2 text-[13px]">{steps.map(([i, t]) => <li key={t} className="flex items-center gap-2">{i}{t}</li>)}</ul>
      </div>
    </Modal>
  )
}

