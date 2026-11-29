// Commerce mock layer: billing extras, pharmacy/lab ordering, memberships and
// reports. In-memory and persistent for the session, like api.ts.

import { PATIENTS, PRESCRIPTIONS, PROVIDERS, at, minsAgo, type Invoice, type Order } from '../data'
import { sleep } from '../utils'

const lat = (min = 300, max = 800) => sleep(min + Math.random() * (max - min))
const rid = (p: string) => `${p}${Math.random().toString(36).slice(2, 8)}`
const clone = <T,>(v: T): T => structuredClone(v)

export const patientName = (id: string) => PATIENTS.find((p) => p.id === id)?.name ?? 'Walk-in patient'
export const patientOf = (id: string) => PATIENTS.find((p) => p.id === id)

export const invoiceSubtotal = (i: Invoice) => i.items.reduce((s, x) => s + x.amount, 0)
export const invoiceTotal = (i: Invoice) => invoiceSubtotal(i) - i.discount + i.tax

// =====================================================================
// Billing
// =====================================================================

export type Gateway = {
  id: string
  name: string
  kind: string
  region: string
  currencies: string[]
  status: 'live' | 'degraded' | 'disabled'
  successRate: number
  volume: number
  settlement: string
  methods: string[]
  color: string
}

const gateways: Gateway[] = [
  { id: 'stripe', name: 'Stripe', kind: 'Cards · international', region: 'Global', currencies: ['USD', 'INR', 'NPR'], status: 'live', successRate: 98.4, volume: 1824000, settlement: 'T+2', methods: ['Visa', 'Mastercard', 'Amex', 'Apple Pay'], color: '#635bff' },
  { id: 'razorpay', name: 'Razorpay', kind: 'UPI · cards · netbanking', region: 'India', currencies: ['INR'], status: 'live', successRate: 97.1, volume: 1296000, settlement: 'T+1', methods: ['UPI', 'RuPay', 'Netbanking'], color: '#0c63e7' },
  { id: 'esewa', name: 'eSewa', kind: 'Wallet', region: 'Nepal', currencies: ['NPR'], status: 'live', successRate: 96.8, volume: 942000, settlement: 'T+1', methods: ['eSewa wallet'], color: '#41a124' },
  { id: 'khalti', name: 'Khalti', kind: 'Wallet · mobile banking', region: 'Nepal', currencies: ['NPR'], status: 'live', successRate: 95.9, volume: 611000, settlement: 'T+1', methods: ['Khalti wallet', 'Mobile banking'], color: '#5c2d91' },
  { id: 'fonepay', name: 'Fonepay', kind: 'QR · interbank', region: 'Nepal', currencies: ['NPR'], status: 'degraded', successRate: 91.2, volume: 388000, settlement: 'T+0', methods: ['Fonepay QR'], color: '#c8102e' },
  { id: 'paypal', name: 'PayPal', kind: 'International patients', region: 'Global', currencies: ['USD'], status: 'disabled', successRate: 97.6, volume: 0, settlement: 'T+3', methods: ['PayPal balance', 'Cards'], color: '#003087' },
]

export const BILLABLE_SERVICES = [
  { id: 's1', label: 'New consultation', dept: 'Outpatient', amount: 1500 },
  { id: 's2', label: 'Follow-up consultation', dept: 'Outpatient', amount: 1000 },
  { id: 's3', label: 'Video consultation', dept: 'Telehealth', amount: 1500 },
  { id: 's4', label: 'Text consultation', dept: 'Telehealth', amount: 600 },
  { id: 's5', label: 'ECG (12-lead)', dept: 'Cardiology', amount: 600 },
  { id: 's6', label: 'Echocardiogram (2D)', dept: 'Cardiology', amount: 4500 },
  { id: 's7', label: 'Treadmill stress test', dept: 'Cardiology', amount: 3200 },
  { id: 's8', label: 'RPM — monthly subscription', dept: 'Remote monitoring', amount: 2500 },
  { id: 's9', label: 'Lab panel — cardiac & metabolic', dept: 'Diagnostics', amount: 4200 },
  { id: 's10', label: 'HbA1c', dept: 'Diagnostics', amount: 900 },
  { id: 's11', label: 'Chest X-ray', dept: 'Imaging', amount: 800 },
  { id: 's12', label: 'Nebulisation', dept: 'Procedures', amount: 350 },
]

export const DISCOUNT_RULES = [
  { id: 'none', label: 'No discount', pct: 0, note: '' },
  { id: 'member', label: 'Membership — Heart Care Plus', pct: 15, note: 'Auto-applied from active plan' },
  { id: 'senior', label: 'Senior citizen', pct: 15, note: 'Age 60+, ID verified at desk' },
  { id: 'corporate', label: 'Corporate — TechCorp', pct: 10, note: 'Employer-billed agreement' },
  { id: 'staff', label: 'Staff & dependants', pct: 25, note: 'HR approval on file' },
  { id: 'festival', label: 'Festival offer — Tihar', pct: 5, note: 'Valid till month end' },
]

export const TAX_OPTIONS = [
  { id: 'exempt', label: 'Exempt (healthcare services)', pct: 0 },
  { id: 'hst', label: 'Health service tax 5%', pct: 5 },
  { id: 'vat', label: 'VAT 13% (non-clinical items)', pct: 13 },
]

export type LedgerEntry = {
  id: string
  kind: 'refund' | 'credit'
  invoiceId: string
  patientId: string
  amount: number
  reason: string
  at: string
  by: string
  status: 'processed' | 'pending' | 'applied'
  method: string
}

const ledger: LedgerEntry[] = [
  { id: 'rf1', kind: 'refund', invoiceId: 'INV-24-10870', patientId: 'u4', amount: 1100, reason: 'Provider unavailable — consult cancelled', at: at(-19, '12:10'), by: 'Manoj Pillai', status: 'processed', method: 'Stripe · card •• 9932' },
  { id: 'rf2', kind: 'refund', invoiceId: 'INV-24-10712', patientId: 'u9', amount: 450, reason: 'Duplicate charge — lab panel', at: at(-11, '15:40'), by: 'Manoj Pillai', status: 'processed', method: 'eSewa wallet' },
  { id: 'rf3', kind: 'refund', invoiceId: 'INV-24-10655', patientId: 'u11', amount: 600, reason: 'Video call dropped — goodwill', at: at(-3, '10:05'), by: 'Grace Thomas', status: 'pending', method: 'Razorpay · UPI' },
  { id: 'cr1', kind: 'credit', invoiceId: 'INV-24-11090', patientId: 'u2', amount: 3760, reason: 'Mother & Baby — antenatal visit & scan', at: at(-3, '10:40'), by: 'System', status: 'applied', method: 'Membership credit' },
  { id: 'cr2', kind: 'credit', invoiceId: 'INV-24-10931', patientId: 'u1', amount: 315, reason: 'Heart Care Plus — 15% consult discount', at: at(-6, '11:50'), by: 'System', status: 'applied', method: 'Membership benefit' },
  { id: 'cr3', kind: 'credit', invoiceId: 'INV-24-10988', patientId: 'u1', amount: 630, reason: 'Heart Care Plus — 15% lab discount', at: at(-7, '09:20'), by: 'System', status: 'applied', method: 'Membership benefit' },
  { id: 'cr4', kind: 'credit', invoiceId: 'INV-24-11077', patientId: 'u5', amount: 2775, reason: 'Executive Health — annual screen benefit', at: at(-2, '14:30'), by: 'System', status: 'applied', method: 'Membership benefit' },
]

