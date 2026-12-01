// Demo dataset. Everything is fictional. Dates are generated relative to "now"
// so the demo always looks live.

export type Mode = 'video' | 'in-person' | 'text'
export type ApptStatus = 'scheduled' | 'checked-in' | 'in-progress' | 'completed' | 'cancelled' | 'waiting'

export interface Provider {
  id: string
  name: string
  title: string
  specialty: string
  department: string
  location: string
  rating: number
  reviews: number
  years: number
  languages: string[]
  fee: number
  modes: Mode[]
  nextSlot: string
  bio: string
  education: string[]
  avatar: string
  online: boolean
}

export interface Patient {
  id: string
  mrn: string
  name: string
  age: number
  sex: 'F' | 'M'
  phone: string
  email: string
  city: string
  category: string
  provider: string
  conditions: string[]
  allergies: string[]
  lastVisit: string
  risk: 'low' | 'moderate' | 'high'
  nhid?: string
  membership?: string
  rpm: boolean
  status: 'active' | 'disabled'
  blood: string
  avatar: string
}

export interface Appointment {
  id: string
  patientId: string
  providerId: string
  start: string
  duration: number
  mode: Mode
  status: ApptStatus
  reason: string
  service: string
  fee: number
  paid: boolean
}

export interface Message { from: 'patient' | 'provider' | 'ai' | 'system'; text: string; at: string }
export interface TextConsult {
  id: string
  patientId: string
  providerId: string
  subject: string
  status: 'open' | 'awaiting-patient' | 'closed'
  priority: 'routine' | 'urgent'
  updated: string
  unread: number
  messages: Message[]
  aiDraft?: string
}

export interface Referral {
  id: string
  patientId: string
  from: string
  to: string
  facility: string
  specialty: string
  reason: string
  stage: 'requested' | 'scheduled' | 'in-care' | 'completed'
  urgency: 'routine' | 'priority' | 'urgent'
  created: string
  coordinator: string
  steps: { label: string; at?: string; done: boolean }[]
}

export interface Invoice {
  id: string
  patientId: string
  date: string
  items: { label: string; amount: number }[]
  discount: number
  tax: number
  status: 'paid' | 'due' | 'overdue' | 'refunded' | 'partial'
  method?: string
  gateway?: string
}

export interface Order {
  id: string
  kind: 'pharmacy' | 'lab'
  patientId: string
  partner: string
  items: string[]
  created: string
  status: 'placed' | 'confirmed' | 'dispatched' | 'sample-collected' | 'processing' | 'delivered' | 'report-ready'
  eta: string
  total: number
  homeCollection?: boolean
}

export interface AuditEvent {
  id: string
  at: string
  actor: string
  role: string
  action: string
  resource: string
  ai?: boolean
  model?: string
  outcome: 'accepted' | 'modified' | 'rejected' | 'viewed' | 'exported' | 'shared' | 'signed'
  ip: string
}

// ---------- helpers ----------
const now = new Date()
export function at(dayOffset: number, hhmm = '09:00'): string {
  const [h, m] = hhmm.split(':').map(Number)
  const d = new Date(now)
  d.setDate(d.getDate() + dayOffset)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}
export function minsAgo(n: number) {
  return new Date(now.getTime() - n * 60000).toISOString()
}
const av = (seed: string) => seed // avatar seed (rendered as initials gradient)

// ---------- organisation ----------
export const ORG = {
  name: 'Meridian Multispeciality Hospital',
  short: 'Meridian',
  platform: 'Second Option Health',
  domain: 'care.meridianhospital.health',
  brand: '#0e7c86',
  currency: 'Rs.',
  timezone: 'Asia/Kathmandu (UTC+05:45)',
  locations: [
    { id: 'loc1', name: 'Meridian Central Campus', address: 'Ring Road, Block A', beds: 420, depts: 18 },
    { id: 'loc2', name: 'Meridian Lakeside Clinic', address: 'Lakeside, Ward 6', beds: 60, depts: 7 },
    { id: 'loc3', name: 'Meridian Heart Institute', address: 'Medical Avenue 12', beds: 140, depts: 4 },
  ],
}

export const DEPARTMENTS = [
  'Cardiology', 'Endocrinology', 'Internal Medicine', 'Pediatrics', 'Dermatology',
  'Orthopedics', 'Obstetrics & Gynecology', 'Neurology', 'Pulmonology', 'Psychiatry',
]

// ---------- providers ----------
export const PROVIDERS: Provider[] = [
  { id: 'p1', name: 'Dr. Ananya Sharma', title: 'MD, DM (Cardiology)', specialty: 'Interventional Cardiologist', department: 'Cardiology', location: 'Meridian Heart Institute', rating: 4.9, reviews: 1284, years: 16, languages: ['English', 'Hindi', 'Nepali'], fee: 1500, modes: ['video', 'in-person', 'text'], nextSlot: at(0, '15:30'), bio: 'Leads the structural heart programme with over 4,000 catheter interventions. Special interest in heart failure and remote cardiac monitoring.', education: ['DM Cardiology — AIIMS New Delhi', 'MD Internal Medicine — IOM, TU', 'Fellowship, Cleveland Clinic'], avatar: av('AS'), online: true },
  { id: 'p2', name: 'Dr. Rohan Mehta', title: 'MD, DM (Endocrinology)', specialty: 'Diabetologist & Endocrinologist', department: 'Endocrinology', location: 'Meridian Central Campus', rating: 4.8, reviews: 942, years: 12, languages: ['English', 'Hindi'], fee: 1200, modes: ['video', 'in-person', 'text'], nextSlot: at(0, '16:00'), bio: 'Focused on type 2 diabetes reversal, thyroid disorders and continuous glucose monitoring programmes.', education: ['DM Endocrinology — PGIMER Chandigarh', 'MBBS — KMC Manipal'], avatar: av('RM'), online: true },
  { id: 'p3', name: 'Dr. Sita Karki', title: 'MD (Pediatrics)', specialty: 'Pediatrician & Neonatologist', department: 'Pediatrics', location: 'Meridian Central Campus', rating: 4.9, reviews: 2011, years: 14, languages: ['English', 'Nepali'], fee: 1000, modes: ['video', 'in-person'], nextSlot: at(1, '10:00'), bio: 'Child health, growth and vaccination. Runs the hospital\'s newborn follow-up clinic.', education: ['MD Pediatrics — BPKIHS', 'Fellowship Neonatology — Singapore General'], avatar: av('SK'), online: false },
  { id: 'p4', name: 'Dr. Vikram Rao', title: 'MD (Dermatology)', specialty: 'Dermatologist', department: 'Dermatology', location: 'Meridian Lakeside Clinic', rating: 4.7, reviews: 633, years: 9, languages: ['English', 'Hindi', 'Telugu'], fee: 1100, modes: ['video', 'in-person', 'text'], nextSlot: at(0, '17:15'), bio: 'Medical and aesthetic dermatology with tele-dermatology image triage.', education: ['MD Dermatology — CMC Vellore'], avatar: av('VR'), online: true },
  { id: 'p5', name: 'Dr. Priya Nair', title: 'MS, DNB (Ortho)', specialty: 'Orthopedic Surgeon', department: 'Orthopedics', location: 'Meridian Central Campus', rating: 4.8, reviews: 871, years: 15, languages: ['English', 'Malayalam'], fee: 1400, modes: ['in-person', 'video'], nextSlot: at(1, '11:30'), bio: 'Joint replacement and sports injury surgeon. Pioneer of the hospital\'s day-care arthroscopy unit.', education: ['MS Orthopedics — JIPMER', 'Fellowship Arthroplasty — Germany'], avatar: av('PN'), online: false },
  { id: 'p6', name: 'Dr. Arjun Thapa', title: 'MD (Internal Medicine)', specialty: 'Consultant Physician', department: 'Internal Medicine', location: 'Meridian Lakeside Clinic', rating: 4.8, reviews: 1530, years: 11, languages: ['English', 'Nepali', 'Hindi'], fee: 900, modes: ['video', 'in-person', 'text'], nextSlot: at(0, '14:45'), bio: 'Primary and preventive care, hypertension, chronic disease management and executive health checks.', education: ['MD Internal Medicine — IOM, TU'], avatar: av('AT'), online: true },
  { id: 'p7', name: 'Dr. Meera Iyer', title: 'MD, DNB (Neurology)', specialty: 'Neurologist', department: 'Neurology', location: 'Meridian Central Campus', rating: 4.9, reviews: 704, years: 18, languages: ['English', 'Tamil', 'Hindi'], fee: 1600, modes: ['video', 'in-person'], nextSlot: at(2, '09:30'), bio: 'Stroke, epilepsy and headache medicine. Directs the comprehensive stroke unit.', education: ['DM Neurology — NIMHANS'], avatar: av('MI'), online: false },
  { id: 'p8', name: 'Dr. Kabir Joshi', title: 'MS, DGO', specialty: 'Obstetrician & Gynecologist', department: 'Obstetrics & Gynecology', location: 'Meridian Central Campus', rating: 4.8, reviews: 1120, years: 13, languages: ['English', 'Hindi', 'Marathi'], fee: 1200, modes: ['video', 'in-person', 'text'], nextSlot: at(0, '18:00'), bio: 'High-risk pregnancy, fertility and minimally invasive gynecologic surgery.', education: ['MS OBG — Grant Medical College'], avatar: av('KJ'), online: true },
]

