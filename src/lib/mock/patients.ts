// Extra fake data & calls for Schedule, Patients and the Patient chart.
// Everything resolves through sleep() so it behaves like a real backend.

import { at, ORG, PROVIDERS, type Mode } from '../data'
import { sleep } from '../utils'

const lat = (min = 300, max = 800) => sleep(min + Math.random() * (max - min))
const rid = (p: string) => `${p}${Math.random().toString(36).slice(2, 8)}`

// ---------------- Scheduling ----------------
export const SERVICES = [
  { id: 's1', name: 'New consultation', duration: 30, modes: ['in-person', 'video'] as Mode[] },
  { id: 's2', name: 'Follow-up consultation', duration: 20, modes: ['in-person', 'video'] as Mode[] },
  { id: 's3', name: 'Video consultation', duration: 20, modes: ['video'] as Mode[] },
  { id: 's4', name: 'Text consultation', duration: 15, modes: ['text'] as Mode[] },
  { id: 's5', name: 'Echo report discussion', duration: 20, modes: ['in-person', 'video'] as Mode[] },
  { id: 's6', name: 'Pre-operative clearance', duration: 30, modes: ['in-person'] as Mode[] },
  { id: 's7', name: 'Antenatal care', duration: 30, modes: ['in-person', 'video'] as Mode[] },
  { id: 's8', name: 'Pediatric consultation', duration: 30, modes: ['in-person', 'video'] as Mode[] },
]

export const PROVIDER_LOCATION: Record<string, string> = Object.fromEntries(
  PROVIDERS.map((p) => [p.id, ORG.locations.find((l) => l.name === p.location)?.id ?? 'loc1']),
)

export const CANCEL_REASONS = ['Patient requested', 'Provider unavailable', 'Clinical reason — rescheduled', 'Duplicate booking', 'Payment not completed', 'Other']

export type DayHours = { day: string; enabled: boolean; start: string; end: string; location: string }
export type Availability = { providerId: string; slot: number; buffer: number; hours: DayHours[]; leave: { id: string; from: string; to: string; reason: string }[]; maxPerDay: number; allowVideo: boolean; allowInPerson: boolean }

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const avail: Record<string, Availability> = {}
function defaultAvailability(pid: string): Availability {
  const loc = PROVIDER_LOCATION[pid] ?? 'loc1'
  return {
    providerId: pid, slot: 30, buffer: 5, maxPerDay: 18, allowVideo: true, allowInPerson: true,
    hours: DAYS.map((day, i) => ({ day, enabled: i < 6, start: i === 5 ? '09:00' : '08:30', end: i === 5 ? '13:00' : i === 2 ? '15:00' : '17:30', location: i === 2 ? 'loc2' : loc })),
    leave: pid === 'p1' ? [{ id: 'lv1', from: at(12).slice(0, 10), to: at(16).slice(0, 10), reason: 'CSI annual conference — Mumbai' }] : [],
  }
}
export async function getAvailability(pid: string) {
  await lat()
  avail[pid] ??= defaultAvailability(pid)
  return structuredClone(avail[pid])
}
export async function saveAvailability(a: Availability) {
  await lat(700, 1100)
  avail[a.providerId] = structuredClone(a)
  return { ok: true, slotsPublished: a.hours.filter((h) => h.enabled).length * Math.floor(480 / (a.slot + a.buffer)) }
}

export type Vitals = { bp: string; hr: string; spo2: string; temp: string; weight: string; notes?: string }
export async function recordVitals(_apptId: string, v: Vitals) {
  await lat(500, 900)
  return { ok: true, recordedAt: new Date().toISOString(), vitals: v }
}

// ---------------- Patients ----------------
export const CATEGORIES = ['General', 'Chronic care', 'Maternity', 'Pediatric', 'Senior care', 'Corporate']

export const NEW_THIS_MONTH = 186
export const TOTAL_PATIENTS = 24812

export async function bulkUpdatePatients(ids: string[], _patch: Record<string, unknown>) {
  await lat(600, 1000)
  return { updated: ids.length }
}
export async function deletePatient(_pid: string) {
  await lat(900, 1300)
  return { ok: true }
}
export async function sendVerification(channels: string[]) {
  await lat(400, 700)
  return { sent: channels }
}
export async function exportRecord(_pid: string) {
  await lat(1200, 1800)
  return { ok: true, format: 'FHIR R4 bundle + PDF' }
}