const createdInvoices: Invoice[] = []

export const billing = {
  async kpis() {
    await lat()
    return {
      collectedMtd: 4826500, collectedDelta: '12.4%',
      outstanding: 386400, overdueCount: 14,
      refunds: 48250, refundCount: 9,
      creditsUsed: 214800, creditMembers: 168,
      todayCollected: 182400, todayCount: 46, todayTarget: 240000,
      cashInDrawer: 38200, pendingLinks: 7,
    }
  },
  async gateways() {
    await lat()
    return clone(gateways)
  },
  async toggleGateway(gid: string, on: boolean) {
    await lat(500, 900)
    const g = gateways.find((x) => x.id === gid)!
    g.status = on ? 'live' : 'disabled'
    return clone(g)
  },
  async testGateway(gid: string) {
    await lat(1200, 1800)
    const g = gateways.find((x) => x.id === gid)!
    return { ok: g.status !== 'disabled', latency: Math.round(120 + Math.random() * 260) }
  },
  async ledger() {
    await lat()
    return clone(ledger.sort((a, b) => b.at.localeCompare(a.at)))
  },
  async logRefund(e: Omit<LedgerEntry, 'id' | 'at' | 'status' | 'kind'>) {
    const entry: LedgerEntry = { ...e, id: rid('rf'), kind: 'refund', at: new Date().toISOString(), status: 'processed' }
    ledger.unshift(entry)
    return clone(entry)
  },
  async applyCredit(inv: Invoice, amount: number, source: string) {
    await lat(600, 1000)
    const entry: LedgerEntry = { id: rid('cr'), kind: 'credit', invoiceId: inv.id, patientId: inv.patientId, amount, reason: source, at: new Date().toISOString(), by: 'Front desk', status: 'applied', method: 'Membership credit' }
    ledger.unshift(entry)
    return clone(entry)
  },
  async sendPaymentLink(invId: string, channel: 'sms' | 'whatsapp' | 'email', to: string) {
    await lat(700, 1100)
    return { ok: true, invId, channel, to, link: `pay.meridian.health/i/${invId.slice(-5).toLowerCase()}${Math.random().toString(36).slice(2, 5)}` }
  },
  async createInvoice(inv: Omit<Invoice, 'id' | 'date' | 'status'>) {
    await lat(800, 1200)
    const ni: Invoice = { ...inv, id: `INV-24-${11200 + createdInvoices.length + Math.floor(Math.random() * 40)}`, date: new Date().toISOString(), status: 'due' }
    createdInvoices.unshift(ni)
    return clone(ni)
  },
  created() {
    return clone(createdInvoices)
  },
  async providerEarnings() {
    await lat()
    return {
      mtd: 612000, lastMonth: 548500, payoutDate: at(4), pendingPayout: 286500, consults: 214, avgFee: 1460,
      split: [{ name: 'Video', value: 248000 }, { name: 'In-person', value: 271500 }, { name: 'Text', value: 36500 }, { name: 'RPM reviews', value: 56000 }],
      daily: Array.from({ length: 14 }, (_, i) => ({ day: `Day ${i + 1}`, value: Math.round(28000 + Math.sin(i * 0.9) * 9000 + i * 900) })),
    }
  },
}

// =====================================================================
// Pharmacy & lab orders
// =====================================================================

export const PHARMACY_FLOW = ['placed', 'confirmed', 'dispatched', 'delivered'] as const
export const LAB_FLOW = ['placed', 'confirmed', 'sample-collected', 'processing', 'report-ready'] as const
export const flowFor = (o: Order): readonly string[] => (o.kind === 'lab' ? LAB_FLOW : PHARMACY_FLOW)

export const LAB_CATALOG = [
  { id: 't1', name: 'NT-proBNP', group: 'Cardiac', price: 2400, tat: '6 h', fasting: false, sample: 'Blood' },
  { id: 't2', name: 'Lipid profile', group: 'Cardiac', price: 900, tat: '4 h', fasting: true, sample: 'Blood' },
  { id: 't3', name: 'Troponin I (hs)', group: 'Cardiac', price: 1600, tat: '2 h', fasting: false, sample: 'Blood' },
  { id: 't4', name: 'HbA1c', group: 'Diabetes', price: 900, tat: '4 h', fasting: false, sample: 'Blood' },
  { id: 't5', name: 'Fasting blood sugar', group: 'Diabetes', price: 250, tat: '2 h', fasting: true, sample: 'Blood' },
  { id: 't6', name: 'Renal function panel', group: 'Metabolic', price: 1100, tat: '4 h', fasting: false, sample: 'Blood' },
  { id: 't7', name: 'Electrolytes (Na/K/Cl)', group: 'Metabolic', price: 700, tat: '3 h', fasting: false, sample: 'Blood' },
  { id: 't8', name: 'Liver function test', group: 'Metabolic', price: 1200, tat: '4 h', fasting: false, sample: 'Blood' },
  { id: 't9', name: 'Complete blood count', group: 'Haematology', price: 450, tat: '2 h', fasting: false, sample: 'Blood' },
  { id: 't10', name: 'Thyroid profile (T3/T4/TSH)', group: 'Endocrine', price: 1350, tat: '6 h', fasting: false, sample: 'Blood' },
  { id: 't11', name: 'Urine routine & microscopy', group: 'Pathology', price: 300, tat: '2 h', fasting: false, sample: 'Urine' },
  { id: 't12', name: 'Vitamin D (25-OH)', group: 'Wellness', price: 1800, tat: '12 h', fasting: false, sample: 'Blood' },
]

export const PHARMACY_PRICES: Record<string, number> = {
  'Sacubitril/Valsartan': 3480, Bisoprolol: 420, Dapagliflozin: 1860, 'Metformin XR': 380, Atorvastatin: 560,
}

export type PartnerRow = {
  name: string
  type: string
  coverage: string
  sla: string
  orders: number
  status: string
  api: 'connected' | 'degraded' | 'pending'
  apiType: string
  avgEta: string
  contact: string
  phone: string
  lastSync: string
  rating: number
}

const partnerMeta: Record<string, Omit<PartnerRow, 'name' | 'type' | 'coverage' | 'sla' | 'orders' | 'status'>> = {
  'MedPlus Pharmacy': { api: 'connected', apiType: 'REST · webhooks', avgEta: '2h 10m', contact: 'Prakash Shah', phone: '+977 1 4412 880', lastSync: minsAgo(1), rating: 4.7 },
  'Apollo Pharmacy': { api: 'connected', apiType: 'REST · polling', avgEta: '5h 40m', contact: 'Ritu Malhotra', phone: '+91 44 2829 0200', lastSync: minsAgo(4), rating: 4.5 },
  'Meridian Diagnostics': { api: 'connected', apiType: 'HL7 v2 · LIS', avgEta: '4h 20m', contact: 'Dr. Sabina Thapa', phone: '+977 1 4720 155', lastSync: minsAgo(0), rating: 4.9 },
  'Precision Labs': { api: 'degraded', apiType: 'FHIR R4', avgEta: '9h 05m', contact: 'Anuj Verma', phone: '+977 1 5530 412', lastSync: minsAgo(38), rating: 4.3 },
  'City Imaging Centre': { api: 'pending', apiType: 'DICOM · FHIR', avgEta: '—', contact: 'Sarita Lama', phone: '+977 1 4011 922', lastSync: '', rating: 0 },
}
const addedPartners: PartnerRow[] = []

