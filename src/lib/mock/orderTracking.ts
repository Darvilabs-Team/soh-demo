// Lab and pharmacy orders with continuous AI tracking (SRS 3.16, 3.17).
//
// One store feeds four perspectives: the clinician dashboards, the reference
// laboratory and partner pharmacy portals, and the patient app. Every state
// change appends to an order's timeline, and each timeline entry carries a
// hash of the one before it, so the history reads as an immutable chain.

import { at, minsAgo, PATIENTS } from '../data'
import { sleep } from '../utils'
import { pushAudit } from './auditx'
import { createStore, shortHash } from './store'

const lat = (min = 350, max = 800) => sleep(min + Math.random() * (max - min))

// ---------------------------------------------------------------------------
// Shared
export type Actor = 'system' | 'ai' | 'clinician' | 'partner' | 'patient'
export interface TimelineEvent { at: string; actor: Actor; who: string; text: string; hash: string }

export type AiTrack = 'scheduled' | 'on-track' | 'at-risk' | 'overdue' | 'extracting' | 'needs-review' | 'verified' | 'mismatch'
export const AI_TRACK: Record<AiTrack, { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'ai' | 'info' }> = {
  scheduled: { label: 'Scheduled', tone: 'neutral' },
  'on-track': { label: 'On track', tone: 'success' },
  'at-risk': { label: 'At risk', tone: 'warning' },
  overdue: { label: 'Overdue', tone: 'danger' },
  extracting: { label: 'Extracting', tone: 'ai' },
  'needs-review': { label: 'Flags to review', tone: 'warning' },
  verified: { label: 'Verified', tone: 'success' },
  mismatch: { label: 'Mismatch', tone: 'danger' },
}

// Same-day seed times are written as if the demo runs at 13:00. After 13:00 they
// are used as written. Earlier in the day, the 06:00–13:00 story is compressed
// into 06:00–now and later times keep their distance from now, so nothing that
// "already happened" lands in the future during a morning meeting.
const ANCHOR_MIN = 13 * 60
const DAY_START = 6 * 60
function today(hm: string) {
  const [h, m] = hm.split(':').map(Number)
  const t = h * 60 + m
  const now = new Date()
  const nowMin = now.getHours() * 60 + now.getMinutes()
  let mapped = t
  if (nowMin < ANCHOR_MIN) {
    if (t > ANCHOR_MIN) mapped = nowMin + (t - ANCHOR_MIN)
    else if (nowMin > DAY_START + 30) mapped = DAY_START + ((t - DAY_START) * (nowMin - 5 - DAY_START)) / (ANCHOR_MIN - DAY_START)
    else mapped = nowMin - (ANCHOR_MIN - t)
  }
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  return new Date(d.getTime() + Math.round(mapped) * 60000).toISOString()
}
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

function chain(events: Omit<TimelineEvent, 'hash'>[]): TimelineEvent[] {
  let prev = 'genesis'
  return events.map((e) => { const hash = shortHash(prev + e.at + e.text); prev = hash; return { ...e, hash } })
}
function append(list: TimelineEvent[], e: Omit<TimelineEvent, 'hash' | 'at'> & { at?: string }) {
  const prev = list[list.length - 1]?.hash ?? 'genesis'
  const atIso = e.at ?? new Date().toISOString()
  list.push({ ...e, at: atIso, hash: shortHash(prev + atIso + e.text) })
}

export const patientName = (id: string) => PATIENTS.find((p) => p.id === id)?.name ?? id
export const patientMrn = (id: string) => PATIENTS.find((p) => p.id === id)?.mrn ?? ''

export const LAB_USER = { name: 'Rina Tamang', title: 'Lab technologist', org: 'Precision Labs' }
export const PHARMACY_USER = { name: 'Bishnu Karki', title: 'Pharmacist in charge', org: 'Sagarmatha Pharmacy' }

// ---------------------------------------------------------------------------
// Laboratory
export type LabStatus = 'pending-collection' | 'in-progress' | 'results-ready' | 'released' | 'on-hold'
export interface LabResult {
  analyte: string; value: string; unit: string; ref: string
  flag: 'normal' | 'high' | 'low' | 'critical'
  prev?: string; confidence: number; source: string
}
export interface LabReport {
  uploadedAt: string; uploadedBy: string; fileName: string; pages: number; method: 'file' | 'structured'
  results: LabResult[]; quality: number; summary: string; patientSummary: string
  flags: string[]; discrepancies: string[]; confidence: number; labComment?: string
}
export interface LabOrder {
  id: string; patientId: string; tests: string[]; refLab: string; orderedBy: string
  orderedAt: string; collectAt: string; dueAt: string
  status: LabStatus; priority: 'routine' | 'stat'; collection: 'home' | 'clinic'
  ai: AiTrack; aiNote: string
  report?: LabReport
  review?: { by: string; at: string; note: string; edits: number }
  hold?: { by: string; at: string; reason: string }
  timeline: TimelineEvent[]
}

export const LAB_STATUS_LABEL: Record<LabStatus, string> = {
  'pending-collection': 'Pending collection', 'in-progress': 'In progress', 'results-ready': 'Results ready', released: 'Released', 'on-hold': 'On hold',
}

