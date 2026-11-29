// Patient-portal mock data & fake calls, part 3:
//  · "See a doctor now" — instant on-demand video consultations (queue, match, invites)
//  · Care programmes — remote-monitoring plans (assigned or self-subscribed), reminders, renewals
//  · Voice output — text-to-speech "Listen" control for regional languages (en / ne / hi)
// Session-persistent, in-memory.

import { createElement as h, useCallback, useEffect, useRef, useState } from 'react'
import { Square, Volume2 } from '../../components/icons'
import { at, RPM } from '../data'
import { useToast } from '../hooks'
import { cn, sleep } from '../utils'
import { bookFor } from './portal1'

const lat = (min = 300, max = 800) => sleep(min + Math.random() * (max - min))
const clone = <T,>(v: T): T => structuredClone(v)
const ref = (p: string) => `${p}-${Math.floor(Math.random() * 900000 + 100000)}`

// ===========================================================================
// See a doctor now (instant video consultation)
// ===========================================================================
export type CareNowSpecialty = {
  id: string; label: string; sub: string; fee: number; providerId: string; doctor: string; doctorTitle: string
  online: string[]; wait: number; queue: number
}
export const CARE_NOW_SPECIALTIES: CareNowSpecialty[] = [
  { id: 'gp', label: 'General physician', sub: 'Fever, cough, BP, infections, general concerns', fee: 800, providerId: 'p6', doctor: 'Dr. Arjun Thapa', doctorTitle: 'Consultant Physician · 11 yrs',
    online: ['Dr. Arjun Thapa', 'Dr. Nisha Gurung', 'Dr. Prakash Adhikari', 'Dr. Sabina Rai'], wait: 6, queue: 3 },
  { id: 'cardio', label: 'Heart & BP', sub: 'Chest discomfort, palpitations, heart failure', fee: 1500, providerId: 'p1', doctor: 'Dr. Ananya Sharma', doctorTitle: 'Interventional Cardiologist · 16 yrs',
    online: ['Dr. Ananya Sharma', 'Dr. Ritesh Shah'], wait: 14, queue: 4 },
  { id: 'diabetes', label: 'Diabetes & thyroid', sub: 'Sugar readings, insulin, thyroid', fee: 1200, providerId: 'p2', doctor: 'Dr. Rohan Mehta', doctorTitle: 'Diabetologist & Endocrinologist · 12 yrs',
    online: ['Dr. Rohan Mehta', 'Dr. Asmita Joshi'], wait: 11, queue: 3 },
  { id: 'skin', label: 'Skin & hair', sub: 'Rashes, allergies, acne, hair fall', fee: 1100, providerId: 'p4', doctor: 'Dr. Vikram Rao', doctorTitle: 'Dermatologist · 9 yrs',
    online: ['Dr. Vikram Rao', 'Dr. Pooja Thakur', 'Dr. Ishan Malla'], wait: 8, queue: 3 },
  { id: 'women', label: "Women's health", sub: 'Periods, pregnancy questions, PCOS', fee: 1200, providerId: 'p8', doctor: 'Dr. Kabir Joshi', doctorTitle: 'Obstetrician & Gynecologist · 13 yrs',
    online: ['Dr. Kabir Joshi', 'Dr. Reema Pradhan'], wait: 9, queue: 3 },
]
export const CARE_NOW_REASONS = ['Fever', 'Cough & cold', 'Breathlessness', 'Blood pressure', 'Stomach upset', 'Headache', 'Skin rash', 'Medicine question', 'Report review', 'Body ache']

/** Live service status for a specialty (doctors online, estimated wait). */
export async function careNowStatus(specialtyId: string) {
  await lat(350, 700)
  const s = CARE_NOW_SPECIALTIES.find((x) => x.id === specialtyId) ?? CARE_NOW_SPECIALTIES[0]
  return { online: s.online.length, wait: s.wait, doctors: s.online, queue: s.queue }
}

export async function payInstantVisit(input: { memberId: string; specialtyId: string; amount: number; method: string }) {
  await lat(1300, 1900)
  return { ok: true, ref: ref('IVC'), paidAt: new Date().toISOString(), ...input }
}

