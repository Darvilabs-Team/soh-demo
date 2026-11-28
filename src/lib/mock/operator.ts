// Second Option Health (SOH) — the operator's business data.
// SOH runs the platform (built by Arclight Health Tech) as a SaaS business for hospitals:
// plans, subscriptions, usage, invoices, vendor costs, onboarding projects, config templates.
// Everything is keyed by the hospital ids in network.ts.
import { NETWORK, hospitalById, type NetworkHospital } from './network'
import { money, sleep } from '../utils'

// ---------------------------------------------------------------- dates & money
const DAY = 864e5
export const dIso = (days: number) => new Date(Date.now() + days * DAY).toISOString()
export const dDate = (days: number) => dIso(days).slice(0, 10)
export const daysUntil = (iso: string) => Math.round((new Date(iso.slice(0, 10)).getTime() - new Date(new Date().toISOString().slice(0, 10)).getTime()) / DAY)
export const monthLabel = (offset = 0, opts: Intl.DateTimeFormatOptions = { month: 'short', year: '2-digit' }) => {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset)
  return d.toLocaleDateString('en-GB', opts)
}
const now = new Date()
export const DAYS_IN_MONTH = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
export const DAY_OF_MONTH = now.getDate()
export const ELAPSED = DAY_OF_MONTH / DAYS_IN_MONTH

export type Cur = NetworkHospital['currency']
/** Month-end treasury rates SOH uses for consolidation (1 unit → NPR). INR is the fixed NRB peg. */
export const FX: Record<Cur, number> = { NPR: 1, INR: 1.6, BDT: 1.13, AED: 36.9 }
export const toNpr = (n: number, c: Cur) => n * FX[c]
export const fromNpr = (n: number, c: Cur) => n / FX[c]
const SYM: Record<Cur, string> = { NPR: 'Rs.', INR: '₹', BDT: '৳', AED: 'AED' }
/** Format an amount in its own currency. NPR uses money() (Rs.), others their own symbol. */
export function fmtCur(n: number, c: Cur, decimals = false) {
  if (c === 'NPR' && !decimals) return money(n)
  const s = (decimals ? n : Math.round(n)).toLocaleString(c === 'AED' ? 'en-US' : 'en-IN', { minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0 })
  return `${SYM[c]} ${n < 0 ? '−' + s.replace('-', '') : s}`
}
export const curSym = (c: Cur) => SYM[c]
/** Compact NPR for KPIs: Rs. 1.24 Cr / Rs. 38.6 L */
export function nprShort(n: number) {
  const a = Math.abs(n)
  if (a >= 1e7) return `Rs. ${(n / 1e7).toFixed(2)} Cr`
  if (a >= 1e5) return `Rs. ${(n / 1e5).toFixed(1)} L`
  return money(n)
}
export const TAX: Record<Cur, { label: string; rate: number; entity: string; regNo: string; terms: number }> = {
  NPR: { label: 'Nepal VAT', rate: 0.13, entity: 'Second Option Health Pvt. Ltd. (Kathmandu)', regNo: 'PAN 609 812 447', terms: 15 },
  INR: { label: 'India GST (IGST)', rate: 0.18, entity: 'Second Option Health India Pvt. Ltd. (Bengaluru)', regNo: 'GSTIN 29AAKCS4471M1Z8', terms: 30 },
  BDT: { label: 'Bangladesh VAT', rate: 0.15, entity: 'Second Option Health Pvt. Ltd. (Kathmandu) · BD branch', regNo: 'BIN 004418722-0101', terms: 30 },
  AED: { label: 'UAE VAT', rate: 0.05, entity: 'Second Option Health FZ-LLC (Dubai Healthcare City)', regNo: 'TRN 100 4471 2280 0003', terms: 30 },
}

export const H = (id: string) => hospitalById(id) ?? PROSPECTS.find((p) => p.id === id)!

// ---------------------------------------------------------------- plans & price books
export type PlanId = 'Starter' | 'Professional' | 'Enterprise'
export type MetricId = 'seats' | 'video' | 'sms' | 'whatsapp' | 'scribe' | 'storage' | 'cc'
export const METRICS: { id: MetricId; label: string; unit: string; overageUnit: string }[] = [
  { id: 'seats', label: 'Clinician & staff seats', unit: 'seats', overageUnit: 'per seat / month' },
  { id: 'video', label: 'Video consult minutes', unit: 'min', overageUnit: 'per minute' },
  { id: 'sms', label: 'SMS', unit: 'SMS', overageUnit: 'per SMS segment' },
  { id: 'whatsapp', label: 'WhatsApp conversations', unit: 'conv.', overageUnit: 'per conversation' },
  { id: 'scribe', label: 'AI Scribe hours', unit: 'hrs', overageUnit: 'per hour' },
  { id: 'storage', label: 'Storage', unit: 'GB', overageUnit: 'per 100 GB / month' },
  { id: 'cc', label: 'Call-centre minutes', unit: 'min', overageUnit: 'per handled minute' },
]
export type Plan = {
  id: PlanId; tagline: string; priceNpr: number; setupNpr: number; minTermMonths: number; sla: string; support: string
  ent: Record<MetricId, number>; overageNpr: Record<MetricId, number>; modules: string[]; vendorFeeNpr: number; customers?: number
}
export const PLANS: Plan[] = [
  {
    id: 'Starter', tagline: 'Single-site clinics, day care and specialty centres up to ~80 beds', priceNpr: 185000, setupNpr: 350000, minTermMonths: 12, sla: '99.5% monthly uptime', support: 'Business hours (09–18 NPT), email & chat',
    ent: { seats: 25, video: 5000, sms: 10000, whatsapp: 3000, scribe: 40, storage: 250, cc: 2000 },
    overageNpr: { seats: 2400, video: 3.5, sms: 0.45, whatsapp: 1.6, scribe: 650, storage: 3200, cc: 18 },
    modules: ['Scheduling & online booking', 'Video & text consults', 'Patient portal & app', 'Payments (eSewa / Khalti / Razorpay)', 'AI Scribe (EN)', 'Basic analytics'],
    vendorFeeNpr: 48000,
  },
  {
    id: 'Professional', tagline: 'Multispeciality hospitals 80–400 beds with an IT team', priceNpr: 490000, setupNpr: 850000, minTermMonths: 12, sla: '99.9% monthly uptime', support: '24×7 P1, business hours P2–P4, named CSM',
    ent: { seats: 120, video: 25000, sms: 50000, whatsapp: 15000, scribe: 250, storage: 1000, cc: 10000 },
    overageNpr: { seats: 2100, video: 3.0, sms: 0.42, whatsapp: 1.5, scribe: 600, storage: 2900, cc: 16 },
    modules: ['Everything in Starter', 'RPM & care programmes', 'AI Scribe (EN / NE / HI)', 'Referrals & care concierge', 'HL7 / FHIR integration (1 HIS + 1 LIS)', 'SSO (Entra ID / Google)', 'Advanced analytics & exports'],
    vendorFeeNpr: 122000,
  },
  {
    id: 'Enterprise', tagline: 'Teaching hospitals and groups 400+ beds, multi-campus', priceNpr: 1250000, setupNpr: 2200000, minTermMonths: 24, sla: '99.95% monthly uptime, service credits', support: '24×7 all priorities, TAM, quarterly business review',
    ent: { seats: 400, video: 100000, sms: 200000, whatsapp: 60000, scribe: 1000, storage: 5000, cc: 40000 },
    overageNpr: { seats: 1800, video: 2.6, sms: 0.38, whatsapp: 1.35, scribe: 540, storage: 2600, cc: 14 },
    modules: ['Everything in Professional', 'Multi-campus & department hierarchy', 'Unlimited HL7 / FHIR interfaces', 'Dedicated data residency keys (KMS)', 'Executive & board dashboards', 'Custom AI note templates', 'Sandbox tenant'],
    vendorFeeNpr: 295000,
  },
]
export const plan = (id: PlanId) => PLANS.find((p) => p.id === id)!

export type PriceBook = { cur: Cur; country: string; plans: Record<PlanId, { monthly: number; setup: number }>; gateway: string; status: 'active' | 'draft'; effective: string; note: string }
export const PRICE_BOOKS: PriceBook[] = [
  { cur: 'NPR', country: 'Nepal', plans: { Starter: { monthly: 185000, setup: 350000 }, Professional: { monthly: 490000, setup: 850000 }, Enterprise: { monthly: 1250000, setup: 2200000 } }, gateway: 'ConnectIPS · eSewa for Business · bank transfer (NIC Asia)', status: 'active', effective: dDate(-240), note: 'Prices exclusive of 13% VAT. Billing entity SOH Pvt. Ltd.' },
  { cur: 'INR', country: 'India', plans: { Starter: { monthly: 115000, setup: 220000 }, Professional: { monthly: 305000, setup: 530000 }, Enterprise: { monthly: 780000, setup: 1375000 } }, gateway: 'Razorpay (NACH e-mandate) · NEFT/RTGS', status: 'active', effective: dDate(-240), note: 'Exclusive of 18% GST. TDS 194J deducted by customer is reconciled against Form 16A.' },
  { cur: 'BDT', country: 'Bangladesh', plans: { Starter: { monthly: 165000, setup: 310000 }, Professional: { monthly: 435000, setup: 750000 }, Enterprise: { monthly: 1110000, setup: 1950000 } }, gateway: 'SWIFT to SOH NPR account · bKash Merchant (setup fee only)', status: 'active', effective: dDate(-120), note: 'Exclusive of 15% VAT. Invoiced in BDT, settled via SWIFT.' },
  { cur: 'AED', country: 'UAE', plans: { Starter: { monthly: 5000, setup: 9500 }, Professional: { monthly: 13300, setup: 23000 }, Enterprise: { monthly: 34000, setup: 60000 } }, gateway: 'Stripe UAE (card) · bank transfer (Emirates NBD)', status: 'active', effective: dDate(-75), note: 'Exclusive of 5% VAT. DHA data residency: me-central-1.' },
  { cur: 'INR', country: 'India — FY27 draft', plans: { Starter: { monthly: 121000, setup: 220000 }, Professional: { monthly: 320000, setup: 530000 }, Enterprise: { monthly: 815000, setup: 1375000 } }, gateway: 'Razorpay (NACH e-mandate) · NEFT/RTGS', status: 'draft', effective: dDate(125), note: 'Proposed +5% list uplift from 1 April. Existing contracts honoured until renewal.' },
]
export const priceBook = (c: Cur) => PRICE_BOOKS.find((p) => p.cur === c && p.status === 'active')!
/** Overage rate in the hospital's currency. */
export const overageRate = (pl: PlanId, m: MetricId, c: Cur) => Math.round(fromNpr(plan(pl).overageNpr[m], c) * 100) / 100

export type AddOnId = 'cc' | 'rpm' | 'phase2' | 'wa-number' | 'storage-plus'
export const ADDONS: { id: AddOnId; name: string; priceNpr: string; monthlyNpr: number; desc: string; phase2?: boolean; includes: string[] }[] = [
  { id: 'cc', name: 'Call-centre service', priceNpr: 'Rs. 95,000 / month + Rs. 40 per booking', monthlyNpr: 95000, desc: 'SOH’s shared 24×7 contact centre answers the hospital’s DID, books into its calendar, runs callbacks and reminder calls.', includes: ['Dedicated DID (ported or new)', 'Hospital knowledge base for agents', 'IVR in EN / NE / HI', 'Monthly QA & CSAT report'] },
  { id: 'rpm', name: 'RPM devices programme', priceNpr: 'Rs. 1,450 per enrolled patient / month', monthlyNpr: 1450, desc: 'Bluetooth BP cuffs, scales, pulse oximeters and glucometers leased to patients, with logistics and replacement.', includes: ['Device lease & courier', 'Cellular hub for non-smartphone patients', 'Device swap within 72 h', 'Nurse onboarding call'] },
  { id: 'phase2', name: 'Pharmacy & lab (Phase 2)', priceNpr: 'Rs. 22 per order + Rs. 60,000 / month', monthlyNpr: 60000, desc: 'e-Pharmacy fulfilment and home sample collection with partner labs, priced per order.', phase2: true, includes: ['Partner pharmacy routing', 'Home collection slots', 'Order tracking for patients', 'Settlement reports'] },
  { id: 'wa-number', name: 'Dedicated WhatsApp number', priceNpr: 'Rs. 12,000 / month', monthlyNpr: 12000, desc: 'Hospital-branded verified WhatsApp Business number instead of the shared SOH sender.', includes: ['Meta business verification', 'Green-tick application support', '20 approved templates'] },
  { id: 'storage-plus', name: 'Storage +500 GB', priceNpr: 'Rs. 14,500 / month', monthlyNpr: 14500, desc: 'Additional encrypted object storage for imaging PDFs and consult recordings.', includes: ['Same region & KMS keys', 'Lifecycle to cold tier after 18 months'] },
]
export const addon = (id: AddOnId) => ADDONS.find((a) => a.id === id)!