/** What the AI pulls out of a report for each order, keyed by order id. */
const EXTRACTS: Record<string, Omit<LabReport, 'uploadedAt' | 'uploadedBy' | 'fileName' | 'pages' | 'method'>> = {
  'LAB-50231': {
    results: [
      { analyte: 'NT-proBNP', value: '910', unit: 'pg/mL', ref: '< 125', flag: 'high', prev: '640', confidence: 0.98, source: 'Page 1 · row 2' },
      { analyte: 'Creatinine', value: '1.3', unit: 'mg/dL', ref: '0.7 – 1.3', flag: 'normal', prev: '1.1', confidence: 0.97, source: 'Page 1 · row 5' },
      { analyte: 'eGFR', value: '61', unit: 'mL/min/1.73m²', ref: '> 60', flag: 'normal', prev: '74', confidence: 0.95, source: 'Page 1 · row 6' },
      { analyte: 'Urea', value: '48', unit: 'mg/dL', ref: '15 – 40', flag: 'high', prev: '36', confidence: 0.96, source: 'Page 1 · row 4' },
      { analyte: 'Sodium', value: '134', unit: 'mmol/L', ref: '135 – 145', flag: 'low', prev: '138', confidence: 0.99, source: 'Page 2 · row 1' },
      { analyte: 'Potassium', value: '5.4', unit: 'mmol/L', ref: '3.5 – 5.1', flag: 'high', prev: '4.8', confidence: 0.99, source: 'Page 2 · row 2' },
      { analyte: 'Chloride', value: '99', unit: 'mmol/L', ref: '98 – 107', flag: 'normal', prev: '101', confidence: 0.98, source: 'Page 2 · row 3' },
    ],
    quality: 96, confidence: 0.97,
    summary: 'NT-proBNP has risen 42% since last month (640 → 910 pg/mL) with mild hyponatraemia and potassium at 5.4 mmol/L on sacubitril/valsartan. eGFR has fallen from 74 to 61. Pattern is consistent with early decompensation; correlate with the weight trend from remote monitoring (+1.6 kg in 5 days).',
    patientSummary: 'Your heart strain marker (NT-proBNP) is higher than last month, and your potassium and salt levels are slightly outside the usual range. Your kidney test is still in the normal range but lower than before. Dr. Sharma has reviewed these results and will talk to you about any changes to your medicines.',
    flags: ['NT-proBNP up 42% vs 6 weeks ago', 'Potassium above range on ARNI therapy', 'eGFR down 18% (delta check)'],
    discrepancies: [],
  },
  'LAB-50164': {
    results: [
      { analyte: 'HbA1c', value: '7.4', unit: '%', ref: '< 7.0', flag: 'high', prev: '7.9', confidence: 0.99, source: 'Page 1 · row 1' },
      { analyte: 'Total cholesterol', value: '162', unit: 'mg/dL', ref: '< 200', flag: 'normal', prev: '188', confidence: 0.98, source: 'Page 1 · row 3' },
      { analyte: 'LDL cholesterol', value: '78', unit: 'mg/dL', ref: '< 70', flag: 'high', prev: '102', confidence: 0.97, source: 'Page 1 · row 4' },
      { analyte: 'HDL cholesterol', value: '44', unit: 'mg/dL', ref: '> 40', flag: 'normal', prev: '41', confidence: 0.98, source: 'Page 1 · row 5' },
      { analyte: 'Triglycerides', value: '148', unit: 'mg/dL', ref: '< 150', flag: 'normal', prev: '176', confidence: 0.98, source: 'Page 1 · row 6' },
      { analyte: 'Vitamin B12', value: '312', unit: 'pg/mL', ref: '200 – 900', flag: 'normal', prev: '245', confidence: 0.96, source: 'Page 2 · row 1' },
    ],
    quality: 97, confidence: 0.98,
    summary: 'HbA1c improved from 7.9% to 7.4% on metformin XR 1000 mg, still above the 7.0% target. LDL down 24% to 78 mg/dL on atorvastatin 40 mg, above the < 70 target for established cardiovascular disease. B12 adequate on metformin.',
    patientSummary: 'Your long-term sugar level (HbA1c) has come down from 7.9% to 7.4%, which is good progress. It is still a little above your target of 7%. Your “bad” cholesterol has also dropped by about a quarter and is now close to target. Your vitamin B12 is normal. Keep taking your medicines as prescribed and continue your daily walks.',
    flags: ['HbA1c above target', 'LDL above secondary-prevention target'], discrepancies: [],
  },
  'LAB-50219': {
    results: [
      { analyte: 'Potassium', value: '6.4', unit: 'mmol/L', ref: '3.5 – 5.1', flag: 'critical', prev: '4.9', confidence: 0.99, source: 'Page 1 · row 3' },
      { analyte: 'Creatinine', value: '1.9', unit: 'mg/dL', ref: '0.7 – 1.3', flag: 'high', prev: '1.6', confidence: 0.88, source: 'Page 1 · row 1 (168 µmol/L, converted)' },
      { analyte: 'eGFR', value: '37', unit: 'mL/min/1.73m²', ref: '> 60', flag: 'low', prev: '44', confidence: 0.93, source: 'Page 1 · row 2' },
      { analyte: 'HbA1c', value: '8.1', unit: '%', ref: '< 7.0', flag: 'high', prev: '7.8', confidence: 0.98, source: 'Page 2 · row 1' },
      { analyte: 'Sodium', value: '139', unit: 'mmol/L', ref: '135 – 145', flag: 'normal', prev: '140', confidence: 0.99, source: 'Page 1 · row 4' },
    ],
    quality: 81, confidence: 0.86,
    summary: 'Potassium 6.4 mmol/L is critical, but the lab comment records a haemolysed sample and the rise is out of keeping with the trend (4.9 three months ago). Likely spurious; a repeat sample today is recommended before acting. Creatinine reported in µmol/L and normalised to mg/dL.',
    patientSummary: 'One of your results needs to be checked again with a fresh blood sample, because the sample may have been affected during collection. Your sugar control (HbA1c) is a little higher than last time. Your care team will contact you today.',
    flags: ['Critical potassium (6.4)', 'HbA1c above target'],
    discrepancies: ['Lab comment: “sample haemolysed” — potassium may be falsely high', 'Creatinine reported in µmol/L (168); converted to 1.9 mg/dL for the chart'],
    labComment: 'Sample mildly haemolysed. Interpret K⁺ with caution.',
  },
  'LAB-50202': {
    results: [
      { analyte: 'TSH', value: '6.8', unit: 'mIU/L', ref: '0.4 – 4.0', flag: 'high', prev: '3.1', confidence: 0.98, source: 'Page 1 · row 1' },
      { analyte: 'Free T4', value: '0.9', unit: 'ng/dL', ref: '0.8 – 1.8', flag: 'normal', prev: '1.2', confidence: 0.97, source: 'Page 1 · row 2' },
      { analyte: 'Haemoglobin', value: '11.2', unit: 'g/dL', ref: '12 – 15.5', flag: 'low', prev: '10.4', confidence: 0.99, source: 'Page 1 · row 4' },
      { analyte: 'Ferritin', value: '18', unit: 'ng/mL', ref: '15 – 150', flag: 'normal', prev: '9', confidence: 0.96, source: 'Page 1 · row 5' },
    ],
    quality: 98, confidence: 0.98,
    summary: 'TSH has risen to 6.8 mIU/L on the current levothyroxine dose with low-normal free T4. Haemoglobin and ferritin are improving on iron therapy.',
    patientSummary: 'Your thyroid test suggests your thyroid medicine dose may need a small increase. Your iron and blood count are improving. Your doctor has reviewed this and will update your prescription.',
    flags: ['TSH above range'], discrepancies: [],
  },
  'LAB-50188': {
    results: [
      { analyte: 'HbA1c', value: '5.9', unit: '%', ref: '< 6.0', flag: 'normal', prev: '6.1', confidence: 0.99, source: 'Page 1 · row 1' },
      { analyte: 'Fasting glucose', value: '92', unit: 'mg/dL', ref: '70 – 100', flag: 'normal', prev: '104', confidence: 0.98, source: 'Page 1 · row 2' },
      { analyte: 'Haemoglobin', value: '11.6', unit: 'g/dL', ref: '11 – 14', flag: 'normal', prev: '11.1', confidence: 0.99, source: 'Page 1 · row 3' },
    ],
    quality: 99, confidence: 0.99,
    summary: 'Glycaemic control is within target on diet and metformin at 30 weeks. Haemoglobin is stable.',
    patientSummary: 'Your sugar levels are well controlled and your blood count is stable. Keep going with your current plan.',
    flags: [], discrepancies: [],
  },
  'LAB-50175': {
    results: [
      { analyte: 'pH', value: '7.36', unit: '', ref: '7.35 – 7.45', flag: 'normal', prev: '7.34', confidence: 0.97, source: 'Page 1 · row 1' },
      { analyte: 'pCO₂', value: '49', unit: 'mmHg', ref: '35 – 45', flag: 'high', prev: '52', confidence: 0.96, source: 'Page 1 · row 2' },
      { analyte: 'pO₂', value: '68', unit: 'mmHg', ref: '80 – 100', flag: 'low', prev: '62', confidence: 0.96, source: 'Page 1 · row 3' },
      { analyte: 'HCO₃⁻', value: '28', unit: 'mmol/L', ref: '22 – 26', flag: 'high', prev: '29', confidence: 0.95, source: 'Page 1 · row 4' },
    ],
    quality: 94, confidence: 0.95,
    summary: 'Compensated chronic respiratory acidosis, improved since admission. Hypoxaemia persists but is better than the previous sample.',
    patientSummary: 'Your oxygen and carbon dioxide levels have improved since your last test. Keep using your inhalers and oxygen as advised.',
    flags: ['pO₂ below range'], discrepancies: [],
  },
}

