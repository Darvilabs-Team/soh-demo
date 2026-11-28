// Multi-modal 3D Body Digital Twin — correlation engine, wearables, lab ingestion & user logs.
// Everything runs locally in memory with realistic async latency so offline single-file builds work seamlessly.

import { useEffect, useState } from 'react'
import { DOCUMENTS, LABS, PATIENTS } from '../data'
import { sleep } from '../utils'

export type BodySex = 'M' | 'F'
export type OrganId = 'brain' | 'heart' | 'lungs' | 'liver' | 'kidneys' | 'gut' | 'joints' | 'vascular'
export type StressLevel = 'optimal' | 'watch' | 'elevated' | 'high'
export type InputSource = 'wearable' | 'lab' | 'log'

export interface OrganMeta {
  id: OrganId
  name: string
  system: string
  specialty: string
  icdHint: string
  baseline: number
  description: string
  patientSummary: Record<StressLevel, string>
  clinicalNote: Record<StressLevel, string>
  /** 3D camera target & organ anchor coordinates (y up, meters-ish scale centered around pelvis/torso) */
  pos: Record<BodySex, [number, number, number]>
  camOffset: [number, number, number]
}

export type LogDomain = 'food' | 'stress' | 'hydration' | 'sleep' | 'activity' | 'symptom'

export interface SignalFactor {
  id: string
  source: InputSource
  sourceLabel: string
  label: string
  detail: string
  organImpacts: Partial<Record<OrganId, number>>
  timestamp: string
  dayOffset: number // 0 = today, -14 = 14 days ago
  severity: 'info' | 'moderate' | 'high'
  /** Extended multi-domain healthcare log metadata */
  logDomain?: LogDomain
  metaChip?: string
  mealSlot?: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack'
  calories?: number
  sodiumMg?: number
  waterMl?: number
  stressScore?: number // 1-10
  mood?: number // 1-5 (1=stressed, 5=great)
  sleepHrs?: number
  activeMin?: number
}

export type LinkedFeatureId = 'twin' | 'health' | 'triage' | 'careteam'
export type DeviceIconKind = 'watch' | 'bp-scale' | 'band' | 'ring' | 'cgm'

export interface WearableDevice {
  id: string
  name: string
  brand: string
  category: string
  iconKind: DeviceIconKind
  protocol: string
  syncMode: string
  connected: boolean
  lastSync: string
  battery: number
  linkedFeatures: LinkedFeatureId[]
  permissions: { id: string; label: string; enabled: boolean }[]
  metrics: { label: string; value: string; delta?: string; status: 'normal' | 'watch' | 'alert' }[]
  /** Signals injected into the correlation engine when connected */
  signals: SignalFactor[]
}

export interface LabReportRecord {
  id: string
  title: string
  labName: string
  date: string
  uploadedAt: string
  biomarkers: { name: string; value: string; range: string; flag: 'normal' | 'high' | 'low'; organ: OrganId; impact: number }[]
  signals: SignalFactor[]
}

export interface OrganScore {
  id: OrganId
  meta: OrganMeta
  score: number // 0-100
  level: StressLevel
  factors: {
    id: string
    source: InputSource
    sourceLabel: string
    label: string
    detail: string
    impact: number
    timestamp: string
    severity: 'info' | 'moderate' | 'high'
  }[]
}

export interface SystemicPathway {
  id: string
  name: string
  from: OrganId
  to: OrganId
  via?: OrganId
  strength: number // 0-1
  summary: string
  clinicalMechanism: string
}

export const ORGANS: Record<OrganId, OrganMeta> = {
  brain: {
    id: 'brain',
    name: 'Brain & Autonomic CNS',
    system: 'Neurological & Stress Axis',
    specialty: 'Neurology',
    icdHint: 'G47.00 · Autonomic / Sleep Strain',
    baseline: 18,
    description: 'Tracks sympathetic stress load, HRV recovery, sleep architecture, and neurological symptoms.',
    patientSummary: {
      optimal: 'Nervous system recovery and sleep patterns look balanced.',
      watch: 'Mild stress load detected — prioritising restorative sleep can help reset recovery.',
      elevated: 'Elevated autonomic stress from sleep debt and lowered HRV.',
      high: 'High neurological & stress strain — consider pacing, hydration, and clinician check-in.',
    },
    clinicalNote: {
      optimal: 'Autonomic tone and sleep metrics within expected range.',
      watch: 'Mild sympathetic predominance; monitor HRV trend and headache frequency.',
      elevated: 'Reduced HRV with sleep fragmentation; evaluate stress triggers and nocturnal symptoms.',
      high: 'Significant sympathetic overdrive + neurological symptom cluster; review medications and sleep apnea risk.',
    },
    pos: { M: [0.003, 0.83, 0.01], F: [0.0, 0.748, -0.01] },
    camOffset: [0.22, 0.81, 0.68],
  },
  heart: {
    id: 'heart',
    name: 'Heart & Cardiovascular',
    system: 'Cardiovascular',
    specialty: 'Cardiology',
    icdHint: 'I50.22 · Cardiac Workload / Strain',
    baseline: 22,
    description: 'Correlates resting heart rate, blood pressure, NT-proBNP, fluid retention, and chest symptoms.',
    patientSummary: {
      optimal: 'Heart rate, blood pressure, and cardiac markers are steady.',
      watch: 'Slight rise in heart workload — keep logging daily readings.',
      elevated: 'Noticeable cardiac strain linked to fluid and heart-rate trends. Share with your cardiologist.',
      high: 'High cardiovascular strain across multiple signals. Prompt clinician review is recommended.',
    },
    clinicalNote: {
      optimal: 'Hemodynamics and cardiac biomarkers stable at baseline.',
      watch: 'Early upward drift in resting HR / BP; reinforce sodium and fluid adherence.',
      elevated: 'Multi-modal decompensation signal (HR + biomarker + fluid). Consider diuretic titration.',
      high: 'High-risk cardiac strain convergence; evaluate urgently for volume overload or ischemia.',
    },
    pos: { M: [0.032, 0.477, 0.045], F: [0.044, 0.408, 0.005] },
    camOffset: [0.22, 0.47, 0.64],
  },
  lungs: {
    id: 'lungs',
    name: 'Lungs & Respiratory',
    system: 'Pulmonary',
    specialty: 'Pulmonology',
    icdHint: 'R06.02 · Respiratory Load',
    baseline: 14,
    description: 'Integrates SpO₂, respiratory rate, exertional breathlessness, and cardiopulmonary congestion.',
    patientSummary: {
      optimal: 'Oxygen levels and breathing rate are in a healthy range.',
      watch: 'Minor breathing or oxygen dip noted — watch for exertional shortness of breath.',
      elevated: 'Respiratory workload is elevated; may relate to fluid congestion or airway irritation.',
      high: 'Significant respiratory strain. If breathing feels laboured at rest, seek prompt care.',
    },
    clinicalNote: {
      optimal: 'SpO₂ and respiratory rate within normal baseline.',
      watch: 'Mild nocturnal SpO₂ dip or exertional dyspnea reported.',
      elevated: 'Pulmonary congestion / airway strain suspected; correlate with cardiac volume status.',
      high: 'Hypoxemia or acute dyspnea signal; assess urgently and review chest imaging/diuresis.',
    },
    pos: { M: [-0.07, 0.535, 0.015], F: [-0.068, 0.468, -0.02] },
    camOffset: [-0.26, 0.52, 0.78],
  },
  liver: {
    id: 'liver',
    name: 'Liver & Metabolic',
    system: 'Hepatic & Endocrine',
    specialty: 'Internal Medicine',
    icdHint: 'E11.65 / R74.01 · Metabolic Load',
    baseline: 16,
    description: 'Links HbA1c, liver enzymes (ALT/AST), fasting glucose, and fatigue/metabolic stress.',
    patientSummary: {
      optimal: 'Metabolic and liver markers look well balanced.',
      watch: 'Blood sugar or metabolic markers are slightly above target.',
      elevated: 'Metabolic strain detected — HbA1c and/or liver enzymes need attention at your next visit.',
      high: 'High hepatic/metabolic stress; review medications, glucose control, and lab follow-up.',
    },
    clinicalNote: {
      optimal: 'Glycemic and hepatic panel within target.',
      watch: 'Suboptimal glycemic trend (HbA1c drift); reinforce lifestyle & medication adherence.',
      elevated: 'Combined glycemic/hepatic enzyme elevation; assess NAFLD, alcohol, and statin tolerance.',
      high: 'Marked transaminitis or uncontrolled hyperglycemia; order repeat LFTs and medication review.',
    },
    pos: { M: [-0.058, 0.368, 0.025], F: [-0.055, 0.299, -0.01] },
    camOffset: [-0.26, 0.36, 0.72],
  },
  kidneys: {
    id: 'kidneys',
    name: 'Kidneys & Fluid Balance',
    system: 'Renal',
    specialty: 'Nephrology',
    icdHint: 'N18.31 · Cardiorenal Load',
    baseline: 16,
    description: 'Tracks eGFR, creatinine, potassium, rapid weight shifts, and diuretic responsiveness.',
    patientSummary: {
      optimal: 'Kidney filtration and fluid balance look stable.',
      watch: 'Mild fluid retention signal — stay consistent with daily weigh-ins.',
      elevated: 'Kidneys are working harder to manage fluid balance. Keep your lab follow-up.',
      high: 'High renal/fluid strain — check electrolytes and renal panel promptly.',
    },
    clinicalNote: {
      optimal: 'Renal function stable; no acute volume shift.',
      watch: 'Mild fluid retention or borderline eGFR; monitor creatinine after any diuretic change.',
      elevated: 'Cardiorenal stress pattern: volume gain + baseline CKD risk. Order BMP within 48–72h.',
      high: 'Acute-on-chronic renal strain risk; hold nephrotoxins and check BMP/K+ urgently.',
    },
    pos: { M: [0.072, 0.292, -0.024], F: [0.075, 0.238, -0.095] },
    camOffset: [0.34, 0.27, 0.72],
  },
  gut: {
    id: 'gut',
    name: 'GI & Digestive',
    system: 'Gastrointestinal',
    specialty: 'Gastroenterology',
    icdHint: 'K30 · GI & Inflammatory Axis',
    baseline: 12,
    description: 'Captures digestive discomfort, nausea, inflammatory markers (CRP), and hydration logs.',
    patientSummary: {
      optimal: 'Digestive health and inflammatory markers look calm.',
      watch: 'Mild digestive discomfort or low hydration logged.',
      elevated: 'Ongoing GI symptoms or systemic inflammation — discuss diet and medications with your doctor.',
      high: 'High GI distress logged; clinician evaluation advised to rule out medication irritation.',
    },
    clinicalNote: {
      optimal: 'No active GI distress or inflammatory signal.',
      watch: 'Mild dyspepsia/nausea; review NSAID/aspirin or metformin tolerance.',
      elevated: 'Persistent GI symptoms with elevated CRP; evaluate mucosal irritation or infection.',
      high: 'Severe GI symptom burden; assess for acute abdomen or drug-induced injury.',
    },
    pos: { M: [0.016, 0.175, 0.045], F: [0.005, 0.105, 0.018] },
    camOffset: [0.22, 0.16, 0.76],
  },
  joints: {
    id: 'joints',
    name: 'Musculoskeletal & Joints',
    system: 'Orthopaedic & Recovery',
    specialty: 'Orthopaedics',
    icdHint: 'M25.56 · Joint & Mobility Load',
    baseline: 15,
    description: 'Correlates daily step count drops, stiffness/pain logs, and inflammatory markers.',
    patientSummary: {
      optimal: 'Mobility and joint recovery look strong.',
      watch: 'Activity dipped slightly or mild stiffness was logged — gentle stretching helps.',
      elevated: 'Joint discomfort is limiting daily movement. Consider physiotherapy or an orthopaedic check.',
      high: 'High musculoskeletal strain affecting mobility; rest and clinical review recommended.',
    },
    clinicalNote: {
      optimal: 'Activity volume and joint comfort at baseline.',
      watch: 'Reduced step count with mild arthralgia; encourage low-impact mobility.',
      elevated: 'Functional mobility drop linked to joint pain/inflammation; review OA management.',
      high: 'Significant joint limitation; evaluate for acute flare, effusion, or injury.',
    },
    pos: { M: [-0.135, -0.41, -0.02], F: [-0.125, -0.39, -0.04] },
    camOffset: [-0.32, -0.32, 1.05],
  },
  vascular: {
    id: 'vascular',
    name: 'Lower Limbs & Vascular',
    system: 'Peripheral Vascular',
    specialty: 'Cardiology',
    icdHint: 'R60.0 · Peripheral Edema / Vascular',
    baseline: 14,
    description: 'Connects ankle swelling logs, rapid fluid weight gain, and peripheral circulation.',
    patientSummary: {
      optimal: 'Circulation in your legs and ankles looks healthy.',
      watch: 'Mild swelling or heaviness noted — elevate legs when resting.',
      elevated: 'Fluid build-up in the lower limbs detected alongside weight/heart signals.',
      high: 'Marked peripheral swelling / vascular strain — prompt review with your care team advised.',
    },
    clinicalNote: {
      optimal: 'No peripheral edema or vascular insufficiency signals.',
      watch: 'Trace dependent edema reported; correlate with daily weight log.',
      elevated: 'Bilateral ankle edema + weight gain consistent with systemic venous congestion.',
      high: 'Significant peripheral edema/vascular compromise; assess for DVT vs. decompensated HF.',
    },
    pos: { M: [0.085, -0.62, -0.01], F: [0.08, -0.58, -0.03] },
    camOffset: [0.34, -0.35, 1.18],
  },
}

