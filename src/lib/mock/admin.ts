// Admin-area mock data & fake calls (Team, Organisation, Branding, Audit, Knowledge).
// Everything is fictional. In-memory, persistent for the session.

import { PROVIDERS, ORG, type AuditEvent } from '../data'
import { sleep } from '../utils'

const lat = (min = 300, max = 800) => sleep(min + Math.random() * (max - min))
const rid = (p: string) => `${p}${Math.random().toString(36).slice(2, 8)}`
const clone = <T,>(v: T): T => structuredClone(v)
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString()

// ---------------------------------------------------------------------------
// Team & providers
// ---------------------------------------------------------------------------
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export type Weekday = (typeof WEEKDAYS)[number]

export interface LocationService {
  locationId: string
  enabled: boolean
  services: { name: string; mode: 'video' | 'in-person' | 'text'; duration: number; fee: number; enabled: boolean }[]
  days: Weekday[]
  hours: string
}
export interface ProviderProfile {
  providerId: string
  bio: string
  education: string[]
  languages: string[]
  fee: number
  registration: string
  locations: LocationService[]
  unavailability: { id: string; from: string; to: string; reason: string }[]
  listed: boolean
}

const servicesFor = (fee: number) => [
  { name: 'New consultation', mode: 'in-person' as const, duration: 20, fee, enabled: true },
  { name: 'Follow-up consultation', mode: 'in-person' as const, duration: 15, fee: Math.round(fee * 0.7), enabled: true },
  { name: 'Video consultation', mode: 'video' as const, duration: 15, fee, enabled: true },
  { name: 'Text consultation', mode: 'text' as const, duration: 0, fee: Math.round(fee * 0.5), enabled: true },
]

const profiles: Record<string, ProviderProfile> = Object.fromEntries(
  PROVIDERS.map((p, i) => {
    const home = ORG.locations.find((l) => l.name === p.location) ?? ORG.locations[0]
    const other = ORG.locations.find((l) => l.id !== home.id)!
    return [p.id, {
      providerId: p.id,
      bio: p.bio,
      education: [...p.education],
      languages: [...p.languages],
      fee: p.fee,
      registration: `NMC-${10420 + i * 377}`,
      listed: true,
      locations: [
        { locationId: home.id, enabled: true, services: servicesFor(p.fee), days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], hours: '09:00 – 17:00' },
        { locationId: other.id, enabled: i % 2 === 0, services: servicesFor(p.fee).slice(0, 2), days: ['Sat'], hours: '10:00 – 14:00' },
      ],
      unavailability: i === 0
        ? [{ id: 'un1', from: new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10), to: new Date(Date.now() + 13 * 86400000).toISOString().slice(0, 10), reason: 'ESC Congress — Barcelona' }]
        : [],
    } satisfies ProviderProfile]
  }),
)

let providerOrder = PROVIDERS.map((p) => p.id)

export const PERMISSIONS = [
  { id: 'phi', label: 'View PHI', hint: 'Patient charts, documents, vitals' },
  { id: 'notes', label: 'Edit clinical notes', hint: 'SOAP, progress notes, sign-off' },
  { id: 'rx', label: 'Prescribe', hint: 'e-Prescriptions, lab & pharmacy orders' },
  { id: 'billing', label: 'Billing', hint: 'Invoices, refunds, offline payments' },
  { id: 'reports', label: 'Reports', hint: 'Analytics & operational dashboards' },
  { id: 'settings', label: 'Settings', hint: 'Organisation, services, branding' },
  { id: 'ai', label: 'AI tools', hint: 'Scribe, coding, drafts, knowledge' },
  { id: 'export', label: 'Export data', hint: 'CSV / FHIR bulk export' },
  { id: 'contentDraft', label: 'Write content', hint: 'Draft patient education articles' },
  { id: 'contentApprove', label: 'Approve content', hint: 'Clinical sign-off, publish to patients' },
] as const
export type PermissionId = (typeof PERMISSIONS)[number]['id']