// ---------------------------------------------------------------- subscriptions
export type SubStatus = 'active' | 'pilot' | 'onboarding' | 'suspended'
export type Subscription = {
  hospitalId: string; plan: PlanId; termMonths: number; start: string; renewal: string; seats: number; seatsUsed: number
  status: SubStatus; autoRenew: boolean; addOns: AddOnId[]; discountPct: number; billingStarts: string; rpmPatients: number; contractRef: string; owner: string
}
const SUBS0: Subscription[] = [
  { hospitalId: 'h-meridian', plan: 'Enterprise', termMonths: 36, start: dDate(-440), renewal: dDate(655), seats: 420, seatsUsed: 398, status: 'active', autoRenew: true, addOns: ['cc', 'rpm', 'phase2'], discountPct: 8, billingStarts: dDate(-412), rpmPatients: 214, contractRef: 'MSA-2025-001', owner: 'Rohan Shrestha' },
  { hospitalId: 'h-himal', plan: 'Professional', termMonths: 12, start: dDate(-317), renewal: dDate(48), seats: 130, seatsUsed: 127, status: 'active', autoRenew: false, addOns: ['cc'], discountPct: 0, billingStarts: dDate(-288), rpmPatients: 0, contractRef: 'MSA-2025-004', owner: 'Bishal Thapa' },
  { hospitalId: 'h-narayani', plan: 'Enterprise', termMonths: 24, start: dDate(-232), renewal: dDate(498), seats: 450, seatsUsed: 312, status: 'active', autoRenew: true, addOns: ['cc', 'rpm'], discountPct: 12, billingStarts: dDate(-203), rpmPatients: 86, contractRef: 'MSA-2026-002', owner: 'Bishal Thapa' },
  { hospitalId: 'h-sunrise', plan: 'Professional', termMonths: 12, start: dDate(-176), renewal: dDate(189), seats: 120, seatsUsed: 96, status: 'active', autoRenew: true, addOns: ['cc', 'wa-number'], discountPct: 0, billingStarts: dDate(-150), rpmPatients: 0, contractRef: 'MSA-2026-005', owner: 'Pooja Adhikari' },
  { hospitalId: 'h-koshi', plan: 'Professional', termMonths: 24, start: dDate(-131), renewal: dDate(599), seats: 120, seatsUsed: 88, status: 'active', autoRenew: true, addOns: ['cc'], discountPct: 5, billingStarts: dDate(-96), rpmPatients: 0, contractRef: 'MSA-2026-008', owner: 'Bishal Thapa' },
  { hospitalId: 'h-lumbini', plan: 'Starter', termMonths: 12, start: dDate(-92), renewal: dDate(273), seats: 25, seatsUsed: 19, status: 'active', autoRenew: true, addOns: [], discountPct: 0, billingStarts: dDate(-61), rpmPatients: 0, contractRef: 'MSA-2026-011', owner: 'Pooja Adhikari' },
  { hospitalId: 'h-lakeview', plan: 'Starter', termMonths: 3, start: dDate(-40), renewal: dDate(52), seats: 25, seatsUsed: 11, status: 'pilot', autoRenew: false, addOns: [], discountPct: 50, billingStarts: dDate(-12), rpmPatients: 0, contractRef: 'PILOT-2026-03', owner: 'Pooja Adhikari' },
  { hospitalId: 'h-ganga', plan: 'Enterprise', termMonths: 36, start: dDate(-271), renewal: dDate(824), seats: 400, seatsUsed: 351, status: 'active', autoRenew: true, addOns: ['cc', 'rpm'], discountPct: 6, billingStarts: dDate(-240), rpmPatients: 132, contractRef: 'MSA-IN-2026-001', owner: 'Aarti Menon' },
  { hospitalId: 'h-deccan', plan: 'Professional', termMonths: 12, start: dDate(-158), renewal: dDate(207), seats: 120, seatsUsed: 104, status: 'active', autoRenew: true, addOns: ['cc'], discountPct: 0, billingStarts: dDate(-130), rpmPatients: 0, contractRef: 'MSA-IN-2026-003', owner: 'Aarti Menon' },
  { hospitalId: 'h-coastal', plan: 'Starter', termMonths: 12, start: dDate(-52), renewal: dDate(313), seats: 25, seatsUsed: 14, status: 'onboarding', autoRenew: true, addOns: ['cc'], discountPct: 0, billingStarts: dDate(9), rpmPatients: 0, contractRef: 'MSA-IN-2026-006', owner: 'Aarti Menon' },
  { hospitalId: 'h-dhaka', plan: 'Professional', termMonths: 24, start: dDate(-71), renewal: dDate(659), seats: 120, seatsUsed: 37, status: 'onboarding', autoRenew: true, addOns: ['cc', 'wa-number'], discountPct: 10, billingStarts: dDate(26), rpmPatients: 0, contractRef: 'MSA-BD-2026-001', owner: 'Farhan Hossain' },
  { hospitalId: 'h-alnoor', plan: 'Professional', termMonths: 12, start: dDate(-29), renewal: dDate(336), seats: 120, seatsUsed: 9, status: 'onboarding', autoRenew: true, addOns: [], discountPct: 0, billingStarts: dDate(47), rpmPatients: 0, contractRef: 'MSA-AE-2026-001', owner: 'Layla Haddad' },
  { hospitalId: 'h-annapurna', plan: 'Starter', termMonths: 12, start: dDate(-345), renewal: dDate(20), seats: 25, seatsUsed: 24, status: 'active', autoRenew: true, addOns: ['rpm'], discountPct: 0, billingStarts: dDate(-330), rpmPatients: 38, contractRef: 'MSA-2025-007', owner: 'Pooja Adhikari' },
  { hospitalId: 'h-terai', plan: 'Starter', termMonths: 12, start: dDate(-395), renewal: dDate(-30), seats: 25, seatsUsed: 21, status: 'suspended', autoRenew: false, addOns: [], discountPct: 0, billingStarts: dDate(-380), rpmPatients: 0, contractRef: 'MSA-2025-006', owner: 'Bishal Thapa' },
]
let SUBS = SUBS0.map((s) => ({ ...s }))
export const subOf = (id: string) => SUBS.find((s) => s.hospitalId === id)!

/** Monthly recurring revenue in the hospital's own currency (plan − discount + add-on retainers). */
export function mrrLocal(s: Subscription) {
  const h = hospitalById(s.hospitalId)!
  const base = priceBook(h.currency).plans[s.plan].monthly
  const extraSeats = Math.max(0, s.seats - plan(s.plan).ent.seats) * overageRate(s.plan, 'seats', h.currency)
  const add = s.addOns.reduce((a, id) => a + fromNpr(id === 'rpm' ? addon('rpm').monthlyNpr * s.rpmPatients : addon(id).monthlyNpr, h.currency), 0)
  if (s.status === 'onboarding' || s.status === 'suspended') return 0
  return Math.round((base + extraSeats) * (1 - s.discountPct / 100) + add)
}
export const mrrNpr = (s: Subscription) => toNpr(mrrLocal(s), hospitalById(s.hospitalId)!.currency)

// ---------------------------------------------------------------- usage (current month)
/** Forecast month-end consumption as a ratio of entitlement. */
const USAGE_RATIO: Record<string, Partial<Record<MetricId, number>>> = {
  'h-meridian': { video: 0.94, sms: 1.21, whatsapp: 1.08, scribe: 1.14, storage: 0.72, cc: 0.88 },
  'h-himal': { video: 0.81, sms: 0.92, whatsapp: 0.77, scribe: 1.32, storage: 0.64, cc: 1.17 },
  'h-narayani': { video: 0.46, sms: 0.58, whatsapp: 0.41, scribe: 0.38, storage: 0.55, cc: 0.52 },
  'h-sunrise': { video: 0.88, sms: 1.04, whatsapp: 1.26, scribe: 0.71, storage: 0.49, cc: 0.93 },
  'h-koshi': { video: 0.69, sms: 0.84, whatsapp: 0.62, scribe: 0.74, storage: 0.31, cc: 0.71 },
  'h-lumbini': { video: 0.52, sms: 1.37, whatsapp: 0.44, scribe: 0.36, storage: 0.28, cc: 0.4 },
  'h-lakeview': { video: 0.18, sms: 0.41, whatsapp: 0.22, scribe: 0.09, storage: 0.12, cc: 0.15 },
  'h-ganga': { video: 1.12, sms: 0.97, whatsapp: 1.18, scribe: 0.96, storage: 0.81, cc: 1.05 },
  'h-deccan': { video: 0.91, sms: 1.09, whatsapp: 0.86, scribe: 0.82, storage: 0.57, cc: 0.79 },
  'h-annapurna': { video: 0.73, sms: 0.66, whatsapp: 0.58, scribe: 1.42, storage: 0.61, cc: 0.0 },
  'h-terai': { video: 0, sms: 0, whatsapp: 0, scribe: 0, storage: 0.66, cc: 0 },
  'h-coastal': { video: 0.03, sms: 0.06, whatsapp: 0.02, scribe: 0.02, storage: 0.04, cc: 0.01 },
  'h-dhaka': { video: 0.01, sms: 0.03, whatsapp: 0.01, scribe: 0, storage: 0.03, cc: 0 },
  'h-alnoor': { video: 0, sms: 0.01, whatsapp: 0, scribe: 0, storage: 0.01, cc: 0 },
}
export type UsageRow = { metric: MetricId; entitled: number; used: number; forecast: number; overageQty: number; overageAmt: number; rate: number }
export function usageFor(hospitalId: string): UsageRow[] {
  const s = subOf(hospitalId); const h = hospitalById(hospitalId)!; const p = plan(s.plan)
  return METRICS.map(({ id }) => {
    if (id === 'seats') {
      const entitled = s.seats
      return { metric: id, entitled, used: s.seatsUsed, forecast: s.seatsUsed, overageQty: Math.max(0, s.seatsUsed - entitled), overageAmt: 0, rate: overageRate(s.plan, id, h.currency) }
    }
    const entitled = p.ent[id] + (id === 'storage' && s.addOns.includes('storage-plus') ? 500 : 0)
    const r = USAGE_RATIO[hospitalId]?.[id] ?? 0.5
    const forecast = Math.round(entitled * r)
    const used = id === 'storage' ? forecast : Math.round(forecast * ELAPSED)
    const rate = overageRate(s.plan, id, h.currency)
    const overageQty = Math.max(0, forecast - entitled)
    const overageAmt = id === 'storage' ? Math.ceil(overageQty / 100) * rate : overageQty * rate
    return { metric: id, entitled, used, forecast, overageQty, overageAmt: Math.round(overageAmt), rate }
  })
}
export const overageLocal = (id: string) => usageFor(id).reduce((a, u) => a + u.overageAmt, 0)

// ---------------------------------------------------------------- network activity
export type Activity = { hospitalId: string; patients: number; newPatients: number; consults: { video: number; inPerson: number; text: number; phone: number; whatsapp: number }; weeklyActive: number; bookingsByCc: number }
export const ACTIVITY: Activity[] = [
  { hospitalId: 'h-meridian', patients: 18420, newPatients: 2140, consults: { video: 3120, inPerson: 14880, text: 2210, phone: 960, whatsapp: 1430 }, weeklyActive: 91, bookingsByCc: 2810 },
  { hospitalId: 'h-himal', patients: 6310, newPatients: 780, consults: { video: 1040, inPerson: 4920, text: 610, phone: 520, whatsapp: 470 }, weeklyActive: 88, bookingsByCc: 1240 },
  { hospitalId: 'h-narayani', patients: 9870, newPatients: 1320, consults: { video: 640, inPerson: 9100, text: 280, phone: 340, whatsapp: 210 }, weeklyActive: 61, bookingsByCc: 930 },
  { hospitalId: 'h-sunrise', patients: 4150, newPatients: 610, consults: { video: 880, inPerson: 2970, text: 920, phone: 260, whatsapp: 1110 }, weeklyActive: 84, bookingsByCc: 760 },
  { hospitalId: 'h-koshi', patients: 5240, newPatients: 690, consults: { video: 520, inPerson: 4380, text: 330, phone: 410, whatsapp: 290 }, weeklyActive: 76, bookingsByCc: 880 },
  { hospitalId: 'h-lumbini', patients: 1890, newPatients: 310, consults: { video: 140, inPerson: 1610, text: 90, phone: 120, whatsapp: 160 }, weeklyActive: 72, bookingsByCc: 0 },
  { hospitalId: 'h-lakeview', patients: 610, newPatients: 140, consults: { video: 30, inPerson: 540, text: 20, phone: 40, whatsapp: 35 }, weeklyActive: 38, bookingsByCc: 0 },
  { hospitalId: 'h-ganga', patients: 8930, newPatients: 1050, consults: { video: 2210, inPerson: 6420, text: 1190, phone: 680, whatsapp: 1340 }, weeklyActive: 89, bookingsByCc: 1960 },
  { hospitalId: 'h-deccan', patients: 4760, newPatients: 820, consults: { video: 1130, inPerson: 3310, text: 790, phone: 350, whatsapp: 820 }, weeklyActive: 83, bookingsByCc: 1020 },
  { hospitalId: 'h-annapurna', patients: 1120, newPatients: 90, consults: { video: 310, inPerson: 780, text: 140, phone: 60, whatsapp: 70 }, weeklyActive: 79, bookingsByCc: 0 },
  { hospitalId: 'h-coastal', patients: 210, newPatients: 210, consults: { video: 12, inPerson: 0, text: 6, phone: 0, whatsapp: 4 }, weeklyActive: 44, bookingsByCc: 0 },
  { hospitalId: 'h-dhaka', patients: 0, newPatients: 0, consults: { video: 0, inPerson: 0, text: 0, phone: 0, whatsapp: 0 }, weeklyActive: 22, bookingsByCc: 0 },
  { hospitalId: 'h-alnoor', patients: 0, newPatients: 0, consults: { video: 0, inPerson: 0, text: 0, phone: 0, whatsapp: 0 }, weeklyActive: 9, bookingsByCc: 0 },
  { hospitalId: 'h-terai', patients: 0, newPatients: 0, consults: { video: 0, inPerson: 0, text: 0, phone: 0, whatsapp: 0 }, weeklyActive: 0, bookingsByCc: 0 },
]
export const CHANNELS = [
  { id: 'inPerson', label: 'In-person (booked online)', color: 'var(--brand)' },
  { id: 'video', label: 'Video', color: '#6d5dfc' },
  { id: 'text', label: 'Text consult', color: '#22b8cf' },
  { id: 'whatsapp', label: 'WhatsApp', color: '#16a34a' },
  { id: 'phone', label: 'Phone (call centre)', color: '#f5a524' },
] as const

// ---------------------------------------------------------------- vendor cost (what SOH pays Arclight)
export type VendorCost = { hospitalId: string; platformFee: number; aiCompute: number; videoInfra: number; messaging: number; storage: number; total: number }
export function vendorCost(hospitalId: string): VendorCost {
  const s = subOf(hospitalId); const u = usageFor(hospitalId); const g = (m: MetricId) => u.find((x) => x.metric === m)!.forecast
  const onb = s.status === 'onboarding'
  const platformFee = onb ? Math.round(plan(s.plan).vendorFeeNpr * 0.25) : s.status === 'suspended' ? Math.round(plan(s.plan).vendorFeeNpr * 0.2) : plan(s.plan).vendorFeeNpr
  const aiCompute = Math.round(g('scribe') * 210)
  const videoInfra = Math.round(g('video') * 0.9)
  const messaging = Math.round(g('sms') * 0.32 + g('whatsapp') * 1.1)
  const storage = Math.round(g('storage') * 6)
  return { hospitalId, platformFee, aiCompute, videoInfra, messaging, storage, total: platformFee + aiCompute + videoInfra + messaging + storage }
}

