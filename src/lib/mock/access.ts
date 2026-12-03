// Account approval (SRS 3.1), granular consent (3.25) and break-the-glass
// emergency access (3.31).

import { at, minsAgo, PATIENTS } from '../data'
import { sleep } from '../utils'
import { pushAudit } from './auditx'
import { createStore } from './store'

const lat = (min = 350, max = 800) => sleep(min + Math.random() * (max - min))
const mrnOf = (pid: string) => PATIENTS.find((p) => p.id === pid)?.mrn

// ===========================================================================
// New patient accounts — only the Nurse role may approve (SRS 3.1)
export interface Registration {
  id: string; name: string; age: number; sex: 'F' | 'M'; phone: string; email: string; city: string
  channel: 'Web portal' | 'Mobile app' | 'Front desk' | 'Kiosk'
  submittedAt: string; idDoc: string
  checks: { phone: boolean; email: boolean; nhid: 'matched' | 'not-provided' | 'mismatch'; id: 'verified' | 'uploaded' | 'missing'; consent: boolean }
  duplicate?: { mrn: string; name: string; score: number; reason: string }
  dependents?: number; note?: string
  status: 'pending' | 'approved' | 'rejected' | 'info-requested'
  decidedBy?: string; decidedAt?: string; mrn?: string; reason?: string
  submittedByYou?: boolean
}
const regs = createStore<Registration[]>([
  { id: 'REG-3107', name: 'Sabina Lama', age: 41, sex: 'F', phone: '+977 98412 30871', email: 'sabina.lama@example.com', city: 'Kathmandu', channel: 'Mobile app', submittedAt: minsAgo(18), idDoc: 'Citizenship certificate', checks: { phone: true, email: true, nhid: 'matched', id: 'verified', consent: true }, status: 'pending' },
  { id: 'REG-3106', name: 'Ram Bahadur K.C.', age: 66, sex: 'M', phone: '+977 98510 77214', email: '', city: 'Bhaktapur', channel: 'Front desk', submittedAt: minsAgo(42), idDoc: 'Citizenship certificate', checks: { phone: true, email: false, nhid: 'not-provided', id: 'uploaded', consent: true }, note: 'Registered at the OPD front desk on the patient’s behalf. Consent signed on the paper form and scanned.', status: 'pending' },
  { id: 'REG-3105', name: 'Rajesh K. Shrestha', age: 58, sex: 'M', phone: '+977 98010 22841', email: 'rajeshks58@example.com', city: 'Kathmandu', channel: 'Web portal', submittedAt: minsAgo(65), idDoc: 'Citizenship certificate', checks: { phone: true, email: true, nhid: 'matched', id: 'verified', consent: true }, duplicate: { mrn: 'MRN-204118', name: 'Rajesh Kumar Shrestha', score: 0.97, reason: 'Same phone number, date of birth and Health ID' }, status: 'pending' },
  { id: 'REG-3104', name: 'Anjali Pradhan', age: 29, sex: 'F', phone: '+977 98030 11456', email: 'anjali.p@example.com', city: 'Lalitpur', channel: 'Mobile app', submittedAt: minsAgo(140), idDoc: 'Passport', checks: { phone: true, email: true, nhid: 'not-provided', id: 'verified', consent: true }, dependents: 1, note: 'Added a dependent: daughter, 2 years.', status: 'pending' },
  { id: 'REG-3103', name: 'Dipesh Maharjan', age: 34, sex: 'M', phone: '+977 98234 90112', email: 'dipesh.m@example.com', city: 'Kirtipur', channel: 'Kiosk', submittedAt: minsAgo(210), idDoc: 'Driving licence', checks: { phone: true, email: true, nhid: 'mismatch', id: 'uploaded', consent: true }, note: 'Health ID name does not match the ID document (Dipesh vs Deepesh).', status: 'pending' },
  { id: 'REG-3101', name: 'Mina Gurung', age: 52, sex: 'F', phone: '+977 98560 33190', email: 'mina.g@example.com', city: 'Pokhara', channel: 'Web portal', submittedAt: at(-1, '16:20'), idDoc: 'Citizenship certificate', checks: { phone: true, email: true, nhid: 'matched', id: 'verified', consent: true }, status: 'approved', decidedBy: 'Grace Thomas, RN', decidedAt: at(-1, '17:02'), mrn: 'MRN-204790' },
  { id: 'REG-3099', name: 'Test User', age: 30, sex: 'M', phone: '+977 98000 00000', email: 'test@test.com', city: 'Kathmandu', channel: 'Web portal', submittedAt: at(-1, '11:05'), idDoc: 'None', checks: { phone: false, email: true, nhid: 'not-provided', id: 'missing', consent: false }, status: 'rejected', decidedBy: 'Grace Thomas, RN', decidedAt: at(-1, '11:30'), reason: 'Test or spam registration' },
  { id: 'REG-3098', name: 'Krishna Shahi', age: 47, sex: 'M', phone: '+977 98482 11730', email: 'krishna.s@example.com', city: 'Butwal', channel: 'Mobile app', submittedAt: at(-2, '09:40'), idDoc: 'Citizenship certificate', checks: { phone: true, email: true, nhid: 'matched', id: 'verified', consent: true }, status: 'approved', decidedBy: 'Grace Thomas, RN', decidedAt: at(-2, '10:12'), mrn: 'MRN-204771' },
])
export const useRegistrations = () => regs.use()
export const pendingRegistrationCount = () => regs.get().filter((r) => r.status === 'pending').length