export const ORGAN_LIST: OrganId[] = ['brain', 'heart', 'lungs', 'liver', 'kidneys', 'gut', 'joints', 'vascular']

export function stressLevel(score: number): StressLevel {
  if (score >= 75) return 'high'
  if (score >= 55) return 'elevated'
  if (score >= 30) return 'watch'
  return 'optimal'
}

// ---------------- Sample Lab Reports (for 1-click upload or drag-drop demo) ----------------
export const SAMPLE_LAB_TEMPLATES: Omit<LabReportRecord, 'id' | 'uploadedAt'>[] = [
  {
    title: 'Cardiac & Metabolic Panel',
    labName: 'Meridian Central Diagnostics',
    date: '2 days ago',
    biomarkers: [
      { name: 'NT-proBNP', value: '640 pg/mL', range: '< 125', flag: 'high', organ: 'heart', impact: 24 },
      { name: 'HbA1c', value: '7.4 %', range: '< 7.0', flag: 'high', organ: 'liver', impact: 20 },
      { name: 'eGFR', value: '74 mL/min', range: '> 60', flag: 'normal', organ: 'kidneys', impact: 0 },
      { name: 'Potassium (K+)', value: '4.8 mmol/L', range: '3.5–5.1', flag: 'normal', organ: 'kidneys', impact: 0 },
    ],
    signals: [
      {
        id: 'lab-bnp',
        source: 'lab',
        sourceLabel: 'Lab Report · Cardiac Panel',
        label: 'NT-proBNP elevated (640 pg/mL)',
        detail: 'Cardiac wall-stress biomarker is 5× upper reference limit, indicating increased ventricular workload.',
        organImpacts: { heart: 24, lungs: 10, vascular: 8 },
        timestamp: '7 days ago',
        dayOffset: -2,
        severity: 'high',
      },
      {
        id: 'lab-hba1c',
        source: 'lab',
        sourceLabel: 'Lab Report · Metabolic Panel',
        label: 'HbA1c above target (7.4%)',
        detail: '3-month glycemic average slightly elevated; adds microvascular and hepatic metabolic load.',
        organImpacts: { liver: 22, vascular: 6 },
        timestamp: '7 days ago',
        dayOffset: -2,
        severity: 'moderate',
      },
    ],
  },
  {
    title: 'Liver, Lipid & Thyroid Panel',
    labName: 'SRL / National Diagnostics',
    date: 'Just uploaded',
    biomarkers: [
      { name: 'ALT (SGPT)', value: '68 U/L', range: '7–56', flag: 'high', organ: 'liver', impact: 22 },
      { name: 'hs-CRP', value: '5.4 mg/L', range: '< 3.0', flag: 'high', organ: 'joints', impact: 16 },
      { name: 'TSH', value: '5.8 mIU/L', range: '0.4–4.5', flag: 'high', organ: 'brain', impact: 14 },
      { name: 'LDL Cholesterol', value: '142 mg/dL', range: '< 100', flag: 'high', organ: 'heart', impact: 12 },
    ],
    signals: [
      {
        id: 'lab-alt',
        source: 'lab',
        sourceLabel: 'Lab Report · Liver & Lipid',
        label: 'ALT mildly elevated (68 U/L)',
        detail: 'Indicates mild hepatic enzyme strain; correlate with metabolic load and statin therapy.',
        organImpacts: { liver: 24, gut: 8 },
        timestamp: 'Just now',
        dayOffset: 0,
        severity: 'moderate',
      },
      {
        id: 'lab-crp',
        source: 'lab',
        sourceLabel: 'Lab Report · Inflammatory',
        label: 'hs-CRP elevated (5.4 mg/L)',
        detail: 'Systemic low-grade inflammation affecting vascular endothelium and joint recovery.',
        organImpacts: { joints: 18, heart: 10, gut: 10 },
        timestamp: 'Just now',
        dayOffset: 0,
        severity: 'moderate',
      },
      {
        id: 'lab-tsh',
        source: 'lab',
        sourceLabel: 'Lab Report · Thyroid',
        label: 'TSH elevated (5.8 mIU/L)',
        detail: 'Subclinical hypothyroid pattern contributing to fatigue and slower metabolic recovery.',
        organImpacts: { brain: 14, liver: 8 },
        timestamp: 'Just now',
        dayOffset: 0,
        severity: 'moderate',
      },
    ],
  },
  {
    title: 'Pulmonary & Complete Blood Count',
    labName: 'City Clinical Labs',
    date: 'Just uploaded',
    biomarkers: [
      { name: 'Hemoglobin', value: '11.2 g/dL', range: '12.5–16.5', flag: 'low', organ: 'lungs', impact: 16 },
      { name: 'Ferritin', value: '18 ng/mL', range: '30–300', flag: 'low', organ: 'brain', impact: 14 },
      { name: 'WBC Count', value: '11.8 ×10⁹/L', range: '4.0–11.0', flag: 'high', organ: 'lungs', impact: 15 },
    ],
    signals: [
      {
        id: 'lab-hb',
        source: 'lab',
        sourceLabel: 'Lab Report · CBC',
        label: 'Low Hemoglobin (11.2 g/dL) & Ferritin',
        detail: 'Reduced oxygen-carrying capacity increases cardiopulmonary effort and causes fatigue.',
        organImpacts: { lungs: 18, heart: 12, brain: 16 },
        timestamp: 'Just now',
        dayOffset: 0,
        severity: 'moderate',
      },
    ],
  },
]

// ---------------- Quick User Log & Complete Healthcare Presets ----------------
export interface LogPreset {
  id: string
  label: string
  category: 'Symptom' | 'Lifestyle' | 'Pain' | 'Vitals' | 'Food' | 'Stress' | 'Sleep' | 'Activity'
  domain?: LogDomain
  defaultSeverity: number
  detail: string
  impacts: Partial<Record<OrganId, number>>
}

export interface FoodPreset {
  id: string
  name: string
  slot: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack'
  calories: number
  sodiumMg: number
  glycemic: 'Low' | 'Moderate' | 'High'
  detail: string
  impacts: Partial<Record<OrganId, number>>
}

export const FOOD_PRESETS: FoodPreset[] = [
  {
    id: 'momo-achar',
    name: 'Spiced momos, achar & salted soup',
    slot: 'Lunch',
    calories: 760,
    sodiumMg: 1180,
    glycemic: 'High',
    detail: 'High dietary sodium (>1,100 mg) promotes fluid retention & raises cardiac preload.',
    impacts: { kidneys: 14, heart: 12, vascular: 10 },
  },
  {
    id: 'dal-bhat-balanced',
    name: 'Home dal, brown rice, saag & grilled fish',
    slot: 'Lunch',
    calories: 520,
    sodiumMg: 280,
    glycemic: 'Low',
    detail: 'Low-sodium, potassium-rich whole meal supports blood pressure & glycemic balance.',
    impacts: { heart: -6, liver: -6, gut: -4 },
  },
  {
    id: 'oats-berries',
    name: 'Oats porridge, walnuts & berries',
    slot: 'Breakfast',
    calories: 340,
    sodiumMg: 120,
    glycemic: 'Low',
    detail: 'Soluble beta-glucan fiber & omega-3s support lipid & endothelial health.',
    impacts: { heart: -5, gut: -5 },
  },
  {
    id: 'chai-samosa',
    name: 'Sweetened masala chai & 2 samosas',
    slot: 'Snack',
    calories: 490,
    sodiumMg: 640,
    glycemic: 'High',
    detail: 'Refined carbohydrates + trans/saturated fats trigger post-meal glucose & hepatic load.',
    impacts: { liver: 14, gut: 10, vascular: 6 },
  },
  {
    id: 'late-biryani',
    name: 'Late heavy mutton biryani & raita',
    slot: 'Dinner',
    calories: 890,
    sodiumMg: 1260,
    glycemic: 'High',
    detail: 'Late high-sodium, calorie-dense meal increases nocturnal reflux, HR & fluid retention.',
    impacts: { gut: 16, heart: 12, liver: 12, kidneys: 10 },
  },
  {
    id: 'soup-salad',
    name: 'Low-salt lentil soup & steamed vegetables',
    slot: 'Dinner',
    calories: 380,
    sodiumMg: 210,
    glycemic: 'Low',
    detail: 'Light, low-sodium evening meal eases overnight digestive & cardiorenal workload.',
    impacts: { gut: -5, kidneys: -5, heart: -4 },
  },
]

export const STRESS_TRIGGERS = [
  'Work deadline',
  'Health worry',
  'Poor sleep',
  'Family / caregiving',
  'Traffic & noise',
  'Financial stress',
  '10-min calm breathing',
  'Evening meditation',
]