// ---------- patients ----------
export const PATIENTS: Patient[] = [
  { id: 'u1', mrn: 'MRN-204118', name: 'Rajesh Kumar Shrestha', age: 58, sex: 'M', phone: '+977 98010 22841', email: 'rajesh.s@example.com', city: 'Kathmandu', category: 'Chronic care', provider: 'p1', conditions: ['Heart failure (HFrEF)', 'Hypertension', 'Type 2 diabetes'], allergies: ['Penicillin'], lastVisit: at(-6, '11:00'), risk: 'high', nhid: '91-4421-7782-0193', membership: 'Heart Care Plus', rpm: true, status: 'active', blood: 'B+', avatar: 'RS' },
  { id: 'u2', mrn: 'MRN-204207', name: 'Aisha Banerjee', age: 34, sex: 'F', phone: '+91 98301 44120', email: 'aisha.b@example.com', city: 'Kolkata', category: 'Maternity', provider: 'p8', conditions: ['Pregnancy — 28 weeks', 'Gestational diabetes'], allergies: [], lastVisit: at(-3, '10:30'), risk: 'moderate', nhid: '14-2208-9931-5521', membership: 'Mother & Baby', rpm: true, status: 'active', blood: 'O+', avatar: 'AB' },
  { id: 'u3', mrn: 'MRN-203991', name: 'Suresh Adhikari', age: 67, sex: 'M', phone: '+977 98412 77310', email: 'suresh.a@example.com', city: 'Lalitpur', category: 'Chronic care', provider: 'p2', conditions: ['Type 2 diabetes', 'CKD stage 3a', 'Dyslipidemia'], allergies: ['Sulfa drugs'], lastVisit: at(-12, '09:15'), risk: 'high', nhid: '91-7710-2384-4402', membership: 'Diabetes Care', rpm: true, status: 'active', blood: 'A+', avatar: 'SA' },
  { id: 'u4', mrn: 'MRN-204330', name: 'Neha Gupta', age: 29, sex: 'F', phone: '+91 99100 32218', email: 'neha.g@example.com', city: 'New Delhi', category: 'General', provider: 'p4', conditions: ['Atopic dermatitis'], allergies: [], lastVisit: at(-20, '16:00'), risk: 'low', rpm: false, status: 'active', blood: 'AB+', avatar: 'NG' },
  { id: 'u5', mrn: 'MRN-204402', name: 'Bikash Gurung', age: 45, sex: 'M', phone: '+977 98560 11902', email: 'bikash.g@example.com', city: 'Pokhara', category: 'Corporate', provider: 'p6', conditions: ['Hypertension', 'Obstructive sleep apnea'], allergies: ['Aspirin'], lastVisit: at(-2, '14:00'), risk: 'moderate', nhid: '91-5521-0094-8812', membership: 'Executive Health', rpm: true, status: 'active', blood: 'O-', avatar: 'BG' },
  { id: 'u6', mrn: 'MRN-204455', name: 'Lakshmi Venkatesh', age: 72, sex: 'F', phone: '+91 94440 55761', email: 'lakshmi.v@example.com', city: 'Chennai', category: 'Senior care', provider: 'p7', conditions: ['Post-stroke rehabilitation', 'Atrial fibrillation'], allergies: [], lastVisit: at(-9, '10:00'), risk: 'high', rpm: true, status: 'active', blood: 'B-', avatar: 'LV' },
  { id: 'u7', mrn: 'MRN-204501', name: 'Aarav Pandey', age: 6, sex: 'M', phone: '+977 98030 66120', email: 'pandey.family@example.com', city: 'Bhaktapur', category: 'Pediatric', provider: 'p3', conditions: ['Childhood asthma'], allergies: ['Peanuts'], lastVisit: at(-15, '11:30'), risk: 'low', membership: 'Family Care', rpm: false, status: 'active', blood: 'A+', avatar: 'AP' },
  { id: 'u8', mrn: 'MRN-204560', name: 'Imran Qureshi', age: 51, sex: 'M', phone: '+91 98200 77845', email: 'imran.q@example.com', city: 'Mumbai', category: 'Corporate', provider: 'p5', conditions: ['Osteoarthritis — right knee'], allergies: [], lastVisit: at(-4, '12:00'), risk: 'low', rpm: false, status: 'active', blood: 'O+', avatar: 'IQ' },
  { id: 'u9', mrn: 'MRN-204612', name: 'Pooja Rai', age: 38, sex: 'F', phone: '+977 98111 90231', email: 'pooja.r@example.com', city: 'Dharan', category: 'General', provider: 'p6', conditions: ['Hypothyroidism', 'Iron-deficiency anemia'], allergies: [], lastVisit: at(-30, '15:00'), risk: 'low', rpm: false, status: 'active', blood: 'B+', avatar: 'PR' },
  { id: 'u10', mrn: 'MRN-204677', name: 'Thomas D\'Souza', age: 63, sex: 'M', phone: '+91 98450 12093', email: 'thomas.d@example.com', city: 'Bengaluru', category: 'Chronic care', provider: 'p1', conditions: ['Coronary artery disease', 'Post-CABG'], allergies: ['Iodine contrast'], lastVisit: at(-1, '17:30'), risk: 'moderate', nhid: '91-3302-1187-6620', membership: 'Heart Care Plus', rpm: true, status: 'active', blood: 'A-', avatar: 'TD' },
  { id: 'u11', mrn: 'MRN-204702', name: 'Kavya Reddy', age: 24, sex: 'F', phone: '+91 90000 44512', email: 'kavya.r@example.com', city: 'Hyderabad', category: 'General', provider: 'p4', conditions: ['Acne vulgaris'], allergies: [], lastVisit: at(-45, '13:00'), risk: 'low', rpm: false, status: 'active', blood: 'O+', avatar: 'KR' },
  { id: 'u12', mrn: 'MRN-204745', name: 'Hari Prasad Bhattarai', age: 70, sex: 'M', phone: '+977 98510 33018', email: 'hari.b@example.com', city: 'Chitwan', category: 'Senior care', provider: 'p6', conditions: ['COPD', 'Hypertension'], allergies: [], lastVisit: at(-7, '09:45'), risk: 'high', nhid: '91-8812-4409-2271', rpm: true, status: 'active', blood: 'AB-', avatar: 'HB' },
]