export async function submitRegistration(r: { name: string; age: number; sex: 'F' | 'M'; phone: string; email: string; city: string; nhid: boolean }) {
  await lat(700, 1100)
  const id = `REG-${3108 + regs.get().filter((x) => x.submittedByYou).length}`
  regs.update((s) => { s.unshift({ id, ...r, channel: 'Web portal', submittedAt: new Date().toISOString(), idDoc: 'Citizenship certificate', checks: { phone: true, email: true, nhid: r.nhid ? 'matched' : 'not-provided', id: 'uploaded', consent: true }, status: 'pending', submittedByYou: true }) })
  return id
}
export function registrationById(id: string) { return regs.get().find((r) => r.id === id) }

export class NotNurseError extends Error { constructor() { super('Only users with the Nurse role can approve new patient accounts.') } }
export async function decideRegistration(id: string, decision: 'approved' | 'rejected' | 'info-requested', role: string | null, reason = '') {
  if (decision === 'approved' && role !== 'team') throw new NotNurseError()
  await lat(600, 1000)
  const mrn = `MRN-${204800 + Math.floor(Math.random() * 180)}`
  regs.update((s) => {
    const r = s.find((x) => x.id === id)!
    r.status = decision; r.decidedBy = 'Grace Thomas, RN'; r.decidedAt = new Date().toISOString(); r.reason = reason || undefined
    if (decision === 'approved') r.mrn = mrn
  })
  const r = regs.get().find((x) => x.id === id)!
  pushAudit({ cat: 'admin', action: decision === 'approved' ? 'Patient account approved' : decision === 'rejected' ? 'Patient account rejected' : 'More information requested from applicant', resource: `${r.id} · ${r.name}${decision === 'approved' ? ` → ${mrn}` : ''}`, outcome: decision === 'approved' ? 'accepted' : decision === 'rejected' ? 'rejected' : 'success', reason: reason || undefined })
  return r
}
export async function mergeDuplicate(id: string) {
  await lat(700, 1100)
  regs.update((s) => { const r = s.find((x) => x.id === id)!; r.status = 'approved'; r.decidedBy = 'Grace Thomas, RN'; r.decidedAt = new Date().toISOString(); r.mrn = r.duplicate?.mrn; r.reason = 'Linked to existing record' })
  const r = regs.get().find((x) => x.id === id)!
  pushAudit({ cat: 'admin', action: 'Registration linked to existing record (duplicate)', resource: `${r.id} → ${r.duplicate?.mrn}`, outcome: 'accepted' })
}