export const LOG_PRESETS: LogPreset[] = [
  { id: 'ankle', label: 'Ankle / leg swelling', category: 'Symptom', domain: 'symptom', defaultSeverity: 7, detail: 'Pitting edema around both ankles by evening.', impacts: { vascular: 28, heart: 14, kidneys: 14 } },
  { id: 'chest', label: 'Chest tightness on exertion', category: 'Symptom', domain: 'symptom', defaultSeverity: 8, detail: 'Mild chest pressure walking up one flight of stairs.', impacts: { heart: 28, lungs: 14 } },
  { id: 'breath', label: 'Shortness of breath', category: 'Symptom', domain: 'symptom', defaultSeverity: 7, detail: 'Needed an extra pillow to sleep comfortably last night.', impacts: { lungs: 28, heart: 18 } },
  { id: 'sleep', label: 'Poor sleep (4.5 hrs)', category: 'Sleep', domain: 'sleep', defaultSeverity: 6, detail: 'Woke up twice; feeling unrested with morning fatigue.', impacts: { brain: 24, heart: 10, liver: 6 } },
  { id: 'stress', label: 'High work / mental stress', category: 'Stress', domain: 'stress', defaultSeverity: 7, detail: 'Sustained tension, racing thoughts, and elevated evening pulse.', impacts: { brain: 26, heart: 12, gut: 12 } },
  { id: 'knee', label: 'Knee / joint stiffness', category: 'Pain', domain: 'symptom', defaultSeverity: 6, detail: 'Aching right knee after sitting; reduced walking pace.', impacts: { joints: 30, vascular: 6 } },
  { id: 'stomach', label: 'Stomach bloating / nausea', category: 'Symptom', domain: 'symptom', defaultSeverity: 5, detail: 'Upper abdominal fullness after meals.', impacts: { gut: 28, liver: 10 } },
  { id: 'headache', label: 'Throbbing headache', category: 'Pain', domain: 'symptom', defaultSeverity: 6, detail: 'Frontal headache with mild dizziness on standing.', impacts: { brain: 24, heart: 8 } },
]

// ---------------- Initial Session Store ----------------
export interface TwinStore {
  devices: WearableDevice[]
  labs: LabReportRecord[]
  logs: SignalFactor[]
  clinicianValidated: Record<string, { by: string; at: string; note: string }>
}

function createInitialStore(): TwinStore {
  return {
    devices: [
      {
        id: 'apple-watch',
        name: 'Apple Watch Series 10',
        brand: 'Apple Health',
        category: 'Smartwatch · Continuous',
        iconKind: 'watch',
        protocol: 'Apple HealthKit · OAuth',
        syncMode: 'Continuous background',
        connected: true,
        lastSync: '4 min ago',
        battery: 82,
        linkedFeatures: ['twin', 'health', 'triage', 'careteam'],
        permissions: [
          { id: 'hr', label: 'Resting & active heart rate', enabled: true },
          { id: 'hrv', label: 'Heart-rate variability (SDNN)', enabled: true },
          { id: 'spo2', label: 'Blood oxygen (SpO₂)', enabled: true },
          { id: 'steps', label: 'Steps & daily mobility', enabled: true },
        ],
        metrics: [
          { label: 'Resting HR', value: '84 bpm', delta: '+10 bpm', status: 'alert' },
          { label: 'HRV (SDNN)', value: '28 ms', delta: '-14 ms', status: 'watch' },
          { label: 'Blood Oxygen', value: '94%', delta: '-3%', status: 'watch' },
          { label: 'Daily Steps', value: '2,840', delta: '-45%', status: 'watch' },
        ],
        signals: [
          {
            id: 'aw-rhr',
            source: 'wearable',
            sourceLabel: 'Apple Watch Series 10',
            label: 'Resting HR rose +10 bpm (74 → 84 bpm)',
            detail: '7-day nocturnal resting heart rate drift signals increased cardiac & autonomic workload.',
            organImpacts: { heart: 20, brain: 12 },
            timestamp: '4 min ago',
            dayOffset: -1,
            severity: 'high',
          },
          {
            id: 'aw-hrv',
            source: 'wearable',
            sourceLabel: 'Apple Watch Series 10',
            label: 'HRV suppressed (28 ms, -33% vs baseline)',
            detail: 'Low heart-rate variability indicates sustained sympathetic nervous system stress.',
            organImpacts: { brain: 22, heart: 8 },
            timestamp: '4 min ago',
            dayOffset: -3,
            severity: 'moderate',
          },
          {
            id: 'aw-steps',
            source: 'wearable',
            sourceLabel: 'Apple Watch Series 10',
            label: 'Mobility drop (2,840 steps/day)',
            detail: '42% drop in daily ambulation over the past 5 days.',
            organImpacts: { joints: 16, vascular: 10 },
            timestamp: '4 min ago',
            dayOffset: -4,
            severity: 'moderate',
          },
        ],
      },
      {
        id: 'omron-scale',
        name: 'Omron BP & Smart Scale',
        brand: 'Bluetooth BLE',
        category: 'Vitals & Fluid Monitor',
        iconKind: 'bp-scale',
        protocol: 'Bluetooth BLE 5.3',
        syncMode: 'Auto on measurement',
        connected: true,
        lastSync: '22 min ago',
        battery: 91,
        linkedFeatures: ['twin', 'health', 'triage', 'careteam'],
        permissions: [
          { id: 'weight', label: 'Body weight & 48h fluid delta', enabled: true },
          { id: 'bp', label: 'Systolic & diastolic blood pressure', enabled: true },
          { id: 'pulse', label: 'Cuff pulse & irregular beat flag', enabled: true },
        ],
        metrics: [
          { label: 'Weight (5d)', value: '80.3 kg', delta: '+2.1 kg', status: 'alert' },
          { label: 'Blood Pressure', value: '146/92', delta: '+14 mmHg', status: 'alert' },
        ],
        signals: [
          {
            id: 'om-weight',
            source: 'wearable',
            sourceLabel: 'Omron Smart Scale',
            label: 'Weight gain +2.1 kg in 5 days (80.3 kg)',
            detail: 'Exceeds fluid-retention threshold (+1.5 kg) — primary cardiorenal congestion signal.',
            organImpacts: { heart: 22, kidneys: 24, vascular: 22, lungs: 12 },
            timestamp: '22 min ago',
            dayOffset: 0,
            severity: 'high',
          },
          {
            id: 'om-bp',
            source: 'wearable',
            sourceLabel: 'Omron Bluetooth BP',
            label: 'Elevated blood pressure (146/92 mmHg)',
            detail: 'Morning systolic pressure above 140 mmHg target; increases cardiac afterload.',
            organImpacts: { heart: 14, kidneys: 10, brain: 8 },
            timestamp: '22 min ago',
            dayOffset: -1,
            severity: 'moderate',
          },
        ],
      },
      {
        id: 'fitbit',
        name: 'Fitbit Charge 6',
        brand: 'Google Health Connect',
        category: 'Sleep & Recovery Band',
        iconKind: 'band',
        protocol: 'Google Health Connect',
        syncMode: 'Every 15 min',
        connected: false,
        lastSync: 'Not connected',
        battery: 76,
        linkedFeatures: ['twin', 'health', 'triage'],
        permissions: [
          { id: 'sleep', label: 'Sleep stages & sleep score', enabled: true },
          { id: 'resp', label: 'Nocturnal respiratory rate', enabled: true },
          { id: 'azm', label: 'Active zone minutes', enabled: true },
        ],
        metrics: [
          { label: 'Sleep Score', value: '61 / 100', delta: '-18 pts', status: 'watch' },
          { label: 'Resp. Rate', value: '19 /min', delta: '+3 /min', status: 'watch' },
        ],
        signals: [
          {
            id: 'fb-sleep',
            source: 'wearable',
            sourceLabel: 'Fitbit Charge 6',
            label: 'Sleep fragmentation (5h 10m · Score 61)',
            detail: 'Reduced deep sleep and elevated nocturnal breathing rate (19/min).',
            organImpacts: { brain: 20, lungs: 14 },
            timestamp: 'Synced just now',
            dayOffset: 0,
            severity: 'moderate',
          },
        ],
      },
      {
        id: 'oura',
        name: 'Oura Ring Gen 4',
        brand: 'Oura Cloud',
        category: 'Temp & Readiness Ring',
        iconKind: 'ring',
        protocol: 'Oura Cloud API v2',
        syncMode: 'Morning & background',
        connected: false,
        lastSync: 'Not connected',
        battery: 88,
        linkedFeatures: ['twin', 'health', 'triage'],
        permissions: [
          { id: 'temp', label: 'Nocturnal skin temperature trend', enabled: true },
          { id: 'readiness', label: 'Autonomic readiness & recovery', enabled: true },
        ],
        metrics: [
          { label: 'Skin Temp', value: '+0.6 °C', delta: 'Elevated', status: 'watch' },
          { label: 'Readiness', value: '54 / 100', delta: 'Low', status: 'alert' },
        ],
        signals: [
          {
            id: 'oura-temp',
            source: 'wearable',
            sourceLabel: 'Oura Ring Gen 4',
            label: 'Nocturnal skin temp +0.6 °C & low readiness',
            detail: 'Early physiological strain marker suggesting systemic inflammation or immune activation.',
            organImpacts: { brain: 14, gut: 12, joints: 14 },
            timestamp: 'Synced just now',
            dayOffset: 0,
            severity: 'moderate',
          },
        ],
      },
      {
        id: 'dexcom-g7',
        name: 'Dexcom G7 CGM',
        brand: 'Dexcom Share',
        category: 'Continuous Glucose Sensor',
        iconKind: 'cgm',
        protocol: 'BLE · Dexcom Share',
        syncMode: 'Every 5 min',
        connected: false,
        lastSync: 'Not connected',
        battery: 94,
        linkedFeatures: ['twin', 'health', 'careteam'],
        permissions: [
          { id: 'glucose', label: '5-minute interstitial glucose', enabled: true },
          { id: 'tir', label: 'Time-in-range & post-meal spikes', enabled: true },
        ],
        metrics: [
          { label: 'Current Glucose', value: '168 mg/dL', delta: '+24 mg/dL', status: 'watch' },
          { label: 'Time in Range', value: '64%', delta: '-11%', status: 'watch' },
        ],
        signals: [
          {
            id: 'cgm-spike',
            source: 'wearable',
            sourceLabel: 'Dexcom G7 CGM',
            label: 'Post-prandial glycemic excursions (64% TIR)',
            detail: 'Afternoon glucose peaks up to 196 mg/dL increase hepatic & microvascular metabolic load.',
            organImpacts: { liver: 18, kidneys: 10, vascular: 8 },
            timestamp: 'Synced just now',
            dayOffset: 0,
            severity: 'moderate',
          },
        ],
      },
    ],
    labs: [
      {
        id: 'lab-init-1',
        uploadedAt: '2 days ago',
        ...SAMPLE_LAB_TEMPLATES[0],
      },
    ],
    logs: [
      {
        id: 'log-food-lunch',
        source: 'log',
        sourceLabel: 'Food Log · Lunch',
        logDomain: 'food',
        mealSlot: 'Lunch',
        calories: 760,
        sodiumMg: 1180,
        metaChip: '760 kcal · 1,180 mg Na',
        label: 'Spiced momos, achar & salted soup',
        detail: 'High sodium lunch (1,180 mg Na) — exceeds single-meal cardiac fluid-management target.',
        organImpacts: { kidneys: 12, heart: 10, vascular: 8 },
        timestamp: 'Today, 1:20 PM',
        dayOffset: 0,
        severity: 'high',
      },
      {
        id: 'log-stress-pm',
        source: 'log',
        sourceLabel: 'Stress & Mood Check-in',
        logDomain: 'stress',
        stressScore: 7,
        mood: 2,
        metaChip: 'Stress 7/10 · 😕 Tense',
        label: 'High afternoon stress (7/10 · Health & work)',
        detail: 'Sustained mental tension and racing thoughts; elevates sympathetic tone.',
        organImpacts: { brain: 16, heart: 8, gut: 6 },
        timestamp: 'Today, 11:45 AM',
        dayOffset: 0,
        severity: 'moderate',
      },
      {
        id: 'log-water-mid',
        source: 'log',
        sourceLabel: 'Hydration Log',
        logDomain: 'hydration',
        waterMl: 1000,
        metaChip: '1,000 mL water',
        label: 'Morning & midday water intake (4 glasses)',
        detail: 'Paced hydration within 1,750 mL daily cardiac fluid allowance.',
        organImpacts: { kidneys: -3 },
        timestamp: 'Today, 11:00 AM',
        dayOffset: 0,
        severity: 'info',
      },
      {
        id: 'log-food-bfast',
        source: 'log',
        sourceLabel: 'Food Log · Breakfast',
        logDomain: 'food',
        mealSlot: 'Breakfast',
        calories: 340,
        sodiumMg: 120,
        metaChip: '340 kcal · 120 mg Na',
        label: 'Oats porridge, walnuts & unsweetened tea',
        detail: 'Heart-healthy low-sodium breakfast rich in soluble fiber.',
        organImpacts: { heart: -4, gut: -4 },
        timestamp: 'Today, 8:10 AM',
        dayOffset: 0,
        severity: 'info',
      },
      {
        id: 'log-init-2',
        source: 'log',
        sourceLabel: 'Sleep Log',
        logDomain: 'sleep',
        sleepHrs: 5.2,
        metaChip: '5.2 hrs · Interrupted',
        label: 'Restless sleep & morning fatigue (5.2 hrs)',
        detail: 'Woke up twice feeling slightly breathless; needed an extra pillow.',
        organImpacts: { brain: 14, lungs: 12 },
        timestamp: 'Today, 7:00 AM',
        dayOffset: 0,
        severity: 'moderate',
      },
      {
        id: 'log-act-walk',
        source: 'log',
        sourceLabel: 'Activity Log',
        logDomain: 'activity',
        activeMin: 20,
        metaChip: '20 min · Light walk',
        label: 'Morning courtyard walk (20 min)',
        detail: 'Gentle flat-ground walk; mild fatigue near the end.',
        organImpacts: { joints: -4, vascular: -4 },
        timestamp: 'Today, 7:30 AM',
        dayOffset: 0,
        severity: 'info',
      },
      {
        id: 'log-init-1',
        source: 'log',
        sourceLabel: 'Symptom Log',
        logDomain: 'symptom',
        metaChip: 'Severity 6/10',
        label: 'Mild ankle swelling by evening (6/10)',
        detail: 'Socks leaving deeper marks on both ankles over the past 2 evenings.',
        organImpacts: { vascular: 22, heart: 10, kidneys: 10 },
        timestamp: 'Yesterday, 8:15 PM',
        dayOffset: -1,
        severity: 'moderate',
      },
    ],
    clinicianValidated: {},
  }
}

