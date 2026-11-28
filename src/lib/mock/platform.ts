// Arclight Health Tech (vendor) platform console + Second Option Health (operator) hospital network.
// Fleet-level data only: aggregates and counts, never patient-identifiable data.
import { sleep } from '../utils'
import { NETWORK } from './network'

const DAY = 86400000
const NOW = Date.now()
export const dAgo = (d: number) => new Date(NOW - d * DAY).toISOString()
export const dAhead = (d: number) => new Date(NOW + d * DAY).toISOString()
export const hAgo = (h: number) => new Date(NOW - h * 3600000).toISOString()
export const mAgo = (m: number) => new Date(NOW - m * 60000).toISOString()
export const mAhead = (m: number) => new Date(NOW + m * 60000).toISOString()
export const daysUntil = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / DAY)

export const USD_NPR = 134.62
const lat = (min = 300, max = 800) => sleep(min + Math.random() * (max - min))
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

// ---------------------------------------------------------------- formatting
export const usd = (n: number, dp = 0) => `$${n.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })}`
export const usdShort = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}k` : `$${Math.round(n)}`)
/** NPR in lakh / crore, the way Nepali finance teams read it. */
export const nprShort = (usdAmount: number) => {
  const n = usdAmount * USD_NPR
  if (n >= 1e7) return `NPR ${(n / 1e7).toFixed(2)} Cr`
  if (n >= 1e5) return `NPR ${(n / 1e5).toFixed(2)} L`
  return `NPR ${Math.round(n).toLocaleString('en-IN')}`
}
export const num = (n: number) => n.toLocaleString('en-US')
export const compact = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}k` : num(n))

// ---------------------------------------------------------------- reference data
export type RegionId = 'ap-south-1' | 'me-central-1'
export const REGIONS: { id: RegionId; name: string; city: string; residency: string; dr: string; azs: number }[] = [
  { id: 'ap-south-1', name: 'Asia Pacific (Mumbai)', city: 'Mumbai', residency: 'India DPDP Act 2023 · Nepal & Bangladesh tenants by contractual residency clause', dr: 'ap-south-2 Hyderabad (warm standby)', azs: 3 },
  { id: 'me-central-1', name: 'Middle East (UAE)', city: 'UAE', residency: 'UAE Federal Law No. 2 of 2019 — health data stays in-country', dr: 'me-central-1 cross-AZ only — data may not leave UAE', azs: 3 },
]

export type ModuleDef = { id: string; name: string; phase: 1 | 2; ai?: boolean; desc: string }
export const MODULES: ModuleDef[] = [
  { id: 'video', name: 'Video consultations', phase: 1, desc: 'WebRTC SFU, waiting room, guest links, recording consent' },
  { id: 'text', name: 'Text consults & secure messaging', phase: 1, desc: 'Async consults with SLA timers and attachments' },
  { id: 'scribe', name: 'AI Scribe & SOAP drafting', phase: 1, ai: true, desc: 'Ambient ASR + SOAP generator, clinician sign-off' },
  { id: 'coding', name: 'AI coding suggestions', phase: 1, ai: true, desc: 'ICD-10 / CPT suggestions with rationale' },
  { id: 'rpm', name: 'Remote patient monitoring', phase: 1, desc: 'BP, SpO₂, weight, glucose device ingestion' },
  { id: 'referrals', name: 'Referrals & care coordination', phase: 1, desc: 'Inbound/outbound referrals, concierge workflow' },
  { id: 'portal', name: 'Patient & family portal', phase: 1, desc: 'Web + mobile, family accounts, records' },
  { id: 'triage', name: 'AI symptom checker', phase: 1, ai: true, desc: 'Patient-facing triage with disclaimers' },
  { id: 'billing', name: 'Billing & payments', phase: 1, desc: 'eSewa, Khalti, Razorpay, bKash, Stripe' },
  { id: 'interop', name: 'FHIR / HL7 interoperability', phase: 1, desc: 'HIS/LIS/RIS bridges, FHIR R4 API' },
  { id: 'nhid', name: 'National Health ID exchange', phase: 1, desc: 'Nepal NHID / India ABDM consent-based exchange' },
  { id: 'whatsapp', name: 'WhatsApp concierge', phase: 1, desc: 'Verified business sender, templates, opt-in' },
  { id: 'pharmacy', name: 'e-Pharmacy ordering', phase: 2, desc: 'e-Rx to partner pharmacies, delivery tracking' },
  { id: 'lab', name: 'Lab ordering & home collection', phase: 2, desc: 'Orders, phlebotomist dispatch, results' },
  { id: 'memberships', name: 'Memberships & care plans', phase: 2, desc: 'Subscription plans, family bundles' },
  { id: 'bodytwin', name: '3D body twin', phase: 2, desc: 'Anatomical visualisation for patient education' },
]

export type Plan = 'Starter' | 'Professional' | 'Enterprise'
export const PLAN_PRICES: Record<Plan, { fee: number; seat: Record<SeatRole, number> }> = {
  Starter: { fee: 6000, seat: { Clinicians: 39, 'Nurses & allied': 18, 'Front desk & admin': 12, 'Care concierge': 15 } },
  Professional: { fee: 18000, seat: { Clinicians: 59, 'Nurses & allied': 24, 'Front desk & admin': 15, 'Care concierge': 19 } },
  Enterprise: { fee: 48000, seat: { Clinicians: 79, 'Nurses & allied': 29, 'Front desk & admin': 18, 'Care concierge': 22 } },
}
export type SeatRole = 'Clinicians' | 'Nurses & allied' | 'Front desk & admin' | 'Care concierge'
export type Seat = { role: SeatRole; purchased: number; used: number }
export type TenantStatus = 'live' | 'pilot' | 'onboarding' | 'suspended'
export type Contact = { name: string; title: string; email: string; phone: string; level: string; approver?: boolean }
export type Usage = { used: number; ent: number }

export type Tenant = {
  id: string; name: string; short: string; city: string; country: string; cc: string; kind: string
  beds: number; campuses: number; status: TenantStatus; plan: Plan; region: RegionId
  db: 'dedicated' | 'shared'; keys: 'byok' | 'kms'; subdomain: string; customDomain?: string
  goLive: string; contractStart: string; renewal: string; termMonths: number; po: string
  seats: Seat[]; modules: string[]; health: number; adoption: number; onboardingPct?: number; pilotEnds?: string
  lastIncident?: { id: string; at: string; title: string }; csm: string; owner: string
  version: string; ring: 'internal' | 'pilot' | 'general'; pinned?: { version: string; until: string; reason: string }
  p95: number; uptime30: number; activePatients: number; consults30d: number
  aiNotes30d: number; aiEnabled: boolean
  storage: Usage; video: Usage; sms: Usage; whatsapp: Usage; scribeHours: Usage
  sso: string; ssoCertExpiry?: string; sslExpiry: string; rpoMin: number; rtoMin: number
  smsSender: string; tz: string; currency: string; did: string; languages: string[]
  contacts: Contact[]; suspendedReason?: string; notes?: string
}
type NetFields = 'id' | 'name' | 'short' | 'city' | 'country' | 'cc' | 'region' | 'plan' | 'status' | 'beds' | 'goLive' | 'tz' | 'currency' | 'did' | 'languages'
type Ext = Omit<Tenant, NetFields> & { plannedGoLive?: string }

const S = (c: [number, number], n: [number, number], a: [number, number], cc: [number, number]): Seat[] => [
  { role: 'Clinicians', purchased: c[0], used: c[1] },
  { role: 'Nurses & allied', purchased: n[0], used: n[1] },
  { role: 'Front desk & admin', purchased: a[0], used: a[1] },
  { role: 'Care concierge', purchased: cc[0], used: cc[1] },
]
const P1 = ['video', 'text', 'scribe', 'coding', 'rpm', 'referrals', 'portal', 'triage', 'billing', 'interop', 'nhid', 'whatsapp']
const STARTER = ['video', 'text', 'scribe', 'portal', 'billing', 'referrals']
const PRO = ['video', 'text', 'scribe', 'coding', 'rpm', 'referrals', 'portal', 'triage', 'billing', 'whatsapp']
const ONB = { p95: 0, uptime30: 100, activePatients: 0, consults30d: 0, aiNotes30d: 0, aiEnabled: false, adoption: 0 }

