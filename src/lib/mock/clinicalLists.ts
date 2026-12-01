// Structured clinical data elements (SRS 3.23), drug safety checking (3.24)
// and care plans with patient tasks (3.30).
//
// Lists are longitudinal and per patient. Rajesh (u1) is fully seeded for the
// demo; every other patient's lists are derived from their chart so no screen
// is ever empty.

import { at, PATIENTS, PRESCRIPTIONS, PROVIDERS } from '../data'
import { sleep } from '../utils'
import { pushAudit } from './auditx'
import { createStore } from './store'
import { isOffline, enqueue } from './offline'

const lat = (min = 300, max = 700) => sleep(min + Math.random() * (max - min))
const rid = (p: string) => `${p}${Math.random().toString(36).slice(2, 7)}`
const DR = 'Dr. Ananya Sharma'
const provName = (id: string) => PROVIDERS.find((p) => p.id === id)?.name ?? id
const mrnOf = (pid: string) => PATIENTS.find((p) => p.id === pid)?.mrn

export interface Link { kind: 'note' | 'rx' | 'ai' | 'lab'; label: string }
export interface Problem { id: string; name: string; icd: string; status: 'active' | 'chronic' | 'resolved'; onset: string; resolved?: string; links: Link[] }
export interface Medication { id: string; drug: string; dose: string; freq: string; route: string; start: string; end?: string; prescriber: string; status: 'active' | 'discontinued'; reason?: string; links: Link[] }
export interface Allergy { id: string; allergen: string; reaction: string; severity: 'mild' | 'moderate' | 'severe'; type: 'drug' | 'food' | 'environmental'; recorded: string; source: string }
export interface Immunization { id: string; vaccine: string; date: string; dose: string; lot?: string; by: string; nextDue?: string }
export interface VitalRow { at: string; bpSys: number; bpDia: number; pulse: number; temp: number; spo2: number; weight: number; height: number }
export interface Lists { problems: Problem[]; meds: Medication[]; allergies: Allergy[]; immunizations: Immunization[]; vitals: VitalRow[]; reconciledAt?: string; reconciledBy?: string }

const ICD: Record<string, string> = {
  'Heart failure (HFrEF)': 'I50.22', Hypertension: 'I10', 'Type 2 diabetes': 'E11.65', 'CKD stage 3a': 'N18.31', Dyslipidemia: 'E78.5', 'Coronary artery disease': 'I25.10',
  'Post-CABG': 'Z95.1', COPD: 'J44.9', 'Atrial fibrillation': 'I48.91', Hypothyroidism: 'E03.9', 'Atopic dermatitis': 'L20.9', 'Childhood asthma': 'J45.909',
  'Osteoarthritis — right knee': 'M17.11', 'Obstructive sleep apnea': 'G47.33', 'Gestational diabetes': 'O24.419', 'Acne vulgaris': 'L70.0', 'Iron-deficiency anemia': 'D50.9',
  'Post-stroke rehabilitation': 'I69.398', 'Pregnancy — 28 weeks': 'Z34.83',
}
const REACTIONS: Record<string, [string, Allergy['severity'], Allergy['type']]> = {
  Penicillin: ['Urticaria and facial swelling', 'severe', 'drug'], 'Sulfa drugs': ['Maculopapular rash', 'moderate', 'drug'], Aspirin: ['Bronchospasm', 'severe', 'drug'],
  Peanuts: ['Anaphylaxis', 'severe', 'food'], 'Iodine contrast': ['Hives, hypotension', 'moderate', 'drug'],
}

function vitalsSeries(pid: string): VitalRow[] {
  const seed = pid.charCodeAt(1) * 7
  const base = pid === 'u1' ? { s: 126, d: 78, p: 72, w: 78.1 } : { s: 118 + (seed % 20), d: 74 + (seed % 9), p: 70 + (seed % 12), w: 58 + (seed % 30) }
  return Array.from({ length: 8 }, (_, i) => {
    const k = 7 - i
    const drift = pid === 'u1' ? (i >= 6 ? (i - 5) * 0.8 : 0) : 0
    return {
      at: at(-k * 14 - (k === 0 ? 0 : 1), '10:30'),
      bpSys: Math.round(base.s + Math.sin(i + seed) * 6 + (pid === 'u1' && i >= 6 ? 6 : 0)), bpDia: Math.round(base.d + Math.cos(i + seed) * 4),
      pulse: Math.round(base.p + Math.sin(i * 1.3) * 5 + (pid === 'u1' && i >= 6 ? 8 : 0)), temp: Math.round((36.6 + Math.sin(i) * 0.25) * 10) / 10,
      spo2: Math.round(97 - (pid === 'u12' ? 6 : 0) + Math.cos(i) * 1), weight: Math.round((base.w + drift + Math.sin(i) * 0.4) * 10) / 10, height: pid === 'u7' ? 116 : 168,
    }
  })
}

