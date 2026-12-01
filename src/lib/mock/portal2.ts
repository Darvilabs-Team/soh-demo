// Extra patient-portal mock data & fake calls (records, health, messages, billing,
// family, orders, membership, profile, support). Session-persistent, in-memory.

import { at, minsAgo } from '../data'
import { sleep } from '../utils'

const lat = (min = 300, max = 800) => sleep(min + Math.random() * (max - min))
const ai = (min = 1600, max = 2600) => sleep(min + Math.random() * (max - min))
const uid = (p: string) => `${p}${Math.random().toString(36).slice(2, 8)}`
const clone = <T,>(v: T): T => structuredClone(v)

// ---------------------------------------------------------------- records
export const NOTE_DETAILS: Record<string, { summary: string; discussed: string[]; plan: string[]; nextSteps: string[]; vitals?: { label: string; value: string }[] }> = {
  n1: {
    summary: 'Your heart failure is well controlled. You are walking further without getting breathless, and your weight has been stable. Your doctor is happy with how your medicines are working.',
    discussed: ['You can now walk about 2 km without stopping — a great improvement.', 'You sometimes feel dizzy when standing up quickly.', 'There is a small amount of swelling around your ankles.'],
    plan: ['Keep taking Sacubitril/Valsartan twice a day and Bisoprolol every morning.', 'No change needed to Dapagliflozin.', 'Repeat heart scan (echocardiogram) in 3 months.'],
    nextSteps: ['Weigh yourself every morning after the toilet, before breakfast.', 'Check your blood pressure daily — your readings go straight to your care team.', 'Stand up slowly from bed or a chair.'],
    vitals: [{ label: 'Blood pressure', value: '128/78' }, { label: 'Heart rate', value: '72 bpm' }, { label: 'Oxygen', value: '97%' }, { label: 'Weight', value: '78.1 kg' }],
  },
  n2: {
    summary: 'Your blood pressure has improved since the last visit and is close to your target. No change to your blood pressure medicines today.',
    discussed: ['Home readings averaged 132/80 over the last two weeks.', 'You have cut down on pickles and added salt — keep it up.'],
    plan: ['Continue your current medicines.', 'Aim for less than 2 g of salt a day.'],
    nextSteps: ['Keep logging your morning BP in the app.', 'Book a review in 3 months, or sooner if readings stay above 140/90.'],
    vitals: [{ label: 'Blood pressure', value: '134/82' }, { label: 'Heart rate', value: '70 bpm' }],
  },
  n3: {
    summary: 'Your average blood sugar (HbA1c) has come down but is still slightly above target. Your diabetes medicine dose was increased.',
    discussed: ['HbA1c is 7.4% — down from 7.9% three months ago.', 'Occasional high readings after festival meals.'],
    plan: ['Metformin XR increased to 1000 mg with dinner.', 'Dietitian chat session offered through your membership.'],
    nextSteps: ['Check fasting sugar 3 mornings a week.', 'Repeat HbA1c in 3 months.'],
  },
}