// Per-hospital platform data, keyed by the shared NETWORK ids. Commercial relationship
// (contract, CSM, account owner) belongs to Second Option Health, the operator.
const EXT: Record<string, Ext> = {
  'h-meridian': {
    kind: 'Multispeciality · 3 campuses', campuses: 3, db: 'dedicated', keys: 'byok', subdomain: 'meridian', customDomain: 'care.meridianhospital.health',
    contractStart: dAgo(430), renewal: dAhead(300), termMonths: 36, po: 'MMH/IT/PO/2025-0418',
    seats: S([140, 128], [240, 221], [70, 63], [20, 18]), modules: [...P1, 'pharmacy', 'lab', 'memberships', 'bodytwin'], health: 92, adoption: 87,
    lastIncident: { id: 'INC-2603', at: dAgo(21), title: 'Sign-in failures (3 min)' }, csm: 'Rohan Shrestha', owner: 'Karan Malhotra',
    version: 'v4.19.0', ring: 'pilot', p95: 212, uptime30: 99.96, activePatients: 46210, consults30d: 18420, aiNotes30d: 9840, aiEnabled: true,
    storage: { used: 3820, ent: 5000 }, video: { used: 412000, ent: 600000 }, sms: { used: 182400, ent: 250000 }, whatsapp: { used: 96400, ent: 150000 }, scribeHours: { used: 1640, ent: 2000 },
    sso: 'Microsoft Entra ID (SAML 2.0)', ssoCertExpiry: dAhead(9), sslExpiry: dAhead(71), rpoMin: 5, rtoMin: 60, smsSender: 'MERIDN',
    contacts: [
      { name: 'Dr. Sarita Koirala', title: 'Chief Executive Officer', email: 'ceo@meridian.health', phone: '+977 1-4412 300', level: 'Executive sponsor' },
      { name: 'Anil Basnet', title: 'Practice Administrator', email: 'anil.b@meridian.health', phone: '+977 98510 22841', level: 'Tenant admin · L1', approver: true },
      { name: 'Suman Shrestha', title: 'Head of IT', email: 'it.head@meridian.health', phone: '+977 98510 77310', level: 'Technical · L2', approver: true },
      { name: 'Dr. Prakash Adhikari', title: 'Chief Medical Information Officer', email: 'cmio@meridian.health', phone: '+977 98010 44120', level: 'Clinical safety · L3' },
    ],
  },
  'h-himal': {
    kind: 'Multispeciality', campuses: 1, db: 'shared', keys: 'kms', subdomain: 'himalcare',
    contractStart: dAgo(320), renewal: dAhead(23), termMonths: 12, po: 'HCH-PO-0931',
    seats: S([48, 44], [90, 83], [24, 22], [6, 6]), modules: PRO, health: 84, adoption: 79,
    lastIncident: { id: 'INC-2611', at: dAgo(9), title: 'Video connect failures (14 min)' }, csm: 'Bishal Thapa', owner: 'Karan Malhotra',
    version: 'v4.18.2', ring: 'general', p95: 236, uptime30: 99.94, activePatients: 12840, consults30d: 4410, aiNotes30d: 2210, aiEnabled: true,
    storage: { used: 610, ent: 1000 }, video: { used: 88400, ent: 150000 }, sms: { used: 41200, ent: 60000 }, whatsapp: { used: 18300, ent: 40000 }, scribeHours: { used: 388, ent: 600 },
    sso: 'Google Workspace (OIDC)', sslExpiry: dAhead(52), rpoMin: 15, rtoMin: 240, smsSender: 'HIMALC',
    contacts: [
      { name: 'Dr. Bikash Gurung', title: 'Medical Director', email: 'md@himalcare.com.np', phone: '+977 61-530 211', level: 'Executive sponsor' },
      { name: 'Rojina Pun', title: 'Operations Manager', email: 'ops@himalcare.com.np', phone: '+977 98560 31188', level: 'Tenant admin · L1', approver: true },
      { name: 'Nabin K.C.', title: 'IT Officer', email: 'it@himalcare.com.np', phone: '+977 98460 10922', level: 'Technical · L2' },
    ],
  },
  'h-narayani': {
    kind: 'Teaching hospital · 2 campuses', campuses: 2, db: 'dedicated', keys: 'byok', subdomain: 'narayanimc', customDomain: 'telecare.narayanimc.edu.np',
    contractStart: dAgo(250), renewal: dAhead(845), termMonths: 36, po: 'NMCTH/2025/IT/112',
    seats: S([180, 171], [300, 262], [80, 71], [12, 9]), modules: P1, health: 71, adoption: 68,
    lastIncident: { id: 'INC-2614', at: mAgo(48), title: 'FHIR lab-results feed errors (ongoing)' }, csm: 'Bishal Thapa', owner: 'Aditi Rao',
    version: 'v4.17.4', ring: 'general', pinned: { version: 'v4.17.4', until: dAhead(18), reason: 'End-of-semester examination freeze requested by the Dean (MBBS final practicals)' },
    p95: 318, uptime30: 99.97, activePatients: 38900, consults30d: 11260, aiNotes30d: 5120, aiEnabled: true,
    storage: { used: 2940, ent: 4000 }, video: { used: 196000, ent: 400000 }, sms: { used: 120500, ent: 200000 }, whatsapp: { used: 22100, ent: 80000 }, scribeHours: { used: 910, ent: 1500 },
    sso: 'Microsoft Entra ID (SAML 2.0)', ssoCertExpiry: dAhead(211), sslExpiry: dAhead(118), rpoMin: 5, rtoMin: 60, smsSender: 'NMCTH',
    contacts: [
      { name: 'Prof. Dr. Rameshwor Yadav', title: 'Hospital Director', email: 'director@narayanimc.edu.np', phone: '+977 51-520 100', level: 'Executive sponsor' },
      { name: 'Sabina Thapa Magar', title: 'Digital Health Coordinator', email: 'digital@narayanimc.edu.np', phone: '+977 98450 66210', level: 'Tenant admin · L1', approver: true },
      { name: 'Er. Dipesh Poudel', title: 'HIS Manager', email: 'his@narayanimc.edu.np', phone: '+977 98550 11872', level: 'Technical · L2', approver: true },
    ],
    notes: 'LIS (HL7 v2.5 ORU) to FHIR bridge depends on the hospital-side MLLP endpoint 10.40.2.18:2575 over site-to-site VPN.',
  },
  'h-sunrise': {
    kind: 'Paediatric', campuses: 1, db: 'shared', keys: 'kms', subdomain: 'sunrisekids', customDomain: 'care.sunrisechildrens.org.np',
    contractStart: dAgo(181), renewal: dAhead(549), termMonths: 24, po: 'SCH/PO/25-77',
    seats: S([36, 34], [64, 58], [18, 15], [8, 8]), modules: [...PRO, 'memberships'], health: 88, adoption: 83, csm: 'Rohan Shrestha', owner: 'Karan Malhotra',
    lastIncident: { id: 'INC-2611', at: dAgo(9), title: 'Video connect failures (14 min)' },
    version: 'v4.19.0', ring: 'pilot', p95: 204, uptime30: 99.95, activePatients: 15620, consults30d: 5180, aiNotes30d: 2460, aiEnabled: true,
    storage: { used: 540, ent: 1000 }, video: { used: 102000, ent: 150000 }, sms: { used: 47800, ent: 60000 }, whatsapp: { used: 31900, ent: 40000 }, scribeHours: { used: 402, ent: 600 },
    sso: 'Google Workspace (OIDC)', sslExpiry: dAhead(39), rpoMin: 15, rtoMin: 240, smsSender: 'SUNRSE',
    contacts: [
      { name: 'Dr. Anjali Rana', title: 'Medical Superintendent', email: 'ms@sunrisechildrens.org.np', phone: '+977 1-5530 441', level: 'Executive sponsor' },
      { name: 'Pratima Joshi', title: 'Patient Services Manager', email: 'services@sunrisechildrens.org.np', phone: '+977 98410 55720', level: 'Tenant admin · L1', approver: true },
    ],
  },
  'h-koshi': {
    kind: 'General & maternity', campuses: 1, db: 'shared', keys: 'kms', subdomain: 'koshivalley', customDomain: 'care.koshivalley.com.np',
    contractStart: dAgo(131), renewal: dAhead(599), termMonths: 24, po: 'KVH/PO/082-83/14',
    seats: S([64, 58], [110, 97], [26, 24], [6, 5]), modules: [...PRO, 'nhid'], health: 83, adoption: 76, csm: 'Bishal Thapa', owner: 'Karan Malhotra',
    lastIncident: { id: 'INC-2611', at: dAgo(9), title: 'Video connect failures (14 min)' },
    version: 'v4.18.2', ring: 'general', p95: 241, uptime30: 99.94, activePatients: 14300, consults30d: 4720, aiNotes30d: 2380, aiEnabled: true,
    storage: { used: 520, ent: 1000 }, video: { used: 91200, ent: 150000 }, sms: { used: 52300, ent: 60000 }, whatsapp: { used: 12800, ent: 40000 }, scribeHours: { used: 377, ent: 600 },
    sso: 'Google Workspace (OIDC)', sslExpiry: dAhead(64), rpoMin: 15, rtoMin: 240, smsSender: 'KOSHIV',
    contacts: [
      { name: 'Dr. Manoj Shah', title: 'Chairman', email: 'chairman@koshivalley.com.np', phone: '+977 21-470 112', level: 'Executive sponsor' },
      { name: 'Sujata Rai', title: 'Hospital Administrator', email: 'admin@koshivalley.com.np', phone: '+977 98420 77318', level: 'Tenant admin · L1', approver: true },
    ],
  },
  'h-lumbini': {
    kind: 'Ophthalmology & ENT', campuses: 1, db: 'shared', keys: 'kms', subdomain: 'lumbinieye',
    contractStart: dAgo(78), renewal: dAhead(287), termMonths: 12, po: 'LEEC/PO/082-83/006',
    seats: S([18, 22], [16, 14], [8, 8], [0, 0]), modules: STARTER, health: 78, adoption: 92, csm: 'Sneha Kulkarni', owner: 'Karan Malhotra',
    version: 'v4.18.2', ring: 'general', p95: 233, uptime30: 99.99, activePatients: 6120, consults30d: 1720, aiNotes30d: 610, aiEnabled: true,
    storage: { used: 166, ent: 500 }, video: { used: 18400, ent: 50000 }, sms: { used: 26100, ent: 100000 }, whatsapp: { used: 0, ent: 0 }, scribeHours: { used: 71, ent: 200 },
    sso: 'Local accounts + TOTP MFA', sslExpiry: dAhead(101), rpoMin: 15, rtoMin: 240, smsSender: 'LUMBEYE',
    contacts: [
      { name: 'Dr. Sudip Pandey', title: 'Director', email: 'director@lumbinieye.org.np', phone: '+977 71-550 180', level: 'Executive sponsor' },
      { name: 'Ritu Gautam', title: 'Administrator', email: 'admin@lumbinieye.org.np', phone: '+977 98570 51146', level: 'Tenant admin · L1', approver: true },
    ],
    notes: 'Four visiting optometrists added for the outreach camp season — clinician seats over entitlement.',
  },
  'h-lakeview': {
    kind: 'Diagnostics & day care', campuses: 1, db: 'shared', keys: 'kms', subdomain: 'lakeviewdx', pilotEnds: dAhead(18),
    contractStart: dAgo(26), renewal: dAhead(18), termMonths: 1, po: 'Pilot — no PO',
    seats: S([12, 11], [10, 8], [6, 6], [0, 0]), modules: STARTER, health: 80, adoption: 64, csm: 'Sneha Kulkarni', owner: 'Karan Malhotra',
    version: 'v4.18.2', ring: 'general', p95: 228, uptime30: 99.99, activePatients: 1180, consults30d: 410, aiNotes30d: 180, aiEnabled: true,
    storage: { used: 41, ent: 500 }, video: { used: 3800, ent: 50000 }, sms: { used: 6100, ent: 100000 }, whatsapp: { used: 0, ent: 0 }, scribeHours: { used: 22, ent: 200 },
    sso: 'Local accounts + TOTP MFA', sslExpiry: dAhead(203), rpoMin: 15, rtoMin: 240, smsSender: 'LKVIEW',
    contacts: [
      { name: 'Dr. Prabin Shrestha', title: 'Medical Director', email: 'md@lakeviewdx.com.np', phone: '+977 61-461 220', level: 'Executive sponsor' },
      { name: 'Asmita Thapa', title: 'Operations Lead', email: 'ops@lakeviewdx.com.np', phone: '+977 98460 31220', level: 'Tenant admin · L1', approver: true },
    ],
    notes: '30-day pilot; conversion to Starter annual depends on report-sharing adoption by referring doctors.',
  },
  'h-ganga': {
    kind: 'Cardiac & vascular', campuses: 1, db: 'dedicated', keys: 'byok', subdomain: 'gangaheart', customDomain: 'connect.gangaheart.in',
    contractStart: dAgo(275), renewal: dAhead(455), termMonths: 24, po: 'GHVI/PROC/2025/0402',
    seats: S([96, 88], [150, 131], [40, 36], [10, 8]), modules: P1, health: 87, adoption: 82, csm: 'Sneha Kulkarni', owner: 'Aditi Rao',
    version: 'v4.18.2', ring: 'general', p95: 219, uptime30: 99.99, activePatients: 27400, consults30d: 8130, aiNotes30d: 4310, aiEnabled: true,
    storage: { used: 1410, ent: 2000 }, video: { used: 158000, ent: 300000 }, sms: { used: 88200, ent: 150000 }, whatsapp: { used: 41400, ent: 80000 }, scribeHours: { used: 702, ent: 1000 },
    sso: 'Microsoft Entra ID (SAML 2.0)', ssoCertExpiry: dAhead(301), sslExpiry: dAhead(144), rpoMin: 5, rtoMin: 60, smsSender: 'GANGAH',
    contacts: [
      { name: 'Dr. Alok Mishra', title: 'Managing Director', email: 'md@gangaheart.in', phone: '+91 542 661 0400', level: 'Executive sponsor' },
      { name: 'Shweta Tiwari', title: 'Head of Digital', email: 'digital@gangaheart.in', phone: '+91 99350 44120', level: 'Tenant admin · L1', approver: true },
      { name: 'Rakesh Yadav', title: 'IT Infrastructure Manager', email: 'it@gangaheart.in', phone: '+91 94150 11290', level: 'Technical · L2', approver: true },
    ],
  },
  'h-deccan': {
    kind: 'Maternity & neonatal', campuses: 1, db: 'shared', keys: 'kms', subdomain: 'deccanwc', customDomain: 'care.deccanwomenchild.in',
    contractStart: dAgo(162), renewal: dAhead(568), termMonths: 24, po: 'DWCH/IT/2026/019',
    seats: S([44, 41], [80, 72], [20, 18], [6, 6]), modules: [...PRO, 'nhid'], health: 85, adoption: 80, csm: 'Sneha Kulkarni', owner: 'Aditi Rao',
    version: 'v4.18.2', ring: 'general', p95: 226, uptime30: 99.99, activePatients: 16200, consults30d: 4860, aiNotes30d: 2680, aiEnabled: true,
    storage: { used: 690, ent: 1000 }, video: { used: 74200, ent: 150000 }, sms: { used: 38800, ent: 60000 }, whatsapp: { used: 21400, ent: 40000 }, scribeHours: { used: 446, ent: 600 },
    sso: 'Google Workspace (OIDC)', sslExpiry: dAhead(6), rpoMin: 15, rtoMin: 240, smsSender: 'DECWNC',
    contacts: [
      { name: 'Dr. Meera Kulkarni', title: 'Founder & Medical Director', email: 'meera@deccanwomenchild.in', phone: '+91 20 6720 1100', level: 'Executive sponsor' },
      { name: 'Ajinkya Patil', title: 'Administrator', email: 'admin@deccanwomenchild.in', phone: '+91 98220 18842', level: 'Tenant admin · L1', approver: true },
    ],
  },
  'h-coastal': {
    kind: 'Nephrology & dialysis', campuses: 1, db: 'shared', keys: 'kms', subdomain: 'coastalkidney', plannedGoLive: dAhead(46),
    contractStart: dAgo(19), renewal: dAhead(711), termMonths: 24, po: 'CKC/2026/PO-311',
    seats: S([20, 3], [24, 0], [8, 2], [0, 0]), modules: [...STARTER, 'rpm'], health: 70, onboardingPct: 34, csm: 'Sneha Kulkarni', owner: 'Aditi Rao',
    version: 'v4.18.2', ring: 'general', ...ONB,
    storage: { used: 6, ent: 500 }, video: { used: 120, ent: 50000 }, sms: { used: 40, ent: 100000 }, whatsapp: { used: 0, ent: 0 }, scribeHours: { used: 0, ent: 200 },
    sso: 'Pending — Microsoft Entra ID', sslExpiry: dAhead(89), rpoMin: 15, rtoMin: 240, smsSender: 'CKCKOC',
    contacts: [
      { name: 'Dr. Thomas Varghese', title: 'Chief Nephrologist', email: 'thomas@coastalkidney.in', phone: '+91 484 271 4400', level: 'Executive sponsor' },
      { name: 'Anju Mathew', title: 'IT Manager', email: 'it@coastalkidney.in', phone: '+91 98470 30207', level: 'Tenant admin · L1', approver: true },
    ],
    notes: 'RPM for home-dialysis patients (BP + weight) — device vendor API integration in UAT.',
  },
  'h-dhaka': {
    kind: 'Cardiac', campuses: 1, db: 'shared', keys: 'kms', subdomain: 'dhakaheart', customDomain: 'care.dhakaheartfoundation.org', plannedGoLive: dAhead(18),
    contractStart: dAgo(41), renewal: dAhead(689), termMonths: 24, po: 'DHFC/PROC/2026/88',
    seats: S([34, 14], [50, 6], [14, 5], [4, 2]), modules: PRO, health: 74, onboardingPct: 62, csm: 'Tanvir Rahman', owner: 'Omar Haddad',
    lastIncident: { id: 'INC-2613', at: hAgo(5), title: 'SMS OTP delays via BD aggregator' },
    version: 'v4.18.2', ring: 'general', ...ONB,
    storage: { used: 38, ent: 1000 }, video: { used: 640, ent: 150000 }, sms: { used: 210, ent: 60000 }, whatsapp: { used: 0, ent: 40000 }, scribeHours: { used: 2, ent: 600 },
    sso: 'Local accounts + TOTP MFA', sslExpiry: dAhead(88), rpoMin: 15, rtoMin: 240, smsSender: 'DHFCLINIC',
    contacts: [
      { name: 'Prof. Dr. Nazmul Hossain', title: 'Chief Cardiologist & Director', email: 'director@dhakaheartfoundation.org', phone: '+880 2-5501 2210', level: 'Executive sponsor' },
      { name: 'Shirin Akter', title: 'Admin Manager', email: 'admin@dhakaheartfoundation.org', phone: '+880 1711-402 118', level: 'Tenant admin · L1', approver: true },
    ],
    notes: 'Data migration: 6 years of OPD records from legacy HIS (CSV + PDF scans), 2nd dry-run scheduled.',
  },
  'h-alnoor': {
    kind: 'Day surgery', campuses: 1, db: 'dedicated', keys: 'byok', subdomain: 'alnoorsurgery', customDomain: 'care.alnoordaysurgery.ae', plannedGoLive: dAhead(9),
    contractStart: dAgo(77), renewal: dAhead(1018), termMonths: 36, po: 'ANDS-PO-2026-0217',
    seats: S([22, 18], [30, 22], [10, 8], [4, 3]), modules: [...PRO, 'pharmacy'], health: 83, onboardingPct: 81, csm: 'Fatima Al-Hashimi', owner: 'Omar Haddad',
    version: 'v4.19.0', ring: 'pilot', ...ONB,
    storage: { used: 212, ent: 1000 }, video: { used: 6200, ent: 150000 }, sms: { used: 1100, ent: 60000 }, whatsapp: { used: 220, ent: 40000 }, scribeHours: { used: 31, ent: 600 },
    sso: 'Microsoft Entra ID (SAML 2.0)', ssoCertExpiry: dAhead(352), sslExpiry: dAhead(352), rpoMin: 5, rtoMin: 60, smsSender: 'ALNOOR',
    contacts: [
      { name: 'Dr. Khalid Al Mansoori', title: 'Medical Director', email: 'md@alnoordaysurgery.ae', phone: '+971 4 388 2200', level: 'Executive sponsor' },
      { name: 'Reem Saeed', title: 'Practice Manager', email: 'reem.s@alnoordaysurgery.ae', phone: '+971 50 441 8820', level: 'Tenant admin · L1', approver: true },
      { name: 'Joseph Mathew', title: 'IT & DHA Compliance Lead', email: 'it@alnoordaysurgery.ae', phone: '+971 55 210 3318', level: 'Technical · L2', approver: true },
    ],
    notes: 'Go-live gated on DHA data-residency attestation (received) and UAT sign-off by the anaesthesia leads.',
  },
  'h-annapurna': {
    kind: 'Neuro rehabilitation', campuses: 1, db: 'shared', keys: 'kms', subdomain: 'annapurnaneuro',
    contractStart: dAgo(353), renewal: dAhead(12), termMonths: 12, po: 'ANR/PO/081-82/051',
    seats: S([14, 13], [22, 20], [6, 6], [2, 2]), modules: [...STARTER, 'rpm'], health: 82, adoption: 85, csm: 'Rohan Shrestha', owner: 'Karan Malhotra',
    version: 'v4.18.2', ring: 'general', p95: 231, uptime30: 99.99, activePatients: 3840, consults30d: 1260, aiNotes30d: 720, aiEnabled: true,
    storage: { used: 140, ent: 500 }, video: { used: 39200, ent: 50000 }, sms: { used: 23100, ent: 100000 }, whatsapp: { used: 0, ent: 0 }, scribeHours: { used: 118, ent: 200 },
    sso: 'Local accounts + TOTP MFA', sslExpiry: dAhead(122), rpoMin: 15, rtoMin: 240, smsSender: 'ANNRHB',
    contacts: [
      { name: 'Dr. Sushma Karki', title: 'Medical Director', email: 'md@annapurnaneuro.com.np', phone: '+977 1-4456 110', level: 'Executive sponsor' },
      { name: 'Prakash Lama', title: 'Administrator', email: 'admin@annapurnaneuro.com.np', phone: '+977 98010 14470', level: 'Tenant admin · L1', approver: true },
    ],
  },
  'h-terai': {
    kind: 'Community hospital', campuses: 1, db: 'shared', keys: 'kms', subdomain: 'teraicommunity',
    contractStart: dAgo(400), renewal: dAhead(330), termMonths: 24, po: 'TCH/PO/081-82/14',
    seats: S([20, 17], [30, 24], [8, 7], [0, 0]), modules: STARTER, health: 38, adoption: 0, csm: 'Bishal Thapa', owner: 'Karan Malhotra',
    version: 'v4.17.4', ring: 'general', pinned: { version: 'v4.17.4', until: dAhead(330), reason: 'Tenant suspended — no upgrades until reactivation' },
    p95: 0, uptime30: 100, activePatients: 5110, consults30d: 0, aiNotes30d: 0, aiEnabled: false,
    storage: { used: 180, ent: 500 }, video: { used: 0, ent: 50000 }, sms: { used: 0, ent: 100000 }, whatsapp: { used: 0, ent: 0 }, scribeHours: { used: 0, ent: 200 },
    sso: 'Local accounts + TOTP MFA', sslExpiry: dAhead(64), rpoMin: 15, rtoMin: 240, smsSender: 'TERAIC',
    suspendedReason: 'Suspended by Second Option Health for non-payment — 2 quarterly invoices overdue 94 days after 3 notices. Patient portal shows a read-only notice; record export remains available to the hospital.',
    contacts: [
      { name: 'Dr. Ram Prasad Tharu', title: 'Chairman', email: 'chairman@teraicommunity.org.np', phone: '+977 81-520 112', level: 'Executive sponsor' },
      { name: 'Kalpana Chaudhary', title: 'Accounts Officer', email: 'accounts@teraicommunity.org.np', phone: '+977 98580 77318', level: 'Billing contact', approver: true },
    ],
  },
}
const CC: Record<string, string> = { Nepal: 'NP', India: 'IN', Bangladesh: 'BD', UAE: 'AE', Oman: 'OM', Qatar: 'QA' }
let TENANTS: Tenant[] = NETWORK.map((h) => {
  const { plannedGoLive, ...e } = EXT[h.id]
  return { ...e, id: h.id, name: h.name, short: h.short, city: h.city, country: h.country, cc: CC[h.country], region: h.region, plan: h.plan, status: h.status, beds: h.beds, goLive: h.goLive ? new Date(h.goLive).toISOString() : plannedGoLive ?? dAhead(30), tz: h.timezone, currency: h.currency, did: h.did, languages: h.languages }
})

