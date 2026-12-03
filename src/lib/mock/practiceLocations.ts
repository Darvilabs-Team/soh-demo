// Where each doctor practises. Most specialists in Nepal see patients at more
// than one hospital — a home OPD, an evening clinic at a sister campus, a weekly
// visiting clinic out of the valley — and each place has its own days, hours,
// slot length, fee and visit types. Booking always starts from a location, and
// the time slots shown are that location's own.

import { at, ORG, type Mode } from '../data'
import { NETWORK } from './network'

/** JavaScript weekday numbers: 0 = Sunday … 6 = Saturday. Nepal's weekly holiday is Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

export interface PracticeSession {
  days: Weekday[]
  start: string // 'HH:MM'
  end: string // 'HH:MM'
}

export interface PracticeLocation {
  id: string
  doctorId: string
  hospitalId: string
  /** For the home hospital's campuses, e.g. 'Heart Institute'. */
  campus?: string
  /** The matching ORG.locations id for the home hospital's campuses. */
  campusId?: 'loc1' | 'loc2' | 'loc3'
  address: string
  room: string
  sessions: PracticeSession[]
  slotMinutes: number
  modes: Mode[]
  /** Fee at this location when it differs from the doctor's standard fee. */
  fee?: number
  /** The doctor's main hospital — listed first and booked by default. */
  primary?: boolean
  /** Shown under the hours, e.g. 'Visiting clinic · fortnightly'. */
  note?: string
}

const SUN_THU: Weekday[] = [0, 1, 2, 3, 4]
const SUN_FRI: Weekday[] = [0, 1, 2, 3, 4, 5]
const MON_SAT: Weekday[] = [1, 2, 3, 4, 5, 6]

const L = (l: PracticeLocation) => l

