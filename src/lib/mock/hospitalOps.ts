// Shared operational state for client-specific hospital workflows:
//  1) Per-doctor time-slot mode (Direct Slots vs VIP Consultation Order) + Per-doctor SaaS seat tiers & limits
//  2) Fixed clinic service windows & OPD token queues managed by Nurse agents
//  3) Doctor clinic-time / leave requests (read-only schedule for doctors → Nurse/Admin approval)
//  4) Front-desk Consultation Orders queue (the hospital's own desk assigns exact slots for Order-mode doctors)
//  5) Configurable pre-visit alert lead time (default 15 min)
//  6) Fixed-price Healthcare Bundle Packages (alongside recurring memberships)
//  7) Inbound patient enrollment referral attribution (Referred by Doctor / Hospital)
//  8) Doctor-prescribed Personalized Patient Goals (synced between Clinician Chart/RPM & Patient Portal)

import { useSyncExternalStore } from 'react'
import { api } from '../api'
import { at, PROVIDERS, type Mode } from '../data'
import { sleep } from '../utils'
import { daysLabel as formatDays, isOpenOn, practiceLocationById, practiceLocationsFor, type PracticeLocation } from './practiceLocations'

export type DoctorSeatTier = 'Standard' | 'Pro Clinical' | 'Flagship VIP'
export type BookingSlotMode = 'slots' | 'order'

export interface DoctorEntitlements {
  aiScribeMinutesLimit: number | 'unlimited'
  nurseAssistedVideo: boolean
  priorityOrderDesk: boolean
  rpmPanelLimit: number
  sohFeaturedSpotlight: boolean
  maxConcurrentVideo: number
}

export interface ClinicToken {
  tokenNo: number
  appointmentId?: string
  patientId: string
  patientName: string
  estTime: string
  status: 'waiting' | 'vitals-done' | 'in-room' | 'completed'
}

export interface FixedClinicWindow {
  room: string
  locationId: string
  daysLabel: string
  fixedStart: string
  fixedEnd: string
  delayMins: number
  tokenCap: number
  activeToken: number
  walkInsOpen: boolean
  sessionStatus: 'open' | 'delayed' | 'paused' | 'closed'
  managedByNurse: string
  tokens: ClinicToken[]
}

export interface DoctorOpsRule {
  providerId: string
  seatTier: DoctorSeatTier
  slotMode: BookingSlotMode
  visitingNote?: string
  entitlements: DoctorEntitlements
  clinic: FixedClinicWindow
}

export interface DoctorTimeRequest {
  id: string
  providerId: string
  providerName: string
  kind: 'extend-clinic' | 'shift-window' | 'slot-duration' | 'leave-block'
  requestedChange: string
  dateLabel: string
  reason: string
  createdAt: string
  status: 'pending' | 'approved' | 'declined'
  reviewedBy?: string
}

export interface ConsultationOrder {
  id: string
  orderRef: string
  patientId?: string
  patientName: string
  phone: string
  hospitalId: string
  hospitalShort: string
  providerId: string
  providerName: string
  specialty: string
  mode: Mode
  preferredDayOffset: number
  preferredWindow: 'Morning (09:00–12:00)' | 'Afternoon (13:00–16:30)' | 'Earliest available'
  /** The practice location the patient chose (see practiceLocations.ts). */
  locationId?: string
  reason: string
  fee: number
  paid: boolean
  status: 'pending-slot' | 'scheduled' | 'cancelled'
  assignedTime?: string
  assignedBy?: string
  createdAt: string
}

export interface PreAlertConfig {
  enabled: boolean
  leadMinutes: 5 | 10 | 15 | 30 | 60
  secondaryReminderHours: 0 | 12 | 24
  channels: { whatsapp: boolean; sms: boolean; push: boolean; email: boolean }
  allowPatientOverride: boolean
}

export interface HealthcareBundle {
  id: string
  name: string
  department: string
  tagline: string
  price: number
  mrp: number
  validityDays: number
  color: string
  popular?: boolean
  includes: { kind: 'consult' | 'lab' | 'imaging' | 'nursing' | 'device'; label: string; qty: string }[]
  enrolledCount: number
}

export interface BundlePurchase {
  id: string
  bundleId: string
  bundleName: string
  memberId: string
  patientName: string
  purchasedAt: string
  expiresAt: string
  voucherCode: string
  pricePaid: number
  itemsUsed: number
  itemsTotal: number
}

