// Extra mock data & fake calls for Remote Monitoring, Referrals, Support and
// Health ID interoperability. Same contract as api.ts: async, realistic latency.

import { PATIENTS, at, minsAgo } from '../data'
import { sleep } from '../utils'

const lat = (min = 300, max = 800) => sleep(min + Math.random() * (max - min))
const rid = (p: string) => `${p}${Math.random().toString(36).slice(2, 8)}`

// ============================================================================
// Remote patient monitoring
// ============================================================================

export type DeviceKind = 'bp' | 'scale' | 'watch' | 'glucose' | 'oximeter' | 'phone'

export interface CarePlan {
  id: string
  name: string
  short: string
  color: string
  enrolled: number
  description: string
  cadence: string
  trackers: { name: string; threshold: string }[]
  escalation: string
}

export const CARE_PLANS: CarePlan[] = [
  { id: 'cp-hf', name: 'Heart Failure', short: 'HF', color: '#e5484d', enrolled: 412, cadence: 'Daily', description: 'Post-discharge and chronic HFrEF/HFpEF with early-decompensation detection.',
    trackers: [{ name: 'Body weight', threshold: '+1 kg / 2 days · +2 kg / 5 days' }, { name: 'Blood pressure', threshold: 'SBP 100–140 mmHg' }, { name: 'Resting heart rate', threshold: '55–90 bpm' }, { name: 'SpO₂', threshold: '≥ 93%' }, { name: 'Symptom diary', threshold: 'Orthopnea / dyspnea flags' }],
    escalation: 'Cardiac nurse within 30 min → cardiologist within 2 h' },
  { id: 'cp-dm', name: 'Diabetes', short: 'DM', color: '#f5a524', enrolled: 538, cadence: 'Daily + CGM', description: 'Type 1/2 diabetes with CGM integration and insulin titration support.',
    trackers: [{ name: 'Fasting glucose', threshold: '70–130 mg/dL' }, { name: 'Post-meal glucose', threshold: '< 180 mg/dL' }, { name: 'Continuous glucose (CGM)', threshold: 'Time in range ≥ 70%' }, { name: 'Body weight', threshold: 'Trend only' }],
    escalation: 'Diabetes educator same day → endocrinologist if < 54 or > 300 mg/dL' },
  { id: 'cp-htn', name: 'Hypertension', short: 'HTN', color: '#6d5dfc', enrolled: 286, cadence: 'Twice daily', description: 'Home BP titration programme with 7-day average targets.',
    trackers: [{ name: 'Blood pressure', threshold: '7-day avg < 135/85' }, { name: 'Heart rate', threshold: '50–100 bpm' }, { name: 'Medication adherence', threshold: '≥ 90%' }],
    escalation: 'Physician review if 7-day avg > 150/95 or single > 180/110' },
  { id: 'cp-copd', name: 'COPD', short: 'COPD', color: '#0b5cad', enrolled: 134, cadence: 'Daily', description: 'Exacerbation early-warning with SpO₂, respiratory rate and inhaler use.',
    trackers: [{ name: 'SpO₂', threshold: '≥ 90% at rest' }, { name: 'Respiratory rate', threshold: '12–24 /min' }, { name: 'Peak flow', threshold: '≥ 80% personal best' }, { name: 'Inhaler use', threshold: '≤ 4 rescue puffs / day' }],
    escalation: 'Respiratory nurse within 1 h → pulmonologist / ED pathway' },
  { id: 'cp-mat', name: 'Maternity', short: 'MAT', color: '#d6409f', enrolled: 72, cadence: 'Daily', description: 'Antenatal monitoring for GDM and pre-eclampsia risk.',
    trackers: [{ name: 'Blood pressure', threshold: '< 140/90' }, { name: 'Fasting glucose', threshold: '< 95 mg/dL' }, { name: 'Fetal kicks', threshold: '≥ 10 in 2 h' }, { name: 'Body weight', threshold: 'Trimester curve' }],
    escalation: 'Obstetric triage immediately for BP ≥ 160/110 or reduced movements' },
  { id: 'cp-op', name: 'Post-op recovery', short: 'POP', color: '#15803d', enrolled: 96, cadence: '14–30 days', description: 'Early discharge after surgery with wound, pain and vitals tracking.',
    trackers: [{ name: 'Body temperature', threshold: '< 38.0 °C' }, { name: 'Pain score', threshold: '≤ 5 / 10' }, { name: 'Wound photo', threshold: 'AI wound check daily' }, { name: 'Heart rate', threshold: '< 110 bpm' }],
    escalation: 'Surgical team review within 4 h for fever or wound flag' },
]

