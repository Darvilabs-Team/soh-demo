// The nurse's intake video call. The video opens first; on the call the nurse
// and the patient go over the visit details, the patient shares readings and
// photos, the nurse records vitals — and only when the nurse sends the details
// to the doctor does the patient join the doctor's queue.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle, ArrowLeft, Camera, CameraOff, CheckCircle2, ClipboardCheck, Clock, HeartPulse, Loader2, Lock, Mic, MicOff, Paperclip, PanelRight,
  Pill, Plus, Send, ShieldCheck, Stethoscope, Timer, UserPlus, Users, Video, X,
} from '../../components/icons'
import { Avatar, Badge, Button, Card, Checkbox, Input, Modal, Skeleton, Tabs, Textarea } from '../../components/ui'
import { CallOverlay, Ctl, NetBars, PatientTile, SmallTile } from '../../components/CallStage'
import { InviteModal, RequestList, sortRequests, useSimulatedArrivals } from '../../components/CallAccess'
import { PATIENTS, type Patient } from '../../lib/data'
import { useAsync, useSession, useToast } from '../../lib/hooks'
import { webcamFeedFor } from '../../lib/media'
import { cn, fmtTime } from '../../lib/utils'
import * as M from '../../lib/mock/clinical'
import * as V from '../../lib/mock/videoVisits'
import { IntakeSummary, VITAL_FIELDS, missingForDoctor, vitalFlag } from '../../components/NurseIntake'

const NURSE = V.ASSIGNED_NURSE
const DOCTOR = V.VISIT_DOCTOR
type PanelTab = 'intake' | 'requests' | 'patient'

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

// ---------------------------------------------------------------------------
// The conversation on the intake call (the patient's side is simulated)
// ---------------------------------------------------------------------------
type Line = { who: 'nurse' | 'patient'; text: string; share?: { item: string; vitals?: Partial<V.VisitVitals>; symptoms?: string[] } }
function intakeScript(p: Patient): Line[] {
  const first = p.name.split(' ')[0]
  if (p.id === 'u1') return [
    { who: 'nurse', text: `Namaste ${first} ji, I'm Grace, the nurse. I'll go over a few things before Dr. Sharma joins.` },
    { who: 'patient', text: 'Namaste. My breathing is worse on the stairs, and my ankles have been swollen since Saturday.' },
    { who: 'nurse', text: 'Could you check your blood pressure on the home monitor and hold it up to the camera?' },
    { who: 'patient', text: 'It says 136 over 84, pulse 86.', share: { item: 'Home BP monitor reading', vitals: { bp: '136/84', hr: '86' } } },
    { who: 'nurse', text: 'Thank you. Please put the clip on your finger for oxygen.' },
    { who: 'patient', text: 'Ninety-four.', share: { item: 'Pulse oximeter reading', vitals: { spo2: '94' } } },
    { who: 'nurse', text: 'Could you show me your ankles on the camera?' },
    { who: 'patient', text: 'Here — it leaves a dent when I press.', share: { item: 'Photo: ankle swelling' } },
    { who: 'nurse', text: 'Are you taking all your tablets, including the water tablet?' },
    { who: 'patient', text: 'Yes, every morning. I missed one evening dose of metformin.' },
  ]
  return [
    { who: 'nurse', text: `Hello ${first}, I'm Grace, the nurse. I'll take a few details before the doctor joins.` },
    { who: 'patient', text: 'Hello. I wanted to talk about how I have been feeling, and my medicines.' },
    { who: 'nurse', text: 'Could you take your blood pressure on your home monitor and hold it up to the camera?' },
    { who: 'patient', text: 'It says 128 over 78, pulse 76.', share: { item: 'Home BP monitor reading', vitals: { bp: '128/78', hr: '76' } } },
    { who: 'nurse', text: 'And your oxygen reading on the finger clip?' },
    { who: 'patient', text: 'Ninety-seven percent.', share: { item: 'Pulse oximeter reading', vitals: { spo2: '97' } } },
    { who: 'nurse', text: 'Are you taking all your medicines as prescribed?' },
    { who: 'patient', text: 'Yes, every day.' },
  ]
}

