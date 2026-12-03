// Live state for video visits, shared by every view of a call: the patient's
// app, the nurse's intake room, the doctor's lobby and call room, and guests
// joining from an invite link.
//
//  1) Visit flow. A patient who joins waits for the assigned nurse first. The
//     nurse opens a video call with them, they go over the visit details, the
//     nurse records vitals, then "Send details to Dr. Sharma". Only then does
//     the patient appear in the doctor's queue, and only then can the doctor
//     admit them.
//
//       waiting-nurse → with-nurse → ready (doctor's queue) → with-doctor → done
//
//  2) Call access. Anyone on a call — patient, family carer, nurse or doctor —
//     can invite another person (family, an interpreter, another doctor). The
//     invited person never joins on the inviter's say-so: the visit's assigned
//     nurse accepts or declines every request.

import { useSyncExternalStore } from 'react'
import { minsAgo } from '../data'
import { sleep } from '../utils'

export const ASSIGNED_NURSE = { name: 'Grace Thomas', first: 'Grace', title: 'RN · OPD Nurse' } as const
export const VISIT_DOCTOR = { id: 'p1', name: 'Dr. Ananya Sharma', short: 'Dr. Sharma' } as const

export type VisitStage = 'waiting-nurse' | 'with-nurse' | 'ready' | 'with-doctor' | 'done'
export type CheckState = 'ok' | 'warn' | 'fail' | 'pending'

export interface VisitVitals {
  bp: string
  hr: string
  spo2: string
  weight: string
  temp: string
  rr: string
}

/** What the nurse confirms with the patient on the intake call and sends to the doctor. */
export interface NurseIntake {
  complaint: string
  symptoms: string[]
  vitals: VisitVitals
  medsReviewed: boolean
  allergiesConfirmed: boolean
  notes: string
  /** Things the patient shared on the call: readings, photos, reports. */
  shared: string[]
  sentAt?: string
  sentBy?: string
}

export interface VideoVisit {
  appointmentId: string
  patientId: string
  joinedAt: string
  stage: VisitStage
  device: { camera: CheckState; mic: CheckState; network: CheckState; browser: string; bandwidth: string; networkBars: number }
  /** Answers and home-device readings the patient gave before the call. */
  previsit: {
    complaint: string
    symptoms: string[]
    reported: { label: string; value: string; flag?: 'high' | 'low' }[]
    consent: boolean
    paid: boolean
    language: string
  }
  intake?: NurseIntake
  nurseJoinedAt?: string
  readyAt?: string
  admittedAt?: string
  endedAt?: string
}

export type JoinStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'removed'
export type InviterRole = 'patient' | 'family' | 'nurse' | 'doctor'

export interface JoinRequest {
  id: string
  appointmentId: string
  /** The invite link code, /join/:code */
  code: string
  name: string
  relation: string
  contact: string
  invitedBy: { name: string; role: InviterRole }
  note?: string
  status: JoinStatus
  /** The invited person has opened the link and is waiting at the door. */
  arrived: boolean
  requestedAt: string
  decidedAt?: string
  decidedBy?: string
  reason?: string
}

interface State {
  visits: VideoVisit[]
  requests: JoinRequest[]
}

const STORAGE_KEY = 'soh.videoVisits.v1'