const DR = 'Dr. Ananya Sharma'
function seedLab(): LabOrder[] {
  const o = (x: Omit<LabOrder, 'timeline'>, events: Omit<TimelineEvent, 'hash'>[]): LabOrder => {
    const ex = EXTRACTS[x.id]
    const up = events.find((e) => e.actor === 'partner' && /result|report/i.test(e.text))
    const rel = [...events].reverse().find((e) => e.actor === 'clinician' && /released/i.test(e.text))
    return {
      ...x,
      report: ex && x.status !== 'pending-collection' && x.status !== 'in-progress'
        ? { ...ex, uploadedAt: up?.at ?? x.dueAt, uploadedBy: up?.who ?? x.refLab, fileName: `${x.id}-report.pdf`, pages: 2, method: /structured/i.test(up?.text ?? '') ? 'structured' : 'file' }
        : x.report,
      review: x.review ?? (x.status === 'released' && rel ? { by: rel.who, at: rel.at, note: '', edits: 0 } : undefined),
      timeline: chain(events),
    }
  }
  return [
    o({ id: 'LAB-50231', patientId: 'u1', tests: ['NT-proBNP', 'Renal function panel', 'Electrolytes'], refLab: 'Precision Labs', orderedBy: DR, orderedAt: at(-1, '17:20'), collectAt: today('07:30'), dueAt: today('15:00'), status: 'in-progress', priority: 'routine', collection: 'home', ai: 'on-track', aiNote: `Sample at the lab since ${clock(today('09:10'))}. Predicted report ${clock(today('13:40'))}, 80 min inside the turnaround target.` }, [
      { at: at(-1, '17:20'), actor: 'clinician', who: DR, text: 'Order created from heart-failure review · 3 tests' },
      { at: at(-1, '17:21'), actor: 'system', who: 'Order router', text: `Routed to Precision Labs (NABL) · home collection booked ${clock(today('07:30'))}` },
      { at: today('07:42'), actor: 'partner', who: 'Suman Rai, phlebotomist', text: 'Sample collected at home · 2 tubes · barcode LAB-50231-01/02' },
      { at: today('09:10'), actor: 'partner', who: 'Precision Labs', text: 'Sample received at the lab · cold chain 4.1 °C' },
      { at: today('09:11'), actor: 'ai', who: 'Tracking model', text: `Turnaround predicted ${clock(today('13:40'))} · on track` },
    ]),
    o({ id: 'LAB-50219', patientId: 'u3', tests: ['Renal function panel', 'Electrolytes', 'HbA1c'], refLab: 'Himal Reference Laboratory', orderedBy: 'Dr. Rohan Mehta', orderedAt: at(-2, '10:05'), collectAt: at(-1, '08:00'), dueAt: at(-1, '18:00'), status: 'results-ready', priority: 'routine', collection: 'clinic', ai: 'needs-review', aiNote: 'Critical value with a haemolysis comment from the lab. Repeat sample advised before acting.' }, [
      { at: at(-2, '10:05'), actor: 'clinician', who: 'Dr. Rohan Mehta', text: 'Order created · quarterly diabetes and CKD review' },
      { at: at(-1, '08:12'), actor: 'partner', who: 'Central Campus phlebotomy', text: 'Sample collected at clinic' },
      { at: at(-1, '16:48'), actor: 'partner', who: 'Himal Reference Laboratory', text: 'Report uploaded · PDF, 2 pages' },
      { at: at(-1, '16:49'), actor: 'ai', who: 'Extraction model', text: 'Matched to order · 5 of 5 analytes extracted · quality 81/100' },
      { at: at(-1, '16:49'), actor: 'ai', who: 'Extraction model', text: 'Critical value flagged · haemolysis comment detected · unit normalised (µmol/L → mg/dL)' },
      { at: at(-1, '16:50'), actor: 'system', who: 'Escalation', text: 'Critical-result alert sent to Dr. Rohan Mehta (push + SMS)' },
    ]),
    o({ id: 'LAB-50202', patientId: 'u9', tests: ['Thyroid profile', 'CBC', 'Ferritin'], refLab: 'Precision Labs', orderedBy: 'Dr. Arjun Thapa', orderedAt: at(-3, '11:00'), collectAt: at(-2, '08:30'), dueAt: at(-2, '17:00'), status: 'results-ready', priority: 'routine', collection: 'home', ai: 'needs-review', aiNote: 'One value above range. No discrepancies.' }, [
      { at: at(-3, '11:00'), actor: 'clinician', who: 'Dr. Arjun Thapa', text: 'Order created · thyroid and anaemia follow-up' },
      { at: at(-2, '08:34'), actor: 'partner', who: 'Precision Labs', text: 'Sample collected at home' },
      { at: at(-2, '15:20'), actor: 'partner', who: 'Precision Labs', text: 'Report uploaded · PDF, 1 page' },
      { at: at(-2, '15:20'), actor: 'ai', who: 'Extraction model', text: 'Matched to order · 4 of 4 analytes extracted · quality 98/100' },
    ]),
    o({ id: 'LAB-50164', patientId: 'u1', tests: ['HbA1c', 'Lipid profile', 'Vitamin B12'], refLab: 'Precision Labs', orderedBy: DR, orderedAt: at(-11, '10:15'), collectAt: at(-10, '07:30'), dueAt: at(-10, '17:00'), status: 'released', priority: 'routine', collection: 'home', ai: 'verified', aiNote: 'Released to patient with a plain-language explanation.' }, [
      { at: at(-11, '10:15'), actor: 'clinician', who: DR, text: 'Order created · quarterly diabetes and lipid review' },
      { at: at(-10, '07:46'), actor: 'partner', who: 'Precision Labs', text: 'Sample collected at home · Baluwatar' },
      { at: at(-10, '14:12'), actor: 'partner', who: LAB_USER.name, text: 'Report uploaded (PDF, 2 pages)' },
      { at: at(-10, '14:12'), actor: 'ai', who: 'Extraction model', text: 'Extracted 6 of 6 analytes · quality 97/100 · 1 flag' },
      { at: at(-10, '16:40'), actor: 'clinician', who: DR, text: 'Reviewed and released to patient' },
      { at: at(-10, '16:40'), actor: 'system', who: 'Notifications', text: 'Patient notified in app and by SMS' },
      { at: at(-10, '19:05'), actor: 'patient', who: 'Rajesh Kumar Shrestha', text: 'Patient viewed results' },
    ]),
    o({ id: 'LAB-50188', patientId: 'u2', tests: ['HbA1c', 'Fasting glucose', 'CBC'], refLab: 'Meridian Diagnostics', orderedBy: 'Dr. Kabir Joshi', orderedAt: at(-4, '09:00'), collectAt: at(-3, '07:30'), dueAt: at(-3, '16:00'), status: 'released', priority: 'routine', collection: 'home', ai: 'verified', aiNote: 'Released to patient. All values within range.' }, [
      { at: at(-4, '09:00'), actor: 'clinician', who: 'Dr. Kabir Joshi', text: 'Order created · antenatal 30-week bloods' },
      { at: at(-3, '07:41'), actor: 'partner', who: 'Meridian Diagnostics', text: 'Sample collected at home' },
      { at: at(-3, '13:05'), actor: 'partner', who: 'Meridian Diagnostics', text: 'Results entered (structured)' },
      { at: at(-3, '13:05'), actor: 'ai', who: 'Extraction model', text: 'Validated · 3 of 3 analytes · quality 99/100' },
      { at: at(-3, '14:30'), actor: 'clinician', who: 'Dr. Kabir Joshi', text: 'Reviewed and released to patient' },
      { at: at(-3, '18:02'), actor: 'patient', who: 'Aisha Banerjee', text: 'Patient viewed results' },
    ]),
    o({ id: 'LAB-50175', patientId: 'u12', tests: ['Arterial blood gas'], refLab: 'Meridian Diagnostics', orderedBy: 'Dr. Arjun Thapa', orderedAt: at(-5, '10:00'), collectAt: at(-5, '10:20'), dueAt: at(-5, '11:30'), status: 'released', priority: 'stat', collection: 'clinic', ai: 'verified', aiNote: 'Released to patient.' }, [
      { at: at(-5, '10:00'), actor: 'clinician', who: 'Dr. Arjun Thapa', text: 'STAT order created' },
      { at: at(-5, '10:22'), actor: 'partner', who: 'Meridian Diagnostics', text: 'Sample collected at clinic' },
      { at: at(-5, '10:58'), actor: 'partner', who: 'Meridian Diagnostics', text: 'Results entered (structured)' },
      { at: at(-5, '10:58'), actor: 'ai', who: 'Extraction model', text: 'Validated · quality 94/100' },
      { at: at(-5, '11:20'), actor: 'clinician', who: 'Dr. Arjun Thapa', text: 'Reviewed and released to patient' },
    ]),
    o({ id: 'LAB-50236', patientId: 'u10', tests: ['Lipid profile', 'Liver function tests'], refLab: 'Precision Labs', orderedBy: DR, orderedAt: today('09:40'), collectAt: at(1, '07:30'), dueAt: at(1, '16:00'), status: 'pending-collection', priority: 'routine', collection: 'home', ai: 'scheduled', aiNote: 'Home collection tomorrow 07:30–08:00. Fasting reminder sent tonight at 20:00.' }, [
      { at: today('09:40'), actor: 'clinician', who: DR, text: 'Order created · post-CABG statin review' },
      { at: today('09:41'), actor: 'system', who: 'Order router', text: 'Routed to Precision Labs · home collection booked tomorrow 07:30' },
    ]),
    o({ id: 'LAB-50228', patientId: 'u6', tests: ['INR', 'CBC'], refLab: 'Himal Reference Laboratory', orderedBy: 'Dr. Meera Iyer', orderedAt: at(-1, '12:00'), collectAt: today('08:00'), dueAt: today('11:00'), status: 'in-progress', priority: 'stat', collection: 'home', ai: 'overdue', aiNote: `STAT result 2 h past target. Lab chased automatically at ${clock(today('11:05'))}; concierge notified.` }, [
      { at: at(-1, '12:00'), actor: 'clinician', who: 'Dr. Meera Iyer', text: 'STAT order created' },
      { at: today('08:16'), actor: 'partner', who: 'Himal Reference Laboratory', text: 'Sample collected at home' },
      { at: today('09:30'), actor: 'ai', who: 'Tracking model', text: 'Courier delayed in traffic · turnaround at risk' },
      { at: today('11:05'), actor: 'ai', who: 'Tracking model', text: 'Target missed · lab chased automatically · concierge notified' },
    ]),
    o({ id: 'LAB-50233', patientId: 'u5', tests: ['Lipid profile', 'HbA1c', 'Urine microalbumin'], refLab: 'Precision Labs', orderedBy: 'Dr. Arjun Thapa', orderedAt: today('08:15'), collectAt: today('10:00'), dueAt: today('17:00'), status: 'in-progress', priority: 'routine', collection: 'clinic', ai: 'at-risk', aiNote: `Analyser queue at Precision Labs is 2.1× normal. Predicted ${clock(today('17:40'))}, 40 min late.` }, [
      { at: today('08:15'), actor: 'clinician', who: 'Dr. Arjun Thapa', text: 'Order created · executive health screen' },
      { at: today('10:06'), actor: 'partner', who: 'Lakeside Clinic phlebotomy', text: 'Sample collected at clinic' },
      { at: today('12:30'), actor: 'ai', who: 'Tracking model', text: `Lab queue 2.1× normal · predicted ${clock(today('17:40'))} · at risk` },
    ]),
    o({ id: 'LAB-50239', patientId: 'u7', tests: ['CBC', 'IgE total'], refLab: 'Meridian Diagnostics', orderedBy: 'Dr. Sita Karki', orderedAt: today('11:10'), collectAt: at(1, '09:00'), dueAt: at(1, '15:00'), status: 'pending-collection', priority: 'routine', collection: 'clinic', ai: 'scheduled', aiNote: 'Paediatric draw booked at Central Campus tomorrow 09:00.' }, [
      { at: today('11:10'), actor: 'clinician', who: 'Dr. Sita Karki', text: 'Order created · asthma review' },
    ]),
  ]
}