/** Doctor accepted — create the visit so it opens in the standard video-call screen. */
export async function createInstantVisit(input: { patientId: string; specialtyId: string; reason: string; fee: number }) {
  const s = CARE_NOW_SPECIALTIES.find((x) => x.id === input.specialtyId) ?? CARE_NOW_SPECIALTIES[0]
  return bookFor({ patientId: input.patientId, providerId: s.providerId, start: new Date().toISOString(), duration: 15, mode: 'video', reason: input.reason, service: 'Instant video consultation', fee: input.fee, paid: true })
}

export async function leaveQueue(_payRef: string) {
  await lat(700, 1100)
  return { ok: true, refund: 'Refund initiated · back in your account within 2–3 working days' }
}

export const MEMBER_PHONES: Record<string, string> = {
  'm-rajesh': '+977 98010 22841', 'm-kamala': '+977 98010 55210', 'm-aarohi': '+977 98620 41178', 'm-hari': '+977 98510 33018',
}
export async function sendCallInvite(input: { name: string; phone: string; role: string }) {
  await lat(800, 1300)
  if (input.phone.replace(/\D/g, '').length < 9) throw new Error('Enter a valid mobile number')
  return { ok: true, link: `${'care.meridianhospital.health'}/join/${Math.random().toString(36).slice(2, 8)}`, ...input }
}

