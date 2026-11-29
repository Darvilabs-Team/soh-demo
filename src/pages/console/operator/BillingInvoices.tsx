import { useMemo, useState } from 'react'
import { AlertTriangle, Ban, Check, ChevronDown, CircleDot, Download, FileText, Mail, Play, Receipt, Wallet } from '../../../components/icons'
import { Badge, Button, Card, CardHeader, Drawer, Field, Input, Modal, Progress, Select, Table, Td } from '../../../components/ui'
import { useToast } from '../../../lib/hooks'
import { cn } from '../../../lib/utils'
import { H, TAX, daysUntil, fmtCur, monthLabel, nprShort, op, toNpr, type DunningStep, type Invoice, type InvoiceStatus } from '../../../lib/mock/operator'
import { ConfirmTyped, HospitalCell, MiniStat, fmtD, fmtDY } from './kit'
import { useExitValue } from '../../../components/motion'

const STATUS_TONE: Record<InvoiceStatus, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = { paid: 'success', partial: 'warning', overdue: 'danger', due: 'info', draft: 'neutral', void: 'neutral' }
const DUNNING: { id: DunningStep; label: string; day: string }[] = [
  { id: 'reminder', label: 'Reminder', day: 'Due + 3 days' }, { id: 'final-notice', label: 'Final notice', day: 'Due + 10 days' }, { id: 'service-restriction', label: 'Service restriction', day: 'Due + 21 days' },
]
const dIdx = (d: DunningStep) => (d === 'none' ? -1 : DUNNING.findIndex((x) => x.id === d))