function seed(pid: string): Lists {
  const p = PATIENTS.find((x) => x.id === pid)!
  if (pid === 'u1') return {
    problems: [
      { id: 'pb1', name: 'Heart failure with reduced ejection fraction', icd: 'I50.22', status: 'chronic', onset: at(-1460), links: [{ kind: 'note', label: 'Heart failure review' }, { kind: 'rx', label: 'RX1 · 5 items' }, { kind: 'lab', label: 'NT-proBNP trend' }] },
      { id: 'pb2', name: 'Essential hypertension', icd: 'I10', status: 'chronic', onset: at(-3285), links: [{ kind: 'note', label: 'Blood pressure review' }] },
      { id: 'pb3', name: 'Type 2 diabetes mellitus with hyperglycaemia', icd: 'E11.65', status: 'chronic', onset: at(-2555), links: [{ kind: 'note', label: 'Diabetes quarterly review' }, { kind: 'lab', label: 'HbA1c 7.4%' }] },
      { id: 'pb4', name: 'Postural dizziness', icd: 'R42', status: 'active', onset: at(-9), links: [{ kind: 'ai', label: 'Extracted from SOAP note · accepted' }] },
      { id: 'pb5', name: 'Community-acquired pneumonia', icd: 'J18.9', status: 'resolved', onset: at(-420), resolved: at(-398), links: [{ kind: 'note', label: 'Discharge summary · Grande Hospital' }] },
    ],
    meds: [
      { id: 'md1', drug: 'Sacubitril/Valsartan 49/51 mg', dose: '1 tablet', freq: 'Twice daily', route: 'Oral', start: at(-300), prescriber: DR, status: 'active', links: [{ kind: 'rx', label: 'RX1' }] },
      { id: 'md2', drug: 'Bisoprolol 5 mg', dose: '1 tablet', freq: 'Once daily (morning)', route: 'Oral', start: at(-700), prescriber: DR, status: 'active', links: [{ kind: 'rx', label: 'RX1' }] },
      { id: 'md3', drug: 'Dapagliflozin 10 mg', dose: '1 tablet', freq: 'Once daily', route: 'Oral', start: at(-240), prescriber: DR, status: 'active', links: [{ kind: 'rx', label: 'RX1' }] },
      { id: 'md4', drug: 'Metformin XR 1000 mg', dose: '1 tablet', freq: 'With dinner', route: 'Oral', start: at(-40), prescriber: 'Dr. Rohan Mehta', status: 'active', links: [{ kind: 'rx', label: 'RX1' }] },
      { id: 'md5', drug: 'Atorvastatin 40 mg', dose: '1 tablet', freq: 'At bedtime', route: 'Oral', start: at(-900), prescriber: DR, status: 'active', links: [{ kind: 'rx', label: 'RX1' }] },
      { id: 'md6', drug: 'Ramipril 5 mg', dose: '1 tablet', freq: 'Once daily', route: 'Oral', start: at(-1300), end: at(-300), prescriber: DR, status: 'discontinued', reason: 'Switched to sacubitril/valsartan (36 h washout)', links: [] },
      { id: 'md7', drug: 'Metformin XR 500 mg', dose: '2 tablets', freq: 'With dinner', route: 'Oral', start: at(-400), end: at(-40), prescriber: 'Dr. Rohan Mehta', status: 'discontinued', reason: 'Strength changed to 1000 mg tablet', links: [] },
    ],
    allergies: [
      { id: 'al1', allergen: 'Penicillin', reaction: 'Urticaria and facial swelling', severity: 'severe', type: 'drug', recorded: at(-2900), source: 'Patient-reported, confirmed in 2019 admission' },
    ],
    immunizations: [
      { id: 'im1', vaccine: 'Influenza (quadrivalent)', date: at(-62), dose: 'Annual', lot: 'FLU-24-8812', by: 'Grace Thomas, RN', nextDue: at(303) },
      { id: 'im2', vaccine: 'Pneumococcal (PCV20)', date: at(-380), dose: 'Single dose', lot: 'PN-23-1104', by: 'Grace Thomas, RN' },
      { id: 'im3', vaccine: 'COVID-19 booster', date: at(-410), dose: 'Booster 3', lot: 'CV-23-0921', by: 'Kathmandu Metro vaccination site' },
      { id: 'im4', vaccine: 'Hepatitis B', date: at(-2200), dose: '3 of 3', by: 'Bir Hospital', nextDue: undefined },
      { id: 'im5', vaccine: 'Tetanus-diphtheria (Td)', date: at(-3300), dose: 'Booster', by: 'Bir Hospital', nextDue: at(-50) },
    ],
    vitals: vitalsSeries('u1'),
  }
  const rx = PRESCRIPTIONS.filter((x) => x.patientId === pid && x.status === 'active').flatMap((x) => x.items)
  return {
    problems: p.conditions.map((c, i) => ({ id: rid('pb'), name: c, icd: ICD[c] ?? 'Z00.00', status: i === 0 ? 'active' : 'chronic', onset: at(-400 - i * 300), links: [{ kind: 'note', label: 'Last consultation note' }] })),
    meds: rx.map((m) => ({ id: rid('md'), drug: `${m.drug} ${m.strength}`, dose: m.dose, freq: m.freq, route: 'Oral', start: at(-60), prescriber: provName(p.provider), status: 'active', links: [{ kind: 'rx', label: 'Active prescription' }] })),
    allergies: p.allergies.map((a) => { const [reaction, severity, type] = REACTIONS[a] ?? ['Rash', 'moderate', 'drug']; return { id: rid('al'), allergen: a, reaction, severity, type, recorded: at(-700), source: 'Patient-reported' } }),
    immunizations: p.age < 12
      ? [{ id: rid('im'), vaccine: 'MMR', date: at(-1500), dose: '2 of 2', by: 'Dr. Sita Karki' }, { id: rid('im'), vaccine: 'DTaP-IPV booster', date: at(-400), dose: 'Booster', by: 'Dr. Sita Karki', nextDue: at(1400) }, { id: rid('im'), vaccine: 'Typhoid conjugate', date: at(-90), dose: 'Single dose', by: 'Grace Thomas, RN', nextDue: at(1000) }]
      : [{ id: rid('im'), vaccine: 'Influenza (quadrivalent)', date: at(-80), dose: 'Annual', by: 'Grace Thomas, RN', nextDue: at(285) }, { id: rid('im'), vaccine: 'COVID-19 booster', date: at(-430), dose: 'Booster', by: 'Vaccination site' }],
    vitals: vitalsSeries(pid),
  }
}

