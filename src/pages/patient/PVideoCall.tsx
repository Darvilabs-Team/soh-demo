import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, Camera, CameraOff, Check, CheckCircle2, ChevronRight, ClipboardCheck, Clock, FileUp, Hourglass, Lightbulb, Lock, MessageSquare, Mic, MicOff, PhoneOff,
  RefreshCw, Send, ShieldCheck, Signal, Sparkles, Star, SwitchCamera, UserPlus, Users, Volume2, Wifi, WifiOff, X,
} from '../../components/icons'
import { AIBadge, Avatar, Badge, Button, Card, Field, Input, Progress, Select, Skeleton, Textarea } from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import { callName, InviteModal, useJoinNotices, useSimulatedArrivals, useSimulatedNurseApproval } from '../../components/CallAccess'
import { missingForDoctor } from '../../components/NurseIntake'
import { api } from '../../lib/api'
import { useAction, useAsync, useToast } from '../../lib/hooks'
import { cn, fmtDay, fmtTime } from '../../lib/utils'
import { webcamFeedFor } from '../../lib/media'
import { findAppointment, networkTest, rateCall } from '../../lib/mock/portal1'
import * as V from '../../lib/mock/videoVisits'
import { Overlay } from '../../components/motion'

const NURSE = V.ASSIGNED_NURSE
type Phase = 'prejoin' | 'visit' | 'ended'

export default function PVideoCall() {
  const { id = 'a2' } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const visitQ = useAsync(async () => {
    const a = await findAppointment(id)
    return { a, p: a ? await api.provider(a.providerId) : undefined }
  }, [id])
  const appt = { data: visitQ.data?.a, loading: visitQ.loading }
  const prov = { data: visitQ.data?.p }
  const { visits } = V.useVideoVisits()
  const visit = visits.find((v) => v.appointmentId === id)
  const [phase, setPhase] = useState<Phase>('prejoin')
  const [mic, setMic] = useState(true)
  const [cam, setCam] = useState(true)
  const [duration, setDuration] = useState(0)
  const stage = phase === 'visit' ? visit?.stage : undefined

  // The people on the other end. In the patient's own app the nurse and the
  // doctor are simulated: the nurse opens the video, takes the details and
  // sends them; the doctor admits from the queue.
  useEffect(() => {
    if (stage === 'waiting-nurse') {
      const t = setTimeout(() => { if (V.visitFor(id)?.stage === 'waiting-nurse') void V.startNurseIntake(id) }, 6000)
      return () => clearTimeout(t)
    }
    if (stage === 'ready') {
      const t = setTimeout(() => {
        if (V.visitFor(id)?.stage !== 'ready') return
        toast.info(`${prov.data?.name ?? 'Your doctor'} is admitting you…`)
        void V.admitToDoctor(id)
      }, 6000)
      return () => clearTimeout(t)
    }
  }, [stage, id]) // eslint-disable-line react-hooks/exhaustive-deps

  const doctor = prov.data?.name ?? 'Your doctor'
  if (appt.loading)
    return <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-6"><Skeleton className="h-[460px] rounded-3xl" /><Skeleton className="h-[460px] rounded-2xl" /></div>
  if (!appt.data)
    return (
      <Card className="p-10 text-center max-w-lg mx-auto">
        <h2 className="font-semibold text-lg">This visit link has expired</h2>
        <p className="text-muted text-sm mt-1">The appointment may have been rescheduled. Check your appointments for the latest link.</p>
        <Button className="mt-5" onClick={() => nav('/portal/appointments')}>My appointments</Button>
      </Card>
    )

  const a = appt.data
  const leave = () => { V.patientLeft(id); setPhase('prejoin') }
  const end = (secs: number) => { V.endVisit(id); setDuration(secs); setPhase('ended') }

  return (
    <>
      {(phase === 'prejoin' || (phase === 'visit' && (!visit || visit.stage === 'done'))) && (
        <PreJoin apptId={id} doctor={doctor} specialty={prov.data?.specialty ?? ''} when={a.start} mic={mic} cam={cam} setMic={setMic} setCam={setCam}
          onJoin={async () => { await api.joinCall(id); await V.patientJoined(id, a.patientId); setPhase('visit') }}
          onBack={() => nav('/portal/appointments')} />
      )}
      {phase === 'visit' && visit && (visit.stage === 'waiting-nurse' || visit.stage === 'ready') && (
        <Waiting apptId={id} doctor={doctor} kind={visit.stage === 'waiting-nurse' ? 'nurse' : 'doctor'} onLeave={leave} />
      )}
      {phase === 'visit' && visit && (visit.stage === 'with-nurse' || visit.stage === 'with-doctor') && (
        <InCall key={visit.stage} apptId={id} mode={visit.stage === 'with-nurse' ? 'nurse' : 'doctor'} doctor={doctor} specialty={prov.data?.specialty ?? ''}
          mic={mic} cam={cam} setMic={setMic} setCam={setCam} onLeave={leave} onEnd={end} />
      )}
      {phase === 'ended' && <Ended apptId={id} doctor={doctor} duration={duration} />}
    </>
  )
}

// ---------------------------------------------------------------------------
// Pre-join device check
// ---------------------------------------------------------------------------
function useLevel(active: boolean) {
  const [lv, setLv] = useState<number[]>(Array(14).fill(0.1))
  useEffect(() => {
    if (!active) { setLv(Array(14).fill(0.05)); return }
    const t = setInterval(() => {
      const base = Math.random() < 0.3 ? 0.15 : 0.35 + Math.random() * 0.6
      setLv(Array.from({ length: 14 }, (_, i) => Math.max(0.06, Math.min(1, base * (1 - Math.abs(i - 6.5) / 9) + (Math.random() - 0.5) * 0.25))))
    }, 120)
    return () => clearInterval(t)
  }, [active])
  return lv
}