// ===========================================================================
// Care programmes (Remote Monitoring Care Plans)
// ===========================================================================
export type Programme = {
  id: string; name: string; tagline: string; color: string; icon: 'glucose' | 'bp' | 'pregnancy' | 'heart' | 'lungs' | 'recovery'
  price: number; duration: string; included: string[]; trackers: string[]; devices: { name: string; detail: string }[]
  rentPrice: number; careTeam: { name: string; role: string }[]; enrolled: number; rating: number; recommendedFor?: string[]
}
export const PROGRAMMES: Programme[] = [
  { id: 'pg-diabetes', name: 'Diabetes care with CGM', tagline: 'See your sugar around the clock and fix spikes before they become HbA1c.', color: '#f5a524', icon: 'glucose',
    price: 2999, duration: '3-month minimum · then monthly', enrolled: 954, rating: 4.8, recommendedFor: ['m-rajesh'],
    included: ['2 CGM sensors every month', 'Monthly video review with your diabetologist', 'Weekly dietitian chat', 'Quarterly HbA1c with home sample collection', 'AI meal & glucose insights'],
    trackers: ['Continuous glucose (CGM)', 'Fasting glucose', 'Post-meal glucose', 'HbA1c', 'Body weight', 'Meals'],
    devices: [{ name: 'FreeStyle Libre 2 sensor', detail: '14-day wear · 2 per month' }, { name: 'Bluetooth glucometer', detail: 'For finger-prick checks' }],
    rentPrice: 0, careTeam: [{ name: 'Dr. Rohan Mehta', role: 'Diabetologist' }, { name: 'Shreya Pandey', role: 'Clinical dietitian' }, { name: 'Grace Thomas', role: 'Care nurse' }] },
  { id: 'pg-bp', name: 'Hypertension control', tagline: 'Bring your blood pressure to target with home readings your doctor actually sees.', color: '#0b5cad', icon: 'bp',
    price: 1499, duration: 'Monthly · cancel anytime', enrolled: 1320, rating: 4.7, recommendedFor: ['m-hari'],
    included: ['Twice-daily BP reminders', 'Nurse review of readings every week', 'Medicine dose adjustments by video', 'Salt & lifestyle coaching', 'Alert if BP crosses your personal limit'],
    trackers: ['Blood pressure', 'Heart rate', 'Body weight', 'Medication adherence', 'Salt intake'],
    devices: [{ name: 'Omron HEM-7156 BP monitor', detail: 'Bluetooth · validated cuff' }],
    rentPrice: 299, careTeam: [{ name: 'Dr. Arjun Thapa', role: 'Consultant physician' }, { name: 'Grace Thomas', role: 'Care nurse' }] },
  { id: 'pg-pregnancy', name: 'Pregnancy monitoring', tagline: 'Safer pregnancy at home — BP, sugar and baby’s movements watched by your obstetric team.', color: '#d6409f', icon: 'pregnancy',
    price: 2499, duration: 'Until 6 weeks after delivery', enrolled: 286, rating: 4.9, recommendedFor: ['m-aarohi'],
    included: ['Weekly midwife video check-in', 'Pre-eclampsia & gestational diabetes alerts', 'Fetal kick counter', 'Lactation consultant after delivery', '24×7 maternity helpline'],
    trackers: ['Blood pressure', 'Body weight', 'Post-meal glucose', 'Fetal kicks', 'Symptoms'],
    devices: [{ name: 'Bluetooth BP monitor', detail: 'Pregnancy-validated' }, { name: 'Bluetooth glucometer', detail: 'With 50 strips' }],
    rentPrice: 399, careTeam: [{ name: 'Dr. Kabir Joshi', role: 'Obstetrician' }, { name: 'Anita Lama', role: 'Midwife' }] },
  { id: 'pg-weight', name: 'Healthy heart & weight', tagline: 'A coached 12-week plan to lose weight safely and protect your heart.', color: '#15803d', icon: 'heart',
    price: 1299, duration: '12 weeks', enrolled: 1780, rating: 4.7, recommendedFor: ['m-kamala'],
    included: ['Personal diet plan from a dietitian', 'Fortnightly physician check-in', 'Activity goals with your phone or watch', 'Lipid profile at start and end', 'Community challenges'],
    trackers: ['Body weight', 'BMI', 'Waist circumference', 'Steps', 'Sleep duration', 'Calorie intake'],
    devices: [{ name: 'Smart body-composition scale', detail: 'Wi-Fi · syncs automatically' }],
    rentPrice: 249, careTeam: [{ name: 'Dr. Arjun Thapa', role: 'Physician' }, { name: 'Shreya Pandey', role: 'Clinical dietitian' }] },
  { id: 'pg-copd', name: 'COPD breathing programme', tagline: 'Fewer flare-ups with daily oxygen checks and guided breathing rehab.', color: '#22b8cf', icon: 'lungs',
    price: 1799, duration: 'Monthly · cancel anytime', enrolled: 410, rating: 4.8, recommendedFor: ['m-hari'],
    included: ['Daily SpO₂ & symptom check', 'Respiratory physiotherapist sessions (video)', 'Inhaler technique review', 'Flare-up action plan', 'Nurse call within 15 min on low oxygen'],
    trackers: ['SpO₂', 'Peak flow', 'Respiratory rate', 'Inhaler use', 'Symptoms'],
    devices: [{ name: 'Pulse oximeter', detail: 'Bluetooth fingertip' }, { name: 'Digital peak flow meter', detail: 'Bluetooth' }],
    rentPrice: 349, careTeam: [{ name: 'Dr. Arjun Thapa', role: 'Physician' }, { name: 'Rakesh Bhandari', role: 'Respiratory physiotherapist' }] },
  { id: 'pg-surgery', name: 'Post-surgery recovery', tagline: 'Go home sooner — your surgical team keeps watch on healing for 6 weeks.', color: '#6d5dfc', icon: 'recovery',
    price: 2999, duration: '6 weeks after discharge', enrolled: 520, rating: 4.9,
    included: ['Daily recovery check-in', 'Wound photo review by surgical nurse', 'Physiotherapy video sessions', 'Pain & medicine guidance', 'Fast-track review if anything looks wrong'],
    trackers: ['Body temperature', 'Pain score', 'Heart rate', 'SpO₂', 'Steps', 'Wound photos'],
    devices: [{ name: 'Digital thermometer', detail: 'Bluetooth' }, { name: 'Pulse oximeter', detail: 'Bluetooth fingertip' }],
    rentPrice: 299, careTeam: [{ name: 'Dr. Priya Nair', role: 'Orthopedic surgeon' }, { name: 'Grace Thomas', role: 'Surgical care nurse' }] },
]

export type Reminder = { id: string; title: string; time: string; days: string; channel: 'App' | 'SMS' | 'WhatsApp'; on: boolean }
export type Enrolment = {
  id: string; programmeId?: string; name: string; source: 'assigned' | 'self'; assignedBy?: string; started: string; renews: string
  price: number; covered?: string; autoRenew: boolean; day: number; totalDays: number; adherence: number; status: 'active' | 'onboarding'
  trackers: { name: string; last: string; status: 'normal' | 'watch' | 'alert' }[]; devices: string[]; careTeam: { name: string; role: string }[]
  reminders: Reminder[]; renewalNotice: 'App' | 'SMS' | 'WhatsApp'
}