export const IMPORT_SAMPLE = [
  { row: 1, name: 'Sabina Tamang', phone: '+977 98010 55123', email: 'sabina.t@example.com', dob: '1987-03-14', sex: 'F', category: 'General', error: '' },
  { row: 2, name: 'Prakash Lama', phone: '+977 98412 90021', email: 'prakash.l@example.com', dob: '1962-11-02', sex: 'M', category: 'Chronic care', error: '' },
  { row: 3, name: 'Ritu Sharma', phone: '+91 99880 1123', email: 'ritu.s@example.com', dob: '1994-07-21', sex: 'F', category: 'Maternity', error: '' },
  { row: 4, name: 'Dinesh K.C.', phone: '98510', email: 'dinesh.kc@example.com', dob: '1979-01-30', sex: 'M', category: 'Corporate', error: 'Invalid phone number' },
  { row: 5, name: 'Anjali Thapa', phone: '+977 98030 44120', email: 'anjali.t@example.com', dob: '2017-05-09', sex: 'F', category: 'Pediatric', error: '' },
  { row: 6, name: 'Gopal Shrestha', phone: '+977 98560 77211', email: 'sabina.t@example.com', dob: '1950-09-18', sex: 'M', category: 'Senior care', error: 'Duplicate email' },
  { row: 7, name: 'Meena Joshi', phone: '+91 98200 11002', email: 'meena.j@example.com', dob: '1990-12-01', sex: 'F', category: 'General', error: '' },
]
export const IMPORT_COLUMNS = ['Full name', 'Mobile', 'Email address', 'Date of birth', 'Gender', 'Patient type', 'City', 'Referring doctor']
export const TARGET_FIELDS = ['name', 'phone', 'email', 'dob', 'sex', 'category', 'city', '— skip —']

// ---------------- Chart ----------------
export async function aiPatientSummary(name: string, conditions: string[]) {
  await lat(1800, 2600)
  const first = name.split(' ')[0]
  return {
    summary: `${first} is followed for ${conditions.slice(0, 3).join(', ').toLowerCase() || 'general preventive care'}. Over the last 30 days remote monitoring shows a 2.1 kg weight gain over 5 days with resting heart rate rising from 74 to 84 bpm and SpO₂ dipping to 94% — a pattern consistent with early fluid retention. Medication adherence is 92%. NT-proBNP (640 pg/mL) and HbA1c (7.4%) remain above target; renal function and potassium are stable, so diuretic escalation is low-risk.`,
    points: [
      { label: 'Early decompensation risk', detail: 'Weight + HR trend matches 81% of prior HF admissions in cohort', tone: 'danger' as const },
      { label: 'Glycaemic control above target', detail: 'HbA1c 7.4% vs goal < 7.0%', tone: 'warning' as const },
      { label: 'Echo due', detail: 'Last echo 45 days ago · repeat planned at 3 months', tone: 'info' as const },
    ],
    confidence: 0.88,
    sources: 14,
  }
}

export const DRUGS = [
  { name: 'Furosemide', strengths: ['20 mg', '40 mg'], cls: 'Loop diuretic' },
  { name: 'Spironolactone', strengths: ['25 mg', '50 mg'], cls: 'Mineralocorticoid antagonist' },
  { name: 'Bisoprolol', strengths: ['2.5 mg', '5 mg', '10 mg'], cls: 'Beta blocker' },
  { name: 'Sacubitril/Valsartan', strengths: ['24/26 mg', '49/51 mg', '97/103 mg'], cls: 'ARNI' },
  { name: 'Dapagliflozin', strengths: ['5 mg', '10 mg'], cls: 'SGLT2 inhibitor' },
  { name: 'Metformin XR', strengths: ['500 mg', '1000 mg'], cls: 'Biguanide' },
  { name: 'Atorvastatin', strengths: ['10 mg', '20 mg', '40 mg', '80 mg'], cls: 'Statin' },
  { name: 'Amlodipine', strengths: ['2.5 mg', '5 mg', '10 mg'], cls: 'Calcium channel blocker' },
  { name: 'Amoxicillin', strengths: ['250 mg', '500 mg'], cls: 'Penicillin antibiotic' },
  { name: 'Azithromycin', strengths: ['250 mg', '500 mg'], cls: 'Macrolide antibiotic' },
  { name: 'Potassium chloride', strengths: ['600 mg', '750 mg'], cls: 'Electrolyte supplement' },
  { name: 'Ibuprofen', strengths: ['200 mg', '400 mg'], cls: 'NSAID' },
  { name: 'Ramipril', strengths: ['2.5 mg', '5 mg', '10 mg'], cls: 'ACE inhibitor' },
  { name: 'Clarithromycin', strengths: ['250 mg', '500 mg'], cls: 'Macrolide antibiotic' },
  { name: 'Paracetamol', strengths: ['500 mg', '650 mg'], cls: 'Analgesic' },
  { name: 'Pantoprazole', strengths: ['20 mg', '40 mg'], cls: 'Proton pump inhibitor' },
  { name: 'Levothyroxine', strengths: ['25 mcg', '50 mcg', '100 mcg'], cls: 'Thyroid hormone' },
  { name: 'Salbutamol inhaler', strengths: ['100 mcg/puff'], cls: 'Short-acting bronchodilator' },
]

