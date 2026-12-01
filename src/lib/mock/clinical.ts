// Mock data & fake calls for the virtual-care area: video lobby, video room
// (scribe, decision support, coding) and asynchronous text consultations.
// Everything returns a Promise with realistic latency.

import { PATIENTS, PRESCRIPTIONS, RPM, minsAgo, at } from '../data'
import { sleep } from '../utils'

const lat = (min = 300, max = 800) => sleep(min + Math.random() * (max - min))
const rid = () => Math.random().toString(36).slice(2, 7)

// ---------------------------------------------------------------------------
// Waiting room
// ---------------------------------------------------------------------------
export type CheckState = 'ok' | 'warn' | 'fail' | 'pending'
export interface WaitingEntry {
  appointmentId: string
  patientId: string
  joinedAt: string
  device: { camera: CheckState; mic: CheckState; network: CheckState; browser: string; bandwidth: string; networkBars: number }
  intake: {
    complaint: string
    symptoms: string[]
    reported: { label: string; value: string; flag?: 'high' | 'low' }[]
    consent: boolean
    paid: boolean
    language: string
    companion?: string
  }
  vitalsRecorded: boolean
  readyForDoctor: boolean
}

const waiting: WaitingEntry[] = [
  {
    appointmentId: 'a2', patientId: 'u1', joinedAt: minsAgo(4),
    device: { camera: 'ok', mic: 'ok', network: 'ok', browser: 'Chrome 131 · Android', bandwidth: '8.4 Mbps', networkBars: 4 },
    intake: {
      complaint: 'Breathlessness on stairs and ankle swelling for 3 days',
      symptoms: ['Exertional dyspnea', 'Bilateral ankle swelling', 'Two-pillow orthopnea', 'Mild morning dizziness'],
      reported: [{ label: 'Weight', value: '80.3 kg', flag: 'high' }, { label: 'BP', value: '134/82' }, { label: 'HR', value: '84 bpm', flag: 'high' }, { label: 'SpO₂', value: '94%', flag: 'low' }],
      consent: true, paid: true, language: 'English · Nepali', companion: 'Kamala Shrestha (spouse)',
    },
    vitalsRecorded: false, readyForDoctor: false,
  },
  {
    appointmentId: 'a3', patientId: 'u6', joinedAt: minsAgo(1),
    device: { camera: 'ok', mic: 'warn', network: 'warn', browser: 'Safari 18 · iPad', bandwidth: '2.1 Mbps', networkBars: 2 },
    intake: {
      complaint: 'AF rate control review — palpitations overnight',
      symptoms: ['Intermittent palpitations', 'Fatigue', 'No chest pain'],
      reported: [{ label: 'HR', value: '96 bpm · irregular', flag: 'high' }, { label: 'BP', value: '128/76' }, { label: 'SpO₂', value: '97%' }],
      consent: true, paid: false, language: 'English · Tamil', companion: 'Daughter (caregiver)',
    },
    vitalsRecorded: false, readyForDoctor: false,
  },
]

export async function waitingRoom() {
  await lat()
  return structuredClone(waiting)
}

export async function recordVitals(appointmentId: string, vitals: Record<string, string>) {
  await lat(600, 1000)
  const w = waiting.find((x) => x.appointmentId === appointmentId)
  if (w) {
    w.vitalsRecorded = true
    w.readyForDoctor = true
    const map: [string, string][] = [['bp', 'BP'], ['hr', 'HR'], ['spo2', 'SpO₂'], ['weight', 'Weight'], ['temp', 'Temp']]
    w.intake.reported = map.filter(([k]) => vitals[k]).map(([k, l]) => ({ label: l, value: vitals[k] }))
  }
  return structuredClone(w)
}

export async function rerunDeviceCheck(appointmentId: string) {
  await lat(1200, 1800)
  const w = waiting.find((x) => x.appointmentId === appointmentId)
  if (w) w.device = { ...w.device, mic: 'ok', network: 'ok', bandwidth: '5.6 Mbps', networkBars: 3 }
  return structuredClone(w)
}

