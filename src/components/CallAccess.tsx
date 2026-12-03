// Call access: inviting another person into a video visit, and the assigned
// nurse's accept / decline. Shared by the doctor's call room, the nurse's
// intake room, the video lobby, the console header and the patient's app.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Clock, Copy, Hourglass, Link2, Send, ShieldCheck, UserCheck, UserPlus, UserX, X } from './icons'
import { Avatar, Badge, Button, Field, Input, Modal, Select, Textarea } from './ui'
import { MenuCatcher, MenuPanel } from './motion'
import { PATIENTS } from '../lib/data'
import { useBrand, useToast } from '../lib/hooks'
import { ago, cn } from '../lib/utils'
import * as V from '../lib/mock/videoVisits'

const NURSE = V.ASSIGNED_NURSE

export const patientForVisit = (appointmentId: string) => {
  const v = V.visitFor(appointmentId)
  return v ? PATIENTS.find((p) => p.id === v.patientId) : undefined
}

/** "Rajesh Kumar Shrestha" → "Rajesh Shrestha" */
const shortName = (n: string) => { const p = n.split(' '); return p.length > 2 ? `${p[0]} ${p[p.length - 1]}` : n }
/** How to refer to someone briefly on a call: a first name, or "Dr. Surname" for a doctor. */
export const callName = (n: string) => {
  const p = n.trim().split(/\s+/)
  return /^dr\.?$/i.test(p[0]) && p.length > 1 ? `Dr. ${p[p.length - 1]}` : p[0]
}

const ROLE_WORD: Record<V.InviterRole, string> = { patient: 'patient', family: 'family carer', nurse: 'nurse', doctor: 'doctor' }

// ---------------------------------------------------------------------------
// Invite someone
// ---------------------------------------------------------------------------
type Suggestion = { name: string; relation: string; contact: string; kind: Kind }
type Kind = 'family' | 'interpreter' | 'clinician' | 'other'
const KINDS: { id: Kind; label: string }[] = [
  { id: 'family', label: 'Family member or carer' },
  { id: 'interpreter', label: 'Interpreter' },
  { id: 'clinician', label: 'Doctor or specialist' },
  { id: 'other', label: 'Someone else' },
]

const FAMILY: Record<string, Suggestion[]> = {
  u1: [
    { name: 'Kamala Shrestha', relation: 'Spouse · family carer', contact: '+977 98010 55210', kind: 'family' },
    { name: 'Aarohi Shrestha', relation: 'Daughter', contact: '+977 98620 41178', kind: 'family' },
  ],
  u6: [{ name: 'Priya Venkatesh', relation: 'Daughter · caregiver', contact: '+91 94440 55762', kind: 'family' }],
}
const CLINICIANS: Suggestion[] = [
  { name: 'Dr. Nikhil Batra', relation: 'Electrophysiologist · Meridian Heart Institute', contact: 'nikhil.batra@meridian.health', kind: 'clinician' },
  { name: 'Dr. Rohan Mehta', relation: 'Endocrinologist · Meridian Central Campus', contact: 'rohan.mehta@meridian.health', kind: 'clinician' },
]
const INTERPRETER: Suggestion = { name: 'Nepali interpreter (on call)', relation: 'Interpreter · language services', contact: 'interpreters@meridian.health', kind: 'interpreter' }

const validContact = (c: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.trim()) || c.replace(/\D/g, '').length >= 9

/**
 * Invite another person into a visit. The invite becomes a request that the
 * visit's assigned nurse accepts or declines — unless the nurse is the one
 * inviting, in which case it is approved straight away.
 */