function PreJoin({ apptId, doctor, specialty, when, mic, cam, setMic, setCam, onJoin, onBack }: { apptId: string; doctor: string; specialty: string; when: string; mic: boolean; cam: boolean; setMic: (v: boolean) => void; setCam: (v: boolean) => void; onJoin: () => Promise<void>; onBack: () => void }) {
  const { member, isFamilyManager } = usePortalMember()
  const { requests } = V.useVideoVisits()
  const selfName = isFamilyManager ? 'Kamala Shrestha' : member.name
  const invited = requests.filter((r) => r.appointmentId === apptId && (r.status === 'accepted' || r.status === 'pending') && r.name !== selfName)
  const level = useLevel(mic)
  const [net, setNet] = useState<{ pct: number; res?: Awaited<ReturnType<typeof networkTest>> }>({ pct: 0 })
  const [speaker, setSpeaker] = useState<'idle' | 'playing' | 'ok'>('idle')
  const [joining, setJoining] = useState(false)

  const runNet = async () => {
    setNet({ pct: 0 })
    const t = setInterval(() => setNet((n) => ({ ...n, pct: Math.min(95, n.pct + 7 + Math.random() * 8) })), 150)
    const res = await networkTest()
    clearInterval(t)
    setNet({ pct: 100, res })
  }
  useEffect(() => { runNet() }, [])

  const playTone = () => {
    setSpeaker('playing')
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const ctx = new Ctx()
      ;[523.25, 659.25, 783.99].forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain()
        o.frequency.value = f; o.type = 'sine'
        g.gain.setValueAtTime(0, ctx.currentTime + i * 0.22)
        g.gain.linearRampToValueAtTime(0.12, ctx.currentTime + i * 0.22 + 0.03)
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.22 + 0.5)
        o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + i * 0.22); o.stop(ctx.currentTime + i * 0.22 + 0.55)
      })
      setTimeout(() => ctx.close(), 1400)
    } catch { /* audio not available */ }
    setTimeout(() => setSpeaker('ok'), 1300)
  }
  const checks = [mic, cam, speaker === 'ok', net.pct === 100]
  const ready = net.pct === 100

  return (
    <div>
      <button onClick={onBack} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink cursor-pointer"><ArrowLeft className="size-4" />Appointments</button>
      <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-6 items-start">
        <div className="space-y-4 animate-fade-up">
          <div className="relative aspect-video rounded-3xl overflow-hidden bg-panel grain">
            {cam ? (() => {
              const selfPerson = member.relation === 'Self' || !isFamilyManager ? member.name : 'Kamala Shrestha'
              const camFeed = webcamFeedFor(selfPerson)
              return camFeed ? (
                <div className="absolute inset-0">
                  <img src={camFeed} alt={selfPerson} className="size-full object-cover object-top" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/20" />
                  <div className="absolute bottom-16 inset-x-0 flex justify-center">
                    <span className="px-3 py-1 rounded-full bg-black/45 backdrop-blur text-white/90 text-[12px] flex items-center gap-1.5">
                      <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />Camera preview · FaceTime HD Camera
                    </span>
                  </div>
                </div>
              ) : (
                <div className="absolute inset-0 grid place-items-center">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.10),transparent_60%)]" />
                  <div className="relative flex flex-col items-center">
                    <Avatar name={selfPerson} size={120} className="ring-4 ring-white/10" />
                    <div className="mt-4 text-white/70 text-[13px] flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />Camera preview · FaceTime HD Camera</div>
                  </div>
                  <div className="absolute inset-[12%] border-2 border-white/10 rounded-[40%] pointer-events-none" />
                </div>
              )
            })() : (
              <div className="absolute inset-0 grid place-items-center text-white/60"><div className="text-center"><CameraOff className="size-10 mx-auto" /><div className="mt-2 text-sm">Camera is off</div></div></div>
            )}
            <div className="absolute top-4 left-4 h-8 px-3 rounded-full bg-black/40 backdrop-blur text-white text-[12px] font-medium flex items-center gap-1.5"><Lock className="size-3.5" />End-to-end encrypted</div>
            <div className="absolute bottom-4 inset-x-0 flex justify-center gap-3">
              <RoundBtn on={mic} onClick={() => setMic(!mic)} label={mic ? 'Mute' : 'Unmute'}>{mic ? <Mic /> : <MicOff />}</RoundBtn>
              <RoundBtn on={cam} onClick={() => setCam(!cam)} label={cam ? 'Camera off' : 'Camera on'}>{cam ? <Camera /> : <CameraOff />}</RoundBtn>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <Card className="p-4">
              <div className="flex items-center justify-between text-[13px] font-medium"><span className="flex items-center gap-1.5"><Mic className="size-4 text-brand" />Microphone</span>{mic && <Check className="size-4 text-emerald-600" />}</div>
              <div className="mt-3 h-8 flex items-center gap-[3px]">
                {level.map((v, i) => <span key={i} className={cn('flex-1 rounded-full transition-all duration-100', v > 0.7 ? 'bg-amber-400' : 'bg-brand')} style={{ height: `${Math.max(8, v * 100)}%`, opacity: mic ? 1 : 0.25 }} />)}
              </div>
              <div className="text-[11.5px] text-muted mt-2">{mic ? 'Say something — bars should move' : 'Microphone muted'}</div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center justify-between text-[13px] font-medium"><span className="flex items-center gap-1.5"><Volume2 className="size-4 text-brand" />Speaker</span>{speaker === 'ok' && <Check className="size-4 text-emerald-600" />}</div>
              <Button size="sm" variant="secondary" className="w-full mt-3" onClick={playTone} loading={speaker === 'playing'}>{speaker === 'ok' ? 'Play again' : 'Play test sound'}</Button>
              <div className="text-[11.5px] text-muted mt-2">{speaker === 'ok' ? 'Great — you heard the chime' : 'Check your volume is up'}</div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center justify-between text-[13px] font-medium"><span className="flex items-center gap-1.5"><Wifi className="size-4 text-brand" />Network</span>{net.res && <Check className="size-4 text-emerald-600" />}</div>
              <Progress value={net.pct} className="mt-4" tone={net.res ? 'success' : 'brand'} />
              <div className="text-[11.5px] text-muted mt-2 tabular-nums">{net.res ? `${net.res.quality} · ${net.res.down} Mbps ↓ · ${net.res.latency} ms` : `Testing connection… ${Math.round(net.pct)}%`}</div>
            </Card>
          </div>
        </div>

        <Card className="p-6 animate-fade-up lg:sticky lg:top-32">
          <div className="text-[12px] font-semibold uppercase tracking-[0.12em] text-brand">Video visit</div>
          <h1 className="font-display text-[28px] font-semibold leading-tight mt-2">Ready to join?</h1>
          <div className="mt-4 flex items-center gap-3 p-3 rounded-2xl bg-stone-50 border border-line/70">
            <Avatar name={doctor} size={44} online />
            <div className="min-w-0"><div className="font-semibold truncate">{doctor}</div><div className="text-[12.5px] text-muted truncate">{specialty} · {fmtDay(when)}, {fmtTime(when)}</div></div>
          </div>
          <div className="mt-3 rounded-2xl bg-brand-50/60 border border-brand-200/70 p-3.5 text-[12.5px]">
            <div className="font-semibold text-ink flex items-center gap-1.5"><ClipboardCheck className="size-4 text-brand" /> How your video visit works</div>
            <ol className="mt-1.5 space-y-1 text-muted leading-snug">
              <li className="flex gap-2"><span className="size-4 rounded-full bg-brand text-white text-[10px] font-bold grid place-items-center shrink-0 mt-px">1</span><span><b className="text-ink">{NURSE.name}</b>, your nurse, opens the video first and goes over your details and vitals with you.</span></li>
              <li className="flex gap-2"><span className="size-4 rounded-full bg-brand text-white text-[10px] font-bold grid place-items-center shrink-0 mt-px">2</span><span>{NURSE.first} sends them to <b className="text-ink">{doctor}</b> and you join the doctor's queue.</span></li>
              <li className="flex gap-2"><span className="size-4 rounded-full bg-brand text-white text-[10px] font-bold grid place-items-center shrink-0 mt-px">3</span><span>{callName(doctor)} joins the call — {NURSE.first} stays on too.</span></li>
            </ol>
            {invited.length > 0 && (
              <div className="mt-2.5 pt-2.5 border-t border-brand-200/60 text-muted">
                Also invited: {invited.map((r, i) => <span key={r.id}>{i > 0 && ', '}<b className="text-ink">{r.name}</b> ({r.status === 'accepted' ? `approved by ${NURSE.first}` : `waiting for ${NURSE.first}`})</span>)}
              </div>
            )}
            <div className="mt-2 text-muted">You can invite family or an interpreter during the call. {NURSE.first} approves who joins.</div>
          </div>
          {isFamilyManager && member.relation !== 'Self' && (
            <div className="mt-3 rounded-xl bg-ai-50 text-ai p-3 text-[12.5px] flex gap-2"><Users className="size-4 shrink-0 mt-0.5" />You're joining as family carer for {member.name.split(' ')[0]}. The doctor will see this as an assisted call.</div>
          )}

          <div className="mt-5 space-y-3">
            <Field label="Camera"><Select><option>FaceTime HD Camera</option><option>External USB webcam</option></Select></Field>
            <Field label="Microphone"><Select><option>MacBook Pro Microphone</option><option>AirPods Pro</option></Select></Field>
            <Field label="Speaker"><Select><option>MacBook Pro Speakers</option><option>AirPods Pro</option></Select></Field>
          </div>

          <div className="mt-5 flex items-center gap-2 text-[12.5px] text-muted">
            <span className="flex -space-x-1">{checks.map((c, i) => <span key={i} className={cn('size-5 rounded-full grid place-items-center ring-2 ring-surface', c ? 'bg-emerald-500 text-white' : 'bg-stone-200')}>{c && <Check className="size-3" strokeWidth={3} />}</span>)}</span>
            {checks.filter(Boolean).length} of 4 checks passed
          </div>
          <Button size="lg" className="w-full mt-4" disabled={!ready} loading={joining} onClick={async () => { setJoining(true); try { await onJoin() } finally { setJoining(false) } }}>
            {ready ? 'Join waiting room' : 'Checking your connection…'}
          </Button>
          <p className="text-[11.5px] text-muted text-center mt-3 flex items-center justify-center gap-1"><ShieldCheck className="size-3.5" />Not recorded · HIPAA-grade encryption · TURN relay ap-south-1</p>
        </Card>
      </div>
    </div>
  )
}

