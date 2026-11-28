// Integration & delivery logs — fictional, deterministic, relative to page load.
// PHI inside payloads is wrapped in «guillemets»; the UI masks it unless a reveal
// (with a recorded reason) has been made. Nothing here is a real person.
import { PATIENTS, PROVIDERS } from '../data'
import { NETWORK } from './network'
import { sleep } from '../utils'
import { currentActor, pushAudit } from './auditx'

export type LogSource = 'api' | 'webhooks' | 'hl7' | 'payments' | 'messaging' | 'nhid' | 'devices' | 'ai' | 'telephony'
export type LogStatus = 'success' | 'failed' | 'retrying' | 'pending'
export type RangeId = '15m' | '1h' | '24h' | '7d' | 'custom'
export type HopStage = 'received' | 'validated' | 'transformed' | 'delivered' | 'ack'

export const SOURCES: { id: LogSource; label: string; blurb: string }[] = [
  { id: 'api', label: 'API requests', blurb: 'Public & partner REST API' },
  { id: 'webhooks', label: 'Webhooks', blurb: 'Outbound event delivery' },
  { id: 'hl7', label: 'HL7 / FHIR', blurb: 'HIS, LIS, RIS, national HIE' },
  { id: 'payments', label: 'Payments', blurb: 'eSewa, Khalti, Fonepay, card, UPI' },
  { id: 'messaging', label: 'SMS / Email / WhatsApp', blurb: 'Patient notifications' },
  { id: 'nhid', label: 'Health ID / ABDM', blurb: 'Consent & record exchange' },
  { id: 'devices', label: 'Devices & wearables', blurb: 'Apple Health, Omron, Dexcom' },
  { id: 'ai', label: 'AI inference', blurb: 'Model calls (content redacted)' },
  { id: 'telephony', label: 'Contact-centre telephony', blurb: 'SIP trunk, IVR & agent calls (network only)' },
]
/** Telephony belongs to the operator's shared contact centre; hospitals don't see it. */
export const NETWORK_ONLY: LogSource[] = ['telephony']
export const sourcesFor = (network: boolean) => SOURCES.filter((s) => network || !NETWORK_ONLY.includes(s.id))
export const SOURCE_IDS = SOURCES.map((s) => s.id)
export const sourceLabel = (s: LogSource) => SOURCES.find((x) => x.id === s)?.label ?? s

export const RANGE_MS: Record<Exclude<RangeId, 'custom'>, number> = { '15m': 15 * 60e3, '1h': 3600e3, '24h': 24 * 3600e3, '7d': 7 * 24 * 3600e3 }

export interface Tenant { id: string; name: string; short: string; region: string; factor: number; did: string }
/** Hospitals with live traffic, from the shared network list. The admin's own hospital is the first. */
export const TENANTS: Tenant[] = NETWORK.filter((h) => h.status === 'live' || h.status === 'pilot').map((h) => ({
  id: h.id, name: h.name, short: h.short, did: h.did, region: h.region === 'ap-south-1' ? 'ap-south-1 (Mumbai)' : 'me-central-1 (UAE)', factor: Math.max(0.12, Math.min(1, h.beds / 620)),
}))
export const HOME_TENANT = TENANTS[0].id

// ---------------------------------------------------------------------------
// Types
export interface Payload { kind: 'json' | 'hl7' | 'form' | 'text'; headers: [string, string][]; body: string }
export interface Hop { stage: HopStage; at: string; ok: boolean; note: string }

export interface ApiD { method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; path: string; code: number; client: string; keyName: string; ip: string }
export interface WebhookD { eventType: string; endpoint: string; attempt: number; code: number | null; nextRetry?: string }
export interface Hl7D { standard: 'HL7 v2.5.1' | 'FHIR R4'; messageType: string; system: string; direction: 'inbound' | 'outbound'; ack: 'AA' | 'AE' | 'AR' | '—'; controlId: string }
export interface PayD { gateway: string; txnId: string; merchantRef: string; amount: number; currency: 'NPR' | 'INR'; payStatus: 'initiated' | 'success' | 'failed' | 'refunded'; callback: boolean; signature: 'verified' | 'failed' | 'n/a'; recon: 'matched' | 'mismatch' | 'pending' }
export interface MsgD { channel: 'SMS' | 'Email' | 'WhatsApp'; provider: string; template: string; recipient: string; msgStatus: 'queued' | 'sent' | 'delivered' | 'read' | 'failed'; dlr: string; cost: number; segments: number }
export interface NhidD { network: 'NHID (Nepal)' | 'ABDM (India)'; artefactId: string; hip: string; hiu: string; purpose: string; consentStatus: 'REQUESTED' | 'GRANTED' | 'DENIED' | 'EXPIRED' | 'REVOKED'; operation: string }
export interface DevD { vendor: string; dataType: string; received: number; rejected: number; rejectReason?: string; syncLag: string }
export interface TelD { direction: 'inbound' | 'outbound'; did: string; hospital: string; caller: string; ivrPath: string; queue: string; wait: number; agent: string | null; talk: number; disposition: string; recordingId: string | null; carrier: string; sip: number; sipText: string; mos: number | null }
export interface AiD { feature: string; model: string; version: string; tokensIn: number; tokensOut: number; confidence: number; outcome: 'accepted' | 'modified' | 'rejected' | 'pending review' | 'not shown' }

interface Base {
  id: string; at: string; status: LogStatus; latency: number; correlationId: string; traceId: string; tenant: string
  summary: string; errorCode?: string; errorText?: string; hops: Hop[]; request: Payload; response: Payload; phi: boolean; patientMrn?: string; fresh?: boolean
}
export type LogEvent = Base & (
  | { source: 'api'; d: ApiD } | { source: 'webhooks'; d: WebhookD } | { source: 'hl7'; d: Hl7D } | { source: 'payments'; d: PayD }
  | { source: 'messaging'; d: MsgD } | { source: 'nhid'; d: NhidD } | { source: 'devices'; d: DevD } | { source: 'ai'; d: AiD } | { source: 'telephony'; d: TelD }
)

// ---------------------------------------------------------------------------
// Error catalogue — grouped in the error-analysis panel with a suggested fix.
export interface ErrorDef { code: string; source: LogSource; title: string; fix: string; per24h: number; stage: HopStage; detail: string }
export const ERRORS: ErrorDef[] = [
  { code: 'WA-131047', source: 'messaging', title: 'WhatsApp: 24h session window expired', per24h: 31, stage: 'delivered', detail: 'Re-engagement message sent outside the 24-hour customer service window.', fix: 'Send an approved template (e.g. appointment_reminder_v3) instead of a free-form session message; the queue does this automatically once the template fallback is enabled in Settings → Messaging.' },
  { code: 'KHALTI-SIG', source: 'payments', title: 'Khalti: signature mismatch', per24h: 12, stage: 'validated', detail: 'HMAC-SHA256 of the callback payload did not match the X-Khalti-Signature header.', fix: 'The live secret key was rotated on the Khalti merchant dashboard but not in the vault. Update the secret under Settings → Payments → Khalti; payments stay "pending" (not lost) and will re-verify via the lookup API.' },
  { code: 'SMS-DND', source: 'messaging', title: 'Sparrow SMS: number on DND / undeliverable', per24h: 18, stage: 'delivered', detail: 'Operator DLR UNDELIV (NTC) — subscriber has blocked promotional and transactional sender IDs.', fix: 'Fall back to WhatsApp or email for this patient; mark the number as unreachable after 3 consecutive UNDELIV receipts.' },
  { code: 'LIS-OBX5', source: 'hl7', title: 'LIS: OBX-5 value out of range', per24h: 4, stage: 'validated', detail: 'ORU^R01 result value outside physiological limits for the LOINC code; acknowledged AE and held for review.', fix: 'Ask the lab to correct and resend (ORU with OBX-11 = C). Held results are visible in Orders → Lab inbox; nothing was filed to the chart.' },
  { code: 'HIS-503', source: 'webhooks', title: 'HIS endpoint: 503 Service Unavailable', per24h: 9, stage: 'delivered', detail: 'Receiver returned 503 during the HIS nightly maintenance window (01:00–01:30).', fix: 'No action needed — exponential backoff (1m, 5m, 30m, 2h, 6h) redelivers. Consider pausing the subscription during the maintenance window.' },
  { code: 'HIS-PID3', source: 'hl7', title: 'HIS: unknown MRN in PID-3 (AR)', per24h: 3, stage: 'transformed', detail: 'ADT^A08 update referenced an MRN that has not been registered via A04 yet.', fix: 'Message order issue — the A08 arrived before the A04. Enable sequence-number ordering on the HIS interface engine or replay after the A04 is received.' },
  { code: 'ESEWA-RECON', source: 'payments', title: 'eSewa: settlement file amount mismatch', per24h: 2, stage: 'ack', detail: 'Settled amount in the T+1 settlement file differs from the captured amount (gateway fee deducted at source).', fix: 'Post the gateway fee to the "Payment gateway charges" ledger; reconciliation will re-run at 06:00.' },
  { code: 'API-429', source: 'api', title: 'Rate limit exceeded (429) — Kiosk app', per24h: 14, stage: 'validated', detail: 'Lobby kiosk exceeded 600 requests/min on GET /v1/slots.', fix: 'Kiosk polls every 2s; switch it to the /v1/slots/stream SSE endpoint or raise its quota in Settings → API keys.' },
  { code: 'API-401', source: 'api', title: 'Expired API key (401)', per24h: 5, stage: 'validated', detail: 'Key "insurer-tpa-prod" expired on its 90-day rotation date.', fix: 'Issue a new key for the TPA integration and share via the partner portal; the old key cannot be extended.' },
  { code: 'NHID-EXP', source: 'nhid', title: 'Consent artefact expired before fetch', per24h: 2, stage: 'validated', detail: 'Health-information request made after the consent artefact’s dataEraseAt/expiry.', fix: 'Re-request consent from the patient; the requesting clinician has been notified.' },
  { code: 'DEXCOM-TOKEN', source: 'devices', title: 'Dexcom: OAuth token revoked by patient', per24h: 3, stage: 'received', detail: 'Refresh token rejected (invalid_grant); patient disconnected the app in Dexcom Clarity.', fix: 'Patient receives an in-app prompt to reconnect; RPM shows "sync paused" so the care team does not mistake it for normal readings.' },
  { code: 'OMRON-DUP', source: 'devices', title: 'Omron: duplicate readings rejected', per24h: 6, stage: 'validated', detail: 'Same timestamp + device serial already ingested (cuff re-synced its memory).', fix: 'Expected behaviour — duplicates are deduplicated, not lost. No action needed.' },
  { code: 'SIP-486', source: 'telephony', title: 'Outbound callback: 486 Busy Here', per24h: 22, stage: 'delivered', detail: 'Patient line busy on scheduled callback; dialler will retry after 15 minutes (max 3 attempts).', fix: 'Expected for callbacks. If a patient hits 3 attempts, the task moves to the WhatsApp follow-up queue automatically.' },
  { code: 'SIP-408', source: 'telephony', title: 'Carrier: 408 Request Timeout on SIP trunk', per24h: 9, stage: 'received', detail: 'No final response from the carrier within 32 s (Timer B) on the secondary trunk.', fix: 'Calls failed over to the primary trunk. Raise a ticket with the carrier if the secondary trunk keeps timing out; check SBC OPTIONS keep-alive.' },
  { code: 'MOS-LOW', source: 'telephony', title: 'Poor call quality (MOS < 3.0)', per24h: 7, stage: 'delivered', detail: 'High jitter (> 60 ms) and 4% packet loss on agent softphone leg.', fix: 'Affected agents are on home Wi-Fi; enforce wired/LTE fallback in the agent softphone policy, or move them to the office VLAN with QoS (DSCP EF).' },
  { code: 'AI-TIMEOUT', source: 'ai', title: 'AI inference timeout — fell back to manual', per24h: 2, stage: 'delivered', detail: 'Model did not respond within the 20s budget; clinician was shown the manual workflow.', fix: 'Transient capacity issue in ap-south-1; auto-scaling has since added capacity. Monitor p95 latency.' },
]
const errBy = (s: LogSource) => ERRORS.filter((e) => e.source === s)