export const PLAN_FOR_PATIENT: Record<string, string> = {
  u1: 'Heart Failure', u2: 'Maternity', u3: 'Diabetes', u5: 'Hypertension', u6: 'Post-op recovery', u10: 'Heart Failure', u12: 'COPD',
}

export interface RpmRow {
  patientId: string
  plan: string
  adherence: number
  devices: DeviceKind[]
  lastSync: string
  primary: { label: string; value: string; unit: string; trend: number[]; flag: 'normal' | 'high' | 'low' }
  secondary: { label: string; value: string }
}

const wave = (base: number, spread: number, drift: number, seed: number) =>
  Array.from({ length: 14 }, (_, i) => Math.round((base + Math.sin((i + seed) * 1.3) * spread + drift * i) * 10) / 10)

export const RPM_ROWS: RpmRow[] = [
  { patientId: 'u1', plan: 'Heart Failure', adherence: 0.94, devices: ['bp', 'scale', 'watch'], lastSync: minsAgo(18), primary: { label: 'Weight', value: '80.3', unit: 'kg', trend: [78.1, 78.3, 78.0, 78.2, 78.4, 78.1, 78.2, 78.3, 78.2, 78.6, 79.1, 79.5, 79.9, 80.3], flag: 'high' }, secondary: { label: 'HR', value: '84 bpm' } },
  { patientId: 'u12', plan: 'COPD', adherence: 0.81, devices: ['oximeter', 'phone'], lastSync: minsAgo(41), primary: { label: 'SpO₂', value: '89', unit: '%', trend: [94, 93, 94, 93, 92, 93, 92, 91, 92, 91, 90, 90, 89, 89], flag: 'low' }, secondary: { label: 'RR', value: '24 /min' } },
  { patientId: 'u3', plan: 'Diabetes', adherence: 0.88, devices: ['glucose', 'phone'], lastSync: minsAgo(65), primary: { label: 'Fasting glucose', value: '212', unit: 'mg/dL', trend: wave(170, 8, 3.2, 2), flag: 'high' }, secondary: { label: 'TIR', value: '54%' } },
  { patientId: 'u6', plan: 'Post-op recovery', adherence: 0.76, devices: ['watch', 'bp'], lastSync: minsAgo(122), primary: { label: 'Heart rate', value: '96', unit: 'bpm', trend: wave(88, 6, 0.4, 5), flag: 'high' }, secondary: { label: 'Rhythm', value: 'Irregular ×4' } },
  { patientId: 'u5', plan: 'Hypertension', adherence: 0.83, devices: ['bp', 'watch'], lastSync: minsAgo(240), primary: { label: 'BP (7d avg)', value: '152/96', unit: 'mmHg', trend: wave(146, 4, 0.5, 1), flag: 'high' }, secondary: { label: 'HR', value: '78 bpm' } },
  { patientId: 'u2', plan: 'Maternity', adherence: 0.72, devices: ['glucose', 'bp', 'phone'], lastSync: minsAgo(510), primary: { label: 'Fasting glucose', value: '92', unit: 'mg/dL', trend: wave(90, 4, 0, 3), flag: 'normal' }, secondary: { label: 'BP', value: '118/76' } },
  { patientId: 'u10', plan: 'Heart Failure', adherence: 0.97, devices: ['scale', 'watch', 'bp'], lastSync: minsAgo(35), primary: { label: 'Weight', value: '71.4', unit: 'kg', trend: wave(71.5, 0.2, 0, 4), flag: 'normal' }, secondary: { label: 'Steps', value: '8,420' } },
]

export interface Integration { id: string; name: string; kind: string; status: 'connected' | 'degraded'; devices: number; syncs24h: number; latency: string; lastSync: string; color: string }
export const INTEGRATIONS: Integration[] = [
  { id: 'apple', name: 'Apple Health', kind: 'HealthKit · iOS', status: 'connected', devices: 528, syncs24h: 14820, latency: '42 s', lastSync: minsAgo(1), color: '#0b1d26' },
  { id: 'google', name: 'Google Health Connect', kind: 'Android', status: 'connected', devices: 391, syncs24h: 10114, latency: '58 s', lastSync: minsAgo(2), color: '#22b8cf' },
  { id: 'ble', name: 'Bluetooth devices', kind: 'BLE via patient app', status: 'connected', devices: 244, syncs24h: 3290, latency: '1.2 min', lastSync: minsAgo(3), color: '#0b5cad' },
  { id: 'omron', name: 'Omron Connect', kind: 'BP monitors · cloud API', status: 'connected', devices: 162, syncs24h: 2410, latency: '2.0 min', lastSync: minsAgo(4), color: '#0e7c86' },
  { id: 'withings', name: 'Withings', kind: 'Scales · BPM · cloud API', status: 'degraded', devices: 87, syncs24h: 920, latency: '6.4 min', lastSync: minsAgo(17), color: '#6d5dfc' },
  { id: 'dexcom', name: 'Dexcom', kind: 'CGM · partner API', status: 'connected', devices: 50, syncs24h: 14400, latency: '5 min', lastSync: minsAgo(5), color: '#15803d' },
]

