import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, Camera, CameraOff, Check, CheckCircle2, ChevronRight, Clock, FileUp, Lightbulb, Lock, MessageSquare, Mic, MicOff, PhoneOff,
  RefreshCw, Send, ShieldCheck, Signal, Sparkles, Star, SwitchCamera, Users, Volume2, Wifi, WifiOff, X,
} from '../../components/icons'
import { AIBadge, Avatar, Badge, Button, Card, Field, Input, Progress, Select, Skeleton, Textarea } from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import { api } from '../../lib/api'
import { useAction, useAsync, useToast } from '../../lib/hooks'
import { cn, fmtDay, fmtTime } from '../../lib/utils'
import { webcamFeedFor } from '../../lib/media'
import { findAppointment, networkTest, rateCall, submitIntake } from '../../lib/mock/portal1'
import { Overlay } from '../../components/motion'

type Phase = 'prejoin' | 'waiting' | 'call' | 'ended'

export default function PVideoCall() {
  const { id = 'a2' } = useParams()
  const nav = useNavigate()
  const visit = useAsync(async () => {
    const a = await findAppointment(id)
    return { a, p: a ? await api.provider(a.providerId) : undefined }
  }, [id])
  const appt = { data: visit.data?.a, loading: visit.loading }
  const prov = { data: visit.data?.p }
  const [phase, setPhase] = useState<Phase>('prejoin')
  const [mic, setMic] = useState(true)
  const [cam, setCam] = useState(true)
  const [duration, setDuration] = useState(0)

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

  return (
    <>
      {phase === 'prejoin' && <PreJoin doctor={doctor} specialty={prov.data?.specialty ?? ''} when={appt.data.start} mic={mic} cam={cam} setMic={setMic} setCam={setCam} onJoin={async () => { await api.joinCall(id); setPhase('waiting') }} onBack={() => nav('/portal/appointments')} />}
      {phase === 'waiting' && <Waiting apptId={id} doctor={doctor} onAdmit={() => setPhase('call')} onLeave={() => setPhase('prejoin')} />}
      {phase === 'call' && <InCall doctor={doctor} specialty={prov.data?.specialty ?? ''} mic={mic} cam={cam} setMic={setMic} setCam={setCam} onEnd={(d) => { setDuration(d); setPhase('ended') }} />}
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

function PreJoin({ doctor, specialty, when, mic, cam, setMic, setCam, onJoin, onBack }: { doctor: string; specialty: string; when: string; mic: boolean; cam: boolean; setMic: (v: boolean) => void; setCam: (v: boolean) => void; onJoin: () => Promise<void>; onBack: () => void }) {
  const { member, isFamilyManager } = usePortalMember()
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
          <div className="mt-3 rounded-2xl bg-brand-50/60 border border-brand-200/70 p-3 text-[12.5px]">
            <div className="font-semibold text-ink flex items-center gap-1.5">
              <Users className="size-4 text-brand" /> 4-party clinical care room
            </div>
            <div className="text-muted mt-0.5 leading-snug">
              Joining together: <b className="text-ink">{doctor}</b> (Doctor), <b className="text-ink">Grace Thomas, RN</b> (OPD Nurse), <b className="text-ink">{member.name.split(' ')[0]}</b> (Patient) &amp; <b className="text-ink">Kamala Shrestha</b> (Patient Assistant / Carer).
            </div>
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
// Waiting room
// ---------------------------------------------------------------------------
const TIPS = ['Keep your medicine list or pill boxes nearby', 'Find a quiet, well-lit spot facing a window', 'Have your latest weight and BP readings ready', 'Write down any questions you want to ask']
function Waiting({ apptId, doctor, onAdmit, onLeave }: { apptId: string; doctor: string; onAdmit: () => void; onLeave: () => void }) {
  const toast = useToast()
  const [secs, setSecs] = useState(0)
  const [tip, setTip] = useState(0)
  const [ans, setAns] = useState<Record<string, string>>({ feeling: 'Bit worse', breath: '', meds: 'Yes, all of them' })
  const [sent, setSent] = useState(false)
  const [send, sending] = useAction(() => submitIntake(apptId, ans), { success: 'Answers shared with your doctor' })

  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000)
    const tt = setInterval(() => setTip((x) => (x + 1) % TIPS.length), 2500)
    return () => { clearInterval(t); clearInterval(tt) }
  }, [])
  useEffect(() => {
    if (secs === 5) { toast.info(`${doctor} is admitting you…`) }
    if (secs === 6) onAdmit()
  }, [secs]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-6 items-start">
      <div className="relative overflow-hidden rounded-3xl bg-panel text-white grain min-h-[460px] flex flex-col items-center justify-center p-8 text-center animate-fade-up">
        <style>{`@keyframes soh-breathe{0%,100%{transform:scale(.86);opacity:.35}50%{transform:scale(1.12);opacity:.08}}`}</style>
        <div className="relative size-48 grid place-items-center">
          {[0, 1, 2].map((i) => <span key={i} className="absolute inset-0 rounded-full bg-brand" style={{ animation: `soh-breathe 4.5s ${i * 1.5}s ease-in-out infinite` }} />)}
          <Avatar name={doctor} size={112} className="ring-4 ring-white/15 relative" />
        </div>
        <div className="mt-8 text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-200">Waiting room</div>
        <h1 className="font-display text-[28px] md:text-[34px] font-semibold leading-tight mt-2">{doctor} will admit you shortly</h1>
        <p className="text-white/65 mt-2 text-[14.5px]">You're <b className="text-white">next in line</b> · usual wait under 4 minutes</p>
        <div className="mt-6 flex items-center gap-4 text-[13px] text-white/70">
          <span className="flex items-center gap-1.5"><Clock className="size-4" />Waiting {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</span>
          <span className="flex items-center gap-1.5"><Signal className="size-4 text-emerald-300" />Connection excellent</span>
        </div>
        <div className="mt-8 w-full max-w-sm rounded-2xl bg-white/[0.07] ring-1 ring-white/10 px-4 py-3 flex items-center gap-3 text-left">
          <Lightbulb className="size-5 text-amber-300 shrink-0" />
          <span key={tip} className="text-[13.5px] text-white/85 animate-fade-up">{TIPS[tip]}</span>
        </div>
        <button onClick={onLeave} className="mt-6 text-[13px] text-white/50 hover:text-white cursor-pointer">Leave waiting room</button>
      </div>

      <Card className="p-6 animate-fade-up">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-[16px]">While you wait</h2>
          {sent ? <Badge tone="success" dot>Shared</Badge> : <Badge tone="brand">2 min</Badge>}
        </div>
        <p className="text-[13px] text-muted mt-1">A few quick questions help {doctor.split(' ').slice(0, 2).join(' ')} make the most of your time.</p>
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
          <Field label="This morning's weight (kg)"><Input type="number" step="0.1" placeholder="80.3" value={ans.weight ?? ''} onChange={(e) => setAns((a) => ({ ...a, weight: e.target.value }))} /></Field>
          <Button className="w-full" variant={sent ? 'secondary' : 'primary'} loading={sending} icon={sent ? <Check className="size-4" /> : <Send className="size-4" />} onClick={async () => { await send(); setSent(true) }}>{sent ? 'Update answers' : 'Share with doctor'}</Button>
        </div>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------------
// In-call (immersive)
// ---------------------------------------------------------------------------
const CAPTIONS = [
  'Good morning! I can see you clearly. How have you been feeling since we last spoke?',
  'I noticed your weight went up about two kilos this week on the monitoring.',
  'Have you noticed more swelling in your ankles, or needing extra pillows at night?',
  'Okay. I would like to increase your water tablet for a few days and check your kidney tests.',
]
function InCall({ doctor, specialty, mic, cam, setMic, setCam, onEnd }: { doctor: string; specialty: string; mic: boolean; cam: boolean; setMic: (v: boolean) => void; setCam: (v: boolean) => void; onEnd: (secs: number) => void }) {
  const { member, isFamilyManager } = usePortalMember()
  const toast = useToast()
  const [t, setT] = useState(0)
  const [front, setFront] = useState(true)
  const [chat, setChat] = useState(false)
  const [msgs, setMsgs] = useState<{ from: 'me' | 'dr' | 'sys'; text: string }[]>([
    { from: 'sys', text: '4-party care room active · Doctor, OPD Nurse, Patient & Patient Assistant' },
    { from: 'dr', text: 'Grace Thomas (OPD Nurse): Intake vitals & morning weight (80.3 kg) verified and shared with Dr. Sharma.' },
  ])
  const [draft, setDraft] = useState('')
  const [net, setNet] = useState<'ok' | 'reconnecting' | 'restored'>('ok')
  const [family, setFamily] = useState(true)
  const nurseJoined = true
  const fileRef = useRef<HTMLInputElement>(null)
  const assisted = isFamilyManager && member.relation !== 'Self'
  const selfName = isFamilyManager ? 'Kamala Shrestha' : member.name
  const partyCount = 2 + (nurseJoined ? 1 : 0) + (family && !assisted ? 1 : 0)

  useEffect(() => {
    const i = setInterval(() => setT((x) => x + 1), 1000)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { clearInterval(i); document.body.style.overflow = prev }
  }, [])
  useEffect(() => {
    if (t === 4) setMsgs((m) => [...m, { from: 'dr', text: 'Hello! Please keep your recent BP readings handy — I have your RPM chart open.' }])
    if (t === 14) setNet('reconnecting')
    if (t === 18) setNet('restored')
    if (t === 21) setNet('ok')
    if (t === 24 && !isFamilyManager && member.relation === 'Self') { setFamily(true); toast.info('Kamala Shrestha (spouse) joined as family carer') }
  }, [t]) // eslint-disable-line react-hooks/exhaustive-deps

  const caption = CAPTIONS[Math.floor(t / 7) % CAPTIONS.length]
  const mm = String(Math.floor(t / 60)).padStart(2, '0'), ss = String(t % 60).padStart(2, '0')
  const send = () => {
    if (!draft.trim()) return
    setMsgs((m) => [...m, { from: 'me', text: draft.trim() }])
    setDraft('')
    setTimeout(() => setMsgs((m) => [...m, { from: 'dr', text: 'Thank you, noted. I’ll add that to your plan.' }]), 1800)
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#071318] text-white flex flex-col animate-[fade-up_.3s_ease_both]">
      {/* top bar */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-4 md:px-6 h-16 bg-gradient-to-b from-black/50 to-transparent">
        <div className="flex items-center gap-3 min-w-0">
          <span className="h-8 px-3 rounded-full bg-rose-500/90 text-[12.5px] font-semibold tabular-nums flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-white animate-pulse" />{mm}:{ss}</span>
          <div className="min-w-0 hidden sm:block"><div className="text-[14px] font-semibold truncate">{doctor}</div><div className="text-[11.5px] text-white/55 truncate">{specialty}</div></div>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-8 px-3 rounded-full bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/30 text-[12px] font-medium flex items-center gap-1.5 animate-fade-up" title="Doctor + OPD Nurse + Patient + Patient Assistant">
            <Users className="size-3.5" />{partyCount}-party care call
          </span>
          <span className="h-8 px-3 rounded-full bg-white/10 text-[12px] font-medium hidden md:flex items-center gap-1.5"><Signal className="size-3.5 text-emerald-300" />HD 720p</span>
          <span className="h-8 px-3 rounded-full bg-white/10 text-[12px] font-medium flex items-center gap-1.5"><Lock className="size-3.5" /><span className="hidden sm:inline">Encrypted</span></span>
        </div>
      </div>

      <Overlay open={net !== 'ok'} from="top" className={cn('absolute top-20 left-1/2 -translate-x-1/2 z-20 h-10 px-4 rounded-full text-[13px] font-medium flex items-center gap-2 shadow-pop', net === 'reconnecting' ? 'bg-amber-500 text-ink' : 'bg-emerald-500 text-white')}>
        {net === 'reconnecting' ? <><WifiOff className="size-4" />Network unstable — reconnecting…<RefreshCw className="size-3.5 animate-spin" /></> : <><CheckCircle2 className="size-4" />Connection restored</>}
      </Overlay>

      <div className="flex-1 flex min-h-0">
        {/* stage */}
        <div className="relative flex-1 m-2 md:m-4 mt-0 md:mt-0 rounded-3xl overflow-hidden bg-gradient-to-br from-[#12303d] via-[#0d2530] to-[#0a1a22]">
          {webcamFeedFor(doctor) ? (
            <div className={cn('absolute inset-0 transition duration-500', net === 'reconnecting' && 'blur-md opacity-65')}>
              <img src={webcamFeedFor(doctor)} alt={doctor} className="size-full object-cover object-top" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/20" />
            </div>
          ) : (
            <>
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(255,255,255,0.08),transparent_55%)]" />
              <div className={cn('absolute inset-0 grid place-items-center transition', net === 'reconnecting' && 'blur-sm opacity-60')}>
                <div className="text-center">
                  <div className="relative inline-block">
                    <span className="absolute -inset-3 rounded-full border-2 border-emerald-400/60 animate-pulse" />
                    <Avatar name={doctor} size={160} className="ring-8 ring-white/5" />
                  </div>
                  <div className="mt-5 flex items-center justify-center gap-1 h-5">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="wave-bar w-1 h-full rounded-full bg-emerald-300" style={{ animationDelay: `${i * 0.12}s` }} />)}</div>
                </div>
              </div>
            </>
          )}
          <div className="absolute left-4 bottom-4 h-8 px-3 rounded-lg bg-black/45 backdrop-blur text-[12.5px] font-medium flex items-center gap-2">
            <Mic className="size-3.5 text-emerald-300" />
            <span>{doctor}</span>
            <span className="flex items-center gap-0.5 h-3">{[0, 1, 2].map((i) => <span key={i} className="wave-bar w-0.5 h-full rounded-full bg-emerald-300" style={{ animationDelay: `${i * 0.14}s` }} />)}</span>
          </div>

          {/* live captions */}
          <div className="absolute inset-x-0 bottom-20 md:bottom-24 flex justify-center px-4">
            <div key={caption} className="max-w-2xl rounded-2xl bg-black/60 backdrop-blur px-4 py-2.5 text-[14px] md:text-[15px] leading-snug text-center animate-fade-up">
              <span className="text-[10.5px] uppercase tracking-wider text-white/55 mr-2">Live captions</span>{caption}
            </div>
          </div>

          {/* self view + OPD nurse + patient assistant */}
          <div className="absolute right-3 top-3 md:right-5 md:top-5 flex flex-col gap-2">
            <div className="w-28 md:w-44 aspect-[4/3] md:aspect-video rounded-2xl overflow-hidden bg-[#1b4252] ring-1 ring-white/20 shadow-pop relative grid place-items-center">
              {cam ? (
                webcamFeedFor(selfName) ? (
                  <img src={webcamFeedFor(selfName)} alt={selfName} className="size-full object-cover object-top" />
                ) : (
                  <Avatar name={selfName} size={56} />
                )
              ) : (
                <CameraOff className="size-6 text-white/50" />
              )}
              <span className="absolute left-2 bottom-1.5 text-[10.5px] font-medium bg-black/55 backdrop-blur rounded-md px-1.5 py-0.5 flex items-center gap-1">{!mic && <MicOff className="size-3 text-rose-300" />}{assisted ? `You & ${member.name.split(' ')[0]}` : 'You · Patient'}{!front && ' · rear'}</span>
            </div>
            {nurseJoined && (
              <div className="w-28 md:w-44 aspect-[4/3] md:aspect-video rounded-2xl overflow-hidden bg-[#163442] ring-1 ring-brand-300/60 shadow-pop relative grid place-items-center animate-fade-up">
                {webcamFeedFor('Grace Thomas') ? (
                  <img src={webcamFeedFor('Grace Thomas')} alt="Grace Thomas" className="size-full object-cover object-top" />
                ) : (
                  <Avatar name="Grace Thomas" size={48} />
                )}
                <span className="absolute left-2 bottom-1.5 text-[10.5px] font-medium bg-black/55 backdrop-blur rounded-md px-1.5 py-0.5 truncate max-w-[calc(100%-12px)]">Grace · OPD Nurse</span>
              </div>
            )}
            {family && !assisted && (
              <div className="w-28 md:w-44 aspect-[4/3] md:aspect-video rounded-2xl overflow-hidden bg-[#1e293b] ring-2 ring-emerald-400/70 shadow-pop relative grid place-items-center animate-fade-up">
                {webcamFeedFor('Kamala Shrestha') ? (
                  <img src={webcamFeedFor('Kamala Shrestha')} alt="Kamala Shrestha" className="size-full object-cover object-top" />
                ) : (
                  <Avatar name="Kamala Shrestha" size={48} />
                )}
                <span className="absolute left-2 bottom-1.5 text-[10.5px] font-medium bg-black/55 backdrop-blur rounded-md px-1.5 py-0.5 truncate max-w-[calc(100%-12px)]">Kamala · Assistant</span>
              </div>
            )}
          </div>
        </div>

        <Overlay open={chat} as="aside" from="right" className="w-full sm:w-[340px] absolute sm:relative inset-0 sm:inset-auto z-30 sm:z-auto bg-[#0b1d26] sm:bg-white/[0.04] sm:m-4 sm:ml-0 sm:mt-0 sm:rounded-3xl flex flex-col">
            <div className="flex items-center justify-between px-4 h-14 border-b border-white/10"><span className="font-semibold text-[14px]">Visit chat</span><button aria-label="Close chat" onClick={() => setChat(false)} className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"><X className="size-4" /></button></div>
            <div className="flex-1 overflow-y-auto sidebar-scroll p-4 space-y-2.5">
              {msgs.map((m, i) => m.from === 'sys'
                ? <div key={i} className="text-center text-[11.5px] text-white/60">{m.text}</div>
                : <div key={i} className={cn('max-w-[85%] rounded-2xl px-3.5 py-2 text-[13.5px] leading-snug animate-fade-up', m.from === 'me' ? 'ml-auto bg-brand text-white rounded-br-md' : 'bg-white/10 rounded-bl-md')}>{m.text}</div>)}
            </div>
            <div className="p-3 border-t border-white/10 flex gap-2">
              <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Type a message…" className="flex-1 h-10 px-3 rounded-xl bg-white/10 text-sm placeholder:text-white/60 outline-none focus:ring-2 focus:ring-brand" />
              <button aria-label="Send" onClick={send} className="size-10 rounded-xl bg-brand grid place-items-center cursor-pointer"><Send className="size-4" /></button>
            </div>
        </Overlay>
      </div>

      {/* controls */}
      <div className="relative z-10 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1 flex items-center justify-center gap-2.5 md:gap-3">
        <input ref={fileRef} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setMsgs((m) => [...m, { from: 'me', text: `📎 Shared ${f.name}` }]); toast.success(`${f.name} shared with ${doctor}`) } e.target.value = '' }} />
        <RoundBtn on={mic} onClick={() => setMic(!mic)} label={mic ? 'Mute' : 'Unmute'}>{mic ? <Mic /> : <MicOff />}</RoundBtn>
        <RoundBtn on={cam} onClick={() => setCam(!cam)} label={cam ? 'Turn camera off' : 'Turn camera on'}>{cam ? <Camera /> : <CameraOff />}</RoundBtn>
        <RoundBtn on onClick={() => { setFront(!front); toast.info(front ? 'Switched to rear camera' : 'Switched to front camera') }} label="Switch camera"><SwitchCamera /></RoundBtn>
        <RoundBtn on={!chat} onClick={() => setChat(!chat)} label="Chat"><MessageSquare /></RoundBtn>
        <RoundBtn
          on={!family}
          onClick={() => {
            setFamily((f) => !f)
            toast.info(!family ? 'Kamala Shrestha (Patient Assistant) joined the room' : 'Patient Assistant stepped out')
          }}
          label="Toggle patient assistant"
        >
          <Users />
        </RoundBtn>
        <RoundBtn on onClick={() => fileRef.current?.click()} label="Share a file"><FileUp /></RoundBtn>
        <button onClick={() => onEnd(t)} className="h-12 px-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-medium text-sm flex items-center gap-2 cursor-pointer active:scale-95 transition"><PhoneOff className="size-5" /><span className="hidden sm:inline">End visit</span></button>
      </div>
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
          <div className="mt-5 rounded-xl bg-amber-50 border border-amber-200 p-3 text-[12.5px] text-amber-900 flex gap-2"><ShieldCheck className="size-4 shrink-0 mt-0.5" />Pending doctor approval — nothing AI-generated reaches you until {doctor.split(' ').slice(0, 2).join(' ')} has reviewed and signed it.</div>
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
