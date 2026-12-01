// Audit & compliance — rich seeded history (fictional), merged in the UI with the
// live session events from api.audit(). Everything relative to page load.
import type { AuditEvent } from '../data'
import { PATIENTS, PROVIDERS, TEAM } from '../data'
import { OPERATOR, ROLE_USER, VENDOR, type Role } from '../hooks'
import { sleep } from '../utils'

export type AuditCat = 'phi' | 'login' | 'admin' | 'export' | 'breakglass' | 'support' | 'ai' | 'system'
export type Flag = 'impossible-travel' | 'after-hours' | 'vip' | 'bulk' | 'no-relationship' | 'brute-force' | 'no-mfa'

export interface AuditX {
  id: string
  at: string
  actor: string
  role: string
  dept?: string
  action: string
  resource: string
  outcome: string
  ip: string
  cat: AuditCat
  ai?: boolean
  model?: string
  patient?: { name: string; mrn: string; vip?: boolean }
  reason?: string
  geo?: string
  device?: string
  mfa?: string
  session?: string
  diff?: { field: string; before: string; after: string }[]
  flags?: Flag[]
  anomalyId?: string
  records?: number
  destination?: string
  detail?: string
  /** Happened in this demo session (api.audit() or an action on these pages). */
  live?: boolean
  quiet?: boolean
  /** Which organisation the actor belongs to. Undefined = the hospital. */
  org?: 'vendor' | 'operator'
}

const T0 = Date.now()
const m = (n: number) => new Date(T0 - n * 60e3).toISOString()
const dAt = (days: number, hh: number, mm = 0) => { const d = new Date(T0 - days * 86400e3); d.setHours(hh, mm, Math.floor(mm * 0.7) % 60, 0); return Math.min(d.getTime(), T0 - 60e3) }

function rng(seed: number) {
  let a = seed >>> 0
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const r = rng(20261127)
const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)]
const int = (lo: number, hi: number) => Math.floor(lo + r() * (hi - lo + 1))
export function fnvHex(seed: string, len = 64) {
  let h = 2166136261
  let out = ''
  for (let i = 0; out.length < len; i++) { h ^= seed.charCodeAt(i % seed.length) + i; h = Math.imul(h, 16777619) >>> 0; out += h.toString(16).padStart(8, '0') }
  return out.slice(0, len)
}

// ---------------------------------------------------------------------------
// Who is acting right now (mirrors the signed-in demo role)
const ROLE_META: Record<string, [string, string]> = {
  superadmin: ['Vendor super-admin', '52.66.14.201'], operator: ['Network operator', '103.69.124.10'], callcentre: ['Contact-centre agent', '103.69.124.40'], management: ['Management', '10.12.1.4'], provider: ['Provider', '10.12.4.22'], admin: ['Practice Admin', '10.12.1.8'],
  team: ['Team User', '10.12.4.31'], concierge: ['Concierge', '10.12.6.14'], lab: ['Reference laboratory', '202.51.74.18'], pharmacy: ['Partner pharmacy', '202.51.80.41'], patient: ['Patient', '27.34.18.102'], family: ['Family manager', '27.34.18.102'], guest: ['Guest', '103.10.28.7'],
}
const orgOf = (r: Role): AuditX['org'] => (r === 'superadmin' ? 'vendor' : r === 'operator' || r === 'callcentre' ? 'operator' : undefined)
export function currentActor() {
  let role: Role = 'admin'
  try { role = (sessionStorage.getItem('soh.role') as Role) || 'admin' } catch { /* ignore */ }
  const u = ROLE_USER[role] ?? ROLE_USER.admin
  const [label, ip] = ROLE_META[role] ?? ROLE_META.admin
  return { actor: role === 'superadmin' ? `${u.name} (${VENDOR.short}, vendor)` : role === 'operator' || role === 'callcentre' ? `${u.name} (${OPERATOR.name})` : u.name, role: label, ip, org: orgOf(role) }
}

const session: AuditX[] = []
const subs = new Set<() => void>()
export function subscribeAudit(f: () => void) { subs.add(f); return () => { subs.delete(f) } }
export function pushAudit(p: Partial<AuditX> & { action: string; resource: string; cat: AuditCat; patientMrn?: string }) {
  const a = currentActor()
  const { patientMrn, ...rest } = p
  session.unshift({ id: `evx_${Math.random().toString(36).slice(2, 9)}`, at: new Date().toISOString(), outcome: 'success', ...a, device: 'Chrome 131 · macOS 15', geo: 'Kathmandu, NP', mfa: 'WebAuthn (passkey)', ...rest, patient: rest.patient ?? patientByMrn(patientMrn), live: true })
  subs.forEach((f) => f())
}

// ---------------------------------------------------------------------------
// Reference data
export const VIP_MRNS = ['MRN-204560', 'MRN-204402']
const pt = (i: number) => { const p = PATIENTS[i]; return { name: p.name, mrn: p.mrn, vip: VIP_MRNS.includes(p.mrn) } }
export const patientByMrn = (mrn?: string) => { const p = PATIENTS.find((x) => x.mrn === mrn); return p ? { name: p.name, mrn: p.mrn, vip: VIP_MRNS.includes(p.mrn) } : undefined }

const STAFF = [
  ...TEAM.filter((t) => t.status === 'active').map((t) => ({ name: t.name, role: t.role, dept: t.dept })),
  ...PROVIDERS.filter((p) => !TEAM.some((t) => t.name === p.name)).slice(0, 5).map((p) => ({ name: p.name, role: 'Provider', dept: p.department })),
  { name: 'Sabina Lama', role: 'Nursing manager', dept: 'Nursing' }, { name: 'Ramesh Khadka', role: 'Finance controller', dept: 'Finance' },
]
const clinicians = STAFF.filter((s) => ['Provider', 'Nurse', 'Nursing manager'].includes(s.role))
const IPS: Record<string, string> = {}
const ipOf = (name: string) => (IPS[name] ??= `10.12.${int(1, 9)}.${int(10, 60)}`)
const DEVICES = ['Chrome 131 · macOS 15', 'Edge 131 · Windows 11 (CARD-WS-04)', 'Chrome 131 · Windows 11 (OPD-WS-12)', 'SOH Care iOS 4.12', 'Safari · iPadOS 18', 'Firefox 133 · Ubuntu 24.04']
const MFA = ['WebAuthn (passkey)', 'TOTP authenticator', 'Push (SOH Authenticator)', 'SMS OTP']
const GEOS = ['Kathmandu, NP', 'Kathmandu, NP', 'Lalitpur, NP', 'Bhaktapur, NP', 'Pokhara, NP']
const REASONS = ['Treatment — scheduled visit', 'Treatment — results review', 'Care coordination — referral', 'Treatment — RPM alert triage', 'Billing — invoice query', 'Treatment — text consult reply']

