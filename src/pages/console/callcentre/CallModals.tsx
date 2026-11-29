import { useEffect, useMemo, useState } from 'react'
import { ArrowRightLeft, CalendarCheck2, CalendarClock, Check, ClipboardList, CreditCard, Headset, MapPin, MessageCircle, MessageSquareText, PhoneForwarded, Send, ShieldCheck, Stethoscope, UserPlus, Users, Video } from '../../../components/icons'
import { Avatar, Badge, Button, Field, Input, Modal, Segmented, Select, Skeleton, StatusBadge, Textarea } from '../../../components/ui'
import { api } from '../../../lib/api'
import type { Appointment, Mode } from '../../../lib/data'
import { useToast } from '../../../lib/hooks'
import {
  AGENTS, LANG_SKILLS, PLAYBOOKS, PROFILES, TOPIC_SKILLS, ccApi, fee, slotIso, slotsFor, type CcDoctor, type CcPatient, type Skill,
} from '../../../lib/mock/callcentre'
import { hospitalById } from '../../../lib/mock/network'
import { cn, fmtDate, fmtTime } from '../../../lib/utils'
import { bookAppointment, smsPreview, type BookResult } from './booking'
import { HospitalTag } from './shared'

const dayLabel = (d: number) => (d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : new Date(Date.now() + d * 864e5).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }))
const MODE_LABEL: Record<Mode, string> = { 'in-person': 'In person', video: 'Video', text: 'Text' }
const perm = (hid: string, key: string) => PLAYBOOKS[hid]?.permissions.find((p) => p.key === key)?.allowed ?? false

