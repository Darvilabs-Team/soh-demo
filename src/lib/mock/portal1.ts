// Patient-portal mock data & fake calls (Home, Find care, Booking, Appointments,
// Video visit, Symptom checker, AI scans). Uses the shared fake API where the
// shared dataset already covers a patient, and a local in-memory store for
// family members who are not registered patients in the shared dataset.

import { api } from '../api'
import { at, ORG, RPM, type Appointment, type Mode } from '../data'
import { sleep } from '../utils'
import { brandSlug } from '../hooks'
import { twinApi } from './bodyTwin'

const lat = (min = 300, max = 800) => sleep(min + Math.random() * (max - min))
const uid = (p: string) => `${p}${Math.random().toString(36).slice(2, 8)}`

/** Patient id used for a portal member (registered patients use their real id). */
export const pidOf = (m: { id: string; patientId?: string }) => m.patientId ?? m.id
const isShared = (pid: string) => /^u\d+$/.test(pid)

// ---------------------------------------------------------------------------
// Appointments for family members who are not in the shared dataset
// ---------------------------------------------------------------------------
const local: Appointment[] = [
  { id: 'fa1', patientId: 'm-kamala', providerId: 'p2', start: at(3, '09:30'), duration: 30, mode: 'in-person', status: 'scheduled', reason: 'Thyroid follow-up & lab review', service: 'Follow-up consultation', fee: 1200, paid: true },
  { id: 'fa2', patientId: 'm-kamala', providerId: 'p6', start: at(-18, '11:00'), duration: 20, mode: 'video', status: 'completed', reason: 'Annual health check discussion', service: 'Video consultation', fee: 900, paid: true },
  { id: 'fa3', patientId: 'm-aarohi', providerId: 'p4', start: at(2, '16:00'), duration: 20, mode: 'video', status: 'scheduled', reason: 'Acne follow-up', service: 'Video consultation', fee: 1100, paid: true },
  { id: 'fa4', patientId: 'm-aarohi', providerId: 'p4', start: at(-30, '15:30'), duration: 20, mode: 'video', status: 'completed', reason: 'Acne — first consultation', service: 'Video consultation', fee: 1100, paid: true },
  { id: 'fa5', patientId: 'm-aarohi', providerId: 'p6', start: at(-9, '10:00'), duration: 20, mode: 'video', status: 'cancelled', reason: 'Seasonal cold', service: 'Video consultation', fee: 900, paid: true },
]

export async function memberAppointments(pid: string): Promise<Appointment[]> {
  if (isShared(pid)) return api.appointments({ patientId: pid })
  await lat()
  return structuredClone(local.filter((a) => a.patientId === pid).sort((a, b) => a.start.localeCompare(b.start)))
}
export async function bookFor(a: Omit<Appointment, 'id' | 'status' | 'paid'> & { paid?: boolean }): Promise<Appointment> {
  if (isShared(a.patientId)) return api.book(a)
  await lat(900, 1400)
  const na: Appointment = { ...a, id: uid('fa'), status: 'scheduled', paid: a.paid ?? true }
  local.push(na)
  return structuredClone(na)
}
export async function updateAppt(id: string, patch: Partial<Appointment>): Promise<Appointment> {
  const l = local.find((x) => x.id === id)
  if (!l) return api.updateAppointment(id, patch)
  await lat()
  Object.assign(l, patch)
  return structuredClone(l)
}
export async function findAppointment(id: string): Promise<Appointment | undefined> {
  const l = local.find((x) => x.id === id)
  if (l) { await lat(); return structuredClone(l) }
  const all = await api.appointments()
  return all.find((x) => x.id === id)
}