const HF_START = RPM.u1.enrolled
const ENROLMENTS: Record<string, Enrolment[]> = {
  'm-rajesh': [{
    id: 'en-hf', name: RPM.u1.plan, source: 'assigned', assignedBy: 'Dr. Ananya Sharma', started: HF_START, renews: at(18, '00:00'), price: 3999, covered: 'Heart Care Plus',
    autoRenew: true, day: 121, totalDays: 180, adherence: 0.92, status: 'active',
    trackers: [
      { name: 'Body weight', last: '80.3 kg · today 7:04 AM', status: 'alert' },
      { name: 'Blood pressure', last: '134/82 · today 7:16 AM', status: 'normal' },
      { name: 'Resting heart rate', last: '76 bpm · today', status: 'normal' },
      { name: 'SpO₂', last: '95% · today', status: 'watch' },
      { name: 'Daily steps', last: '2,640 yesterday', status: 'watch' },
    ],
    devices: RPM.u1.devices,
    careTeam: [{ name: 'Dr. Ananya Sharma', role: 'Cardiologist · care lead' }, { name: 'Grace Thomas', role: 'Cardiac nurse · RPM' }, { name: 'Sunita Maharjan', role: 'Care concierge' }],
    reminders: [
      { id: 'r1', title: 'Morning weight', time: '07:00', days: 'Every day', channel: 'App', on: true },
      { id: 'r2', title: 'Blood pressure (morning)', time: '07:15', days: 'Every day', channel: 'App', on: true },
      { id: 'r3', title: 'Blood pressure (evening)', time: '20:00', days: 'Every day', channel: 'WhatsApp', on: true },
      { id: 'r4', title: 'Symptom check-in', time: '10:00', days: 'Sundays', channel: 'App', on: true },
      { id: 'r5', title: 'Fluid limit check', time: '18:00', days: 'Every day', channel: 'SMS', on: false },
    ],
    renewalNotice: 'WhatsApp',
  }],
  'm-hari': [{
    id: 'en-ox', name: 'SpO₂ & COPD monitoring', source: 'assigned', assignedBy: 'Dr. Arjun Thapa', started: at(-34), renews: at(26, '00:00'), price: 1799,
    autoRenew: true, day: 34, totalDays: 90, adherence: 0.74, status: 'active',
    trackers: [{ name: 'SpO₂', last: '89% · 48 min ago', status: 'alert' }, { name: 'Blood pressure', last: '142/88 · yesterday', status: 'watch' }, { name: 'Inhaler use', last: 'Missed evening ×2', status: 'watch' }],
    devices: ['Bluetooth pulse oximeter'],
    careTeam: [{ name: 'Dr. Arjun Thapa', role: 'Physician · care lead' }, { name: 'Grace Thomas', role: 'Care nurse' }],
    reminders: [
      { id: 'r1', title: 'Oxygen check', time: '08:00', days: 'Every day', channel: 'SMS', on: true },
      { id: 'r2', title: 'Evening inhaler', time: '20:30', days: 'Every day', channel: 'SMS', on: true },
    ],
    renewalNotice: 'SMS',
  }],
}