// ---------- appointments ----------
const apptSeed: [string, string, number, string, Mode, ApptStatus, string, string][] = [
  // patient, provider, day, time, mode, status, reason, service
  ['u10', 'p1', 0, '09:00', 'in-person', 'completed', 'Post-CABG review', 'Follow-up consultation'],
  ['u1', 'p1', 0, '10:30', 'video', 'waiting', 'Breathlessness, ankle swelling for 3 days', 'Video consultation'],
  ['u6', 'p1', 0, '11:15', 'video', 'scheduled', 'AF rate control review', 'Video consultation'],
  ['u5', 'p1', 0, '12:00', 'in-person', 'checked-in', 'Chest discomfort on exertion', 'New consultation'],
  ['u3', 'p1', 0, '14:00', 'video', 'scheduled', 'Pre-op cardiac clearance', 'Video consultation'],
  ['u12', 'p1', 0, '15:30', 'in-person', 'scheduled', 'Echo report discussion', 'Follow-up consultation'],
  ['u2', 'p8', 0, '10:00', 'in-person', 'completed', 'Antenatal visit — 28 weeks', 'Antenatal care'],
  ['u4', 'p4', 0, '11:00', 'video', 'completed', 'Eczema flare', 'Video consultation'],
  ['u8', 'p5', 0, '13:00', 'in-person', 'scheduled', 'Knee pain review with MRI', 'Follow-up consultation'],
  ['u9', 'p6', 0, '16:30', 'video', 'scheduled', 'Thyroid lab review', 'Video consultation'],
  ['u7', 'p3', 1, '10:00', 'in-person', 'scheduled', 'Asthma review & vaccination', 'Pediatric consultation'],
  ['u1', 'p2', 1, '11:00', 'video', 'scheduled', 'Diabetes medication titration', 'Video consultation'],
  ['u11', 'p4', 1, '15:00', 'video', 'scheduled', 'Acne follow-up', 'Video consultation'],
  ['u10', 'p1', 2, '09:30', 'video', 'scheduled', 'Lipid profile review', 'Video consultation'],
  ['u6', 'p7', 2, '10:00', 'in-person', 'scheduled', 'Neuro rehab progress', 'Follow-up consultation'],
  ['u5', 'p6', 3, '12:30', 'video', 'scheduled', 'Sleep study results', 'Video consultation'],
  ['u3', 'p2', 4, '09:00', 'in-person', 'scheduled', 'Quarterly diabetes review', 'Follow-up consultation'],
  ['u2', 'p8', 7, '10:00', 'in-person', 'scheduled', 'Antenatal visit — 29 weeks', 'Antenatal care'],
  ['u1', 'p1', -6, '11:00', 'in-person', 'completed', 'Heart failure review', 'Follow-up consultation'],
  ['u1', 'p6', -21, '09:30', 'video', 'completed', 'Blood pressure review', 'Video consultation'],
  ['u1', 'p2', -40, '10:00', 'in-person', 'completed', 'HbA1c review', 'Follow-up consultation'],
  ['u12', 'p6', -7, '09:45', 'in-person', 'completed', 'COPD exacerbation', 'New consultation'],
  ['u5', 'p6', -2, '14:00', 'video', 'completed', 'BP medication review', 'Video consultation'],
  ['u9', 'p6', 0, '09:30', 'in-person', 'cancelled', 'Fatigue', 'New consultation'],
]
export const APPOINTMENTS: Appointment[] = apptSeed.map(([patientId, providerId, d, t, mode, status, reason, service], i) => ({
  id: `a${i + 1}`,
  patientId, providerId, start: at(d, t), duration: mode === 'in-person' ? 30 : 20, mode, status, reason, service,
  fee: PROVIDERS.find((p) => p.id === providerId)!.fee,
  paid: status === 'completed' || i % 3 !== 0,
}))