export async function checkInteractions(drug: string, current: string[], allergies: string[]) {
  await lat(900, 1500)
  const d = drug.toLowerCase()
  const out: { severity: 'major' | 'moderate' | 'minor'; title: string; detail: string; confidence: number }[] = []
  if ((d.includes('amoxicillin')) && allergies.some((a) => a.toLowerCase().includes('penicillin')))
    out.push({ severity: 'major', title: 'Allergy conflict — Penicillin', detail: 'Amoxicillin is a penicillin-class antibiotic. Documented penicillin allergy. Consider azithromycin.', confidence: 0.98 })
  if (d.includes('spironolactone') || d.includes('potassium'))
    out.push({ severity: 'major', title: 'Hyperkalaemia risk with Sacubitril/Valsartan', detail: 'Combined RAAS blockade and potassium-sparing agents. Latest K⁺ 4.8 mmol/L — check within 72 h.', confidence: 0.91 })
  if (d.includes('ibuprofen'))
    out.push({ severity: 'major', title: 'NSAID in heart failure', detail: 'NSAIDs cause sodium/fluid retention and blunt diuretic response. Avoid in HFrEF.', confidence: 0.94 })
  if (d.includes('furosemide'))
    out.push({ severity: 'moderate', title: 'Additive volume depletion with Dapagliflozin', detail: 'SGLT2 inhibitor + loop diuretic may cause postural hypotension. Monitor BP and renal function.', confidence: 0.83 })
  if (d.includes('azithromycin'))
    out.push({ severity: 'minor', title: 'QT prolongation (low risk)', detail: 'Baseline QTc 428 ms. No other QT-prolonging drugs.', confidence: 0.72 })
  void current
  return out
}
export async function signPrescription(_pid: string) {
  await lat(900, 1400)
  return { ok: true, rxId: 'RX-' + Math.floor(100000 + Math.random() * 899999), sentTo: 'Patient app + MedPlus Pharmacy' }
}
export async function saveNote(_pid: string) {
  await lat(700, 1100)
  return { ok: true, id: rid('n') }
}
export async function orderLab(_pid: string, tests: string[]) {
  await lat(800, 1200)
  return { ok: true, orderId: 'LB-' + Math.floor(44000 + Math.random() * 50000), tests }
}
export async function uploadDocument(name: string) {
  await lat(1600, 2400)
  return { id: rid('d'), name, date: new Date().toISOString(), size: `${(0.4 + Math.random() * 2).toFixed(1)} MB`, source: 'Uploaded by staff', extracted: true }
}
export async function assignQuestionnaire(_pid: string, q: string) {
  await lat(500, 900)
  return { ok: true, q }
}
export async function savePatientSettings(_pid: string) {
  await lat(500, 900)
  return { ok: true }
}

export const LAB_PANELS = ['Renal function (RFT)', 'Electrolytes (Na, K, Cl)', 'NT-proBNP', 'HbA1c', 'Lipid profile', 'Complete blood count', 'Liver function (LFT)', 'Thyroid (TSH, fT4)', 'Urine ACR', 'INR']

export const NOTE_TEMPLATES = {
  'Heart failure follow-up': { S: 'Symptoms since last visit: breathlessness (NYHA class __), orthopnea __, PND __, ankle swelling __. Adherence to medication and fluid restriction __.', O: 'BP __/__, HR __, SpO₂ __%, weight __ kg (Δ __ kg). JVP __. Chest __. Edema __.', A: 'Chronic HFrEF — clinically __.', P: '1. Medications: __\n2. Labs: RFT, electrolytes\n3. RPM thresholds: __\n4. Follow-up in __ weeks.' },
  'General consultation': { S: 'Presenting complaint: __\nHistory: __', O: 'Vitals: __\nExamination: __', A: 'Impression: __', P: 'Plan: __' },
  'Telephone / text advice': { S: 'Patient query: __', O: 'Reported readings: __', A: '__', P: 'Advice given: __. Safety-net: __.' },
}