// ---------------------------------------------------------------------------
// Seeded history (≈30 days)
function seed(): AuditX[] {
  const out: AuditX[] = []
  let n = 0
  const add = (e: Omit<AuditX, 'id'>) => out.push({ id: `evh_${(++n).toString().padStart(4, '0')}`, ...e })

  for (let day = 0; day < 30; day++) {
    const per = day === 0 ? 14 : int(8, 13)
    for (let k = 0; k < per; k++) {
      const hh = int(7, 19), mm = int(0, 59)
      const t = dAt(day, hh, mm)
      if (day === 0 && t > T0 - 20 * 60e3) continue
      const at = new Date(t).toISOString()
      const roll = r()
      const s = roll < 0.45 ? pick(clinicians) : pick(STAFF)
      const ip = ipOf(s.name)
      if (roll < 0.42) {
        const p = int(0, PATIENTS.length - 1)
        if (VIP_MRNS.includes(PATIENTS[p].mrn) && !['Dr. Priya Nair', 'Dr. Arjun Thapa'].includes(s.name)) continue
        add({ at, actor: s.name, role: s.role, dept: s.dept, action: pick(['Viewed patient chart', 'Viewed lab results', 'Viewed medication list', 'Opened encounter note', 'Viewed RPM timeline']), resource: `Patient · ${PATIENTS[p].name}`, patient: pt(p), outcome: 'viewed', ip, cat: 'phi', reason: pick(REASONS), device: pick(DEVICES.slice(0, 3)), geo: 'On-premises (Central Campus)' })
      } else if (roll < 0.62) {
        add({ at: new Date(t - 3600e3 * int(0, 2)).toISOString(), actor: s.name, role: s.role, dept: s.dept, action: 'Signed in', resource: 'Care Console', outcome: 'success', ip, cat: 'login', mfa: s.name === 'Manoj Pillai' ? 'None (not enrolled)' : pick(MFA), device: pick(DEVICES), geo: pick(GEOS), session: `ses_${fnvHex(at + s.name, 12)}`, flags: s.name === 'Manoj Pillai' ? ['no-mfa'] : undefined })
      } else if (roll < 0.66) {
        add({ at, actor: s.name, role: s.role, dept: s.dept, action: 'Sign-in failed — wrong password', resource: 'Care Console', outcome: 'failed', ip, cat: 'login', mfa: '—', device: pick(DEVICES), geo: pick(GEOS) })
      } else if (roll < 0.8) {
        const f = pick(['Scribe v3.2', 'Coder v2.1', 'Reply v2.0', 'Extract v1.8', 'Sentinel v1.4'])
        const prov = pick(clinicians.filter((c) => c.role === 'Provider'))
        const p = int(0, 11)
        const o = pick(['accepted', 'accepted', 'accepted', 'modified', 'modified', 'rejected'])
        const what = f.startsWith('Scribe') ? 'AI SOAP note' : f.startsWith('Coder') ? `ICD-10 ${pick(['I50.22', 'E11.65', 'I10', 'J44.1', 'N18.31'])}` : f.startsWith('Reply') ? 'AI reply draft' : f.startsWith('Extract') ? 'extracted lab values' : 'RPM risk alert'
        add({ at, actor: prov.name, role: 'Provider', dept: prov.dept, action: `${o === 'accepted' ? 'Accepted' : o === 'modified' ? 'Modified & accepted' : 'Rejected'} ${what}`, resource: `Encounter · ${PATIENTS[p].name}`, patient: pt(p), ai: true, model: f, outcome: o, ip: ipOf(prov.name), cat: 'ai' })
      } else if (roll < 0.86) {
        add({ at, actor: 'System', role: 'Scheduler', action: pick(['Nightly retention job — 1,204 video recordings hard-deleted', 'Audit log segment sealed to WORM storage', 'Backup snapshot verified (restore test)', 'Hash chain anchored to timestamp authority']), resource: pick(['Retention policy', 'Audit store', 'Backups', 'Integrity']), outcome: 'success', ip: '—', cat: 'system' })
      } else if (roll < 0.93) {
        add({ at, actor: s.name, role: s.role, dept: s.dept, action: pick(['Exported appointment report (CSV)', 'Exported billing summary (XLSX)', 'Printed discharge summary', 'Shared records via National Health ID']), resource: pick(['Reports', 'Billing', 'Patient · ' + PATIENTS[int(0, 11)].name]), outcome: 'exported', ip, cat: 'export', records: int(1, 420), destination: pick(['Browser download', 'Printer OPD-PR-2', 'NHID gateway']) })
      } else {
        add({ at, actor: 'Anil Basnet', role: 'Practice admin', dept: 'Administration', action: pick(['Updated provider schedule template', 'Invited team member', 'Changed clinic opening hours', 'Updated service price list']), resource: 'Organisation settings', outcome: 'success', ip: '10.12.1.8', cat: 'admin', diff: [{ field: 'version', before: `v${int(10, 40)}`, after: `v${int(41, 60)}` }] })
      }
    }
  }

  // --- Configuration changes with real diffs
  const cfg: [number, string, string, { field: string; before: string; after: string }[]][] = [
    [160, 'Changed 2FA policy', 'Security · Authentication', [{ field: 'mfa.required', before: 'optional', after: 'required for all staff' }, { field: 'mfa.grace_period_days', before: '14', after: '7' }]],
    [60 * 26, 'Shortened idle session timeout', 'Security · Sessions', [{ field: 'session.idle_timeout', before: '30 min', after: '15 min' }]],
    [60 * 50, 'Granted permission to role', 'Roles · Billing', [{ field: 'permissions', before: 'billing.view, billing.edit', after: 'billing.view, billing.edit, reports.export' }]],
    [60 * 75, 'Rotated payment gateway secret', 'Settings · Payments · Khalti', [{ field: 'khalti.secret_key', before: 'live_secret_key_••••a91c', after: 'live_secret_key_••••07fe' }]],
    [60 * 98, 'Changed webhook endpoint', 'Settings · Webhooks · HIS', [{ field: 'url', before: 'https://his.internal/soh/hooks', after: 'https://his-gw.internal/hooks/soh/appointments' }, { field: 'events', before: 'appointment.*', after: 'appointment.*, lab.result.available' }]],
    [60 * 24 * 4, 'Created API key', 'Settings · API keys', [{ field: 'key', before: '—', after: 'kiosk-lobby-a (scopes: slots.read, checkin.write)' }, { field: 'rate_limit', before: '—', after: '600 req/min' }]],
    [60 * 24 * 6, 'Updated password policy', 'Security · Passwords', [{ field: 'min_length', before: '10', after: '12' }, { field: 'breached_password_check', before: 'off', after: 'on (k-anonymity)' }]],
    [60 * 24 * 9, 'Added IP allow-list range', 'Security · Network', [{ field: 'admin_console.allow', before: '10.12.0.0/16', after: '10.12.0.0/16, 10.40.8.0/24 (Lakeside VPN)' }]],
    [60 * 24 * 12, 'Changed retention period', 'Retention · Video recordings', [{ field: 'retention', before: '30 days', after: '90 days (opt-in only)' }]],
    [60 * 24 * 17, 'Renewed SAML signing certificate', 'Security · SSO (Azure AD)', [{ field: 'idp.cert.not_after', before: '2026-12-04', after: '2029-11-10' }, { field: 'idp.cert.sha256', before: '3F:9A:…:C1', after: 'B2:07:…:5E' }]],
    [60 * 24 * 21, 'Enabled AI feature for department', 'AI · Scribe · Endocrinology', [{ field: 'scribe.enabled', before: 'false', after: 'true' }, { field: 'human_review', before: 'required', after: 'required' }]],
  ]
  for (const [mins, action, resource, diff] of cfg)
    add({ at: m(mins), actor: 'Anil Basnet', role: 'Practice admin', dept: 'Administration', action, resource, outcome: 'success', ip: '10.12.1.8', cat: 'admin', diff, device: 'Chrome 131 · macOS 15', mfa: 'WebAuthn (passkey)', geo: 'Kathmandu, NP' })
  add({ at: m(60 * 24 * 3 + 40), actor: `Priya Nair (${VENDOR.short}, vendor)`, role: 'Vendor super-admin', org: 'vendor', action: 'Upgraded hospital to release 2026.11.2', resource: 'Platform · Release', outcome: 'success', ip: '52.66.14.201', cat: 'admin', diff: [{ field: 'release', before: '2026.10.4', after: '2026.11.2' }], detail: 'Change ticket CHG-3310 approved by hospital IT on ' + new Date(T0 - 5 * 86400e3).toDateString() })

  // --- Anomalies (behavioural model)
  const imran = pt(7)
  for (const [mins, what] of [[60 * 30 + 12, 'Viewed patient chart'], [60 * 30 + 9, 'Viewed medication list'], [60 * 30 + 4, 'Viewed imaging report']] as const)
    add({ at: m(mins), actor: 'Ravi Kumar', role: 'Concierge', dept: 'Care coordination', action: what, resource: `Patient · ${imran.name}`, patient: imran, outcome: 'viewed', ip: '10.12.6.40', cat: 'phi', reason: 'Care coordination — referral', device: 'Chrome 131 · Windows 11 (CC-WS-03)', geo: 'On-premises (Central Campus)', flags: ['vip', 'no-relationship'], anomalyId: 'AN-311' })
  add({ at: new Date(dAt(2, 23, 10)).toISOString(), actor: 'Manoj Pillai', role: 'Billing', dept: 'Finance', action: 'Opened 214 patient billing records in 42 minutes', resource: 'Billing · patient accounts (bulk)', outcome: 'viewed', ip: '27.34.70.15', cat: 'phi', reason: 'Billing — month-end reconciliation', device: 'Chrome 131 · Windows 10 (personal device)', geo: 'Kathmandu, NP (home ISP)', mfa: 'None (not enrolled)', flags: ['after-hours', 'bulk', 'no-mfa'], anomalyId: 'AN-309', records: 214 })
  add({ at: m(60 * 5 + 8), actor: 'Dr. Rohan Mehta', role: 'Provider', dept: 'Endocrinology', action: 'Signed in', resource: 'Care Console', outcome: 'success', ip: '10.12.5.17', cat: 'login', mfa: 'Push (SOH Authenticator)', device: 'Chrome 131 · macOS 15', geo: 'Kathmandu, NP', session: 'ses_7c1e09aa41f2' })
  add({ at: m(60 * 4 + 41), actor: 'Dr. Rohan Mehta', role: 'Provider', dept: 'Endocrinology', action: 'Sign-in blocked — impossible travel', resource: 'Care Console', outcome: 'denied', ip: '185.199.42.77', cat: 'login', mfa: 'Push denied by user', device: 'Chrome 129 · Windows 10', geo: 'Frankfurt, DE', flags: ['impossible-travel'], anomalyId: 'AN-312', detail: '6,140 km from previous sign-in 27 minutes earlier (would require 13,600 km/h). Conditional access blocked; user denied the push prompt and reset password.' })
  for (let k = 0; k < 7; k++)
    add({ at: m(60 * 9 + 30 - k), actor: 'grace.t@ (unverified)', role: 'Unknown', action: 'Sign-in failed — wrong password', resource: 'Care Console', outcome: 'failed', ip: '185.220.101.' + (30 + k), cat: 'login', mfa: '—', device: 'python-requests/2.32', geo: 'Tor exit node', flags: ['brute-force'], anomalyId: k === 0 ? 'AN-310' : undefined })
  add({ at: m(60 * 9 + 22), actor: 'System', role: 'Identity', action: 'Account temporarily locked (7 failures / 10 min)', resource: 'User · Grace Thomas', outcome: 'success', ip: '—', cat: 'login', detail: 'Lock released after 30 min; user notified by email and SMS' })

  // --- Break-glass
  add({ at: m(60 * 20 + 12), actor: 'Dr. Arjun Thapa', role: 'Provider', dept: 'Internal Medicine', action: 'Break-glass: emergency access to restricted record', resource: `Patient · ${PATIENTS[11].name}`, patient: pt(11), outcome: 'success', ip: '10.12.8.14', cat: 'breakglass', reason: 'Patient brought to ED unresponsive, SpO₂ 78%. Need COPD history, home O₂ settings and allergy list. No care relationship yet — registration pending.', device: 'Edge 131 · Windows 11 (ED-WS-01)', geo: 'On-premises (Central Campus)' })
  add({ at: m(60 * 2 + 50), actor: 'Grace Thomas', role: 'Nurse', dept: 'Cardiology', action: 'Break-glass: emergency access to restricted record', resource: `Patient · ${PATIENTS[5].name}`, patient: pt(5), outcome: 'success', ip: '10.12.4.30', cat: 'breakglass', reason: 'Inpatient transfer from Neurology this evening; anticoagulation status needed before IV cannulation. Attending neurologist paged twice, unreachable.', device: 'Edge 131 · Windows 11 (CARD-WS-04)', geo: 'On-premises (Heart Institute)' })
  add({ at: m(60 * 24 * 8 + 300), actor: 'Dr. Kabir Joshi', role: 'Provider', dept: 'Obstetrics & Gynecology', action: 'Break-glass: emergency access to restricted record', resource: `Patient · ${PATIENTS[1].name}`, patient: pt(1), outcome: 'success', ip: '10.12.7.21', cat: 'breakglass', reason: 'Obstetric emergency at Lakeside; antenatal records held under maternity privacy restriction.', device: 'SOH Care iOS 4.12', geo: 'Lakeside Clinic' })

  // --- Exports with approvals
  add({ at: m(60 * 6 + 30), actor: 'Anil Basnet', role: 'Practice admin', dept: 'Administration', action: 'Exported audit log (CSV, 12,480 rows)', resource: 'Audit & compliance', outcome: 'exported', ip: '10.12.1.8', cat: 'export', records: 12480, destination: 'Browser download', reason: 'Quarterly HIPAA activity review evidence', detail: 'Approved by Kiran Adhikari (DPO)' })
  add({ at: m(60 * 24 * 2 + 75), actor: 'Ramesh Khadka', role: 'Finance controller', dept: 'Finance', action: 'Exported patient list for insurer (claims, 1,906 rows)', resource: 'Billing · TPA claims', outcome: 'exported', ip: '10.12.2.9', cat: 'export', records: 1906, destination: 'SFTP · MediAssist TPA', reason: 'Monthly cashless claim submission under TPA agreement', detail: 'Approved by Kiran Adhikari (DPO); minimum-necessary fields only' })
  add({ at: m(60 * 24 * 5 + 15), actor: 'Sunita Maharjan', role: 'Concierge', dept: 'Care coordination', action: 'Fulfilled data subject access request (DSAR)', resource: `Patient · ${PATIENTS[3].name}`, patient: pt(3), outcome: 'shared', ip: '10.12.6.14', cat: 'export', records: 46, destination: 'Patient portal (encrypted ZIP)', reason: 'DPDP Act §11 / GDPR Art. 15 request DSR-0192, verified identity', detail: 'Completed in 6 days (SLA 30 days)' })

  // --- Support sessions (vendor)
  add({ at: m(60 * 3 + 5), actor: `Tenzin Norbu (${OPERATOR.name})`, role: 'Operator support L2', org: 'operator', action: 'Support session started (approved)', resource: 'Ticket SUP-8812 · LIS ORU NACKs', outcome: 'success', ip: '52.66.14.188', cat: 'support', detail: 'Scope: integration logs (PHI masked), interface configuration · approved by Anil Basnet', device: 'Bastion · session recorded', geo: 'Kathmandu, NP (SOH support desk)' })

  return out.sort((a, b) => (a.at < b.at ? 1 : -1))
}
const HISTORY = seed()

