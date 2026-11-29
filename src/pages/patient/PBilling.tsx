import { useMemo, useState } from 'react'
import {
  ArrowRight, BadgeCheck, Building2, Check, CheckCircle2, CreditCard, Download, History, Lock, QrCode, Receipt, RotateCcw, ShieldCheck, Smartphone, Wallet,
} from '../../components/icons'
import {
  Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, Progress, Segmented, Skeleton, SkeletonRows, StatusBadge, Table, Td,
} from '../../components/ui'
import { PortalHero, usePortalMember } from '../../components/PatientShell'
import { api } from '../../lib/api'
import type { Invoice } from '../../lib/data'
import { useAsync, useToast } from '../../lib/hooks'
import { cn, fmtDate, money, onTone } from '../../lib/utils'
import * as M from '../../lib/mock/portal2'
import { Mounted, useExitValue } from '../../components/motion'

type Cur = keyof typeof M.FX
const total = (i: Invoice) => i.items.reduce((a, b) => a + b.amount, 0) - i.discount + i.tax
const fx = (n: number, c: Cur) => c === 'NPR' ? money(n) : `${M.FX[c].symbol}${(n * M.FX[c].rate).toLocaleString('en-IN', { maximumFractionDigits: c === 'USD' ? 2 : 0, minimumFractionDigits: c === 'USD' ? 2 : 0 })}`