export async function myProgrammes(memberId: string) {
  await lat()
  return clone(ENROLMENTS[memberId] ?? [])
}
export async function setAutoRenew(memberId: string, enrolmentId: string, on: boolean) {
  await lat(500, 900)
  const e = (ENROLMENTS[memberId] ?? []).find((x) => x.id === enrolmentId)
  if (e) e.autoRenew = on
  return { ok: true, on }
}
export async function saveReminders(memberId: string, enrolmentId: string, reminders: Reminder[], renewalNotice: Enrolment['renewalNotice']) {
  await lat(600, 1000)
  const e = (ENROLMENTS[memberId] ?? []).find((x) => x.id === enrolmentId)
  if (e) { e.reminders = clone(reminders); e.renewalNotice = renewalNotice }
  return { ok: true }
}
export async function renewNow(memberId: string, enrolmentId: string, method: string) {
  await lat(1200, 1700)
  const e = (ENROLMENTS[memberId] ?? []).find((x) => x.id === enrolmentId)
  if (e) e.renews = new Date(new Date(e.renews).getTime() + 30 * 86400000).toISOString()
  return { ok: true, ref: ref('RNW'), method, renews: e?.renews }
}
export async function subscribeProgramme(input: { memberId: string; programmeId: string; devices: 'own' | 'rent'; sources: string[]; billing: 'monthly' | 'quarterly'; method: string; amount: number }) {
  await sleep(1600 + Math.random() * 900)
  const p = PROGRAMMES.find((x) => x.id === input.programmeId)!
  const en: Enrolment = {
    id: ref('en'), programmeId: p.id, name: p.name, source: 'self', started: new Date().toISOString(), renews: at(input.billing === 'quarterly' ? 90 : 30, '00:00'),
    price: p.price, autoRenew: true, day: 1, totalDays: 90, adherence: 1, status: 'onboarding',
    trackers: p.trackers.slice(0, 4).map((t) => ({ name: t, last: 'Waiting for first reading', status: 'normal' as const })),
    devices: input.devices === 'rent' ? p.devices.map((d) => `${d.name} (rented)`) : input.sources,
    careTeam: p.careTeam,
    reminders: [{ id: 'r1', title: `${p.trackers[0]} reading`, time: '08:00', days: 'Every day', channel: 'App', on: true }],
    renewalNotice: 'App',
  }
  ;(ENROLMENTS[input.memberId] ??= []).push(en)
  return { ok: true, ref: ref('SUB'), enrolment: clone(en), delivery: input.devices === 'rent' ? at(2, '12:00') : undefined }
}

// ===========================================================================
// Voice output (text-to-speech) for regional languages
// ===========================================================================
export type SpeechLang = 'en' | 'ne' | 'hi'
const LANG_NAME: Record<SpeechLang, string> = { en: 'English', ne: 'नेपाली', hi: 'हिन्दी' }
const PREFS: Record<SpeechLang, string[]> = { en: ['en-IN', 'en-GB', 'en-US', 'en'], hi: ['hi-IN', 'hi'], ne: ['ne-NP', 'ne', 'hi-IN', 'hi'] }

function synth(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null
}
async function loadVoices(s: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const v = s.getVoices()
  if (v.length) return v
  return new Promise((res) => {
    const done = () => { s.removeEventListener('voiceschanged', done); res(s.getVoices()) }
    s.addEventListener('voiceschanged', done)
    setTimeout(done, 1200)
  })
}
function pickVoice(voices: SpeechSynthesisVoice[], lang: SpeechLang) {
  const norm = (x: string) => x.replace('_', '-').toLowerCase()
  for (const tag of PREFS[lang]) {
    const t = tag.toLowerCase()
    const v = voices.find((x) => norm(x.lang) === t) ?? (t.length === 2 ? voices.find((x) => norm(x.lang).startsWith(t + '-')) : undefined)
    if (v) return { voice: v, tag, native: t.startsWith(lang) }
  }
  return { voice: voices.find((x) => x.default) ?? voices[0], tag: PREFS[lang][0], native: false }
}
/** Split long text into sentence-sized chunks (Chrome cuts off very long utterances). */
function chunks(text: string) {
  return text.replace(/\s+/g, ' ').split(/(?<=[.!?।])\s+/).flatMap((s) => (s.length > 220 ? s.split(/(?<=[,;:])\s+/) : [s])).map((s) => s.trim()).filter(Boolean)
}