export const EXPLAIN_TRANSLATIONS: Record<'ne' | 'hi', { summary: string; items: { name: string; plain: string }[] }> = {
  ne: {
    summary: 'तपाईंका अधिकांश नतिजाहरू स्वस्थ दायरामा छन्। दुई वटा मानमा ध्यान दिनुपर्छ: तीन महिनाको औसत रगतमा चिनी (HbA1c ७.४%) लक्ष्यभन्दा अलि माथि छ, र मुटुमा दबाब देखाउने NT-proBNP बढेको छ — जसलाई तपाईंको मुटु रोग विशेषज्ञले निगरानी गरिरहनुभएको छ।',
    items: [
      { name: 'HbA1c ७.४%', plain: 'पछिल्लो ३ महिनाको औसत चिनी। तपाईंको लक्ष्य ७% भन्दा कम हो। खानपान र हिँडडुलमा सानो परिवर्तनले यसलाई घटाउन सक्छ।' },
      { name: 'NT-proBNP ६४०', plain: 'मुटुले बढी काम गर्दा निस्कने तत्व। हार्ट फेलियरमा बढ्छ। उपचारले कत्तिको काम गरिरहेको छ भनेर डाक्टरले यसबाट हेर्नुहुन्छ।' },
      { name: 'मिर्गौला सामान्य', plain: 'क्रियटिनिन र eGFR ले तपाईंको मिर्गौलाले राम्रोसँग काम गरिरहेको देखाउँछ — मुटुका केही औषधिले मिर्गौलामा असर गर्ने भएकाले यो महत्त्वपूर्ण छ।' },
    ],
  },
  hi: {
    summary: 'आपके अधिकांश परिणाम सामान्य सीमा में हैं। दो मानों पर ध्यान देने की ज़रूरत है: आपकी औसत ब्लड शुगर (HbA1c 7.4%) लक्ष्य से थोड़ी ऊपर है, और दिल पर दबाव दिखाने वाला NT-proBNP बढ़ा हुआ है, जिस पर आपके हृदय रोग विशेषज्ञ नज़र रख रहे हैं।',
    items: [
      { name: 'HbA1c 7.4%', plain: 'पिछले 3 महीनों की औसत शुगर। आपका लक्ष्य 7% से कम है। खान-पान और चलने-फिरने में छोटे बदलाव इसे कम कर सकते हैं।' },
      { name: 'NT-proBNP 640', plain: 'जब दिल ज़्यादा मेहनत करता है तब निकलता है। हार्ट फेल्योर में बढ़ा होता है। डॉक्टर इससे इलाज का असर देखते हैं।' },
      { name: 'किडनी सामान्य', plain: 'क्रिएटिनिन और eGFR बताते हैं कि आपकी किडनी अच्छी तरह काम कर रही है — यह ज़रूरी है क्योंकि दिल की कुछ दवाएँ किडनी पर असर डालती हैं।' },
    ],
  },
}

export const HEALTH_PROFILE = {
  allergies: [{ name: 'Penicillin', reaction: 'Skin rash, hives', severity: 'Moderate' }],
  conditions: [
    { name: 'Heart failure (HFrEF)', since: '2021', status: 'Managed' },
    { name: 'Hypertension', since: '2014', status: 'Controlled' },
    { name: 'Type 2 diabetes', since: '2017', status: 'Managed' },
  ],
  family: [
    { relation: 'Father', condition: 'Coronary artery disease (age 62)' },
    { relation: 'Mother', condition: 'Type 2 diabetes' },
    { relation: 'Brother', condition: 'Hypertension' },
  ],
  lifestyle: { smoking: 'Former smoker (quit 2019)', alcohol: 'Occasionally (festivals)', activity: 'Walks 30 min, 5 days a week', diet: 'Vegetarian · low salt', sleep: '6–7 hours' },
  blood: 'B+', height: '168 cm', emergencyContact: 'Kamala Shrestha (Spouse) · +977 98010 22842',
}

export const QUESTIONNAIRES = [
  { id: 'q1', name: 'Kansas City Cardiomyopathy Questionnaire (KCCQ-12)', short: 'KCCQ-12', from: 'Dr. Ananya Sharma', due: at(2), minutes: 5, status: 'pending' as 'pending' | 'completed', reason: 'Helps your cardiologist understand how heart failure affects your daily life before your next review.' },
  { id: 'q2', name: 'PHQ-2 Wellbeing check', short: 'PHQ-2', from: 'Care team', due: at(5), minutes: 1, status: 'pending' as 'pending' | 'completed', reason: 'A quick two-question check on mood, offered to everyone on long-term care plans.' },
  { id: 'q3', name: 'Pre-visit medication review', short: 'Med review', from: 'Grace Thomas (Nurse)', due: at(-8), minutes: 3, status: 'completed' as 'pending' | 'completed', reason: 'Confirms the medicines you take at home.' },
]