// ---------------------------------------------------------------- revenue (NPR)
export type RevenueSplit = { subscription: number; usage: number; callCentre: number; setup: number; vendor: number }
export function revenueFor(hospitalId: string): RevenueSplit {
  const s = subOf(hospitalId); const h = hospitalById(hospitalId)!
  const subscriptionLocal = mrrLocal(s) - (s.addOns.includes('cc') && s.status !== 'onboarding' && s.status !== 'suspended' ? fromNpr(addon('cc').monthlyNpr, h.currency) : 0)
  const a = ACTIVITY.find((x) => x.hospitalId === hospitalId)
  const ccNpr = s.addOns.includes('cc') && s.status === 'active' ? addon('cc').monthlyNpr + (a?.bookingsByCc ?? 0) * 40 : 0
  const usageNpr = s.status === 'active' || s.status === 'pilot' ? toNpr(overageLocal(hospitalId), h.currency) : 0
  const setupNpr = s.status === 'onboarding' ? toNpr(priceBook(h.currency).plans[s.plan].setup, h.currency) / 3 : 0
  return { subscription: Math.round(toNpr(subscriptionLocal, h.currency)), usage: Math.round(usageNpr), callCentre: Math.round(ccNpr), setup: Math.round(setupNpr), vendor: vendorCost(hospitalId).total }
}
export function networkRevenue() {
  const rows = NETWORK.map((h) => ({ hospitalId: h.id, ...revenueFor(h.id) }))
  const sum = (k: keyof RevenueSplit) => rows.reduce((a, r) => a + r[k], 0)
  const total = { subscription: sum('subscription'), usage: sum('usage'), callCentre: sum('callCentre'), setup: sum('setup'), vendor: sum('vendor') }
  const trendF = [0.74, 0.79, 0.85, 0.9, 0.95, 1]
  const usageF = [0.62, 0.7, 0.81, 0.86, 0.93, 1]
  const trend = trendF.map((f, i) => ({
    month: monthLabel(i - 5),
    subscription: Math.round(total.subscription * f), usage: Math.round(total.usage * usageF[i]), callCentre: Math.round(total.callCentre * (0.68 + i * 0.064)),
    vendor: Math.round(total.vendor * (0.8 + i * 0.04)),
  }))
  return { rows, total, trend }
}

// ---------------------------------------------------------------- invoices & dunning
export type InvoiceStatus = 'draft' | 'due' | 'paid' | 'partial' | 'overdue' | 'void'
export type DunningStep = 'none' | 'reminder' | 'final-notice' | 'service-restriction'
export type InvoiceLine = { kind: 'subscription' | 'addon' | 'usage' | 'call-centre' | 'setup' | 'discount' | 'credit'; desc: string; qty: number; unit: string; rate: number; amount: number }
export type Invoice = {
  id: string; hospitalId: string; period: string; periodOffset: number; issued: string; due: string; cur: Cur; lines: InvoiceLine[]
  subtotal: number; tax: number; total: number; paid: number; status: InvoiceStatus; dunning: DunningStep
  events: { at: string; text: string; by: string }[]; poRef?: string
}
const CC_PREFIX: Record<Cur, string> = { NPR: 'NP', INR: 'IN', BDT: 'BD', AED: 'AE' }
let invSeq = 40
function buildLines(hospitalId: string, monthOffset: number): InvoiceLine[] {
  const s = subOf(hospitalId); const h = hospitalById(hospitalId)!; const c = h.currency; const pb = priceBook(c)
  const lines: InvoiceLine[] = []
  const per = monthLabel(monthOffset, { month: 'long', year: 'numeric' })
  const base = pb.plans[s.plan].monthly
  lines.push({ kind: 'subscription', desc: `${s.plan} plan — ${per} (${s.seats} seats incl. ${plan(s.plan).ent.seats})`, qty: 1, unit: 'month', rate: base, amount: base })
  const extra = Math.max(0, s.seats - plan(s.plan).ent.seats)
  if (extra) { const r = overageRate(s.plan, 'seats', c); lines.push({ kind: 'subscription', desc: `Additional seats above plan`, qty: extra, unit: 'seat', rate: r, amount: Math.round(extra * r) }) }
  for (const a of s.addOns.filter((x) => x !== 'cc')) {
    const qty = a === 'rpm' ? s.rpmPatients : 1
    const r = Math.round(fromNpr(addon(a).monthlyNpr, c))
    lines.push({ kind: 'addon', desc: a === 'rpm' ? `RPM devices programme — enrolled patients` : addon(a).name, qty, unit: a === 'rpm' ? 'patient' : 'month', rate: r, amount: qty * r })
  }
  const f = monthOffset === 0 ? 1 : 0.9 + ((hospitalId.length + monthOffset * 7) % 5) * 0.03
  for (const u of usageFor(hospitalId)) {
    const q = Math.round(u.overageQty * f)
    if (u.metric === 'seats' || u.metric === 'cc' || q <= 0) continue
    const m = METRICS.find((x) => x.id === u.metric)!
    const amt = u.metric === 'storage' ? Math.ceil(q / 100) * u.rate : Math.round(q * u.rate)
    lines.push({ kind: 'usage', desc: `${m.label} overage (${(u.entitled).toLocaleString('en-IN')} ${m.unit} included)`, qty: u.metric === 'storage' ? Math.ceil(q / 100) : q, unit: u.metric === 'storage' ? '100 GB' : m.unit, rate: u.rate, amount: amt })
  }
  if (s.addOns.includes('cc')) {
    const a = ACTIVITY.find((x) => x.hospitalId === hospitalId)!
    const ret = Math.round(fromNpr(addon('cc').monthlyNpr, c)); const pb2 = Math.round(fromNpr(40, c) * 100) / 100
    lines.push({ kind: 'call-centre', desc: 'Call-centre service retainer (24×7, shared SOH contact centre)', qty: 1, unit: 'month', rate: ret, amount: ret })
    const bk = Math.round(a.bookingsByCc * f)
    lines.push({ kind: 'call-centre', desc: 'Bookings made by SOH agents', qty: bk, unit: 'booking', rate: pb2, amount: Math.round(bk * pb2) })
    const ccu = usageFor(hospitalId).find((x) => x.metric === 'cc')!
    const q = Math.round(ccu.overageQty * f)
    if (q > 0) lines.push({ kind: 'call-centre', desc: `Call-centre minutes above ${ccu.entitled.toLocaleString('en-IN')} included`, qty: q, unit: 'min', rate: ccu.rate, amount: Math.round(q * ccu.rate) })
  }
  if (s.discountPct) {
    const sub = lines.filter((l) => l.kind === 'subscription').reduce((a, l) => a + l.amount, 0)
    lines.push({ kind: 'discount', desc: `Contracted discount ${s.discountPct}% on subscription (${s.contractRef})`, qty: 1, unit: '', rate: -Math.round(sub * s.discountPct / 100), amount: -Math.round(sub * s.discountPct / 100) })
  }
  return lines
}
function finalize(inv: Omit<Invoice, 'subtotal' | 'tax' | 'total'>): Invoice {
  const subtotal = inv.lines.reduce((a, l) => a + l.amount, 0)
  const tax = Math.round(subtotal * TAX[inv.cur].rate * 100) / 100
  return { ...inv, subtotal, tax, total: Math.round((subtotal + tax) * 100) / 100 }
}
const firstOf = (offset: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset); d.setHours(10, 0, 0, 0); return d.toISOString() }
const addDays = (iso: string, n: number) => new Date(new Date(iso).getTime() + n * DAY).toISOString()
function makeInvoice(hospitalId: string, monthOffset: number, status: InvoiceStatus, paidFrac = 1, extra: Partial<Invoice> = {}): Invoice {
  const h = hospitalById(hospitalId)!; const c = h.currency
  const issued = firstOf(monthOffset + 1); const due = addDays(issued, TAX[c].terms)
  const yymm = new Date(firstOf(monthOffset)).toISOString().slice(2, 7).replace('-', '')
  const id = `SOH-${CC_PREFIX[c]}-${yymm}-${String(++invSeq).padStart(4, '0')}`
  const lines = buildLines(hospitalId, monthOffset)
  const draft = finalize({ id, hospitalId, period: monthLabel(monthOffset, { month: 'long', year: 'numeric' }), periodOffset: monthOffset, issued, due, cur: c, lines, paid: 0, status, dunning: 'none', events: [{ at: issued, text: 'Invoice issued and emailed to accounts payable', by: 'Billing run' }], ...extra })
  draft.paid = status === 'paid' ? draft.total : status === 'partial' ? Math.round(draft.total * paidFrac) : 0
  if (status === 'paid') draft.events.push({ at: addDays(issued, Math.min(TAX[c].terms - 2, 6 + (hospitalId.length % 7))), text: `Payment received ${fmtCur(draft.total, c, true)} via ${c === 'INR' ? 'Razorpay NACH' : c === 'NPR' ? 'ConnectIPS' : 'bank transfer'}`, by: 'Bank reconciliation' })
  return draft
}
function seedInvoices(): Invoice[] {
  const list: Invoice[] = []
  const billable = SUBS.filter((s) => s.status === 'active' || s.status === 'pilot' || s.status === 'suspended').map((s) => s.hospitalId)
  for (const off of [-3, -2, -1]) {
    for (const id of billable) {
      const s = subOf(id)
      if (id === 'h-lakeview' && off < -1) continue
      if (id === 'h-lumbini' && off < -2) continue
      let status: InvoiceStatus = 'paid'
      let extra: Partial<Invoice> = {}
      if (off === -1) {
        if (id === 'h-ganga') status = 'due'
        if (id === 'h-himal') status = 'partial'
        if (id === 'h-lakeview') status = 'due'
        if (id === 'h-deccan') status = 'overdue'
      }
      if (s.status === 'suspended' && off >= -2) status = 'overdue'
      const inv = makeInvoice(id, off, status, 0.6, extra)
      if (inv.status === 'due' && daysUntil(inv.due) < 0) { inv.status = 'overdue' }
      if (inv.status === 'partial' && daysUntil(inv.due) < 0) { inv.dunning = 'reminder'; inv.events.push({ at: addDays(inv.due, 3), text: 'Reminder 1 emailed for outstanding balance', by: 'Dunning workflow' }) }
      if (id === 'h-himal' && off === -1) inv.events.push({ at: addDays(inv.issued, 9), text: `Part payment ${fmtCur(inv.paid, 'NPR')} received — remittance note: “balance after renewal discussion”`, by: 'Bank reconciliation' })
      if (inv.status === 'overdue') {
        const late = daysUntil(inv.due)
        inv.dunning = late < -21 ? 'service-restriction' : late < -10 ? 'final-notice' : 'reminder'
        inv.events.push({ at: addDays(inv.due, 3), text: 'Reminder 1 emailed to accounts payable + finance head', by: 'Dunning workflow' })
        if (late < -10) inv.events.push({ at: addDays(inv.due, 10), text: 'Final notice sent — service restriction warned for day 21', by: 'Dunning workflow' })
        if (late < -21) inv.events.push({ at: addDays(inv.due, 21), text: 'Service restricted: new bookings and video disabled; patient records stay readable', by: 'Rohan Shrestha' })
      }
      extra = {}
      list.push(inv)
    }
  }
  // Setup-fee invoices for hospitals still onboarding (milestone billing 40/40/20)
  for (const id of ['h-coastal', 'h-dhaka', 'h-alnoor']) {
    const h = hospitalById(id)!; const s = subOf(id); const setup = priceBook(h.currency).plans[s.plan].setup
    const issued = dIso(id === 'h-alnoor' ? -27 : id === 'h-dhaka' ? -66 : -48)
    const inv = finalize({ id: `SOH-${CC_PREFIX[h.currency]}-SET-${String(++invSeq).padStart(4, '0')}`, hospitalId: id, period: 'Setup milestone 1 (contract signature, 40%)', periodOffset: -9, issued, due: addDays(issued, TAX[h.currency].terms), cur: h.currency, lines: [{ kind: 'setup', desc: `Implementation & onboarding fee — milestone 1 of 3 (40% of ${fmtCur(setup, h.currency)})`, qty: 1, unit: 'milestone', rate: Math.round(setup * 0.4), amount: Math.round(setup * 0.4) }], paid: 0, status: 'paid', dunning: 'none', events: [{ at: issued, text: 'Setup invoice issued on contract signature', by: 'Billing run' }], poRef: id === 'h-dhaka' ? 'PO/DHFC/2026/0412' : undefined })
    inv.paid = id === 'h-alnoor' ? 0 : inv.total
    inv.status = id === 'h-alnoor' ? 'due' : 'paid'
    list.push(inv)
  }
  return list.sort((a, b) => +new Date(b.issued) - +new Date(a.issued))
}
let INVOICES: Invoice[] = seedInvoices()

// ---------------------------------------------------------------- credits & discounts
export type CreditNote = { id: string; hospitalId: string; kind: 'sla-credit' | 'discount' | 'goodwill' | 'waiver'; amount: number; cur: Cur; reason: string; invoiceId?: string; requestedBy: string; requestedAt: string; status: 'pending' | 'approved' | 'rejected' | 'applied'; approver: string; approvalNote?: string }
let CREDITS: CreditNote[] = [
  { id: 'CN-2611-006', hospitalId: 'h-meridian', kind: 'sla-credit', amount: 42000, cur: 'NPR', reason: 'Video service degraded 14 Nov 10:20–11:52 NPT (91 min). Monthly uptime 99.78% < 99.95% Enterprise SLA → 5% service credit on subscription.', requestedBy: 'Bishal Thapa', requestedAt: dIso(-9), status: 'approved', approver: 'Sabina Rai (Finance Director)', approvalNote: 'Per MSA §9.2. Apply to next invoice.' },
  { id: 'CN-2611-007', hospitalId: 'h-himal', kind: 'discount', amount: 58800, cur: 'NPR', reason: '12% renewal discount on Professional plan for 24-month term (renewal in 48 days, auto-renew off). Competing offer from local HIS vendor.', requestedBy: 'Bishal Thapa', requestedAt: dIso(-2), status: 'pending', approver: 'Sabina Rai (Finance Director)' },
  { id: 'CN-2611-008', hospitalId: 'h-ganga', kind: 'goodwill', amount: 18000, cur: 'INR', reason: 'HL7 ADT feed failures 18–22 Nov delayed lab results to patients. Goodwill credit while Arclight fixes the MLLP reconnect bug.', requestedBy: 'Aarti Menon', requestedAt: dIso(-1), status: 'pending', approver: 'Rohan Shrestha (≤ Rs. 50,000 equiv.)' },
  { id: 'CN-2611-009', hospitalId: 'h-terai', kind: 'waiver', amount: 96000, cur: 'NPR', reason: 'Waive late-payment interest and 50% of September usage if overdue balance is cleared by 15 Dec under a 3-instalment plan.', requestedBy: 'Bishal Thapa', requestedAt: dIso(-4), status: 'pending', approver: 'Sabina Rai (Finance Director)' },
  { id: 'CN-2610-004', hospitalId: 'h-sunrise', kind: 'sla-credit', amount: 9800, cur: 'NPR', reason: 'SMS reminder delays (aggregator) on 3 Oct; 2% credit.', requestedBy: 'Pooja Adhikari', requestedAt: dIso(-48), status: 'applied', approver: 'Rohan Shrestha', invoiceId: undefined },
  { id: 'CN-2610-002', hospitalId: 'h-deccan', kind: 'discount', amount: 45000, cur: 'INR', reason: 'Requested 15% discount for adding second campus (Hadapsar) without a signed order.', requestedBy: 'Aarti Menon', requestedAt: dIso(-36), status: 'rejected', approver: 'Sabina Rai (Finance Director)', approvalNote: 'Needs signed campus add-on order first.' },
]

