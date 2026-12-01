// Appointment operations: reminders, confirmation, no-shows and the waiting
// list (SRS 3.26).

import { at, minsAgo, PATIENTS, PROVIDERS, type Mode } from '../data'
import { sleep } from '../utils'
import { pushAudit } from './auditx'
import { createStore } from './store'

const lat = (min = 300, max = 700) => sleep(min + Math.random() * (max - min))
const pname = (id: string) => PATIENTS.find((p) => p.id === id)?.name ?? id
const dname = (id: string) => PROVIDERS.find((p) => p.id === id)?.name ?? id

export type Outcome = 'confirmed' | 'unconfirmed' | 'cancelled' | 'no-show' | 'completed' | 'rescheduled' | 'arrived'
export interface OpsAppt { id: string; time: string; patientId: string; providerId: string; mode: Mode; outcome: Outcome; reminders: { channel: string; at: string; state: 'sent' | 'read' | 'replied' }[]; reason?: string; filledFrom?: string; risk: number }
export interface WaitEntry { id: string; patientId: string; providerId: string; window: string; mode: Mode; joined: string; priority: 'routine' | 'priority'; state: 'waiting' | 'offered' | 'booked'; offeredAt?: string; note?: string }
export interface ReminderRule { id: string; when: string; channel: 'WhatsApp' | 'SMS' | 'Email' | 'Push'; template: string; on: boolean }
export interface Policy { graceMinutes: number; lateCancelHours: number; lateFee: number; noShowFee: number; membershipStrikes: number; waiveFirst: boolean; autoOffer: boolean; offerMinutes: number }

export const NO_SHOW_REASONS = ['No contact on the day', 'Patient unwell', 'Transport or weather', 'Forgot the appointment', 'Arrived after grace period']
export const CANCEL_REASONS = ['Patient request', 'Provider unavailable', 'Clinical reason', 'Duplicate booking', 'Payment not completed']
export const RESCHEDULE_REASONS = ['Patient request', 'Provider running late', 'Clinical priority change']