export const ORDER_PATIENT_ADDRESS: Record<string, string> = {
  u1: 'House 22, Baluwatar-4, Kathmandu',
  u2: 'Flat 3B, Salt Lake Sector V, Kolkata',
  u3: 'Jhamsikhel-3, Lalitpur',
  u6: '14 Besant Ave, Adyar, Chennai',
  u12: 'Bharatpur-10, Chitwan',
}

export const orders = {
  enrichPartners(rows: { name: string; type: string; coverage: string; sla: string; orders: number; status: string }[]): PartnerRow[] {
    return [...rows.map((r) => ({ ...r, ...(partnerMeta[r.name] ?? { api: 'pending' as const, apiType: 'REST', avgEta: '—', contact: '—', phone: '—', lastSync: '', rating: 0 }) })), ...clone(addedPartners)]
  },
  async addPartner(p: { name: string; type: string; coverage: string; contact: string; phone: string; apiType: string }) {
    await lat(900, 1300)
    const row: PartnerRow = { ...p, sla: '—', orders: 0, status: 'onboarding', api: 'pending', avgEta: '—', lastSync: '', rating: 0 }
    addedPartners.push(row)
    return clone(row)
  },
  async testConnection(name: string) {
    await lat(1200, 1800)
    const m = partnerMeta[name]
    return { ok: m?.api !== 'pending', latency: Math.round(90 + Math.random() * 300) }
  },
  async quotes(rxId: string) {
    await lat(600, 1000)
    const rx = PRESCRIPTIONS.find((r) => r.id === rxId)!
    const base = rx.items.reduce((s, it) => s + (PHARMACY_PRICES[it.drug] ?? 600), 0)
    return [
      { partner: 'MedPlus Pharmacy', price: Math.round(base * 0.98), eta: '2h 10m', etaMins: 130, stock: 'All in stock', distance: '1.8 km', rating: 4.7 },
      { partner: 'Apollo Pharmacy', price: Math.round(base * 0.94), eta: '5h 40m', etaMins: 340, stock: 'All in stock', distance: '4.2 km', rating: 4.5 },
      { partner: 'Meridian In-house Pharmacy', price: Math.round(base * 1.02), eta: 'Pickup in 30m', etaMins: 30, stock: `${rx.items.length - 1}/${rx.items.length} in stock`, distance: 'Central Campus', rating: 4.8 },
    ]
  },
  async labSlots(day: number) {
    await lat(250, 500)
    return ['06:30', '07:00', '07:30', '08:00', '08:30', '09:00', '10:00', '11:00', '16:00', '17:00'].map((t, i) => ({ time: t, available: (i * 3 + day * 5) % 4 !== 0 }))
  },
  async advance(o: Order) {
    await lat(500, 800)
    const flow = flowFor(o)
    const i = flow.indexOf(o.status)
    return { ...o, status: flow[Math.min(flow.length - 1, i + 1)] as Order['status'] }
  },
  async contactPartner(partner: string, channel: string, message: string) {
    await lat(700, 1100)
    return { ok: true, partner, channel, message, ticket: 'PT-' + Math.floor(Math.random() * 90000 + 10000) }
  },
  timeline(o: Order) {
    const flow = flowFor(o)
    const cur = flow.indexOf(o.status)
    const created = new Date(o.created).getTime()
    const eta = new Date(o.eta).getTime()
    const labels: Record<string, string> = {
      placed: 'Order placed', confirmed: `Confirmed by ${o.partner}`, dispatched: 'Out for delivery', delivered: 'Delivered to patient',
      'sample-collected': o.homeCollection ? 'Sample collected at home' : 'Sample collected at clinic', processing: 'Processing in lab', 'report-ready': 'Report ready · shared to chart',
    }
    const notes: Record<string, string> = {
      placed: 'From e-prescription · membership discount applied', confirmed: 'Pharmacist verified prescription', dispatched: 'Rider: Sujan T. · cold-chain bag', delivered: 'OTP verified at door',
      'sample-collected': 'Phlebotomist: Bimala K. · 3 tubes', processing: 'Analyser batch #A-2291', 'report-ready': 'Auto-filed to patient record',
    }
    return flow.map((s, i) => {
      const t = created + ((eta - created) * i) / Math.max(1, flow.length - 1)
      return { status: s, label: labels[s], note: notes[s], done: i <= cur, current: i === cur, at: i <= cur ? new Date(Math.min(t, Date.now())).toISOString() : new Date(t).toISOString() }
    })
  },
  notifications(o: Order) {
    const flow = flowFor(o)
    const cur = flow.indexOf(o.status)
    const name = patientName(o.patientId).split(' ')[0]
    const all = [
      { channel: 'App push', text: `Hi ${name}, your ${o.kind === 'lab' ? 'lab booking' : 'medicine order'} ${o.id} is confirmed.` },
      { channel: 'WhatsApp', text: o.kind === 'lab' ? `Phlebotomist arriving ${o.homeCollection ? 'at your home' : 'at the clinic desk'} — please fast if advised.` : `Your order is on the way. Track live: mer.health/t/${o.id.slice(-5)}` },
      { channel: 'SMS', text: o.kind === 'lab' ? `Your sample has been received by ${o.partner}.` : `Delivery OTP for ${o.id}: 4821. Share only with the rider.` },
      { channel: 'App push', text: o.kind === 'lab' ? 'Your report is ready. Your doctor has been notified.' : 'Delivered. Tap to set medication reminders.' },
    ]
    return all.slice(0, Math.max(1, Math.min(all.length, cur + 1))).map((n, i) => ({ ...n, at: new Date(new Date(o.created).getTime() + i * 40 * 60000).toISOString(), delivered: true }))
  },
}

// =====================================================================
// Memberships
// =====================================================================

export type PlanBenefits = {
  videoCredits: number
  textUnlimited: boolean
  rpm: boolean
  pharmacyPct: number
  labPct: number
  concierge: boolean
  homeCollection: boolean
  autoRenew: boolean
  maxMembers: number
}

const planBenefits: Record<string, PlanBenefits> = {
  m1: { videoCredits: 4, textUnlimited: true, rpm: false, pharmacyPct: 10, labPct: 10, concierge: true, homeCollection: false, autoRenew: true, maxMembers: 4 },
  m2: { videoCredits: 1, textUnlimited: true, rpm: true, pharmacyPct: 10, labPct: 30, concierge: true, homeCollection: true, autoRenew: true, maxMembers: 1 },
  m3: { videoCredits: 1, textUnlimited: true, rpm: true, pharmacyPct: 15, labPct: 15, concierge: false, homeCollection: true, autoRenew: true, maxMembers: 1 },
  m4: { videoCredits: 12, textUnlimited: true, rpm: false, pharmacyPct: 10, labPct: 20, concierge: true, homeCollection: true, autoRenew: false, maxMembers: 1 },
  m5: { videoCredits: 6, textUnlimited: true, rpm: true, pharmacyPct: 10, labPct: 25, concierge: true, homeCollection: true, autoRenew: false, maxMembers: 2 },
}
export const defaultBenefits = (): PlanBenefits => ({ videoCredits: 2, textUnlimited: true, rpm: false, pharmacyPct: 10, labPct: 10, concierge: false, homeCollection: false, autoRenew: true, maxMembers: 4 })