// ---------------------------------------------------------------- at risk, tasks, call centre
export type Risk = { hospitalId: string; severity: 'critical' | 'high' | 'moderate'; signals: { kind: 'adoption' | 'overdue' | 'integration' | 'renewal' | 'onboarding'; text: string }[]; action: string; owner: string }
export const AT_RISK: Risk[] = [
  { hospitalId: 'h-terai', severity: 'critical', signals: [{ kind: 'overdue', text: '2 invoices overdue · Rs. 4.2 L · service restricted' }, { kind: 'renewal', text: 'Contract lapsed 30 days ago' }], action: 'Instalment plan call with MD on Friday', owner: 'Bishal Thapa' },
  { hospitalId: 'h-himal', severity: 'high', signals: [{ kind: 'renewal', text: 'Renews in 48 days · auto-renew OFF' }, { kind: 'overdue', text: 'October invoice part-paid (60%)' }], action: 'Send 24-month renewal proposal (12% discount pending approval)', owner: 'Bishal Thapa' },
  { hospitalId: 'h-lakeview', severity: 'high', signals: [{ kind: 'adoption', text: 'Pilot: 38% weekly active · 11 of 25 seats used' }, { kind: 'renewal', text: 'Pilot converts or ends in 52 days' }], action: 'Hypercare review + radiologist training top-up', owner: 'Pooja Adhikari' },
  { hospitalId: 'h-ganga', severity: 'high', signals: [{ kind: 'integration', text: 'HL7 ADT/ORU feed: 4.2% messages rejected (24 h)' }], action: 'Joint bridge with Arclight integration team 15:30 IST', owner: 'Kiran Tamang' },
  { hospitalId: 'h-narayani', severity: 'moderate', signals: [{ kind: 'adoption', text: '312 of 450 seats used · 61% weekly active' }, { kind: 'adoption', text: 'AI Scribe at 38% of entitlement' }], action: 'Department champions programme for Medicine & Surgery', owner: 'Bikash Rai' },
  { hospitalId: 'h-deccan', severity: 'moderate', signals: [{ kind: 'overdue', text: 'October invoice overdue (NACH mandate bounced)' }], action: 'Re-register e-mandate with HDFC; reminder 1 sent', owner: 'Aarti Menon' },
  { hospitalId: 'h-annapurna', severity: 'moderate', signals: [{ kind: 'renewal', text: 'Renews in 20 days · auto-renew on' }, { kind: 'adoption', text: 'AI Scribe at 142% — upsell to Professional?' }], action: 'Upgrade proposal: Professional saves Rs. 41,000/mo vs overage', owner: 'Pooja Adhikari' },
  { hospitalId: 'h-dhaka', severity: 'moderate', signals: [{ kind: 'onboarding', text: 'WhatsApp Business verification rejected (display name)' }, { kind: 'integration', text: 'HIS test messages failing PID-3 mapping' }], action: 'Go-live slip risk: resubmit Meta verification today', owner: 'Farhan Hossain' },
]
export type OpTask = { id: string; at: string; title: string; detail: string; link: string; kind: 'call' | 'review' | 'approve' | 'meeting' | 'billing'; done: boolean; hospitalId?: string }
let TASKS: OpTask[] = [
  { id: 't1', at: '09:30', title: 'Coastal Kidney Care — UAT triage', detail: '3 failed test cases (Razorpay refund, Malayalam SMS, HL7 ORU)', link: '/app/onboarding?project=h-coastal', kind: 'meeting', done: true, hospitalId: 'h-coastal' },
  { id: 't2', at: '11:00', title: 'Endorse Himal Care renewal discount', detail: 'CN-2611-007 · 12% for 24-month term → Finance Director', link: '/app/plans-billing?tab=credits', kind: 'approve', done: false, hospitalId: 'h-himal' },
  { id: 't3', at: '12:30', title: 'Review v3.2 multispeciality rollout preview', detail: '6 hospitals · 2 have conflicting local price overrides', link: '/app/config-templates', kind: 'review', done: false },
  { id: 't4', at: '14:00', title: 'Dhaka Heart — integration stand-up', detail: 'PID-3 MRN mapping fix from Tanvir; WhatsApp resubmission', link: '/app/onboarding?project=h-dhaka', kind: 'call', done: false, hospitalId: 'h-dhaka' },
  { id: 't5', at: '15:30', title: 'Ganga Heart HL7 bridge with Arclight', detail: '4.2% rejected ADT messages since Tuesday', link: '/app/tenants', kind: 'call', done: false, hospitalId: 'h-ganga' },
  { id: 't6', at: '16:30', title: `Preview ${monthLabel(0, { month: 'long' })} invoice run`, detail: '11 hospitals · issue on the 1st', link: '/app/plans-billing?tab=invoices', kind: 'billing', done: false },
  { id: 't7', at: '17:15', title: 'Al Noor — sign off DHA licence verification list', detail: '18 of 23 clinicians verified on Sheryan', link: '/app/onboarding?project=h-alnoor', kind: 'review', done: false, hospitalId: 'h-alnoor' },
]
export const CC_SNAPSHOT = {
  callsToday: 1284, answeredPct: 94.2, asaSec: 18, abandonedPct: 3.1, bookings: 312, whatsappThreads: 466, agentsOnline: 23, agentsTotal: 28, slaPct: 89.4, longestWaitSec: 74,
  byHospital: [
    { hospitalId: 'h-meridian', calls: 402, bookings: 101 }, { hospitalId: 'h-ganga', calls: 236, bookings: 61 }, { hospitalId: 'h-himal', calls: 181, bookings: 44 },
    { hospitalId: 'h-deccan', calls: 152, bookings: 38 }, { hospitalId: 'h-sunrise', calls: 129, bookings: 31 }, { hospitalId: 'h-koshi', calls: 108, bookings: 22 }, { hospitalId: 'h-narayani', calls: 76, bookings: 15 },
  ],
  hourly: [6, 4, 3, 2, 3, 9, 34, 71, 118, 142, 151, 133, 112, 104, 121, 109, 82, 48, 22, 14].map((v, i) => ({ h: `${String(i + 4).padStart(2, '0')}`, calls: v })),
}

// ---------------------------------------------------------------- onboarding
export const STAGES = ['Contract signed', 'Kick-off', 'Configuration', 'Data migration', 'Integrations', 'Training', 'UAT', 'Go-live', 'Hypercare'] as const
export type Stage = (typeof STAGES)[number]
export type Rag = 'green' | 'amber' | 'red'
export type Prospect = { id: string; name: string; short: string; city: string; country: NetworkHospital['country']; plan: PlanId; currency: Cur; beds: number; brand: string; status: 'prospect' }
/** Signed hospitals that do not have a tenant yet (provisioning happens at kick-off). */
export const PROSPECTS: Prospect[] = [
  { id: 'pr-chitwan', name: 'Chitwan Valley Oncology Centre', short: 'Chitwan Oncology', city: 'Bharatpur', country: 'Nepal', plan: 'Professional', currency: 'NPR', beds: 150, brand: '#be185d', status: 'prospect' },
  { id: 'pr-andheri', name: 'Andheri Spine & Orthopaedic Hospital', short: 'Andheri Spine', city: 'Mumbai', country: 'India', plan: 'Professional', currency: 'INR', beds: 110, brand: '#ea580c', status: 'prospect' },
]
export type Person = { name: string; role: string; side: 'SOH' | 'Hospital' }
export const SOH_TEAM: Person[] = [
  { name: 'Rohan Shrestha', role: 'Head of Hospital Onboarding', side: 'SOH' },
  { name: 'Pooja Adhikari', role: 'Implementation Manager (Nepal)', side: 'SOH' },
  { name: 'Aarti Menon', role: 'Implementation Manager (India)', side: 'SOH' },
  { name: 'Farhan Hossain', role: 'Implementation Manager (Bangladesh)', side: 'SOH' },
  { name: 'Layla Haddad', role: 'Implementation Manager (UAE)', side: 'SOH' },
  { name: 'Kiran Tamang', role: 'Integration Engineer', side: 'SOH' },
  { name: 'Sneha Joshi', role: 'Data Migration Analyst', side: 'SOH' },
  { name: 'Bikash Rai', role: 'Training Lead', side: 'SOH' },
  { name: 'Manish Karki', role: 'Contact Centre Ops Lead', side: 'SOH' },
  { name: 'Bishal Thapa', role: 'Customer Success Manager', side: 'SOH' },
]
export type TaskStatus = 'done' | 'in-progress' | 'blocked' | 'not-started'
export type ProjTask = { id: string; ws: string; title: string; owner: string; side: 'SOH' | 'Hospital'; due: string; status: TaskStatus; critical: boolean; blocker?: string; note?: string }
export type Workstream = { id: string; name: string; stage: number; start: number; end: number }
export type Project = {
  hospitalId: string; stage: number; kickoff: string; targetGoLive: string; originalGoLive: string; pm: string; sponsor: Person; itLead: Person; opsLead: Person
  health: Rag; summary: string; tasks: ProjTask[]; workstreams: Workstream[]; risks: RiskItem[]; docs: Doc[]; training: TrainingSession[]; uat: UatCase[]; tickets: HyperTicket[]; migrations: MigrationRun[]; liveAt?: string
}
export type RiskItem = { id: string; type: 'risk' | 'issue'; title: string; impact: 'high' | 'moderate' | 'low'; likelihood?: 'high' | 'moderate' | 'low'; owner: string; mitigation: string; status: 'open' | 'mitigating' | 'closed'; raised: string }
export type Doc = { id: string; name: string; kind: 'Contract' | 'DPA' | 'BAA' | 'Interface spec' | 'Runbook' | 'Sign-off' | 'SOW' | 'Training'; version: string; status: 'signed' | 'draft' | 'in-review' | 'approved'; updated: string; by: string; size: string; pages: number }
export type TrainingSession = { id: string; role: string; title: string; date: string; trainer: string; mode: 'On-site' | 'Remote'; invited: number; attended: number; status: 'completed' | 'scheduled' | 'cancelled'; score?: number }
export type UatCase = { id: string; area: string; title: string; tester: string; status: 'pass' | 'fail' | 'blocked' | 'not-run'; defect?: string; severity?: 'critical' | 'high' | 'moderate' | 'low' }
export type HyperTicket = { id: string; title: string; priority: 'P1' | 'P2' | 'P3' | 'P4'; status: 'open' | 'in-progress' | 'resolved'; opened: string; by: string; area: string; slaH: number }
export type MigrationRun = { id: string; dataset: 'patients' | 'providers' | 'price list'; file: string; rows: number; ok: number; warnings: number; errors: number; at: string; mode: 'dry-run' | 'import'; by: string; status: 'completed' | 'failed' | 'rolled-back' }