export const PRACTICE_LOCATIONS: PracticeLocation[] = [
  // ---- Meridian clinicians -------------------------------------------------
  L({ id: 'p1-hi', doctorId: 'p1', hospitalId: 'h-meridian', campus: 'Heart Institute', campusId: 'loc3', address: 'Medical Avenue 12, Kathmandu', room: 'Cardiology OPD · Room 214', sessions: [{ days: SUN_THU, start: '09:30', end: '13:30' }], slotMinutes: 20, modes: ['in-person', 'video', 'text'], primary: true }),
  L({ id: 'p1-cc', doctorId: 'p1', hospitalId: 'h-meridian', campus: 'Central Campus', campusId: 'loc1', address: 'Ring Road, Block A, Kathmandu', room: 'Evening cardiac clinic · OPD 3', sessions: [{ days: [1, 3], start: '15:00', end: '18:00' }], slotMinutes: 20, modes: ['in-person', 'video'] }),
  L({ id: 'p1-himal', doctorId: 'p1', hospitalId: 'h-himal', address: 'Lakeside Road, Pokhara', room: 'Visiting cardiology clinic · Block B', sessions: [{ days: [5], start: '10:00', end: '14:00' }], slotMinutes: 30, modes: ['in-person'], fee: 1200, note: 'Visiting clinic every Friday' }),

  L({ id: 'p2-cc', doctorId: 'p2', hospitalId: 'h-meridian', campus: 'Central Campus', campusId: 'loc1', address: 'Ring Road, Block A, Kathmandu', room: 'Endocrine OPD · Room 118', sessions: [{ days: SUN_FRI, start: '10:00', end: '14:00' }], slotMinutes: 20, modes: ['in-person', 'video', 'text'], primary: true }),
  L({ id: 'p2-lk', doctorId: 'p2', hospitalId: 'h-meridian', campus: 'Lakeside Clinic', campusId: 'loc2', address: 'Lakeside, Ward 6', room: 'Diabetes clinic · Room 4', sessions: [{ days: [2, 4], start: '16:00', end: '18:30' }], slotMinutes: 30, modes: ['in-person'] }),
  L({ id: 'p2-nar', doctorId: 'p2', hospitalId: 'h-narayani', address: 'Adarsha Nagar, Birgunj', room: 'Medicine OPD · Room 9', sessions: [{ days: [1], start: '09:00', end: '12:00' }], slotMinutes: 30, modes: ['in-person', 'video'], fee: 900, note: 'Visiting clinic every Monday' }),

  L({ id: 'p3-cc', doctorId: 'p3', hospitalId: 'h-meridian', campus: 'Central Campus', campusId: 'loc1', address: 'Ring Road, Block A, Kathmandu', room: 'Paediatric OPD · Room 22', sessions: [{ days: SUN_THU, start: '09:00', end: '13:00' }], slotMinutes: 20, modes: ['in-person', 'video'], primary: true }),
  L({ id: 'p3-sun', doctorId: 'p3', hospitalId: 'h-sunrise', address: 'Jawalakhel, Lalitpur', room: 'Well-baby clinic · Ground floor', sessions: [{ days: [1, 3, 5], start: '15:00', end: '18:00' }], slotMinutes: 20, modes: ['in-person'], fee: 900 }),

  L({ id: 'p4-lk', doctorId: 'p4', hospitalId: 'h-meridian', campus: 'Lakeside Clinic', campusId: 'loc2', address: 'Lakeside, Ward 6', room: 'Skin clinic · Room 7', sessions: [{ days: SUN_THU, start: '10:00', end: '15:00' }], slotMinutes: 20, modes: ['in-person', 'video', 'text'], primary: true }),
  L({ id: 'p4-lv', doctorId: 'p4', hospitalId: 'h-lakeview', address: 'Prithvi Chowk, Pokhara', room: 'Day-care procedure room', sessions: [{ days: [5], start: '09:00', end: '12:00' }], slotMinutes: 30, modes: ['in-person'], fee: 900, note: 'Procedures and follow-ups' }),

  L({ id: 'p5-cc', doctorId: 'p5', hospitalId: 'h-meridian', campus: 'Central Campus', campusId: 'loc1', address: 'Ring Road, Block A, Kathmandu', room: 'Orthopaedic OPD · Room 140', sessions: [{ days: [2, 4], start: '14:00', end: '16:00' }], slotMinutes: 30, modes: ['in-person', 'video'], primary: true }),
  L({ id: 'p5-ann', doctorId: 'p5', hospitalId: 'h-annapurna', address: 'Maharajgunj, Kathmandu', room: 'Spine & joint clinic', sessions: [{ days: [0], start: '10:00', end: '12:00' }], slotMinutes: 30, modes: ['in-person'], fee: 1500, note: 'Sunday spine & joint clinic' }),

  L({ id: 'p6-lk', doctorId: 'p6', hospitalId: 'h-meridian', campus: 'Lakeside Clinic', campusId: 'loc2', address: 'Lakeside, Ward 6', room: 'General medicine · Room 2', sessions: [{ days: SUN_FRI, start: '08:30', end: '13:00' }], slotMinutes: 15, modes: ['in-person', 'video', 'text'], primary: true }),
  L({ id: 'p6-cc', doctorId: 'p6', hospitalId: 'h-meridian', campus: 'Central Campus', campusId: 'loc1', address: 'Ring Road, Block A, Kathmandu', room: 'Evening OPD · Room 31', sessions: [{ days: [0, 2, 4], start: '16:00', end: '19:00' }], slotMinutes: 15, modes: ['in-person'] }),

  L({ id: 'p7-cc', doctorId: 'p7', hospitalId: 'h-meridian', campus: 'Central Campus', campusId: 'loc1', address: 'Ring Road, Block A, Kathmandu', room: 'Stroke & neuro clinic · Room 152', sessions: [{ days: [1, 3, 5], start: '11:00', end: '12:30' }], slotMinutes: 30, modes: ['in-person', 'video'], primary: true }),
  L({ id: 'p7-ann', doctorId: 'p7', hospitalId: 'h-annapurna', address: 'Maharajgunj, Kathmandu', room: 'Neuro-rehab review clinic', sessions: [{ days: [2], start: '14:00', end: '17:00' }], slotMinutes: 30, modes: ['in-person'], fee: 1800 }),

  L({ id: 'p8-cc', doctorId: 'p8', hospitalId: 'h-meridian', campus: 'Central Campus', campusId: 'loc1', address: 'Ring Road, Block A, Kathmandu', room: 'Antenatal OPD · Room 60', sessions: [{ days: SUN_THU, start: '09:00', end: '13:00' }], slotMinutes: 20, modes: ['in-person', 'video', 'text'], primary: true }),
  L({ id: 'p8-lk', doctorId: 'p8', hospitalId: 'h-meridian', campus: 'Lakeside Clinic', campusId: 'loc2', address: 'Lakeside, Ward 6', room: 'Women’s health · Room 5', sessions: [{ days: [5], start: '10:00', end: '13:00' }], slotMinutes: 20, modes: ['in-person'] }),

  // ---- Clinicians at other hospitals on the network --------------------------
  L({ id: 'np1-him', doctorId: 'np1', hospitalId: 'h-himal', address: 'Lakeside Road, Pokhara', room: 'Cardiology OPD · Room 12', sessions: [{ days: SUN_FRI, start: '09:00', end: '14:00' }], slotMinutes: 20, modes: ['video', 'in-person'], primary: true }),
  L({ id: 'np1-lv', doctorId: 'np1', hospitalId: 'h-lakeview', address: 'Prithvi Chowk, Pokhara', room: 'Echo & ECG clinic', sessions: [{ days: [2, 4], start: '16:00', end: '18:00' }], slotMinutes: 30, modes: ['in-person'], fee: 1000 }),

  L({ id: 'np2-sun', doctorId: 'np2', hospitalId: 'h-sunrise', address: 'Jawalakhel, Lalitpur', room: 'Paediatric OPD · Room 3', sessions: [{ days: SUN_FRI, start: '09:00', end: '14:00' }], slotMinutes: 20, modes: ['video', 'in-person', 'text'], primary: true }),
  L({ id: 'np2-lk', doctorId: 'np2', hospitalId: 'h-meridian', campus: 'Lakeside Clinic', campusId: 'loc2', address: 'Lakeside, Ward 6', room: 'Paediatric asthma clinic', sessions: [{ days: [3], start: '16:00', end: '18:00' }], slotMinutes: 20, modes: ['in-person'], fee: 1100 }),

  L({ id: 'np3-nar', doctorId: 'np3', hospitalId: 'h-narayani', address: 'Adarsha Nagar, Birgunj', room: 'Medicine OPD · Room 4', sessions: [{ days: SUN_FRI, start: '10:00', end: '15:00' }], slotMinutes: 15, modes: ['video', 'in-person', 'text'], primary: true }),

  L({ id: 'np4-ann', doctorId: 'np4', hospitalId: 'h-annapurna', address: 'Maharajgunj, Kathmandu', room: 'Neurosurgery OPD', sessions: [{ days: SUN_THU, start: '10:00', end: '15:00' }], slotMinutes: 30, modes: ['in-person', 'video'], primary: true }),
  L({ id: 'np4-cc', doctorId: 'np4', hospitalId: 'h-meridian', campus: 'Central Campus', campusId: 'loc1', address: 'Ring Road, Block A, Kathmandu', room: 'Spine second-opinion clinic', sessions: [{ days: [5], start: '09:00', end: '12:00' }], slotMinutes: 30, modes: ['in-person'], fee: 1800 }),

  L({ id: 'np5-gh', doctorId: 'np5', hospitalId: 'h-ganga', address: 'Lanka, Varanasi', room: 'EP Suite 3', sessions: [{ days: [3, 6], start: '15:00', end: '17:00' }], slotMinutes: 30, modes: ['video', 'in-person'], primary: true }),
  L({ id: 'np5-hi', doctorId: 'np5', hospitalId: 'h-meridian', campus: 'Heart Institute', campusId: 'loc3', address: 'Medical Avenue 12, Kathmandu', room: 'Device & rhythm clinic', sessions: [{ days: [4], start: '15:00', end: '17:00' }], slotMinutes: 30, modes: ['in-person'], fee: 1800, note: 'Visiting clinic every Thursday' }),

  L({ id: 'np6-dc', doctorId: 'np6', hospitalId: 'h-deccan', address: 'Erandwane, Pune', room: 'Fetal medicine unit', sessions: [{ days: MON_SAT, start: '09:30', end: '13:30' }], slotMinutes: 20, modes: ['video', 'in-person', 'text'], primary: true }),
]

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