export async function rpmRoster() {
  await lat()
  return structuredClone({ rows: RPM_ROWS, plans: CARE_PLANS, integrations: INTEGRATIONS })
}
export async function assignCarePlan(patientId: string, planId: string, _opts: { start: string; devices: string[] }) {
  await lat(700, 1100)
  const plan = CARE_PLANS.find((p) => p.id === planId)!
  plan.enrolled += 1
  return { ok: true, patient: PATIENTS.find((p) => p.id === patientId)?.name ?? 'Patient', plan: plan.name }
}
export async function resyncIntegration(_id: string) {
  await lat(1200, 1800)
  return { ok: true, at: new Date().toISOString() }
}

const EXTRA_TRACKERS = [
  'Blood oxygen (night)', 'Skin temperature', 'Body fat %', 'Muscle mass', 'Hydration level', 'Ketones', 'Insulin dose', 'Carb intake',
  'Wound photo', 'Swelling (edema) score', 'Breathlessness score', 'Cough diary', 'Sputum colour', 'Anxiety (GAD-7)', 'Depression (PHQ-9)',
  'Cognitive check', 'Fall detection', 'Gait speed', 'Grip strength', 'Range of motion', 'Blood pressure (ambulatory)', 'Pulse wave velocity',
  'AFib burden', 'QT interval', 'Contractions', 'Fetal heart rate', 'Postpartum bleeding', 'Lochia', 'Smoking', 'Alcohol units',
  'Screen time', 'Stress score', 'Bowel movements', 'Nausea score', 'Appetite', 'Energy level',
]
export const TRACKER_CATEGORIES: Record<string, string> = {}
export function fullTrackerLibrary(base: string[]) {
  const all = Array.from(new Set([...base, ...EXTRA_TRACKERS])).slice(0, 72)
  const cat = (t: string) => {
    const s = t.toLowerCase()
    if (/glucose|hba1c|insulin|carb|keton|cgm/.test(s)) return 'Metabolic'
    if (/pressure|heart|ecg|hrv|afib|qt|pulse|edema|cholesterol|inr/.test(s)) return 'Cardiac'
    if (/spo|oxygen|resp|peak|inhaler|cough|sputum|breath/.test(s)) return 'Respiratory'
    if (/fetal|menstrual|contraction|postpartum|lochia/.test(s)) return 'Maternity'
    if (/mood|anxiety|depress|stress|cognitive|sleep|screen/.test(s)) return 'Mental & sleep'
    if (/creatinine|egfr|uric|hemoglobin|urine|fluid|water|bowel/.test(s)) return 'Renal & labs'
    if (/step|gait|grip|motion|fall|wound|pain|temperature|seizure|headache/.test(s)) return 'Recovery & mobility'
    return 'Lifestyle'
  }
  return all.map((name) => ({ name, category: cat(name) }))
}