export const KCCQ = [
  { id: 'k1', section: 'Physical limitation', q: 'Over the past 2 weeks, how much has heart failure limited your ability to walk 1 block on level ground?', options: ['Extremely limited', 'Quite a bit limited', 'Moderately limited', 'Slightly limited', 'Not at all limited'] },
  { id: 'k2', section: 'Physical limitation', q: 'How much has it limited you climbing a flight of stairs without stopping?', options: ['Extremely limited', 'Quite a bit limited', 'Moderately limited', 'Slightly limited', 'Not at all limited'] },
  { id: 'k3', section: 'Symptoms', q: 'Over the past 2 weeks, how many times did you have swelling in your feet, ankles or legs when you woke up?', options: ['Every morning', '3+ times a week', '1–2 times a week', 'Less than once a week', 'Never'] },
  { id: 'k4', section: 'Symptoms', q: 'How many times has fatigue limited your ability to do what you wanted?', options: ['All of the time', 'Several times a day', 'At least once a day', '3+ times a week', 'Never'] },
  { id: 'k5', section: 'Symptoms', q: 'How many times has shortness of breath limited your ability to do what you wanted?', options: ['All of the time', 'Several times a day', 'At least once a day', '3+ times a week', 'Never'] },
  { id: 'k6', section: 'Symptoms', q: 'How many times have you been forced to sleep sitting up or with extra pillows because of breathlessness?', options: ['Every night', '3+ times a week', '1–2 times a week', 'Less than once a week', 'Never'] },
  { id: 'k7', section: 'Quality of life', q: 'Over the past 2 weeks, how much has heart failure limited your enjoyment of life?', options: ['Extremely', 'Quite a bit', 'Moderately', 'Slightly', 'Not at all'] },
  { id: 'k8', section: 'Quality of life', q: 'If you had to spend the rest of your life with your heart failure the way it is right now, how would you feel?', options: ['Not at all satisfied', 'Mostly dissatisfied', 'Somewhat satisfied', 'Mostly satisfied', 'Completely satisfied'] },
  { id: 'k9', section: 'Social limitation', q: 'How much has heart failure limited visiting family or friends outside your home?', options: ['Severely limited', 'Limited quite a bit', 'Moderately limited', 'Slightly limited', 'Did not limit at all'] },
]
export const PHQ2 = [
  { id: 'p1', section: 'Mood', q: 'Over the last 2 weeks, how often have you had little interest or pleasure in doing things?', options: ['Not at all', 'Several days', 'More than half the days', 'Nearly every day'] },
  { id: 'p2', section: 'Mood', q: 'Over the last 2 weeks, how often have you felt down, depressed or hopeless?', options: ['Not at all', 'Several days', 'More than half the days', 'Nearly every day'] },
]

export async function extractDocument(fileName: string) {
  await ai(2000, 2800)
  const lower = fileName.toLowerCase()
  if (lower.includes('lipid') || lower.includes('chol'))
    return { type: 'Lipid profile', confidence: 0.93, values: [
      { name: 'Total cholesterol', value: '182', unit: 'mg/dL', flag: 'normal' }, { name: 'LDL', value: '96', unit: 'mg/dL', flag: 'high' },
      { name: 'HDL', value: '44', unit: 'mg/dL', flag: 'normal' }, { name: 'Triglycerides', value: '168', unit: 'mg/dL', flag: 'high' } ] }
  return { type: 'Blood test report', confidence: 0.89, values: [
    { name: 'Hemoglobin', value: '13.8', unit: 'g/dL', flag: 'normal' }, { name: 'Fasting glucose', value: '131', unit: 'mg/dL', flag: 'high' },
    { name: 'Creatinine', value: '1.0', unit: 'mg/dL', flag: 'normal' }, { name: 'Potassium', value: '4.6', unit: 'mmol/L', flag: 'normal' },
    { name: 'TSH', value: '2.1', unit: 'mIU/L', flag: 'normal' } ] }
}
export async function submitQuestionnaire(qid: string, answers: Record<string, number>) {
  await lat(800, 1300)
  const q = QUESTIONNAIRES.find((x) => x.id === qid)
  if (q) q.status = 'completed'
  const vals = Object.values(answers)
  const max = qid === 'q1' ? 4 : 3
  const score = Math.round((vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length * max)) * 100)
  return { ok: true, score: qid === 'q1' ? score : 100 - score, sentTo: q?.from ?? 'Care team' }
}
export async function saveHealthProfile(_p: unknown) {
  await lat(500, 900)
  return { ok: true, savedAt: new Date().toISOString() }
}