const store = createStore<Record<string, Lists>>({})
function ensure(pid: string) { if (!store.get()[pid]) store.update((s) => { s[pid] = seed(pid) }) }
export function useClinicalLists(pid: string) {
  ensure(pid)
  return store.use()[pid] ?? seed(pid)
}
export function listsFor(pid: string) { ensure(pid); return store.get()[pid] }

async function mutate(pid: string, label: string, kind: 'problem' | 'allergy' | 'medication' | 'immunization' | 'vitals', fn: (l: Lists) => void) {
  ensure(pid)
  if (isOffline()) { store.update((s) => fn(s[pid])); enqueue({ kind, label, patientId: pid, priority: 'clinical' }); return }
  await lat()
  store.update((s) => fn(s[pid]))
  pushAudit({ cat: 'phi', action: label, resource: 'Clinical lists', outcome: 'modified', patientMrn: mrnOf(pid) })
}
export const addProblem = (pid: string, p: Omit<Problem, 'id' | 'links'>) => mutate(pid, `Problem added · ${p.name}`, 'problem', (l) => { l.problems.unshift({ ...p, id: rid('pb'), links: [] }) })
export const setProblemStatus = (pid: string, id: string, status: Problem['status']) => mutate(pid, `Problem ${status === 'resolved' ? 'resolved' : 'updated'}`, 'problem', (l) => { const x = l.problems.find((y) => y.id === id)!; x.status = status; x.resolved = status === 'resolved' ? new Date().toISOString() : undefined })
export const addAllergy = (pid: string, a: Omit<Allergy, 'id' | 'recorded'>) => mutate(pid, `Allergy recorded · ${a.allergen}`, 'allergy', (l) => { l.allergies.unshift({ ...a, id: rid('al'), recorded: new Date().toISOString() }) })
export const removeAllergy = (pid: string, id: string) => mutate(pid, 'Allergy entered in error', 'allergy', (l) => { l.allergies = l.allergies.filter((a) => a.id !== id) })
export const addImmunization = (pid: string, i: Omit<Immunization, 'id'>) => mutate(pid, `Immunisation recorded · ${i.vaccine}`, 'immunization', (l) => { l.immunizations.unshift({ ...i, id: rid('im') }) })
export const recordVitals = (pid: string, v: Omit<VitalRow, 'at'>) => mutate(pid, 'Vital signs recorded', 'vitals', (l) => { l.vitals.push({ ...v, at: new Date().toISOString() }) })
export const stopMedication = (pid: string, id: string, reason: string) => mutate(pid, 'Medication discontinued', 'medication', (l) => { const m = l.meds.find((x) => x.id === id)!; m.status = 'discontinued'; m.end = new Date().toISOString(); m.reason = reason })