export async function nudgePatient(_appointmentId: string) {
  await lat(400, 700)
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Invites & guest links
// ---------------------------------------------------------------------------
export type InviteChannel = 'sms' | 'whatsapp' | 'email'
export async function sendInvite(channel: InviteChannel, to: string) {
  await lat(700, 1100)
  return { ok: true, channel, to, link: `/join/mer-${rid()}`, sentAt: new Date().toISOString() }
}

let guestCount = 0
export async function createGuestLink(_g: { name: string; expiry: string }) {
  await lat(600, 900)
  guestCount++
  return { code: guestCount === 1 ? 'mer-7hq2k' : `mer-${rid()}`, pin: String(Math.floor(1000 + Math.random() * 9000)) }
}

export const GUEST_DIRECTORY = [
  { name: 'Grace Thomas', role: 'OPD Nurse · Intake vitals & care coordination' },
  { name: 'Kamala Shrestha', role: 'Patient Assistant / Spouse · family caregiver' },
  { name: 'Dr. Nikhil Batra', role: 'Electrophysiologist · Meridian Heart Institute' },
  { name: 'Dr. Rohan Mehta', role: 'Endocrinologist · Meridian Central Campus' },
  { name: 'Interpreter — Nepali', role: 'Language services (on call)' },
]

// ---------------------------------------------------------------------------
// In-call helpers
// ---------------------------------------------------------------------------
export const DEVICES = {
  camera: ['FaceTime HD Camera (built-in)', 'Logitech Brio 4K', 'OBS Virtual Camera'],
  mic: ['MacBook Pro Microphone', 'Jabra Evolve2 65', 'Shure MV7'],
  speaker: ['MacBook Pro Speakers', 'Jabra Evolve2 65', 'External display audio'],
}

export const WAITING_PARTICIPANTS = [
  { id: 'wp3', name: 'Dr. Nikhil Batra', role: 'EP Specialist · Heart Institute', note: 'Available for rhythm consult' },
]

export async function admitParticipant(id: string) {
  await lat(500, 900)
  return { ok: true, id }
}

export const MACROS: { key: string; label: string; text: string }[] = [
  { key: '.hf', label: 'Heart-failure review', text: 'HEART FAILURE REVIEW\n• Symptoms: dyspnea (NYHA __), orthopnea __ pillows, PND none\n• Weight: __ kg (dry weight 78 kg)\n• Exam: JVP __, edema __, crackles __\n• Meds: adherent to GDMT (ARNI, BB, SGLT2i, MRA)\n• Plan: diuretic adjustment, RFT/electrolytes in 48–72h, sodium < 2 g/day' },
  { key: '.ros', label: 'Cardiac ROS', text: 'ROS: denies chest pain, palpitations, syncope, claudication. Reports __.' },
  { key: '.safety', label: 'Safety-net advice', text: 'Safety-net: advised to attend ED or call 102 if breathless at rest, chest pain, fainting, or weight gain > 1 kg/day.' },
  { key: '.fu', label: 'Follow-up', text: 'Follow-up: video review in 72 hours; RPM thresholds updated; patient verbalised understanding.' },
  { key: '.lab', label: 'Home lab order', text: 'Labs: home collection tomorrow 07:30 — RFT, Na/K, NT-proBNP.' },
]

export const DICTATION_SNIPPETS = [
  'Bilateral pitting edema to mid-shin noted on video exam. Patient speaking in full sentences, no accessory muscle use.',
  'Discussed dietary sodium load at family event as likely precipitant. Reinforced fluid restriction of one point five litres per day.',
]

export async function captureFrame(label: string) {
  await lat(250, 450)
  return { id: rid(), label, at: new Date().toISOString() }
}

// Decision support cards — appear as the transcript progresses (afterLine).
export const DECISION_SUPPORT = [
  { id: 'ds1', afterLine: 3, kind: 'Recommendation' as const, title: 'Likely acute-on-chronic HF decompensation', body: 'Weight +2.1 kg / 5 days, new two-pillow orthopnea and rising resting HR (74 → 84 bpm) meet the pathway criteria for outpatient decompensation.', confidence: 0.91, source: 'Meridian HF Outpatient Pathway v4 · §3.1' },
  { id: 'ds2', afterLine: 7, kind: 'Interaction check' as const, title: 'No interaction: furosemide ↑ with dapagliflozin', body: 'Additive diuresis and volume depletion risk — monitor for orthostatic dizziness (already reported). Check K⁺ and creatinine within 48–72 h.', confidence: 0.87, source: 'Lexicomp · Medication Safety Policy p.21' },
  { id: 'ds3', afterLine: 9, kind: 'Recommendation' as const, title: 'Consider IV diuretic if weight gain > 2 kg persists', body: 'If weight is not falling after 48 h of doubled oral loop diuretic, or SpO₂ < 92%, arrange day-unit IV furosemide or admission.', confidence: 0.84, source: 'ESC HF Guidelines 2023 · Diuretic escalation' },
  { id: 'ds4', afterLine: 10, kind: 'Guideline' as const, title: 'Lower RPM alert threshold to +1 kg / 2 days', body: 'Post-decompensation patients benefit from tighter thresholds for 30 days. Auto-revert can be scheduled.', confidence: 0.79, source: 'RPM Escalation SOP · Weight-gain thresholds p.3' },
  { id: 'ds5', afterLine: 11, kind: 'Allergy check' as const, title: 'Penicillin allergy — no conflict with current plan', body: 'No beta-lactams in the proposed orders. Allergy recorded and verified 6 days ago.', confidence: 0.98, source: 'Patient allergy list · verified' },
]

export const NOTE_TEMPLATES = [
  { id: 'cardio', name: 'Cardiology follow-up', specialty: 'Cardiology', labels: { S: 'Subjective', O: 'Objective', A: 'Assessment', P: 'Plan' } },
  { id: 'soap', name: 'General SOAP', specialty: 'All specialties', labels: { S: 'Subjective', O: 'Objective', A: 'Assessment', P: 'Plan' } },
  { id: 'peds', name: 'Pediatrics', specialty: 'Pediatrics', labels: { S: 'History (parent-reported)', O: 'Examination & growth', A: 'Impression', P: 'Plan & anticipatory guidance' } },
  { id: 'discharge', name: 'Discharge summary', specialty: 'Inpatient', labels: { S: 'Presenting complaint', O: 'Course & investigations', A: 'Diagnoses', P: 'Discharge plan & medications' } },
]

// fragments to highlight in the generated SOAP for each suggested code
export const CODE_EVIDENCE: Record<string, { section: 'S' | 'O' | 'A' | 'P'; text: string }[]> = {
  'I50.22': [{ section: 'A', text: 'Acute on chronic HFrEF decompensation' }, { section: 'A', text: 'NYHA II → III' }],
  'I11.0': [{ section: 'A', text: 'HFrEF' }],
  'E11.65': [],
  'R60.0': [{ section: 'O', text: 'bilateral pitting pedal edema to mid-shin' }, { section: 'S', text: 'bilateral ankle swelling' }],
  '99214': [{ section: 'P', text: 'Increase furosemide to 40 mg BD × 5 days' }],
  '99457': [{ section: 'P', text: 'Continue daily RPM weight' }],
  '93306': [],
}

export const CPT_LIBRARY = [
  { code: '99213', label: 'Office/outpatient visit, established, low MDM' },
  { code: '99215', label: 'Office/outpatient visit, established, high MDM' },
  { code: '99458', label: 'RPM treatment, each additional 20 min' },
  { code: '93000', label: 'Electrocardiogram, routine, with interpretation' },
  { code: '99495', label: 'Transitional care management, moderate complexity' },
  { code: 'G2012', label: 'Brief virtual check-in, 5–10 min' },
]
export async function cptSearch(q: string) {
  await lat(150, 300)
  return CPT_LIBRARY.filter((c) => (c.code + c.label).toLowerCase().includes(q.toLowerCase()))
}

export const FAVOURITE_ICD = [
  { code: 'I10', label: 'Essential (primary) hypertension' },
  { code: 'E78.5', label: 'Hyperlipidemia, unspecified' },
  { code: 'I48.91', label: 'Unspecified atrial fibrillation' },
]

export async function restructureNote(_templateId: string) {
  await lat(900, 1300)
  return { ok: true }
}

export async function dictate() {
  await lat(300, 500)
  return DICTATION_SNIPPETS[Math.floor(Math.random() * DICTATION_SNIPPETS.length)]
}

// ---------------------------------------------------------------------------
// Patient context (used by the video room & text consult right pane)
// ---------------------------------------------------------------------------
type Med = { drug: string; strength: string; freq: string }
const MEDS: Record<string, Med[]> = {
  u2: [{ drug: 'Insulin aspart', strength: '4 IU', freq: 'Before dinner' }, { drug: 'Folic acid', strength: '5 mg', freq: 'Once daily' }, { drug: 'Calcium + Vit D3', strength: '500 mg', freq: 'Twice daily' }],
  u3: [{ drug: 'Amlodipine', strength: '10 mg', freq: 'Once daily (started 4 days ago)' }, { drug: 'Insulin glargine', strength: '18 IU', freq: 'At bedtime' }, { drug: 'Metformin', strength: '1000 mg', freq: 'Twice daily' }, { drug: 'Rosuvastatin', strength: '10 mg', freq: 'At bedtime' }],
  u4: [{ drug: 'Mometasone 0.1% cream', strength: 'Thin layer', freq: 'At night' }, { drug: 'Cetirizine', strength: '10 mg', freq: 'At night as needed' }, { drug: 'Ceramide emollient', strength: '—', freq: 'Twice daily' }],
  u5: [{ drug: 'Telmisartan', strength: '40 mg', freq: 'Once daily' }, { drug: 'CPAP therapy', strength: '8 cmH₂O', freq: 'Nightly' }],
  u6: [{ drug: 'Apixaban', strength: '5 mg', freq: 'Twice daily' }, { drug: 'Diltiazem SR', strength: '120 mg', freq: 'Once daily' }, { drug: 'Atorvastatin', strength: '40 mg', freq: 'At bedtime' }],
  u10: [{ drug: 'Aspirin', strength: '75 mg', freq: 'Once daily' }, { drug: 'Clopidogrel', strength: '75 mg', freq: 'Once daily' }, { drug: 'Metoprolol succinate', strength: '50 mg', freq: 'Once daily' }, { drug: 'Atorvastatin', strength: '80 mg', freq: 'At bedtime' }],
  u12: [{ drug: 'Tiotropium inhaler', strength: '18 mcg', freq: 'Once daily' }, { drug: 'Budesonide/Formoterol', strength: '200/6', freq: 'Twice daily' }, { drug: 'Amlodipine', strength: '5 mg', freq: 'Once daily' }],
}

const wave = (base: number, spread: number, n = 14, drift = 0) => Array.from({ length: n }, (_, i) => Math.round((base + Math.sin(i * 1.3) * spread + Math.cos(i * 0.7) * spread * 0.5 + drift * i) * 10) / 10)

export interface VitalTile { key: string; label: string; value: string; unit: string; series: number[]; flag?: 'high' | 'low'; delta?: string }
const VITALS: Record<string, VitalTile[]> = {
  u2: [{ key: 'glu', label: 'Post-meal glucose', value: '158', unit: 'mg/dL', series: wave(152, 7), flag: 'high', delta: '+12 vs target' }, { key: 'bp', label: 'Blood pressure', value: '118/74', unit: 'mmHg', series: wave(118, 3) }, { key: 'wt', label: 'Weight', value: '68.4', unit: 'kg', series: wave(67.6, 0.3, 14, 0.06) }],
  u3: [{ key: 'bp', label: 'Standing BP', value: '98/64', unit: 'mmHg', series: wave(124, 6, 14, -1.8), flag: 'low', delta: '−20 on standing' }, { key: 'hr', label: 'Heart rate', value: '88', unit: 'bpm', series: wave(80, 3, 14, 0.5) }, { key: 'glu', label: 'Fasting glucose', value: '212', unit: 'mg/dL', series: wave(170, 12, 14, 3), flag: 'high', delta: 'rising 9 days' }],
  u4: [{ key: 'itch', label: 'Itch score', value: '7/10', unit: 'patient-reported', series: wave(5, 1, 14, 0.15), flag: 'high' }, { key: 'sleep', label: 'Sleep', value: '5.2', unit: 'h', series: wave(6.4, 0.5, 14, -0.08) }],
  u6: [{ key: 'hr', label: 'Heart rate', value: '96', unit: 'bpm · irregular', series: wave(86, 6, 14, 0.6), flag: 'high' }, { key: 'bp', label: 'Blood pressure', value: '128/76', unit: 'mmHg', series: wave(128, 4) }],
  u10: [{ key: 'hr', label: 'Resting HR', value: '64', unit: 'bpm', series: wave(66, 2) }, { key: 'steps', label: 'Daily steps', value: '7,420', unit: 'steps', series: wave(6800, 600, 14, 40) }, { key: 'bp', label: 'Blood pressure', value: '122/74', unit: 'mmHg', series: wave(124, 3) }],
}

function u1Vitals(): VitalTile[] {
  const t = RPM.u1.trackers
  const last = (k: keyof typeof t) => t[k].data[t[k].data.length - 1].value
  const ser = (k: keyof typeof t) => t[k].data.slice(-14).map((d) => d.value)
  return [
    { key: 'weight', label: 'Weight', value: String(last('weight')), unit: 'kg', series: ser('weight'), flag: 'high', delta: '+2.1 kg / 5d' },
    { key: 'hr', label: 'Resting HR', value: String(Math.round(last('heartRate'))), unit: 'bpm', series: ser('heartRate'), flag: 'high', delta: '+10 bpm' },
    { key: 'spo2', label: 'SpO₂', value: String(Math.round(last('spo2'))), unit: '%', series: ser('spo2'), flag: 'low' },
    { key: 'sys', label: 'Systolic BP', value: String(Math.round(last('systolic'))), unit: 'mmHg', series: ser('systolic') },
  ]
}

const HISTORY: Record<string, { date: string; type: string; title: string }[]> = {
  u1: [{ date: at(-6, '11:00'), type: 'In-person', title: 'Heart failure review' }, { date: at(-21, '09:30'), type: 'Video', title: 'Blood pressure review' }, { date: at(-40, '10:00'), type: 'In-person', title: 'HbA1c review' }],
  u2: [{ date: at(-3, '10:30'), type: 'In-person', title: 'Antenatal visit — 28 weeks' }, { date: at(-17, '16:10'), type: 'Text', title: 'Nausea after iron tablets' }],
  u3: [{ date: at(-12, '09:15'), type: 'In-person', title: 'Quarterly diabetes review' }, { date: at(-34, '18:20'), type: 'Text', title: 'Insulin dose before travel' }, { date: at(-90, '10:00'), type: 'Video', title: 'Lipid profile discussion' }],
  u4: [{ date: at(-20, '16:00'), type: 'Video', title: 'Eczema flare' }, { date: at(-75, '12:00'), type: 'Text', title: 'Moisturiser recommendation' }],
  u10: [{ date: at(-1, '17:30'), type: 'In-person', title: 'Post-CABG review' }, { date: at(-28, '11:00'), type: 'Video', title: 'Cardiac rehab check-in' }],
}

export async function clinicalContext(patientId: string) {
  await lat(250, 600)
  const p = PATIENTS.find((x) => x.id === patientId)
  const meds: Med[] = patientId === 'u1'
    ? PRESCRIPTIONS[0].items.map((i) => ({ drug: i.drug, strength: i.strength, freq: i.freq })).concat([{ drug: 'Furosemide', strength: '40 mg', freq: 'Once daily (morning)' }])
    : MEDS[patientId] ?? [{ drug: 'No active prescriptions', strength: '', freq: '' }]
  const vitals = patientId === 'u1' ? u1Vitals() : VITALS[patientId] ?? [{ key: 'bp', label: 'Blood pressure', value: '124/78', unit: 'mmHg', series: wave(124, 3) }, { key: 'hr', label: 'Heart rate', value: '72', unit: 'bpm', series: wave(72, 2) }]
  return { patient: p, meds, vitals, history: HISTORY[patientId] ?? [{ date: p?.lastVisit ?? at(-10), type: 'In-person', title: 'General consultation' }] }
}

// ---------------------------------------------------------------------------
// Text consults
// ---------------------------------------------------------------------------
export const CONSULT_ATTACHMENTS: Record<string, { afterIndex: number; images: { label: string; hue: number }[]; triage: { label: string; confidence: number; urgency: string; differentials: { label: string; confidence: number }[] } }> = {
  t3: {
    afterIndex: 0,
    images: [{ label: 'Left neck · close-up', hue: 8 }, { label: 'Neck & collar line', hue: 18 }],
    triage: { label: 'Eczematous dermatitis', confidence: 0.78, urgency: 'Routine', differentials: [{ label: 'Contact dermatitis', confidence: 0.14 }, { label: 'Tinea corporis', confidence: 0.05 }] },
  },
}

export const CONSULT_PAYMENTS: Record<string, { amount: number; method: string }> = {
  t1: { amount: 600, method: 'Khalti' },
  t2: { amount: 600, method: 'eSewa' },
  t3: { amount: 600, method: 'Card •• 9932' },
  t4: { amount: 600, method: 'Membership credit' },
}

export const QUICK_REPLIES = [
  'Thank you — I have reviewed your readings.',
  'Could you share a clear photo in natural light?',
  'Please log your BP sitting and standing for 3 days.',
  'If symptoms worsen, please go to the emergency department.',
]

export const ATTACHABLE = [
  { name: 'Low-sodium diet guide.pdf', size: '420 KB' },
  { name: 'Orthostatic BP — how to measure.pdf', size: '180 KB' },
  { name: 'Eczema care plan.pdf', size: '260 KB' },
  { name: 'Medication schedule.pdf', size: '95 KB' },
]

export const PATIENT_AUTO_REPLIES: Record<string, string> = {
  t1: 'Thank you doctor, I will take 5 mg from tomorrow and send the readings every morning.',
  t2: 'Okay doctor, I will send the photos tonight.',
  t3: 'Thank you! I will start the cream tonight and update you in a few days.',
}

export async function extendFollowUp(_cid: string, o: { days: number; charge: boolean; amount: number }) {
  await lat(600, 1000)
  return { ok: true, until: new Date(Date.now() + o.days * 86400000).toISOString(), paymentLink: o.charge ? `pay.meridian.health/l/${rid()}` : undefined }
}

export async function cancelConsult(cid: string, _reason: string) {
  await lat(900, 1400)
  const p = CONSULT_PAYMENTS[cid] ?? { amount: 600, method: 'original method' }
  return { ok: true, refundId: 'RF-' + Math.floor(100000 + Math.random() * 900000), amount: p.amount, method: p.method }
}

export async function attachFile(name: string) {
  await lat(400, 800)
  return { name, ok: true }
}
