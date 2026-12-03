// Fake backend. Every call returns a Promise with realistic latency and works on
// an in-memory copy of the demo dataset, so writes persist for the session.
// Swap this module for real HTTP calls later — the signatures are the contract.

import * as D from './data'
import { sleep } from './utils'
import { slotsAt, type PracticeLocation } from './mock/practiceLocations'

const db = {
  providers: structuredClone(D.PROVIDERS),
  patients: structuredClone(D.PATIENTS),
  appointments: structuredClone(D.APPOINTMENTS),
  consults: structuredClone(D.TEXT_CONSULTS),
  referrals: structuredClone(D.REFERRALS),
  invoices: structuredClone(D.INVOICES),
  orders: structuredClone(D.ORDERS),
  audit: structuredClone(D.AUDIT),
  notifications: structuredClone(D.NOTIFICATIONS),
  alerts: structuredClone(D.RPM_ALERTS),
  plans: structuredClone(D.PLANS),
  team: structuredClone(D.TEAM),
  notes: structuredClone(D.NOTES) as (typeof D.NOTES[number] & { soap?: Record<string, string>; codes?: string[] })[],
  dependents: [
    { id: 'dep1', name: 'Kamala Shrestha', relation: 'Spouse', age: 54, nhid: '91-4421-7782-0201' },
    { id: 'dep2', name: 'Aarohi Shrestha', relation: 'Daughter', age: 19, nhid: '' },
  ],
}

const lat = (min = 280, max = 750) => sleep(min + Math.random() * (max - min))
const id = (p: string) => `${p}${Math.random().toString(36).slice(2, 8)}`
const clone = <T,>(v: T): T => structuredClone(v)

// Who is acting right now, so the audit trail names the signed-in user, not a fixed one.
const ACTORS: Record<string, [string, string, string]> = {
  superadmin: ['Priya Nair (Arclight, vendor)', 'Vendor super-admin', '52.66.14.201'],
  operator: ['Rohan Shrestha (Second Option Health)', 'Network operator', '103.69.124.10'],
  management: ['Dr. Sarita Koirala', 'Management', '10.12.1.4'],
  provider: ['Dr. Ananya Sharma', 'Provider', '10.12.4.22'],
  admin: ['Anil Basnet', 'Practice Admin', '10.12.1.8'],
  team: ['Grace Thomas', 'Team User', '10.12.4.31'],
  concierge: ['Sunita Maharjan', 'Concierge', '10.12.6.14'],
  lab: ['Rina Tamang (Precision Labs)', 'Reference laboratory', '202.51.74.18'],
  pharmacy: ['Bishnu Karki (Sagarmatha Pharmacy)', 'Partner pharmacy', '202.51.80.41'],
  patient: ['Rajesh Kumar Shrestha', 'Patient', '27.34.18.102'],
  family: ['Kamala Shrestha', 'Family manager', '27.34.18.102'],
  guest: ['Dr. Nikhil Batra', 'Guest', '103.10.28.7'],
}
function currentActor() {
  let r = 'provider'
  try { r = sessionStorage.getItem('soh.role') || 'provider' } catch { /* ignore */ }
  const [actor, role, ip] = ACTORS[r] ?? ACTORS.provider
  return { actor, role, ip }
}

function log(action: string, resource: string, extra: Partial<D.AuditEvent> = {}) {
  db.audit.unshift({ id: id('ev'), at: new Date().toISOString(), outcome: 'viewed', ...currentActor(), action, resource, ...extra } as D.AuditEvent)
}