export type Member = {
  id: string
  name: string
  planId: string
  family: number
  used: number
  credits: number
  joined: string
  renews: string
  autoRenew: boolean
  status: 'active' | 'due' | 'overdue' | 'cancelled'
  city: string
  ltv: number
}

const members: Member[] = [
  { id: 'mb1', name: 'Rajesh Kumar Shrestha', planId: 'm2', family: 1, used: 1, credits: 1, joined: at(-410), renews: at(9), autoRenew: true, status: 'active', city: 'Kathmandu', ltv: 54000 },
  { id: 'mb2', name: 'Kamala Shrestha', planId: 'm1', family: 4, used: 3, credits: 4, joined: at(-260), renews: at(4), autoRenew: true, status: 'active', city: 'Kathmandu', ltv: 22400 },
  { id: 'mb3', name: 'Aisha Banerjee', planId: 'm5', family: 2, used: 4, credits: 6, joined: at(-130), renews: at(150), autoRenew: false, status: 'active', city: 'Kolkata', ltv: 34999 },
  { id: 'mb4', name: 'Suresh Adhikari', planId: 'm3', family: 1, used: 1, credits: 1, joined: at(-520), renews: at(2), autoRenew: true, status: 'due', city: 'Lalitpur', ltv: 50900 },
  { id: 'mb5', name: 'Bikash Gurung', planId: 'm4', family: 1, used: 5, credits: 12, joined: at(-200), renews: at(165), autoRenew: false, status: 'active', city: 'Pokhara', ltv: 49999 },
  { id: 'mb6', name: "Thomas D'Souza", planId: 'm2', family: 1, used: 0, credits: 1, joined: at(-90), renews: at(21), autoRenew: true, status: 'active', city: 'Bengaluru', ltv: 11997 },
  { id: 'mb7', name: 'Pandey family (Aarav)', planId: 'm1', family: 3, used: 2, credits: 4, joined: at(-340), renews: at(-3), autoRenew: false, status: 'overdue', city: 'Bhaktapur', ltv: 27489 },
  { id: 'mb8', name: 'Sushma Koirala', planId: 'm3', family: 1, used: 1, credits: 1, joined: at(-60), renews: at(12), autoRenew: true, status: 'active', city: 'Biratnagar', ltv: 5998 },
  { id: 'mb9', name: 'Rahul Menon', planId: 'm4', family: 1, used: 9, credits: 12, joined: at(-330), renews: at(35), autoRenew: true, status: 'active', city: 'Kochi', ltv: 99998 },
  { id: 'mb10', name: 'Gita Tamang', planId: 'm1', family: 4, used: 4, credits: 4, joined: at(-45), renews: at(15), autoRenew: true, status: 'active', city: 'Kathmandu', ltv: 4998 },
  { id: 'mb11', name: 'Nirmala Joshi', planId: 'm2', family: 1, used: 1, credits: 1, joined: at(-700), renews: at(-12), autoRenew: false, status: 'cancelled', city: 'Pokhara', ltv: 91977 },
  { id: 'mb12', name: 'Arjun & Priya Bhandari', planId: 'm5', family: 2, used: 2, credits: 6, joined: at(-30), renews: at(240), autoRenew: false, status: 'active', city: 'Lalitpur', ltv: 34999 },
]

export const memberships = {
  benefits(planId: string): PlanBenefits {
    return clone(planBenefits[planId] ?? defaultBenefits())
  },
  setBenefits(planId: string, b: PlanBenefits) {
    planBenefits[planId] = clone(b)
  },
  async members() {
    await lat()
    return clone(members)
  },
  async toggleAutoRenew(mid: string, v: boolean) {
    await lat(300, 600)
    const m = members.find((x) => x.id === mid)!
    m.autoRenew = v
    return clone(m)
  },
  async sendRenewalReminder(mid: string) {
    await lat(500, 900)
    return { ok: true, name: members.find((x) => x.id === mid)?.name }
  },
  async analytics() {
    await lat()
    const months = Array.from({ length: 12 }, (_, i) => {
      const d = new Date()
      d.setMonth(d.getMonth() - (11 - i))
      return d.toLocaleString('en', { month: 'short' })
    })
    return {
      growth: months.map((m, i) => ({ month: m, members: Math.round(2380 + i * 145 + Math.sin(i) * 40), newMembers: Math.round(190 + i * 12 + Math.cos(i) * 25), churned: Math.round(52 + Math.sin(i * 1.3) * 12) })),
      mrr: 9184000, mrrDelta: '8.6%', churn: 2.1, renewal: 91.4, arpm: 2306,
      utilisation: [
        { label: 'Video consult credits', pct: 74 },
        { label: 'Unlimited text consults', pct: 61 },
        { label: 'Pharmacy discount', pct: 68 },
        { label: 'Lab discount', pct: 52 },
        { label: 'RPM programmes', pct: 83 },
        { label: '24×7 concierge', pct: 37 },
      ],
    }
  },
}

// =====================================================================
// Reports
// =====================================================================

export type Range = '7d' | '30d' | '90d' | '12m'
const RANGE_SCALE: Record<Range, number> = { '7d': 0.24, '30d': 1, '90d': 2.9, '12m': 11.6 }
const LOC_SCALE: Record<string, number> = { all: 1, loc1: 0.58, loc2: 0.17, loc3: 0.25 }

