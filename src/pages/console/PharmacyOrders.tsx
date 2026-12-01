import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bike, Handshake, MapPin, Phone, Pill, Search, ShieldCheck, Store, Truck } from '../../components/icons'
import { AIBadge, Badge, Button, Card, Confidence, Drawer, EmptyState, Field, Input, Modal, PageHeader, Progress, Table, Tabs, Td, Textarea } from '../../components/ui'
import { useSession, useToast } from '../../lib/hooks'
import { RX_STATUS_LABEL, patientName, reviewDispense, rxStats, useOrderTracking, type LineMatch, type PharmacyOrder } from '../../lib/mock/orderTracking'
import { cn, fmtTime } from '../../lib/utils'
import { AiTrackBadge, FilterStat, PatientCell, Section, Timeline, when } from './orders/kit'

type Filter = 'all' | 'active' | 'review' | 'transit' | 'delivered'
const needsReview = (o: PharmacyOrder) => (o.ai === 'mismatch' || o.ai === 'needs-review') && !o.review

export default function PharmacyOrders() {
  const { rx } = useOrderTracking()
  const nav = useNavigate()
  const loc = useLocation()
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(() => new URLSearchParams(loc.search).get('open'))
  const s = rxStats(rx)
  const rows = useMemo(() => rx
    .filter((o) => filter === 'all' ? true : filter === 'active' ? o.status !== 'delivered' : filter === 'review' ? needsReview(o) : filter === 'transit' ? o.status === 'dispatched' : o.status === 'delivered')
    .filter((o) => !q || (o.id + o.rxId + patientName(o.patientId) + o.pharmacy + o.lines.map((l) => l.drug).join(' ')).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(needsReview(b)) - Number(needsReview(a)) || b.createdAt.localeCompare(a.createdAt)), [rx, filter, q])
  const open = rx.find((o) => o.id === openId) ?? null

  return (
    <div>
      <PageHeader eyebrow="Medicines" title="Pharmacy orders"
        subtitle="e-Prescriptions from signing to the patient’s door. AI checks every dispensed item against the prescription, re-runs safety checks on substitutions and predicts delivery."
        actions={<Button variant="secondary" icon={<Handshake className="size-4" />} onClick={() => nav('/app/orders')}>Partners & SLAs</Button>} />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 animate-fade-up">
        <FilterStat label="Total orders" value={s.total} active={filter === 'all'} onClick={() => setFilter('all')} />
        <FilterStat label="Active" value={s.active} active={filter === 'active'} onClick={() => setFilter('active')} />
        <FilterStat label="Needs review" value={s.review} tone="danger" active={filter === 'review'} onClick={() => setFilter('review')} />
        <FilterStat label="Out for delivery" value={s.transit} active={filter === 'transit'} onClick={() => setFilter('transit')} />
        <FilterStat label="Delivered" value={s.delivered} active={filter === 'delivered'} onClick={() => setFilter('delivered')} />
      </div>

      <Card className="mt-5 overflow-hidden animate-fade-up">
        <div className="px-5 py-3.5 border-b border-line">
          <Input icon={<Search />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search order, prescription, patient or medicine" className="sm:max-w-sm" />
        </div>
        {rows.length === 0 ? <EmptyState icon={<Pill />} title="No orders match" body="Try a different filter or search." /> : (
          <Table head={['Order', 'Patient', 'Medicines', 'Pharmacy', 'Status', 'Promised by', 'AI tracking']}>
            {rows.map((o) => (
              <tr key={o.id} onClick={() => setOpenId(o.id)} className="cursor-pointer hover:bg-stone-50/70">
                <Td className="whitespace-nowrap"><div className="font-mono text-[12.5px] font-medium">{o.id}</div><div className="text-[12px] text-muted font-mono">{o.rxId}</div></Td>
                <Td><PatientCell id={o.patientId} /></Td>
                <Td className="text-[13px] max-w-[220px]"><span className="line-clamp-1">{o.lines.map((l) => l.drug).join(', ')}</span><div className="text-[12px] text-muted">{o.lines.length} item{o.lines.length > 1 && 's'}</div></Td>
                <Td className="text-[13px] whitespace-nowrap">{o.pharmacy}<div className="text-[12px] text-muted">{o.delivery.mode === 'home' ? 'Home delivery' : 'Pickup'}</div></Td>
                <Td><Badge tone={o.status === 'delivered' ? 'success' : o.status === 'dispatched' ? 'brand' : o.status === 'ready' ? 'info' : 'neutral'}>{RX_STATUS_LABEL[o.status]}</Badge></Td>
                <Td className="text-[12.5px] tabular-nums whitespace-nowrap">{when(o.promisedBy)}</Td>
                <Td className="min-w-[220px]">
                  <div className="flex items-center gap-2"><AiTrackBadge s={o.review?.decision === 'approved' ? 'verified' : o.ai} />{o.matchScore !== undefined && <span className="text-[12px] tabular-nums text-muted">{o.matchScore}% match</span>}</div>
                  <div className="text-[12px] text-muted mt-1 line-clamp-1" title={o.aiNote}>{o.aiNote}</div>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {open && <PharmacyDrawer key={open.id} o={open} onClose={() => setOpenId(null)} />}
    </div>
  )
}

export const MATCH_META: Record<LineMatch, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' | 'info' }> = {
  match: { label: 'Match', tone: 'success' }, substitution: { label: 'Substitution', tone: 'info' }, short: { label: 'Short supply', tone: 'warning' },
  mismatch: { label: 'Strength mismatch', tone: 'danger' }, interaction: { label: 'New interaction', tone: 'danger' }, pending: { label: 'Not dispensed yet', tone: 'neutral' },
}

function PharmacyDrawer({ o, onClose }: { o: PharmacyOrder; onClose: () => void }) {
  const { role } = useSession()
  const toast = useToast()
  const [tab, setTab] = useState<'compare' | 'timeline'>('compare')
  const [ret, setRet] = useState(false)
  const [busy, setBusy] = useState(false)
  const canDecide = (role === 'provider' || role === 'admin') && needsReview(o)
  return (
    <Drawer open onClose={onClose} width={760}
      title={<span className="flex items-center gap-2.5">{o.id}<AiTrackBadge s={o.review?.decision === 'approved' ? 'verified' : o.ai} /></span>}
      subtitle={`${patientName(o.patientId)} · ${o.rxId} · ${o.prescribedBy} · ${o.pharmacy}`}
      footer={canDecide ? <>
        <span className="mr-auto text-[12.5px] text-muted">Dispatch is held until you decide</span>
        <Button variant="secondary" onClick={() => setRet(true)}>Return to pharmacy</Button>
        <Button loading={busy} icon={<ShieldCheck className="size-4" />} onClick={async () => { setBusy(true); await reviewDispense(o.id, 'approved', 'Substitution clinically acceptable'); setBusy(false); toast.success('Approved · pharmacy released the order for delivery') }}>Approve as dispensed</Button>
      </> : undefined}>
      <Tabs value={tab} onChange={setTab} className="-mt-2 mb-5" tabs={[{ id: 'compare', label: 'Prescribed vs dispensed' }, { id: 'timeline', label: 'Tracking timeline', count: o.timeline.length }]} />
      {tab === 'compare' && (
        <div>
          <div className="rounded-xl ai-border bg-ai-50/40 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1"><div className="flex items-center gap-2 mb-1"><AIBadge>AI matching</AIBadge></div><p className="text-[13.5px] text-ink/90 leading-relaxed">{o.aiNote}</p></div>
            {o.matchScore !== undefined && <div className="sm:w-36 shrink-0"><div className="text-[12px] text-muted">Match score</div><div className="text-[22px] font-semibold tabular-nums">{o.matchScore}%</div><Confidence value={o.matchScore / 100} className="mt-1" /></div>}
          </div>

          <Section title="Items">
            <div className="rounded-xl border border-line divide-y divide-line">
              {o.lines.map((l) => (
                <div key={l.drug} className={cn('p-4', (l.match === 'mismatch' || l.match === 'interaction') && 'bg-rose-50/50')}>
                  <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-start">
                    <div><div className="text-[11.5px] text-muted">Prescribed</div><div className="text-[13.5px] font-medium">{l.drug} {l.strength}</div><div className="text-[12px] text-muted">Qty {l.qty}</div></div>
                    <div><div className="text-[11.5px] text-muted">Dispensed</div>
                      {l.dispensed ? <><div className={cn('text-[13.5px] font-medium', l.match !== 'match' && 'text-rose-700')}>{l.dispensed.drug} {l.dispensed.strength}</div><div className="text-[12px] text-muted tabular-nums">Qty {l.dispensed.qty} · batch {l.dispensed.batch} · exp {l.dispensed.expiry}</div></>
                        : <div className="text-[13px] text-muted">—</div>}
                    </div>
                    <Badge tone={MATCH_META[l.match].tone}>{MATCH_META[l.match].label}</Badge>
                  </div>
                  {l.note && <p className="mt-2 text-[12.5px] text-ink/80 leading-relaxed">{l.note}</p>}
                </div>
              ))}
            </div>
          </Section>

          <Section title="Delivery">
            <DeliveryCard o={o} />
          </Section>

          <Section title="Patient sees">
            <p className="text-[13.5px] leading-relaxed text-ink/85">{o.patientSummary}</p>
          </Section>
          {o.review && <div className={cn('mt-6 rounded-xl border px-4 py-3 text-[13px]', o.review.decision === 'approved' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900')}>{o.review.decision === 'approved' ? 'Approved' : 'Returned'} by {o.review.by} · {when(o.review.at)}{o.review.note && ` · “${o.review.note}”`}</div>}
        </div>
      )}
      {tab === 'timeline' && <Timeline events={o.timeline} />}
      <ReturnModal open={ret} onClose={() => setRet(false)} onReturn={async (n) => { await reviewDispense(o.id, 'returned', n); setRet(false); toast.info('Returned · the pharmacy has been asked to correct the item') }} />
    </Drawer>
  )
}

export function DeliveryCard({ o }: { o: PharmacyOrder }) {
  const steps: PharmacyOrder['status'][] = ['received', 'preparing', 'ready', 'dispatched', 'delivered']
  const idx = steps.indexOf(o.status)
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="flex items-start gap-3">
        <span className="size-9 rounded-lg bg-stone-100 grid place-items-center text-ink/70">{o.delivery.mode === 'pickup' ? <Store className="size-4.5" /> : o.status === 'dispatched' ? <Bike className="size-4.5" /> : <Truck className="size-4.5" />}</span>
        <div className="flex-1 min-w-0">
          <div className="text-[13.5px] font-medium">{o.delivery.mode === 'pickup' ? 'Pickup' : 'Home delivery'} · {RX_STATUS_LABEL[o.status]}</div>
          <div className="text-[12.5px] text-muted flex items-center gap-1"><MapPin className="size-3.5" />{o.delivery.address}</div>
          {o.delivery.rider && o.status === 'dispatched' && <div className="mt-1.5 text-[12.5px] flex flex-wrap items-center gap-x-3"><span>Rider {o.delivery.rider}</span><span className="inline-flex items-center gap-1 text-muted"><Phone className="size-3.5" />{o.delivery.phone}</span>{o.delivery.distanceKm && <span className="text-muted">{o.delivery.distanceKm} km away</span>}</div>}
        </div>
        <div className="text-right shrink-0"><div className="text-[11.5px] text-muted">Promised by</div><div className="text-[13px] font-medium tabular-nums">{fmtTime(o.promisedBy)}</div></div>
      </div>
      <Progress value={(idx / (steps.length - 1)) * 100} className="mt-4 h-1.5" />
      <div className="mt-2 grid grid-cols-5 text-[11px] text-muted">{steps.map((s, i) => <span key={s} className={cn(i === 0 ? 'text-left' : i === 4 ? 'text-right' : 'text-center', i <= idx && 'text-ink font-medium')}>{RX_STATUS_LABEL[s].replace('Out for delivery', 'On the way')}</span>)}</div>
    </div>
  )
}

function ReturnModal({ open, onClose, onReturn }: { open: boolean; onClose: () => void; onReturn: (n: string) => Promise<void> }) {
  const [n, setN] = useState('Dispense the prescribed strength')
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Return to pharmacy" subtitle="The pharmacy sees your note and corrects the order before dispatch."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={n.trim().length < 5} onClick={async () => { setBusy(true); await onReturn(n); setBusy(false) }}>Send to pharmacy</Button></>}>
      <Field label="Instruction"><Textarea value={n} onChange={(e) => setN(e.target.value)} className="min-h-[80px]" /></Field>
    </Modal>
  )
}