export function normalizeSubjectId(id?: string | null): string {
  if (!id || id === 'm-rajesh') return 'u1'
  if (id === 'm-hari') return 'u12'
  return id
}

function buildStoreForSubject(rawKey: string): TwinStore {
  const key = normalizeSubjectId(rawKey)
  if (key === 'u1') return createInitialStore()

  // Resolve patient metadata from PATIENTS or Portal Family members
  const p = PATIENTS.find((x) => x.id === key)
  const condStr = (
    p ? p.conditions.join(' ') : key === 'm-kamala' ? 'Hypothyroidism' : key === 'm-aarohi' ? 'Acne vulgaris' : ''
  ).toLowerCase()
  const age = p?.age ?? (key === 'm-kamala' ? 54 : key === 'm-aarohi' ? 19 : 42)
  const isPregnant = condStr.includes('pregnancy')
  const isCopdAsthma = condStr.includes('copd') || condStr.includes('asthma')
  const isDiabetes = condStr.includes('diabetes')
  const isCkd = condStr.includes('ckd')
  const isHtn = condStr.includes('hypertension')
  const isAfibOrCad = condStr.includes('fibrillation') || condStr.includes('coronary') || condStr.includes('cabg')
  const isStroke = condStr.includes('stroke')
  const isKnee = condStr.includes('osteoarthritis')
  const isThyroid = condStr.includes('hypothyroidism')

  const signals: SignalFactor[] = []
  if (isCopdAsthma) {
    signals.push({
      id: `${key}-spo2`,
      source: 'wearable',
      sourceLabel: age < 16 ? 'Pediatric Pulse Oximeter' : 'Nonin BLE Pulse Oximeter',
      label: age < 16 ? 'Mild nocturnal wheeze & peak-flow dip' : 'Resting SpO₂ dipped to 89% (3 readings)',
      detail: age < 16 ? 'Mild seasonal airway reactivity; responds promptly to salbutamol.' : 'COPD baseline desaturation — evening bronchodilator adherence flagged.',
      organImpacts: age < 16 ? { lungs: 24 } : { lungs: 46, heart: 14 },
      timestamp: '35 min ago',
      dayOffset: 0,
      severity: age < 16 ? 'moderate' : 'high',
    })
  }
  if (isPregnant) {
    signals.push({
      id: `${key}-gdm`,
      source: 'wearable',
      sourceLabel: 'Dexcom G7 CGM',
      label: 'Post-dinner glucose 158 mg/dL (target < 140)',
      detail: '28-week antenatal glycemic watch — mild post-prandial excursion.',
      organImpacts: { liver: 22, gut: 8 },
      timestamp: '1 hr ago',
      dayOffset: 0,
      severity: 'moderate',
    })
  }
  if (isDiabetes && !isPregnant) {
    signals.push({
      id: `${key}-glu`,
      source: 'lab',
      sourceLabel: 'Metabolic Panel',
      label: 'Fasting glucose 178 mg/dL · HbA1c 7.9%',
      detail: 'Sustained glycemic load requiring dietary & medication review.',
      organImpacts: { liver: 28, kidneys: 14, vascular: 10 },
      timestamp: '3 days ago',
      dayOffset: -2,
      severity: 'moderate',
    })
  }
  if (isCkd) {
    signals.push({
      id: `${key}-ckd`,
      source: 'lab',
      sourceLabel: 'Renal Function Panel',
      label: 'eGFR 52 mL/min (CKD Stage 3a)',
      detail: 'Reduced glomerular filtration; monitor BP and avoid nephrotoxins.',
      organImpacts: { kidneys: 34, vascular: 10 },
      timestamp: '5 days ago',
      dayOffset: -3,
      severity: 'high',
    })
  }
  if (isHtn || isAfibOrCad) {
    signals.push({
      id: `${key}-card`,
      source: 'wearable',
      sourceLabel: 'Omron Bluetooth BP & Watch',
      label: isAfibOrCad ? 'Irregular rhythm notifications ×3 overnight' : 'Home BP averaging 144/90 mmHg',
      detail: isAfibOrCad ? 'Rate-control & anticoagulation adherence check advised.' : 'Mildly above personal target < 130/80 mmHg.',
      organImpacts: { heart: 26, brain: isStroke ? 24 : 10 },
      timestamp: '2 hrs ago',
      dayOffset: -1,
      severity: 'moderate',
    })
  }
  if (isKnee) {
    signals.push({
      id: `${key}-oa`,
      source: 'log',
      sourceLabel: 'Symptom Log',
      logDomain: 'symptom',
      metaChip: 'Pain 5/10',
      label: 'Right knee stiffness after stairs (5/10)',
      detail: 'Medial compartment osteoarthritis discomfort; physiotherapy ongoing.',
      organImpacts: { joints: 32 },
      timestamp: 'Today, 9:15 AM',
      dayOffset: 0,
      severity: 'moderate',
    })
  }
  if (isThyroid) {
    signals.push({
      id: `${key}-tsh`,
      source: 'lab',
      sourceLabel: 'Endocrine Follow-up',
      label: 'Routine TSH check due before Thursday visit',
      detail: 'Controlled on morning levothyroxine; energy and heart rate normal.',
      organImpacts: { brain: 10, liver: 8 },
      timestamp: 'Yesterday',
      dayOffset: -1,
      severity: 'info',
    })
  }

  return {
    devices: [
      {
        id: 'smartwatch',
        name: age < 16 ? 'Pediatric Activity Band' : 'Apple Watch / Health Sync',
        brand: 'HealthKit',
        category: 'Daily Vitals & Activity',
        iconKind: 'watch',
        protocol: 'HealthKit · BLE',
        syncMode: 'Continuous background',
        connected: true,
        lastSync: '8 min ago',
        battery: 86,
        linkedFeatures: ['twin', 'health', 'triage', 'careteam'],
        permissions: [
          { id: 'hr', label: 'Heart rate', enabled: true },
          { id: 'steps', label: 'Steps & sleep', enabled: true },
        ],
        metrics: [
          { label: 'Resting HR', value: isCopdAsthma ? '84 bpm' : '68 bpm', delta: isCopdAsthma ? '+6 bpm' : 'Normal', status: isCopdAsthma ? 'watch' : 'normal' },
          { label: 'SpO₂', value: isCopdAsthma && age >= 16 ? '89%' : '98%', delta: isCopdAsthma && age >= 16 ? '-4%' : 'Optimal', status: isCopdAsthma && age >= 16 ? 'alert' : 'normal' },
          { label: 'Daily Steps', value: age < 25 ? '9,410' : isCopdAsthma ? '2,140' : '7,420', status: isCopdAsthma ? 'watch' : 'normal' },
          { label: 'Sleep', value: key === 'm-aarohi' ? '6.4 hrs' : '7.2 hrs', status: key === 'm-aarohi' ? 'watch' : 'normal' },
        ],
        signals: signals.filter((s) => s.source === 'wearable'),
      },
      ...(isPregnant || isDiabetes
        ? [{
            id: 'dexcom-g7',
            name: 'Dexcom G7 CGM',
            brand: 'Dexcom Share',
            category: 'Continuous Glucose Sensor',
            iconKind: 'cgm' as const,
            protocol: 'BLE · Dexcom Share',
            syncMode: 'Every 5 min',
            connected: true,
            lastSync: '5 min ago',
            battery: 92,
            linkedFeatures: ['twin', 'health', 'careteam'] as LinkedFeatureId[],
            permissions: [{ id: 'glucose', label: 'Interstitial glucose', enabled: true }],
            metrics: [
              { label: 'Post-meal Glucose', value: isPregnant ? '158 mg/dL' : '174 mg/dL', delta: 'Above target', status: 'watch' as const },
              { label: 'Time in Range', value: isPregnant ? '76%' : '68%', status: 'watch' as const },
            ],
            signals: [],
          }]
        : []),
    ],
    labs: signals.some((s) => s.source === 'lab')
      ? [{
          id: `lab-${key}`,
          title: isThyroid ? 'Thyroid & Wellness Panel' : 'Outpatient Metabolic & Renal Panel',
          labName: 'Meridian Central Diagnostics',
          date: 'Recent',
          uploadedAt: '4 days ago',
          biomarkers: isCkd
            ? [{ name: 'eGFR', value: '52 mL/min', range: '> 60', flag: 'low', organ: 'kidneys', impact: 28 }]
            : [{ name: 'Hemoglobin', value: '13.4 g/dL', range: '12–16', flag: 'normal', organ: 'heart', impact: 0 }],
          signals: signals.filter((s) => s.source === 'lab'),
        }]
      : [],
    logs: [
      {
        id: `${key}-food`,
        source: 'log',
        sourceLabel: 'Food Log · Breakfast',
        logDomain: 'food',
        mealSlot: 'Breakfast',
        calories: 440,
        sodiumMg: 360,
        metaChip: '440 kcal · 360 mg Na',
        label: 'Balanced home breakfast & fruit',
        detail: 'Whole grains, protein, and low sodium.',
        organImpacts: { gut: -3 },
        timestamp: 'Today, 8:30 AM',
        dayOffset: 0,
        severity: 'info',
      },
      {
        id: `${key}-water`,
        source: 'log',
        sourceLabel: 'Hydration Log',
        logDomain: 'hydration',
        waterMl: 1250,
        metaChip: '1,250 mL water',
        label: 'Morning & midday water (5 glasses)',
        detail: 'Steady daily hydration.',
        organImpacts: { kidneys: -2 },
        timestamp: 'Today, 12:10 PM',
        dayOffset: 0,
        severity: 'info',
      },
      ...signals.filter((s) => s.source === 'log'),
    ],
    clinicianValidated: {},
  }
}

