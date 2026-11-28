// Second Option Health — shared contact centre (network level).
// One centre answers every hospital's DID on that hospital's behalf. Everything here is
// fictional and keyed by the hospital ids in network.ts.

import { NETWORK, hospitalById, type NetworkHospital } from './network'
import { PATIENTS, PROVIDERS, at, type Mode } from '../data'
import { sleep } from '../utils'

const lat = (a = 300, b = 800) => sleep(a + Math.random() * (b - a))
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`
const minsAgo = (n: number) => new Date(Date.now() - n * 60000).toISOString()
const minsAhead = (n: number) => new Date(Date.now() + n * 60000).toISOString()

// ---------------------------------------------------------------- helpers
export const LIVE = NETWORK.filter((h) => h.status === 'live' || h.status === 'pilot')
export const canTakeCalls = (h: NetworkHospital) => h.status === 'live' || h.status === 'pilot'

/** "+977 98010 22841" → "+977 98••••2841". Only an active call reveals the full number. */
export function maskPhone(p: string) {
  const digits = p.replace(/\D/g, '')
  const m = p.match(/^\+\d{1,3}/)
  const cc = m ? m[0] : ''
  const local = digits.slice(cc.length - 1)
  return `${cc} ${local.slice(0, 2)}••••${local.slice(-4)}`
}
/** Patient names show only for the hospital being handled; otherwise initials. */
export function maskName(name: string) {
  return name.split(' ').map((w, i) => (i === 0 ? w[0] + '.' : w[0] + '•••')).join(' ')
}
export const AMBULANCE: Record<NetworkHospital['country'], { number: string; label: string }> = {
  Nepal: { number: '102', label: 'Nepal ambulance 102' },
  India: { number: '108', label: 'India emergency ambulance 108' },
  Bangladesh: { number: '999', label: 'Bangladesh national emergency 999' },
  UAE: { number: '998', label: 'UAE ambulance 998' },
}
const CUR: Record<NetworkHospital['currency'], string> = { NPR: 'Rs.', INR: '₹', BDT: '৳', AED: 'AED' }
export const fee = (h: NetworkHospital | undefined, n: number) => `${CUR[h?.currency ?? 'NPR']} ${Math.round(n).toLocaleString('en-IN')}`
export function hospitalNow(h: NetworkHospital) {
  return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: h.timezone })
}

// ---------------------------------------------------------------- skills
export const LANG_SKILLS = ['Nepali', 'Hindi', 'English', 'Bengali', 'Arabic'] as const
export const TOPIC_SKILLS = ['Cardiology booking', 'Billing', 'Paediatrics', 'Reports', 'Complaints'] as const
export type Skill = (typeof LANG_SKILLS)[number] | (typeof TOPIC_SKILLS)[number] | 'General enquiries'

// ---------------------------------------------------------------- hospital profiles
export type CcDoctor = { id: string; hospitalId: string; name: string; specialty: string; department: string; languages: string[]; fee: number; modes: Mode[]; days: string; hours: string }
export type KbArticle = { id: string; hospitalId: string; title: string; body: string; tags: string[]; updated: string; approvedBy: string }
export type Playbook = {
  hospitalId: string; greeting: string; closing: string; version: string; approvedBy: string; approvedAt: string; status: 'approved' | 'pending-approval'
  permissions: { key: string; label: string; allowed: boolean; note?: string }[]
  escalation: { role: string; name: string; phone: string; when: string }[]
}
export type HospitalProfile = {
  hospitalId: string; address: string; landmark: string; opd: string; opdOpen: number; opdClose: number; emergency: string; emergencyExt: string
  departments: string[]; insurance: string[]; regFee: number; followUpFee: number; visiting: string; parking: string
  extensions: { label: string; ext: string }[]; doctors: CcDoctor[]
}

type P = Omit<HospitalProfile, 'hospitalId' | 'doctors' | 'extensions'> & { docs: [string, string, string, string[], number, string, string][] }
const PROFILE_SEED: Record<string, P> = {
  'h-meridian': { address: 'Ring Road, Block A, Kathmandu 44600', landmark: 'Opposite Gongabu bus park', opd: 'Sun–Fri 8:00–17:00 · Sat 9:00–13:00', opdOpen: 8, opdClose: 17, emergency: '+977 1 5970 199', emergencyExt: '199', departments: ['Cardiology', 'Endocrinology', 'Internal Medicine', 'Pediatrics', 'Dermatology', 'Orthopedics', 'Obstetrics & Gynecology', 'Neurology'], insurance: ['Health Insurance Board (SSF)', 'Shikhar Insurance', 'NLG Insurance', 'Corporate: Nabil Bank, Ncell'], regFee: 300, followUpFee: 800, visiting: '10:00–12:00 and 16:00–19:00 daily; ICU 12:00–12:30 and 18:00–18:30, one visitor', parking: 'Basement parking B1–B2, first 30 minutes free', docs: [] },
  'h-himal': { address: 'New Road, Ward 8, Pokhara 33700', landmark: 'Behind Mahendrapool Chowk', opd: 'Sun–Fri 8:30–16:30', opdOpen: 8, opdClose: 16, emergency: '+977 61 590 299', emergencyExt: '299', departments: ['Internal Medicine', 'Cardiology', 'Orthopedics', 'Obstetrics & Gynecology', 'Pediatrics', 'ENT'], insurance: ['Health Insurance Board (SSF)', 'Sagarmatha Lumbini Insurance', 'Himalayan Everest Insurance'], regFee: 200, followUpFee: 500, visiting: '11:00–13:00 and 17:00–19:00; children under 12 not allowed in wards', parking: 'Open parking at Gate 2, free for patients', docs: [['Dr. Suman Paudel', 'Consultant Physician', 'Internal Medicine', ['Nepali', 'English'], 700, 'Sun–Fri', '9:00–13:00'], ['Dr. Rita Gurung', 'Cardiologist', 'Cardiology', ['Nepali', 'English', 'Hindi'], 1200, 'Sun, Tue, Thu', '10:00–14:00'], ['Dr. Bishal KC', 'Orthopaedic Surgeon', 'Orthopedics', ['Nepali', 'English'], 1000, 'Mon, Wed, Fri', '9:00–13:00'], ['Dr. Anita Subedi', 'Obstetrician', 'Obstetrics & Gynecology', ['Nepali', 'English'], 900, 'Sun–Thu', '13:00–16:00']] },
  'h-narayani': { address: 'Adarsha Nagar, Birgunj 44300', landmark: 'Near Ghantaghar', opd: 'Sun–Fri 8:00–15:00', opdOpen: 8, opdClose: 15, emergency: '+977 51 590 399', emergencyExt: '399', departments: ['Medicine', 'Surgery', 'Cardiology', 'Nephrology', 'Pediatrics', 'Obstetrics & Gynecology', 'Psychiatry'], insurance: ['Health Insurance Board (SSF)', 'Prabhu Insurance', 'Government staff scheme'], regFee: 100, followUpFee: 300, visiting: '12:00–14:00 and 17:00–19:00', parking: 'Paid parking, Rs. 20 per entry', docs: [['Dr. Rakesh Yadav', 'Cardiologist', 'Cardiology', ['Hindi', 'Nepali', 'English'], 800, 'Sun–Thu', '9:00–13:00'], ['Dr. Shabnam Ansari', 'Nephrologist', 'Nephrology', ['Hindi', 'Nepali', 'English'], 800, 'Mon, Wed', '10:00–14:00'], ['Dr. Pramod Chaudhary', 'Paediatrician', 'Pediatrics', ['Nepali', 'Hindi', 'English'], 500, 'Sun–Fri', '9:00–12:00'], ['Dr. Kiran Jha', 'General Surgeon', 'Surgery', ['Hindi', 'Nepali', 'English'], 600, 'Tue, Thu', '11:00–15:00']] },
  'h-sunrise': { address: 'Jhamsikhel Road, Lalitpur 44700', landmark: 'Next to St. Xavier’s School gate', opd: 'Daily 8:00–18:00', opdOpen: 8, opdClose: 18, emergency: '+977 1 5970 499', emergencyExt: '499', departments: ['General Paediatrics', 'Neonatology', 'Paediatric Surgery', 'Vaccination clinic', 'Child development'], insurance: ['Health Insurance Board (SSF)', 'Shikhar Insurance', 'Siddhartha Insurance'], regFee: 250, followUpFee: 600, visiting: 'One parent 24×7; other visitors 16:00–18:00', parking: 'Drop-off bay at main gate, parking at Jhamsikhel lot', docs: [['Dr. Sushma Shrestha', 'Paediatrician', 'General Paediatrics', ['Nepali', 'English'], 900, 'Daily', '9:00–13:00'], ['Dr. Anup Maharjan', 'Neonatologist', 'Neonatology', ['Nepali', 'English'], 1100, 'Sun–Thu', '10:00–14:00'], ['Dr. Prerana Joshi', 'Developmental Paediatrician', 'Child development', ['Nepali', 'English', 'Hindi'], 1300, 'Mon, Wed, Fri', '14:00–17:00']] },
  'h-koshi': { address: 'Main Road, Biratnagar 56613', landmark: 'Near Traffic Chowk', opd: 'Sun–Fri 8:00–16:00', opdOpen: 8, opdClose: 16, emergency: '+977 21 590 599', emergencyExt: '599', departments: ['Medicine', 'Cardiology', 'Orthopedics', 'Pathology', 'Radiology'], insurance: ['Health Insurance Board (SSF)', 'NLG Insurance'], regFee: 150, followUpFee: 400, visiting: '12:00–13:00 and 17:00–18:30', parking: 'Free parking behind the OPD block', docs: [['Dr. Manoj Mandal', 'Cardiologist', 'Cardiology', ['Nepali', 'Hindi', 'English'], 900, 'Sun–Thu', '9:00–13:00'], ['Dr. Sabitri Rai', 'Physician', 'Medicine', ['Nepali', 'English'], 600, 'Sun–Fri', '9:00–15:00'], ['Dr. Rohit Karna', 'Orthopaedic Surgeon', 'Orthopedics', ['Nepali', 'Hindi', 'English'], 800, 'Mon, Wed, Fri', '10:00–14:00']] },
  'h-lumbini': { address: 'Traffic Chowk, Butwal 32907', landmark: 'Above Laxmi Bank', opd: 'Sun–Fri 9:00–17:00', opdOpen: 9, opdClose: 17, emergency: '+977 71 590 699', emergencyExt: '699', departments: ['Ophthalmology', 'ENT', 'Optometry'], insurance: ['Health Insurance Board (SSF)'], regFee: 150, followUpFee: 300, visiting: 'Day-care only, one attendant', parking: 'Street parking, Traffic Chowk lot', docs: [['Dr. Nabin Pokharel', 'Ophthalmologist', 'Ophthalmology', ['Nepali', 'Hindi', 'English'], 700, 'Sun–Fri', '9:00–14:00'], ['Dr. Kopila Bhusal', 'ENT Surgeon', 'ENT', ['Nepali', 'English'], 700, 'Sun, Tue, Thu', '10:00–15:00']] },
  'h-lakeview': { address: 'Lakeside Road 6, Pokhara 33700', landmark: 'Near Barahi Chowk', opd: 'Daily 7:00–19:00 (sample collection from 7:00)', opdOpen: 7, opdClose: 19, emergency: '+977 61 590 799', emergencyExt: '799', departments: ['Pathology', 'Radiology', 'Day care', 'Health check-ups'], insurance: ['Health Insurance Board (SSF)'], regFee: 0, followUpFee: 0, visiting: 'Day-care only', parking: 'Free parking for 2 hours', docs: [['Dr. Laxmi Adhikari', 'Radiologist', 'Radiology', ['Nepali', 'English'], 500, 'Daily', '8:00–14:00'], ['Dr. Yuba Raj Sapkota', 'Pathologist', 'Pathology', ['Nepali', 'English'], 400, 'Sun–Fri', '7:00–12:00']] },
  'h-ganga': { address: 'Sigra–Mahmoorganj Road, Varanasi 221010', landmark: 'Opposite IP Mall', opd: 'Mon–Sat 9:00–17:00', opdOpen: 9, opdClose: 17, emergency: '+91 542 470 8199', emergencyExt: '8199', departments: ['Cardiology', 'Cardiac Surgery', 'Vascular Surgery', 'Cardiac Rehab', 'Non-invasive lab'], insurance: ['Ayushman Bharat PM-JAY', 'CGHS', 'Star Health', 'ICICI Lombard', 'HDFC ERGO'], regFee: 200, followUpFee: 600, visiting: '11:00–12:00 and 17:00–18:00; CCU one visitor 17:30–18:00', parking: 'Multilevel parking, ₹30 per 4 hours', docs: [['Dr. Alok Tripathi', 'Interventional Cardiologist', 'Cardiology', ['Hindi', 'English'], 1200, 'Mon–Sat', '9:00–13:00'], ['Dr. Shalini Mishra', 'Cardiologist (Heart failure)', 'Cardiology', ['Hindi', 'English'], 1000, 'Mon, Wed, Fri', '14:00–17:00'], ['Dr. Vivek Singh', 'Vascular Surgeon', 'Vascular Surgery', ['Hindi', 'English'], 1100, 'Tue, Thu, Sat', '10:00–13:00']] },
  'h-deccan': { address: 'Baner Road, Pune 411045', landmark: 'Near Balewadi High Street', opd: 'Mon–Sat 8:30–18:00', opdOpen: 8, opdClose: 18, emergency: '+91 20 7120 4499', emergencyExt: '4499', departments: ['Obstetrics', 'Gynaecology', 'Fertility', 'Neonatology', 'Paediatrics'], insurance: ['Star Health', 'Niva Bupa', 'HDFC ERGO', 'Corporate TPA: Medi Assist'], regFee: 300, followUpFee: 700, visiting: 'Partner 24×7; visitors 16:00–19:00', parking: 'Valet at main entrance', docs: [['Dr. Rutuja Kulkarni', 'Obstetrician', 'Obstetrics', ['Marathi', 'Hindi', 'English'], 1200, 'Mon–Sat', '10:00–14:00'], ['Dr. Sameer Deshpande', 'Neonatologist', 'Neonatology', ['Marathi', 'Hindi', 'English'], 1000, 'Mon–Fri', '11:00–15:00'], ['Dr. Farah Shaikh', 'Fertility Specialist', 'Fertility', ['Hindi', 'English'], 1500, 'Tue, Thu, Sat', '9:00–13:00']] },
  'h-coastal': { address: 'MG Road, Kochi 682016', landmark: 'Near Jos Junction', opd: 'Mon–Sat 8:00–16:00', opdOpen: 8, opdClose: 16, emergency: '+91 484 710 9999', emergencyExt: '9999', departments: ['Nephrology', 'Dialysis', 'Transplant clinic'], insurance: ['Ayushman Bharat PM-JAY', 'Star Health'], regFee: 200, followUpFee: 500, visiting: '16:00–18:00', parking: 'Basement parking', docs: [['Dr. Thomas Varghese', 'Nephrologist', 'Nephrology', ['Malayalam', 'English'], 900, 'Mon–Sat', '9:00–13:00']] },
  'h-dhaka': { address: 'Road 27, Dhanmondi, Dhaka 1209', landmark: 'Near Rabindra Sarobar', opd: 'Sat–Thu 9:00–17:00', opdOpen: 9, opdClose: 17, emergency: '+880 2 5501 7799', emergencyExt: '7799', departments: ['Cardiology', 'Cardiac Rehab'], insurance: ['Green Delta Insurance', 'MetLife Bangladesh'], regFee: 300, followUpFee: 800, visiting: '16:00–18:00', parking: 'Limited street parking', docs: [['Dr. Tanvir Ahmed', 'Cardiologist', 'Cardiology', ['Bengali', 'English'], 1500, 'Sat–Thu', '10:00–14:00']] },
  'h-alnoor': { address: 'Al Wasl Road, Jumeirah 1, Dubai', landmark: 'Next to Mercato Mall', opd: 'Sat–Thu 8:00–20:00', opdOpen: 8, opdClose: 20, emergency: '+971 4 554 2299', emergencyExt: '2299', departments: ['Day surgery', 'ENT', 'Ophthalmology', 'General surgery'], insurance: ['Daman', 'AXA Gulf', 'Oman Insurance', 'NAS'], regFee: 100, followUpFee: 250, visiting: 'Day-care only', parking: 'Free underground parking', docs: [['Dr. Huda Al Mansoori', 'General Surgeon', 'General surgery', ['Arabic', 'English'], 650, 'Sat–Thu', '9:00–15:00'], ['Dr. Ravi Menon', 'ENT Surgeon', 'ENT', ['English', 'Hindi', 'Malayalam'], 600, 'Sun–Wed', '12:00–18:00']] },
  'h-annapurna': { address: 'Maharajgunj, Kathmandu 44600', landmark: 'Behind TU Teaching Hospital', opd: 'Sun–Fri 9:00–16:00', opdOpen: 9, opdClose: 16, emergency: '+977 1 5970 899', emergencyExt: '899', departments: ['Neurology', 'Neuro rehabilitation', 'Physiotherapy', 'Speech therapy'], insurance: ['Health Insurance Board (SSF)', 'Shikhar Insurance'], regFee: 200, followUpFee: 700, visiting: '15:00–18:00', parking: 'Free parking inside the compound', docs: [['Dr. Prabin Shakya', 'Neurologist', 'Neurology', ['Nepali', 'English', 'Hindi'], 1200, 'Sun–Thu', '10:00–14:00'], ['Dr. Reema Thapa', 'Rehabilitation Physician', 'Neuro rehabilitation', ['Nepali', 'English'], 900, 'Sun–Fri', '9:00–13:00']] },
  'h-terai': { address: 'Dhamboji Road, Nepalgunj 21900', landmark: 'Near Dhamboji Chowk', opd: 'Services paused', opdOpen: 0, opdClose: 0, emergency: '+977 81 590 999', emergencyExt: '999', departments: ['Medicine', 'Maternity'], insurance: ['Health Insurance Board (SSF)'], regFee: 100, followUpFee: 200, visiting: '—', parking: '—', docs: [] },
}

const EXT_SEED = (h: NetworkHospital, p: P) => {
  const base = h.did.replace(/\D/g, '').slice(-3)
  const list = [{ label: 'Emergency department', ext: p.emergencyExt }, { label: 'OPD reception', ext: `${base}1` }, { label: 'Billing & insurance desk', ext: `${base}2` }, { label: 'Reports & lab', ext: `${base}3` }, { label: 'Ward nursing station', ext: `${base}4` }]
  p.departments.slice(0, 3).forEach((d, i) => list.push({ label: `${d} OPD`, ext: `${base}${5 + i}` }))
  return list
}

export const PROFILES: Record<string, HospitalProfile> = Object.fromEntries(
  NETWORK.map((h) => {
    const p = PROFILE_SEED[h.id]
    const doctors: CcDoctor[] = h.id === 'h-meridian'
      ? PROVIDERS.map((d) => ({ id: d.id, hospitalId: h.id, name: d.name, specialty: d.specialty, department: d.department, languages: d.languages, fee: d.fee, modes: d.modes, days: d.department === 'Pediatrics' ? 'Sun–Thu' : 'Sun–Fri', hours: d.department === 'Cardiology' ? '10:00–16:00' : '9:00–15:00' }))
      : p.docs.map(([name, specialty, department, languages, f, days, hours], i) => ({ id: `${h.id}-d${i + 1}`, hospitalId: h.id, name, specialty, department, languages, fee: f, modes: (i % 2 ? ['in-person', 'video'] : ['in-person', 'video', 'text']) as Mode[], days, hours }))
    const { docs: _docs, ...rest } = p
    void _docs
    return [h.id, { hospitalId: h.id, ...rest, doctors, extensions: EXT_SEED(h, p) }]
  }),
)
export const profileOf = (id: string) => PROFILES[id]

// Knowledge base: generated from each hospital's approved profile, plus hand-written
// hospital-specific articles. Agents only ever see the dialled hospital's articles.
const kbFor = (h: NetworkHospital): KbArticle[] => {
  const p = PROFILES[h.id]
  const by = { 'h-meridian': 'Anil Basnet', 'h-himal': 'Sarita Poudel', 'h-narayani': 'Dr. R. K. Sah', 'h-ganga': 'Neeraj Pandey', 'h-sunrise': 'Mina Shakya', 'h-deccan': 'Aparna Joshi' }[h.id] ?? 'Hospital administrator'
  const a = (k: string, title: string, body: string, tags: string[], d = 9): KbArticle => ({ id: `${h.id}-${k}`, hospitalId: h.id, title, body, tags, updated: minsAgo(d * 1440), approvedBy: by })
  const docs = p.doctors.slice(0, 4).map((d) => `${d.name} (${d.department}) ${d.days} ${d.hours}, ${fee(h, d.fee)}`).join('; ')
  return [
    a('visiting', 'Visiting hours policy', `Visiting hours at ${h.short}: ${p.visiting}. Visitors must carry the patient attendant card issued at admission.`, ['visiting', 'visit', 'ward', 'icu'], 21),
    a('opd', 'OPD hours & registration', `OPD runs ${p.opd}. New patients register at the OPD counter with a photo ID; registration fee ${fee(h, p.regFee)}. Follow-up within 14 days costs ${fee(h, p.followUpFee)}.`, ['opd', 'hours', 'registration', 'timing'], 14),
    a('fees', 'OPD fee schedule 2026', `Consultation fees: ${docs}. Fees are payable at the counter, by payment link or ${h.country === 'Nepal' ? 'eSewa / Khalti / Fonepay' : h.country === 'India' ? 'UPI' : 'card'}.`, ['fee', 'fees', 'cost', 'price', 'charge'], 30),
    a('roster', `Doctor roster (${p.departments[0]})`, `OPD roster: ${docs}. Doctors may run late after emergency procedures; agents should offer the next available slot rather than promising a time.`, ['doctor', 'available', 'roster', 'thursday', 'friday', 'slot'], 3),
    a('insurance', 'Insurance & schemes accepted', `${h.short} accepts: ${p.insurance.join(', ')}. Cashless needs pre-authorisation 48 hours ahead for planned admissions. Agents must not confirm cover amounts; transfer to billing (ext ${p.extensions[2].ext}).`, ['insurance', 'cashless', 'claim', 'ssf', 'scheme', 'billing'], 40),
    a('reports', 'Reports release & collection', `Lab reports are released after pathologist sign-off, usually same day by 17:00; imaging within 24 hours. Patients get an SMS/WhatsApp link once a report is ready. Agents must verify two identifiers before confirming a report is ready and never read results aloud.`, ['report', 'result', 'lab', 'ready'], 11),
    a('directions', 'Directions & parking', `${p.address}. Landmark: ${p.landmark}. Parking: ${p.parking}.`, ['directions', 'parking', 'address', 'where', 'location'], 60),
    a('emergency', 'Emergency & red-flag protocol', `If a caller reports chest pain, stroke signs (face drooping, arm weakness, speech difficulty), severe breathlessness or heavy bleeding: advise ${AMBULANCE[h.country].label} immediately, offer warm transfer to the emergency line ${p.emergency} (ext ${p.emergencyExt}), stay on the line and log the event. Do not book an OPD slot.`, ['chest pain', 'stroke', 'emergency', 'breathless', 'bleeding'], 5),
  ]
}
const KB_EXTRA: KbArticle[] = [
  { id: 'h-meridian-hf', hospitalId: 'h-meridian', title: 'Heart failure symptom triage (call centre)', body: 'Mild ankle swelling alone is not an emergency: note it for the visit and advise daily weight. Breathlessness at rest, chest pain, fainting or weight gain over 2 kg in 3 days: transfer to the cardiac nurse line (ext 1007) or emergency.', tags: ['swelling', 'ankle', 'weight', 'heart failure'], updated: minsAgo(4 * 1440), approvedBy: 'Dr. Ananya Sharma' },
  { id: 'h-sunrise-vax', hospitalId: 'h-sunrise', title: 'Vaccination clinic schedule', body: 'Vaccination clinic: daily 9:00–13:00, walk-in or booked. Bring the child health card. 9-month MR and JE vaccines are free under the national schedule; optional vaccines (rotavirus, PCV booster) are paid. Fever above 38.5°C: postpone and see paediatric OPD.', tags: ['vaccine', 'vaccination', 'immunisation', 'injection', 'months'], updated: minsAgo(6 * 1440), approvedBy: 'Mina Shakya' },
  { id: 'h-narayani-ssf', hospitalId: 'h-narayani', title: 'SSF & Health Insurance Board claims', body: 'Health Insurance Board claims are settled at the insurance desk, ground floor, 9:00–15:00. Rejected claims can be re-submitted within 30 days with the discharge summary. Agents can raise a billing ticket; refunds are not processed by the contact centre.', tags: ['ssf', 'claim', 'insurance', 'refund', 'bill', 'deducted'], updated: minsAgo(12 * 1440), approvedBy: 'Dr. R. K. Sah' },
  { id: 'h-himal-visit', hospitalId: 'h-himal', title: 'Visitor passes & attendant rules', body: 'One attendant pass per patient, collected from the security desk at Gate 1. Visitor passes are swapped at 13:00 and 19:00. Children under 12 are not allowed in wards.', tags: ['visiting', 'pass', 'attendant', 'children'], updated: minsAgo(18 * 1440), approvedBy: 'Sarita Poudel' },
]
export const KB: KbArticle[] = [...NETWORK.flatMap(kbFor), ...KB_EXTRA]
export const kbOf = (hid: string) => KB.filter((k) => k.hospitalId === hid)

// ---------------------------------------------------------------- playbooks
const PERMS = (h: NetworkHospital) => [
  { key: 'booking', label: 'Book, reschedule & cancel OPD appointments', allowed: h.status !== 'suspended' },
  { key: 'payments', label: 'Send payment links (card / wallet / UPI)', allowed: ['h-meridian', 'h-himal', 'h-ganga', 'h-deccan', 'h-sunrise', 'h-koshi'].includes(h.id) },
  { key: 'refunds', label: 'Process refunds', allowed: false, note: 'Hospital billing desk only' },
  { key: 'reports', label: 'Confirm a report is ready (no results read aloud)', allowed: true },
  { key: 'video', label: 'Book video / text consults', allowed: h.plan !== 'Starter' },
  { key: 'complaints', label: 'Log formal complaints', allowed: true },
]
export const PLAYBOOKS: Record<string, Playbook> = Object.fromEntries(
  NETWORK.map((h, i) => {
    const p = PROFILES[h.id]
    return [h.id, {
      hospitalId: h.id,
      greeting: `Namaste, ${h.name}, this is {agent}. How may I help you today?`,
      closing: `Thank you for calling ${h.short}. Is there anything else I can help with? Take care.`,
      version: `v${1 + (i % 4)}.${(i * 3) % 7}`,
      approvedBy: kbFor(h)[0].approvedBy,
      approvedAt: minsAgo((10 + i * 4) * 1440),
      status: h.id === 'h-koshi' ? 'pending-approval' : 'approved',
      permissions: PERMS(h),
      escalation: [
        { role: 'Duty manager', name: ['Sarita Poudel', 'Ramesh Adhikari', 'Neeraj Pandey', 'Mina Shakya'][i % 4], phone: p.extensions[1].ext, when: 'Complaints, VIP callers, media enquiries' },
        { role: 'Emergency department', name: 'ED triage nurse', phone: p.emergency, when: 'Any red-flag symptom' },
        { role: 'Billing lead', name: ['Manoj Pillai', 'Sunita KC', 'Arvind Rao'][i % 3], phone: p.extensions[2].ext, when: 'Refunds, insurance disputes' },
      ],
    } satisfies Playbook]
  }),
)

// ---------------------------------------------------------------- callers (patients by hospital)
export type CcPatient = { id: string; hospitalId: string; name: string; mrn: string; phone: string; age: number; sex: 'F' | 'M'; lastVisit: string; lastDoctor: string; language: string; apiPatientId?: string; dob: string }
const MER_PAT = ['u1', 'u3', 'u5', 'u7', 'u9', 'u12'].map((id, i) => {
  const p = PATIENTS.find((x) => x.id === id)!
  const doc = PROVIDERS.find((d) => d.id === p.provider)!
  return { id: `cp-${id}`, hospitalId: 'h-meridian', name: p.name, mrn: p.mrn, phone: p.phone, age: p.age, sex: p.sex, lastVisit: p.lastVisit, lastDoctor: doc.name, language: i % 2 ? 'English' : 'Nepali', apiPatientId: p.id, dob: `${new Date().getFullYear() - p.age}-0${(i % 8) + 1}-1${i}` } satisfies CcPatient
})
export const CC_PATIENTS: CcPatient[] = [
  ...MER_PAT,
  { id: 'cp-h1', hospitalId: 'h-himal', name: 'Gita Thapa Magar', mrn: 'HCH-55120', phone: '+977 98560 44128', age: 46, sex: 'F', lastVisit: at(-34, '10:00'), lastDoctor: 'Dr. Suman Paudel', language: 'Nepali', dob: '1980-04-12' },
  { id: 'cp-g1', hospitalId: 'h-ganga', name: 'Ramesh Chandra Tiwari', mrn: 'GHV-118204', phone: '+91 94150 66213', age: 61, sex: 'M', lastVisit: at(-58, '11:30'), lastDoctor: 'Dr. Alok Tripathi', language: 'Hindi', dob: '1965-02-03' },
  { id: 'cp-s1', hospitalId: 'h-sunrise', name: 'Aayush Maharjan (child) · mother Sarita', mrn: 'SCH-20871', phone: '+977 98130 77412', age: 1, sex: 'M', lastVisit: at(-92, '09:30'), lastDoctor: 'Dr. Sushma Shrestha', language: 'Nepali', dob: '2026-02-21' },
  { id: 'cp-n1', hospitalId: 'h-narayani', name: 'Mohammad Irfan Ansari', mrn: 'NMC-330915', phone: '+977 98450 20391', age: 52, sex: 'M', lastVisit: at(-19, '13:00'), lastDoctor: 'Dr. Kiran Jha', language: 'Hindi', dob: '1974-09-30' },
  { id: 'cp-k1', hospitalId: 'h-koshi', name: 'Sunita Rai', mrn: 'KVH-77311', phone: '+977 98420 11873', age: 39, sex: 'F', lastVisit: at(-2, '09:00'), lastDoctor: 'Dr. Sabitri Rai', language: 'Nepali', dob: '1987-06-08' },
  { id: 'cp-d1', hospitalId: 'h-deccan', name: 'Snehal Patil', mrn: 'DWC-40218', phone: '+91 98220 40517', age: 31, sex: 'F', lastVisit: at(-11, '10:30'), lastDoctor: 'Dr. Rutuja Kulkarni', language: 'Hindi', dob: '1995-01-17' },
]
export const findCaller = (hospitalId: string, phone: string) => CC_PATIENTS.find((p) => p.hospitalId === hospitalId && p.phone.replace(/\D/g, '') === phone.replace(/\D/g, ''))

// ---------------------------------------------------------------- call scenarios
export type Sentiment = 'positive' | 'neutral' | 'concerned' | 'negative'
export type Line = { who: 'agent' | 'caller'; text: string; at: number; sentiment?: Sentiment; kb?: string; suggest?: string; verify?: 'id1' | 'id2'; redFlag?: string }
export type CallReason = 'booking' | 'info' | 'billing' | 'reports' | 'complaint' | 'paediatrics' | 'callback'
export type Scenario = {
  id: string; label: string; hospitalId: string; phone: string; ivr: string[]; queue: Skill; language: string; waitSec: number; reason: CallReason; reasonText: string
  vip?: string; repeat?: number; lines: Line[]
}
export const SCENARIOS: Scenario[] = [
  {
    id: 'mer-cardio', label: 'Meridian · cardiology follow-up (Nepali)', hospitalId: 'h-meridian', phone: '+977 98010 22841', ivr: ['1 · नेपाली', '2 · Appointments', '1 · Cardiology'], queue: 'Cardiology booking', language: 'Nepali', waitSec: 48, reason: 'booking', reasonText: 'Book cardiology follow-up', repeat: 2,
    lines: [
      { who: 'agent', at: 1, text: 'Namaste, Meridian Multispeciality Hospital, this is Bina. How may I help you today?' },
      { who: 'caller', at: 5, text: 'Namaste. I am Rajesh Shrestha. Dr. Ananya Sharma asked me to come back in two weeks for my heart follow-up.', sentiment: 'neutral' },
      { who: 'agent', at: 11, text: 'Of course, Rajesh ji. Could you confirm your MRN and date of birth for me?' },
      { who: 'caller', at: 16, text: 'MRN 204118. Date of birth, 1968.', verify: 'id1' },
      { who: 'agent', at: 20, text: 'And the mobile number registered with us ends in…?' },
      { who: 'caller', at: 23, text: '2841, this same number.', verify: 'id2' },
      { who: 'caller', at: 28, text: 'Is she available Thursday or Friday? Morning is better, I come from the Bhaktapur side.', kb: 'h-meridian-roster', suggest: 'Dr. Ananya Sharma runs cardiology OPD Sun–Fri 10:00–16:00 at Meridian Heart Institute. Offer the earliest morning slot and mention possible delays after cath-lab cases.' },
      { who: 'caller', at: 37, text: 'And how much is the follow-up fee? Last time I paid at the counter.', kb: 'h-meridian-fees', suggest: 'Dr. Ananya Sharma consultation Rs. 1,500. A follow-up within 14 days is Rs. 800. He can pay at the counter or by payment link (eSewa / Khalti / Fonepay).' },
      { who: 'caller', at: 46, text: 'My ankles were a bit swollen this week. Is that something to mention?', sentiment: 'concerned', kb: 'h-meridian-hf', suggest: 'Mild ankle swelling alone is not an emergency: note it for the visit and advise daily weight. Ask: any breathlessness at rest, chest pain or fainting? If yes, emergency protocol.' },
      { who: 'agent', at: 54, text: 'I will note that for Dr. Sharma. Are you breathless at rest, or having any chest pain?' },
      { who: 'caller', at: 59, text: 'No, no chest pain. Just a little swelling in the evening.', sentiment: 'neutral' },
      { who: 'caller', at: 64, text: 'Okay, please book it and send me the details on WhatsApp.', sentiment: 'positive' },
    ],
  },
  {
    id: 'himal-visit', label: 'Himal Care · visiting hours (new caller)', hospitalId: 'h-himal', phone: '+977 98460 31187', ivr: ['2 · English', '3 · General enquiries'], queue: 'General enquiries', language: 'English', waitSec: 22, reason: 'info', reasonText: 'Visiting hours & directions',
    lines: [
      { who: 'agent', at: 1, text: 'Namaste, Himal Care Hospital, this is Bina. How may I help you today?' },
      { who: 'caller', at: 5, text: 'Hi, my father was admitted yesterday in the medical ward. What time can we visit him?', sentiment: 'neutral', kb: 'h-himal-visiting', suggest: 'Himal Care visiting hours: 11:00–13:00 and 17:00–19:00. Children under 12 are not allowed in wards.' },
      { who: 'caller', at: 14, text: 'Can my 8-year-old daughter come with us?', kb: 'h-himal-visit', suggest: 'Children under 12 are not allowed in wards. One attendant pass per patient from the security desk at Gate 1.' },
      { who: 'caller', at: 22, text: 'Okay. And where do we park? We are coming from Lakeside.', kb: 'h-himal-directions', suggest: 'New Road, Ward 8, behind Mahendrapool Chowk. Open parking at Gate 2, free for patients. Offer to send directions by SMS.' },
      { who: 'caller', at: 31, text: 'Yes please send me the location on WhatsApp. Thank you so much.', sentiment: 'positive' },
    ],
  },
  {
    id: 'ganga-chest', label: 'Ganga Heart · appointment, chest pain (Hindi)', hospitalId: 'h-ganga', phone: '+91 94150 66213', ivr: ['2 · हिन्दी', '1 · Appointments'], queue: 'Cardiology booking', language: 'Hindi', waitSec: 64, reason: 'booking', reasonText: 'Wants appointment with Dr. Tripathi',
    lines: [
      { who: 'agent', at: 1, text: 'Namaste, Ganga Heart & Vascular Institute, this is Bina. How may I help you?' },
      { who: 'caller', at: 5, text: 'I need an appointment with Dr. Alok Tripathi, I am his old patient, Ramesh Tiwari.', sentiment: 'neutral' },
      { who: 'caller', at: 12, text: 'Since morning there is a pressure in my chest going to the left arm, and I am sweating a lot.', sentiment: 'concerned', redFlag: 'Chest pressure radiating to left arm with sweating', kb: 'h-ganga-emergency', suggest: 'RED FLAG. Do not book OPD. Advise ambulance 108 now, offer warm transfer to Ganga Heart emergency +91 542 470 8199 (ext 8199), stay on the line and log the event.' },
      { who: 'caller', at: 22, text: 'Should I just come tomorrow morning to the OPD?', sentiment: 'negative' },
      { who: 'caller', at: 29, text: 'My son is here, he can take me now. Please tell the emergency we are coming.', sentiment: 'concerned' },
    ],
  },
  {
    id: 'sunrise-vax', label: 'Sunrise Children’s · vaccination (Nepali)', hospitalId: 'h-sunrise', phone: '+977 98130 77412', ivr: ['1 · नेपाली', '2 · Appointments', '2 · Vaccination'], queue: 'Paediatrics', language: 'Nepali', waitSec: 35, reason: 'paediatrics', reasonText: '9-month vaccination',
    lines: [
      { who: 'agent', at: 1, text: 'Namaste, Sunrise Children’s Hospital, this is Bina. How may I help you today?' },
      { who: 'caller', at: 5, text: 'Namaste, my son Aayush is turning 9 months. Which vaccines are due and do I need to book?', sentiment: 'neutral', kb: 'h-sunrise-vax', suggest: 'Vaccination clinic daily 9:00–13:00, walk-in or booked. 9-month MR and JE are free under the national schedule; bring the child health card.' },
      { who: 'caller', at: 16, text: 'He had a little fever last night. Is that okay?', sentiment: 'concerned', kb: 'h-sunrise-vax', suggest: 'Fever above 38.5°C: postpone the vaccine and see paediatric OPD. Mild fever has settled: proceed, the nurse will check before giving it.' },
      { who: 'caller', at: 25, text: 'Okay, please book Saturday morning with Dr. Sushma if possible.', sentiment: 'positive' },
    ],
  },
  {
    id: 'narayani-bill', label: 'Narayani MCTH · SSF claim deducted (Hindi)', hospitalId: 'h-narayani', phone: '+977 98450 20391', ivr: ['3 · हिन्दी', '4 · Billing'], queue: 'Billing', language: 'Hindi', waitSec: 141, reason: 'billing', reasonText: 'Insurance claim deducted', repeat: 3,
    lines: [
      { who: 'agent', at: 1, text: 'Namaste, Narayani Medical College Teaching Hospital, this is Bina. How may I help you?' },
      { who: 'caller', at: 5, text: 'This is the third time I am calling. My SSF claim was rejected and the full bill was charged to me.', sentiment: 'negative', kb: 'h-narayani-ssf', suggest: 'Rejected Health Insurance Board claims can be re-submitted within 30 days with the discharge summary. Raise a billing ticket; refunds are not processed by the contact centre.' },
      { who: 'caller', at: 15, text: 'Nobody calls me back. I want to make a complaint.', sentiment: 'negative', kb: 'h-narayani-insurance', suggest: 'Acknowledge the repeat contact. Log a formal complaint, raise a billing ticket to the billing lead and give the ticket number. Offer a callback within 24 hours.' },
      { who: 'caller', at: 24, text: 'Fine, but please give me a reference number.', sentiment: 'neutral' },
    ],
  },
  {
    id: 'koshi-report', label: 'Koshi Valley · report ready? (Nepali)', hospitalId: 'h-koshi', phone: '+977 98420 11873', ivr: ['1 · नेपाली', '5 · Reports'], queue: 'Reports', language: 'Nepali', waitSec: 18, reason: 'reports', reasonText: 'Thyroid report status',
    lines: [
      { who: 'agent', at: 1, text: 'Namaste, Koshi Valley Hospital, this is Bina. How may I help you today?' },
      { who: 'caller', at: 5, text: 'I gave blood for thyroid test two days ago. Is my report ready?', sentiment: 'neutral', kb: 'h-koshi-reports', suggest: 'Verify two identifiers first. Lab reports are released after pathologist sign-off; never read results aloud. If ready, send the report-ready link.' },
      { who: 'caller', at: 14, text: 'Sunita Rai, born 1987, MRN 77311.', verify: 'id1' },
      { who: 'caller', at: 19, text: 'Yes, this number ending 1873 is mine.', verify: 'id2' },
      { who: 'caller', at: 24, text: 'Please send it on WhatsApp, I will show Dr. Sabitri.', sentiment: 'positive' },
    ],
  },
]
export const SPECIAL_DIALS = NETWORK.filter((h) => !canTakeCalls(h)).map((h) => ({
  hospitalId: h.id,
  outcome: h.status === 'onboarding' ? `Number porting in progress · caller heard "${h.short} lines are being upgraded, please call ${PROFILES[h.id].emergency} for emergencies"` : `Closure message played · "${h.short} services are temporarily paused. For emergencies call ${AMBULANCE[h.country].number}."`,
}))

// ---------------------------------------------------------------- queues (live, jittered)
export type QueueRow = { hospitalId: string; waiting: number; longestSec: number; slaPct: number; offered: number; answered: number; abandoned: number; aht: number; skills: { skill: Skill; waiting: number }[] }
const seedQ: Record<string, [number, number, number, number]> = {
  // waiting, longest(s), offered today, sla%
  'h-meridian': [4, 74, 612, 88], 'h-himal': [2, 31, 241, 93], 'h-narayani': [3, 142, 388, 71], 'h-sunrise': [1, 18, 176, 95], 'h-koshi': [1, 26, 154, 91],
  'h-lumbini': [0, 0, 63, 97], 'h-lakeview': [0, 0, 29, 100], 'h-ganga': [3, 96, 402, 79], 'h-deccan': [2, 41, 233, 90], 'h-annapurna': [0, 0, 58, 96],
}
const SKILL_BY_H: Record<string, Skill[]> = {
  'h-meridian': ['Nepali', 'Cardiology booking', 'English', 'Billing'], 'h-himal': ['Nepali', 'General enquiries'], 'h-narayani': ['Hindi', 'Billing', 'Nepali'], 'h-sunrise': ['Paediatrics', 'Nepali'], 'h-koshi': ['Reports', 'Nepali'],
  'h-lumbini': ['Nepali'], 'h-lakeview': ['Reports'], 'h-ganga': ['Hindi', 'Cardiology booking'], 'h-deccan': ['Hindi', 'Paediatrics', 'English'], 'h-annapurna': ['Nepali'],
}
export function queueSnapshot(tick = 0): QueueRow[] {
  return Object.entries(seedQ).map(([hid, [w, l, off, sla]], i) => {
    const j = Math.round(Math.sin(tick * 0.9 + i * 1.7) * 1.2)
    const waiting = Math.max(0, w + j)
    const longest = waiting === 0 ? 0 : Math.max(8, l + ((tick * 5 + i * 13) % 40) - 12)
    const offered = off + tick
    const abandoned = Math.round(offered * (sla < 80 ? 0.07 : sla < 90 ? 0.04 : 0.02))
    const skills = SKILL_BY_H[hid]
    return { hospitalId: hid, waiting, longestSec: longest, slaPct: Math.max(60, Math.min(100, sla + (j % 2))), offered, answered: offered - abandoned, abandoned, aht: 240 + ((i * 37) % 160), skills: skills.map((s, k) => ({ skill: s, waiting: k === 0 ? Math.ceil(waiting / 2) : Math.floor(waiting / (k + 1)) })) }
  })
}

// ---------------------------------------------------------------- agents
export type AgentState = 'available' | 'on-call' | 'acw' | 'break' | 'training' | 'ringing' | 'offline'
export type CcAgent = { id: string; name: string; team: string; ext: string; languages: Skill[]; topics: Skill[]; state: AgentState; sinceSec: number; call?: { hospitalId: string; sec: number; dir: 'in' | 'out' }; handled: number; aht: number; fcr: number; csat: number; adherence: number; supervisor?: boolean }
const A = (id: string, name: string, team: string, ext: string, languages: Skill[], topics: Skill[], state: AgentState, sinceSec: number, call: CcAgent['call'], handled: number, aht: number, fcr: number, csat: number, adherence: number): CcAgent => ({ id, name, team, ext, languages, topics, state, sinceSec, call, handled, aht, fcr, csat, adherence })
export const AGENTS: CcAgent[] = [
  A('ag1', 'Bina Gurung', 'Team Everest', '2041', ['Nepali', 'Hindi', 'English'], ['Cardiology booking', 'Billing', 'Reports', 'Complaints'], 'available', 64, undefined, 31, 262, 84, 4.7, 97),
  A('ag2', 'Prakash Thapa', 'Team Everest', '2042', ['Nepali', 'English'], ['Cardiology booking', 'Reports'], 'on-call', 212, { hospitalId: 'h-meridian', sec: 212, dir: 'in' }, 28, 281, 81, 4.6, 95),
  A('ag3', 'Anjali Verma', 'Team Ganga', '2051', ['Hindi', 'English'], ['Cardiology booking', 'Billing'], 'on-call', 95, { hospitalId: 'h-ganga', sec: 95, dir: 'in' }, 34, 244, 86, 4.8, 98),
  A('ag4', 'Rekha Tamang', 'Team Everest', '2043', ['Nepali', 'English'], ['Paediatrics', 'Reports'], 'acw', 38, undefined, 26, 298, 79, 4.5, 93),
  A('ag5', 'Tanvir Hossain', 'Team Ganga', '2052', ['Bengali', 'Hindi', 'English'], ['Billing', 'Complaints'], 'training', 1260, undefined, 12, 310, 77, 4.4, 99),
  A('ag6', 'Ayesha Siddiqui', 'Team Ganga', '2053', ['Arabic', 'Hindi', 'English'], ['Billing', 'Complaints'], 'available', 21, undefined, 22, 275, 83, 4.7, 96),
  A('ag7', 'Sujan Karki', 'Team Everest', '2044', ['Nepali', 'Hindi'], ['Billing', 'Complaints'], 'on-call', 431, { hospitalId: 'h-narayani', sec: 431, dir: 'in' }, 19, 356, 72, 4.2, 91),
  A('ag8', 'Deepak Yadav', 'Team Ganga', '2054', ['Hindi', 'Nepali', 'English'], ['Cardiology booking'], 'on-call', 58, { hospitalId: 'h-narayani', sec: 58, dir: 'out' }, 29, 251, 85, 4.6, 97),
  A('ag9', 'Nisha Sharma', 'Team Ganga', '2055', ['Hindi', 'English'], ['Paediatrics', 'Reports'], 'break', 612, undefined, 24, 266, 82, 4.7, 94),
  A('ag10', 'Kiran Magar', 'Team Everest', '2045', ['Nepali', 'English'], ['Reports', 'Complaints'], 'on-call', 167, { hospitalId: 'h-himal', sec: 167, dir: 'in' }, 27, 239, 87, 4.8, 98),
  A('ag11', 'Pooja Chaudhary', 'Team Everest', '2046', ['Nepali', 'Hindi', 'English'], ['Paediatrics', 'Cardiology booking'], 'available', 140, undefined, 30, 247, 85, 4.7, 96),
  A('ag12', 'Rahul Mishra', 'Team Ganga', '2056', ['Hindi', 'English'], ['Paediatrics', 'Billing'], 'on-call', 302, { hospitalId: 'h-deccan', sec: 302, dir: 'in' }, 25, 288, 80, 4.5, 95),
  A('ag13', 'Sangita Lama', 'Team Everest', '2047', ['Nepali', 'English'], ['Reports'], 'acw', 12, undefined, 33, 228, 88, 4.9, 99),
  A('ag14', 'Arjun Bhandari', 'Team Everest', '2048', ['Nepali', 'English', 'Hindi'], ['Cardiology booking', 'Complaints'], 'on-call', 77, { hospitalId: 'h-koshi', sec: 77, dir: 'in' }, 23, 270, 82, 4.6, 92),
  A('ag15', 'Meena Joshi', 'Team Ganga', '2057', ['Hindi', 'Nepali', 'English'], ['Billing', 'Reports'], 'offline', 0, undefined, 0, 0, 0, 0, 0),
  { ...A('sv1', 'Sabina Rai', 'Supervisors', '2001', ['Nepali', 'Hindi', 'English'], ['Complaints', 'Billing'], 'available', 900, undefined, 6, 330, 90, 4.8, 100), supervisor: true },
]
export function agentsSnapshot(tick = 0): CcAgent[] {
  return AGENTS.map((a) => ({ ...a, sinceSec: a.state === 'offline' ? 0 : a.sinceSec + tick * 5, call: a.call ? { ...a.call, sec: a.call.sec + tick * 5 } : undefined }))
}

// ---------------------------------------------------------------- callbacks & chats
export type Callback = { id: string; hospitalId: string; name: string; phone: string; due: string; attempts: number; maxAttempts: number; reason: string; source: string; priority: 'normal' | 'high' }
export const CALLBACKS: Callback[] = [
  { id: 'cb1', hospitalId: 'h-meridian', name: 'Suresh Adhikari', phone: '+977 98412 77310', due: minsAhead(6), attempts: 1, maxAttempts: 3, reason: 'Wants to move quarterly diabetes review', source: 'IVR overflow · voicemail', priority: 'normal' },
  { id: 'cb2', hospitalId: 'h-narayani', name: 'Mohammad Irfan Ansari', phone: '+977 98450 20391', due: minsAgo(14), attempts: 2, maxAttempts: 3, reason: 'Billing ticket follow-up', source: 'Promised callback', priority: 'high' },
  { id: 'cb3', hospitalId: 'h-himal', name: 'Gita Thapa Magar', phone: '+977 98560 44128', due: minsAhead(25), attempts: 0, maxAttempts: 3, reason: 'Physio appointment availability', source: 'Web callback request', priority: 'normal' },
  { id: 'cb4', hospitalId: 'h-ganga', name: 'Ramesh Chandra Tiwari', phone: '+91 94150 66213', due: minsAhead(48), attempts: 0, maxAttempts: 3, reason: 'Post-discharge check, cardiac rehab slot', source: 'Discharge follow-up', priority: 'normal' },
  { id: 'cb5', hospitalId: 'h-deccan', name: 'Snehal Patil', phone: '+91 98220 40517', due: minsAhead(95), attempts: 1, maxAttempts: 3, reason: 'Antenatal scan rescheduling', source: 'Missed call', priority: 'normal' },
]
export type ChatMsg = { from: 'patient' | 'agent' | 'bot'; text: string; at: string }
export type Chat = { id: string; hospitalId: string; channel: 'whatsapp' | 'webchat'; name: string; phone: string; unread: number; status: 'open' | 'waiting'; slaMins: number; opened: string; messages: ChatMsg[] }
export const CHATS: Chat[] = [
  { id: 'ch1', hospitalId: 'h-meridian', channel: 'whatsapp', name: 'Pooja Rai', phone: '+977 98111 90231', unread: 2, status: 'open', slaMins: 15, opened: minsAgo(6), messages: [
    { from: 'bot', text: 'Namaste! You have reached Meridian Multispeciality Hospital. Reply 1 for appointments, 2 for reports, 3 to talk to our team.', at: minsAgo(7) },
    { from: 'patient', text: '3', at: minsAgo(6) },
    { from: 'patient', text: 'Hello, can I get my thyroid lab review moved to next week? Thursday evening if possible.', at: minsAgo(6) },
  ] },
  { id: 'ch2', hospitalId: 'h-deccan', channel: 'whatsapp', name: 'Snehal Patil', phone: '+91 98220 40517', unread: 1, status: 'open', slaMins: 15, opened: minsAgo(11), messages: [
    { from: 'patient', text: 'Hi, is the growth scan covered under my Star Health policy?', at: minsAgo(11) },
  ] },
  { id: 'ch3', hospitalId: 'h-himal', channel: 'webchat', name: 'Website visitor', phone: '+977 98461 55209', unread: 0, status: 'waiting', slaMins: 30, opened: minsAgo(22), messages: [
    { from: 'patient', text: 'Do you have an orthopaedic doctor on Friday?', at: minsAgo(22) },
    { from: 'agent', text: 'Yes, Dr. Bishal KC sees patients Mon, Wed and Fri 9:00–13:00. Shall I book you?', at: minsAgo(20) },
  ] },
  { id: 'ch4', hospitalId: 'h-ganga', channel: 'whatsapp', name: 'Kusum Pandey', phone: '+91 99350 21874', unread: 3, status: 'open', slaMins: 15, opened: minsAgo(3), messages: [
    { from: 'patient', text: 'Namaste, my mother’s echo report, when will it come?', at: minsAgo(3) },
    { from: 'patient', text: 'Test was done yesterday 4 pm', at: minsAgo(3) },
    { from: 'patient', text: 'MRN GHV-118932', at: minsAgo(2) },
  ] },
]

// ---------------------------------------------------------------- recordings & QA
export type ScoreItem = { key: string; label: string; weight: number; ai: number; reviewer?: number; note?: string }
export type Recording = { id: string; agent: string; hospitalId: string; at: string; durationSec: number; disposition: string; direction: 'in' | 'out'; aiScore: number; reviewer?: string; status: 'ai-scored' | 'reviewed' | 'calibration' | 'disputed'; flags: string[]; items: ScoreItem[]; summary: string; coaching?: string }
const items = (g: number, v: number, e: number, acc: number, d: number): ScoreItem[] => [
  { key: 'greet', label: 'Greeted with the correct hospital name', weight: 20, ai: g },
  { key: 'verify', label: 'Identity verified (2 identifiers)', weight: 25, ai: v },
  { key: 'empathy', label: 'Empathy & tone', weight: 15, ai: e },
  { key: 'accurate', label: 'Accurate information (from playbook)', weight: 25, ai: acc },
  { key: 'dispo', label: 'Correct disposition & notes', weight: 15, ai: d },
]
export const scoreOf = (it: ScoreItem[]) => Math.round(it.reduce((s, x) => s + (x.reviewer ?? x.ai) * x.weight, 0) / 100)
export const RECORDINGS: Recording[] = [
  { id: 'rec-9812', agent: 'Sujan Karki', hospitalId: 'h-narayani', at: minsAgo(38), durationSec: 512, disposition: 'Billing query', direction: 'in', aiScore: 0, status: 'ai-scored', flags: ['Negative sentiment', 'Repeat caller (3)'], items: items(100, 50, 60, 85, 90), summary: 'Repeat caller about rejected SSF claim. Agent verified MRN only, not a second identifier. Ticket raised, callback promised in 24 h.' },
  { id: 'rec-9807', agent: 'Kiran Magar', hospitalId: 'h-himal', at: minsAgo(52), durationSec: 214, disposition: 'Info given', direction: 'in', aiScore: 0, reviewer: 'Sabina Rai', status: 'reviewed', flags: [], items: items(100, 100, 95, 100, 100).map((x) => ({ ...x, reviewer: x.ai })), summary: 'Visiting hours and parking query; directions sent by WhatsApp.', coaching: 'Model call for new joiners: clear greeting, offered directions proactively.' },
  { id: 'rec-9799', agent: 'Prakash Thapa', hospitalId: 'h-ganga', at: minsAgo(75), durationSec: 391, disposition: 'Booked', direction: 'in', aiScore: 0, status: 'calibration', flags: ['Wrong hospital name in greeting'], items: items(0, 100, 80, 90, 100), summary: 'Caller dialled Ganga Heart; agent greeted as "Meridian" before correcting. Booking with Dr. Shalini Mishra completed.' },
  { id: 'rec-9790', agent: 'Anjali Verma', hospitalId: 'h-ganga', at: minsAgo(96), durationSec: 268, disposition: 'Emergency redirected', direction: 'in', aiScore: 0, reviewer: 'Sabina Rai', status: 'reviewed', flags: ['Red flag handled'], items: items(100, 50, 100, 100, 100).map((x) => ({ ...x, reviewer: x.key === 'verify' ? 100 : x.ai, note: x.key === 'verify' ? 'Verification correctly skipped in an emergency' : undefined })), summary: 'Caller described stroke signs in her father. Agent advised 108, warm-transferred to ED and logged the event within 90 seconds.', coaching: 'Excellent emergency handling. Shared in the weekly huddle.' },
  { id: 'rec-9784', agent: 'Rekha Tamang', hospitalId: 'h-sunrise', at: minsAgo(130), durationSec: 305, disposition: 'Booked', direction: 'in', aiScore: 0, status: 'ai-scored', flags: [], items: items(100, 100, 90, 80, 70), summary: 'Vaccination booking for a 9-month-old. Optional vaccine price quoted from memory (outdated).' },
  { id: 'rec-9776', agent: 'Deepak Yadav', hospitalId: 'h-narayani', at: minsAgo(170), durationSec: 142, disposition: 'Booked', direction: 'out', aiScore: 0, status: 'disputed', flags: ['Campaign call', 'Consent check'], items: items(100, 100, 85, 100, 60), summary: 'Missed-appointment recovery call. Rebooked nephrology OPD; disposition coded as "Info given" then corrected.' },
  { id: 'rec-9770', agent: 'Pooja Chaudhary', hospitalId: 'h-meridian', at: minsAgo(210), durationSec: 233, disposition: 'Rescheduled', direction: 'in', aiScore: 0, status: 'ai-scored', flags: [], items: items(100, 100, 95, 95, 100), summary: 'Rescheduled an endocrinology review; payment link re-sent.' },
].map((r) => ({ ...r, status: r.status as Recording['status'], direction: r.direction as Recording['direction'], aiScore: Math.round(r.items.reduce((s, x) => s + x.ai * x.weight, 0) / 100) }))

// ---------------------------------------------------------------- IVR / routing
export type IvrNode = { id: string; kind: 'entry' | 'hours' | 'language' | 'menu' | 'queue' | 'message' | 'voicemail' | 'emergency' | 'holiday'; label: string; key?: string; detail?: string; children?: IvrNode[] }
export function ivrFlow(hid: string): IvrNode {
  const h = hospitalById(hid)!
  const p = PROFILES[hid]
  const langs = h.languages
  const menu = (lang: string, k: number): IvrNode => ({ id: `${hid}-m${k}`, kind: 'menu', key: String(k + 1), label: lang, detail: 'Main menu', children: [
    { id: `${hid}-m${k}-0`, kind: 'emergency', key: '0', label: 'Emergency', detail: `Direct to ED ${p.emergency} · bypasses queue` },
    { id: `${hid}-m${k}-1`, kind: 'queue', key: '1', label: 'Appointments', detail: `Queue: ${p.departments[0]} booking · skill ${lang}` },
    { id: `${hid}-m${k}-2`, kind: 'queue', key: '2', label: 'Reports', detail: 'Queue: Reports · verify 2 identifiers' },
    { id: `${hid}-m${k}-3`, kind: 'queue', key: '3', label: 'Billing & insurance', detail: 'Queue: Billing · priority +1 for repeat callers' },
    { id: `${hid}-m${k}-4`, kind: 'queue', key: '4', label: 'General enquiries', detail: 'Queue: General · overflow after 120 s' },
    { id: `${hid}-m${k}-9`, kind: 'voicemail', key: '9', label: 'Request a callback', detail: 'Keeps place in queue · callback within 30 min' },
  ] })
  return {
    id: `${hid}-root`, kind: 'entry', label: `${h.did}`, detail: `DID → ${h.short} · ${h.timezone}`, children: [
      { id: `${hid}-hol`, kind: 'holiday', label: 'Holiday calendar check', detail: 'Closed days → closure message + emergency option', children: [
        { id: `${hid}-holmsg`, kind: 'message', label: 'Holiday message', detail: `"${h.short} OPD is closed for the festival. Press 0 for emergency."` },
      ] },
      { id: `${hid}-hrs`, kind: 'hours', label: 'Business hours', detail: `${p.opd} (${h.timezone})`, children: [
        { id: `${hid}-lang`, kind: 'language', label: 'Language selection', detail: langs.map((l, i) => `${i + 1} ${l}`).join(' · '), children: langs.map((l, i) => menu(l, i)) },
      ] },
      { id: `${hid}-ah`, kind: 'hours', label: 'After hours', detail: 'Outside OPD hours', children: [
        { id: `${hid}-ah0`, kind: 'emergency', key: '0', label: 'Emergency', detail: `Direct to ED ${p.emergency}` },
        { id: `${hid}-ah1`, kind: 'queue', key: '1', label: 'Night desk (SOH 24×7)', detail: 'Booking & information only' },
        { id: `${hid}-ah2`, kind: 'voicemail', key: '2', label: 'Voicemail → callback', detail: 'Next morning, from 8:00 hospital time' },
      ] },
    ],
  }
}
export const HOLIDAYS = [
  { name: 'Dashain (Ghatasthapana–Vijaya Dashami)', from: '2026-10-11', to: '2026-10-21', scope: 'Nepal hospitals', rule: 'OPD closed 3 days · emergency + 24×7 desk only' },
  { name: 'Tihar (Laxmi Puja–Bhai Tika)', from: '2026-11-08', to: '2026-11-11', scope: 'Nepal hospitals', rule: 'OPD closed 2 days · reduced staffing' },
  { name: 'Diwali', from: '2026-11-08', to: '2026-11-09', scope: 'India hospitals', rule: 'OPD closed · emergency only' },
  { name: 'Maghe Sankranti', from: '2027-01-15', to: '2027-01-15', scope: 'Nepal hospitals', rule: 'OPD half day' },
  { name: 'Republic Day', from: '2027-01-26', to: '2027-01-26', scope: 'India hospitals', rule: 'OPD closed' },
  { name: 'Holi', from: '2027-03-22', to: '2027-03-22', scope: 'All hospitals', rule: 'OPD half day' },
]
export type FlowVersion = { v: string; by: string; at: string; note: string; status: 'live' | 'previous' | 'draft' }
export const flowVersions = (hid: string): FlowVersion[] => {
  const n = 3 + (hid.length % 3)
  return [
    { v: `v${n}`, by: 'Rohan Shrestha', at: minsAgo(3 * 1440), note: 'Added press-9 callback option', status: 'live' },
    { v: `v${n - 1}`, by: 'Sabina Rai', at: minsAgo(19 * 1440), note: 'Tihar closure message', status: 'previous' },
    { v: `v${n - 2}`, by: 'Rohan Shrestha', at: minsAgo(44 * 1440), note: 'Dashain holiday routing', status: 'previous' },
    { v: 'v1', by: 'Arclight onboarding', at: minsAgo(120 * 1440), note: 'Initial flow from onboarding template', status: 'previous' },
  ]
}
export type RoutingRule = { id: string; priority: number; name: string; condition: string; action: string; enabled: boolean }
export const ROUTING_RULES: RoutingRule[] = [
  { id: 'r1', priority: 1, name: 'Emergency bypass', condition: 'IVR key 0 or ASR detects red-flag words', action: 'Skip queue → hospital ED line, alert supervisor', enabled: true },
  { id: 'r2', priority: 2, name: 'VIP & corporate', condition: 'Caller on hospital VIP list or corporate panel (Nabil Bank, Ncell)', action: 'Priority +5 · route to senior agents', enabled: true },
  { id: 'r3', priority: 3, name: 'Repeat caller', condition: 'Same number ≥ 2 calls in 48 h without resolution', action: 'Priority +3 · prefer last agent (sticky) for 60 s', enabled: true },
  { id: 'r4', priority: 4, name: 'Language match', condition: 'IVR language selection', action: 'Require language skill ≥ 3; widen to ≥ 2 after 45 s', enabled: true },
  { id: 'r5', priority: 5, name: 'Topic skill', condition: 'IVR menu option', action: 'Prefer topic skill; any agent after 90 s', enabled: true },
  { id: 'r6', priority: 6, name: 'Overflow', condition: 'Wait > 120 s or queue > 8', action: 'Offer callback (keeps place) · voicemail after hours', enabled: true },
  { id: 'r7', priority: 7, name: 'Campaign pacing guard', condition: 'Inbound SLA < 80 % for 5 min', action: 'Pause progressive dialler campaigns', enabled: false },
]

// ---------------------------------------------------------------- campaigns
export type Campaign = { id: string; name: string; type: 'Appointment reminders' | 'Missed-appointment recovery' | 'RPM non-adherence' | 'Vaccination drive'; hospitalId: string; mode: 'preview' | 'progressive'; status: 'running' | 'paused' | 'scheduled' | 'completed'; total: number; dialled: number; connected: number; success: number; optOut: number; dncSuppressed: number; consent: string; window: string; agents: number; starts: string }
export const CAMPAIGNS: Campaign[] = [
  { id: 'cmp1', name: 'Tomorrow’s OPD reminders', type: 'Appointment reminders', hospitalId: 'h-meridian', mode: 'progressive', status: 'running', total: 418, dialled: 263, connected: 201, success: 188, optOut: 3, dncSuppressed: 12, consent: 'Appointment consent at booking (SMS + call)', window: '10:00–19:00 Asia/Kathmandu', agents: 3, starts: minsAgo(140) },
  { id: 'cmp2', name: 'No-show recovery · nephrology', type: 'Missed-appointment recovery', hospitalId: 'h-narayani', mode: 'preview', status: 'running', total: 86, dialled: 41, connected: 29, success: 17, optOut: 1, dncSuppressed: 4, consent: 'Treatment relationship · opt-out honoured', window: '10:00–18:00 Asia/Kathmandu', agents: 1, starts: minsAgo(95) },
  { id: 'cmp3', name: 'RPM readings missing > 3 days', type: 'RPM non-adherence', hospitalId: 'h-meridian', mode: 'preview', status: 'paused', total: 37, dialled: 22, connected: 18, success: 14, optOut: 0, dncSuppressed: 0, consent: 'RPM programme enrolment consent', window: '09:00–18:00 Asia/Kathmandu', agents: 1, starts: minsAgo(1440) },
  { id: 'cmp4', name: 'Measles-Rubella catch-up drive', type: 'Vaccination drive', hospitalId: 'h-sunrise', mode: 'progressive', status: 'scheduled', total: 640, dialled: 0, connected: 0, success: 0, optOut: 0, dncSuppressed: 31, consent: 'Guardian consent (registration form)', window: '10:00–17:00 Asia/Kathmandu', agents: 4, starts: minsAhead(18 * 60) },
  { id: 'cmp5', name: 'Cardiac rehab adherence', type: 'RPM non-adherence', hospitalId: 'h-ganga', mode: 'preview', status: 'running', total: 54, dialled: 30, connected: 24, success: 19, optOut: 2, dncSuppressed: 3, consent: 'Programme consent · DPDP Act notice', window: '10:00–19:00 Asia/Kolkata', agents: 1, starts: minsAgo(200) },
  { id: 'cmp6', name: 'Antenatal visit reminders', type: 'Appointment reminders', hospitalId: 'h-deccan', mode: 'progressive', status: 'completed', total: 212, dialled: 212, connected: 181, success: 176, optOut: 2, dncSuppressed: 9, consent: 'Appointment consent at booking', window: '10:00–19:00 Asia/Kolkata', agents: 2, starts: minsAgo(3 * 1440) },
]
export const DNC = [
  { phone: '+977 98510 4421', hospitalId: 'h-meridian', added: minsAgo(9 * 1440), reason: 'Caller request' },
  { phone: '+91 98301 7712', hospitalId: 'h-ganga', added: minsAgo(21 * 1440), reason: 'Deceased patient (family request)' },
  { phone: '+977 98030 1180', hospitalId: 'h-sunrise', added: minsAgo(30 * 1440), reason: 'Guardian withdrew consent' },
  { phone: '+91 99100 5521', hospitalId: 'h-deccan', added: minsAgo(44 * 1440), reason: 'National DND registry match' },
]

// ---------------------------------------------------------------- reports & billing
export const REPORT_HOSPITALS = LIVE.map((h, i) => {
  const calls = [18420, 7210, 11630, 5240, 4610, 1880, 870, 12060, 6990, 1740][i] ?? 1000
  const minutes = Math.round(calls * (4.1 + (i % 4) * 0.35))
  const rate = h.currency === 'INR' ? 5.5 : 9
  const bookings = Math.round(calls * (0.29 + (i % 3) * 0.04))
  const avgFee = [1350, 850, 600, 900, 750, 650, 450, 1100, 1250, 950][i] ?? 800
  return { hospitalId: h.id, calls, chats: Math.round(calls * 0.42), minutes, sla: [88, 93, 71, 95, 91, 97, 100, 79, 90, 96][i] ?? 90, bookings, revenue: bookings * avgFee, costPerContact: Math.round(([1.18, 1.05, 1.31, 0.98, 1.02, 0.94, 0.91, 1.22, 1.09, 0.96][i] ?? 1) * (h.currency === 'INR' ? 83 : 133)), ratePerMin: rate, billable: Math.round(minutes * rate), contractMins: [80000, 30000, 50000, 20000, 20000, 8000, 4000, 50000, 30000, 8000][i] ?? 10000 }
})
export const HEATMAP = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, di) => ({
  day: d,
  hours: Array.from({ length: 15 }, (_, k) => {
    const hr = 7 + k
    const peak = Math.exp(-((hr - 10) ** 2) / 4) * 120 + Math.exp(-((hr - 16) ** 2) / 6) * 70
    const dayF = di === 6 ? 0.45 : di === 5 ? 0.85 : 1
    return { hr, v: Math.round((peak + 12) * dayF + ((di * 7 + k * 3) % 11)) }
  }),
}))

// ---------------------------------------------------------------- async API
export const ccApi = {
  async desk() { await lat(400, 800); return { queues: queueSnapshot(0), callbacks: CALLBACKS.map((c) => ({ ...c })), chats: CHATS.map((c) => ({ ...c, messages: [...c.messages] })), me: { ...AGENTS[0] } } },
  async setState(s: AgentState) { await lat(150, 300); return s },
  async saveQueues(skills: Skill[]) { await lat(300, 600); return skills },
  async wrapUp(p: { disposition: string; notes: string; followUp?: string }) { await lat(400, 700); return { id: uid('int'), ...p } },
  async sendMessage(p: { hospitalId: string; to: string; channel: 'SMS' | 'WhatsApp'; kind: string; text: string }) { await lat(500, 900); return { id: uid('msg'), status: 'delivered' as const, ...p } },
  async raiseTicket(p: { hospitalId: string; category: string; summary: string; priority: string }) { await lat(500, 900); return { id: `TKT-${Math.floor(40000 + Math.random() * 9999)}`, ...p } },
  async logComplaint(p: { hospitalId: string; category: string; summary: string; severity: string }) { await lat(500, 900); return { id: `CMP-${Math.floor(2100 + Math.random() * 899)}`, ...p } },
  async requestCallback(p: { hospitalId: string; phone: string; when: string; reason: string }) { await lat(400, 700); return { id: uid('cb'), ...p } },
  async logEmergency(p: { hospitalId: string; phone: string; flag: string; actions: string[] }) { await lat(300, 500); return { id: `EMG-${Math.floor(800 + Math.random() * 199)}`, at: new Date().toISOString(), ...p } },
  async bookOther(p: { hospitalId: string; doctorId: string; patient: string; start: string; mode: Mode; pay: 'later' | 'link' }) { await lat(800, 1300); return { id: `${p.hospitalId.slice(2, 5).toUpperCase()}-${Math.floor(10000 + Math.random() * 89999)}`, ...p } },
  async transfer(p: { to: string; kind: 'warm' | 'blind' }) { await lat(900, 1500); return p },
  async chatReply(chatId: string, text: string) { await lat(400, 800); return { chatId, msg: { from: 'agent' as const, text, at: new Date().toISOString() } } },
  async aiWrapSummary(sc: Scenario, verified = true) {
    await lat(1500, 2400)
    const h = hospitalById(sc.hospitalId)!
    const base: Record<CallReason, string> = {
      booking: `Caller requested an appointment at ${h.short}. ${verified ? 'Identity verified (2 identifiers).' : 'Identity not verified on this call.'} Outcome recorded below.`,
      info: `Caller asked about visiting rules and directions at ${h.short}. Information given from the approved playbook; directions sent.`,
      billing: `Repeat caller (3rd contact) about a rejected SSF claim at ${h.short}. Billing ticket raised; complaint logged; callback promised within 24 h.`,
      reports: `Caller asked whether a lab report was ready at ${h.short}. Two identifiers verified; report-ready link sent. No results disclosed on the call.`,
      complaint: `Complaint logged for ${h.short}.`,
      paediatrics: `Parent asked about the 9-month vaccines at ${h.short}. Fever screening question asked; booking requested with the paediatrician.`,
      callback: `Outbound callback for ${h.short}.`,
    }
    return base[sc.reason]
  },
  async wallboard(tick: number) { await lat(200, 400); return { queues: queueSnapshot(tick), agents: agentsSnapshot(tick) } },
  async supervise(p: { agentId: string; action: string }) { await lat(400, 800); return p },
  async publishFlow(hid: string, note: string) { await lat(900, 1400); return { hid, note, v: `v${7 + Math.floor(Math.random() * 3)}` } },
  async savePlaybook(pb: Playbook) { await lat(600, 1000); return { ...pb, status: 'pending-approval' as const } },
  async saveScore(id: string, items: ScoreItem[], coaching: string) { await lat(500, 900); return { id, items, coaching } },
  async campaignAction(id: string, action: string) { await lat(400, 800); return { id, action } },
  async crossSearch(q: string) {
    await lat(700, 1200)
    return crossSearch(q)
  },
}

// ---------------------------------------------------------------- slots & cross-hospital search
export function slotsFor(doctorId: string, dayOffset: number): string[] {
  const seed = [...doctorId].reduce((s, c) => s + c.charCodeAt(0), 0) + dayOffset * 7
  const base = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '14:00', '14:30', '15:00', '15:30', '16:00']
  const out = base.filter((_, i) => (seed + i * 5) % 3 !== 0)
  if (dayOffset === 0) {
    const nowH = new Date().getHours() + new Date().getMinutes() / 60
    return out.filter((t) => Number(t.slice(0, 2)) + Number(t.slice(3)) / 60 > nowH + 0.5)
  }
  return out
}
const SPEC_WORDS: [RegExp, string[]][] = [
  [/cardi|heart/i, ['Cardiology']], [/paed|pediat|child|baby/i, ['Pediatrics', 'General Paediatrics', 'Neonatology', 'Child development']], [/ortho|bone|knee/i, ['Orthopedics']],
  [/eye|ophthal/i, ['Ophthalmology']], [/ent|ear|nose/i, ['ENT']], [/neuro|stroke/i, ['Neurology', 'Neuro rehabilitation']], [/gyn|obst|pregnan/i, ['Obstetrics & Gynecology', 'Obstetrics', 'Gynaecology']],
  [/kidney|nephro/i, ['Nephrology']], [/physician|medicine|general/i, ['Internal Medicine', 'Medicine']], [/diabet|endocr/i, ['Endocrinology']], [/derma|skin/i, ['Dermatology']],
]
export type SearchHit = { doctor: CcDoctor; hospital: NetworkHospital; day: number; slots: string[]; reasons: string[] }
export function crossSearch(q: string): { hits: SearchHit[]; parsed: string[] } {
  const parsed: string[] = []
  const specs = SPEC_WORDS.filter(([re]) => re.test(q)).flatMap(([, d]) => d)
  if (specs.length) parsed.push(`Specialty: ${[...new Set(specs)].slice(0, 2).join(' / ')}`)
  const day = /tomorrow/i.test(q) ? 1 : /today/i.test(q) ? 0 : /day after/i.test(q) ? 2 : 1
  parsed.push(`Day: ${day === 0 ? 'today' : day === 1 ? 'tomorrow' : 'day after tomorrow'}`)
  const langs = (['Nepali', 'Hindi', 'English', 'Bengali', 'Arabic', 'Marathi', 'Malayalam'] as const).filter((l) => new RegExp(l, 'i').test(q))
  if (langs.length) parsed.push(`Language: ${langs.join(', ')}`)
  const cities = [...new Set(NETWORK.map((h) => h.city))].filter((c) => new RegExp(c, 'i').test(q))
  if (cities.length) parsed.push(`City: ${cities.join(' or ')}`)
  const hits: SearchHit[] = []
  for (const h of LIVE) {
    if (cities.length && !cities.includes(h.city)) continue
    for (const d of PROFILES[h.id].doctors) {
      if (specs.length && !specs.includes(d.department)) continue
      if (langs.length && !langs.every((l) => d.languages.includes(l))) continue
      const slots = slotsFor(d.id, day)
      if (!slots.length) continue
      const reasons = [d.department, ...langs.map((l) => `Speaks ${l}`), h.city]
      hits.push({ doctor: d, hospital: h, day, slots: slots.slice(0, 5), reasons })
    }
  }
  return { hits: hits.slice(0, 12), parsed }
}
export function slotIso(dayOffset: number, hhmm: string) { return at(dayOffset, hhmm) }
