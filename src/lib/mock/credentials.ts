// Provider credentialing and verification (SRS 3.27).
//
// Every provider carries four documents. Licences are checked against the
// Nepal Medical Council register (simulated primary-source verification), and
// a provider is only listed for booking once approved with nothing expired.

import { at, PROVIDERS } from '../data'
import { sleep } from '../utils'
import { pushAudit } from './auditx'
import { createStore } from './store'

const lat = (min = 400, max = 900) => sleep(min + Math.random() * (max - min))

export type DocKind = 'license' | 'registration' | 'specialty' | 'id'
export type DocState = 'verified' | 'pending' | 'failed' | 'expiring' | 'expired'
export interface CredDoc { id: string; kind: DocKind; label: string; number: string; issuer: string; issued: string; expires?: string; file: string; state: DocState; verifiedVia?: string; verifiedAt?: string; note?: string }
export type CredStatus = 'pending' | 'approved' | 'suspended' | 'expired'
export interface ProviderCred {
  id: string; name: string; specialty: string; dept: string; location: string; applied: string
  status: CredStatus; listed: boolean
  services: { video: boolean; inPerson: boolean; text: boolean; prescribe: boolean }
  docs: CredDoc[]; audit: { at: string; who: string; text: string }[]; reason?: string; reminderSentAt?: string
}
export const DOC_LABEL: Record<DocKind, string> = { license: 'Medical licence', registration: 'Council registration', specialty: 'Specialist certificate', id: 'Identity document' }

const days = (n: number) => at(n)
function docs(nmc: string, opts: { licExp?: number; specExp?: number; specialty: string; idState?: DocState; licState?: DocState; licNote?: string } = { specialty: '' }): CredDoc[] {
  const state = (exp?: number, s?: DocState): DocState => s ?? (exp === undefined ? 'verified' : exp < 0 ? 'expired' : exp < 60 ? 'expiring' : 'verified')
  return [
    { id: 'd1', kind: 'license', label: 'Nepal Medical Council licence', number: `NMC ${nmc}`, issuer: 'Nepal Medical Council', issued: days(-1800), expires: days(opts.licExp ?? (120 + (parseInt(nmc, 10) * 37) % 960)), file: `nmc-licence-${nmc}.pdf`, state: state(opts.licExp ?? (120 + (parseInt(nmc, 10) * 37) % 960), opts.licState), verifiedVia: opts.licState === 'pending' || opts.licState === 'failed' ? undefined : 'NMC online register', verifiedAt: opts.licState === 'pending' || opts.licState === 'failed' ? undefined : days(-30), note: opts.licNote },
    { id: 'd2', kind: 'registration', label: 'Registration number', number: `NMC-R-${nmc}`, issuer: 'Nepal Medical Council', issued: days(-3600), file: `registration-${nmc}.pdf`, state: 'verified', verifiedVia: 'NMC online register', verifiedAt: days(-30) },
    { id: 'd3', kind: 'specialty', label: opts.specialty, number: `SP-${nmc}-${nmc.length}`, issuer: 'Nepal Medical Council · Specialist register', issued: days(-2200), expires: opts.specExp !== undefined ? days(opts.specExp) : undefined, file: `specialist-${nmc}.pdf`, state: state(opts.specExp), verifiedVia: 'Specialist register', verifiedAt: days(-30) },
    { id: 'd4', kind: 'id', label: 'Citizenship certificate', number: `27-01-${nmc}`, issuer: 'District Administration Office', issued: days(-6000), file: `citizenship-${nmc}.jpg`, state: opts.idState ?? 'verified', verifiedVia: opts.idState === 'pending' ? undefined : 'Manual check · front desk', verifiedAt: opts.idState === 'pending' ? undefined : days(-200) },
  ]
}
const audit = (...a: [number, string, string][]) => a.map(([d, who, text]) => ({ at: days(d), who, text }))
const NMC: Record<string, string> = { p1: '11842', p2: '9921', p3: '10433', p4: '14210', p5: '8876', p6: '12077', p7: '7712', p8: '10988' }
function seed(): ProviderCred[] {
  const approved = PROVIDERS.map<ProviderCred>((p) => {
    const lic = p.id === 'p7' ? 18 : undefined
    const spec = p.id === 'p5' ? 45 : undefined
    return {
      id: p.id, name: p.name, specialty: p.specialty, dept: p.department, location: p.location, applied: days(-700), status: 'approved', listed: true,
      services: { video: p.modes.includes('video'), inPerson: p.modes.includes('in-person'), text: p.modes.includes('text'), prescribe: true },
      docs: docs(NMC[p.id], { licExp: lic, specExp: spec, specialty: `${p.department} specialist certificate` }),
      audit: audit([-700, 'Anil Basnet', 'Application received'], [-698, 'System', 'Licence verified against NMC register'], [-696, 'Anil Basnet', 'Approved and listed for booking'], ...(lic ? [[-1, 'System', `Renewal reminder sent · licence expires in ${lic} days`] as [number, string, string]] : [])),
      reminderSentAt: lic ? days(-1) : undefined,
    }
  })
  return [
    { id: 'c1', name: 'Dr. Prakash Adhikari', specialty: 'Gastroenterologist', dept: 'Gastroenterology', location: 'Meridian Central Campus', applied: days(-3), status: 'pending', listed: false,
      services: { video: false, inPerson: false, text: false, prescribe: false },
      docs: docs('15532', { specialty: 'DM Gastroenterology certificate', idState: 'pending' }),
      audit: audit([-3, 'Dr. Prakash Adhikari', 'Application submitted with 4 documents'], [-3, 'System', 'Licence verified against NMC register'], [-2, 'System', 'Specialist certificate verified']) },
    { id: 'c2', name: 'Dr. Shreya Bhandari', specialty: 'Consultant Psychiatrist', dept: 'Psychiatry', location: 'Meridian Lakeside Clinic', applied: days(-1), status: 'pending', listed: false,
      services: { video: false, inPerson: false, text: false, prescribe: false },
      docs: docs('16104', { specialty: 'MD Psychiatry certificate', licState: 'failed', licNote: 'Name on licence “Shreya B. Bhandari” differs from the register entry “Shreya Bhandari Joshi”. Upload a name-change document or ask the council to update the register.' }),
      audit: audit([-1, 'Dr. Shreya Bhandari', 'Application submitted with 4 documents'], [-1, 'System', 'Licence check failed · name does not match register']) },
    { id: 'c3', name: 'Dr. Sameer Khadka', specialty: 'General Surgeon', dept: 'General Surgery', location: 'Meridian Central Campus', applied: days(-900), status: 'expired', listed: false,
      services: { video: false, inPerson: false, text: false, prescribe: false },
      docs: docs('8340', { licExp: -6, specialty: 'MS General Surgery certificate' }),
      reason: 'Medical licence expired 6 days ago. Hidden from booking and prescribing disabled automatically.',
      audit: audit([-900, 'Anil Basnet', 'Approved and listed for booking'], [-36, 'System', 'Renewal reminder sent · 30 days'], [-13, 'System', 'Renewal reminder sent · 7 days'], [-6, 'System', 'Licence expired · hidden from booking, prescribing disabled']) },
    ...approved,
  ]
}
const store = createStore(seed())
export const useCredentials = () => store.use()

