// Booking helpers shared by the agent desk and "Book for any hospital".
// Meridian (h-meridian) books through the real fake backend so the appointment
// appears in Meridian's own Schedule; other hospitals use the call-centre mock.
import { api } from '../../../lib/api'
import type { Mode } from '../../../lib/data'
import { ccApi, fee, slotIso, type CcDoctor } from '../../../lib/mock/callcentre'
import { hospitalById } from '../../../lib/mock/network'
import { fmtDate, fmtTime } from '../../../lib/utils'

export type BookResult = { ref: string; start: string; inSchedule: boolean; hospitalId: string; doctor: CcDoctor; mode: Mode; pay: 'later' | 'link'; patientName: string }

export async function bookAppointment(p: { hospitalId: string; doctor: CcDoctor; apiPatientId?: string; patientName: string; day: number; slot: string; mode: Mode; pay: 'later' | 'link'; reason: string }): Promise<BookResult> {
  const start = slotIso(p.day, p.slot)
  if (p.hospitalId === 'h-meridian') {
    const a = await api.book({
      patientId: p.apiPatientId ?? 'u1', providerId: p.doctor.id, start, duration: p.mode === 'in-person' ? 30 : 20, mode: p.mode,
      reason: p.reason || 'Booked via SOH contact centre', service: p.mode === 'video' ? 'Video consultation' : p.mode === 'text' ? 'Text consultation' : 'Follow-up consultation',
      fee: p.doctor.fee, paid: false,
    })
    return { ref: a.id.toUpperCase(), start, inSchedule: true, hospitalId: p.hospitalId, doctor: p.doctor, mode: p.mode, pay: p.pay, patientName: p.patientName }
  }
  const r = await ccApi.bookOther({ hospitalId: p.hospitalId, doctorId: p.doctor.id, patient: p.patientName, start, mode: p.mode, pay: p.pay })
  return { ref: r.id, start, inSchedule: false, hospitalId: p.hospitalId, doctor: p.doctor, mode: p.mode, pay: p.pay, patientName: p.patientName }
}

const MODE_NE: Record<Mode, string> = { 'in-person': 'अस्पतालमा', video: 'भिडियो परामर्श', text: 'टेक्स्ट परामर्श' }
const MODE_HI: Record<Mode, string> = { 'in-person': 'अस्पताल में', video: 'वीडियो परामर्श', text: 'टेक्स्ट परामर्श' }

/** Confirmation SMS in the patient's language. */
export function smsPreview(lang: string, r: BookResult) {
  const h = hospitalById(r.hospitalId)!
  const when = `${fmtDate(r.start, { day: 'numeric', month: 'short' })} ${fmtTime(r.start)}`
  const link = `soh.health/p/${r.ref.toLowerCase()}`
  const pay = r.pay === 'link' ? ` Pay ${fee(h, r.doctor.fee)}: ${link}/pay` : ''
  if (/nep|नेपा/i.test(lang))
    return `${h.short}: ${r.patientName.split(' ')[0]} ज्यू, ${r.doctor.name} सँग ${when} मा ${MODE_NE[r.mode]} अपोइन्टमेन्ट पक्का भयो। Ref ${r.ref}।${r.pay === 'link' ? ` शुल्क ${fee(h, r.doctor.fee)} तिर्न: ${link}/pay` : ' शुल्क काउन्टरमा तिर्न सकिन्छ।'} परिवर्तन: ${h.did}`
  if (/hin|हिन्/i.test(lang))
    return `${h.short}: ${r.patientName.split(' ')[0]} जी, ${r.doctor.name} के साथ ${when} को ${MODE_HI[r.mode]} अपॉइंटमेंट पक्का है। Ref ${r.ref}।${r.pay === 'link' ? ` शुल्क ${fee(h, r.doctor.fee)} भुगतान: ${link}/pay` : ' शुल्क काउंटर पर दें।'} बदलाव हेतु: ${h.did}`
  return `${h.short}: Dear ${r.patientName.split(' ')[0]}, your ${r.mode === 'in-person' ? 'visit' : r.mode + ' consult'} with ${r.doctor.name} is confirmed for ${when}. Ref ${r.ref}.${pay || ' Pay at the counter.'} To change, call ${h.did}.`
}