export const reports = {
  async data(range: Range, loc: string) {
    await lat(400, 800)
    const k = RANGE_SCALE[range] * (LOC_SCALE[loc] ?? 1)
    const points = range === '7d' ? 7 : range === '30d' ? 10 : 12
    const lbl = (i: number) => {
      if (range === '7d') { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return d.toLocaleDateString('en', { weekday: 'short' }) }
      if (range === '30d') { const d = new Date(); d.setDate(d.getDate() - (27 - i * 3)); return d.toLocaleDateString('en', { day: 'numeric', month: 'short' }) }
      if (range === '90d') return `W${i + 1}`
      const d = new Date(); d.setMonth(d.getMonth() - (11 - i)); return d.toLocaleString('en', { month: 'short' })
    }
    const s = k / (points / 10)
    const video = Array.from({ length: points }, (_, i) => ({
      label: lbl(i),
      calls: Math.round((300 + i * 14 + Math.sin(i * 1.4) * 40) * s),
      drop: +(0.9 - i * 0.03 + Math.cos(i) * 0.12).toFixed(2),
      satisfaction: +(4.6 + i * 0.015 + Math.sin(i) * 0.05).toFixed(2),
    }))
    const kpi = (n: number) => Math.round(n * k)
    return {
      totals: {
        revenue: kpi(4826500), registrations: kpi(2210), calls: kpi(3482), discounts: kpi(776400), notes: kpi(1924),
        newPatients: kpi(684), noShow: 4.2, avgWait: '6m 40s',
      },
      video,
      quality: { avgDuration: '14m 20s', dropRate: 0.6, satisfaction: 4.8, avgJoin: '3.2s', hdShare: 92 },
      ai: {
        notes: kpi(1924), acceptance: 87, avgEdits: 2.3, timeSaved: Math.round(kpi(1924) * 4.6 / 60), codeAccuracy: 92.4, icdAccuracy: 93.1, cptAccuracy: 89.6,
        trend: Array.from({ length: points }, (_, i) => ({ label: lbl(i), acceptance: Math.round(81 + i * 0.6 + Math.sin(i) * 1.5), edits: +(3.1 - i * 0.07).toFixed(1) })),
        outcomes: [{ name: 'Accepted as-is', value: 62 }, { name: 'Accepted with edits', value: 25 }, { name: 'Rejected', value: 13 }],
      },
      discountRows: [
        { name: 'Membership — Heart Care Plus', type: 'Membership', uses: kpi(412), value: kpi(218000), avg: 529, trend: '+14%' },
        { name: 'Senior citizen 15%', type: 'Statutory', uses: kpi(980), value: kpi(356000), avg: 363, trend: '+6%' },
        { name: 'Corporate — TechCorp', type: 'Corporate', uses: kpi(233), value: kpi(140000), avg: 601, trend: '+22%' },
        { name: 'Festival offer — Tihar', type: 'Campaign', uses: kpi(156), value: kpi(62400), avg: 400, trend: 'New' },
        { name: 'Staff & dependants', type: 'Internal', uses: kpi(88), value: kpi(52600), avg: 598, trend: '−3%' },
      ],
      leaderboard: PROVIDERS.slice(0, 7).map((p, i) => ({
        id: p.id, name: p.name, dept: p.department,
        consults: kpi([412, 336, 389, 274, 251, 448, 198][i] / 1),
        revenue: kpi([612000, 403200, 389000, 301400, 351400, 403200, 316800][i]),
        rating: p.rating, aiAcceptance: [91, 86, 84, 88, 79, 89, 83][i], onTime: [96, 92, 94, 89, 91, 97, 88][i],
      })).sort((a, b) => b.revenue - a.revenue),
      channels: [{ name: 'Patient app', value: 46 }, { name: 'Web booking', value: 21 }, { name: 'Front desk', value: 19 }, { name: 'WhatsApp', value: 9 }, { name: 'Bulk / corporate', value: 5 }],
    }
  },
  async schedule(cfg: { name: string; recipients: string[]; frequency: string; format: string }) {
    await lat(800, 1200)
    return { ok: true, id: 'RPT-' + Math.floor(Math.random() * 9000 + 1000), next: at(cfg.frequency === 'daily' ? 1 : cfg.frequency === 'weekly' ? 7 - new Date().getDay() || 7 : 30 - new Date().getDate() + 1, '07:00'), ...cfg }
  },
  async scheduled() {
    await lat(200, 400)
    return [
      { id: 'RPT-2041', name: 'Monthly billing reconciliation', frequency: 'Monthly', recipients: 3, next: at(4, '07:00') },
      { id: 'RPT-2077', name: 'Weekly AI Scribe quality', frequency: 'Weekly', recipients: 5, next: at(2, '07:00') },
    ]
  },
}

// =====================================================================
// Lab reports — the end of the lab-ordering journey (Phase 2 §16)
// A report-ready order resolves to a real, readable result set that can be
// filed to the chart and shared with the patient.
// =====================================================================

export type AnalyteFlag = 'low' | 'normal' | 'high' | 'critical'
export type Analyte = { name: string; value: string; unit: string; range: string; flag: AnalyteFlag; prev?: string; loinc: string }
export type ReportPanel = { name: string; analytes: Analyte[] }
export type LabReport = {
  orderId: string
  patientId: string
  partner: string
  accession: string
  collected: string
  reported: string
  verifiedBy: string
  method: string
  panels: ReportPanel[]
  interpretation: string
  plain: string
  advice: string[]
  abnormal: number
  critical: number
  filed: boolean
  filedAt?: string
  sharedAt?: string
}