// ---------------------------------------------------------------- health / RPM
export const CARE_TEAM = [
  { name: 'Dr. Ananya Sharma', role: 'Cardiologist · Care lead' },
  { name: 'Grace Thomas', role: 'Cardiac nurse · RPM' },
  { name: 'Sunita Maharjan', role: 'Care concierge' },
]
export const DEVICES = [
  { id: 'apple', name: 'Apple Health', kind: 'Steps · heart rate · sleep', via: 'iPhone app sync', connected: true, last: minsAgo(14) },
  { id: 'google', name: 'Google Health Connect', kind: 'Steps · SpO₂ · sleep', via: 'Android sync', connected: false, last: '' },
  { id: 'omron', name: 'Omron BP7000', kind: 'Blood pressure · pulse', via: 'Bluetooth', connected: true, last: minsAgo(190) },
  { id: 'withings', name: 'Withings Body+ Scale', kind: 'Weight · body composition', via: 'Wi-Fi', connected: true, last: minsAgo(240) },
]
export const JOURNAL = [
  { id: 'j1', at: minsAgo(60 * 20), mood: 3, symptoms: ['Ankle swelling', 'Tired'], note: 'Felt heavy after the wedding feast on Saturday. Ankles swollen by evening.' },
  { id: 'j2', at: minsAgo(60 * 50), mood: 4, symptoms: [], note: 'Morning walk with Kamala to the temple — 35 minutes, no breathlessness.' },
  { id: 'j3', at: minsAgo(60 * 96), mood: 4, symptoms: ['Dizziness'], note: 'Slight dizziness when I got up quickly. Sat down and it passed.' },
]
export const REMINDERS = [
  { id: 'rm1', title: 'Morning weight', detail: 'Every day · 7:00 AM · before breakfast', on: true, kind: 'measure' },
  { id: 'rm2', title: 'Blood pressure check', detail: 'Every day · 7:15 AM and 8:00 PM', on: true, kind: 'measure' },
  { id: 'rm3', title: 'Sacubitril/Valsartan', detail: 'Twice daily · 8:00 AM, 8:00 PM', on: true, kind: 'med' },
  { id: 'rm4', title: 'Bisoprolol 5 mg', detail: 'Every morning · 8:00 AM', on: true, kind: 'med' },
  { id: 'rm5', title: 'Fluid limit check-in', detail: '1.5 L per day · reminder at 6:00 PM', on: false, kind: 'habit' },
  { id: 'rm6', title: 'Evening walk', detail: 'Mon–Fri · 5:30 PM · 20 minutes', on: true, kind: 'habit' },
]
export const PROVIDER_FEEDBACK = [
  { id: 'pf1', from: 'Dr. Ananya Sharma', at: minsAgo(40), text: 'Rajesh ji, your weight has gone up 2 kg this week. I have increased your water tablet (furosemide 40 mg twice daily) for 5 days. Please keep salt low and weigh yourself every morning.', tone: 'action' as const },
  { id: 'pf2', from: 'Grace Thomas, RN', at: at(-3, '16:20'), text: 'Lovely to see your step count above 6,000 three days in a row. Your BP readings are right on target.', tone: 'praise' as const },
  { id: 'pf3', from: 'Dr. Ananya Sharma', at: at(-12, '10:05'), text: 'Echo booked for next month. Continue daily readings — they help us adjust your medicines without extra visits.', tone: 'info' as const },
]
export async function logReading(tracker: string, value: number) {
  await lat(400, 700)
  return { ok: true, id: uid('rd'), tracker, value, at: new Date().toISOString() }
}
export async function connectDevice(id: string) {
  await sleep(2600)
  const d = DEVICES.find((x) => x.id === id)
  if (d) { d.connected = true; d.last = new Date().toISOString() }
  return { ok: true, synced: 30 }
}
export async function addJournal(e: { mood: number; symptoms: string[]; note: string }) {
  await lat(400, 700)
  const ne = { id: uid('j'), at: new Date().toISOString(), ...e }
  JOURNAL.unshift(ne)
  return clone(ne)
}
export async function addTracker(name: string) {
  await lat(500, 900)
  return { ok: true, name, threshold: 'Set by your care team within 24h' }
}