// ---------------------------------------------------------------------------
// Family overview
// ---------------------------------------------------------------------------
type Alert = { text: string; tone: 'danger' | 'warning' | 'info' | 'success' }
const MEMBER_META: Record<string, { conditions: string[]; adherence: number; alerts: Alert[]; rpm: boolean; plan: string; benefitPct: number; memberNo: string }> = {
  'm-rajesh': { conditions: ['Heart failure', 'Hypertension', 'Type 2 diabetes'], adherence: 0.92, rpm: true, plan: 'Heart Care Plus', benefitPct: 20, memberNo: 'HCP-0612-2841',
    alerts: [{ text: 'Weight up 2.1 kg in 5 days — care team notified', tone: 'danger' }, { text: 'Medicines arriving today by 6:30 PM', tone: 'info' }] },
  'm-kamala': { conditions: ['Hypothyroidism'], adherence: 0.97, rpm: false, plan: 'Family Care', benefitPct: 10, memberNo: 'FC-1840-0201',
    alerts: [{ text: 'TSH test due before Thursday visit', tone: 'warning' }] },
  'm-aarohi': { conditions: ['Acne vulgaris'], adherence: 0.81, rpm: false, plan: 'Family Care', benefitPct: 10, memberNo: 'FC-1840-0202',
    alerts: [{ text: 'HPV vaccine dose 2 is due this month', tone: 'warning' }] },
  'm-hari': { conditions: ['COPD', 'Hypertension'], adherence: 0.74, rpm: true, plan: 'Senior Care', benefitPct: 15, memberNo: 'SC-0998-2271',
    alerts: [{ text: 'SpO₂ 89% at rest — nurse will call within 15 min', tone: 'danger' }, { text: 'Missed evening inhaler 2 days', tone: 'warning' }] },
}
export const memberMeta = (memberId: string) => MEMBER_META[memberId] ?? MEMBER_META['m-kamala']

export async function familyOverview(members: { id: string; name: string; relation: string; age: number; patientId?: string }[]) {
  const invoices = await api.invoices()
  const rows = await Promise.all(members.map(async (m) => {
    const pid = pidOf(m)
    const appts = await memberAppointments(pid)
    const next = appts.find((a) => a.status !== 'completed' && a.status !== 'cancelled' && new Date(a.start).getTime() > Date.now() - 3 * 3600_000)
    const bills = invoices.filter((i) => i.patientId === pid && (i.status === 'due' || i.status === 'overdue'))
    const due = bills.reduce((s, i) => s + i.items.reduce((x, it) => x + it.amount, 0) - i.discount + i.tax, 0)
    const meta = memberMeta(m.id)
    return { member: m, next, due, billCount: bills.length, ...meta }
  }))
  return rows
}

// ---------------------------------------------------------------------------
// Home: tasks, medicines, vitals, coaching, records
// ---------------------------------------------------------------------------
export type Med = { id: string; name: string; dose: string; time: string; taken: boolean }
const MEDS: Record<string, Med[]> = {
  'm-rajesh': [
    { id: 'md1', name: 'Sacubitril/Valsartan 49/51 mg', dose: '1 tablet', time: '8:00 AM', taken: true },
    { id: 'md2', name: 'Bisoprolol 5 mg', dose: '1 tablet', time: '8:00 AM', taken: true },
    { id: 'md3', name: 'Dapagliflozin 10 mg', dose: '1 tablet', time: '1:00 PM', taken: false },
    { id: 'md4', name: 'Sacubitril/Valsartan 49/51 mg', dose: '1 tablet', time: '8:00 PM', taken: false },
    { id: 'md5', name: 'Metformin XR 1000 mg', dose: 'With dinner', time: '8:30 PM', taken: false },
  ],
  'm-kamala': [{ id: 'mk1', name: 'Levothyroxine 75 mcg', dose: 'Empty stomach', time: '6:30 AM', taken: true }, { id: 'mk2', name: 'Vitamin D3 60k', dose: 'Weekly · Sunday', time: '9:00 AM', taken: false }],
  'm-aarohi': [{ id: 'ma1', name: 'Adapalene 0.1% gel', dose: 'Thin layer', time: '9:30 PM', taken: false }, { id: 'ma2', name: 'Doxycycline 100 mg', dose: 'After breakfast', time: '8:30 AM', taken: true }],
  'm-hari': [
    { id: 'mh1', name: 'Tiotropium inhaler', dose: '2 puffs', time: '7:00 AM', taken: true },
    { id: 'mh2', name: 'Amlodipine 5 mg', dose: '1 tablet', time: '8:00 AM', taken: true },
    { id: 'mh3', name: 'Budesonide/Formoterol', dose: '2 puffs', time: '7:00 PM', taken: false },
  ],
}
export async function todaysMeds(memberId: string) {
  await lat(250, 500)
  return structuredClone(MEDS[memberId] ?? [])
}
export async function markMed(memberId: string, medId: string, taken: boolean) {
  await lat(200, 400)
  const m = (MEDS[memberId] ?? []).find((x) => x.id === medId)
  if (m) m.taken = taken
  return { ok: true }
}
export async function logReading(memberId: string, metric: string, value: number) {
  await lat(400, 750)
  if ((memberId === 'm-rajesh' || memberId === 'u1') && metric in RPM.u1.trackers) {
    const t = RPM.u1.trackers[metric as keyof typeof RPM.u1.trackers]
    t.data[t.data.length - 1] = { ...t.data[t.data.length - 1], value }
    if (metric === 'weight') {
      await twinApi.addHealthLog({
        sourceLabel: 'Morning Weight Check-in',
        logDomain: 'symptom',
        metaChip: `${value.toFixed(1)} kg`,
        label: `Morning body weight logged (${value.toFixed(1)} kg)`,
        detail: value > 80 ? 'Above 80.0 kg personal target — shared with cardiac nurse.' : 'Within 76–80 kg target range.',
        organImpacts: value > 80 ? { heart: 10, kidneys: 10, vascular: 12 } : { heart: -5, kidneys: -4, vascular: -5 },
        severity: value > 80 ? 'high' : 'info',
      })
    }
  }
  return { ok: true, metric, value, at: new Date().toISOString() }
}