const storesBySubject: Record<string, TwinStore> = {
  u1: createInitialStore(),
}
let activeSubjectId = 'u1'

function getStore(subjectId?: string | null): TwinStore {
  const key = normalizeSubjectId(subjectId ?? activeSubjectId)
  if (!storesBySubject[key]) {
    storesBySubject[key] = buildStoreForSubject(key)
  }
  return storesBySubject[key]
}

// ---------------- Correlation Engine ----------------
export function computeTwinState(s: TwinStore, dayOffset = 0): {
  organs: Record<OrganId, OrganScore>
  overallStress: number
  pathways: SystemicPathway[]
  activeSignals: SignalFactor[]
  liveHr: number
} {
  // Gather all active signals from connected devices + uploaded labs + user logs
  const allSignals: SignalFactor[] = [
    ...s.devices.filter((d) => d.connected).flatMap((d) => d.signals),
    ...s.labs.flatMap((l) => l.signals),
    ...s.logs,
  ]

  // Timeline scaling: dayOffset is -30..0. At -30 we show historical calm baseline;
  // signals ramp in smoothly around their actual dayOffset so scrubbing the 30-day slider is visibly dramatic.
  const timelineFactor = (sigDay: number) => {
    // 0 = today, -30 = 30 days ago. If slider is BEFORE the signal's onset window, scale down smoothly.
    const onset = Math.min(-10, sigDay - 8)
    if (dayOffset <= onset) return 0.12
    if (dayOffset >= sigDay) return 1
    return 0.12 + 0.88 * ((dayOffset - onset) / Math.max(1, sigDay - onset))
  }

  const organs = {} as Record<OrganId, OrganScore>
  for (const oid of ORGAN_LIST) {
    const meta = ORGANS[oid]
    let total = meta.baseline
    const factors: OrganScore['factors'] = []

    for (const sig of allSignals) {
      const raw = sig.organImpacts[oid]
      if (!raw) continue
      const k = timelineFactor(sig.dayOffset)
      const impact = Math.round(raw * k)
      if (impact === 0) continue
      total += impact
      factors.push({
        id: `${sig.id}-${oid}`,
        source: sig.source,
        sourceLabel: sig.sourceLabel,
        label: sig.label,
        detail: sig.detail,
        impact,
        timestamp: sig.timestamp,
        severity: sig.severity,
      })
    }

    factors.sort((a, b) => b.impact - a.impact)
    const score = Math.min(98, Math.max(8, Math.round(total)))
    organs[oid] = { id: oid, meta, score, level: stressLevel(score), factors }
  }

  // Overall systemic stress index (weighted toward top 3 stressed systems so spikes feel responsive)
  const sorted = ORGAN_LIST.map((id) => organs[id].score).sort((a, b) => b - a)
  const overallStress = Math.round(sorted[0] * 0.34 + sorted[1] * 0.24 + sorted[2] * 0.18 + (sorted.slice(3).reduce((a, b) => a + b, 0) / 5) * 0.24)

  // Systemic cross-organ pathways
  const pathways: SystemicPathway[] = []
  if (organs.heart.score >= 45 && (organs.kidneys.score >= 40 || organs.vascular.score >= 40)) {
    pathways.push({
      id: 'cardiorenal-fluid',
      name: 'Cardiorenal Fluid Congestion Axis',
      from: 'heart',
      via: 'kidneys',
      to: 'vascular',
      strength: Math.min(1, (organs.heart.score + organs.vascular.score) / 160),
      summary: 'Heart workload, kidney fluid handling, and ankle swelling are reinforcing each other.',
      clinicalMechanism: 'Reduced cardiac output → renal sodium/water retention → elevated venous pressure → dependent peripheral edema & weight gain.',
    })
  }
  if (organs.brain.score >= 40 && organs.heart.score >= 45) {
    pathways.push({
      id: 'autonomic-cardiac',
      name: 'Autonomic Stress → Cardiac Rate Loop',
      from: 'brain',
      to: 'heart',
      strength: Math.min(1, (organs.brain.score + organs.heart.score) / 160),
      summary: 'Poor sleep and lowered HRV are driving up resting heart rate and blood pressure.',
      clinicalMechanism: 'Sympathetic nervous activation (low SDNN HRV) elevates resting chronotropy and systemic vascular resistance.',
    })
  }
  if (organs.heart.score >= 55 && organs.lungs.score >= 35) {
    pathways.push({
      id: 'cardiopulmonary',
      name: 'Cardiopulmonary Pressure Link',
      from: 'heart',
      to: 'lungs',
      strength: Math.min(1, (organs.heart.score + organs.lungs.score) / 150),
      summary: 'Fluid strain on the heart is beginning to affect breathing comfort and oxygen levels.',
      clinicalMechanism: 'Elevated LV filling pressure (NT-proBNP) increases pulmonary capillary hydrostatic pressure.',
    })
  }
  if (organs.liver.score >= 45 && (organs.vascular.score >= 35 || organs.gut.score >= 35)) {
    pathways.push({
      id: 'metabolic-vascular',
      name: 'Metabolic-Inflammatory Load',
      from: 'liver',
      to: organs.gut.score >= organs.vascular.score ? 'gut' : 'vascular',
      strength: Math.min(1, (organs.liver.score + Math.max(organs.gut.score, organs.vascular.score)) / 150),
      summary: 'Elevated blood sugar and liver markers add systemic inflammatory load.',
      clinicalMechanism: 'Hyperglycemia (HbA1c) and hepatic insulin resistance promote endothelial and systemic inflammation.',
    })
  }

  const liveHr = Math.round(66 + (organs.heart.score / 100) * 28)

  return { organs, overallStress, pathways, activeSignals: allSignals, liveHr }
}

// ---------------- Reactive Pub/Sub & Async Mock API ----------------
type StoreListener = () => void
const listeners = new Set<StoreListener>()

function emitStore(subjectId?: string | null): TwinStore {
  const s = getStore(subjectId)
  listeners.forEach((fn) => fn())
  return structuredClone(s)
}

export function setActiveTwinSubject(subjectId?: string | null) {
  const next = normalizeSubjectId(subjectId)
  if (next !== activeSubjectId) {
    activeSubjectId = next
    getStore(next)
    listeners.forEach((fn) => fn())
  }
}

export function subscribeTwinStore(fn: StoreListener): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** Shared live hook — automatically scopes to the given patient/member (or active portal member) */
export function useTwinStore(subjectId?: string | null): TwinStore {
  const key = normalizeSubjectId(subjectId ?? activeSubjectId)
  const [, setTick] = useState(0)
  useEffect(() => {
    if (subjectId) setActiveTwinSubject(subjectId)
    return subscribeTwinStore(() => setTick((t) => t + 1))
  }, [subjectId])
  return structuredClone(getStore(key))
}

export interface DailyWellnessSummary {
  calories: number
  calorieTarget: number
  sodiumMg: number
  sodiumLimitMg: number
  waterMl: number
  waterTargetMl: number
  fluidRestricted: boolean
  stressScore: number
  mood: number
  sleepHrs: number
  sleepTargetHrs: number
  activeMin: number
  activeTargetMin: number
}

export function computeDailyWellness(s: TwinStore, subjectId?: string | null): DailyWellnessSummary {
  const key = normalizeSubjectId(subjectId ?? activeSubjectId)
  const fluidRestricted = key === 'u1'
  const todayLogs = s.logs.filter((l) => l.dayOffset === 0)
  const calories = todayLogs.reduce((acc, l) => acc + (l.calories ?? 0), 0)
  const sodiumMg = todayLogs.reduce((acc, l) => acc + (l.sodiumMg ?? 0), 0)
  const waterMl = todayLogs.reduce((acc, l) => acc + (l.waterMl ?? 0), 0)
  const activeMin = todayLogs.reduce((acc, l) => acc + (l.activeMin ?? 0), 0)
  const latestStress = todayLogs.find((l) => l.stressScore !== undefined)
  const latestSleep = todayLogs.find((l) => l.sleepHrs !== undefined)

  return {
    calories,
    calorieTarget: 2000,
    sodiumMg,
    sodiumLimitMg: fluidRestricted ? 1800 : 2300,
    waterMl,
    waterTargetMl: fluidRestricted ? 1750 : 2250,
    fluidRestricted,
    stressScore: latestStress?.stressScore ?? (fluidRestricted ? 5 : 3),
    mood: latestStress?.mood ?? (fluidRestricted ? 3 : 4),
    sleepHrs: latestSleep?.sleepHrs ?? (fluidRestricted ? 6.5 : 7.2),
    sleepTargetHrs: 7.5,
    activeMin,
    activeTargetMin: 30,
  }
}

