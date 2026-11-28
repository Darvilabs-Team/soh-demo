// Mock data & fake calls for the AI Scribe studio (ambient in-person scribe,
// templates, macros, dictation, reliability & governance) and Clinical coding
// (coding queue, billing export, code-set updates, favourites, analytics).
// In-memory and persistent for the session; every call resolves with latency.

import { api } from '../api'
import { PATIENTS, PROVIDERS, at, minsAgo } from '../data'
import { sleep } from '../utils'

const lat = (min = 300, max = 800) => sleep(min + Math.random() * (max - min))
const rid = (p: string) => `${p}${Math.random().toString(36).slice(2, 7)}`
const clone = <T,>(v: T): T => structuredClone(v)

export type Sec = 'S' | 'O' | 'A' | 'P'
export const SEC_LABEL: Record<Sec, string> = { S: 'Subjective', O: 'Objective', A: 'Assessment', P: 'Plan' }

// ===========================================================================
// Shared code model
// ===========================================================================
export type CodeKind = 'icd' | 'cpt'
export type CodeStatus = 'pending' | 'accepted' | 'modified' | 'rejected'
export interface CodeSuggestion {
  code: string
  label: string
  kind: CodeKind
  confidence?: number
  section: Sec
  evidence: string[]
  rationale?: string
  flag?: string
  status: CodeStatus
  source: 'ai' | 'manual' | 'favourite'
  was?: string
}
const sug = (kind: CodeKind, code: string, label: string, confidence: number, section: Sec, evidence: string[], extra: Partial<CodeSuggestion> = {}): CodeSuggestion =>
  ({ kind, code, label, confidence, section, evidence, status: 'pending', source: 'ai', ...extra })

// ---- CPT library (fees in Rs.) -------------------------------------------
export const CPT_LIBRARY: { code: string; label: string; fee: number }[] = [
  { code: '99202', label: 'Office visit, new patient, straightforward MDM', fee: 900 },
  { code: '99203', label: 'Office visit, new patient, low MDM', fee: 1100 },
  { code: '99204', label: 'Office visit, new patient, moderate MDM', fee: 1500 },
  { code: '99205', label: 'Office visit, new patient, high MDM', fee: 2000 },
  { code: '99212', label: 'Office visit, established, straightforward MDM', fee: 700 },
  { code: '99213', label: 'Office visit, established, low MDM', fee: 1000 },
  { code: '99214', label: 'Office visit, established, moderate MDM', fee: 1400 },
  { code: '99215', label: 'Office visit, established, high MDM', fee: 1900 },
  { code: '99454', label: 'Remote monitoring device supply, 16+ days / 30 days', fee: 1200 },
  { code: '99457', label: 'Remote physiologic monitoring treatment, first 20 min', fee: 1300 },
  { code: '99458', label: 'Remote physiologic monitoring, each additional 20 min', fee: 900 },
  { code: '93000', label: 'Electrocardiogram, 12-lead, with interpretation & report', fee: 600 },
  { code: '93015', label: 'Cardiovascular stress test with supervision & report', fee: 4500 },
  { code: '93306', label: 'Echocardiography, transthoracic, complete with Doppler', fee: 5500 },
  { code: '94010', label: 'Spirometry, including graphic record', fee: 1200 },
  { code: '94640', label: 'Pressurised / nebulised inhalation treatment', fee: 350 },
  { code: '94760', label: 'Pulse oximetry, single determination', fee: 150 },
  { code: '90471', label: 'Immunisation administration, first injection', fee: 300 },
  { code: '90686', label: 'Influenza vaccine, quadrivalent, preservative-free, IM', fee: 1600 },
  { code: '76805', label: 'Ultrasound, pregnant uterus, after first trimester', fee: 3500 },
  { code: '82947', label: 'Glucose, quantitative, blood', fee: 150 },
  { code: '83036', label: 'Haemoglobin A1c', fee: 900 },
  { code: '84443', label: 'Thyroid stimulating hormone (TSH)', fee: 700 },
  { code: '80061', label: 'Lipid panel', fee: 1100 },
  { code: '73721', label: 'MRI any joint of lower extremity, without contrast', fee: 9500 },
  { code: '20610', label: 'Arthrocentesis / injection, major joint', fee: 2500 },
  { code: '11102', label: 'Tangential biopsy of skin, single lesion', fee: 2200 },
  { code: '95810', label: 'Polysomnography, attended, 4+ parameters', fee: 12000 },
  { code: '96127', label: 'Brief emotional / behavioural assessment', fee: 400 },
  { code: '99406', label: 'Smoking cessation counselling, 3–10 min', fee: 400 },
  { code: '97110', label: 'Therapeutic exercise, each 15 min', fee: 800 },
]
export const cptFee = (code: string) => CPT_LIBRARY.find((c) => c.code === code.split('-')[0])?.fee ?? 0

export async function cptSearch(q: string) {
  await lat(120, 260)
  const s = q.toLowerCase().trim()
  return CPT_LIBRARY.filter((c) => (c.code + ' ' + c.label).toLowerCase().includes(s)).slice(0, 8).map(({ code, label }) => ({ code, label }))
}

// Extra ICD-10 entries layered on top of api.icdSearch for a richer demo search
const ICD_EXTRA: [string, string][] = [
  ['R07.89', 'Other chest pain'], ['R07.9', 'Chest pain, unspecified'], ['I20.9', 'Angina pectoris, unspecified'],
  ['G47.33', 'Obstructive sleep apnea (adult) (pediatric)'], ['E66.9', 'Obesity, unspecified'], ['Z68.31', 'Body mass index 31.0–31.9, adult'],
  ['Z82.49', 'Family history of ischemic heart disease'], ['Z87.891', 'Personal history of nicotine dependence'], ['I50.22', 'Chronic systolic (congestive) heart failure'],
  ['I50.23', 'Acute on chronic systolic (congestive) heart failure'], ['I11.0', 'Hypertensive heart disease with heart failure'], ['E11.65', 'Type 2 diabetes mellitus with hyperglycemia'],
  ['E11.22', 'Type 2 diabetes mellitus with diabetic chronic kidney disease'], ['O24.410', 'Gestational diabetes mellitus in pregnancy, diet controlled'], ['Z3A.28', '28 weeks gestation of pregnancy'],
  ['J45.30', 'Mild persistent asthma, uncomplicated'], ['Z23', 'Encounter for immunization'], ['I63.9', 'Cerebral infarction, unspecified'],
  ['I69.354', 'Hemiplegia following cerebral infarction affecting left non-dominant side'], ['D50.9', 'Iron deficiency anemia, unspecified'], ['Z79.01', 'Long term (current) use of anticoagulants'],
  ['J96.01', 'Acute respiratory failure with hypoxia'], ['Z88.6', 'Allergy status to analgesic agent'], ['R60.0', 'Localized edema'],
]
export async function icdSearch(q: string) {
  const base = await api.icdSearch(q)
  const s = q.toLowerCase().trim()
  const extra = ICD_EXTRA.filter(([c, l]) => (c + ' ' + l).toLowerCase().includes(s)).map(([code, label]) => ({ code, label }))
  const seen = new Set<string>()
  return [...base, ...extra].filter((r) => (seen.has(r.code) ? false : (seen.add(r.code), true))).slice(0, 8)
}