export type ReferralSourceKind = 'self' | 'doctor' | 'hospital'

export interface PatientEnrollmentReferral {
  patientId: string
  source: ReferralSourceKind
  referrerName?: string
  referrerFacility?: string
  referrerCode?: string
  note?: string
  enrolledAt: string
}

export interface PatientGoal {
  id: string
  patientId: string
  title: string
  category: 'Weight & fluid' | 'Blood pressure' | 'Activity' | 'Glycaemic' | 'Nutrition & meds'
  currentLabel: string
  targetLabel: string
  progressPct: number
  status: 'on-track' | 'needs-attention' | 'achieved'
  dueDate: string
  prescribedBy: string
  clinicianNote: string
  completedToday?: boolean
}

interface HospitalOpsState {
  doctorRules: Record<string, DoctorOpsRule>
  timeRequests: DoctorTimeRequest[]
  consultOrders: ConsultationOrder[]
  preAlert: PreAlertConfig
  bundles: HealthcareBundle[]
  bundlePurchases: BundlePurchase[]
  patientReferrals: Record<string, PatientEnrollmentReferral>
  patientGoals: Record<string, PatientGoal[]>
}

const STORAGE_KEY = 'soh.hospitalOps.v3'

export const TIER_PRESETS: Record<DoctorSeatTier, { monthlyAddonNpr: number; badgeTone: 'neutral' | 'brand' | 'ai'; summary: string; entitlements: DoctorEntitlements }> = {
  Standard: {
    monthlyAddonNpr: 0,
    badgeTone: 'neutral',
    summary: 'Core OPD schedule, standard video consults & 500 AI Scribe min/mo',
    entitlements: {
      aiScribeMinutesLimit: 500,
      nurseAssistedVideo: false,
      priorityOrderDesk: false,
      rpmPanelLimit: 30,
      sohFeaturedSpotlight: false,
      maxConcurrentVideo: 1,
    },
  },
  'Pro Clinical': {
    monthlyAddonNpr: 8500,
    badgeTone: 'brand',
    summary: '3,000 AI Scribe min/mo, async text consults & 150-patient RPM panel',
    entitlements: {
      aiScribeMinutesLimit: 3000,
      nurseAssistedVideo: true,
      priorityOrderDesk: false,
      rpmPanelLimit: 150,
      sohFeaturedSpotlight: false,
      maxConcurrentVideo: 2,
    },
  },
  'Flagship VIP': {
    monthlyAddonNpr: 19500,
    badgeTone: 'ai',
    summary: 'Unlimited AI Scribe, 4-party Nurse+Carer video, front-desk priority order desk & SOH spotlight',
    entitlements: {
      aiScribeMinutesLimit: 'unlimited',
      nurseAssistedVideo: true,
      priorityOrderDesk: true,
      rpmPanelLimit: 500,
      sohFeaturedSpotlight: true,
      maxConcurrentVideo: 4,
    },
  },
}