// ---------------------------------------------------------------------------
export default function IntakeRoom() {
  const { id = 'a2' } = useParams()
  const { role } = useSession()
  const nav = useNavigate()
  const { visits, requests } = V.useVideoVisits()
  const visit = visits.find((v) => v.appointmentId === id)
  const patient = visit ? PATIENTS.find((p) => p.id === visit.patientId) : undefined

  // The nurse opens the video first: arriving here starts the intake call.
  const starting = useRef(false)
  useEffect(() => {
    if (role !== 'team' || visit?.stage !== 'waiting-nurse' || starting.current) return
    starting.current = true
    void V.startNurseIntake(id).finally(() => { starting.current = false })
  }, [role, visit?.stage, id])

  if (role === 'provider') return <Navigate to={`/app/video/${id}`} replace />

  if (!visit || !patient || visit.stage === 'done') {
    return (
      <CallOverlay>
        <div className="flex-1 grid place-items-center p-5">
          <Card className="max-w-md w-full p-8 text-center animate-fade-up">
            <span className="mx-auto size-12 rounded-2xl bg-stone-100 grid place-items-center"><Video className="size-6 text-muted" /></span>
            <h1 className="mt-4 font-semibold text-lg">{visit?.stage === 'done' ? 'This visit has finished' : 'No one is waiting for this visit'}</h1>
            <p className="mt-1 text-[13.5px] text-muted">
              {visit?.stage === 'done'
                ? `${patient?.name.split(' ')[0] ?? 'The patient'}'s call with ${DOCTOR.short} ended ${visit.endedAt ? `at ${fmtTime(visit.endedAt)}` : ''}.`
                : 'The patient appears in the waiting room as soon as they open their visit link and pass the device check.'}
            </p>
            <Button className="mt-5" icon={<ArrowLeft className="size-4" />} onClick={() => nav('/app/video')}>Back to the waiting room</Button>
          </Card>
        </div>
      </CallOverlay>
    )
  }

  if (visit.stage === 'waiting-nurse') {
    return (
      <CallOverlay dark>
        <div className="flex-1 grid place-items-center text-white">
          <div className="text-center animate-fade-up">
            <div className="relative mx-auto w-fit">
              <span className="absolute inset-0 rounded-full animate-ping bg-white/10" />
              <Avatar name={patient.name} size={96} className="ring-4 ring-white/10" />
            </div>
            <div className="mt-6 font-display text-2xl">Opening the intake video with {patient.name.split(' ')[0]}…</div>
            <div className="mt-2 text-sm text-white/55 flex items-center justify-center gap-2"><Lock className="size-3.5" /> End-to-end encrypted · {DOCTOR.short} is not on this call yet</div>
            <Loader2 className="mx-auto mt-6 size-5 animate-spin text-white/50" />
          </div>
        </div>
      </CallOverlay>
    )
  }

  return <IntakeCall key={id} visit={visit} patient={patient} requests={requests.filter((r) => r.appointmentId === id)} />
}