// ===========================================================================
// AI Scribe — ambient in-person encounter (Bikash Gurung)
// ===========================================================================
export type Speaker = 'clinician' | 'patient' | 'nurse'
export interface AmbientLine { who: Speaker; name: string; t: string; text: string }
export const AMBIENT_TRANSCRIPT: AmbientLine[] = [
  { who: 'clinician', name: 'Dr. Sharma', t: '00:03', text: 'Namaste Bikash ji, please have a seat. Grace has already taken your vitals. Tell me what has been happening.' },
  { who: 'patient', name: 'Bikash', t: '00:11', text: 'For about three weeks, when I walk uphill to the office or climb stairs, I get a tightness here in the middle of my chest.' },
  { who: 'clinician', name: 'Dr. Sharma', t: '00:22', text: 'How long does it last, and what makes it go away?' },
  { who: 'patient', name: 'Bikash', t: '00:27', text: 'Maybe five minutes. If I stop and rest it settles. It never comes when I am sitting.' },
  { who: 'clinician', name: 'Dr. Sharma', t: '00:35', text: 'Does it spread anywhere — arm, jaw, back? Any sweating or breathlessness with it?' },
  { who: 'patient', name: 'Bikash', t: '00:41', text: 'Sometimes to the left shoulder. A little breathless, but no sweating.' },
  { who: 'nurse', name: 'Grace (RN)', t: '00:48', text: 'Doctor, BP is 152 over 94 on the right arm, pulse 82 regular, SpO₂ 97 percent. BMI is 31.' },
  { who: 'clinician', name: 'Dr. Sharma', t: '00:57', text: 'Thank you. Bikash ji, are you using the CPAP machine every night for the sleep apnea?' },
  { who: 'patient', name: 'Bikash', t: '01:03', text: 'Honestly, only three or four nights a week. The mask is uncomfortable.' },
  { who: 'clinician', name: 'Dr. Sharma', t: '01:10', text: 'And you are taking the amlodipine 5 milligram every morning? Any smoking?' },
  { who: 'patient', name: 'Bikash', t: '01:15', text: 'Yes, amlodipine daily. I stopped smoking two years ago. My father had a heart attack at 52.' },
  { who: 'clinician', name: 'Dr. Sharma', t: '01:24', text: 'Heart sounds are normal, no murmur, chest is clear, no leg swelling. Your ECG today shows sinus rhythm without acute changes.' },
  { who: 'clinician', name: 'Dr. Sharma', t: '01:36', text: 'This could be angina — reduced blood flow to the heart on exertion. I would like a treadmill stress test and an echo this week, plus fasting lipids and HbA1c.' },
  { who: 'clinician', name: 'Dr. Sharma', t: '01:49', text: 'Because you are allergic to aspirin, I will start clopidogrel 75 daily, atorvastatin 40 at night, increase amlodipine to 10, and give you a GTN spray for under the tongue.' },
  { who: 'patient', name: 'Bikash', t: '02:03', text: 'Okay doctor. What should I do if it happens again?' },
  { who: 'clinician', name: 'Dr. Sharma', t: '02:07', text: 'Stop and use the spray. If the pain lasts more than 15 minutes or comes at rest, call 102 or go straight to emergency. And let us get your CPAP mask refitted at the sleep lab.' },
]
export const AMBIENT_ENTITIES: { after: number; text: string; kind: 'Symptom' | 'Negative' | 'Vital' | 'History' | 'Medication' | 'Order' | 'Safety-net' }[] = [
  { after: 2, text: 'Exertional chest tightness · 3 wks', kind: 'Symptom' },
  { after: 4, text: 'Relieved by rest · ~5 min', kind: 'Symptom' },
  { after: 6, text: 'Radiates to L shoulder', kind: 'Symptom' },
  { after: 6, text: 'No diaphoresis', kind: 'Negative' },
  { after: 7, text: 'BP 152/94', kind: 'Vital' },
  { after: 7, text: 'BMI 31', kind: 'Vital' },
  { after: 9, text: 'CPAP 3–4 nights/wk', kind: 'History' },
  { after: 11, text: 'Ex-smoker', kind: 'History' },
  { after: 11, text: 'FHx MI at 52', kind: 'History' },
  { after: 12, text: 'ECG: sinus, no acute change', kind: 'Vital' },
  { after: 13, text: 'Stress test · echo · lipids · HbA1c', kind: 'Order' },
  { after: 14, text: 'Clopidogrel 75 mg (aspirin allergy)', kind: 'Medication' },
  { after: 14, text: 'Amlodipine 5 → 10 mg', kind: 'Medication' },
  { after: 16, text: 'ED if pain > 15 min / at rest', kind: 'Safety-net' },
]

export const AMBIENT_SOAP: Record<Sec, string> = {
  S: '45M with hypertension and obstructive sleep apnea presents with 3 weeks of exertional central chest tightness lasting ~5 minutes, relieved by rest, occasionally radiating to the left shoulder with mild dyspnea. No diaphoresis, no pain at rest. CPAP adherence 3–4 nights/week due to mask discomfort. Ex-smoker (quit 2 years). Family history: father MI at 52. Current medication: amlodipine 5 mg OD. Allergy: aspirin.',
  O: 'BP 152/94 (right arm), HR 82 regular, SpO₂ 97% on room air, BMI 31. Heart sounds normal, no murmur; chest clear; no peripheral edema. 12-lead ECG: sinus rhythm, no acute ST-T changes.',
  A: '1. Exertional chest pain — suspected stable angina; intermediate pre-test probability of CAD.\n2. Essential hypertension, uncontrolled on monotherapy.\n3. Obstructive sleep apnea with suboptimal CPAP adherence.\n4. Obesity, BMI 31.',
  P: '1. Treadmill exercise stress test and transthoracic echocardiogram this week.\n2. Fasting lipid profile and HbA1c.\n3. Start clopidogrel 75 mg OD (aspirin allergy) and atorvastatin 40 mg nocte; increase amlodipine to 10 mg OD; GTN 400 mcg SL spray PRN.\n4. Sleep lab referral for CPAP mask refit.\n5. Safety-net: call 102 / attend ED if pain > 15 minutes or at rest. Review in 1 week with results.',
}
const AMBIENT_CODES = (): CodeSuggestion[] => [
  sug('icd', 'R07.89', 'Other chest pain', 0.88, 'A', ['Exertional chest pain', 'exertional central chest tightness'], { rationale: 'Outpatient guideline IV.H — "suspected" diagnoses are coded to the presenting symptom until confirmed.' }),
  sug('icd', 'I10', 'Essential (primary) hypertension', 0.95, 'A', ['Essential hypertension, uncontrolled', 'BP 152/94']),
  sug('icd', 'G47.33', 'Obstructive sleep apnea (adult) (pediatric)', 0.93, 'A', ['Obstructive sleep apnea with suboptimal CPAP adherence']),
  sug('icd', 'E66.9', 'Obesity, unspecified', 0.74, 'A', ['Obesity, BMI 31']),
  sug('icd', 'Z68.31', 'Body mass index 31.0–31.9, adult', 0.81, 'O', ['BMI 31']),
  sug('icd', 'Z82.49', 'Family history of ischemic heart disease', 0.86, 'S', ['father MI at 52']),
  sug('icd', 'Z87.891', 'Personal history of nicotine dependence', 0.79, 'S', ['Ex-smoker (quit 2 years)']),
  sug('icd', 'I20.9', 'Angina pectoris, unspecified', 0.41, 'A', ['suspected stable angina'], { flag: 'Uncertain diagnosis — not codable in outpatient setting until confirmed' }),
  sug('cpt', '99204', 'Office visit, new patient, moderate MDM', 0.86, 'P', ['Start clopidogrel 75 mg OD', 'Treadmill exercise stress test'], { rationale: 'New patient · prescription drug management + tests ordered → moderate MDM.' }),
  sug('cpt', '93000', 'Electrocardiogram, 12-lead, with interpretation & report', 0.92, 'O', ['12-lead ECG: sinus rhythm']),
  sug('cpt', '93015', 'Cardiovascular stress test with supervision & report', 0.52, 'P', ['Treadmill exercise stress test'], { flag: 'Ordered, not performed today — bill on date of service' }),
]

export const scribeApi = {
  async generateAmbientNote(_patientId: string, _lines: number) {
    await lat(2400, 3000)
    return { soap: clone(AMBIENT_SOAP), codes: AMBIENT_CODES(), model: 'Scribe v3.2 · ambient', template: 'New chest pain' }
  },
  async manualNote(templateId: string) {
    await lat(300, 500)
    const t = db.templates.find((x) => x.id === templateId) ?? db.templates[0]
    return { template: t.name, sections: t.sections.map((s) => s.title) }
  },
  async signNote(patientId: string, accepted: string[], edits: number) {
    await lat(900, 1300)
    const p = PATIENTS.find((x) => x.id === patientId)
    return { ok: true, signedAt: new Date().toISOString(), noteId: 'NOTE-' + Math.floor(Math.random() * 900000 + 100000), patient: p?.name ?? '', codes: accepted.length, edits }
  },
  async templates() { await lat(); return clone(db.templates) },
  async saveTemplate(t: NoteTemplate) {
    await lat(500, 900)
    const i = db.templates.findIndex((x) => x.id === t.id)
    const next = { ...t, updated: new Date().toISOString() }
    if (i >= 0) db.templates[i] = next
    else db.templates.unshift({ ...next, id: rid('tpl') })
    return clone(db.templates)
  },
  async duplicateTemplate(id: string) {
    await lat(400, 700)
    const t = db.templates.find((x) => x.id === id)!
    db.templates.unshift({ ...clone(t), id: rid('tpl'), name: `${t.name} (copy)`, scope: 'personal', owner: 'Dr. Ananya Sharma', uses: 0, isDefault: false, archived: false, updated: new Date().toISOString() })
    return clone(db.templates)
  },
  async archiveTemplate(id: string, archived: boolean) {
    await lat(300, 600)
    const t = db.templates.find((x) => x.id === id)!
    t.archived = archived
    if (archived) t.isDefault = false
    return clone(db.templates)
  },
  async setDefaultTemplate(id: string) {
    await lat(300, 600)
    const t = db.templates.find((x) => x.id === id)!
    db.templates.forEach((x) => { if (x.specialty === t.specialty) x.isDefault = x.id === id })
    return clone(db.templates)
  },
  async macros() { await lat(); return clone(db.macros) },
  async saveMacro(m: Macro) {
    await lat(400, 700)
    const i = db.macros.findIndex((x) => x.id === m.id)
    if (i >= 0) db.macros[i] = { ...m, updated: new Date().toISOString() }
    else db.macros.unshift({ ...m, id: rid('mac'), uses: 0, updated: new Date().toISOString() })
    return clone(db.macros)
  },
  async deleteMacro(id: string) {
    await lat(300, 500)
    db.macros = db.macros.filter((m) => m.id !== id)
    return clone(db.macros)
  },
  async voiceCommands() { await lat(); return clone(db.voice) },
  async setVoiceCommand(id: string, enabled: boolean) {
    await lat(150, 300)
    const v = db.voice.find((x) => x.id === id)!
    v.enabled = enabled
    return clone(db.voice)
  },
  async saveDictation(s: DictationSettings) {
    await lat(400, 700)
    db.dictation = { ...s }
    return clone(db.dictation)
  },
  async dictationSettings() { await lat(200, 400); return clone(db.dictation) },
  async services(outage: boolean) {
    await lat(400, 800)
    return AI_SERVICES.map((s) => {
      if (!outage) return { ...s }
      const hit = OUTAGE[s.id]
      return hit ? { ...s, ...hit } : { ...s }
    })
  },
  async governance() { await lat(); return clone(db.governance) },
  async saveGovernance(g: Governance) {
    await lat(500, 900)
    db.governance = { ...g }
    return clone(db.governance)
  },
}