function seedState(): HospitalOpsState {
  const doctorRules: Record<string, DoctorOpsRule> = {}

  PROVIDERS.forEach((p) => {
    // The fixed OPD window is the doctor's main practice location's first session.
    const home = practiceLocationsFor(p.id)[0]
    const homeSession = home.sessions[0]
    const plus = (hhmm: string, mins: number) => {
      const [h, m] = hhmm.split(':').map(Number)
      const t = h * 60 + m + mins
      return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
    }
    const tier: DoctorSeatTier =
      p.id === 'p1' || p.id === 'p3' || p.id === 'p5' || p.id === 'p7'
        ? 'Flagship VIP'
        : p.id === 'p2' || p.id === 'p8'
          ? 'Pro Clinical'
          : 'Standard'

    // p5 (Dr. Priya Nair — Chief Orthopedic Surgeon) & p7 (Dr. Meera Iyer — Senior Neurologist)
    // default to 'order' mode (tight visiting clinic windows between OT / stroke rounds, slotted by the hospital front desk).
    const slotMode: BookingSlotMode = p.id === 'p5' || p.id === 'p7' ? 'order' : 'slots'

    doctorRules[p.id] = {
      providerId: p.id,
      seatTier: tier,
      slotMode,
      visitingNote:
        p.id === 'p5'
          ? 'Visiting OPD · Tue & Thu 14:00–16:00 (post-arthroplasty OT block · max 8 cases)'
          : p.id === 'p7'
            ? 'Stroke & Neuro Clinic · Mon, Wed & Fri 11:00–12:30 (front-desk triaged)'
            : undefined,
      entitlements: { ...TIER_PRESETS[tier].entitlements },
      clinic: {
        room: home.room,
        locationId: home.campusId ?? 'loc1',
        daysLabel: formatDays(homeSession.days),
        fixedStart: homeSession.start,
        fixedEnd: homeSession.end,
        delayMins: p.id === 'p6' ? 15 : 0,
        tokenCap: p.id === 'p5' ? 8 : 14,
        activeToken: p.id === 'p1' ? 2 : 1,
        walkInsOpen: p.id !== 'p5',
        sessionStatus: p.id === 'p6' ? 'delayed' : 'open',
        managedByNurse: 'Grace Thomas (RN)',
        tokens:
          p.id === 'p1'
            ? [
                { tokenNo: 1, appointmentId: 'a1', patientId: 'u10', patientName: "Thomas D'Souza", estTime: '09:30', status: 'completed' },
                { tokenNo: 2, appointmentId: 'a2', patientId: 'u1', patientName: 'Rajesh Kumar Shrestha', estTime: '10:30', status: 'in-room' },
                { tokenNo: 3, appointmentId: 'a4', patientId: 'u5', patientName: 'Bikash Gurung', estTime: '11:15', status: 'vitals-done' },
                { tokenNo: 4, appointmentId: 'a6', patientId: 'u12', patientName: 'Hari Prasad Bhattarai', estTime: '12:00', status: 'waiting' },
              ]
            : [
                { tokenNo: 1, patientId: 'u8', patientName: 'Imran Qureshi', estTime: homeSession.start, status: 'vitals-done' },
                { tokenNo: 2, patientId: 'u3', patientName: 'Suresh Adhikari', estTime: plus(homeSession.start, home.slotMinutes), status: 'waiting' },
              ],
      },
    }
  })

  // Also mark network VIP cardiologist np5 as Order mode so guest marketplace shows both too
  doctorRules['np5'] = {
    providerId: 'np5',
    seatTier: 'Flagship VIP',
    slotMode: 'order',
    visitingNote: 'Cath-lab & EP visiting clinic · Wed & Sat 15:00–17:00 (front-desk coordinated)',
    entitlements: { ...TIER_PRESETS['Flagship VIP'].entitlements },
    clinic: {
      room: 'EP Suite 3 · Varanasi',
      locationId: 'loc1',
      daysLabel: 'Wed, Sat',
      fixedStart: '15:00',
      fixedEnd: '17:00',
      delayMins: 0,
      tokenCap: 6,
      activeToken: 1,
      walkInsOpen: false,
      sessionStatus: 'open',
      managedByNurse: 'OPD Charge Nurse',
      tokens: [],
    },
  }

  const timeRequests: DoctorTimeRequest[] = [
    {
      id: 'tr-1',
      providerId: 'p5',
      providerName: 'Dr. Priya Nair',
      kind: 'shift-window',
      requestedChange: 'Shift Thursday OPD window 14:00–16:00 → 15:00–17:00',
      dateLabel: 'This Thursday',
      reason: 'Bilateral knee arthroplasty OT list scheduled until 14:30',
      createdAt: new Date(Date.now() - 42 * 60000).toISOString(),
      status: 'pending',
    },
    {
      id: 'tr-2',
      providerId: 'p1',
      providerName: 'Dr. Ananya Sharma',
      kind: 'extend-clinic',
      requestedChange: 'Add +30 min post-cath follow-up buffer (13:30 → 14:00)',
      dateLabel: 'Tomorrow',
      reason: 'Two post-discharge heart-failure reviews referred from Pokhara',
      createdAt: new Date(Date.now() - 3 * 3600000).toISOString(),
      status: 'pending',
    },
  ]

  // Orders waiting for Dr. Nair's next two clinic days at Central Campus.
  const p5Clinic = practiceLocationById('p5-cc')!
  const [p5Next, p5After] = Array.from({ length: 14 }, (_, d) => d + 1).filter((d) => isOpenOn(p5Clinic, d))

  const consultOrders: ConsultationOrder[] = [
    {
      id: 'ord-1',
      orderRef: 'ORD-8492',
      patientId: 'u8',
      patientName: 'Imran Qureshi',
      phone: '+91 98200 77845',
      hospitalId: 'h-meridian',
      hospitalShort: 'Meridian',
      providerId: 'p5',
      providerName: 'Dr. Priya Nair',
      specialty: 'Orthopedic Surgeon',
      mode: 'in-person',
      preferredDayOffset: p5Next,
      preferredWindow: 'Afternoon (13:00–16:30)',
      locationId: 'p5-cc',
      reason: 'Right knee MRI review — ACL & meniscus surgical opinion',
      fee: 1400,
      paid: true,
      status: 'pending-slot',
      createdAt: new Date(Date.now() - 25 * 60000).toISOString(),
    },
    {
      id: 'ord-2',
      orderRef: 'ORD-8487',
      patientId: 'u1',
      patientName: 'Rajesh Kumar Shrestha',
      phone: '+977 98010 22841',
      hospitalId: 'h-meridian',
      hospitalShort: 'Meridian',
      providerId: 'p5',
      providerName: 'Dr. Priya Nair',
      specialty: 'Orthopedic Surgeon',
      mode: 'video',
      preferredDayOffset: p5After,
      preferredWindow: 'Afternoon (13:00–16:30)',
      locationId: 'p5-cc',
      reason: 'Left shoulder stiffness — orthopedic clearance alongside cardiac rehab',
      fee: 1120,
      paid: true,
      status: 'pending-slot',
      createdAt: new Date(Date.now() - 2 * 3600000).toISOString(),
    },
  ]

  const bundles: HealthcareBundle[] = [
    {
      id: 'bnd-cardiac',
      name: 'Comprehensive Heart Checkup Package',
      department: 'Cardiology',
      tagline: 'One-visit diagnostic workup + senior cardiologist review & 30-day goal plan.',
      price: 6500,
      mrp: 9200,
      validityDays: 45,
      color: '#0e7c86',
      popular: true,
      enrolledCount: 412,
      includes: [
        { kind: 'imaging', label: '2D Echocardiography + 12-Lead ECG', qty: '1 session' },
        { kind: 'lab', label: 'Lipid Profile, HbA1c, RFT & NT-proBNP', qty: '46 markers' },
        { kind: 'consult', label: 'Senior Cardiologist Consultation', qty: '1 in-clinic + 1 video follow-up' },
        { kind: 'nursing', label: 'Nurse Intake + Personalized Cardiac Goal Plan', qty: 'Included' },
      ],
    },
    {
      id: 'bnd-exec',
      name: 'Executive Whole-Body Preventive Bundle',
      department: 'Internal Medicine',
      tagline: 'Annual full-body screening with same-day reporting and physician counselling.',
      price: 9800,
      mrp: 13500,
      validityDays: 60,
      color: '#2563eb',
      enrolledCount: 628,
      includes: [
        { kind: 'lab', label: 'Complete Metabolic, Thyroid, Liver, Vitamin D/B12', qty: '64 markers' },
        { kind: 'imaging', label: 'Chest X-Ray + Ultrasound Whole Abdomen', qty: 'Same-day' },
        { kind: 'consult', label: 'Internal Medicine + Dental/Eye Screening', qty: '2 consults' },
        { kind: 'nursing', label: 'Home Sample Collection (6:30–9:00 AM)', qty: 'Free' },
      ],
    },
    {
      id: 'bnd-maternity',
      name: 'Antenatal Trimester Care Bundle',
      department: 'Obstetrics & Gynecology',
      tagline: 'Bundled OBGYN visits, anomaly & growth scans, and trimester blood panels.',
      price: 14500,
      mrp: 18900,
      validityDays: 120,
      color: '#db2777',
      enrolledCount: 194,
      includes: [
        { kind: 'consult', label: 'Scheduled OBGYN Consultations', qty: '4 visits' },
        { kind: 'imaging', label: 'Targeted Anomaly / Fetal Growth Ultrasound', qty: '2 scans' },
        { kind: 'lab', label: 'OGTT, CBC, Ferritin & Thyroid Panel', qty: '2 panels' },
        { kind: 'nursing', label: '24×7 Maternity Nurse Helpline & Nutrition Plan', qty: '120 days' },
      ],
    },
    {
      id: 'bnd-recovery',
      name: 'Post-Discharge 30-Day Cardiac Recovery',
      department: 'Cardiology',
      tagline: 'Transition safely from inpatient ward to home with connected vitals & nurse calls.',
      price: 8200,
      mrp: 11000,
      validityDays: 30,
      color: '#6d5dfc',
      enrolledCount: 148,
      includes: [
        { kind: 'device', label: 'Bluetooth BP Cuff + Smart Weight Scale Loaner Kit', qty: '30 days' },
        { kind: 'nursing', label: 'Weekly OPD Nurse Video Check-in & Med Titration', qty: '4 calls' },
        { kind: 'consult', label: 'Cardiologist Video + In-Clinic Review', qty: '2 visits' },
        { kind: 'lab', label: 'Home Electrolytes & Renal Function Check (Day 7)', qty: '1 home draw' },
      ],
    },
  ]

  const bundlePurchases: BundlePurchase[] = [
    {
      id: 'bp-1',
      bundleId: 'bnd-cardiac',
      bundleName: 'Comprehensive Heart Checkup Package',
      memberId: 'm-rajesh',
      patientName: 'Rajesh Kumar Shrestha',
      purchasedAt: at(-14, '10:00'),
      expiresAt: at(31, '23:59'),
      voucherCode: 'PKG-HRT-4092',
      pricePaid: 6500,
      itemsUsed: 3,
      itemsTotal: 4,
    },
  ]

  const patientReferrals: Record<string, PatientEnrollmentReferral> = {
    u1: {
      patientId: 'u1',
      source: 'hospital',
      referrerName: 'Dr. Dipak Gurung',
      referrerFacility: 'Himal Care Hospital · Pokhara',
      referrerCode: 'REF-HCH-209',
      note: 'Referred for tertiary HFrEF optimization & remote cardiac monitoring',
      enrolledAt: at(-90, '10:00'),
    },
    u2: {
      patientId: 'u2',
      source: 'doctor',
      referrerName: 'Dr. Nirmala Joshi (NMC-8812)',
      referrerFacility: 'Patan Family Clinic',
      note: 'High-risk antenatal care — gestational diabetes',
      enrolledAt: at(-60, '11:00'),
    },
    u3: {
      patientId: 'u3',
      source: 'doctor',
      referrerName: 'Dr. Arjun Thapa',
      referrerFacility: 'Meridian Internal Medicine',
      note: 'Internal specialist referral for CKD + diabetes co-management',
      enrolledAt: at(-120, '09:30'),
    },
    u6: {
      patientId: 'u6',
      source: 'hospital',
      referrerName: 'Stroke Discharge Desk',
      referrerFacility: 'Annapurna Neuro Rehab · Kathmandu',
      referrerCode: 'REF-ANR-512',
      note: 'Post-stroke AF rate control & neuro-rehab continuity',
      enrolledAt: at(-45, '14:00'),
    },
  }

  const patientGoals: Record<string, PatientGoal[]> = {
    u1: [
      {
        id: 'g-1',
        patientId: 'u1',
        title: 'Maintain dry weight ≤ 78.5 kg',
        category: 'Weight & fluid',
        currentLabel: '80.3 kg (+1.8 kg above target)',
        targetLabel: '≤ 78.5 kg morning fasted',
        progressPct: 62,
        status: 'needs-attention',
        dueDate: at(10, '09:00'),
        prescribedBy: 'Dr. Ananya Sharma',
        clinicianNote: 'Weigh every morning before breakfast; alert nurse if weight rises > 1 kg in 48h.',
      },
      {
        id: 'g-2',
        patientId: 'u1',
        title: 'Morning blood pressure < 130/80 mmHg',
        category: 'Blood pressure',
        currentLabel: '128/78 mmHg (5-day avg)',
        targetLabel: '< 130/80 mmHg seated',
        progressPct: 88,
        status: 'on-track',
        dueDate: at(21, '09:00'),
        prescribedBy: 'Dr. Ananya Sharma',
        clinicianNote: 'Take sacubitril/valsartan on schedule; measure after 5 min rest.',
        completedToday: true,
      },
      {
        id: 'g-3',
        patientId: 'u1',
        title: 'Flat-ground daily walk ≥ 4,500 steps',
        category: 'Activity',
        currentLabel: '3,840 steps / day avg',
        targetLabel: '4,500 steps (2 × 15 min walks)',
        progressPct: 76,
        status: 'on-track',
        dueDate: at(14, '09:00'),
        prescribedBy: 'Dr. Ananya Sharma',
        clinicianNote: 'Stop and rest if breathless; avoid steep stairs until ankle edema clears.',
      },
      {
        id: 'g-4',
        patientId: 'u1',
        title: 'Dietary sodium ≤ 1,800 mg & fluid ≤ 1.5 L/day',
        category: 'Nutrition & meds',
        currentLabel: 'Logged 5 of 7 days this week',
        targetLabel: '≤ 1,800 mg Na · ≤ 1.5 L fluid',
        progressPct: 71,
        status: 'on-track',
        dueDate: at(14, '09:00'),
        prescribedBy: 'Dr. Rohan Mehta',
        clinicianNote: 'Avoid pickles, papad & salted snacks at family gatherings.',
      },
    ],
    u3: [
      {
        id: 'g-5',
        patientId: 'u3',
        title: 'Fasting glucose 90–120 mg/dL',
        category: 'Glycaemic',
        currentLabel: '126 mg/dL (7-day avg)',
        targetLabel: '90–120 mg/dL',
        progressPct: 78,
        status: 'on-track',
        dueDate: at(30, '09:00'),
        prescribedBy: 'Dr. Rohan Mehta',
        clinicianNote: '15-minute post-dinner walk daily.',
      },
    ],
  }

  return {
    doctorRules,
    timeRequests,
    consultOrders,
    preAlert: {
      enabled: true,
      leadMinutes: 15,
      secondaryReminderHours: 24,
      channels: { whatsapp: true, sms: true, push: true, email: false },
      allowPatientOverride: true,
    },
    bundles,
    bundlePurchases,
    patientReferrals,
    patientGoals,
  }
}