// ---------------------------------------------------------------------------
function IntakeCall({ visit, patient, requests }: { visit: V.VideoVisit; patient: Patient; requests: V.JoinRequest[] }) {
  const id = visit.appointmentId
  const nav = useNavigate()
  const toast = useToast()
  const now = useNow()
  const first = patient.name.split(' ')[0]
  const stage = visit.stage
  const intake = visit.intake ?? V.blankIntake(visit)
  const sent = stage === 'ready' || stage === 'with-doctor'

  const [mic, setMic] = useState(true)
  const [cam, setCam] = useState(true)
  const [tab, setTab] = useState<PanelTab>('intake')
  const [panelOpen, setPanelOpen] = useState(false)
  const [invite, setInvite] = useState(false)
  const [leave, setLeave] = useState(false)
  const [sending, setSending] = useState(false)
  const [tried, setTried] = useState(false)

  useSimulatedArrivals(id)

  // The intake conversation: the patient answers and shares readings, which
  // land in the nurse's form as they come in.
  const script = useMemo(() => intakeScript(patient), [patient])
  const [line, setLine] = useState(() => {
    // Resume after what was already shared, if the nurse stepped out and came back.
    let last = 0
    script.forEach((l, i) => { if (l.share && visit.intake?.shared.includes(l.share.item)) last = i + 1 })
    return last
  })
  useEffect(() => {
    if (stage !== 'with-nurse' || line >= script.length) return
    const t = setTimeout(() => {
      const l = script[line]
      if (l.share) {
        V.shareWithNurse(id, l.share.item, { vitals: l.share.vitals, symptoms: l.share.symptoms })
        const filled = Object.entries(l.share.vitals ?? {}).map(([k, v]) => `${VITAL_FIELDS.find((f) => f.k === k)?.label ?? k} ${v}`)
        toast.info(`${first} shared: ${l.share.item}${filled.length ? ` · ${filled.join(', ')} filled in` : ''}`)
      }
      setLine((i) => i + 1)
    }, line === 0 ? 1500 : 3400)
    return () => clearTimeout(t)
  }, [stage, line, script, id, first]) // eslint-disable-line react-hooks/exhaustive-deps
  const current = stage === 'with-nurse' && line > 0 ? script[Math.min(line, script.length) - 1] : undefined
  const patientSpeaking = current?.who === 'patient' && line <= script.length

  const elapsed = (now - new Date(visit.nurseJoinedAt ?? visit.joinedAt).getTime()) / 1000
  const pending = requests.filter((r) => r.status === 'pending')
  const inCall = requests.filter((r) => r.status === 'accepted' && r.arrived)
  const missing = missingForDoctor(intake)

  const update = (patch: Partial<V.NurseIntake>) => V.saveIntakeDraft(id, { ...intake, ...patch })
  const openTab = (t: PanelTab) => { setTab(t); setPanelOpen(true) }

  const send = async () => {
    setTried(true)
    if (missing.length) { openTab('intake'); toast.error(`Still needed: ${missing.join(', ')}`); return }
    setSending(true)
    await V.sendToDoctor(id, intake, NURSE.name)
    setSending(false)
    toast.success(`Details sent to ${DOCTOR.short} · ${first} is now in the doctor's queue`)
  }

  const stageChip = stage === 'with-nurse'
    ? <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-amber-400/15 text-amber-200 text-[12px] font-semibold"><ClipboardCheck className="size-3.5" /> Intake · {DOCTOR.short} not on the call</span>
    : stage === 'ready'
      ? <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-sky-400/15 text-sky-200 text-[12px] font-semibold"><Send className="size-3.5" /> Sent · in {DOCTOR.short}'s queue</span>
      : <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-emerald-400/15 text-emerald-200 text-[12px] font-semibold"><Stethoscope className="size-3.5" /> {DOCTOR.short} has joined</span>

  const panel = (
    <aside className={cn('flex-col bg-surface text-ink lg:rounded-2xl overflow-hidden min-h-0',
      'lg:static lg:w-[420px] xl:w-[440px] lg:shrink-0',
      panelOpen ? 'flex fixed inset-x-0 bottom-0 top-[18%] z-30 rounded-t-3xl shadow-pop' : 'hidden lg:flex')}>
      <div className="flex items-center justify-between px-4 pt-3 lg:hidden">
        <span className="text-sm font-semibold">Intake for {DOCTOR.short}</span>
        <button onClick={() => setPanelOpen(false)} className="p-1.5 rounded-lg hover:bg-stone-100 cursor-pointer" aria-label="Close panel"><X className="size-4" /></button>
      </div>
      <Tabs className="px-2 shrink-0" value={tab} onChange={setTab} tabs={[
        { id: 'intake', label: <span className="inline-flex items-center gap-1.5"><ClipboardCheck className="size-3.5" />Intake</span> },
        { id: 'requests', label: 'Join requests', count: pending.length || undefined },
        { id: 'patient', label: 'Patient' },
      ]} />
      <div className="flex-1 min-h-0 overflow-y-auto scroll-thin">
        {tab === 'intake' && (sent
          ? <SentSummary visit={visit} intake={intake} first={first} />
          : <IntakeForm intake={intake} patient={patient} update={update} missing={tried ? missing : []} />)}
        {tab === 'requests' && (
          <div className="p-4 space-y-3">
            <div className="flex items-start gap-3">
              <p className="flex-1 text-[12.5px] text-muted">You're the nurse for this visit. Nobody joins {first}'s call until you accept them.</p>
              <Button size="sm" variant="secondary" icon={<UserPlus className="size-3.5" />} onClick={() => setInvite(true)}>Invite</Button>
            </div>
            <RequestList requests={sortRequests(requests)} canDecide canRemove removerName={NURSE.name} empty={`No one has asked to join ${first}'s call.`} />
          </div>
        )}
        {tab === 'patient' && <PatientContext patient={patient} />}
      </div>
      {tab === 'intake' && !sent && (
        <div className="shrink-0 border-t border-line p-3.5 bg-surface">
          {tried && missing.length > 0 && (
            <p className="mb-2 text-[12px] text-rose-700 flex items-start gap-1.5"><AlertTriangle className="size-3.5 mt-0.5 shrink-0" /> Still needed: {missing.join(', ')}</p>
          )}
          <Button className="w-full" size="lg" loading={sending} icon={<Send className="size-4" />} onClick={send}>Send details to {DOCTOR.short}</Button>
          <p className="mt-2 text-[11.5px] text-muted text-center">{first} joins {DOCTOR.short}'s queue only after you send this.</p>
        </div>
      )}
    </aside>
  )

  return (
    <CallOverlay dark>
      <div className="shrink-0 h-16 px-3 sm:px-5 flex items-center gap-3 text-white border-b border-white/[0.06]">
        <button onClick={() => setLeave(true)} className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-[13px] text-white/70 hover:text-white hover:bg-white/[0.06] cursor-pointer"><ArrowLeft className="size-4" /><span className="hidden sm:inline">Waiting room</span></button>
        <div className="h-6 w-px bg-white/10" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[14.5px] truncate">{patient.name}</span>
            <span className="hidden md:inline text-[12.5px] text-white/60 truncate">· {patient.age}{patient.sex} · {patient.mrn}</span>
          </div>
          <div className="flex items-center gap-2 text-[11.5px] text-white/60"><Lock className="size-3" /> E2E encrypted · {visit.device.browser}</div>
        </div>
        <span className="hidden md:inline-flex">{stageChip}</span>
        <div className="flex items-center gap-2 h-9 px-3 rounded-xl bg-white/[0.06] tabular-nums"><Timer className="size-4 text-white/50" /><span className="text-[14px] font-semibold">{mmss(Math.max(0, elapsed))}</span></div>
        <button onClick={() => openTab(pending.length ? 'requests' : 'intake')} className="lg:hidden relative size-9 grid place-items-center rounded-xl bg-white/[0.06] cursor-pointer" aria-label="Open intake panel">
          <PanelRight className="size-4" />
          {pending.length > 0 && <span className="absolute -top-1 -right-1 size-4 rounded-full bg-amber-400 text-ink text-[10px] grid place-items-center font-bold">{pending.length}</span>}
        </button>
      </div>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 p-3 sm:p-4">
        <div className="flex-1 min-h-0 min-w-0 flex flex-col gap-3">
          <div className="md:hidden">{stageChip}</div>
          {stage === 'ready' && (
            <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-sky-500/15 text-sky-100 text-[13px] animate-fade-up">
              <Send className="size-4 shrink-0" />
              <span className="flex-1">Details sent {visit.readyAt ? `at ${fmtTime(visit.readyAt)}` : ''}. {first} is in {DOCTOR.short}'s queue — stay until the doctor joins, or leave and {first} keeps their place.</span>
            </div>
          )}
          {pending.length > 0 && (
            <button onClick={() => openTab('requests')} className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-amber-400/15 text-amber-100 text-[13px] text-left cursor-pointer hover:bg-amber-400/20 transition animate-fade-up">
              <Users className="size-4 shrink-0" />
              <span className="flex-1 min-w-0 truncate"><b className="font-semibold">{pending[0].name}</b> {pending.length > 1 ? `and ${pending.length - 1} more want` : 'wants'} to join · invited by {pending[0].invitedBy.name}</span>
              <span className="font-semibold shrink-0">Review</span>
            </button>
          )}
          <div className="relative flex-1 min-h-[260px] rounded-3xl overflow-hidden bg-panel-2 ring-1 ring-white/[0.06]">
            <PatientTile name={patient.name} speaking={patientSpeaking} degraded={false} />
            <div className="absolute left-4 bottom-4 flex items-center gap-2 h-9 pl-2 pr-3 rounded-xl bg-black/35 backdrop-blur text-white text-[13px]">
              <Mic className="size-4 text-white/70" />
              <span className="font-medium">{patient.name}</span>
              <NetBars n={visit.device.networkBars} />
            </div>
            {current && (
              <div className="absolute left-4 right-4 sm:right-56 bottom-16 text-center pointer-events-none">
                <span key={line} className="inline-block max-w-[600px] px-3 py-1.5 rounded-lg bg-black/55 backdrop-blur text-white text-[13.5px] leading-snug animate-fade-up">
                  <span className="text-white/55 mr-1.5">{current.who === 'nurse' ? 'You' : first}:</span>{current.text}
                </span>
              </div>
            )}
            <div className="absolute right-3 top-3 flex flex-col gap-2 w-32 sm:w-44">
              {stage === 'with-doctor' && <SmallTile name={DOCTOR.name} role="Doctor" />}
              {inCall.map((r) => (
                <SmallTile key={r.id} name={r.name} role={r.relation.split(' · ')[0]} onRemove={() => { V.removeFromCall(r.id, NURSE.name); toast.info(`${r.name} removed from the call`) }} />
              ))}
            </div>
            <div className="absolute right-3 bottom-3 w-32 sm:w-48 aspect-video rounded-2xl overflow-hidden ring-2 ring-white/20 shadow-pop">
              {cam ? (
                webcamFeedFor(NURSE.name)
                  ? <img src={webcamFeedFor(NURSE.name)} alt={NURSE.name} className="size-full object-cover object-top" />
                  : <div className="absolute inset-0 bg-panel grid place-items-center"><Avatar name={NURSE.name} size={44} /></div>
              ) : <div className="absolute inset-0 bg-panel grid place-items-center text-white/50"><CameraOff className="size-5" /></div>}
              <span className="absolute left-2 bottom-1.5 px-1.5 py-0.5 rounded bg-black/45 backdrop-blur text-[11px] text-white/90 flex items-center gap-1">{!mic && <MicOff className="size-3 text-rose-400" />} You · Nurse</span>
            </div>
          </div>

          <div className="shrink-0 flex items-center gap-1.5 sm:gap-2 overflow-x-auto scroll-thin px-1 py-1 sm:justify-center">
            <Ctl label={mic ? 'Mute' : 'Unmute'} off={!mic} onClick={() => setMic(!mic)} icon={mic ? <Mic /> : <MicOff />} />
            <Ctl label={cam ? 'Stop video' : 'Start video'} off={!cam} onClick={() => setCam(!cam)} icon={cam ? <Camera /> : <CameraOff />} />
            <Ctl label="Intake" active={panelOpen && tab === 'intake'} onClick={() => openTab('intake')} icon={<ClipboardCheck />} />
            <Ctl label="Invite" onClick={() => setInvite(true)} icon={<UserPlus />} />
            <Ctl label="Requests" badge={pending.length} active={panelOpen && tab === 'requests'} onClick={() => openTab('requests')} icon={<Users />} />
            <div className="w-px h-10 bg-white/10 mx-1 shrink-0" />
            {stage === 'with-nurse' && (
              <button onClick={send} className="lg:hidden shrink-0 h-12 px-4 rounded-2xl bg-brand hover:bg-brand-600 text-white text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer transition"><Send className="size-4" /> Send to {DOCTOR.short}</button>
            )}
            <button onClick={() => setLeave(true)} className="shrink-0 h-12 px-5 rounded-2xl bg-white/[0.08] hover:bg-white/[0.15] text-white text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer transition"><ArrowLeft className="size-4" /> Leave</button>
          </div>
        </div>
        {panel}
      </div>

      <InviteModal open={invite} onClose={() => setInvite(false)} appointmentId={id} invitedBy={{ name: NURSE.name, role: 'nurse' }} />
      <Modal open={leave} onClose={() => setLeave(false)} size="sm"
        title={stage === 'with-doctor' ? 'Leave the call?' : 'Leave the intake call?'}
        subtitle={stage === 'with-nurse'
          ? `${first} stays connected and waits for you. Your notes are kept — ${DOCTOR.short} can't admit ${first} until you send the details.`
          : stage === 'ready'
            ? `${first} keeps their place in ${DOCTOR.short}'s queue.`
            : `${DOCTOR.short} and ${first} carry on without you.`}
        footer={<><Button variant="ghost" onClick={() => setLeave(false)}>Stay</Button><Button variant="dark" onClick={() => { setLeave(false); nav('/app/video') }}>Leave call</Button></>}>
        <p className="text-[13.5px] text-muted">You can come back from the waiting room at any time.</p>
      </Modal>
    </CallOverlay>
  )
}