// ---- templates -------------------------------------------------------------
export interface TemplateSection { id: string; title: string; instruction: string; required?: boolean }
export interface NoteTemplate {
  id: string; name: string; specialty: string; scope: 'org' | 'personal'; owner: string; description: string
  sections: TemplateSection[]; uses: number; updated: string; isDefault?: boolean; archived?: boolean
}
export const SPECIALTIES = ['Cardiology', 'Endocrinology', 'Pediatrics', 'OBGYN', 'Orthopedics', 'Dermatology', 'Psychiatry', 'General medicine'] as const

let sid = 0
const S = (title: string, instruction: string, required = false): TemplateSection => ({ id: `s${++sid}`, title, instruction, required })
const soap = (extra: Partial<Record<Sec, string>> = {}): TemplateSection[] => [
  S('Subjective', extra.S ?? 'Summarise presenting complaint, history of present illness, relevant negatives and patient-reported adherence in clinical shorthand.', true),
  S('Objective', extra.O ?? 'List vitals first, then examination findings by system, then point-of-care results. Never infer findings not stated.', true),
  S('Assessment', extra.A ?? 'Numbered problem list with status (new, stable, worsening). Use symptom language for unconfirmed diagnoses.', true),
  S('Plan', extra.P ?? 'Numbered plan aligned to each problem: investigations, medications with dose/frequency, referrals, follow-up and safety-net advice.', true),
]
const T = (id: string, name: string, specialty: string, description: string, sections: TemplateSection[], uses: number, opts: Partial<NoteTemplate> = {}): NoteTemplate =>
  ({ id, name, specialty, description, sections, uses, scope: 'org', owner: 'Clinical Documentation Committee', updated: at(-(uses % 40) - 3), ...opts })

const TEMPLATES: NoteTemplate[] = [
  T('t-hf', 'Heart failure follow-up', 'Cardiology', 'NYHA class, volume status, GDMT titration and RPM review.', [
    ...soap({ O: 'Weight trend from RPM (7 and 30 day), BP, HR, SpO₂, JVP, crackles, edema grade. Include latest NT-proBNP and renal function if available.' }),
    S('GDMT checklist', 'Tabulate ARNI/ACEi, beta-blocker, MRA, SGLT2i — current dose vs target and reason if not at target.'),
  ], 612, { isDefault: true }),
  T('t-cp', 'New chest pain', 'Cardiology', 'Character, risk factors, ECG and pre-test probability.', [
    ...soap({ S: 'Capture onset, character, duration, radiation, triggers and relieving factors. Document cardiac risk factors and family history explicitly.', A: 'State pre-test probability of CAD. Use "suspected" language until confirmed.' }),
    S('Risk factors', 'Hypertension, diabetes, smoking, lipids, family history of premature CAD, OSA.'),
  ], 388),
  T('t-af', 'Atrial fibrillation review', 'Cardiology', 'CHA₂DS₂-VASc, HAS-BLED, rate vs rhythm.', [...soap(), S('Stroke & bleeding risk', 'Compute CHA₂DS₂-VASc and HAS-BLED from chart data; show components.')], 201),
  T('t-dc', 'Discharge summary', 'Cardiology', 'Admission course, procedures, discharge medications.', [
    S('Admission details', 'Dates, admitting diagnosis, admitting consultant.', true), S('Hospital course', 'Chronological narrative of key events and procedures.', true),
    S('Discharge medications', 'Reconciled list with changes vs admission highlighted.', true), S('Follow-up', 'Appointments, pending results and who is responsible.', true),
  ], 174),
  T('t-ref', 'Referral letter', 'Cardiology', 'Structured specialist referral with question and urgency.', [
    S('Reason for referral', 'One-sentence clinical question.', true), S('Background', 'Relevant history, medications, allergies.'), S('Investigations', 'Key results with dates.'), S('Urgency & logistics', 'Urgency, preferred facility, interpreter needs.'),
  ], 96, { scope: 'personal', owner: 'Dr. Ananya Sharma' }),
  T('t-dm', 'Diabetes quarterly review', 'Endocrinology', 'HbA1c trend, hypoglycaemia, complications screen.', [...soap(), S('Complication screen', 'Retinopathy, nephropathy (uACR/eGFR), neuropathy and foot exam status.')], 455, { isDefault: true }),
  T('t-thy', 'Thyroid follow-up', 'Endocrinology', 'TSH trend and dose adjustment.', soap(), 162),
  T('t-gdm', 'Gestational diabetes', 'Endocrinology', 'Glucose log review with obstetric context.', soap(), 88),
  T('t-wcc', 'Well-child visit', 'Pediatrics', 'Growth centiles, milestones and immunisations.', [...soap(), S('Growth & development', 'Weight, height, head circumference centiles; milestones by domain.'), S('Immunisations', 'Due/overdue per national schedule.')], 530, { isDefault: true }),
  T('t-asth', 'Paediatric asthma review', 'Pediatrics', 'Control, inhaler technique and action plan.', soap(), 214),
  T('t-sick', 'Sick note / fitness certificate', 'Pediatrics', 'School absence certificate with dates.', [S('Certificate', 'Patient name, dates unfit, reason in plain language without sensitive detail.', true)], 141),
  T('t-anc', 'Antenatal visit', 'OBGYN', 'Gestation, fetal wellbeing, maternal risk.', [...soap(), S('Fetal wellbeing', 'Fundal height, FHR, movements, latest scan.')], 402, { isDefault: true }),
  T('t-pp', 'Postpartum review', 'OBGYN', 'Recovery, feeding, mood screen.', soap(), 117),
  T('t-ok', 'Knee pain follow-up', 'Orthopedics', 'Imaging review, function scores, injection log.', [...soap(), S('Function scores', 'KOOS / Oxford knee score if recorded.')], 233, { isDefault: true }),
  T('t-po', 'Post-operative review', 'Orthopedics', 'Wound, ROM, VTE prophylaxis.', soap(), 145),
  T('t-derm', 'Eczema / dermatitis', 'Dermatology', 'Distribution, severity (EASI), triggers.', [...soap(), S('Images', 'Reference attached clinical photos with body site.')], 190, { isDefault: true }),
  T('t-acne', 'Acne follow-up', 'Dermatology', 'Severity grade and treatment response.', soap(), 98),
  T('t-psy', 'Psychiatric assessment', 'Psychiatry', 'MSE, risk assessment and formulation.', [
    S('History', 'Presenting complaint, psychiatric and substance history.', true), S('Mental state examination', 'Appearance, behaviour, speech, mood, affect, thought, perception, cognition, insight.', true),
    S('Risk assessment', 'Self-harm, suicide, harm to others, safeguarding. Never omit.', true), S('Formulation & plan', 'Biopsychosocial formulation and plan.', true),
  ], 156, { isDefault: true }),
  T('t-phq', 'Depression follow-up (PHQ-9)', 'Psychiatry', 'Score trend and medication review.', soap(), 72),
  T('t-gm', 'General consultation', 'General medicine', 'Default SOAP note for primary care.', soap(), 1240, { isDefault: true }),
  T('t-htn', 'Hypertension review', 'General medicine', 'Home BP log, target and adherence.', soap(), 489),
  T('t-copd', 'COPD exacerbation', 'General medicine', 'Severity, triggers, escalation criteria.', soap(), 167),
  T('t-sick2', 'Sick note', 'General medicine', 'Fitness-for-work certificate.', [S('Certificate', 'Name, dates, functional limitation in plain language.', true)], 301),
  T('t-ref2', 'Referral letter', 'General medicine', 'Standard specialist referral.', [S('Reason for referral', 'Clinical question.', true), S('Background', 'History & medications.'), S('Investigations', 'Key results.')], 264),
  T('t-old', 'Legacy cardiology note (2023)', 'Cardiology', 'Superseded by "Heart failure follow-up".', soap(), 12, { archived: true }),
]