/** Second Option Health's own agreement with the vendor — the only commercial view the vendor needs. */
export const SOH_AGREEMENT = { ref: 'ARC-EPA-2024-007', name: 'Enterprise Platform Agreement', start: dAgo(610), renewal: dAhead(486), tenantCap: 20, seatCap: 3000, aiNoteCapMonthly: 45000, sla: '99.95% monthly, service credits 5–25%', support: '24×7 Sev1/Sev2, named TAM' }

/** FX used to show hospital-facing amounts in the hospital's own currency. */
export const FX: Record<string, { rate: number; sym: string; lakh: boolean }> = { NPR: { rate: 134.62, sym: 'NPR', lakh: true }, INR: { rate: 84.1, sym: '₹', lakh: true }, BDT: { rate: 119.5, sym: 'BDT', lakh: true }, AED: { rate: 3.6725, sym: 'AED', lakh: false } }
export const local = (t: Pick<Tenant, 'currency'>, usdAmount: number) => {
  const fx = FX[t.currency] ?? FX.NPR
  const n = usdAmount * fx.rate
  const sp = fx.sym === '₹' ? '' : ' '
  if (fx.lakh && n >= 1e7) return `${fx.sym}${sp}${(n / 1e7).toFixed(2)} Cr`
  if (fx.lakh && n >= 1e5) return `${fx.sym}${sp}${(n / 1e5).toFixed(2)} L`
  return `${fx.sym}${sp}${Math.round(n).toLocaleString(fx.lakh ? 'en-IN' : 'en-US')}`
}
export const seatPrice = (t: Tenant, role: SeatRole) => PLAN_PRICES[t.plan].seat[role]
export const arrOf = (t: Tenant) => PLAN_PRICES[t.plan].fee + t.seats.reduce((s, x) => s + x.purchased * seatPrice(t, x.role) * 12, 0)
export const seatsOf = (t: Tenant) => t.seats.reduce((a, s) => ({ purchased: a.purchased + s.purchased, used: a.used + s.used }), { purchased: 0, used: 0 })
export const overageOf = (t: Tenant) => {
  const seatOver = t.seats.reduce((s, x) => s + Math.max(0, x.used - x.purchased) * seatPrice(t, x.role), 0)
  const storageOver = Math.max(0, t.storage.used - t.storage.ent) * 0.12
  const smsOver = Math.max(0, t.sms.used - t.sms.ent) * 0.0085
  const videoOver = Math.max(0, t.video.used - t.video.ent) * 0.004
  return { seatOver, storageOver, smsOver, videoOver, total: seatOver + storageOver + smsOver + videoOver }
}
export const adminOf = (t: Tenant) => t.contacts.find((c) => c.approver) ?? t.contacts[0]
export const tenantById = (id: string) => TENANTS.find((t) => t.id === id)!
export const tenantName = (id: string) => TENANTS.find((t) => t.id === id)?.short ?? id
export const tenantsSync = () => TENANTS

// ---------------------------------------------------------------- fleet (vendor, technical)
const AI_COST_PER_NOTE = 0.071 // blended ASR GPU + LLM tokens, USD
const TOKENS_PER_NOTE = 9800

export async function fleet() {
  await lat(400, 800)
  const t = TENANTS
  const by = (s: TenantStatus) => t.filter((x) => x.status === s).length
  const seats = t.filter((x) => x.status !== 'suspended').reduce((a, x) => { const s = seatsOf(x); return { purchased: a.purchased + s.purchased, used: a.used + s.used } }, { purchased: 0, used: 0 })
  const notes = t.reduce((s, x) => s + x.aiNotes30d, 0)
  const downtime: Record<number, number> = { 9: 14, 21: 3 }
  const uptimeDaily = Array.from({ length: 30 }, (_, i) => {
    const ago = 29 - i
    const d = new Date(NOW - ago * DAY)
    return { d: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), v: +(100 - ((downtime[ago] ?? 0) / 1440) * 100).toFixed(3) }
  })
  const p95Daily = Array.from({ length: 30 }, (_, i) => ({ d: uptimeDaily[i].d, p95: Math.round(214 + Math.sin(i / 2.7) * 14 + (i === 20 ? 96 : 0) + (i === 8 ? 41 : 0) + (i % 7 === 5 ? 9 : 0)), p50: Math.round(86 + Math.sin(i / 3) * 6) }))
  const aiDaily = Array.from({ length: 30 }, (_, i) => ({ d: uptimeDaily[i].d, notes: Math.round((notes / 30) * (0.72 + 0.4 * ((i % 7) < 5 ? 1 : 0.35)) * (0.9 + i / 300)), cost: 0 }))
  aiDaily.forEach((x) => { x.cost = +(x.notes * AI_COST_PER_NOTE).toFixed(0) })
  const healthBands = [
    { band: 'Healthy (≥ 85)', n: t.filter((x) => x.status !== 'suspended' && x.health >= 85).length, tone: 'ok' as const },
    { band: 'Watch (75–84)', n: t.filter((x) => x.status !== 'suspended' && x.health >= 75 && x.health < 85).length, tone: 'warn' as const },
    { band: 'At risk (< 75)', n: t.filter((x) => x.status !== 'suspended' && x.health < 75).length, tone: 'bad' as const },
    { band: 'Suspended', n: by('suspended'), tone: 'muted' as const },
  ]
  const deploys = [
    { at: hAgo(3), what: 'v4.19.0 → Ring 1 at 22% of pilot traffic', who: 'Release train (auto)', ok: true },
    { at: hAgo(19), what: 'fhir-bridge 2.14.1 hotfix (OBX-5 escaping)', who: 'Meghna Das', ok: true },
    { at: dAgo(2), what: 'Scribe ASR 3.4.1 GPU image (CUDA 12.4)', who: 'Arjun Bhattarai', ok: true },
    { at: dAgo(3), what: 'v4.19.0-rc3 → Ring 0 (internal)', who: 'Release train (auto)', ok: true },
    { at: dAgo(4), what: 'auth-service 7.2.0 rolled back (p99 regression)', who: 'Kiran Adhikari', ok: false },
  ]
  return {
    counts: { live: by('live'), pilot: by('pilot'), onboarding: by('onboarding'), suspended: by('suspended'), total: t.length },
    countries: [...new Set(t.map((x) => x.country))].length,
    agreement: { ...SOH_AGREEMENT, hosted: t.length },
    seats, healthBands, deploys,
    uptime30: 99.961, uptime90: 99.947, downtime30Min: 17, downtime90Min: 69, sloTarget: 99.95,
    p95: 221, p95Target: 400, errorRate: 0.07, deploys30: 46, changeFailRate: 4.3, mttrMin: 23,
    openIncidents: INCIDENTS.filter((i) => i.status !== 'resolved').length,
    ai: { notes, tokens: notes * TOKENS_PER_NOTE + 41_200_000, cost: notes * AI_COST_PER_NOTE + 1840, scribeHours: t.reduce((s, x) => s + x.scribeHours.used, 0), acceptance: 0.86, gpuHours: Math.round(t.reduce((s, x) => s + x.scribeHours.used, 0) * 0.21) },
    infraCost: 38420,
    uptimeDaily, p95Daily, aiDaily,
    regions: REGIONS.map((r) => {
      const rt = t.filter((x) => x.region === r.id)
      return { ...r, tenants: rt.length, dedicated: rt.filter((x) => x.db === 'dedicated').length, patients: rt.reduce((s, x) => s + x.activePatients, 0), p95: r.id === 'ap-south-1' ? 224 : 196, status: r.id === 'ap-south-1' ? 'degraded' as const : 'operational' as const }
    }),
  }
}
export type Fleet = Awaited<ReturnType<typeof fleet>>

export type FleetAlert = { id: string; kind: 'integration' | 'cert' | 'secret' | 'capacity' | 'contract' | 'compliance' | 'incident'; severity: 'critical' | 'warning' | 'info'; tenantId?: string; title: string; detail: string; due?: string; action: string }
let ALERTS: FleetAlert[] = [
  { id: 'al1', kind: 'integration', severity: 'critical', tenantId: 'h-narayani', title: 'LIS → FHIR lab-results feed failing', detail: '412 HL7 ORU^R01 messages queued, 18.4% returning 502 from the hospital MLLP listener since 09:12. Results reaching clinicians late.', action: 'Open INC-2614' },
  { id: 'al2', kind: 'cert', severity: 'critical', tenantId: 'h-deccan', title: 'Custom-domain TLS certificate expires in 6 days', detail: 'ACM auto-renew failed: CAA record on deccanwomenchild.in does not authorise amazon.com. Without it, staff and patients fall back to deccanwc.secondoption.health.', due: dAhead(6), action: 'Send DNS fix to hospital IT' },
  { id: 'al3', kind: 'secret', severity: 'critical', title: 'ABDM gateway client secret expires in 4 days', detail: 'Used by Ganga Heart, Deccan W&C and Coastal Kidney for ABHA consent flows. New secret must be generated in the NHA sandbox and production portals.', due: dAhead(4), action: 'Start rotation runbook' },
  { id: 'al4', kind: 'cert', severity: 'warning', tenantId: 'h-meridian', title: 'Hospital SAML signing certificate expires in 9 days', detail: 'Microsoft Entra ID IdP certificate (thumbprint 7A:C2…E1:90) rotates on the hospital side. 430 staff lose SSO sign-in if metadata is not refreshed; email-OTP fallback is armed.', due: dAhead(9), action: 'Notify hospital IT via SOH' },
  { id: 'al5', kind: 'capacity', severity: 'warning', title: 'ASR GPU pool forecast 88% after next go-lives', detail: 'Dhaka Heart (18 d) and Al Noor (9 d) add ~420 scribe hours/month. Reserve 2 more g5.2xlarge on-demand in ap-south-1 and 1 in me-central-1.', action: 'Raise capacity change' },
  { id: 'al6', kind: 'compliance', severity: 'warning', tenantId: 'h-dhaka', title: 'Sub-processor DPA pending before go-live', detail: 'SSL Wireless (Bangladesh SMS) DPA unsigned. Go-live for Dhaka Heart is blocked by the vendor-risk gate until Legal countersigns.', due: dAhead(14), action: 'Chase Legal' },
  { id: 'al7', kind: 'contract', severity: 'info', title: 'SOH agreement: 14 of 20 contracted tenants hosted', detail: 'SOH pipeline shows 3 more hospitals in contracting. At 18 tenants the agreement requires a capacity review 60 days ahead (EPA §6.2).', action: 'Share capacity plan with SOH' },
]
export async function alerts() { await lat(300, 600); return clone(ALERTS) }
export async function resolveAlert(id: string) { await lat(500, 900); ALERTS = ALERTS.filter((a) => a.id !== id); return id }

// ---------------------------------------------------------------- tenants
export async function tenants() { await lat(400, 750); return clone(TENANTS) }
export async function tenantUsage(id: string) {
  await lat(400, 700)
  const t = tenantById(id)
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setMonth(d.getMonth() - (5 - i))
    const f = t.status === 'onboarding' || t.status === 'pilot' ? (i === 5 ? 1 : i === 4 ? 0.3 : 0.02) : t.status === 'suspended' ? (i < 3 ? 0.9 - i * 0.1 : 0) : 0.78 + i * 0.045
    return {
      m: d.toLocaleDateString('en-GB', { month: 'short' }),
      video: Math.round(t.video.used * f), videoEnt: t.video.ent,
      sms: Math.round(t.sms.used * f), smsEnt: t.sms.ent,
      wa: Math.round(t.whatsapp.used * f),
      scribe: Math.round(t.scribeHours.used * f), scribeEnt: t.scribeHours.ent,
      storage: Math.round(t.storage.used * (0.82 + i * 0.036)),
      seats: Math.round(seatsOf(t).used * Math.min(1, 0.9 + i * 0.02)),
      cpu: Math.round((t.activePatients / 1000) * 0.9 * f + 2), apiK: Math.round((t.consults30d * 34 * f) / 1000),
    }
  })
  return { months }
}