const hospitalById = new Map(NETWORK.map((h) => [h.id, h]))

/**
 * A doctor's practice locations, main hospital first. On a hospital's own
 * white-label website (`tenant`) only that hospital's campuses are listed.
 */
export function practiceLocationsFor(doctorId: string, scope: 'network' | 'tenant' = 'network'): PracticeLocation[] {
  const own = PRACTICE_LOCATIONS.filter((l) => l.doctorId === doctorId)
  // A clinician added in the console before their locations are set up sees patients at Central Campus OPD hours.
  const all = own.length ? own : [L({ id: `${doctorId}-main`, doctorId, hospitalId: 'h-meridian', campus: 'Central Campus', campusId: 'loc1', address: 'Ring Road, Block A, Kathmandu', room: 'General OPD', sessions: [{ days: SUN_FRI, start: '10:00', end: '14:00' }], slotMinutes: 20, modes: ['in-person', 'video', 'text'], primary: true })]
  return all
    .filter((l) => scope === 'network' || l.hospitalId === 'h-meridian')
    .sort((a, b) => Number(!!b.primary) - Number(!!a.primary))
}

export function practiceLocationById(id: string | null | undefined): PracticeLocation | undefined {
  return id ? PRACTICE_LOCATIONS.find((l) => l.id === id) : undefined
}