// ---- macros ---------------------------------------------------------------
export interface Macro { id: string; trigger: string; name: string; expansion: string; scope: 'org' | 'personal'; uses: number; updated: string }
const MACROS: Macro[] = [
  { id: 'm1', trigger: '.hf', name: 'Heart failure counselling', expansion: 'Counselled {patient} on heart failure self-care: daily morning weight, sodium < 2 g/day, fluid 1.5 L/day, and to report weight gain > 1 kg in 2 days or worsening breathlessness.', scope: 'org', uses: 1284, updated: at(-12) },
  { id: 'm2', trigger: '.ros', name: 'Review of systems — negative', expansion: 'ROS: denies fever, weight loss, palpitations, syncope, orthopnea, PND, cough, haemoptysis, abdominal pain, change in bowel habit, urinary symptoms or focal neurology.', scope: 'org', uses: 2410, updated: at(-30) },
  { id: 'm3', trigger: '.safety', name: 'Chest pain safety-net', expansion: 'Safety-net advice given: if chest pain lasts > 15 minutes, occurs at rest, or is associated with sweating or breathlessness, call 102 or attend the nearest emergency department immediately. {patient} verbalised understanding.', scope: 'org', uses: 932, updated: at(-8) },
  { id: 'm4', trigger: '.fu', name: 'Follow-up', expansion: 'Follow-up in {followup} with results, or sooner if symptoms worsen. Booking link sent via the patient app.', scope: 'personal', uses: 1876, updated: at(-3) },
  { id: 'm5', trigger: '.lab', name: 'Cardiac lab panel', expansion: 'Labs ordered: fasting lipid profile, HbA1c, renal function with electrolytes, TSH, CBC. Home collection offered.', scope: 'personal', uses: 644, updated: at(-15) },
  { id: 'm6', trigger: '.vitals', name: 'Insert vitals', expansion: 'BP {bp}, HR {hr} bpm, SpO₂ {spo2} on room air, BMI {bmi}.', scope: 'org', uses: 3102, updated: at(-40) },
  { id: 'm7', trigger: '.normexam', name: 'Normal CVS / resp exam', expansion: 'Heart sounds S1 S2 normal, no murmurs, rubs or gallops. JVP not raised. Chest clear bilaterally. No peripheral edema.', scope: 'org', uses: 2215, updated: at(-21) },
  { id: 'm8', trigger: '.osa', name: 'CPAP adherence counselling', expansion: 'Discussed CPAP adherence target of ≥ 4 h/night on ≥ 70% of nights; mask refit arranged with sleep lab.', scope: 'personal', uses: 118, updated: at(-6) },
  { id: 'm9', trigger: '.consent', name: 'Ambient scribe consent', expansion: '{patient} consented verbally to ambient audio recording for clinical documentation. Audio is deleted after transcription per policy.', scope: 'org', uses: 4120, updated: at(-2) },
  { id: 'm10', trigger: '.sick', name: 'Sick note', expansion: 'This is to certify that {patient} was seen on {date} and is advised rest from work until {followup}.', scope: 'org', uses: 506, updated: at(-50) },
]
export const MACRO_CONTEXT: Record<string, string> = {
  patient: 'Bikash Gurung', age: '45', sex: 'M', bp: '152/94', hr: '82', spo2: '97%', bmi: '31', followup: '1 week', provider: 'Dr. Ananya Sharma',
  date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
}
export const expandMacro = (s: string) => s.replace(/\{(\w+)\}/g, (m, k: string) => MACRO_CONTEXT[k] ?? m)

// ---- voice commands & dictation ------------------------------------------
export interface VoiceCommand { id: string; phrase: string; action: string; example: string; category: 'Navigate' | 'Insert' | 'Orders' | 'Sign-off'; enabled: boolean }
const VOICE: VoiceCommand[] = [
  { id: 'v1', phrase: 'Insert vitals', action: 'Pastes the latest recorded vitals at the cursor', example: '"Insert vitals"', category: 'Insert', enabled: true },
  { id: 'v2', phrase: 'Next section', action: 'Moves the cursor to the next note section', example: '"Next section"', category: 'Navigate', enabled: true },
  { id: 'v3', phrase: 'Go to plan', action: 'Jumps to any named section', example: '"Go to assessment"', category: 'Navigate', enabled: true },
  { id: 'v4', phrase: 'Add diagnosis …', action: 'Searches ICD-10 and adds the code as a pending suggestion', example: '"Add diagnosis essential hypertension"', category: 'Orders', enabled: true },
  { id: 'v5', phrase: 'Order lab …', action: 'Drafts a lab request for review — never auto-sent', example: '"Order lab lipid profile"', category: 'Orders', enabled: true },
  { id: 'v6', phrase: 'Expand macro …', action: 'Expands a text macro by its name', example: '"Expand macro safety"', category: 'Insert', enabled: true },
  { id: 'v7', phrase: 'Scratch that', action: 'Removes the last dictated phrase', example: '"Scratch that"', category: 'Navigate', enabled: true },
  { id: 'v8', phrase: 'Sign note', action: 'Opens the sign dialog — signature still requires a click', example: '"Sign note"', category: 'Sign-off', enabled: false },
]
export interface DictationSettings { language: 'en' | 'ne' | 'hi'; punctuation: 'auto' | 'spoken'; vocabulary: string; translateToEnglish: boolean; profanityFilter: boolean }
export const DICTATION_SAMPLES: Record<DictationSettings['language'], { text: string; english?: string }> = {
  en: { text: 'Patient reports exertional chest tightness for three weeks, relieved by rest. Blood pressure one fifty two over ninety four. Plan treadmill stress test and echo this week, start clopidogrel seventy five milligrams daily.' },
  ne: { text: 'बिरामीलाई तीन हप्तादेखि हिँड्दा छाती कस्सिने समस्या छ, आराम गर्दा कम हुन्छ। रक्तचाप १५२/९४ छ।', english: 'Patient has had chest tightness on walking for three weeks, which eases with rest. Blood pressure is 152/94.' },
  hi: { text: 'मरीज़ को तीन हफ़्तों से चलने पर सीने में जकड़न होती है, आराम करने पर ठीक हो जाती है। ब्लड प्रेशर 152/94 है।', english: 'Patient has had chest tightness on walking for three weeks, which resolves with rest. Blood pressure is 152/94.' },
}
// Clinical formatting the dictation engine applies (spoken numbers → notation)
export const formatDictation = (s: string) => s
  .replace(/one fifty two over ninety four/gi, '152/94')
  .replace(/seventy five milligrams/gi, '75 mg')

// ---- AI services ------------------------------------------------------------
export type ServiceStatus = 'operational' | 'degraded' | 'down'
export interface AIService { id: string; name: string; model: string; p50: number; p95: number; uptime: number; status: ServiceStatus; calls24h: number; fallback: string }
const AI_SERVICES: AIService[] = [
  { id: 'asr', name: 'Transcription', model: 'Scribe-ASR v3.2 · medical', p50: 310, p95: 640, uptime: 99.97, status: 'operational', calls24h: 18420, fallback: 'Audio is buffered encrypted on-device and transcribed when service recovers' },
  { id: 'soap', name: 'SOAP generation', model: 'Scribe v3.2', p50: 2100, p95: 3800, uptime: 99.94, status: 'operational', calls24h: 1284, fallback: 'Clinicians document from templates & macros; draft can be generated later' },
  { id: 'coding', name: 'ICD-10 / CPT coding', model: 'Coder v2.1', p50: 820, p95: 1500, uptime: 99.96, status: 'operational', calls24h: 1311, fallback: 'Manual code search, favourites and code-set browser stay available' },
  { id: 'vision', name: 'Image analysis', model: 'Derm-Vision v1.6', p50: 1400, p95: 2600, uptime: 99.81, status: 'operational', calls24h: 342, fallback: 'Images attach to the chart for routine clinician review' },
  { id: 'translate', name: 'Translation', model: 'Lingua v2.0 · ne/hi/en', p50: 260, p95: 520, uptime: 99.99, status: 'operational', calls24h: 6230, fallback: 'Original language preserved; human interpreter request available' },
]
const OUTAGE: Record<string, Partial<AIService>> = {
  asr: { status: 'down', p50: 0, p95: 0 },
  soap: { status: 'down', p50: 0, p95: 0 },
  coding: { status: 'degraded', p50: 4200, p95: 9800 },
  vision: { status: 'degraded', p50: 5100, p95: 11200 },
}