// ---------------------------------------------------------------------------
// Pharmacy
export type RxOrderStatus = 'received' | 'preparing' | 'ready' | 'dispatched' | 'delivered'
export const RX_STATUS_LABEL: Record<RxOrderStatus, string> = { received: 'Received', preparing: 'Preparing', ready: 'Ready', dispatched: 'Out for delivery', delivered: 'Delivered' }
export type LineMatch = 'match' | 'substitution' | 'short' | 'mismatch' | 'interaction' | 'pending'
export interface RxLine {
  drug: string; strength: string; qty: number
  dispensed?: { drug: string; strength: string; qty: number; batch: string; expiry: string }
  match: LineMatch; note?: string
}
export interface PharmacyOrder {
  id: string; rxId: string; patientId: string; pharmacy: string; prescribedBy: string
  createdAt: string; promisedBy: string; status: RxOrderStatus
  delivery: { mode: 'home' | 'pickup'; address: string; rider?: string; phone?: string; distanceKm?: number }
  lines: RxLine[]
  ai: AiTrack; matchScore?: number; aiNote: string; patientSummary: string
  review?: { by: string; at: string; decision: 'approved' | 'returned'; note: string }
  timeline: TimelineEvent[]
}

function seedRx(): PharmacyOrder[] {
  const o = (x: Omit<PharmacyOrder, 'timeline'>, events: Omit<TimelineEvent, 'hash'>[]): PharmacyOrder => ({ ...x, timeline: chain(events) })
  const SP = 'Sagarmatha Pharmacy'
  return [
    o({ id: 'PHO-7741', rxId: 'RX-581204', patientId: 'u1', pharmacy: SP, prescribedBy: DR, createdAt: minsAgo(250), promisedBy: today('18:30'), status: 'dispatched',
      delivery: { mode: 'home', address: 'Baluwatar, Kathmandu', rider: 'Ramesh Thapa', phone: '+977 98010 55120', distanceKm: 2.1 },
      lines: [
        { drug: 'Sacubitril/Valsartan', strength: '49/51 mg', qty: 60, dispensed: { drug: 'Sacubitril/Valsartan', strength: '49/51 mg', qty: 60, batch: 'SV24K19', expiry: '2027-08' }, match: 'match' },
        { drug: 'Bisoprolol', strength: '5 mg', qty: 30, dispensed: { drug: 'Bisoprolol', strength: '5 mg', qty: 30, batch: 'BS2471', expiry: '2027-03' }, match: 'match' },
        { drug: 'Dapagliflozin', strength: '10 mg', qty: 30, dispensed: { drug: 'Dapagliflozin', strength: '10 mg', qty: 30, batch: 'DP1180', expiry: '2027-11' }, match: 'match' },
        { drug: 'Metformin XR', strength: '1000 mg', qty: 30, dispensed: { drug: 'Metformin XR', strength: '1000 mg', qty: 30, batch: 'MX5502', expiry: '2027-06' }, match: 'match' },
        { drug: 'Atorvastatin', strength: '40 mg', qty: 30, dispensed: { drug: 'Atorvastatin (generic, DDA-listed)', strength: '40 mg', qty: 30, batch: 'AT9931', expiry: '2028-01' }, match: 'substitution', note: 'Generic equivalent, same strength. Allowed by the prescription.' },
      ],
      ai: 'on-track', matchScore: 98, aiNote: `All 5 items match the prescription; one generic substitution allowed. Rider 2.1 km away, ETA ${clock(new Date(Date.now() + 15 * 60000).toISOString())}.`,
      patientSummary: 'All five of your medicines are on the way. One is a different brand of the same medicine (atorvastatin) at the same strength. Your rider Ramesh is about 15 minutes away.' }, [
      { at: minsAgo(250), actor: 'clinician', who: DR, text: 'e-Prescription RX-581204 signed · sent to Sagarmatha Pharmacy' },
      { at: minsAgo(244), actor: 'partner', who: SP, text: 'Order accepted' },
      { at: minsAgo(205), actor: 'partner', who: PHARMACY_USER.name, text: 'Dispensed 5 items · batches and expiry recorded' },
      { at: minsAgo(205), actor: 'ai', who: 'Matching model', text: 'Prescribed vs dispensed: 5 of 5 matched · 1 generic substitution · interactions re-checked, none new' },
      { at: minsAgo(40), actor: 'partner', who: SP, text: 'Handed to rider Ramesh Thapa' },
      { at: minsAgo(5), actor: 'ai', who: 'Tracking model', text: `ETA ${clock(new Date(Date.now() + 15 * 60000).toISOString())} · on track` },
    ]),
    o({ id: 'PHO-7738', rxId: 'RX-580977', patientId: 'u6', pharmacy: 'CarePoint Pharmacy', prescribedBy: 'Dr. Meera Iyer', createdAt: minsAgo(95), promisedBy: today('19:00'), status: 'preparing',
      delivery: { mode: 'home', address: 'Adyar, Chennai', distanceKm: 6.4 },
      lines: [
        { drug: 'Apixaban', strength: '5 mg', qty: 60, dispensed: { drug: 'Apixaban', strength: '2.5 mg', qty: 60, batch: 'AP3310', expiry: '2027-05' }, match: 'mismatch', note: 'Strength differs from the prescription. 2.5 mg twice daily is below the indicated dose for AF at age 72 with normal creatinine and weight 61 kg.' },
        { drug: 'Atorvastatin', strength: '40 mg', qty: 30, dispensed: { drug: 'Atorvastatin', strength: '40 mg', qty: 30, batch: 'AT9931', expiry: '2028-01' }, match: 'match' },
      ],
      ai: 'mismatch', matchScore: 61, aiNote: 'Strength mismatch on an anticoagulant. Dispatch is held until the prescriber decides.',
      patientSummary: 'Your pharmacy is checking one of your medicines with your doctor before sending it. This is a routine safety check and should not delay your delivery by more than an hour.' }, [
      { at: minsAgo(95), actor: 'clinician', who: 'Dr. Meera Iyer', text: 'e-Prescription RX-580977 signed' },
      { at: minsAgo(90), actor: 'partner', who: 'CarePoint Pharmacy', text: 'Order accepted' },
      { at: minsAgo(22), actor: 'partner', who: 'CarePoint Pharmacy', text: 'Dispensed 2 items' },
      { at: minsAgo(22), actor: 'ai', who: 'Matching model', text: 'Strength mismatch: Apixaban 2.5 mg dispensed, 5 mg prescribed · dispatch held' },
      { at: minsAgo(21), actor: 'system', who: 'Escalation', text: 'Prescriber notified for decision' },
    ]),
    o({ id: 'PHO-7747', rxId: 'RX-581266', patientId: 'u10', pharmacy: 'CarePoint Pharmacy', prescribedBy: DR, createdAt: minsAgo(70), promisedBy: today('20:00'), status: 'preparing',
      delivery: { mode: 'home', address: 'Koramangala, Bengaluru', distanceKm: 4.0 },
      lines: [
        { drug: 'Clopidogrel', strength: '75 mg', qty: 30, dispensed: { drug: 'Clopidogrel', strength: '75 mg', qty: 30, batch: 'CL7710', expiry: '2027-09' }, match: 'match' },
        { drug: 'Aspirin', strength: '75 mg', qty: 30, dispensed: { drug: 'Aspirin', strength: '75 mg', qty: 30, batch: 'AS1022', expiry: '2027-12' }, match: 'match' },
        { drug: 'Atorvastatin', strength: '80 mg', qty: 30, dispensed: { drug: 'Atorvastatin', strength: '80 mg', qty: 30, batch: 'AT8801', expiry: '2027-10' }, match: 'match' },
        { drug: 'Pantoprazole', strength: '40 mg', qty: 30, dispensed: { drug: 'Omeprazole', strength: '20 mg', qty: 30, batch: 'OM5521', expiry: '2027-04' }, match: 'interaction', note: 'Pharmacy substituted omeprazole (pantoprazole out of stock). Omeprazole reduces clopidogrel activation through CYP2C19 — moderate interaction.' },
      ],
      ai: 'needs-review', matchScore: 79, aiNote: 'Out-of-stock substitution creates a clopidogrel interaction that the original prescription avoided.',
      patientSummary: 'Your pharmacy has swapped one stomach-protection medicine because it was out of stock. Your doctor is checking that the swap is safe with your blood thinner before it is sent.' }, [
      { at: minsAgo(70), actor: 'clinician', who: DR, text: 'e-Prescription RX-581266 signed' },
      { at: minsAgo(66), actor: 'partner', who: 'CarePoint Pharmacy', text: 'Order accepted' },
      { at: minsAgo(18), actor: 'partner', who: 'CarePoint Pharmacy', text: 'Dispensed 4 items · 1 substitution (out of stock)' },
      { at: minsAgo(18), actor: 'ai', who: 'Matching model', text: 'Interaction re-check: omeprazole + clopidogrel (moderate) · not present in original prescription' },
    ]),
    o({ id: 'PHO-7745', rxId: 'RX-581230', patientId: 'u3', pharmacy: SP, prescribedBy: 'Dr. Rohan Mehta', createdAt: minsAgo(35), promisedBy: today('20:30'), status: 'received',
      delivery: { mode: 'home', address: 'Jhamsikhel, Lalitpur', distanceKm: 3.2 },
      lines: [
        { drug: 'Insulin glargine', strength: '100 IU/mL pen', qty: 3, match: 'pending' },
        { drug: 'Metformin', strength: '500 mg', qty: 60, match: 'pending' },
        { drug: 'Empagliflozin', strength: '10 mg', qty: 30, match: 'pending' },
      ],
      ai: 'on-track', aiNote: `Awaiting dispensing. Predicted ready ${clock(today('17:20'))}, delivered by ${clock(today('19:10'))}.`,
      patientSummary: 'Your pharmacy has received your prescription and will start preparing it shortly.' }, [
      { at: minsAgo(35), actor: 'clinician', who: 'Dr. Rohan Mehta', text: 'e-Prescription RX-581230 signed · sent to Sagarmatha Pharmacy' },
      { at: minsAgo(34), actor: 'system', who: 'Order router', text: 'Delivered to pharmacy portal' },
    ]),
    o({ id: 'PHO-7736', rxId: 'RX-580931', patientId: 'u2', pharmacy: SP, prescribedBy: 'Dr. Kabir Joshi', createdAt: at(-1, '15:10'), promisedBy: at(-1, '20:00'), status: 'delivered',
      delivery: { mode: 'home', address: 'Salt Lake, Kolkata' },
      lines: [
        { drug: 'Metformin', strength: '500 mg', qty: 60, dispensed: { drug: 'Metformin', strength: '500 mg', qty: 60, batch: 'MF1190', expiry: '2027-07' }, match: 'match' },
        { drug: 'Folic acid', strength: '5 mg', qty: 60, dispensed: { drug: 'Folic acid', strength: '5 mg', qty: 30, batch: 'FA0821', expiry: '2027-02' }, match: 'short', note: '30 of 60 supplied; balance delivered tomorrow with no extra charge.' },
      ],
      ai: 'verified', matchScore: 92, aiNote: 'Partial supply acknowledged by prescriber. Balance scheduled for tomorrow.',
      patientSummary: 'Your medicines were delivered. You received 30 of your 60 folic acid tablets; the rest arrive tomorrow at no extra cost.',
      review: { by: 'Dr. Kabir Joshi', at: at(-1, '17:05'), decision: 'approved', note: 'Partial supply fine; 30 days covered.' } }, [
      { at: at(-1, '15:10'), actor: 'clinician', who: 'Dr. Kabir Joshi', text: 'e-Prescription RX-580931 signed' },
      { at: at(-1, '16:40'), actor: 'partner', who: PHARMACY_USER.name, text: 'Dispensed 2 items · folic acid short by 30' },
      { at: at(-1, '16:40'), actor: 'ai', who: 'Matching model', text: 'Quantity short on 1 item · prescriber notified' },
      { at: at(-1, '17:05'), actor: 'clinician', who: 'Dr. Kabir Joshi', text: 'Partial supply approved' },
      { at: at(-1, '19:22'), actor: 'partner', who: SP, text: 'Delivered · signed by patient' },
    ]),
    o({ id: 'PHO-7743', rxId: 'RX-581118', patientId: 'u5', pharmacy: 'Lakeside Pharmacy', prescribedBy: 'Dr. Arjun Thapa', createdAt: today('09:30'), promisedBy: today('13:00'), status: 'ready',
      delivery: { mode: 'pickup', address: 'Lakeside Clinic counter 2' },
      lines: [
        { drug: 'Amlodipine', strength: '5 mg', qty: 30, dispensed: { drug: 'Amlodipine', strength: '5 mg', qty: 30, batch: 'AM6620', expiry: '2027-12' }, match: 'match' },
        { drug: 'Telmisartan', strength: '40 mg', qty: 30, dispensed: { drug: 'Telmisartan', strength: '40 mg', qty: 30, batch: 'TM3305', expiry: '2027-09' }, match: 'match' },
      ],
      ai: 'verified', matchScore: 100, aiNote: `Ready for pickup since ${clock(today('12:40'))}. Pickup reminder sent by WhatsApp.`,
      patientSummary: 'Your medicines are ready to collect at Lakeside Clinic, counter 2.' }, [
      { at: today('09:30'), actor: 'clinician', who: 'Dr. Arjun Thapa', text: 'e-Prescription RX-581118 signed' },
      { at: today('12:38'), actor: 'partner', who: 'Lakeside Pharmacy', text: 'Dispensed 2 items' },
      { at: today('12:38'), actor: 'ai', who: 'Matching model', text: '2 of 2 matched · verified' },
      { at: today('12:40'), actor: 'system', who: 'Notifications', text: 'Pickup reminder sent (WhatsApp)' },
    ]),
    o({ id: 'PHO-7730', rxId: 'RX-580802', patientId: 'u12', pharmacy: SP, prescribedBy: 'Dr. Arjun Thapa', createdAt: at(-2, '11:00'), promisedBy: at(-2, '18:00'), status: 'delivered',
      delivery: { mode: 'home', address: 'Bharatpur, Chitwan' },
      lines: [
        { drug: 'Tiotropium inhaler', strength: '18 mcg', qty: 1, dispensed: { drug: 'Tiotropium inhaler', strength: '18 mcg', qty: 1, batch: 'TI2201', expiry: '2027-06' }, match: 'match' },
        { drug: 'Salbutamol inhaler', strength: '100 mcg/puff', qty: 1, dispensed: { drug: 'Salbutamol inhaler', strength: '100 mcg/puff', qty: 1, batch: 'SB8840', expiry: '2027-08' }, match: 'match' },
      ],
      ai: 'verified', matchScore: 100, aiNote: 'Delivered and confirmed by the family.',
      patientSummary: 'Both inhalers were delivered on time.' }, [
      { at: at(-2, '11:00'), actor: 'clinician', who: 'Dr. Arjun Thapa', text: 'e-Prescription RX-580802 signed' },
      { at: at(-2, '13:15'), actor: 'partner', who: PHARMACY_USER.name, text: 'Dispensed 2 items' },
      { at: at(-2, '13:15'), actor: 'ai', who: 'Matching model', text: '2 of 2 matched · verified' },
      { at: at(-2, '17:24'), actor: 'partner', who: SP, text: 'Delivered · received by Kamala Shrestha' },
    ]),
  ]
}