/** Convert a live api.audit() event into the richer shape. */
export function fromLive(e: AuditEvent): AuditX {
  const denied = /denied/i.test(e.action)
  const cat: AuditCat = e.ai ? 'ai' : e.outcome === 'exported' || e.outcome === 'shared' ? 'export' : denied ? 'phi' : /patient|encounter|rpm|rx|document|chart|consult/i.test(e.resource) ? 'phi' : /settings|policy|role|organisation/i.test(e.resource + e.action) ? 'admin' : 'phi'
  const mrn = PATIENTS.find((p) => e.resource.includes(p.name))
  const org: AuditX['org'] = /vendor|arclight/i.test(e.actor + e.role) ? 'vendor' : /second option|operator/i.test(e.actor + e.role) ? 'operator' : undefined
  return { ...e, org, cat, outcome: denied ? 'denied' : e.outcome, patient: mrn ? { name: mrn.name, mrn: mrn.mrn, vip: VIP_MRNS.includes(mrn.mrn) } : undefined, live: e.id.length > 4, device: 'Chrome 131 · macOS 15', geo: e.ip.startsWith('10.') ? 'On-premises (Central Campus)' : 'Kathmandu, NP' }
}

export const CAT_LABEL: Record<AuditCat, string> = { phi: 'PHI access', login: 'Login & session', admin: 'Admin & config', export: 'Export & sharing', breakglass: 'Break-glass', support: 'Vendor support', ai: 'AI decision', system: 'System' }