export const twinApi = {
  async load(subjectId?: string | null): Promise<TwinStore> {
    await sleep(140)
    return structuredClone(getStore(subjectId))
  },

  async toggleDevice(deviceId: string): Promise<TwinStore> {
    await sleep(380)
    const store = getStore()
    const d = store.devices.find((x) => x.id === deviceId)
    if (d) {
      d.connected = !d.connected
      d.lastSync = d.connected ? 'Just now' : 'Not connected'
    }
    return emitStore()
  },

  async connectDevice(deviceId: string, enabledPerms?: Record<string, boolean>): Promise<TwinStore> {
    await sleep(750)
    const store = getStore()
    const d = store.devices.find((x) => x.id === deviceId)
    if (d) {
      d.connected = true
      d.lastSync = 'Just now'
      if (enabledPerms) {
        d.permissions = d.permissions.map((p) => ({
          ...p,
          enabled: enabledPerms[p.id] ?? p.enabled,
        }))
      }
    }
    return emitStore()
  },

  async setDevicePermission(deviceId: string, permId: string, enabled: boolean): Promise<TwinStore> {
    await sleep(180)
    const store = getStore()
    const d = store.devices.find((x) => x.id === deviceId)
    if (d) {
      d.permissions = d.permissions.map((p) => (p.id === permId ? { ...p, enabled } : p))
    }
    return emitStore()
  },

  async syncDevice(deviceId: string): Promise<TwinStore> {
    await sleep(650)
    const store = getStore()
    const d = store.devices.find((x) => x.id === deviceId)
    if (d) {
      d.connected = true
      d.lastSync = 'Just now'
    }
    return emitStore()
  },

  async syncAllDevices(): Promise<TwinStore> {
    await sleep(750)
    const store = getStore()
    for (const d of store.devices) {
      if (d.connected) d.lastSync = 'Just now'
    }
    return emitStore()
  },

  async addLog(input: {
    label: string
    category: string
    severity: number
    detail: string
    impacts: Partial<Record<OrganId, number>>
    logDomain?: LogDomain
    metaChip?: string
  }): Promise<TwinStore> {
    await sleep(300)
    const store = getStore()
    const scale = 0.55 + (input.severity / 10) * 0.75
    const scaled: Partial<Record<OrganId, number>> = {}
    for (const [k, v] of Object.entries(input.impacts)) {
      if (v) scaled[k as OrganId] = Math.round(v * scale)
    }
    store.logs.unshift({
      id: 'log-' + Math.random().toString(36).slice(2, 8),
      source: 'log',
      sourceLabel: `Patient ${input.category} Log`,
      logDomain: input.logDomain ?? 'symptom',
      metaChip: input.metaChip ?? `Severity ${input.severity}/10`,
      label: `${input.label} (${input.severity}/10)`,
      detail: input.detail || `Logged by user with severity ${input.severity}/10.`,
      organImpacts: scaled,
      timestamp: 'Just now',
      dayOffset: 0,
      severity: input.severity >= 7 ? 'high' : input.severity >= 4 ? 'moderate' : 'info',
    })
    return emitStore()
  },

  async addHealthLog(entry: Omit<SignalFactor, 'id' | 'source' | 'timestamp' | 'dayOffset'>): Promise<TwinStore> {
    await sleep(280)
    const store = getStore()
    store.logs.unshift({
      ...entry,
      id: 'log-' + Math.random().toString(36).slice(2, 8),
      source: 'log',
      timestamp: 'Just now',
      dayOffset: 0,
    })
    return emitStore()
  },

  async quickHydrate(ml = 250, beverage = 'Water'): Promise<TwinStore> {
    await sleep(200)
    const store = getStore()
    const restricted = activeSubjectId === 'u1'
    const totalToday = store.logs.filter((l) => l.dayOffset === 0).reduce((s, l) => s + (l.waterMl ?? 0), 0) + ml
    const overFluidLimit = restricted && totalToday > 1850
    store.logs.unshift({
      id: 'log-h2o-' + Math.random().toString(36).slice(2, 7),
      source: 'log',
      sourceLabel: 'Hydration Log',
      logDomain: 'hydration',
      waterMl: ml,
      metaChip: `+${ml} mL · ${beverage}`,
      label: `${beverage} (+${ml} mL · ${totalToday.toLocaleString()} mL today)`,
      detail: overFluidLimit
        ? 'Daily fluid intake now exceeds 1,750 mL cardiac target — watch for ankle swelling or breathlessness.'
        : 'Logged toward daily hydration balance.',
      organImpacts: overFluidLimit ? { kidneys: 8, heart: 6, vascular: 6 } : { kidneys: -2 },
      timestamp: 'Just now',
      dayOffset: 0,
      severity: overFluidLimit ? 'moderate' : 'info',
    })
    return emitStore()
  },

  async removeLog(logId: string): Promise<TwinStore> {
    await sleep(200)
    const store = getStore()
    store.logs = store.logs.filter((l) => l.id !== logId)
    return emitStore()
  },

  async uploadLab(templateIdx: number, customFilename?: string): Promise<{ store: TwinStore; report: LabReportRecord }> {
    await sleep(1400)
    const store = getStore()
    const tpl = SAMPLE_LAB_TEMPLATES[templateIdx % SAMPLE_LAB_TEMPLATES.length]
    const report: LabReportRecord = {
      ...structuredClone(tpl),
      id: 'lab-' + Math.random().toString(36).slice(2, 8),
      title: customFilename ? `${tpl.title} (${customFilename})` : tpl.title,
      uploadedAt: 'Just now',
    }
    store.labs.unshift(report)

    // Cross-module sync: also persist into shared clinical LABS & DOCUMENTS so Records & Clinician Chart reflect it immediately!
    const pid = activeSubjectId.startsWith('u') ? activeSubjectId : 'u1'
    const isoNow = new Date().toISOString()
    DOCUMENTS.unshift({
      id: 'doc-' + Math.random().toString(36).slice(2, 7),
      name: customFilename || `${tpl.title}.pdf`,
      date: isoNow,
      size: '1.4 MB',
      source: 'Uploaded via 3D Body Twin',
      extracted: true,
    })
    for (const b of report.biomarkers) {
      const parts = b.value.split(' ')
      LABS.unshift({
        id: 'lb-' + Math.random().toString(36).slice(2, 7),
        patientId: pid,
        date: isoNow,
        name: b.name,
        value: parts[0] ?? b.value,
        unit: parts.slice(1).join(' '),
        ref: b.range,
        flag: b.flag,
      })
    }

    return { store: emitStore(), report }
  },

  async validateOrgan(organId: OrganId, clinicianName: string, note: string): Promise<TwinStore> {
    await sleep(450)
    const store = getStore()
    store.clinicianValidated[organId] = { by: clinicianName, at: 'Just now', note }
    return emitStore()
  },

  async shareSnapshot(recipient: string): Promise<{ ref: string; recipient: string }> {
    await sleep(650)
    return { ref: 'TWIN-' + Math.floor(100000 + Math.random() * 900000), recipient }
  },

  async resetDemo(): Promise<TwinStore> {
    await sleep(250)
    storesBySubject[activeSubjectId] = buildStoreForSubject(activeSubjectId)
    return emitStore()
  },
}


// ---------------- Single-Organ Deep Dive: Sub-Anatomy, 90d Trajectory & Clinical History ----------------
export interface OrganSubRegion {
  id: string
  name: string
  metric: string
  status: StressLevel
  /** Normalized offset [-1..1] relative to the isolated organ's bounding box half-extents */
  relOffset: [number, number, number]
  side: 'left' | 'right'
}

export interface OrganHistoryEvent {
  id: string
  date: string
  kind: 'clinical' | 'imaging' | 'rx' | 'lab' | 'wearable' | 'log'
  title: string
  detail: string
  clinicianOrSource: string
  badge?: string
  flag?: 'normal' | 'watch' | 'alert'
}

export interface OrganDeepDive {
  vitals: { label: string; value: string; sub: string; status: StressLevel }[]
  subRegions: OrganSubRegion[]
  biomarkerLabel: string
  trend90d: { label: string; stress: number; marker: number }[]
  history: OrganHistoryEvent[]
}