// ---------------------------------------------------------------------------
// Store
const store = createStore({ labs: seedLab(), rx: seedRx() })
export const useOrderTracking = () => store.use()

export function labStats(list: LabOrder[]) {
  return {
    total: list.length,
    pending: list.filter((o) => o.status === 'pending-collection').length,
    progress: list.filter((o) => o.status === 'in-progress').length,
    ready: list.filter((o) => o.status === 'results-ready').length,
    overdue: list.filter((o) => o.ai === 'overdue').length,
  }
}
export function rxStats(list: PharmacyOrder[]) {
  return {
    total: list.length,
    active: list.filter((o) => o.status !== 'delivered').length,
    review: list.filter((o) => (o.ai === 'mismatch' || o.ai === 'needs-review') && !o.review).length,
    transit: list.filter((o) => o.status === 'dispatched').length,
    delivered: list.filter((o) => o.status === 'delivered').length,
  }
}

// ---- Lab actions ----
export async function markCollected(id: string) {
  await lat()
  store.update((s) => {
    const o = s.labs.find((x) => x.id === id)!
    o.status = 'in-progress'; o.ai = 'on-track'; o.aiNote = 'Sample received. Predicted report within target.'
    append(o.timeline, { actor: 'partner', who: LAB_USER.name, text: 'Sample collected and received at the lab' })
  })
}