let state: HospitalOpsState = (() => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as HospitalOpsState
      if (parsed?.doctorRules && parsed?.preAlert && parsed?.bundles) return parsed
    }
  } catch { /* ignore */ }
  return seedState()
})()

const listeners = new Set<() => void>()
function emit() {
  try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state)) } catch { /* ignore */ }
  listeners.forEach((fn) => fn())
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

function getSnapshot(): HospitalOpsState {
  return state
}

export function useHospitalOps() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/**
 * A doctor's practice locations as patients can book them. The main
 * location's hours follow the fixed OPD window the hospital manages in the
 * console (Schedule › Clinic window), so an edit there changes the public slots.
 */
export function bookableLocationsFor(doctorId: string, scope: 'network' | 'tenant' = 'network'): PracticeLocation[] {
  const rule = state.doctorRules[doctorId]
  return practiceLocationsFor(doctorId, scope).map((l) =>
    l.primary && rule
      ? { ...l, sessions: l.sessions.map((s, i) => (i === 0 ? { ...s, start: rule.clinic.fixedStart, end: rule.clinic.fixedEnd } : s)) }
      : l,
  )
}

export function getDoctorOpsRule(providerId: string): DoctorOpsRule {
  return (
    state.doctorRules[providerId] ?? {
      providerId,
      seatTier: 'Standard',
      slotMode: 'slots',
      entitlements: { ...TIER_PRESETS.Standard.entitlements },
      clinic: {
        room: 'OPD Room 101',
        locationId: 'loc1',
        daysLabel: 'Mon – Fri',
        fixedStart: '10:00',
        fixedEnd: '14:00',
        delayMins: 0,
        tokenCap: 12,
        activeToken: 1,
        walkInsOpen: true,
        sessionStatus: 'open',
        managedByNurse: 'Grace Thomas (RN)',
        tokens: [],
      },
    }
  )
}