// ---------------- Medication reconciliation ----------------
export interface RecItem { id: string; drug: string; detail: string; sources: { chart: boolean; patient: boolean; pharmacy: boolean; external: boolean }; issue?: string; suggestion: 'continue' | 'review' | 'add' | 'stop'; confidence: number }
/** AI compares the chart with what the patient reports taking, what pharmacies dispensed, and records received through the Health ID. */
export async function reconciliationSources(pid: string): Promise<RecItem[]> {
  await sleep(1500)
  const l = listsFor(pid)
  const active = l.meds.filter((m) => m.status === 'active')
  const items: RecItem[] = active.map((m, i) => ({
    id: m.id, drug: m.drug, detail: `${m.dose} · ${m.freq}`,
    sources: { chart: true, patient: true, pharmacy: true, external: i < 2 },
    suggestion: 'continue', confidence: 0.96,
  }))
  if (pid === 'u1') {
    items.push({ id: 'ext1', drug: 'Ibuprofen 400 mg', detail: 'As needed for knee pain · bought over the counter', sources: { chart: false, patient: true, pharmacy: false, external: false }, issue: 'NSAID reported by patient in pre-visit questionnaire. Avoid in heart failure: fluid retention and reduced diuretic effect.', suggestion: 'stop', confidence: 0.93 })
    items.push({ id: 'ext2', drug: 'Furosemide 40 mg', detail: 'Once daily · on 2024 discharge summary (Grande Hospital)', sources: { chart: false, patient: false, pharmacy: false, external: true }, issue: 'Listed on an external discharge summary received via Health ID but not on the current chart or dispensed in 9 months.', suggestion: 'review', confidence: 0.81 })
    const ator = items.find((x) => x.drug.startsWith('Atorvastatin'))
    if (ator) { ator.sources.pharmacy = true; ator.issue = 'Pharmacy dispensed a generic equivalent; same strength.'; ator.suggestion = 'continue' }
  }
  return items
}
export async function completeReconciliation(pid: string, decisions: Record<string, 'continue' | 'stop' | 'add' | 'ignore'>) {
  await lat(700, 1100)
  store.update((s) => {
    const l = s[pid]
    for (const [id, d] of Object.entries(decisions)) {
      const m = l.meds.find((x) => x.id === id)
      if (m && d === 'stop') { m.status = 'discontinued'; m.end = new Date().toISOString(); m.reason = 'Stopped at reconciliation' }
      if (id === 'ext2' && d === 'add') l.meds.unshift({ id: rid('md'), drug: 'Furosemide 40 mg', dose: '1 tablet', freq: 'Once daily', route: 'Oral', start: new Date().toISOString(), prescriber: DR, status: 'active', links: [{ kind: 'note', label: 'Added at reconciliation' }] })
      if (id === 'ext1' && d === 'stop') l.meds.push({ id: rid('md'), drug: 'Ibuprofen 400 mg (OTC)', dose: 'As needed', freq: 'PRN', route: 'Oral', start: at(-30), end: new Date().toISOString(), prescriber: 'Self (over the counter)', status: 'discontinued', reason: 'Advised to stop at reconciliation — NSAID in heart failure', links: [] })
    }
    l.reconciledAt = new Date().toISOString(); l.reconciledBy = DR
  })
  pushAudit({ cat: 'phi', action: 'Medication reconciliation completed', resource: `${Object.keys(decisions).length} items reviewed`, outcome: 'signed', patientMrn: mrnOf(pid) })
}

