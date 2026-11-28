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