// Per-test result sets. Keyed by a fragment of the ordered item name so a
// report can be assembled from whatever the order actually contains.
const ANALYTES: { match: RegExp; panel: string; rows: Analyte[] }[] = [
  {
    match: /nt-probnp|probnp/i, panel: 'Cardiac markers',
    rows: [{ name: 'NT-proBNP', value: '742', unit: 'pg/mL', range: '< 125', flag: 'high', prev: '889', loinc: '33762-6' }],
  },
  {
    match: /troponin/i, panel: 'Cardiac markers',
    rows: [{ name: 'Troponin I (hs)', value: '8', unit: 'ng/L', range: '< 16', flag: 'normal', prev: '11', loinc: '89579-7' }],
  },
  {
    match: /lipid/i, panel: 'Lipid profile',
    rows: [
      { name: 'Total cholesterol', value: '168', unit: 'mg/dL', range: '< 200', flag: 'normal', prev: '192', loinc: '2093-3' },
      { name: 'LDL cholesterol', value: '88', unit: 'mg/dL', range: '< 100', flag: 'normal', prev: '112', loinc: '13457-7' },
      { name: 'HDL cholesterol', value: '38', unit: 'mg/dL', range: '> 40', flag: 'low', prev: '36', loinc: '2085-9' },
      { name: 'Triglycerides', value: '196', unit: 'mg/dL', range: '< 150', flag: 'high', prev: '210', loinc: '2571-8' },
    ],
  },
  {
    match: /renal|kidney/i, panel: 'Renal function',
    rows: [
      { name: 'Creatinine', value: '1.42', unit: 'mg/dL', range: '0.70 – 1.30', flag: 'high', prev: '1.31', loinc: '2160-0' },
      { name: 'Urea', value: '48', unit: 'mg/dL', range: '17 – 43', flag: 'high', prev: '41', loinc: '3094-0' },
      { name: 'eGFR (CKD-EPI)', value: '54', unit: 'mL/min/1.73m²', range: '> 60', flag: 'low', prev: '59', loinc: '62238-1' },
      { name: 'Uric acid', value: '6.8', unit: 'mg/dL', range: '3.5 – 7.2', flag: 'normal', prev: '6.4', loinc: '3084-1' },
    ],
  },
  {
    match: /electrolyte|na\/k|sodium/i, panel: 'Electrolytes',
    rows: [
      { name: 'Sodium', value: '134', unit: 'mmol/L', range: '136 – 145', flag: 'low', prev: '137', loinc: '2951-2' },
      { name: 'Potassium', value: '5.3', unit: 'mmol/L', range: '3.5 – 5.1', flag: 'high', prev: '4.6', loinc: '2823-3' },
      { name: 'Chloride', value: '99', unit: 'mmol/L', range: '98 – 107', flag: 'normal', prev: '101', loinc: '2075-0' },
    ],
  },
  {
    match: /hba1c/i, panel: 'Glycaemic control',
    rows: [{ name: 'HbA1c', value: '7.4', unit: '%', range: '< 5.7', flag: 'high', prev: '7.9', loinc: '4548-4' }],
  },
  {
    match: /ogtt|glucose|blood sugar/i, panel: 'Glycaemic control',
    rows: [
      { name: 'Fasting glucose', value: '118', unit: 'mg/dL', range: '70 – 99', flag: 'high', prev: '124', loinc: '1558-6' },
      { name: '2-hour post-load glucose', value: '186', unit: 'mg/dL', range: '< 140', flag: 'high', prev: '201', loinc: '1518-0' },
    ],
  },
  {
    match: /cbc|complete blood/i, panel: 'Complete blood count',
    rows: [
      { name: 'Haemoglobin', value: '11.8', unit: 'g/dL', range: '13.0 – 17.0', flag: 'low', prev: '12.1', loinc: '718-7' },
      { name: 'Total leucocyte count', value: '7.9', unit: '×10³/µL', range: '4.0 – 11.0', flag: 'normal', prev: '8.4', loinc: '6690-2' },
      { name: 'Platelet count', value: '236', unit: '×10³/µL', range: '150 – 410', flag: 'normal', prev: '248', loinc: '777-3' },
    ],
  },
  {
    match: /liver|lft/i, panel: 'Liver function',
    rows: [
      { name: 'ALT (SGPT)', value: '41', unit: 'U/L', range: '< 41', flag: 'normal', prev: '38', loinc: '1742-6' },
      { name: 'AST (SGOT)', value: '46', unit: 'U/L', range: '< 40', flag: 'high', prev: '44', loinc: '1920-8' },
      { name: 'Total bilirubin', value: '1.0', unit: 'mg/dL', range: '0.3 – 1.2', flag: 'normal', prev: '0.9', loinc: '1975-2' },
    ],
  },
  {
    match: /thyroid|tsh/i, panel: 'Thyroid profile',
    rows: [
      { name: 'TSH', value: '6.2', unit: 'µIU/mL', range: '0.4 – 4.0', flag: 'high', prev: '4.8', loinc: '3016-3' },
      { name: 'Free T4', value: '0.9', unit: 'ng/dL', range: '0.8 – 1.8', flag: 'normal', prev: '1.0', loinc: '3024-7' },
    ],
  },
  {
    match: /abg|arterial blood/i, panel: 'Arterial blood gas',
    rows: [
      { name: 'pH', value: '7.33', unit: '', range: '7.35 – 7.45', flag: 'low', prev: '7.36', loinc: '2744-1' },
      { name: 'pCO₂', value: '54', unit: 'mmHg', range: '35 – 45', flag: 'high', prev: '48', loinc: '2019-8' },
      { name: 'pO₂', value: '61', unit: 'mmHg', range: '80 – 100', flag: 'low', prev: '68', loinc: '2703-7' },
      { name: 'Bicarbonate', value: '28', unit: 'mmol/L', range: '22 – 26', flag: 'high', prev: '26', loinc: '1963-8' },
    ],
  },
  {
    match: /sputum|culture/i, panel: 'Microbiology',
    rows: [{ name: 'Sputum culture', value: 'H. influenzae', unit: '', range: 'No growth', flag: 'high', loinc: '624-7' }],
  },
  {
    match: /urine/i, panel: 'Urine routine',
    rows: [
      { name: 'Protein', value: 'Trace', unit: '', range: 'Nil', flag: 'high', prev: 'Nil', loinc: '2888-6' },
      { name: 'Microscopy — RBC', value: '2–3', unit: '/hpf', range: '0 – 2', flag: 'normal', prev: '1–2', loinc: '13945-1' },
    ],
  },
  {
    match: /vitamin d/i, panel: 'Wellness',
    rows: [{ name: '25-OH Vitamin D', value: '18', unit: 'ng/mL', range: '30 – 100', flag: 'low', prev: '16', loinc: '14635-7' }],
  },
  {
    match: /cardiac & metabolic|metabolic panel/i, panel: 'Cardiac & metabolic',
    rows: [
      { name: 'NT-proBNP', value: '689', unit: 'pg/mL', range: '< 125', flag: 'high', prev: '812', loinc: '33762-6' },
      { name: 'Creatinine', value: '1.36', unit: 'mg/dL', range: '0.70 – 1.30', flag: 'high', prev: '1.30', loinc: '2160-0' },
      { name: 'Potassium', value: '5.0', unit: 'mmol/L', range: '3.5 – 5.1', flag: 'normal', prev: '4.5', loinc: '2823-3' },
      { name: 'HbA1c', value: '7.1', unit: '%', range: '< 5.7', flag: 'high', prev: '7.6', loinc: '4548-4' },
    ],
  },
]

const FALLBACK_PANEL = (item: string): ReportPanel => ({
  name: item,
  analytes: [{ name: item, value: 'Within reference range', unit: '', range: 'Normal', flag: 'normal', loinc: '—' }],
})

const VERIFIERS: Record<string, string> = {
  'Meridian Diagnostics': 'Dr. Sabina Thapa, MD (Path.) · NMC 8841',
  'Precision Labs': 'Dr. Anuj Verma, MD (Biochem.) · NMC 10427',
}

const reportState: Record<string, { filed: boolean; filedAt?: string; sharedAt?: string }> = {}

function buildPanels(items: string[]): ReportPanel[] {
  const byPanel = new Map<string, Analyte[]>()
  let matched = false
  for (const item of items) {
    const hit = ANALYTES.find((a) => a.match.test(item))
    if (!hit) continue
    matched = true
    const cur = byPanel.get(hit.panel) ?? []
    for (const r of hit.rows) if (!cur.some((x) => x.name === r.name)) cur.push(r)
    byPanel.set(hit.panel, cur)
  }
  if (!matched) return items.map(FALLBACK_PANEL)
  return [...byPanel].map(([name, analytes]) => ({ name, analytes }))
}

const isNumeric = (a: Analyte) => !Number.isNaN(parseFloat(a.value))
/** A result moves the right way when a high value falls or a low value rises. */
const improved = (a: Analyte) => {
  if (!a.prev || !isNumeric(a) || Number.isNaN(parseFloat(a.prev))) return false
  const now = parseFloat(a.value)
  const was = parseFloat(a.prev)
  return a.flag === 'high' ? now < was : a.flag === 'low' ? now > was : false
}

function interpret(panels: ReportPanel[], name: string) {
  const flat = panels.flatMap((p) => p.analytes)
  const high = flat.filter((a) => a.flag === 'high' && isNumeric(a))
  const low = flat.filter((a) => a.flag === 'low' && isNumeric(a))
  const qualitative = flat.filter((a) => a.flag !== 'normal' && !isNumeric(a))
  const improving = flat.filter(improved)
  const anyAbnormal = high.length + low.length + qualitative.length > 0
  const clinical = [
    high.length ? `Raised ${high.slice(0, 3).map((a) => a.name).join(', ')}.` : '',
    low.length ? `Below range: ${low.slice(0, 3).map((a) => a.name).join(', ')}.` : '',
    qualitative.length ? `${qualitative.map((a) => `${a.name}: ${a.value}`).join('; ')}.` : '',
    improving.length ? `${improving.map((a) => a.name).join(' and ')} moved towards range against the previous sample.` : '',
    anyAbnormal ? 'Correlate clinically; repeat in 4–6 weeks or sooner if symptomatic.' : 'No action indicated on these results.',
  ].filter(Boolean).join(' ')
  const first = name.split(' ')[0]
  const named = [...high, ...low, ...qualitative].slice(0, 2).map((a) => a.name)
  const plain = anyAbnormal
    ? `${first}, most of your results are in the normal range. A few are outside it — ${named.join(' and ')}. ${improving.length ? 'The good news is that some of these have moved in the right direction since your last test. ' : ''}This is common with your condition and does not mean something is wrong today. Your doctor has already seen this report.`
    : `${first}, every value on this report is within the normal range. Nothing here needs action. Your doctor has seen the report and will mention it at your next visit.`
  const advice = anyAbnormal
    ? ['Keep taking your medicines exactly as prescribed.', 'Your care team will contact you if anything needs to change.', 'Bring this report to your next appointment.']
    : ['No change to your medicines is needed.', 'Keep your next scheduled review.']
  return { interpretation: clinical, plain, advice }
}