export type Invoice = { id: string; period: string; issued: string; due: string; amount: number; status: 'paid' | 'due' | 'overdue' | 'partial'; po: string; lines: { item: string; qty: string; amount: number }[]; paidOn?: string; method?: string }
/** Second Option Health's invoices to the hospital (amounts held in USD, shown in local currency). */
export async function tenantInvoices(id: string): Promise<Invoice[]> {
  await lat(400, 700)
  const t = tenantById(id)
  if (t.status === 'pilot') return []
  const q = Math.round(arrOf(t) / 4)
  const ov = overageOf(t)
  const started = Math.max(1, Math.min(4, Math.ceil((Date.now() - new Date(t.contractStart).getTime()) / (91 * DAY))))
  const quarters = ['Q3 FY26', 'Q2 FY26', 'Q1 FY26', 'Q4 FY25'].slice(0, started)
  return quarters.map((p, i) => {
    const issued = dAgo(4 + i * 91)
    const status: Invoice['status'] = t.status === 'suspended' ? (i <= 1 ? 'overdue' : 'paid') : i === 0 ? (t.id === 'h-annapurna' ? 'partial' : 'due') : 'paid'
    const overage = i === 0 ? Math.round(ov.total * 3) : 0
    return {
      id: `SOH-INV-${t.cc}-26${String(812 - i * 61 + t.id.length * 7).padStart(4, '0')}`, period: p, issued, due: dAgo(4 + i * 91 - 30), amount: q + overage, status, po: t.po,
      lines: [
        { item: `${t.plan} plan — platform fee`, qty: '1 quarter', amount: Math.round(PLAN_PRICES[t.plan].fee / 4) },
        ...t.seats.filter((s) => s.purchased).map((s) => ({ item: `${s.role} licences`, qty: `${s.purchased} × 3 mo`, amount: s.purchased * 3 * seatPrice(t, s.role) })),
        ...(overage ? [{ item: 'Usage overage (licences, storage, SMS)', qty: 'per usage report', amount: overage }] : []),
      ],
      paidOn: status === 'paid' ? dAgo(i * 91 - 12 + 4) : undefined,
      method: status === 'paid' ? (t.cc === 'NP' ? 'connectIPS / bank transfer (NPR)' : t.cc === 'IN' ? 'NEFT (INR) · TDS 2% withheld' : t.cc === 'BD' ? 'Bank transfer (BDT)' : 'Wire transfer (AED)') : undefined,
    }
  })
}
export async function setModule(tenantId: string, moduleId: string, on: boolean) {
  await lat(600, 1000)
  const t = tenantById(tenantId)
  t.modules = on ? [...new Set([...t.modules, moduleId])] : t.modules.filter((m) => m !== moduleId)
  return { at: new Date().toISOString(), change: `CHG-${Math.floor(30000 + Math.random() * 9999)}` }
}
export async function setTenantStatus(tenantId: string, status: TenantStatus, reason?: string) {
  await lat(900, 1500)
  const t = tenantById(tenantId)
  t.status = status
  t.suspendedReason = status === 'suspended' ? reason : undefined
  return clone(t)
}
export async function verifyDns(domain: string) {
  await sleep(1600)
  return { ok: !/fail|test\.invalid/.test(domain), records: [`_soh-verify.${domain} TXT`, `${domain} CNAME edge.arclight.cloud`] }
}
export async function provisionStep() { await sleep(900 + Math.random() * 900) }
export async function addTenant(t: Pick<Tenant, 'name' | 'city' | 'country' | 'plan' | 'region' | 'subdomain' | 'customDomain' | 'db'> & { seats: Seat[]; modules: string[]; adminName: string; adminEmail: string; sso: string }) {
  await lat(300, 500)
  const cur = ({ Nepal: 'NPR', India: 'INR', Bangladesh: 'BDT', UAE: 'AED' } as Record<string, string>)[t.country] ?? 'NPR'
  const nt: Tenant = {
    id: `h-${t.subdomain}`, name: t.name, short: t.name.split(' ').slice(0, 2).join(' '), city: t.city, country: t.country, cc: CC[t.country] ?? 'NP', kind: 'New hospital',
    beds: 0, campuses: 1, status: 'onboarding', plan: t.plan, region: t.region, db: t.db, keys: t.db === 'dedicated' ? 'byok' : 'kms', subdomain: t.subdomain, customDomain: t.customDomain || undefined,
    goLive: dAhead(60), contractStart: new Date().toISOString(), renewal: dAhead(730), termMonths: 24, po: 'Awaiting PO',
    seats: t.seats, modules: t.modules, health: 70, onboardingPct: 8, csm: 'Rohan Shrestha', owner: 'Karan Malhotra',
    version: 'v4.18.2', ring: 'general', ...ONB,
    storage: { used: 0, ent: t.plan === 'Enterprise' ? 2000 : t.plan === 'Professional' ? 1000 : 500 }, video: { used: 0, ent: 150000 }, sms: { used: 0, ent: 60000 }, whatsapp: { used: 0, ent: 40000 }, scribeHours: { used: 0, ent: 600 },
    sso: t.sso, sslExpiry: dAhead(90), rpoMin: t.db === 'dedicated' ? 5 : 15, rtoMin: t.db === 'dedicated' ? 60 : 240, smsSender: t.subdomain.slice(0, 6).toUpperCase(),
    tz: t.region === 'me-central-1' ? 'Asia/Dubai' : 'Asia/Kathmandu', currency: cur, did: 'Assigned at go-live', languages: ['English'],
    contacts: [{ name: t.adminName, title: 'Hospital administrator', email: t.adminEmail, phone: '—', level: 'Tenant admin · L1', approver: true }],
  }
  TENANTS = [...TENANTS, nt]
  return clone(nt)
}

// ---------------------------------------------------------------- AI governance
export type AiModel = { id: string; name: string; version: string; hosting: string; provider: string; released: string; validation: 'validated' | 'conditional' | 'in-validation'; intended: string; risk: 'Low' | 'Medium' | 'High'; riskNote: string; owner: string; humanReview: string; languages?: string; tenants: number; lastEval: string; card: string[] }
export const AI_MODELS: AiModel[] = [
  { id: 'asr', name: 'Scribe ASR', version: '3.4.1', provider: 'Arclight fine-tune of open-weights Whisper large-v3', hosting: 'Self-hosted GPU pool · ap-south-1 & me-central-1 (in-region)', released: dAgo(38), validation: 'validated', intended: 'Transcribe clinician–patient consultations (video & in-room) for documentation. Not for diagnosis.', risk: 'Low', riskNote: 'Documentation aid; output never reaches the patient without a signed note.', owner: 'Dr. Neha Joshi (Clinical AI Lead)', humanReview: 'Indirect — via SOAP sign-off', languages: 'English, Nepali, Hindi, Bangla, Arabic, code-switched Nepali–English & Hindi–English', tenants: 11, lastEval: dAgo(3), card: ['Training data: 3,900 h licensed & consented clinical audio, no customer audio', 'Diarisation: 2 speakers + interpreter', 'Known limits: heavy background noise (<10 dB SNR), Maithili and Bhojpuri not supported'] },
  { id: 'soap', name: 'SOAP note generator', version: '2.9.0', provider: 'Anthropic Claude via Amazon Bedrock', hosting: 'In-region Bedrock endpoint · zero data retention · no training on inputs', released: dAgo(12), validation: 'validated', intended: 'Draft a structured SOAP note from the transcript for clinician review and signature.', risk: 'Medium', riskNote: 'Clinician must accept / modify / reject every section before signing.', owner: 'Dr. Neha Joshi (Clinical AI Lead)', humanReview: '100% — mandatory sign-off', tenants: 11, lastEval: dAgo(2), card: ['Grounding: every sentence linked to transcript span', 'Refuses to invent vitals, doses or allergies not spoken', 'Template packs: cardiology, paediatrics, ortho, OB/GYN, general'] },
  { id: 'coding', name: 'Coding suggester (ICD-10 / CPT)', version: '1.12.3', provider: 'Arclight ranker (gradient-boosted) + LLM rationale', hosting: 'Self-hosted · in-region', released: dAgo(55), validation: 'validated', intended: 'Suggest ICD-10-CM / CPT codes with rationale for coder or clinician confirmation.', risk: 'Medium', riskNote: 'Financial impact; coder confirms every code before claim.', owner: 'Ravi Shankar (Product, Revenue Cycle)', humanReview: '100% — coder confirmation', tenants: 7, lastEval: dAgo(6), card: ['Code sets: ICD-10-CM 2026, CPT 2026, NHIF Nepal package codes', 'Abstains when confidence < 0.55'] },
  { id: 'triage', name: 'Symptom triage', version: '2.3.0', provider: 'Arclight rules engine + LLM symptom interviewer', hosting: 'Self-hosted rules · Bedrock for dialogue', released: dAgo(97), validation: 'conditional', intended: 'Patient-facing: suggest urgency level (emergency / same-day / routine / self-care) and route to care.', risk: 'High', riskNote: 'Patient-facing. Clinical safety case CS-014; red-flag rules cannot be overridden by the LLM.', owner: 'Dr. Neha Joshi (Clinical AI Lead)', humanReview: 'Nurse review of all non-routine outcomes within 30 min', tenants: 6, lastEval: dAgo(9), card: ['Condition: not enabled for under-2s (paediatric validation pending)', 'Red-flag set: 61 rules, reviewed quarterly by clinical safety board', 'Always shows emergency number for the tenant country'] },
  { id: 'reply', name: 'Reply drafter', version: '1.8.4', provider: 'Anthropic Claude via Amazon Bedrock', hosting: 'In-region · zero data retention', released: dAgo(31), validation: 'validated', intended: 'Draft replies to patient text consults for clinician edit and send.', risk: 'Medium', riskNote: 'Nothing is sent without clinician action.', owner: 'Ananya Kapoor (Product, Messaging)', humanReview: '100% — clinician sends', tenants: 9, lastEval: dAgo(4), card: ['Reading level target: grade 6', 'Replies in patient\'s chosen language'] },
  { id: 'explainer', name: 'Smart report explainer', version: '1.4.0', provider: 'Anthropic Claude via Amazon Bedrock', hosting: 'In-region · zero data retention', released: dAgo(6), validation: 'in-validation', intended: 'Patient-facing plain-language explanation of released lab reports, with “ask your doctor” prompts.', risk: 'Medium', riskNote: 'Only explains reports already released by a clinician; never interprets critical values.', owner: 'Ananya Kapoor (Product, Messaging)', humanReview: 'Pre-release clinician sampling 5%', tenants: 2, lastEval: dAgo(1), card: ['Critical values suppressed → “Your doctor will call you”', 'Canary at 2 pilot tenants'] },
  { id: 'rag', name: 'Knowledge RAG', version: '0.9.2', provider: 'pgvector + cross-encoder reranker + Claude', hosting: 'Per-tenant index, tenant-owned documents only', released: dAgo(22), validation: 'validated', intended: 'Answer staff questions from the hospital\'s own protocols and SOPs with citations.', risk: 'Low', riskNote: 'Staff-facing; always cites source document and page.', owner: 'Ravi Shankar (Product)', humanReview: 'Not required — citation shown', tenants: 5, lastEval: dAgo(5), card: ['No cross-tenant retrieval (index per tenant schema)', 'Answer refusal when no source above 0.62 similarity'] },
]
export const WER = [
  { lang: 'English', v32: 8.1, v33: 7.4, v34: 6.8, target: 10 },
  { lang: 'Nepali', v32: 17.9, v33: 15.6, v34: 13.9, target: 18 },
  { lang: 'Hindi', v32: 13.4, v33: 12.0, v34: 11.2, target: 15 },
  { lang: 'Nep–Eng mix', v32: 21.2, v33: 18.1, v34: 15.7, target: 20 },
  { lang: 'Hin–Eng mix', v32: 16.0, v33: 13.9, v34: 12.6, target: 18 },
  { lang: 'Bangla', v32: 18.8, v33: 16.2, v34: 14.8, target: 18 },
  { lang: 'Arabic (Gulf)', v32: 15.1, v33: 13.0, v34: 12.1, target: 15 },
]
export const CODING_EVAL = [
  { family: 'Cardiovascular (I00–I99)', precision: 0.93, recall: 0.89, n: 1840 },
  { family: 'Endocrine (E00–E89)', precision: 0.91, recall: 0.87, n: 1122 },
  { family: 'Respiratory (J00–J99)', precision: 0.88, recall: 0.85, n: 960 },
  { family: 'Musculoskeletal (M00–M99)', precision: 0.9, recall: 0.82, n: 1310 },
  { family: 'Pregnancy (O00–O9A)', precision: 0.84, recall: 0.79, n: 412 },
  { family: 'E/M visit CPT (99202–99215)', precision: 0.86, recall: 0.9, n: 2240 },
]
export const HALLUCINATION = Array.from({ length: 12 }, (_, i) => ({ w: `W${36 + i}`, rate: +(0.82 - i * 0.034 + (i === 7 ? 0.17 : 0)).toFixed(2), threshold: 1.0, reviewed: 1800 + i * 64 }))
export const TRIAGE_EVAL = { underTriage: 0.8, underTarget: 1.0, overTriage: 14.2, overTarget: 20, redFlagRecall: 99.6, vignettes: 1250, lastPanel: dAgo(9) }
export const ACCEPTANCE = [
  { tenantId: 'h-meridian', accepted: 71, modified: 24, rejected: 5, notes: 9840 },
  { tenantId: 'h-narayani', accepted: 58, modified: 33, rejected: 9, notes: 5120 },
  { tenantId: 'h-ganga', accepted: 74, modified: 22, rejected: 4, notes: 4310 },
  { tenantId: 'h-deccan', accepted: 72, modified: 23, rejected: 5, notes: 2680 },
  { tenantId: 'h-sunrise', accepted: 69, modified: 26, rejected: 5, notes: 2460 },
  { tenantId: 'h-koshi', accepted: 63, modified: 29, rejected: 8, notes: 2380 },
  { tenantId: 'h-himal', accepted: 66, modified: 28, rejected: 6, notes: 2210 },
  { tenantId: 'h-annapurna', accepted: 61, modified: 30, rejected: 9, notes: 720 },
  { tenantId: 'h-lumbini', accepted: 70, modified: 25, rejected: 5, notes: 610 },
  { tenantId: 'h-lakeview', accepted: 77, modified: 19, rejected: 4, notes: 180 },
]
export const DRIFT = Array.from({ length: 12 }, (_, i) => ({
  w: `W${36 + i}`,
  psi: +(0.06 + Math.sin(i / 2) * 0.015 + (i >= 9 ? (i - 8) * 0.045 : 0)).toFixed(3),
  editDist: +(11.2 + Math.cos(i / 2.4) * 0.8 + (i >= 10 ? 2.4 : 0)).toFixed(1),
  conf: +(0.89 - (i >= 9 ? (i - 8) * 0.012 : 0) + Math.sin(i) * 0.004).toFixed(3),
}))
export type AiChange = { id: string; at: string; model: string; change: string; author: string; approver: string; ticket: string; kind: 'prompt' | 'config' | 'model' | 'guardrail'; diff: string[] }
export const AI_CHANGES: AiChange[] = [
  { id: 'PCR-0188', at: dAgo(1), model: 'Smart report explainer 1.4.0', kind: 'guardrail', change: 'Suppress explanation when any analyte flagged critical (HH/LL); show “your doctor will contact you”.', author: 'Ananya Kapoor', approver: 'Dr. Neha Joshi', ticket: 'SAFE-412', diff: ['+ if report.flags.includes("critical"): return CRITICAL_HOLD_MESSAGE', '+ critical_hold_message: localised (en, ne, hi, bn, ar)'] },
  { id: 'PCR-0187', at: dAgo(3), model: 'SOAP note generator 2.9.0', kind: 'prompt', change: 'Number normalisation: spoken doses in Nepali (“pachas”, “pachchis”) must be echoed in words and digits for clinician verification.', author: 'Arjun Bhattarai', approver: 'Dr. Neha Joshi', ticket: 'AIS-031', diff: ['- Medication: {drug} {dose}', '+ Medication: {drug} {dose_digits} ({dose_spoken}) ⚑ verify'] },
  { id: 'PCR-0185', at: dAgo(8), model: 'Symptom triage 2.3.0', kind: 'config', change: 'Lower chest-pain red-flag age threshold from 40 to 35 (South Asian early-onset CAD) per clinical safety board.', author: 'Dr. Neha Joshi', approver: 'Clinical Safety Board (4/5)', ticket: 'CSB-2026-19', diff: ['- red_flag.chest_pain.min_age: 40', '+ red_flag.chest_pain.min_age: 35  # population: south_asian'] },
  { id: 'PCR-0181', at: dAgo(12), model: 'SOAP note generator 2.9.0', kind: 'model', change: 'Upgrade base model version on Bedrock; re-ran 1,100-note golden set (hallucination 0.38% → 0.31%).', author: 'Arjun Bhattarai', approver: 'Dr. Neha Joshi + Priya Nair', ticket: 'REL-4190', diff: ['- model_id: soap-gen-2.8.3', '+ model_id: soap-gen-2.9.0'] },
  { id: 'PCR-0176', at: dAgo(19), model: 'Coding suggester 1.12.3', kind: 'config', change: 'Abstain threshold raised 0.50 → 0.55 after coder feedback on Z-codes.', author: 'Ravi Shankar', approver: 'Head of Coding, Meridian (advisory)', ticket: 'COD-221', diff: ['- abstain_below: 0.50', '+ abstain_below: 0.55'] },
  { id: 'PCR-0170', at: dAgo(27), model: 'Reply drafter 1.8.4', kind: 'prompt', change: 'Never state test results that are not yet released to the patient portal.', author: 'Ananya Kapoor', approver: 'Dr. Neha Joshi', ticket: 'SAFE-398', diff: ['+ RULE: if result.released_to_patient == false → do not mention'] },
]
export type AiIncident = { id: string; at: string; model: string; tenantId: string; severity: 'Sev2' | 'Sev3' | 'Sev4'; summary: string; detectedBy: string; harm: string; rootCause: string; fix: string; status: 'closed' | 'monitoring' | 'open' }
export const AI_INCIDENTS: AiIncident[] = [
  { id: 'AIS-031', at: dAgo(4), model: 'SOAP note generator', tenantId: 'h-narayani', severity: 'Sev3', summary: 'Draft note recorded metoprolol dose as 25 mg where 50 mg was spoken in Nepali.', detectedBy: 'Clinician on review (modify)', harm: 'None — caught before signature', rootCause: 'ASR mis-transcribed “pachas” (50) as “pachchis” (25) in code-switched speech; generator passed the number through without flagging.', fix: 'PCR-0187: spoken + digit echo with verify flag; added 240 numeric code-switch utterances to ASR eval set.', status: 'monitoring' },
  { id: 'AIS-029', at: dAgo(17), model: 'Symptom triage', tenantId: 'h-ganga', severity: 'Sev2', summary: 'Chest pain in a 37-year-old routed to “same-day” instead of “emergency”.', detectedBy: 'Nurse review within 30 min (escalated by phone)', harm: 'None — patient attended ED same hour', rootCause: 'Red-flag age threshold (40) did not reflect early-onset CAD prevalence in South Asian populations.', fix: 'PCR-0185: threshold to 35 for all South Asian tenants; retro-review of 312 chest-pain sessions found no further misses.', status: 'closed' },
  { id: 'AIS-027', at: dAgo(33), model: 'Reply drafter', tenantId: 'h-meridian', severity: 'Sev4', summary: 'Draft mentioned an HbA1c value not yet released to the patient portal.', detectedBy: 'Clinician on review (reject)', harm: 'None — draft rejected', rootCause: 'Context builder included unreleased results.', fix: 'PCR-0170 and context filter on result.release_state.', status: 'closed' },
]
export type Rollout = { modelId: string; from: string; to: string; tenants: { tenantId: string; pct: number }[]; started: string; gate: string }
export let ROLLOUTS: Rollout[] = [
  { modelId: 'explainer', from: '1.3.2', to: '1.4.0', started: dAgo(6), gate: 'Clinician sampling ≥ 400 explanations with 0 critical findings', tenants: [{ tenantId: 'h-meridian', pct: 25 }, { tenantId: 'h-sunrise', pct: 10 }] },
  { modelId: 'soap', from: '2.8.3', to: '2.9.0', started: dAgo(12), gate: 'Hallucination ≤ 1.0% on human review; modify rate not worse by > 3 pts', tenants: [{ tenantId: 'h-meridian', pct: 100 }, { tenantId: 'h-sunrise', pct: 100 }, { tenantId: 'h-alnoor', pct: 100 }, { tenantId: 'h-himal', pct: 50 }, { tenantId: 'h-deccan', pct: 50 }, { tenantId: 'h-narayani', pct: 0 }, { tenantId: 'h-koshi', pct: 25 }] },
]
export async function aiGovernance() {
  await lat(500, 900)
  const costs = TENANTS.filter((t) => t.aiNotes30d > 0).map((t) => ({ tenantId: t.id, notes: t.aiNotes30d, tokens: t.aiNotes30d * TOKENS_PER_NOTE, gpuHours: +(t.scribeHours.used * 0.21).toFixed(1), cost: +(t.aiNotes30d * AI_COST_PER_NOTE).toFixed(0), perNote: AI_COST_PER_NOTE, included: t.plan !== 'Starter' }))
  return { models: clone(AI_MODELS), wer: WER, coding: CODING_EVAL, halluc: HALLUCINATION, triage: TRIAGE_EVAL, acceptance: ACCEPTANCE, drift: DRIFT, changes: clone(AI_CHANGES), incidents: clone(AI_INCIDENTS), rollouts: clone(ROLLOUTS), costs, enablement: TENANTS.filter((t) => t.status !== 'suspended').map((t) => ({ tenantId: t.id, scribe: t.modules.includes('scribe'), coding: t.modules.includes('coding'), triage: t.modules.includes('triage'), reply: t.modules.includes('text') && t.aiEnabled, explainer: ['h-meridian', 'h-sunrise'].includes(t.id), rag: ['h-meridian', 'h-narayani', 'h-ganga', 'h-deccan', 'h-sunrise'].includes(t.id) })), redaction: { scanned: 1_284_220, redacted: 48_910, leaks: 0 } }
}
export async function setCanary(modelId: string, tenantId: string, pct: number) {
  await lat(600, 1000)
  const r = ROLLOUTS.find((x) => x.modelId === modelId)
  if (r) r.tenants = r.tenants.map((t) => (t.tenantId === tenantId ? { ...t, pct } : t))
  return pct
}
export async function rollbackModel(modelId: string) { await sleep(1800); ROLLOUTS = ROLLOUTS.filter((r) => r.modelId !== modelId); return modelId }
export async function aiToggle() { await lat(500, 900) }