// ---------------- Drug safety (SRS 3.24) ----------------
export type AlertType = 'interaction' | 'allergy' | 'duplicate' | 'dose'
export interface SafetyAlert { id: string; type: AlertType; severity: 'major' | 'moderate' | 'minor'; title: string; detail: string; management: string; evidence: string; with?: string }
export const ALERT_TYPE_LABEL: Record<AlertType, string> = { interaction: 'Drug–drug interaction', allergy: 'Drug–allergy', duplicate: 'Duplicate therapy', dose: 'Dose range' }
export const SAFETY_SOURCE = { name: 'Clinical knowledge base', version: '2026.11', formulary: 'Nepal DDA registered medicines', updated: 'Updated 14 Nov 2026' }
export const OVERRIDE_REASONS = [
  'Benefit outweighs risk — will monitor',
  'Patient has tolerated this combination before',
  'Specialist recommendation',
  'Dose adjusted for renal function',
  'Allergy history not true allergy (intolerance only)',
]

const CLASS: Record<string, string> = {
  furosemide: 'loop', spironolactone: 'mra', bisoprolol: 'bb', 'sacubitril/valsartan': 'arni', dapagliflozin: 'sglt2', 'metformin xr': 'biguanide', metformin: 'biguanide',
  atorvastatin: 'statin', amlodipine: 'ccb', amoxicillin: 'penicillin', azithromycin: 'macrolide', 'potassium chloride': 'potassium', ibuprofen: 'nsaid',
  pantoprazole: 'ppi', omeprazole: 'ppi', levothyroxine: 'thyroid', 'salbutamol inhaler': 'saba', ramipril: 'acei', enalapril: 'acei', rosuvastatin: 'statin', clarithromycin: 'macrolide',
}
const MAX_DAILY: Record<string, [number, string]> = {
  atorvastatin: [80, 'mg'], metformin: [2550, 'mg'], 'metformin xr': [2000, 'mg'], bisoprolol: [10, 'mg'], amlodipine: [10, 'mg'], ibuprofen: [2400, 'mg'], furosemide: [600, 'mg'], spironolactone: [50, 'mg'], dapagliflozin: [10, 'mg'],
}
const FREQ_PER_DAY: Record<string, number> = { 'Once daily': 1, 'Once daily (morning)': 1, 'Twice daily': 2, 'Three times daily': 3, 'At bedtime': 1, 'As needed': 3 }
const TABS: Record<string, number> = { '½ tablet': 0.5, '1 tablet': 1, '2 tablets': 2, '1 capsule': 1, '2 puffs': 2, '5 mL': 1 }
const base = (d: string) => d.toLowerCase().replace(/\s+\d.*$/, '').trim()