export interface Governance { requireApproval: true; autoLabel: true; audioRetention: '24h' | '7d' | '30d'; storeTranscripts: boolean; minConfidence: number; allowPatientFacing: boolean }

// ===========================================================================
// Clinical coding — encounters
// ===========================================================================
export type EncounterStatus = 'ai-suggested' | 'reviewed' | 'coded' | 'exported' | 'query'
export const ENCOUNTER_STATUS: Record<EncounterStatus, { label: string; tone: 'ai' | 'info' | 'success' | 'brand' | 'warning' }> = {
  'ai-suggested': { label: 'AI suggested', tone: 'ai' },
  reviewed: { label: 'Provider reviewed', tone: 'info' },
  coded: { label: 'Coded', tone: 'success' },
  exported: { label: 'Exported', tone: 'brand' },
  query: { label: 'Query', tone: 'warning' },
}
export interface Encounter {
  id: string; patientId: string; providerId: string; date: string; mode: 'Video' | 'In-person' | 'Text'; service: string; specialty: string
  status: EncounterStatus; soap: Record<Sec, string>; codes: CodeSuggestion[]; accuracy: number; payer: string; model: string
  query?: string; codedBy?: string; codedAt?: string; timeToCode?: number
}
const acc = (cs: CodeSuggestion[], rejected: string[] = []) => cs.map((c) => ({ ...c, status: (rejected.includes(c.code) ? 'rejected' : 'accepted') as CodeStatus }))