// ---------------------------------------------------------------- operations
export type SvcStatus = 'operational' | 'degraded' | 'outage' | 'maintenance'
export type Service = { id: string; name: string; desc: string; regions: Record<RegionId, SvcStatus>; p95: number; errRate: number; uptime30: number; owner: string }
export const SERVICES: Service[] = [
  { id: 'gw', name: 'API gateway', desc: 'Edge, WAF, rate limiting', regions: { 'ap-south-1': 'operational', 'me-central-1': 'operational' }, p95: 41, errRate: 0.02, uptime30: 99.99, owner: 'Platform' },
  { id: 'auth', name: 'Auth & SSO', desc: 'OIDC/SAML broker, MFA, sessions', regions: { 'ap-south-1': 'operational', 'me-central-1': 'operational' }, p95: 88, errRate: 0.04, uptime30: 99.99, owner: 'Identity' },
  { id: 'sfu', name: 'Video SFU', desc: 'WebRTC media routing', regions: { 'ap-south-1': 'operational', 'me-central-1': 'operational' }, p95: 63, errRate: 0.11, uptime30: 99.97, owner: 'Realtime' },
  { id: 'turn', name: 'TURN relays', desc: 'NAT traversal for restrictive networks', regions: { 'ap-south-1': 'operational', 'me-central-1': 'operational' }, p95: 22, errRate: 0.08, uptime30: 99.96, owner: 'Realtime' },
  { id: 'asr', name: 'Scribe ASR', desc: 'GPU transcription workers', regions: { 'ap-south-1': 'operational', 'me-central-1': 'operational' }, p95: 2400, errRate: 0.3, uptime30: 99.98, owner: 'Clinical AI' },
  { id: 'notify', name: 'Notification service', desc: 'SMS, WhatsApp, email, push', regions: { 'ap-south-1': 'degraded', 'me-central-1': 'operational' }, p95: 180, errRate: 1.9, uptime30: 99.95, owner: 'Messaging' },
  { id: 'pay', name: 'Payments', desc: 'eSewa, Khalti, Razorpay, bKash, Stripe', regions: { 'ap-south-1': 'operational', 'me-central-1': 'operational' }, p95: 410, errRate: 0.21, uptime30: 99.99, owner: 'Revenue' },
  { id: 'fhir', name: 'FHIR gateway', desc: 'FHIR R4 API, HL7 v2 bridges', regions: { 'ap-south-1': 'degraded', 'me-central-1': 'operational' }, p95: 340, errRate: 2.7, uptime30: 99.93, owner: 'Interop' },
  { id: 'nhid', name: 'NHID / ABDM connector', desc: 'National health ID consent & exchange', regions: { 'ap-south-1': 'operational', 'me-central-1': 'maintenance' }, p95: 620, errRate: 0.4, uptime30: 99.96, owner: 'Interop' },
  { id: 'rpm', name: 'RPM ingestion', desc: 'Device readings via BLE gateway & vendor APIs', regions: { 'ap-south-1': 'operational', 'me-central-1': 'operational' }, p95: 95, errRate: 0.06, uptime30: 99.99, owner: 'Devices' },
  { id: 'search', name: 'Search', desc: 'OpenSearch per-tenant indices', regions: { 'ap-south-1': 'operational', 'me-central-1': 'operational' }, p95: 72, errRate: 0.01, uptime30: 99.99, owner: 'Platform' },
  { id: 'llm', name: 'LLM inference (Bedrock)', desc: 'SOAP, reply, explainer, RAG', regions: { 'ap-south-1': 'operational', 'me-central-1': 'operational' }, p95: 3100, errRate: 0.18, uptime30: 99.98, owner: 'Clinical AI' },
]
export type Incident = {
  id: string; title: string; sev: 'Sev1' | 'Sev2' | 'Sev3' | 'Sev4'; status: 'investigating' | 'identified' | 'mitigated' | 'monitoring' | 'resolved'
  service: string; region: RegionId | 'all'; tenants: string[]; commander: string; downtimeMin: number
  detected: string; acknowledged: string; mitigated?: string; resolved?: string
  timeline: { at: string; text: string; by: string }[]; statusPage: boolean; postmortem?: { published: boolean; rootCause: string; actions: { text: string; owner: string; done: boolean }[] }
}
export let INCIDENTS: Incident[] = [
  {
    id: 'INC-2614', title: 'FHIR gateway: elevated 502s on HL7 v2 → FHIR lab-results bridge', sev: 'Sev3', status: 'identified', service: 'FHIR gateway', region: 'ap-south-1', tenants: ['h-narayani'], commander: 'Kiran Adhikari', downtimeMin: 0,
    detected: mAgo(48), acknowledged: mAgo(44), statusPage: true,
    timeline: [
      { at: mAgo(48), text: 'Alert: fhir-bridge 5xx ratio 18.4% > 2% for tenant narayanimc (PagerDuty P-88213).', by: 'Alertmanager' },
      { at: mAgo(44), text: 'Acknowledged by on-call. Scope: one tenant, inbound ORU^R01 only. No data loss — messages persisted to retry queue.', by: 'Kiran Adhikari' },
      { at: mAgo(31), text: 'Hospital MLLP listener 10.40.2.18:2575 resetting connections after their LIS patch last night. Site-to-site VPN healthy.', by: 'Kiran Adhikari' },
      { at: mAgo(22), text: 'Status page posted for Narayani MCTH (tenant-scoped). Called Er. Dipesh Poudel (HIS Manager).', by: 'Bishal Thapa (CSM)' },
    ],
  },
  {
    id: 'INC-2613', title: 'SMS delivery delays via Bangladesh aggregator (sender ID DHFCLINIC)', sev: 'Sev4', status: 'monitoring', service: 'Notification service', region: 'ap-south-1', tenants: ['h-dhaka'], commander: 'Meghna Das', downtimeMin: 0,
    detected: hAgo(5.2), acknowledged: hAgo(5.1), mitigated: hAgo(3.4), statusPage: false,
    timeline: [
      { at: hAgo(5.2), text: 'Delivery receipts p95 > 9 min for +880 numbers (staff OTP during Dhaka Heart UAT).', by: 'Alertmanager' },
      { at: hAgo(4.6), text: 'Primary aggregator confirms upstream operator throttling.', by: 'Meghna Das' },
      { at: hAgo(3.4), text: 'Failover to secondary aggregator for +880; OTP switched to WhatsApp-first for opted-in users.', by: 'Meghna Das' },
    ],
  },
  {
    id: 'INC-2611', title: 'Video calls failing to connect — TURN relay saturation in ap-south-1', sev: 'Sev2', status: 'resolved', service: 'TURN relays', region: 'ap-south-1', tenants: ['h-himal', 'h-sunrise', 'h-koshi'], commander: 'Sanjay Pillai', downtimeMin: 14,
    detected: dAgo(9), acknowledged: new Date(new Date(dAgo(9)).getTime() + 3 * 60000).toISOString(), mitigated: new Date(new Date(dAgo(9)).getTime() + 14 * 60000).toISOString(), resolved: new Date(new Date(dAgo(9)).getTime() + 52 * 60000).toISOString(), statusPage: true,
    timeline: [
      { at: dAgo(9), text: 'ICE failure rate 31% for ap-south-1 calls; Himal Care, Sunrise and Koshi Valley morning OPD affected.', by: 'Alertmanager' },
      { at: new Date(new Date(dAgo(9)).getTime() + 3 * 60000).toISOString(), text: 'Acknowledged. TURN ASG at max capacity (6/6).', by: 'Sanjay Pillai' },
      { at: new Date(new Date(dAgo(9)).getTime() + 14 * 60000).toISOString(), text: 'Max raised to 14, new relays healthy, ICE failures < 1%.', by: 'Sanjay Pillai' },
      { at: new Date(new Date(dAgo(9)).getTime() + 52 * 60000).toISOString(), text: 'Resolved after 38 min of stable metrics.', by: 'Sanjay Pillai' },
    ],
    postmortem: { published: true, rootCause: 'Dhaka Heart UAT load test (240 concurrent calls) overlapped the Monday-morning OPD peak; TURN autoscaling max was sized for live tenants only and the load test was not on the change calendar.', actions: [{ text: 'TURN ASG max 6 → 16, scale on allocations not CPU', owner: 'Realtime', done: true }, { text: 'Load tests require a change ticket and capacity review', owner: 'Platform', done: true }, { text: 'Per-tenant TURN allocation quota', owner: 'Realtime', done: false }] },
  },
  {
    id: 'INC-2603', title: 'Sign-in failures — token signing key rotation propagated out of order', sev: 'Sev2', status: 'resolved', service: 'Auth & SSO', region: 'ap-south-1', tenants: ['h-meridian', 'h-himal', 'h-narayani', 'h-sunrise', 'h-koshi', 'h-lumbini', 'h-ganga', 'h-deccan', 'h-annapurna'], commander: 'Kiran Adhikari', downtimeMin: 3,
    detected: dAgo(21), acknowledged: dAgo(21), mitigated: dAgo(21), resolved: dAgo(21), statusPage: true,
    timeline: [{ at: dAgo(21), text: 'New JWKS published before all auth pods loaded the key; 3 min of 401s. Rolled back key, re-rotated with overlap window.', by: 'Kiran Adhikari' }],
    postmortem: { published: true, rootCause: 'Rotation job did not wait for readiness of all auth replicas before switching active kid.', actions: [{ text: '24 h dual-publish overlap for signing keys', owner: 'Identity', done: true }, { text: 'Synthetic sign-in probe per tenant every 60 s', owner: 'Identity', done: true }] },
  },
  {
    id: 'INC-2588', title: 'ap-south-1 API gateway outage — WAF rule blocked mobile app user-agent', sev: 'Sev1', status: 'resolved', service: 'API gateway', region: 'ap-south-1', tenants: ['h-meridian', 'h-himal', 'h-narayani', 'h-sunrise', 'h-koshi', 'h-ganga', 'h-deccan', 'h-annapurna', 'h-terai'], commander: 'Priya Nair', downtimeMin: 31,
    detected: dAgo(47), acknowledged: dAgo(47), mitigated: dAgo(47), resolved: dAgo(47), statusPage: true,
    timeline: [{ at: dAgo(47), text: 'Managed WAF rule update classified the Android app user-agent as a bot; 31 min of 403s for portal and staff mobile.', by: 'Priya Nair' }],
    postmortem: { published: true, rootCause: 'Vendor-managed WAF rule group auto-updated without staging.', actions: [{ text: 'Pin WAF managed rule versions; stage in internal ring first', owner: 'Platform', done: true }, { text: 'Synthetic mobile-UA probes', owner: 'Platform', done: true }] },
  },
  {
    id: 'INC-2571', title: 'Scribe ASR backlog — GPU spot node pool preempted', sev: 'Sev3', status: 'resolved', service: 'Scribe ASR', region: 'ap-south-1', tenants: ['h-meridian', 'h-narayani', 'h-ganga'], commander: 'Arjun Bhattarai', downtimeMin: 21,
    detected: dAgo(68), acknowledged: dAgo(68), mitigated: dAgo(68), resolved: dAgo(68), statusPage: false,
    timeline: [{ at: dAgo(68), text: 'Spot capacity reclaimed; transcripts delayed up to 21 min. Moved baseline to on-demand.', by: 'Arjun Bhattarai' }],
    postmortem: { published: true, rootCause: 'All ASR baseline capacity on a single spot pool.', actions: [{ text: '40% on-demand baseline for ASR', owner: 'Clinical AI', done: true }] },
  },
]
export const SLOS = [
  { id: 'avail', name: 'Platform availability', target: 99.95, actual: 99.961, unit: '%', budgetMin: 21.6, usedMin: 17, window: '30 days' },
  { id: 'api', name: 'API p95 latency < 400 ms', target: 99.0, actual: 99.62, unit: '%', budgetMin: 432, usedMin: 164, window: '30 days' },
  { id: 'video', name: 'Video call setup success', target: 99.5, actual: 99.71, unit: '%', budgetMin: 216, usedMin: 125, window: '30 days' },
  { id: 'scribe', name: 'Scribe draft < 90 s after call end', target: 98.0, actual: 98.9, unit: '%', budgetMin: 864, usedMin: 389, window: '30 days' },
  { id: 'notify', name: 'OTP delivered < 30 s', target: 99.0, actual: 98.81, unit: '%', budgetMin: 432, usedMin: 514, window: '30 days' },
]
export const ONCALL = [
  { week: 'This week', primary: 'Kiran Adhikari', secondary: 'Meghna Das', im: 'Priya Nair', ai: 'Arjun Bhattarai', from: dAgo(3), to: dAhead(4) },
  { week: 'Next week', primary: 'Sanjay Pillai', secondary: 'Kiran Adhikari', im: 'Rahul Verma', ai: 'Arjun Bhattarai', from: dAhead(4), to: dAhead(11) },
  { week: 'Week after', primary: 'Meghna Das', secondary: 'Sanjay Pillai', im: 'Priya Nair', ai: 'Neha Joshi', from: dAhead(11), to: dAhead(18) },
]
export type Maint = { id: string; title: string; start: string; durationMin: number; region: RegionId | 'all'; impact: string; tenants: string[]; notified: boolean; status: 'scheduled' | 'in-progress' | 'completed' }
export let MAINTENANCE: Maint[] = [
  { id: 'MW-118', title: 'NHID connector certificate renewal (me-central-1 sandbox)', start: mAgo(20), durationMin: 60, region: 'me-central-1', impact: 'No user impact — sandbox only', tenants: [], notified: true, status: 'in-progress' },
  { id: 'MW-119', title: 'PostgreSQL 16.4 → 16.6 minor upgrade (shared cluster ap-south-1)', start: dAhead(3), durationMin: 30, region: 'ap-south-1', impact: '≤ 45 s write pause per tenant during failover', tenants: ['h-himal', 'h-sunrise', 'h-koshi', 'h-lumbini', 'h-lakeview', 'h-deccan', 'h-coastal', 'h-dhaka', 'h-annapurna'], notified: true, status: 'scheduled' },
  { id: 'MW-121', title: 'TURN relay fleet re-image (me-central-1)', start: dAhead(8), durationMin: 45, region: 'me-central-1', impact: 'Rolling; ongoing calls unaffected', tenants: ['h-alnoor'], notified: false, status: 'scheduled' },
]
export const BACKUPS = [
  { scope: 'Dedicated DBs (Aurora) — 4 tenants', method: 'Continuous PITR + daily snapshot, cross-region copy (ap-south-2)', rpoTarget: 5, rpoAchieved: 1.4, rtoTarget: 60, rtoAchieved: 38, lastRestore: dAgo(12), result: 'pass' },
  { scope: 'Shared cluster ap-south-1 — 10 tenants', method: 'PITR + 6-hourly snapshot, cross-region copy', rpoTarget: 15, rpoAchieved: 4.8, rtoTarget: 240, rtoAchieved: 96, lastRestore: dAgo(26), result: 'pass' },
  { scope: 'Object storage (documents, recordings)', method: 'Versioning + Object Lock (compliance, 7 y)', rpoTarget: 15, rpoAchieved: 0, rtoTarget: 240, rtoAchieved: 55, lastRestore: dAgo(33), result: 'pass' },
  { scope: 'Full-region DR drill (ap-south-1 → ap-south-2)', method: 'Game day: DNS failover, read-replica promotion', rpoTarget: 15, rpoAchieved: 6.2, rtoTarget: 240, rtoAchieved: 142, lastRestore: dAgo(58), result: 'pass-with-findings' },
]
export const QUEUES = [
  { name: 'scribe.asr.jobs', depth: 38, max: 400, consumers: 24, age: '11 s' },
  { name: 'notify.sms.out', depth: 2140, max: 5000, consumers: 12, age: '3 m 40 s' },
  { name: 'notify.whatsapp.out', depth: 96, max: 5000, consumers: 8, age: '4 s' },
  { name: 'fhir.inbound.oru (narayanimc)', depth: 412, max: 1000, consumers: 2, age: '47 m' },
  { name: 'rpm.readings.ingest', depth: 220, max: 20000, consumers: 16, age: '1 s' },
  { name: 'billing.webhooks', depth: 3, max: 2000, consumers: 4, age: '<1 s' },
]
export const CAPACITY = [
  { res: 'API (vCPU) ap-south-1', used: 61, forecast: 74 },
  { res: 'API (vCPU) me-central-1', used: 38, forecast: 66 },
  { res: 'GPU (ASR) ap-south-1', used: 72, forecast: 88 },
  { res: 'TURN allocations me-central-1', used: 44, forecast: 71 },
  { res: 'Shared DB storage ap-south-1', used: 57, forecast: 63 },
]
export async function ops() {
  await lat(500, 900)
  const hours = Array.from({ length: 24 }, (_, i) => {
    const h = (new Date().getHours() - 23 + i + 24) % 24
    const peak = h >= 9 && h <= 19 ? 1 : 0.45
    return { h: `${String(h).padStart(2, '0')}:00`, rps: Math.round(1850 * peak + Math.sin(i) * 90), p95: Math.round(205 + peak * 30 + (i > 21 ? 38 : 0)), p99: Math.round(480 + peak * 70 + (i > 21 ? 160 : 0)), err: +(0.05 + (i > 21 ? 0.6 : 0) + Math.abs(Math.sin(i * 1.3)) * 0.03).toFixed(2) }
  })
  return { services: clone(SERVICES), incidents: clone(INCIDENTS), slos: SLOS, oncall: ONCALL, maintenance: clone(MAINTENANCE), backups: BACKUPS, queues: QUEUES, capacity: CAPACITY, hours }
}
export async function updateIncident(id: string, status: Incident['status'], note: string, by: string) {
  await lat(500, 900)
  INCIDENTS = INCIDENTS.map((i) => i.id === id ? { ...i, status, mitigated: i.mitigated ?? (status === 'mitigated' || status === 'monitoring' || status === 'resolved' ? new Date().toISOString() : undefined), resolved: status === 'resolved' ? new Date().toISOString() : i.resolved, timeline: [...i.timeline, { at: new Date().toISOString(), text: note, by }] } : i)
  return clone(INCIDENTS.find((i) => i.id === id)!)
}
export async function publishStatus(id: string) { await lat(700, 1100); INCIDENTS = INCIDENTS.map((i) => i.id === id ? { ...i, statusPage: true } : i); return id }
export async function scheduleMaintenance(m: Omit<Maint, 'id' | 'status'>) { await lat(700, 1000); const n: Maint = { ...m, id: `MW-${122 + MAINTENANCE.length}`, status: 'scheduled' }; MAINTENANCE = [...MAINTENANCE, n]; return n }
export async function runDrill() { await sleep(2600); return { rpo: 3.6, rto: 44 } }