export const UPLOAD_STAGES = ['Uploading securely', 'Matching report to order', 'Extracting values', 'Checking ranges and previous results', 'Scoring report quality'] as const

/**
 * The partner uploads a report (file or typed values). The AI matches it to the
 * order, extracts values, compares them with ranges and prior results, scores
 * quality and posts the result to the clinician — never to the patient.
 */
export async function uploadLabReport(id: string, input: { method: 'file' | 'structured'; fileName?: string; values?: Record<string, string> }, onStage?: (i: number) => void) {
  for (let i = 0; i < UPLOAD_STAGES.length; i++) { onStage?.(i); await sleep(i === 2 ? 1300 : 700) }
  const base = EXTRACTS[id] ?? genericExtract(store.get().labs.find((x) => x.id === id)!)
  const results = base.results.map((r) => {
    const typed = input.values?.[r.analyte]
    if (typed === undefined || typed === r.value) return r
    return { ...r, value: typed, flag: flagFor(typed, r.ref), confidence: 1, source: 'Entered by lab' }
  })
  store.update((s) => {
    const o = s.labs.find((x) => x.id === id)!
    o.report = {
      ...base, results,
      uploadedAt: new Date().toISOString(), uploadedBy: `${LAB_USER.name} · ${LAB_USER.org}`,
      fileName: input.method === 'file' ? input.fileName ?? `${id}-report.pdf` : 'Structured entry', pages: input.method === 'file' ? 2 : 0, method: input.method,
    }
    o.status = 'results-ready'
    o.ai = base.flags.length || base.discrepancies.length ? 'needs-review' : 'verified'
    o.aiNote = base.flags.length ? `${base.flags.length} value${base.flags.length > 1 ? 's' : ''} flagged. Waiting for clinician review.` : 'All values in range. Waiting for clinician review.'
    append(o.timeline, { actor: 'partner', who: `${LAB_USER.name} · ${LAB_USER.org}`, text: input.method === 'file' ? `Report uploaded · ${o.report.fileName}` : 'Results entered (structured)' })
    append(o.timeline, { actor: 'ai', who: 'Extraction model', text: `Matched to order · ${results.length} of ${results.length} analytes extracted · quality ${base.quality}/100` })
    if (base.flags.length) append(o.timeline, { actor: 'ai', who: 'Extraction model', text: `Flagged: ${base.flags.join(' · ')}` })
    append(o.timeline, { actor: 'system', who: 'Notifications', text: `Ordering clinician notified · results hidden from patient until released` })
  })
  pushAudit({ cat: 'phi', action: 'Lab report uploaded by reference laboratory', resource: `${id} · ${input.method === 'file' ? 'PDF' : 'structured'}`, patientMrn: patientMrn(store.get().labs.find((x) => x.id === id)!.patientId) })
}