const ENCOUNTERS: Encounter[] = [
  {
    id: 'ENC-30412', patientId: 'u1', providerId: 'p1', date: at(0, '10:52'), mode: 'Video', service: 'Video consultation', specialty: 'Cardiology', status: 'ai-suggested', accuracy: 0.91, payer: 'Heart Care Plus membership', model: 'Coder v2.1',
    soap: {
      S: 'Patient reports 4 days of exertional dyspnea and bilateral ankle swelling, worse in evenings. New two-pillow orthopnea. Mild morning dizziness. Denies chest pain. Dietary sodium excess at a family event.',
      O: 'RPM: weight 80.3 kg (+2.1 kg / 5 days), resting HR 84 bpm, SpO₂ 94%. Video exam: bilateral pitting pedal edema to mid-shin.',
      A: 'Acute on chronic HFrEF decompensation (NYHA II → III), likely precipitated by dietary sodium load. Hypertension controlled. Type 2 diabetes with HbA1c 7.4%.',
      P: '1. Increase furosemide to 40 mg BD × 5 days.\n2. Home labs: RFT, electrolytes, NT-proBNP.\n3. RPM review — 22 min of interactive communication this month.\n4. Video follow-up in 72 h.',
    },
    codes: [
      sug('icd', 'I50.23', 'Acute on chronic systolic (congestive) heart failure', 0.92, 'A', ['Acute on chronic HFrEF decompensation']),
      sug('icd', 'I11.0', 'Hypertensive heart disease with heart failure', 0.84, 'A', ['Hypertension controlled', 'HFrEF'], { rationale: 'ICD-10-CM presumes a causal link between hypertension and heart failure (I.C.9.a).' }),
      sug('icd', 'E11.65', 'Type 2 diabetes mellitus with hyperglycemia', 0.71, 'A', ['Type 2 diabetes with HbA1c 7.4%']),
      sug('icd', 'R60.0', 'Localized edema', 0.38, 'O', ['bilateral pitting pedal edema'], { flag: 'Symptom integral to heart failure — usually not coded separately' }),
      sug('cpt', '99214', 'Office visit, established, moderate MDM', 0.88, 'P', ['Increase furosemide to 40 mg BD'], { rationale: 'Telehealth — append modifier 95.' }),
      sug('cpt', '99457', 'Remote physiologic monitoring treatment, first 20 min', 0.83, 'P', ['22 min of interactive communication']),
    ],
  },
  {
    id: 'ENC-30409', patientId: 'u5', providerId: 'p1', date: at(0, '12:31'), mode: 'In-person', service: 'New consultation', specialty: 'Cardiology', status: 'ai-suggested', accuracy: 0.87, payer: 'Executive Health · corporate', model: 'Coder v2.1',
    soap: clone(AMBIENT_SOAP), codes: AMBIENT_CODES(),
  },
  {
    id: 'ENC-30398', patientId: 'u10', providerId: 'p1', date: at(0, '09:28'), mode: 'In-person', service: 'Follow-up consultation', specialty: 'Cardiology', status: 'reviewed', accuracy: 0.94, payer: 'Heart Care Plus membership', model: 'Coder v2.1',
    soap: {
      S: '63M, 10 weeks post-CABG, walking 3 km daily without angina. Sternal wound healed. Adherent to dual antiplatelets and statin.',
      O: 'BP 122/76, HR 64 regular. Sternotomy scar well healed. Heart sounds normal. 12-lead ECG: sinus rhythm, old inferior Q waves.',
      A: 'Coronary artery disease, status post CABG, stable without angina. Hyperlipidemia on high-intensity statin.',
      P: '1. Continue current medications.\n2. Lipid profile at 3 months.\n3. Cleared for swimming with graded progression.',
    },
    codes: acc([
      sug('icd', 'I25.10', 'Atherosclerotic heart disease of native coronary artery without angina pectoris', 0.93, 'A', ['Coronary artery disease', 'without angina']),
      sug('icd', 'Z95.1', 'Presence of aortocoronary bypass graft', 0.96, 'A', ['status post CABG']),
      sug('icd', 'E78.5', 'Hyperlipidemia, unspecified', 0.81, 'A', ['Hyperlipidemia on high-intensity statin']),
      sug('cpt', '99214', 'Office visit, established, moderate MDM', 0.86, 'P', ['Continue current medications']),
      sug('cpt', '93000', 'Electrocardiogram, 12-lead, with interpretation & report', 0.95, 'O', ['12-lead ECG: sinus rhythm']),
    ]),
  },
  {
    id: 'ENC-30377', patientId: 'u2', providerId: 'p8', date: at(0, '10:24'), mode: 'In-person', service: 'Antenatal care', specialty: 'Obstetrics & Gynecology', status: 'coded', accuracy: 0.9, payer: 'Mother & Baby programme', model: 'Coder v2.1', codedBy: 'Manoj Pillai', codedAt: minsAgo(95), timeToCode: 2.4,
    soap: {
      S: '34F G2P1 at 28 weeks gestation. Gestational diabetes on diet — post-dinner glucose 150–165 mg/dL this week. Good fetal movements.',
      O: 'BP 112/70. Fundal height 28 cm. FHR 142 bpm. Growth scan: EFW 50th centile, normal liquor.',
      A: 'Intrauterine pregnancy at 28 weeks. Gestational diabetes, diet controlled, suboptimal post-prandial control.',
      P: '1. Dietitian review this week.\n2. Repeat growth scan at 32 weeks.\n3. Start glucose log in app 4×/day.',
    },
    codes: acc([
      sug('icd', 'O24.410', 'Gestational diabetes mellitus in pregnancy, diet controlled', 0.94, 'A', ['Gestational diabetes, diet controlled']),
      sug('icd', 'Z3A.28', '28 weeks gestation of pregnancy', 0.97, 'A', ['28 weeks']),
      sug('cpt', '76805', 'Ultrasound, pregnant uterus, after first trimester', 0.89, 'O', ['Growth scan']),
      sug('cpt', '99213', 'Office visit, established, low MDM', 0.78, 'P', ['Dietitian review this week']),
    ]),
  },
  {
    id: 'ENC-30362', patientId: 'u4', providerId: 'p4', date: at(-1, '11:18'), mode: 'Video', service: 'Video consultation', specialty: 'Dermatology', status: 'exported', accuracy: 0.86, payer: 'Self-pay', model: 'Coder v2.1', codedBy: 'Dr. Vikram Rao', codedAt: at(-1, '11:40'), timeToCode: 0.4,
    soap: {
      S: '29F with known atopic dermatitis reports flare over 2 weeks spreading to neck after new detergent.',
      O: 'Photos reviewed: erythematous, lichenified plaques on flexures and neck; no crusting or weeping.',
      A: 'Atopic dermatitis flare, moderate. Possible irritant contact trigger.',
      P: '1. Mometasone 0.1% cream nightly × 7 days to neck.\n2. Emollient BD.\n3. Avoid fragranced products.',
    },
    codes: acc([
      sug('icd', 'L20.9', 'Atopic dermatitis, unspecified', 0.9, 'A', ['Atopic dermatitis flare']),
      sug('cpt', '99213', 'Office visit, established, low MDM', 0.82, 'P', ['Mometasone 0.1% cream']),
    ]),
  },
  {
    id: 'ENC-30355', patientId: 'u12', providerId: 'p6', date: at(-1, '09:58'), mode: 'In-person', service: 'New consultation', specialty: 'Internal Medicine', status: 'query', accuracy: 0.72, payer: 'National insurance', model: 'Coder v2.1',
    query: 'Please confirm whether hypoxia (SpO₂ 89%) meets criteria for acute respiratory failure — affects primary diagnosis and DRG.',
    soap: {
      S: '70M with COPD presents with 4 days of increased breathlessness, purulent sputum and wheeze. Hypertension on amlodipine.',
      O: 'SpO₂ 89% on room air, RR 24, HR 102. Widespread expiratory wheeze. Nebulised salbutamol given in clinic.',
      A: 'COPD with acute exacerbation. Hypoxia — consider acute respiratory failure. Hypertension.',
      P: '1. Prednisolone 40 mg × 5 days, doxycycline 100 mg BD × 5 days.\n2. Nebulisation given.\n3. Pulmonary rehab referral after recovery.',
    },
    codes: [
      sug('icd', 'J44.1', 'COPD with (acute) exacerbation', 0.95, 'A', ['COPD with acute exacerbation']),
      sug('icd', 'J96.01', 'Acute respiratory failure with hypoxia', 0.46, 'A', ['consider acute respiratory failure'], { flag: 'Documentation uncertain — provider query raised' }),
      sug('icd', 'I10', 'Essential (primary) hypertension', 0.9, 'A', ['Hypertension']),
      sug('cpt', '99204', 'Office visit, new patient, moderate MDM', 0.8, 'P', ['Prednisolone 40 mg']),
      sug('cpt', '94640', 'Pressurised / nebulised inhalation treatment', 0.93, 'O', ['Nebulised salbutamol given']),
      sug('cpt', '94760', 'Pulse oximetry, single determination', 0.61, 'O', ['SpO₂ 89% on room air'], { flag: 'Often bundled with E/M — check payer policy' }),
    ],
  },
  {
    id: 'ENC-30348', patientId: 'u3', providerId: 'p2', date: at(-2, '09:20'), mode: 'In-person', service: 'Follow-up consultation', specialty: 'Endocrinology', status: 'reviewed', accuracy: 0.89, payer: 'Diabetes Care membership', model: 'Coder v2.1',
    soap: {
      S: '67M with type 2 diabetes and CKD stage 3a. Fasting glucose rising over 9 days. No hypoglycaemia.',
      O: 'BP 138/80. HbA1c 8.6%. eGFR 52, uACR 64 mg/g. Monofilament intact.',
      A: 'Type 2 diabetes with diabetic chronic kidney disease, CKD stage 3a. Suboptimal glycaemic control. Dyslipidemia.',
      P: '1. Add insulin glargine 10 units nocte.\n2. HbA1c in 3 months.\n3. Nephrology referral.',
    },
    codes: acc([
      sug('icd', 'E11.22', 'Type 2 diabetes mellitus with diabetic chronic kidney disease', 0.91, 'A', ['Type 2 diabetes with diabetic chronic kidney disease']),
      sug('icd', 'N18.31', 'Chronic kidney disease, stage 3a', 0.94, 'A', ['CKD stage 3a']),
      sug('icd', 'E78.5', 'Hyperlipidemia, unspecified', 0.7, 'A', ['Dyslipidemia']),
      sug('cpt', '99214', 'Office visit, established, moderate MDM', 0.87, 'P', ['Add insulin glargine 10 units']),
      sug('cpt', '83036', 'Haemoglobin A1c', 0.9, 'O', ['HbA1c 8.6%']),
    ]),
  },
  {
    id: 'ENC-30331', patientId: 'u8', providerId: 'p5', date: at(-2, '13:12'), mode: 'In-person', service: 'Follow-up consultation', specialty: 'Orthopedics', status: 'ai-suggested', accuracy: 0.83, payer: 'Corporate — TechCorp', model: 'Coder v2.1',
    soap: {
      S: '51M with right knee pain for 8 months, worse on stairs. Failed 6 weeks of physiotherapy.',
      O: 'Right knee: medial joint line tenderness, small effusion, ROM 5–115°. MRI: medial compartment cartilage loss, degenerative medial meniscus tear.',
      A: 'Primary osteoarthritis, right knee, medial compartment. Degenerative meniscal tear.',
      P: '1. Intra-articular corticosteroid injection, right knee — performed today.\n2. Continue home exercise programme.\n3. Review in 6 weeks.',
    },
    codes: [
      sug('icd', 'M17.11', 'Unilateral primary osteoarthritis, right knee', 0.95, 'A', ['Primary osteoarthritis, right knee']),
      sug('icd', 'M23.221', 'Derangement of posterior horn of medial meniscus due to old tear, right knee', 0.58, 'A', ['Degenerative meniscal tear'], { flag: 'Horn not documented — consider M23.20- or query' }),
      sug('cpt', '20610', 'Arthrocentesis / injection, major joint', 0.94, 'P', ['Intra-articular corticosteroid injection']),
      sug('cpt', '99214', 'Office visit, established, moderate MDM', 0.66, 'P', ['Review in 6 weeks'], { flag: 'Needs modifier 25 with same-day procedure' }),
    ],
  },
  {
    id: 'ENC-30320', patientId: 'u6', providerId: 'p7', date: at(-3, '10:15'), mode: 'In-person', service: 'Follow-up consultation', specialty: 'Neurology', status: 'coded', accuracy: 0.92, payer: 'Self-pay', model: 'Coder v2.1', codedBy: 'Manoj Pillai', codedAt: at(-3, '15:02'), timeToCode: 4.8,
    soap: {
      S: '72F 4 months post right MCA stroke with left-sided weakness, improving with rehab. On apixaban for atrial fibrillation.',
      O: 'Left arm power 4/5, left leg 4+/5. Irregularly irregular pulse 78. Walks with stick.',
      A: 'Left hemiparesis following cerebral infarction, non-dominant side. Atrial fibrillation on anticoagulation.',
      P: '1. Continue apixaban 5 mg BD.\n2. Continue physiotherapy.\n3. Review in 3 months.',
    },
    codes: acc([
      sug('icd', 'I69.354', 'Hemiplegia following cerebral infarction affecting left non-dominant side', 0.88, 'A', ['Left hemiparesis following cerebral infarction']),
      sug('icd', 'I48.91', 'Unspecified atrial fibrillation', 0.93, 'A', ['Atrial fibrillation on anticoagulation']),
      sug('icd', 'Z79.01', 'Long term (current) use of anticoagulants', 0.9, 'P', ['Continue apixaban']),
      sug('cpt', '99214', 'Office visit, established, moderate MDM', 0.85, 'P', ['Continue apixaban 5 mg BD']),
    ]),
  },
  {
    id: 'ENC-30311', patientId: 'u7', providerId: 'p3', date: at(-4, '10:12'), mode: 'In-person', service: 'Pediatric consultation', specialty: 'Pediatrics', status: 'ai-suggested', accuracy: 0.9, payer: 'Family Care membership', model: 'Coder v2.1',
    soap: {
      S: '6-year-old with asthma, night cough twice a month, using reliever 1–2×/week. Due influenza vaccine.',
      O: 'Chest clear, SpO₂ 98%. Peak flow 92% predicted. Inhaler technique good with spacer.',
      A: 'Mild persistent asthma, uncomplicated. Immunisation due.',
      P: '1. Continue low-dose inhaled corticosteroid.\n2. Influenza vaccine administered today.\n3. Asthma action plan updated.',
    },
    codes: [
      sug('icd', 'J45.30', 'Mild persistent asthma, uncomplicated', 0.89, 'A', ['Mild persistent asthma, uncomplicated']),
      sug('icd', 'Z23', 'Encounter for immunization', 0.96, 'P', ['Influenza vaccine administered']),
      sug('cpt', '90686', 'Influenza vaccine, quadrivalent, preservative-free, IM', 0.91, 'P', ['Influenza vaccine administered']),
      sug('cpt', '90471', 'Immunisation administration, first injection', 0.93, 'P', ['Influenza vaccine administered']),
      sug('cpt', '99213', 'Office visit, established, low MDM', 0.79, 'P', ['Asthma action plan updated']),
    ],
  },
  {
    id: 'ENC-30297', patientId: 'u9', providerId: 'p6', date: at(-5, '16:42'), mode: 'Video', service: 'Video consultation', specialty: 'Internal Medicine', status: 'exported', accuracy: 0.93, payer: 'Self-pay', model: 'Coder v2.1', codedBy: 'Dr. Arjun Thapa', codedAt: at(-5, '17:05'), timeToCode: 0.4,
    soap: {
      S: '38F with hypothyroidism and iron-deficiency anemia, fatigue improving.',
      O: 'TSH 3.1 mIU/L on levothyroxine 75 mcg. Hb 11.8 g/dL, ferritin 22.',
      A: 'Hypothyroidism, controlled. Iron deficiency anemia, improving.',
      P: '1. Continue levothyroxine 75 mcg.\n2. Continue oral iron 3 months.\n3. Repeat CBC and ferritin in 8 weeks.',
    },
    codes: acc([
      sug('icd', 'E03.9', 'Hypothyroidism, unspecified', 0.95, 'A', ['Hypothyroidism, controlled']),
      sug('icd', 'D50.9', 'Iron deficiency anemia, unspecified', 0.92, 'A', ['Iron deficiency anemia']),
      sug('cpt', '99213', 'Office visit, established, low MDM', 0.86, 'P', ['Continue levothyroxine 75 mcg']),
    ]),
  },
]