// ---------------------------------------------------------------- book
export function BookModal({ open, onClose, hospitalId, caller, reason, preferDoctor, onBooked }: { open: boolean; onClose: () => void; hospitalId: string; caller?: CcPatient; reason?: string; preferDoctor?: string; onBooked: (r: BookResult) => void }) {
  const h = hospitalById(hospitalId)!
  const docs = PROFILES[hospitalId].doctors
  const [docId, setDocId] = useState<string>('')
  const [day, setDay] = useState(1)
  const [slot, setSlot] = useState('')
  const [mode, setMode] = useState<Mode>('in-person')
  const [pay, setPay] = useState<'later' | 'link'>('later')
  const [why, setWhy] = useState(reason ?? '')
  const [name, setName] = useState(caller?.name ?? '')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<BookResult | null>(null)
  const toast = useToast()
  useEffect(() => {
    if (!open) return
    setDocId(preferDoctor ?? docs[0]?.id ?? ''); setDay(1); setSlot(''); setMode('in-person'); setPay('later'); setWhy(reason ?? ''); setName(caller?.name ?? ''); setDone(null)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const doc = docs.find((d) => d.id === docId)
  const slots = doc ? slotsFor(doc.id, day) : []
  const payAllowed = perm(hospitalId, 'payments')
  const videoAllowed = perm(hospitalId, 'video')
  const submit = async () => {
    if (!doc || !slot || !name.trim()) return
    setBusy(true)
    try {
      const r = await bookAppointment({ hospitalId, doctor: doc, apiPatientId: caller?.apiPatientId, patientName: name.trim(), day, slot, mode, pay, reason: why })
      setDone(r); onBooked(r)
      toast.success(r.inSchedule ? `Booked ${r.ref} · now in ${h.short}'s schedule` : `Booked ${r.ref} at ${h.short}`)
    } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} size="lg" title={done ? 'Appointment confirmed' : `Book at ${h.short}`} subtitle={<HospitalTag h={h} full />}
      footer={done ? <Button onClick={onClose} icon={<Check className="size-4" />}>Done</Button> : <>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button loading={busy} disabled={!doc || !slot || !name.trim()} onClick={submit} icon={<CalendarCheck2 className="size-4" />}>Confirm booking</Button>
      </>}>
      {done ? <BookDone r={done} lang={caller?.language ?? 'English'} /> : (
        <div className="space-y-4">
          {!caller && <Field label="Patient name (new registration)"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name as on ID" /></Field>}
          {caller && <div className="flex items-center gap-3 p-3 rounded-xl bg-stone-50 border border-line text-sm"><Avatar name={caller.name} size={32} /><div className="min-w-0"><div className="font-medium truncate">{caller.name}</div><div className="text-[12px] text-muted">{caller.mrn} · {caller.age} y · prefers {caller.language}</div></div><Badge tone="success" className="ml-auto"><ShieldCheck className="size-3" /> Verified</Badge></div>}
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-1.5">Doctor</div>
            <div className="grid sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto scroll-thin pr-1">
              {docs.map((d) => (
                <button key={d.id} type="button" onClick={() => { setDocId(d.id); setSlot(''); if (!d.modes.includes(mode)) setMode('in-person') }} className={cn('text-left p-3 rounded-xl border transition cursor-pointer', docId === d.id ? 'border-brand bg-brand-50/60 ring-2 ring-brand/15' : 'border-line hover:border-stone-300')}>
                  <div className="flex items-center gap-2"><Avatar name={d.name} size={28} /><div className="min-w-0"><div className="text-[13.5px] font-semibold truncate">{d.name}</div><div className="text-[12px] text-muted truncate">{d.specialty}</div></div></div>
                  <div className="mt-2 flex flex-wrap gap-1 text-[11.5px] text-muted"><span>{d.days} {d.hours}</span><span>·</span><span className="font-medium text-ink">{fee(h, d.fee)}</span><span>·</span><span>{d.languages.join(', ')}</span></div>
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-1.5">Day & slot <span className="text-muted font-normal">({h.timezone.split('/')[1]} time)</span></div>
            <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1">
              {[0, 1, 2, 3, 4, 5].map((d) => <button key={d} type="button" onClick={() => { setDay(d); setSlot('') }} className={cn('shrink-0 h-8 px-3 rounded-lg text-[13px] font-medium border cursor-pointer', day === d ? 'bg-panel text-white border-panel' : 'border-line hover:border-stone-300')}>{dayLabel(d)}</button>)}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {slots.length ? slots.map((s) => <button key={s} type="button" onClick={() => setSlot(s)} className={cn('h-8 px-2.5 rounded-lg text-[13px] tabular-nums border cursor-pointer', slot === s ? 'bg-brand text-white border-brand' : 'border-line hover:border-brand-200')}>{s}</button>) : <span className="text-[13px] text-muted">No slots left on this day. Try another day.</span>}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Mode">
              <Segmented value={mode} onChange={setMode} options={(doc?.modes ?? ['in-person']).filter((m) => m === 'in-person' || videoAllowed).map((m) => ({ id: m, label: MODE_LABEL[m] }))} />
            </Field>
            <Field label="Payment" hint={payAllowed ? undefined : `${h.short} does not allow payment links via the contact centre`}>
              <Segmented value={pay} onChange={setPay} options={[{ id: 'later', label: 'Pay at hospital' }, ...(payAllowed ? [{ id: 'link' as const, label: 'Send payment link' }] : [])]} />
            </Field>
          </div>
          <Field label="Reason for visit"><Input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. Follow-up after echo" /></Field>
          {hospitalId === 'h-meridian' && <p className="text-[12px] text-muted flex items-center gap-1.5"><CalendarClock className="size-3.5" /> Writes straight into Meridian's scheduling system: the doctor and front desk see it immediately.</p>}
        </div>
      )}
    </Modal>
  )
}
export function BookDone({ r, lang }: { r: BookResult; lang: string }) {
  const h = hospitalById(r.hospitalId)!
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
        <span className="size-9 rounded-xl bg-emerald-500 text-white grid place-items-center shrink-0"><Check className="size-5" /></span>
        <div className="min-w-0 text-sm">
          <div className="font-semibold text-emerald-900">{r.doctor.name} · {fmtDate(r.start, { weekday: 'short', day: 'numeric', month: 'short' })} {fmtTime(r.start)}</div>
          <div className="text-emerald-800/80 mt-0.5">{h.short} · {MODE_LABEL[r.mode]} · Ref <span className="font-mono">{r.ref}</span> · {r.pay === 'link' ? `payment link ${fee(h, r.doctor.fee)} sent` : 'pay at hospital'}</div>
          {r.inSchedule && <div className="text-emerald-800/80 mt-1">Visible now in {h.short}'s Schedule for the doctor and front desk.</div>}
        </div>
      </div>
      <div>
        <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-1.5">Confirmation SMS · {lang}</div>
        <div className="max-w-sm rounded-2xl rounded-tl-md bg-stone-100 px-3.5 py-2.5 text-[13.5px] leading-relaxed">{smsPreview(lang, r)}</div>
        <div className="text-[11.5px] text-muted mt-1">Sent from sender ID {h.short.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8)} · delivered</div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- reschedule / cancel
type Upcoming = { id: string; doctor: string; start: string; mode: Mode; status: string }
export function RescheduleModal({ open, onClose, hospitalId, caller, onDone }: { open: boolean; onClose: () => void; hospitalId: string; caller?: CcPatient; onDone: (txt: string) => void }) {
  const h = hospitalById(hospitalId)!
  const [list, setList] = useState<Upcoming[] | null>(null)
  const [sel, setSel] = useState<string>('')
  const [action, setAction] = useState<'reschedule' | 'cancel'>('reschedule')
  const [day, setDay] = useState(2)
  const [slot, setSlot] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  useEffect(() => {
    if (!open) return
    setList(null); setSel(''); setSlot('')
    let live = true
    ;(async () => {
      let r: Upcoming[] = []
      if (hospitalId === 'h-meridian' && caller?.apiPatientId) {
        const appts: Appointment[] = await api.appointments({ patientId: caller.apiPatientId })
        r = appts.filter((a) => a.status === 'scheduled' && new Date(a.start).getTime() > Date.now()).map((a) => ({ id: a.id, doctor: PROFILES['h-meridian'].doctors.find((d) => d.id === a.providerId)?.name ?? a.providerId, start: a.start, mode: a.mode, status: a.status }))
      } else {
        await new Promise((res) => setTimeout(res, 500))
        const d = PROFILES[hospitalId].doctors[0]
        if (caller && d) r = [{ id: `${hospitalId.slice(2, 5).toUpperCase()}-48121`, doctor: d.name, start: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 11) + '04:15:00.000Z', mode: 'in-person', status: 'scheduled' }]
      }
      if (live) { setList(r); setSel(r[0]?.id ?? '') }
    })()
    return () => { live = false }
  }, [open, hospitalId, caller])
  const cur = list?.find((x) => x.id === sel)
  const submit = async () => {
    if (!cur) return
    setBusy(true)
    try {
      if (hospitalId === 'h-meridian') {
        if (action === 'cancel') await api.updateAppointment(cur.id, { status: 'cancelled' })
        else await api.updateAppointment(cur.id, { start: slotIso(day, slot) })
      } else await new Promise((res) => setTimeout(res, 700))
      const txt = action === 'cancel' ? `Cancelled ${cur.doctor} on ${fmtDate(cur.start, { day: 'numeric', month: 'short' })}` : `Rescheduled ${cur.doctor} to ${dayLabel(day)} ${slot}`
      toast.success(txt); onDone(txt); onClose()
    } finally { setBusy(false) }
  }
  const docId = PROFILES[hospitalId].doctors.find((d) => d.name === cur?.doctor)?.id ?? 'x'
  return (
    <Modal open={open} onClose={onClose} title="Reschedule or cancel" subtitle={<HospitalTag h={h} full />}
      footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button variant={action === 'cancel' ? 'danger' : 'primary'} loading={busy} disabled={!cur || (action === 'reschedule' && !slot)} onClick={submit}>{action === 'cancel' ? 'Cancel appointment' : 'Move appointment'}</Button></>}>
      {!list ? <div className="space-y-2"><Skeleton className="h-14" /><Skeleton className="h-14" /></div> : !list.length ? (
        <p className="text-sm text-muted py-6 text-center">{caller ? `No upcoming appointments for ${caller.name.split(' ')[0]} at ${h.short}.` : 'Identify the caller first to see their appointments.'}</p>
      ) : (
        <div className="space-y-4">
          <div className="space-y-2">
            {list.map((a) => (
              <button key={a.id} type="button" onClick={() => setSel(a.id)} className={cn('w-full text-left flex items-center gap-3 p-3 rounded-xl border cursor-pointer', sel === a.id ? 'border-brand bg-brand-50/50' : 'border-line')}>
                <CalendarClock className="size-4 text-muted" />
                <div className="flex-1 min-w-0"><div className="text-sm font-medium truncate">{a.doctor}</div><div className="text-[12px] text-muted">{fmtDate(a.start, { weekday: 'short', day: 'numeric', month: 'short' })} · {fmtTime(a.start)} · {MODE_LABEL[a.mode]}</div></div>
                <StatusBadge status={a.status} />
              </button>
            ))}
          </div>
          <Segmented value={action} onChange={setAction} options={[{ id: 'reschedule', label: 'Reschedule' }, { id: 'cancel', label: 'Cancel' }]} />
          {action === 'reschedule' && (
            <div>
              <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1">{[1, 2, 3, 4, 5].map((d) => <button key={d} type="button" onClick={() => { setDay(d); setSlot('') }} className={cn('shrink-0 h-8 px-3 rounded-lg text-[13px] border cursor-pointer', day === d ? 'bg-panel text-white border-panel' : 'border-line')}>{dayLabel(d)}</button>)}</div>
              <div className="mt-2 flex flex-wrap gap-1.5">{slotsFor(docId, day).map((s) => <button key={s} type="button" onClick={() => setSlot(s)} className={cn('h-8 px-2.5 rounded-lg text-[13px] tabular-nums border cursor-pointer', slot === s ? 'bg-brand text-white border-brand' : 'border-line')}>{s}</button>)}</div>
            </div>
          )}
          {action === 'cancel' && <p className="text-[12.5px] text-muted">The slot is released to the waiting list. {h.short}'s cancellation policy: no charge if cancelled more than 4 hours before.</p>}
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------- messages
export type MsgKind = 'payment' | 'report' | 'directions'
export function MessageModal({ open, onClose, hospitalId, phone, kind, caller, onSent }: { open: boolean; onClose: () => void; hospitalId: string; phone: string; kind: MsgKind; caller?: CcPatient; onSent: (txt: string) => void }) {
  const h = hospitalById(hospitalId)!
  const p = PROFILES[hospitalId]
  const [channel, setChannel] = useState<'WhatsApp' | 'SMS'>('WhatsApp')
  const [amount, setAmount] = useState(String(p.followUpFee || 500))
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const first = caller?.name.split(' ')[0] ?? 'there'
  const text = useMemo(() => {
    if (kind === 'payment') return `${h.short}: Hello ${first}, please pay ${fee(h, Number(amount) || 0)} for your consultation securely: https://pay.soh.health/${h.id.slice(2)}/x8Kq2. Link valid 24 h. Ref ${caller?.mrn ?? 'new registration'}.`
    if (kind === 'report') return `${h.short}: Hello ${first}, your report is ready. View it securely (OTP required): https://r.soh.health/${h.id.slice(2)}/k3Wd9. For questions, book a review at ${h.did}.`
    return `${h.short}: ${p.address}. Landmark: ${p.landmark}. Map: https://maps.soh.health/${h.id.slice(2)} · Parking: ${p.parking}. OPD: ${p.opd}.`
  }, [kind, amount, h, p, first, caller])
  const allowed = kind !== 'payment' || perm(hospitalId, 'payments')
  const title = { payment: 'Send payment link', report: 'Send report-ready message', directions: 'Send directions' }[kind]
  const send = async () => {
    setBusy(true)
    try {
      await ccApi.sendMessage({ hospitalId, to: phone, channel, kind, text })
      const t = `${title.replace('Send ', '')} sent by ${channel}`
      toast.success(`${t} · delivered`); onSent(t); onClose()
    } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={<HospitalTag h={h} full />}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!allowed} loading={busy} onClick={send} icon={<Send className="size-4" />}>Send {channel}</Button></>}>
      {!allowed ? <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">{h.short}'s playbook does not allow the contact centre to send payment links. Transfer to the billing desk instead.</p> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Segmented value={channel} onChange={setChannel} options={[{ id: 'WhatsApp', label: <><MessageCircle className="size-3.5" /> WhatsApp</> }, { id: 'SMS', label: <><MessageSquareText className="size-3.5" /> SMS</> }]} />
            <span className="text-[12.5px] text-muted tabular-nums">To {phone}</span>
          </div>
          {kind === 'payment' && <Field label={`Amount (${h.currency})`}><Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} /></Field>}
          {kind === 'report' && <p className="text-[12.5px] text-muted flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-emerald-600" /> Two identifiers must be verified. The message never contains results.</p>}
          <div className={cn('rounded-2xl p-3', channel === 'WhatsApp' ? 'bg-[var(--wa-canvas)]' : 'bg-stone-100')}>
            <div className={cn('max-w-[92%] rounded-2xl rounded-tl-md px-3.5 py-2.5 text-[13.5px] leading-relaxed shadow-xs', channel === 'WhatsApp' ? 'bg-[var(--wa-in)] text-[var(--wa-ink)]' : 'bg-surface')}>{text}</div>
            <div className="text-[11px] text-muted mt-1.5">{channel === 'WhatsApp' ? `Approved template · ${h.short} business number` : `Sender ID ${h.short.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8)}`}</div>
          </div>
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------- ticket / complaint
export function TicketModal({ open, onClose, hospitalId, kind, prefill, onDone }: { open: boolean; onClose: () => void; hospitalId: string; kind: 'ticket' | 'complaint'; prefill?: string; onDone: (txt: string) => void }) {
  const h = hospitalById(hospitalId)!
  const cats = kind === 'ticket' ? ['Billing & insurance', 'Medical records', 'Appointment issue', 'Doctor request', 'Facilities'] : ['Waiting time', 'Billing dispute', 'Staff behaviour', 'Clinical care', 'Communication']
  const [cat, setCat] = useState(cats[0])
  const [prio, setPrio] = useState(kind === 'ticket' ? 'Normal' : 'Medium')
  const [summary, setSummary] = useState(prefill ?? '')
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  useEffect(() => { if (open) { setSummary(prefill ?? ''); setCat(cats[0]) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const owner = PLAYBOOKS[hospitalId].escalation[kind === 'ticket' ? 2 : 0]
  const submit = async () => {
    setBusy(true)
    try {
      const r = kind === 'ticket' ? await ccApi.raiseTicket({ hospitalId, category: cat, summary, priority: prio }) : await ccApi.logComplaint({ hospitalId, category: cat, summary, severity: prio })
      const t = `${kind === 'ticket' ? 'Ticket' : 'Complaint'} ${r.id} raised for ${h.short} (${cat})`
      toast.success(`${t} · assigned to ${owner.name}`); onDone(t); onClose()
    } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title={kind === 'ticket' ? `Raise a ticket for ${h.short}` : `Log a complaint · ${h.short}`} subtitle={`Routed to ${owner.role}: ${owner.name}`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={summary.trim().length < 8} onClick={submit} icon={<ClipboardList className="size-4" />}>{kind === 'ticket' ? 'Raise ticket' : 'Log complaint'}</Button></>}>
      <div className="space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Category"><Select value={cat} onChange={(e) => setCat(e.target.value)}>{cats.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label={kind === 'ticket' ? 'Priority' : 'Severity'}><Select value={prio} onChange={(e) => setPrio(e.target.value)}>{(kind === 'ticket' ? ['Low', 'Normal', 'High', 'Urgent'] : ['Low', 'Medium', 'High', 'Serious incident']).map((c) => <option key={c}>{c}</option>)}</Select></Field>
        </div>
        <Field label="Summary" hint="Facts only. The hospital sees this exactly as written."><Textarea value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="What happened, what the caller wants" /></Field>
        {kind === 'complaint' && <p className="text-[12px] text-muted">Acknowledgement SMS goes to the caller automatically. {h.short} must respond within 3 working days (grievance policy).</p>}
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------- callback
export function CallbackModal({ open, onClose, hospitalId, phone, onDone }: { open: boolean; onClose: () => void; hospitalId: string; phone: string; onDone: (txt: string) => void }) {
  const h = hospitalById(hospitalId)!
  const [when, setWhen] = useState('In 2 hours')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const submit = async () => {
    setBusy(true)
    try { await ccApi.requestCallback({ hospitalId, phone, when, reason }); const t = `Callback scheduled (${when.toLowerCase()})`; toast.success(`${t} · ${h.short}`); onDone(t); onClose() } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title="Schedule a callback" subtitle={`Outbound shows ${h.short}'s number ${h.did} as caller ID`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit} icon={<PhoneForwarded className="size-4" />}>Schedule</Button></>}>
      <div className="space-y-3">
        <Field label="When"><Select value={when} onChange={(e) => setWhen(e.target.value)}>{['In 30 minutes', 'In 2 hours', 'Tomorrow 10:00', 'Tomorrow 16:00', 'After the report is released'].map((w) => <option key={w}>{w}</option>)}</Select></Field>
        <Field label="Reason"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Confirm cardiac rehab slot" /></Field>
        <p className="text-[12px] text-muted">Up to 3 attempts within {h.short}'s call window ({h.timezone}). Assigned to you first, then the {h.short} queue.</p>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------- transfer / conference
export type TransferTarget = { label: string; detail: string; kind: 'department' | 'supervisor' | 'doctor' }
export function TransferModal({ open, onClose, hospitalId, emergencyFirst, onTransfer, conference }: { open: boolean; onClose: () => void; hospitalId: string; emergencyFirst?: boolean; onTransfer: (t: TransferTarget, mode: 'warm' | 'blind') => void; conference?: boolean }) {
  const h = hospitalById(hospitalId)!
  const p = PROFILES[hospitalId]
  const [tab, setTab] = useState<'department' | 'supervisor' | 'doctor'>('department')
  const [sel, setSel] = useState<TransferTarget | null>(null)
  const [mode, setMode] = useState<'warm' | 'blind'>('warm')
  useEffect(() => { if (open) { setTab('department'); setSel(emergencyFirst ? { label: 'Emergency department', detail: `${p.emergency} · ext ${p.emergencyExt}`, kind: 'department' } : null) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const sups = AGENTS.filter((a) => a.supervisor).map((a) => ({ label: a.name, detail: `Team lead · ext ${a.ext} · available`, kind: 'supervisor' as const }))
  const docQ = p.doctors.filter((d) => d.modes.includes('text')).map((d) => ({ label: `${d.name} · text-consult queue`, detail: `${d.department} · reply SLA 2 h`, kind: 'doctor' as const }))
  const list: TransferTarget[] = tab === 'department' ? p.extensions.map((e) => ({ label: e.label, detail: `${h.short} ext ${e.ext}`, kind: 'department' as const })) : tab === 'supervisor' ? [...sups, { label: 'Rohan Shrestha', detail: 'Contact-centre manager · on desk', kind: 'supervisor' }] : docQ
  return (
    <Modal open={open} onClose={onClose} title={conference ? 'Add to conference' : 'Transfer call'} subtitle={<HospitalTag h={h} full />}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!sel} onClick={() => { if (sel) { onTransfer(sel, conference ? 'warm' : mode); onClose() } }} icon={conference ? <UserPlus className="size-4" /> : <ArrowRightLeft className="size-4" />}>{conference ? 'Add party' : mode === 'warm' ? 'Consult & transfer' : 'Transfer now'}</Button></>}>
      <div className="space-y-3">
        <Segmented value={tab} onChange={(v) => { setTab(v); setSel(null) }} options={[{ id: 'department', label: <><Headset className="size-3.5" /> Hospital</> }, { id: 'supervisor', label: <><Users className="size-3.5" /> Supervisor</> }, { id: 'doctor', label: <><Stethoscope className="size-3.5" /> Doctor queue</> }]} />
        <div className="space-y-1.5 max-h-64 overflow-y-auto scroll-thin">
          {list.length ? list.map((t) => (
            <button key={t.label} type="button" onClick={() => setSel(t)} className={cn('w-full text-left flex items-center gap-3 p-2.5 rounded-xl border cursor-pointer', sel?.label === t.label ? 'border-brand bg-brand-50/50' : 'border-line hover:border-stone-300', /emergency/i.test(t.label) && 'border-rose-200 bg-rose-50/40')}>
              <span className={cn('size-8 rounded-lg grid place-items-center [&>svg]:size-4', /emergency/i.test(t.label) ? 'bg-rose-100 text-rose-600' : 'bg-stone-100 text-stone-600')}>{t.kind === 'doctor' ? <MessageSquareText /> : t.kind === 'supervisor' ? <Users /> : <PhoneForwarded />}</span>
              <div className="min-w-0"><div className="text-sm font-medium truncate">{t.label}</div><div className="text-[12px] text-muted truncate">{t.detail}</div></div>
            </button>
          )) : <p className="text-sm text-muted p-4 text-center">No doctors at {h.short} take text consults through the contact centre.</p>}
        </div>
        {!conference && tab !== 'doctor' && <Segmented value={mode} onChange={setMode} options={[{ id: 'warm', label: 'Warm (consult first)' }, { id: 'blind', label: 'Blind' }]} />}
        {tab === 'doctor' && <p className="text-[12px] text-muted">The caller gets a WhatsApp link to the doctor's text-consult thread; the call ends after you confirm.</p>}
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------- queue login
export function QueueLoginModal({ open, onClose, value, onSave }: { open: boolean; onClose: () => void; value: Skill[]; onSave: (s: Skill[]) => void }) {
  const [sel, setSel] = useState<Skill[]>(value)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) setSel(value) }, [open, value])
  const tog = (s: Skill) => setSel((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]))
  const save = async () => { setBusy(true); try { await ccApi.saveQueues(sel); onSave(sel); onClose() } finally { setBusy(false) } }
  const certified: Skill[] = ['Nepali', 'Hindi', 'English', 'Cardiology booking', 'Billing', 'Reports', 'Complaints']
  const Group = ({ title, items }: { title: string; items: readonly Skill[] }) => (
    <div>
      <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">{title}</div>
      <div className="grid sm:grid-cols-2 gap-2">
        {items.map((s) => {
          const ok = certified.includes(s)
          return (
            <button key={s} type="button" disabled={!ok} onClick={() => tog(s)} className={cn('flex items-center gap-2.5 p-2.5 rounded-xl border text-left text-sm cursor-pointer disabled:cursor-not-allowed disabled:opacity-50', sel.includes(s) ? 'border-brand bg-brand-50/50' : 'border-line')}>
              <span className={cn('size-4 rounded grid place-items-center border', sel.includes(s) ? 'bg-brand border-brand text-white' : 'border-stone-300')}>{sel.includes(s) && <Check className="size-3" />}</span>
              <span className="flex-1">{s}</span>
              {!ok && <span className="text-[11px] text-muted">Not certified</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
  return (
    <Modal open={open} onClose={onClose} title="Queue login" subtitle="Calls are routed to you when the caller's language and topic match a queue you're logged into."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save}>Save · {sel.length} queues</Button></>}>
      <div className="space-y-4"><Group title="Languages" items={LANG_SKILLS} /><Group title="Topics" items={TOPIC_SKILLS} /></div>
    </Modal>
  )
}

export const ACTION_ICONS = { book: <CalendarCheck2 />, reschedule: <CalendarClock />, payment: <CreditCard />, ticket: <ClipboardList />, complaint: <MessageSquareText />, callback: <PhoneForwarded />, report: <ShieldCheck />, directions: <MapPin />, video: <Video /> }
export type { CcDoctor }