export async function auditHistory() {
  await sleep(420 + Math.random() * 300)
  return [...session.filter((e) => !e.quiet), ...HISTORY]
}

// ---------------------------------------------------------------------------
// Hash chain
export const CHAIN = { genesis: '2024-03-18T04:30:00.000Z', sealedEvents: 4_812_390, blockSize: 1000, anchoredEvery: '1 hour', tsa: 'RFC 3161 timestamp authority (DigiCert TSA)' }
export function hashFor(e: AuditX, prev: string) { return fnvHex(prev + e.id + e.at + e.action + e.actor) }
export function chainOf(list: AuditX[]) {
  const asc = [...list].sort((a, b) => (a.at > b.at ? 1 : -1))
  const map = new Map<string, { hash: string; prev: string; seq: number }>()
  let prev = fnvHex('genesis:' + CHAIN.genesis)
  asc.forEach((e, i) => { const h = hashFor(e, prev); map.set(e.id, { hash: h, prev, seq: CHAIN.sealedEvents - asc.length + i + 1 }); prev = h })
  return map
}
export async function verifyChain(onProgress: (done: number, total: number) => void) {
  const total = Math.ceil(CHAIN.sealedEvents / CHAIN.blockSize)
  const steps = 24
  for (let i = 1; i <= steps; i++) { await sleep(90 + Math.random() * 90); onProgress(Math.round((total * i) / steps), total) }
  const anchoredAt = new Date(Math.floor(T0 / 3600e3) * 3600e3).toISOString()
  pushAudit({ cat: 'system', action: `Verified audit hash chain (${total.toLocaleString()} blocks)`, resource: 'Audit store · integrity', outcome: 'success', detail: 'No gaps, no reordering, all block hashes match anchors' })
  return { blocks: total, events: CHAIN.sealedEvents, ms: steps * 135, lastHash: fnvHex('anchor' + anchoredAt), anchoredAt, tsaSerial: '0x' + fnvHex('tsa' + anchoredAt, 16).toUpperCase(), gaps: 0 }
}