const wave = (n: number, base: number, spread: number, drift = 0) =>
  Array.from({ length: n }, (_, i) => ({ i, value: Math.round((base + Math.sin(i * 1.3) * spread * 0.6 + Math.cos(i * 0.7) * spread * 0.4 + drift * i) * 10) / 10 }))

export type VitalTile = { key: string; label: string; unit: string; value: number; delta: number; status: 'normal' | 'watch' | 'alert'; data: { i: number; value: number }[] }
export async function memberVitals(memberId: string): Promise<VitalTile[]> {
  if (memberId === 'm-rajesh') {
    const r = await api.rpmPatient('u1')
    const pick = (k: keyof typeof r.trackers, status: VitalTile['status']) => {
      const t = r.trackers[k]
      const d = t.data.slice(-14)
      const last = d[d.length - 1].value
      return { key: k, label: t.label, unit: t.unit, value: last, delta: Math.round((last - d[d.length - 8].value) * 10) / 10, status, data: d.map((x, i) => ({ i, value: x.value })) }
    }
    return [pick('weight', 'alert'), pick('systolic', 'normal'), pick('heartRate', 'watch'), pick('spo2', 'normal')]
  }
  await lat(300, 600)
  if (memberId === 'm-hari')
    return [
      { key: 'spo2', label: 'SpO₂', unit: '%', value: 89, delta: -4, status: 'alert', data: wave(14, 93, 1.5, -0.3) },
      { key: 'systolic', label: 'Systolic BP', unit: 'mmHg', value: 138, delta: 4, status: 'watch', data: wave(14, 134, 5, 0.3) },
      { key: 'heartRate', label: 'Resting heart rate', unit: 'bpm', value: 84, delta: 6, status: 'watch', data: wave(14, 79, 3, 0.4) },
      { key: 'steps', label: 'Daily steps', unit: 'steps', value: 2140, delta: -620, status: 'watch', data: wave(14, 2700, 400, -40) },
    ]
  if (memberId === 'm-kamala')
    return [
      { key: 'steps', label: 'Daily steps', unit: 'steps', value: 7820, delta: 640, status: 'normal', data: wave(14, 7200, 900, 40) },
      { key: 'heartRate', label: 'Resting heart rate', unit: 'bpm', value: 68, delta: -1, status: 'normal', data: wave(14, 69, 2) },
      { key: 'sleep', label: 'Sleep', unit: 'hrs', value: 7.1, delta: 0.3, status: 'normal', data: wave(14, 6.8, 0.6, 0.02) },
    ]
  return [
    { key: 'steps', label: 'Daily steps', unit: 'steps', value: 9410, delta: 1200, status: 'normal', data: wave(14, 8800, 1400, 30) },
    { key: 'sleep', label: 'Sleep', unit: 'hrs', value: 6.4, delta: -0.5, status: 'watch', data: wave(14, 6.9, 0.8, -0.04) },
  ]
}