export interface ReviewNote { id: string; at: string; author: string; role: string; text: string; visibleToPatient: boolean; kind: 'review' | 'feedback' | 'ai' }
let REVIEW_NOTES: ReviewNote[] = [
  { id: 'rn1', at: minsAgo(20), author: 'Sentinel v1.4', role: 'AI model', kind: 'ai', visibleToPatient: false, text: 'Weight +2.1 kg over 5 days with resting HR +10 bpm and step count −50%. Pattern matches 91% of prior decompensation episodes in cohort.' },
  { id: 'rn2', at: at(-3, '09:10'), author: 'Grace Thomas', role: 'Cardiac nurse', kind: 'review', visibleToPatient: true, text: 'Weekly review: readings complete 7/7 days. BP within range. Reminded patient to weigh after toilet, before breakfast.' },
  { id: 'rn3', at: at(-10, '17:40'), author: 'Dr. Ananya Sharma', role: 'Cardiologist', kind: 'feedback', visibleToPatient: true, text: 'Great consistency this fortnight, Rajesh ji. Your weight and BP are stable — keep up the evening walks and the 1.5 L fluid limit.' },
  { id: 'rn4', at: at(-17, '10:05'), author: 'Grace Thomas', role: 'Cardiac nurse', kind: 'review', visibleToPatient: false, text: 'Omron cuff re-paired after firmware update. Two missed BP readings back-filled from manual log.' },
]
export async function reviewNotes(_pid: string) {
  await lat(250, 500)
  return structuredClone(REVIEW_NOTES)
}
export async function addReviewNote(_pid: string, text: string, visibleToPatient: boolean, author: string, role: string) {
  await lat(500, 900)
  const n: ReviewNote = { id: rid('rn'), at: new Date().toISOString(), author, role, text, visibleToPatient, kind: visibleToPatient ? 'feedback' : 'review' }
  REVIEW_NOTES = [n, ...REVIEW_NOTES]
  return structuredClone(n)
}
export async function saveThresholds(_pid: string, _t: unknown) {
  await lat(600, 1000)
  return { ok: true, savedAt: new Date().toISOString() }
}
export async function addTrackers(_pid: string, names: string[]) {
  await lat(600, 1000)
  return { ok: true, added: names }
}
export async function saveSubscription(_pid: string, _s: unknown) {
  await lat(500, 800)
  return { ok: true }
}

// ============================================================================
// Referrals & journeys
// ============================================================================

export const COORDINATORS = ['Sunita (Concierge)', 'Ravi (Concierge)', 'Grace Thomas (Nurse)', 'Deepa (Front desk)']
export const FACILITIES = {
  internal: ['Meridian Heart Institute', 'Meridian Central Campus', 'Meridian Lakeside Clinic'],
  partner: ['Apex Neuro Rehab', 'City Imaging Centre', 'Grande International Hospital', 'Precision Labs', 'Tribhuvan University Teaching Hospital'],
}
export const SPECIALTIES = ['Cardiology', 'Electrophysiology', 'Nephrology', 'Pulmonology', 'Radiology', 'Physiotherapy', 'Fetal medicine', 'Sleep medicine', 'Endocrinology', 'Neurology', 'Oncology', 'Orthopedics']

export const REFERRAL_DOCS: Record<string, { name: string; type: string; size: string }[]> = {
  default: [
    { name: 'Referral letter.pdf', type: 'Letter', size: '120 KB' },
    { name: 'Clinical summary (FHIR bundle)', type: 'FHIR', size: '48 KB' },
    { name: 'Latest labs — 7 days', type: 'Lab report', size: '210 KB' },
  ],
  rf1: [
    { name: 'Echocardiogram report.pdf', type: 'Imaging', size: '1.2 MB' },
    { name: 'Holter 48h summary.pdf', type: 'Diagnostic', size: '640 KB' },
    { name: 'Discharge summary — Grande Hospital.pdf', type: 'Discharge', size: '840 KB' },
    { name: 'Medication list (FHIR)', type: 'FHIR', size: '12 KB' },
  ],
}

export interface Journey { patientId: string; title: string; current: number; steps: { label: string; at?: string }[] }
export const JOURNEYS: Journey[] = [
  { patientId: 'u1', title: 'Heart failure decompensation', current: 4, steps: [{ label: 'Symptom check', at: at(-5, '07:40') }, { label: 'Video consult', at: at(-5, '10:30') }, { label: 'e-Prescription', at: at(-5, '10:52') }, { label: 'Home lab', at: at(-4, '07:30') }, { label: 'EP referral', at: at(-3) }, { label: 'Follow-up' }] },
  { patientId: 'u3', title: 'CKD progression', current: 3, steps: [{ label: 'Symptom check', at: at(-9) }, { label: 'Text consult', at: at(-8) }, { label: 'e-Prescription', at: at(-8) }, { label: 'Lab panel', at: at(-2) }, { label: 'Nephrology referral' }, { label: 'Follow-up' }] },
  { patientId: 'u12', title: 'COPD exacerbation', current: 5, steps: [{ label: 'Symptom check', at: at(-15) }, { label: 'In-person consult', at: at(-14) }, { label: 'e-Prescription', at: at(-14) }, { label: 'ABG & culture', at: at(-13) }, { label: 'Pulm rehab', at: at(-9) }, { label: 'Follow-up' }] },
  { patientId: 'u2', title: 'Gestational diabetes', current: 2, steps: [{ label: 'RPM alert', at: at(-2) }, { label: 'Antenatal visit', at: at(-1) }, { label: 'OGTT', at: at(-1) }, { label: 'Fetal medicine' }, { label: 'Dietitian' }, { label: 'Follow-up' }] },
]