// ===========================================================================
// Export, code sets, favourites, analytics
// ===========================================================================
export type ExportFormat = 'csv' | 'x12' | 'fhir'
export interface ExportRun { id: string; at: string; by: string; format: ExportFormat; claims: number; lines: number; total: number; range: string; status: 'delivered' | 'acknowledged' | 'rejected'; destination: string }
const EXPORTS: ExportRun[] = [
  { id: 'EXP-2611-07', at: at(-1, '18:00'), by: 'Manoj Pillai', format: 'x12', claims: 42, lines: 118, total: 186400, range: 'Yesterday', status: 'acknowledged', destination: 'National insurance clearinghouse' },
  { id: 'EXP-2611-06', at: at(-2, '18:00'), by: 'Scheduled job', format: 'fhir', claims: 57, lines: 149, total: 241900, range: 'Daily batch', status: 'acknowledged', destination: 'HMIS · national reporting (FHIR R4)' },
  { id: 'EXP-2611-05', at: at(-3, '17:42'), by: 'Anil Basnet', format: 'csv', claims: 310, lines: 802, total: 1284000, range: 'Month to date', status: 'delivered', destination: 'Finance · downloaded' },
  { id: 'EXP-2611-04', at: at(-4, '18:00'), by: 'Scheduled job', format: 'x12', claims: 38, lines: 97, total: 152300, range: 'Daily batch', status: 'rejected', destination: 'National insurance clearinghouse' },
]

export interface CodeSetVersion { id: string; name: string; version: string; effective: string; codes: number; source: string; use: string }
const CODE_SETS: CodeSetVersion[] = [
  { id: 'icd10cm', name: 'ICD-10-CM', version: 'FY2026', effective: '2025-10-01', codes: 74719, source: 'CMS / NCHS', use: 'Diagnosis coding & claims' },
  { id: 'cpt', name: 'CPT®', version: '2026', effective: '2026-01-01', codes: 11163, source: 'AMA', use: 'Procedures & E/M services' },
  { id: 'icd10who', name: 'ICD-10 (WHO)', version: '2019', effective: '2019-01-01', codes: 14400, source: 'WHO', use: 'National HMIS & mortality reporting' },
]
export const CODE_UPDATE = {
  id: 'FY2027', title: 'ICD-10-CM FY2027 & CPT 2027', published: at(-24), recommendedBy: at(35),
  diff: { added: 312, revised: 148, deleted: 41 },
  examples: [
    { change: 'added' as const, code: 'I20.82', label: 'Angina with documented coronary vasospasm — expanded specificity', set: 'ICD-10-CM' },
    { change: 'added' as const, code: 'E11.A', label: 'Type 2 diabetes mellitus without complications in remission', set: 'ICD-10-CM' },
    { change: 'revised' as const, code: 'G47.33', label: 'Obstructive sleep apnea — inclusion terms updated', set: 'ICD-10-CM' },
    { change: 'revised' as const, code: '99214', label: 'Office visit — MDM descriptor clarification', set: 'CPT' },
    { change: 'deleted' as const, code: 'R07.89', label: 'Other chest pain → expanded to R07.81–R07.89 subcodes', set: 'ICD-10-CM' },
    { change: 'added' as const, code: '93XX1', label: 'AI-assisted coronary plaque analysis (Category III → I)', set: 'CPT' },
  ],
  impact: {
    favourites: [{ code: 'R07.89', label: 'Other chest pain', where: 'Cardiology org favourites + 3 personal lists', action: 'Remap to new subcode' }, { code: 'G47.33', label: 'Obstructive sleep apnea', where: 'Cardiology, General medicine', action: 'Label refresh only' }, { code: '99214', label: 'Office visit, established, moderate MDM', where: 'All specialties', action: 'Descriptor refresh only' }],
    templates: [{ name: 'New chest pain', specialty: 'Cardiology', action: 'Coding hint updated' }, { name: 'Diabetes quarterly review', specialty: 'Endocrinology', action: 'Remission code added to picker' }],
    openEncounters: 4,
  },
}
export interface CodeSetHistory { version: string; appliedAt: string; by: string; added: number; revised: number; deleted: number; duration: string }
const CODE_HISTORY: CodeSetHistory[] = [
  { version: 'ICD-10-CM FY2026 & CPT 2026', appliedAt: '2025-12-14T05:30:00Z', by: 'Anil Basnet', added: 487, revised: 205, deleted: 62, duration: '3m 12s' },
  { version: 'ICD-10-CM FY2025 & CPT 2025', appliedAt: '2024-12-09T05:30:00Z', by: 'Anil Basnet', added: 252, revised: 113, deleted: 36, duration: '2m 48s' },
  { version: 'ICD-10 WHO 2019 (national reporting)', appliedAt: '2024-04-02T05:30:00Z', by: 'Implementation team', added: 14400, revised: 0, deleted: 0, duration: '6m 05s' },
]

export interface Favourite { id: string; code: string; label: string; kind: CodeKind; uses: number }
type FavStore = Record<'org' | 'mine', Record<string, Favourite[]>>
const F = (kind: CodeKind, code: string, label: string, uses: number): Favourite => ({ id: rid('fav'), kind, code, label, uses })
const FAVS: FavStore = {
  org: {
    Cardiology: [F('icd', 'I10', 'Essential (primary) hypertension', 1842), F('icd', 'I50.22', 'Chronic systolic (congestive) heart failure', 1214), F('icd', 'I25.10', 'Atherosclerotic heart disease of native coronary artery', 986), F('icd', 'I48.91', 'Unspecified atrial fibrillation', 712), F('icd', 'R07.89', 'Other chest pain', 655), F('cpt', '99214', 'Office visit, established, moderate MDM', 3120), F('cpt', '93000', 'Electrocardiogram, 12-lead, with interpretation & report', 2210), F('cpt', '93306', 'Echocardiography, transthoracic, complete with Doppler', 1104)],
    Endocrinology: [F('icd', 'E11.65', 'Type 2 diabetes mellitus with hyperglycemia', 1502), F('icd', 'E11.22', 'Type 2 diabetes mellitus with diabetic chronic kidney disease', 640), F('icd', 'E03.9', 'Hypothyroidism, unspecified', 588), F('cpt', '83036', 'Haemoglobin A1c', 1920), F('cpt', '99214', 'Office visit, established, moderate MDM', 1440)],
    'General medicine': [F('icd', 'I10', 'Essential (primary) hypertension', 2610), F('icd', 'J44.1', 'COPD with (acute) exacerbation', 402), F('icd', 'E78.5', 'Hyperlipidemia, unspecified', 1130), F('icd', 'D50.9', 'Iron deficiency anemia, unspecified', 520), F('cpt', '99213', 'Office visit, established, low MDM', 4012)],
    Pediatrics: [F('icd', 'J45.30', 'Mild persistent asthma, uncomplicated', 380), F('icd', 'Z23', 'Encounter for immunization', 2140), F('cpt', '90471', 'Immunisation administration, first injection', 2088)],
    Orthopedics: [F('icd', 'M17.11', 'Unilateral primary osteoarthritis, right knee', 612), F('cpt', '20610', 'Arthrocentesis / injection, major joint', 488)],
    Dermatology: [F('icd', 'L20.9', 'Atopic dermatitis, unspecified', 702), F('cpt', '11102', 'Tangential biopsy of skin, single lesion', 216)],
    OBGYN: [F('icd', 'O24.410', 'Gestational diabetes mellitus in pregnancy, diet controlled', 244), F('icd', 'Z3A.28', '28 weeks gestation of pregnancy', 96), F('cpt', '76805', 'Ultrasound, pregnant uterus, after first trimester', 930)],
    Psychiatry: [F('cpt', '96127', 'Brief emotional / behavioural assessment', 410)],
  },
  mine: {
    Cardiology: [F('icd', 'I50.23', 'Acute on chronic systolic (congestive) heart failure', 214), F('icd', 'I11.0', 'Hypertensive heart disease with heart failure', 188), F('icd', 'G47.33', 'Obstructive sleep apnea (adult) (pediatric)', 96), F('icd', 'Z95.1', 'Presence of aortocoronary bypass graft', 82), F('cpt', '99457', 'Remote physiologic monitoring treatment, first 20 min', 402), F('cpt', '93015', 'Cardiovascular stress test with supervision & report', 146)],
  },
}