const TIPS: Record<string, string> = {
  'm-kamala': 'Your step count has improved three weeks in a row — lovely work. Remember to take levothyroxine 30–60 minutes before tea or breakfast so it absorbs properly, and book your TSH test before Thursday so Dr. Mehta can review it.',
  'm-aarohi': 'Your sleep has been a little shorter this week. Acne often flares with late nights and stress, so try to keep a regular bedtime. Keep using the gel every night even if your skin looks clearer — results build over 8–12 weeks.',
  'm-hari': 'Oxygen readings have dipped over the last three days and two evening inhaler doses were missed. Please sit upright, use the inhaler now if due, and stay near the phone — a respiratory nurse is calling you shortly.',
}
export async function memberCoachTip(memberId: string) {
  if (memberId === 'm-rajesh') return api.coachTip()
  await lat(800, 1200)
  return TIPS[memberId] ?? TIPS['m-kamala']
}

export async function recentRecords(memberId: string) {
  await lat(300, 600)
  const R: Record<string, { id: string; kind: 'note' | 'lab' | 'rx' | 'doc'; title: string; sub: string; date: string; flag?: string }[]> = {
    'm-rajesh': [
      { id: 'rr1', kind: 'note', title: 'Visit summary — Heart failure review', sub: 'Dr. Ananya Sharma · signed', date: at(-6, '11:40') },
      { id: 'rr2', kind: 'lab', title: 'Cardiac & metabolic panel', sub: '2 values need attention', date: at(-7), flag: 'high' },
      { id: 'rr3', kind: 'rx', title: 'Prescription — 5 medicines', sub: 'Valid 90 days · refill in 12 days', date: at(-6, '11:45') },
      { id: 'rr4', kind: 'doc', title: 'Echocardiogram report.pdf', sub: 'Uploaded by you · AI extracted', date: at(-45) },
    ],
    'm-kamala': [
      { id: 'rk1', kind: 'note', title: 'Annual health check discussion', sub: 'Dr. Arjun Thapa · signed', date: at(-18, '11:20') },
      { id: 'rk2', kind: 'lab', title: 'Thyroid profile', sub: 'TSH 3.1 · normal', date: at(-60) },
    ],
    'm-aarohi': [
      { id: 'ra1', kind: 'rx', title: 'Prescription — acne care', sub: 'Dr. Vikram Rao · 2 medicines', date: at(-30, '15:50') },
      { id: 'ra2', kind: 'doc', title: 'Vaccination card.pdf', sub: 'HPV dose 1 recorded', date: at(-150) },
    ],
    'm-hari': [
      { id: 'rh1', kind: 'note', title: 'COPD exacerbation visit', sub: 'Dr. Arjun Thapa · signed', date: at(-7, '10:10') },
      { id: 'rh2', kind: 'lab', title: 'Arterial blood gas', sub: 'Report ready · mild hypoxaemia', date: at(-2), flag: 'high' },
      { id: 'rh3', kind: 'doc', title: 'Chest X-ray.jpg', sub: 'Precision Labs', date: at(-7) },
    ],
  }
  return R[memberId] ?? []
}