export async function releaseLabResults(id: string, note: string, edits: number) {
  await lat(600, 1000)
  store.update((s) => {
    const o = s.labs.find((x) => x.id === id)!
    o.status = 'released'; o.ai = 'verified'; o.aiNote = 'Released to patient with a plain-language explanation.'
    o.review = { by: DR, at: new Date().toISOString(), note, edits }
    o.hold = undefined
    append(o.timeline, { actor: 'clinician', who: DR, text: `Reviewed and released to patient${edits ? ` · ${edits} AI statement${edits > 1 ? 's' : ''} edited` : ''}${note ? ` · “${note}”` : ''}` })
    append(o.timeline, { actor: 'system', who: 'Notifications', text: 'Patient notified in app and by SMS' })
  })
  const o = store.get().labs.find((x) => x.id === id)!
  pushAudit({ cat: 'ai', action: 'AI lab summary reviewed and released to patient', resource: id, outcome: edits ? 'modified' : 'accepted', ai: true, model: 'lab-extract-v3', patientMrn: patientMrn(o.patientId) })
}
export async function holdLabResults(id: string, reason: string) {
  await lat(500, 900)
  store.update((s) => {
    const o = s.labs.find((x) => x.id === id)!
    o.status = 'on-hold'; o.ai = 'at-risk'; o.aiNote = reason
    o.hold = { by: DR, at: new Date().toISOString(), reason }
    append(o.timeline, { actor: 'clinician', who: DR, text: `Held · ${reason}` })
    append(o.timeline, { actor: 'system', who: 'Order router', text: 'Repeat request sent to the laboratory' })
  })
}
export function markPatientViewed(id: string, who: string) {
  const o = store.get().labs.find((x) => x.id === id)
  if (!o || o.timeline.some((e) => e.actor === 'patient')) return
  store.update((s) => { append(s.labs.find((x) => x.id === id)!.timeline, { actor: 'patient', who, text: 'Patient viewed results' }) })
}