export async function referralMetrics() {
  await lat(250, 500)
  return { avgDaysToAppt: 2.4, completionRate: 0.92, leakagePrevented: 0.87, partnerShare: 0.18, weekly: [11, 14, 12, 17, 15, 19, 22, 18] }
}
export async function assignCoordinator(_rid: string, name: string) {
  await lat(400, 700)
  return { ok: true, name }
}
export async function messageReferralPatient(_rid: string, _text: string, channel: string) {
  await lat(500, 900)
  return { ok: true, channel }
}
export async function captureOutcome(_rid: string, _o: unknown) {
  await lat(700, 1100)
  return { ok: true }
}

// ============================================================================
// 24x7 concierge support inbox
// ============================================================================

export type Channel = 'whatsapp' | 'chat' | 'callback' | 'call'
export interface SupportMsg { from: 'patient' | 'agent' | 'system' | 'bot'; text: string; at: string; status?: 'sent' | 'delivered' | 'read' }
export interface SupportThread {
  id: string
  patientId: string
  channel: Channel
  subject: string
  status: 'new' | 'open' | 'pending' | 'resolved'
  priority: 'normal' | 'high' | 'urgent'
  assignee: string | null
  opened: string
  slaMins: number
  tags: string[]
  messages: SupportMsg[]
  aiSuggestion: string
  aiConfidence: number
}