// ---------------------------------------------------------------- messages
export type PMsg = { from: 'me' | 'provider' | 'system'; text: string; at: string; attachments?: string[] }
export type PThread = { id: string; providerId: string; subject: string; status: 'open' | 'awaiting-patient' | 'closed'; updated: string; unread: number; fee: number; messages: PMsg[] }
export const PATIENT_THREADS: PThread[] = [
  { id: 'pt1', providerId: 'p1', subject: 'Weight up 2 kg — water tablet change', status: 'awaiting-patient', updated: minsAgo(38), unread: 1, fee: 600, messages: [
    { from: 'system', text: 'Text consultation started · Rs. 600 paid via eSewa', at: minsAgo(260) },
    { from: 'me', text: 'Namaste doctor. My weight is 80.3 kg this morning, it was 78.2 last week. My ankles are swollen in the evening.', at: minsAgo(255), attachments: ['ankle-photo.jpg'] },
    { from: 'provider', text: 'Thank you Rajesh ji. I can see the readings from your scale. Are you getting breathless lying flat, or using more pillows than usual?', at: minsAgo(180) },
    { from: 'me', text: 'Two pillows now, before it was one. No chest pain.', at: minsAgo(170) },
    { from: 'provider', text: 'Please take furosemide 40 mg twice a day for the next 5 days and keep salt under 2 g. I have booked a home blood test for tomorrow morning. Could you reply with your weight tomorrow after the toilet, before breakfast?', at: minsAgo(40) },
    { from: 'system', text: 'Dr. Sharma requested a response · reminder in 24h', at: minsAgo(38) },
  ] },
  { id: 'pt2', providerId: 'p2', subject: 'Metformin timing with dinner', status: 'open', updated: at(-1, '19:20'), unread: 0, fee: 600, messages: [
    { from: 'system', text: 'Text consultation started · covered by Heart Care Plus', at: at(-1, '18:02') },
    { from: 'me', text: 'Dr. Mehta, can I take the metformin after dinner instead of with it? It upsets my stomach.', at: at(-1, '18:03') },
    { from: 'provider', text: 'Yes — take it right at the end of your meal, not on an empty stomach. The XR tablet should be gentler. Let me know in a week how it feels.', at: at(-1, '19:20') },
  ] },
  { id: 'pt3', providerId: 'p6', subject: 'BP readings after new routine', status: 'closed', updated: at(-18, '11:10'), unread: 0, fee: 600, messages: [
    { from: 'me', text: 'My morning BP has been 128–134 for two weeks since I cut salt. Is that okay?', at: at(-18, '09:00') },
    { from: 'provider', text: 'That is excellent, Rajesh ji — right on target. Keep going and we will review in 3 months.', at: at(-18, '11:10') },
    { from: 'system', text: 'Consultation closed by provider', at: at(-18, '11:11') },
  ] },
]
export const PATIENT_NOTIFICATIONS = [
  { id: 'pn1', kind: 'message', title: 'Dr. Sharma replied to your consultation', body: 'Weight up 2 kg — a response has been requested.', at: minsAgo(38), unread: true },
  { id: 'pn2', kind: 'lab', title: 'Home sample collection confirmed', body: 'Tomorrow 7:00–7:30 AM · Meridian Diagnostics phlebotomist Bimal', at: minsAgo(30), unread: true },
  { id: 'pn3', kind: 'order', title: 'Your medicines are on the way', body: 'Order PH-88214 dispatched · arriving by 6:30 PM', at: minsAgo(120), unread: true },
  { id: 'pn4', kind: 'appointment', title: 'Video visit tomorrow 11:00 AM', body: 'Dr. Rohan Mehta · Diabetes medication titration', at: minsAgo(300), unread: false },
  { id: 'pn5', kind: 'billing', title: 'New invoice INV-24-11102', body: 'Rs. 3,400 due · video consultation & RPM subscription', at: minsAgo(400), unread: false },
  { id: 'pn6', kind: 'referral', title: 'Electrophysiology appointment confirmed', body: 'Dr. Nikhil Batra · Meridian Heart Institute', at: at(-3, '12:00'), unread: false },
  { id: 'pn7', kind: 'rpm', title: 'Great week of readings 🎉', body: 'You logged weight and BP 7 days in a row.', at: at(-5, '20:00'), unread: false },
]
export async function patientThreads() { await lat(); return clone(PATIENT_THREADS.sort((a, b) => b.updated.localeCompare(a.updated))) }
export async function sendPatientMessage(tid: string, text: string, attachments: string[] = []) {
  await lat(400, 700)
  const t = PATIENT_THREADS.find((x) => x.id === tid)!
  t.messages.push({ from: 'me', text, at: new Date().toISOString(), attachments })
  if (t.status === 'awaiting-patient') t.status = 'open'
  t.updated = new Date().toISOString()
  return clone(t)
}
export async function startConsult(c: { providerId: string; subject: string; text: string; attachments: string[]; method: string }) {
  await lat(1200, 1800)
  const t: PThread = { id: uid('pt'), providerId: c.providerId, subject: c.subject, status: 'open', updated: new Date().toISOString(), unread: 0, fee: 600, messages: [
    { from: 'system', text: `Text consultation started · Rs. 600 paid via ${c.method}`, at: new Date().toISOString() },
    { from: 'me', text: c.text, at: new Date().toISOString(), attachments: c.attachments },
    { from: 'system', text: 'Your doctor typically replies within 4 hours (8 AM – 8 PM)', at: new Date().toISOString() },
  ] }
  PATIENT_THREADS.unshift(t)
  return clone(t)
}
export async function setThreadStatus(tid: string, status: PThread['status'], note: string) {
  await lat()
  const t = PATIENT_THREADS.find((x) => x.id === tid)!
  t.status = status
  t.messages.push({ from: 'system', text: note, at: new Date().toISOString() })
  t.updated = new Date().toISOString()
  return clone(t)
}