// ---------------------------------------------------------------------------
// Compliance frameworks
export type ControlStatus = 'met' | 'partial' | 'gap'
export interface Control { ref: string; name: string; status: ControlStatus; evidence: string[]; note?: string }
export interface Framework { id: string; name: string; full: string; jurisdiction: string; owner: string; lastReview: string; nextReview: string; controls: Control[] }
const d = (days: number) => new Date(T0 - days * 86400e3).toISOString()
export const FRAMEWORKS: Framework[] = [
  {
    id: 'hipaa', name: 'HIPAA', full: 'HIPAA Security & Privacy Rules (45 CFR Parts 160, 164)', jurisdiction: 'United States (contractual, for US-referred patients)', owner: 'Kiran Adhikari, DPO', lastReview: d(41), nextReview: d(-49),
    controls: [
      { ref: '§164.312(b)', name: 'Audit controls — record and examine activity', status: 'met', evidence: ['Audit store architecture (WORM, hash chain)', 'Hash-chain verification log'] },
      { ref: '§164.308(a)(1)(ii)(D)', name: 'Information system activity review', status: 'met', evidence: ['Weekly anomaly review minutes', 'Audit log export (quarterly)'] },
      { ref: '§164.312(a)(2)(ii)', name: 'Emergency access procedure (break-glass)', status: 'met', evidence: ['Break-glass SOP v3', 'Post-hoc review register'] },
      { ref: '§164.308(a)(3)(ii)(B)', name: 'Workforce clearance — periodic access review', status: 'partial', evidence: ['Q4 access recertification campaign'], note: 'Q4 campaign in progress — Finance and Administration below 70%.' },
      { ref: '§164.312(c)(1)', name: 'Integrity of ePHI', status: 'met', evidence: ['Checksum & backup restore test report'] },
      { ref: '§164.312(d)', name: 'Person or entity authentication', status: 'partial', evidence: ['MFA enrolment report'], note: '1 active user without MFA (Billing).' },
      { ref: '§164.312(e)(1)', name: 'Transmission security', status: 'met', evidence: ['TLS 1.3 configuration scan', 'MLLP/TLS interface certificate'] },
      { ref: '§164.316(b)(2)', name: 'Documentation retention (6 years)', status: 'met', evidence: ['Retention policy — audit logs 7 years'] },
    ],
  },
  {
    id: 'gdpr', name: 'GDPR', full: 'EU General Data Protection Regulation 2016/679', jurisdiction: 'EU residents treated or referred', owner: 'Kiran Adhikari, DPO', lastReview: d(63), nextReview: d(-27),
    controls: [
      { ref: 'Art. 30', name: 'Records of processing activities', status: 'met', evidence: ['ROPA register v7'] },
      { ref: 'Art. 32', name: 'Security of processing', status: 'met', evidence: ['ISO 27001 statement of applicability', 'Penetration test 2026-H2'] },
      { ref: 'Art. 33', name: 'Breach notification within 72 hours', status: 'met', evidence: ['Incident response runbook', 'Tabletop exercise report'] },
      { ref: 'Art. 15', name: 'Right of access (DSAR)', status: 'met', evidence: ['DSAR register — median 6 days'] },
      { ref: 'Art. 35', name: 'DPIA for high-risk processing (AI Scribe)', status: 'met', evidence: ['DPIA — Ambient AI Scribe v2'] },
      { ref: 'Art. 44–46', name: 'International transfers (SCCs)', status: 'partial', evidence: ['Sub-processor list'], note: 'SCC addendum pending with one SMS sub-processor.' },
    ],
  },
  {
    id: 'np-privacy', name: 'Privacy Act 2075', full: 'Individual Privacy Act, 2075 (2018) — Nepal', jurisdiction: 'Nepal', owner: 'Kiran Adhikari, DPO', lastReview: d(19), nextReview: d(-71),
    controls: [
      { ref: 'Consent', name: 'Collect & use personal data only with consent', status: 'met', evidence: ['Consent capture at registration', 'Consent artefact log (NHID)'] },
      { ref: 'Health data', name: 'Confidentiality of health & treatment information', status: 'met', evidence: ['Role-based access matrix', 'PHI access audit'] },
      { ref: 'Purpose', name: 'Use only for the purpose collected', status: 'met', evidence: ['Purpose-of-use prompts on chart open'] },
      { ref: 'Safeguards', name: 'Safe custody; prevent unauthorised access', status: 'met', evidence: ['Encryption at rest (AES-256, KMS)', 'Anomaly detection reports'] },
      { ref: 'Retention', name: 'Retain only as long as required', status: 'met', evidence: ['Retention schedule & nightly jobs'] },
    ],
  },
  {
    id: 'dpdp', name: 'DPDP Act 2023', full: 'Digital Personal Data Protection Act, 2023 — India', jurisdiction: 'India (patients and campuses)', owner: 'Kiran Adhikari, DPO', lastReview: d(27), nextReview: d(-63),
    controls: [
      { ref: '§5–6', name: 'Notice and consent (itemised, withdrawable)', status: 'met', evidence: ['Consent notices in 5 languages', 'Withdrawal flow in patient portal'] },
      { ref: '§8(5)', name: 'Reasonable security safeguards', status: 'met', evidence: ['Security controls register'] },
      { ref: '§8(6)', name: 'Breach intimation to the Board and data principals', status: 'met', evidence: ['Breach notification templates'] },
      { ref: '§9', name: 'Children’s data — verifiable parental consent', status: 'partial', evidence: ['Family account guardian verification'], note: 'Guardian verification for walk-in paediatric registrations is manual.' },
      { ref: '§11–13', name: 'Access, correction, erasure & grievance redressal', status: 'met', evidence: ['DSAR register', 'Grievance officer published'] },
    ],
  },
]