// ---------------------------------------------------------------- releases
export type Release = { version: string; name: string; status: 'scheduled' | 'cab-review' | 'rolling-out' | 'general' | 'superseded' | 'rolled-back'; date: string; ring: 'internal' | 'pilot' | 'general'; pct: number; changes: { type: 'feature' | 'fix' | 'security' | 'ai'; text: string }[]; migration: string[]; cab?: { approvers: { name: string; role: string; decision: 'approved' | 'pending' | 'changes' }[]; risk: 'Low' | 'Medium' | 'High'; window: string } }
export let RELEASES: Release[] = [
  { version: 'v4.20.0', name: 'Kanchenjunga', status: 'cab-review', date: dAhead(6), ring: 'internal', pct: 0,
    changes: [{ type: 'feature', text: 'Family accounts: delegated consent for adult dependants with expiry' }, { type: 'feature', text: 'Video: low-bandwidth audio-first mode (< 150 kbps) with auto-switch' }, { type: 'ai', text: 'Scribe ASR 3.5 — Bangla code-switch model (WER 14.8% → 12.9% on eval set)' }, { type: 'fix', text: 'Referral PDF letterhead uses campus address, not head office' }, { type: 'security', text: 'Step-up MFA on bulk export > 500 records' }],
    migration: ['Adds column consent.expires_at (nullable, online, no lock)', 'Backfills 1.2M family_link rows in batches of 5k (≈ 18 min per large tenant)', 'Requires tenant admin to review delegated-consent defaults — banner shown post-upgrade'],
    cab: { approvers: [{ name: 'Rahul Verma', role: 'VP Engineering', decision: 'approved' }, { name: 'Dr. Neha Joshi', role: 'Clinical Safety Officer', decision: 'approved' }, { name: 'Anjali Menon', role: 'CISO', decision: 'pending' }, { name: 'Priya Nair', role: 'Platform Operations', decision: 'pending' }], risk: 'Medium', window: 'Sat 02:00–04:00 NPT' } },
  { version: 'v4.19.0', name: 'Machhapuchhre', status: 'rolling-out', date: dAgo(5), ring: 'pilot', pct: 22,
    changes: [{ type: 'ai', text: 'SOAP generator 2.9.0 with grounded-sentence citations' }, { type: 'feature', text: 'RPM: configurable alert thresholds per care plan' }, { type: 'feature', text: 'Billing: Khalti v2 checkout and refund API' }, { type: 'fix', text: 'Waiting-room timer drift on iOS 18 Safari' }],
    migration: ['Online index on rpm_reading(patient_id, taken_at)', 'No tenant action required'] },
  { version: 'v4.18.2', name: 'Annapurna (patch 2)', status: 'general', date: dAgo(19), ring: 'general', pct: 100,
    changes: [{ type: 'security', text: 'Upgrade libwebp and OpenSSL 3.0.15 (CVE-2026-xxxx batch)' }, { type: 'fix', text: 'NHID consent artefact timezone (UTC+05:45) parsing' }],
    migration: ['None'] },
  { version: 'v4.18.1', name: 'Annapurna (patch 1)', status: 'superseded', date: dAgo(33), ring: 'general', pct: 100, changes: [{ type: 'fix', text: 'eSewa callback idempotency' }], migration: ['None'] },
  { version: 'v4.17.4', name: 'Dhaulagiri (patch 4)', status: 'superseded', date: dAgo(64), ring: 'general', pct: 100, changes: [{ type: 'fix', text: 'HL7 ORU parser handles OBX-5 with embedded tildes' }], migration: ['None'] },
]
export const RINGS = [
  { id: 'internal', name: 'Ring 0 · Internal', desc: 'Arclight staging, demo and QA tenants', tenants: ['arc-staging', 'arc-demo', 'arc-qa'], soak: '48 h' },
  { id: 'pilot', name: 'Ring 1 · Pilot', desc: 'Design-partner hospitals who opted in to early releases', tenants: ['h-meridian', 'h-sunrise', 'h-alnoor'], soak: '7 days' },
  { id: 'general', name: 'Ring 2 · General', desc: 'All remaining tenants, 25% → 50% → 100% by tenant', tenants: [] as string[], soak: '—' },
]
export type Flag = { key: string; desc: string; kind: 'release' | 'ops' | 'kill'; on: boolean; rules: { attr: 'tenant' | 'role' | 'percentage' | 'region'; op: string; value: string }[]; owner: string; updated: string; stale?: boolean }
export let FLAGS: Flag[] = [
  { key: 'video.audio_first_mode', desc: 'Auto-switch to audio-first under 150 kbps', kind: 'release', on: true, rules: [{ attr: 'tenant', op: 'in', value: 'Meridian, Himal Care, Narayani MCTH' }, { attr: 'percentage', op: '=', value: '50%' }], owner: 'Realtime', updated: dAgo(2) },
  { key: 'scribe.soap_citations', desc: 'Show transcript citations on SOAP sentences', kind: 'release', on: true, rules: [{ attr: 'role', op: 'in', value: 'provider' }, { attr: 'percentage', op: '=', value: '100%' }], owner: 'Clinical AI', updated: dAgo(5) },
  { key: 'portal.smart_report_explainer', desc: 'Patient-facing report explanations (canary)', kind: 'release', on: true, rules: [{ attr: 'tenant', op: 'in', value: 'Meridian, Sunrise Children\'s' }, { attr: 'percentage', op: '=', value: '25%' }], owner: 'Messaging', updated: dAgo(6) },
  { key: 'billing.khalti_v2', desc: 'Khalti v2 checkout', kind: 'release', on: true, rules: [{ attr: 'region', op: '=', value: 'ap-south-1' }, { attr: 'tenant', op: 'country =', value: 'Nepal' }], owner: 'Revenue', updated: dAgo(5) },
  { key: 'family.delegated_consent', desc: 'Delegated consent for adult dependants', kind: 'release', on: false, rules: [{ attr: 'tenant', op: 'in', value: 'soh-staging' }], owner: 'Portal', updated: dAgo(1) },
  { key: 'rpm.legacy_threshold_ui', desc: 'Old fixed-threshold settings page', kind: 'release', on: true, rules: [{ attr: 'percentage', op: '=', value: '100%' }], owner: 'Devices', updated: dAgo(141), stale: true },
  { key: 'ops.read_only_mode', desc: 'Force tenant into read-only (incident or migration)', kind: 'ops', on: false, rules: [], owner: 'Platform', updated: dAgo(47) },
  { key: 'kill.ai_scribe', desc: 'Kill switch — disable AI Scribe; clinicians fall back to manual notes', kind: 'kill', on: false, rules: [{ attr: 'tenant', op: 'in', value: 'all' }], owner: 'Clinical AI', updated: dAgo(68) },
  { key: 'kill.symptom_triage', desc: 'Kill switch — hide symptom checker, show “call the hospital” card', kind: 'kill', on: false, rules: [{ attr: 'tenant', op: 'in', value: 'all' }], owner: 'Clinical AI', updated: dAgo(17) },
  { key: 'kill.whatsapp_outbound', desc: 'Kill switch — stop all outbound WhatsApp (template abuse / ban risk)', kind: 'kill', on: false, rules: [{ attr: 'tenant', op: 'in', value: 'all' }], owner: 'Messaging', updated: dAgo(90) },
  { key: 'kill.payments_capture', desc: 'Kill switch — pause payment capture, queue for retry', kind: 'kill', on: false, rules: [{ attr: 'tenant', op: 'in', value: 'all' }], owner: 'Revenue', updated: dAgo(120) },
]
export async function releases() { await lat(500, 900); return { releases: clone(RELEASES), rings: RINGS, flags: clone(FLAGS) } }
export async function setFlag(key: string, on: boolean) { await lat(500, 900); FLAGS = FLAGS.map((f) => f.key === key ? { ...f, on, updated: new Date().toISOString() } : f); return on }
export async function addRule(key: string, rule: Flag['rules'][number]) { await lat(500, 800); FLAGS = FLAGS.map((f) => f.key === key ? { ...f, rules: [...f.rules, rule], updated: new Date().toISOString() } : f) }
export async function setReleaseStage(version: string, patch: Partial<Release>) { await lat(800, 1300); RELEASES = RELEASES.map((r) => r.version === version ? { ...r, ...patch } : r); return clone(RELEASES.find((r) => r.version === version)!) }
export async function setPin(tenantId: string, pin: Tenant['pinned']) { await lat(500, 900); const t = tenantById(tenantId); t.pinned = pin; if (pin) t.version = pin.version }