export type BrandNames = { name: string; short: string }

/** Display name, hospital name and city for a location, using the white-label brand for the home hospital. */
export function describeLocation(l: PracticeLocation, brand?: BrandNames) {
  const h = hospitalById.get(l.hospitalId)
  const home = l.hospitalId === 'h-meridian'
  const hospitalName = home ? brand?.name ?? h?.name ?? ORG.name : h?.name ?? l.hospitalId
  const hospitalShort = home ? brand?.short ?? h?.short ?? ORG.short : h?.short ?? l.hospitalId
  return {
    title: home && l.campus ? `${hospitalShort} ${l.campus}` : hospitalName,
    hospitalName,
    hospitalShort,
    city: h?.city ?? 'Kathmandu',
    brandColor: h?.brand,
  }
}

/** Fee at a location — its own fee, or the doctor's standard fee. Text consults are half price. */
export function locationFee(l: PracticeLocation | undefined, standardFee: number, mode: Mode = 'in-person') {
  const base = l?.fee ?? standardFee
  return mode === 'text' ? Math.round(base * 0.5) : base
}

const weekdayOf = (dayOffset: number) => new Date(at(dayOffset, '12:00')).getDay() as Weekday

export function sessionsOn(l: PracticeLocation, dayOffset: number) {
  const wd = weekdayOf(dayOffset)
  return l.sessions.filter((s) => s.days.includes(wd))
}

export const isOpenOn = (l: PracticeLocation, dayOffset: number) => sessionsOn(l, dayOffset).length > 0

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const toHhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }

/**
 * The bookable times at one location on one day: generated from that
 * location's own sessions and slot length. Some are already taken; past times
 * today are closed. An empty list means the doctor isn't at this location that day.
 */
export function slotsAt(l: PracticeLocation, dayOffset: number): { time: string; available: boolean }[] {
  const nowHHMM = new Date().toTimeString().slice(0, 5)
  const out: { time: string; available: boolean }[] = []
  for (const s of sessionsOn(l, dayOffset)) {
    for (let t = toMin(s.start); t + l.slotMinutes <= toMin(s.end); t += l.slotMinutes) {
      const time = toHhmm(t)
      const taken = hash(`${l.id}:${dayOffset}:${time}`) % 4 === 0
      out.push({ time, available: !taken && (dayOffset > 0 || time > nowHHMM) })
    }
  }
  return out
}

/** The first day (within `horizon` days, from `from`) with an open slot at this location. */
export function firstOpenDay(l: PracticeLocation, from = 0, horizon = 14): number | null {
  for (let d = from; d < horizon; d++) if (slotsAt(l, d).some((s) => s.available)) return d
  return null
}

/** The next open slot at this location within two weeks, if any. */
export function nextOpening(l: PracticeLocation, horizon = 14): { day: number; time: string } | null {
  const day = firstOpenDay(l, 0, horizon)
  if (day === null) return null
  return { day, time: slotsAt(l, day).find((s) => s.available)!.time }
}

/** Compact hours, e.g. 'Sun–Thu · 09:30–13:30' or 'Mon, Wed · 15:00–18:00'. */
export function hoursLabel(l: PracticeLocation) {
  return l.sessions.map((s) => `${daysLabel(s.days)} · ${s.start}–${s.end}`).join(' · ')
}

export function daysLabel(days: Weekday[]) {
  const d = [...days].sort((a, b) => a - b)
  const run = d.length > 2 && d.every((v, i) => i === 0 || v === d[i - 1] + 1)
  return run ? `${WEEKDAY_SHORT[d[0]]}–${WEEKDAY_SHORT[d[d.length - 1]]}` : d.map((x) => WEEKDAY_SHORT[x]).join(', ')
}
