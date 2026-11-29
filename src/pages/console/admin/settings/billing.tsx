import { useState } from 'react'
import { CreditCard, Landmark, Plus, ReceiptText, RefreshCw, Trash2 } from '../../../../components/icons'
import { Badge, Button, Checkbox, Input, Segmented, Select, Table, Td, Toggle } from '../../../../components/ui'
import { useToast } from '../../../../lib/hooks'
import { money, sleep } from '../../../../lib/utils'
import type { Billing } from '../../../../lib/mock/settings'
import { FieldError, ManagedElsewhere, NumberInput, Panel, Row, SecretValue, SectionShell, inRange, useSettingsForm, validTime, type Errors } from './kit'

// FY 2083/84 BS runs 1 Shrawan 2083 (17 Jul 2026) to 31 Asar 2084 (16 Jul 2027).
const FY = {
  'shrawan-asar': { label: 'Shrawan – Asar (Nepal)', code: '2083-84', range: '1 Shrawan 2083 – 31 Asar 2084 BS', ad: '17 Jul 2026 – 16 Jul 2027 AD' },
  'april-march': { label: 'April – March (India)', code: '2026-27', range: '1 Apr 2026 – 31 Mar 2027', ad: '' },
  'jan-dec': { label: 'January – December', code: '2026', range: '1 Jan 2026 – 31 Dec 2026', ad: '' },
} as const

function preview(b: Billing, loc = 'CC') {
  const fy = FY[b.fiscal.calendar].code
  const seq = Number.isFinite(b.invoice.nextSeq) && Number.isFinite(b.invoice.padding) ? String(b.invoice.nextSeq).padStart(Math.max(1, Math.min(10, b.invoice.padding)), '0') : '?'
  return b.invoice.pattern.replace('{PREFIX}', b.invoice.prefix).replace('{LOC}', loc).replace('{FY}', fy).replace('{SEQ}', seq).replace('{YYYY}', '2026').replace('{MM}', '11')
}

function validate(d: Billing): Errors {
  const e: Errors = {}
  if (!/^[A-Z0-9]{2,6}$/.test(d.invoice.prefix)) e['inv.prefix'] = '2–6 capital letters or digits'
  if (!d.invoice.pattern.includes('{SEQ}')) e['inv.pattern'] = 'Pattern must contain {SEQ}'
  else if (/\{(?!PREFIX|LOC|FY|SEQ|YYYY|MM)[^}]*\}/.test(d.invoice.pattern)) e['inv.pattern'] = 'Unknown token — use {PREFIX} {LOC} {FY} {SEQ} {YYYY} {MM}'
  else if (d.invoice.perLocation && !d.invoice.pattern.includes('{LOC}')) e['inv.pattern'] = 'Per-location numbering needs {LOC} in the pattern'
  else if (preview(d).length > 30) e['inv.pattern'] = 'IRD limits invoice numbers to 30 characters'
  if (!inRange(d.invoice.padding, 3, 10)) e['inv.padding'] = '3–10 digits'
  if (!inRange(d.invoice.nextSeq, 1, 9_999_999_999)) e['inv.seq'] = 'Must be a positive number'
  if (!/^\d{9}$/.test(d.tax.pan)) e['tax.pan'] = 'PAN/VAT number is 9 digits'
  if (d.tax.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(d.tax.gstin)) e['tax.gstin'] = 'GSTIN format: 15 characters, e.g. 07AAKCM4821R1Z9'
  d.tax.rates.forEach((r) => { if (!r.exempt && !inRange(r.rate, 0, 28)) e[`rate.${r.id}`] = '0–28%' })
  const lim = d.refunds.limits.map((l) => l.limit)
  d.refunds.limits.forEach((l, i) => {
    if (!inRange(l.limit, 0, 10_000_000)) e[`lim.${l.id}`] = 'Enter an amount'
    else if (i > 0 && l.limit <= lim[i - 1]) e[`lim.${l.id}`] = 'Each level must be higher than the one above'
  })
  if (!inRange(d.refunds.windowDays, 1, 365)) e['ref.window'] = '1–365 days'
  if (!validTime(d.recon.time)) e['recon.time'] = 'Use 24-hour HH:MM'
  if (!inRange(d.recon.tolerance, 0, 100)) e['recon.tol'] = 'Rs. 0–100'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.recon.notify)) e['recon.notify'] = 'Enter a valid email'
  if (!/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(d.settlement.swift)) e['set.swift'] = 'SWIFT/BIC is 8 or 11 characters'
  return e
}