function log(id: string, text: string, who = 'Anil Basnet') {
  store.update((s) => { s.find((x) => x.id === id)!.audit.push({ at: new Date().toISOString(), who, text }) })
}
export async function verifyDoc(id: string, docId: string) {
  await sleep(1600)
  store.update((s) => {
    const d = s.find((x) => x.id === id)!.docs.find((x) => x.id === docId)!
    if (d.state === 'failed') return
    d.state = 'verified'; d.verifiedVia = d.kind === 'id' ? 'Manual check · admin' : 'NMC online register'; d.verifiedAt = new Date().toISOString()
  })
  const p = store.get().find((x) => x.id === id)!
  const d = p.docs.find((x) => x.id === docId)!
  log(id, d.state === 'verified' ? `${DOC_LABEL[d.kind]} verified (${d.verifiedVia})` : `${DOC_LABEL[d.kind]} verification failed again`, d.kind === 'id' ? 'Anil Basnet' : 'System')
  return d.state === 'verified'
}
export async function approveProvider(id: string) {
  await lat()
  store.update((s) => { const p = s.find((x) => x.id === id)!; p.status = 'approved'; p.listed = true; p.reason = undefined; p.services = { video: true, inPerson: true, text: true, prescribe: true } })
  log(id, 'Approved · listed for booking · all services enabled')
  pushAudit({ cat: 'admin', action: 'Provider credentials approved', resource: store.get().find((x) => x.id === id)!.name, outcome: 'accepted' })
}
export async function suspendProvider(id: string, reason: string) {
  await lat()
  store.update((s) => { const p = s.find((x) => x.id === id)!; p.status = 'suspended'; p.listed = false; p.reason = reason; p.services = { video: false, inPerson: false, text: false, prescribe: false } })
  log(id, `Suspended · ${reason}`)
  pushAudit({ cat: 'admin', action: 'Provider suspended', resource: store.get().find((x) => x.id === id)!.name, outcome: 'rejected', reason })
}
export async function reinstateProvider(id: string) {
  await lat()
  store.update((s) => { const p = s.find((x) => x.id === id)!; p.status = 'approved'; p.listed = true; p.reason = undefined; p.services = { video: true, inPerson: true, text: true, prescribe: true } })
  log(id, 'Reinstated and listed for booking')
}
export async function sendReminder(id: string) {
  await lat()
  store.update((s) => { s.find((x) => x.id === id)!.reminderSentAt = new Date().toISOString() })
  log(id, 'Renewal reminder sent · email, SMS and in-app', 'System')
}
export async function setService(id: string, key: keyof ProviderCred['services'], on: boolean) {
  await sleep(250)
  store.update((s) => { s.find((x) => x.id === id)!.services[key] = on })
  log(id, `${{ video: 'Video', inPerson: 'In-person', text: 'Text', prescribe: 'Prescribing' }[key]} ${on ? 'enabled' : 'restricted'}`)
}
export async function renewDoc(id: string, docId: string) {
  await sleep(1800)
  store.update((s) => {
    const p = s.find((x) => x.id === id)!
    const d = p.docs.find((x) => x.id === docId)!
    d.state = 'verified'; d.expires = at(1095); d.issued = new Date().toISOString(); d.verifiedVia = 'NMC online register'; d.verifiedAt = new Date().toISOString(); d.note = undefined
    if (p.status === 'expired' && p.docs.every((x) => x.state === 'verified')) { p.status = 'approved'; p.listed = true; p.reason = undefined; p.services = { video: true, inPerson: true, text: true, prescribe: true } }
  })
  log(id, 'Renewed licence uploaded and verified · valid 3 years')
}
export function daysUntil(iso?: string) { return iso ? Math.round((new Date(iso).getTime() - Date.now()) / 86400000) : undefined }