export async function drugSafetyCheck(rx: { drug: string; strength: string; dose: string; freq: string }, ctx: { meds: string[]; allergies: string[]; egfr?: number; age: number }): Promise<SafetyAlert[]> {
  await sleep(1100 + Math.random() * 400)
  const d = base(rx.drug)
  const cls = CLASS[d]
  const meds = ctx.meds.map(base)
  const medCls = meds.map((m) => CLASS[m])
  const out: SafetyAlert[] = []
  const has = (c: string) => medCls.includes(c)
  const withName = (c: string) => ctx.meds.find((m) => CLASS[base(m)] === c) ?? ''

  // Allergy
  if (cls === 'penicillin' && ctx.allergies.some((a) => /penicillin/i.test(a)))
    out.push({ id: 'a1', type: 'allergy', severity: 'major', title: 'Penicillin allergy', with: 'Allergy list: Penicillin (severe, urticaria and facial swelling)', detail: 'Amoxicillin is a penicillin. The recorded reaction was severe.', management: 'Choose a non-beta-lactam alternative such as azithromycin or doxycycline.', evidence: 'Cross-reactivity 100% within class' })
  if (cls === 'nsaid' && ctx.allergies.some((a) => /aspirin/i.test(a)))
    out.push({ id: 'a2', type: 'allergy', severity: 'major', title: 'Aspirin-exacerbated respiratory disease', with: 'Allergy list: Aspirin (bronchospasm)', detail: 'NSAIDs can trigger bronchospasm in patients with aspirin sensitivity.', management: 'Use paracetamol for analgesia.', evidence: 'Well documented' })
  // Interactions
  if ((cls === 'potassium' || cls === 'mra') && (has('arni') || has('acei')))
    out.push({ id: 'i1', type: 'interaction', severity: 'major', title: 'Hyperkalaemia risk', with: withName(has('arni') ? 'arni' : 'acei'), detail: `Combined renin-angiotensin blockade with a potassium-raising agent. Latest potassium ${ctx.egfr && ctx.egfr < 65 ? '5.4' : '4.8'} mmol/L.`, management: 'If required, start at the lowest dose and check potassium and creatinine within 72 hours.', evidence: 'Major · established' })
  if (cls === 'nsaid' && (has('arni') || has('acei') || has('loop')))
    out.push({ id: 'i2', type: 'interaction', severity: 'major', title: 'NSAID with heart-failure therapy', with: withName(has('arni') ? 'arni' : has('acei') ? 'acei' : 'loop'), detail: 'NSAIDs cause sodium and fluid retention, blunt diuretic response and raise the risk of acute kidney injury when combined with RAAS blockade.', management: 'Avoid. Use paracetamol; consider topical NSAID for joint pain.', evidence: 'Major · established' })
  if (cls === 'loop' && has('sglt2'))
    out.push({ id: 'i3', type: 'interaction', severity: 'moderate', title: 'Additive volume depletion', with: withName('sglt2'), detail: 'SGLT2 inhibitor with a loop diuretic may cause postural hypotension and pre-renal kidney injury.', management: 'Start at a low dose, monitor weight, blood pressure and creatinine.', evidence: 'Moderate · probable' })
  if (cls === 'macrolide' && has('statin'))
    out.push({ id: 'i4', type: 'interaction', severity: d === 'clarithromycin' ? 'major' : 'minor', title: d === 'clarithromycin' ? 'Statin toxicity (CYP3A4)' : 'QT prolongation (low risk)', with: withName('statin'), detail: d === 'clarithromycin' ? 'Clarithromycin raises atorvastatin levels and the risk of myopathy.' : 'Baseline QTc 428 ms. No other QT-prolonging medicines.', management: d === 'clarithromycin' ? 'Pause the statin during the course or use azithromycin.' : 'No action needed; avoid adding other QT-prolonging drugs.', evidence: d === 'clarithromycin' ? 'Major · established' : 'Minor · theoretical' })
  // Duplicate therapy
  const dupCls = cls && ['bb', 'statin', 'arni', 'acei', 'ppi', 'sglt2', 'biguanide', 'ccb', 'loop'].includes(cls) ? cls : null
  if (dupCls && has(dupCls))
    out.push({ id: 'd1', type: 'duplicate', severity: dupCls === 'acei' || dupCls === 'arni' ? 'major' : 'moderate', title: 'Therapeutic duplication', with: withName(dupCls), detail: `${rx.drug} is in the same class as ${withName(dupCls)}, which is already active.`, management: 'Stop the existing medicine or choose a different class.', evidence: 'Duplicate class on active list' })
  if ((cls === 'acei' && has('arni')) || (cls === 'arni' && has('acei')))
    out.push({ id: 'd2', type: 'duplicate', severity: 'major', title: 'ACE inhibitor with sacubitril/valsartan', with: withName(cls === 'acei' ? 'arni' : 'acei'), detail: 'Contraindicated: risk of angioedema. A 36-hour washout is required between the two.', management: 'Do not co-prescribe.', evidence: 'Contraindicated' })
  // Dose range
  const max = MAX_DAILY[d]
  const mg = Number((rx.strength.match(/[\d.]+/) ?? ['0'])[0])
  const daily = mg * (TABS[rx.dose] ?? 1) * (FREQ_PER_DAY[rx.freq] ?? 1)
  if (max && daily > max[0])
    out.push({ id: 'r1', type: 'dose', severity: 'major', title: 'Above maximum daily dose', detail: `${daily} ${max[1]}/day prescribed. The usual maximum for ${rx.drug} is ${max[0]} ${max[1]}/day.`, management: `Reduce to ${max[0]} ${max[1]}/day or below.`, evidence: 'Product information' })
  else if (d.startsWith('metformin') && (ctx.egfr ?? 90) < 45 && daily > 1000)
    out.push({ id: 'r2', type: 'dose', severity: 'moderate', title: 'Renal dose adjustment', detail: `eGFR ${ctx.egfr}. Metformin above 1,000 mg/day is not advised below eGFR 45.`, management: 'Limit to 1,000 mg/day and recheck renal function in 3 months.', evidence: 'Renal dosing guidance' })
  return out.sort((a, b) => ['major', 'moderate', 'minor'].indexOf(a.severity) - ['major', 'moderate', 'minor'].indexOf(b.severity))
}