const roleMatrix: { role: string; users: number; system?: boolean; perms: Record<PermissionId, boolean> }[] = [
  { role: 'Provider', users: 86, system: true, perms: { phi: true, notes: true, rx: true, billing: false, reports: true, settings: false, ai: true, export: false, contentDraft: true, contentApprove: true } },
  { role: 'Nurse', users: 142, perms: { phi: true, notes: true, rx: false, billing: false, reports: false, settings: false, ai: true, export: false, contentDraft: true, contentApprove: false } },
  { role: 'Concierge', users: 18, perms: { phi: true, notes: false, rx: false, billing: false, reports: false, settings: false, ai: true, export: false, contentDraft: false, contentApprove: false } },
  { role: 'Front desk', users: 34, perms: { phi: false, notes: false, rx: false, billing: true, reports: false, settings: false, ai: false, export: false, contentDraft: false, contentApprove: false } },
  { role: 'Billing', users: 12, perms: { phi: false, notes: false, rx: false, billing: true, reports: true, settings: false, ai: false, export: true, contentDraft: false, contentApprove: false } },
  { role: 'Practice admin', users: 6, system: true, perms: { phi: false, notes: false, rx: false, billing: true, reports: true, settings: true, ai: true, export: true, contentDraft: true, contentApprove: false } },
]

const signature = {
  hasSignature: true,
  name: 'Dr. Ananya Sharma',
  style: 'typed' as 'typed' | 'drawn' | 'uploaded',
  docs: { prescriptions: true, soap: true, referrals: true, sickNotes: true, labOrders: false, discharge: true, consent: true, invoices: false } as Record<string, boolean>,
  pin: true,
}