// Workstream template: [id, name, stage index (when it completes), start day, end day] relative to kick-off.
const WS: [string, string, number, number, number][] = [
  ['legal', 'Legal & commercial', 0, -14, 0],
  ['tenant', 'Tenant, domain & SSO', 1, 0, 10],
  ['org', 'Branding, locations & departments', 2, 3, 18],
  ['catalog', 'Services & price list', 2, 7, 24],
  ['people', 'Provider roster & schedules', 2, 8, 28],
  ['payments', 'Payments', 4, 10, 40],
  ['messaging', 'SMS & WhatsApp', 4, 6, 38],
  ['integration', 'HIS / LIS integration', 4, 12, 46],
  ['migration', 'Patient data migration', 3, 18, 44],
  ['cc', 'Call-centre setup', 5, 20, 50],
  ['training', 'Training', 5, 36, 54],
  ['uat', 'UAT', 6, 44, 58],
  ['golive', 'Go-live & hypercare', 8, 58, 90],
]
// [ws, title, side, critical, due day, owner key]
type TT = [string, string, 'SOH' | 'Hospital', boolean, number, 'pm' | 'sponsor' | 'it' | 'ops' | 'int' | 'data' | 'train' | 'cc' | 'csm' | 'fin']
const TASK_TEMPLATE: TT[] = [
  ['legal', 'Master subscription agreement countersigned', 'Hospital', true, -10, 'sponsor'],
  ['legal', 'Data processing agreement (DPA) signed', 'Hospital', true, -8, 'sponsor'],
  ['legal', 'Order form: plan, seats, add-ons & payment terms', 'SOH', true, -6, 'pm'],
  ['legal', 'Setup fee milestone 1 invoice paid', 'Hospital', false, 0, 'fin'],
  ['tenant', 'Tenant provisioned in correct region with KMS key', 'SOH', true, 1, 'int'],
  ['tenant', 'Subdomain live & custom domain DNS (CNAME + CAA) verified', 'Hospital', true, 5, 'it'],
  ['tenant', 'SSO configured (Entra ID / Google Workspace) and tested', 'Hospital', false, 9, 'it'],
  ['tenant', 'Tenant admins invited with MFA enforced', 'SOH', true, 3, 'pm'],
  ['org', 'Branding: logo, colours, patient app name, email footer', 'Hospital', false, 8, 'ops'],
  ['org', 'Locations, wards and departments created', 'SOH', true, 12, 'pm'],
  ['org', 'Clinic rooms & resources (video rooms, procedure rooms)', 'Hospital', false, 16, 'ops'],
  ['catalog', 'Services & price list imported from hospital tariff', 'SOH', true, 18, 'data'],
  ['catalog', 'Tax treatment and package prices reviewed by finance', 'Hospital', false, 21, 'fin'],
  ['catalog', 'Appointment types & durations confirmed per department', 'Hospital', false, 22, 'ops'],
  ['people', 'Provider roster imported (names, specialties, departments)', 'SOH', true, 14, 'data'],
  ['people', 'Medical council registration numbers verified', 'SOH', true, 22, 'pm'],
  ['people', 'Provider schedules & leave calendars loaded', 'Hospital', true, 26, 'ops'],
  ['people', 'Role & permission sets assigned to all staff', 'Hospital', false, 27, 'it'],
  ['payments', 'Payment gateway merchant onboarding (KYC) submitted', 'Hospital', true, 14, 'fin'],
  ['payments', 'Gateway test mode: payment, refund & webhook verified', 'SOH', true, 28, 'int'],
  ['payments', 'Gateway live keys issued & settlement account confirmed', 'Hospital', true, 38, 'fin'],
  ['messaging', 'SMS sender ID registered with telecom regulator', 'SOH', true, 20, 'pm'],
  ['messaging', 'WhatsApp Business account verified & display name approved', 'Hospital', false, 26, 'ops'],
  ['messaging', 'Notification templates approved (EN + local language)', 'SOH', false, 34, 'pm'],
  ['integration', 'HL7 interface specification signed off', 'Hospital', true, 18, 'it'],
  ['integration', 'VPN / MLLP connectivity to HIS established', 'Hospital', true, 26, 'it'],
  ['integration', 'ADT (A04/A08) test messages pass', 'SOH', true, 36, 'int'],
  ['integration', 'Lab results (ORU^R01) test messages pass', 'SOH', true, 42, 'int'],
  ['integration', 'Error queue & alerting wired to SOH NOC', 'SOH', false, 45, 'int'],
  ['migration', 'Patient extract received (CSV, UTF-8)', 'Hospital', true, 24, 'it'],
  ['migration', 'Dry run 1 with error report shared', 'SOH', true, 30, 'data'],
  ['migration', 'Duplicate MRN merge decisions by medical records', 'Hospital', false, 36, 'ops'],
  ['migration', 'Reconciliation counts signed off by hospital', 'Hospital', true, 42, 'ops'],
  ['cc', 'DID number porting or new DID provisioned', 'SOH', true, 30, 'cc'],
  ['cc', 'IVR script recorded (EN + local language)', 'SOH', false, 38, 'cc'],
  ['cc', 'Hospital knowledge base for agents (doctors, fees, directions)', 'Hospital', true, 44, 'ops'],
  ['cc', 'Agents shadow-booked 20 test appointments', 'SOH', false, 48, 'cc'],
  ['training', 'Train-the-trainer: hospital super users', 'SOH', true, 40, 'train'],
  ['training', 'Doctors: consults, AI Scribe review, e-prescribing', 'SOH', true, 46, 'train'],
  ['training', 'Front desk & nurses: check-in, vitals, payments', 'SOH', true, 48, 'train'],
  ['training', 'Finance & admin: refunds, reports, settlements', 'SOH', false, 50, 'train'],
  ['uat', 'UAT test plan signed (17 scenarios, 68 steps)', 'Hospital', false, 44, 'sponsor'],
  ['uat', 'All critical & high UAT defects closed', 'SOH', true, 56, 'pm'],
  ['uat', 'Go-live readiness sign-off by hospital', 'Hospital', true, 58, 'sponsor'],
  ['golive', 'Cut-over plan & rollback plan approved', 'SOH', true, 57, 'pm'],
  ['golive', 'Go-live: online booking switched on, patients notified', 'SOH', true, 60, 'pm'],
  ['golive', 'Hypercare: daily stand-ups for 30 days', 'SOH', false, 90, 'csm'],
  ['golive', 'Hypercare exit review & handover to Customer Success', 'SOH', false, 92, 'csm'],
]