const r = (channel: string, offset: number, state: 'sent' | 'read' | 'replied') => ({ channel, at: minsAgo(offset), state })
function seed() {
  const appts: OpsAppt[] = [
    { id: 'op1', time: at(0, '09:00'), patientId: 'u10', providerId: 'p1', mode: 'in-person', outcome: 'completed', reminders: [r('WhatsApp', 4300, 'replied'), r('SMS', 1440, 'read')], risk: 0.04 },
    { id: 'op2', time: at(0, '09:30'), patientId: 'u11', providerId: 'p4', mode: 'in-person', outcome: 'no-show', reason: 'No contact on the day', reminders: [r('WhatsApp', 4300, 'sent'), r('SMS', 1440, 'sent'), r('Push', 120, 'sent')], risk: 0.62 },
    { id: 'op3', time: at(0, '10:30'), patientId: 'u1', providerId: 'p1', mode: 'video', outcome: 'arrived', reminders: [r('WhatsApp', 4300, 'replied'), r('Push', 120, 'read')], risk: 0.05 },
    { id: 'op4', time: at(0, '11:15'), patientId: 'u6', providerId: 'p1', mode: 'video', outcome: 'confirmed', reminders: [r('WhatsApp', 4300, 'replied'), r('SMS', 1440, 'read')], risk: 0.08 },
    { id: 'op5', time: at(0, '12:00'), patientId: 'u5', providerId: 'p1', mode: 'in-person', outcome: 'arrived', reminders: [r('WhatsApp', 4300, 'replied')], risk: 0.06 },
    { id: 'op6', time: at(0, '14:00'), patientId: 'u9', providerId: 'p6', mode: 'in-person', outcome: 'unconfirmed', reminders: [r('WhatsApp', 4300, 'sent'), r('SMS', 1440, 'sent')], risk: 0.41 },
    { id: 'op7', time: at(0, '14:30'), patientId: 'u3', providerId: 'p2', mode: 'in-person', outcome: 'confirmed', reminders: [r('WhatsApp', 4300, 'replied')], risk: 0.11 },
    { id: 'op8', time: at(0, '15:30'), patientId: 'u8', providerId: 'p5', mode: 'in-person', outcome: 'confirmed', reminders: [r('Email', 4300, 'read'), r('SMS', 1440, 'replied')], risk: 0.07 },
    { id: 'op9', time: at(0, '16:00'), patientId: 'u12', providerId: 'p6', mode: 'video', outcome: 'unconfirmed', reminders: [r('SMS', 1440, 'sent')], risk: 0.33 },
    { id: 'op10', time: at(0, '16:30'), patientId: 'u2', providerId: 'p8', mode: 'in-person', outcome: 'confirmed', reminders: [r('WhatsApp', 4300, 'replied'), r('Push', 120, 'read')], risk: 0.09 },
    { id: 'op11', time: at(0, '17:15'), patientId: 'u4', providerId: 'p4', mode: 'video', outcome: 'cancelled', reason: 'Patient request', reminders: [r('WhatsApp', 1500, 'replied')], risk: 0.2 },
  ]
  const waitlist: WaitEntry[] = [
    { id: 'w1', patientId: 'u5', providerId: 'p1', window: 'Any weekday afternoon', mode: 'in-person', joined: at(-3, '10:00'), priority: 'priority', state: 'waiting', note: 'Exertional chest discomfort — earlier review requested by GP' },
    { id: 'w2', patientId: 'u9', providerId: 'p4', window: 'This week, after 15:00', mode: 'video', joined: at(-2, '18:20'), priority: 'routine', state: 'waiting' },
    { id: 'w3', patientId: 'u12', providerId: 'p6', window: 'Tomorrow morning', mode: 'video', joined: at(-1, '09:10'), priority: 'routine', state: 'waiting' },
    { id: 'w4', patientId: 'u7', providerId: 'p3', window: 'Saturday', mode: 'in-person', joined: at(-1, '12:00'), priority: 'routine', state: 'waiting' },
  ]
  const rules: ReminderRule[] = [
    { id: 'rr1', when: '72 hours before', channel: 'WhatsApp', template: 'Confirm, reschedule or cancel with one tap', on: true },
    { id: 'rr2', when: '24 hours before', channel: 'SMS', template: 'Reply 1 to confirm, 2 to reschedule', on: true },
    { id: 'rr3', when: '2 hours before', channel: 'Push', template: 'Join link or clinic directions', on: true },
    { id: 'rr4', when: '24 hours before', channel: 'Email', template: 'Visit summary and preparation', on: false },
    { id: 'rr5', when: 'After a no-show', channel: 'WhatsApp', template: 'Rebooking link, no fee for first miss', on: true },
  ]
  const policy: Policy = { graceMinutes: 15, lateCancelHours: 12, lateFee: 300, noShowFee: 500, membershipStrikes: 3, waiveFirst: true, autoOffer: true, offerMinutes: 20 }
  return { appts, waitlist, rules, policy }
}
const store = createStore(seed())
export const useApptOps = () => store.use()

export const TREND = Array.from({ length: 12 }, (_, i) => ({
  week: `W${i + 1}`,
  noShow: Math.round((i < 4 ? 14.2 - i * 0.3 : 11 - (i - 4) * 0.55 + Math.sin(i) * 0.4) * 10) / 10,
  cancel: Math.round((8.5 - i * 0.18 + Math.cos(i) * 0.5) * 10) / 10,
  filled: i < 4 ? 0 : Math.round(18 + (i - 4) * 5 + Math.sin(i) * 3),
}))
export const BY_PROVIDER = PROVIDERS.slice(0, 7).map((p, i) => {
  const booked = [312, 266, 241, 198, 176, 288, 140][i]
  const ns = [16, 22, 9, 21, 7, 27, 6][i]
  return { id: p.id, name: p.name, dept: p.department, booked, noShows: ns, rate: Math.round((ns / booked) * 1000) / 10, lateCancels: [11, 14, 6, 13, 4, 18, 5][i], filled: [21, 17, 12, 15, 8, 23, 6][i] }
})

