// Shared SaaS public directory & visibility store for Second Option Health.
// Powers:
//  1) Clinician & Practice Admin controls ("Set profile as public", SOH network
//     marketplace syndication, guest self-booking, fee visibility)
//  2) Unauthenticated guest doctor search (/doctors) across the Second Option
//     Health multi-hospital network OR scoped to a single white-label hospital
//  3) Guest profile inspection & OTP-verified guest slot booking (/doctors/:id)

import { useSyncExternalStore } from 'react'
import { api } from '../api'
import { at, ORG, PROVIDERS, type Mode, type Provider } from '../data'
import { NETWORK, type NetworkHospital } from './network'
import { sleep } from '../utils'
import { describeLocation, locationFee, type BrandNames, type PracticeLocation } from './practiceLocations'

export interface ProviderPublicSettings {
  providerId: string
  /** Listed on the hospital's public website & /doctors guest directory */
  isPublic: boolean
  /** Syndicated to the Second Option Health multi-hospital SaaS marketplace */
  marketplaceListed: boolean
  /** Guests can book open slots directly with SMS OTP (without prior account) */
  guestBookingEnabled: boolean
  /** Accepting new walk-in / first-time patients */
  acceptingNewPatients: boolean
  /** Medical council registration shown on public profile */
  registration: string
  /** Optional overridden bio / fee / languages edited from Console */
  bioOverride?: string
  feeOverride?: number
  languagesOverride?: string[]
  educationOverride?: string[]
  updatedAt: string
}

export interface TenantPublicConfig {
  hospitalId: string
  /** Master switch for the hospital's public /doctors directory */
  publicDirectoryEnabled: boolean
  /** Syndicate public clinicians into Second Option Health network search */
  sohMarketplaceSyndication: boolean
  /** Allow unauthenticated visitors to book via mobile OTP */
  allowGuestBooking: boolean
  /** Show consultation fees publicly without sign-in */
  showFeesPublicly: boolean
}

export interface PublicDoctor extends Provider {
  hospitalId: string
  hospitalName: string
  hospitalShort: string
  hospitalCity: string
  hospitalCountry: NetworkHospital['country']
  hospitalBrand: string
  currencyLabel: string
  registration: string
  isPublic: boolean
  marketplaceListed: boolean
  guestBookingEnabled: boolean
  acceptingNewPatients: boolean
  isPrimaryTenant: boolean
}

export interface GuestBookingRecord {
  ref: string
  appointmentId?: string
  patientName: string
  phone: string
  email?: string
  city: string
  doctorId: string
  doctorName: string
  specialty: string
  hospitalName: string
  location: string
  mode: Mode
  startIso: string
  duration: number
  fee: number
  paid: boolean
  paymentMethod: string
  createdAt: string
}