// ---------- text consultations ----------
export const TEXT_CONSULTS: TextConsult[] = [
  {
    id: 't1', patientId: 'u3', providerId: 'p1', subject: 'Dizziness after new BP tablet', status: 'open', priority: 'urgent', updated: minsAgo(8), unread: 2,
    messages: [
      { from: 'system', text: 'Text consultation started · Rs. 600 paid via Khalti', at: minsAgo(95) },
      { from: 'patient', text: 'Namaste doctor. Since starting the amlodipine 10mg four days ago I feel dizzy when I stand up, especially in the morning.', at: minsAgo(94) },
      { from: 'provider', text: 'Thank you Suresh ji. Can you check your blood pressure sitting, and then again after standing for 2 minutes? Please share both readings.', at: minsAgo(70) },
      { from: 'patient', text: 'Sitting 118/72. Standing 98/64. Pulse 88.', at: minsAgo(12) },
      { from: 'patient', text: 'Also my ankles look a little swollen.', at: minsAgo(8) },
    ],
    aiDraft: 'Thank you for the readings, Suresh ji. The drop in your blood pressure on standing (118/72 → 98/64) and the ankle swelling are both known effects of amlodipine at the 10 mg dose. Please reduce to 5 mg once daily starting tomorrow morning, rise slowly from bed, and keep drinking fluids. Record your sitting and standing BP each morning for 5 days in the app — I will review them on Friday. If you faint, have chest pain or feel breathless, please go to the emergency department immediately.',
  },
  {
    id: 't2', patientId: 'u2', providerId: 'p1', subject: 'Glucose readings after dinner', status: 'awaiting-patient', priority: 'routine', updated: minsAgo(140), unread: 0,
    messages: [
      { from: 'patient', text: 'My post-dinner sugars have been 150–165 this week. Is that okay?', at: minsAgo(300) },
      { from: 'provider', text: 'Those are a little above target (<140). Could you share a photo of your dinner plate for the next two days and log your walk duration?', at: minsAgo(140) },
      { from: 'system', text: 'Response requested from patient · reminder scheduled in 24h', at: minsAgo(139) },
    ],
  },
  {
    id: 't3', patientId: 'u4', providerId: 'p1', subject: 'Rash spreading to neck', status: 'open', priority: 'routine', updated: minsAgo(35), unread: 1,
    messages: [
      { from: 'patient', text: 'The rash is now spreading to my neck. I have attached two photos.', at: minsAgo(35) },
      { from: 'system', text: '2 images attached · AI image triage: eczematous dermatitis (78% confidence) — for clinician review', at: minsAgo(34) },
    ],
    aiDraft: 'Thanks for the photos, Neha. This looks like a flare of your eczema rather than an infection. Please continue the moisturiser twice daily and apply the mometasone cream thinly to the neck once at night for 7 days only. Avoid fragranced products. If the area becomes painful, weeps yellow fluid or you develop a fever, let me know right away.',
  },
  {
    id: 't4', patientId: 'u10', providerId: 'p1', subject: 'Can I resume swimming?', status: 'closed', priority: 'routine', updated: at(-1, '18:10'), unread: 0,
    messages: [
      { from: 'patient', text: 'It has been 10 weeks since my bypass. Can I start swimming again?', at: at(-1, '17:40') },
      { from: 'provider', text: 'Yes Thomas — your sternum should be well healed. Start with 10 minutes of gentle strokes, avoid butterfly for 4 more weeks and keep your watch on so we see your heart rate.', at: at(-1, '18:10') },
    ],
  },
]

// ---------- RPM ----------
function series(days: number, base: number, spread: number, trend = 0, spikeAt?: number, spike = 0) {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(now)
    d.setDate(d.getDate() - (days - 1 - i))
    const noise = Math.sin(i * 1.7) * spread * 0.6 + Math.cos(i * 0.9) * spread * 0.4
    let v = base + noise + trend * i
    if (spikeAt !== undefined && i >= spikeAt) v += spike * ((i - spikeAt + 1) / (days - spikeAt))
    return { date: d.toISOString().slice(0, 10), value: Math.round(v * 10) / 10 }
  })
}
export const RPM = {
  u1: {
    plan: 'Heart Failure Monitoring', enrolled: at(-120), devices: ['Omron BP7000', 'Withings Body+ Scale', 'Apple Watch'],
    trackers: {
      weight: { label: 'Body weight', unit: 'kg', data: series(30, 78.2, 0.4, 0, 24, 2.4), min: 76, max: 80 },
      systolic: { label: 'Systolic BP', unit: 'mmHg', data: series(30, 132, 6, 0.15), min: 100, max: 140 },
      heartRate: { label: 'Resting heart rate', unit: 'bpm', data: series(30, 74, 4, 0, 24, 10), min: 55, max: 90 },
      spo2: { label: 'SpO₂', unit: '%', data: series(30, 96, 1, 0, 25, -3), min: 93, max: 100 },
      glucose: { label: 'Fasting glucose', unit: 'mg/dL', data: series(30, 128, 10), min: 70, max: 140 },
      steps: { label: 'Daily steps', unit: 'steps', data: series(30, 5200, 1200, 0, 23, -2600), min: 4000, max: 20000 },
    },
  },
}
export const RPM_ALERTS = [
  { id: 'r1', patientId: 'u1', metric: 'Weight', detail: '+2.1 kg in 5 days · predicted fluid retention', severity: 'critical' as const, at: minsAgo(22), ai: true, confidence: 0.91 },
  { id: 'r2', patientId: 'u12', metric: 'SpO₂', detail: '89% at rest, 3 consecutive readings', severity: 'critical' as const, at: minsAgo(48), ai: false },
  { id: 'r3', patientId: 'u3', metric: 'Glucose', detail: 'Fasting 212 mg/dL · trend rising 9 days', severity: 'warning' as const, at: minsAgo(130), ai: true, confidence: 0.84 },
  { id: 'r4', patientId: 'u6', metric: 'Heart rhythm', detail: 'Irregular rhythm notifications ×4 overnight', severity: 'warning' as const, at: minsAgo(210), ai: false },
  { id: 'r5', patientId: 'u5', metric: 'Blood pressure', detail: '152/96 avg over 7 days · above personal threshold', severity: 'warning' as const, at: minsAgo(400), ai: true, confidence: 0.77 },
  { id: 'r6', patientId: 'u2', metric: 'Glucose', detail: 'Post-meal readings missed 2 days', severity: 'info' as const, at: minsAgo(600), ai: false },
  { id: 'r7', patientId: 'u10', metric: 'Steps', detail: 'Activity goal met 6/7 days 🎉', severity: 'info' as const, at: minsAgo(900), ai: false },
]
export const TRACKER_LIBRARY = [
  'Blood pressure', 'Heart rate', 'SpO₂', 'Body weight', 'BMI', 'Body temperature', 'Fasting glucose', 'Post-meal glucose', 'HbA1c',
  'Continuous glucose (CGM)', 'Respiratory rate', 'Peak flow', 'Steps', 'Sleep duration', 'Sleep stages', 'ECG', 'HRV', 'Cholesterol',
  'Waist circumference', 'Water intake', 'Calorie intake', 'Mood', 'Pain score', 'Medication adherence', 'Fetal kicks', 'Menstrual cycle',
  'INR', 'Uric acid', 'Creatinine', 'eGFR', 'Hemoglobin', 'Fluid intake', 'Urine output', 'Inhaler use', 'Seizure diary', 'Headache diary',
]