// ===========================================================================
// Granular consent (SRS 3.25)
export type Purpose = 'treatment' | 'nhid' | 'recording' | 'ai-scribe' | 'research' | 'marketing'
export const PURPOSES: { id: Purpose; title: string; ne: string; body: string; bodyNe: string; required?: boolean }[] = [
  { id: 'treatment', title: 'Treatment and care', ne: 'उपचार र हेरचाह', body: 'Your care team can view and add to your health record to treat you.', bodyNe: 'तपाईंको उपचारका लागि हेरचाह टोलीले तपाईंको स्वास्थ्य अभिलेख हेर्न र थप्न सक्छ।', required: true },
  { id: 'nhid', title: 'Sharing through the National Health ID', ne: 'राष्ट्रिय स्वास्थ्य परिचयपत्र मार्फत साझेदारी', body: 'Notes, prescriptions and reports can be shared with other hospitals you visit through the national health exchange.', bodyNe: 'तपाईं जाने अन्य अस्पतालहरूसँग राष्ट्रिय स्वास्थ्य आदानप्रदान मार्फत टिपोट, प्रेस्क्रिप्सन र रिपोर्ट साझा गर्न सकिन्छ।' },
  { id: 'recording', title: 'Recording video consultations', ne: 'भिडियो परामर्श रेकर्डिङ', body: 'Your doctor may record a video or audio consultation. You are asked again at the start of every recording.', bodyNe: 'तपाईंको डाक्टरले भिडियो वा अडियो परामर्श रेकर्ड गर्न सक्नुहुन्छ। हरेक रेकर्डिङ सुरु हुँदा फेरि सोधिन्छ।' },
  { id: 'ai-scribe', title: 'AI note-taking during consultations', ne: 'परामर्शका बेला एआई टिपोट', body: 'An AI assistant can listen and draft notes for your doctor. Your doctor checks every note before it is saved.', bodyNe: 'एआई सहायकले सुनेर डाक्टरका लागि टिपोटको मस्यौदा बनाउन सक्छ। सुरक्षित गर्नुअघि डाक्टरले हरेक टिपोट जाँच गर्नुहुन्छ।' },
  { id: 'research', title: 'De-identified research', ne: 'पहिचान हटाइएको अनुसन्धान', body: 'Your data, with your name and identifiers removed, may be used for approved medical research.', bodyNe: 'तपाईंको नाम र पहिचान हटाएर तपाईंको तथ्याङ्क स्वीकृत चिकित्सा अनुसन्धानमा प्रयोग हुन सक्छ।' },
  { id: 'marketing', title: 'Health tips and offers', ne: 'स्वास्थ्य सुझाव र प्रस्ताव', body: 'Occasional messages about health campaigns, screening camps and membership offers.', bodyNe: 'स्वास्थ्य अभियान, जाँच शिविर र सदस्यता प्रस्तावबारे कहिलेकाहीँ सन्देश।' },
]
export interface ConsentState { granted: boolean; at: string; by: string; version: string; channel: string }
export interface ConsentEvent { at: string; purpose: Purpose; granted: boolean; by: string; channel: string }
interface ConsentStore { state: Record<string, Record<Purpose, ConsentState>>; history: Record<string, ConsentEvent[]> }