// ---------------------------------------------------------------------------
// Access reviews
export interface ReviewItem { id: string; user: string; role: string; access: string; lastActive: string; flag?: string; decision: 'pending' | 'keep' | 'revoke' }
export interface ReviewManager { id: string; manager: string; dept: string; items: ReviewItem[] }
const FIRST = ['Anisha', 'Bibek', 'Chandra', 'Dipika', 'Gaurav', 'Hema', 'Ishaan', 'Jyoti', 'Kamal', 'Laxmi', 'Milan', 'Nisha', 'Om', 'Pramila', 'Rohit', 'Sarita', 'Tara', 'Ujjwal', 'Yamuna', 'Arun', 'Bina', 'Deepak', 'Kritika', 'Suman']
const LAST = ['Adhikari', 'Bhandari', 'Chaudhary', 'Dahal', 'Ghimire', 'KC', 'Lama', 'Magar', 'Neupane', 'Poudel', 'Rana', 'Sapkota', 'Tamang', 'Thapa', 'Iyer', 'Menon']
function mgr(id: string, manager: string, dept: string, total: number, done: number, roles: string[], seedN: number): ReviewManager {
  const rr = rng(seedN)
  const items: ReviewItem[] = Array.from({ length: total }, (_, i) => {
    const days = Math.floor(rr() * (i === 1 ? 120 : 20))
    const dormant = days > 90
    const role = roles[Math.floor(rr() * roles.length)]
    const excess = !dormant && rr() < 0.12
    const decided = i >= total - done
    return { id: `${id}-${i}`, user: `${FIRST[Math.floor(rr() * FIRST.length)]} ${LAST[Math.floor(rr() * LAST.length)]}`, role, access: excess ? `${role} + reports.export` : role, lastActive: new Date(T0 - (days * 86400e3 + rr() * 86400e3)).toISOString(), flag: dormant ? `Dormant ${days} days` : excess ? 'Excess privilege' : undefined, decision: decided ? (dormant ? 'revoke' : 'keep') : 'pending' }
  })
  return { id, manager, dept, items }
}
export const CAMPAIGNS = [
  { id: 'q4-2026', name: 'Q4 2026 access recertification', started: d(18), due: d(-12), status: 'active' as const },
  { id: 'q3-2026', name: 'Q3 2026 access recertification', started: d(108), due: d(78), status: 'closed' as const, completion: 1, revoked: 11 },
  { id: 'q2-2026', name: 'Q2 2026 access recertification', started: d(199), due: d(169), status: 'closed' as const, completion: 1, revoked: 7 },
]
let reviews: ReviewManager[] = [
  mgr('card', 'Dr. Ananya Sharma', 'Cardiology', 14, 12, ['Provider', 'Nurse', 'Cath lab technician'], 11),
  mgr('endo', 'Dr. Rohan Mehta', 'Endocrinology', 8, 8, ['Provider', 'Diabetes educator', 'Nurse'], 12),
  mgr('nurs', 'Sabina Lama', 'Nursing', 40, 31, ['Nurse', 'Ward clerk', 'Nursing supervisor'], 13),
  mgr('admin', 'Anil Basnet', 'Administration', 9, 6, ['Front desk', 'Practice admin', 'Medical records'], 14),
  mgr('fin', 'Ramesh Khadka', 'Finance', 7, 3, ['Billing', 'Accounts', 'Insurance desk'], 15),
  mgr('cc', 'Sunita Maharjan', 'Care coordination', 5, 4, ['Concierge', 'Referral coordinator'], 16),
]
export async function accessReviews() { await sleep(380 + Math.random() * 250); return structuredClone(reviews) }
export async function decideReview(mid: string, itemId: string, decision: 'keep' | 'revoke') {
  await sleep(450 + Math.random() * 300)
  reviews = reviews.map((g) => (g.id !== mid ? g : { ...g, items: g.items.map((i) => (i.id === itemId ? { ...i, decision } : i)) }))
  const it = reviews.find((g) => g.id === mid)!.items.find((i) => i.id === itemId)!
  pushAudit({ cat: 'admin', action: decision === 'revoke' ? 'Revoked access (access review)' : 'Attested access (access review)', resource: `User · ${it.user}`, diff: decision === 'revoke' ? [{ field: 'role', before: it.access, after: '— (deprovisioned)' }] : undefined, detail: 'Q4 2026 access recertification' })
  return structuredClone(reviews)
}
export async function remindManager(mid: string) {
  await sleep(500)
  const g = reviews.find((x) => x.id === mid)!
  pushAudit({ cat: 'admin', action: 'Sent access-review reminder', resource: `Manager · ${g.manager}`, quiet: true })
  return g.manager
}

// ---------------------------------------------------------------------------
// Break-glass reviews & vendor support sessions
export type BgReview = 'pending' | 'appropriate' | 'inappropriate'
const bgReview: Record<string, { status: BgReview; by?: string; at?: string; note?: string }> = {}
export function bgStatus(id: string, at: string): { status: BgReview; by?: string; at?: string; note?: string } {
  return bgReview[id] ?? (Date.parse(at) < T0 - 5 * 86400e3 ? { status: 'appropriate', by: 'Kiran Adhikari (DPO)', at: new Date(Date.parse(at) + 86400e3).toISOString(), note: 'Emergency confirmed against the encounter record and on-call log.' } : { status: 'pending' })
}
export async function reviewBreakGlass(e: AuditX, status: BgReview, note: string) {
  await sleep(600)
  const a = currentActor()
  bgReview[e.id] = { status, by: a.actor, at: new Date().toISOString(), note }
  pushAudit({ cat: 'breakglass', action: `Completed break-glass review — ${status}`, resource: `${e.actor} → ${e.patient?.name ?? e.resource}`, reason: note, patient: e.patient })
  return bgReview[e.id]
}
export interface SupportSession { id: string; ticket: string; engineer: string; scope: string; reason: string; requested: string; window: string; status: 'pending' | 'active' | 'ended' | 'denied' | 'revoked'; approver?: string; recording?: string; start?: string; end?: string }
let support: SupportSession[] = [
  { id: 'ss4', ticket: 'SUP-8830', engineer: `Meera Pillai (${VENDOR.short} engineering, L3)`, scope: 'Read-only: payment gateway configuration & logs (PHI masked)', reason: 'Investigate Khalti signature mismatches since key rotation', requested: m(14), window: '2 hours', status: 'pending' },
  { id: 'ss3', ticket: 'SUP-8812', engineer: `Tenzin Norbu (${OPERATOR.short} support, L2)`, scope: 'Integration logs (PHI masked), interface configuration', reason: 'LIS ORU^R01 messages NACKed (AE) after LIS upgrade', requested: m(60 * 3 + 20), window: '4 hours', status: 'active', approver: 'Anil Basnet', start: m(60 * 3 + 5), recording: 'rec_8812.webm (live)' },
  { id: 'ss2', ticket: 'SUP-8790', engineer: `Arjun Menon (${OPERATOR.short} onboarding, L2)`, scope: 'Branding & website settings', reason: 'Custom domain TLS certificate renewal', requested: m(60 * 24 * 4), window: '1 hour', status: 'ended', approver: 'Anil Basnet', start: m(60 * 24 * 4 - 10), end: m(60 * 24 * 4 - 48), recording: 'rec_8790.webm (38 min)' },
  { id: 'ss1', ticket: 'SUP-8741', engineer: `Tenzin Norbu (${OPERATOR.short} support, L2)`, scope: 'Full hospital (including PHI)', reason: 'Data migration validation', requested: m(60 * 24 * 11), window: '8 hours', status: 'denied', approver: 'Anil Basnet' },
]
export async function supportSessions() { await sleep(350); return structuredClone(support) }
export async function decideSupport(id: string, decision: 'active' | 'denied' | 'revoked') {
  await sleep(700)
  const a = currentActor()
  support = support.map((s) => (s.id !== id ? s : { ...s, status: decision, approver: a.actor, start: decision === 'active' ? new Date().toISOString() : s.start, end: decision === 'revoked' ? new Date().toISOString() : s.end, recording: decision === 'active' ? `rec_${s.ticket.slice(4)}.webm (live)` : s.recording }))
  const s = support.find((x) => x.id === id)!
  pushAudit({ cat: 'support', action: decision === 'active' ? 'Approved vendor support session' : decision === 'denied' ? 'Denied vendor support session' : 'Revoked vendor support session', resource: `${s.ticket} · ${s.engineer}`, detail: s.scope })
  return structuredClone(support)
}