export function recordOverride(pid: string, drug: string, alert: SafetyAlert, reason: string, comment: string) {
  pushAudit({ cat: 'phi', action: `Safety alert overridden · ${ALERT_TYPE_LABEL[alert.type]} (${alert.severity})`, resource: `${drug} · ${alert.title}`, outcome: 'accepted', reason: comment ? `${reason} — ${comment}` : reason, patientMrn: mrnOf(pid) })
}

// ---------------- Care plans (SRS 3.30) ----------------
export type TaskKind = 'medication' | 'lifestyle' | 'monitoring' | 'follow-up'
export interface CareTask { id: string; title: string; kind: TaskKind; cadence: string; due: string; done: boolean; streak: number; adherence: number; history: boolean[] }
export interface CareGoal { id: string; label: string; target: string; current: string; progress: number; trend: 'up' | 'down' | 'flat' }
export interface CarePlan {
  id: string; title: string; linkedTo: { problem?: string; membership?: string }; owner: string; started: string; review: string
  goals: CareGoal[]; interventions: string[]; phases: { label: string; when: string; done: boolean }[]
  tasks: CareTask[]; adherence: { week: string; pct: number }[]; status: 'active' | 'paused'
}
const hist = (n: number, miss: number[]) => Array.from({ length: n }, (_, i) => !miss.includes(i))
function planFor(pid: string): CarePlan | null {
  const p = PATIENTS.find((x) => x.id === pid)
  if (!p) return null
  if (pid === 'u1') return {
    id: 'cp1', title: 'Heart failure self-care plan', linkedTo: { problem: 'Heart failure with reduced ejection fraction', membership: 'Heart Care Plus' }, owner: DR, started: at(-84), review: at(6), status: 'active',
    goals: [
      { id: 'g1', label: 'Daily weight within 1 kg of dry weight', target: '77.5–78.5 kg', current: '79.7 kg', progress: 58, trend: 'down' },
      { id: 'g2', label: 'Blood pressure under 130/80', target: '< 130/80', current: '128/78', progress: 92, trend: 'up' },
      { id: 'g3', label: 'Walk 30 minutes, 5 days a week', target: '150 min/week', current: '120 min/week', progress: 80, trend: 'up' },
      { id: 'g4', label: 'HbA1c under 7%', target: '< 7.0%', current: '7.4%', progress: 64, trend: 'flat' },
    ],
    interventions: ['Guideline-directed medical therapy, uptitrated monthly', 'Daily weight and blood pressure via remote monitoring', 'Fluid restriction 1.5 L/day and salt under 5 g/day', 'Cardiac rehabilitation, 12 sessions', 'Dietitian review every 3 months'],
    phases: [
      { label: 'Stabilise and educate', when: 'Weeks 1–4', done: true },
      { label: 'Uptitrate medicines', when: 'Weeks 5–12', done: true },
      { label: 'Cardiac rehabilitation', when: 'Weeks 13–24', done: false },
      { label: 'Maintenance and review', when: 'Month 6 onward', done: false },
    ],
    tasks: [
      { id: 't1', title: 'Take morning medicines', kind: 'medication', cadence: 'Daily · 8:00', due: at(0, '08:00'), done: true, streak: 23, adherence: 96, history: hist(14, [9]) },
      { id: 't2', title: 'Weigh yourself before breakfast', kind: 'monitoring', cadence: 'Daily · 7:30', due: at(0, '07:30'), done: true, streak: 12, adherence: 89, history: hist(14, [2, 6]) },
      { id: 't3', title: 'Evening medicines', kind: 'medication', cadence: 'Daily · 20:00', due: at(0, '20:00'), done: false, streak: 0, adherence: 86, history: hist(14, [4, 11, 13]) },
      { id: 't4', title: 'Walk 30 minutes', kind: 'lifestyle', cadence: '5× a week', due: at(0, '18:00'), done: false, streak: 3, adherence: 78, history: hist(14, [1, 5, 8]) },
      { id: 't5', title: 'Keep fluids under 1.5 L', kind: 'lifestyle', cadence: 'Daily', due: at(0, '21:00'), done: false, streak: 5, adherence: 71, history: hist(14, [0, 3, 7, 10]) },
      { id: 't6', title: 'Cardiac rehab session 4', kind: 'follow-up', cadence: 'Tue & Fri', due: at(1, '10:00'), done: false, streak: 0, adherence: 100, history: hist(3, []) },
    ],
    adherence: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8', 'W9', 'W10', 'W11', 'W12'].map((week, i) => ({ week, pct: Math.round(72 + i * 1.6 + Math.sin(i) * 4) })),
  }
  const cond = p.conditions[0] ?? 'General wellbeing'
  return {
    id: rid('cp'), title: `${cond.replace(/ —.*$/, '')} care plan`, linkedTo: { problem: cond, membership: p.membership }, owner: provName(p.provider), started: at(-40), review: at(20), status: 'active',
    goals: [
      { id: 'g1', label: 'Attend scheduled follow-ups', target: '100%', current: '100%', progress: 100, trend: 'flat' },
      { id: 'g2', label: 'Medication adherence', target: '> 90%', current: '88%', progress: 88, trend: 'up' },
    ],
    interventions: ['Regular follow-up with the assigned provider', 'Medicines as prescribed', 'Lifestyle advice with monthly check-in'],
    phases: [{ label: 'Assessment', when: 'Week 1', done: true }, { label: 'Treatment', when: 'Weeks 2–8', done: false }, { label: 'Review', when: 'Week 9', done: false }],
    tasks: [
      { id: 't1', title: 'Take prescribed medicines', kind: 'medication', cadence: 'Daily', due: at(0, '09:00'), done: false, streak: 6, adherence: 88, history: hist(14, [3, 9]) },
      { id: 't2', title: 'Log symptoms in the daily journal', kind: 'monitoring', cadence: 'Daily', due: at(0, '21:00'), done: false, streak: 2, adherence: 74, history: hist(14, [1, 4, 8, 12]) },
      { id: 't3', title: 'Follow-up visit', kind: 'follow-up', cadence: 'In 3 weeks', due: at(20, '10:00'), done: false, streak: 0, adherence: 100, history: [] },
    ],
    adherence: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'].map((week, i) => ({ week, pct: Math.round(78 + i * 2) })),
  }
}
const plans = createStore<Record<string, CarePlan | null>>({})
function ensurePlan(pid: string) { if (!(pid in plans.get())) plans.update((s) => { s[pid] = planFor(pid) }) }
export function useCarePlan(pid: string) { ensurePlan(pid); return plans.use()[pid] ?? null }
export async function toggleTask(pid: string, tid: string) {
  await sleep(250)
  plans.update((s) => { const t = s[pid]!.tasks.find((x) => x.id === tid)!; t.done = !t.done; t.streak += t.done ? 1 : -1; t.history[t.history.length - 1] = t.done })
}
export async function addTask(pid: string, t: Omit<CareTask, 'id' | 'done' | 'streak' | 'adherence' | 'history'>) {
  await lat()
  plans.update((s) => { s[pid]!.tasks.push({ ...t, id: rid('t'), done: false, streak: 0, adherence: 100, history: [] }) })
  pushAudit({ cat: 'phi', action: `Care plan task assigned · ${t.title}`, resource: 'Care plan', outcome: 'modified', patientMrn: mrnOf(pid) })
}
export async function nudgeTask(pid: string, tid: string) {
  await lat()
  const t = plans.get()[pid]?.tasks.find((x) => x.id === tid)
  return { channel: 'WhatsApp', task: t?.title ?? '' }
}
export async function setPlanStatus(pid: string, status: CarePlan['status']) {
  await lat()
  plans.update((s) => { s[pid]!.status = status })
}