export async function updateDoctorOpsRule(
  providerId: string,
  patch: Partial<Omit<DoctorOpsRule, 'clinic' | 'entitlements'>> & {
    entitlements?: Partial<DoctorEntitlements>
    clinic?: Partial<FixedClinicWindow>
  },
  instant = false,
): Promise<DoctorOpsRule> {
  if (!instant) await sleep(260)
  const prev = getDoctorOpsRule(providerId)
  const nextTier = patch.seatTier ?? prev.seatTier
  const baseEnt = patch.seatTier && patch.seatTier !== prev.seatTier ? TIER_PRESETS[nextTier].entitlements : prev.entitlements
  const next: DoctorOpsRule = {
    ...prev,
    ...patch,
    providerId,
    seatTier: nextTier,
    entitlements: { ...baseEnt, ...(patch.entitlements ?? {}) },
    clinic: { ...prev.clinic, ...(patch.clinic ?? {}) },
  }
  state = {
    ...state,
    doctorRules: { ...state.doctorRules, [providerId]: next },
  }
  emit()
  return next
}

export async function submitDoctorTimeRequest(input: {
  providerId: string
  providerName: string
  kind: DoctorTimeRequest['kind']
  requestedChange: string
  dateLabel: string
  reason: string
}): Promise<DoctorTimeRequest> {
  await sleep(350)
  const req: DoctorTimeRequest = {
    id: `tr-${Date.now().toString(36)}`,
    ...input,
    createdAt: new Date().toISOString(),
    status: 'pending',
  }
  state = {
    ...state,
    timeRequests: [req, ...state.timeRequests],
  }
  emit()
  return req
}