export const adminApi = {
  async providerOrder() {
    await lat(200, 400)
    return [...providerOrder]
  },
  async saveProviderOrder(order: string[]) {
    await lat(400, 700)
    providerOrder = [...order]
    return { ok: true }
  },
  async providerProfile(pid: string) {
    await lat()
    return clone(profiles[pid])
  },
  async saveProviderProfile(p: ProviderProfile) {
    await lat(600, 1000)
    profiles[p.providerId] = clone(p)
    return clone(p)
  },
  async roles() {
    await lat()
    return clone(roleMatrix)
  },
  async saveRoles(r: typeof roleMatrix) {
    await lat(600, 900)
    roleMatrix.splice(0, roleMatrix.length, ...clone(r))
    return { ok: true, savedAt: new Date().toISOString() }
  },
  async signatureSettings() {
    await lat()
    return clone(signature)
  },
  async saveSignature(s: typeof signature) {
    await lat(600, 900)
    Object.assign(signature, clone(s))
    return { ok: true }
  },
  async resendInvite(_email: string) {
    await lat(500, 800)
    return { ok: true }
  },
  async reset2fa(_email: string) {
    await lat(500, 800)
    return { ok: true }
  },

  // -------------------------------------------------------------------------
  // Branding & website
  // -------------------------------------------------------------------------
  async verifyDomain(domain: string) {
    await lat(1400, 2200)
    return { domain, cname: 'ok', txt: 'ok', ssl: 'issued', checkedAt: new Date().toISOString() }
  },
  async publishPage(_id: string) {
    await lat(600, 1000)
    return { ok: true, at: new Date().toISOString() }
  },
  async createApiKey(name: string, scope: string) {
    await lat(700, 1100)
    const raw = 'sk_live_' + Array.from({ length: 32 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('')
    const key = { id: rid('key'), name, scope, prefix: raw.slice(0, 12), last4: raw.slice(-4), created: new Date().toISOString(), lastUsed: '', status: 'active' as const }
    apiKeys.unshift(key)
    return { key: clone(key), secret: raw }
  },
  async apiKeys() {
    await lat()
    return clone(apiKeys)
  },
  async revokeApiKey(id: string) {
    await lat(500, 800)
    const k = apiKeys.find((x) => x.id === id)
    if (k) k.status = 'revoked'
    return clone(apiKeys)
  },
  async testWebhook(_url: string) {
    await lat(800, 1300)
    return { status: 200, ms: 142 + Math.floor(Math.random() * 80) }
  },

  // -------------------------------------------------------------------------
  // Audit
  // -------------------------------------------------------------------------
  async compliance() {
    await lat()
    return clone(COMPLIANCE)
  },
  async aiGovernance() {
    await lat()
    return clone(AI_GOVERNANCE)
  },

  // -------------------------------------------------------------------------
  // Knowledge
  // -------------------------------------------------------------------------
  async knowledgeSources() {
    await lat()
    return clone(sources)
  },
  async uploadSource(name: string, collection: string) {
    await lat(300, 500)
    const s: KnowledgeSource = { id: rid('ks'), title: name.replace(/\.[a-z]+$/i, ''), collection, pages: 8 + Math.floor(Math.random() * 40), updated: new Date().toISOString(), status: 'indexing', owner: 'Anil Basnet', version: 'v1' }
    sources.unshift(s)
    return clone(s)
  },
  async markIndexed(id: string) {
    const s = sources.find((x) => x.id === id)
    if (s) s.status = 'indexed'
    return clone(sources)
  },
  async knowledgeFeedback(_msgId: string, _up: boolean) {
    await lat(200, 400)
    return { ok: true }
  },
}

// ---------------------------------------------------------------------------
// Branding / website / API data (static)
// ---------------------------------------------------------------------------
export const BRAND_PRESETS = [
  { name: 'Meridian teal', color: '#0e7c86' },
  { name: 'Royal blue', color: '#1d4ed8' },
  { name: 'Hospital green', color: '#15803d' },
  { name: 'Indigo', color: '#4f46e5' },
  { name: 'Crimson', color: '#be123c' },
  { name: 'Plum', color: '#9333ea' },
  { name: 'Amber', color: '#b45309' },
  { name: 'Slate', color: '#334155' },
]

export const WEBSITE_PAGES = [
  { id: 'pg1', title: 'Home', path: '/', status: 'published', updated: daysAgo(2), views: 48210 },
  { id: 'pg2', title: 'Doctors', path: '/doctors', status: 'published', updated: daysAgo(1), views: 31877 },
  { id: 'pg3', title: 'Services', path: '/services', status: 'published', updated: daysAgo(6), views: 18402 },
  { id: 'pg4', title: 'Locations', path: '/locations', status: 'published', updated: daysAgo(14), views: 9620 },
  { id: 'pg5', title: 'Blog', path: '/blog', status: 'draft', updated: daysAgo(0), views: 0 },
]

export const BANNERS = [
  { id: 'bn1', title: 'Heart health month — free ECG with every cardiology video consult', cta: 'Book a cardiologist', active: true, from: '1 Nov', to: '30 Nov', tone: 'brand' as const },
  { id: 'bn2', title: 'Same-day video visits with Internal Medicine, 7 days a week', cta: 'See available slots', active: true, from: 'Always', to: '', tone: 'ai' as const },
  { id: 'bn3', title: 'Dashain & Tihar opening hours across all campuses', cta: 'View hours', active: false, from: '10 Oct', to: '3 Nov', tone: 'amber' as const },
]

export const TRAFFIC = Array.from({ length: 14 }, (_, i) => {
  const d = new Date(Date.now() - (13 - i) * 86400000)
  const base = 3200 + Math.round(Math.sin(i / 2) * 420) + i * 85
  return { day: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), visitors: base, bookings: Math.round(base * 0.046) }
})

export const LANGUAGES = [
  { code: 'en', name: 'English', native: 'English', completion: 100, default: true, enabled: true },
  { code: 'ne', name: 'Nepali', native: 'नेपाली', completion: 96, enabled: true },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', completion: 92, enabled: true },
  { code: 'bn', name: 'Bengali', native: 'বাংলা', completion: 71, enabled: false },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்', completion: 64, enabled: false },
  { code: 'ar', name: 'Arabic', native: 'العربية', completion: 38, enabled: false },
]

type ApiKey = { id: string; name: string; scope: string; prefix: string; last4: string; created: string; lastUsed: string; status: 'active' | 'revoked' }
const apiKeys: ApiKey[] = [
  { id: 'key1', name: 'HIS integration (production)', scope: 'Read & write', prefix: 'sk_live_4f9a', last4: 'x2Qe', created: daysAgo(182), lastUsed: new Date(Date.now() - 4 * 60000).toISOString(), status: 'active' },
  { id: 'key2', name: 'LIS — Lab results push', scope: 'Write: results', prefix: 'sk_live_88cd', last4: 'mL0p', created: daysAgo(96), lastUsed: new Date(Date.now() - 38 * 60000).toISOString(), status: 'active' },
  { id: 'key3', name: 'BI warehouse export', scope: 'Read only', prefix: 'sk_live_2b11', last4: 'u7Rt', created: daysAgo(41), lastUsed: daysAgo(1), status: 'active' },
  { id: 'key4', name: 'Legacy kiosk', scope: 'Read only', prefix: 'sk_live_09ee', last4: 'aa91', created: daysAgo(420), lastUsed: daysAgo(77), status: 'revoked' },
]

export const RATE_LIMITS = [
  { plan: 'Starter', rpm: 120, burst: 240, daily: '50k', webhooks: 5 },
  { plan: 'Growth', rpm: 600, burst: 1200, daily: '500k', webhooks: 25 },
  { plan: 'Enterprise', rpm: 3000, burst: 6000, daily: 'Unlimited', webhooks: 'Unlimited', current: true },
]

export const WEBHOOKS = [
  { id: 'wh1', url: 'https://his.meridianhospital.health/hooks/soh', events: ['appointment.created', 'appointment.cancelled', 'encounter.signed'], status: 'healthy', success: 99.98 },
  { id: 'wh2', url: 'https://erp.meridianhospital.health/api/payments', events: ['invoice.paid', 'invoice.refunded'], status: 'healthy', success: 100 },
  { id: 'wh3', url: 'https://alerts.meridianhospital.health/rpm', events: ['rpm.alert.critical'], status: 'degraded', success: 97.2 },
]

// ---------------------------------------------------------------------------
// Audit enrichment
// ---------------------------------------------------------------------------
const hex = (seed: string, len = 64) => {
  let h = 2166136261
  let out = ''
  for (let i = 0; out.length < len; i++) {
    h ^= seed.charCodeAt(i % seed.length) + i
    h = Math.imul(h, 16777619) >>> 0
    out += h.toString(16).padStart(8, '0')
  }
  return out.slice(0, len)
}

export function auditHash(ev: AuditEvent, prev?: AuditEvent) {
  return { hash: hex(ev.id + ev.at + ev.action), prev: prev ? hex(prev.id + prev.at + prev.action) : '0'.repeat(64) }
}

export type AuditCategory = 'all' | 'ai' | 'phi' | 'export' | 'sharing'
export function auditCategory(ev: AuditEvent): AuditCategory[] {
  const c: AuditCategory[] = ['all']
  if (ev.ai) c.push('ai')
  if (/patient|encounter|rpm|rx|document|consult|chart/i.test(ev.resource + ev.action)) c.push('phi')
  if (ev.outcome === 'exported') c.push('export')
  if (ev.outcome === 'shared') c.push('sharing')
  return c
}

export function explainability(ev: AuditEvent) {
  const m = ev.model ?? ''
  if (m.startsWith('Scribe'))
    return {
      input: 'Ambient audio transcript (6m 42s, 2 speakers, consent captured 10:31) + chart context: HFrEF, EF 35%, sacubitril/valsartan, furosemide 40 mg OD, weight +2.1 kg in 5 days.',
      version: 'scribe-3.2.1 · 2025-10-14 · temperature 0.2 · ap-south-1',
      output: 'S: 3 days of exertional dyspnoea, 2-pillow orthopnoea, bilateral ankle oedema; high-salt meal Saturday.\nA: Acute-on-chronic HFrEF decompensation, likely dietary sodium.\nP: Furosemide 40 mg → 80 mg OD × 5 days; U&E in 48 h; review in 72 h.',
      decision: 'Accepted with modifications',
      diff: [
        { type: 'del' as const, text: 'Furosemide 40 mg → 80 mg OD × 5 days' },
        { type: 'add' as const, text: 'Furosemide 40 mg → 80 mg OD × 3 days, then reassess weight' },
        { type: 'add' as const, text: 'Daily weights logged via RPM; escalate if > 1 kg/day' },
      ],
      confidence: 0.91,
    }
  if (m.startsWith('Coder'))
    return {
      input: 'Signed assessment & plan text from encounter; problem list; payer: self-pay.',
      version: 'coder-2.1.4 · ICD-10-CM 2025 · CPT 2025',
      output: ev.outcome === 'rejected' ? 'Suggested R60.0 Localized oedema (confidence 0.62)' : 'Suggested I50.22 Chronic systolic (congestive) heart failure (confidence 0.94)',
      decision: ev.outcome === 'rejected' ? 'Rejected — symptom code redundant with I50.x' : 'Accepted without edits',
      diff: [],
      confidence: ev.outcome === 'rejected' ? 0.62 : 0.94,
    }
  if (m.startsWith('Sentinel'))
    return {
      input: 'RPM stream: weight 5-day trend, resting HR 7-day trend, step count, SpO₂ nightly minimum.',
      version: 'sentinel-1.4.0 · gradient-boosted risk model · AUROC 0.87 (validation)',
      output: 'Predicted 30-day decompensation risk 0.72 → CRITICAL. Drivers: weight +2.1 kg/5d, HR +10 bpm, steps −38%.',
      decision: 'Acknowledged by Grace Thomas, escalated to Dr. Sharma',
      diff: [],
      confidence: 0.72,
    }
  if (m.startsWith('Reply'))
    return {
      input: 'Patient message thread (3 messages) + current medication list.',
      version: 'reply-2.0.3 · safety filter v5',
      output: 'Thanks for letting me know. This is not unusual with a new cream, but please share a photo so I can take a closer look.',
      decision: 'Edited before sending',
      diff: [
        { type: 'del' as const, text: 'This is not unusual with a new cream' },
        { type: 'add' as const, text: 'Mild redness can happen in the first week' },
        { type: 'add' as const, text: 'Stop the cream if blistering appears and message me' },
      ],
      confidence: 0.84,
    }
  return {
    input: 'Uploaded image (JPEG, 2.1 MB) of laboratory report, OCR + table extraction.',
    version: (m || 'extract') + ' · OCR layout model 2025-09',
    output: '14 values extracted: LDL 142 mg/dL, HDL 38 mg/dL, TG 210 mg/dL, Total cholesterol 228 mg/dL …',
    decision: 'Values reviewed and filed to chart',
    diff: [],
    confidence: 0.88,
  }
}

const COMPLIANCE = [
  { id: 'hipaa', name: 'HIPAA', body: 'Security & Privacy Rules, BAA in place with all sub-processors', status: 'compliant', score: 100, lastAudit: daysAgo(41), controls: '164 / 164 controls' },
  { id: 'gdpr', name: 'GDPR', body: 'Lawful basis, DSAR workflow, DPO appointed, EU SCCs', status: 'compliant', score: 98, lastAudit: daysAgo(63), controls: '57 / 58 controls' },
  { id: 'nhid', name: 'NHID standards', body: 'National Health ID consent artefacts, FHIR R4 exchange', status: 'compliant', score: 100, lastAudit: daysAgo(12), controls: 'Certified · v2.3' },
  { id: 'wcag', name: 'WCAG 2.1 AA', body: 'Patient portal & mobile apps — automated + manual audit', status: 'in-review', score: 94, lastAudit: daysAgo(5), controls: '47 / 50 criteria' },
]

const AI_GOVERNANCE = {
  weeks: Array.from({ length: 8 }, (_, i) => ({ week: `W${i + 40}`, accepted: 78 + (i % 3) * 2 + Math.round(i / 2), modified: 16 - Math.round(i / 3), rejected: 6 - (i % 2) })),
  models: [
    { name: 'Scribe v3.2', use: 'SOAP notes', calls: 3482, accept: 0.87, drift: 'stable' },
    { name: 'Coder v2.1', use: 'ICD-10 / CPT', calls: 5120, accept: 0.91, drift: 'stable' },
    { name: 'Reply v2.0', use: 'Text consult drafts', calls: 1904, accept: 0.79, drift: 'stable' },
    { name: 'Sentinel v1.4', use: 'RPM risk', calls: 41220, accept: 0.83, drift: 'watch' },
    { name: 'Extract v1.8', use: 'Document OCR', calls: 2210, accept: 0.95, drift: 'stable' },
  ],
}

export const RETENTION = [
  { data: 'Clinical records (adults)', period: '10 years after last encounter', basis: 'National medical records regulation', action: 'Archive → cold storage' },
  { data: 'Clinical records (minors)', period: 'Until age 25 or 10 years', basis: 'Paediatric record rule', action: 'Archive → cold storage' },
  { data: 'Video consult recordings', period: '90 days (opt-in only)', basis: 'Patient consent', action: 'Hard delete' },
  { data: 'Ambient audio (AI Scribe)', period: 'Deleted after note signed', basis: 'Data minimisation', action: 'Hard delete' },
  { data: 'Audit logs', period: '7 years, immutable', basis: 'HIPAA §164.316', action: 'WORM storage' },
  { data: 'Billing & invoices', period: '8 years', basis: 'Tax law', action: 'Archive' },
]

// ---------------------------------------------------------------------------
// Knowledge
// ---------------------------------------------------------------------------
export interface KnowledgeSource { id: string; title: string; collection: string; pages: number; updated: string; status: 'indexed' | 'indexing' | 'stale'; owner: string; version: string }
export const COLLECTIONS = [
  { id: 'Clinical pathways', icon: 'route', color: '#0e7c86' },
  { id: 'SOPs', icon: 'list', color: '#6d5dfc' },
  { id: 'Formulary', icon: 'pill', color: '#f5a524' },
  { id: 'HR policies', icon: 'users', color: '#94a3b8' },
]
const sources: KnowledgeSource[] = [
  { id: 'ks1', title: 'Heart Failure Outpatient Pathway v4', collection: 'Clinical pathways', pages: 34, updated: daysAgo(18), status: 'indexed', owner: 'Dr. Ananya Sharma', version: 'v4.0' },
  { id: 'ks2', title: 'RPM Escalation SOP', collection: 'SOPs', pages: 9, updated: daysAgo(7), status: 'indexed', owner: 'Grace Thomas', version: 'v2.3' },
  { id: 'ks3', title: 'Clinical Governance Handbook 2025', collection: 'SOPs', pages: 112, updated: daysAgo(64), status: 'indexed', owner: 'Quality office', version: '2025.1' },
  { id: 'ks4', title: 'Medication Safety Policy', collection: 'Formulary', pages: 46, updated: daysAgo(29), status: 'indexed', owner: 'Pharmacy & Therapeutics', version: 'v6' },
  { id: 'ks5', title: 'Hospital Formulary 2025–26', collection: 'Formulary', pages: 288, updated: daysAgo(3), status: 'indexed', owner: 'Pharmacy & Therapeutics', version: '2025.4' },
  { id: 'ks6', title: 'Sepsis Recognition & Bundle', collection: 'Clinical pathways', pages: 18, updated: daysAgo(122), status: 'stale', owner: 'Critical care', version: 'v3.1' },
  { id: 'ks7', title: 'Gestational Diabetes Pathway', collection: 'Clinical pathways', pages: 22, updated: daysAgo(40), status: 'indexed', owner: 'Dr. Kabir Joshi', version: 'v2' },
  { id: 'ks8', title: 'Leave & On-call Policy', collection: 'HR policies', pages: 14, updated: daysAgo(90), status: 'indexed', owner: 'Human resources', version: '2025' },
  { id: 'ks9', title: 'Telemedicine Consent & Identity SOP', collection: 'SOPs', pages: 11, updated: daysAgo(21), status: 'indexed', owner: 'Compliance', version: 'v1.6' },
]

export const SOURCE_EXCERPTS: Record<string, { before: string; highlight: string; after: string }> = {
  'Heart Failure Outpatient Pathway v4': {
    before: '3.2 Diuretic escalation in the ambulatory setting. Patients with known HFrEF presenting with ≥ 2 kg weight gain over 3–5 days, worsening NYHA class or new peripheral oedema, and without red-flag features, may be managed as outpatients. ',
    highlight: 'Double the current oral loop-diuretic dose for 3–5 days. Check serum creatinine and potassium within 48–72 hours and arrange clinical review (video or in-person) within 72 hours.',
    after: ' Where the patient is enrolled in remote monitoring, daily weights should be reviewed by the RPM nurse and escalated per the RPM Escalation SOP. Document the shared plan in the encounter note.',
  },
  'RPM Escalation SOP': {
    before: 'Weight-gain thresholds. Alerts are generated automatically from connected scales. ',
    highlight: 'A gain of > 1 kg in 24 hours or > 2 kg in 5 days triggers a CRITICAL alert requiring nurse triage within 2 hours and physician notification.',
    after: ' Escalate to emergency care if SpO₂ < 92%, dyspnoea at rest, or chest pain is reported. All acknowledgements are logged to the audit trail.',
  },
  'Clinical Governance Handbook 2025': {
    before: '1.4 Use of internal guidance. ',
    highlight: 'Clinicians must confirm indications and contraindications against the patient record and document shared decision-making for any deviation from pathway.',
    after: ' Pathway owners review content annually; superseded versions remain available read-only for audit.',
  },
  'Medication Safety Policy': {
    before: 'High-alert medicines include anticoagulants, insulin, concentrated electrolytes and opioids. ',
    highlight: 'Independent double-check is required before administration, and dose changes must be communicated to the patient in writing.',
    after: ' Pharmacy reviews all high-alert prescriptions within 4 hours of signing.',
  },
}

export const SUGGESTED_PROMPTS = [
  { title: 'Outpatient diuretic escalation', prompt: 'What is our protocol for escalating furosemide in outpatient heart failure decompensation?' },
  { title: 'RPM weight thresholds', prompt: 'At what weight gain does RPM trigger a critical heart failure alert?' },
  { title: 'High-alert medicines', prompt: 'Which medicines need an independent double-check before administration?' },
  { title: 'Telemedicine consent', prompt: 'What identity checks are required before a first video consultation?' },
]