// ---------------------------------------------------------------------------
// Find care: organisation & services
// ---------------------------------------------------------------------------
export const LOCATION_DETAILS: Record<string, { phone: string; hours: string; distance: string; emergency: boolean; highlights: string[] }> = {
  loc1: { phone: '+977 1 4410 200', hours: 'Open 24 hours', distance: '3.2 km', emergency: true, highlights: ['24×7 emergency & trauma', 'Robotic surgery', 'NABH accredited'] },
  loc2: { phone: '+977 61 520 300', hours: '7:00 AM – 9:00 PM', distance: '6.8 km', emergency: false, highlights: ['Day-care procedures', 'Skin & laser centre', 'Pharmacy'] },
  loc3: { phone: '+977 1 4410 900', hours: 'Open 24 hours', distance: '4.1 km', emergency: true, highlights: ['Cath lab ×3', 'Heart failure clinic', 'Cardiac rehab'] },
}
export async function organisation() {
  await lat()
  return {
    name: ORG.name,
    locations: ORG.locations.map((l) => ({ ...l, ...LOCATION_DETAILS[l.id] })),
    services: [
      { name: 'Heart & Vascular', blurb: 'Cath lab, heart failure clinic, cardiac rehab', count: 14, icon: 'heart' },
      { name: 'Diabetes & Endocrine', blurb: 'CGM programmes, thyroid, obesity care', count: 9, icon: 'droplet' },
      { name: 'Women & Child', blurb: 'Maternity, NICU, paediatrics, fertility', count: 22, icon: 'baby' },
      { name: 'Bone & Joint', blurb: 'Joint replacement, sports injury, spine', count: 11, icon: 'bone' },
      { name: 'Brain & Spine', blurb: 'Stroke unit, epilepsy, neuro-rehab', count: 8, icon: 'brain' },
      { name: 'Diagnostics & Labs', blurb: 'Home sample collection, MRI, CT, PET', count: 140, icon: 'flask' },
      { name: 'Mind & Wellbeing', blurb: 'Counselling, psychiatry, sleep clinic', count: 6, icon: 'smile' },
      { name: 'Remote monitoring', blurb: 'Connected devices with nurse oversight', count: 5, icon: 'activity' },
    ],
  }
}

// ---------------------------------------------------------------------------
// Provider profile: reviews
// ---------------------------------------------------------------------------
const REVIEWERS = ['Sunil P.', 'Anita G.', 'Ramesh K.', 'Priyanka S.', 'Deepak M.', 'Gita T.', 'Mohan B.', 'Sabina R.']
const REVIEW_TEXT = [
  'Explained everything patiently in simple words. I finally understand my medicines and why each one matters.',
  'The video visit was smooth and on time. Felt just like being in the clinic — even my mother could join from Pokhara.',
  'Very thorough and caring. Followed up the next day by message to check how I was doing.',
  'Booking was easy and the doctor did not rush. Summary and prescription arrived in the app within an hour.',
  'Listened carefully to all my concerns. The care team keeps an eye on my readings which is very reassuring.',
  'Excellent doctor. Clear plan, realistic advice and kind manner with elderly patients.',
]
export async function providerReviews(pid: string) {
  await lat(250, 500)
  const seed = pid.charCodeAt(pid.length - 1)
  return Array.from({ length: 5 }, (_, i) => ({
    id: `${pid}-r${i}`,
    name: REVIEWERS[(seed + i) % REVIEWERS.length],
    rating: i === 3 ? 4 : 5,
    text: REVIEW_TEXT[(seed + i) % REVIEW_TEXT.length],
    date: at(-(i * 9 + 3)),
    mode: (['video', 'in-person', 'video', 'text', 'in-person'] as Mode[])[i],
    verified: true,
  }))
}
export const ratingBreakdown = (rating: number) => {
  const five = Math.round((rating - 4) * 100 * 0.9)
  return [Math.min(92, five + 6), Math.max(5, 100 - five - 12), 4, 1, 1]
}

export function membershipBenefit(memberId: string) {
  const m = memberMeta(memberId)
  return { plan: m.plan, pct: m.benefitPct }
}

export async function createTextConsult(input: { patientId: string; providerId: string; subject: string; message: string }) {
  await lat(900, 1300)
  return { id: uid('t'), ...input, status: 'open' as const, respondBy: new Date(Date.now() + 2 * 3600_000).toISOString() }
}