export async function resolveDoctorTimeRequest(
  id: string,
  decision: 'approved' | 'declined',
  reviewedBy: string,
): Promise<void> {
  await sleep(260)
  const target = state.timeRequests.find((r) => r.id === id)
  let nextRules = state.doctorRules
  if (target && decision === 'approved') {
    const prev = getDoctorOpsRule(target.providerId)
    if (target.kind === 'extend-clinic') {
      nextRules = {
        ...nextRules,
        [target.providerId]: {
          ...prev,
          clinic: { ...prev.clinic, fixedEnd: '14:00' },
        },
      }
    } else if (target.kind === 'shift-window') {
      nextRules = {
        ...nextRules,
        [target.providerId]: {
          ...prev,
          clinic: { ...prev.clinic, fixedStart: '15:00', fixedEnd: '17:00' },
        },
      }
    }
  }
  state = {
    ...state,
    doctorRules: nextRules,
    timeRequests: state.timeRequests.map((r) => (r.id === id ? { ...r, status: decision, reviewedBy } : r)),
  }
  emit()
}

export async function placeConsultationOrder(input: {
  patientId?: string
  patientName: string
  phone: string
  hospitalId?: string
  hospitalShort?: string
  providerId: string
  providerName: string
  specialty: string
  mode: Mode
  preferredDayOffset: number
  preferredWindow: ConsultationOrder['preferredWindow']
  locationId?: string
  reason: string
  fee: number
  paid: boolean
}): Promise<ConsultationOrder> {
  await sleep(500)
  const ord: ConsultationOrder = {
    id: `ord-${Date.now().toString(36)}`,
    orderRef: `ORD-${Math.floor(1000 + Math.random() * 9000)}`,
    patientId: input.patientId,
    patientName: input.patientName,
    phone: input.phone,
    hospitalId: input.hospitalId ?? 'h-meridian',
    hospitalShort: input.hospitalShort ?? 'Meridian',
    providerId: input.providerId,
    providerName: input.providerName,
    specialty: input.specialty,
    mode: input.mode,
    preferredDayOffset: input.preferredDayOffset,
    preferredWindow: input.preferredWindow,
    locationId: input.locationId,
    reason: input.reason || 'Specialist consultation request',
    fee: input.fee,
    paid: input.paid,
    status: 'pending-slot',
    createdAt: new Date().toISOString(),
  }
  state = {
    ...state,
    consultOrders: [ord, ...state.consultOrders],
  }
  emit()
  return ord
}