// Sister-hospital clinicians across the Second Option Health SaaS network
// so guests browsing the SaaS marketplace see real multi-hospital inventory.
const NETWORK_EXTRA_PROVIDERS: (Provider & { hospitalId: string; registration: string })[] = [
  {
    id: 'np1',
    hospitalId: 'h-himal',
    name: 'Dr. Dipak Gurung',
    title: 'MD, DM (Cardiology)',
    specialty: 'Clinical & Preventive Cardiologist',
    department: 'Cardiology',
    location: 'Himal Care Hospital · Pokhara',
    rating: 4.8,
    reviews: 618,
    years: 14,
    languages: ['English', 'Nepali', 'Hindi'],
    fee: 1100,
    modes: ['video', 'in-person'],
    nextSlot: at(0, '15:00'),
    bio: 'Leads regional cardiac rehabilitation and tele-echocardiography across Gandaki Province.',
    education: ['DM Cardiology —SGPGI Lucknow', 'MD Internal Medicine — NAMS Bir Hospital'],
    avatar: 'DG',
    online: true,
    registration: 'NMC-11842',
  },
  {
    id: 'np2',
    hospitalId: 'h-sunrise',
    name: 'Dr. Rachana Shrestha',
    title: 'MD (Pediatrics), Fellowship Pediatric Pulmonology',
    specialty: 'Senior Pediatrician',
    department: 'Pediatrics',
    location: "Sunrise Children's Hospital · Lalitpur",
    rating: 4.9,
    reviews: 1420,
    years: 13,
    languages: ['English', 'Nepali'],
    fee: 950,
    modes: ['video', 'in-person', 'text'],
    nextSlot: at(0, '16:30'),
    bio: 'Childhood asthma, growth clinics, and family-centred developmental pediatrics.',
    education: ['MD Pediatrics — IOM, TU', 'Pediatric Pulmonology — KK Women’s & Children’s Singapore'],
    avatar: 'RS',
    online: true,
    registration: 'NMC-12910',
  },
  {
    id: 'np3',
    hospitalId: 'h-narayani',
    name: 'Dr. Santosh Yadav',
    title: 'MD (Internal Medicine)',
    specialty: 'Senior Consultant Physician & Diabetologist',
    department: 'Internal Medicine',
    location: 'Narayani MCTH · Birgunj',
    rating: 4.7,
    reviews: 890,
    years: 15,
    languages: ['English', 'Nepali', 'Hindi', 'Maithili'],
    fee: 800,
    modes: ['video', 'in-person', 'text'],
    nextSlot: at(0, '15:30'),
    bio: 'Metabolic syndrome, tropical infectious diseases, and cross-border continuity care.',
    education: ['MD Internal Medicine — BPKIHS Dharan'],
    avatar: 'SY',
    online: true,
    registration: 'NMC-10988',
  },
  {
    id: 'np4',
    hospitalId: 'h-annapurna',
    name: 'Dr. Binod Acharya',
    title: 'MCh (Neurosurgery), Stroke Rehab Lead',
    specialty: 'Neurosurgeon & Neuro-Rehab Specialist',
    department: 'Neurology',
    location: 'Annapurna Neuro Rehab · Kathmandu',
    rating: 4.9,
    reviews: 775,
    years: 19,
    languages: ['English', 'Nepali', 'Hindi'],
    fee: 1500,
    modes: ['in-person', 'video'],
    nextSlot: at(1, '10:30'),
    bio: 'Post-stroke motor recovery, spine surgery second opinions, and multidisciplinary neuro-rehab.',
    education: ['MCh Neurosurgery — AIIMS New Delhi', 'Fellowship Cerebrovascular Surgery — Nagoya'],
    avatar: 'BA',
    online: false,
    registration: 'NMC-9412',
  },
  {
    id: 'np5',
    hospitalId: 'h-ganga',
    name: 'Dr. Saurabh Mishra',
    title: 'MD, DM (Cardiology), FESC',
    specialty: 'Electrophysiologist & Heart Failure Specialist',
    department: 'Cardiology',
    location: 'Ganga Heart & Vascular Institute · Varanasi',
    rating: 4.9,
    reviews: 1640,
    years: 17,
    languages: ['English', 'Hindi'],
    fee: 1400,
    modes: ['video', 'in-person'],
    nextSlot: at(0, '16:00'),
    bio: 'Arrhythmia ablation, pacemaker/ICD device clinics, and cross-network second-opinion cardiology.',
    education: ['DM Cardiology — BHU IMS', 'EP Fellowship — Royal Brompton London'],
    avatar: 'SM',
    online: true,
    registration: 'MCI-48219',
  },
  {
    id: 'np6',
    hospitalId: 'h-deccan',
    name: 'Dr. Anjali Deshmukh',
    title: 'MS (OBG), Fellowship Fetal Medicine',
    specialty: 'High-Risk Obstetrician & Fetal Medicine Specialist',
    department: 'Obstetrics & Gynecology',
    location: 'Deccan Women & Child Hospital · Pune',
    rating: 4.8,
    reviews: 1085,
    years: 14,
    languages: ['English', 'Hindi', 'Marathi'],
    fee: 1250,
    modes: ['video', 'in-person', 'text'],
    nextSlot: at(1, '09:30'),
    bio: 'High-risk maternal care, prenatal genetic counselling, and second-opinion fetal anomaly scans.',
    education: ['MS OBG — BJ Medical College Pune', 'Fetal Medicine Foundation — UK'],
    avatar: 'AD',
    online: false,
    registration: 'MMC-201184',
  },
]

interface StoreState {
  tenantConfig: TenantPublicConfig
  providerSettings: Record<string, ProviderPublicSettings>
  guestBookings: GuestBookingRecord[]
}

const STORAGE_KEY = 'soh.publicDirectory.v1'