export const ORGAN_DEEP_DIVE: Record<OrganId, OrganDeepDive> = {
  heart: {
    vitals: [
      { label: 'Resting HR', value: '84 bpm', sub: '+10 bpm vs 30d avg', status: 'high' },
      { label: 'Blood Pressure', value: '146/92', sub: 'Target < 130/80', status: 'elevated' },
      { label: 'NT-proBNP', value: '640 pg/mL', sub: 'Ref < 125 pg/mL', status: 'high' },
      { label: 'Ejection Fraction', value: '35%', sub: 'Echo · HFrEF baseline', status: 'watch' },
    ],
    subRegions: [
      { id: 'sa-node', name: 'SA Node · Rhythm', metric: '84 bpm (+10)', status: 'elevated', relOffset: [-0.35, 0.48, 0.25], side: 'left' },
      { id: 'ra-preload', name: 'Right Atrium · Preload', metric: '+2.1 kg fluid', status: 'high', relOffset: [-0.52, -0.1, 0.3], side: 'left' },
      { id: 'aorta', name: 'Aortic Outflow', metric: '146/92 mmHg', status: 'elevated', relOffset: [0.12, 0.72, 0.15], side: 'right' },
      { id: 'lv-wall', name: 'Left Ventricle', metric: 'BNP 640 · EF 35%', status: 'high', relOffset: [0.48, -0.32, 0.35], side: 'right' },
    ],
    biomarkerLabel: 'NT-proBNP (pg/mL)',
    trend90d: [
      { label: '90d ago', stress: 42, marker: 310 },
      { label: '75d ago', stress: 39, marker: 290 },
      { label: '60d ago', stress: 44, marker: 340 },
      { label: '45d ago', stress: 48, marker: 385 },
      { label: '30d ago', stress: 52, marker: 420 },
      { label: '14d ago', stress: 64, marker: 510 },
      { label: '5d ago', stress: 79, marker: 640 },
      { label: 'Today', stress: 96, marker: 640 },
    ],
    history: [
      { id: 'hh-1', date: '18 days ago', kind: 'imaging', title: 'Transthoracic Echocardiogram (2D/Doppler)', detail: 'LVEF 35%, mild mitral regurgitation, grade II diastolic dysfunction, IVC mildly dilated.', clinicianOrSource: 'Dr. Ananya Sharma · Cardiology', badge: 'EF 35%', flag: 'watch' },
      { id: 'hh-2', date: '34 days ago', kind: 'rx', title: 'Up-titrated Sacubitril/Valsartan to 49/51 mg BID', detail: 'Continued Bisoprolol 5 mg OD, Dapagliflozin 10 mg OD, Furosemide 40 mg OD.', clinicianOrSource: 'e-Prescription · Cardiology', badge: 'Active Rx', flag: 'normal' },
      { id: 'hh-3', date: '62 days ago', kind: 'clinical', title: 'Outpatient Heart Failure Review & 12-Lead ECG', detail: 'Sinus rhythm 71 bpm, QRS 104 ms. Euvolemic at 74.5 kg; counselled on <2g/day sodium.', clinicianOrSource: 'Dr. Ananya Sharma · OPD', badge: 'NYHA II', flag: 'normal' },
      { id: 'hh-4', date: '88 days ago', kind: 'lab', title: 'Baseline Cardiac Biomarker Panel', detail: 'NT-proBNP 310 pg/mL, Troponin-I <0.01 ng/mL (negative).', clinicianOrSource: 'Central Diagnostics', badge: 'BNP 310', flag: 'watch' },
    ],
  },

  brain: {
    vitals: [
      { label: 'HRV (SDNN)', value: '28 ms', sub: '-33% vs baseline', status: 'elevated' },
      { label: 'Sleep Duration', value: '5h 10m', sub: '2 awakenings logged', status: 'watch' },
      { label: 'Sympathetic Tone', value: 'High', sub: 'Nocturnal dip blunted', status: 'elevated' },
      { label: 'Cognitive / Mood', value: 'Fatigued', sub: 'Afternoon dip reported', status: 'watch' },
    ],
    subRegions: [
      { id: 'pfc', name: 'Prefrontal Cortex', metric: 'Sleep debt · fatigue', status: 'watch', relOffset: [-0.35, 0.35, 0.65], side: 'left' },
      { id: 'temporal', name: 'Limbic / Stress Axis', metric: 'Cortisol / HRV dip', status: 'elevated', relOffset: [-0.55, -0.1, 0.1], side: 'left' },
      { id: 'parietal', name: 'Cerebral Perfusion', metric: 'BP 146/92 load', status: 'watch', relOffset: [0.45, 0.45, 0.1], side: 'right' },
      { id: 'brainstem', name: 'Autonomic Brainstem', metric: 'HRV 28 ms (-14)', status: 'high', relOffset: [0.15, -0.62, -0.25], side: 'right' },
    ],
    biomarkerLabel: 'HRV SDNN (ms)',
    trend90d: [
      { label: '90d ago', stress: 24, marker: 44 },
      { label: '75d ago', stress: 26, marker: 42 },
      { label: '60d ago', stress: 29, marker: 41 },
      { label: '45d ago', stress: 34, marker: 38 },
      { label: '30d ago', stress: 38, marker: 36 },
      { label: '14d ago', stress: 54, marker: 31 },
      { label: '5d ago', stress: 66, marker: 29 },
      { label: 'Today', stress: 74, marker: 28 },
    ],
    history: [
      { id: 'bh-1', date: '12 days ago', kind: 'wearable', title: 'Sustained nocturnal HRV suppression detected', detail: '7-night rolling SDNN fell below 32 ms threshold alongside fragmented REM.', clinicianOrSource: 'Apple Watch Series 10', badge: 'HRV 28 ms', flag: 'watch' },
      { id: 'bh-2', date: '40 days ago', kind: 'clinical', title: 'Sleep apnea screening (STOP-Bang)', detail: 'Intermediate score (3/8); advised positional therapy and weight management.', clinicianOrSource: 'Internal Medicine', badge: 'Score 3/8', flag: 'normal' },
    ],
  },

  lungs: {
    vitals: [
      { label: 'SpO₂', value: '94%', sub: '-3% vs baseline 97%', status: 'watch' },
      { label: 'Resp. Rate', value: '18 /min', sub: 'Slightly elevated at night', status: 'watch' },
      { label: 'Orthopnea', value: '2 pillows', sub: 'Logged last night', status: 'elevated' },
      { label: 'Breath Sounds', value: 'Clear', sub: 'Last OPD auscultation', status: 'optimal' },
    ],
    subRegions: [
      { id: 'rul', name: 'Right Upper Lobe', metric: 'Ventilation normal', status: 'optimal', relOffset: [-0.52, 0.25, 0.2], side: 'left' },
      { id: 'rll', name: 'Right Lung Base', metric: 'Mild fluid watch', status: 'watch', relOffset: [-0.55, -0.52, 0.1], side: 'left' },
      { id: 'trachea', name: 'Tracheobronchial', metric: '18 breaths/min', status: 'watch', relOffset: [0.05, 0.72, 0.1], side: 'right' },
      { id: 'lll', name: 'Left Lower Lobe', metric: 'SpO₂ 94% nocturnal', status: 'elevated', relOffset: [0.55, -0.45, 0.15], side: 'right' },
    ],
    biomarkerLabel: 'Nocturnal SpO₂ (%)',
    trend90d: [
      { label: '90d ago', stress: 18, marker: 98 },
      { label: '75d ago', stress: 19, marker: 98 },
      { label: '60d ago', stress: 20, marker: 97 },
      { label: '45d ago', stress: 22, marker: 97 },
      { label: '30d ago', stress: 25, marker: 97 },
      { label: '14d ago', stress: 34, marker: 96 },
      { label: '5d ago', stress: 42, marker: 95 },
      { label: 'Today', stress: 48, marker: 95 },
    ],
    history: [
      { id: 'lu-1', date: '45 days ago', kind: 'imaging', title: 'Chest Radiograph (PA View)', detail: 'Mild cardiomegaly; no pleural effusion or focal consolidation.', clinicianOrSource: 'Radiology', badge: 'Clear lungs', flag: 'normal' },
      { id: 'lu-2', date: '70 days ago', kind: 'clinical', title: 'Influenza & Pneumococcal PCV20 Vaccination', detail: 'Up to date on respiratory immunisations.', clinicianOrSource: 'Preventive Care', badge: 'Completed', flag: 'normal' },
    ],
  },

  liver: {
    vitals: [
      { label: 'HbA1c', value: '7.4%', sub: 'Target < 7.0%', status: 'watch' },
      { label: 'Fasting Glucose', value: '134 mg/dL', sub: 'Mildly elevated', status: 'watch' },
      { label: 'ALT / AST', value: '34 / 29 U/L', sub: 'Within reference range', status: 'optimal' },
      { label: 'LDL Cholesterol', value: '88 mg/dL', sub: 'On Rosuvastatin 20 mg', status: 'optimal' },
    ],
    subRegions: [
      { id: 'r-lobe', name: 'Right Hepatic Lobe', metric: 'Glycemic storage load', status: 'watch', relOffset: [-0.55, 0.25, 0.25], side: 'left' },
      { id: 'portal', name: 'Portal Venous Axis', metric: 'Mild venous congestion', status: 'watch', relOffset: [-0.2, -0.25, 0.2], side: 'left' },
      { id: 'pancreas', name: 'Pancreatic Islets', metric: 'HbA1c 7.4%', status: 'elevated', relOffset: [0.25, -0.35, -0.1], side: 'right' },
      { id: 'spleen', name: 'Splenic / Reticulo', metric: 'Unremarkable', status: 'optimal', relOffset: [0.68, 0.2, -0.25], side: 'right' },
    ],
    biomarkerLabel: 'HbA1c (%)',
    trend90d: [
      { label: '90d ago', stress: 28, marker: 7.1 },
      { label: '75d ago', stress: 30, marker: 7.1 },
      { label: '60d ago', stress: 31, marker: 7.2 },
      { label: '45d ago', stress: 33, marker: 7.2 },
      { label: '30d ago', stress: 35, marker: 7.3 },
      { label: '14d ago', stress: 36, marker: 7.4 },
      { label: '5d ago', stress: 38, marker: 7.4 },
      { label: 'Today', stress: 38, marker: 7.4 },
    ],
    history: [
      { id: 'lv-1', date: '2 days ago', kind: 'lab', title: 'Glycated Hemoglobin (HbA1c) · 7.4%', detail: 'Slight rise from 7.1% three months ago; continue Dapagliflozin + Metformin XR.', clinicianOrSource: 'Central Diagnostics', badge: '7.4%', flag: 'watch' },
      { id: 'lv-2', date: '90 days ago', kind: 'rx', title: 'Maintained Rosuvastatin 20 mg + Metformin 500 mg BID', detail: 'Liver enzymes normal; lipid target achieved.', clinicianOrSource: 'Internal Medicine', badge: 'Stable', flag: 'normal' },
    ],
  },

  kidneys: {
    vitals: [
      { label: 'eGFR', value: '74 mL/min', sub: 'Stable (> 60 ref)', status: 'optimal' },
      { label: 'Creatinine', value: '1.1 mg/dL', sub: 'Ref 0.7–1.3 mg/dL', status: 'optimal' },
      { label: 'Potassium (K+)', value: '4.8 mmol/L', sub: 'Safe on ARNI (3.5–5.1)', status: 'optimal' },
      { label: 'Net Fluid (5d)', value: '+2.1 kg', sub: 'Sodium/water retention', status: 'high' },
    ],
    subRegions: [
      { id: 'rk-cortex', name: 'Right Renal Cortex', metric: 'eGFR 74 mL/min', status: 'optimal', relOffset: [-0.62, 0.55, -0.1], side: 'left' },
      { id: 'rk-medulla', name: 'Tubular Na+ Handling', metric: 'Fluid retention +2.1 kg', status: 'high', relOffset: [-0.52, 0.2, 0.1], side: 'left' },
      { id: 'lk-cortex', name: 'Left Renal Perfusion', metric: 'Cardiorenal load', status: 'elevated', relOffset: [0.65, 0.62, -0.1], side: 'right' },
      { id: 'bladder', name: 'Lower Urinary Tract', metric: 'Diuretic response watch', status: 'watch', relOffset: [0.05, -0.78, 0.35], side: 'right' },
    ],
    biomarkerLabel: 'eGFR (mL/min)',
    trend90d: [
      { label: '90d ago', stress: 22, marker: 79 },
      { label: '75d ago', stress: 24, marker: 78 },
      { label: '60d ago', stress: 25, marker: 77 },
      { label: '45d ago', stress: 28, marker: 76 },
      { label: '30d ago', stress: 32, marker: 75 },
      { label: '14d ago', stress: 44, marker: 74 },
      { label: '5d ago', stress: 58, marker: 74 },
      { label: 'Today', stress: 66, marker: 74 },
    ],
    history: [
      { id: 'kd-1', date: '7 days ago', kind: 'lab', title: 'Renal Function & Electrolyte Panel', detail: 'eGFR 74 mL/min/1.73m², Creatinine 1.1 mg/dL, K+ 4.8 mmol/L, Na+ 138 mmol/L.', clinicianOrSource: 'Central Diagnostics', badge: 'eGFR 74', flag: 'normal' },
      { id: 'kd-2', date: '34 days ago', kind: 'rx', title: 'Dapagliflozin 10 mg OD (Cardiorenal protection)', detail: 'Prescribed for heart-failure & renal volume protection.', clinicianOrSource: 'Cardiology', badge: 'SGLT2i', flag: 'normal' },
    ],
  },

  gut: {
    vitals: [
      { label: 'GI Comfort', value: 'Calm', sub: 'No nausea or pain logged', status: 'optimal' },
      { label: 'Hydration', value: '1.6 L/day', sub: 'Fluid-restricted target', status: 'optimal' },
      { label: 'Mucosal Tolerance', value: 'Good', sub: 'Tolerating oral meds', status: 'optimal' },
      { label: 'Stool / Motility', value: 'Regular', sub: 'No GI bleed signs', status: 'optimal' },
    ],
    subRegions: [
      { id: 'asc-colon', name: 'Ascending Colon', metric: 'Normal motility', status: 'optimal', relOffset: [-0.62, -0.1, 0.1], side: 'left' },
      { id: 'trans-colon', name: 'Transverse Colon', metric: 'No distension', status: 'optimal', relOffset: [-0.25, 0.55, 0.35], side: 'left' },
      { id: 'jejunum', name: 'Small Intestine', metric: 'Good absorption', status: 'optimal', relOffset: [0.35, 0.1, 0.35], side: 'right' },
      { id: 'desc-colon', name: 'Descending / Sigmoid', metric: 'Unremarkable', status: 'optimal', relOffset: [0.62, -0.35, 0.05], side: 'right' },
    ],
    biomarkerLabel: 'GI Symptom Score',
    trend90d: [
      { label: '90d ago', stress: 14, marker: 1 },
      { label: '75d ago', stress: 16, marker: 1 },
      { label: '60d ago', stress: 12, marker: 0 },
      { label: '45d ago', stress: 15, marker: 1 },
      { label: '30d ago', stress: 12, marker: 0 },
      { label: '14d ago', stress: 13, marker: 0 },
      { label: '5d ago', stress: 12, marker: 0 },
      { label: 'Today', stress: 12, marker: 0 },
    ],
    history: [
      { id: 'gt-1', date: '62 days ago', kind: 'clinical', title: 'Medication GI Tolerance Review', detail: 'Switched to extended-release Metformin XR; post-meal bloating resolved.', clinicianOrSource: 'Internal Medicine', badge: 'Resolved', flag: 'normal' },
    ],
  },

  joints: {
    vitals: [
      { label: 'Daily Steps', value: '2,840', sub: '-42% vs 5,000 goal', status: 'watch' },
      { label: 'Knee Comfort', value: 'Mild stiffness', sub: 'Occasional evening ache', status: 'watch' },
      { label: 'Gait Stability', value: 'Steady', sub: 'No falls reported', status: 'optimal' },
      { label: 'Bone / Pelvic', value: 'Intact', sub: 'Normal alignment', status: 'optimal' },
    ],
    subRegions: [
      { id: 'pelvis-r', name: 'Pelvic Girdle', metric: 'Stable load transfer', status: 'optimal', relOffset: [-0.45, 0.72, 0.1], side: 'left' },
      { id: 'rknee', name: 'Right Knee Joint', metric: 'Mild stiffness · -42% steps', status: 'watch', relOffset: [-0.52, -0.18, 0.25], side: 'left' },
      { id: 'lhip', name: 'Left Hip / Femur', metric: 'Full range of motion', status: 'optimal', relOffset: [0.48, 0.52, 0.1], side: 'right' },
      { id: 'lknee', name: 'Left Knee & Tibia', metric: 'Reduced ambulation', status: 'watch', relOffset: [0.52, -0.18, 0.25], side: 'right' },
    ],
    biomarkerLabel: 'Daily Steps',
    trend90d: [
      { label: '90d ago', stress: 16, marker: 5400 },
      { label: '75d ago', stress: 18, marker: 5150 },
      { label: '60d ago', stress: 17, marker: 5300 },
      { label: '45d ago', stress: 19, marker: 4900 },
      { label: '30d ago', stress: 21, marker: 4700 },
      { label: '14d ago', stress: 25, marker: 3900 },
      { label: '5d ago', stress: 29, marker: 3100 },
      { label: 'Today', stress: 31, marker: 2840 },
    ],
    history: [
      { id: 'jt-1', date: '4 days ago', kind: 'wearable', title: '5-day step count decline (-42%)', detail: 'Average daily steps dropped from 4,900 to 2,840 coinciding with fatigue and ankle heaviness.', clinicianOrSource: 'Apple Watch Series 10', badge: '2,840/d', flag: 'watch' },
    ],
  },

  vascular: {
    vitals: [
      { label: 'Ankle Edema', value: '6 / 10', sub: 'Bilateral evening pitting', status: 'high' },
      { label: '5d Weight Δ', value: '+2.1 kg', sub: '80.3 kg (target < 80)', status: 'high' },
      { label: 'Venous Return', value: 'Congested', sub: 'Linked to RV/renal load', status: 'elevated' },
      { label: 'Microvascular', value: 'HbA1c 7.4%', sub: 'Endothelial watch', status: 'watch' },
    ],
    subRegions: [
      { id: 'svc', name: 'Superior Vena Cava', metric: 'Elevated central venous P', status: 'elevated', relOffset: [-0.35, 0.45, 0.15], side: 'left' },
      { id: 'iliac-r', name: 'Right Iliac / Femoral', metric: 'Dependent venous stasis', status: 'high', relOffset: [-0.55, -0.78, 0.15], side: 'left' },
      { id: 'aorta-desc', name: 'Thoracic / Abd. Aorta', metric: 'BP 146/92 afterload', status: 'elevated', relOffset: [0.25, 0.18, -0.1], side: 'right' },
      { id: 'iliac-l', name: 'Left Iliac & Lower Limb', metric: 'Pitting edema +2.1 kg', status: 'high', relOffset: [0.55, -0.78, 0.15], side: 'right' },
    ],
    biomarkerLabel: 'Body Weight (kg)',
    trend90d: [
      { label: '90d ago', stress: 20, marker: 78.1 },
      { label: '75d ago', stress: 22, marker: 78.2 },
      { label: '60d ago', stress: 21, marker: 78.0 },
      { label: '45d ago', stress: 24, marker: 78.3 },
      { label: '30d ago', stress: 28, marker: 78.2 },
      { label: '14d ago', stress: 42, marker: 78.5 },
      { label: '5d ago', stress: 58, marker: 78.2 },
      { label: 'Today', stress: 82, marker: 80.3 },
    ],
    history: [
      { id: 'vs-1', date: 'Today, 7:18 AM', kind: 'wearable', title: 'Smart Scale RPM Alert: +2.1 kg in 5 days (80.3 kg)', detail: 'Weight rose from 78.2 kg to 80.3 kg, triggering automated Heart Failure RPM alert.', clinicianOrSource: 'Omron Smart Scale', badge: '+2.1 kg', flag: 'alert' },
      { id: 'vs-2', date: 'Yesterday, 8:15 PM', kind: 'log', title: 'Patient logged bilateral ankle swelling (6/10)', detail: 'Sock indentations deeper than usual on both ankles.', clinicianOrSource: 'Patient Symptom Log', badge: 'Edema', flag: 'watch' },
    ],
  },
}