type PSeed = {
  id: string; stage: number; kickoffDay: number; slipDays: number; pm: string; sponsor: [string, string]; it: [string, string]; ops: [string, string]; fin: string
  council: string; gateway: string; sms: string; his: string; health: Rag; summary: string
  overrides: Record<string, Partial<ProjTask>>; extraRisks: RiskItem[]
}
const SEEDS: PSeed[] = [
  {
    id: 'pr-chitwan', stage: 0, kickoffDay: 6, slipDays: 0, pm: 'Pooja Adhikari', sponsor: ['Dr. Binod Adhikari', 'Executive Director'], it: ['Er. Sushil Neupane', 'IT Officer'], ops: ['Sarala Bhandari', 'Hospital Administrator'], fin: 'Ramesh Pandey',
    council: 'NMC', gateway: 'eSewa / Khalti', sms: 'NTA sender ID “CVOCARE”', his: 'Hamro HIS 4.2', health: 'green', summary: 'Contract countersigned 3 days ago. Kick-off workshop booked on-site in Bharatpur.',
    overrides: { 'legal-3': { status: 'in-progress', note: 'Milestone invoice issued, due in 12 days' } }, extraRisks: [],
  },
  {
    id: 'pr-andheri', stage: 1, kickoffDay: -4, slipDays: 0, pm: 'Aarti Menon', sponsor: ['Dr. Neha Kulkarni', 'Medical Director'], it: ['Sameer Shaikh', 'IT Head'], ops: ['Priyanka Desai', 'Operations Manager'], fin: 'Vivek Joshi',
    council: 'NMC India / Maharashtra Medical Council', gateway: 'Razorpay', sms: 'DLT entity + header “ASOHSP”', his: 'KareXpert', health: 'amber', summary: 'Kick-off done. Custom domain pending: hospital’s DNS is managed by an external agency.',
    overrides: { 'tenant-1': { status: 'blocked', blocker: 'DNS managed by external web agency — change request raised 2 days ago, no response' } }, extraRisks: [],
  },
  {
    id: 'h-alnoor', stage: 2, kickoffDay: -21, slipDays: 7, pm: 'Layla Haddad', sponsor: ['Dr. Omar Siddiqui', 'Medical Director'], it: ['Rahul Menon', 'IT Manager'], ops: ['Fatima Al Mansoori', 'Practice Manager'], fin: 'Imran Qureshi',
    council: 'DHA Sheryan licence', gateway: 'Stripe UAE', sms: 'TDRA sender ID “ALNOORDSC”', his: 'Medtrix EMR', health: 'amber', summary: 'Configuration in progress. DHA licence verification at 18 of 23 clinicians; Arabic consent forms under legal review.',
    overrides: {
      'people-1': { status: 'in-progress', note: '18 of 23 verified on DHA Sheryan; 5 locums pending' },
      'catalog-0': { status: 'in-progress', note: '212 of 240 day-surgery packages mapped' },
      'messaging-0': { status: 'blocked', blocker: 'TDRA requires trade-licence copy attested — with hospital PRO' },
      'payments-0': { status: 'in-progress' },
      'legal-3': { status: 'in-progress', note: 'Setup invoice due — PO awaited' },
    },
    extraRisks: [{ id: 'R-AN-3', type: 'risk', title: 'Arabic consent form translation not legally reviewed', impact: 'high', likelihood: 'moderate', owner: 'Fatima Al Mansoori', mitigation: 'Hospital legal counsel review booked 2 Dec; fall back to EN-only consent at go-live', status: 'mitigating', raised: dDate(-6) }],
  },
  {
    id: 'h-dhaka', stage: 4, kickoffDay: -48, slipDays: 12, pm: 'Farhan Hossain', sponsor: ['Prof. Dr. Nazmul Hossain', 'Chief Cardiologist & Director'], it: ['Tanvir Ahmed', 'IT Lead'], ops: ['Shirin Akter', 'Admin Manager'], fin: 'Mahbub Alam',
    council: 'BMDC', gateway: 'SSLCOMMERZ / bKash', sms: 'BTRC masking “DHFCLINIC”', his: 'eHMS Bangladesh 3.1', health: 'red', summary: 'Integrations stage, go-live slipped 12 days. HIS test messages fail PID-3 mapping; WhatsApp display name rejected by Meta.',
    overrides: {
      'messaging-1': { status: 'blocked', blocker: 'Meta rejected display name “DHF Clinic” — must match trade licence “Dhaka Heart Foundation Clinic”' },
      'integration-2': { status: 'blocked', blocker: 'PID-3 carries national ID instead of MRN for 31% of messages — fix on eHMS side' },
      'integration-3': { status: 'not-started' },
      'integration-1': { status: 'done' },
      'payments-1': { status: 'in-progress', note: 'Refund webhook not firing in SSLCOMMERZ sandbox' },
      'migration-3': { status: 'in-progress', note: 'Dry run 2 reconciliation: 48,112 of 48,640 matched' },
      'cc-0': { status: 'in-progress', note: 'New DID +880 2 5501 7700 provisioned; porting old number not possible (BTCL)' },
    },
    extraRisks: [{ id: 'R-DH-4', type: 'issue', title: 'SMS delivery delays via Bangladesh aggregator', impact: 'moderate', owner: 'Farhan Hossain', mitigation: 'Secondary aggregator (SSL Wireless) configured as failover', status: 'mitigating', raised: dDate(-9) }],
  },
  {
    id: 'h-coastal', stage: 6, kickoffDay: -52, slipDays: 3, pm: 'Aarti Menon', sponsor: ['Dr. Thomas Kurian', 'Medical Director'], it: ['Anjali Pillai', 'IT Manager'], ops: ['Reshma Nair', 'Front Office Head'], fin: 'Joseph Mathew',
    council: 'Travancore-Cochin Medical Council', gateway: 'Razorpay', sms: 'DLT header “CKCARE”', his: 'Insta HMS', health: 'amber', summary: 'UAT 13 of 17 scenarios passed (61 of 68 steps). Razorpay live keys pending KYC; 3 open defects incl. one critical (refund to UPI).',
    overrides: {
      'payments-2': { status: 'blocked', blocker: 'Razorpay KYC: GST certificate address differs from bank account address — re-upload requested' },
      'uat-1': { status: 'in-progress', note: '1 critical, 2 high open' },
      'uat-2': { status: 'not-started' },
      'training-3': { status: 'in-progress', note: 'Session 2 of 2 on 1 Dec' },
      'cc-3': { status: 'done' },
      'messaging-2': { status: 'in-progress', note: 'Malayalam templates: 9 of 14 approved on DLT' },
    },
    extraRisks: [{ id: 'R-CK-3', type: 'issue', title: 'Refund to UPI fails in Razorpay test mode (error BAD_REQUEST_ERROR)', impact: 'high', owner: 'Kiran Tamang', mitigation: 'Using payments API v1 refunds with speed=normal; retest Monday', status: 'open', raised: dDate(-3) }],
  },
  {
    id: 'h-lakeview', stage: 8, kickoffDay: -72, slipDays: 0, pm: 'Pooja Adhikari', sponsor: ['Dr. Prakash Gurung', 'Managing Director'], it: ['Sujan Poudel', 'IT Officer'], ops: ['Anita Sharma', 'Lab Operations Manager'], fin: 'Hari Baral',
    council: 'NMC', gateway: 'eSewa / Khalti', sms: 'NTA sender ID “LKVIEWDX”', his: 'Pathology LIS (Labware Lite)', health: 'amber', summary: 'Live as a pilot for 12 days. Hypercare day 12 of 30. Adoption low among radiologists; 2 P2 tickets open.',
    overrides: { 'golive-2': { status: 'in-progress', note: 'Day 12 of 30' }, 'golive-3': { status: 'not-started' } },
    extraRisks: [{ id: 'R-LV-2', type: 'risk', title: 'Radiologists not using text consults — pilot conversion at risk', impact: 'high', likelihood: 'moderate', owner: 'Bikash Rai', mitigation: '2 × 30-min bedside training sessions + report-sharing workflow demo', status: 'open', raised: dDate(-5) }],
  },
]
const ownerOf = (s: PSeed, k: TT[5]) => ({ pm: s.pm, sponsor: s.sponsor[0], it: s.it[0], ops: s.ops[0], int: 'Kiran Tamang', data: 'Sneha Joshi', train: 'Bikash Rai', cc: 'Manish Karki', csm: 'Bishal Thapa', fin: s.fin }[k])
function specialise(title: string, s: PSeed) {
  return title
    .replace('Medical council registration numbers verified', `${s.council} registration numbers verified`)
    .replace('Payment gateway merchant onboarding (KYC) submitted', `${s.gateway} merchant onboarding (KYC) submitted`)
    .replace('Gateway test mode', `${s.gateway.split(' / ')[0]} test mode`)
    .replace('SMS sender ID registered with telecom regulator', `SMS sender ID registered — ${s.sms}`)
    .replace('VPN / MLLP connectivity to HIS established', `VPN / MLLP connectivity to ${s.his} established`)
    .replace('Data processing agreement (DPA) signed', s.id === 'h-alnoor' ? 'DPA signed incl. DHA ISR data-residency clause' : 'Data processing agreement (DPA) signed')
    .replace('IVR script recorded (EN + local language)', `IVR script recorded (EN + ${s.id === 'h-coastal' ? 'Malayalam' : s.id === 'h-dhaka' ? 'Bangla' : s.id === 'h-alnoor' ? 'Arabic' : s.id === 'pr-andheri' ? 'Marathi/Hindi' : 'Nepali'})`)
}
function buildProject(s: PSeed): Project {
  const kick = s.kickoffDay
  const counters: Record<string, number> = {}
  const tasks: ProjTask[] = TASK_TEMPLATE.map(([ws, title, side, critical, due, ok]) => {
    counters[ws] = (counters[ws] ?? -1) + 1
    const key = `${ws}-${counters[ws]}`
    const w = WS.find((x) => x[0] === ws)!
    const dueDay = kick + due + (due > 0 ? s.slipDays : 0)
    let status: TaskStatus = w[2] < s.stage ? 'done' : w[2] === s.stage ? (dueDay < 0 ? 'done' : dueDay < 10 ? 'in-progress' : 'not-started') : dueDay < -2 ? 'done' : dueDay < 6 ? 'in-progress' : 'not-started'
    if (ws === 'legal' && counters[ws] < 3) status = 'done' // contract signed = MSA, DPA and order form executed
    if (s.stage === 8 && ws !== 'golive') status = 'done'
    if (s.stage === 8 && ws === 'golive' && counters[ws] < 2) status = 'done'
    return { id: `${s.id}-${key}`, ws, title: specialise(title, s), owner: ownerOf(s, ok), side, due: dDate(dueDay), status, critical, ...s.overrides[key] }
  })
  const workstreams = WS.map(([id, name, stage, a, b]) => ({ id, name, stage, start: kick + a, end: kick + b + (b > 0 ? s.slipDays : 0) }))
  const goDay = kick + 60 + s.slipDays
  const risks: RiskItem[] = [
    { id: `R-${s.id.slice(2, 4).toUpperCase()}-1`, type: 'risk', title: `${s.his} vendor availability for interface changes`, impact: 'moderate', likelihood: 'moderate', owner: s.it[0], mitigation: 'Vendor SOW for 3 change requests pre-agreed; weekly joint call', status: s.stage > 4 ? 'closed' : 'open', raised: dDate(kick + 4) },
    { id: `R-${s.id.slice(2, 4).toUpperCase()}-2`, type: 'risk', title: 'Doctor availability for training during OPD hours', impact: 'moderate', likelihood: 'high', owner: 'Bikash Rai', mitigation: 'Split sessions into 45-min slots at 08:00 and 17:30; record for on-demand', status: s.stage > 5 ? 'closed' : 'mitigating', raised: dDate(kick + 9) },
    ...s.extraRisks,
  ]
  const docs: Doc[] = [
    { id: 'd1', name: `Master Subscription Agreement — ${H(s.id).name}`, kind: 'Contract', version: 'v1.0 (executed)', status: 'signed', updated: dDate(kick - 10), by: s.sponsor[0], size: '1.4 MB', pages: 24 },
    { id: 'd2', name: s.id === 'h-alnoor' ? 'Data Processing Agreement + DHA ISR addendum' : 'Data Processing Agreement (GDPR-aligned, local law annex)', kind: 'DPA', version: 'v2.1', status: 'signed', updated: dDate(kick - 8), by: s.sponsor[0], size: '612 KB', pages: 11 },
    { id: 'd3', name: 'Statement of Work & implementation plan', kind: 'SOW', version: 'v1.3', status: 'approved', updated: dDate(kick + 2), by: s.pm, size: '890 KB', pages: 16 },
    { id: 'd4', name: `HL7 v2.5 interface specification — ${s.his}`, kind: 'Interface spec', version: s.stage >= 4 ? 'v1.2' : 'v0.4 draft', status: s.stage >= 4 ? 'approved' : 'draft', updated: dDate(kick + 18), by: 'Kiran Tamang', size: '2.1 MB', pages: 38 },
    { id: 'd5', name: 'Cut-over & rollback runbook', kind: 'Runbook', version: s.stage >= 6 ? 'v1.0' : 'v0.2 draft', status: s.stage >= 6 ? 'in-review' : 'draft', updated: dDate(Math.min(-1, kick + 50)), by: s.pm, size: '340 KB', pages: 9 },
    { id: 'd6', name: 'Role-based training guides (doctors, nurses, front desk, finance)', kind: 'Training', version: 'v3.0', status: 'approved', updated: dDate(-30), by: 'Bikash Rai', size: '8.7 MB', pages: 64 },
  ]
  if (s.stage >= 7) docs.push({ id: 'd7', name: 'Go-live readiness sign-off', kind: 'Sign-off', version: 'v1.0', status: 'signed', updated: dDate(goDay - 1), by: s.sponsor[0], size: '210 KB', pages: 3 })
  if (s.id.startsWith('h-ganga') || s.id === 'pr-andheri') docs.push({ id: 'd8', name: 'Business Associate Agreement (US referral patients)', kind: 'BAA', version: 'v1.0', status: 'signed', updated: dDate(kick - 7), by: s.sponsor[0], size: '280 KB', pages: 7 })
  const tDay = (n: number) => dIso(kick + n + s.slipDays)
  const tState = (n: number): TrainingSession['status'] => (kick + n + s.slipDays < 0 ? 'completed' : 'scheduled')
  const training: TrainingSession[] = [
    { id: 'tr1', role: 'Super users', title: 'Train-the-trainer: full platform walkthrough', date: tDay(38), trainer: 'Bikash Rai', mode: 'On-site', invited: 8, attended: 8, status: tState(38), score: 92 },
    { id: 'tr2', role: 'Doctors', title: 'Video & text consults, AI Scribe review, e-prescribing', date: tDay(44), trainer: 'Bikash Rai', mode: 'On-site', invited: 34, attended: 27, status: tState(44), score: 86 },
    { id: 'tr3', role: 'Doctors', title: 'Catch-up session (recorded)', date: tDay(47), trainer: 'Bikash Rai', mode: 'Remote', invited: 9, attended: 6, status: tState(47), score: 81 },
    { id: 'tr4', role: 'Nurses & front desk', title: 'Check-in, vitals intake, queue, payments & refunds', date: tDay(46), trainer: 'Pooja Adhikari', mode: 'On-site', invited: 41, attended: 38, status: tState(46), score: 89 },
    { id: 'tr5', role: 'Finance & admin', title: 'Settlements, refunds, invoices, reports', date: tDay(49), trainer: 'Bikash Rai', mode: 'Remote', invited: 6, attended: 5, status: tState(49), score: 94 },
    { id: 'tr6', role: 'Call-centre agents (SOH)', title: `${H(s.id).short} knowledge base & booking rules`, date: tDay(50), trainer: 'Manish Karki', mode: 'Remote', invited: 12, attended: 12, status: tState(50), score: 90 },
  ].map((t) => (t.status === 'scheduled' ? { ...t, attended: 0, score: undefined } : t)) as TrainingSession[]
  const uatAreas: [string, string][] = [
    ['Booking', 'Patient books OPD slot online and receives SMS + WhatsApp confirmation'], ['Booking', 'Call-centre agent books on behalf of patient into correct department'], ['Booking', 'Reschedule within 24 h applies cancellation policy'],
    ['Consults', 'Video consult with interpreter joining by link'], ['Consults', 'AI Scribe draft reviewed, modified and signed by doctor'], ['Consults', 'e-Prescription PDF in patient app with council number'],
    ['Payments', `${s.gateway.split(' / ')[0]} payment captured and receipt issued`], ['Payments', 'Refund to original payment method'], ['Payments', 'Daily settlement report matches gateway'],
    ['Integration', 'New registration creates patient in HIS (ADT^A04)'], ['Integration', 'Lab result from LIS appears in patient app (ORU^R01)'], ['Integration', 'Demographic update syncs both ways (ADT^A08)'],
    ['Notifications', 'Reminder SMS in local language 24 h before visit'], ['Notifications', 'No-show follow-up WhatsApp template'], ['Migration', 'Migrated patient logs in with phone OTP and sees history'],
    ['Access', 'Nurse cannot view finance reports'], ['Access', 'SSO login with MFA for doctors'],
  ]
  const uatRun = s.stage >= 6 ? 1 : s.stage === 5 ? 0.2 : 0
  const uat: UatCase[] = uatAreas.map(([area, title], i) => {
    const run = i / uatAreas.length < uatRun
    let status: UatCase['status'] = run ? 'pass' : 'not-run'
    let extra: Partial<UatCase> = {}
    if (s.id === 'h-coastal') {
      if (i === 7) { status = 'fail'; extra = { defect: 'DEF-1182 · Refund to UPI returns BAD_REQUEST_ERROR in Razorpay', severity: 'critical' } }
      if (i === 12) { status = 'fail'; extra = { defect: 'DEF-1179 · Malayalam template rejected on DLT (variable count mismatch)', severity: 'high' } }
      if (i === 10) { status = 'fail'; extra = { defect: 'DEF-1185 · ORU OBX-5 units lost for creatinine (µmol/L)', severity: 'high' } }
      if (i === 16) { status = 'blocked'; extra = { defect: 'Waiting for Entra ID app registration from hospital IT', severity: 'moderate' } }
    }
    return { id: `UAT-${String(i + 1).padStart(3, '0')}`, area, title, tester: i % 3 === 0 ? s.ops[0] : i % 3 === 1 ? s.it[0] : s.pm, status, ...extra }
  })
  const tickets: HyperTicket[] = s.stage === 8 ? [
    { id: 'HC-0412', title: 'Radiology report PDF upload > 20 MB fails on slow uplink', priority: 'P2', status: 'in-progress', opened: dIso(-3), by: 'Sujan Poudel', area: 'Documents', slaH: 8 },
    { id: 'HC-0409', title: 'Home collection slot shows Kathmandu holidays instead of Pokhara', priority: 'P2', status: 'open', opened: dIso(-2), by: 'Anita Sharma', area: 'Scheduling', slaH: 8 },
    { id: 'HC-0401', title: 'eSewa receipt missing PAN number of hospital', priority: 'P3', status: 'resolved', opened: dIso(-9), by: 'Hari Baral', area: 'Payments', slaH: 24 },
    { id: 'HC-0398', title: 'Two patients merged incorrectly during migration (same phone)', priority: 'P1', status: 'resolved', opened: dIso(-11), by: 'Anita Sharma', area: 'Migration', slaH: 2 },
    { id: 'HC-0396', title: 'Login loop on Safari iOS 16 for patient app', priority: 'P3', status: 'resolved', opened: dIso(-12), by: 'Patient feedback', area: 'Patient app', slaH: 24 },
  ] : []
  const migrations: MigrationRun[] = s.stage >= 3 ? [
    { id: 'MIG-3', dataset: 'patients', file: `${s.id.slice(2)}_patients_extract_v3.csv`, rows: 48640, ok: 48112, warnings: 412, errors: 116, at: dIso(Math.max(-30, kick + 40)), mode: 'dry-run', by: 'Sneha Joshi', status: 'completed' },
    { id: 'MIG-2', dataset: 'providers', file: `${s.id.slice(2)}_doctor_roster.csv`, rows: 64, ok: 61, warnings: 3, errors: 0, at: dIso(Math.max(-34, kick + 20)), mode: 'import', by: 'Sneha Joshi', status: 'completed' },
    { id: 'MIG-1', dataset: 'price list', file: `${s.id.slice(2)}_tariff_2026.csv`, rows: 812, ok: 798, warnings: 11, errors: 3, at: dIso(Math.max(-40, kick + 16)), mode: 'import', by: 'Sneha Joshi', status: 'completed' },
  ] : []
  return {
    hospitalId: s.id, stage: s.stage, kickoff: dDate(kick), targetGoLive: dDate(goDay), originalGoLive: dDate(goDay - s.slipDays), pm: s.pm,
    sponsor: { name: s.sponsor[0], role: s.sponsor[1], side: 'Hospital' }, itLead: { name: s.it[0], role: s.it[1], side: 'Hospital' }, opsLead: { name: s.ops[0], role: s.ops[1], side: 'Hospital' },
    health: s.health, summary: s.summary, tasks, workstreams, risks, docs, training, uat, tickets, migrations, liveAt: s.stage >= 7 ? dIso(goDay) : undefined,
  }
}
let PROJECTS: Project[] = SEEDS.map(buildProject)
export const COMPLETED_PROJECTS = [
  { hospitalId: 'h-koshi', goLive: dDate(-96), daysToLive: 74, onTime: true, csat: 4.6 },
  { hospitalId: 'h-lumbini', goLive: dDate(-61), daysToLive: 58, onTime: true, csat: 4.8 },
  { hospitalId: 'h-sunrise', goLive: dDate(-150), daysToLive: 81, onTime: false, csat: 4.4 },
]
export const projectName = (id: string) => H(id).name

export function wsRag(p: Project, wsId: string): Rag {
  const t = p.tasks.filter((x) => x.ws === wsId)
  if (t.some((x) => x.status === 'blocked' && x.critical)) return 'red'
  if (t.some((x) => x.status === 'blocked') || t.some((x) => x.status !== 'done' && daysUntil(x.due) < 0)) return 'amber'
  return 'green'
}
export const openCritical = (p: Project) => p.tasks.filter((t) => t.critical && t.status !== 'done' && p.workstreams.find((w) => w.id === t.ws)!.stage <= 7 && !(t.ws === 'golive' && t.title.startsWith('Go-live:')))