function defaultState(): StoreState {
  const nowIso = new Date().toISOString()
  const providerSettings: Record<string, ProviderPublicSettings> = {}

  PROVIDERS.forEach((p, i) => {
    providerSettings[p.id] = {
      providerId: p.id,
      // p7 (Dr. Meera Iyer, Neuro ICU / Stroke) starts as internal-referral-only so
      // hospital admins see both Public and Internal-only states out of the box.
      isPublic: p.id !== 'p7',
      marketplaceListed: p.id !== 'p7',
      guestBookingEnabled: p.id !== 'p7',
      acceptingNewPatients: true,
      registration: `NMC-${10420 + i * 377}`,
      updatedAt: nowIso,
    }
  })

  NETWORK_EXTRA_PROVIDERS.forEach((p) => {
    providerSettings[p.id] = {
      providerId: p.id,
      isPublic: true,
      marketplaceListed: true,
      guestBookingEnabled: true,
      acceptingNewPatients: true,
      registration: p.registration,
      updatedAt: nowIso,
    }
  })

  return {
    tenantConfig: {
      hospitalId: 'h-meridian',
      publicDirectoryEnabled: true,
      sohMarketplaceSyndication: true,
      allowGuestBooking: true,
      showFeesPublicly: true,
    },
    providerSettings,
    guestBookings: [],
  }
}

let state: StoreState = (() => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as StoreState
      if (parsed?.tenantConfig && parsed?.providerSettings) return parsed
    }
  } catch { /* ignore */ }
  return defaultState()
})()

const listeners = new Set<() => void>()
function emit() {
  try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state)) } catch { /* ignore */ }
  listeners.forEach((l) => l())
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

function getSnapshot(): StoreState {
  return state
}

export function usePublicDirectory() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function getProviderPublicSettings(providerId: string): ProviderPublicSettings {
  return state.providerSettings[providerId] ?? {
    providerId,
    isPublic: true,
    marketplaceListed: true,
    guestBookingEnabled: true,
    acceptingNewPatients: true,
    registration: 'NMC-11000',
    updatedAt: new Date().toISOString(),
  }
}

export async function updateProviderPublicSettings(
  providerId: string,
  patch: Partial<ProviderPublicSettings>,
  instant = false,
): Promise<ProviderPublicSettings> {
  if (!instant) await sleep(280)
  const prev = getProviderPublicSettings(providerId)
  const next: ProviderPublicSettings = {
    ...prev,
    ...patch,
    providerId,
    // If profile is made non-public, marketplace & guest booking effectively require public listing
    marketplaceListed: patch.isPublic === false ? false : (patch.marketplaceListed ?? prev.marketplaceListed),
    updatedAt: new Date().toISOString(),
  }
  state = {
    ...state,
    providerSettings: {
      ...state.providerSettings,
      [providerId]: next,
    },
  }
  emit()
  return next
}

export async function updateTenantPublicConfig(
  patch: Partial<TenantPublicConfig>,
  instant = false,
): Promise<TenantPublicConfig> {
  if (!instant) await sleep(280)
  const next: TenantPublicConfig = { ...state.tenantConfig, ...patch }
  state = { ...state, tenantConfig: next }
  emit()
  return next
}

const hospMap = new Map(NETWORK.map((h) => [h.id, h]))

function hydrateDoctor(
  base: Provider,
  hospitalId: string,
  brandOverride?: { name: string; short: string; color: string },
): PublicDoctor {
  const h = hospMap.get(hospitalId) ?? NETWORK[0]
  const cfg = getProviderPublicSettings(base.id)
  const isPrimary = hospitalId === 'h-meridian'
  return {
    ...base,
    bio: cfg.bioOverride ?? base.bio,
    fee: cfg.feeOverride ?? base.fee,
    languages: cfg.languagesOverride ?? base.languages,
    education: cfg.educationOverride ?? base.education,
    hospitalId,
    hospitalName: isPrimary && brandOverride ? brandOverride.name : h.name,
    hospitalShort: isPrimary && brandOverride ? brandOverride.short : h.short,
    hospitalCity: h.city,
    hospitalCountry: h.country,
    hospitalBrand: isPrimary && brandOverride ? brandOverride.color : h.brand,
    currencyLabel: h.currency === 'INR' ? '₹' : ORG.currency,
    registration: cfg.registration,
    isPublic: cfg.isPublic,
    marketplaceListed: cfg.marketplaceListed,
    guestBookingEnabled: cfg.guestBookingEnabled && (!isPrimary || state.tenantConfig.allowGuestBooking),
    acceptingNewPatients: cfg.acceptingNewPatients,
    isPrimaryTenant: isPrimary,
  }
}