// ---------------------------------------------------------------- billing
export const FX: Record<'NPR' | 'INR' | 'USD', { rate: number; symbol: string }> = { NPR: { rate: 1, symbol: 'Rs.' }, INR: { rate: 0.625, symbol: '₹' }, USD: { rate: 0.0075, symbol: '$' } }
export const BILLING_EXTRAS = {
  credits: 1250,
  creditsNote: 'Refund for cancelled echo slot + membership cashback',
  refunds: [
    { id: 'RF-3310', invoice: 'INV-24-10712', label: 'Cancelled echocardiogram slot', amount: 900, requested: at(-9), status: 'completed' as const, steps: ['Requested', 'Approved', 'Processed', 'Credited'], stage: 4, to: 'Payment credits' },
    { id: 'RF-3388', invoice: 'INV-24-10931', label: 'Duplicate ECG charge', amount: 600, requested: at(-2), status: 'processing' as const, steps: ['Requested', 'Approved', 'Processed', 'Credited'], stage: 2, to: 'Card •• 4021' },
  ],
  insurance: { insurer: 'Shikhar Insurance', policy: 'SHK-HL-77120394', plan: 'Family Health Floater', cover: 500000, used: 86400, corporate: 'Nabil Bank staff scheme · 15% OPD co-pay', validTill: at(210) },
  history: [
    { id: 'TX-90211', date: at(-6), amount: 1785, method: 'Card •• 4021', invoice: 'INV-24-10931' },
    { id: 'TX-90188', date: at(-7), amount: 3570, method: 'eSewa', invoice: 'INV-24-10988' },
    { id: 'TX-89870', date: at(-36), amount: 3999, method: 'Auto-debit · Heart Care Plus', invoice: 'MEM-2410' },
    { id: 'TX-89411', date: at(-41), amount: 2400, method: 'Khalti', invoice: 'INV-24-10544' },
  ],
}

// ---------------------------------------------------------------- family
export const FAMILY_PERMISSIONS: Record<string, { view: boolean; book: boolean; pay: boolean; message: boolean }> = {
  'm-rajesh': { view: true, book: true, pay: true, message: true },
  'm-kamala': { view: true, book: true, pay: true, message: true },
  'm-aarohi': { view: false, book: true, pay: true, message: false },
  'm-hari': { view: true, book: true, pay: true, message: true },
}
export const FAMILY_PLAN = { name: 'Family Care', status: 'active', renews: at(18), seats: 4, used: 4, perks: ['Unlimited text consults', '4 video consults / month', '10% off pharmacy', 'Annual health check for 4'], videoUsed: 3, videoTotal: 4 }
export const MEMBER_SNAPSHOT: Record<string, { next?: string; alerts: number; meds: number; conditions: string[]; nhid?: string; consent: string }> = {
  'm-rajesh': { next: 'Video · Dr. Mehta · tomorrow 11:00', alerts: 1, meds: 5, conditions: ['Heart failure', 'Hypertension', 'Type 2 diabetes'], nhid: '91-4421-7782-0193', consent: 'Delegated consent · signed 12 Mar' },
  'm-kamala': { next: 'Annual health check · 14 Dec', alerts: 0, meds: 1, conditions: ['Hypothyroidism'], nhid: '91-4421-7782-0201', consent: 'Family account owner · full access' },
  'm-aarohi': { alerts: 0, meds: 0, conditions: [], consent: 'Adult dependent · limited sharing' },
  'm-hari': { next: 'Pulmonary rehab · Thu 09:30', alerts: 1, meds: 4, conditions: ['COPD', 'Hypertension'], nhid: '91-8812-4409-2271', consent: 'Power of attorney on file' },
}
export async function savePermissions(_mid: string, _p: unknown) { await lat(400, 700); return { ok: true } }