function RoundBtn({ on, onClick, label, children, danger, className }: { on?: boolean; onClick: () => void; label: string; children: ReactNode; danger?: boolean; className?: string }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} className={cn('size-12 rounded-full grid place-items-center [&>svg]:size-5 transition cursor-pointer active:scale-95', danger ? 'bg-rose-600 text-white hover:bg-rose-500' : on ? 'bg-white/15 text-white hover:bg-white/25 backdrop-blur' : 'bg-white text-panel hover:bg-white/90', className)}>
      {children}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Waiting: first for the nurse's intake video, then in the doctor's queue
// ---------------------------------------------------------------------------
const TIPS = ['Keep your medicine list or pill boxes nearby', 'Find a quiet, well-lit spot facing a window', 'Have your latest weight and BP readings ready', 'Write down any questions you want to ask']
function Waiting({ apptId, doctor, kind, onLeave }: { apptId: string; doctor: string; kind: 'nurse' | 'doctor'; onLeave: () => void }) {
  const toast = useToast()
  const { visits } = V.useVideoVisits()
  const visit = visits.find((v) => v.appointmentId === apptId)
  const [secs, setSecs] = useState(0)
  const [tip, setTip] = useState(0)
  const [ans, setAns] = useState<Record<string, string>>({ feeling: 'Bit worse', breath: '', meds: 'Yes, all of them', weight: '' })
  const [sent, setSent] = useState(false)
  const [sending, setSending] = useState(false)
  const drShort = callName(doctor)

  useEffect(() => {
    setSecs(0)
    const t = setInterval(() => setSecs((s) => s + 1), 1000)
    const tt = setInterval(() => setTip((x) => (x + 1) % TIPS.length), 2500)
    return () => { clearInterval(t); clearInterval(tt) }
  }, [kind])

  const share = async () => {
    setSending(true)
    await new Promise((r) => setTimeout(r, 600))
    const symptoms = ans.breath.trim() ? [...(visit?.intake?.symptoms ?? visit?.previsit.symptoms ?? []), ans.breath.trim()] : undefined
    V.shareWithNurse(apptId, `Answers before the call · feeling ${ans.feeling.toLowerCase()}, medicines: ${ans.meds.toLowerCase()}`, { symptoms, vitals: ans.weight ? { weight: ans.weight } : undefined })
    setSending(false)
    setSent(true)
    toast.success(`Answers shared with ${NURSE.first}, your nurse`)
  }

  const steps = [
    { label: `Video with ${NURSE.first}`, sub: 'Your nurse', done: kind === 'doctor' },
    { label: 'Details sent', sub: `To ${drShort}`, done: kind === 'doctor' },
    { label: drShort, sub: 'Your doctor', done: false },
  ]

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-6 items-start">
      <div className="relative overflow-hidden rounded-3xl bg-panel text-white grain min-h-[460px] flex flex-col items-center justify-center p-6 sm:p-8 text-center animate-fade-up">
        <style>{`@keyframes soh-breathe{0%,100%{transform:scale(.86);opacity:.35}50%{transform:scale(1.12);opacity:.08}}`}</style>
        <div className="relative size-48 grid place-items-center">
          {[0, 1, 2].map((i) => <span key={i} className="absolute inset-0 rounded-full bg-brand" style={{ animation: `soh-breathe 4.5s ${i * 1.5}s ease-in-out infinite` }} />)}
          <Avatar name={kind === 'nurse' ? NURSE.name : doctor} size={112} className="ring-4 ring-white/15 relative" />
        </div>
        <div className="mt-8 text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-200">{kind === 'nurse' ? 'Waiting room' : "Doctor's queue"}</div>
        <h1 className="font-display text-[26px] md:text-[32px] font-semibold leading-tight mt-2">
          {kind === 'nurse' ? `${NURSE.name}, your nurse, will start the video shortly` : `Your details are with ${drShort}`}
        </h1>
        <p className="text-white/65 mt-2 text-[14.5px] max-w-md">
          {kind === 'nurse'
            ? `${NURSE.first} will go over how you're feeling and check your vitals with you before ${drShort} joins.`
            : <>You're <b className="text-white">next in line</b> · {drShort} will admit you shortly</>}
        </p>
        <ol className="mt-6 grid grid-cols-3 gap-2 w-full max-w-md">
          {steps.map((s, i) => {
            const current = !s.done && (i === 0 ? kind === 'nurse' : i === 2 && kind === 'doctor')
            return (
              <li key={s.label} className={cn('rounded-xl px-2 py-2 text-[11.5px] leading-tight ring-1', s.done ? 'bg-emerald-400/15 ring-emerald-300/30 text-emerald-100' : current ? 'bg-white/10 ring-white/25 text-white' : 'bg-white/[0.04] ring-white/10 text-white/50')}>
                <span className="flex items-center justify-center gap-1 font-semibold">{s.done ? <Check className="size-3.5" /> : current ? <Clock className="size-3.5" /> : null}{s.label}</span>
                <span className="block opacity-75 mt-0.5">{s.sub}</span>
              </li>
            )
          })}
        </ol>
        <div className="mt-5 flex items-center gap-4 text-[13px] text-white/70">
          <span className="flex items-center gap-1.5"><Clock className="size-4" />Waiting {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</span>
          <span className="flex items-center gap-1.5"><Signal className="size-4 text-emerald-300" />Connection excellent</span>
        </div>
        <div className="mt-6 w-full max-w-sm rounded-2xl bg-white/[0.07] ring-1 ring-white/10 px-4 py-3 flex items-center gap-3 text-left">
          <Lightbulb className="size-5 text-amber-300 shrink-0" />
          <span key={tip} className="text-[13.5px] text-white/85 animate-fade-up">{TIPS[tip]}</span>
        </div>
        <button onClick={onLeave} className="mt-6 text-[13px] text-white/50 hover:text-white cursor-pointer">Leave waiting room</button>
      </div>

      {kind === 'nurse' ? (
        <Card className="p-6 animate-fade-up">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-[16px]">While you wait</h2>
            {sent ? <Badge tone="success" dot>Shared</Badge> : <Badge tone="brand">2 min</Badge>}
          </div>
          <p className="text-[13px] text-muted mt-1">A few quick questions. {NURSE.first} goes over them with you on the video, then sends everything to {drShort}.</p>
          <div className="mt-5 space-y-4">
            <div>
              <div className="text-[13px] font-medium text-ink/80 mb-2">How are you feeling compared to your last visit?</div>
              <div className="grid grid-cols-3 gap-2">
                {['Better', 'Same', 'Bit worse'].map((o) => <button key={o} onClick={() => setAns((a) => ({ ...a, feeling: o }))} className={cn('h-10 rounded-xl border-2 text-[13px] font-medium transition cursor-pointer', ans.feeling === o ? 'border-brand bg-brand-50 text-brand-700' : 'border-line hover:border-stone-300')}>{o}</button>)}
              </div>
            </div>
            <Field label="Any breathlessness, swelling or new symptoms?"><Textarea className="min-h-[70px]" placeholder="e.g. ankles swollen in the evening, need 2 pillows at night" value={ans.breath} onChange={(e) => setAns((a) => ({ ...a, breath: e.target.value }))} /></Field>
            <Field label="Taking all medicines as prescribed?">
              <Select value={ans.meds} onChange={(e) => setAns((a) => ({ ...a, meds: e.target.value }))}><option>Yes, all of them</option><option>Missed a few doses</option><option>Stopped one or more</option></Select>
            </Field>
            <Field label="This morning's weight (kg)"><Input type="number" step="0.1" placeholder="80.3" value={ans.weight} onChange={(e) => setAns((a) => ({ ...a, weight: e.target.value }))} /></Field>
            <Button className="w-full" variant={sent ? 'secondary' : 'primary'} loading={sending} icon={sent ? <Check className="size-4" /> : <Send className="size-4" />} onClick={share}>{sent ? 'Update answers' : `Share with ${NURSE.first}`}</Button>
          </div>
        </Card>
      ) : (
        <Card className="p-6 animate-fade-up">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-[16px]">What {NURSE.first} sent to {drShort}</h2>
            <Badge tone="success" dot>Sent</Badge>
          </div>
          <p className="text-[13px] text-muted mt-1">From your video with {NURSE.name}{visit?.intake?.sentAt ? ` at ${fmtTime(visit.intake.sentAt)}` : ''}. {drShort} reads this before talking to you.</p>
          {visit?.intake ? (
            <div className="mt-4 space-y-3 text-[13px]">
              <p className="font-medium leading-snug">{visit.intake.complaint}</p>
              <div className="grid grid-cols-3 gap-2">
                {([['BP', visit.intake.vitals.bp, ''], ['Pulse', visit.intake.vitals.hr, 'bpm'], ['SpO₂', visit.intake.vitals.spo2, '%'], ['Weight', visit.intake.vitals.weight, 'kg'], ['Temp', visit.intake.vitals.temp, '°C']] as const).filter(([, v]) => v).map(([l, v, u]) => (
                  <div key={l} className="rounded-xl bg-stone-50 border border-line/70 px-2.5 py-2">
                    <div className="text-[11px] text-muted">{l}</div>
                    <div className="font-semibold tabular-nums">{v}{u && <span className="text-[11px] font-normal text-muted"> {u}</span>}</div>
                  </div>
                ))}
              </div>
              {visit.intake.shared.length > 0 && <div className="text-[12.5px] text-muted">You shared: {visit.intake.shared.map((s) => s.split(' · ')[0]).join(', ')}</div>}
            </div>
          ) : <Skeleton className="mt-4 h-28" />}
          <p className="mt-4 text-[12px] text-muted flex items-start gap-1.5"><ShieldCheck className="size-3.5 shrink-0 mt-0.5" />Only your care team sees this. Anything AI-generated after the call is checked by your doctor first.</p>
        </Card>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// The call: first with the nurse (intake), then with the doctor
// ---------------------------------------------------------------------------
const DOCTOR_CAPTIONS = [
  'Good morning! I can see you clearly. Grace has shared your readings with me.',
  'I noticed your weight went up about two kilos this week on the monitoring.',
  'Have you noticed more swelling in your ankles, or needing extra pillows at night?',
  'Okay. I would like to increase your water tablet for a few days and check your kidney tests.',
]
const NURSE_CAPTIONS = [
  "Namaste! I'm Grace, your nurse. I'll go over a few things before the doctor joins.",
  "Could you tell me what's been bothering you most?",
  'Please check your blood pressure on your home monitor and hold it up to the camera.',
  "Thank you. If you have this morning's weight, please share it with me.",
  'Are you taking all your medicines as prescribed?',
  "Thank you — I'm sending your details to the doctor now. You'll be next in line.",
]
const CAPTION_MS = 4200

function InCall({ apptId, mode, doctor, specialty, mic, cam, setMic, setCam, onLeave, onEnd }: {
  apptId: string
  mode: 'nurse' | 'doctor'
  doctor: string
  specialty: string
  mic: boolean
  cam: boolean
  setMic: (v: boolean) => void
  setCam: (v: boolean) => void
  onLeave: () => void
  onEnd: (secs: number) => void
}) {
  const { member, isFamilyManager } = usePortalMember()
  const toast = useToast()
  const { requests } = V.useVideoVisits()
  const nurseMode = mode === 'nurse'
  const host = nurseMode ? { name: NURSE.name, title: 'Your nurse · intake before the doctor' } : { name: doctor, title: specialty }
  const assisted = isFamilyManager && member.relation !== 'Self'
  const selfName = isFamilyManager ? 'Kamala Shrestha' : member.name
  const inviter = isFamilyManager ? { name: 'Kamala Shrestha', role: 'family' as const } : { name: member.name, role: 'patient' as const }
  const guests = requests.filter((r) => r.appointmentId === apptId && r.status === 'accepted' && r.arrived && r.name !== selfName)
  const waitingOn = requests.filter((r) => r.appointmentId === apptId && r.status === 'pending' && r.invitedBy.name === inviter.name)
  const partyCount = 2 + (nurseMode ? 0 : 1) + (assisted ? 1 : 0) + guests.length

  const [t, setT] = useState(0)
  const [front, setFront] = useState(true)
  const [side, setSide] = useState<'chat' | 'share' | null>(null)
  const [invite, setInvite] = useState(false)
  const [msgs, setMsgs] = useState<{ from: 'me' | 'dr' | 'sys'; text: string }[]>(() => nurseMode
    ? [
      { from: 'sys', text: `Intake video with ${NURSE.name}, RN · ${callName(doctor)} joins after this` },
      { from: 'dr', text: `${NURSE.name} (Nurse): Hello! I'll check your details and vitals first, then send them to the doctor.` },
    ]
    : [
      { from: 'sys', text: 'Care room active · your doctor and nurse are on the call' },
      { from: 'dr', text: `${NURSE.name} (Nurse): I've shared your details and vitals with ${callName(doctor)}.` },
    ])
  const [draft, setDraft] = useState('')
  const [net, setNet] = useState<'ok' | 'reconnecting' | 'restored'>('ok')
  const fileRef = useRef<HTMLInputElement>(null)

  useSimulatedArrivals(apptId)
  // During the intake only the patient's own guests are let in; specialists the doctor invited wait for the doctor's part of the call.
  useSimulatedNurseApproval(apptId, true, nurseMode ? ['patient', 'family', 'nurse'] : undefined)
  useJoinNotices(apptId)

  useEffect(() => {
    const i = setInterval(() => setT((x) => x + 1), 1000)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { clearInterval(i); document.body.style.overflow = prev }
  }, [])
  useEffect(() => {
    if (nurseMode) return
    if (t === 4) setMsgs((m) => [...m, { from: 'dr', text: 'Hello! Please keep your recent BP readings handy — I have your monitoring chart open.' }])
    if (t === 14) setNet('reconnecting')
    if (t === 18) setNet('restored')
    if (t === 21) setNet('ok')
  }, [t, nurseMode])

  // The nurse finishes the intake and sends the details to the doctor — the
  // patient then moves to the doctor's queue.
  const doneAt = Math.ceil((NURSE_CAPTIONS.length * CAPTION_MS) / 1000) + 2
  useEffect(() => {
    if (!nurseMode || t !== doneAt) return
    const v = V.visitFor(apptId)
    if (!v || v.stage !== 'with-nurse') return
    const base = v.intake ?? V.blankIntake(v)
    const vitals = {
      ...base.vitals,
      bp: /^\d{2,3}\s*\/\s*\d{2,3}$/.test(base.vitals.bp) ? base.vitals.bp : '128/78',
      hr: base.vitals.hr || '78',
      spo2: base.vitals.spo2 || '97',
      temp: base.vitals.temp || '36.8',
      rr: base.vitals.rr || '16',
    }
    const intake: V.NurseIntake = { ...base, vitals, medsReviewed: true, allergiesConfirmed: true, notes: base.notes || 'Seen on video. Readings confirmed on camera with the patient.' }
    if (missingForDoctor(intake).length) return
    void V.sendToDoctor(apptId, intake, NURSE.name).then(() => toast.success(`${NURSE.first} sent your details to ${callName(doctor)} · you're next in line`))
  }, [t, nurseMode, doneAt, apptId]) // eslint-disable-line react-hooks/exhaustive-deps

  const captions = nurseMode ? NURSE_CAPTIONS : DOCTOR_CAPTIONS
  const caption = nurseMode ? captions[Math.min(captions.length - 1, Math.floor((t * 1000) / CAPTION_MS))] : captions[Math.floor(t / 7) % captions.length]
  const mm = String(Math.floor(t / 60)).padStart(2, '0'), ss = String(t % 60).padStart(2, '0')
  const send = () => {
    if (!draft.trim()) return
    setMsgs((m) => [...m, { from: 'me', text: draft.trim() }])
    setDraft('')
    setTimeout(() => setMsgs((m) => [...m, { from: 'dr', text: nurseMode ? "Thank you, noted — I'll pass that on to the doctor." : 'Thank you, noted. I’ll add that to your plan.' }]), 1800)
  }

  const tile = (name: string, label: string, ring: string) => (
    <div className={cn('w-28 md:w-44 aspect-[4/3] md:aspect-video rounded-2xl overflow-hidden bg-[#163442] shadow-pop relative grid place-items-center animate-fade-up shrink-0', ring)}>
      {webcamFeedFor(name) ? <img src={webcamFeedFor(name)} alt={name} className="size-full object-cover object-top" /> : <Avatar name={name} size={48} />}
      <span className="absolute left-2 bottom-1.5 text-[10.5px] font-medium bg-black/55 backdrop-blur rounded-md px-1.5 py-0.5 truncate max-w-[calc(100%-12px)]">{label}</span>
    </div>
  )

  return (
    <div className="fixed inset-0 z-50 bg-[#071318] text-white flex flex-col animate-[fade-up_.3s_ease_both]">
      {/* top bar */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-4 md:px-6 h-16 bg-gradient-to-b from-black/50 to-transparent">
        <div className="flex items-center gap-3 min-w-0">
          <span className="h-8 px-3 rounded-full bg-rose-500/90 text-[12.5px] font-semibold tabular-nums flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-white animate-pulse" />{mm}:{ss}</span>
          <div className="min-w-0 hidden sm:block"><div className="text-[14px] font-semibold truncate">{host.name}</div><div className="text-[11.5px] text-white/55 truncate">{host.title}</div></div>
        </div>
        <div className="flex items-center gap-2">
          {nurseMode
            ? <span className="h-8 px-3 rounded-full bg-amber-400/20 text-amber-100 ring-1 ring-amber-300/30 text-[12px] font-medium flex items-center gap-1.5"><ClipboardCheck className="size-3.5" />Nurse intake</span>
            : <span className="h-8 px-3 rounded-full bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/30 text-[12px] font-medium flex items-center gap-1.5 animate-fade-up"><Users className="size-3.5" />{partyCount}-party care call</span>}
          <span className="h-8 px-3 rounded-full bg-white/10 text-[12px] font-medium hidden md:flex items-center gap-1.5"><Signal className="size-3.5 text-emerald-300" />HD 720p</span>
          <span className="h-8 px-3 rounded-full bg-white/10 text-[12px] font-medium flex items-center gap-1.5"><Lock className="size-3.5" /><span className="hidden sm:inline">Encrypted</span></span>
        </div>
      </div>

      {waitingOn.length > 0 && (
        <div className="relative z-10 px-4 md:px-6 -mt-1 mb-2 flex flex-wrap gap-2">
          {waitingOn.map((r) => (
            <span key={r.id} className="h-8 px-3 rounded-full bg-amber-400/15 ring-1 ring-amber-300/30 text-amber-100 text-[12px] font-medium inline-flex items-center gap-1.5 animate-fade-up">
              <Hourglass className="size-3.5" />{r.name} · waiting for {NURSE.first} to approve
            </span>
          ))}
        </div>
      )}

      <Overlay open={net !== 'ok'} from="top" className={cn('absolute top-20 left-1/2 -translate-x-1/2 z-20 h-10 px-4 rounded-full text-[13px] font-medium flex items-center gap-2 shadow-pop', net === 'reconnecting' ? 'bg-amber-500 text-ink' : 'bg-emerald-500 text-white')}>
        {net === 'reconnecting' ? <><WifiOff className="size-4" />Network unstable — reconnecting…<RefreshCw className="size-3.5 animate-spin" /></> : <><CheckCircle2 className="size-4" />Connection restored</>}
      </Overlay>

      <div className="flex-1 flex min-h-0">
        {/* stage */}
        <div className="relative flex-1 m-2 md:m-4 mt-0 md:mt-0 rounded-3xl overflow-hidden bg-gradient-to-br from-[#12303d] via-[#0d2530] to-[#0a1a22]">
          {webcamFeedFor(host.name) ? (
            <div className={cn('absolute inset-0 transition duration-500', net === 'reconnecting' && 'blur-md opacity-65')}>
              <img src={webcamFeedFor(host.name)} alt={host.name} className="size-full object-cover object-top" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/20" />
            </div>
          ) : (
            <>
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(255,255,255,0.08),transparent_55%)]" />
              <div className={cn('absolute inset-0 grid place-items-center transition', net === 'reconnecting' && 'blur-sm opacity-60')}>
                <div className="text-center">
                  <div className="relative inline-block">
                    <span className="absolute -inset-3 rounded-full border-2 border-emerald-400/60 animate-pulse" />
                    <Avatar name={host.name} size={160} className="ring-8 ring-white/5" />
                  </div>
                  <div className="mt-5 flex items-center justify-center gap-1 h-5">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="wave-bar w-1 h-full rounded-full bg-emerald-300" style={{ animationDelay: `${i * 0.12}s` }} />)}</div>
                </div>
              </div>
            </>
          )}
          <div className="absolute left-4 bottom-4 h-8 px-3 rounded-lg bg-black/45 backdrop-blur text-[12.5px] font-medium flex items-center gap-2">
            <Mic className="size-3.5 text-emerald-300" />
            <span>{host.name}</span>
            <span className="flex items-center gap-0.5 h-3">{[0, 1, 2].map((i) => <span key={i} className="wave-bar w-0.5 h-full rounded-full bg-emerald-300" style={{ animationDelay: `${i * 0.14}s` }} />)}</span>
          </div>

          {/* live captions */}
          <div className="absolute inset-x-0 bottom-20 md:bottom-24 flex justify-center px-4">
            <div key={caption} className="max-w-2xl rounded-2xl bg-black/60 backdrop-blur px-4 py-2.5 text-[14px] md:text-[15px] leading-snug text-center animate-fade-up">
              <span className="text-[10.5px] uppercase tracking-wider text-white/55 mr-2">Live captions</span>{caption}
            </div>
          </div>

          {/* self view, nurse (with the doctor) and anyone the nurse let in */}
          <div className="absolute right-3 top-3 md:right-5 md:top-5 flex flex-col gap-2 max-h-[calc(100%-7rem)] overflow-y-auto sidebar-scroll">
            <div className="w-28 md:w-44 aspect-[4/3] md:aspect-video rounded-2xl overflow-hidden bg-[#1b4252] ring-1 ring-white/20 shadow-pop relative grid place-items-center shrink-0">
              {cam ? (webcamFeedFor(selfName) ? <img src={webcamFeedFor(selfName)} alt={selfName} className="size-full object-cover object-top" /> : <Avatar name={selfName} size={56} />) : <CameraOff className="size-6 text-white/50" />}
              <span className="absolute left-2 bottom-1.5 text-[10.5px] font-medium bg-black/55 backdrop-blur rounded-md px-1.5 py-0.5 flex items-center gap-1">{!mic && <MicOff className="size-3 text-rose-300" />}{assisted ? `You & ${member.name.split(' ')[0]}` : 'You · Patient'}{!front && ' · rear'}</span>
            </div>
            {!nurseMode && tile(NURSE.name, `${NURSE.first} · Nurse`, 'ring-1 ring-brand-300/60')}
            {guests.map((r) => <div key={r.id}>{tile(r.name, `${callName(r.name)} · ${r.relation.split(' · ')[0]}`, 'ring-2 ring-emerald-400/70')}</div>)}
          </div>
        </div>

        <Overlay open={!!side} as="aside" from="right" className="w-full sm:w-[340px] absolute sm:relative inset-0 sm:inset-auto z-30 sm:z-auto bg-[#0b1d26] sm:bg-white/[0.04] sm:m-4 sm:ml-0 sm:mt-0 sm:rounded-3xl flex flex-col">
          <div className="flex items-center justify-between px-4 h-14 border-b border-white/10">
            <span className="font-semibold text-[14px]">{side === 'share' ? `Share with ${NURSE.first}` : 'Visit chat'}</span>
            <button aria-label="Close panel" onClick={() => setSide(null)} className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"><X className="size-4" /></button>
          </div>
          {side === 'share' ? (
            <ShareWithNurse apptId={apptId} onShared={() => setSide(null)} onFile={() => fileRef.current?.click()} />
          ) : (
            <>
              <div className="flex-1 overflow-y-auto sidebar-scroll p-4 space-y-2.5">
                {msgs.map((m, i) => m.from === 'sys'
                  ? <div key={i} className="text-center text-[11.5px] text-white/60">{m.text}</div>
                  : <div key={i} className={cn('max-w-[85%] rounded-2xl px-3.5 py-2 text-[13.5px] leading-snug animate-fade-up', m.from === 'me' ? 'ml-auto bg-brand text-white rounded-br-md' : 'bg-white/10 rounded-bl-md')}>{m.text}</div>)}
              </div>
              <div className="p-3 border-t border-white/10 flex gap-2">
                <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Type a message…" className="flex-1 h-10 px-3 rounded-xl bg-white/10 text-sm placeholder:text-white/60 outline-none focus:ring-2 focus:ring-brand" />
                <button aria-label="Send" onClick={send} className="size-10 rounded-xl bg-brand grid place-items-center cursor-pointer"><Send className="size-4" /></button>
              </div>
            </>
          )}
        </Overlay>
      </div>

      {/* controls */}
      <div className="relative z-10 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1 px-2 flex items-center justify-center gap-2 md:gap-3 flex-wrap">
        <input ref={fileRef} type="file" className="hidden" onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) {
            setMsgs((m) => [...m, { from: 'me', text: `📎 Shared ${f.name}` }])
            if (nurseMode) V.shareWithNurse(apptId, `File: ${f.name}`)
            toast.success(`${f.name} shared with ${nurseMode ? NURSE.name : doctor}`)
          }
          e.target.value = ''
        }} />
        <RoundBtn on={mic} onClick={() => setMic(!mic)} label={mic ? 'Mute' : 'Unmute'}>{mic ? <Mic /> : <MicOff />}</RoundBtn>
        <RoundBtn on={cam} onClick={() => setCam(!cam)} label={cam ? 'Turn camera off' : 'Turn camera on'}>{cam ? <Camera /> : <CameraOff />}</RoundBtn>
        <RoundBtn on onClick={() => { setFront(!front); toast.info(front ? 'Switched to rear camera' : 'Switched to front camera') }} label="Switch camera" className="hidden sm:grid"><SwitchCamera /></RoundBtn>
        <RoundBtn on={side !== 'chat'} onClick={() => setSide(side === 'chat' ? null : 'chat')} label="Chat"><MessageSquare /></RoundBtn>
        {nurseMode && <RoundBtn on={side !== 'share'} onClick={() => setSide(side === 'share' ? null : 'share')} label={`Share readings with ${NURSE.first}`}><ClipboardCheck /></RoundBtn>}
        <RoundBtn on onClick={() => setInvite(true)} label="Invite someone to the call"><UserPlus /></RoundBtn>
        <RoundBtn on onClick={() => fileRef.current?.click()} label="Share a file"><FileUp /></RoundBtn>
        {nurseMode
          ? <button onClick={() => { onLeave(); toast.info('You left the visit · rejoin from your appointments') }} className="h-12 px-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-medium text-sm flex items-center gap-2 cursor-pointer active:scale-95 transition"><PhoneOff className="size-5" /><span className="hidden sm:inline">Leave</span></button>
          : <button onClick={() => onEnd(t)} className="h-12 px-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-medium text-sm flex items-center gap-2 cursor-pointer active:scale-95 transition"><PhoneOff className="size-5" /><span className="hidden sm:inline">End visit</span></button>}
      </div>

      <InviteModal open={invite} onClose={() => setInvite(false)} appointmentId={apptId} invitedBy={inviter} />
    </div>
  )
}