export async function assignOrderSlot(
  orderId: string,
  hhmm: string,
  assignedBy = 'Front desk',
): Promise<ConsultationOrder | undefined> {
  await sleep(420)
  const ord = state.consultOrders.find((o) => o.id === orderId)
  if (!ord) return undefined
  const startIso = at(ord.preferredDayOffset, hhmm)
  // Also write into the live appointments store if we have a Meridian provider
  if (ord.hospitalId === 'h-meridian') {
    let pid = ord.patientId
    if (!pid) {
      const created = await api.createPatient({
        name: ord.patientName,
        phone: ord.phone,
        city: 'Kathmandu',
        category: 'VIP order',
        provider: ord.providerId,
      })
      pid = created.id
    }
    await api.book({
      patientId: pid,
      providerId: ord.providerId,
      start: startIso,
      duration: ord.mode === 'in-person' ? 30 : 20,
      mode: ord.mode,
      reason: `${ord.reason} (${ord.orderRef})`,
      service: ord.mode === 'video' ? 'Video consultation' : 'Visiting specialist consult',
      fee: ord.fee,
      paid: ord.paid,
    })
  }
  const updated: ConsultationOrder = {
    ...ord,
    status: 'scheduled',
    assignedTime: startIso,
    assignedBy,
  }
  state = {
    ...state,
    consultOrders: state.consultOrders.map((o) => (o.id === orderId ? updated : o)),
  }
  emit()
  return updated
}