export function buildAllCatalogDoctors(brandOverride?: { name: string; short: string; color: string }): PublicDoctor[] {
  const meridianDocs = PROVIDERS.map((p) => hydrateDoctor(p, 'h-meridian', brandOverride))
  const extraDocs = NETWORK_EXTRA_PROVIDERS.map((p) => hydrateDoctor(p, p.hospitalId, brandOverride))
  return [...meridianDocs, ...extraDocs]
}

/**
 * Returns doctors visible to unauthenticated guests based on scope:
 * - `'network'`: Second Option Health SaaS multi-hospital marketplace
 * - `'tenant'`: Single white-label hospital website (Meridian / active brand)
 */
export function getVisiblePublicDoctors(
  scope: 'network' | 'tenant',
  brandOverride?: { name: string; short: string; color: string },
): PublicDoctor[] {
  const all = buildAllCatalogDoctors(brandOverride)
  const tc = state.tenantConfig
  return all.filter((d) => {
    if (!d.isPublic) return false
    if (d.isPrimaryTenant && !tc.publicDirectoryEnabled) return false
    if (scope === 'tenant') return d.isPrimaryTenant
    // scope === 'network'
    if (d.isPrimaryTenant && !tc.sohMarketplaceSyndication) return false
    return d.marketplaceListed
  })
}

export function getPublicDoctorById(
  id: string,
  brandOverride?: { name: string; short: string; color: string },
): PublicDoctor | undefined {
  return buildAllCatalogDoctors(brandOverride).find((d) => d.id === id)
}

export function getLiveSlotTimes(dayOffset: number): { time: string; available: boolean }[] {
  const base = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00']
  const nowHHMM = new Date().toTimeString().slice(0, 5)
  return base.map((t, i) => ({
    time: t,
    available: (i * 7 + dayOffset * 3) % 5 !== 0 && (dayOffset > 0 || t > nowHHMM),
  }))
}

export async function bookGuestAppointment(input: {
  doctor: PublicDoctor
  mode: Mode
  startIso: string
  patientName: string
  phone: string
  email?: string
  city: string
  reason: string
  paymentMethod: string
  paid: boolean
  /** The practice location booked. Its fee and slot length apply. */
  location?: PracticeLocation
  /** The home hospital's white-label names, for its campuses. */
  brand?: BrandNames
}): Promise<GuestBookingRecord> {
  await sleep(650)
  const loc = input.location
  const duration = input.mode === 'text' ? 20 : loc?.slotMinutes ?? (input.mode === 'in-person' ? 30 : 20)
  const fee = locationFee(loc, input.doctor.fee, input.mode)
  const where = loc ? describeLocation(loc, input.brand) : undefined
  let appointmentId: string | undefined

  // A booking with one of this hospital's clinicians at one of its own campuses
  // also goes into the live console, so the doctor and front desk see it in
  // Schedule and Patients. Visiting clinics at other hospitals are booked in
  // that hospital's own system.
  if (input.doctor.isPrimaryTenant && (!loc || loc.hospitalId === 'h-meridian')) {
    const pt = await api.createPatient({
      name: input.patientName,
      phone: input.phone,
      email: input.email || '',
      city: input.city || 'Kathmandu',
      category: 'Online guest',
      provider: input.doctor.id,
    })
    const appt = await api.book({
      patientId: pt.id,
      providerId: input.doctor.id,
      start: input.startIso || new Date().toISOString(),
      duration,
      mode: input.mode,
      reason: `${input.reason || 'Online consultation'}${loc?.campus ? ` · ${loc.campus}` : ''}`,
      service: input.mode === 'video' ? 'Video consultation' : input.mode === 'text' ? 'Text consultation' : 'New consultation',
      fee,
      paid: input.paid,
    })
    appointmentId = appt.id
  }

  const record: GuestBookingRecord = {
    ref: `SOH-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    appointmentId,
    patientName: input.patientName,
    phone: input.phone,
    email: input.email,
    city: input.city,
    doctorId: input.doctor.id,
    doctorName: input.doctor.name,
    specialty: input.doctor.specialty,
    hospitalName: where?.hospitalName ?? input.doctor.hospitalName,
    location: where ? `${where.title} · ${loc!.room}` : input.doctor.location,
    mode: input.mode,
    startIso: input.startIso,
    duration,
    fee,
    paid: input.paid,
    paymentMethod: input.paymentMethod,
    createdAt: new Date().toISOString(),
  }

  state = {
    ...state,
    guestBookings: [record, ...state.guestBookings],
  }
  emit()
  return record
}