// ---------- clinical records (for patient u1) ----------
export const NOTES = [
  { id: 'n1', patientId: 'u1', date: at(-6, '11:40'), provider: 'p1', type: 'SOAP note', title: 'Heart failure review', ai: true, signed: true,
    soap: {
      S: '58M with HFrEF (EF 35%) reports improved exercise tolerance — walks 2 km without stopping. No orthopnea or PND. Adherent to medications. Occasional dizziness on standing.',
      O: 'BP 128/78, HR 72 regular, SpO₂ 97% RA, weight 78.1 kg (stable). JVP not raised. Bibasal crackles absent. Trace pedal edema.',
      A: 'Chronic HFrEF, NYHA class II, clinically euvolemic. Hypertension controlled. T2DM — HbA1c 7.4%.',
      P: 'Continue sacubitril/valsartan 49/51 mg BD, bisoprolol 5 mg OD. Uptitrate dapagliflozin not needed. Repeat echo in 3 months. Continue RPM daily weight + BP.',
    } },
  { id: 'n2', patientId: 'u1', date: at(-21, '09:55'), provider: 'p6', type: 'Consultation note', title: 'Blood pressure review', ai: true, signed: true },
  { id: 'n3', patientId: 'u1', date: at(-40, '10:20'), provider: 'p2', type: 'SOAP note', title: 'Diabetes quarterly review', ai: false, signed: true },
]
export const PRESCRIPTIONS = [
  { id: 'rx1', patientId: 'u1', date: at(-6, '11:45'), provider: 'p1', status: 'active', items: [
    { drug: 'Sacubitril/Valsartan', strength: '49/51 mg', dose: '1 tablet', freq: 'Twice daily', duration: '90 days' },
    { drug: 'Bisoprolol', strength: '5 mg', dose: '1 tablet', freq: 'Once daily (morning)', duration: '90 days' },
    { drug: 'Dapagliflozin', strength: '10 mg', dose: '1 tablet', freq: 'Once daily', duration: '90 days' },
    { drug: 'Metformin XR', strength: '1000 mg', dose: '1 tablet', freq: 'With dinner', duration: '90 days' },
    { drug: 'Atorvastatin', strength: '40 mg', dose: '1 tablet', freq: 'At bedtime', duration: '90 days' },
  ] },
  { id: 'rx2', patientId: 'u1', date: at(-40, '10:25'), provider: 'p2', status: 'completed', items: [
    { drug: 'Metformin XR', strength: '500 mg', dose: '2 tablets', freq: 'With dinner', duration: '30 days' },
  ] },
]
export const LABS = [
  { id: 'l1', patientId: 'u1', date: at(-7), name: 'HbA1c', value: '7.4', unit: '%', ref: '< 7.0', flag: 'high' },
  { id: 'l2', patientId: 'u1', date: at(-7), name: 'NT-proBNP', value: '640', unit: 'pg/mL', ref: '< 125', flag: 'high' },
  { id: 'l3', patientId: 'u1', date: at(-7), name: 'Creatinine', value: '1.1', unit: 'mg/dL', ref: '0.7 – 1.3', flag: 'normal' },
  { id: 'l4', patientId: 'u1', date: at(-7), name: 'eGFR', value: '74', unit: 'mL/min', ref: '> 60', flag: 'normal' },
  { id: 'l5', patientId: 'u1', date: at(-7), name: 'Potassium', value: '4.8', unit: 'mmol/L', ref: '3.5 – 5.1', flag: 'normal' },
  { id: 'l6', patientId: 'u1', date: at(-7), name: 'LDL cholesterol', value: '88', unit: 'mg/dL', ref: '< 70', flag: 'high' },
  { id: 'l7', patientId: 'u1', date: at(-7), name: 'Hemoglobin', value: '13.6', unit: 'g/dL', ref: '13 – 17', flag: 'normal' },
  { id: 'l8', patientId: 'u1', date: at(-7), name: 'Sodium', value: '138', unit: 'mmol/L', ref: '135 – 145', flag: 'normal' },
]
export const DOCUMENTS = [
  { id: 'd1', name: 'Echocardiogram report.pdf', date: at(-45), size: '1.2 MB', source: 'Uploaded by patient', extracted: true },
  { id: 'd2', name: 'Discharge summary — Grande Hospital.pdf', date: at(-210), size: '840 KB', source: 'Received via NHID', extracted: true },
  { id: 'd3', name: 'Lipid profile.jpg', date: at(-60), size: '2.1 MB', source: 'Uploaded by patient', extracted: true },
  { id: 'd4', name: 'Coronary angiogram.dcm', date: at(-400), size: '48 MB', source: 'PACS import', extracted: false },
]

// ---------- coding ----------
export const ICD10 = [
  { code: 'I50.22', label: 'Chronic systolic (congestive) heart failure', confidence: 0.94, evidence: 'HFrEF (EF 35%) … NYHA class II' },
  { code: 'I11.0', label: 'Hypertensive heart disease with heart failure', confidence: 0.82, evidence: 'Hypertension controlled … chronic HFrEF' },
  { code: 'E11.65', label: 'Type 2 diabetes mellitus with hyperglycemia', confidence: 0.76, evidence: 'T2DM — HbA1c 7.4%' },
  { code: 'R60.0', label: 'Localized edema', confidence: 0.58, evidence: 'Trace pedal edema' },
]
export const CPT = [
  { code: '99214', label: 'Office/outpatient visit, established, moderate MDM', confidence: 0.89 },
  { code: '99457', label: 'Remote physiologic monitoring treatment, first 20 min', confidence: 0.81 },
  { code: '93306', label: 'Echocardiography, complete with Doppler (ordered)', confidence: 0.66 },
]
export const ICD_SEARCH = [
  ['I10', 'Essential (primary) hypertension'], ['I25.10', 'Atherosclerotic heart disease of native coronary artery'],
  ['I48.91', 'Unspecified atrial fibrillation'], ['E78.5', 'Hyperlipidemia, unspecified'], ['N18.31', 'Chronic kidney disease, stage 3a'],
  ['J44.1', 'COPD with (acute) exacerbation'], ['R06.02', 'Shortness of breath'], ['E03.9', 'Hypothyroidism, unspecified'],
  ['L20.9', 'Atopic dermatitis, unspecified'], ['M17.11', 'Unilateral primary osteoarthritis, right knee'], ['Z95.1', 'Presence of aortocoronary bypass graft'],
]