// ---------------------------------------------------------------------------
// Investigations
export interface Anomaly { id: string; kind: string; title: string; subject: string; detail: string; score: number; at: string; flags: Flag[] }
export const ANOMALIES: Anomaly[] = [
  { id: 'AN-311', kind: 'VIP record access', title: 'Staff member viewed a VIP record without a care relationship', subject: 'Ravi Kumar', detail: '3 views of Imran Qureshi (VIP-protected) in 8 minutes. No referral, appointment or care-team link to this patient.', score: 0.91, at: m(60 * 30 + 4), flags: ['vip', 'no-relationship'] },
  { id: 'AN-312', kind: 'Impossible travel', title: 'Sign-in from Frankfurt 27 min after Kathmandu', subject: 'Dr. Rohan Mehta', detail: 'Blocked by conditional access; push denied by user; password reset completed. Likely credential stuffing.', score: 0.88, at: m(60 * 4 + 41), flags: ['impossible-travel'] },
  { id: 'AN-309', kind: 'After-hours bulk access', title: '214 billing records opened between 23:10 and 23:52', subject: 'Manoj Pillai', detail: 'Off-hours, personal device, home ISP, no MFA enrolled. 9× the user’s 30-day baseline.', score: 0.82, at: new Date(dAt(2, 23, 10)).toISOString(), flags: ['after-hours', 'bulk', 'no-mfa'] },
  { id: 'AN-310', kind: 'Brute force', title: '7 failed sign-ins from Tor exit nodes', subject: 'Grace Thomas', detail: 'Automated client (python-requests). Account auto-locked for 30 minutes; no successful sign-in.', score: 0.64, at: m(60 * 9 + 30), flags: ['brute-force'] },
]
export interface CaseNote { at: string; by: string; text: string }
export interface Case { id: string; title: string; subject: string; anomalyId?: string; status: 'open' | 'under review' | 'awaiting response' | 'closed'; outcome?: 'substantiated' | 'unfounded' | 'policy breach — training'; owner: string; opened: string; notes: CaseNote[] }
let cases: Case[] = [
  { id: 'INV-2026-014', title: 'After-hours bulk access to billing records', subject: 'Manoj Pillai', anomalyId: 'AN-309', status: 'awaiting response', owner: 'Kiran Adhikari (DPO)', opened: d(1.8), notes: [{ at: d(1.8), by: 'Kiran Adhikari (DPO)', text: 'Opened from anomaly AN-309. Requested month-end reconciliation worklist from Finance controller.' }, { at: d(1.2), by: 'Kiran Adhikari (DPO)', text: 'MFA enrolment enforced for user; personal-device access blocked by conditional access policy.' }] },
  { id: 'INV-2026-011', title: 'Repeated chart views of a staff member’s relative', subject: 'Deepak Bhandari', status: 'closed', outcome: 'policy breach — training', owner: 'Kiran Adhikari (DPO)', opened: d(46), notes: [{ at: d(46), by: 'Kiran Adhikari (DPO)', text: 'Opened from anomaly AN-288.' }, { at: d(39), by: 'Kiran Adhikari (DPO)', text: 'Interview held with HR present. Access was curiosity, no disclosure. Written warning and privacy refresher training assigned.' }] },
  { id: 'INV-2026-009', title: 'Export of 3,000 patient emails to marketing', subject: 'Corporate wellness team', status: 'closed', outcome: 'unfounded', owner: 'Kiran Adhikari (DPO)', opened: d(81), notes: [{ at: d(81), by: 'Kiran Adhikari (DPO)', text: 'Export had a valid marketing consent filter applied; consent records verified.' }] },
]
export async function investigations() { await sleep(350); return structuredClone(cases) }
export async function openCase(a: { title: string; subject: string; anomalyId?: string; note: string }) {
  await sleep(800)
  const actor = currentActor().actor
  const c: Case = { id: `INV-2026-0${15 + cases.filter((x) => x.id.startsWith('INV-2026-01') && Number(x.id.slice(-2)) >= 15).length}`, title: a.title, subject: a.subject, anomalyId: a.anomalyId, status: 'open', owner: actor, opened: new Date().toISOString(), notes: [{ at: new Date().toISOString(), by: actor, text: a.note || `Opened${a.anomalyId ? ` from anomaly ${a.anomalyId}` : ''}.` }] }
  cases = [c, ...cases]
  pushAudit({ cat: 'admin', action: `Opened investigation ${c.id}`, resource: `Subject · ${a.subject}`, detail: a.title })
  return structuredClone(c)
}
export async function updateCase(id: string, patch: { status?: Case['status']; outcome?: Case['outcome']; note?: string }) {
  await sleep(550)
  const actor = currentActor().actor
  cases = cases.map((c) => (c.id !== id ? c : { ...c, status: patch.status ?? c.status, outcome: patch.outcome ?? c.outcome, notes: patch.note ? [...c.notes, { at: new Date().toISOString(), by: actor, text: patch.note }] : c.notes }))
  pushAudit({ cat: 'admin', action: patch.status === 'closed' ? `Closed investigation ${id} (${patch.outcome})` : `Updated investigation ${id}`, resource: 'Investigations', detail: patch.note, quiet: !patch.status })
  return structuredClone(cases.find((c) => c.id === id)!)
}