// ---------------------------------------------------------------- config templates
export type TplType = 'multispeciality' | 'childrens' | 'diagnostics' | 'eye-ent' | 'teaching'
export const TPL_TYPES: { id: TplType; name: string; desc: string }[] = [
  { id: 'multispeciality', name: 'Multispeciality hospital', desc: 'General hospitals 100–600 beds: OPD across 18 specialties, day care, RPM for cardiac & diabetes' },
  { id: 'childrens', name: 'Children’s hospital', desc: 'Paediatrics & neonatology, guardian consent, growth charts, vaccination reminders' },
  { id: 'diagnostics', name: 'Diagnostics & day care', desc: 'Lab, imaging and day surgery: home collection, report sharing, pre-op checklists' },
  { id: 'eye-ent', name: 'Eye & ENT centre', desc: 'Ophthalmology & ENT: refraction, procedures, post-op follow-ups' },
  { id: 'teaching', name: 'Teaching hospital', desc: 'Medical college hospitals: residents & supervision, unit-based OPD, research consent' },
]
export const SECTIONS = ['Services & prices', 'Appointment types', 'Note templates', 'Consent forms', 'Notification templates', 'AI feature defaults', 'Roles & permissions', 'RPM programmes'] as const
export type Section = (typeof SECTIONS)[number]
export type TplVersion = { version: string; released: string; author: string; status: 'published' | 'draft' | 'retired'; notes: string; counts: Record<Section, number> }
export type TplChange = { section: Section; kind: 'added' | 'removed' | 'modified'; item: string; before?: string; after?: string }
export type Template = { id: string; type: TplType; name: string; versions: TplVersion[]; sample: Record<Section, { name: string; detail: string; tags?: string[] }[]> }
const counts = (a: number[]) => Object.fromEntries(SECTIONS.map((s, i) => [s, a[i]])) as Record<Section, number>
const MS_SAMPLE: Template['sample'] = {
  'Services & prices': [
    { name: 'OPD consultation — Specialist', detail: 'Rs. 1,200 · 15 min · all specialties', tags: ['NPR', '₹ 800', 'AED 120'] },
    { name: 'Video consultation — Specialist', detail: 'Rs. 1,000 · 15 min', tags: ['Telehealth'] },
    { name: 'Follow-up within 7 days', detail: 'Rs. 0 · auto-applied rule', tags: ['Rule'] },
    { name: 'Echocardiography (2D Echo)', detail: 'Rs. 3,500 · 30 min · Cardiology', tags: ['Diagnostic'] },
    { name: 'Treadmill test (TMT)', detail: 'Rs. 2,800 · 45 min', tags: ['Diagnostic'] },
    { name: 'HbA1c', detail: 'Rs. 850 · home collection eligible', tags: ['Lab'] },
    { name: 'Executive health check — Gold', detail: 'Rs. 14,500 · 38 tests · package', tags: ['Package'] },
  ],
  'Appointment types': [
    { name: 'New OPD visit', detail: '15 min · buffer 5 min · online bookable' }, { name: 'Follow-up', detail: '10 min · 7-day free window' },
    { name: 'Video consult', detail: '15 min · waiting room opens 10 min early' }, { name: 'Procedure slot', detail: '30–90 min · requires consent + pre-op checklist' },
    { name: 'Interpreter-assisted', detail: '+10 min · interpreter auto-invited' },
  ],
  'Note templates': [
    { name: 'SOAP — General OPD', detail: 'Subjective, Objective, Assessment, Plan; ICD-10 coding prompt' }, { name: 'Cardiology follow-up', detail: 'NYHA class, weight trend, BP log, meds titration' },
    { name: 'Diabetes review', detail: 'HbA1c trend, foot exam, retinopathy screen' }, { name: 'Discharge summary', detail: 'Course in hospital, meds on discharge, follow-up' },
  ],
  'Consent forms': [
    { name: 'Telehealth consent', detail: 'EN · NE · HI · v4', tags: ['EN', 'NE', 'HI'] }, { name: 'AI Scribe recording consent', detail: 'EN · NE · HI · v3 — patient may opt out', tags: ['EN', 'NE', 'HI'] },
    { name: 'Data sharing with referral hospital', detail: 'EN · NE · HI · v2', tags: ['EN', 'NE', 'HI'] }, { name: 'Procedure consent — general', detail: 'EN · NE · v5', tags: ['EN', 'NE'] },
  ],
  'Notification templates': [
    { name: 'Booking confirmation', detail: 'SMS + WhatsApp + email · EN/NE/HI' }, { name: 'Reminder T-24h', detail: 'SMS + WhatsApp · includes directions link' },
    { name: 'Video link T-10min', detail: 'SMS + push' }, { name: 'Lab report ready', detail: 'WhatsApp template “report_ready_v3”' }, { name: 'Payment receipt', detail: 'Email PDF + SMS' },
  ],
  'AI feature defaults': [
    { name: 'AI Scribe', detail: 'On · languages EN/NE/HI · doctor must sign before sharing', tags: ['Human review'] },
    { name: 'Pre-visit brief', detail: 'On for RPM patients only' }, { name: 'AI symptom checker (patient app)', detail: 'On · disclaimer v2 · escalates red flags to call centre' },
    { name: 'Auto-coding (ICD-10 suggestions)', detail: 'Suggest only · confidence ≥ 0.80' }, { name: 'Reply drafts for text consults', detail: 'Off by default' },
  ],
  'Roles & permissions': [
    { name: 'Doctor', detail: '42 permissions · own patients + department' }, { name: 'Nurse', detail: '28 permissions · no finance' },
    { name: 'Front desk', detail: '19 permissions · bookings, check-in, payments' }, { name: 'Finance', detail: '14 permissions · refunds need dual approval > Rs. 25,000' },
    { name: 'Hospital admin', detail: 'All tenant settings · cannot view clinical notes' },
  ],
  'RPM programmes': [
    { name: 'Heart failure', detail: 'Weight, BP, HR, SpO₂ daily · alert: +2 kg in 3 days' }, { name: 'Hypertension', detail: 'BP twice daily · alert: > 180/110' },
    { name: 'Type 2 diabetes', detail: 'Glucose fasting & PP · alert: < 70 or > 300 mg/dL' },
  ],
}
export const TEMPLATES: Template[] = [
  {
    id: 'tpl-ms', type: 'multispeciality', name: 'Multispeciality baseline', sample: MS_SAMPLE,
    versions: [
      { version: '3.2', released: dDate(-6), author: 'Pooja Adhikari', status: 'published', notes: 'AI Scribe consent v3 (opt-out wording per NMC advisory), HF RPM thresholds revised, 14 new day-care services, Nepali reminder templates rewritten, Finance dual approval threshold.', counts: counts([486, 22, 31, 18, 46, 9, 12, 5]) },
      { version: '3.1', released: dDate(-74), author: 'Pooja Adhikari', status: 'published', notes: 'Hindi consent forms, executive health packages, video waiting room defaults.', counts: counts([472, 21, 29, 16, 44, 8, 12, 5]) },
      { version: '3.0', released: dDate(-168), author: 'Rohan Shrestha', status: 'published', notes: 'Major restructure: services grouped by department; new permission model.', counts: counts([455, 20, 27, 15, 41, 7, 11, 4]) },
      { version: '2.9', released: dDate(-260), author: 'Rohan Shrestha', status: 'retired', notes: 'Legacy flat service list.', counts: counts([402, 18, 22, 12, 36, 5, 9, 3]) },
      { version: '3.3', released: dDate(4), author: 'Pooja Adhikari', status: 'draft', notes: 'Draft: Phase-2 pharmacy order types, WhatsApp interactive list booking.', counts: counts([491, 23, 31, 18, 49, 9, 13, 5]) },
    ],
  },
  { id: 'tpl-ch', type: 'childrens', name: 'Children’s hospital baseline', sample: { ...MS_SAMPLE, 'RPM programmes': [{ name: 'Paediatric asthma', detail: 'Peak flow & SpO₂ · alert: SpO₂ < 92%' }, { name: 'Neonatal jaundice follow-up', detail: 'Photo-based bilirubin check-ins (AI assist, review required)' }] }, versions: [
    { version: '2.4', released: dDate(-31), author: 'Bikash Rai', status: 'published', notes: 'Guardian consent with dual-signature, vaccination reminder schedule (Nepal NIP 2026).', counts: counts([214, 14, 19, 15, 38, 7, 10, 3]) },
    { version: '2.3', released: dDate(-120), author: 'Bikash Rai', status: 'published', notes: 'Growth chart note templates (WHO 0–5 y).', counts: counts([206, 13, 18, 13, 35, 6, 10, 3]) },
  ] },
  { id: 'tpl-dx', type: 'diagnostics', name: 'Diagnostics & day care baseline', sample: MS_SAMPLE, versions: [
    { version: '1.6', released: dDate(-18), author: 'Sneha Joshi', status: 'published', notes: 'Home collection zones, day-surgery pre-op checklist, Arabic consent stubs for UAE.', counts: counts([640, 11, 12, 14, 33, 6, 8, 1]) },
    { version: '1.5', released: dDate(-95), author: 'Sneha Joshi', status: 'published', notes: 'Report-ready WhatsApp template v3.', counts: counts([618, 10, 11, 12, 31, 6, 8, 1]) },
  ] },
  { id: 'tpl-ee', type: 'eye-ent', name: 'Eye & ENT baseline', sample: MS_SAMPLE, versions: [
    { version: '1.3', released: dDate(-58), author: 'Pooja Adhikari', status: 'published', notes: 'Refraction note template, cataract post-op day 1/7/30 reminders.', counts: counts([168, 12, 14, 11, 29, 5, 8, 0]) },
  ] },
  { id: 'tpl-th', type: 'teaching', name: 'Teaching hospital baseline', sample: MS_SAMPLE, versions: [
    { version: '2.1', released: dDate(-44), author: 'Rohan Shrestha', status: 'published', notes: 'Resident co-signature workflow, unit-based OPD rosters, research consent (IRC).', counts: counts([702, 26, 38, 22, 48, 9, 16, 5]) },
    { version: '2.0', released: dDate(-190), author: 'Rohan Shrestha', status: 'published', notes: 'Initial teaching baseline from Multispeciality 3.0.', counts: counts([688, 24, 35, 19, 44, 8, 15, 5]) },
  ] },
]
export const DIFF_32_31: TplChange[] = [
  { section: 'Services & prices', kind: 'added', item: 'Day-care chemotherapy chair (per session)', after: 'Rs. 4,500 · 4 h' },
  { section: 'Services & prices', kind: 'added', item: 'Holter monitoring 24 h', after: 'Rs. 4,200' },
  { section: 'Services & prices', kind: 'added', item: '+12 more day-care services (endoscopy, minor OT, dialysis session …)', after: 'see import file' },
  { section: 'Services & prices', kind: 'modified', item: 'Echocardiography (2D Echo)', before: 'Rs. 3,200', after: 'Rs. 3,500' },
  { section: 'Services & prices', kind: 'modified', item: 'Video consultation — Specialist', before: 'Rs. 1,200', after: 'Rs. 1,000' },
  { section: 'Services & prices', kind: 'removed', item: 'Holter monitoring (legacy code CARD-HOL-01)', before: 'Rs. 3,900' },
  { section: 'Appointment types', kind: 'added', item: 'Day-care admission', after: '4 h block · bed resource required' },
  { section: 'Note templates', kind: 'added', item: 'Day-care discharge note', after: '6 sections' },
  { section: 'Note templates', kind: 'modified', item: 'Cardiology follow-up', before: 'NYHA class free text', after: 'NYHA class picklist + KCCQ-12 score' },
  { section: 'Consent forms', kind: 'modified', item: 'AI Scribe recording consent', before: 'v2 · opt-in sentence only', after: 'v3 · explicit opt-out, retention 30 days (EN/NE/HI)' },
  { section: 'Consent forms', kind: 'added', item: 'Day-care procedure consent', after: 'EN · NE · HI' },
  { section: 'Notification templates', kind: 'modified', item: 'Reminder T-24h (Nepali)', before: '“तपाईंको भेटघाट भोलि …” (formal, 2 SMS segments)', after: 'Shortened to 1 Unicode segment' },
  { section: 'Notification templates', kind: 'added', item: 'Day-care pre-admission instructions', after: 'WhatsApp + SMS' },
  { section: 'AI feature defaults', kind: 'added', item: 'AI pre-visit brief for day-care', after: 'On · human review required' },
  { section: 'Roles & permissions', kind: 'modified', item: 'Finance — refund approval', before: 'Single approver', after: 'Dual approval above Rs. 25,000' },
  { section: 'RPM programmes', kind: 'modified', item: 'Heart failure — weight alert', before: '+2.5 kg in 5 days', after: '+2 kg in 3 days (ESC 2025)' },
]
export type TplAssignment = { hospitalId: string; templateId: string; version: string; overrides: { section: Section; item: string; local: string; template: string }[]; lastSync: string }
let ASSIGN: TplAssignment[] = [
  { hospitalId: 'h-meridian', templateId: 'tpl-ms', version: '3.1', lastSync: dIso(-70), overrides: [
    { section: 'Services & prices', item: 'Echocardiography (2D Echo)', local: 'Rs. 3,800', template: 'Rs. 3,500 (v3.2)' },
    { section: 'Services & prices', item: 'OPD consultation — Specialist', local: 'Rs. 1,500 (senior consultants)', template: 'Rs. 1,200' },
    { section: 'Note templates', item: 'Cardiology follow-up', local: 'Custom: adds device-clinic section', template: 'Picklist NYHA + KCCQ-12 (v3.2)' },
    { section: 'AI feature defaults', item: 'Reply drafts for text consults', local: 'On', template: 'Off' },
  ] },
  { hospitalId: 'h-himal', templateId: 'tpl-ms', version: '3.1', lastSync: dIso(-68), overrides: [{ section: 'Notification templates', item: 'Reminder T-24h (Nepali)', local: 'Custom Pokhara directions text', template: 'Shortened 1 segment (v3.2)' }] },
  { hospitalId: 'h-koshi', templateId: 'tpl-ms', version: '3.0', lastSync: dIso(-110), overrides: [] },
  { hospitalId: 'h-ganga', templateId: 'tpl-ms', version: '3.1', lastSync: dIso(-60), overrides: [
    { section: 'Services & prices', item: 'Video consultation — Specialist', local: '₹ 900', template: '₹ 625 (v3.2 converted)' },
    { section: 'Roles & permissions', item: 'Finance — refund approval', local: 'Dual approval above ₹ 10,000', template: 'Dual approval above Rs. 25,000' },
  ] },
  { hospitalId: 'h-annapurna', templateId: 'tpl-ms', version: '3.0', lastSync: dIso(-150), overrides: [{ section: 'RPM programmes', item: 'Stroke rehab programme', local: 'Local programme (not in template)', template: '—' }] },
  { hospitalId: 'h-deccan', templateId: 'tpl-ms', version: '3.1', lastSync: dIso(-66), overrides: [] },
  { hospitalId: 'h-coastal', templateId: 'tpl-ms', version: '3.2', lastSync: dIso(-5), overrides: [] },
  { hospitalId: 'h-dhaka', templateId: 'tpl-ms', version: '3.2', lastSync: dIso(-5), overrides: [] },
  { hospitalId: 'h-terai', templateId: 'tpl-ms', version: '2.9', lastSync: dIso(-250), overrides: [] },
  { hospitalId: 'h-sunrise', templateId: 'tpl-ch', version: '2.4', lastSync: dIso(-30), overrides: [{ section: 'Consent forms', item: 'Guardian consent', local: 'Single guardian signature allowed in OPD', template: 'Dual-signature' }] },
  { hospitalId: 'h-lakeview', templateId: 'tpl-dx', version: '1.6', lastSync: dIso(-14), overrides: [] },
  { hospitalId: 'h-alnoor', templateId: 'tpl-dx', version: '1.6', lastSync: dIso(-16), overrides: [] },
  { hospitalId: 'h-lumbini', templateId: 'tpl-ee', version: '1.3', lastSync: dIso(-57), overrides: [] },
  { hospitalId: 'h-narayani', templateId: 'tpl-th', version: '2.1', lastSync: dIso(-40), overrides: [{ section: 'Appointment types', item: 'Unit OPD', local: 'Unit 3 Medicine runs Saturdays', template: 'Sun–Fri' }] },
]
export type RolloutTarget = { hospitalId: string; status: 'queued' | 'running' | 'success' | 'failed' | 'rolled-back' | 'skipped'; step: string; changes: number; conflicts: number; error?: string; keepLocal: boolean }
export type Rollout = { id: string; templateId: string; version: string; from: string; scheduled: string; createdBy: string; status: 'scheduled' | 'running' | 'completed' | 'completed-with-errors' | 'rolled-back'; targets: RolloutTarget[]; window: string }
let ROLLOUTS: Rollout[] = [
  { id: 'RO-0031', templateId: 'tpl-ch', version: '2.4', from: '2.3', scheduled: dIso(-30), createdBy: 'Bikash Rai', status: 'completed', window: 'Sat 23:00 NPT', targets: [{ hospitalId: 'h-sunrise', status: 'success', step: 'Done in 4m 12s', changes: 31, conflicts: 1, keepLocal: true }] },
  { id: 'RO-0029', templateId: 'tpl-dx', version: '1.6', from: '1.5', scheduled: dIso(-17), createdBy: 'Sneha Joshi', status: 'completed-with-errors', window: 'Immediate', targets: [
    { hospitalId: 'h-lakeview', status: 'success', step: 'Done in 2m 40s', changes: 44, conflicts: 0, keepLocal: true },
    { hospitalId: 'h-alnoor', status: 'rolled-back', step: 'Rolled back', changes: 44, conflicts: 0, error: 'AED price book missing for 6 home-collection services; retried after price import — now on 1.6', keepLocal: true },
  ] },
]