let THREADS: SupportThread[] = [
  { id: 's1', patientId: 'u1', channel: 'whatsapp', subject: 'Reschedule EP appointment', status: 'new', priority: 'high', assignee: null, opened: minsAgo(6), slaMins: 15, tags: ['Referral', 'Heart Care Plus'],
    messages: [
      { from: 'bot', text: 'Namaste 🙏 Welcome to Meridian 24×7 care. How can we help you today?', at: minsAgo(7) },
      { from: 'patient', text: 'Hello, I have the electrophysiology appointment with Dr. Batra on Thursday but my son can only drive me on Friday. Can we move it?', at: minsAgo(6) },
      { from: 'patient', text: 'Also my weight is up again today, 80.3 kg.', at: minsAgo(5) },
    ],
    aiSuggestion: 'Namaste Rajesh ji, of course — Dr. Batra has a slot on Friday at 11:30 AM at the Meridian Heart Institute. Shall I move your appointment there? Regarding your weight, your cardiac nurse has already been alerted and will call you within 30 minutes. If you feel breathless at rest, please call 102 or come to the emergency department.',
    aiConfidence: 0.89 },
  { id: 's2', patientId: 'u12', channel: 'callback', subject: 'Call-back: oxygen concentrator query', status: 'new', priority: 'urgent', assignee: null, opened: minsAgo(11), slaMins: 10, tags: ['COPD', 'Senior care'],
    messages: [
      { from: 'system', text: 'Call-back requested from the hospital website · preferred language Nepali · +977 98510 33018', at: minsAgo(11) },
      { from: 'system', text: 'Context: active RPM alert — SpO₂ 89% at rest (3 readings)', at: minsAgo(11) },
    ],
    aiSuggestion: 'Call script: confirm current breathing at rest, check SpO₂ now with the oximeter, confirm concentrator flow rate (2 L/min prescribed). If SpO₂ < 88% or breathless at rest, warm-transfer to the respiratory nurse and advise ED.',
    aiConfidence: 0.82 },
  { id: 's3', patientId: 'u2', channel: 'chat', subject: 'Insurance pre-authorisation for growth scan', status: 'open', priority: 'normal', assignee: 'Sunita Maharjan', opened: minsAgo(34), slaMins: 30, tags: ['Maternity', 'Insurance'],
    messages: [
      { from: 'patient', text: 'Hi! The fetal medicine unit asked for insurance pre-auth for my growth scan. What do I need to send?', at: minsAgo(34) },
      { from: 'agent', text: 'Hi Aisha, happy to help. Which insurer are you with?', at: minsAgo(30), status: 'read' },
      { from: 'patient', text: 'Star Health, family floater.', at: minsAgo(22) },
    ],
    aiSuggestion: 'Thanks Aisha. For Star Health we need (1) a photo of your policy card, (2) your Aadhaar or PAN, and (3) the referral note — which we already have from Dr. Joshi. You can upload 1 and 2 right here in chat. Pre-auth usually comes back within 4 working hours and we will message you as soon as it is approved.',
    aiConfidence: 0.91 },
  { id: 's4', patientId: 'u3', channel: 'whatsapp', subject: 'Medicine delivery delayed', status: 'open', priority: 'normal', assignee: 'Ravi Kumar', opened: minsAgo(58), slaMins: 60, tags: ['Pharmacy', 'Diabetes Care'],
    messages: [
      { from: 'patient', text: 'My insulin order from yesterday has not arrived. I have only 1 day left.', at: minsAgo(58) },
      { from: 'agent', text: 'Sorry about this Suresh ji, checking with Apollo Pharmacy now.', at: minsAgo(52), status: 'read' },
      { from: 'system', text: 'Order PH-88190 · Apollo Pharmacy · status: delivered (10:00) — mismatch with patient report', at: minsAgo(50) },
      { from: 'patient', text: 'Nobody came. Please check.', at: minsAgo(14) },
    ],
    aiSuggestion: 'Suresh ji, Apollo shows the order as delivered at 10:00 but we understand it has not reached you. I have raised a priority re-dispatch — a rider will deliver within 2 hours at no cost. Please keep your current pen in the fridge and do not skip tonight\'s dose.',
    aiConfidence: 0.78 },
  { id: 's5', patientId: 'u7', channel: 'chat', subject: 'Vaccination certificate download', status: 'pending', priority: 'normal', assignee: 'Sunita Maharjan', opened: minsAgo(140), slaMins: 120, tags: ['Pediatric', 'Records'],
    messages: [
      { from: 'patient', text: 'Where can I download Aarav\'s vaccination certificate for school?', at: minsAgo(140) },
      { from: 'agent', text: 'You can find it under Records → Documents in the app. I have also emailed a copy to pandey.family@example.com.', at: minsAgo(120), status: 'delivered' },
    ],
    aiSuggestion: 'Just checking in — were you able to download Aarav\'s certificate? If the school needs a stamped copy, we can arrange one at the Central Campus front desk tomorrow from 9 AM.',
    aiConfidence: 0.86 },
  { id: 's6', patientId: 'u5', channel: 'callback', subject: 'Call-back: corporate health check booking', status: 'new', priority: 'normal', assignee: null, opened: minsAgo(25), slaMins: 30, tags: ['Corporate', 'Executive Health'],
    messages: [
      { from: 'system', text: 'Call-back requested from website · "Book executive health check for next week"', at: minsAgo(25) },
    ],
    aiSuggestion: 'Call script: confirm preferred date (Mon–Wed next week have 7:30 AM fasting slots), remind 10-hour fast, confirm Executive Health membership covers the 60-test panel, offer sleep-study follow-up booking with Dr. Thapa.',
    aiConfidence: 0.84 },
  { id: 's7', patientId: 'u9', channel: 'whatsapp', subject: 'Payment failed for lab test', status: 'resolved', priority: 'normal', assignee: 'Ravi Kumar', opened: at(-1, '18:20'), slaMins: 60, tags: ['Billing'],
    messages: [
      { from: 'patient', text: 'My eSewa payment failed but money was deducted.', at: at(-1, '18:20') },
      { from: 'agent', text: 'Thanks Pooja. The amount will be auto-reversed by eSewa within 24 hours. Here is a fresh payment link for the test.', at: at(-1, '18:31'), status: 'read' },
      { from: 'patient', text: 'Done, thank you!', at: at(-1, '18:40') },
    ],
    aiSuggestion: 'Glad that is sorted, Pooja! Your lab booking is confirmed for tomorrow 7:30 AM home collection.',
    aiConfidence: 0.9 },
]

export const CANNED = [
  { id: 'c1', title: 'Greeting', text: 'Namaste! Thank you for contacting Meridian 24×7 care. I\'m here to help.' },
  { id: 'c2', title: 'Checking', text: 'Thank you for your patience — I\'m checking this with the team and will update you in a few minutes.' },
  { id: 'c3', title: 'Emergency safety-net', text: 'If you have chest pain, severe breathlessness or feel faint, please call 102 or go to the nearest emergency department immediately.' },
  { id: 'c4', title: 'Payment link', text: 'I have sent a secure payment link to your registered mobile number. It is valid for 24 hours.' },
  { id: 'c5', title: 'Closing', text: 'Is there anything else I can help you with today? We are available 24×7 on chat, WhatsApp and phone.' },
]