// ---------------------------------------------------------------- security
export const CERTS = [
  { id: 'iso', name: 'ISO/IEC 27001:2022', scope: 'ISMS — platform, engineering, support', status: 'certified', body: 'Certification body: BSI · Cert IS 781204', issued: dAgo(410), expires: dAhead(685), next: 'Surveillance audit', nextDate: dAhead(41), score: 100 },
  { id: 'soc2', name: 'SOC 2 Type II', scope: 'Security, Availability, Confidentiality', status: 'certified', body: 'Report period 12 months, 0 exceptions', issued: dAgo(118), expires: dAhead(247), next: 'Period end', nextDate: dAhead(247), score: 100 },
  { id: 'hipaa', name: 'HIPAA', scope: 'Gulf & US-linked tenants; BAA template v3', status: 'attested', body: 'Independent HIPAA Security Rule assessment', issued: dAgo(201), expires: dAhead(164), next: 'Annual risk analysis', nextDate: dAhead(57), score: 96 },
  { id: 'gdpr', name: 'GDPR', scope: 'EU-resident patients of Gulf tenants (medical tourism)', status: 'aligned', body: 'DPO appointed; ROPA v7; SCCs with sub-processors', issued: dAgo(90), expires: dAhead(275), next: 'ROPA review', nextDate: dAhead(30), score: 94 },
  { id: 'dpdp', name: 'India DPDP Act 2023', scope: 'Indian hospitals; SOH as processor, Arclight as sub-processor', status: 'in-progress', body: 'DPDP Rules 2025 gap assessment: 41 / 46 controls', issued: dAgo(60), expires: dAhead(305), next: 'Consent-manager integration', nextDate: dAhead(74), score: 89 },
  { id: 'np', name: 'Nepal — Individual Privacy Act 2075 (2018)', scope: 'Nepali tenants; Electronic Transactions Act 2063 & Public Health Service Act 2075', status: 'aligned', body: 'Legal opinion on record; consent and purpose limitation mapped', issued: dAgo(140), expires: dAhead(225), next: 'NHID data-sharing MoU review', nextDate: dAhead(48), score: 92 },
]
export const CONTROLS = [
  { domain: 'Access control', pass: 38, fail: 0, na: 2 }, { domain: 'Cryptography', pass: 14, fail: 1, na: 0 }, { domain: 'Operations security', pass: 41, fail: 2, na: 1 },
  { domain: 'Supplier relationships', pass: 12, fail: 1, na: 0 }, { domain: 'Incident management', pass: 16, fail: 0, na: 0 }, { domain: 'Business continuity', pass: 9, fail: 0, na: 0 },
  { domain: 'Secure development', pass: 22, fail: 1, na: 0 }, { domain: 'HR security', pass: 11, fail: 0, na: 1 },
]
export const EVIDENCE = [
  { id: 'EV-ISO-A.8.15', control: 'A.8.15 Logging', item: 'CloudTrail + app audit log retention config export', owner: 'Platform', due: dAhead(8), status: 'collected' },
  { id: 'EV-SOC-CC6.1', control: 'CC6.1 Logical access', item: 'Quarterly access review — Arclight & SOH staff × hospitals', owner: 'Security', due: dAhead(5), status: 'in-progress' },
  { id: 'EV-SOC-CC7.2', control: 'CC7.2 Monitoring', item: 'Incident tickets INC-2588…2614 with timelines', owner: 'Platform', due: dAhead(14), status: 'collected' },
  { id: 'EV-ISO-A.5.19', control: 'A.5.19 Supplier security', item: 'Signed DPAs for 2 new sub-processors', owner: 'Legal', due: dAhead(3), status: 'overdue-risk' },
  { id: 'EV-HIPAA-164.308', control: '§164.308(a)(1) Risk analysis', item: 'Annual risk register sign-off', owner: 'CISO', due: dAhead(57), status: 'not-started' },
  { id: 'EV-ISO-A.6.3', control: 'A.6.3 Awareness training', item: 'LMS completion export (all Arclight staff)', owner: 'People Ops', due: dAhead(10), status: 'in-progress' },
]
export type Finding = { id: string; title: string; severity: 'critical' | 'high' | 'medium' | 'low'; source: string; asset: string; found: string; slaDays: number; status: 'open' | 'in-progress' | 'fixed' | 'risk-accepted'; owner: string }
export let FINDINGS: Finding[] = [
  { id: 'PT-26-07', title: 'IDOR on /v2/attachments/{id} allowed cross-tenant metadata read (no content) in staging', severity: 'high', source: 'Annual pen-test (external, CREST)', asset: 'Attachments API', found: dAgo(19), slaDays: 30, status: 'fixed', owner: 'Platform' },
  { id: 'PT-26-09', title: 'Guest video link token valid 15 min after consult ends', severity: 'medium', source: 'Annual pen-test (external, CREST)', asset: 'Video guest join', found: dAgo(19), slaDays: 60, status: 'in-progress', owner: 'Realtime' },
  { id: 'PT-26-11', title: 'Verbose error leaks framework version on 500 pages', severity: 'low', source: 'Annual pen-test (external, CREST)', asset: 'Patient portal', found: dAgo(19), slaDays: 90, status: 'in-progress', owner: 'Portal' },
  { id: 'BB-0142', title: 'Rate-limit bypass on OTP resend via X-Forwarded-For spoofing', severity: 'high', source: 'Bug bounty', asset: 'Auth', found: dAgo(6), slaDays: 30, status: 'in-progress', owner: 'Identity' },
  { id: 'PT-26-12', title: 'Admin session cookie lacks __Host- prefix', severity: 'low', source: 'Annual pen-test (external, CREST)', asset: 'Tenant admin console', found: dAgo(19), slaDays: 90, status: 'open', owner: 'Identity' },
  { id: 'AR-0031', title: 'Legacy HL7 MLLP listener uses TLS 1.1 for one on-prem bridge', severity: 'medium', source: 'Architecture review', asset: 'FHIR gateway (Terai Community bridge)', found: dAgo(74), slaDays: 60, status: 'risk-accepted', owner: 'Interop' },
]
export const VULNS = [
  { asset: 'Container images (142)', critical: 0, high: 3, medium: 19, low: 64, scanned: hAgo(4), tool: 'Trivy' },
  { asset: 'Dependencies (npm / pip / go)', critical: 0, high: 2, medium: 27, low: 88, scanned: hAgo(2), tool: 'Dependabot + Snyk' },
  { asset: 'Cloud config (CIS benchmark)', critical: 0, high: 1, medium: 6, low: 11, scanned: hAgo(9), tool: 'AWS Security Hub' },
  { asset: 'External attack surface', critical: 0, high: 0, medium: 2, low: 5, scanned: dAgo(1), tool: 'ASM weekly' },
  { asset: 'Mobile apps (iOS / Android)', critical: 0, high: 0, medium: 3, low: 7, scanned: dAgo(5), tool: 'MobSF' },
]
export const KEYS = [
  { name: 'Platform KMS CMK — shared clusters', type: 'AWS KMS (symmetric)', rotation: 'Automatic · 365 d', last: dAgo(122), next: dAhead(243), owner: 'Security' },
  { name: 'BYOK — Meridian (customer-managed)', type: 'Customer CMK via KMS external key store', rotation: 'Customer-controlled', last: dAgo(201), next: dAhead(164), owner: 'Meridian IT' },
  { name: 'BYOK — Narayani MCTH', type: 'Customer CMK', rotation: 'Customer-controlled', last: dAgo(286), next: dAhead(79), owner: 'Narayani HIS' },
  { name: 'BYOK — Ganga Heart', type: 'Customer CMK', rotation: 'Customer-controlled', last: dAgo(240), next: dAhead(125), owner: 'Ganga Heart IT' },
  { name: 'BYOK — Al Noor (DHA)', type: 'Customer CMK, in-UAE HSM', rotation: 'Customer-controlled · 180 d', last: dAgo(77), next: dAhead(103), owner: 'Al Noor IT' },
  { name: 'JWT signing keys (auth)', type: 'ES256, dual-published', rotation: 'Every 30 d with 24 h overlap', last: dAgo(21), next: dAhead(9), owner: 'Identity' },
  { name: 'Audit log hash-chain key', type: 'HMAC-SHA256', rotation: '90 d', last: dAgo(61), next: dAhead(29), owner: 'Security' },
]
export const SECRETS = [
  { name: 'Sparrow SMS API key (Nepal)', expires: dAhead(11), owner: 'Messaging', vault: 'AWS Secrets Manager' },
  { name: 'Meta WhatsApp system-user token', expires: dAhead(24), owner: 'Messaging', vault: 'AWS Secrets Manager' },
  { name: 'Razorpay webhook secret', expires: dAhead(63), owner: 'Revenue', vault: 'AWS Secrets Manager' },
  { name: 'ABDM gateway client secret', expires: dAhead(4), owner: 'Interop', vault: 'AWS Secrets Manager' },
  { name: 'Apple push (APNs) .p8 key', expires: dAhead(301), owner: 'Mobile', vault: '1Password (break-glass)' },
]
export const SUBPROCESSORS = [
  { name: 'Amazon Web Services', purpose: 'Hosting, database, storage, KMS, Bedrock inference', regions: 'ap-south-1, ap-south-2, me-central-1', dpa: 'signed', soc2: true, phi: true },
  { name: 'Anthropic (via Amazon Bedrock)', purpose: 'LLM inference — in-region, zero retention, no training', regions: 'Same as AWS region', dpa: 'signed', soc2: true, phi: true },
  { name: 'Sparrow SMS', purpose: 'SMS delivery — Nepal', regions: 'Nepal', dpa: 'signed', soc2: false, phi: false },
  { name: 'Gupshup', purpose: 'SMS delivery — India; WhatsApp BSP', regions: 'India', dpa: 'signed', soc2: true, phi: false },
  { name: 'SSL Wireless', purpose: 'SMS delivery — Bangladesh', regions: 'Bangladesh', dpa: 'pending', soc2: false, phi: false },
  { name: 'Meta (WhatsApp Business Platform)', purpose: 'WhatsApp messaging', regions: 'Global', dpa: 'signed', soc2: true, phi: false },
  { name: 'Twilio', purpose: 'TURN fallback, SMS — Gulf', regions: 'Global edge', dpa: 'signed', soc2: true, phi: false },
  { name: 'eSewa / Khalti', purpose: 'Payments — Nepal', regions: 'Nepal', dpa: 'signed', soc2: false, phi: false },
  { name: 'Razorpay', purpose: 'Payments — India', regions: 'India', dpa: 'signed', soc2: true, phi: false },
  { name: 'Stripe', purpose: 'Payments — Gulf', regions: 'UAE / Global', dpa: 'signed', soc2: true, phi: false },
  { name: 'Sentry (self-hosted)', purpose: 'Error tracking — PHI scrubbed before send', regions: 'ap-south-1', dpa: 'n/a', soc2: false, phi: false },
  { name: 'Zendesk', purpose: 'Support tickets — no PHI policy enforced by DLP', regions: 'EU', dpa: 'pending', soc2: true, phi: false },
]
export const TRAINING = [
  { team: 'Support L1/L2', staff: 18, done: 18 }, { team: 'Engineering', staff: 46, done: 44 }, { team: 'Customer success', staff: 9, done: 8 },
  { team: 'Security & IT', staff: 6, done: 6 }, { team: 'Sales & leadership', staff: 12, done: 10 }, { team: 'Clinical AI', staff: 7, done: 7 },
]
export const DSR = [
  { tenantId: 'h-meridian', access: 14, correction: 6, erasure: 2, portability: 3, overdue: 0 },
  { tenantId: 'h-narayani', access: 9, correction: 4, erasure: 0, portability: 1, overdue: 1 },
  { tenantId: 'h-ganga', access: 11, correction: 3, erasure: 4, portability: 2, overdue: 0 },
  { tenantId: 'h-deccan', access: 7, correction: 2, erasure: 1, portability: 0, overdue: 0 },
  { tenantId: 'h-koshi', access: 3, correction: 1, erasure: 1, portability: 2, overdue: 0 },
  { tenantId: 'h-himal', access: 2, correction: 1, erasure: 0, portability: 0, overdue: 0 },
  { tenantId: 'h-sunrise', access: 5, correction: 3, erasure: 0, portability: 1, overdue: 0 },
]
export const PLAYBOOK = [
  { step: 'Detect & triage', within: '0–1 h', owner: 'On-call + Security', detail: 'Open SEC incident, preserve logs (Object Lock), classify: PHI involved? which tenants?' },
  { step: 'Contain', within: '1–4 h', owner: 'Security', detail: 'Revoke credentials/keys, kill switches, isolate tenant schema if needed.' },
  { step: 'Notify SOH & hospitals', within: '≤ 24 h', owner: 'Arclight CISO + SOH CSM', detail: 'Arclight (sub-processor) notifies Second Option Health (processor) and each affected hospital\'s DPO (controller) with facts known so far.' },
  { step: 'Regulator support', within: '72 h', owner: 'DPO', detail: 'GDPR Art. 33 (72 h) · India DPDP: Data Protection Board “without delay” + 72 h detailed report · Nepal: Individual Privacy Act s.(breach) & NITC · UAE: DHA/DoH notification.' },
  { step: 'Data principals', within: 'As directed by controller', owner: 'Hospital (controller)', detail: 'Hospital notifies patients; Arclight and SOH supply counts, data categories, templates in en/ne/hi/bn/ar.' },
  { step: 'Post-incident review', within: '≤ 10 days', owner: 'CISO', detail: 'Root cause, control changes, evidence pack for ISO 27001 A.5.26 and SOC 2 CC7.4.' },
]
export async function security() {
  await lat(500, 900)
  return { certs: CERTS, controls: CONTROLS, evidence: EVIDENCE, findings: clone(FINDINGS), vulns: VULNS, keys: KEYS, secrets: SECRETS, subprocessors: SUBPROCESSORS, training: TRAINING, dsr: DSR, playbook: PLAYBOOK,
    agreements: TENANTS.map((t) => ({ tenantId: t.id, dpa: t.id === 'h-coastal' ? 'pending' : 'signed', dpaVersion: t.id === 'h-terai' ? 'v2.1' : 'v3.0', baa: ['AE', 'QA', 'OM'].includes(t.cc) ? 'signed' : 'n/a', residency: t.region, signed: t.contractStart })) }
}
export async function updateFinding(id: string, status: Finding['status']) { await lat(500, 800); FINDINGS = FINDINGS.map((f) => f.id === id ? { ...f, status } : f) }
export async function rotateKey() { await sleep(1800) }