export default function BillingSection() {
  const form = useSettingsForm('billing', validate)
  const toast = useToast()
  const [payer, setPayer] = useState({ name: '', type: 'Insurer' as Billing['payers'][number]['type'], code: '' })
  const [reconRunning, setReconRunning] = useState(false)
  const e = form.errors
  const set = form.set
  return (
    <SectionShell form={form} icon={<ReceiptText />} title="Billing, tax & payments" subtitle="Invoice numbering, fiscal year, tax registration and rates, refunds, payment gateways, settlement and insurance payers. Live-money changes need a second administrator.">
      {(d) => (
        <>
          <Panel id="invoice" template="override" title="Invoice numbering" hint="Sequential and gap-free per series, as required by the Inland Revenue Department. Cancelled invoices keep their number.">
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-5 items-start">
              <div>
                <Row label="Prefix" error={e['inv.prefix']}><Input value={d.invoice.prefix} onChange={(ev) => set((x) => { x.invoice.prefix = ev.target.value.toUpperCase() })} className="font-mono" /></Row>
                <Row label="Pattern" help={<>Tokens: <span className="font-mono">{'{PREFIX} {LOC} {FY} {SEQ} {YYYY} {MM}'}</span></>} error={e['inv.pattern']}><Input value={d.invoice.pattern} onChange={(ev) => set((x) => { x.invoice.pattern = ev.target.value })} className="font-mono" /></Row>
                <Row label="Sequence digits" error={e['inv.padding']}><NumberInput value={d.invoice.padding} onChange={(n) => set((x) => { x.invoice.padding = n })} suffix="digits" invalid={!!e['inv.padding']} /></Row>
                <Row label="Next number" help="Can only move forward — lowering it would create duplicates." error={e['inv.seq']}><NumberInput value={d.invoice.nextSeq} min={form.base?.invoice.nextSeq} onChange={(n) => set((x) => { x.invoice.nextSeq = form.base && n < form.base.invoice.nextSeq ? form.base.invoice.nextSeq : n })} invalid={!!e['inv.seq']} /></Row>
                <Row label="Restart each fiscal year"><Toggle checked={d.invoice.resetEachFy} onChange={(v) => set((x) => { x.invoice.resetEachFy = v })} /></Row>
                <Row label="Separate series per location"><Toggle checked={d.invoice.perLocation} onChange={(v) => set((x) => { x.invoice.perLocation = v })} /></Row>
              </div>
              <div className="rounded-2xl bg-panel text-white p-5 md:w-[260px] grain relative overflow-hidden">
                <div className="text-[11px] uppercase tracking-[0.12em] text-white/50">Next invoice</div>
                <div className="font-mono text-[17px] mt-2 break-all">{preview(d)}</div>
                {d.invoice.perLocation && <div className="mt-3 space-y-1 text-[12px] font-mono text-white/60"><div>{preview(d, 'LS')}</div><div>{preview(d, 'HI')}</div></div>}
                <div className="text-[11.5px] text-white/50 mt-3">{preview(d).length}/30 characters</div>
              </div>
            </div>
          </Panel>

          <Panel id="fiscal" title="Fiscal year">
            <Row label="Fiscal calendar" help={d.fiscal.calendar === 'shrawan-asar' ? 'Nepal fiscal year per the Financial Procedures Act.' : undefined}>
              <Select value={d.fiscal.calendar} onChange={(ev) => set((x) => { x.fiscal.calendar = ev.target.value as Billing['fiscal']['calendar'] })}>{(Object.keys(FY) as (keyof typeof FY)[]).map((k) => <option key={k} value={k}>{FY[k].label}</option>)}</Select>
            </Row>
            <Row label="Show Bikram Sambat dates on invoices" help="Prints both BS and AD dates, as most Nepali payers expect."><Toggle checked={d.fiscal.showBs} onChange={(v) => set((x) => { x.fiscal.showBs = v })} /></Row>
            <div className="mt-3 rounded-2xl bg-brand-50/60 border border-brand-200 px-4 py-3 text-[13px]">
              Current fiscal year <b className="font-mono">{FY[d.fiscal.calendar].code}</b>: {FY[d.fiscal.calendar].range}{FY[d.fiscal.calendar].ad && <> · <span className="text-muted">{FY[d.fiscal.calendar].ad}</span></>}.
              {d.fiscal.calendar === 'shrawan-asar' && <span className="block text-[12.5px] text-muted mt-1">BS months do not align with AD months — Shrawan 1 falls on 16 or 17 July depending on the year. Year-end close runs on 31 Asar.</span>}
            </div>
          </Panel>

          <Panel id="tax" template="override" title="Tax registration & rates" hint="Health services are VAT-exempt in Nepal and GST-exempt in India; non-clinical items are taxed.">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">PAN / VAT number (Nepal)</span><Input value={d.tax.pan} onChange={(ev) => set((x) => { x.tax.pan = ev.target.value.replace(/\D/g, '') })} className="font-mono" />{e['tax.pan'] && <FieldError>{e['tax.pan']}</FieldError>}</label>
              <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">GSTIN (India tele-clinic)</span><Input value={d.tax.gstin} onChange={(ev) => set((x) => { x.tax.gstin = ev.target.value.toUpperCase() })} className="font-mono" />{e['tax.gstin'] && <FieldError>{e['tax.gstin']}</FieldError>}</label>
            </div>
            <div className="flex flex-wrap gap-6 mb-2"><Toggle checked={d.tax.vatRegistered} onChange={(v) => set((x) => { x.tax.vatRegistered = v })} label="VAT registered" /><Toggle checked={d.tax.inclusive} onChange={(v) => set((x) => { x.tax.inclusive = v })} label="Prices include tax" /></div>
            <div className="-mx-5 md:-mx-6 mt-3">
              <Table head={['Service line', 'Exempt', 'Rate', 'Basis']}>
                {d.tax.rates.map((r) => (
                  <tr key={r.id}>
                    <Td className="font-medium min-w-[200px]">{r.service}</Td>
                    <Td><Checkbox checked={r.exempt} onChange={(v) => set((x) => { const y = x.tax.rates.find((z) => z.id === r.id)!; y.exempt = v; if (v) y.rate = 0; else if (!y.rate) y.rate = 13 })} /></Td>
                    <Td className="min-w-[120px]">{r.exempt ? <Badge>Exempt</Badge> : <><NumberInput value={r.rate} onChange={(n) => set((x) => { x.tax.rates.find((z) => z.id === r.id)!.rate = n })} suffix="%" invalid={!!e[`rate.${r.id}`]} />{e[`rate.${r.id}`] && <FieldError>{e[`rate.${r.id}`]}</FieldError>}</>}</Td>
                    <Td className="text-[12.5px] text-muted min-w-[220px]">{r.note}</Td>
                  </tr>
                ))}
              </Table>
            </div>
          </Panel>

          <Panel id="rounding" title="Rounding">
            <Row label="Round amounts"><Select value={d.rounding.mode} onChange={(ev) => set((x) => { x.rounding.mode = ev.target.value as Billing['rounding']['mode'] })}><option value="none">No rounding (paisa)</option><option value="nearest-0.5">Nearest 50 paisa</option><option value="nearest-1">Nearest rupee</option><option value="nearest-10">Nearest Rs. 10</option></Select></Row>
            <Row label="Apply rounding to"><Segmented value={d.rounding.level} onChange={(v) => set((x) => { x.rounding.level = v })} options={[{ id: 'line', label: 'Each line' }, { id: 'invoice', label: 'Invoice total' }]} /></Row>
          </Panel>

          <Panel id="refunds" title="Refunds & credit notes" hint="Refunds above a role's limit are routed to the next level. Raising a limit needs a second administrator.">
            <div className="-mx-5 md:-mx-6">
              <Table head={['Approver', 'Can approve up to']}>
                {d.refunds.limits.map((l) => (
                  <tr key={l.id}><Td className="font-medium">{l.role}</Td><Td className="min-w-[200px]"><NumberInput value={l.limit} onChange={(n) => set((x) => { x.refunds.limits.find((y) => y.id === l.id)!.limit = n })} prefix="Rs." invalid={!!e[`lim.${l.id}`]} />{e[`lim.${l.id}`] ? <FieldError>{e[`lim.${l.id}`]}</FieldError> : <span className="text-[11.5px] text-muted">{Number.isFinite(l.limit) ? money(l.limit) : ''}</span>}</Td></tr>
                ))}
              </Table>
            </div>
            <div className="mt-4">
              <Row label="Refund window" error={e['ref.window']}><NumberInput value={d.refunds.windowDays} onChange={(n) => set((x) => { x.refunds.windowDays = n })} suffix="days after payment" invalid={!!e['ref.window']} /></Row>
              <Row label="Credit notes need a reason"><Toggle checked={d.refunds.creditNoteReason} onChange={(v) => set((x) => { x.refunds.creditNoteReason = v })} /></Row>
              <Row label="Refund to the original payment method only" help="Cash refunds of digital payments are a common fraud route."><Toggle checked={d.refunds.originalMethodOnly} onChange={(v) => set((x) => { x.refunds.originalMethodOnly = v })} /></Row>
            </div>
          </Panel>

          <Panel id="gateways" title="Payment gateways" hint="Switching a gateway to live money needs a second administrator. Credentials are managed in the Integrations section.">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {d.gateways.map((g) => {
                const changed = form.base && form.base.gateways.find((x) => x.id === g.id)?.mode !== g.mode
                return (
                  <div key={g.id} className="rounded-2xl border border-line p-4">
                    <div className="flex items-start gap-3">
                      <span className="size-9 rounded-xl bg-stone-100 grid place-items-center shrink-0"><CreditCard className="size-4 text-ink/70" /></span>
                      <div className="min-w-0 flex-1"><div className="font-medium text-[14px]">{g.name}</div><div className="text-[12px] text-muted">{g.region} · settles {g.settlement} · fee {g.fee}</div></div>
                      <Toggle checked={g.enabled} onChange={(v) => set((x) => { x.gateways.find((y) => y.id === g.id)!.enabled = v })} />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0"><div className="text-[11.5px] text-muted">Merchant ID</div><SecretValue label={`${g.name} merchant ID`} value={g.merchantId} /></div>
                      <Segmented value={g.mode} onChange={(v) => set((x) => { x.gateways.find((y) => y.id === g.id)!.mode = v })} options={[{ id: 'test', label: 'Test' }, { id: 'live', label: 'Live' }]} />
                    </div>
                    {g.mode === 'test' && g.enabled && <p className="text-[12px] text-amber-700 mt-2">Test mode — patients see this option only in the sandbox.</p>}
                    {changed && g.mode === 'live' && <p className="text-[12px] text-amber-700 mt-2">Going live will be sent for second-admin approval.</p>}
                  </div>
                )
              })}
            </div>
          </Panel>

          <Panel id="settlement" title="Settlement account" hint="Gateway payouts land here. Any change is held for second-admin approval and confirmed by a penny-drop test.">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Bank</span><Select value={d.settlement.bank} onChange={(ev) => set((x) => { x.settlement.bank = ev.target.value })}>{['Nabil Bank Ltd.', 'Nepal Investment Mega Bank', 'Global IME Bank', 'Himalayan Bank', 'Standard Chartered Bank Nepal'].map((b) => <option key={b}>{b}</option>)}</Select></label>
              <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Account name</span><Input value={d.settlement.accountName} onChange={(ev) => set((x) => { x.settlement.accountName = ev.target.value })} /></label>
              <div><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Account number</span><div className="h-10 rounded-xl border border-line bg-stone-50 px-3 flex items-center gap-2 font-mono text-[13px]"><Landmark className="size-4 text-muted" />•••• •••• {d.settlement.accountLast4}</div><span className="block text-[12px] text-muted mt-1">To change the account, finance uploads a signed bank letter.</span></div>
              <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">SWIFT / BIC</span><Input value={d.settlement.swift} onChange={(ev) => set((x) => { x.settlement.swift = ev.target.value.toUpperCase() })} className="font-mono" />{e['set.swift'] && <FieldError>{e['set.swift']}</FieldError>}</label>
            </div>
          </Panel>

          <Panel id="recon" title="Reconciliation" action={<Button size="sm" variant="secondary" loading={reconRunning} icon={<RefreshCw className="size-3.5" />} onClick={async () => { setReconRunning(true); await sleep(1500); setReconRunning(false); toast.success('Reconciliation complete — 742 matched, 2 exceptions sent to finance') }}>Run now</Button>}
            hint="Matches gateway settlement files with invoices and bank statements.">
            <Row label="Schedule"><Segmented value={d.recon.schedule} onChange={(v) => set((x) => { x.recon.schedule = v })} options={[{ id: 'hourly', label: 'Hourly' }, { id: 'daily', label: 'Daily' }, { id: 'weekly', label: 'Weekly' }]} /></Row>
            {d.recon.schedule !== 'hourly' && <Row label="Run at" error={e['recon.time']}><Input value={d.recon.time} onChange={(ev) => set((x) => { x.recon.time = ev.target.value })} className="font-mono" /></Row>}
            <Row label="Auto-match tolerance" help="Rounding and gateway fee differences up to this amount are matched automatically." error={e['recon.tol']}><NumberInput value={d.recon.tolerance} onChange={(n) => set((x) => { x.recon.tolerance = n })} prefix="Rs." invalid={!!e['recon.tol']} /></Row>
            <Row label="Send exceptions to" error={e['recon.notify']}><Input value={d.recon.notify} onChange={(ev) => set((x) => { x.recon.notify = ev.target.value })} /></Row>
          </Panel>

          <Panel id="payers" title="Insurance & TPA payers" hint="Payers available at registration and on invoices. Claim mode controls how claims are submitted.">
            <div className="-mx-5 md:-mx-6">
              <Table head={['Payer', 'Type', 'Code', 'Claims', 'Active', '']}>
                {d.payers.map((p) => (
                  <tr key={p.id}>
                    <Td className="font-medium min-w-[220px]">{p.name}</Td>
                    <Td><Badge tone={p.type === 'Government' ? 'brand' : p.type === 'TPA' ? 'ai' : 'neutral'}>{p.type}</Badge></Td>
                    <Td className="font-mono text-[12.5px] whitespace-nowrap">{p.code}</Td>
                    <Td className="min-w-[150px]"><Select className="h-9" value={p.claimMode} onChange={(ev) => set((x) => { x.payers.find((y) => y.id === p.id)!.claimMode = ev.target.value as Billing['payers'][number]['claimMode'] })}><option>Electronic</option><option>Portal upload</option><option>Paper</option></Select></Td>
                    <Td><Toggle checked={p.active} onChange={(v) => set((x) => { x.payers.find((y) => y.id === p.id)!.active = v })} /></Td>
                    <Td><Button size="sm" variant="ghost" aria-label={`Remove ${p.name}`} onClick={() => set((x) => { x.payers = x.payers.filter((y) => y.id !== p.id) })}><Trash2 className="size-4" /></Button></Td>
                  </tr>
                ))}
              </Table>
            </div>
            <div className="mt-4 grid sm:grid-cols-[1fr_150px_140px_auto] gap-2">
              <Input placeholder="Payer name, e.g. Prabhu Insurance" value={payer.name} onChange={(ev) => setPayer({ ...payer, name: ev.target.value })} />
              <Select value={payer.type} onChange={(ev) => setPayer({ ...payer, type: ev.target.value as Billing['payers'][number]['type'] })}><option>Insurer</option><option>TPA</option><option>Government</option><option>Corporate</option></Select>
              <Input placeholder="Code" value={payer.code} onChange={(ev) => setPayer({ ...payer, code: ev.target.value.toUpperCase() })} className="font-mono" />
              <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => {
                if (payer.name.trim().length < 3 || payer.code.trim().length < 3) { toast.error('Enter a payer name and code'); return }
                if (d.payers.some((p) => p.code === payer.code.trim())) { toast.error('A payer with that code exists'); return }
                set((x) => { x.payers.push({ id: 'p' + Date.now(), name: payer.name.trim(), type: payer.type, code: payer.code.trim(), claimMode: 'Portal upload', active: true }) })
                setPayer({ name: '', type: 'Insurer', code: '' })
              }}>Add payer</Button>
            </div>
          </Panel>

          <ManagedElsewhere to="/app/organization" title="Prices, discounts & billable services" detail="Service fees and discount rules — Organisation & services" />
        </>
      )}
    </SectionShell>
  )
}
