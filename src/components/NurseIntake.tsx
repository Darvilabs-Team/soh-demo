// The nurse's intake as the doctor receives it, and the rules for what the
// nurse must record before sending it. Used by the nurse's intake room, the
// doctor's call room and the video lobby.

import { AlertTriangle, CheckCircle2, Paperclip } from './icons'
import { cn } from '../lib/utils'
import type * as V from '../lib/mock/videoVisits'

const num = (s: string) => (s.trim() === '' ? NaN : Number(s))
const inRange = (s: string, lo: number, hi: number) => { const n = num(s); return !Number.isNaN(n) && n >= lo && n <= hi }

export function missingForDoctor(i: V.NurseIntake) {
  const m: string[] = []
  if (!i.complaint.trim()) m.push('Reason for visit')
  if (!/^\d{2,3}\s*\/\s*\d{2,3}$/.test(i.vitals.bp.trim())) m.push('Blood pressure')
  if (!inRange(i.vitals.hr, 25, 250)) m.push('Heart rate')
  if (!inRange(i.vitals.spo2, 50, 100)) m.push('SpO₂')
  if (i.vitals.temp.trim() && !inRange(i.vitals.temp, 33, 43)) m.push('Temperature (33–43 °C)')
  if (i.vitals.weight.trim() && !inRange(i.vitals.weight, 1, 350)) m.push('Weight')
  if (i.vitals.rr.trim() && !inRange(i.vitals.rr, 4, 60)) m.push('Breathing rate')
  if (!i.medsReviewed) m.push('Medicines reviewed')
  if (!i.allergiesConfirmed) m.push('Allergies confirmed')
  return m
}

type Flag = 'high' | 'low' | undefined
export function vitalFlag(k: keyof V.VisitVitals, v: string): Flag {
  if (!v.trim()) return undefined
  if (k === 'bp') {
    const [s, d] = v.split('/').map((x) => Number(x.trim()))
    if (!s || !d) return undefined
    return s >= 140 || d >= 90 ? 'high' : s < 90 ? 'low' : undefined
  }
  const n = Number(v)
  if (Number.isNaN(n)) return undefined
  if (k === 'hr') return n > 100 ? 'high' : n < 50 ? 'low' : undefined
  if (k === 'spo2') return n < 95 ? 'low' : undefined
  if (k === 'temp') return n >= 37.8 ? 'high' : n < 35.5 ? 'low' : undefined
  if (k === 'rr') return n > 20 ? 'high' : n < 10 ? 'low' : undefined
  return undefined
}

export const VITAL_FIELDS: { k: keyof V.VisitVitals; label: string; short: string; unit: string; placeholder: string; mode: 'numeric' | 'decimal' | 'text' }[] = [
  { k: 'bp', short: 'BP', label: 'Blood pressure', unit: 'mmHg', placeholder: '120/80', mode: 'text' },
  { k: 'hr', short: 'Pulse', label: 'Heart rate', unit: 'bpm', placeholder: '72', mode: 'numeric' },
  { k: 'spo2', short: 'SpO₂', label: 'SpO₂', unit: '%', placeholder: '98', mode: 'numeric' },
  { k: 'weight', short: 'Weight', label: 'Weight', unit: 'kg', placeholder: '70.0', mode: 'decimal' },
  { k: 'temp', short: 'Temp', label: 'Temperature', unit: '°C', placeholder: '36.8', mode: 'decimal' },
  { k: 'rr', short: 'Resp. rate', label: 'Breathing rate', unit: '/min', placeholder: '16', mode: 'numeric' },
]

/** The read-only intake once it has gone to the doctor. Also shown to the doctor in the call. */
export function IntakeSummary({ intake, compact }: { intake: V.NurseIntake; compact?: boolean }) {
  return (
    <div className="space-y-4">
      <section>
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-1.5">Reason for visit</div>
        <p className="text-[13.5px] font-medium leading-snug">{intake.complaint}</p>
        {intake.symptoms.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{intake.symptoms.map((s) => <span key={s} className="text-[12px] px-2 py-0.5 rounded-md bg-stone-100 text-stone-700">{s}</span>)}</div>}
      </section>
      <section>
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-1.5">Vitals</div>
        <div className={cn('grid gap-1.5', compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3')}>
          {VITAL_FIELDS.filter((f) => intake.vitals[f.k].trim()).map((f) => {
            const flag = vitalFlag(f.k, intake.vitals[f.k])
            return (
              <div key={f.k} className="flex items-baseline justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-stone-50 border border-line/70 text-[12px]">
                <span className="text-muted truncate">{compact ? f.short : f.label}</span>
                <span className={cn('font-semibold tabular-nums whitespace-nowrap', flag === 'high' && 'text-rose-600', flag === 'low' && 'text-amber-600')}>{intake.vitals[f.k]} <span className="font-normal text-muted">{f.unit}</span></span>
              </div>
            )
          })}
        </div>
      </section>
      {intake.shared.length > 0 && (
        <section>
          <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-1.5">Shared by the patient</div>
          <ul className="space-y-1">{intake.shared.map((s) => <li key={s} className="flex items-center gap-2 text-[12.5px]"><Paperclip className="size-3.5 text-brand shrink-0" />{s}</li>)}</ul>
        </section>
      )}
      <section className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted">
        <span className="inline-flex items-center gap-1">{intake.medsReviewed ? <CheckCircle2 className="size-3.5 text-emerald-500" /> : <AlertTriangle className="size-3.5 text-amber-500" />} Medicines {intake.medsReviewed ? 'reviewed' : 'not reviewed'}</span>
        <span className="inline-flex items-center gap-1">{intake.allergiesConfirmed ? <CheckCircle2 className="size-3.5 text-emerald-500" /> : <AlertTriangle className="size-3.5 text-amber-500" />} Allergies {intake.allergiesConfirmed ? 'confirmed' : 'not confirmed'}</span>
      </section>
      {intake.notes.trim() && (
        <section>
          <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-1.5">Nurse's notes</div>
          <p className="text-[13px] leading-relaxed whitespace-pre-line">{intake.notes}</p>
        </section>
      )}
    </div>
  )
}