function seed(): State {
  return {
    visits: [
      {
        appointmentId: 'a2',
        patientId: 'u1',
        joinedAt: minsAgo(4),
        stage: 'waiting-nurse',
        device: { camera: 'ok', mic: 'ok', network: 'ok', browser: 'Chrome 131 · Android', bandwidth: '8.4 Mbps', networkBars: 4 },
        previsit: {
          complaint: 'Breathlessness on stairs and ankle swelling for 3 days',
          symptoms: ['Exertional dyspnea', 'Bilateral ankle swelling', 'Two-pillow orthopnea', 'Mild morning dizziness'],
          reported: [
            { label: 'Weight', value: '80.3 kg', flag: 'high' },
            { label: 'BP', value: '134/82' },
            { label: 'HR', value: '84 bpm', flag: 'high' },
            { label: 'SpO₂', value: '94%', flag: 'low' },
          ],
          consent: true,
          paid: true,
          language: 'English · Nepali',
        },
      },
      {
        appointmentId: 'a3',
        patientId: 'u6',
        joinedAt: minsAgo(14),
        stage: 'ready',
        device: { camera: 'ok', mic: 'warn', network: 'warn', browser: 'Safari 18 · iPad', bandwidth: '2.1 Mbps', networkBars: 2 },
        previsit: {
          complaint: 'AF rate control review — palpitations overnight',
          symptoms: ['Intermittent palpitations', 'Fatigue', 'No chest pain'],
          reported: [
            { label: 'HR', value: '96 bpm · irregular', flag: 'high' },
            { label: 'BP', value: '128/76' },
            { label: 'SpO₂', value: '97%' },
          ],
          consent: true,
          paid: false,
          language: 'English · Tamil',
        },
        nurseJoinedAt: minsAgo(11),
        readyAt: minsAgo(3),
        intake: {
          complaint: 'Palpitations on and off overnight, worse lying on the left side',
          symptoms: ['Intermittent palpitations', 'Fatigue', 'No chest pain', 'No fainting'],
          vitals: { bp: '128/76', hr: '96', spo2: '97', weight: '61.4', temp: '36.7', rr: '16' },
          medsReviewed: true,
          allergiesConfirmed: true,
          notes: 'Pulse irregular on the home monitor while on camera. Missed one dose of metoprolol yesterday. Daughter present and helping with the device.',
          shared: ['Home BP monitor reading', 'Photo of pill organiser'],
          sentAt: minsAgo(3),
          sentBy: ASSIGNED_NURSE.name,
        },
      },
    ],
    requests: [
      {
        id: 'jr-1',
        appointmentId: 'a2',
        code: 'mer-k4m2s',
        name: 'Kamala Shrestha',
        relation: 'Spouse · family carer',
        contact: '+977 98010 55210',
        invitedBy: { name: 'Rajesh Kumar Shrestha', role: 'patient' },
        status: 'accepted',
        arrived: true,
        requestedAt: minsAgo(6),
        decidedAt: minsAgo(5),
        decidedBy: ASSIGNED_NURSE.name,
      },
      {
        id: 'jr-2',
        appointmentId: 'a2',
        code: 'mer-7hq2k',
        name: 'Dr. Nikhil Batra',
        relation: 'Electrophysiologist · Meridian Heart Institute',
        contact: 'nikhil.batra@meridian.health',
        invitedBy: { name: VISIT_DOCTOR.name, role: 'doctor' },
        note: 'Rhythm opinion on ICD evaluation',
        status: 'pending',
        arrived: true,
        requestedAt: minsAgo(2),
      },
      {
        id: 'jr-3',
        appointmentId: 'a3',
        code: 'mer-p8d3w',
        name: 'Priya Venkatesh',
        relation: 'Daughter · caregiver',
        contact: '+91 94440 55762',
        invitedBy: { name: 'Lakshmi Venkatesh', role: 'patient' },
        status: 'pending',
        arrived: false,
        requestedAt: minsAgo(9),
      },
    ],
  }
}

function load(): State {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw) as State
  } catch { /* storage blocked */ }
  return seed()
}

let state: State = load()
const listeners = new Set<() => void>()
function emit() {
  try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state)) } catch { /* storage blocked */ }
  listeners.forEach((l) => l())
}
function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}
const getSnapshot = () => state

export function useVideoVisits() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

const lat = (min = 250, max = 600) => sleep(min + Math.random() * (max - min))
const now = () => new Date().toISOString()
const code = () => `mer-${Math.random().toString(36).slice(2, 7)}`