export const labReports = {
  /** Derived synchronously so a drawer can render without a second spinner. */
  get(o: Order): LabReport {
    const panels = buildPanels(o.items)
    const flat = panels.flatMap((p) => p.analytes)
    const name = patientName(o.patientId)
    const { interpretation, plain, advice } = interpret(panels, name)
    const st = reportState[o.id] ?? { filed: o.status === 'report-ready' }
    // Historic orders can carry an empty `eta`; fall back to when they were created.
    const etaMs = new Date(o.eta).getTime()
    const reportedMs = Number.isNaN(etaMs) ? new Date(o.created).getTime() : etaMs
    const collected = new Date(reportedMs - 5 * 3600_000).toISOString()
    const reported = new Date(reportedMs).toISOString()
    return {
      orderId: o.id, patientId: o.patientId, partner: o.partner,
      accession: `ACC-${o.id.replace(/\D/g, '').slice(-6)}`,
      collected, reported,
      verifiedBy: VERIFIERS[o.partner] ?? 'Dr. Sabina Thapa, MD (Path.)',
      method: o.homeCollection ? 'Home collection · vacutainer, cold chain' : 'Clinic draw · ground-floor phlebotomy',
      panels, interpretation, plain, advice,
      abnormal: flat.filter((a) => a.flag !== 'normal').length,
      critical: flat.filter((a) => a.flag === 'critical').length,
      filed: st.filed, filedAt: st.filedAt, sharedAt: st.sharedAt,
    }
  },
  async fileToChart(orderId: string) {
    await lat(700, 1100)
    reportState[orderId] = { ...(reportState[orderId] ?? { filed: false }), filed: true, filedAt: new Date().toISOString() }
    return { ok: true, chartRef: `DOC-${orderId.replace(/\D/g, '').slice(-5)}` }
  },
  async share(orderId: string, channel: string) {
    await lat(600, 1000)
    reportState[orderId] = { ...(reportState[orderId] ?? { filed: false }), sharedAt: new Date().toISOString() }
    return { ok: true, channel }
  },
  async download(orderId: string) {
    await lat(800, 1300)
    return { ok: true, file: `${orderId}-report.pdf`, size: '214 KB' }
  },
}

// =====================================================================
// Order lifecycle — cancellation, refunds and repeats
// Order['status'] in data.ts is a closed union, so a cancellation is held
// beside the order rather than written into it.
// =====================================================================

export type Cancellation = { orderId: string; reason: string; refund: number; refundTo: string; at: string; by: string }
const cancellations: Record<string, Cancellation> = {}

export const CANCEL_REASONS = [
  'Patient requested cancellation',
  'Prescription changed by clinician',
  'Partner out of stock',
  'Duplicate order',
  'Patient admitted — order no longer needed',
  'Delivery address unreachable',
]

/** Pharmacy orders already dispatched carry a restocking fee; labs do not. */
export const refundableAmount = (o: Order) => {
  if (o.status === 'delivered' || o.status === 'report-ready') return 0
  if (o.kind === 'pharmacy' && o.status === 'dispatched') return Math.round(o.total * 0.85)
  if (o.kind === 'lab' && o.status !== 'placed' && o.status !== 'confirmed') return Math.round(o.total * 0.5)
  return o.total
}

export const orderExtras = {
  cancellation: (id: string): Cancellation | undefined => cancellations[id] && clone(cancellations[id]),
  isCancelled: (id: string) => Boolean(cancellations[id]),
  async cancel(o: Order, reason: string, refundTo: string, by = 'Front desk') {
    await lat(900, 1400)
    const refund = refundableAmount(o)
    const c: Cancellation = { orderId: o.id, reason, refund, refundTo, at: new Date().toISOString(), by }
    cancellations[o.id] = c
    ledger.unshift({
      id: rid('rf'), kind: 'refund', invoiceId: o.id, patientId: o.patientId, amount: refund,
      reason: `${o.kind === 'lab' ? 'Lab booking' : 'Pharmacy order'} cancelled — ${reason}`,
      at: c.at, by, status: refundTo === 'Membership credit' ? 'applied' : 'processed', method: refundTo,
    })
    return clone(c)
  },
  /** Payload for re-placing a completed order through api.placeOrder. */
  repeat(o: Order, etaMins = 150) {
    return {
      kind: o.kind, patientId: o.patientId, partner: o.partner, items: [...o.items],
      eta: new Date(Date.now() + etaMins * 60000).toISOString(), total: o.total,
      ...(o.homeCollection ? { homeCollection: true } : {}),
    }
  },
}

// =====================================================================
// Partner detail — contract, SLA history and the integration log
// =====================================================================

export type PartnerDetail = {
  name: string
  catalogue: number
  fillRate: number
  slaTrend: { month: string; pct: number }[]
  recent: { id: string; patient: string; items: string; status: string; at: string }[]
  contract: { signed: string; renews: string; commission: string; terms: string; owner: string }
  webhooks: { at: string; event: string; status: 'ok' | 'retried' | 'failed'; ms: number }[]
  suspended: boolean
}

const suspendedPartners = new Set<string>()
const PARTNER_CATALOGUE: Record<string, number> = {
  'MedPlus Pharmacy': 4820, 'Apollo Pharmacy': 6140, 'Meridian Diagnostics': 412, 'Precision Labs': 268, 'City Imaging Centre': 54,
}
const PARTNER_CONTRACT: Record<string, { commission: string; terms: string; owner: string }> = {
  'MedPlus Pharmacy': { commission: '8% of order value', terms: 'Same-day within valley · cold chain · OTP handover', owner: 'Anil Basnet' },
  'Apollo Pharmacy': { commission: '6.5% of order value', terms: '24-hour dispatch · pan-region courier', owner: 'Anil Basnet' },
  'Meridian Diagnostics': { commission: 'In-house · internal transfer', terms: 'Home collection 6 AM – 6 PM · NABL scope A', owner: 'Dr. Sabina Thapa' },
  'Precision Labs': { commission: '12% of test value', terms: 'NABL accredited · 24h TAT · report via HL7', owner: 'Sunita Maharjan' },
  'City Imaging Centre': { commission: '10% of study value', terms: 'Draft — DICOM push under test', owner: 'Anil Basnet' },
}