export async function supportThreads() {
  await lat()
  return structuredClone(THREADS)
}
export async function sendSupportMessage(tid: string, text: string, aiAssisted = false) {
  await lat(350, 650)
  const t = THREADS.find((x) => x.id === tid)!
  t.messages.push({ from: 'agent', text, at: new Date().toISOString(), status: 'delivered' })
  if (t.status === 'new') t.status = 'open'
  if (aiAssisted) t.aiConfidence = 0
  return structuredClone(t)
}
export async function updateThread(tid: string, patch: Partial<SupportThread>, systemNote?: string) {
  await lat(300, 600)
  const t = THREADS.find((x) => x.id === tid)!
  Object.assign(t, patch)
  if (systemNote) t.messages.push({ from: 'system', text: systemNote, at: new Date().toISOString() })
  THREADS = [...THREADS]
  return structuredClone(t)
}
export async function regenerateSupportReply(tid: string) {
  await lat(1400, 2000)
  const t = THREADS.find((x) => x.id === tid)!
  t.aiSuggestion = `Thank you for reaching out. I've reviewed your record and the latest updates from your care team. ${t.channel === 'callback' ? 'I will call you in the next few minutes on your registered number.' : 'Here is what we can do next — please confirm and I will arrange it right away.'}`
  t.aiConfidence = 0.8
  return { text: t.aiSuggestion, confidence: t.aiConfidence }
}
export async function supportAction(_tid: string, action: string) {
  await lat(600, 1000)
  return { ok: true, action, ref: 'SR-' + Math.floor(100000 + Math.random() * 900000) }
}

// ============================================================================
// National Health ID interoperability
// ============================================================================

export interface Consent {
  id: string
  direction: 'incoming' | 'outgoing'
  patientId: string
  facility: string
  purpose: string
  dataTypes: string[]
  from: string
  to: string
  expires: string
  status: 'requested' | 'granted' | 'denied' | 'expired' | 'revoked'
  created: string
}
let CONSENTS: Consent[] = [
  { id: 'CNS-482019', direction: 'incoming', patientId: 'u1', facility: 'Grande International Hospital', purpose: 'Care management', dataTypes: ['Discharge summary', 'Prescriptions', 'Lab reports'], from: at(-365), to: at(0), expires: at(30), status: 'requested', created: minsAgo(28) },
  { id: 'CNS-481877', direction: 'incoming', patientId: 'u6', facility: 'Apex Neuro Rehab', purpose: 'Continuity of care', dataTypes: ['OP consult notes', 'Imaging reports'], from: at(-90), to: at(0), expires: at(60), status: 'requested', created: minsAgo(95) },
  { id: 'CNS-481540', direction: 'incoming', patientId: 'u3', facility: 'Tribhuvan University Teaching Hospital', purpose: 'Second opinion', dataTypes: ['Lab reports', 'Prescriptions', 'Health record'], from: at(-180), to: at(0), expires: at(14), status: 'requested', created: minsAgo(240) },
  { id: 'CNS-480912', direction: 'outgoing', patientId: 'u1', facility: 'Grande International Hospital', purpose: 'Care management', dataTypes: ['Discharge summary', 'Imaging reports'], from: at(-400), to: at(-200), expires: at(25), status: 'granted', created: at(-5) },
  { id: 'CNS-480771', direction: 'outgoing', patientId: 'u12', facility: 'Precision Labs', purpose: 'Diagnostics', dataTypes: ['Lab reports'], from: at(-60), to: at(0), expires: at(7), status: 'granted', created: at(-7) },
  { id: 'CNS-480102', direction: 'outgoing', patientId: 'u10', facility: 'Narayana Health, Bengaluru', purpose: 'Care management', dataTypes: ['OP consult notes', 'Prescriptions'], from: at(-120), to: at(0), expires: at(20), status: 'requested', created: at(-1) },
  { id: 'CNS-479655', direction: 'incoming', patientId: 'u8', facility: 'City Imaging Centre', purpose: 'Diagnostics', dataTypes: ['Imaging reports'], from: at(-30), to: at(0), expires: at(-2), status: 'expired', created: at(-20) },
  { id: 'CNS-479201', direction: 'outgoing', patientId: 'u5', facility: 'Apollo Hospitals, Chennai', purpose: 'Second opinion', dataTypes: ['Lab reports'], from: at(-30), to: at(0), expires: at(10), status: 'denied', created: at(-9) },
]
export const DATA_TYPES = ['OP consult notes', 'Prescriptions', 'Lab reports', 'Imaging reports', 'Discharge summary', 'Immunization record', 'Health record', 'Wellness record']
export const PURPOSES = ['Care management', 'Continuity of care', 'Second opinion', 'Diagnostics', 'Self-requested', 'Insurance claim']
export const EXTERNAL_FACILITIES = ['Grande International Hospital', 'Tribhuvan University Teaching Hospital', 'Narayana Health, Bengaluru', 'Apollo Hospitals, Chennai', 'Apex Neuro Rehab', 'Precision Labs', 'City Imaging Centre']