export function useSpeech() {
  const [speaking, setSpeaking] = useState(false)
  const run = useRef(0)
  const toast = useToast()
  const stop = useCallback(() => {
    run.current++
    synth()?.cancel()
    setSpeaking(false)
  }, [])
  const speak = useCallback(async (text: string, lang: SpeechLang) => {
    const s = synth()
    if (!s) { toast.error('Voice playback isn’t available in this browser. Try Chrome, Edge or Safari, or read the text on screen.'); return }
    const id = ++run.current
    s.cancel()
    setSpeaking(true)
    const voices = await loadVoices(s)
    if (id !== run.current) return
    const { voice, tag, native } = pickVoice(voices, lang)
    if (!voices.length) toast.info(`No ${LANG_NAME[lang]} voice is installed on this device — using the system voice.`)
    else if (!native) toast.info(`No ${LANG_NAME[lang]} voice on this device — reading with ${voice?.name ?? 'the system voice'}.`)
    const parts = chunks(text)
    let started = false
    const fail = () => { if (id !== run.current) return; run.current++; s.cancel(); setSpeaking(false); toast.error('Couldn’t play audio on this device. Check your volume or try another browser.') }
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p)
      u.lang = voice?.lang ?? tag
      if (voice) u.voice = voice
      u.rate = lang === 'en' ? 0.98 : 0.92
      u.onstart = () => { started = true }
      u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') fail() }
      if (i === parts.length - 1) u.onend = () => { if (id === run.current) setSpeaking(false) }
      s.speak(u)
    })
    s.resume()
    setTimeout(() => { if (id === run.current && !started && !s.speaking) fail() }, 4000)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { run.current++; synth()?.cancel() }, [])
  return { speaking, speak, stop, supported: !!synth() }
}

/** "Listen" pill: reads `text` aloud in `lang`; turns into an animated Stop control while speaking. */
export function ListenButton({ text, lang, tone = 'light', className }: { text: string; lang: SpeechLang; tone?: 'light' | 'dark'; className?: string }) {
  const { speaking, speak, stop } = useSpeech()
  useEffect(() => { stop() }, [text, lang, stop])
  const bars = h('span', { className: 'flex items-center gap-[3px] h-4', 'aria-hidden': true },
    ...[0, 1, 2, 3, 4].map((i) => h('span', { key: i, className: 'wave-bar w-[3px] h-full rounded-full bg-white', style: { animationDelay: `${i * 0.11}s`, animationDuration: `${0.8 + (i % 3) * 0.15}s` } })))
  return h('button', {
    type: 'button',
    onClick: () => (speaking ? stop() : speak(text, lang)),
    'aria-pressed': speaking,
    'aria-label': speaking ? 'Stop reading aloud' : `Listen in ${LANG_NAME[lang]}`,
    className: cn(
      'inline-flex items-center gap-2 h-9 pl-2 pr-3.5 rounded-full text-[13px] font-medium transition cursor-pointer select-none active:scale-[0.97]',
      speaking ? 'bg-brand text-white shadow-sm shadow-brand/30 animate-pulse-ring'
        : tone === 'dark' ? 'bg-white/12 text-white ring-1 ring-inset ring-white/25 hover:bg-white/20'
        : 'bg-surface text-ink ring-1 ring-inset ring-line hover:ring-brand-200 hover:bg-brand-50/50 shadow-xs',
      className,
    ),
  },
  h('span', { className: cn('size-6 rounded-full grid place-items-center', speaking ? 'bg-white/20' : tone === 'dark' ? 'bg-white/15' : 'bg-brand-50 text-brand') },
    speaking ? h(Square, { className: 'size-3 fill-current' }) : h(Volume2, { className: 'size-3.5' })),
  speaking ? bars : null,
  speaking ? 'Stop' : h('span', null, 'Listen', h('span', { className: cn('ml-1', tone === 'dark' ? 'text-white/60' : 'text-muted') }, `· ${LANG_NAME[lang]}`)),
  )
}