// ---------- referrals ----------
export const REFERRALS: Referral[] = [
  { id: 'rf1', patientId: 'u1', from: 'p1', to: 'Dr. Nikhil Batra', facility: 'Meridian Heart Institute', specialty: 'Electrophysiology', reason: 'ICD evaluation — EF persistently ≤35%', stage: 'scheduled', urgency: 'priority', created: at(-5), coordinator: 'Sunita (Concierge)',
    steps: [{ label: 'Referral created', at: at(-5), done: true }, { label: 'Records shared via NHID', at: at(-5), done: true }, { label: 'Appointment confirmed', at: at(-3), done: true }, { label: 'Patient seen', done: false }, { label: 'Outcome received', done: false }] },
  { id: 'rf2', patientId: 'u3', from: 'p2', to: 'Nephrology OPD', facility: 'Meridian Central Campus', specialty: 'Nephrology', reason: 'CKD 3a with rising creatinine', stage: 'requested', urgency: 'routine', created: at(-1), coordinator: 'Unassigned',
    steps: [{ label: 'Referral created', at: at(-1), done: true }, { label: 'Records shared', done: false }, { label: 'Appointment confirmed', done: false }, { label: 'Patient seen', done: false }, { label: 'Outcome received', done: false }] },
  { id: 'rf3', patientId: 'u12', from: 'p6', to: 'Pulmonary rehab', facility: 'Meridian Lakeside Clinic', specialty: 'Pulmonology', reason: 'COPD — post-exacerbation rehab programme', stage: 'in-care', urgency: 'priority', created: at(-14), coordinator: 'Ravi (Concierge)',
    steps: [{ label: 'Referral created', at: at(-14), done: true }, { label: 'Records shared', at: at(-14), done: true }, { label: 'Appointment confirmed', at: at(-12), done: true }, { label: 'Patient seen', at: at(-9), done: true }, { label: 'Outcome received', done: false }] },
  { id: 'rf4', patientId: 'u8', from: 'p5', to: 'City Imaging Centre', facility: 'Partner diagnostic', specialty: 'Radiology', reason: 'MRI right knee', stage: 'completed', urgency: 'routine', created: at(-20), coordinator: 'Sunita (Concierge)',
    steps: [{ label: 'Referral created', at: at(-20), done: true }, { label: 'Records shared', at: at(-20), done: true }, { label: 'Appointment confirmed', at: at(-19), done: true }, { label: 'Patient seen', at: at(-16), done: true }, { label: 'Outcome received', at: at(-15), done: true }] },
  { id: 'rf5', patientId: 'u6', from: 'p7', to: 'Dr. Sameer Kulkarni', facility: 'Apex Neuro Rehab', specialty: 'Physiotherapy', reason: 'Gait training post-stroke', stage: 'in-care', urgency: 'routine', created: at(-30), coordinator: 'Ravi (Concierge)',
    steps: [{ label: 'Referral created', at: at(-30), done: true }, { label: 'Records shared', at: at(-30), done: true }, { label: 'Appointment confirmed', at: at(-28), done: true }, { label: 'Patient seen', at: at(-25), done: true }, { label: 'Outcome received', done: false }] },
  { id: 'rf6', patientId: 'u2', from: 'p8', to: 'Fetal Medicine Unit', facility: 'Meridian Central Campus', specialty: 'Fetal medicine', reason: 'Growth scan — GDM', stage: 'requested', urgency: 'urgent', created: minsAgo(180), coordinator: 'Unassigned',
    steps: [{ label: 'Referral created', at: minsAgo(180), done: true }, { label: 'Records shared', done: false }, { label: 'Appointment confirmed', done: false }, { label: 'Patient seen', done: false }, { label: 'Outcome received', done: false }] },
  { id: 'rf7', patientId: 'u5', from: 'p6', to: 'Sleep Lab', facility: 'Meridian Central Campus', specialty: 'Sleep medicine', reason: 'CPAP titration study', stage: 'scheduled', urgency: 'routine', created: at(-6), coordinator: 'Sunita (Concierge)',
    steps: [{ label: 'Referral created', at: at(-6), done: true }, { label: 'Records shared', at: at(-6), done: true }, { label: 'Appointment confirmed', at: at(-4), done: true }, { label: 'Patient seen', done: false }, { label: 'Outcome received', done: false }] },
]

// ---------- billing ----------
export const INVOICES: Invoice[] = [
  { id: 'INV-24-10931', patientId: 'u1', date: at(-6), items: [{ label: 'Follow-up consultation — Dr. Ananya Sharma', amount: 1500 }, { label: 'ECG (12-lead)', amount: 600 }], discount: 315, tax: 0, status: 'paid', method: 'Card •• 4021', gateway: 'Stripe' },
  { id: 'INV-24-10988', patientId: 'u1', date: at(-7), items: [{ label: 'Lab panel — cardiac & metabolic', amount: 4200 }], discount: 630, tax: 0, status: 'paid', method: 'eSewa', gateway: 'eSewa' },
  { id: 'INV-24-11102', patientId: 'u1', date: at(0), items: [{ label: 'Video consultation — Dr. Ananya Sharma', amount: 1500 }, { label: 'RPM — monthly subscription', amount: 2500 }], discount: 600, tax: 0, status: 'due' },
  { id: 'INV-24-11040', patientId: 'u3', date: at(-12), items: [{ label: 'Follow-up consultation', amount: 1200 }, { label: 'HbA1c', amount: 900 }], discount: 0, tax: 0, status: 'overdue' },
  { id: 'INV-24-11077', patientId: 'u5', date: at(-2), items: [{ label: 'Executive health check', amount: 18500 }], discount: 2775, tax: 0, status: 'paid', method: 'UPI', gateway: 'Razorpay' },
  { id: 'INV-24-11081', patientId: 'u8', date: at(-4), items: [{ label: 'Orthopedic consultation', amount: 1400 }, { label: 'MRI knee (partner)', amount: 9500 }], discount: 0, tax: 0, status: 'partial', method: 'Cash', gateway: 'Offline' },
  { id: 'INV-24-11090', patientId: 'u2', date: at(-3), items: [{ label: 'Antenatal visit', amount: 1200 }, { label: 'Growth scan', amount: 3500 }], discount: 940, tax: 0, status: 'paid', method: 'Membership credit', gateway: 'Internal' },
  { id: 'INV-24-10870', patientId: 'u4', date: at(-20), items: [{ label: 'Video consultation', amount: 1100 }], discount: 0, tax: 0, status: 'refunded', method: 'Card •• 9932', gateway: 'Stripe' },
  { id: 'INV-24-11110', patientId: 'u12', date: at(-7), items: [{ label: 'New consultation', amount: 900 }, { label: 'Chest X-ray', amount: 800 }, { label: 'Nebulisation', amount: 350 }], discount: 0, tax: 0, status: 'due' },
]

export const REVENUE_TREND = Array.from({ length: 12 }, (_, i) => {
  const d = new Date(now)
  d.setMonth(d.getMonth() - (11 - i))
  const m = d.toLocaleString('en', { month: 'short' })
  return {
    month: m,
    video: Math.round(820 + i * 95 + Math.sin(i) * 60),
    inPerson: Math.round(2100 + i * 60 + Math.cos(i) * 120),
    text: Math.round(140 + i * 38),
    rpm: Math.round(260 + i * 74),
  }
})

// ---------- orders ----------
export const ORDERS: Order[] = [
  { id: 'PH-88214', kind: 'pharmacy', patientId: 'u1', partner: 'Sagarmatha Pharmacy', items: ['Sacubitril/Valsartan 49/51 mg ×60', 'Bisoprolol 5 mg ×30', 'Dapagliflozin 10 mg ×30', 'Metformin XR 1000 mg ×30', 'Atorvastatin 40 mg ×30'], created: minsAgo(250), status: 'dispatched', eta: at(0, '18:30'), total: 6840 },
  { id: 'LB-44102', kind: 'lab', patientId: 'u1', partner: 'Precision Labs', items: ['NT-proBNP', 'Renal function panel', 'Electrolytes'], created: at(-1, '17:20'), status: 'processing', eta: at(0, '15:00'), total: 3900, homeCollection: true },
  { id: 'PH-88190', kind: 'pharmacy', patientId: 'u3', partner: 'Apollo Pharmacy', items: ['Insulin glargine 100 IU ×1', 'Metformin 1000 mg ×60'], created: at(-1, '16:00'), status: 'delivered', eta: at(0, '10:00'), total: 2780 },
  { id: 'LB-44090', kind: 'lab', patientId: 'u2', partner: 'Meridian Diagnostics', items: ['OGTT', 'CBC'], created: at(-1, '09:00'), status: 'processing', eta: at(0, '17:00'), total: 1450, homeCollection: true },
  { id: 'LB-44071', kind: 'lab', patientId: 'u12', partner: 'Precision Labs', items: ['ABG', 'Sputum culture'], created: at(-2, '11:20'), status: 'report-ready', eta: at(-1, '17:00'), total: 2600, homeCollection: false },
  { id: 'PH-88177', kind: 'pharmacy', patientId: 'u6', partner: 'MedPlus Pharmacy', items: ['Apixaban 5 mg ×60', 'Atorvastatin 40 mg ×30'], created: minsAgo(45), status: 'placed', eta: at(1, '12:00'), total: 5120 },
]
export const PARTNERS = [
  { name: 'MedPlus Pharmacy', type: 'Pharmacy', coverage: '42 outlets · same-day', sla: '98.2%', orders: 1284, status: 'live' },
  { name: 'Apollo Pharmacy', type: 'Pharmacy', coverage: 'Pan-region · 24h', sla: '96.7%', orders: 802, status: 'live' },
  { name: 'Meridian Diagnostics', type: 'Lab', coverage: 'In-house · home collection', sla: '99.1%', orders: 2210, status: 'live' },
  { name: 'Precision Labs', type: 'Lab', coverage: 'NABL accredited', sla: '95.4%', orders: 431, status: 'live' },
  { name: 'City Imaging Centre', type: 'Imaging', coverage: 'MRI · CT · PET', sla: '97.0%', orders: 188, status: 'onboarding' },
]