// ---------------------------------------------------------------- API
const L = (a = 350, b = 750) => sleep(a + Math.random() * (b - a))
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

export const op = {
  async home() {
    await L()
    const rev = networkRevenue()
    const counts = { live: NETWORK.filter((h) => h.status === 'live').length, pilot: NETWORK.filter((h) => h.status === 'pilot').length, onboarding: NETWORK.filter((h) => h.status === 'onboarding').length, suspended: NETWORK.filter((h) => h.status === 'suspended').length }
    const patients = ACTIVITY.reduce((a, x) => a + x.patients, 0)
    const newPatients = ACTIVITY.reduce((a, x) => a + x.newPatients, 0)
    const channels = CHANNELS.map((c) => ({ ...c, value: ACTIVITY.reduce((a, x) => a + x.consults[c.id], 0) }))
    const mrr = SUBS.reduce((a, s) => a + mrrNpr(s), 0)
    const od = INVOICES.filter((i) => i.status === 'overdue' || (i.status !== 'paid' && daysUntil(i.due) < 0))
    const overdue = { amount: od.reduce((a, i) => a + toNpr(i.total - i.paid, i.cur), 0), hospitals: new Set(od.map((i) => i.hospitalId)).size, oldestDays: od.reduce((a, i) => Math.max(a, -daysUntil(i.due)), 0) }
    return { counts, patients, newPatients, channels, rev, mrr, overdue, risks: AT_RISK, tasks: clone(TASKS), cc: CC_SNAPSHOT, projects: clone(PROJECTS) }
  },
  async toggleTask(id: string) { await L(150, 300); TASKS = TASKS.map((t) => (t.id === id ? { ...t, done: !t.done } : t)); return TASKS.find((t) => t.id === id)! },
  async nudgeRisk(hospitalId: string) { await L(600, 1100); return hospitalId },

  // onboarding
  async projects() { await L(); return clone(PROJECTS) },
  async updateTask(projectId: string, taskId: string, patch: Partial<ProjTask>) {
    await L(250, 500)
    PROJECTS = PROJECTS.map((p) => (p.hospitalId !== projectId ? p : { ...p, tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)) }))
    return clone(PROJECTS.find((p) => p.hospitalId === projectId)!)
  },
  async createProject(f: { name: string; city: string; country: NetworkHospital['country']; plan: PlanId; pm: string; sponsor: string; kickoffDays: number }) {
    await L(700, 1200)
    const cur: Cur = f.country === 'India' ? 'INR' : f.country === 'Bangladesh' ? 'BDT' : f.country === 'UAE' ? 'AED' : 'NPR'
    const id = `pr-${f.name.toLowerCase().replace(/[^a-z]+/g, '-').slice(0, 14)}-${PROSPECTS.length}`
    const short = f.name.split(' ').slice(0, 2).join(' ')
    PROSPECTS.push({ id, name: f.name, short, city: f.city, country: f.country, plan: f.plan, currency: cur, beds: 100, brand: '#0f766e', status: 'prospect' })
    const gw = cur === 'INR' ? 'Razorpay' : cur === 'BDT' ? 'SSLCOMMERZ / bKash' : cur === 'AED' ? 'Stripe UAE' : 'eSewa / Khalti'
    const p = buildProject({ id, stage: 0, kickoffDay: f.kickoffDays, slipDays: 0, pm: f.pm, sponsor: [f.sponsor, 'Executive sponsor'], it: ['To be nominated', 'IT lead'], ops: ['To be nominated', 'Operations lead'], fin: 'To be nominated', council: cur === 'INR' ? 'State Medical Council' : cur === 'BDT' ? 'BMDC' : cur === 'AED' ? 'DHA Sheryan licence' : 'NMC', gateway: gw, sms: 'sender ID to be registered', his: 'existing HIS', health: 'green', summary: 'Contract signed. Kick-off to be scheduled.', overrides: {}, extraRisks: [] })
    PROJECTS = [p, ...PROJECTS]
    return clone(p)
  },
  async moveStage(projectId: string, stage: number) {
    await L(400, 800)
    PROJECTS = PROJECTS.map((p) => (p.hospitalId !== projectId ? p : { ...p, stage }))
    return clone(PROJECTS.find((p) => p.hospitalId === projectId)!)
  },
  async addRisk(projectId: string, r: Omit<RiskItem, 'id' | 'raised'>) {
    await L()
    const item: RiskItem = { ...r, id: `R-${Math.floor(100 + Math.random() * 899)}`, raised: dDate(0) }
    PROJECTS = PROJECTS.map((p) => (p.hospitalId !== projectId ? p : { ...p, risks: [item, ...p.risks] }))
    return item
  },
  async markGoLive(projectId: string) {
    await sleep(2200)
    const p = PROJECTS.find((x) => x.hospitalId === projectId)!
    if (openCritical(p).length) throw new Error(`Readiness gate failed: ${openCritical(p).length} critical items still open`)
    PROJECTS = PROJECTS.map((x) => (x.hospitalId !== projectId ? x : { ...x, stage: 8, liveAt: dIso(0), health: 'green', tasks: x.tasks.map((t) => (t.title.startsWith('Go-live:') ? { ...t, status: 'done' as const } : t.title.startsWith('Hypercare: daily') ? { ...t, status: 'in-progress' as const } : t)) }))
    return clone(PROJECTS.find((x) => x.hospitalId === projectId)!)
  },
  async validateMigration(dataset: MigrationRun['dataset'], rows: number) {
    await sleep(1800 + Math.random() * 800)
    const errors = dataset === 'patients' ? Math.round(rows * 0.0024) + 3 : dataset === 'providers' ? 1 : 4
    const warnings = dataset === 'patients' ? Math.round(rows * 0.0085) : dataset === 'providers' ? 3 : 12
    return { rows, ok: rows - errors - warnings, warnings, errors }
  },
  async recordMigration(projectId: string, run: Omit<MigrationRun, 'id' | 'at' | 'by'>) {
    await L(200, 400)
    const p = PROJECTS.find((x) => x.hospitalId === projectId)!
    const item: MigrationRun = { ...run, id: `MIG-${p.migrations.length + 1}`, at: dIso(0), by: 'Rohan Shrestha' }
    PROJECTS = PROJECTS.map((x) => (x.hospitalId !== projectId ? x : { ...x, migrations: [item, ...x.migrations] }))
    return item
  },
  async updateTicket(projectId: string, id: string, status: HyperTicket['status']) {
    await L(300, 600)
    PROJECTS = PROJECTS.map((x) => (x.hospitalId !== projectId ? x : { ...x, tickets: x.tickets.map((t) => (t.id === id ? { ...t, status } : t)) }))
  },
  async updateUat(projectId: string, id: string, status: UatCase['status']) {
    await L(250, 500)
    PROJECTS = PROJECTS.map((x) => (x.hospitalId !== projectId ? x : { ...x, uat: x.uat.map((t) => (t.id === id ? { ...t, status } : t)) }))
  },

  // config templates
  async templates() { await L(); return { templates: clone(TEMPLATES), assign: clone(ASSIGN), rollouts: clone(ROLLOUTS) } },
  async createRollout(r: Omit<Rollout, 'id' | 'status'>) {
    await L(700, 1200)
    const ro: Rollout = { ...r, id: `RO-00${30 + ROLLOUTS.length}`, status: new Date(r.scheduled).getTime() > Date.now() + 60_000 ? 'scheduled' : 'running' }
    ROLLOUTS = [ro, ...ROLLOUTS]
    return clone(ro)
  },
  /** Advance a running rollout one step: deterministic per-hospital outcome. */
  async tickRollout(id: string) {
    await sleep(900)
    const ro = ROLLOUTS.find((r) => r.id === id)!
    const steps = ['Snapshot current config', 'Apply services & prices', 'Apply templates & consents', 'Apply AI defaults & roles', 'Verify & notify admins']
    const next = ro.targets.find((t) => t.status === 'queued' || t.status === 'running')
    if (next) {
      if (next.status === 'queued') { next.status = 'running'; next.step = steps[0] }
      else {
        const i = steps.indexOf(next.step)
        if (next.hospitalId === 'h-ganga' && i === 1) { next.status = 'failed'; next.step = 'Apply services & prices'; next.error = 'INR price book has no price for 9 new day-care services (CARD-HOL-24, DC-CHEMO-01 …). No changes kept — snapshot restored for this step.' }
        else if (i >= steps.length - 1) { next.status = 'success'; next.step = `Done in ${2 + (next.changes % 3)}m ${10 + (next.changes % 50)}s` }
        else next.step = steps[i + 1]
      }
    }
    if (!ro.targets.some((t) => t.status === 'queued' || t.status === 'running')) {
      ro.status = ro.targets.some((t) => t.status === 'failed') ? 'completed-with-errors' : 'completed'
      for (const t of ro.targets.filter((x) => x.status === 'success')) ASSIGN = ASSIGN.map((a) => (a.hospitalId === t.hospitalId ? { ...a, version: ro.version, lastSync: dIso(0), overrides: t.keepLocal ? a.overrides : [] } : a))
    }
    return clone(ro)
  },
  async retryTarget(id: string, hospitalId: string) {
    await sleep(1600)
    const ro = ROLLOUTS.find((r) => r.id === id)!
    const t = ro.targets.find((x) => x.hospitalId === hospitalId)!
    t.status = 'success'; t.step = 'Done in 3m 02s (after INR price import)'; t.error = undefined
    ASSIGN = ASSIGN.map((a) => (a.hospitalId === hospitalId ? { ...a, version: ro.version, lastSync: dIso(0) } : a))
    ro.status = ro.targets.some((x) => x.status === 'failed') ? 'completed-with-errors' : 'completed'
    return clone(ro)
  },
  async rollback(id: string, hospitalId?: string) {
    await sleep(2000)
    const ro = ROLLOUTS.find((r) => r.id === id)!
    for (const t of ro.targets.filter((x) => (!hospitalId || x.hospitalId === hospitalId) && x.status === 'success')) {
      t.status = 'rolled-back'; t.step = 'Restored snapshot'
      ASSIGN = ASSIGN.map((a) => (a.hospitalId === t.hospitalId ? { ...a, version: ro.from, lastSync: dIso(0) } : a))
    }
    if (!hospitalId || ro.targets.every((t) => t.status === 'rolled-back' || t.status === 'failed')) ro.status = 'rolled-back'
    return clone(ro)
  },

  // billing
  async billing() {
    await L()
    return { subs: clone(SUBS), invoices: clone(INVOICES), credits: clone(CREDITS) }
  },
  async updateSub(hospitalId: string, patch: Partial<Subscription>) {
    await L(400, 800)
    SUBS = SUBS.map((s) => (s.hospitalId === hospitalId ? { ...s, ...patch } : s))
    return clone(subOf(hospitalId))
  },
  previewRun() {
    const billable = SUBS.filter((s) => s.status === 'active' || s.status === 'pilot').map((s) => s.hospitalId)
    return billable.map((id) => { const inv = makeInvoice(id, 0, 'draft'); invSeq--; return inv })
  },
  async issueRun(ids: string[]) {
    await sleep(600)
    const out = ids.map((id) => makeInvoice(id, 0, 'due'))
    INVOICES = [...out, ...INVOICES]
    return clone(out)
  },
  async recordPayment(id: string, amount: number) {
    await L(500, 900)
    INVOICES = INVOICES.map((i) => {
      if (i.id !== id) return i
      const paid = Math.min(i.total, i.paid + amount)
      return { ...i, paid, status: paid >= i.total ? 'paid' : 'partial', dunning: paid >= i.total ? 'none' : i.dunning, events: [...i.events, { at: dIso(0), text: `Payment recorded ${fmtCur(amount, i.cur, true)}`, by: 'Rohan Shrestha' }] }
    })
    return clone(INVOICES.find((i) => i.id === id)!)
  },
  async dunning(id: string, step: DunningStep) {
    await L(600, 1100)
    const txt: Record<DunningStep, string> = { none: '', reminder: 'Reminder emailed to accounts payable + finance head', 'final-notice': 'Final notice sent by email and registered post — restriction in 7 days', 'service-restriction': 'Service restricted: new bookings, video and SMS disabled. Records stay readable; emergency numbers unaffected' }
    INVOICES = INVOICES.map((i) => (i.id === id ? { ...i, dunning: step, status: i.status === 'due' ? 'overdue' : i.status, events: [...i.events, { at: dIso(0), text: txt[step], by: 'Rohan Shrestha' }] } : i))
    return clone(INVOICES.find((i) => i.id === id)!)
  },
  async decideCredit(id: string, decision: 'approved' | 'rejected', note: string) {
    await L(500, 900)
    CREDITS = CREDITS.map((c) => (c.id === id ? { ...c, status: decision, approvalNote: note || undefined } : c))
    return clone(CREDITS.find((c) => c.id === id)!)
  },
  async createCredit(c: Omit<CreditNote, 'id' | 'requestedAt' | 'status' | 'approver' | 'requestedBy'>) {
    await L(500, 900)
    const big = toNpr(c.amount, c.cur) > 50000
    const item: CreditNote = { ...c, id: `CN-2611-0${10 + CREDITS.length}`, requestedAt: dIso(0), requestedBy: 'Rohan Shrestha', status: big ? 'pending' : 'approved', approver: big ? 'Sabina Rai (Finance Director)' : 'Rohan Shrestha (≤ Rs. 50,000 equiv.)', approvalNote: big ? undefined : 'Within delegated authority — auto-approved' }
    CREDITS = [item, ...CREDITS]
    return item
  },
}