export const api = {
  // ---- session ----
  async signIn(email: string, _password: string) {
    await lat(700, 1100)
    return { ok: true, email, requires2fa: true }
  },
  async verifyOtp(code: string) {
    await lat(500, 900)
    if (code.length !== 6) throw new Error('Enter the 6-digit code')
    return { ok: true }
  },

  // ---- shell ----
  /** Live counts for the sidebar badges. Synchronous reads of the in-memory store. */
  navCounts() {
    const today = new Date().toDateString()
    return {
      video: db.appointments.filter((a) => a.providerId === 'p1' && new Date(a.start).toDateString() === today && (a.status === 'waiting' || a.status === 'checked-in')).length,
      messages: db.consults.filter((c) => c.status !== 'closed' && c.unread > 0).length,
      monitoring: db.alerts.filter((a) => a.severity === 'critical').length,
    }
  },

  // ---- dashboard ----
  async dashboard() {
    await lat()
    const today = new Date().toDateString()
    const todays = db.appointments.filter((a) => new Date(a.start).toDateString() === today && a.providerId === 'p1')
    // The doctor's home shows only patients under Dr. Sharma's care.
    const mine = api.careTeamIds('p1')
    const alerts = db.alerts.filter((a) => mine.has(a.patientId))
    const consults = db.consults.filter((c) => c.providerId === 'p1' && c.status !== 'closed')
    return {
      todays: clone(todays.sort((a, b) => a.start.localeCompare(b.start))),
      kpis: {
        patientsToday: todays.length,
        waiting: todays.filter((a) => a.status === 'waiting' || a.status === 'checked-in').length,
        openConsults: consults.length,
        criticalAlerts: alerts.filter((a) => a.severity === 'critical').length,
        notesTimeSaved: 142,
        revenueMtd: 28200000, // matches Executive insights net MTD
        nps: 72,
        aiAcceptance: 0.87,
      },
      alerts: clone(alerts.slice(0, 4)),
      consults: clone(consults),
      referrals: clone(db.referrals.filter((r) => r.stage !== 'completed' && mine.has(r.patientId)).slice(0, 4)),
    }
  },

  // ---- providers ----
  async providers(q?: { search?: string; dept?: string; mode?: string }) {
    await lat()
    let r = db.providers
    if (q?.search) r = r.filter((p) => (p.name + p.specialty + p.department).toLowerCase().includes(q.search!.toLowerCase()))
    if (q?.dept) r = r.filter((p) => p.department === q.dept)
    if (q?.mode) r = r.filter((p) => p.modes.includes(q.mode as D.Mode))
    return clone(r)
  },
  async provider(pid: string) {
    await lat()
    return clone(db.providers.find((p) => p.id === pid)!)
  },
  async slots(_pid: string, dayOffset: number) {
    await lat(200, 450)
    const base = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00']
    return base.map((t, i) => ({ time: t, available: (i * 7 + dayOffset * 3) % 5 !== 0 }))
  },

  /**
   * Bookable times at one of the doctor's practice locations: that location's
   * own session hours and slot length, minus times already booked with the doctor.
   */
  async locationSlots(loc: PracticeLocation, dayOffset: number, providerId: string) {
    await lat(200, 450)
    const day = new Date(D.at(dayOffset, '12:00')).toDateString()
    const booked = new Set(
      db.appointments
        .filter((a) => a.providerId === providerId && a.status !== 'cancelled' && new Date(a.start).toDateString() === day)
        .map((a) => new Date(a.start).toTimeString().slice(0, 5)),
    )
    return slotsAt(loc, dayOffset).map((s) => ({ ...s, available: s.available && !booked.has(s.time) }))
  },

  // ---- patients ----
  async patients(q?: { search?: string; category?: string; risk?: string }) {
    await lat()
    let r = db.patients
    if (q?.search) r = r.filter((p) => (p.name + p.mrn + p.phone + p.email).toLowerCase().includes(q.search!.toLowerCase()))
    if (q?.category) r = r.filter((p) => p.category === q.category)
    if (q?.risk) r = r.filter((p) => p.risk === q.risk)
    return clone(r)
  },
  /**
   * Patients a clinician has a treating relationship with: registered to them, or
   * with an appointment, text consult or referral from them. Doctors see only
   * these. Synchronous read of the live store, so new bookings count at once.
   */
  careTeamIds(providerId: string) {
    const ids = new Set<string>()
    db.patients.forEach((p) => { if (p.provider === providerId) ids.add(p.id) })
    db.appointments.forEach((a) => { if (a.providerId === providerId) ids.add(a.patientId) })
    db.consults.forEach((c) => { if (c.providerId === providerId) ids.add(c.patientId) })
    db.referrals.forEach((r) => { if (r.from === providerId) ids.add(r.patientId) })
    return ids
  },
  async patient(pid: string) {
    await lat()
    log('Viewed patient chart', `Patient · ${db.patients.find((p) => p.id === pid)?.name}`)
    return clone(db.patients.find((p) => p.id === pid)!)
  },
  async createPatient(p: Partial<D.Patient>) {
    await lat(600, 1000)
    const np: D.Patient = {
      id: id('u'), mrn: `MRN-${204800 + db.patients.length}`, name: p.name ?? 'New patient', age: p.age ?? 30, sex: p.sex ?? 'F',
      phone: p.phone ?? '', email: p.email ?? '', city: p.city ?? 'Kathmandu', category: p.category ?? 'General', provider: p.provider ?? 'p6',
      conditions: [], allergies: [], lastVisit: new Date().toISOString(), risk: 'low', rpm: false, status: 'active', blood: '—', avatar: '',
    }
    db.patients.unshift(np)
    return clone(np)
  },
  async bulkImport(rows: number) {
    await lat(1400, 2200)
    return { imported: rows - 2, skipped: 2, errors: ['Row 14: invalid phone number', 'Row 31: duplicate email'] }
  },
  async updatePatient(pid: string, patch: Partial<D.Patient>) {
    await lat()
    const p = db.patients.find((x) => x.id === pid)!
    Object.assign(p, patch)
    return clone(p)
  },
  async patientRecords(pid: string) {
    await lat()
    return clone({
      // Strictly this patient's data. Documents in the demo set belong to Rajesh (u1).
      notes: db.notes.filter((n) => n.patientId === pid).sort((a, b) => b.date.localeCompare(a.date)),
      prescriptions: D.PRESCRIPTIONS.filter((r) => r.patientId === pid),
      labs: D.LABS.filter((l) => l.patientId === pid),
      documents: pid === 'u1' ? D.DOCUMENTS : [],
      appointments: db.appointments.filter((a) => a.patientId === pid).sort((a, b) => b.start.localeCompare(a.start)),
      invoices: db.invoices.filter((i) => i.patientId === pid),
      referrals: db.referrals.filter((r) => r.patientId === pid),
    })
  },
  async dependents() {
    await lat()
    return clone(db.dependents)
  },
  async addDependent(d: { name: string; relation: string; age: number }) {
    await lat(500, 900)
    const nd = { id: id('dep'), nhid: '', ...d }
    db.dependents.push(nd)
    return clone(nd)
  },

  // ---- appointments ----
  async appointments(q?: { providerId?: string; patientId?: string; from?: number; to?: number }) {
    await lat()
    let r = db.appointments
    if (q?.providerId) r = r.filter((a) => a.providerId === q.providerId)
    if (q?.patientId) r = r.filter((a) => a.patientId === q.patientId)
    return clone(r.sort((a, b) => a.start.localeCompare(b.start)))
  },
  async book(a: Omit<D.Appointment, 'id' | 'status' | 'paid'> & { paid?: boolean }) {
    await lat(900, 1400)
    const na: D.Appointment = { ...a, id: id('a'), status: 'scheduled', paid: a.paid ?? true }
    db.appointments.push(na)
    return clone(na)
  },
  async updateAppointment(aid: string, patch: Partial<D.Appointment>) {
    await lat()
    const a = db.appointments.find((x) => x.id === aid)!
    Object.assign(a, patch)
    return clone(a)
  },

  // ---- video ----
  async joinCall(_aid: string) {
    await lat(900, 1500)
    return { room: 'mer-' + Math.random().toString(36).slice(2, 7), turn: 'turn-ap-south-1', quality: 'HD 720p' }
  },
  async generateSoap(_aid: string) {
    await lat(2200, 3000)
    log('Generated AI SOAP note', 'Encounter · Rajesh K. Shrestha', { ai: true, model: 'Scribe v3.2', outcome: 'viewed' })
    return clone({ soap: D.SOAP_DRAFT, icd: D.ICD10, cpt: D.CPT })
  },
  async signNote(aid: string, accepted: { icd: string[]; cpt: string[] }, soap?: Record<string, string>) {
    await lat(800, 1200)
    const appt = db.appointments.find((a) => a.id === aid)
    const pid = appt?.patientId ?? 'u1'
    const pname = db.patients.find((p) => p.id === pid)?.name ?? 'Rajesh K. Shrestha'
    const signedAt = new Date().toISOString()
    // The signed note lands in the chart and the patient's records straight away.
    db.notes.unshift({ id: id('n'), patientId: pid, date: signedAt, provider: appt?.providerId ?? 'p1', type: 'SOAP note', title: appt?.reason || 'Video consultation', ai: true, signed: true, soap: soap ?? { ...D.SOAP_DRAFT }, codes: [...accepted.icd, ...accepted.cpt] } as typeof db.notes[number])
    log(`Signed SOAP note with ${accepted.icd.length} ICD-10 and ${accepted.cpt.length} CPT codes`, `Encounter · ${pname}`, { ai: true, model: 'Scribe v3.2', outcome: 'signed' })
    return { ok: true, signedAt }
  },
  async icdSearch(q: string) {
    await lat(150, 300)
    return D.ICD_SEARCH.filter(([c, l]) => (c + l).toLowerCase().includes(q.toLowerCase())).map(([code, label]) => ({ code, label }))
  },

  // ---- text consults ----
  async consults() {
    await lat()
    return clone(db.consults.sort((a, b) => b.updated.localeCompare(a.updated)))
  },
  async sendMessage(cid: string, text: string, fromAi = false) {
    await lat(400, 700)
    const c = db.consults.find((x) => x.id === cid)!
    const m = { from: 'provider' as const, text, at: new Date().toISOString() }
    c.messages.push(m)
    c.updated = m.at
    c.unread = 0
    c.aiDraft = undefined
    if (fromAi) log('Sent AI-drafted reply after review', `Text consult ${cid}`, { ai: true, model: 'Reply v2.0', outcome: 'accepted' })
    return clone(c)
  },
  async regenerateDraft(cid: string) {
    await lat(1200, 1800)
    const c = db.consults.find((x) => x.id === cid)!
    const drafts = [
      'Thank you for the update. Based on what you have shared, I would like to adjust your plan slightly — please see the instructions below and log your readings daily in the app so I can review them.',
      'Thanks for letting me know. This is not unusual, but I want to be careful. Could you share a photo and your latest readings? If symptoms worsen before then, please visit the emergency department.',
    ]
    c.aiDraft = drafts[Math.floor(Math.random() * drafts.length)]
    return c.aiDraft
  },
  async setConsultStatus(cid: string, status: D.TextConsult['status']) {
    await lat()
    const c = db.consults.find((x) => x.id === cid)!
    c.status = status
    c.messages.push({ from: 'system', text: status === 'closed' ? 'Consultation closed by provider' : 'Response requested from patient · reminder in 24h', at: new Date().toISOString() })
    return clone(c)
  },

  // ---- RPM ----
  async rpmOverview() {
    await lat()
    return clone({ alerts: db.alerts, enrolled: db.patients.filter((p) => p.rpm), devicesOnline: 1462, adherence: 0.86 })
  },
  async rpmPatient(pid: string) {
    await lat()
    return clone(D.rpmFor(pid))
  },
  async acknowledgeAlert(aid: string, note: string) {
    await lat()
    db.alerts = db.alerts.filter((a) => a.id !== aid)
    log(`Acknowledged RPM alert: ${note || 'no note'}`, `Alert ${aid}`)
    return { ok: true }
  },
  async trackerLibrary() {
    await lat(200, 400)
    return D.TRACKER_LIBRARY
  },

  // ---- referrals ----
  async referrals() {
    await lat()
    return clone(db.referrals)
  },
  async moveReferral(rid: string, stage: D.Referral['stage']) {
    await lat(300, 600)
    const r = db.referrals.find((x) => x.id === rid)!
    r.stage = stage
    const idx = { requested: 1, scheduled: 3, 'in-care': 4, completed: 5 }[stage]
    r.steps.forEach((s, i) => { s.done = i < idx; if (s.done && !s.at) s.at = new Date().toISOString() })
    return clone(r)
  },
  async createReferral(r: Partial<D.Referral>) {
    await lat(700, 1100)
    const nr: D.Referral = {
      id: id('rf'), patientId: r.patientId ?? 'u1', from: 'p1', to: r.to ?? '', facility: r.facility ?? '', specialty: r.specialty ?? '', reason: r.reason ?? '',
      stage: 'requested', urgency: r.urgency ?? 'routine', created: new Date().toISOString(), coordinator: 'Unassigned',
      steps: [{ label: 'Referral created', at: new Date().toISOString(), done: true }, { label: 'Records shared', done: false }, { label: 'Appointment confirmed', done: false }, { label: 'Patient seen', done: false }, { label: 'Outcome received', done: false }],
    }
    db.referrals.unshift(nr)
    return clone(nr)
  },

  // ---- billing ----
  async invoices(q?: { patientId?: string; status?: string }) {
    await lat()
    let r = db.invoices
    if (q?.patientId) r = r.filter((i) => i.patientId === q.patientId)
    if (q?.status) r = r.filter((i) => i.status === q.status)
    return clone(r)
  },
  async pay(invId: string, method: string) {
    await lat(1500, 2200)
    const inv = db.invoices.find((i) => i.id === invId)!
    inv.status = 'paid'
    inv.method = method
    return clone(inv)
  },
  async refund(invId: string) {
    await lat(900, 1300)
    const inv = db.invoices.find((i) => i.id === invId)!
    inv.status = 'refunded'
    return clone(inv)
  },
  async recordOfflinePayment(invId: string, method: string) {
    await lat()
    const inv = db.invoices.find((i) => i.id === invId)!
    inv.status = 'paid'
    inv.method = method
    inv.gateway = 'Offline'
    return clone(inv)
  },
  async revenue() {
    await lat()
    return clone(D.REVENUE_TREND)
  },

  // ---- orders ----
  async orders(kind?: 'pharmacy' | 'lab') {
    await lat()
    return clone(kind ? db.orders.filter((o) => o.kind === kind) : db.orders)
  },
  async placeOrder(o: Omit<D.Order, 'id' | 'created' | 'status'>) {
    await lat(1000, 1500)
    const no: D.Order = { ...o, id: (o.kind === 'lab' ? 'LB-' : 'PH-') + Math.floor(44000 + Math.random() * 50000), created: new Date().toISOString(), status: 'placed' }
    db.orders.unshift(no)
    return clone(no)
  },
  async partners() {
    await lat()
    return clone(D.PARTNERS)
  },

  // ---- memberships ----
  async plans() {
    await lat()
    return clone(db.plans)
  },
  async savePlan(p: (typeof D.PLANS)[number]) {
    await lat(600, 1000)
    const i = db.plans.findIndex((x) => x.id === p.id)
    if (i >= 0) db.plans[i] = p
    else db.plans.push({ ...p, id: id('m') })
    return clone(db.plans)
  },

  // ---- team & org ----
  async team() {
    await lat()
    return clone(db.team)
  },
  async invite(member: { name: string; email: string; role: string; dept: string }) {
    await lat(700, 1000)
    db.team.push({ ...member, twofa: false, status: 'invited', last: '' })
    return clone(db.team)
  },
  async saveSettings(section: string, _values: unknown) {
    await lat(600, 1000)
    log(`Updated ${section} settings`, 'Organisation settings', { actor: 'Anil Basnet', role: 'Practice admin', outcome: 'modified' })
    return { ok: true, savedAt: new Date().toISOString() }
  },

  // ---- audit ----
  async outsideCareDenied(actor: string, role: string, resource: string) {
    await lat(100, 200)
    log('Access denied (patient not under this clinician’s care)', resource, { actor, role, outcome: 'rejected' })
    return { ok: true }
  },
  async accessDenied(actor: string, role: string, resource: string) {
    await lat(100, 200)
    log('Access denied (role-based permission)', resource, { actor, role, outcome: 'rejected' })
    return { ok: true }
  },
  async audit(q?: { aiOnly?: boolean }) {
    await lat()
    return clone(q?.aiOnly ? db.audit.filter((a) => a.ai) : db.audit)
  },

  // ---- notifications ----
  async notifications() {
    await lat(200, 400)
    return clone(db.notifications)
  },
  async markAllRead() {
    await lat(200, 300)
    db.notifications.forEach((n) => (n.unread = false))
    return clone(db.notifications)
  },

  // ---- NHID ----
  async linkNhid(pid: string, nhid: string) {
    await lat(1500, 2200)
    const p = db.patients.find((x) => x.id === pid)
    if (p) p.nhid = nhid
    log('Linked National Health ID', `Patient · ${p?.name ?? pid}`, { outcome: 'modified' })
    return { ok: true, facilitiesFound: 3, records: 11 }
  },
  async nhidShare(_pid: string, items: string[], facility: string) {
    await lat(1200, 1800)
    log(`Shared ${items.length} records via National Health ID`, `Consent · ${facility}`, { outcome: 'shared' })
    return { ok: true, consentId: 'CNS-' + Math.floor(Math.random() * 900000 + 100000) }
  },

  // ---- AI (patient & knowledge) ----
  async symptomCheck(answers: Record<string, string>) {
    await lat(2000, 2800)
    const chest = Object.values(answers).join(' ').toLowerCase().includes('chest')
    return chest
      ? { urgency: 'emergency' as const, title: 'Seek emergency care now', summary: 'Chest pain with breathlessness can be a sign of a serious heart condition.', conditions: [{ name: 'Acute coronary syndrome', likelihood: 0.42 }, { name: 'Heart failure exacerbation', likelihood: 0.31 }, { name: 'Anxiety / panic attack', likelihood: 0.12 }], next: ['Call emergency services or go to the nearest emergency department', 'Do not drive yourself', 'Follow the emergency dispatcher’s instructions. Do not take any new medicine unless they advise it'] }
      : { urgency: 'consult' as const, title: 'Book a consultation within 24 hours', summary: 'Your symptoms are most consistent with a self-limiting viral illness, but a clinician should review them.', conditions: [{ name: 'Viral upper respiratory infection', likelihood: 0.58 }, { name: 'Allergic rhinitis', likelihood: 0.21 }, { name: 'Acute sinusitis', likelihood: 0.13 }], next: ['Video consultation with Internal Medicine (next slot 14:45 today)', 'Rest, fluids, paracetamol for fever', 'Return if breathing difficulty or fever > 3 days'] }
  },
  async explainReport(_docId: string) {
    await lat(1800, 2500)
    return {
      summary: 'Most of your results are in the healthy range. Two values need attention: your average blood sugar (HbA1c 7.4%) is slightly above target, and NT-proBNP — a marker of heart strain — is raised, which your cardiologist is already monitoring.',
      items: [
        { name: 'HbA1c 7.4%', plain: 'Your average sugar over the last 3 months. Target for you is under 7%. Small diet and activity changes can bring this down.', flag: 'high' },
        { name: 'NT-proBNP 640', plain: 'Released when the heart works harder. Raised in heart failure. Your doctor uses it to track how your treatment is working.', flag: 'high' },
        { name: 'Kidney function normal', plain: 'Creatinine and eGFR show your kidneys are filtering well — important because some heart medicines affect them.', flag: 'normal' },
      ],
    }
  },
  async analyzeImage(_kind: 'skin' | 'oral') {
    await lat(2200, 3000)
    return { findings: [{ label: 'Eczematous dermatitis', confidence: 0.78 }, { label: 'Contact dermatitis', confidence: 0.14 }, { label: 'Tinea corporis', confidence: 0.05 }], advice: 'Likely a non-urgent inflammatory skin condition. A dermatologist can confirm and prescribe treatment.', urgency: 'routine' }
  },
  async cameraVitals() {
    await lat(400, 600)
    return { heartRate: 76, respiratoryRate: 15, spo2: 97, stress: 'Low', confidence: 0.82 }
  },
  async askKnowledge(q: string) {
    await lat(1500, 2400)
    const ql = q.toLowerCase()
    if (ql.includes('furosemide') || ql.includes('heart failure') || ql.includes('diuretic'))
      return { answer: 'Per the Meridian Heart Failure Pathway (v4, 2025), for acute-on-chronic decompensation managed as outpatient: double the oral loop-diuretic dose for 3–5 days, check renal function and potassium within 48–72 hours, and arrange review within 72 hours. Escalate to admission if SpO₂ < 92%, dyspnea at rest, or creatinine rise > 0.3 mg/dL.', sources: [{ title: 'Heart Failure Outpatient Pathway v4', section: '§3.2 Diuretic escalation', page: 12 }, { title: 'RPM Escalation SOP', section: 'Weight-gain thresholds', page: 3 }] }
    return { answer: 'Based on Meridian\'s internal guidelines, the recommended approach is documented in the relevant clinical pathway. Key points: confirm indications, check contraindications in the patient record, document shared decision-making, and follow the escalation thresholds listed in the SOP.', sources: [{ title: 'Clinical Governance Handbook 2025', section: '§1.4', page: 8 }, { title: 'Medication Safety Policy', section: 'High-alert medicines', page: 21 }] }
  },
  async coachTip() {
    await lat(800, 1200)
    return 'Your resting heart rate rose by 10 bpm this week and your steps dropped. This often happens with extra fluid. Keep weighing yourself every morning and try a gentle 15-minute walk after lunch — your care team has been notified.'
  },
  async reportsSummary() {
    await lat()
    return {
      registrations: Array.from({ length: 12 }, (_, i) => ({ week: `W${i + 1}`, self: 120 + i * 14 + (i % 3) * 20, assisted: 60 + i * 5, bulk: i % 4 === 0 ? 240 : 0 })),
      videoQuality: { calls: 3482, avgDuration: '14m 20s', dropRate: 0.6, satisfaction: 4.8 },
      discounts: [{ name: 'Membership — Heart Care Plus', uses: 412, value: 218000 }, { name: 'Senior citizen 15%', uses: 980, value: 356000 }, { name: 'Corporate — TechCorp', uses: 233, value: 140000 }, { name: 'Festival offer', uses: 156, value: 62400 }],
    }
  },
}

export type Api = typeof api