/** The patient shows the nurse readings and reports during the intake video. */
function ShareWithNurse({ apptId, onShared, onFile }: { apptId: string; onShared: () => void; onFile: () => void }) {
  const toast = useToast()
  const v = V.visitFor(apptId)
  const [complaint, setComplaint] = useState(v?.intake?.complaint ?? v?.previsit.complaint ?? '')
  const [bp, setBp] = useState('')
  const [hr, setHr] = useState('')
  const [weight, setWeight] = useState('')
  const [busy, setBusy] = useState(false)
  const bpOk = !bp.trim() || /^\d{2,3}\s*\/\s*\d{2,3}$/.test(bp.trim())
  const field = 'w-full h-10 px-3 rounded-xl bg-white/10 text-sm text-white placeholder:text-white/45 outline-none focus:ring-2 focus:ring-brand'
  return (
    <div className="flex-1 overflow-y-auto sidebar-scroll p-4 space-y-4 text-[13px]">
      <p className="text-white/65">Whatever you share goes straight into {NURSE.first}'s notes for the doctor.</p>
      <label className="block">
        <span className="block text-white/80 font-medium mb-1.5">What's bothering you most?</span>
        <textarea value={complaint} onChange={(e) => setComplaint(e.target.value)} rows={3} className={cn(field, 'h-auto py-2 resize-none')} />
      </label>
      <div className="grid grid-cols-3 gap-2">
        <label className="block"><span className="block text-white/80 font-medium mb-1.5">BP</span><input value={bp} onChange={(e) => setBp(e.target.value)} placeholder="130/80" className={cn(field, !bpOk && 'ring-2 ring-rose-400')} /></label>
        <label className="block"><span className="block text-white/80 font-medium mb-1.5">Pulse</span><input value={hr} inputMode="numeric" onChange={(e) => setHr(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="80" className={field} /></label>
        <label className="block"><span className="block text-white/80 font-medium mb-1.5">Weight</span><input value={weight} inputMode="decimal" onChange={(e) => setWeight(e.target.value)} placeholder="kg" className={field} /></label>
      </div>
      {!bpOk && <p className="text-rose-300 text-[12px]">Write blood pressure as top/bottom number, e.g. 130/80.</p>}
      <button type="button" onClick={onFile} className="w-full h-10 rounded-xl border border-dashed border-white/25 text-white/75 hover:bg-white/5 inline-flex items-center justify-center gap-2 cursor-pointer"><FileUp className="size-4" /> Add a photo or report</button>
      <Button className="w-full" disabled={!bpOk || busy || (!complaint.trim() && !bp && !hr && !weight)} loading={busy} icon={<Send className="size-4" />} onClick={async () => {
        setBusy(true)
        await new Promise((r) => setTimeout(r, 500))
        const vitals = { ...(bp.trim() ? { bp: bp.replace(/\s/g, '') } : {}), ...(hr ? { hr } : {}), ...(weight ? { weight } : {}) }
        V.shareWithNurse(apptId, Object.keys(vitals).length ? 'Readings from home devices' : 'Symptoms in my own words', { complaint: complaint.trim() || undefined, vitals })
        setBusy(false)
        toast.success(`Shared with ${NURSE.first}`)
        onShared()
      }}>Send to {NURSE.first}</Button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Post-call
// ---------------------------------------------------------------------------
function Ended({ apptId, doctor, duration }: { apptId: string; doctor: string; duration: number }) {
  const nav = useNavigate()
  const [stars, setStars] = useState(0)
  const [hover, setHover] = useState(0)
  const [issues, setIssues] = useState<string[]>([])
  const [rated, setRated] = useState(false)
  const [rate, rating] = useAction((n: number) => rateCall(apptId, n), { success: 'Thanks for rating your call' })
  const mins = Math.max(1, Math.round(duration / 60))
  const steps = [
    { label: 'Visit completed', sub: `${mins} min with ${doctor}`, done: true },
    { label: 'AI scribe drafted your summary', sub: 'Plan, medicines & follow-up', done: true, ai: true },
    { label: 'Doctor reviewing & approving', sub: 'Usually within 30 minutes', done: false, active: true },
    { label: 'Summary & prescription sent to you', sub: 'App, SMS & WhatsApp', done: false },
  ]
  return (
    <div className="max-w-3xl mx-auto">
      <div className="text-center animate-fade-up">
        <div className="mx-auto size-16 rounded-full bg-emerald-500 text-white grid place-items-center shadow-lg shadow-emerald-500/25"><Check className="size-8" strokeWidth={3} /></div>
        <h1 className="font-display text-[32px] font-semibold mt-4">Thank you for your visit</h1>
        <p className="text-muted mt-1">Call lasted {Math.floor(duration / 60)}m {duration % 60}s · Connection quality excellent</p>
      </div>

      <div className="mt-8 grid md:grid-cols-2 gap-5">
        <Card className="p-6 animate-fade-up">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Your visit summary</h2><AIBadge>AI drafted</AIBadge></div>
          <ol className="mt-5 space-y-4">
            {steps.map((s, i) => (
              <li key={s.label} className="flex gap-3">
                <span className={cn('size-7 rounded-full grid place-items-center shrink-0 relative', s.done ? 'bg-emerald-500 text-white' : s.active ? 'bg-amber-100 text-amber-700' : 'bg-stone-100 text-stone-400')}>
                  {s.done ? <Check className="size-4" strokeWidth={3} /> : s.active ? <Clock className="size-4 animate-pulse" /> : i + 1}
                </span>
                <div><div className={cn('text-[14px] font-medium flex items-center gap-1.5', !s.done && !s.active && 'text-muted')}>{s.label}{s.ai && <Sparkles className="size-3.5 text-ai" />}</div><div className="text-[12.5px] text-muted">{s.sub}</div></div>
              </li>
            ))}
          </ol>
          <div className="mt-5 rounded-xl bg-amber-50 border border-amber-200 p-3 text-[12.5px] text-amber-900 flex gap-2"><ShieldCheck className="size-4 shrink-0 mt-0.5" />Pending doctor approval — nothing AI-generated reaches you until {callName(doctor)} has reviewed and signed it.</div>
        </Card>

        <Card className="p-6 animate-fade-up">
          <h2 className="font-semibold">How was the call?</h2>
          <p className="text-[13px] text-muted mt-1">Rate the audio & video quality</p>
          {rated ? (
            <div className="mt-6 text-center py-4">
              <div className="flex justify-center gap-1">{Array.from({ length: stars }).map((_, i) => <Star key={i} className="size-7 fill-amber-400 text-amber-400" />)}</div>
              <div className="font-medium mt-3">Thanks — feedback received</div>
            </div>
          ) : (
            <>
              <div className="mt-4 flex justify-center gap-1" onMouseLeave={() => setHover(0)}>
                {[1, 2, 3, 4, 5].map((n) => <button key={n} aria-label={`${n} stars`} onMouseEnter={() => setHover(n)} onClick={() => setStars(n)} className="p-1 cursor-pointer hover:scale-110 transition"><Star className={cn('size-9', n <= (hover || stars) ? 'fill-amber-400 text-amber-400' : 'text-stone-300')} /></button>)}
              </div>
              {stars > 0 && stars < 4 && (
                <div className="mt-4 flex flex-wrap gap-1.5 justify-center animate-fade-up">
                  {['Video froze', 'Audio echo', 'Hard to hear', 'Long wait', 'Dropped call'].map((x) => { const on = issues.includes(x); return <button key={x} onClick={() => setIssues((i) => (on ? i.filter((y) => y !== x) : [...i, x]))} className={cn('h-8 px-3 rounded-full text-[12.5px] border cursor-pointer', on ? 'bg-panel text-white border-panel' : 'border-line')}>{x}</button> })}
                </div>
              )}
              <Button className="w-full mt-5" disabled={!stars} loading={rating} onClick={async () => { await rate(stars); setRated(true) }}>Submit rating</Button>
            </>
          )}
          <div className="mt-6 pt-5 border-t border-line space-y-2">
            {[['Message your doctor', '/portal/messages'], ['View appointments', '/portal/appointments'], ['Back to home', '/portal']].map(([l, to]) => (
              <button key={to} onClick={() => nav(to)} className="w-full flex items-center justify-between h-10 px-3 rounded-xl hover:bg-stone-50 text-[14px] font-medium cursor-pointer">{l}<ChevronRight className="size-4 text-muted" /></button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