export async function uploadAttachment(file: File) {
  await lat(500, 1000)
  return { id: uid('f'), name: file.name, size: file.size }
}

// ---------------------------------------------------------------------------
// Appointments: feedback, visit documents
// ---------------------------------------------------------------------------
export async function submitFeedback(_apptId: string, rating: number, comment: string) {
  await lat(500, 900)
  return { ok: true, rating, comment }
}
export async function cancelPolicy(appt: Appointment) {
  await lat(200, 400)
  const hrs = (new Date(appt.start).getTime() - Date.now()) / 3600_000
  return hrs >= 24
    ? { refundPct: 100, text: 'Cancelling more than 24 hours before your visit — you will receive a full refund to your original payment method within 3–5 working days.' }
    : hrs >= 2
      ? { refundPct: 50, text: 'Cancelling less than 24 hours before your visit — 50% of the fee is refundable, or 100% as membership credit.' }
      : { refundPct: 0, text: 'Your visit is within 2 hours. The fee is non-refundable, but you can reschedule once free of charge.' }
}

// ---------------------------------------------------------------------------
// Video visit
// ---------------------------------------------------------------------------
export async function networkTest() {
  await lat(1800, 2400)
  return { down: 24.6, up: 8.2, latency: 38, quality: 'Excellent' as const }
}
export async function submitIntake(_apptId: string, answers: Record<string, string>) {
  await lat(600, 900)
  return { ok: true, count: Object.keys(answers).length }
}
export async function rateCall(_apptId: string, stars: number) {
  await lat(400, 700)
  return { ok: true, stars }
}

// ---------------------------------------------------------------------------
// AI scans
// ---------------------------------------------------------------------------
export async function saveScanToRecord(kind: string) {
  await lat(600, 1000)
  return { ok: true, kind, recordId: uid('obs') }
}
export const ORAL_FINDINGS = {
  findings: [{ label: 'Mild gingivitis', confidence: 0.74 }, { label: 'Plaque build-up', confidence: 0.18 }, { label: 'Aphthous ulcer', confidence: 0.06 }],
  advice: 'Signs of mild gum inflammation. Brushing twice daily, flossing and a dental check-up within the next few weeks are recommended.',
  urgency: 'routine',
}
export async function sendToSpecialist(kind: 'skin' | 'oral') {
  await lat(800, 1200)
  return { ok: true, to: kind === 'skin' ? 'Dr. Vikram Rao · Dermatology' : 'Meridian Dental Clinic', ref: 'TR-' + Math.floor(100000 + Math.random() * 900000) }
}

// ---------------------------------------------------------------------------
// Calendar export (.ics) for a booked visit
// ---------------------------------------------------------------------------
export function addToCalendar(opts: { title: string; start: string; minutes: number; location: string; description?: string }) {
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const s = new Date(opts.start)
  const e = new Date(s.getTime() + opts.minutes * 60000)
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Meridian//Patient Portal//EN', 'BEGIN:VEVENT',
    `UID:${uid('evt')}@meridian`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(s)}`, `DTEND:${f(e)}`,
    `SUMMARY:${opts.title}`, `LOCATION:${opts.location}`, `DESCRIPTION:${opts.description ?? ''}`,
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n')
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${brandSlug()}-visit.ics`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ---------------------------------------------------------------------------
// Symptom checker
// ---------------------------------------------------------------------------
export async function shareSymptomReport(_answers: Record<string, string>, to: string) {
  await lat(700, 1100)
  return { ok: true, to, ref: 'SC-' + Math.floor(100000 + Math.random() * 900000) }
}
export async function transcribeVoice(lang: 'en' | 'ne' | 'hi') {
  await lat(2200, 2800)
  return {
    en: 'I have had a tight feeling in my chest since last night and I get breathless climbing stairs',
    ne: 'हिजो रातिदेखि छाती कसिएको जस्तो भएको छ र भर्‍याङ चढ्दा सास फेर्न गाह्रो हुन्छ',
    hi: 'कल रात से सीने में जकड़न महसूस हो रही है और सीढ़ियाँ चढ़ते समय साँस फूलती है',
  }[lang]
}