export default function BillingInvoices({ invoices, onChange, onIssued }: { invoices: Invoice[]; onChange: (i: Invoice) => void; onIssued: (list: Invoice[]) => void }) {
  const [filter, setFilter] = useState<'all' | InvoiceStatus>('all')
  const [sel, setSel] = useState<Invoice | null>(null)
  const [run, setRun] = useState(false)
  const shown = invoices.filter((i) => filter === 'all' || i.status === filter)
  const ar = invoices.filter((i) => i.status !== 'paid' && i.status !== 'void')
  const overdue = invoices.filter((i) => i.status === 'overdue' || (i.status === 'partial' && daysUntil(i.due) < 0))
  const curMonthIssued = invoices.some((i) => i.periodOffset === 0)
  const bucket = (lo: number, hi: number) => ar.filter((i) => { const d = -daysUntil(i.due); return d >= lo && d < hi }).reduce((a, i) => a + toNpr(i.total - i.paid, i.cur), 0)

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <MiniStat label="Receivables (NPR equiv.)" value={nprShort(ar.reduce((a, i) => a + toNpr(i.total - i.paid, i.cur), 0))} hint={`${ar.length} open invoices`} />
        <MiniStat label="Not yet due" value={nprShort(ar.filter((i) => daysUntil(i.due) >= 0).reduce((a, i) => a + toNpr(i.total - i.paid, i.cur), 0))} />
        <MiniStat label="1–30 days overdue" value={nprShort(bucket(1, 31))} tone="warning" />
        <MiniStat label="31–60 days" value={nprShort(bucket(31, 61))} tone="danger" />
        <MiniStat label="60+ days" value={nprShort(bucket(61, 9999))} tone="danger" hint={`${overdue.length} in dunning`} />
      </div>

      <Card className="animate-fade-up overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center gap-4 p-5">
          <span className="size-11 rounded-2xl bg-brand-50 text-brand grid place-items-center shrink-0"><Receipt className="size-5" /></span>
          <div className="flex-1">
            <div className="font-semibold">{monthLabel(0, { month: 'long', year: 'numeric' })} invoice run</div>
            <div className="text-[13px] text-muted">{curMonthIssued ? 'Issued — invoices are listed below with status “Due”.' : `Draft run for ${invoices.length ? new Set(invoices.filter((i) => i.periodOffset === -1).map((i) => i.hospitalId)).size : 0} billable hospitals. Usage is metered to the end of the month; the run issues on the 1st at 10:00 NPT or when you issue it manually.`}</div>
          </div>
          <Button icon={<Play className="size-4" />} disabled={curMonthIssued} onClick={() => setRun(true)}>{curMonthIssued ? 'Run issued' : 'Preview invoice run'}</Button>
        </div>
      </Card>

      <Card className="animate-fade-up">
        <CardHeader title="Invoices to hospitals" subtitle="Local currency and tax" icon={<FileText />}
          action={<div className="w-36 shrink-0"><Select className="h-9" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>{(['all', 'due', 'overdue', 'partial', 'paid'] as const).map((s) => <option key={s} value={s}>{s === 'all' ? 'All statuses' : s[0].toUpperCase() + s.slice(1)}</option>)}</Select></div>} />
        <Table head={['Invoice', 'Hospital', 'Period', 'Total', 'Balance', 'Due', 'Status', 'Dunning']}>
          {shown.map((i) => (
            <tr key={i.id} className="hover:bg-stone-50/70 cursor-pointer" onClick={() => setSel(i)}>
              <Td className="font-mono text-[12.5px] whitespace-nowrap">{i.id}</Td>
              <Td><HospitalCell id={i.hospitalId} size="sm" /></Td>
              <Td className="whitespace-nowrap text-[13px]">{i.period}</Td>
              <Td className="tabular-nums whitespace-nowrap">{fmtCur(i.total, i.cur)}<div className="text-[11.5px] text-muted">{TAX[i.cur].label} {Math.round(TAX[i.cur].rate * 100)}%</div></Td>
              <Td className={cn('tabular-nums whitespace-nowrap', i.total - i.paid > 0 && 'font-medium')}>{i.total - i.paid > 0.5 ? fmtCur(i.total - i.paid, i.cur) : '—'}</Td>
              <Td className={cn('whitespace-nowrap tabular-nums', i.status !== 'paid' && daysUntil(i.due) < 0 && 'text-rose-600')}>{fmtD(i.due)}{i.status !== 'paid' && daysUntil(i.due) < 0 && <div className="text-[11.5px]">{-daysUntil(i.due)}d late</div>}</Td>
              <Td><Badge tone={STATUS_TONE[i.status]} dot>{i.status[0].toUpperCase() + i.status.slice(1)}</Badge></Td>
              <Td className="whitespace-nowrap text-[12.5px]">{i.dunning === 'none' ? <span className="text-muted">—</span> : <span className={cn(i.dunning === 'service-restriction' ? 'text-rose-700 font-medium' : 'text-amber-700')}>{DUNNING[dIdx(i.dunning)].label}</span>}</Td>
            </tr>
          ))}
        </Table>
      </Card>

      <InvoiceDrawer inv={sel} onClose={() => setSel(null)} onChange={(i) => { onChange(i); setSel(i) }} />
      <RunModal open={run} onClose={() => setRun(false)} onIssued={(l) => { onIssued(l); setRun(false) }} />
    </div>
  )
}