// ---------------------------------------------------------------------------
// SIEM
export interface Siem { id: string; kind: 'splunk' | 'syslog' | 'sentinel'; name: string; enabled: boolean; endpoint: string; secret: string; extra: string; format: string; lastDelivery: string; lastStatus: 'ok' | 'degraded' | 'failing'; eventsPerMin: number; lag: string }
let siem: Siem[] = [
  { id: 'sp', kind: 'splunk', name: 'Splunk HEC', enabled: true, endpoint: 'https://splunk-hec.soc.internal:8088/services/collector/event', secret: 'HEC token ••••-••••-7f21', extra: 'index=hospital_audit · sourcetype=soh:audit', format: 'JSON (HEC event)', lastDelivery: m(1), lastStatus: 'ok', eventsPerMin: 214, lag: '2.1 s' },
  { id: 'sy', kind: 'syslog', name: 'Syslog (CEF over TLS)', enabled: true, endpoint: 'tls://qradar.soc.internal:6514', secret: 'mTLS client cert · expires in 211 days', extra: 'RFC 5424 · facility local4', format: 'CEF:0|SecondOptionHealth|CareConsole|2026.11', lastDelivery: m(1), lastStatus: 'ok', eventsPerMin: 214, lag: '0.8 s' },
  { id: 'az', kind: 'sentinel', name: 'Microsoft Sentinel', enabled: false, endpoint: 'https://dce-soh-ci.centralindia-1.ingest.monitor.azure.com', secret: 'App registration ••••c3d9 (client secret)', extra: 'DCR dcr-7a1f… · stream Custom-SOHAudit_CL', format: 'Logs Ingestion API (JSON)', lastDelivery: m(60 * 24 * 6), lastStatus: 'degraded', eventsPerMin: 0, lag: '—' },
]
export async function siemTargets() { await sleep(300); return structuredClone(siem) }
export async function saveSiem(s: Siem) {
  await sleep(700)
  const before = siem.find((x) => x.id === s.id)!
  const diff = (['enabled', 'endpoint', 'extra'] as const).filter((k) => String(before[k]) !== String(s[k])).map((k) => ({ field: k, before: String(before[k]), after: String(s[k]) }))
  siem = siem.map((x) => (x.id === s.id ? { ...s, lastStatus: s.enabled ? 'ok' : x.lastStatus, eventsPerMin: s.enabled ? 214 : 0, lastDelivery: s.enabled ? new Date().toISOString() : x.lastDelivery, lag: s.enabled ? '1.4 s' : '—' } : x))
  pushAudit({ cat: 'admin', action: 'Changed SIEM export configuration', resource: `SIEM · ${s.name}`, diff })
  return structuredClone(siem)
}
export async function testSiem(id: string) {
  await sleep(1100)
  const s = siem.find((x) => x.id === id)!
  pushAudit({ cat: 'system', action: 'Sent SIEM test event', resource: `SIEM · ${s.name}`, quiet: true })
  return { ok: s.enabled, ms: 180 + Math.floor(Math.random() * 240), eventId: `test_${fnvHex(String(Date.now()), 10)}` }
}

// ---------------------------------------------------------------------------
// Export requests (four-eyes for large exports)
export interface ExportReq { id: string; requester: string; scope: string; rows: number; format: string; reason: string; requested: string; status: 'pending' | 'approved' | 'denied' | 'ready'; approver?: string }
export const LARGE_EXPORT = 10_000
let exportReqs: ExportReq[] = [
  { id: 'EXR-0431', requester: 'Ramesh Khadka', scope: 'Data exports & sharing · last 90 days', rows: 18_240, format: 'CSV', reason: 'External auditor (statutory audit FY 2082/83) sample request', requested: m(95), status: 'pending' },
  { id: 'EXR-0428', requester: 'Anil Basnet', scope: 'All events · last quarter', rows: 12_480, format: 'CSV', reason: 'Quarterly HIPAA activity review evidence', requested: m(60 * 7), status: 'ready', approver: 'Kiran Adhikari (DPO)' },
]
export async function exportRequests() { await sleep(300); return structuredClone(exportReqs) }
export async function requestExport(p: { scope: string; rows: number; format: string; reason: string }) {
  await sleep(800)
  const a = currentActor()
  const large = p.rows > LARGE_EXPORT
  const req: ExportReq = { id: `EXR-0${432 + exportReqs.length - 2}`, requester: a.actor, ...p, requested: new Date().toISOString(), status: large ? 'pending' : 'ready', approver: large ? undefined : 'Auto-approved (below threshold)' }
  exportReqs = [req, ...exportReqs]
  pushAudit({ cat: 'export', action: large ? `Requested audit export ${req.id} (awaiting approval)` : `Exported audit log (${p.format}, ${p.rows.toLocaleString()} rows)`, resource: p.scope, reason: p.reason, records: p.rows, destination: large ? 'Pending DPO approval' : 'Browser download', outcome: large ? 'pending' : 'exported' })
  return req
}
export async function decideExport(id: string, status: 'approved' | 'denied') {
  await sleep(650)
  const a = currentActor()
  exportReqs = exportReqs.map((e) => (e.id === id ? { ...e, status: status === 'approved' ? 'ready' : 'denied', approver: a.actor } : e))
  const e = exportReqs.find((x) => x.id === id)!
  pushAudit({ cat: 'export', action: `${status === 'approved' ? 'Approved' : 'Denied'} export request ${id}`, resource: `${e.requester} · ${e.rows.toLocaleString()} rows`, reason: e.reason })
  return structuredClone(exportReqs)
}

export const DPO = 'Kiran Adhikari (DPO)'
export const STAFF_NAMES = STAFF.map((s) => s.name)