function flagFor(v: string, ref: string): LabResult['flag'] {
  const n = Number(v)
  if (Number.isNaN(n)) return 'normal'
  const nums = ref.replace(/[^\d.]+/g, ' ').trim().split(/\s+/).map(Number)
  if (ref.trim().startsWith('<')) return n >= nums[0] ? 'high' : 'normal'
  if (ref.trim().startsWith('>')) return n <= nums[0] ? 'low' : 'normal'
  if (nums.length === 2) return n > nums[1] ? 'high' : n < nums[0] ? 'low' : 'normal'
  return 'normal'
}
function genericExtract(o: LabOrder) {
  return {
    results: o.tests.map((t, i) => ({ analyte: t, value: '—', unit: '', ref: '', flag: 'normal' as const, confidence: 0.9, source: `Page 1 · row ${i + 1}` })),
    quality: 90, confidence: 0.9, summary: 'Values extracted. No flags.', patientSummary: 'Your results are in the normal range.', flags: [], discrepancies: [],
  }
}
/** The analytes a lab user types for an order, with the AI's expected values as defaults. */
export function structuredFields(id: string) {
  return (EXTRACTS[id]?.results ?? []).map((r) => ({ analyte: r.analyte, unit: r.unit, ref: r.ref, value: r.value }))
}

// ---- Pharmacy actions ----
export async function setRxStatus(id: string, status: RxOrderStatus, extra?: { rider?: string; phone?: string }) {
  await lat()
  store.update((s) => {
    const o = s.rx.find((x) => x.id === id)!
    o.status = status
    if (extra?.rider) { o.delivery.rider = extra.rider; o.delivery.phone = extra.phone; o.delivery.distanceKm = o.delivery.distanceKm ?? 3 }
    const text = status === 'preparing' ? 'Preparation started'
      : status === 'ready' ? (o.delivery.mode === 'pickup' ? 'Ready for pickup' : 'Packed and ready for the rider')
      : status === 'dispatched' ? `Handed to rider ${o.delivery.rider ?? ''}`.trim()
      : status === 'delivered' ? 'Delivered · signed by patient' : 'Order accepted'
    append(o.timeline, { actor: 'partner', who: `${PHARMACY_USER.name} · ${o.pharmacy}`, text })
    if (status === 'dispatched') { o.ai = 'on-track'; o.aiNote = `Rider ${o.delivery.rider} on the way. ETA predicted from live traffic.`; o.patientSummary = `Your medicines are on the way with ${o.delivery.rider}.`; append(o.timeline, { actor: 'ai', who: 'Tracking model', text: 'Delivery ETA predicted · on track' }) }
    if (status === 'delivered') { o.ai = 'verified'; o.patientSummary = 'Your medicines have been delivered.' }
  })
}

/** Pharmacy enters what it actually dispensed; the AI compares it with the prescription. */
export async function submitDispense(id: string, lines: { drug: string; strength: string; qty: number; batch: string; expiry: string }[], onStage?: (i: number) => void) {
  const stages = ['Reading dispensed items', 'Matching to prescription', 'Re-checking interactions and allergies', 'Predicting delivery time']
  for (let i = 0; i < stages.length; i++) { onStage?.(i); await sleep(650) }
  store.update((s) => {
    const o = s.rx.find((x) => x.id === id)!
    o.lines = o.lines.map((l, i) => {
      const d = lines[i]
      const sameDrug = d.drug.toLowerCase().startsWith(l.drug.toLowerCase().split(' ')[0])
      const match: LineMatch = !sameDrug ? 'substitution' : d.strength !== l.strength ? 'mismatch' : d.qty < l.qty ? 'short' : 'match'
      const note = match === 'mismatch' ? `Strength differs: ${d.strength} dispensed, ${l.strength} prescribed.` : match === 'short' ? `${d.qty} of ${l.qty} supplied.` : match === 'substitution' ? `${d.drug} supplied instead of ${l.drug}.` : undefined
      return { ...l, dispensed: d, match, note }
    })
    const bad = o.lines.filter((l) => l.match !== 'match').length
    o.matchScore = Math.round(100 - bad * (100 / o.lines.length) * 0.6)
    o.status = 'ready'
    o.ai = o.lines.some((l) => l.match === 'mismatch') ? 'mismatch' : bad ? 'needs-review' : 'verified'
    o.aiNote = bad ? `${bad} item${bad > 1 ? 's differ' : ' differs'} from the prescription. Prescriber notified.` : `All ${o.lines.length} items match. Interactions re-checked, none new. Predicted delivery ${clock(new Date(Date.now() + 50 * 60e3).toISOString())}.`
    o.patientSummary = bad ? `Your pharmacy is confirming ${bad > 1 ? `${bad} items` : 'one item'} with your doctor before sending your order.` : 'Your medicines are packed and on their way to you shortly.'
    append(o.timeline, { actor: 'partner', who: `${PHARMACY_USER.name} · ${o.pharmacy}`, text: `Dispensed ${lines.length} items · batches and expiry recorded` })
    append(o.timeline, { actor: 'ai', who: 'Matching model', text: bad ? `Prescribed vs dispensed: ${o.lines.length - bad} of ${o.lines.length} matched · ${bad} to review` : `Prescribed vs dispensed: ${o.lines.length} of ${o.lines.length} matched · no new interactions` })
  })
}

export async function reviewDispense(id: string, decision: 'approved' | 'returned', note: string) {
  await lat(500, 900)
  store.update((s) => {
    const o = s.rx.find((x) => x.id === id)!
    o.review = { by: DR, at: new Date().toISOString(), decision, note }
    if (decision === 'approved') { o.ai = 'verified'; o.aiNote = 'Prescriber approved the dispensed items. Released for delivery.'; o.patientSummary = 'Your doctor has checked your medicines and they are being prepared for delivery.' }
    else { o.ai = 'at-risk'; o.status = 'preparing'; o.aiNote = `Returned to pharmacy: ${note}`; o.patientSummary = 'Your pharmacy is correcting one item on your order. We will tell you when it is on the way.' }
    append(o.timeline, { actor: 'clinician', who: DR, text: decision === 'approved' ? `Approved dispensed items${note ? ` · “${note}”` : ''}` : `Returned to pharmacy · ${note}` })
  })
  const o = store.get().rx.find((x) => x.id === id)!
  pushAudit({ cat: 'phi', action: decision === 'approved' ? 'Dispensing discrepancy approved' : 'Dispensing discrepancy returned to pharmacy', resource: `${id} · ${o.pharmacy}`, outcome: decision === 'approved' ? 'accepted' : 'rejected', patientMrn: patientMrn(o.patientId) })
}

/** Synchronous counts for the sidebar badges. */
export const labReviewCount = () => store.get().labs.filter((o) => o.status === 'results-ready').length
export const rxReviewCount = () => store.get().rx.filter((o) => (o.ai === 'mismatch' || o.ai === 'needs-review') && !o.review).length