function seedConsent(pid: string): Record<Purpose, ConsentState> {
  const p = PATIENTS.find((x) => x.id === pid)
  const self = p?.name ?? 'Patient'
  const minor = (p?.age ?? 30) < 16
  const by = minor ? 'Parent or guardian' : self
  const base = (granted: boolean, days: number, channel = 'Registration eSignature'): ConsentState => ({ granted, at: at(-days, '10:00'), by, version: 'v3.2', channel })
  return {
    treatment: base(true, 212), nhid: base(!!p?.nhid, 212), recording: base(true, 212), 'ai-scribe': base(true, 212),
    research: base(pid === 'u1', 150, 'Patient app'), marketing: base(false, 212),
  }
}
const consents = createStore<ConsentStore>({ state: {}, history: {
  u1: [
    { at: at(-212, '10:00'), purpose: 'treatment', granted: true, by: 'Rajesh Kumar Shrestha', channel: 'Registration eSignature' },
    { at: at(-212, '10:02'), purpose: 'nhid', granted: true, by: 'Rajesh Kumar Shrestha', channel: 'Registration eSignature' },
    { at: at(-212, '10:02'), purpose: 'recording', granted: true, by: 'Rajesh Kumar Shrestha', channel: 'Registration eSignature' },
    { at: at(-150, '19:14'), purpose: 'research', granted: true, by: 'Rajesh Kumar Shrestha', channel: 'Patient app' },
    { at: at(-120, '08:40'), purpose: 'marketing', granted: false, by: 'Kamala Shrestha (proxy)', channel: 'Family account' },
  ],
} })
function ensureConsent(pid: string) { if (!consents.get().state[pid]) consents.update((s) => { s.state[pid] = seedConsent(pid); s.history[pid] = s.history[pid] ?? [] }) }
// Reads never write: a patient with no saved consents shows the seeded defaults until something changes.
export function useConsents(pid: string) { const s = consents.use(); return { state: s.state[pid] ?? seedConsent(pid), history: s.history[pid] ?? [] } }
export function consentAllows(pid: string, purpose: Purpose) { return (consents.get().state[pid] ?? seedConsent(pid))[purpose].granted }
export async function setConsent(pid: string, purpose: Purpose, granted: boolean, by: string, channel: string) {
  await lat()
  ensureConsent(pid)
  consents.update((s) => {
    s.state[pid][purpose] = { granted, at: new Date().toISOString(), by, version: 'v3.2', channel }
    s.history[pid].unshift({ at: new Date().toISOString(), purpose, granted, by, channel })
  })
  pushAudit({ cat: 'admin', action: `Consent ${granted ? 'granted' : 'revoked'} · ${PURPOSES.find((p) => p.id === purpose)!.title}`, resource: `Consent register · ${channel}`, outcome: granted ? 'accepted' : 'rejected', patientMrn: mrnOf(pid) })
}

// ===========================================================================
// Break-the-glass (SRS 3.31)
export const RESTRICTED: Record<string, { label: string; detail: string; careTeam: string[] }> = {
  u8: { label: 'Restricted record', detail: 'This patient asked for their record to be restricted to their care team (public figure). Access outside the care team is limited to emergencies.', careTeam: ['Dr. Priya Nair', 'Front desk · Central Campus'] },
}
export const BG_REASONS = ['Patient unresponsive or unable to consent', 'Life-threatening emergency', 'Urgent continuity of care — care team unavailable', 'Public health or safeguarding emergency']
export interface BgSession { pid: string; actor: string; reason: string; justification: string; startedAt: string; expiresAt: string; minutes: number }
const bg = createStore<Record<string, BgSession | undefined>>({})
export const useBreakGlass = (pid: string) => bg.use()[pid]
export async function breakGlass(pid: string, actor: string, reason: string, justification: string, minutes: number) {
  await lat(900, 1300)
  const now = Date.now()
  bg.update((s) => { s[pid] = { pid, actor, reason, justification, startedAt: new Date(now).toISOString(), expiresAt: new Date(now + minutes * 60e3).toISOString(), minutes } })
  const p = PATIENTS.find((x) => x.id === pid)!
  pushAudit({ cat: 'breakglass', action: `Break-glass: ${reason}`, resource: `Full record · ${minutes}-minute window`, outcome: 'success', reason: justification, patientMrn: p.mrn, flags: ['vip', 'no-relationship'] })
  return { notified: ['Patient (SMS + app)', 'Privacy officer', 'Practice administrator'] }
}
export async function endBreakGlass(pid: string) {
  await sleep(300)
  const s = bg.get()[pid]
  bg.update((x) => { x[pid] = undefined })
  if (s) pushAudit({ cat: 'breakglass', action: 'Emergency access ended', resource: `Closed after ${Math.max(1, Math.round((Date.now() - new Date(s.startedAt).getTime()) / 60e3))} min`, outcome: 'success', patientMrn: mrnOf(pid) })
}
export function expireBreakGlass(pid: string) { bg.update((x) => { x[pid] = undefined }) }