export default function PBilling() {
  const { member } = usePortalMember()
  const { data, loading, setData } = useAsync(() => api.invoices({ patientId: 'u1' }), [])
  const [view, setView] = useState<Invoice | null>(null)
  const [paying, setPaying] = useState<Invoice[] | null>(null)
  const [credits, setCredits] = useState(M.BILLING_EXTRAS.credits)
  const [history, setHistory] = useState(M.BILLING_EXTRAS.history)
  const due = (data ?? []).filter((i) => ['due', 'overdue', 'partial'].includes(i.status))
  const outstanding = due.reduce((a, i) => a + total(i), 0)
  const toast = useToast()

  const onPaid = (paid: Invoice[], method: string, usedCredits: number) => {
    setData((d) => d?.map((x) => paid.find((p) => p.id === x.id) ?? x))
    setCredits((c) => c - usedCredits)
    setHistory((h) => [...paid.map((p) => ({ id: 'TX-' + Math.floor(90300 + Math.random() * 600), date: new Date().toISOString(), amount: total(p), method, invoice: p.id })), ...h])
  }

  return (
    <div>
      <PageHeader eyebrow="Billing" title="Bills & payments" subtitle={`Invoices, payments, refunds and coverage${member.relation !== 'Self' ? ` for ${member.name.split(' ')[0]}` : ''}. Pay securely in NPR, INR or USD.`}
        actions={<Button variant="secondary" icon={<Download className="size-4" />} onClick={() => toast.success('Annual statement (FY 2025/26) downloaded')}>Annual statement</Button>} />

      <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-6">
        <PortalHero className="p-6 md:p-8 animate-fade-up">
          <div className="relative">
            <div className="text-[12px] uppercase tracking-[0.14em] text-white/55 font-semibold">Outstanding balance</div>
            {loading ? <Skeleton className="h-14 w-52 mt-3 bg-white/10" /> : <div className="font-display text-[48px] md:text-[56px] leading-none mt-3 tabular-nums">{money(outstanding)}</div>}
            <p className="text-white/65 text-[14px] mt-3">{due.length ? `${due.length} invoice${due.length > 1 ? 's' : ''} due · membership discounts already applied` : 'You’re all paid up. Thank you!'}</p>
            <div className="flex flex-wrap gap-2 mt-6">
              <Button size="lg" variant="secondary" className="border-transparent" disabled={!due.length} icon={<Lock className="size-4" />} onClick={() => setPaying(due)}>Pay now</Button>
              <div className="flex items-center gap-2 text-[12.5px] text-white/60 px-2"><ShieldCheck className="size-4 text-emerald-300" /> PCI-DSS secured · eSewa · Khalti · UPI · Fonepay · cards</div>
            </div>
          </div>
        </PortalHero>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          <Card className="p-5 animate-fade-up">
            <div className="flex items-center justify-between"><span className="text-[13px] font-medium text-muted">Payment credits</span><span className="size-8 rounded-lg bg-emerald-50 text-emerald-600 grid place-items-center"><Wallet className="size-4" /></span></div>
            <div className="text-[28px] font-semibold tabular-nums mt-1">{money(credits)}</div>
            <p className="text-[12.5px] text-muted">{M.BILLING_EXTRAS.creditsNote} · applied at checkout</p>
          </Card>
          <Insurance />
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1.5fr_1fr] gap-6 mt-6">
        <Card className="animate-fade-up">
          <CardHeader title="Invoices" subtitle="Tap an invoice for details" icon={<Receipt />} />
          {loading || !data ? <SkeletonRows rows={3} /> : data.length === 0 ? <EmptyState icon={<Receipt />} title="No invoices yet" /> : (
            <Table head={['Invoice', 'Date', 'Amount', 'Status', '']}>
              {data.map((i) => (
                <tr key={i.id} className="hover:bg-stone-50/70 cursor-pointer" onClick={() => setView(i)}>
                  <Td><div className="font-medium">{i.id}</div><div className="text-[12px] text-muted truncate max-w-[240px]">{i.items[0].label}{i.items.length > 1 ? ` +${i.items.length - 1}` : ''}</div></Td>
                  <Td className="text-muted whitespace-nowrap">{fmtDate(i.date)}</Td>
                  <Td className="tabular-nums font-medium whitespace-nowrap">{money(total(i))}</Td>
                  <Td><StatusBadge status={i.status} /></Td>
                  <Td className="text-right">{['due', 'overdue', 'partial'].includes(i.status) ? <Button size="sm" onClick={(e) => { e.stopPropagation(); setPaying([i]) }}>Pay</Button> : <ArrowRight className="size-4 text-stone-300 ml-auto" />}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
        <div className="space-y-6">
          <Refunds />
          <Card className="animate-fade-up">
            <CardHeader title="Payment history" icon={<History />} />
            <div className="divide-y divide-line">
              {history.map((h) => (
                <div key={h.id} className="px-5 py-3 flex items-center gap-3">
                  <span className="size-8 rounded-lg bg-emerald-50 text-emerald-600 grid place-items-center"><Check className="size-4" /></span>
                  <div className="flex-1 min-w-0"><div className="text-sm font-medium truncate">{h.method}</div><div className="text-[12px] text-muted">{fmtDate(h.date)} · {h.invoice}</div></div>
                  <span className="tabular-nums font-medium text-sm">{money(h.amount)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <InvoiceModal inv={view} onClose={() => setView(null)} onPay={(i) => { setView(null); setPaying([i]) }} />
      <Mounted value={paying}>{(paying, isOpen) => <PayModal open={isOpen} invoices={paying} credits={credits} onClose={() => setPaying(null)} onPaid={onPaid} />}</Mounted>
    </div>
  )
}

function Insurance() {
  const ins = M.BILLING_EXTRAS.insurance
  return (
    <Card className="p-5 animate-fade-up">
      <div className="flex items-center justify-between"><span className="text-[13px] font-medium text-muted">Insurance & corporate cover</span><span className="size-8 rounded-lg bg-sky-50 text-sky-600 grid place-items-center"><Building2 className="size-4" /></span></div>
      <div className="font-semibold mt-1">{ins.insurer} · {ins.plan}</div>
      <div className="text-[12px] text-muted">Policy {ins.policy} · valid till {fmtDate(ins.validTill)}</div>
      <div className="mt-3 flex justify-between text-[12.5px]"><span className="text-muted">Used {money(ins.used)}</span><span className="font-medium">{money(ins.cover - ins.used)} left</span></div>
      <Progress value={(ins.used / ins.cover) * 100} className="mt-1.5" />
      <div className="mt-3 text-[12px] inline-flex items-center gap-1.5 text-emerald-700"><BadgeCheck className="size-4" />{ins.corporate}</div>
    </Card>
  )
}

function Refunds() {
  return (
    <Card className="animate-fade-up">
      <CardHeader title="Refunds" subtitle="Track money coming back to you" icon={<RotateCcw />} />
      <div className="px-5 pb-5 space-y-4">
        {M.BILLING_EXTRAS.refunds.map((r) => (
          <div key={r.id} className="rounded-2xl border border-line p-4">
            <div className="flex items-start justify-between gap-3"><div><div className="font-medium text-sm">{r.label}</div><div className="text-[12px] text-muted">{r.id} · to {r.to}</div></div><div className="text-right"><div className="font-semibold tabular-nums">{money(r.amount)}</div><StatusBadge status={r.status === 'completed' ? 'completed' : 'processing'} /></div></div>
            <div className="mt-4 flex items-center">
              {r.steps.map((s, i) => (
                <div key={s} className="flex-1 flex flex-col items-center relative">
                  {i > 0 && <span className={cn('absolute top-2.5 right-1/2 w-full h-0.5', i < r.stage ? 'bg-brand' : 'bg-stone-200')} />}
                  <span className={cn('relative size-5 rounded-full grid place-items-center z-10', i < r.stage ? 'bg-brand text-white' : 'bg-surface border-2 border-stone-200')}>{i < r.stage && <Check className="size-3" />}</span>
                  <span className={cn('text-[11px] mt-1.5', i < r.stage ? 'text-ink' : 'text-muted')}>{s}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

function InvoiceModal({ inv: live, onClose, onPay }: { inv: Invoice | null; onClose: () => void; onPay: (i: Invoice) => void }) {
  // Held so the panel still has something to draw while it animates out;
  // `live` is the real prop and is what decides whether it is open.
  const inv = useExitValue(live)
  const toast = useToast()
  if (!inv) return null
  const sub = inv.items.reduce((a, b) => a + b.amount, 0)
  const isDue = ['due', 'overdue', 'partial'].includes(inv.status)
  return (
    <Modal open={!!live} onClose={onClose} title={`Invoice ${inv.id}`} subtitle={`Issued ${fmtDate(inv.date)} · Meridian Multispeciality Hospital`}
      footer={<><Button variant="secondary" icon={<Download className="size-4" />} onClick={() => toast.success(`${inv.id}.pdf downloaded`)}>Download PDF</Button>{isDue ? <Button onClick={() => onPay(inv)}>Pay {money(total(inv))}</Button> : <Button onClick={onClose}>Close</Button>}</>}>
      <div className="flex items-center justify-between mb-4"><StatusBadge status={inv.status} />{inv.method && <span className="text-[13px] text-muted">Paid via {inv.method}</span>}</div>
      <div className="rounded-2xl border border-line divide-y divide-line">
        {inv.items.map((it) => <div key={it.label} className="flex justify-between gap-3 px-4 py-3 text-sm"><span>{it.label}</span><span className="tabular-nums">{money(it.amount)}</span></div>)}
      </div>
      <div className="mt-4 space-y-1.5 text-sm px-1">
        <div className="flex justify-between"><span className="text-muted">Subtotal</span><span className="tabular-nums">{money(sub)}</span></div>
        {inv.discount > 0 && <div className="flex justify-between text-emerald-700"><span>Heart Care Plus discount</span><span className="tabular-nums">− {money(inv.discount)}</span></div>}
        <div className="flex justify-between"><span className="text-muted">Tax (health services exempt)</span><span className="tabular-nums">{money(inv.tax)}</span></div>
        <div className="flex justify-between font-semibold text-base pt-2 border-t border-line"><span>Total</span><span className="tabular-nums">{money(total(inv))}</span></div>
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ Pay flow
type Method = 'card' | 'esewa' | 'khalti' | 'upi' | 'fonepay'
const METHODS: { id: Method; label: string; sub: string; color: string; icon: React.ReactNode }[] = [
  { id: 'card', label: 'Card', sub: 'Visa · Mastercard · UnionPay', color: '#0b1d26', icon: <CreditCard className="size-4" /> },
  { id: 'esewa', label: 'eSewa', sub: 'Wallet', color: '#60bb46', icon: <span className="font-bold text-[11px]">e</span> },
  { id: 'khalti', label: 'Khalti', sub: 'Wallet', color: '#5c2d91', icon: <span className="font-bold text-[11px]">K</span> },
  { id: 'upi', label: 'UPI', sub: 'Scan QR · India', color: '#f26f21', icon: <QrCode className="size-4" /> },
  { id: 'fonepay', label: 'Fonepay', sub: 'Scan QR · Nepal', color: '#d71f26', icon: <Smartphone className="size-4" /> },
]
const fmtCard = (v: string) => v.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim()
const fmtExp = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 4); return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d }

function FakeQR({ seed }: { seed: string }) {
  const cells = useMemo(() => {
    let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
    return Array.from({ length: 21 * 21 }, (_, i) => { h = (h * 1103515245 + 12345) >>> 0; return ((h >> 16) & 1) === 1 || i % 7 === 0 && i % 3 === 0 })
  }, [seed])
  const finder = (x: number, y: number) => (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13)
  return (
    <svg viewBox="0 0 21 21" className="size-44" shapeRendering="crispEdges">
      <rect width={21} height={21} fill="white" />
      {cells.map((on, i) => { const x = i % 21, y = Math.floor(i / 21); return !finder(x, y) && on ? <rect key={i} x={x} y={y} width={1} height={1} fill="#0b1d26" /> : null })}
      {[[0, 0], [14, 0], [0, 14]].map(([x, y]) => <g key={`${x}${y}`}><rect x={x} y={y} width={7} height={7} fill="#0b1d26" /><rect x={x + 1} y={y + 1} width={5} height={5} fill="white" /><rect x={x + 2} y={y + 2} width={3} height={3} fill="#0b1d26" /></g>)}
    </svg>
  )
}

function PayModal({ open, invoices, credits, onClose, onPaid }: { open: boolean; invoices: Invoice[]; credits: number; onClose: () => void; onPaid: (p: Invoice[], method: string, credits: number) => void }) {
  const [method, setMethod] = useState<Method>('card')
  const [cur, setCur] = useState<Cur>('NPR')
  const [useCredits, setUseCredits] = useState(true)
  const [card, setCard] = useState({ num: '4242 4242 4242 4242', exp: '12/28', cvc: '123', name: 'RAJESH K SHRESTHA' })
  const [stage, setStage] = useState<'pick' | 'processing' | 'done'>('pick')
  const [receipt, setReceipt] = useState<{ ref: string; at: string; label: string } | null>(null)
  const toast = useToast()
  const gross = invoices.reduce((a, i) => a + total(i), 0)
  const applied = useCredits ? Math.min(credits, gross) : 0
  const net = gross - applied
  const label = method === 'card' ? `Card •• ${card.num.slice(-4)}` : METHODS.find((m) => m.id === method)!.label
  const pay = async () => {
    setStage('processing')
    const paid: Invoice[] = []
    for (const i of invoices) paid.push(await api.pay(i.id, label))
    setReceipt({ ref: 'RCP-' + Math.floor(Math.random() * 9e6 + 1e6), at: new Date().toISOString(), label })
    onPaid(paid, label, applied)
    setStage('done')
    toast.success(`Payment of ${fx(net, cur)} successful`)
  }
  const valid = method !== 'card' || (card.num.replace(/\s/g, '').length === 16 && card.exp.length === 5 && card.cvc.length >= 3)
  return (
    <Modal open={open} onClose={stage === 'processing' ? () => {} : onClose} size="lg" title={stage === 'done' ? 'Payment successful' : 'Secure checkout'} subtitle={stage === 'pick' ? `${invoices.length} invoice${invoices.length > 1 ? 's' : ''} · ${invoices.map((i) => i.id).join(', ')}` : undefined}
      footer={stage === 'pick' ? <><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!valid} icon={<Lock className="size-4" />} onClick={pay}>Pay {fx(net, cur)}</Button></>
        : stage === 'done' ? <><Button variant="secondary" icon={<Download className="size-4" />} onClick={() => toast.success('Receipt downloaded')}>Receipt PDF</Button><Button onClick={onClose}>Done</Button></> : undefined}>
      {stage === 'pick' && (
        <div className="grid md:grid-cols-[1fr_240px] gap-6">
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {METHODS.map((m) => (
                <button key={m.id} onClick={() => setMethod(m.id)} className={cn('rounded-xl border p-3 text-left transition cursor-pointer', method === m.id ? 'border-brand bg-brand-50 ring-4 ring-brand/10' : 'border-line hover:border-stone-300')}>
                  <span className="size-7 rounded-lg grid place-items-center" style={onTone(m.color)}>{m.icon}</span>
                  <div className="text-sm font-semibold mt-2">{m.label}</div><div className="text-[11.5px] text-muted">{m.sub}</div>
                </button>
              ))}
            </div>
            {method === 'card' && (
              <div className="space-y-3 animate-fade-up">
                <div className="relative h-44 rounded-2xl p-5 text-white overflow-hidden" style={{ background: 'linear-gradient(135deg,#0b1d26,#1b4252 60%, var(--brand))' }}>
                  <div className="flex justify-between"><span className="text-[12px] tracking-widest uppercase text-white/60">Demo test card</span><span className="font-bold italic">VISA</span></div>
                  <div className="mt-8 text-[20px] tabular-nums tracking-[0.12em]">{card.num || '•••• •••• •••• ••••'}</div>
                  <div className="mt-4 flex justify-between text-[12px] text-white/75"><span>{card.name}</span><span>{card.exp}</span></div>
                </div>
                <Field label="Card number"><Input inputMode="numeric" value={card.num} onChange={(e) => setCard({ ...card, num: fmtCard(e.target.value) })} icon={<CreditCard />} /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Expiry"><Input inputMode="numeric" placeholder="MM/YY" value={card.exp} onChange={(e) => setCard({ ...card, exp: fmtExp(e.target.value) })} /></Field>
                  <Field label="CVC"><Input inputMode="numeric" value={card.cvc} onChange={(e) => setCard({ ...card, cvc: e.target.value.replace(/\D/g, '').slice(0, 4) })} /></Field>
                </div>
                <Field label="Name on card"><Input value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value.toUpperCase() })} /></Field>
                <p className="text-[12px] text-muted">Demo environment — Stripe test card 4242 prefilled. No real charge is made.</p>
              </div>
            )}
            {(method === 'esewa' || method === 'khalti') && (
              <div className="rounded-2xl border border-line p-5 animate-fade-up">
                <div className="flex items-center gap-3"><span className="size-10 rounded-xl grid place-items-center font-bold" style={onTone(METHODS.find((m) => m.id === method)!.color)}>{method === 'esewa' ? 'e' : 'K'}</span><div><div className="font-semibold">{method === 'esewa' ? 'eSewa' : 'Khalti'} wallet</div><div className="text-[12.5px] text-muted">Linked · 98010 •• 841</div></div><Badge tone="success" className="ml-auto">Verified</Badge></div>
                <p className="text-[13px] text-muted mt-3">You’ll approve the payment in the {method === 'esewa' ? 'eSewa' : 'Khalti'} app. We never see your wallet PIN.</p>
              </div>
            )}
            {(method === 'upi' || method === 'fonepay') && (
              <div className="rounded-2xl border border-line p-5 flex flex-col sm:flex-row items-center gap-5 animate-fade-up">
                <div className="rounded-2xl p-3 border border-line shadow-card bg-surface"><FakeQR seed={method + net} /></div>
                <div className="text-center sm:text-left">
                  <div className="font-semibold">Scan with any {method === 'upi' ? 'UPI app' : 'Fonepay-enabled bank app'}</div>
                  <p className="text-[13px] text-muted mt-1">{method === 'upi' ? 'GPay, PhonePe, Paytm, BHIM' : 'NIC Asia, Nabil, Global IME and 40+ banks'}</p>
                  <div className="mt-3 text-[12px] text-muted">Merchant: Meridian Multispeciality Hospital</div>
                  <div className="mt-1 text-[12px] text-muted">QR expires in 9:58</div>
                </div>
              </div>
            )}
          </div>
          <div className="space-y-4">
            <div>
              <div className="text-[13px] font-medium text-ink/80 mb-2">Currency</div>
              <Segmented value={cur} onChange={setCur} options={[{ id: 'NPR', label: 'NPR' }, { id: 'INR', label: 'INR' }, { id: 'USD', label: 'USD' }]} />
            </div>
            <div className="rounded-2xl bg-stone-50 border border-line p-4 space-y-2 text-sm">
              {invoices.map((i) => <div key={i.id} className="flex justify-between"><span className="text-muted">{i.id}</span><span className="tabular-nums">{fx(total(i), cur)}</span></div>)}
              {credits > 0 && (
                <label className="flex items-center justify-between gap-2 cursor-pointer pt-1">
                  <span className="flex items-center gap-2 text-emerald-700"><input type="checkbox" checked={useCredits} onChange={(e) => setUseCredits(e.target.checked)} className="accent-[var(--brand)]" /> Use credits</span>
                  <span className="tabular-nums text-emerald-700">− {fx(applied, cur)}</span>
                </label>
              )}
              <div className="h-px bg-line" />
              <div className="flex justify-between font-semibold text-base"><span>Total</span><span className="tabular-nums">{fx(net, cur)}</span></div>
              {cur !== 'NPR' && <div className="text-[11.5px] text-muted">≈ {money(net)} · rate locked for 15 min</div>}
            </div>
            <div className="text-[12px] text-muted flex items-start gap-1.5"><ShieldCheck className="size-4 shrink-0 text-emerald-600" /> 256-bit encryption. Card details are tokenised by the gateway and never stored by the hospital.</div>
          </div>
        </div>
      )}
      {stage === 'processing' && (
        <div className="py-12 text-center">
          <div className="relative mx-auto size-20">
            <span className="absolute inset-0 rounded-full border-4 border-brand-100" />
            <span className="absolute inset-0 rounded-full border-4 border-brand border-t-transparent animate-spin" />
            <Lock className="absolute inset-0 m-auto size-7 text-brand" />
          </div>
          <p className="mt-5 font-semibold">Processing your payment…</p>
          <p className="text-sm text-muted mt-1">Securely contacting {label}. Please don’t close this window.</p>
        </div>
      )}
      {stage === 'done' && receipt && (
        <div className="max-w-sm mx-auto">
          <div className="text-center">
            <div className="mx-auto size-16 rounded-full bg-emerald-50 text-emerald-600 grid place-items-center animate-fade-up"><CheckCircle2 className="size-9" /></div>
            <div className="font-display text-[34px] mt-3 tabular-nums">{fx(net, cur)}</div>
            <p className="text-sm text-muted">Paid to Meridian Multispeciality Hospital</p>
          </div>
          <div className="mt-6 rounded-2xl border border-dashed border-stone-300 p-4 space-y-2 text-[13px]">
            {[['Receipt no.', receipt.ref], ['Date', `${fmtDate(receipt.at)} ${new Date(receipt.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`], ['Method', receipt.label], ['Invoices', invoices.map((i) => i.id).join(', ')], ...(applied ? [['Credits used', money(applied)]] : [])].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3"><span className="text-muted">{k}</span><span className="font-medium text-right">{v}</span></div>
            ))}
          </div>
          <p className="text-[12px] text-muted text-center mt-3">A copy has been sent to rajesh.s@example.com and via SMS.</p>
        </div>
      )}
    </Modal>
  )
}