export const LAB_TRENDS: Record<string, { date: string; value: number }[]> = {
  'HbA1c': [8.6, 8.1, 7.9, 7.6, 7.4].map((v, i) => ({ date: at(-7 - (4 - i) * 90).slice(0, 10), value: v })),
  'NT-proBNP': [1820, 1240, 860, 520, 640].map((v, i) => ({ date: at(-7 - (4 - i) * 60).slice(0, 10), value: v })),
  'Creatinine': [1.0, 1.1, 1.0, 1.2, 1.1].map((v, i) => ({ date: at(-7 - (4 - i) * 60).slice(0, 10), value: v })),
  'eGFR': [80, 76, 79, 70, 74].map((v, i) => ({ date: at(-7 - (4 - i) * 60).slice(0, 10), value: v })),
  'Potassium': [4.2, 4.5, 4.4, 4.9, 4.8].map((v, i) => ({ date: at(-7 - (4 - i) * 60).slice(0, 10), value: v })),
  'LDL cholesterol': [142, 118, 96, 91, 88].map((v, i) => ({ date: at(-7 - (4 - i) * 90).slice(0, 10), value: v })),
  'Hemoglobin': [13.1, 13.4, 13.2, 13.8, 13.6].map((v, i) => ({ date: at(-7 - (4 - i) * 60).slice(0, 10), value: v })),
  'Sodium': [139, 137, 140, 136, 138].map((v, i) => ({ date: at(-7 - (4 - i) * 60).slice(0, 10), value: v })),
}

export const DOC_EXTRACTS: Record<string, { field: string; value: string; confidence: number }[]> = {
  d1: [
    { field: 'LV ejection fraction', value: '35%', confidence: 0.97 },
    { field: 'LV end-diastolic diameter', value: '62 mm', confidence: 0.92 },
    { field: 'Mitral regurgitation', value: 'Moderate (functional)', confidence: 0.86 },
    { field: 'RV function (TAPSE)', value: '17 mm', confidence: 0.81 },
    { field: 'Estimated PASP', value: '38 mmHg', confidence: 0.74 },
  ],
  d2: [
    { field: 'Admission date', value: '14 Apr 2026', confidence: 0.96 },
    { field: 'Primary diagnosis', value: 'Acute decompensated heart failure', confidence: 0.93 },
    { field: 'Discharge medications', value: '6 items (reconciled)', confidence: 0.88 },
    { field: 'Length of stay', value: '5 days', confidence: 0.95 },
  ],
  d3: [
    { field: 'Total cholesterol', value: '168 mg/dL', confidence: 0.94 },
    { field: 'LDL cholesterol', value: '91 mg/dL', confidence: 0.91 },
    { field: 'HDL cholesterol', value: '42 mg/dL', confidence: 0.9 },
    { field: 'Triglycerides', value: '176 mg/dL', confidence: 0.83 },
  ],
}

export const QUESTIONNAIRES = [
  { id: 'q1', name: 'KCCQ-12', full: 'Kansas City Cardiomyopathy Questionnaire', items: 12, minutes: 5 },
  { id: 'q2', name: 'PHQ-9', full: 'Patient Health Questionnaire (depression)', items: 9, minutes: 3 },
  { id: 'q3', name: 'GAD-7', full: 'Generalised Anxiety Disorder scale', items: 7, minutes: 2 },
  { id: 'q4', name: 'MMAS-8', full: 'Medication adherence scale', items: 8, minutes: 3 },
  { id: 'q5', name: 'EQ-5D-5L', full: 'Health-related quality of life', items: 6, minutes: 3 },
  { id: 'q6', name: 'Meridian HF Diet Check', full: 'Custom · sodium & fluid intake', items: 10, minutes: 4 },
]
export const QUESTIONNAIRE_RESULTS = [
  { id: 'qr1', name: 'KCCQ-12', date: at(-6), score: 68, max: 100, band: 'Fair', trend: +9, status: 'completed' },
  { id: 'qr2', name: 'PHQ-9', date: at(-21), score: 6, max: 27, band: 'Mild', trend: -3, status: 'completed' },
  { id: 'qr3', name: 'MMAS-8', date: at(-40), score: 7, max: 8, band: 'High adherence', trend: +1, status: 'completed' },
]

export const CARE_TEAM = [
  { name: 'Dr. Ananya Sharma', role: 'Primary cardiologist' },
  { name: 'Dr. Rohan Mehta', role: 'Endocrinologist' },
  { name: 'Grace Thomas', role: 'RPM nurse' },
  { name: 'Sunita Maharjan', role: 'Care concierge' },
]