export const partners = {
  async detail(name: string, allOrders: Order[]): Promise<PartnerDetail> {
    await lat(500, 900)
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(); d.setMonth(d.getMonth() - (5 - i))
      return d.toLocaleString('en', { month: 'short' })
    })
    const base = partnerMeta[name]?.rating ? 94 + partnerMeta[name].rating : 95
    const recent = allOrders.filter((o) => o.partner === name).slice(0, 5).map((o) => ({
      id: o.id, patient: patientName(o.patientId), items: o.items.join(', '),
      status: cancellations[o.id] ? 'cancelled' : o.status, at: o.created,
    }))
    const events = ['order.created', 'order.confirmed', 'order.dispatched', 'order.delivered', 'report.ready', 'stock.sync']
    return {
      name,
      catalogue: PARTNER_CATALOGUE[name] ?? 120,
      fillRate: Math.round(base * 10) / 10,
      slaTrend: months.map((month, i) => ({ month, pct: Math.round((base - 2 + Math.sin(i * 1.3) * 1.6 + i * 0.25) * 10) / 10 })),
      recent,
      contract: {
        signed: at(-420), renews: at(126),
        ...(PARTNER_CONTRACT[name] ?? { commission: '10% of order value', terms: 'Standard partner agreement', owner: 'Anil Basnet' }),
      },
      webhooks: Array.from({ length: 6 }, (_, i) => ({
        at: minsAgo(i * 17 + 2), event: events[i % events.length],
        status: (i === 2 && partnerMeta[name]?.api === 'degraded' ? 'retried' : i === 4 && partnerMeta[name]?.api === 'degraded' ? 'failed' : 'ok') as 'ok' | 'retried' | 'failed',
        ms: Math.round(70 + Math.random() * 340),
      })),
      suspended: suspendedPartners.has(name),
    }
  },
  async setSuspended(name: string, v: boolean) {
    await lat(600, 1000)
    if (v) suspendedPartners.add(name)
    else suspendedPartners.delete(name)
    return { ok: true, name, suspended: v }
  },
  isSuspended: (name: string) => suspendedPartners.has(name),
}

// =====================================================================
// Membership detail — usage history, invoices, family and lifecycle
// =====================================================================

export type MemberInvoice = { id: string; date: string; amount: number; status: 'paid' | 'due' | 'refunded'; method: string; period: string }
export type CoveredPerson = { name: string; relation: string; age: number; usedCredits: number }
export type MemberEvent = { at: string; text: string; kind: 'plan' | 'benefit' | 'billing' }
export type MemberDetail = {
  usage: { label: string; used: number; total: number; unit: string }[]
  invoices: MemberInvoice[]
  covered: CoveredPerson[]
  events: MemberEvent[]
  savedTotal: number
  savedBreakdown: { label: string; value: number }[]
}

const RELATIONS = ['Spouse', 'Son', 'Daughter', 'Father', 'Mother']
const memberExtras: Record<string, { covered: CoveredPerson[]; paused?: string }> = {}

export const memberships2 = {
  async detail(mid: string, planName: string, price: number): Promise<MemberDetail> {
    await lat(500, 900)
    const m = members.find((x) => x.id === mid)!
    const b = planBenefits[m.planId] ?? defaultBenefits()
    const cycles = Math.max(1, Math.round((Date.now() - new Date(m.joined).getTime()) / (30 * 864e5)))
    const covered = memberExtras[mid]?.covered ?? Array.from({ length: Math.max(0, m.family - 1) }, (_, i) => ({
      name: `${m.name.split(' ')[0]} family member ${i + 1}`, relation: RELATIONS[i % RELATIONS.length],
      age: 28 + i * 9, usedCredits: Math.min(b.videoCredits, i + 1),
    }))
    const savedBreakdown = [
      { label: 'Consultation credits', value: Math.round(m.used * 1500) },
      { label: 'Pharmacy discount', value: Math.round(cycles * price * 0.08) },
      { label: 'Lab & imaging discount', value: Math.round(cycles * price * 0.11) },
      ...(b.rpm ? [{ label: 'Remote monitoring included', value: cycles * 2500 }] : []),
    ]
    return {
      usage: [
        { label: 'Video consult credits', used: m.used, total: b.videoCredits || 1, unit: 'this cycle' },
        { label: 'Text consultations', used: Math.min(9, m.used * 3), total: b.textUnlimited ? 999 : 2, unit: b.textUnlimited ? 'unlimited' : 'this cycle' },
        { label: 'Discounted lab bookings', used: Math.min(6, cycles), total: 8, unit: 'this year' },
        ...(b.homeCollection ? [{ label: 'Free home collections', used: Math.min(4, cycles), total: 6, unit: 'this year' }] : []),
        ...(b.concierge ? [{ label: 'Concierge requests', used: Math.min(3, Math.round(cycles / 2)), total: 12, unit: 'this year' }] : []),
      ],
      invoices: Array.from({ length: Math.min(6, cycles) }, (_, i) => ({
        id: `MEM-${mid.toUpperCase()}-${String(cycles - i).padStart(3, '0')}`,
        date: at(-(i * 30)), amount: price,
        status: (i === 0 && m.status === 'overdue' ? 'due' : 'paid') as MemberInvoice['status'],
        method: i % 3 === 0 ? 'Card •• 4021' : i % 3 === 1 ? 'eSewa wallet' : 'Khalti',
        period: `${planName} · cycle ${cycles - i}`,
      })),
      covered,
      events: [
        { at: m.joined, text: `Joined ${planName}`, kind: 'plan' as const },
        { at: at(-Math.min(120, cycles * 12)), text: 'Benefits auto-applied on a lab booking', kind: 'benefit' as const },
        { at: at(-Math.min(45, cycles * 5)), text: `Renewal charged · ${price.toLocaleString('en-IN')}`, kind: 'billing' as const },
        ...(m.status === 'overdue' ? [{ at: at(-3), text: 'Renewal payment failed — retry scheduled', kind: 'billing' as const }] : []),
        ...(m.autoRenew ? [{ at: m.renews, text: 'Next auto-renewal', kind: 'billing' as const }] : []),
      ].sort((a, b2) => b2.at.localeCompare(a.at)),
      savedTotal: savedBreakdown.reduce((s, x) => s + x.value, 0),
      savedBreakdown,
    }
  },
  async changePlan(mid: string, planId: string, credits: number) {
    await lat(900, 1400)
    const m = members.find((x) => x.id === mid)!
    m.planId = planId
    m.credits = credits || 1
    m.used = Math.min(m.used, m.credits)
    return clone(m)
  },
  async setStatus(mid: string, status: Member['status'], note?: string) {
    await lat(700, 1100)
    const m = members.find((x) => x.id === mid)!
    m.status = status
    if (status === 'cancelled') m.autoRenew = false
    return { member: clone(m), note }
  },
  async pause(mid: string, months: number) {
    await lat(800, 1200)
    const m = members.find((x) => x.id === mid)!
    const until = new Date(Date.now() + months * 30 * 864e5).toISOString()
    memberExtras[mid] = { ...(memberExtras[mid] ?? { covered: [] }), paused: until }
    m.renews = until
    return { ok: true, until, months }
  },
  pausedUntil: (mid: string) => memberExtras[mid]?.paused,
  async addCovered(mid: string, person: Omit<CoveredPerson, 'usedCredits'>) {
    await lat(800, 1200)
    const m = members.find((x) => x.id === mid)!
    const cur = memberExtras[mid]?.covered ?? []
    const next = [...cur, { ...person, usedCredits: 0 }]
    memberExtras[mid] = { ...(memberExtras[mid] ?? {}), covered: next }
    m.family = next.length + 1
    return clone(next)
  },
  async removeCovered(mid: string, name: string) {
    await lat(500, 800)
    const m = members.find((x) => x.id === mid)!
    const cur = (memberExtras[mid]?.covered ?? []).filter((c) => c.name !== name)
    memberExtras[mid] = { ...(memberExtras[mid] ?? {}), covered: cur }
    m.family = cur.length + 1
    return clone(cur)
  },
}