function patchVisit(appointmentId: string, patch: Partial<VideoVisit>) {
  state = { ...state, visits: state.visits.map((v) => (v.appointmentId === appointmentId ? { ...v, ...patch } : v)) }
  emit()
  return state.visits.find((v) => v.appointmentId === appointmentId)
}
function patchRequest(id: string, patch: Partial<JoinRequest>) {
  state = { ...state, requests: state.requests.map((r) => (r.id === id ? { ...r, ...patch } : r)) }
  emit()
  return state.requests.find((r) => r.id === id)
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------
export const visitFor = (appointmentId: string) => state.visits.find((v) => v.appointmentId === appointmentId)
export const requestsFor = (appointmentId: string) => state.requests.filter((r) => r.appointmentId === appointmentId)
export const requestByCode = (c: string | undefined) => (c ? state.requests.find((r) => r.code === c) : undefined)

/** People on the call besides the patient, doctor and nurse: accepted and present. */
export const guestsInCall = (appointmentId: string) =>
  state.requests.filter((r) => r.appointmentId === appointmentId && r.status === 'accepted' && r.arrived)

/** Requests the assigned nurse still has to accept or decline. */
export const pendingRequests = (appointmentId?: string) =>
  state.requests.filter((r) => r.status === 'pending' && (!appointmentId || r.appointmentId === appointmentId))

export const STAGE_LABEL: Record<VisitStage, string> = {
  'waiting-nurse': 'Waiting for nurse',
  'with-nurse': 'With nurse',
  ready: 'Ready for doctor',
  'with-doctor': 'With doctor',
  done: 'Finished',
}

// ---------------------------------------------------------------------------
// Visit flow
// ---------------------------------------------------------------------------
const DEFAULT_PREVISIT: VideoVisit['previsit'] = {
  complaint: 'Video consultation',
  symptoms: [],
  reported: [],
  consent: true,
  paid: true,
  language: 'English · Nepali',
}

/**
 * The patient opened the visit and passed the device check. They wait for the
 * nurse — a visit already under way keeps its place.
 */
export async function patientJoined(appointmentId: string, patientId: string) {
  await lat()
  const v = visitFor(appointmentId)
  if (v && v.stage !== 'done') return v
  const fresh: VideoVisit = {
    appointmentId,
    patientId,
    joinedAt: now(),
    stage: 'waiting-nurse',
    device: { camera: 'ok', mic: 'ok', network: 'ok', browser: 'Chrome · this device', bandwidth: '9.2 Mbps', networkBars: 4 },
    previsit: v?.previsit ?? DEFAULT_PREVISIT,
  }
  state = { ...state, visits: [...state.visits.filter((x) => x.appointmentId !== appointmentId), fresh] }
  emit()
  return fresh
}

/** The patient left before being seen. */
export function patientLeft(appointmentId: string) {
  const v = visitFor(appointmentId)
  if (!v || v.stage === 'with-doctor' || v.stage === 'done') return
  state = { ...state, visits: state.visits.filter((x) => x.appointmentId !== appointmentId) }
  emit()
}

/** The nurse opens the intake video call. */
export async function startNurseIntake(appointmentId: string) {
  await lat(200, 400)
  const v = visitFor(appointmentId)
  if (!v || v.stage !== 'waiting-nurse') return v
  return patchVisit(appointmentId, { stage: 'with-nurse', nurseJoinedAt: now() })
}

/** Keep the nurse's notes while the intake call is going. */
export function saveIntakeDraft(appointmentId: string, intake: NurseIntake) {
  const v = visitFor(appointmentId)
  if (!v || v.stage !== 'with-nurse') return
  patchVisit(appointmentId, { intake })
}

/** Things the patient shares during the intake call reach the nurse's panel. */
export function shareWithNurse(appointmentId: string, item: string, details?: Partial<Pick<NurseIntake, 'complaint' | 'symptoms'>> & { vitals?: Partial<VisitVitals> }) {
  const v = visitFor(appointmentId)
  if (!v) return
  const base: NurseIntake = v.intake ?? blankIntake(v)
  patchVisit(appointmentId, {
    intake: {
      ...base,
      complaint: details?.complaint ?? base.complaint,
      symptoms: details?.symptoms ?? base.symptoms,
      vitals: { ...base.vitals, ...(details?.vitals ?? {}) },
      shared: base.shared.includes(item) ? base.shared : [...base.shared, item],
    },
  })
}

/** An empty intake form, pre-filled from what the patient reported before the call. */
export function blankIntake(v: VideoVisit): NurseIntake {
  const g = (l: string) => v.previsit.reported.find((r) => r.label === l)?.value ?? ''
  return {
    complaint: v.previsit.complaint,
    symptoms: [...v.previsit.symptoms],
    vitals: {
      bp: g('BP'),
      hr: g('HR').replace(/[^\d]/g, '').slice(0, 3),
      spo2: g('SpO₂').replace(/[^\d]/g, ''),
      weight: g('Weight').replace(/[^\d.]/g, ''),
      temp: '',
      rr: '',
    },
    medsReviewed: false,
    allergiesConfirmed: false,
    notes: '',
    shared: [],
  }
}

/**
 * "Send details to Dr. Sharma": the intake is locked in and the patient joins
 * the doctor's queue. Nothing reaches the doctor before this.
 */
export async function sendToDoctor(appointmentId: string, intake: NurseIntake, by: string = ASSIGNED_NURSE.name) {
  await lat(600, 1000)
  const v = visitFor(appointmentId)
  if (!v || v.stage !== 'with-nurse') return v
  return patchVisit(appointmentId, { stage: 'ready', readyAt: now(), intake: { ...intake, sentAt: now(), sentBy: by } })
}

/** The doctor admits a patient from the queue. Only possible once the nurse has sent the details. */
export async function admitToDoctor(appointmentId: string) {
  await lat(150, 300)
  const v = visitFor(appointmentId)
  if (!v || v.stage !== 'ready') return v
  return patchVisit(appointmentId, { stage: 'with-doctor', admittedAt: now() })
}

export function endVisit(appointmentId: string) {
  const v = visitFor(appointmentId)
  if (!v || v.stage === 'done') return
  patchVisit(appointmentId, { stage: 'done', endedAt: now() })
  // Anyone still waiting at the door is turned away when the call ends.
  state = {
    ...state,
    requests: state.requests.map((r) => (r.appointmentId === appointmentId && r.status === 'pending' ? { ...r, status: 'cancelled', decidedAt: now(), reason: 'Call ended' } : r)),
  }
  emit()
}

export async function rerunDeviceCheck(appointmentId: string) {
  await lat(1200, 1800)
  const v = visitFor(appointmentId)
  if (!v) return
  return patchVisit(appointmentId, { device: { ...v.device, mic: 'ok', network: 'ok', bandwidth: '5.6 Mbps', networkBars: 3 } })
}

// ---------------------------------------------------------------------------
// Call access
// ---------------------------------------------------------------------------
export async function inviteToCall(input: {
  appointmentId: string
  name: string
  relation: string
  contact: string
  invitedBy: { name: string; role: InviterRole }
  note?: string
}): Promise<JoinRequest> {
  await lat(500, 900)
  const r: JoinRequest = {
    id: `jr-${Date.now().toString(36)}`,
    appointmentId: input.appointmentId,
    code: code(),
    name: input.name.trim(),
    relation: input.relation,
    contact: input.contact.trim(),
    invitedBy: input.invitedBy,
    note: input.note?.trim() || undefined,
    status: 'pending',
    arrived: false,
    requestedAt: now(),
  }
  state = { ...state, requests: [...state.requests, r] }
  emit()
  return r
}

/** The invited person opened their link and is at the door. */
export function markArrived(id: string) {
  return patchRequest(id, { arrived: true })
}

/** Only the visit's assigned nurse calls this. */
export async function decideJoin(id: string, decision: 'accepted' | 'declined', by: string = ASSIGNED_NURSE.name, reason?: string) {
  await lat(300, 600)
  const r = state.requests.find((x) => x.id === id)
  if (!r || r.status !== 'pending') return r
  return patchRequest(id, { status: decision, decidedAt: now(), decidedBy: by, reason })
}

/** The inviter withdraws a request that hasn't been decided. */
export function cancelInvite(id: string) {
  const r = state.requests.find((x) => x.id === id)
  if (!r || r.status !== 'pending') return
  patchRequest(id, { status: 'cancelled', decidedAt: now() })
}

/** Take someone out of the call. */
export function removeFromCall(id: string, by: string) {
  patchRequest(id, { status: 'removed', decidedAt: now(), decidedBy: by })
}

/** A guest leaves on their own. */
export function guestLeft(id: string) {
  patchRequest(id, { arrived: false })
}

/**
 * The sidebar badge on "Video consults": for the nurse, patients waiting for
 * the intake video plus requests waiting for a decision; for the doctor,
 * patients the nurse has sent and who are ready to be admitted.
 */
export function videoBadgeCount(forNurse: boolean) {
  const live = state.visits.filter((v) => v.stage !== 'done')
  if (!forNurse) return live.filter((v) => v.stage === 'ready').length
  const ids = new Set(live.map((v) => v.appointmentId))
  return live.filter((v) => v.stage === 'waiting-nurse').length + state.requests.filter((r) => r.status === 'pending' && ids.has(r.appointmentId)).length
}