// ---------------------------------------------------------------- orders
export const PHARMACY_OFFERS = [
  { partner: 'MedPlus Pharmacy', eta: 'Today by 6:30 PM', etaMins: 180, delivery: 0, factor: 1, rating: 4.8, note: 'Same-day · cold chain' },
  { partner: 'Apollo Pharmacy', eta: 'Tomorrow by 12:00 PM', etaMins: 1200, delivery: 60, factor: 0.96, rating: 4.7, note: 'Lowest price' },
  { partner: 'Meridian In-house Pharmacy', eta: 'Pick up in 2 hours', etaMins: 120, delivery: 0, factor: 1.02, rating: 4.9, note: 'Collect at Heart Institute' },
]
export const DRUG_PRICES: Record<string, number> = { 'Sacubitril/Valsartan': 3480, Bisoprolol: 420, Dapagliflozin: 2160, 'Metformin XR': 540, Atorvastatin: 610 }
export const LAB_CATALOG = [
  { id: 'lt1', name: 'NT-proBNP', desc: 'Heart strain marker · heart failure monitoring', price: 2400, tat: '24 h', fasting: false, popular: true },
  { id: 'lt2', name: 'HbA1c', desc: '3-month average blood sugar', price: 900, tat: '12 h', fasting: false, popular: true },
  { id: 'lt3', name: 'Renal function panel', desc: 'Creatinine, urea, eGFR', price: 1100, tat: '12 h', fasting: false, popular: false },
  { id: 'lt4', name: 'Lipid profile', desc: 'Cholesterol, LDL, HDL, triglycerides', price: 1200, tat: '12 h', fasting: true, popular: true },
  { id: 'lt5', name: 'Electrolytes (Na, K, Cl)', desc: 'Important on water tablets', price: 750, tat: '8 h', fasting: false, popular: false },
  { id: 'lt6', name: 'Complete blood count', desc: 'Hemoglobin, white cells, platelets', price: 500, tat: '6 h', fasting: false, popular: false },
  { id: 'lt7', name: 'Thyroid profile (T3, T4, TSH)', desc: 'Thyroid function', price: 1300, tat: '24 h', fasting: false, popular: false },
  { id: 'lt8', name: 'Heart Care package', desc: '8 tests incl. NT-proBNP, lipids, HbA1c, RFT', price: 5200, tat: '24 h', fasting: true, popular: true },
]
export const ADDRESSES = [
  { id: 'ad1', label: 'Home', line: 'House 42, Baluwatar-4, Kathmandu', phone: '+977 98010 22841' },
  { id: 'ad2', label: 'Office', line: 'Nabil Bank, Durbar Marg, Kathmandu', phone: '+977 98010 22841' },
]
export const COLLECTION_SLOTS = ['06:30 – 07:00', '07:00 – 07:30', '07:30 – 08:00', '08:00 – 08:30', '09:00 – 09:30', '17:00 – 17:30']

// ---------------------------------------------------------------- membership
export const MEMBERSHIP = {
  plan: 'Heart Care Plus', number: 'HCP 2204 7781 0193', since: at(-212), renews: at(18), autoRenew: true, price: 3999,
  usage: [
    { label: 'Cardiologist video consult', used: 1, total: 1, unit: 'this month' },
    { label: 'Cardiac nurse RPM reviews', used: 22, total: 30, unit: 'days this month' },
    { label: 'Home sample collections', used: 2, total: 4, unit: 'this quarter' },
    { label: 'Priority referrals', used: 1, total: 2, unit: 'this year' },
  ],
  savings: { total: 28640, breakdown: [{ label: 'Consultation discounts', value: 9600 }, { label: 'Echo at 30% off', value: 2550 }, { label: 'Lab & home collection', value: 6290 }, { label: 'Pharmacy 10%', value: 10200 }] },
  covered: ['Rajesh Kumar Shrestha'],
}
export async function upgradePlan(planId: string, method: string) { await lat(1400, 2000); return { ok: true, planId, method, memberNo: 'MEM-' + Math.floor(Math.random() * 900000 + 100000) } }