// ---------- memberships ----------
export const PLANS = [
  { id: 'm1', name: 'Family Care', price: 2499, period: 'month', members: 1840, color: '#0e7c86', perks: ['Unlimited text consults', '4 video consults / month', '10% off pharmacy', 'Annual health check for 4', '24×7 concierge'], family: true },
  { id: 'm2', name: 'Heart Care Plus', price: 3999, period: 'month', members: 612, color: '#e5484d', perks: ['Daily RPM with cardiac nurse', 'Monthly cardiologist video', 'Quarterly echo at 30% off', 'Priority referral', 'Free home sample collection'], family: false },
  { id: 'm3', name: 'Diabetes Care', price: 2999, period: 'month', members: 954, color: '#f5a524', perks: ['CGM sensor every 14 days', 'Dietitian chat', 'HbA1c every quarter', '15% off insulin & strips'], family: false },
  { id: 'm4', name: 'Executive Health', price: 49999, period: 'year', members: 320, color: '#6d5dfc', perks: ['Annual 60-test executive screen', 'Dedicated care manager', 'Same-day specialist access', 'Global second opinion'], family: false },
  { id: 'm5', name: 'Mother & Baby', price: 34999, period: 'programme', members: 286, color: '#d6409f', perks: ['All antenatal visits & scans', 'Lactation consultant', 'Newborn vaccinations year 1', 'Postpartum RPM'], family: true },
]

// ---------- team ----------
export const TEAM = [
  { name: 'Dr. Ananya Sharma', role: 'Provider', dept: 'Cardiology', email: 'ananya.sharma@meridian.health', twofa: true, status: 'active', last: minsAgo(2) },
  { name: 'Sunita Maharjan', role: 'Concierge', dept: 'Care coordination', email: 'sunita.m@meridian.health', twofa: true, status: 'active', last: minsAgo(6) },
  { name: 'Ravi Kumar', role: 'Concierge', dept: 'Care coordination', email: 'ravi.k@meridian.health', twofa: true, status: 'active', last: minsAgo(15) },
  { name: 'Anil Basnet', role: 'Practice admin', dept: 'Administration', email: 'anil.b@meridian.health', twofa: true, status: 'active', last: minsAgo(40) },
  { name: 'Grace Thomas', role: 'Nurse', dept: 'Cardiology', email: 'grace.t@meridian.health', twofa: true, status: 'active', last: minsAgo(12) },
  { name: 'Manoj Pillai', role: 'Billing', dept: 'Finance', email: 'manoj.p@meridian.health', twofa: false, status: 'active', last: minsAgo(180) },
  { name: 'Deepa Shrestha', role: 'Front desk', dept: 'Reception', email: 'deepa.s@meridian.health', twofa: true, status: 'invited', last: '' },
  { name: 'Dr. Rohan Mehta', role: 'Provider', dept: 'Endocrinology', email: 'rohan.mehta@meridian.health', twofa: true, status: 'active', last: minsAgo(25) },
]

// ---------- audit ----------
export const AUDIT: AuditEvent[] = [
  { id: 'ev1', at: minsAgo(3), actor: 'Dr. Ananya Sharma', role: 'Provider', action: 'Accepted AI SOAP note (2 edits)', resource: 'Encounter · Rajesh K. Shrestha', ai: true, model: 'Scribe v3.2', outcome: 'modified', ip: '10.12.4.22' },
  { id: 'ev2', at: minsAgo(5), actor: 'Dr. Ananya Sharma', role: 'Provider', action: 'Accepted ICD-10 I50.22', resource: 'Encounter · Rajesh K. Shrestha', ai: true, model: 'Coder v2.1', outcome: 'accepted', ip: '10.12.4.22' },
  { id: 'ev3', at: minsAgo(9), actor: 'Dr. Ananya Sharma', role: 'Provider', action: 'Rejected ICD-10 R60.0', resource: 'Encounter · Rajesh K. Shrestha', ai: true, model: 'Coder v2.1', outcome: 'rejected', ip: '10.12.4.22' },
  { id: 'ev4', at: minsAgo(14), actor: 'Sunita Maharjan', role: 'Concierge', action: 'Shared records via National Health ID', resource: 'Referral rf1 · 4 documents', outcome: 'shared', ip: '10.12.6.40' },
  { id: 'ev5', at: minsAgo(22), actor: 'System', role: 'AI', action: 'Raised predictive RPM alert', resource: 'RPM · Rajesh K. Shrestha', ai: true, model: 'Sentinel v1.4', outcome: 'viewed', ip: '—' },
  { id: 'ev6', at: minsAgo(31), actor: 'Dr. Vikram Rao', role: 'Provider', action: 'Edited AI draft reply before sending', resource: 'Text consult t3', ai: true, model: 'Reply v2.0', outcome: 'modified', ip: '10.12.9.11' },
  { id: 'ev7', at: minsAgo(55), actor: 'Manoj Pillai', role: 'Billing', action: 'Exported billing report (CSV)', resource: 'Reports · October', outcome: 'exported', ip: '10.12.2.8' },
  { id: 'ev8', at: minsAgo(70), actor: 'Grace Thomas', role: 'Nurse', action: 'Viewed patient chart', resource: 'Patient · Suresh Adhikari', outcome: 'viewed', ip: '10.12.4.30' },
  { id: 'ev9', at: minsAgo(92), actor: 'Dr. Rohan Mehta', role: 'Provider', action: 'Signed e-prescription', resource: 'Rx · Suresh Adhikari', outcome: 'signed', ip: '10.12.5.17' },
  { id: 'ev10', at: minsAgo(130), actor: 'System', role: 'AI', action: 'Extracted 14 values from uploaded report', resource: 'Document · Lipid profile.jpg', ai: true, model: 'Extract v1.8', outcome: 'accepted', ip: '—' },
  { id: 'ev11', at: minsAgo(160), actor: 'Anil Basnet', role: 'Practice admin', action: 'Changed 2FA policy to required', resource: 'Organisation settings', outcome: 'modified', ip: '10.12.1.3' },
]