export function InviteModal({ open, onClose, appointmentId, invitedBy }: {
  open: boolean
  onClose: () => void
  appointmentId: string
  invitedBy: { name: string; role: V.InviterRole }
}) {
  const toast = useToast()
  const { brand } = useBrand()
  const { requests } = V.useVideoVisits()
  const patient = patientForVisit(appointmentId)
  const first = patient?.name.split(' ')[0] ?? 'the patient'
  const byNurse = invitedBy.role === 'nurse'
  const fromClinic = invitedBy.role === 'doctor' || byNurse

  const [kind, setKind] = useState<Kind>(fromClinic ? 'clinician' : 'family')
  const [name, setName] = useState('')
  const [relation, setRelation] = useState('')
  const [contact, setContact] = useState('')
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<V.JoinRequest | null>(null)

  const reset = () => { setKind(fromClinic ? 'clinician' : 'family'); setName(''); setRelation(''); setContact(''); setNote(''); setTouched(false); setSent(null) }
  useEffect(() => { if (open) reset() }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  // People already on, or invited to, this call are not suggested again.
  const taken = useMemo(
    () => new Set(requests.filter((r) => r.appointmentId === appointmentId && (r.status === 'pending' || r.status === 'accepted')).map((r) => r.name)),
    [requests, appointmentId],
  )
  const suggestions = [...(FAMILY[patient?.id ?? ''] ?? []), INTERPRETER, ...(fromClinic ? CLINICIANS : [])]
    .filter((s) => !taken.has(s.name) && s.name !== invitedBy.name)
  const dupe = taken.has(name.trim())

  const pick = (s: Suggestion) => { setKind(s.kind); setName(s.name); setRelation(s.relation); setContact(s.contact) }
  const nameOk = name.trim().length >= 2
  const contactOk = validContact(contact)
  const valid = nameOk && contactOk && !dupe
  const link = sent ? `${brand.domain}/join/${sent.code}` : ''

  const submit = async () => {
    setTouched(true)
    if (!valid) return
    setBusy(true)
    const r = await V.inviteToCall({
      appointmentId,
      name,
      relation: relation.trim() || KINDS.find((k) => k.id === kind)!.label,
      contact,
      note,
      invitedBy,
    })
    if (byNurse) await V.decideJoin(r.id, 'accepted', NURSE.name)
    setBusy(false)
    setSent(r)
    toast.success(byNurse ? `${r.name} invited and approved` : `Invite sent to ${r.name} · ${NURSE.first} will approve`)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={sent ? 'Invite sent' : 'Invite someone to this call'}
      subtitle={sent
        ? undefined
        : byNurse
          ? `You are the nurse for ${first}'s visit, so people you invite are approved straight away.`
          : `${NURSE.name}, the nurse for this visit, accepts or declines every request before anyone joins.`}
      footer={sent ? <>
        <Button variant="ghost" icon={<UserPlus className="size-4" />} onClick={reset}>Invite someone else</Button>
        <Button onClick={onClose}>Done</Button>
      </> : <>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button loading={busy} icon={<Send className="size-4" />} onClick={submit}>{byNurse ? 'Invite & approve' : 'Send invite'}</Button>
      </>}
    >
      {sent ? (
        <div className="space-y-4 animate-fade-up">
          <div className="flex items-center gap-3 p-3.5 rounded-2xl border border-line bg-stone-50">
            <Avatar name={sent.name} size={44} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-[14.5px] truncate">{sent.name}</div>
              <div className="text-[12.5px] text-muted truncate">{sent.relation} · {sent.contact}</div>
            </div>
            {byNurse ? <Badge tone="success" dot>Approved</Badge> : <Badge tone="warning" dot>Awaiting {NURSE.first}</Badge>}
          </div>
          <div className="flex items-center gap-2 p-3 rounded-xl border border-line">
            <Link2 className="size-4 text-muted shrink-0" />
            <span className="flex-1 min-w-0 font-mono text-[13px] truncate">{link}</span>
            <Button size="sm" variant="secondary" icon={<Copy className="size-3.5" />} onClick={async () => { try { await navigator.clipboard.writeText('https://' + link) } catch { /* blocked */ } toast.success('Join link copied') }}>Copy</Button>
          </div>
          <ol className="space-y-2.5 text-[13px]">
            <li className="flex gap-2.5"><CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" /> Link sent to {sent.contact}. It works only for this visit and expires when the call ends.</li>
            <li className="flex gap-2.5">
              {byNurse ? <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" /> : <Hourglass className="size-4 text-amber-600 shrink-0 mt-0.5" />}
              {byNurse ? 'Approved by you — they join as soon as they open the link.' : `${NURSE.name} accepts or declines. Until then ${callName(sent.name)} waits at the door and cannot see or hear the call.`}
            </li>
            <li className="flex gap-2.5"><ShieldCheck className="size-4 text-muted shrink-0 mt-0.5" /> Every request and decision is written to the visit's audit trail.</li>
          </ol>
        </div>
      ) : (
        <div className="space-y-4">
          {suggestions.length > 0 && (
            <div>
              <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2">Suggested</div>
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((s) => (
                  <button key={s.name} type="button" onClick={() => pick(s)}
                    className={cn('inline-flex items-center gap-2 h-9 pl-1.5 pr-3 rounded-xl border text-[12.5px] transition cursor-pointer', name === s.name ? 'border-brand bg-brand-50 text-brand-700' : 'border-line hover:bg-stone-50')}>
                    <Avatar name={s.name} size={24} />
                    <span className="font-medium">{s.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Who are you inviting?">
              <Select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
                {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </Select>
            </Field>
            <Field label="Relationship or role" hint="Shown to the nurse when they decide">
              <Input value={relation} placeholder={kind === 'family' ? 'e.g. Son, daughter, spouse' : kind === 'clinician' ? 'e.g. Cardiologist, Bir Hospital' : 'e.g. Interpreter'} onChange={(e) => setRelation(e.target.value)} />
            </Field>
            <Field label="Full name">
              <Input value={name} placeholder="Their full name" onChange={(e) => setName(e.target.value)} aria-invalid={touched && (!nameOk || dupe)} />
              {touched && !nameOk && <span className="block text-[12px] text-rose-600 mt-1">Enter their name.</span>}
              {dupe && <span className="block text-[12px] text-rose-600 mt-1">{name.trim()} is already invited to this call.</span>}
            </Field>
            <Field label="Mobile or email" hint="We send the join link here">
              <Input value={contact} placeholder="+977 98… or name@example.com" onChange={(e) => setContact(e.target.value)} aria-invalid={touched && !contactOk} />
              {touched && !contactOk && <span className="block text-[12px] text-rose-600 mt-1">Enter a mobile number or an email address.</span>}
            </Field>
          </div>
          <Field label={<>Note for {byNurse ? 'the record' : NURSE.first} <span className="text-muted font-normal">(optional)</span></>}>
            <Textarea className="min-h-[64px]" placeholder={fromClinic ? 'e.g. Rhythm opinion on ICD evaluation' : 'e.g. My son helps me with my medicines'} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <p className="text-[12.5px] text-muted flex items-start gap-1.5">
            <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
            Invited people see and hear the call only. They can't open {first}'s records, and their access ends with the call.
          </p>
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Requests: the nurse decides, everyone else sees the status
// ---------------------------------------------------------------------------
const DECLINE_REASONS = [
  'Patient did not agree',
  'Could not confirm who they are',
  'Not needed for this visit',
  'Too many people on the call',
]

export function RequestList({ requests, canDecide, canRemove, tone = 'light', showVisit, empty, onRemind, removerName }: {
  requests: V.JoinRequest[]
  /** Only the visit's assigned nurse accepts or declines. */
  canDecide: boolean
  canRemove?: boolean
  removerName?: string
  tone?: 'light' | 'dark'
  showVisit?: boolean
  empty?: string
  onRemind?: (r: V.JoinRequest) => void
}) {
  if (!requests.length) {
    return <p className={cn('text-[13px] py-4 text-center', tone === 'dark' ? 'text-white/55' : 'text-muted')}>{empty ?? 'No one has asked to join.'}</p>
  }
  return (
    <ul className="space-y-2">
      {requests.map((r) => <RequestRow key={r.id} r={r} canDecide={canDecide} canRemove={canRemove} removerName={removerName} tone={tone} showVisit={showVisit} onRemind={onRemind} />)}
    </ul>
  )
}

function RequestRow({ r, canDecide, canRemove, removerName, tone, showVisit, onRemind }: {
  r: V.JoinRequest
  canDecide: boolean
  canRemove?: boolean
  removerName?: string
  tone: 'light' | 'dark'
  showVisit?: boolean
  onRemind?: (r: V.JoinRequest) => void
}) {
  const toast = useToast()
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null)
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState(DECLINE_REASONS[0])
  const dark = tone === 'dark'
  const patient = showVisit ? patientForVisit(r.appointmentId) : undefined

  const accept = async () => {
    setBusy('accept')
    await V.decideJoin(r.id, 'accepted', NURSE.name)
    setBusy(null)
    toast.success(r.arrived ? `${r.name} joined the call` : `${r.name} approved · they join when they open the link`)
  }
  const decline = async () => {
    setBusy('decline')
    await V.decideJoin(r.id, 'declined', NURSE.name, reason)
    setBusy(null)
    setDeclining(false)
    toast.info(`${r.name} declined · ${r.invitedBy.role === 'doctor' || r.invitedBy.role === 'nurse' ? callName(r.invitedBy.name) : 'the inviter'} has been told`)
  }

  const chip = (cls: string, text: string, icon?: ReactNode) => (
    <span className={cn('inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11.5px] font-medium whitespace-nowrap', cls)}>{icon}{text}</span>
  )
  const status = (() => {
    if (r.status === 'pending') return dark
      ? chip('bg-amber-400/15 text-amber-200', r.arrived ? 'At the door' : 'Link sent', <Hourglass className="size-3" />)
      : chip('bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200', r.arrived ? 'At the door' : 'Link sent', <Hourglass className="size-3" />)
    if (r.status === 'accepted') return r.arrived
      ? chip(dark ? 'bg-emerald-400/15 text-emerald-200' : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200', 'In call', <CheckCircle2 className="size-3" />)
      : chip(dark ? 'bg-sky-400/15 text-sky-200' : 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200', 'Approved · not joined yet', <UserCheck className="size-3" />)
    if (r.status === 'declined') return chip(dark ? 'bg-rose-400/15 text-rose-200' : 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200', 'Declined', <UserX className="size-3" />)
    return chip(dark ? 'bg-white/10 text-white/60' : 'bg-stone-100 text-stone-600 ring-1 ring-inset ring-stone-200', r.status === 'removed' ? 'Removed' : 'Withdrawn')
  })()

  return (
    <li className={cn('rounded-xl p-2.5', dark ? 'bg-white/[0.05]' : 'border border-line bg-surface')}>
      <div className="flex items-start gap-2.5">
        <Avatar name={r.name} size={34} />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn('text-[13.5px] font-semibold truncate', dark ? 'text-white' : 'text-ink')}>{r.name}</span>
            {status}
          </div>
          <div className={cn('text-[12px] truncate', dark ? 'text-white/60' : 'text-muted')}>{r.relation}</div>
          <div className={cn('text-[11.5px] mt-0.5', dark ? 'text-white/45' : 'text-muted')}>
            {showVisit && patient && <><span className={dark ? 'text-white/70' : 'text-ink/80'}>{shortName(patient.name)}'s visit</span> · </>}
            Invited by {r.invitedBy.name} ({ROLE_WORD[r.invitedBy.role]}) · {ago(r.requestedAt)}
          </div>
          {r.note && <div className={cn('mt-1 text-[12px] italic', dark ? 'text-white/65' : 'text-ink/70')}>“{r.note}”</div>}
          {r.status === 'declined' && r.reason && <div className={cn('mt-1 text-[12px]', dark ? 'text-rose-200/80' : 'text-rose-700')}>{r.reason}{r.decidedBy ? ` · ${r.decidedBy}` : ''}</div>}
          {r.status === 'accepted' && r.decidedBy && <div className={cn('mt-0.5 text-[11.5px]', dark ? 'text-white/45' : 'text-muted')}>Approved by {r.decidedBy}{r.decidedAt ? ` · ${ago(r.decidedAt)}` : ''}</div>}
        </div>
      </div>

      {r.status === 'pending' && canDecide && !declining && (
        <div className="mt-2.5 flex items-center justify-end gap-2">
          <Button size="sm" variant={dark ? 'dark' : 'secondary'} className={dark ? 'bg-white/10 hover:bg-white/15' : undefined} disabled={!!busy} icon={<UserX className="size-3.5" />} onClick={() => setDeclining(true)}>Decline</Button>
          <Button size="sm" loading={busy === 'accept'} disabled={!!busy} icon={<UserCheck className="size-3.5" />} onClick={accept}>Accept</Button>
        </div>
      )}
      {r.status === 'pending' && canDecide && declining && (
        <div className={cn('mt-2.5 rounded-lg p-2.5', dark ? 'bg-white/[0.05]' : 'bg-stone-50 border border-line')}>
          <div className={cn('text-[12px] font-medium mb-1.5', dark ? 'text-white/80' : 'text-ink/80')}>Reason (shared with whoever invited them)</div>
          <div className="flex flex-wrap gap-1.5">
            {DECLINE_REASONS.map((x) => (
              <button key={x} type="button" onClick={() => setReason(x)}
                className={cn('h-7 px-2.5 rounded-lg text-[12px] border cursor-pointer transition',
                  reason === x ? (dark ? 'border-rose-300/60 bg-rose-400/15 text-rose-100' : 'border-rose-300 bg-rose-50 text-rose-700') : (dark ? 'border-white/15 text-white/70 hover:bg-white/5' : 'border-line hover:bg-surface'))}>{x}</button>
            ))}
          </div>
          <div className="mt-2.5 flex items-center justify-end gap-2">
            <Button size="sm" variant="ghost" className={dark ? 'text-white/70 hover:text-white hover:bg-white/10' : undefined} disabled={!!busy} onClick={() => setDeclining(false)}>Back</Button>
            <Button size="sm" variant="danger" loading={busy === 'decline'} icon={<UserX className="size-3.5" />} onClick={decline}>Decline</Button>
          </div>
        </div>
      )}
      {r.status === 'pending' && !canDecide && (
        <div className={cn('mt-2 flex items-center gap-2 text-[12px]', dark ? 'text-white/55' : 'text-muted')}>
          <Clock className="size-3.5 shrink-0" />
          <span className="flex-1">Waiting for {NURSE.name} to accept or decline</span>
          {onRemind && <button type="button" onClick={() => onRemind(r)} className={cn('font-medium cursor-pointer hover:underline', dark ? 'text-brand-200' : 'text-brand')}>Remind {NURSE.first}</button>}
        </div>
      )}
      {r.status === 'accepted' && r.arrived && canRemove && (
        <div className="mt-2 flex justify-end">
          <button type="button" onClick={() => { V.removeFromCall(r.id, removerName ?? NURSE.name); toast.info(`${r.name} removed from the call`) }}
            className={cn('inline-flex items-center gap-1 text-[12px] font-medium cursor-pointer hover:underline', dark ? 'text-rose-200' : 'text-rose-700')}><X className="size-3.5" /> Remove from call</button>
        </div>
      )}
    </li>
  )
}

/** Open requests first, then people in the call, then the rest — newest first within each. */
export function sortRequests(list: V.JoinRequest[]) {
  const rank = (r: V.JoinRequest) => (r.status === 'pending' ? 0 : r.status === 'accepted' ? 1 : 2)
  return [...list].sort((a, b) => rank(a) - rank(b) || b.requestedAt.localeCompare(a.requestedAt))
}

// ---------------------------------------------------------------------------
// Console header: the nurse's queue of requests, reachable from every page
// ---------------------------------------------------------------------------
export function CallAccessTray() {
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  const { requests } = V.useVideoVisits()
  const pending = sortRequests(requests.filter((r) => r.status === 'pending'))
  const recent = sortRequests(requests.filter((r) => r.status !== 'pending' && r.decidedBy === NURSE.name)).slice(0, 3)
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="relative size-10 grid place-items-center rounded-xl hover:bg-ink/5 cursor-pointer" aria-label={`Call join requests${pending.length ? ` · ${pending.length} waiting` : ''}`} title="Call join requests">
        <UserCheck className="size-5 text-ink/70" />
        {pending.length > 0 && <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-ink text-[10.5px] font-bold grid place-items-center ring-2 ring-surface">{pending.length}</span>}
      </button>
      <MenuCatcher open={open} onClose={() => setOpen(false)} />
      <MenuPanel open={open} origin="top-right" className="absolute right-0 mt-2 w-[400px] max-w-[calc(100vw-2rem)] z-50 bg-surface rounded-2xl shadow-pop border border-line overflow-hidden">
        <div className="px-4 py-3 border-b border-line">
          <div className="font-semibold text-sm">Requests to join a call</div>
          <div className="text-[12px] text-muted">You're the assigned nurse — no one joins a video visit until you accept.</div>
        </div>
        <div className="max-h-[440px] overflow-y-auto scroll-thin p-3 space-y-3">
          <RequestList requests={pending} canDecide showVisit empty="No one is waiting to join a call." />
          {recent.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted mb-2 px-1">Recently decided</div>
              <RequestList requests={recent} canDecide={false} showVisit />
            </div>
          )}
        </div>
        <button onClick={() => { setOpen(false); nav('/app/video') }} className="w-full px-4 py-2.5 border-t border-line text-[12.5px] font-medium text-brand hover:bg-stone-50 cursor-pointer text-left">Open video intake & waiting room →</button>
      </MenuPanel>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Demo behaviour for the people on the other end of the call
// ---------------------------------------------------------------------------

/**
 * Invited people open their link a few seconds after being invited. Runs in
 * the call views only — the invitee "arrives" while someone is in the call.
 */
export function useSimulatedArrivals(appointmentId: string | undefined, on = true) {
  const { requests } = V.useVideoVisits()
  const due = requests
    .filter((r) => r.appointmentId === appointmentId && !r.arrived && (r.status === 'pending' || r.status === 'accepted'))
    .map((r) => r.id)
    .join(',')
  useEffect(() => {
    if (!on || !due) return
    const timers = due.split(',').map((id, i) => setTimeout(() => V.markArrived(id), 4000 + i * 1200))
    return () => timers.forEach(clearTimeout)
  }, [on, due])
}

/**
 * Stands in for the nurse in the patient's and the guest's own views, where
 * the real nurse is on the other end: open requests are accepted after a short
 * pause. In the console the nurse decides for real.
 */
export function useSimulatedNurseApproval(appointmentId: string | undefined, on = true, only?: V.InviterRole[]) {
  const { requests } = V.useVideoVisits()
  const due = requests
    .filter((r) => r.appointmentId === appointmentId && r.status === 'pending' && r.arrived && (!only || only.includes(r.invitedBy.role)))
    .map((r) => r.id)
    .join(',')
  useEffect(() => {
    if (!on || !due) return
    const timers = due.split(',').map((id, i) => setTimeout(() => { void V.decideJoin(id, 'accepted', NURSE.name) }, 5000 + i * 1500))
    return () => timers.forEach(clearTimeout)
  }, [on, due])
}

/**
 * Tells the people on a call when someone they're waiting for gets in or is
 * turned away. The nurse doesn't need this — the nurse made the decision.
 */
export function useJoinNotices(appointmentId: string | undefined, on = true) {
  const toast = useToast()
  const { requests } = V.useVideoVisits()
  const mine = requests.filter((r) => r.appointmentId === appointmentId)
  const key = mine.map((r) => `${r.id}:${r.status}:${r.arrived ? 1 : 0}`).join('|')
  const seen = useRef<Map<string, string> | null>(null)
  useEffect(() => {
    const next = new Map(mine.map((r) => [r.id, `${r.status}:${r.arrived ? 1 : 0}`]))
    const prev = seen.current
    seen.current = next
    if (!prev || !on) return
    for (const r of mine) {
      const was = prev.get(r.id)
      const now = next.get(r.id)
      if (was === now) continue
      if (r.status === 'accepted' && r.arrived) toast.success(`${r.name} joined the call`)
      else if (r.status === 'declined' && was?.startsWith('pending')) toast.info(`${r.decidedBy ?? NURSE.name} declined ${r.name}${r.reason ? ` · ${r.reason}` : ''}`)
    }
  }, [key, on]) // eslint-disable-line react-hooks/exhaustive-deps
}