export interface ExchangeLog { id: string; at: string; event: string; actor: string; facility: string; records: number; hash: string; direction: 'in' | 'out' | 'consent' }
const hx = () => Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('')
let EXCHANGE: ExchangeLog[] = [
  { id: 'x1', at: minsAgo(14), event: 'Pushed 4 records (FHIR R4 bundle)', actor: 'Sunita Maharjan', facility: 'Meridian Heart Institute → Dr. Nikhil Batra', records: 4, hash: hx(), direction: 'out' },
  { id: 'x2', at: minsAgo(28), event: 'Consent request received', actor: 'NHID gateway', facility: 'Grande International Hospital', records: 0, hash: hx(), direction: 'consent' },
  { id: 'x3', at: minsAgo(66), event: 'Pulled 11 records after patient approval', actor: 'Dr. Ananya Sharma', facility: 'Grande International Hospital', records: 11, hash: hx(), direction: 'in' },
  { id: 'x4', at: minsAgo(180), event: 'Consent granted by patient (app)', actor: 'Hari Prasad Bhattarai', facility: 'Precision Labs', records: 0, hash: hx(), direction: 'consent' },
  { id: 'x5', at: minsAgo(305), event: 'Pushed 2 lab reports', actor: 'System (auto-share)', facility: 'Precision Labs', records: 2, hash: hx(), direction: 'out' },
  { id: 'x6', at: at(-1, '16:12'), event: 'Health ID linked · 3 facilities discovered', actor: 'Grace Thomas', facility: 'NHID registry', records: 0, hash: hx(), direction: 'consent' },
  { id: 'x7', at: at(-1, '11:47'), event: 'Pulled 6 records', actor: 'Dr. Rohan Mehta', facility: 'Tribhuvan University Teaching Hospital', records: 6, hash: hx(), direction: 'in' },
  { id: 'x8', at: at(-2, '09:30'), event: 'Consent revoked by patient', actor: 'Neha Gupta', facility: 'City Imaging Centre', records: 0, hash: hx(), direction: 'consent' },
]

export async function interopOverview() {
  await lat()
  return structuredClone({
    linkedPct: 0.78, linked: 48212, recordsMonth: 18436, pending: CONSENTS.filter((c) => c.status === 'requested').length, avgExchange: '4.2 s',
    trend: Array.from({ length: 12 }, (_, i) => ({ w: `W${i + 1}`, inbound: 820 + i * 64 + Math.round(Math.sin(i) * 90), outbound: 610 + i * 52 + Math.round(Math.cos(i) * 70) })),
    gateway: { name: 'National Health ID Gateway', env: 'Production · v2.3 (ABDM-compatible)', connected: true, lastSync: minsAgo(1), uptime: '99.98%', certExpires: at(214), hipId: 'HIP-MER-00412', hiuId: 'HIU-MER-00412' },
    consents: CONSENTS,
    log: EXCHANGE,
  })
}
export async function decideConsent(cid: string, decision: 'granted' | 'denied') {
  await lat(600, 1000)
  const c = CONSENTS.find((x) => x.id === cid)!
  c.status = decision
  const log: ExchangeLog = { id: rid('x'), at: new Date().toISOString(), event: decision === 'granted' ? `Consent approved · ${c.dataTypes.length} data types shared` : 'Consent request denied', actor: 'You', facility: c.facility, records: decision === 'granted' ? c.dataTypes.length * 2 : 0, hash: hx(), direction: decision === 'granted' ? 'out' : 'consent' }
  EXCHANGE = [log, ...EXCHANGE]
  return structuredClone({ consent: c, log })
}
export async function recordExchange(e: Omit<ExchangeLog, 'id' | 'at' | 'hash'>, consent?: Omit<Consent, 'id' | 'created'>) {
  await lat(150, 300)
  const log: ExchangeLog = { ...e, id: rid('x'), at: new Date().toISOString(), hash: hx() }
  EXCHANGE = [log, ...EXCHANGE]
  let c: Consent | undefined
  if (consent) {
    c = { ...consent, id: 'CNS-' + Math.floor(482100 + Math.random() * 9000), created: new Date().toISOString() }
    CONSENTS = [c, ...CONSENTS]
  }
  return structuredClone({ log, consent: c })
}

/** Live count of support conversations still needing an agent (sidebar badge). */
export const supportOpenCount = () => THREADS.filter((t) => t.status === 'new' || t.status === 'open').length