/** Spoken script for a symptom-checker result in the chosen language. */
type SymptomResult = { urgency: 'emergency' | 'consult'; title: string; summary: string; conditions: { name: string; likelihood: number }[]; next: string[] }
const SYMPTOM_SPEECH: Record<'ne' | 'hi', Record<SymptomResult['urgency'], string>> = {
  ne: {
    emergency: 'तुरुन्त आपतकालीन उपचार लिनुहोस्। सास फेर्न गाह्रो हुँदै छाती दुख्नु मुटुको गम्भीर समस्याको संकेत हुन सक्छ। सम्भावित कारणहरू: एक्युट कोरोनरी सिन्ड्रोम, हार्ट फेलियर बिग्रनु, वा चिन्ता। अर्को कदम: पहिलो, तुरुन्त एक सय दुईमा फोन गर्नुहोस् वा नजिकको आपतकालीन विभागमा जानुहोस्। दोस्रो, आफैं गाडी नचलाउनुहोस्। तेस्रो, आपतकालीन सेवाले भनेअनुसार गर्नुहोस्, र उनीहरूले नभनेसम्म कुनै नयाँ औषधि नखानुहोस्। यो एआई मार्गदर्शन हो, चिकित्सा निदान होइन।',
    consult: 'चौबीस घण्टाभित्र डाक्टरसँग परामर्श बुक गर्नुहोस्। तपाईंका लक्षणहरू आफैं निको हुने भाइरल रोगसँग बढी मिल्छन्, तर डाक्टरले हेर्नु राम्रो हुन्छ। सम्भावित कारणहरू: भाइरल रुघाखोकी, एलर्जी, वा साइनसको संक्रमण। अर्को कदम: आज इन्टरनल मेडिसिनसँग भिडियो परामर्श लिनुहोस्। आराम गर्नुहोस्, प्रशस्त पानी पिउनुहोस्, ज्वरोमा पारासिटामोल लिनुहोस्। सास फेर्न गाह्रो भए वा तीन दिनभन्दा बढी ज्वरो आए फेरि जाँच गराउनुहोस्। यो एआई मार्गदर्शन हो, चिकित्सा निदान होइन।',
  },
  hi: {
    emergency: 'तुरंत आपातकालीन इलाज लें। साँस फूलने के साथ सीने में दर्द दिल की गंभीर समस्या का संकेत हो सकता है। संभावित कारण: एक्यूट कोरोनरी सिंड्रोम, हार्ट फेल्योर का बिगड़ना, या घबराहट। अगले कदम: पहला, तुरंत एक सौ दो पर कॉल करें या नज़दीकी इमरजेंसी विभाग जाएँ। दूसरा, ख़ुद गाड़ी न चलाएँ। तीसरा, आपातकालीन सेवा के निर्देशों का पालन करें, और उनके कहे बिना कोई नई दवा न लें। यह एआई मार्गदर्शन है, चिकित्सीय निदान नहीं।',
    consult: 'चौबीस घंटे के अंदर डॉक्टर से परामर्श बुक करें। आपके लक्षण अपने-आप ठीक होने वाले वायरल संक्रमण से सबसे ज़्यादा मिलते हैं, लेकिन डॉक्टर को दिखाना ज़रूरी है। संभावित कारण: वायरल सर्दी-ज़ुकाम, एलर्जी, या साइनस संक्रमण। अगले कदम: आज इंटरनल मेडिसिन के साथ वीडियो परामर्श लें। आराम करें, ख़ूब पानी पिएँ, बुखार में पैरासिटामोल लें। साँस लेने में तकलीफ़ हो या बुखार तीन दिन से ज़्यादा रहे तो दोबारा दिखाएँ। यह एआई मार्गदर्शन है, चिकित्सीय निदान नहीं।',
  },
}
export function symptomSpeech(r: SymptomResult, lang: SpeechLang) {
  if (lang !== 'en') return SYMPTOM_SPEECH[lang][r.urgency]
  return [
    `${r.title}.`, r.summary,
    `Possible causes: ${r.conditions.map((c) => c.name).join(', ')}.`,
    `Recommended next steps: ${r.next.map((n, i) => `${i + 1}. ${n}.`).join(' ')}`,
    'This is AI guidance, not a medical diagnosis.',
  ].join(' ')
}