// ---------------------------------------------------------------------------
function IntakeForm({ intake, patient, update, missing }: { intake: V.NurseIntake; patient: Patient; update: (p: Partial<V.NurseIntake>) => void; missing: string[] }) {
  const [sym, setSym] = useState('')
  const miss = (label: string) => missing.some((m) => m.startsWith(label))
  const addSym = () => {
    const s = sym.trim()
    if (s && !intake.symptoms.includes(s)) update({ symptoms: [...intake.symptoms, s] })
    setSym('')
  }
  const steps = [
    { label: 'Details', done: !!intake.complaint.trim() },
    { label: 'Vitals', done: !missingForDoctor(intake).some((m) => ['Blood pressure', 'Heart rate', 'SpO₂'].includes(m) || m.startsWith('Temperature') || m === 'Weight' || m === 'Breathing rate') },
    { label: 'Checks', done: intake.medsReviewed && intake.allergiesConfirmed },
  ]
  return (
    <div className="p-4 space-y-5">
      <ol className="grid grid-cols-3 gap-2">
        {steps.map((s, i) => (
          <li key={s.label} className={cn('flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[12px] font-medium', s.done ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-muted')}>
            {s.done ? <CheckCircle2 className="size-3.5" /> : <span className="size-4 rounded-full ring-1 ring-current grid place-items-center text-[10px]">{i + 1}</span>}{s.label}
          </li>
        ))}
      </ol>

      <section>
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">Reason for visit · in the patient's words</div>
        <Textarea className={cn('min-h-[70px]', miss('Reason') && 'border-rose-400')} value={intake.complaint} onChange={(e) => update({ complaint: e.target.value })} />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {intake.symptoms.map((s) => (
            <span key={s} className="inline-flex items-center gap-1 text-[12px] pl-2 pr-1 py-0.5 rounded-md bg-stone-100 text-stone-700">
              {s}
              <button type="button" onClick={() => update({ symptoms: intake.symptoms.filter((x) => x !== s) })} className="size-4 grid place-items-center rounded hover:bg-stone-200 cursor-pointer" aria-label={`Remove ${s}`}><X className="size-3" /></button>
            </span>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <Input className="flex-1" placeholder="Add a symptom" value={sym} onChange={(e) => setSym(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSym() } }} />
          <Button variant="secondary" icon={<Plus className="size-4" />} onClick={addSym} disabled={!sym.trim()}>Add</Button>
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11.5px] font-semibold uppercase tracking-wider text-muted">Vitals</span>
          <span className="text-[11.5px] text-muted">Confirm each reading on camera</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {VITAL_FIELDS.map((f) => {
            const v = intake.vitals[f.k]
            const flag = vitalFlag(f.k, v)
            const bad = missing.some((m) => m.startsWith(f.label) || (f.k === 'spo2' && m === 'SpO₂'))
            return (
              <label key={f.k} className="block">
                <span className="flex items-center justify-between text-[12px] font-medium text-ink/80 mb-1">
                  <span>{f.label}{['bp', 'hr', 'spo2'].includes(f.k) && <span className="text-rose-600"> *</span>}</span>
                  {flag && <span className={cn('text-[10.5px] font-semibold uppercase', flag === 'high' ? 'text-rose-600' : 'text-amber-600')}>{flag}</span>}
                </span>
                <div className="relative">
                  <Input value={v} inputMode={f.mode} placeholder={f.placeholder} aria-invalid={bad}
                    className={cn('pr-12 tabular-nums', bad && 'border-rose-400', flag === 'high' && 'text-rose-700', flag === 'low' && 'text-amber-700')}
                    onChange={(e) => update({ vitals: { ...intake.vitals, [f.k]: e.target.value } })} />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11.5px] text-muted pointer-events-none">{f.unit}</span>
                </div>
              </label>
            )
          })}
        </div>
      </section>

      <section>
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">Shared by {patient.name.split(' ')[0]} on the call</div>
        {intake.shared.length ? (
          <ul className="space-y-1.5">
            {intake.shared.map((s) => (
              <li key={s} className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-line text-[12.5px] animate-fade-up"><Paperclip className="size-3.5 text-brand shrink-0" /><span className="flex-1 truncate">{s}</span><Badge tone="brand">Attached</Badge></li>
            ))}
          </ul>
        ) : <p className="text-[12.5px] text-muted">Readings, photos and reports the patient shows you appear here and go to the doctor with your notes.</p>}
      </section>

      <section className="space-y-2.5">
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted">Checks</div>
        <div className={cn('rounded-xl border p-3 space-y-2.5', (miss('Medicines') || miss('Allergies')) ? 'border-rose-300' : 'border-line')}>
          <Checkbox checked={intake.medsReviewed} onChange={(v) => update({ medsReviewed: v })} label={<span className="text-[13px]">Medicines reviewed with the patient</span>} />
          <Checkbox checked={intake.allergiesConfirmed} onChange={(v) => update({ allergiesConfirmed: v })} label={<span className="text-[13px]">Allergies confirmed · {patient.allergies.length ? patient.allergies.join(', ') : 'none known'}</span>} />
        </div>
      </section>

      <section>
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">Notes for {DOCTOR.short}</div>
        <Textarea className="min-h-[80px]" placeholder="e.g. Pitting oedema visible on camera, using two pillows at night" value={intake.notes} onChange={(e) => update({ notes: e.target.value })} />
      </section>
    </div>
  )
}

function SentSummary({ visit, intake, first }: { visit: V.VideoVisit; intake: V.NurseIntake; first: string }) {
  return (
    <div className="p-4 space-y-4">
      <div className={cn('rounded-xl p-3.5 text-[13px] flex gap-2.5', visit.stage === 'with-doctor' ? 'bg-emerald-50 text-emerald-900 border border-emerald-200' : 'bg-sky-50 text-sky-900 border border-sky-200')}>
        {visit.stage === 'with-doctor' ? <Stethoscope className="size-4 shrink-0 mt-0.5" /> : <Clock className="size-4 shrink-0 mt-0.5" />}
        <div>
          <div className="font-semibold">{visit.stage === 'with-doctor' ? `${DOCTOR.short} is with ${first}` : `Waiting for ${DOCTOR.short} to admit ${first}`}</div>
          <div className="text-[12.5px] opacity-80">
            Sent by {intake.sentBy ?? NURSE.name}{intake.sentAt ? ` at ${fmtTime(intake.sentAt)}` : ''}{visit.admittedAt ? ` · admitted at ${fmtTime(visit.admittedAt)}` : ''}
          </div>
        </div>
      </div>
      <IntakeSummary intake={intake} compact />
    </div>
  )
}

function PatientContext({ patient }: { patient: Patient }) {
  const ctx = useAsync(() => M.clinicalContext(patient.id), [patient.id])
  if (ctx.loading || !ctx.data) return <div className="p-4 space-y-3"><Skeleton className="h-14" /><Skeleton className="h-24" /><Skeleton className="h-32" /></div>
  return (
    <div className="p-4 space-y-5">
      <div className="flex items-center gap-3">
        <Avatar name={patient.name} size={44} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-[14.5px] truncate">{patient.name}</div>
          <div className="text-[12.5px] text-muted">{patient.age}{patient.sex} · {patient.mrn} · {patient.blood}</div>
        </div>
        <Badge tone={patient.risk === 'high' ? 'danger' : patient.risk === 'moderate' ? 'warning' : 'success'}>{patient.risk} risk</Badge>
      </div>
      <section>
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">Conditions</div>
        <div className="flex flex-wrap gap-1.5">{patient.conditions.map((c) => <span key={c} className="text-[12.5px] px-2 py-1 rounded-lg bg-stone-100">{c}</span>)}</div>
      </section>
      <section>
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">Allergies</div>
        {patient.allergies.length
          ? <div className="flex flex-wrap gap-1.5">{patient.allergies.map((a) => <span key={a} className="text-[12.5px] px-2 py-1 rounded-lg bg-rose-50 text-rose-700 ring-1 ring-rose-200 inline-flex items-center gap-1"><AlertTriangle className="size-3" />{a}</span>)}</div>
          : <span className="text-[13px] text-muted">No known allergies</span>}
      </section>
      <section>
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">Medicines to review</div>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {ctx.data.meds.map((m) => (
            <li key={m.drug} className="flex items-center gap-2.5 px-3 py-2">
              <Pill className="size-3.5 text-brand shrink-0" />
              <span className="flex-1 min-w-0"><span className="text-[13px] font-medium">{m.drug}</span> <span className="text-[12.5px] text-muted">{m.strength}</span><span className="block text-[11.5px] text-muted">{m.freq}</span></span>
            </li>
          ))}
        </ul>
      </section>
      <p className="text-[12px] text-muted flex items-start gap-1.5"><ShieldCheck className="size-3.5 text-emerald-600 shrink-0 mt-0.5" />Shown because you are the nurse on this visit. Opening the full chart is logged.</p>
      <p className="text-[12px] text-muted flex items-start gap-1.5"><HeartPulse className="size-3.5 shrink-0 mt-0.5" />Readings sent from the patient's home devices before the call are already filled in on the intake.</p>
    </div>
  )
}