// Per-source volume (events / hour at peak), error rate, p95 latency (ms)
export const PROFILE: Record<LogSource, { perHour: number; err: number; p95: number; retry: number }> = {
  api: { perHour: 2240, err: 0.006, p95: 184, retry: 0 },
  webhooks: { perHour: 380, err: 0.021, p95: 640, retry: 0.012 },
  hl7: { perHour: 960, err: 0.008, p95: 310, retry: 0.002 },
  payments: { perHour: 140, err: 0.016, p95: 1450, retry: 0.004 },
  messaging: { perHour: 620, err: 0.032, p95: 910, retry: 0.01 },
  nhid: { perHour: 18, err: 0.01, p95: 2120, retry: 0.003 },
  devices: { perHour: 410, err: 0.024, p95: 520, retry: 0.002 },
  ai: { perHour: 260, err: 0.004, p95: 2340, retry: 0 },
  telephony: { perHour: 85, err: 0.045, p95: 380, retry: 0.006 },
}

// ---------------------------------------------------------------------------
// Deterministic generator
function rng(seed: number) {
  let a = seed >>> 0
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
type R = () => number
const pick = <T,>(r: R, a: readonly T[]): T => a[Math.floor(r() * a.length)]
const int = (r: R, lo: number, hi: number) => Math.floor(lo + r() * (hi - lo + 1))
const hex = (r: R, n: number) => Array.from({ length: n }, () => Math.floor(r() * 16).toString(16)).join('')
const alnum = (r: R, n: number) => Array.from({ length: n }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(r() * 32)]).join('')
const iso = (t: number) => new Date(t).toISOString()
const hl7ts = (t: number) => { const d = new Date(t); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}` }

export const T0 = Date.now()

export function maskPhone(p: string) {
  const d = p.replace(/[^\d+]/g, '')
  const cc = d.startsWith('+977') ? '+977' : d.startsWith('+91') ? '+91' : d.slice(0, 3)
  const rest = d.slice(cc.length)
  return `${cc} ${rest.slice(0, 2)}••••${rest.slice(-3)}`
}
export function maskEmail(e: string) { const [u, dom] = e.split('@'); return `${u[0]}••••@${dom}` }

const CLIENTS = [
  { client: 'Patient app (iOS) 4.12.0', key: 'mobile-ios-prod' }, { client: 'Patient app (Android) 4.12.1', key: 'mobile-android-prod' },
  { client: 'Lobby kiosk', key: 'kiosk-lobby-a' }, { client: 'Insurer TPA (MediAssist)', key: 'insurer-tpa-prod' },
  { client: 'Website booking widget', key: 'web-widget' }, { client: 'Corporate wellness portal', key: 'corp-wellness-01' },
]
const API_ROUTES: [ApiD['method'], string, string][] = [
  ['GET', '/v1/slots?provider={p}&date={d}', 'Slot availability'], ['POST', '/v1/appointments', 'Create appointment'], ['GET', '/v1/patients/{mrn}/summary', 'Patient summary'],
  ['PATCH', '/v1/appointments/{a}', 'Reschedule appointment'], ['GET', '/v1/invoices/{inv}', 'Invoice lookup'], ['POST', '/v1/claims/pre-auth', 'Insurance pre-authorisation'],
  ['GET', '/v1/reports/{mrn}/labs', 'Lab results'], ['DELETE', '/v1/appointments/{a}', 'Cancel appointment'],
]
const WEBHOOK_EVENTS = [
  ['appointment.booked', 'https://his-gw.internal/hooks/soh/appointments'], ['appointment.cancelled', 'https://his-gw.internal/hooks/soh/appointments'],
  ['payment.captured', 'https://erp.internal/api/v2/receipts'], ['lab.result.available', 'https://his-gw.internal/hooks/soh/results'],
  ['patient.registered', 'https://crm.example-crm.com/webhooks/9f2a'], ['consult.completed', 'https://his-gw.internal/hooks/soh/encounters'],
  ['invoice.issued', 'https://erp.internal/api/v2/invoices'],
] as const
const GATEWAYS = [
  { g: 'Khalti', cur: 'NPR' as const }, { g: 'eSewa', cur: 'NPR' as const }, { g: 'Fonepay', cur: 'NPR' as const },
  { g: 'Card (NIC Asia acquiring)', cur: 'NPR' as const }, { g: 'UPI (Razorpay)', cur: 'INR' as const },
]
const TEMPLATES = ['appointment_confirmation_v4', 'appointment_reminder_v3', 'payment_receipt_v2', 'lab_report_ready_v2', 'otp_login_v1', 'rpm_alert_followup_v1', 'video_link_v2']
const DEVICES = [
  { vendor: 'Apple Health', types: ['Steps', 'Heart rate', 'SpO₂', 'Weight'] }, { vendor: 'Omron Connect', types: ['Blood pressure'] },
  { vendor: 'Dexcom G7', types: ['CGM glucose'] }, { vendor: 'Withings', types: ['Weight', 'Body composition'] }, { vendor: 'Google Health Connect', types: ['Steps', 'Sleep'] },
]
const AI_FEATURES = [
  { feature: 'Ambient scribe → SOAP note', model: 'Scribe', version: 'scribe-3.2.1' }, { feature: 'ICD-10 / CPT suggestion', model: 'Coder', version: 'coder-2.1.4' },
  { feature: 'Text consult reply draft', model: 'Reply', version: 'reply-2.0.3' }, { feature: 'RPM deterioration risk', model: 'Sentinel', version: 'sentinel-1.4.0' },
  { feature: 'Lab report extraction', model: 'Extract', version: 'extract-1.8.2' }, { feature: 'Discharge summary draft', model: 'Summarise', version: 'summarise-1.3.0' },
]
const HIPS = ['Grande International Hospital', 'Tribhuvan University Teaching Hospital', 'Narayana Health, Bengaluru', 'Apollo Hospitals, Chennai', 'Precision Labs']
const PURPOSES = [['CAREMGT', 'Care management'], ['BTG', 'Break the glass'], ['PUBHLTH', 'Public health'], ['PATRQT', 'Self requested']] as const

type Gen = { r: R; t: number; tenant: string; corr: string; trace: string; patient: (typeof PATIENTS)[number]; fail?: ErrorDef; retrying?: boolean }

function hops(t: number, latency: number, fail: ErrorDef | undefined, retrying: boolean | undefined, notes: Partial<Record<HopStage, string>>): Hop[] {
  const stages: HopStage[] = ['received', 'validated', 'transformed', 'delivered', 'ack']
  const out: Hop[] = []
  const step = latency / 5
  for (let i = 0; i < stages.length; i++) {
    const s = stages[i]
    const failed = fail && fail.stage === s
    out.push({ stage: s, at: iso(t + Math.round(step * i)), ok: !failed, note: failed ? `${fail!.code} — ${fail!.detail}${retrying ? ' Retry scheduled.' : ''}` : notes[s] ?? defaultNote[s] })
    if (failed) break
  }
  return out
}
const defaultNote: Record<HopStage, string> = {
  received: 'Accepted at edge (TLS 1.3, mTLS client cert verified)', validated: 'Schema & signature checks passed', transformed: 'Mapped to canonical model',
  delivered: 'Delivered to destination', ack: 'Acknowledgement received',
}
const H = (...h: [string, string][]): [string, string][] => h
const j = (o: unknown) => JSON.stringify(o, null, 2)
const phi = (s: string | number) => `«${s}»`

function statusOf(g: Gen): LogStatus { return g.fail ? (g.retrying ? 'retrying' : 'failed') : 'success' }

function genApi(g: Gen): LogEvent {
  const { r, t } = g
  const c = g.fail?.code === 'API-429' ? CLIENTS[2] : g.fail?.code === 'API-401' ? CLIENTS[3] : pick(r, CLIENTS)
  const [method, tpl, what] = g.fail?.code === 'API-429' ? API_ROUTES[0] : pick(r, API_ROUTES)
  const prov = pick(r, PROVIDERS)
  const path = tpl.replace('{p}', prov.id).replace('{d}', new Date(t).toISOString().slice(0, 10)).replace('{mrn}', g.patient.mrn).replace('{a}', `apt_${hex(r, 8)}`).replace('{inv}', `INV-${int(r, 24000, 26999)}`)
  const code = g.fail?.code === 'API-429' ? 429 : g.fail?.code === 'API-401' ? 401 : method === 'POST' ? 201 : method === 'DELETE' ? 204 : 200
  const latency = g.fail ? int(r, 4, 30) : int(r, 38, method === 'GET' ? 190 : 420)
  const ip = c.key.startsWith('kiosk') ? '10.12.20.41' : c.key.startsWith('insurer') ? '103.21.164.18' : `27.34.${int(r, 2, 200)}.${int(r, 2, 250)}`
  const phiPath = path.includes(g.patient.mrn) ? path.replace(g.patient.mrn, phi(g.patient.mrn)) : path
  const reqBody = method === 'POST' && path.includes('appointments') ? j({ patient: { mrn: phi(g.patient.mrn), name: phi(g.patient.name), phone: phi(g.patient.phone) }, provider_id: prov.id, slot: iso(t + 86400e3 * int(r, 1, 6)), mode: pick(r, ['video', 'in-person']), source: c.key }) : ''
  const resBody = code === 429 ? j({ error: { code: 'rate_limited', message: 'Rate limit of 600 req/min exceeded for key kiosk-lobby-a', retry_after: 12 } })
    : code === 401 ? j({ error: { code: 'key_expired', message: 'API key insurer-tpa-prod expired', expired_at: iso(T0 - 3 * 86400e3) } })
    : code === 204 ? '' : j(path.includes('slots') ? { provider_id: prov.id, slots: [{ start: iso(t + 3600e3), mode: 'video' }, { start: iso(t + 5400e3), mode: 'in-person' }], tz: 'Asia/Kathmandu' } : { id: `apt_${hex(r, 8)}`, status: 'confirmed', patient: { mrn: phi(g.patient.mrn) } })
  return {
    id: `log_${hex(r, 12)}`, source: 'api', at: iso(t), status: statusOf(g), latency, correlationId: g.corr, traceId: g.trace, tenant: g.tenant, phi: path.includes('patients') || !!reqBody, patientMrn: g.patient.mrn,
    summary: `${method} ${what}`, errorCode: g.fail?.code, errorText: g.fail?.title,
    d: { method, path: phiPath, code, client: c.client, keyName: c.key, ip },
    hops: hops(t, latency, g.fail, false, { delivered: `Handled by appointments-svc (pod ap-south-1b/${hex(r, 5)})`, ack: `${code} returned to client` }),
    request: { kind: 'json', headers: H([':method', method], [':path', phiPath], ['host', 'api.soh.health'], ['authorization', `ApiKey ${c.key}.••••${hex(r, 4)}`], ['traceparent', `00-${g.trace}-${hex(r, 16)}-01`], ['x-correlation-id', g.corr], ['user-agent', c.client], ['x-forwarded-for', ip]), body: reqBody },
    response: { kind: 'json', headers: H([':status', String(code)], ['content-type', 'application/json'], ['x-ratelimit-remaining', code === 429 ? '0' : String(int(r, 120, 590))], ['x-request-id', `req_${hex(r, 16)}`]), body: resBody },
  }
}

function genWebhook(g: Gen, forced?: (typeof WEBHOOK_EVENTS)[number]): LogEvent {
  const { r, t } = g
  const [eventType, endpoint] = forced ?? (g.fail ? WEBHOOK_EVENTS[pick(r, [0, 3, 5])] : pick(r, WEBHOOK_EVENTS))
  const attempt = g.fail ? int(r, 1, g.retrying ? 4 : 5) : r() < 0.92 ? 1 : 2
  const code = g.fail ? 503 : 200
  const latency = g.fail ? int(r, 2800, 10000) : int(r, 120, 780)
  const backoff = [60e3, 300e3, 1800e3, 7200e3, 21600e3][attempt - 1] ?? 0
  const status: LogStatus = g.fail ? (attempt >= 5 ? 'failed' : 'retrying') : 'success'
  const body = j({ id: `evt_${hex(r, 14)}`, type: eventType, created: iso(t), data: { patient_mrn: phi(g.patient.mrn), reference: `apt_${hex(r, 8)}` } })
  return {
    id: `log_${hex(r, 12)}`, source: 'webhooks', at: iso(t), status, latency, correlationId: g.corr, traceId: g.trace, tenant: g.tenant, phi: true, patientMrn: g.patient.mrn,
    summary: `${eventType} → ${new URL(endpoint).host}`, errorCode: g.fail?.code, errorText: g.fail?.title,
    d: { eventType, endpoint, attempt, code, nextRetry: status === 'retrying' ? iso(Math.max(T0 + 30e3, t + backoff)) : undefined },
    hops: hops(t, latency, g.fail, status === 'retrying', { transformed: 'Signed with HMAC-SHA256 (whsec_••••4f1c)', delivered: `POST ${endpoint}`, ack: `${code} OK from receiver` }),
    request: { kind: 'json', headers: H(['content-type', 'application/json'], ['soh-signature', `t=${Math.floor(t / 1000)},v1=${hex(r, 64)}`], ['soh-event-id', `evt_${hex(r, 14)}`], ['soh-delivery-attempt', `${attempt}/5`], ['traceparent', `00-${g.trace}-${hex(r, 16)}-01`]), body },
    response: { kind: g.fail ? 'text' : 'json', headers: H([':status', String(code)], ['content-type', g.fail ? 'text/html' : 'application/json'], ...(g.fail ? [['retry-after', '120'] as [string, string]] : [])), body: g.fail ? '<html><body><h1>503 Service Unavailable</h1>Scheduled maintenance in progress.</body></html>' : j({ received: true }) },
  }
}

function hl7Msg(g: Gen, type: string, ctrl: string, fac: string): string {
  const p = g.patient
  const [last, first, mid] = (() => { const n = p.name.split(' '); return [n[n.length - 1].toUpperCase(), n[0].toUpperCase(), n.length > 2 ? n[1].toUpperCase() : ''] })()
  const dob = `${new Date(T0).getFullYear() - p.age}0312`
  const pid = `PID|1||${phi(p.mrn)}^^^${fac}^MR~${p.nhid ? phi(p.nhid) + '^^^NHID^NI' : ''}||${phi(`${last}^${first}^${mid}`)}||${dob}|${p.sex}|||${phi(`Ward 4^^${p.city}^^44600^NP`)}||${phi(p.phone.replace(/\s/g, ''))}`
  // Outbound (SOH-originated registration/orders) are addressed to the hospital interface engine; inbound come from HIS/LIS.
  const msh = (t: string) => (t.startsWith('ORM') || t.startsWith('ADT^A04')
    ? `MSH|^~\\&|SOH|SOH|IFENGINE|${fac}|${hl7ts(g.t)}||${t}|${ctrl}|P|2.5.1`
    : `MSH|^~\\&|${t.startsWith('ORU') ? 'LABTRAK' : 'HMIS'}|${t.startsWith('ORU') ? 'LAB01' : fac}|SOH|SOH|${hl7ts(g.t)}||${t}|${ctrl}|P|2.5.1`)
  if (type.startsWith('ADT')) {
    const ev = type.slice(4, 7)
    return [msh(`${type}^ADT_A01`), `EVN|${ev}|${hl7ts(g.t)}`, pid, `PV1|1|O|CARD^OPD3^01||||p1^SHARMA^ANANYA|||CAR||||||||OP|${phi('V' + hl7ts(g.t).slice(2, 10) + ctrl.slice(-3))}`].join('\r')
  }
  if (type.startsWith('ORU')) {
    const bad = g.fail?.code === 'LIS-OBX5'
    return [msh('ORU^R01^ORU_R01'), pid, `ORC|RE|ORD${ctrl.slice(-6)}|${ctrl}`, `OBR|1|ORD${ctrl.slice(-6)}|${ctrl}|24323-8^Comprehensive metabolic panel^LN|||${hl7ts(g.t - 5400e3)}|||||||||p2^MEHTA^ROHAN||||||${hl7ts(g.t)}||CH|F`,
      `OBX|1|NM|2823-3^Potassium^LN||${bad ? '98.0' : '4.6'}|mmol/L|3.5-5.1|${bad ? 'HH' : 'N'}|||F`, 'OBX|2|NM|2951-2^Sodium^LN||139|mmol/L|135-145|N|||F', 'OBX|3|NM|2160-0^Creatinine^LN||1.4|mg/dL|0.7-1.3|H|||F'].join('\r')
  }
  return [msh('ORM^O01^ORM_O01'), pid, `ORC|NW|ORD${ctrl.slice(-6)}||||||^^^${hl7ts(g.t)}^^R`, `OBR|1|ORD${ctrl.slice(-6)}||30746-2^Echocardiogram^LN|||${hl7ts(g.t)}|||||||||p1^SHARMA^ANANYA`].join('\r')
}

function genHl7(g: Gen, forcedType?: string): LogEvent {
  const { r, t } = g
  const fhir = !forcedType && !g.fail && r() < 0.3
  const fac = 'HOSP01'
  const ctrl = `${fhir ? 'FH' : 'MSG'}${int(r, 10000000, 99999999)}`
  if (fhir) {
    const res = pick(r, ['Bundle', 'Patient', 'Observation'] as const)
    const latency = int(r, 90, 640)
    const body = res === 'Observation' ? j({ resourceType: 'Observation', status: 'final', code: { coding: [{ system: 'http://loinc.org', code: '29463-7', display: 'Body weight' }] }, subject: { reference: `Patient/${phi(g.patient.mrn)}` }, effectiveDateTime: iso(t), valueQuantity: { value: phi(82.4), unit: 'kg' } })
      : res === 'Patient' ? j({ resourceType: 'Patient', identifier: [{ system: 'urn:soh:mrn', value: phi(g.patient.mrn) }], name: [{ text: phi(g.patient.name) }], gender: g.patient.sex === 'M' ? 'male' : 'female', telecom: [{ system: 'phone', value: phi(g.patient.phone) }] })
      : j({ resourceType: 'Bundle', type: 'transaction', entry: [{ request: { method: 'PUT', url: `Patient/${phi(g.patient.mrn)}` } }, { request: { method: 'POST', url: 'Encounter' } }, { request: { method: 'POST', url: 'DiagnosticReport' } }, { request: { method: 'POST', url: 'Observation' } }] })
    return {
      id: `log_${hex(r, 12)}`, source: 'hl7', at: iso(t), status: 'success', latency, correlationId: g.corr, traceId: g.trace, tenant: g.tenant, phi: true, patientMrn: g.patient.mrn,
      summary: `FHIR ${res} ${res === 'Bundle' ? 'transaction → national HIE' : res === 'Patient' ? 'upsert from HIS' : 'from RPM'}`,
      d: { standard: 'FHIR R4', messageType: res === 'Bundle' ? 'Bundle (transaction)' : res, system: res === 'Bundle' ? 'National HIE (FHIR R4)' : res === 'Patient' ? 'HIS (HMIS FHIR façade)' : 'SOH RPM', direction: res === 'Patient' ? 'inbound' : 'outbound', ack: '—', controlId: ctrl },
      hops: hops(t, latency, undefined, false, { validated: 'Validated against FHIR R4 + national IG profiles', transformed: 'Terminology mapped (LOINC, SNOMED CT)', ack: res === 'Bundle' ? '200 OK — 4 entries created' : '201 Created' }),
      request: { kind: 'json', headers: H(['content-type', 'application/fhir+json; fhirVersion=4.0'], ['authorization', 'Bearer ••••'], ['x-correlation-id', g.corr]), body },
      response: { kind: 'json', headers: H([':status', res === 'Bundle' ? '200' : '201'], ['content-type', 'application/fhir+json']), body: j(res === 'Bundle' ? { resourceType: 'Bundle', type: 'transaction-response', entry: Array.from({ length: 4 }, () => ({ response: { status: '201 Created' } })) } : { resourceType: 'OperationOutcome', issue: [{ severity: 'information', code: 'informational', diagnostics: 'Created' }] }) },
    }
  }
  const type = forcedType ?? (g.fail?.code === 'LIS-OBX5' ? 'ORU^R01' : g.fail?.code === 'HIS-PID3' ? 'ADT^A08' : pick(r, ['ADT^A04', 'ADT^A08', 'ORU^R01', 'ORU^R01', 'ORM^O01']))
  const ack: Hl7D['ack'] = g.fail?.code === 'LIS-OBX5' ? 'AE' : g.fail?.code === 'HIS-PID3' ? 'AR' : 'AA'
  const raw = hl7Msg(g, type, ctrl, fac)
  const latency = int(r, 40, 380)
  const sys = type.startsWith('ORU') ? 'LIS (LabTrak)' : type.startsWith('ORM') ? 'LIS / RIS order router' : 'HIS (HMIS)'
  const outbound = type === 'ORM^O01' || type === 'ADT^A04'
  // ACK sender: the hospital's interface engine for outbound messages; SOH only acknowledges what it receives.
  const ackMsh = outbound ? `MSH|^~\\&|IFENGINE|${fac}|SOH|SOH` : `MSH|^~\\&|SOH|SOH|${type.startsWith('ORU') ? 'LABTRAK|LAB01' : 'HMIS|' + fac}`
  const ackRaw = [`${ackMsh}|${hl7ts(t + latency)}||ACK^${type.slice(4)}^ACK|ACK${ctrl.slice(3)}|P|2.5.1`, `MSA|${ack}|${ctrl}|${ack === 'AA' ? 'Message accepted' : g.fail!.title.split(': ')[1]}`,
    ...(ack === 'AE' ? ['ERR||OBX^1^5|207^Application internal error^HL70357|E||||Value 98.0 mmol/L outside plausible range 1.0-12.0 for LOINC 2823-3'] : ack === 'AR' ? ['ERR||PID^1^3|204^Unknown key identifier^HL70357|E||||MRN not registered'] : [])].join('\r')
  const what = type === 'ADT^A04' ? 'Register outpatient' : type === 'ADT^A08' ? 'Update patient information' : type === 'ORU^R01' ? 'Lab result' : 'New order (echo)'
  return {
    id: `log_${hex(r, 12)}`, source: 'hl7', at: iso(t), status: ack === 'AA' ? 'success' : 'failed', latency, correlationId: g.corr, traceId: g.trace, tenant: g.tenant, phi: true, patientMrn: g.patient.mrn,
    summary: `${type} · ${what}`, errorCode: g.fail?.code, errorText: g.fail?.title,
    d: { standard: 'HL7 v2.5.1', messageType: type, system: sys, direction: type === 'ORM^O01' || type === 'ADT^A04' ? 'outbound' : 'inbound', ack, controlId: ctrl },
    hops: hops(t, latency, g.fail, false, (type === 'ORM^O01' || type === 'ADT^A04') ? { received: 'Generated by SOH ' + (type === 'ORM^O01' ? 'order service' : 'registration service'), validated: 'HL7 v2.5.1 structure & table checks', transformed: 'Mapped from canonical model to site HL7 profile', delivered: 'Sent over MLLP/TLS to interface engine (10.12.30.5:6661)', ack: `MSA-1 ${ack} received from ${type === 'ORM^O01' ? 'LIS/RIS' : 'HIS'}` } : { received: 'MLLP over TLS from interface engine (10.12.30.5:6661)', validated: 'HL7 v2.5.1 structure & table checks', transformed: 'Mapped to FHIR R4 (v2-to-FHIR IG)', delivered: 'Filed to clinical data store', ack: `MSA-1 ${ack} returned` }),
    request: { kind: 'hl7', headers: H(['transport', 'MLLP/TLS'], ['peer', '10.12.30.5:6661'], ['x-correlation-id', g.corr]), body: raw },
    response: { kind: 'hl7', headers: H(['transport', 'MLLP/TLS'], ['ack-mode', 'original']), body: ackRaw },
  }
}

function genPayment(g: Gen, forced?: { gw: string; status: PayD['payStatus'] }): LogEvent {
  const { r, t } = g
  const gw = forced ? GATEWAYS.find((x) => x.g === forced.gw)! : g.fail?.code === 'KHALTI-SIG' ? GATEWAYS[0] : g.fail?.code === 'ESEWA-RECON' ? GATEWAYS[1] : pick(r, GATEWAYS)
  const amount = pick(r, [500, 900, 1000, 1200, 1500, 2400, 3500, 6200, 12800])
  const payStatus: PayD['payStatus'] = forced?.status ?? (g.fail?.code === 'KHALTI-SIG' ? 'initiated' : r() < 0.06 ? 'refunded' : r() < 0.1 ? 'initiated' : 'success')
  const sig: PayD['signature'] = g.fail?.code === 'KHALTI-SIG' ? 'failed' : payStatus === 'initiated' ? 'n/a' : 'verified'
  const recon: PayD['recon'] = g.fail?.code === 'ESEWA-RECON' ? 'mismatch' : payStatus === 'initiated' ? 'pending' : t < T0 - 30 * 3600e3 ? 'matched' : r() < 0.5 ? 'pending' : 'matched'
  const txnId = gw.g === 'Khalti' ? alnum(r, 22) : gw.g === 'eSewa' ? `000${alnum(r, 4)}${int(r, 1000, 9999)}` : gw.g.startsWith('UPI') ? `pay_${alnum(r, 14)}` : String(int(r, 100000000, 999999999))
  const ref = `SOH-${new Date(t).toISOString().slice(2, 10).replace(/-/g, '')}-${int(r, 10000, 99999)}`
  const latency = int(r, 380, 2200)
  const st = g.fail?.code === 'KHALTI-SIG' ? 'held' : g.fail ? 'failed' : 'success'
  const callbackBody = gw.g === 'Khalti' ? j({ pidx: txnId, transaction_id: alnum(r, 22), tidx: alnum(r, 22), amount: amount * 100, total_amount: amount * 100, mobile: phi(g.patient.phone.replace(/\s/g, '').slice(-10)), status: payStatus === 'success' ? 'Completed' : 'Pending', purchase_order_id: ref })
    : gw.g === 'eSewa' ? j({ transaction_code: txnId, status: 'COMPLETE', total_amount: amount.toFixed(1), transaction_uuid: ref, product_code: 'EPAYTEST', signed_field_names: 'transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names', signature: hex(r, 44) })
    : j({ id: txnId, amount: amount * 100, currency: gw.cur, status: payStatus === 'refunded' ? 'refunded' : 'captured', order_id: ref, email: phi(g.patient.email), contact: phi(g.patient.phone) })
  return {
    id: `log_${hex(r, 12)}`, source: 'payments', at: iso(t), status: statusOf(g), latency, correlationId: g.corr, traceId: g.trace, tenant: g.tenant, phi: true, patientMrn: g.patient.mrn,
    summary: `${gw.g} · ${payStatus === 'refunded' ? 'Refund' : payStatus === 'initiated' ? 'Payment initiated' : 'Payment callback'}`, errorCode: g.fail?.code, errorText: g.fail?.title,
    d: { gateway: gw.g, txnId, merchantRef: ref, amount, currency: gw.cur, payStatus, callback: payStatus !== 'initiated' || g.fail?.code === 'KHALTI-SIG', signature: sig, recon },
    hops: hops(t, latency, g.fail, false, { received: `Callback from ${gw.g} (IP allow-listed)`, validated: sig === 'verified' ? 'Signature verified (HMAC-SHA256)' : 'No signature on initiate', transformed: `Matched to invoice ${ref}`, delivered: 'Receipt posted to billing ledger', ack: recon === 'matched' ? 'Reconciled with T+1 settlement file' : 'Awaiting settlement file' }),
    request: { kind: 'json', headers: H(['content-type', 'application/json'], ['user-agent', `${gw.g.split(' ')[0]}-Callback/2.0`], ...(gw.g === 'Khalti' ? [['x-khalti-signature', hex(r, 64)] as [string, string]] : []), ['x-correlation-id', g.corr]), body: callbackBody },
    response: { kind: 'json', headers: H([':status', st === 'held' ? '202' : '200']), body: j(st === 'held' ? { status: 'held', reason: 'signature_mismatch', action: 'verify_via_lookup_api' } : { status: 'ok', receipt: `RCPT-${int(r, 40000, 49999)}` }) },
  }
}

function genMsg(g: Gen, forced?: { channel: MsgD['channel']; template: string }): LogEvent {
  const { r, t } = g
  const channel: MsgD['channel'] = forced?.channel ?? (g.fail?.code === 'WA-131047' ? 'WhatsApp' : g.fail?.code === 'SMS-DND' ? 'SMS' : pick(r, ['SMS', 'SMS', 'WhatsApp', 'WhatsApp', 'Email']))
  const nepal = g.patient.phone.startsWith('+977')
  const provider = channel === 'SMS' ? (nepal ? pick(r, ['Sparrow SMS', 'Aakash SMS']) : 'Gupshup (DLT)') : channel === 'WhatsApp' ? 'Meta WhatsApp Cloud API' : 'Amazon SES (ap-south-1)'
  const template = forced?.template ?? (g.fail?.code === 'WA-131047' ? 'rpm_alert_followup_v1 (session)' : pick(r, TEMPLATES))
  const msgStatus: MsgD['msgStatus'] = g.fail ? 'failed' : channel === 'WhatsApp' ? pick(r, ['delivered', 'read', 'read', 'sent']) : channel === 'Email' ? pick(r, ['delivered', 'sent']) : pick(r, ['delivered', 'delivered', 'sent', 'queued'])
  const segments = channel === 'SMS' ? (template.includes('reminder') || template.includes('confirmation') ? 2 : 1) : 1
  const cost = channel === 'SMS' ? segments * (nepal ? 1.2 : 0.18) : channel === 'WhatsApp' ? (template.includes('otp') ? 0.35 : 0.82) : 0.01
  const dlr = g.fail?.code === 'SMS-DND' ? 'UNDELIV (NTC)' : g.fail?.code === 'WA-131047' ? '131047' : channel === 'SMS' ? (msgStatus === 'delivered' ? 'DELIVRD' : msgStatus === 'queued' ? '—' : 'ACCEPTD') : channel === 'WhatsApp' ? msgStatus : msgStatus === 'delivered' ? '250 OK' : '—'
  const recipient = channel === 'Email' ? maskEmail(g.patient.email) : maskPhone(g.patient.phone)
  const latency = int(r, 300, 2400)
  return {
    id: `log_${hex(r, 12)}`, source: 'messaging', at: iso(t), status: statusOf(g), latency, correlationId: g.corr, traceId: g.trace, tenant: g.tenant, phi: true, patientMrn: g.patient.mrn,
    summary: `${channel} · ${template.replace(/_v\d.*$/, '').replace(/_/g, ' ')}`, errorCode: g.fail?.code, errorText: g.fail?.title,
    d: { channel, provider, template, recipient, msgStatus, dlr, cost, segments },
    hops: hops(t, latency, g.fail, false, { transformed: `Rendered template ${template} (${segments} segment${segments > 1 ? 's' : ''})`, delivered: `Submitted to ${provider}`, ack: `DLR ${dlr}` }),
    request: { kind: 'json', headers: H(['content-type', 'application/json'], ['authorization', 'Bearer ••••'], ['x-correlation-id', g.corr]), body: channel === 'WhatsApp'
      ? j({ messaging_product: 'whatsapp', to: phi(g.patient.phone.replace(/\s/g, '')), type: g.fail ? 'text' : 'template', ...(g.fail ? { text: { body: phi('Following up on your readings today…') } } : { template: { name: template, language: { code: 'en' }, components: [{ type: 'body', parameters: [{ type: 'text', text: phi(g.patient.name.split(' ')[0]) }] }] } }) })
      : channel === 'SMS' ? j({ to: phi(g.patient.phone.replace(/\s/g, '')), from: 'SOH-CARE', text: phi(`Dear ${g.patient.name.split(' ')[0]}, your appointment is confirmed for tomorrow 10:30. Reply C to cancel.`), dlr_url: 'https://hooks.soh.health/dlr/sms' })
      : j({ to: phi(g.patient.email), template, subject: 'Your lab report is ready', configuration_set: 'transactional' }) },
    response: { kind: 'json', headers: H([':status', g.fail?.code === 'WA-131047' ? '400' : '200']), body: g.fail?.code === 'WA-131047' ? j({ error: { message: 'Re-engagement message', type: 'OAuthException', code: 131047, error_data: { details: 'More than 24 hours have passed since the recipient last replied to the sender number.' } } }) : j({ message_id: `${channel === 'WhatsApp' ? 'wamid.' : ''}${hex(r, 24)}`, status: msgStatus }) },
  }
}

function genNhid(g: Gen): LogEvent {
  const { r, t } = g
  const india = !g.patient.phone.startsWith('+977')
  const [pc, pl] = pick(r, PURPOSES)
  const consentStatus: NhidD['consentStatus'] = g.fail ? 'EXPIRED' : pick(r, ['GRANTED', 'GRANTED', 'REQUESTED', 'DENIED', 'REVOKED'])
  const operation = pick(r, ['consent-requests/on-init', 'consents/hip/notify', 'health-information/hiu/request', 'health-information/transfer'])
  const art = `${hex(r, 8)}-${hex(r, 4)}-4${hex(r, 3)}-a${hex(r, 3)}-${hex(r, 12)}`
  const latency = int(r, 600, 3800)
  return {
    id: `log_${hex(r, 12)}`, source: 'nhid', at: iso(t), status: statusOf(g), latency, correlationId: g.corr, traceId: g.trace, tenant: g.tenant, phi: true, patientMrn: g.patient.mrn,
    summary: `${india ? 'ABDM' : 'NHID'} · ${operation}`, errorCode: g.fail?.code, errorText: g.fail?.title,
    d: { network: india ? 'ABDM (India)' : 'NHID (Nepal)', artefactId: art, hip: pick(r, HIPS), hiu: 'This hospital (HIU)', purpose: `${pl} (${pc})`, consentStatus, operation },
    hops: hops(t, latency, g.fail, false, { received: `Gateway callback (${india ? 'dev.abdm.gov.in' : 'gateway.nhid.gov.np'})`, validated: 'JWS signature verified against gateway certs', transformed: 'Consent artefact stored; FHIR bundle decrypted (ECDH Curve25519)', ack: '202 Accepted' }),
    request: { kind: 'json', headers: H(['content-type', 'application/json'], ['x-cm-id', india ? 'sbx' : 'nhid-np'], ['request-id', `${hex(r, 8)}-${hex(r, 4)}`], ['timestamp', iso(t)]), body: j({ requestId: `${hex(r, 8)}-${hex(r, 4)}-${hex(r, 4)}`, consent: { id: art, status: consentStatus, purpose: { code: pc, text: pl }, patient: { id: phi(india ? `${g.patient.name.split(' ')[0].toLowerCase()}@sbx` : g.patient.nhid ?? '91-0000-0000-0000') }, hip: { name: pick(r, HIPS) }, permission: { accessMode: 'VIEW', dateRange: { from: iso(T0 - 365 * 86400e3), to: iso(T0) }, dataEraseAt: iso(T0 + 30 * 86400e3) } } }) },
    response: { kind: 'json', headers: H([':status', g.fail ? '410' : '202']), body: g.fail ? j({ error: { code: 'CONSENT_EXPIRED', message: 'Consent artefact expired' } }) : '' },
  }
}

function genDevice(g: Gen): LogEvent {
  const { r, t } = g
  const dv = g.fail?.code === 'DEXCOM-TOKEN' ? DEVICES[2] : g.fail?.code === 'OMRON-DUP' ? DEVICES[1] : pick(r, DEVICES)
  const dataType = pick(r, dv.types)
  const received = g.fail?.code === 'DEXCOM-TOKEN' ? 0 : dataType === 'CGM glucose' ? 288 : dataType === 'Steps' ? int(r, 24, 96) : int(r, 1, 14)
  const rejected = g.fail?.code === 'OMRON-DUP' ? int(r, 2, 9) : g.fail ? 0 : r() < 0.15 ? int(r, 1, 3) : 0
  const rejectReason = g.fail?.code === 'OMRON-DUP' ? 'Duplicate (same timestamp + serial)' : g.fail?.code === 'DEXCOM-TOKEN' ? 'invalid_grant — token revoked' : rejected ? pick(r, ['Implausible value (HR 312 bpm)', 'Timestamp in the future', 'Unit mismatch (lb → kg) corrected']) : undefined
  const latency = int(r, 160, 1400)
  const status: LogStatus = g.fail?.code === 'DEXCOM-TOKEN' ? 'failed' : 'success'
  return {
    id: `log_${hex(r, 12)}`, source: 'devices', at: iso(t), status, latency, correlationId: g.corr, traceId: g.trace, tenant: g.tenant, phi: true, patientMrn: g.patient.mrn,
    summary: `${dv.vendor} · ${dataType}`, errorCode: g.fail?.code, errorText: g.fail?.title,
    d: { vendor: dv.vendor, dataType, received, rejected, rejectReason, syncLag: `${int(r, 1, 18)} min` },
    hops: hops(t, latency, g.fail?.code === 'DEXCOM-TOKEN' ? g.fail : undefined, false, { validated: rejected ? `${rejected} record(s) rejected: ${rejectReason}` : 'Plausibility rules passed', transformed: 'Mapped to FHIR Observation (UCUM units)', delivered: 'Written to RPM timeline', ack: 'Risk model re-scored' }),
    request: { kind: 'json', headers: H(['content-type', 'application/json'], ['x-device-vendor', dv.vendor]), body: j({ patient_ref: phi(g.patient.mrn), device: { vendor: dv.vendor, serial: phi(`SN${alnum(r, 10)}`) }, type: dataType, count: received + rejected, window: { from: iso(t - 3600e3), to: iso(t) } }) },
    response: { kind: 'json', headers: H([':status', status === 'failed' ? '401' : '200']), body: j(status === 'failed' ? { error: 'invalid_grant', error_description: 'Refresh token revoked by user' } : { accepted: received, rejected, reasons: rejectReason ? [rejectReason] : [] }) },
  }
}

function genAi(g: Gen): LogEvent {
  const { r, t } = g
  const f = pick(r, AI_FEATURES)
  const tokensIn = f.model === 'Scribe' ? int(r, 4200, 9800) : f.model === 'Sentinel' ? 0 : int(r, 600, 3400)
  const tokensOut = f.model === 'Sentinel' ? 0 : int(r, 120, 900)
  const confidence = Math.round((0.62 + r() * 0.35) * 100) / 100
  const outcome: AiD['outcome'] = g.fail ? 'not shown' : f.model === 'Sentinel' ? pick(r, ['accepted', 'accepted', 'rejected']) : t > T0 - 20 * 60e3 && r() < 0.3 ? 'pending review' : pick(r, ['accepted', 'accepted', 'accepted', 'modified', 'modified', 'rejected'])
  const latency = g.fail ? 20000 : f.model === 'Scribe' ? int(r, 3800, 9200) : int(r, 400, 2600)
  return {
    id: `log_${hex(r, 12)}`, source: 'ai', at: iso(t), status: statusOf(g), latency, correlationId: g.corr, traceId: g.trace, tenant: g.tenant, phi: false, patientMrn: g.patient.mrn,
    summary: `${f.feature}`, errorCode: g.fail?.code, errorText: g.fail?.title,
    d: { feature: f.feature, model: `${f.model} v${f.version.split('-')[1].split('.').slice(0, 2).join('.')}`, version: f.version, tokensIn, tokensOut, confidence, outcome },
    hops: hops(t, latency, g.fail, false, { validated: 'PHI-safe routing: in-region model endpoint (ap-south-1), zero data retention', transformed: 'Prompt assembled from approved template', delivered: 'Output shown to clinician with AI label', ack: `Clinician decision: ${outcome}` }),
    request: { kind: 'json', headers: H(['content-type', 'application/json'], ['x-model', f.version], ['x-data-retention', 'none']), body: j({ model: f.version, input: '[redacted — clinical content is never written to integration logs]', input_tokens: tokensIn, temperature: 0.2 }) },
    response: { kind: 'json', headers: H([':status', g.fail ? '504' : '200']), body: g.fail ? j({ error: 'upstream_timeout', budget_ms: 20000 }) : j({ output: '[redacted]', output_tokens: tokensOut, confidence, safety: { blocked: false, filters: ['phi-leak', 'dosage-bounds'] } }) },
  }
}

const AGENTS = ['Bina Gurung', 'Sanjana Rai', 'Bikram Tamang', 'Asmita KC', 'Prakash Yadav', 'Nirmala Gurung', 'Rahul Verma']
const IVR = [
  ['Language: English › 1 Appointments › 1 New booking', 'Appointments · English', 'Booked appointment'], ['भाषा: नेपाली › 1 Appointments › 2 Reschedule', 'Appointments · Nepali', 'Rescheduled appointment'],
  ['Language: English › 3 Lab reports', 'Reports & results', 'Report link sent by SMS'], ['भाषा: नेपाली › 4 Billing & insurance', 'Billing · Nepali', 'Info given'],
  ['Language: Hindi › 1 Appointments › 1 New booking', 'Appointments · Hindi', 'Booked appointment'], ['Language: English › 9 Emergency', 'Emergency bridge', 'Transferred to hospital ED desk'],
] as const
function genTel(g: Gen): LogEvent {
  const { r, t } = g
  const ten = TENANTS.find((x) => x.id === g.tenant) ?? TENANTS[0]
  const outbound = g.fail?.code === 'SIP-486' || (!g.fail && r() < 0.25)
  const [ivrPath, queue, disp0] = outbound ? ['— (outbound callback)', 'Callbacks', 'Callback completed'] as const : pick(r, IVR)
  const abandoned = !g.fail && !outbound && r() < 0.08
  const sip = g.fail?.code === 'SIP-486' ? 486 : g.fail?.code === 'SIP-408' ? 408 : abandoned ? 487 : 200
  const sipText = { 200: 'OK', 486: 'Busy Here', 408: 'Request Timeout', 487: 'Request Terminated' }[sip] ?? 'OK'
  const answered = sip === 200
  const wait = outbound ? 0 : abandoned ? int(r, 95, 240) : int(r, 4, 75)
  const talk = answered ? int(r, 45, 520) : 0
  const agent = answered ? pick(r, AGENTS) : null
  const mos = answered ? (g.fail?.code === 'MOS-LOW' ? Math.round((2.3 + r() * 0.6) * 10) / 10 : Math.round((3.9 + r() * 0.5) * 10) / 10) : null
  const carrier = ten.did.startsWith('+977') ? pick(r, ['Nepal Telecom SIP trunk', 'Ncell SIP trunk']) : ten.did.startsWith('+91') ? 'Tata Tele SIP trunk (IN)' : ten.did.startsWith('+880') ? 'Grameenphone SIP (BD)' : 'du SIP trunk (UAE)'
  const disposition = g.fail?.code === 'SIP-486' ? 'Busy — retry in 15 min' : g.fail?.code === 'SIP-408' ? 'Carrier timeout — failed over' : abandoned ? 'Abandoned in queue' : disp0
  const callId = `${hex(r, 16)}@sbc1.soh-cc.net`
  const latency = sip === 408 ? 32000 : int(r, 120, 640)
  const caller = maskPhone(g.patient.phone)
  const status: LogStatus = g.fail ? (g.fail.code === 'SIP-486' ? 'retrying' : 'failed') : 'success'
  return {
    id: `log_${hex(r, 12)}`, source: 'telephony', at: iso(t), status, latency, correlationId: g.corr, traceId: g.trace, tenant: g.tenant, phi: true, patientMrn: g.patient.mrn,
    summary: `${outbound ? 'Outbound callback' : 'Inbound call'} · ${ten.short} · ${disposition}`, errorCode: g.fail?.code, errorText: g.fail?.title,
    d: { direction: outbound ? 'outbound' : 'inbound', did: ten.did, hospital: ten.name, caller, ivrPath, queue, wait, agent, talk, disposition, recordingId: answered ? `rec_${hex(r, 10)}` : null, carrier, sip, sipText, mos },
    hops: hops(t, latency, g.fail?.code === 'MOS-LOW' ? undefined : g.fail, status === 'retrying', { received: `SIP INVITE via ${carrier} → SBC (TLS/SRTP)`, validated: `DID ${ten.did} → ${ten.short} routing profile`, transformed: outbound ? 'Dialler campaign: scheduled callbacks' : `IVR: ${ivrPath}`, delivered: agent ? `Answered by ${agent} after ${wait}s in “${queue}”` : 'No agent leg', ack: answered ? `CDR written · recording stored (encrypted, 90 days)${mos ? ` · MOS ${mos}` : ''}` : 'CDR written' }),
    request: { kind: 'text', headers: H(['transport', 'SIP/TLS 5061'], ['Call-ID', callId], ['From', `<sip:${phi(g.patient.phone.replace(/\s/g, ''))}@${carrier.split(' ')[0].toLowerCase()}.sip>`], ['To', `<sip:${ten.did.replace(/\s/g, '')}@sbc1.soh-cc.net>`], ['x-correlation-id', g.corr]),
      body: `${outbound ? 'INVITE sip:' + phi(g.patient.phone.replace(/\s/g, '')) : 'INVITE sip:' + ten.did.replace(/\s/g, '')}@sbc1.soh-cc.net SIP/2.0\nVia: SIP/2.0/TLS 10.40.2.11:5061;branch=z9hG4bK${hex(r, 10)}\nMax-Forwards: 69\nCSeq: 1 INVITE\nContent-Type: application/sdp\n\nv=0\no=- ${int(r, 100000, 999999)} 1 IN IP4 10.40.2.11\nm=audio ${int(r, 16000, 32000)} RTP/SAVP 0 8 101\na=rtpmap:0 PCMU/8000\na=crypto:1 AES_CM_128_HMAC_SHA1_80 inline:••••` },
    response: { kind: 'json', headers: H(['sip-status', `${sip} ${sipText}`]), body: j({ call_id: callId, hospital: ten.short, did: ten.did, direction: outbound ? 'outbound' : 'inbound', caller: phi(g.patient.phone), ivr_path: ivrPath, queue, wait_s: wait, agent, talk_s: talk, disposition, sip_final: `${sip} ${sipText}`, mos, jitter_ms: mos ? (mos < 3 ? int(r, 62, 110) : int(r, 4, 18)) : null, recording_id: answered ? `rec_${hex(r, 10)}` : null }) },
  }
}

const GENS: Record<LogSource, (g: Gen) => LogEvent> = { api: genApi, webhooks: (g) => genWebhook(g), hl7: (g) => genHl7(g), payments: (g) => genPayment(g), messaging: (g) => genMsg(g), nhid: genNhid, devices: genDevice, ai: genAi, telephony: genTel }
const WEIGHT: [LogSource, number][] = [['api', 30], ['webhooks', 11], ['hl7', 16], ['payments', 9], ['messaging', 14], ['nhid', 3], ['devices', 10], ['ai', 7], ['telephony', 5]]
function weightedSource(r: R): LogSource { let x = r() * 100; for (const [s, w] of WEIGHT) { if ((x -= w) < 0) return s } return 'api' }

/** One booking → payment → SMS → webhook to HIS → ADT^A04, all sharing a correlation & trace ID. */
function journey(r: R, t: number, tenant: string, patient: (typeof PATIENTS)[number], opts: { payFail?: boolean; waFail?: boolean } = {}): LogEvent[] {
  const corr = `corr_${hex(r, 16)}`
  const trace = hex(r, 32)
  const base = { r, tenant, corr, trace, patient }
  const out: LogEvent[] = []
  const api = genApi({ ...base, t })
  if (api.source === 'api') { api.d.method = 'POST'; api.d.code = 201; api.summary = 'POST Create appointment'; api.d.path = '/v1/appointments' }
  out.push(api)
  out.push(genPayment({ ...base, t: t + 42e3, fail: opts.payFail ? ERRORS.find((e) => e.code === 'KHALTI-SIG') : undefined }, opts.payFail ? { gw: 'Khalti', status: 'initiated' } : undefined))
  if (!opts.payFail) {
    out.push(genMsg({ ...base, t: t + 47e3, fail: opts.waFail ? ERRORS.find((e) => e.code === 'WA-131047') : undefined }, { channel: opts.waFail ? 'WhatsApp' : 'SMS', template: 'appointment_confirmation_v4' }))
    out.push(genWebhook({ ...base, t: t + 48e3 }, WEBHOOK_EVENTS[0]))
    out.push(genHl7({ ...base, t: t + 51e3 }, 'ADT^A04'))
  }
  return out
}

const pools = new Map<string, LogEvent[]>()
function seedOf(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }

function pool(tenant: string): LogEvent[] {
  const hit = pools.get(tenant)
  if (hit) return hit
  const r = rng(seedOf(tenant) ^ 0x51a7)
  const out: LogEvent[] = []
  const ten = TENANTS.find((x) => x.id === tenant) ?? TENANTS[0]
  const N = Math.round(1000 * (0.35 + ten.factor * 0.65))
  for (let i = 0; i < N; i++) {
    // 55% in last 24h, denser toward now
    const recent = r() < 0.55
    const t = T0 - (recent ? Math.pow(r(), 1.6) * 24 * 3600e3 : 24 * 3600e3 + r() * 6 * 24 * 3600e3)
    const patient = pick(r, PATIENTS)
    if (r() < 0.06) { out.push(...journey(r, t, tenant, patient)); continue }
    const s = weightedSource(r)
    const errs = errBy(s)
    const fail = errs.length && r() < 0.05 ? pick(r, errs) : undefined
    out.push(GENS[s]({ r, t, tenant, corr: `corr_${hex(r, 16)}`, trace: hex(r, 32), patient, fail, retrying: fail && s === 'webhooks' ? r() < 0.6 : false }))
  }
  // Guarantee each catalogued error shows up recently, so the error panel always links to real rows.
  for (const e of ERRORS) {
    const n = Math.max(2, Math.min(5, Math.round(e.per24h / 6)))
    for (let k = 0; k < n; k++) {
      const t = T0 - r() * 20 * 3600e3 - 60e3
      out.push(GENS[e.source]({ r, t, tenant, corr: `corr_${hex(r, 16)}`, trace: hex(r, 32), patient: pick(r, PATIENTS), fail: e, retrying: e.source === 'webhooks' && k % 2 === 0 }))
    }
  }
  // Showcase journeys in the last hour
  out.push(...journey(r, T0 - 7 * 60e3, tenant, PATIENTS[0]))
  out.push(...journey(r, T0 - 23 * 60e3, tenant, PATIENTS[4], { waFail: true }))
  out.push(...journey(r, T0 - 41 * 60e3, tenant, PATIENTS[2], { payFail: true }))
  out.sort((a, b) => (a.at < b.at ? 1 : -1))
  pools.set(tenant, out)
  return out
}

// ---------------------------------------------------------------------------
// Queries
export interface LogQuery { network: boolean; tenant: string; range: RangeId; from?: number; to?: number; source: LogSource | 'all'; status: LogStatus | 'all'; q: string }
export function timeWindow(q: Pick<LogQuery, 'range' | 'from' | 'to'>): [number, number] {
  if (q.range === 'custom' && q.from && q.to) return [q.from, q.to]
  return [Date.now() - RANGE_MS[q.range === 'custom' ? '24h' : q.range], Date.now() + 60e3]
}
const tenantsFor = (t: string) => (t === 'all' ? TENANTS.map((x) => x.id) : [t])
const live: LogEvent[] = []

function matches(e: LogEvent, q: LogQuery, [a, b]: [number, number]) {
  const t = Date.parse(e.at)
  if (t < a || t > b) return false
  if (q.source !== 'all' && e.source !== q.source) return false
  if (!q.network && NETWORK_ONLY.includes(e.source)) return false
  if (q.status !== 'all' && e.status !== q.status) return false
  if (q.q) {
    const s = q.q.trim().toLowerCase()
    const hay = [e.id, e.correlationId, e.traceId, e.errorCode ?? '', e.summary, JSON.stringify(e.d)].join(' ').toLowerCase()
    if (!hay.includes(s)) return false
  }
  return true
}

export async function searchLogs(q: LogQuery, limit = 500) {
  await sleep(380 + Math.random() * 380)
  const w = timeWindow(q)
  const all = [...live.filter((e) => tenantsFor(q.tenant).includes(e.tenant)), ...tenantsFor(q.tenant).flatMap(pool)]
  const rows = all.filter((e) => matches(e, q, w)).sort((x, y) => (x.at < y.at ? 1 : -1))
  return { rows: rows.slice(0, limit), matched: rows.length, tookMs: Math.round(40 + Math.random() * 90) }
}

/** Every event across all sources sharing this correlation or trace ID. */
export async function relatedLogs(e: LogEvent) {
  await sleep(250 + Math.random() * 200)
  return [...live, ...pool(e.tenant)].filter((x) => x.correlationId === e.correlationId || x.traceId === e.traceId).sort((a, b) => (a.at > b.at ? 1 : -1))
}

// Aggregate stats (index-level volumes, not the sampled rows), bucketed for the chart.
export interface Bucket { t: number; label: string; ok: number; failed: number; retrying: number }
export interface Stats { total: number; failed: number; retrying: number; successRate: number; p95: number; buckets: Bucket[]; perSource: Record<LogSource, { total: number; failed: number }> }
const diurnal = (t: number) => { const h = new Date(t).getHours() + new Date(t).getMinutes() / 60; return 0.25 + 0.75 * Math.max(0, Math.sin(((h - 6) / 16) * Math.PI)) ** 0.8 }

export async function logStats(q: LogQuery): Promise<Stats> {
  await sleep(320 + Math.random() * 300)
  const [a, b0] = timeWindow(q)
  const b = Math.min(b0, Date.now())
  const span = b - a
  const n = q.range === '15m' ? 15 : q.range === '1h' ? 12 : q.range === '7d' ? 28 : 24
  const size = span / n
  const factor = tenantsFor(q.tenant).reduce((s, id) => s + (TENANTS.find((x) => x.id === id)?.factor ?? 1), 0)
  const srcs = q.source === 'all' ? sourcesFor(q.network).map((x) => x.id) : [q.source]
  const r = rng(seedOf(q.tenant + q.range + q.source) ^ Math.floor(a / 600e3))
  const perSource = Object.fromEntries(SOURCE_IDS.map((s) => [s, { total: 0, failed: 0 }])) as Stats['perSource']
  const buckets: Bucket[] = []
  for (let i = 0; i < n; i++) {
    const t = a + size * i
    let ok = 0, failed = 0, retrying = 0
    for (const s of srcs) {
      const p = PROFILE[s]
      const vol = Math.round((p.perHour * factor * diurnal(t + size / 2) * size) / 3600e3 * (0.85 + r() * 0.3))
      // a visible incident: Khalti/WhatsApp spike ~5h ago
      const spike = (s === 'messaging' || s === 'payments') && Math.abs(t - (T0 - 5 * 3600e3)) < size * 0.8 ? 4 : 1
      const f = Math.round(vol * p.err * spike * (0.6 + r() * 0.8))
      const rt = Math.round(vol * p.retry * (0.5 + r()))
      ok += vol - f - rt; failed += f; retrying += rt
      perSource[s].total += vol; perSource[s].failed += f
    }
    const d = new Date(t)
    const label = q.range === '7d' ? d.toLocaleDateString('en-GB', { weekday: 'short' }) + ' ' + String(d.getHours()).padStart(2, '0') + ':00' : d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    buckets.push({ t, label, ok: Math.max(0, ok), failed, retrying })
  }
  const total = buckets.reduce((s, x) => s + x.ok + x.failed + x.retrying, 0)
  const failed = buckets.reduce((s, x) => s + x.failed, 0)
  const retrying = q.range === '15m' || q.range === '1h' ? buckets.reduce((s, x) => s + x.retrying, 0) : Math.round(buckets.slice(-4).reduce((s, x) => s + x.retrying, 0))
  const p95 = srcs.length === 1 ? PROFILE[srcs[0]].p95 + int(r, -20, 40) : Math.round(srcs.reduce((s, x) => s + PROFILE[x].p95 * PROFILE[x].perHour, 0) / srcs.reduce((s, x) => s + PROFILE[x].perHour, 0)) + int(r, -15, 30)
  return { total, failed, retrying, successRate: total ? (total - failed) / total : 1, p95, buckets, perSource }
}

export async function errorGroups(q: LogQuery) {
  await sleep(300 + Math.random() * 250)
  const [a, b] = timeWindow(q)
  const hours = (Math.min(b, Date.now()) - a) / 3600e3
  const factor = tenantsFor(q.tenant).reduce((s, id) => s + (TENANTS.find((x) => x.id === id)?.factor ?? 1), 0)
  return ERRORS.filter((e) => (q.source === 'all' || e.source === q.source) && (q.network || !NETWORK_ONLY.includes(e.source)))
    .map((e) => ({ ...e, count: Math.round((e.per24h * hours) / 24 * factor), last: pool(tenantsFor(q.tenant)[0]).find((x) => x.errorCode === e.code)?.at }))
    .filter((e) => e.count > 0 || hours <= 1)
    .map((e) => ({ ...e, count: Math.max(e.count, hours <= 1 ? (e.per24h > 10 ? 1 : 0) : e.count) }))
    .filter((e) => e.count > 0)
    .sort((x, y) => y.count - x.count)
}

// Live tail: produce a fresh event "now" for the current filters.
let liveSeed = 1
export function tailEvent(q: LogQuery): LogEvent {
  const r = rng(Date.now() ^ (liveSeed++ * 7919))
  const tenant = q.tenant === 'all' ? pick(r, TENANTS).id : q.tenant
  let s = q.source === 'all' ? weightedSource(r) : q.source
  if (!q.network && NETWORK_ONLY.includes(s)) s = 'api'
  const errs = errBy(s)
  const fail = q.status === 'failed' || (q.status === 'all' && errs.length && r() < 0.06) ? pick(r, errs.length ? errs : ERRORS) : undefined
  const e = GENS[fail ? fail.source : s]({ r, t: Date.now(), tenant, corr: `corr_${hex(r, 16)}`, trace: hex(r, 32), patient: pick(r, PATIENTS), fail, retrying: fail?.source === 'webhooks' })
  live.unshift(e)
  if (live.length > 400) live.pop()
  return e
}

// ---------------------------------------------------------------------------
// Actions (all audited)
const actor = () => currentActor()

export async function redeliver(e: LogEvent, mode: 'retry' | 'redeliver' | 'replay'): Promise<LogEvent> {
  await sleep(900 + Math.random() * 700)
  const r = rng(Date.now())
  const ne: LogEvent = { ...structuredClone(e), id: `log_${hex(r, 12)}`, at: new Date().toISOString(), status: 'success', errorCode: undefined, errorText: undefined, latency: Math.max(40, Math.round(e.latency * 0.4)), fresh: true }
  ne.hops = ne.hops.length < 5 ? hops(Date.now(), ne.latency, undefined, false, {}) : ne.hops.map((h) => ({ ...h, ok: true, at: new Date().toISOString() }))
  ne.hops[0] = { ...ne.hops[0], note: `${mode === 'replay' ? 'Replayed' : mode === 'retry' ? 'Manually retried' : 'Redelivered'} by ${actor().actor} from ${e.id}` }
  if (ne.source === 'webhooks') { ne.d.attempt = Math.min(5, e.source === 'webhooks' ? e.d.attempt + 1 : 1); ne.d.code = 200; ne.d.nextRetry = undefined; ne.response = { kind: 'json', headers: [[':status', '200']], body: j({ received: true }) } }
  if (ne.source === 'hl7' && ne.d.standard === 'HL7 v2.5.1') { ne.d.ack = 'AA'; ne.response = { ...ne.response, body: ne.response.body.replace(/MSA\|A[ER]\|/, 'MSA|AA|').replace(/\rERR.*$/, '') } }
  if (ne.source === 'payments') { ne.d.signature = 'verified'; ne.d.payStatus = 'success' }
  if (ne.source === 'messaging') { ne.d.msgStatus = 'sent'; ne.d.dlr = 'ACCEPTD' }
  live.unshift(ne)
  pushAudit({ cat: 'admin', action: `${mode === 'replay' ? 'Replayed' : mode === 'retry' ? 'Retried' : 'Redelivered'} integration event`, resource: `${sourceLabel(e.source)} · ${e.id}`, outcome: 'success', detail: `New event ${ne.id} · correlation ${e.correlationId}` })
  return ne
}

export async function revealPhi(e: LogEvent, reason: string) {
  await sleep(500 + Math.random() * 300)
  const ref = `AUD-${Math.floor(Date.now() / 1000).toString(36).toUpperCase()}`
  pushAudit({ cat: 'phi', action: 'Revealed PHI in integration log', resource: `${sourceLabel(e.source)} · ${e.id}`, outcome: 'success', reason, patientMrn: e.patientMrn, detail: `Reveal ref ${ref}; auto-masks again after 5 minutes` })
  return { ref, expiresAt: new Date(Date.now() + 5 * 60e3).toISOString() }
}

export async function createIncident(e: LogEvent | null, f: { title: string; severity: string; assignee: string; notes: string }) {
  await sleep(800 + Math.random() * 500)
  const id = `INC-${20400 + Math.floor(Math.random() * 600)}`
  pushAudit({ cat: 'admin', action: `Created incident ticket ${id} (${f.severity})`, resource: e ? `${sourceLabel(e.source)} · ${e.id}` : 'Integration logs', outcome: 'success', detail: f.title })
  return { id }
}

export async function exportLogs(fmt: 'csv' | 'ndjson', count: number, scope: string) {
  await sleep(700 + Math.random() * 400)
  pushAudit({ cat: 'export', action: `Exported integration logs (${fmt.toUpperCase()}, ${count.toLocaleString()} rows, PHI masked)`, resource: scope, outcome: 'success', records: count, destination: 'Browser download' })
  return { ok: true }
}

export async function logAccess(scope: string) {
  pushAudit({ cat: 'admin', action: 'Opened integration log explorer', resource: scope, outcome: 'success', quiet: true })
}

/** Flat row for CSV / NDJSON export (PHI always masked in exports). */
export function flatten(e: LogEvent): Record<string, string | number | boolean> {
  const d = Object.fromEntries(Object.entries(e.d).map(([k, v]) => [k, typeof v === 'string' ? stripPhi(v) : (v as number | boolean)]))
  return { id: e.id, timestamp: e.at, source: e.source, status: e.status, latency_ms: e.latency, correlation_id: e.correlationId, trace_id: e.traceId, tenant: e.tenant, summary: e.summary, error_code: e.errorCode ?? '', ...d }
}
export function stripPhi(s: string) { return s.replace(/«([^»]*)»/g, (_, v: string) => maskToken(v)) }
export function maskToken(v: string) {
  if (/^\+?\d[\d\s-]{6,}$/.test(v)) return v.slice(0, 4) + '•'.repeat(Math.max(3, v.length - 7)) + v.slice(-3)
  if (/^MRN-/.test(v)) return 'MRN-•••' + v.slice(-3)
  if (v.includes('@')) return maskEmail(v)
  return v.replace(/[A-Za-z0-9]+/g, (w) => (w.length <= 1 ? '•' : w[0] + '•'.repeat(Math.min(6, w.length - 1))))
}

export const SAVED_VIEWS_DEFAULT: { id: string; name: string; q: Partial<LogQuery> }[] = [
  { id: 'v1', name: 'Failed payments (24h)', q: { source: 'payments', status: 'failed', range: '24h', q: '' } },
  { id: 'v2', name: 'HL7 NACKs from LIS', q: { source: 'hl7', status: 'failed', range: '7d', q: 'ORU' } },
  { id: 'v3', name: 'Webhooks retrying', q: { source: 'webhooks', status: 'retrying', range: '24h', q: '' } },
  { id: 'v4', name: 'WhatsApp failures', q: { source: 'messaging', status: 'failed', range: '24h', q: 'whatsapp' } },
  { id: 'v5', name: 'Call-centre SIP failures', q: { source: 'telephony', status: 'failed', range: '24h', q: '' } },
]