// ---------------------------------------------------------------- support access
// Requests come from vendor engineers (Arclight) and operator staff (Second Option Health);
// the hospital's own admin is always the approver.
export type Org = 'Arclight' | 'SOH'
export type Scope = 'config' | 'phi-read' | 'full'
export type Grant = { id: string; tenantId: string; requester: string; requesterRole: string; org: Org; reason: string; ticket: string; scope: Scope; durationMin: number; status: 'pending' | 'approved' | 'active' | 'expired' | 'denied' | 'revoked'; requestedAt: string; approver?: string; decidedAt?: string; startedAt?: string; expiresAt?: string; actions: number; recording: boolean; denyReason?: string }
export let GRANTS: Grant[] = [
  { id: 'SAG-1047', tenantId: 'h-narayani', requester: 'Kiran Adhikari', requesterRole: 'Support L2', org: 'Arclight', reason: 'INC-2614: inspect FHIR bridge mapping and replay failed ORU messages', ticket: 'ARC-48213', scope: 'config', durationMin: 120, status: 'active', requestedAt: mAgo(40), approver: 'Er. Dipesh Poudel (HIS Manager)', decidedAt: mAgo(36), startedAt: mAgo(34), expiresAt: mAhead(86), actions: 23, recording: true },
  { id: 'SAG-1046', tenantId: 'h-meridian', requester: 'Priya Nair', requesterRole: 'Platform Operations', org: 'Arclight', reason: 'Clinician reports SOAP draft attached to the wrong encounter; need read-only view of that encounter and draft to reproduce', ticket: 'ARC-48190', scope: 'phi-read', durationMin: 60, status: 'pending', requestedAt: mAgo(12), actions: 0, recording: true },
  { id: 'SAG-1045', tenantId: 'h-alnoor', requester: 'Fatima Al-Hashimi', requesterRole: 'Customer Success', org: 'SOH', reason: 'Onboarding fix: theatre list template and Arabic SMS templates before UAT sign-off', ticket: 'SOH-ONB-2291', scope: 'config', durationMin: 90, status: 'pending', requestedAt: mAgo(26), actions: 0, recording: true },
  { id: 'SAG-1044', tenantId: 'h-dhaka', requester: 'Tanvir Rahman', requesterRole: 'Customer Success', org: 'SOH', reason: 'Update SMS sender ID and WhatsApp templates after aggregator failover (INC-2613)', ticket: 'SOH-ONB-2284', scope: 'config', durationMin: 60, status: 'approved', requestedAt: hAgo(2), approver: 'Shirin Akter (Admin Manager)', decidedAt: hAgo(1.6), actions: 0, recording: true },
  { id: 'SAG-1041', tenantId: 'h-koshi', requester: 'Sanjay Pillai', requesterRole: 'Engineering', org: 'Arclight', reason: 'Verify TURN fallback for the hospital network after INC-2611', ticket: 'ARC-47988', scope: 'config', durationMin: 30, status: 'expired', requestedAt: dAgo(8), approver: 'Sujata Rai (Hospital Administrator)', decidedAt: dAgo(8), startedAt: dAgo(8), expiresAt: dAgo(8), actions: 11, recording: true },
  { id: 'SAG-1038', tenantId: 'h-lumbini', requester: 'Ritu Sharma', requesterRole: 'Support L1', org: 'SOH', reason: 'Bulk user import failed for 4 visiting optometrists', ticket: 'SOH-HD-47851', scope: 'config', durationMin: 60, status: 'expired', requestedAt: dAgo(12), approver: 'Ritu Gautam (Administrator)', decidedAt: dAgo(12), startedAt: dAgo(12), expiresAt: dAgo(12), actions: 17, recording: true },
  { id: 'SAG-1035', tenantId: 'h-sunrise', requester: 'Arjun Bhattarai', requesterRole: 'Clinical AI', org: 'Arclight', reason: 'Investigate scribe draft quality complaint — needs to read 3 transcripts', ticket: 'ARC-47702', scope: 'phi-read', durationMin: 120, status: 'denied', requestedAt: dAgo(15), approver: 'Pratima Joshi (Patient Services Manager)', decidedAt: dAgo(15), actions: 0, recording: true, denyReason: 'Hospital will export de-identified transcripts instead.' },
  { id: 'SAG-1031', tenantId: 'h-meridian', requester: 'Kiran Adhikari', requesterRole: 'Support L2', org: 'Arclight', reason: 'Payment reconciliation mismatch with eSewa settlement file', ticket: 'ARC-47560', scope: 'full', durationMin: 60, status: 'revoked', requestedAt: dAgo(22), approver: 'Anil Basnet (Practice Administrator)', decidedAt: dAgo(22), startedAt: dAgo(22), expiresAt: dAgo(22), actions: 6, recording: true, denyReason: 'Ended early by hospital admin after the issue was identified.' },
]
export async function grants() { await lat(400, 700); return clone(GRANTS) }
export async function requestGrant(g: Pick<Grant, 'tenantId' | 'reason' | 'ticket' | 'scope' | 'durationMin' | 'requester' | 'requesterRole' | 'org'>) {
  await lat(700, 1100)
  const n: Grant = { ...g, id: `SAG-${1048 + GRANTS.length - 8}`, status: 'pending', requestedAt: new Date().toISOString(), actions: 0, recording: true }
  GRANTS = [n, ...GRANTS]
  return clone(n)
}
export async function updateGrant(id: string, patch: Partial<Grant>) { await lat(400, 800); GRANTS = GRANTS.map((g) => g.id === id ? { ...g, ...patch } : g); return clone(GRANTS.find((g) => g.id === id)!) }

export type StaffAudit = { id: string; at: string; actor: string; role: string; org: Org; tenantId: string | 'platform'; action: string; target: string; grant?: string; phi: boolean; ip: string; result: 'success' | 'denied' }
const AUD_ACTORS: [string, string, Org][] = [['Kiran Adhikari', 'Support L2', 'Arclight'], ['Priya Nair', 'Platform Operations', 'Arclight'], ['Tanvir Rahman', 'Customer Success', 'SOH'], ['Sanjay Pillai', 'Engineering', 'Arclight'], ['Ritu Sharma', 'Support L1', 'SOH'], ['Anjali Menon', 'Security', 'Arclight'], ['Rohan Shrestha', 'Hospital Onboarding', 'SOH'], ['Arjun Bhattarai', 'Clinical AI', 'Arclight']]
const AUD_ACTIONS: [string, string, boolean][] = [
  ['config.read', 'FHIR bridge mapping (ORU^R01 → DiagnosticReport)', false], ['queue.replay', 'fhir.inbound.oru — 38 messages', false], ['tenant.module.toggle', 'Module: e-Pharmacy ordering', false],
  ['flag.update', 'video.audio_first_mode → 50%', false], ['user.mfa.reset', 'Staff user #4471 (MFA device lost)', false], ['sms.sender.update', 'Sender ID DHFCLINIC → secondary route', false],
  ['support.session.start', 'Support session (recorded)', false], ['support.session.end', 'Support session (recorded)', false], ['encounter.read', 'Encounter enc_9f2c…a71 (record hash only)', true],
  ['tenant.export.request', 'Usage report Q3 (aggregates)', false], ['template.apply', 'Config template “Day surgery v3”', false], ['access.denied', 'Patient list — no active grant', true],
]
export const STAFF_AUDIT: StaffAudit[] = Array.from({ length: 46 }, (_, i) => {
  const [actor, role, org] = AUD_ACTORS[(i * 5 + 3) % AUD_ACTORS.length]
  const [action, target, phi] = AUD_ACTIONS[(i * 7 + 1) % AUD_ACTIONS.length]
  const tIds = ['h-narayani', 'h-meridian', 'h-dhaka', 'h-lumbini', 'h-alnoor', 'platform', 'h-himal', 'h-sunrise', 'h-koshi']
  const tenantId = action === 'flag.update' ? 'platform' : tIds[(i * 3) % tIds.length]
  return { id: `PA-${88412 - i}`, at: mAgo(6 + i * 47 + (i % 3) * 13), actor, role, org, tenantId, action, target, grant: action.startsWith('support') || action === 'encounter.read' || action === 'queue.replay' || action === 'config.read' ? `SAG-${1047 - (i % 9)}` : undefined, phi, ip: `10.${20 + (i % 4)}.${(i * 17) % 255}.${(i * 29) % 255}`, result: action === 'access.denied' ? 'denied' : 'success' }
})
export async function staffAudit() { await lat(400, 700); return STAFF_AUDIT }
export type StaffRole = 'Support L1' | 'Support L2' | 'Engineering' | 'Customer Success' | 'Hospital Onboarding' | 'Security' | 'Platform Operations' | 'Clinical AI'
export type Staff = { id: string; name: string; email: string; org: Org; role: StaffRole; mfa: 'FIDO2 key' | 'Authenticator app' | 'Not enrolled'; lastLogin: string; tenants: string; status: 'active' | 'suspended' | 'invited'; canRequestPhi: boolean; location: string }
export let STAFF: Staff[] = [
  { id: 's1', name: 'Priya Nair', email: 'priya.nair@arclight.health', org: 'Arclight', role: 'Platform Operations', mfa: 'FIDO2 key', lastLogin: mAgo(3), tenants: 'All (via grant for data)', status: 'active', canRequestPhi: true, location: 'Kathmandu' },
  { id: 's2', name: 'Kiran Adhikari', email: 'kiran.a@arclight.health', org: 'Arclight', role: 'Support L2', mfa: 'FIDO2 key', lastLogin: mAgo(9), tenants: 'All (via grant)', status: 'active', canRequestPhi: true, location: 'Kathmandu' },
  { id: 's4', name: 'Meghna Das', email: 'meghna.d@arclight.health', org: 'Arclight', role: 'Engineering', mfa: 'FIDO2 key', lastLogin: hAgo(1), tenants: 'Via grant only', status: 'active', canRequestPhi: false, location: 'Bengaluru' },
  { id: 's5', name: 'Sanjay Pillai', email: 'sanjay.p@arclight.health', org: 'Arclight', role: 'Engineering', mfa: 'FIDO2 key', lastLogin: hAgo(6), tenants: 'Via grant only', status: 'active', canRequestPhi: false, location: 'Dubai' },
  { id: 's6', name: 'Arjun Bhattarai', email: 'arjun.b@arclight.health', org: 'Arclight', role: 'Clinical AI', mfa: 'FIDO2 key', lastLogin: hAgo(3), tenants: 'Via grant only', status: 'active', canRequestPhi: true, location: 'Kathmandu' },
  { id: 's7', name: 'Dr. Neha Joshi', email: 'neha.j@arclight.health', org: 'Arclight', role: 'Clinical AI', mfa: 'FIDO2 key', lastLogin: hAgo(20), tenants: 'Via grant only', status: 'active', canRequestPhi: true, location: 'Kathmandu' },
  { id: 's13', name: 'Anjali Menon', email: 'anjali.m@arclight.health', org: 'Arclight', role: 'Security', mfa: 'FIDO2 key', lastLogin: mAgo(44), tenants: 'Audit read-only', status: 'active', canRequestPhi: false, location: 'Bengaluru' },
  { id: 's8', name: 'Rohan Shrestha', email: 'rohan@secondoption.health', org: 'SOH', role: 'Hospital Onboarding', mfa: 'FIDO2 key', lastLogin: mAgo(14), tenants: 'All (config only)', status: 'active', canRequestPhi: false, location: 'Kathmandu' },
  { id: 's9', name: 'Bishal Thapa', email: 'bishal.t@secondoption.health', org: 'SOH', role: 'Customer Success', mfa: 'Authenticator app', lastLogin: mAgo(26), tenants: 'Himal Care, Narayani, Koshi, Terai', status: 'active', canRequestPhi: false, location: 'Pokhara' },
  { id: 's10', name: 'Sneha Kulkarni', email: 'sneha.k@secondoption.health', org: 'SOH', role: 'Customer Success', mfa: 'Authenticator app', lastLogin: hAgo(7), tenants: 'India tenants, Lumbini, Lakeview', status: 'active', canRequestPhi: false, location: 'Pune' },
  { id: 's11', name: 'Tanvir Rahman', email: 'tanvir.r@secondoption.health', org: 'SOH', role: 'Customer Success', mfa: 'Not enrolled', lastLogin: hAgo(2), tenants: 'Dhaka Heart', status: 'active', canRequestPhi: false, location: 'Dhaka' },
  { id: 's12', name: 'Fatima Al-Hashimi', email: 'fatima.h@secondoption.health', org: 'SOH', role: 'Customer Success', mfa: 'FIDO2 key', lastLogin: hAgo(30), tenants: 'Al Noor', status: 'active', canRequestPhi: false, location: 'Dubai' },
  { id: 's3', name: 'Ritu Sharma', email: 'ritu.s@secondoption.health', org: 'SOH', role: 'Support L1', mfa: 'Authenticator app', lastLogin: hAgo(2), tenants: 'All (config only)', status: 'active', canRequestPhi: false, location: 'Kathmandu' },
  { id: 's14', name: 'Nikhil Rao', email: 'nikhil.r@secondoption.health', org: 'SOH', role: 'Support L1', mfa: 'Not enrolled', lastLogin: dAgo(41), tenants: '—', status: 'suspended', canRequestPhi: false, location: 'Kathmandu' },
  { id: 's15', name: 'Sabin Lama', email: 'sabin.l@arclight.health', org: 'Arclight', role: 'Support L2', mfa: 'Not enrolled', lastLogin: dAgo(0), tenants: '—', status: 'invited', canRequestPhi: false, location: 'Kathmandu' },
]
export async function staff() { await lat(400, 700); return clone(STAFF) }
export async function updateStaff(id: string, patch: Partial<Staff>) { await lat(500, 800); STAFF = STAFF.map((s) => s.id === id ? { ...s, ...patch } : s); return clone(STAFF.find((s) => s.id === id)!) }
export async function inviteStaff(s: Pick<Staff, 'name' | 'email' | 'role' | 'org'>) { await lat(600, 900); const n: Staff = { ...s, id: `s${STAFF.length + 20}`, mfa: 'Not enrolled', lastLogin: new Date().toISOString(), tenants: '—', status: 'invited', canRequestPhi: false, location: '—' }; STAFF = [...STAFF, n]; return clone(n) }

/** Generic fake mutation for actions that only need latency and a toast. */
export async function fakeCall<T = void>(ms = 800, value?: T) { await sleep(ms); return value as T }