export const NOTIFICATIONS = [
  { id: 'nt1', title: 'Rajesh is in the waiting room', body: 'Video consult · 10:30 · joined 2 min ago', at: minsAgo(2), kind: 'video', unread: true },
  { id: 'nt2', title: 'Critical RPM alert', body: 'Weight +2.1 kg in 5 days — Rajesh K. Shrestha', at: minsAgo(22), kind: 'alert', unread: true },
  { id: 'nt3', title: 'New text consultation', body: 'Suresh Adhikari — Dizziness after new BP tablet', at: minsAgo(8), kind: 'message', unread: true },
  { id: 'nt4', title: 'Referral confirmed', body: 'Electrophysiology appointment booked for Rajesh', at: at(-3), kind: 'referral', unread: false },
  { id: 'nt5', title: 'Lab results ready', body: 'ABG & sputum culture — Hari P. Bhattarai', at: at(-1), kind: 'lab', unread: false },
]

export const TRANSCRIPT = [
  { who: 'Dr. Sharma', t: '00:04', text: 'Good morning Rajesh ji, I can see your weight alert came through. How have you been feeling the last few days?' },
  { who: 'Rajesh', t: '00:12', text: 'Not so good doctor. Since Sunday I get breathless climbing the stairs, and my ankles are swollen by evening.' },
  { who: 'Dr. Sharma', t: '00:24', text: 'Are you able to lie flat at night, or do you need extra pillows?' },
  { who: 'Rajesh', t: '00:31', text: 'I am using two pillows now. Before it was one.' },
  { who: 'Dr. Sharma', t: '00:38', text: 'Any chest pain, palpitations, or dizziness?' },
  { who: 'Rajesh', t: '00:44', text: 'No chest pain. Little bit of dizziness in the morning.' },
  { who: 'Dr. Sharma', t: '00:52', text: 'Have you been taking all your tablets, including the water tablet and the sacubitril?' },
  { who: 'Rajesh', t: '01:01', text: 'Yes, all of them. But we had a wedding on Saturday and I ate quite a lot of salty food.' },
  { who: 'Dr. Sharma', t: '01:10', text: 'That makes sense. Can you press on your shin for me and show the camera… yes, I can see pitting there.' },
  { who: 'Dr. Sharma', t: '01:24', text: 'I am going to increase your furosemide to 40 mg twice a day for five days, and order a kidney function and potassium test at home tomorrow.' },
  { who: 'Rajesh', t: '01:36', text: 'Okay doctor. Should I keep measuring my weight every morning?' },
  { who: 'Dr. Sharma', t: '01:41', text: 'Yes, every morning after the toilet, before breakfast. If it goes up another kilo or you feel breathless at rest, call us immediately.' },
]

export const SOAP_DRAFT = {
  S: 'Patient reports 4 days of exertional dyspnea and bilateral ankle swelling, worse in evenings. New two-pillow orthopnea (previously one). Mild morning dizziness. Denies chest pain or palpitations. Reports full medication adherence. Dietary sodium excess at a family event on Saturday.',
  O: 'RPM: weight 80.3 kg (+2.1 kg / 5 days), resting HR 84 bpm (↑ from 74), SpO₂ 94%. Video exam: bilateral pitting pedal edema to mid-shin. Speaking full sentences, no visible respiratory distress.',
  A: 'Acute on chronic HFrEF decompensation (NYHA II → III), likely precipitated by dietary sodium load. No features of ACS.',
  P: '1. Increase furosemide to 40 mg BD × 5 days, then review.\n2. Home lab collection tomorrow: RFT, electrolytes, NT-proBNP.\n3. Sodium restriction < 2 g/day; fluid 1.5 L/day — counselling material shared.\n4. Continue daily RPM weight; alert threshold lowered to +1 kg / 2 days.\n5. Video follow-up in 72 h. Safety-net advice given: ED if dyspnea at rest or chest pain.',
}

// ---------- per-patient monitoring profiles ----------
// [weight kg, systolic, resting HR, SpO2, fasting glucose, steps]
const VITAL_PROFILE: Record<string, [number, number, number, number, number, number]> = {
  u2: [68, 112, 88, 98, 104, 6100], u3: [74, 138, 76, 96, 168, 4200], u4: [57, 112, 70, 99, 88, 8200],
  u5: [92, 148, 78, 95, 102, 5600], u6: [61, 126, 82, 96, 98, 2400], u7: [21, 98, 96, 98, 86, 11200],
  u8: [84, 128, 72, 98, 96, 6300], u9: [63, 116, 74, 99, 92, 7400], u10: [76, 122, 64, 97, 108, 9100],
  u11: [55, 108, 70, 99, 86, 9800], u12: [62, 136, 86, 91, 101, 2900],
}
export function rpmFor(pid: string): typeof RPM.u1 {
  if (pid === 'u1' || !VITAL_PROFILE[pid]) return RPM.u1
  const [w, sys, hr, spo2, glu, steps] = VITAL_PROFILE[pid]
  const p = PATIENTS.find((x) => x.id === pid)
  const plan = p?.conditions.some((c) => /COPD/.test(c)) ? 'COPD Monitoring'
    : p?.conditions.some((c) => /diabetes/i.test(c)) ? 'Diabetes Monitoring'
    : p?.conditions.some((c) => /Pregnancy/.test(c)) ? 'Maternity Monitoring'
    : p?.conditions.some((c) => /Hypertension|Atrial|Coronary|CABG|stroke/i.test(c)) ? 'Cardiovascular Monitoring' : 'General Wellness'
  const t = RPM.u1.trackers
  return {
    plan, enrolled: at(-90), devices: pid === 'u7' ? ['Peak flow meter', 'Smart inhaler'] : ['Omron BP7000', 'Pulse oximeter', 'Google Health Connect'],
    trackers: {
      weight: { ...t.weight, data: series(30, w, Math.max(0.15, w * 0.004)), min: Math.round(w * 0.95), max: Math.round(w * 1.05) },
      systolic: { ...t.systolic, data: series(30, sys, 5), min: 95, max: pid === 'u7' ? 115 : 140 },
      heartRate: { ...t.heartRate, data: series(30, hr, 4), min: pid === 'u7' ? 70 : 55, max: pid === 'u7' ? 120 : 95 },
      spo2: { ...t.spo2, data: series(30, spo2, 0.8), min: pid === 'u12' ? 88 : 94, max: 100 },
      glucose: { ...t.glucose, data: series(30, glu, 8), min: 70, max: glu > 140 ? 180 : 130 },
      steps: { ...t.steps, data: series(30, steps, steps * 0.18), min: Math.round(steps * 0.6), max: 20000 },
    },
  }
}