export const ANALYTICS = {
  bySpecialty: [
    { specialty: 'Cardiology', accepted: 78, modified: 14, rejected: 8 },
    { specialty: 'Endocrinology', accepted: 74, modified: 16, rejected: 10 },
    { specialty: 'Internal Med', accepted: 71, modified: 17, rejected: 12 },
    { specialty: 'OBGYN', accepted: 76, modified: 15, rejected: 9 },
    { specialty: 'Pediatrics', accepted: 73, modified: 14, rejected: 13 },
    { specialty: 'Neurology', accepted: 70, modified: 19, rejected: 11 },
    { specialty: 'Dermatology', accepted: 68, modified: 18, rejected: 14 },
    { specialty: 'Orthopedics', accepted: 64, modified: 21, rejected: 15 },
  ],
  timeToCode: Array.from({ length: 12 }, (_, i) => ({ week: `W${i + 1}`, manual: Math.round((26 - i * 0.4 + Math.sin(i) * 1.5) * 10) / 10, ai: Math.round((Math.max(3.2, 14 - i * 1.05) + Math.cos(i) * 0.6) * 10) / 10 })),
  topCodes: [
    { code: '99214', label: 'Office visit, established, moderate MDM', kind: 'cpt' as CodeKind, count: 1840, accept: 0.91 },
    { code: 'I10', label: 'Essential (primary) hypertension', kind: 'icd' as CodeKind, count: 1612, accept: 0.97 },
    { code: 'E11.65', label: 'Type 2 diabetes mellitus with hyperglycemia', kind: 'icd' as CodeKind, count: 988, accept: 0.86 },
    { code: '93000', label: 'Electrocardiogram, 12-lead', kind: 'cpt' as CodeKind, count: 902, accept: 0.95 },
    { code: 'I50.22', label: 'Chronic systolic heart failure', kind: 'icd' as CodeKind, count: 640, accept: 0.89 },
    { code: '99213', label: 'Office visit, established, low MDM', kind: 'cpt' as CodeKind, count: 612, accept: 0.84 },
    { code: 'Z23', label: 'Encounter for immunization', kind: 'icd' as CodeKind, count: 534, accept: 0.98 },
  ],
  denialRisks: [
    { id: 'dr1', encounterId: 'ENC-30331', severity: 'high' as const, title: 'E/M with same-day procedure lacks modifier 25', detail: '99214 + 20610 on the same date — payer will bundle the visit unless a significant, separately identifiable E/M is documented.', impact: 1400 },
    { id: 'dr2', encounterId: 'ENC-30355', severity: 'high' as const, title: 'Primary diagnosis pending provider query', detail: 'Acute respiratory failure (J96.01) changes claim weight; documentation says "consider". Hold until query is answered.', impact: 3800 },
    { id: 'dr3', encounterId: 'ENC-30412', severity: 'moderate' as const, title: 'Telehealth E/M missing place-of-service / modifier 95', detail: 'Video encounter coded 99214 — add modifier 95 and POS 10 to avoid rejection.', impact: 1400 },
    { id: 'dr4', encounterId: 'ENC-30409', severity: 'moderate' as const, title: 'Ordered service suggested for billing', detail: '93015 stress test was ordered, not performed — bill on the date of service.', impact: 4500 },
    { id: 'dr5', encounterId: 'ENC-30331', severity: 'low' as const, title: 'Unspecified meniscal tear location', detail: 'Laterality present but horn not documented; specificity edit may apply.', impact: 0 },
  ],
}

export interface CodingSummary { queue: number; aiAccuracy: number; medianHours: number; readyToExport: number; denialRiskValue: number }

// ===========================================================================
// in-memory store
// ===========================================================================
const db = {
  templates: clone(TEMPLATES),
  macros: clone(MACROS),
  voice: clone(VOICE),
  dictation: { language: 'en', punctuation: 'auto', vocabulary: 'Cardiology', translateToEnglish: true, profanityFilter: true } as DictationSettings,
  governance: { requireApproval: true, autoLabel: true, audioRetention: '24h', storeTranscripts: true, minConfidence: 0.5, allowPatientFacing: false } as Governance,
  encounters: clone(ENCOUNTERS),
  exports: clone(EXPORTS),
  codeSets: clone(CODE_SETS),
  codeHistory: clone(CODE_HISTORY),
  updateApplied: false,
  favs: clone(FAVS),
}

export const providerName = (id: string) => PROVIDERS.find((p) => p.id === id)?.name ?? id
export const patientOf = (id: string) => PATIENTS.find((p) => p.id === id)!

export const codingApi = {
  async queue() {
    await lat()
    return clone(db.encounters.sort((a, b) => b.date.localeCompare(a.date)))
  },
  async summary(): Promise<CodingSummary> {
    await lat(250, 500)
    const e = db.encounters
    return {
      queue: e.filter((x) => x.status === 'ai-suggested' || x.status === 'reviewed' || x.status === 'query').length,
      aiAccuracy: 0.892,
      medianHours: 3.4,
      readyToExport: e.filter((x) => x.status === 'coded').length,
      denialRiskValue: ANALYTICS.denialRisks.reduce((s, d) => s + d.impact, 0),
    }
  },
  async saveCodes(id: string, codes: CodeSuggestion[], status?: EncounterStatus) {
    await lat(500, 900)
    const e = db.encounters.find((x) => x.id === id)!
    e.codes = clone(codes)
    if (status) e.status = status
    if (status === 'coded') { e.codedBy = 'Dr. Ananya Sharma'; e.codedAt = new Date().toISOString(); e.timeToCode = Math.round(((Date.now() - new Date(e.date).getTime()) / 3600000) * 10) / 10 }
    return clone(e)
  },
  async raiseQuery(id: string, text: string) {
    await lat(500, 800)
    const e = db.encounters.find((x) => x.id === id)!
    e.status = 'query'
    e.query = text
    return clone(e)
  },
  async exportPreview(q: { from: string; to: string; providerId: string; statuses: EncounterStatus[] }) {
    await lat(400, 700)
    const from = new Date(q.from + 'T00:00:00').getTime()
    const to = new Date(q.to + 'T23:59:59').getTime()
    return clone(db.encounters.filter((e) => {
      const t = new Date(e.date).getTime()
      return t >= from && t <= to && (!q.providerId || e.providerId === q.providerId) && q.statuses.includes(e.status)
    }))
  },
  async runExport(ids: string[], format: ExportFormat, total: number, lines: number, range: string, by: string) {
    await lat(1200, 1800)
    db.encounters.forEach((e) => { if (ids.includes(e.id) && e.status === 'coded') e.status = 'exported' })
    const run: ExportRun = {
      id: `EXP-${new Date().toISOString().slice(2, 7).replace('-', '')}-${String(db.exports.length + 4).padStart(2, '0')}`, at: new Date().toISOString(), by, format, claims: ids.length, lines, total, range,
      status: 'delivered', destination: format === 'x12' ? 'National insurance clearinghouse' : format === 'fhir' ? 'HMIS · national reporting (FHIR R4)' : 'Downloaded to device',
    }
    db.exports.unshift(run)
    return clone(run)
  },
  async exports() { await lat(250, 500); return clone(db.exports) },
  async codeSets() {
    await lat()
    return clone({ sets: db.codeSets, history: db.codeHistory, updateApplied: db.updateApplied, update: CODE_UPDATE })
  },
  async applyUpdateStep(_step: number) {
    await lat(700, 1100)
    return { ok: true }
  },
  async finishUpdate(by: string) {
    await lat(400, 700)
    db.updateApplied = true
    db.codeSets = db.codeSets.map((s) => s.id === 'icd10cm' ? { ...s, version: 'FY2027', effective: new Date().toISOString().slice(0, 10), codes: s.codes + 312 - 41 } : s.id === 'cpt' ? { ...s, version: '2027', effective: new Date().toISOString().slice(0, 10), codes: s.codes + 0 } : s)
    db.codeHistory.unshift({ version: 'ICD-10-CM FY2027 & CPT 2027', appliedAt: new Date().toISOString(), by, added: 312, revised: 148, deleted: 41, duration: '0m 46s' })
    return clone({ sets: db.codeSets, history: db.codeHistory, updateApplied: db.updateApplied, update: CODE_UPDATE })
  },
  async favourites() { await lat(); return clone(db.favs) },
  async saveFavourites(scope: 'org' | 'mine', specialty: string, list: Favourite[]) {
    await lat(250, 500)
    db.favs[scope][specialty] = clone(list)
    return clone(db.favs)
  },
  async analytics() { await lat(400, 800); return clone(ANALYTICS) },
}
export const newFavourite = (kind: CodeKind, code: string, label: string): Favourite => ({ id: rid('fav'), kind, code, label, uses: 0 })