// ---------------------------------------------------------------- profile
export const SESSIONS = [
  { id: 's1', device: 'iPhone 15 · Meridian app', place: 'Kathmandu, NP', last: 'Active now', current: true },
  { id: 's2', device: 'Chrome on Windows', place: 'Kathmandu, NP', last: minsAgo(60 * 26), current: false },
  { id: 's3', device: 'iPad · Safari', place: 'Pokhara, NP', last: minsAgo(60 * 24 * 9), current: false },
]
export const CONSENTS = [
  { id: 'c1', name: 'Terms of service', version: 'v3.2', signed: at(-212), kind: 'eSignature' },
  { id: 'c2', name: 'Privacy notice & data processing', version: 'v2.8', signed: at(-212), kind: 'eSignature' },
  { id: 'c3', name: 'Telemedicine informed consent', version: 'v1.4', signed: at(-212), kind: 'eSignature' },
  { id: 'c4', name: 'Remote patient monitoring consent', version: 'v1.1', signed: at(-120), kind: 'eSignature' },
  { id: 'c5', name: 'Family delegated access (Kamala Shrestha)', version: 'v1.0', signed: at(-90), kind: 'eSignature' },
]
export async function sendOtp(_to: string) { await lat(500, 800); return { ok: true } }
export async function verifyOtp(code: string) { await lat(600, 900); if (code.length !== 6) throw new Error('Enter the 6-digit code'); return { ok: true } }
export async function exportMyData() { await ai(2200, 3000); return { ok: true, file: 'rajesh-shrestha-health-data.zip', size: '18.4 MB' } }
export async function requestDeletion(_reason: string) { await lat(900, 1300); return { ok: true, ticket: 'DEL-' + Math.floor(Math.random() * 90000 + 10000) } }
export async function saveProfile(_section: string, _v: unknown) { await lat(500, 900); return { ok: true } }
export async function signOutSession(sid: string) { await lat(); const i = SESSIONS.findIndex((s) => s.id === sid); if (i >= 0) SESSIONS.splice(i, 1); return clone(SESSIONS) }

// ---------------------------------------------------------------- support
export const FAQS = [
  { q: 'How do I join my video consultation?', a: 'Open Appointments, then tap "Join" up to 10 minutes before your visit. You can test your camera and microphone in the lobby. If the connection drops, the call reconnects automatically.' },
  { q: 'What happens to my readings from home devices?', a: 'Readings from your scale, BP monitor and watch are shared securely with your care team. A cardiac nurse reviews them daily and you will be contacted if something is outside your personal range.' },
  { q: 'Can my family manage my care?', a: 'Yes. From Family members you can invite a family member and choose exactly what they can see and do — view records, book visits or pay bills. You can change or remove access at any time.' },
  { q: 'How do I share my records with another hospital?', a: 'Go to Records and tap "Share records". Choose the facility, what to share and for how long. Sharing uses your National Health ID and you can revoke consent at any time.' },
  { q: 'How are refunds processed?', a: 'Refunds for cancelled visits go back to your original payment method within 5–7 working days, or instantly to your payment credits if you prefer.' },
  { q: 'Is the AI symptom checker a diagnosis?', a: 'No. AI tools give general guidance only and never replace a clinician. Anything AI suggests about your care is reviewed by your doctor before it reaches you.' },
]
const CONCIERGE_REPLIES = [
  { k: ['appoint', 'book', 'visit', 'slot'], a: 'I can help with that 😊 Dr. Sharma has a video slot today at 3:30 PM and tomorrow at 10:00 AM. Shall I hold one for you? You can also pick any time in Find care.' },
  { k: ['bill', 'pay', 'invoice', 'refund'], a: 'I see one invoice due (INV-24-11102, Rs. 3,400). Your membership discount is already applied. You can pay from Billing in under a minute with eSewa, Khalti or card.' },
  { k: ['medicine', 'pharmacy', 'tablet', 'order'], a: 'Your medicines order PH-88214 is out for delivery with Sagarmatha Pharmacy and should arrive by 6:30 PM today. Would you like me to share the rider\'s number?' },
  { k: ['referral', 'specialist', 'batra'], a: 'Your electrophysiology referral to Dr. Nikhil Batra is confirmed. I have shared your records via National Health ID. I will call you the day before with directions.' },
  { k: ['breath', 'chest', 'pain', 'emergency'], a: 'I\'m sorry you\'re feeling unwell. If you have chest pain or severe breathlessness, please call 102 or go to the nearest emergency department now. I am alerting the on-call cardiac nurse to call you within 5 minutes.' },
]
export async function conciergeReply(text: string) {
  await sleep(1400 + Math.random() * 900)
  const t = text.toLowerCase()
  const m = CONCIERGE_REPLIES.find((r) => r.k.some((k) => t.includes(k)))
  return m?.a ?? 'Thank you, I have noted that. Let me check with your care team and get back to you within 15 minutes. Is there anything else I can help with meanwhile?'
}
export async function requestCallback(_r: { phone: string; slot: string; topic: string }) { await lat(700, 1100); return { ok: true, ref: 'CB-' + Math.floor(Math.random() * 9000 + 1000) } }