export function LinesTable({ inv }: { inv: Invoice }) {
  return (
    <div className="rounded-xl border border-line overflow-hidden">
      <div className="overflow-x-auto scroll-thin">
        <table className="w-full text-[13px] min-w-[520px]">
          <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-muted bg-stone-50 border-b border-line"><th className="px-3 py-2 font-medium">Description</th><th className="px-3 py-2 font-medium text-right">Qty</th><th className="px-3 py-2 font-medium text-right">Rate</th><th className="px-3 py-2 font-medium text-right">Amount</th></tr></thead>
          <tbody className="divide-y divide-line">
            {inv.lines.map((l, k) => (
              <tr key={k}>
                <td className="px-3 py-2"><span className={cn('inline-block mr-2 text-[10.5px] uppercase tracking-wide font-semibold', l.kind === 'usage' ? 'text-violet-600' : l.kind === 'call-centre' ? 'text-amber-600' : l.kind === 'discount' || l.kind === 'credit' ? 'text-emerald-600' : l.kind === 'setup' ? 'text-sky-600' : 'text-brand')}>{l.kind.replace('-', ' ')}</span>{l.desc}</td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{l.unit ? `${l.qty.toLocaleString('en-IN')} ${l.unit}` : ''}</td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{l.kind === 'discount' ? '' : fmtCur(l.rate, inv.cur, l.rate < 10)}</td>
                <td className={cn('px-3 py-2 text-right tabular-nums whitespace-nowrap', l.amount < 0 && 'text-emerald-700')}>{fmtCur(l.amount, inv.cur)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-line text-[13px]">
            <tr><td colSpan={3} className="px-3 pt-2.5 text-right text-muted">Subtotal</td><td className="px-3 pt-2.5 text-right tabular-nums">{fmtCur(inv.subtotal, inv.cur, true)}</td></tr>
            <tr><td colSpan={3} className="px-3 pt-1 text-right text-muted">{TAX[inv.cur].label} @ {Math.round(TAX[inv.cur].rate * 100)}%</td><td className="px-3 pt-1 text-right tabular-nums">{fmtCur(inv.tax, inv.cur, true)}</td></tr>
            <tr><td colSpan={3} className="px-3 py-2.5 text-right font-semibold">Total</td><td className="px-3 py-2.5 text-right tabular-nums font-semibold">{fmtCur(inv.total, inv.cur, true)}</td></tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}

function InvoiceDrawer({ inv: live, onClose, onChange }: { inv: Invoice | null; onClose: () => void; onChange: (i: Invoice) => void }) {
  // Held so the panel still has something to draw while it animates out;
  // `live` is the real prop and is what decides whether it is open.
  const inv = useExitValue(live)
  const toast = useToast()
  const [pay, setPay] = useState(false)
  const [amt, setAmt] = useState('')
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [restrict, setRestrict] = useState(false)
  if (!inv) return <Drawer open={false} onClose={onClose} title=""><span /></Drawer>
  const h = H(inv.hospitalId)
  const bal = Math.round((inv.total - inv.paid) * 100) / 100
  const step = dIdx(inv.dunning)
  const late = -daysUntil(inv.due)
  const dun = async (s: DunningStep) => {
    setBusy(s); const r = await op.dunning(inv.id, s); setBusy(null); setRestrict(false); onChange(r)
    toast.success(s === 'service-restriction' ? `${h.short}: service restricted. Hospital admins and CEO notified; lift automatically on payment` : `${DUNNING[dIdx(s)].label} sent to ${h.short} accounts payable`)
  }
  const record = async () => {
    const n = Number(amt.replace(/,/g, ''))
    if (!n || n <= 0) { toast.error('Enter the amount received'); return }
    if (ref.trim().length < 4) { toast.error('Enter the bank or gateway reference'); return }
    setBusy('pay'); const r = await op.recordPayment(inv.id, n); setBusy(null); setPay(false); setAmt(''); setRef(''); onChange(r)
    toast.success(r.status === 'paid' ? `${inv.id} fully paid${inv.dunning === 'service-restriction' ? ' — service restriction lifted' : ''}` : `Part payment recorded · balance ${fmtCur(r.total - r.paid, r.cur, true)}`)
  }
  return (
    <>
      <Drawer open={!!live} onClose={onClose} width={640} title={inv.id} subtitle={`${h.name} · ${inv.period}`}
        footer={<>
          <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => toast.success(`${inv.id}.pdf generated with ${TAX[inv.cur].regNo.split(' ')[0]} details`)}>PDF</Button>
          {inv.status !== 'paid' && <Button icon={<Wallet className="size-4" />} onClick={() => { setAmt(String(bal)); setPay(true) }}>Record payment</Button>}
        </>}>
        <div className="space-y-5">
          <div className="grid sm:grid-cols-2 gap-3 text-[13px]">
            <div className="rounded-xl border border-line p-3"><div className="text-[11.5px] uppercase tracking-wide text-muted">From</div><div className="font-medium mt-1">{TAX[inv.cur].entity}</div><div className="text-muted">{TAX[inv.cur].regNo}</div></div>
            <div className="rounded-xl border border-line p-3"><div className="text-[11.5px] uppercase tracking-wide text-muted">Bill to</div><div className="font-medium mt-1">{h.name}</div><div className="text-muted">{h.city}, {h.country}{inv.poRef ? ` · ${inv.poRef}` : ''}</div></div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <MiniStat label="Issued" value={fmtD(inv.issued)} hint={`Net ${TAX[inv.cur].terms}`} />
            <MiniStat label="Due" value={fmtD(inv.due)} tone={inv.status !== 'paid' && late > 0 ? 'danger' : undefined} hint={inv.status !== 'paid' && late > 0 ? `${late} days late` : undefined} />
            <MiniStat label="Balance" value={bal > 0.5 ? fmtCur(bal, inv.cur) : 'Paid'} tone={bal > 0.5 ? 'warning' : 'success'} />
          </div>
          <LinesTable inv={inv} />
          {inv.cur !== 'NPR' && <div className="text-[12px] text-muted">NPR equivalent for SOH reporting: {nprShort(toNpr(inv.total, inv.cur))} at month-end rate.</div>}

          {inv.status !== 'paid' && (
            <div>
              <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Dunning</div>
              <div className="grid sm:grid-cols-3 gap-2">
                {DUNNING.map((d, i) => (
                  <div key={d.id} className={cn('rounded-xl border p-3', i <= step ? (d.id === 'service-restriction' ? 'border-rose-300 bg-rose-50' : 'border-amber-300 bg-amber-50') : 'border-line')}>
                    <div className="flex items-center gap-2 text-[13px] font-medium">{i <= step ? <Check className="size-4" /> : <CircleDot className="size-4 text-stone-300" />}{d.label}</div>
                    <div className="text-[11.5px] text-muted mt-0.5">{d.day}</div>
                    {i === step + 1 && (
                      d.id === 'service-restriction'
                        ? <Button size="sm" variant="danger" className="mt-2 w-full" icon={<Ban className="size-3.5" />} onClick={() => setRestrict(true)}>Restrict</Button>
                        : <Button size="sm" variant="secondary" className="mt-2 w-full" loading={busy === d.id} icon={<Mail className="size-3.5" />} onClick={() => dun(d.id)}>Send</Button>
                    )}
                  </div>
                ))}
              </div>
              {step < 0 && late <= 0 && <div className="text-[12px] text-muted mt-2">Not yet due. Reminders start automatically 3 days after the due date.</div>}
            </div>
          )}

          <div>
            <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Activity</div>
            <ol className="space-y-2.5 border-l border-line ml-1.5 pl-4">
              {[...inv.events].reverse().map((e, i) => (
                <li key={i} className="relative text-[13px]"><span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-stone-300" />{e.text}<div className="text-[12px] text-muted">{fmtDY(e.at)} · {e.by}</div></li>
              ))}
            </ol>
          </div>
        </div>
      </Drawer>
      <Modal open={pay} onClose={() => setPay(false)} size="sm" title="Record payment" subtitle={`${inv.id} · balance ${fmtCur(bal, inv.cur, true)}`}
        footer={<><Button variant="secondary" onClick={() => setPay(false)}>Cancel</Button><Button loading={busy === 'pay'} onClick={record}>Record</Button></>}>
        <div className="space-y-4">
          <Field label={`Amount received (${inv.cur})`}><Input inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} /></Field>
          <Field label="Bank / gateway reference" hint={inv.cur === 'INR' ? 'UTR number or Razorpay payment ID' : inv.cur === 'NPR' ? 'ConnectIPS transaction ID or NIC Asia credit advice' : 'SWIFT / bank reference'}><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder={inv.cur === 'INR' ? 'HDFCR52026112712345' : 'CIPS-26112798321'} /></Field>
          {inv.cur === 'INR' && <div className="text-[12px] text-muted">If TDS (194J, 10%) was deducted, record the net amount and attach Form 16A later — the TDS receivable is tracked separately.</div>}
        </div>
      </Modal>
      <ConfirmTyped open={restrict} onClose={() => setRestrict(false)} loading={busy === 'service-restriction'} onConfirm={() => dun('service-restriction')} phrase={`RESTRICT ${h.short.split(' ')[0].toUpperCase()}`} cta="Restrict service"
        title={`Restrict service for ${h.short}`}
        body={<>Disables new online bookings, video consults and outbound SMS/WhatsApp for <b>{h.name}</b>. Clinicians keep read access to records, in-progress consults finish, and emergency numbers are unaffected. The restriction lifts automatically when {fmtCur(bal, inv.cur, true)} is received.</>} />
    </>
  )
}

function RunModal({ open, onClose, onIssued }: { open: boolean; onClose: () => void; onIssued: (l: Invoice[]) => void }) {
  const toast = useToast()
  const drafts = useMemo(() => (open ? op.previewRun() : []), [open])
  const [skip, setSkip] = useState<string[]>([])
  const [exp, setExp] = useState<string | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const picked = drafts.filter((d) => !skip.includes(d.hospitalId))
  const totalNpr = picked.reduce((a, d) => a + toNpr(d.total, d.cur), 0)
  const issue = async () => {
    setProgress(0)
    for (let i = 1; i <= picked.length; i++) { await new Promise((r) => setTimeout(r, 220)); setProgress(i) }
    const list = await op.issueRun(picked.map((d) => d.hospitalId))
    toast.success(`${list.length} invoices issued and emailed · ${nprShort(totalNpr)} NPR equivalent incl. tax`)
    setProgress(null); onIssued(list)
  }
  return (
    <Modal open={open} onClose={() => progress === null && onClose()} size="xl" title={`${monthLabel(0, { month: 'long', year: 'numeric' })} invoice run — preview`} subtitle="Subscription in advance, usage and call-centre fees in arrears. Untick a hospital to hold its invoice."
      footer={<>
        <span className="mr-auto text-[13px] text-muted">{picked.length} invoices · <b className="text-ink tabular-nums">{nprShort(totalNpr)}</b> NPR equiv. incl. tax</span>
        <Button variant="secondary" disabled={progress !== null} onClick={onClose}>Cancel</Button>
        <Button loading={progress !== null} disabled={!picked.length} onClick={issue}>Issue {picked.length} invoices</Button>
      </>}>
      {progress !== null && <div className="mb-4"><div className="flex justify-between text-[13px] mb-1"><span>Generating PDFs, posting to ledger, emailing accounts payable…</span><span className="tabular-nums">{progress}/{picked.length}</span></div><Progress value={(progress / picked.length) * 100} /></div>}
      <div className="rounded-xl border border-line divide-y divide-line">
        {drafts.map((d) => (
          <div key={d.hospitalId}>
            <div className="flex flex-wrap items-center gap-3 px-4 py-3">
              <input type="checkbox" aria-label={`Include ${H(d.hospitalId).short}`} checked={!skip.includes(d.hospitalId)} onChange={(e) => setSkip((s) => (e.target.checked ? s.filter((x) => x !== d.hospitalId) : [...s, d.hospitalId]))} className="size-4 accent-[var(--brand)]" />
              <div className="flex-1 min-w-[180px]"><HospitalCell id={d.hospitalId} sub={`${d.lines.length} lines · ${d.lines.filter((l) => l.kind === 'usage').length} usage`} size="sm" /></div>
              <div className="text-right tabular-nums text-[13px]"><div className="font-medium">{fmtCur(d.total, d.cur)}</div><div className="text-[11.5px] text-muted">incl. {fmtCur(d.tax, d.cur)} {TAX[d.cur].label.split(' ').slice(-1)[0]}</div></div>
              {d.lines.filter((l) => l.kind === 'usage').reduce((a, l) => a + l.amount, 0) > d.subtotal * 0.05 && <Badge tone="warning"><AlertTriangle className="size-3" />High overage</Badge>}
              <button onClick={() => setExp(exp === d.hospitalId ? null : d.hospitalId)} className="text-[12.5px] text-brand inline-flex items-center gap-1 cursor-pointer">Lines <ChevronDown className={cn('size-3.5 transition', exp !== d.hospitalId && '-rotate-90')} /></button>
            </div>
            {exp === d.hospitalId && <div className="px-4 pb-4"><LinesTable inv={d} /></div>}
          </div>
        ))}
      </div>
    </Modal>
  )
}