/** Condition-accurate OrganDeepDive for ANY patient/member so non-Rajesh profiles never show HFrEF / teratogenic drugs */
export function getOrganDeepDive(organId: OrganId, subjectId?: string | null): OrganDeepDive {
  const key = normalizeSubjectId(subjectId ?? activeSubjectId)
  if (key === 'u1') return ORGAN_DEEP_DIVE[organId]

  const base = ORGAN_DEEP_DIVE[organId]
  const p = PATIENTS.find((x) => x.id === key)
  const name = p?.name ?? (key === 'm-kamala' ? 'Kamala Shrestha' : key === 'm-aarohi' ? 'Aarohi Shrestha' : 'Patient')
  const conds = p?.conditions ?? (key === 'm-kamala' ? ['Hypothyroidism'] : key === 'm-aarohi' ? ['Acne vulgaris'] : ['General wellness'])
  const condStr = conds.join(' ').toLowerCase()
  const computed = computeTwinState(getStore(key), 0)
  const sc = computed.organs[organId]

  const vitalsByOrgan: Record<OrganId, OrganDeepDive['vitals']> = {
    heart: [
      { label: 'Resting HR', value: condStr.includes('copd') ? '84 bpm' : '68 bpm', sub: 'Within age reference', status: sc.level },
      { label: 'Blood Pressure', value: condStr.includes('hypertension') ? '142/88' : '116/74', sub: condStr.includes('hypertension') ? 'Target < 130/80' : 'Normotensive', status: condStr.includes('hypertension') ? 'watch' : 'optimal' },
      { label: 'Rhythm', value: condStr.includes('fibrillation') ? 'Controlled AF' : 'Normal Sinus', sub: 'Wearable / ECG verified', status: condStr.includes('fibrillation') ? 'watch' : 'optimal' },
      { label: 'Systolic Function', value: '62%', sub: 'Normal ventricular function', status: 'optimal' },
    ],
    lungs: [
      { label: 'SpO₂', value: condStr.includes('copd') ? '89%' : '98%', sub: condStr.includes('copd') ? 'Below COPD target 92%' : 'Room air · normal', status: condStr.includes('copd') ? 'high' : 'optimal' },
      { label: 'Resp. Rate', value: condStr.includes('copd') || condStr.includes('asthma') ? '21 /min' : '15 /min', sub: 'At rest', status: sc.level },
      { label: 'Airway Tone', value: condStr.includes('asthma') || condStr.includes('copd') ? 'Reactive' : 'Clear', sub: conds[0], status: sc.level },
      { label: 'Immunisations', value: 'Up to date', sub: 'Annual flu & PCV', status: 'optimal' },
    ],
    liver: [
      { label: 'Glycemic Status', value: condStr.includes('pregnancy') ? '158 mg/dL pp' : condStr.includes('diabetes') ? 'HbA1c 7.9%' : 'Fasting 89 mg/dL', sub: conds[0], status: sc.level },
      { label: 'ALT / AST', value: '24 / 21 U/L', sub: 'Normal hepatic enzymes', status: 'optimal' },
      { label: 'Metabolic Notes', value: condStr.includes('hypothyroidism') ? 'TSH due' : 'Balanced', sub: 'Routine monitoring', status: sc.level },
      { label: 'Lipids', value: 'Normal', sub: 'Age-matched reference', status: 'optimal' },
    ],
    kidneys: [
      { label: 'eGFR', value: condStr.includes('ckd') ? '52 mL/min' : '> 90 mL/min', sub: condStr.includes('ckd') ? 'CKD Stage 3a' : 'Normal filtration', status: sc.level },
      { label: 'Electrolytes', value: 'Normal', sub: 'Na+ 139 · K+ 4.2', status: 'optimal' },
      { label: 'Hydration', value: 'Balanced', sub: 'Daily intake on track', status: 'optimal' },
      { label: 'Urinalysis', value: 'Negative', sub: 'No proteinuria', status: 'optimal' },
    ],
    brain: [
      { label: 'Sleep Duration', value: key === 'm-aarohi' ? '6.4 hrs' : '7.2 hrs', sub: 'Wearable tracked', status: sc.level },
      { label: 'Autonomic HRV', value: '52 ms', sub: 'Healthy recovery band', status: 'optimal' },
      { label: 'Stress Load', value: 'Low–Mod', sub: 'Daily check-in', status: sc.level },
      { label: 'Neurological', value: condStr.includes('stroke') ? 'Rehab active' : 'Intact', sub: conds[0], status: sc.level },
    ],
    gut: base.vitals,
    joints: [
      { label: 'Daily Steps', value: condStr.includes('osteoarthritis') ? '3,420' : '7,820', sub: 'Activity sync', status: sc.level },
      { label: 'Joint Comfort', value: condStr.includes('osteoarthritis') ? 'Right knee 5/10' : 'Full ROM', sub: conds[0], status: sc.level },
      { label: 'Mobility', value: 'Independent', sub: 'Steady gait', status: 'optimal' },
      { label: 'Alignment', value: 'Normal', sub: 'Baseline exam', status: 'optimal' },
    ],
    vascular: [
      { label: 'Peripheral Edema', value: 'None', sub: 'No dependent swelling', status: 'optimal' },
      { label: 'Circulation', value: 'Warm / intact', sub: 'Pulses 2+ bilateral', status: 'optimal' },
      { label: 'BP Load', value: condStr.includes('hypertension') ? '142/88' : '116/74', sub: 'Outpatient trend', status: sc.level },
      { label: 'Venous Return', value: 'Normal', sub: 'Unremarkable', status: 'optimal' },
    ],
  }

  const subRegions = base.subRegions.map((sr, idx) => ({
    ...sr,
    status: sc.level,
    metric: vitalsByOrgan[organId][idx]?.value ?? 'Within range',
  }))

  const trend90d = base.trend90d.map((pt, i, arr) => ({
    label: pt.label,
    stress: i === arr.length - 1 ? sc.score : Math.max(12, Math.round(sc.score * (0.78 + i * 0.03))),
    marker: i === arr.length - 1 ? sc.score : Math.max(14, Math.round(sc.score * 0.85)),
  }))

  return {
    vitals: vitalsByOrgan[organId],
    subRegions,
    biomarkerLabel: 'Organ Strain Index',
    trend90d,
    history: [
      {
        id: `${key}-h1`,
        date: 'Recent visit',
        kind: 'clinical',
        title: `${name.split(' ')[0]} — ${conds.join(', ')} follow-up`,
        detail: `${ORGANS[organId].name} reviewed in context of ${conds.join(', ').toLowerCase()}; plan up to date.`,
        clinicianOrSource: 'Meridian Outpatient Clinic',
        badge: sc.level === 'optimal' ? 'Stable' : 'Monitored',
        flag: sc.level === 'optimal' ? 'normal' : 'watch',
      },
    ],
  }
}