/** AI coach tips in the patient's AI language (falls back to the English text). */
const COACH_T: Record<string, { ne: string; hi: string }> = {
  'Your resting heart rate rose by 10 bpm this week and your steps dropped. This often happens with extra fluid. Keep weighing yourself every morning and try a gentle 15-minute walk after lunch — your care team has been notified.': {
    ne: 'यो हप्ता तपाईंको आराम गर्दाको मुटुको धड्कन १० ले बढ्यो र हिँडाइ घट्यो। शरीरमा पानी जम्दा प्रायः यस्तो हुन्छ। हरेक बिहान तौल लिइरहनुहोस् र खाना खाएपछि १५ मिनेट बिस्तारै हिँड्नुहोस् — तपाईंको हेरचाह टोलीलाई जानकारी दिइएको छ।',
    hi: 'इस हफ़्ते आपकी आराम की हृदय गति 10 बढ़ी और क़दम घटे। शरीर में तरल बढ़ने पर अक्सर ऐसा होता है। हर सुबह वज़न लेते रहें और दोपहर के खाने के बाद 15 मिनट धीरे टहलें — आपकी केयर टीम को सूचना दे दी गई है।',
  },
  'Your step count has improved three weeks in a row — lovely work. Remember to take levothyroxine 30–60 minutes before tea or breakfast so it absorbs properly, and book your TSH test before Thursday so Dr. Mehta can review it.': {
    ne: 'लगातार तीन हप्तादेखि तपाईंको हिँडाइ बढेको छ — धेरै राम्रो। लेभोथाइरोक्सिन चिया वा खाजाभन्दा ३०–६० मिनेट अगाडि खानुहोस्, र डा. मेहताले हेर्न सकून् भनेर बिहीबारअघि TSH जाँच बुक गर्नुहोस्।',
    hi: 'लगातार तीन हफ़्तों से आपके क़दम बढ़े हैं — बहुत बढ़िया। लेवोथायरॉक्सिन चाय या नाश्ते से 30–60 मिनट पहले लें, और गुरुवार से पहले TSH जाँच बुक करें ताकि डॉ. मेहता उसे देख सकें।',
  },
  'Your sleep has been a little shorter this week. Acne often flares with late nights and stress, so try to keep a regular bedtime. Keep using the gel every night even if your skin looks clearer — results build over 8–12 weeks.': {
    ne: 'यो हप्ता तपाईंको निद्रा अलि कम भयो। ढिलो सुत्दा र तनावले डन्डीफोर बढ्छ, त्यसैले नियमित समयमा सुत्ने प्रयास गर्नुहोस्। छाला सफा देखिए पनि हरेक रात जेल लगाइरहनुहोस् — नतिजा ८–१२ हप्तामा देखिन्छ।',
    hi: 'इस हफ़्ते आपकी नींद थोड़ी कम रही। देर रात और तनाव से मुहाँसे बढ़ते हैं, इसलिए नियमित समय पर सोने की कोशिश करें। त्वचा साफ़ दिखे तब भी हर रात जेल लगाते रहें — असर 8–12 हफ़्तों में दिखता है।',
  },
  'Oxygen readings have dipped over the last three days and two evening inhaler doses were missed. Please sit upright, use the inhaler now if due, and stay near the phone — a respiratory nurse is calling you shortly.': {
    ne: 'पछिल्लो तीन दिनमा अक्सिजनको मात्रा घटेको छ र बेलुकाको दुई पटक इन्हेलर छुटेको छ। कृपया सीधा बस्नुहोस्, समय भएको छ भने अहिले इन्हेलर लिनुहोस्, र फोन नजिकै राख्नुहोस् — श्वासप्रश्वास नर्सले छिट्टै फोन गर्नुहुनेछ।',
    hi: 'पिछले तीन दिनों में ऑक्सीजन रीडिंग घटी है और शाम की दो इनहेलर ख़ुराकें छूट गईं। कृपया सीधे बैठें, समय हो तो अभी इनहेलर लें, और फ़ोन पास रखें — श्वसन नर्स जल्द ही कॉल करेंगी।',
  },
}
export const coachInLang = (text: string, lang: SpeechLang) => (lang === 'en' ? text : COACH_T[text]?.[lang] ?? text)

/** Compact EN / ने / हि switch bound to the patient's AI language. */
export function AiLangSwitch({ value, onChange, className }: { value: SpeechLang; onChange: (l: SpeechLang) => void; className?: string }) {
  const opts: [SpeechLang, string][] = [['en', 'EN'], ['ne', 'ने'], ['hi', 'हि']]
  return h('div', { role: 'radiogroup', 'aria-label': 'AI language', className: cn('inline-flex rounded-full bg-stone-100 p-0.5', className) },
    ...opts.map(([id, label]) => h('button', {
      key: id, type: 'button', role: 'radio', 'aria-checked': value === id, 'aria-label': LANG_NAME[id], onClick: () => onChange(id),
      className: cn('h-7 min-w-8 px-2 rounded-full text-[12px] font-semibold transition cursor-pointer', value === id ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'),
    }, label)))
}