export async function setOutcome(id: string, outcome: Outcome, reason?: string) {
  await lat()
  store.update((s) => { const a = s.appts.find((x) => x.id === id)!; a.outcome = outcome; a.reason = reason })
  const a = store.get().appts.find((x) => x.id === id)!
  pushAudit({ cat: 'admin', action: `Appointment marked ${outcome}`, resource: `${pname(a.patientId)} · ${dname(a.providerId)}`, outcome: 'success', reason })
}
export async function sendNudge(id: string, channel: string) {
  await lat()
  store.update((s) => { s.appts.find((x) => x.id === id)!.reminders.push({ channel, at: new Date().toISOString(), state: 'sent' }) })
}

/**
 * A patient cancels by link. The freed slot is offered to the best match on
 * the waiting list, who accepts by WhatsApp a few seconds later.
 */
export async function simulateCancellation(onStep: (step: number) => void) {
  const target = store.get().appts.find((a) => a.outcome === 'unconfirmed' && a.providerId === 'p6') ?? store.get().appts.find((a) => a.outcome === 'confirmed')!
  const match = store.get().waitlist.find((w) => w.providerId === target.providerId && w.state === 'waiting') ?? store.get().waitlist.find((w) => w.state === 'waiting')
  onStep(0); await sleep(900)
  store.update((s) => { const a = s.appts.find((x) => x.id === target.id)!; a.outcome = 'cancelled'; a.reason = 'Patient request · cancelled by link'; a.reminders.push({ channel: 'WhatsApp', at: new Date().toISOString(), state: 'replied' }) })
  onStep(1); await sleep(1100)
  if (!match) return { target, match: undefined }
  store.update((s) => { const w = s.waitlist.find((x) => x.id === match.id)!; w.state = 'offered'; w.offeredAt = new Date().toISOString() })
  onStep(2); await sleep(1900)
  store.update((s) => {
    const w = s.waitlist.find((x) => x.id === match.id)!; w.state = 'booked'
    s.appts.push({ id: `op${Date.now()}`, time: target.time, patientId: match.patientId, providerId: target.providerId, mode: target.mode, outcome: 'confirmed', reminders: [{ channel: 'WhatsApp', at: new Date().toISOString(), state: 'replied' }], filledFrom: 'Waiting list', risk: 0.06 })
    s.appts.sort((a, b) => a.time.localeCompare(b.time))
  })
  onStep(3)
  pushAudit({ cat: 'admin', action: 'Freed slot filled from waiting list', resource: `${pname(match.patientId)} → ${dname(target.providerId)}`, outcome: 'success' })
  return { target, match }
}
export async function addToWaitlist(e: Omit<WaitEntry, 'id' | 'joined' | 'state'>) {
  await lat()
  store.update((s) => { s.waitlist.push({ ...e, id: `w${Date.now()}`, joined: new Date().toISOString(), state: 'waiting' }) })
}
export async function removeFromWaitlist(id: string) {
  await sleep(250)
  store.update((s) => { s.waitlist = s.waitlist.filter((w) => w.id !== id) })
}
export async function saveRules(rules: ReminderRule[], policy: Policy) {
  await lat(600, 900)
  store.update((s) => { s.rules = rules; s.policy = policy })
  pushAudit({ cat: 'admin', action: 'Appointment reminder and no-show policy updated', resource: 'Scheduling policy', outcome: 'modified' })
}

// ---- Patient side ----
const pat = createStore<{ confirmed: Record<string, 'confirmed' | 'cancelled' | undefined>; waitlist: { providerId: string; window: string; joined: string } | null }>({ confirmed: {}, waitlist: null })
export const usePatientAppt = () => pat.use()
export async function patientRespond(apptId: string, r: 'confirmed' | 'cancelled') { await lat(); pat.update((s) => { s.confirmed[apptId] = r }) }
export async function patientJoinWaitlist(providerId: string, window: string) {
  await lat()
  pat.update((s) => { s.waitlist = { providerId, window, joined: new Date().toISOString() } })
  store.update((s) => { s.waitlist.push({ id: `w${Date.now()}`, patientId: 'u1', providerId, window, mode: 'video', joined: new Date().toISOString(), priority: 'routine', state: 'waiting' }) })
}
export async function patientLeaveWaitlist() { await sleep(250); pat.update((s) => { s.waitlist = null }); store.update((s) => { s.waitlist = s.waitlist.filter((w) => !(w.patientId === 'u1' && w.state === 'waiting')) }) }