export async function cancelConsultationOrder(orderId: string, cancelledBy: string): Promise<void> {
  await sleep(300)
  state = {
    ...state,
    consultOrders: state.consultOrders.map((o) => (o.id === orderId ? { ...o, status: 'cancelled', assignedBy: cancelledBy } : o)),
  }
  emit()
}

export async function updatePreAlertConfig(patch: Partial<PreAlertConfig>, instant = false): Promise<PreAlertConfig> {
  if (!instant) await sleep(220)
  const next: PreAlertConfig = {
    ...state.preAlert,
    ...patch,
    channels: { ...state.preAlert.channels, ...(patch.channels ?? {}) },
  }
  state = { ...state, preAlert: next }
  emit()
  return next
}

export async function createHealthcareBundle(input: Omit<HealthcareBundle, 'id' | 'enrolledCount'>): Promise<HealthcareBundle> {
  await sleep(400)
  const b: HealthcareBundle = {
    ...input,
    id: `bnd-${Date.now().toString(36)}`,
    enrolledCount: 1,
  }
  state = { ...state, bundles: [b, ...state.bundles] }
  emit()
  return b
}

export async function purchaseHealthcareBundle(input: {
  bundle: HealthcareBundle
  memberId: string
  patientName: string
}): Promise<BundlePurchase> {
  await sleep(550)
  const p: BundlePurchase = {
    id: `bp-${Date.now().toString(36)}`,
    bundleId: input.bundle.id,
    bundleName: input.bundle.name,
    memberId: input.memberId,
    patientName: input.patientName,
    purchasedAt: new Date().toISOString(),
    expiresAt: at(input.bundle.validityDays, '23:59'),
    voucherCode: `PKG-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    pricePaid: input.bundle.price,
    itemsUsed: 0,
    itemsTotal: input.bundle.includes.length,
  }
  state = {
    ...state,
    bundles: state.bundles.map((b) => (b.id === input.bundle.id ? { ...b, enrolledCount: b.enrolledCount + 1 } : b)),
    bundlePurchases: [p, ...state.bundlePurchases],
  }
  emit()
  return p
}

export function getPatientReferral(patientId: string): PatientEnrollmentReferral | undefined {
  return state.patientReferrals[patientId]
}

export async function recordPatientReferral(ref: PatientEnrollmentReferral): Promise<void> {
  state = {
    ...state,
    patientReferrals: { ...state.patientReferrals, [ref.patientId]: ref },
  }
  emit()
}

export function getPatientGoals(patientId: string): PatientGoal[] {
  return state.patientGoals[patientId] ?? []
}

export async function upsertPatientGoal(patientId: string, goal: Omit<PatientGoal, 'id'> & { id?: string }): Promise<PatientGoal> {
  await sleep(280)
  const existing = getPatientGoals(patientId)
  const saved: PatientGoal = {
    ...goal,
    id: goal.id ?? `g-${Date.now().toString(36)}`,
    patientId,
  }
  const next = goal.id ? existing.map((g) => (g.id === goal.id ? saved : g)) : [saved, ...existing]
  state = {
    ...state,
    patientGoals: { ...state.patientGoals, [patientId]: next },
  }
  emit()
  return saved
}

export async function toggleGoalCheckInToday(patientId: string, goalId: string): Promise<void> {
  const existing = getPatientGoals(patientId)
  const next = existing.map((g) => {
    if (g.id !== goalId) return g
    const done = !g.completedToday
    return {
      ...g,
      completedToday: done,
      progressPct: Math.min(100, Math.max(0, g.progressPct + (done ? 6 : -6))),
    }
  })
  state = {
    ...state,
    patientGoals: { ...state.patientGoals, [patientId]: next },
  }
  emit()
}

export async function removePatientGoal(patientId: string, goalId: string): Promise<void> {
  const existing = getPatientGoals(patientId)
  state = {
    ...state,
    patientGoals: { ...state.patientGoals, [patientId]: existing.filter((g) => g.id !== goalId) },
  }
  emit()
}
