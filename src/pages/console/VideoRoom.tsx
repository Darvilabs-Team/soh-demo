import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle, ArrowLeft, Camera, CameraOff, Check, CheckCircle2, ChevronRight, CircleDot, ClipboardList, Copy, FileSignature, FileText,
  FlaskConical, Hand, Info, Lightbulb, Link2, Loader2, Lock, Mic, MicOff, MonitorUp, Pause, PanelRight, Pencil, Phone, PhoneOff, Pill, Play,
  Plus, ScanLine, Search, Send, Settings2, ShieldCheck, Sparkles, Star, Stethoscope, Timer, User, UserPlus, Users, Video, Wifi, X, BookOpen,
  ScrollText, Undo2, Eye, Wand2,
} from '../../components/icons'
import {
  AIBadge, Avatar, Badge, Button, Card, Checkbox, Confidence, HumanReviewNote, Input, Modal, PhaseBadge, Select, Skeleton, Tabs, Toggle,
} from '../../components/ui'
import { setConsent, useConsents } from '../../lib/mock/access'
import { api } from '../../lib/api'
import { PATIENTS, RPM, TRANSCRIPT, type Appointment, type Patient } from '../../lib/data'
import { useAiOutage, useAsync, useToast } from '../../lib/hooks'
import { cn, fmtTime, gradFor } from '../../lib/utils'
import { webcamFeedFor } from '../../lib/media'
import * as M from '../../lib/mock/clinical'
// This file already has a local <Overlay> (a video tile chrome layer),
// so the motion primitive is imported under a distinct name.
import { MenuCatcher, MenuPanel, Overlay as MotionOverlay } from '../../components/motion'

type Stage = 'connecting' | 'call' | 'generating' | 'review' | 'signed'
type PanelTab = 'scribe' | 'notes' | 'patient' | 'cds'
type Sec = 'S' | 'O' | 'A' | 'P'
type CodeStatus = 'pending' | 'accepted' | 'modified' | 'rejected'
interface CodeItem { code: string; label: string; confidence?: number; evidence?: string; status: CodeStatus; source: 'ai' | 'manual' | 'favourite'; was?: string }
interface Tile { id: string; name: string; role: string }
type GenResult = Awaited<ReturnType<typeof api.generateSoap>>
interface SignedInfo { signedAt: string; icd: CodeItem[]; cpt: CodeItem[]; edits: number; send: Record<string, boolean>; template: string }

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
async function copy(text: string) { try { await navigator.clipboard.writeText(text) } catch { /* blocked */ } }

// ---------------------------------------------------------------------------
export default function VideoRoom() {
  const { id = 'a2' } = useParams()
  const nav = useNavigate()
  const toast = useToast()

  const apptQ = useAsync(() => api.appointments({ providerId: 'p1' }).then((l) => l.find((a) => a.id === id)), [id])
  const appt: Appointment | undefined = apptQ.data
  const patient = PATIENTS.find((p) => p.id === (appt?.patientId ?? 'u1')) ?? PATIENTS[0]
  const first = patient.name.split(' ')[0]
  const ctx = useAsync(() => M.clinicalContext(patient.id), [patient.id])

  const [stage, setStage] = useState<Stage>('connecting')
  const [callActive, setCallActive] = useState(true)
  const [room, setRoom] = useState<{ room: string; quality: string } | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [extra, setExtra] = useState(0)
  const [mic, setMic] = useState(true)
  const [cam, setCam] = useState(true)
  const [sharing, setSharing] = useState(false)
  const [paused, setPaused] = useState(false)
  const [recording, setRecording] = useState(false)
  const [reconnecting, setReconnecting] = useState(false)
  const [scribeOn, setScribeOn] = useState(true)
  const consent = useConsents(patient.id).state
  const recOk = consent.recording.granted
  const scribeOk = consent['ai-scribe'].granted
  const [consentBusy, setConsentBusy] = useState(false)
  useEffect(() => { if (!scribeOk) setScribeOn(false) }, [scribeOk])
  const [lineIdx, setLineIdx] = useState(0)
  const [tiles, setTiles] = useState<Tile[]>([
    { id: 'wp2', name: 'Grace Thomas', role: 'OPD Nurse' },
    { id: 'wp1', name: 'Kamala Shrestha', role: 'Patient Assistant' },
  ])
  const [waitingList, setWaitingList] = useState(M.WAITING_PARTICIPANTS)
  const [captures, setCaptures] = useState<{ id: string; label: string; at: string }[]>([])
  const [notes, setNotes] = useState('')
  const [tab, setTab] = useState<PanelTab>('scribe')
  const [panelOpen, setPanelOpen] = useState(false)
  const [pop, setPop] = useState<'devices' | 'waiting' | null>(null)
  const [modal, setModal] = useState<'guest' | 'consent' | 'end' | 'leave' | null>(null)
  const [cds, setCds] = useState<Record<string, 'accepted' | 'dismissed'>>({})
  const [gen, setGen] = useState<GenResult | null>(null)
  const [signed, setSigned] = useState<SignedInfo | null>(null)
  const [devices, setDevices] = useState({ camera: M.DEVICES.camera[0], mic: M.DEVICES.mic[1], speaker: M.DEVICES.speaker[1] })

  // connect
  useEffect(() => {
    let live = true
    api.joinCall(id).then((r) => { if (live) { setRoom(r); setStage('call') } })
    return () => { live = false }
  }, [id])

  const running = stage !== 'connecting' && callActive && !paused
  // call timer
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setElapsed((e) => e + 1), 1000)
    return () => clearInterval(t)
  }, [running])
  // streaming transcript
  useEffect(() => {
    if (!running || !scribeOn || reconnecting || lineIdx >= TRANSCRIPT.length) return
    const t = setTimeout(() => setLineIdx((i) => i + 1), lineIdx === 0 ? 1200 : 1800)
    return () => clearTimeout(t)
  }, [running, scribeOn, reconnecting, lineIdx])
  // one graceful network interruption early in the call
  const interrupted = useRef(false)
  useEffect(() => {
    if (stage !== 'call' || interrupted.current) return
    const a = setTimeout(() => setReconnecting(true), 7000)
    const b = setTimeout(() => { interrupted.current = true; setReconnecting(false); toast.success('Connection restored · HD video resumed') }, 10000)
    return () => { clearTimeout(a); clearTimeout(b); setReconnecting(false) }
  }, [stage]) // eslint-disable-line react-hooks/exhaustive-deps

  const allotted = (appt?.duration ?? 20) * 60 + extra
  const remaining = allotted - elapsed
  const current = lineIdx > 0 ? TRANSCRIPT[lineIdx - 1] : undefined
  const listening = running && scribeOn && !reconnecting && lineIdx < TRANSCRIPT.length
  const patientSpeaking = listening && current?.who !== 'Dr. Sharma' && !!current
  const doctorSpeaking = listening && current?.who === 'Dr. Sharma' && mic
  const visibleCds = M.DECISION_SUPPORT.filter((c) => lineIdx >= c.afterLine)
  const newCds = visibleCds.filter((c) => !cds[c.id]).length

  const capture = async () => {
    const labels = ['Shin — pitting edema', 'Ankle swelling — left', 'Patient frame', 'Shared screen — RPM weight trend']
    const c = await M.captureFrame(sharing ? labels[3] : labels[captures.length % 3])
    setCaptures((x) => [...x, c])
    toast.success(`Screen capture added to notes · ${c.label}`)
  }

  const endCall = (generate: boolean) => {
    setModal(null)
    setCallActive(false)
    setSharing(false)
    setRecording(false)
    if (generate) setStage('generating')
    else { toast.info('Call ended · no note generated'); nav('/app/video') }
  }

  // ---------------- render ----------------
  if (stage === 'connecting') {
    return (
      <Overlay dark>
        <div className="flex-1 grid place-items-center text-white">
          <div className="text-center animate-fade-up">
            <div className="relative mx-auto w-fit">
              <span className="absolute inset-0 rounded-full animate-ping bg-white/10" />
              <Avatar name={patient.name} size={96} className="ring-4 ring-white/10" />
            </div>
            <div className="mt-6 font-display text-2xl">Connecting to {first}…</div>
            <div className="mt-2 text-sm text-white/55 flex items-center justify-center gap-2"><Lock className="size-3.5" /> Negotiating end-to-end encrypted media · TURN ap-south-1</div>
            <Loader2 className="mx-auto mt-6 size-5 animate-spin text-white/50" />
          </div>
        </div>
      </Overlay>
    )
  }

  if (stage !== 'call') {
    return (
      <Overlay>
        <DocTopBar stage={stage} patient={patient} appt={appt} elapsed={elapsed} onBack={() => nav('/app/video')} />
        <div className="flex-1 overflow-y-auto scroll-thin">
          {stage === 'generating' && <Generating lines={lineIdx} captures={captures.length} onDone={(r) => { setGen(r); setStage('review') }} id={id} />}
          {stage === 'review' && gen && <Review id={id} gen={gen} notes={notes} captures={captures} patientName={patient.name} acceptedCds={visibleCds.filter((c) => cds[c.id] === 'accepted').map((c) => c.title)} onSigned={(s) => { setSigned(s); setStage('signed') }} />}
          {stage === 'signed' && signed && <Signed signed={signed} patient={patient} onDone={() => nav('/app/video')} onChart={() => nav(`/app/patients/${patient.id}`)} />}
        </div>
        {callActive && (
          <div className={cn('fixed left-4 z-40 flex', stage === 'review' ? 'bottom-24' : 'bottom-4', ' items-center gap-3 pl-3 pr-2 py-2 rounded-2xl bg-panel text-white shadow-pop ring-1 ring-white/10 animate-fade-up')}>
            <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[13px]">Call with {first} · <span className="tabular-nums">{mmss(elapsed)}</span></span>
            <Button size="sm" variant="secondary" onClick={() => setStage('call')}>Return</Button>
            <Button size="sm" variant="danger" icon={<PhoneOff className="size-3.5" />} onClick={() => { setCallActive(false); toast.info('Call ended') }}>End</Button>
          </div>
        )}
      </Overlay>
    )
  }

  const panel = (
    <aside className={cn('flex-col bg-surface text-ink lg:rounded-2xl overflow-hidden min-h-0',
      'lg:static lg:w-[400px] xl:w-[430px] lg:shrink-0',
      panelOpen ? 'flex fixed inset-x-0 bottom-0 top-[22%] z-30 rounded-t-3xl shadow-pop' : 'hidden lg:flex')}>
      <div className="flex items-center justify-between px-4 pt-3 lg:hidden">
        <span className="text-sm font-semibold">Clinical workspace</span>
        <button onClick={() => setPanelOpen(false)} className="p-1.5 rounded-lg hover:bg-stone-100 cursor-pointer" aria-label="Close panel"><X className="size-4" /></button>
      </div>
      <Tabs className="px-2 shrink-0" value={tab} onChange={setTab} tabs={[
        { id: 'scribe', label: <span className="inline-flex items-center gap-1.5"><Sparkles className="size-3.5 text-ai" />AI Scribe</span> },
        { id: 'notes', label: 'Notes', count: captures.length || undefined },
        { id: 'patient', label: 'Patient' },
        { id: 'cds', label: 'Decision support', count: newCds || undefined },
      ]} />
      <div className="flex-1 min-h-0 overflow-y-auto scroll-thin">
        {tab === 'scribe' && <ScribeTab consented={scribeOk} lineIdx={lineIdx} listening={listening} scribeOn={scribeOn} setScribeOn={setScribeOn} first={first} patientName={patient.name} reconnecting={reconnecting} paused={paused} onGenerate={() => setStage('generating')} />}
        {tab === 'notes' && <NotesTab notes={notes} setNotes={setNotes} captures={captures} onRemoveCapture={(cid) => setCaptures((x) => x.filter((c) => c.id !== cid))} />}
        {tab === 'patient' && <PatientTab ctx={ctx.data} loading={ctx.loading} />}
        {tab === 'cds' && <CdsTab cards={visibleCds} state={cds} setState={setCds} total={M.DECISION_SUPPORT.length} />}
      </div>
    </aside>
  )

  return (
    <Overlay dark>
      {/* top bar */}
      <div className="shrink-0 h-16 px-3 sm:px-5 flex items-center gap-3 text-white border-b border-white/[0.06]">
        <button onClick={() => setModal('leave')} className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-[13px] text-white/70 hover:text-white hover:bg-white/[0.06] cursor-pointer"><ArrowLeft className="size-4" /><span className="hidden sm:inline">Leave</span></button>
        <div className="h-6 w-px bg-white/10" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[14.5px] truncate">{patient.name}</span>
            <span className="hidden md:inline text-[12.5px] text-white/60 truncate">· {appt?.reason ?? 'Video consultation'}</span>
          </div>
          <div className="flex items-center gap-2 text-[11.5px] text-white/60">
            <Lock className="size-3" /> E2E encrypted · {room?.quality ?? 'HD'} · room {room?.room}
          </div>
        </div>
        {recording && <span className="hidden sm:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-rose-500/15 text-rose-300 text-[12px] font-semibold"><span className="size-2 rounded-full bg-rose-500 animate-pulse" /> REC</span>}
        <span className="hidden xl:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-emerald-400/15 text-emerald-200 text-[12px] font-medium">
          <Users className="size-3.5" /> {2 + tiles.length}-party care room
        </span>
        {scribeOn && <span className="hidden md:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-violet-400/15 text-violet-200 text-[12px] font-semibold"><Sparkles className="size-3.5" /> Scribe {listening ? 'listening' : 'paused'}</span>}
        <div className={cn('flex items-center gap-2 h-9 px-3 rounded-xl bg-white/[0.06] tabular-nums', remaining < 120 && 'bg-amber-500/20 text-amber-200')}>
          <Timer className="size-4 text-white/50" />
          <span className="text-[14px] font-semibold">{mmss(elapsed)}</span>
          <span className="hidden sm:inline text-[12px] text-white/60">/ {mmss(allotted)}</span>
        </div>
        <button onClick={() => setPanelOpen(true)} className="lg:hidden relative size-9 grid place-items-center rounded-xl bg-white/[0.06] cursor-pointer" aria-label="Open clinical panel">
          <PanelRight className="size-4" />
          {newCds > 0 && <span className="absolute -top-1 -right-1 size-4 rounded-full bg-violet-500 text-[10px] grid place-items-center font-bold">{newCds}</span>}
        </button>
      </div>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 p-3 sm:p-4">
        {/* stage */}
        <div className="flex-1 min-h-0 min-w-0 flex flex-col gap-3">
          {sharing && (
            <div className="flex items-center gap-3 px-4 h-11 rounded-xl bg-brand text-white text-[13.5px] font-medium animate-fade-up">
              <MonitorUp className="size-4" /> You are sharing your screen — RPM dashboard
              <button onClick={() => setSharing(false)} className="ml-auto h-7 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-[12.5px] font-semibold cursor-pointer">Stop sharing</button>
            </div>
          )}
          <div className="relative flex-1 min-h-[280px] rounded-3xl overflow-hidden bg-panel-2 ring-1 ring-white/[0.06]">
            {sharing ? <SharedScreen /> : <PatientTile name={patient.name} speaking={patientSpeaking} degraded={reconnecting} />}

            {/* overlays */}
            <MotionOverlay open={reconnecting} from="top" className="absolute top-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2.5 h-10 px-4 rounded-xl bg-amber-500/95 text-ink text-[13px] font-semibold shadow-pop whitespace-nowrap">
                <Loader2 className="size-4 animate-spin" /> Connection unstable — reconnecting…
                <span className="hidden sm:inline font-normal opacity-75">Audio kept alive</span>
            </MotionOverlay>
            <MotionOverlay open={paused} from="fade" className="absolute inset-0 z-10 grid place-items-center bg-scrim/70 backdrop-blur-sm text-white">
                <div className="text-center">
                  <span className="mx-auto size-14 rounded-2xl bg-white/10 grid place-items-center"><Pause className="size-6" /></span>
                  <div className="mt-4 font-display text-xl">Call on hold</div>
                  <div className="text-sm text-white/60 mt-1">{first} sees a hold screen · timer and scribe paused</div>
                  <Button className="mt-5" variant="secondary" icon={<Play className="size-4" />} onClick={() => setPaused(false)}>Resume call</Button>
                </div>
            </MotionOverlay>
            <div className="absolute left-4 bottom-4 flex items-center gap-2 h-9 pl-2 pr-3 rounded-xl bg-black/35 backdrop-blur text-white text-[13px]">
              <Mic className="size-4 text-white/70" />
              <span className="font-medium">{sharing ? 'Your screen' : patient.name}</span>
              <NetBars n={reconnecting ? 1 : 4} />
            </div>
            {current && listening && !sharing && (
              <div className="absolute left-4 right-4 sm:right-56 bottom-16 text-center pointer-events-none">
                <span key={lineIdx} className="inline-block max-w-[600px] px-3 py-1.5 rounded-lg bg-black/55 backdrop-blur text-white text-[13.5px] leading-snug animate-fade-up">
                  <span className="text-white/55 mr-1.5">{current.who === 'Dr. Sharma' ? 'You' : first}:</span>{current.text}
                </span>
              </div>
            )}

            {/* participants */}
            <div className="absolute right-3 top-3 flex flex-col gap-2 w-32 sm:w-44">
              {sharing && <SmallTile name={patient.name} role="Patient" speaking={patientSpeaking} />}
              {tiles.map((t) => (
                <SmallTile key={t.id} name={t.name} role={t.role} onRemove={() => { setTiles((x) => x.filter((y) => y.id !== t.id)); toast.info(`${t.name} removed from the call`) }} />
              ))}
            </div>
            {/* self view */}
            <div className={cn('absolute right-3 bottom-3 w-32 sm:w-48 aspect-video rounded-2xl overflow-hidden ring-2 shadow-pop transition', doctorSpeaking ? 'ring-brand' : 'ring-white/20')}>
              {cam ? (
                webcamFeedFor('Dr. Ananya Sharma') ? (
                  <img src={webcamFeedFor('Dr. Ananya Sharma')} alt="Dr. Ananya Sharma" className="size-full object-cover object-top" />
                ) : (
                  <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 40%, color-mix(in oklab, var(--brand) 60%, #12303d) 0, #0b1d26 80%)' }}>
                    <div className="absolute inset-0 grid place-items-center"><Avatar name="Dr. Ananya Sharma" size={44} /></div>
                  </div>
                )
              ) : (
                <div className="absolute inset-0 bg-panel grid place-items-center text-white/50"><CameraOff className="size-5" /></div>
              )}
              <span className="absolute left-2 bottom-1.5 px-1.5 py-0.5 rounded bg-black/45 backdrop-blur text-[11px] text-white/90 flex items-center gap-1">{!mic && <MicOff className="size-3 text-rose-400" />} You</span>
            </div>
          </div>

          {/* controls */}
          <div className="relative shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto scroll-thin px-1 py-1 sm:justify-center">
              <Ctl label={mic ? 'Mute' : 'Unmute'} off={!mic} onClick={() => setMic(!mic)} icon={mic ? <Mic /> : <MicOff />} />
              <Ctl label={cam ? 'Stop video' : 'Start video'} off={!cam} onClick={() => setCam(!cam)} icon={cam ? <Camera /> : <CameraOff />} />
              <Ctl label={sharing ? 'Stop share' : 'Share'} active={sharing} onClick={() => { setSharing(!sharing); if (!sharing) toast.info('Screen sharing started') }} icon={<MonitorUp />} />
              <Ctl label="Capture" onClick={capture} icon={<ScanLine />} />
              <Ctl label={paused ? 'Resume' : 'Hold'} active={paused} onClick={() => setPaused(!paused)} icon={paused ? <Play /> : <Pause />} />
              <Ctl label="+10 min" onClick={() => { setExtra((x) => x + 600); toast.success(`Call extended by 10 minutes · ${first} notified`) }} icon={<Timer />} />
              <Ctl label="Devices" active={pop === 'devices'} onClick={() => setPop(pop === 'devices' ? null : 'devices')} icon={<Settings2 />} />
              <Ctl label="Add guest" onClick={() => setModal('guest')} icon={<UserPlus />} />
              <Ctl label="Waiting" active={pop === 'waiting'} badge={waitingList.length} onClick={() => setPop(pop === 'waiting' ? null : 'waiting')} icon={<Users />} />
              <Ctl label={recording ? 'Stop rec' : 'Record'} rec={recording} onClick={() => (recording ? (setRecording(false), toast.info('Recording stopped · saved to encounter')) : setModal('consent'))} icon={<CircleDot />} />
              <div className="w-px h-10 bg-white/10 mx-1 shrink-0" />
              <button onClick={() => setModal('end')} className="shrink-0 h-12 px-5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer transition"><PhoneOff className="size-4" /> End call</button>
            </div>
            <DevicesPopover open={pop === 'devices'} value={devices} onChange={(k, v) => { setDevices((d) => ({ ...d, [k]: v })); toast.success(`Switched ${k} to ${v}`) }} onClose={() => setPop(null)} />
            <WaitingPopover open={pop === 'waiting'} list={waitingList} onClose={() => setPop(null)} onAdmit={async (p) => {
              await M.admitParticipant(p.id)
              setWaitingList((l) => l.filter((x) => x.id !== p.id))
              setTiles((t) => [...t, { id: p.id, name: p.name, role: p.role.split(' · ')[0] }])
              toast.success(`${p.name} admitted to the call`)
            }} />
          </div>
        </div>
        {panel}
      </div>

      <GuestModal open={modal === 'guest'} onClose={() => setModal(null)} onJoin={(g) => {
        const found = M.GUEST_DIRECTORY.find((x) => x.name === g.name)
        const roleTag = found ? found.role.split(' · ')[0] : 'Guest'
        setTimeout(() => { setTiles((t) => [...t, { id: 'g' + Date.now(), name: g.name, role: roleTag }]); toast.success(`${g.name} joined (${roleTag})`) }, 1200)
      }} />
      <Modal open={modal === 'consent'} onClose={() => setModal(null)} size="sm" title="Record this consultation?" subtitle={recOk ? `${first} agreed to recordings on ${new Date(consent.recording.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}. They are asked again on screen now.` : `${first} has not agreed to recordings.`}
        footer={<><Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>{recOk
          ? <Button variant="danger" icon={<CircleDot className="size-4" />} onClick={() => { setRecording(true); setModal(null); toast.success(`${first} confirmed on screen · recording started`) }}>Start recording</Button>
          : <Button variant="danger" loading={consentBusy} icon={<CircleDot className="size-4" />} onClick={async () => { setConsentBusy(true); await setConsent(patient.id, 'recording', true, 'Dr. Ananya Sharma', 'Verbal, during video visit'); setConsentBusy(false); setRecording(true); setModal(null); toast.success(`Verbal consent recorded · recording started`) }}>{first} agreed verbally — record</Button>}</>}>
        {!recOk && <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-[12.5px] text-amber-900">Ask {first} now. If they agree, their verbal consent is added to the consent register with your name and the time.</div>}
        <ul className="space-y-2.5 text-[13.5px]">
          <li className="flex gap-2.5"><ShieldCheck className="size-4 text-emerald-600 mt-0.5 shrink-0" /> Recording is encrypted and stored in the encounter record (ap-south-1).</li>
          <li className="flex gap-2.5"><Info className="size-4 text-sky-600 mt-0.5 shrink-0" /> Retained for 7 years per the organisation's record policy.</li>
          <li className="flex gap-2.5"><FileText className="size-4 text-muted mt-0.5 shrink-0" /> Consent and timestamp are written to the audit trail.</li>
        </ul>
      </Modal>
      <EndModal open={modal === 'end'} onClose={() => setModal(null)} elapsed={elapsed} lines={lineIdx} onEnd={endCall} />
      <Modal open={modal === 'leave'} onClose={() => setModal(null)} size="sm" title="Leave the call?" subtitle={`${first} will stay in the room and see "The doctor will be right back".`}
        footer={<><Button variant="ghost" onClick={() => setModal(null)}>Stay</Button><Button variant="dark" onClick={() => { setModal(null); toast.info(`You left the call · ${first} is on hold`); nav('/app/video') }}>Leave call</Button></>}>
        <p className="text-[13.5px] text-muted">To finish the consultation and draft the note instead, use <span className="font-medium text-ink">End call</span>.</p>
      </Modal>
    </Overlay>
  )

}

// ===========================================================================
// Layout & in-call pieces
// ===========================================================================
function Overlay({ dark, children }: { dark?: boolean; children: ReactNode }) {
  return <div className={cn('fixed inset-0 z-40 flex flex-col', dark ? 'bg-panel' : 'bg-canvas')}>{children}</div>
}

function NetBars({ n }: { n: number }) {
  return (
    <span className="inline-flex items-end gap-[2px] h-3" title={`Network quality ${n}/4`}>
      {[1, 2, 3, 4].map((i) => <span key={i} className={cn('w-[3px] rounded-sm transition-colors', i <= n ? (n <= 1 ? 'bg-amber-400' : 'bg-emerald-400') : 'bg-white/20')} style={{ height: `${i * 25}%` }} />)}
    </span>
  )
}

function PatientTile({ name, speaking, degraded }: { name: string; speaking: boolean; degraded: boolean }) {
  const feed = webcamFeedFor(name)
  return (
    <div className={cn('absolute inset-0 transition duration-700', degraded && 'saturate-50')}>
      {feed ? (
        <div className={cn('absolute inset-0 transition', degraded && 'blur-[4px]')}>
          <img src={feed} alt={name} className="size-full object-cover object-top" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/20" />
        </div>
      ) : (
        <>
          <div className="absolute -inset-20 opacity-60 blur-3xl" style={{ background: gradFor(name) }} />
          <div className="absolute inset-0 bg-gradient-to-b from-scrim/30 via-scrim/40 to-scrim/80" />
          <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(rgb(255 255 255) 1px, transparent 1px)', backgroundSize: '18px 18px' }} />
          <div className={cn('absolute inset-0 grid place-items-center transition', degraded && 'blur-[3px]')}>
            <div className="relative">
              {speaking && <>
                <span className="absolute -inset-3 rounded-full ring-2 ring-white/25 animate-ping" style={{ animationDuration: '1.6s' }} />
                <span className="absolute -inset-1.5 rounded-full ring-4 ring-brand-400/70" />
              </>}
              <Avatar name={name} size={128} className="ring-4 ring-white/10 shadow-2xl" />
            </div>
          </div>
        </>
      )}
      {degraded && <div className="absolute left-4 top-4 text-[12px] text-white/85 bg-black/45 backdrop-blur px-2.5 py-1 rounded-md">Low bandwidth · switched to audio-first</div>}
    </div>
  )
}

function SharedScreen() {
  const data = RPM.u1.trackers.weight.data
  const min = Math.min(...data.map((d) => d.value)) - 0.5
  const max = Math.max(...data.map((d) => d.value)) + 0.5
  const pts = data.map((d, i) => `${(i / (data.length - 1)) * 600},${200 - ((d.value - min) / (max - min)) * 180}`).join(' ')
  return (
    <div className="absolute inset-0 p-4 sm:p-8 grid place-items-center bg-panel-2">
      <div className="w-full max-w-3xl rounded-2xl bg-surface overflow-hidden shadow-pop">
        <div className="h-9 px-4 flex items-center gap-1.5 border-b border-line bg-stone-50">
          <span className="size-2.5 rounded-full bg-rose-400" /><span className="size-2.5 rounded-full bg-amber-400" /><span className="size-2.5 rounded-full bg-emerald-400" />
          <span className="ml-3 text-[12px] text-muted">Remote monitoring · Body weight (30 days)</span>
        </div>
        <div className="p-5">
          <div className="flex items-baseline gap-3"><span className="text-3xl font-semibold tabular-nums">{data[data.length - 1].value} kg</span><Badge tone="danger">+2.1 kg · 5 days</Badge></div>
          <svg viewBox="0 0 600 210" className="mt-4 w-full h-40 sm:h-52">
            <line x1="0" x2="600" y1={200 - ((80 - min) / (max - min)) * 180} y2={200 - ((80 - min) / (max - min)) * 180} stroke="#e5484d" strokeDasharray="4 4" strokeWidth="1" />
            <polyline points={pts} fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinejoin="round" />
          </svg>
          <div className="text-[12px] text-muted">Red line: alert threshold 80 kg · Withings Body+ scale</div>
        </div>
      </div>
    </div>
  )
}

function SmallTile({ name, role, speaking, onRemove }: { name: string; role: string; speaking?: boolean; onRemove?: () => void }) {
  const feed = webcamFeedFor(name)
  return (
    <div className={cn('group relative aspect-video rounded-xl overflow-hidden ring-1 shadow-pop animate-fade-up', speaking ? 'ring-2 ring-brand-400' : 'ring-white/15')}>
      {feed ? (
        <>
          <img src={feed} alt={name} className="size-full object-cover object-top" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
        </>
      ) : (
        <>
          <div className="absolute inset-0 opacity-70" style={{ background: gradFor(name) }} />
          <div className="absolute inset-0 bg-scrim/45" />
          <div className="absolute inset-0 grid place-items-center"><Avatar name={name} size={34} /></div>
        </>
      )}
      <span className="absolute left-2 bottom-1.5 right-2 text-[10.5px] text-white truncate"><span className="font-semibold">{name}</span> <span className="text-white/70">· {role}</span></span>
      {onRemove && <button onClick={onRemove} className="absolute right-1 top-1 size-6 rounded-md bg-black/40 text-white/80 grid place-items-center opacity-0 group-hover:opacity-100 transition cursor-pointer" aria-label={`Remove ${name}`}><X className="size-3.5" /></button>}
    </div>
  )
}

function Ctl({ icon, label, onClick, off, active, rec, badge }: { icon: ReactNode; label: string; onClick: () => void; off?: boolean; active?: boolean; rec?: boolean; badge?: number }) {
  return (
    <button onClick={onClick} className="shrink-0 flex flex-col items-center gap-1 w-[60px] cursor-pointer group" aria-label={label} title={label}>
      <span className={cn('relative size-11 rounded-2xl grid place-items-center transition [&>svg]:size-[18px]',
        rec ? 'bg-rose-600 text-white' : off ? 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30' : active ? 'bg-brand text-white' : 'bg-white/[0.08] text-white hover:bg-white/[0.15]')}>
        {icon}
        {!!badge && <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-ink text-[10.5px] font-bold grid place-items-center">{badge}</span>}
      </span>
      <span className="text-[10.5px] text-white/55 group-hover:text-white/85 whitespace-nowrap">{label}</span>
    </button>
  )
}

/**
 * Takes `open` rather than being mounted conditionally: the exit animation
 * needs the element to survive until it has played. Anchored above the call
 * toolbar, so it unfolds upward from its button.
 */
function Popover({ open, children, onClose, title }: { open: boolean; children: ReactNode; onClose: () => void; title: string }) {
  return (
    <>
      <MenuCatcher open={open} onClose={onClose} className="z-10" />
      <MenuPanel open={open} origin="bottom" className="absolute z-20 bottom-full mb-3 left-1/2 -translate-x-1/2 w-[min(380px,calc(100vw-2rem))] rounded-2xl bg-panel-2 text-white ring-1 ring-white/10 shadow-pop p-4">
        <div className="flex items-center justify-between mb-3"><span className="text-[13px] font-semibold">{title}</span><button onClick={onClose} className="text-white/50 hover:text-white cursor-pointer" aria-label="Close"><X className="size-4" /></button></div>
        {children}
      </MenuPanel>
    </>
  )
}

function DevicesPopover({ open, value, onChange, onClose }: { open: boolean; value: { camera: string; mic: string; speaker: string }; onChange: (k: 'camera' | 'mic' | 'speaker', v: string) => void; onClose: () => void }) {
  const groups: { k: 'camera' | 'mic' | 'speaker'; label: string; icon: ReactNode }[] = [
    { k: 'camera', label: 'Camera', icon: <Video className="size-3.5" /> },
    { k: 'mic', label: 'Microphone', icon: <Mic className="size-3.5" /> },
    { k: 'speaker', label: 'Speaker', icon: <Phone className="size-3.5" /> },
  ]
  return (
    <Popover open={open} title="Audio & video sources" onClose={onClose}>
      <div className="space-y-3.5">
        {groups.map((g) => (
          <div key={g.k}>
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-white/60 font-semibold mb-1.5">{g.icon} {g.label}</div>
            {M.DEVICES[g.k].map((d) => (
              <button key={d} onClick={() => value[g.k] !== d && onChange(g.k, d)} className={cn('w-full flex items-center gap-2 h-8 px-2.5 rounded-lg text-[13px] text-left cursor-pointer', value[g.k] === d ? 'bg-white/10 text-white' : 'text-white/70 hover:bg-white/[0.05]')}>
                <span className="flex-1 truncate">{d}</span>{value[g.k] === d && <Check className="size-3.5 text-emerald-400" />}
              </button>
            ))}
          </div>
        ))}
        <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[12px] text-white/50"><span>Noise suppression · Background blur</span><span className="text-emerald-400">On</span></div>
      </div>
    </Popover>
  )
}

function WaitingPopover({ open, list, onAdmit, onClose }: { open: boolean; list: typeof M.WAITING_PARTICIPANTS; onAdmit: (p: (typeof M.WAITING_PARTICIPANTS)[number]) => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  return (
    <Popover open={open} title={`Waiting room · ${list.length}`} onClose={onClose}>
      {list.length ? (
        <div className="space-y-2">
          {list.map((p) => (
            <div key={p.id} className="flex items-center gap-3 p-2 rounded-xl bg-white/[0.04]">
              <Avatar name={p.name} size={34} />
              <div className="flex-1 min-w-0"><div className="text-[13px] font-medium truncate">{p.name}</div><div className="text-[11.5px] text-white/50 truncate">{p.role} · {p.note}</div></div>
              <Button size="sm" loading={busy === p.id} onClick={async () => { setBusy(p.id); await onAdmit(p); setBusy(null) }}>Admit</Button>
            </div>
          ))}
        </div>
      ) : <p className="text-[13px] text-white/55 py-3 text-center">No one else is waiting.</p>}
    </Popover>
  )
}

function GuestModal({ open, onClose, onJoin }: { open: boolean; onClose: () => void; onJoin: (g: { name: string }) => void }) {
  const toast = useToast()
  const [pick, setPick] = useState(M.GUEST_DIRECTORY[0].name)
  const [link, setLink] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    setLink(null)
    M.createGuestLink({ name: pick, expiry: '2h' }).then((r) => setLink(`care.meridianhospital.health/join/${r.code}`))
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal open={open} onClose={onClose} title="Add a guest to this call" subtitle="Specialists, interpreters or family join from a secure, time-limited link."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} icon={<Send className="size-4" />} onClick={async () => {
        setBusy(true); await M.sendInvite('email', pick); setBusy(false); onClose(); onJoin({ name: pick }); toast.success(`Invite sent to ${pick} · they'll appear when they join`)
      }}>Send invite</Button></>}>
      <div className="space-y-2">
        {M.GUEST_DIRECTORY.map((g) => (
          <button key={g.name} onClick={() => setPick(g.name)} className={cn('w-full flex items-center gap-3 p-2.5 rounded-xl border text-left cursor-pointer transition', pick === g.name ? 'border-brand bg-brand-50' : 'border-line hover:bg-stone-50')}>
            <Avatar name={g.name} size={34} />
            <span className="flex-1 min-w-0"><span className="block text-[13.5px] font-medium">{g.name}</span><span className="block text-[12px] text-muted">{g.role}</span></span>
            {pick === g.name && <CheckCircle2 className="size-4 text-brand" />}
          </button>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-2 p-3 rounded-xl bg-stone-50 border border-line">
        <Link2 className="size-4 text-muted shrink-0" />
        {link ? <span className="flex-1 font-mono text-[13px] truncate">{link}</span> : <Skeleton className="flex-1 h-4" />}
        <Button size="sm" variant="secondary" disabled={!link} icon={<Copy className="size-3.5" />} onClick={async () => { await copy('https://' + link); toast.success('Guest link copied') }}>Copy</Button>
      </div>
      <p className="mt-2 text-[12px] text-muted">Link expires in 2 hours · guest can't access the chart · logged to audit trail</p>
    </Modal>
  )
}

function EndModal({ open, onClose, elapsed, lines, onEnd }: { open: boolean; onClose: () => void; elapsed: number; lines: number; onEnd: (generate: boolean) => void }) {
  const [gen, setGen] = useState(true)
  return (
    <Modal open={open} onClose={onClose} size="sm" title="End the consultation?" subtitle="The call ends for everyone."
      footer={<><Button variant="ghost" onClick={onClose}>Back to call</Button><Button variant="danger" icon={<PhoneOff className="size-4" />} onClick={() => onEnd(gen)}>End call</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <div className="p-3 rounded-xl bg-stone-50 border border-line"><div className="text-[12px] text-muted">Duration</div><div className="text-lg font-semibold tabular-nums">{mmss(elapsed)}</div></div>
        <div className="p-3 rounded-xl bg-stone-50 border border-line"><div className="text-[12px] text-muted">Transcript</div><div className="text-lg font-semibold tabular-nums">{lines} utterances</div></div>
      </div>
      <div className="mt-4 p-4 rounded-2xl ai-border">
        <Toggle checked={gen} onChange={setGen} label={<span className="inline-flex items-center gap-2">Draft SOAP note with AI Scribe <AIBadge>Scribe</AIBadge></span>} description="You'll review, edit and sign before anything is shared." />
      </div>
    </Modal>
  )
}

// ===========================================================================
// Side panel tabs
// ===========================================================================
const ENTITIES: { after: number; kind: string; text: string }[] = [
  { after: 2, kind: 'Symptom', text: 'Exertional dyspnea' },
  { after: 2, kind: 'Symptom', text: 'Bilateral ankle swelling' },
  { after: 4, kind: 'Symptom', text: 'Orthopnea · 2 pillows' },
  { after: 6, kind: 'Negative', text: 'No chest pain' },
  { after: 6, kind: 'Symptom', text: 'Morning dizziness' },
  { after: 8, kind: 'Context', text: 'High-sodium meal (Sat)' },
  { after: 9, kind: 'Exam', text: 'Pitting pedal edema' },
  { after: 10, kind: 'Medication', text: 'Furosemide 40 mg BD × 5d' },
  { after: 10, kind: 'Order', text: 'Home labs: RFT, K⁺' },
  { after: 12, kind: 'Safety-net', text: 'Daily weights · call if +1 kg' },
]
const entityTone: Record<string, string> = {
  Symptom: 'bg-rose-50 text-rose-700', Negative: 'bg-stone-100 text-stone-600', Context: 'bg-amber-50 text-amber-800', Exam: 'bg-sky-50 text-sky-700',
  Medication: 'bg-brand-50 text-brand-700', Order: 'bg-ai-50 text-ai', 'Safety-net': 'bg-emerald-50 text-emerald-700',
}

function Waveform({ active }: { active: boolean }) {
  return (
    <span className="inline-flex items-center gap-[3px] h-6">
      {Array.from({ length: 16 }).map((_, i) => (
        <span key={i} className={cn('w-[3px] rounded-full bg-ai', active ? 'wave-bar' : 'opacity-30')} style={{ height: `${30 + ((i * 37) % 70)}%`, animationDelay: `${(i * 0.08) % 0.9}s`, transform: active ? undefined : 'scaleY(0.3)' }} />
      ))}
    </span>
  )
}

function ScribeTab({ consented, lineIdx, listening, scribeOn, setScribeOn, first, patientName, reconnecting, paused, onGenerate }: { consented: boolean; lineIdx: number; listening: boolean; scribeOn: boolean; setScribeOn: (v: boolean) => void; first: string; patientName: string; reconnecting: boolean; paused: boolean; onGenerate: () => void }) {
  const [aiDown] = useAiOutage()
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = end.current?.closest('.overflow-y-auto')
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [lineIdx])
  const lines = TRANSCRIPT.slice(0, lineIdx)
  const ents = ENTITIES.filter((e) => lineIdx >= e.after)
  const status = !consented ? 'Scribe off · no patient consent' : !scribeOn ? 'Scribe paused' : paused ? 'Call on hold' : reconnecting ? 'Buffering audio…' : lineIdx >= TRANSCRIPT.length ? 'Listening · conversation captured' : 'Listening'
  return (
    <div className="flex flex-col min-h-full">
      <div className="sticky top-0 z-10 bg-surface/95 backdrop-blur px-4 py-3 border-b border-line flex items-center gap-3">
        <Waveform active={listening} />
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-semibold">{status}</div>
          <div className="text-[11.5px] text-muted">Scribe v3.2 · English · 2 speakers identified</div>
        </div>
        <Button size="sm" disabled={!consented} variant={scribeOn ? 'secondary' : 'ai'} icon={scribeOn ? <Pause className="size-3.5" /> : <Play className="size-3.5" />} onClick={() => setScribeOn(!scribeOn)}>{scribeOn ? 'Pause' : 'Resume'}</Button>
      </div>
      <div className="flex-1 px-4 py-4 space-y-3.5">
        {!lines.length && (
          <div className="text-center py-10">
            <span className="mx-auto size-11 rounded-2xl bg-ai-50 text-ai grid place-items-center"><Sparkles className="size-5" /></span>
            <p className="mt-3 text-[13.5px] font-medium">{consented ? 'Scribe is ready' : 'AI note-taking is off'}</p>
            <p className="text-[12.5px] text-muted mt-1 max-w-[260px] mx-auto">{consented ? 'The transcript appears here as you talk. Patient consent for AI note-taking is on file.' : `${first} has not agreed to AI note-taking. Write notes in the Notes tab; the patient can change this in their consent settings.`}</p>
          </div>
        )}
        {lines.map((l, i) => {
          const doc = l.who === 'Dr. Sharma'
          return (
            <div key={i} className="flex gap-2.5 animate-fade-up">
              <Avatar name={doc ? 'Dr. Ananya Sharma' : patientName} size={26} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[11.5px]">
                  <span className={cn('font-semibold', doc ? 'text-brand-700' : 'text-ink')}>{doc ? 'Dr. Sharma' : first}</span>
                  <span className="text-stone-400 tabular-nums">{l.t}</span>
                </div>
                <p className="text-[13.5px] leading-relaxed text-ink/90">{l.text}</p>
              </div>
            </div>
          )
        })}
        {listening && lineIdx > 0 && (
          <div className="flex gap-2.5 items-center pl-9"><span className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="size-1.5 rounded-full bg-stone-300 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />)}</span></div>
        )}
        <div ref={end} />
      </div>
      {ents.length > 0 && (
        <div className="px-4 py-3 border-t border-line bg-stone-50/70">
          <div className="flex items-center justify-between mb-2"><span className="text-[11.5px] font-semibold uppercase tracking-wider text-muted">Detected so far</span><AIBadge>Live</AIBadge></div>
          <div className="flex flex-wrap gap-1.5">
            {ents.map((e) => <span key={e.text} className={cn('text-[11.5px] px-2 py-0.5 rounded-md font-medium animate-fade-up', entityTone[e.kind])}>{e.text}</span>)}
          </div>
        </div>
      )}
      <div className="sticky bottom-0 px-4 py-3 border-t border-line bg-surface">
        {aiDown ? (
          <div role="status" className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-[12.5px] text-amber-900">
            <div className="font-semibold">AI Scribe unavailable · manual mode</div>
            Audio is buffered securely. Keep notes in the Notes tab; the draft is generated when the service is restored.
          </div>
        ) : <>
          <Button variant="ai" className="w-full" icon={<Wand2 className="size-4" />} onClick={onGenerate} disabled={!lineIdx}>Generate note</Button>
          <p className="text-[11.5px] text-muted text-center mt-1.5">The call continues — you can return any time.</p>
        </>}
      </div>
    </div>
  )
}

function NotesTab({ notes, setNotes, captures, onRemoveCapture }: { notes: string; setNotes: (v: string) => void; captures: { id: string; label: string; at: string }[]; onRemoveCapture: (id: string) => void }) {
  const toast = useToast()
  const [dictating, setDictating] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  const ref = useRef<HTMLTextAreaElement>(null)
  const notesRef = useRef(notes)
  notesRef.current = notes

  const onChange = (v: string) => {
    const m = v.match(/(^|\s)(\.[a-z]+)([ \n])$/)
    const mac = m && M.MACROS.find((x) => x.key === m[2])
    if (mac && m) {
      setNotes(v.slice(0, v.length - m[2].length - 1) + mac.text + '\n')
      setExpanded(mac.label)
      setTimeout(() => setExpanded(null), 2200)
      return
    }
    setNotes(v)
  }
  const insert = (text: string) => { setNotes((notes ? notes.replace(/\s*$/, '') + '\n' : '') + text + '\n'); ref.current?.focus() }

  const dictate = async () => {
    if (dictating) return
    setDictating(true)
    const text = await M.dictate()
    let i = 0
    const base = notesRef.current ? notesRef.current.replace(/\s*$/, '') + '\n' : ''
    const t = setInterval(() => {
      i += 3
      setNotes(base + text.slice(0, i))
      if (i >= text.length) { clearInterval(t); setNotes(base + text + '\n'); setDictating(false); toast.ai('Dictation transcribed into notes') }
    }, 30)
  }

  return (
    <div className="p-4 space-y-4">
      <div className="relative">
        <textarea ref={ref} value={notes} onChange={(e) => onChange(e.target.value)} placeholder={'Type notes during the call…\nTip: type .hf then space to insert the heart-failure template'}
          className="w-full min-h-[220px] rounded-2xl border border-line bg-surface p-3.5 pb-12 text-[13.5px] leading-relaxed outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 resize-y font-[450]" />
        <div className="absolute left-3 right-3 bottom-3 flex items-center gap-2">
          <button onClick={dictate} className={cn('h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-[12.5px] font-medium cursor-pointer transition', dictating ? 'bg-rose-600 text-white' : 'bg-stone-100 hover:bg-stone-200 text-ink')}>
            {dictating ? <><span className="size-2 rounded-full bg-white animate-pulse" /> Listening…</> : <><Mic className="size-3.5" /> Dictate</>}
          </button>
          {expanded && <span className="text-[12px] text-ai font-medium inline-flex items-center gap-1 animate-fade-up"><Sparkles className="size-3.5" /> Expanded "{expanded}"</span>}
          <span className="ml-auto text-[11.5px] text-stone-400 tabular-nums">{notes.trim() ? notes.trim().split(/\s+/).length : 0} words · autosaved</span>
        </div>
      </div>
      <div>
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">Text macros</div>
        <div className="grid grid-cols-1 gap-1.5">
          {M.MACROS.map((m) => (
            <button key={m.key} onClick={() => insert(m.text)} className="flex items-center gap-3 px-3 h-9 rounded-xl border border-line hover:border-brand-200 hover:bg-brand-50/50 text-left cursor-pointer transition">
              <code className="text-[12px] font-semibold text-brand-700 bg-brand-50 px-1.5 rounded">{m.key}</code>
              <span className="text-[13px] flex-1">{m.label}</span>
              <Plus className="size-3.5 text-muted" />
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">Screen captures · {captures.length}</div>
        {captures.length ? (
          <div className="grid grid-cols-2 gap-2">
            {captures.map((c, i) => (
              <div key={c.id} className="group relative rounded-xl overflow-hidden border border-line animate-fade-up">
                <div className="aspect-video relative" style={{ background: `linear-gradient(135deg, hsl(${20 + i * 25} 35% 72%), hsl(${10 + i * 25} 30% 45%))` }}>
                  <ScanLine className="absolute right-2 top-2 size-3.5 text-white/80" />
                </div>
                <div className="px-2 py-1.5"><div className="text-[12px] font-medium truncate">{c.label}</div><div className="text-[11px] text-muted">{fmtTime(c.at)}</div></div>
                <button onClick={() => onRemoveCapture(c.id)} className="absolute left-1.5 top-1.5 size-6 rounded-md bg-black/40 text-white grid place-items-center opacity-0 group-hover:opacity-100 cursor-pointer" aria-label="Remove capture"><X className="size-3.5" /></button>
              </div>
            ))}
          </div>
        ) : <p className="text-[12.5px] text-muted">Use <span className="font-medium text-ink">Capture</span> in the call controls to snapshot findings (e.g. edema) into the encounter.</p>}
      </div>
    </div>
  )
}

function Sparkline({ data, flag }: { data: number[]; flag?: 'high' | 'low' }) {
  const min = Math.min(...data), max = Math.max(...data)
  const span = max - min || 1
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${28 - ((v - min) / span) * 24}`).join(' ')
  const color = flag === 'high' ? '#e5484d' : flag === 'low' ? '#f5a524' : 'var(--brand)'
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="w-full h-8">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

type Ctx = Awaited<ReturnType<typeof M.clinicalContext>>
function PatientTab({ ctx, loading }: { ctx?: Ctx; loading: boolean }) {
  if (loading || !ctx?.patient) return <div className="p-4 space-y-3"><Skeleton className="h-16" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div>
  const p = ctx.patient
  return (
    <div className="p-4 space-y-5">
      <div className="flex items-center gap-3">
        <Avatar name={p.name} size={44} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-[14.5px] truncate">{p.name}</div>
          <div className="text-[12.5px] text-muted">{p.age}{p.sex} · {p.mrn} · {p.blood}</div>
        </div>
        <Badge tone={p.risk === 'high' ? 'danger' : p.risk === 'moderate' ? 'warning' : 'success'}>{p.risk} risk</Badge>
      </div>
      <section>
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">Conditions</div>
        <div className="flex flex-wrap gap-1.5">{p.conditions.map((c) => <span key={c} className="text-[12.5px] px-2 py-1 rounded-lg bg-stone-100">{c}</span>)}</div>
      </section>
      <section>
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">Allergies</div>
        {p.allergies.length ? <div className="flex flex-wrap gap-1.5">{p.allergies.map((a) => <span key={a} className="text-[12.5px] px-2 py-1 rounded-lg bg-rose-50 text-rose-700 ring-1 ring-rose-200 inline-flex items-center gap-1"><AlertTriangle className="size-3" />{a}</span>)}</div> : <span className="text-[13px] text-muted">No known allergies</span>}
      </section>
      <section>
        <div className="flex items-center justify-between mb-2"><span className="text-[11.5px] font-semibold uppercase tracking-wider text-muted">Latest vitals</span>{p.rpm && <Badge tone="brand" dot>RPM live</Badge>}</div>
        <div className="grid grid-cols-2 gap-2">
          {ctx.vitals.map((v) => (
            <div key={v.key} className="p-2.5 rounded-xl border border-line">
              <div className="text-[11.5px] text-muted truncate">{v.label}</div>
              <div className="flex items-baseline gap-1"><span className={cn('text-[17px] font-semibold tabular-nums', v.flag === 'high' && 'text-rose-600', v.flag === 'low' && 'text-amber-600')}>{v.value}</span><span className="text-[11px] text-muted truncate">{v.unit}</span></div>
              <Sparkline data={v.series} flag={v.flag} />
              {v.delta && <div className="text-[11px] text-muted">{v.delta}</div>}
            </div>
          ))}
        </div>
      </section>
      <section>
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">Active medications</div>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {ctx.meds.map((m) => (
            <li key={m.drug} className="flex items-center gap-2.5 px-3 py-2">
              <Pill className="size-3.5 text-brand shrink-0" />
              <span className="flex-1 min-w-0"><span className="text-[13px] font-medium">{m.drug}</span> <span className="text-[12.5px] text-muted">{m.strength}</span><span className="block text-[11.5px] text-muted">{m.freq}</span></span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">Recent encounters</div>
        <ul className="space-y-1.5">
          {ctx.history.map((h) => (
            <li key={h.date + h.title} className="flex items-center gap-2 text-[13px]"><span className="size-1.5 rounded-full bg-stone-300" /><span className="flex-1 truncate">{h.title}</span><span className="text-[11.5px] text-muted">{h.type} · {new Date(h.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span></li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function CdsTab({ cards, state, setState, total }: { cards: typeof M.DECISION_SUPPORT; state: Record<string, 'accepted' | 'dismissed'>; setState: (f: (s: Record<string, 'accepted' | 'dismissed'>) => Record<string, 'accepted' | 'dismissed'>) => void; total: number }) {
  const toast = useToast()
  const icon = (k: string) => k === 'Interaction check' ? <Pill className="size-4" /> : k === 'Guideline' ? <BookOpen className="size-4" /> : k === 'Allergy check' ? <ShieldCheck className="size-4" /> : <Lightbulb className="size-4" />
  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] text-muted">{cards.length} of {total} insights · updates as the conversation develops</span>
      </div>
      {!cards.length && (
        <div className="text-center py-10">
          <span className="mx-auto size-11 rounded-2xl bg-ai-50 text-ai grid place-items-center"><Lightbulb className="size-5" /></span>
          <p className="mt-3 text-[13.5px] font-medium">Listening for clinical context</p>
          <p className="text-[12.5px] text-muted mt-1">Suggestions appear once symptoms and medications are discussed.</p>
        </div>
      )}
      {cards.map((c) => {
        const s = state[c.id]
        if (s === 'dismissed') return (
          <div key={c.id} className="flex items-center gap-2 px-3 h-10 rounded-xl bg-stone-50 text-[12.5px] text-muted">
            <X className="size-3.5" /><span className="flex-1 truncate line-through">{c.title}</span>
            <button className="text-brand font-medium inline-flex items-center gap-1 cursor-pointer" onClick={() => setState((x) => { const n = { ...x }; delete n[c.id]; return n })}><Undo2 className="size-3.5" /> Undo</button>
          </div>
        )
        return (
          <div key={c.id} className={cn('rounded-2xl p-4 animate-fade-up', s === 'accepted' ? 'border border-emerald-200 bg-emerald-50/40' : 'ai-border')}>
            <div className="flex items-center gap-2">
              <span className="size-7 rounded-lg bg-ai-50 text-ai grid place-items-center">{icon(c.kind)}</span>
              <span className="text-[11.5px] font-semibold uppercase tracking-wider text-muted flex-1">{c.kind}</span>
              <AIBadge>CDS</AIBadge>
            </div>
            <div className="mt-2.5 text-[14px] font-semibold leading-snug">{c.title}</div>
            <p className="mt-1 text-[13px] text-ink/75 leading-relaxed">{c.body}</p>
            <button onClick={() => toast.info(`Opening ${c.source.split(' · ')[0]} in the knowledge assistant`)} className="mt-2 text-[12px] text-brand font-medium inline-flex items-center gap-1 cursor-pointer hover:underline"><BookOpen className="size-3.5" /> {c.source}</button>
            <div className="mt-3 flex items-center gap-2">
              <Confidence value={c.confidence} />
              <div className="flex-1" />
              {s === 'accepted' ? (
                <span className="text-[12.5px] text-emerald-700 font-medium inline-flex items-center gap-1"><CheckCircle2 className="size-4" /> Added to plan</span>
              ) : <>
                <Button size="sm" variant="ghost" onClick={() => setState((x) => ({ ...x, [c.id]: 'dismissed' }))}>Dismiss</Button>
                <Button size="sm" variant="secondary" icon={<Check className="size-3.5" />} onClick={() => { setState((x) => ({ ...x, [c.id]: 'accepted' })); toast.ai('Suggestion accepted · will be offered in the note plan') }}>Accept</Button>
              </>}
            </div>
          </div>
        )
      })}
      {cards.length > 0 && <HumanReviewNote className="pt-1" />}
    </div>
  )
}

// ===========================================================================
// Documentation: generate → review → sign
// ===========================================================================
function DocTopBar({ stage, patient, appt, elapsed, onBack }: { stage: Stage; patient: Patient; appt?: Appointment; elapsed: number; onBack: () => void }) {
  const steps: { id: Stage; label: string }[] = [{ id: 'generating', label: 'Draft' }, { id: 'review', label: 'Review & code' }, { id: 'signed', label: 'Signed' }]
  const idx = steps.findIndex((s) => s.id === stage)
  return (
    <div className="shrink-0 bg-panel text-white">
      <div className="h-16 px-3 sm:px-6 flex items-center gap-3">
        <button onClick={onBack} className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-[13px] text-white/70 hover:text-white hover:bg-white/[0.06] cursor-pointer"><ArrowLeft className="size-4" /><span className="hidden sm:inline">Video consults</span></button>
        <div className="h-6 w-px bg-white/10" />
        <Avatar name={patient.name} size={32} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-[14px] truncate">{patient.name} <span className="font-normal text-white/60">· {patient.mrn}</span></div>
          <div className="text-[11.5px] text-white/60 truncate">{appt?.reason ?? 'Video consultation'} · call {mmss(elapsed)}</div>
        </div>
        <ol className="hidden md:flex items-center gap-1">
          {steps.map((s, i) => (
            <li key={s.id} className="flex items-center gap-1">
              <span className={cn('inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[12px] font-medium', i < idx ? 'text-emerald-300' : i === idx ? 'bg-white/10 text-white' : 'text-white/60')}>
                {i < idx ? <CheckCircle2 className="size-3.5" /> : <span className="size-4 rounded-full ring-1 ring-current grid place-items-center text-[10px]">{i + 1}</span>}{s.label}
              </span>
              {i < steps.length - 1 && <ChevronRight className="size-3.5 text-white/25" />}
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

const GEN_STEPS = [
  { label: 'Transcribing', detail: (l: number) => `${l || TRANSCRIPT.length} utterances · 2 speakers · diarised` },
  { label: 'Extracting findings', detail: () => '9 findings · 3 medications · 1 exam sign' },
  { label: 'Drafting SOAP', detail: () => 'Cardiology follow-up template' },
  { label: 'Suggesting codes', detail: () => '4 ICD-10 · 3 CPT · evidence-linked' },
]

function Generating({ id, lines, captures, onDone }: { id: string; lines: number; captures: number; onDone: (r: GenResult) => void }) {
  const [step, setStep] = useState(0)
  const started = useRef(false)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    if (started.current) return
    started.current = true
    const timers = GEN_STEPS.map((_, i) => setTimeout(() => setStep(i + 1), 750 * (i + 1)))
    Promise.all([api.generateSoap(id), new Promise((r) => setTimeout(r, 750 * GEN_STEPS.length + 400))]).then(([r]) => done.current(r))
    return () => { /* keep running across StrictMode re-mounts */ void timers }
  }, [id])
  return (
    <div className="min-h-full grid place-items-center p-6">
      <div className="w-full max-w-lg animate-fade-up">
        <div className="relative mx-auto size-16 rounded-2xl ai-gradient grid place-items-center shadow-lg shadow-ai/30">
          <Sparkles className="size-7 text-white" />
          <span className="absolute inset-0 rounded-2xl animate-ping ai-gradient opacity-20" />
        </div>
        <h2 className="mt-6 text-center font-display text-[28px] leading-tight">Drafting your note</h2>
        <p className="mt-2 text-center text-[14px] text-muted">AI Scribe is turning the conversation{captures ? ` and ${captures} capture${captures > 1 ? 's' : ''}` : ''} into a structured, coded note. Nothing is shared until you sign.</p>
        <Card className="mt-8 p-2">
          {GEN_STEPS.map((s, i) => {
            const state = i < step ? 'done' : i === step ? 'active' : 'todo'
            return (
              <div key={s.label} className={cn('flex items-center gap-3.5 px-4 py-3.5 rounded-xl transition', state === 'active' && 'bg-ai-50/60')}>
                <span className={cn('size-8 rounded-full grid place-items-center shrink-0 transition', state === 'done' ? 'bg-emerald-500 text-white' : state === 'active' ? 'bg-surface ring-2 ring-ai text-ai' : 'bg-stone-100 text-stone-400')}>
                  {state === 'done' ? <Check className="size-4" /> : state === 'active' ? <Loader2 className="size-4 animate-spin" /> : <span className="text-[12px] font-semibold">{i + 1}</span>}
                </span>
                <div className="flex-1 min-w-0">
                  <div className={cn('text-[14px] font-medium', state === 'todo' && 'text-muted')}>{s.label}{state === 'active' && '…'}</div>
                  {state !== 'todo' && <div className="text-[12.5px] text-muted animate-fade-up">{s.detail(lines)}</div>}
                </div>
                {state === 'active' && <div className="w-20 h-1.5 rounded-full bg-ai-100 overflow-hidden"><div className="h-full w-1/2 ai-gradient rounded-full animate-pulse" /></div>}
              </div>
            )
          })}
        </Card>
        <p className="mt-4 text-center text-[12px] text-muted flex items-center justify-center gap-1.5"><Lock className="size-3.5" /> Processed in-region (ap-south-1) · PHI never used for model training</p>
      </div>
    </div>
  )
}

// ---- text helpers ----------------------------------------------------------
function highlight(text: string, frags: string[]): ReactNode {
  const ranges: [number, number][] = []
  const lower = text.toLowerCase()
  frags.forEach((f) => {
    if (!f) return
    let i = lower.indexOf(f.toLowerCase())
    while (i >= 0) { ranges.push([i, i + f.length]); i = lower.indexOf(f.toLowerCase(), i + f.length) }
  })
  if (!ranges.length) return text
  ranges.sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  ranges.forEach((r) => { const l = merged[merged.length - 1]; if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]); else merged.push([...r]) })
  const out: ReactNode[] = []
  let pos = 0
  merged.forEach(([a, b], k) => {
    if (a > pos) out.push(text.slice(pos, a))
    out.push(<mark key={k} className="bg-ai-100 text-ink rounded px-0.5 ring-1 ring-ai/25">{text.slice(a, b)}</mark>)
    pos = b
  })
  if (pos < text.length) out.push(text.slice(pos))
  return out
}

function diffWords(a: string, b: string) {
  const A = a.split(/(\s+)/), B = b.split(/(\s+)/)
  const n = A.length, m = B.length
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const out: { t: 'same' | 'add' | 'del'; s: string }[] = []
  let i = 0, j = 0
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push({ t: 'same', s: A[i] }); i++; j++ }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ t: 'del', s: A[i] }); i++ }
    else { out.push({ t: 'add', s: B[j] }); j++ }
  }
  while (i < n) out.push({ t: 'del', s: A[i++] })
  while (j < m) out.push({ t: 'add', s: B[j++] })
  return out
}
function DiffView({ a, b }: { a: string; b: string }) {
  return <>{diffWords(a, b).map((d, k) => d.t === 'same' ? <span key={k}>{d.s}</span> : d.t === 'add' ? <span key={k} className="bg-amber-100 text-amber-900 rounded-sm">{d.s}</span> : /^\s+$/.test(d.s) ? null : <span key={k} className="line-through text-rose-500/80 decoration-rose-400">{d.s}</span>)}</>
}

// ---- review ----------------------------------------------------------------
function Review({ id, gen, notes, captures, patientName, acceptedCds, onSigned }: { id: string; gen: GenResult; notes: string; captures: { id: string; label: string }[]; patientName: string; acceptedCds: string[]; onSigned: (s: SignedInfo) => void }) {
  const toast = useToast()
  const original = gen.soap as Record<Sec, string>
  const [soap, setSoap] = useState<Record<Sec, string>>({ ...original })
  const [editing, setEditing] = useState<Sec | null>(null)
  const [showChanges, setShowChanges] = useState(true)
  const [template, setTemplate] = useState('cardio')
  const [restructuring, setRestructuring] = useState(false)
  const [focus, setFocus] = useState<string | null>(null)
  const [icd, setIcd] = useState<CodeItem[]>(() => gen.icd.map((c) => ({ ...c, status: 'pending', source: 'ai' })))
  const [cpt, setCpt] = useState<CodeItem[]>(() => gen.cpt.map((c) => ({ ...c, status: 'pending', source: 'ai' })))
  const [favs, setFavs] = useState<Set<string>>(() => new Set(M.FAVOURITE_ICD.map((f) => f.code)))
  const [linked, setLinked] = useState(false)
  const [signOpen, setSignOpen] = useState(false)
  const [cdsInserted, setCdsInserted] = useState(false)
  const [notesInserted, setNotesInserted] = useState(false)

  const tpl = M.NOTE_TEMPLATES.find((t) => t.id === template)!
  const edits = (Object.keys(soap) as Sec[]).filter((k) => soap[k] !== original[k]).length
  const all = [...icd, ...cpt]
  const pending = all.filter((c) => c.status === 'pending').length
  const accepted = all.filter((c) => c.status === 'accepted' || c.status === 'modified').length
  const rejected = all.filter((c) => c.status === 'rejected').length
  const focusFrags = (sec: Sec) => (focus ? (M.CODE_EVIDENCE[focus] ?? []).filter((e) => e.section === sec).map((e) => e.text) : [])

  const setStatus = (kind: 'icd' | 'cpt', code: string, status: CodeStatus) => (kind === 'icd' ? setIcd : setCpt)((l) => l.map((c) => (c.code === code ? { ...c, status } : c)))
  const replace = (kind: 'icd' | 'cpt', code: string, n: { code: string; label: string }) => {
    (kind === 'icd' ? setIcd : setCpt)((l) => l.map((c) => (c.code === code ? { ...c, code: n.code, label: n.label, status: 'modified', was: c.was ?? c.code } : c)))
    toast.success(`Modified ${code} → ${n.code}`)
  }
  const add = (kind: 'icd' | 'cpt', n: { code: string; label: string }, source: CodeItem['source'] = 'manual') => {
    const list = kind === 'icd' ? icd : cpt
    if (list.some((c) => c.code === n.code)) { toast.info(`${n.code} is already on this note`); return }
    ;(kind === 'icd' ? setIcd : setCpt)((l) => [...l, { ...n, status: 'accepted', source }])
    toast.success(`Added ${n.code} · ${n.label}`)
  }
  const acceptAll = () => { setIcd((l) => l.map((c) => (c.status === 'pending' ? { ...c, status: 'accepted' } : c))); setCpt((l) => l.map((c) => (c.status === 'pending' ? { ...c, status: 'accepted' } : c))) }

  return (
    <div className="max-w-[1320px] mx-auto px-4 md:px-8 py-6 md:py-8 pb-28">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6 animate-fade-up">
        <div>
          <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-brand mb-2">Encounter note <AIBadge>Drafted by Scribe v3.2</AIBadge></div>
          <h1 className="font-display text-[30px] leading-[1.1] font-semibold">Review, code & sign</h1>
          <p className="text-[14.5px] text-muted mt-2 max-w-2xl">Click any section to edit. Your changes are highlighted; select a code to see the source text it was derived from.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-60">
            <Select value={template} onChange={async (e) => { const v = e.target.value; setRestructuring(true); await M.restructureNote(v); setTemplate(v); setRestructuring(false); toast.ai(`Note restructured to "${M.NOTE_TEMPLATES.find((t) => t.id === v)?.name}"`) }}>
              {M.NOTE_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.specialty}</option>)}
            </Select>
          </div>
          <label className="inline-flex items-center gap-2 h-10 px-3 rounded-xl border border-line bg-surface text-[13px] cursor-pointer select-none">
            <input type="checkbox" checked={showChanges} onChange={(e) => setShowChanges(e.target.checked)} className="accent-[var(--brand)]" /> <Eye className="size-4 text-muted" /> Show my changes
          </label>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          {(acceptedCds.length > 0 || notes.trim() || captures.length > 0) && (
            <Card className="p-4 animate-fade-up">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2.5">From the call</div>
              <div className="flex flex-wrap gap-2">
                {acceptedCds.length > 0 && <Button size="sm" variant={cdsInserted ? 'ghost' : 'secondary'} disabled={cdsInserted} icon={cdsInserted ? <Check className="size-3.5" /> : <Lightbulb className="size-3.5" />}
                  onClick={() => { setSoap((s) => ({ ...s, P: s.P + '\n' + acceptedCds.map((t, i) => `${6 + i}. ${t}.`).join('\n') })); setCdsInserted(true) }}>{cdsInserted ? 'Decision support added to plan' : `Add ${acceptedCds.length} accepted suggestion${acceptedCds.length > 1 ? 's' : ''} to plan`}</Button>}
                {notes.trim() && <Button size="sm" variant={notesInserted ? 'ghost' : 'secondary'} disabled={notesInserted} icon={notesInserted ? <Check className="size-3.5" /> : <ClipboardList className="size-3.5" />}
                  onClick={() => { setSoap((s) => ({ ...s, O: s.O + ' ' + notes.trim().replace(/\n+/g, ' ') })); setNotesInserted(true) }}>{notesInserted ? 'Call notes merged' : 'Merge my call notes into Objective'}</Button>}
                {captures.length > 0 && <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-stone-100 text-[12.5px]"><ScanLine className="size-3.5" /> {captures.length} capture{captures.length > 1 ? 's' : ''} attached to encounter</span>}
              </div>
            </Card>
          )}

          {(['S', 'O', 'A', 'P'] as Sec[]).map((k) => {
            const changed = soap[k] !== original[k]
            const isEdit = editing === k
            return (
              <Card key={k} className={cn('overflow-hidden animate-fade-up transition', changed && 'ring-1 ring-amber-200', focusFrags(k).length > 0 && 'ring-2 ring-ai/40')}>
                <div className="flex items-center gap-3 px-5 pt-4 pb-2">
                  <span className={cn('size-8 rounded-lg grid place-items-center font-display font-semibold text-[15px]', changed ? 'bg-amber-100 text-amber-800' : 'bg-brand-50 text-brand-700')}>{k}</span>
                  <span className="font-semibold text-[15px] flex-1">{tpl.labels[k]}</span>
                  {changed ? <Badge tone="warning"><Pencil className="size-3" /> Edited by you</Badge> : <AIBadge />}
                  <Button size="sm" variant={isEdit ? 'primary' : 'ghost'} icon={isEdit ? <Check className="size-3.5" /> : <Pencil className="size-3.5" />} onClick={() => setEditing(isEdit ? null : k)}>{isEdit ? 'Done' : 'Edit'}</Button>
                </div>
                <div className="px-5 pb-5">
                  {restructuring ? (
                    <div className="space-y-2 pt-1"><Skeleton className="h-3.5 w-full" /><Skeleton className="h-3.5 w-11/12" /><Skeleton className="h-3.5 w-3/4" /></div>
                  ) : isEdit ? (
                    <textarea autoFocus value={soap[k]} onChange={(e) => setSoap((s) => ({ ...s, [k]: e.target.value }))}
                      className="w-full min-h-[140px] rounded-xl border border-brand bg-surface p-3 text-[14px] leading-relaxed outline-none ring-4 ring-brand/10 resize-y" />
                  ) : (
                    <div onClick={() => setEditing(k)} className="text-[14px] leading-relaxed whitespace-pre-wrap cursor-text rounded-xl -mx-2 px-2 py-1 hover:bg-stone-50 transition">
                      {changed && showChanges ? <DiffView a={original[k]} b={soap[k]} /> : highlight(soap[k], focusFrags(k))}
                    </div>
                  )}
                  {changed && !isEdit && (
                    <button onClick={() => setSoap((s) => ({ ...s, [k]: original[k] }))} className="mt-2 text-[12px] text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"><Undo2 className="size-3.5" /> Revert to AI draft</button>
                  )}
                  {k === 'A' && linked && (
                    <div className="mt-3 pt-3 border-t border-dashed border-line flex flex-wrap gap-1.5 animate-fade-up">
                      <span className="text-[11.5px] text-muted mr-1 self-center inline-flex items-center gap-1"><Link2 className="size-3.5" /> Linked codes</span>
                      {icd.filter((c) => c.status === 'accepted' || c.status === 'modified').map((c) => <span key={c.code} className="text-[12px] font-mono px-2 py-0.5 rounded-md bg-brand-50 text-brand-700 ring-1 ring-brand-200">{c.code}</span>)}
                    </div>
                  )}
                </div>
              </Card>
            )
          })}
        </div>

        <div className="lg:col-span-5 space-y-4">
          <CodeCard kind="icd" title="ICD-10 diagnoses" items={icd} focus={focus} setFocus={setFocus} favs={favs} setFavs={setFavs}
            onStatus={(c, s) => setStatus('icd', c, s)} onReplace={(c, n) => replace('icd', c, n)} onAdd={(n, src) => add('icd', n, src)} />
          <CodeCard kind="cpt" title="CPT procedures" items={cpt} focus={focus} setFocus={setFocus} favs={favs} setFavs={setFavs}
            onStatus={(c, s) => setStatus('cpt', c, s)} onReplace={(c, n) => replace('cpt', c, n)} onAdd={(n, src) => add('cpt', n, src)} />
          <Card className="p-4 flex items-center gap-3">
            <span className="size-9 rounded-xl bg-brand-50 text-brand grid place-items-center"><Link2 className="size-4" /></span>
            <div className="flex-1 min-w-0"><div className="text-[13.5px] font-semibold">Link codes to note</div><div className="text-[12px] text-muted">Attach accepted diagnoses to the Assessment for claims & problem list</div></div>
            <Button size="sm" variant={linked ? 'ghost' : 'secondary'} icon={linked ? <Check className="size-3.5" /> : undefined} onClick={() => { setLinked(!linked); if (!linked) toast.success('Codes linked to Assessment') }}>{linked ? 'Linked' : 'Link'}</Button>
          </Card>
        </div>
      </div>

      {/* sticky sign bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/90 backdrop-blur-md">
        <div className="max-w-[1320px] mx-auto px-4 md:px-8 h-auto py-3 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
            <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="size-4 text-emerald-600" /> {accepted} accepted</span>
            <span className="inline-flex items-center gap-1.5 text-muted"><X className="size-4" /> {rejected} rejected</span>
            <span className={cn('inline-flex items-center gap-1.5', pending ? 'text-amber-700 font-medium' : 'text-muted')}><Hand className="size-4" /> {pending} to review</span>
            <span className="inline-flex items-center gap-1.5 text-muted"><Pencil className="size-4" /> {edits} section{edits === 1 ? '' : 's'} edited</span>
          </div>
          <div className="sm:ml-auto flex items-center gap-2">
            {pending > 0 && <Button variant="ghost" onClick={acceptAll}>Accept remaining</Button>}
            <Button disabled={pending > 0} icon={<FileSignature className="size-4" />} onClick={() => setSignOpen(true)}>Sign & send</Button>
          </div>
        </div>
      </div>

      <SignModal open={signOpen} onClose={() => setSignOpen(false)} patientName={patientName} edits={edits} count={accepted}
        onSign={async (send) => {
          const accIcd = icd.filter((c) => c.status === 'accepted' || c.status === 'modified')
          const accCpt = cpt.filter((c) => c.status === 'accepted' || c.status === 'modified')
          const r = await api.signNote(id, { icd: accIcd.map((c) => c.code), cpt: accCpt.map((c) => c.code) }, soap)
          onSigned({ signedAt: r.signedAt, icd: accIcd, cpt: accCpt, edits, send, template: tpl.name })
        }} />
    </div>
  )
}

function CodeCard({ kind, title, items, focus, setFocus, favs, setFavs, onStatus, onReplace, onAdd }: {
  kind: 'icd' | 'cpt'; title: string; items: CodeItem[]; focus: string | null; setFocus: (c: string | null) => void; favs: Set<string>; setFavs: (f: Set<string>) => void
  onStatus: (code: string, s: CodeStatus) => void; onReplace: (code: string, n: { code: string; label: string }) => void; onAdd: (n: { code: string; label: string }, src?: CodeItem['source']) => void
}) {
  const [q, setQ] = useState('')
  const [res, setRes] = useState<{ code: string; label: string }[]>([])
  const [searching, setSearching] = useState(false)
  const [modifying, setModifying] = useState<string | null>(null)
  const search = (fn: (q: string) => Promise<{ code: string; label: string }[]>) => fn
  const fn = search(kind === 'icd' ? api.icdSearch : M.cptSearch)
  useEffect(() => {
    if (!q.trim()) { setRes([]); return }
    let live = true
    setSearching(true)
    const t = setTimeout(() => fn(q).then((r) => { if (live) { setRes(r); setSearching(false) } }), 180)
    return () => { live = false; clearTimeout(t) }
  }, [q]) // eslint-disable-line react-hooks/exhaustive-deps
  const toggleFav = (c: { code: string }) => { const n = new Set(favs); n.has(c.code) ? n.delete(c.code) : n.add(c.code); setFavs(n) }
  const favList = kind === 'icd' ? M.FAVOURITE_ICD.filter((f) => favs.has(f.code)).concat(items.filter((i) => favs.has(i.code) && !M.FAVOURITE_ICD.some((f) => f.code === i.code))) : []

  return (
    <Card className="animate-fade-up">
      <div className="flex items-center gap-2 px-5 pt-5 pb-3">
        <span className="size-8 rounded-lg bg-ai-50 text-ai grid place-items-center">{kind === 'icd' ? <Stethoscope className="size-4" /> : <ScrollText className="size-4" />}</span>
        <span className="font-semibold text-[15px] flex-1">{title}</span>
        <AIBadge>Coder v2.1</AIBadge>
      </div>
      <div className="px-3 pb-3 space-y-2">
        {items.map((c) => {
          const ev = M.CODE_EVIDENCE[c.was ?? c.code] ?? []
          const isFocus = focus === c.code
          return (
            <div key={c.code} onClick={() => setFocus(isFocus ? null : c.was ?? c.code)}
              className={cn('rounded-xl border p-3 transition cursor-pointer', c.status === 'rejected' ? 'border-line bg-stone-50 opacity-70' : isFocus || focus === c.was ? 'border-ai/40 bg-ai-50/40' : 'border-line hover:border-stone-300', (c.status === 'accepted' || c.status === 'modified') && 'border-emerald-200')}>
              <div className="flex items-start gap-2.5">
                <span className={cn('font-mono text-[12.5px] font-semibold px-1.5 py-0.5 rounded-md shrink-0', c.status === 'rejected' ? 'bg-stone-200 text-stone-600 line-through' : 'bg-panel text-white')}>{c.code}</span>
                <div className="flex-1 min-w-0">
                  <div className={cn('text-[13.5px] font-medium leading-snug', c.status === 'rejected' && 'line-through text-muted')}>{c.label}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    {c.confidence !== undefined && c.status !== 'modified' && <Confidence value={c.confidence} />}
                    {c.source !== 'ai' && <Badge tone="neutral">{c.source === 'favourite' ? 'Favourite' : 'Added by you'}</Badge>}
                    {c.status === 'modified' && <Badge tone="warning">Modified from {c.was}</Badge>}
                    {c.status === 'accepted' && <Badge tone="success">Accepted</Badge>}
                    {c.status === 'rejected' && <Badge tone="danger">Rejected</Badge>}
                  </div>
                </div>
                {kind === 'icd' && (
                  <button onClick={(e) => { e.stopPropagation(); toggleFav(c) }} className="p-1 -m-1 cursor-pointer" aria-label="Toggle favourite">
                    <Star className={cn('size-4', favs.has(c.code) ? 'fill-amber-400 text-amber-400' : 'text-stone-300 hover:text-stone-400')} />
                  </button>
                )}
              </div>
              {c.evidence && c.status !== 'rejected' && (
                <div className="mt-2 text-[12.5px] text-ink/70 bg-surface rounded-lg border border-line px-2.5 py-1.5 leading-relaxed">
                  <span className="text-muted mr-1">Evidence:</span>
                  {c.evidence.split(' … ').map((f, i, a) => <span key={i}><mark className="bg-ai-100 text-ink rounded px-0.5">{f}</mark>{i < a.length - 1 && ' … '}</span>)}
                  <span className="block text-[11px] text-muted mt-0.5">{ev.length ? `${ev.length} source span${ev.length > 1 ? 's' : ''} in note — click to highlight` : 'From chart history & problem list'}</span>
                </div>
              )}
              {modifying === c.code && (
                <div className="mt-2" onClick={(e) => e.stopPropagation()}><InlineSearch fn={fn} placeholder={`Replace ${c.code}…`} onPick={(n) => { onReplace(c.code, n); setModifying(null) }} onCancel={() => setModifying(null)} /></div>
              )}
              <div className="mt-2.5 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                {c.status === 'pending' || c.status === 'rejected' ? (
                  <>
                    <Button size="sm" variant="secondary" icon={<Check className="size-3.5 text-emerald-600" />} onClick={() => onStatus(c.code, 'accepted')}>Accept</Button>
                    <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setModifying(c.code)}>Modify</Button>
                    {c.status === 'pending' && <Button size="sm" variant="ghost" icon={<X className="size-3.5" />} onClick={() => onStatus(c.code, 'rejected')}>Reject</Button>}
                  </>
                ) : (
                  <button onClick={() => onStatus(c.code, 'pending')} className="text-[12px] text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"><Undo2 className="size-3.5" /> Undo</button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <div className="px-5 pb-5 pt-1 border-t border-line">
        <div className="pt-4">
          <Input icon={searching ? <Loader2 className="animate-spin" /> : <Search />} placeholder={kind === 'icd' ? 'Search ICD-10 (e.g. hypertension, I10)' : 'Search CPT (e.g. 99215, ECG)'} value={q} onChange={(e) => setQ(e.target.value)} />
          {res.length > 0 && (
            <div className="mt-2 rounded-xl border border-line divide-y divide-line max-h-48 overflow-y-auto scroll-thin animate-fade-up">
              {res.map((r) => (
                <button key={r.code} onClick={() => { onAdd(r); setQ('') }} className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-stone-50 cursor-pointer">
                  <span className="font-mono text-[12px] font-semibold">{r.code}</span><span className="text-[13px] flex-1 truncate">{r.label}</span><Plus className="size-3.5 text-muted" />
                </button>
              ))}
            </div>
          )}
          {q && !searching && !res.length && <p className="mt-2 text-[12.5px] text-muted">No codes match "{q}".</p>}
        </div>
        {favList.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11.5px] text-muted inline-flex items-center gap-1 mr-1"><Star className="size-3 fill-amber-400 text-amber-400" /> Favourites</span>
            {favList.map((f) => <button key={f.code} onClick={() => onAdd({ code: f.code, label: f.label }, 'favourite')} className="text-[12px] h-7 px-2 rounded-lg border border-line hover:bg-stone-50 cursor-pointer"><span className="font-mono font-semibold">{f.code}</span> <span className="text-muted">{f.label.split(',')[0].slice(0, 22)}</span></button>)}
          </div>
        )}
      </div>
    </Card>
  )
}

function InlineSearch({ fn, placeholder, onPick, onCancel }: { fn: (q: string) => Promise<{ code: string; label: string }[]>; placeholder: string; onPick: (n: { code: string; label: string }) => void; onCancel: () => void }) {
  const [q, setQ] = useState('')
  const [res, setRes] = useState<{ code: string; label: string }[]>([])
  useEffect(() => {
    if (!q.trim()) { setRes([]); return }
    let live = true
    fn(q).then((r) => live && setRes(r))
    return () => { live = false }
  }, [q]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="rounded-xl border border-brand-200 bg-surface p-2">
      <div className="flex gap-2"><Input autoFocus placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} className="h-9" /><Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button></div>
      {res.map((r) => (
        <button key={r.code} onClick={() => onPick(r)} className="w-full flex items-center gap-2 px-2 py-1.5 text-left rounded-lg hover:bg-stone-50 cursor-pointer">
          <span className="font-mono text-[12px] font-semibold">{r.code}</span><span className="text-[12.5px] truncate">{r.label}</span>
        </button>
      ))}
    </div>
  )
}

function SignModal({ open, onClose, patientName, edits, count, onSign }: { open: boolean; onClose: () => void; patientName: string; edits: number; count: number; onSign: (send: Record<string, boolean>) => Promise<void> }) {
  const [send, setSend] = useState<Record<string, boolean>>({ summary: true, plan: true, rx: true, lab: true })
  const [attest, setAttest] = useState(false)
  const [busy, setBusy] = useState(false)
  const first = patientName.split(' ')[0]
  useEffect(() => { if (open) setAttest(false) }, [open])
  const items: { k: string; label: string; sub: string; icon: ReactNode }[] = [
    { k: 'summary', label: 'Visit summary (plain language)', sub: 'Patient app + WhatsApp', icon: <FileText className="size-4" /> },
    { k: 'plan', label: 'Care plan & safety-net advice', sub: 'Low-sodium guide attached', icon: <ClipboardList className="size-4" /> },
    { k: 'rx', label: 'e-Prescription · Furosemide 40 mg BD × 5 days', sub: 'Digitally signed, QR-verifiable', icon: <Pill className="size-4" /> },
    { k: 'lab', label: 'Lab request · RFT, electrolytes, NT-proBNP', sub: 'Home collection tomorrow 07:30', icon: <FlaskConical className="size-4" /> },
  ]
  return (
    <Modal open={open} onClose={onClose} title="Sign & send" subtitle={`Signing finalises the note and releases the selected items to ${first}.`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!attest} loading={busy} icon={<FileSignature className="size-4" />} onClick={async () => { setBusy(true); try { await onSign(send) } finally { setBusy(false) } }}>Sign note</Button></>}>
      <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2">Share with {first}</div>
      <div className="space-y-2">
        {items.map((i) => (
          <label key={i.k} className={cn('flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition', send[i.k] ? 'border-brand-200 bg-brand-50/40' : 'border-line')}>
            <span className="size-8 rounded-lg bg-surface border border-line grid place-items-center text-brand">{i.icon}</span>
            <span className="flex-1 min-w-0"><span className="block text-[13.5px] font-medium">{i.label}</span><span className="block text-[12px] text-muted">{i.sub}</span></span>
            <input type="checkbox" checked={send[i.k]} onChange={(e) => setSend({ ...send, [i.k]: e.target.checked })} className="size-4 accent-[var(--brand)]" />
          </label>
        ))}
      </div>
      <div className="mt-4 p-3.5 rounded-xl bg-stone-50 border border-line text-[13px] flex flex-wrap gap-x-4 gap-y-1 text-muted">
        <span><span className="font-semibold text-ink">{count}</span> codes</span>
        <span><span className="font-semibold text-ink">{edits}</span> clinician edits</span>
        <span>Signed as <span className="font-semibold text-ink">Dr. Ananya Sharma</span> · NMC 10482</span>
      </div>
      <div className="mt-4"><Checkbox checked={attest} onChange={setAttest} label={<span className="text-[13px]">I have reviewed the AI-generated note and codes and take clinical responsibility for their content.</span>} /></div>
    </Modal>
  )
}

function Signed({ signed, patient, onDone, onChart }: { signed: SignedInfo; patient: Patient; onDone: () => void; onChart: () => void }) {
  const toast = useToast()
  const first = patient.name.split(' ')[0]
  const [rx, setRx] = useState<string | null>(null)
  const [lab, setLab] = useState<string | null>(null)
  const [busy, setBusy] = useState<'rx' | 'lab' | null>(null)
  const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(7, 30, 0, 0); return d.toISOString() }
  const sent = [
    signed.send.summary && 'Visit summary',
    signed.send.plan && 'Care plan & safety-net advice',
    signed.send.rx && 'e-Prescription',
    signed.send.lab && 'Lab request',
  ].filter(Boolean) as string[]
  return (
    <div className="max-w-5xl mx-auto px-4 md:px-8 py-8 md:py-12">
      <div className="text-center animate-fade-up">
        <span className="mx-auto size-16 rounded-full bg-emerald-500 text-white grid place-items-center shadow-lg shadow-emerald-500/30"><Check className="size-8" strokeWidth={2.5} /></span>
        <h1 className="mt-5 font-display text-[32px] leading-tight">Note signed & sent</h1>
        <p className="mt-2 text-muted text-[14.5px]">Signed {fmtTime(signed.signedAt)} · {signed.template} · {signed.icd.length} ICD-10 · {signed.cpt.length} CPT · {signed.edits} clinician edit{signed.edits === 1 ? '' : 's'}</p>
      </div>

      <div className="mt-10 grid md:grid-cols-2 gap-5">
        <Card className="p-5 animate-fade-up">
          <div className="flex items-center gap-2"><Send className="size-4 text-brand" /><span className="font-semibold">Sent to {first}</span><Badge tone="success" className="ml-auto">Delivered</Badge></div>
          <p className="text-[12.5px] text-muted mt-1">Released only after your approval · patient app, WhatsApp & email</p>
          <ul className="mt-4 space-y-2">
            {sent.map((s) => <li key={s} className="flex items-center gap-2.5 text-[13.5px]"><CheckCircle2 className="size-4 text-emerald-500" /> {s}</li>)}
            {!sent.length && <li className="text-[13px] text-muted">Nothing shared — note kept internal.</li>}
          </ul>
          <div className="mt-4 p-3 rounded-xl bg-stone-50 border border-line text-[13px] leading-relaxed text-ink/80">
            "Namaste {first} ji, your heart is holding extra fluid. Take furosemide 40 mg twice a day for 5 days, keep salt under 2 g a day, and weigh yourself every morning. A nurse will collect blood at home tomorrow at 7:30. Call us if you feel breathless at rest."
          </div>
        </Card>

        <Card className="p-5 animate-fade-up">
          <div className="flex items-center gap-2"><Pill className="size-4 text-brand" /><span className="font-semibold">e-Prescription generated</span><span className="ml-auto font-mono text-[12px] text-muted">RX-{signed.signedAt.slice(11, 19).replace(/:/g, '')}</span></div>
          <div className="mt-4 rounded-xl border border-line p-4">
            <div className="flex items-baseline justify-between gap-2"><span className="font-semibold text-[15px]">Furosemide 40 mg tablet</span><Badge tone="brand">New dose</Badge></div>
            <div className="text-[13px] text-muted mt-1">1 tablet twice daily (8 am, 2 pm) · 5 days · Qty 10</div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted"><span className="inline-flex items-center gap-1"><ShieldCheck className="size-3.5 text-emerald-600" /> Interaction check passed</span><span>Allergy: penicillin — no conflict</span></div>
          </div>
          <div className="mt-4 grid gap-2 xl:grid-cols-2">
            <Button variant={rx ? 'ghost' : 'secondary'} className="flex-1" loading={busy === 'rx'} disabled={!!rx} icon={rx ? <Check className="size-4 text-emerald-600" /> : <Send className="size-4" />}
              onClick={async () => { setBusy('rx'); const o = await api.placeOrder({ kind: 'pharmacy', patientId: patient.id, partner: 'MedPlus Pharmacy', items: ['Furosemide 40 mg ×10'], eta: tomorrow(), total: 120 }); setBusy(null); setRx(o.id); toast.success(`Sent to MedPlus Pharmacy · ${o.id}`) }}>
              {rx ? `Sent · ${rx}` : 'To pharmacy'} {!rx && <PhaseBadge />}
            </Button>
            <Button variant={lab ? 'ghost' : 'secondary'} className="flex-1" loading={busy === 'lab'} disabled={!!lab} icon={lab ? <Check className="size-4 text-emerald-600" /> : <FlaskConical className="size-4" />}
              onClick={async () => { setBusy('lab'); const o = await api.placeOrder({ kind: 'lab', patientId: patient.id, partner: 'Meridian Diagnostics', items: ['Renal function panel', 'Electrolytes', 'NT-proBNP'], eta: tomorrow(), total: 3900, homeCollection: true }); setBusy(null); setLab(o.id); toast.success(`Home collection booked · ${o.id}`) }}>
              {lab ? `Booked · ${lab}` : 'Home lab collection'} {!lab && <PhaseBadge />}
            </Button>
          </div>
        </Card>
      </div>

      <Card className="mt-5 p-5 animate-fade-up">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <span className="size-10 rounded-xl bg-emerald-50 text-emerald-600 grid place-items-center shrink-0"><ShieldCheck className="size-5" /></span>
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-[14.5px]">Audit entry recorded</div>
            <div className="text-[13px] text-muted mt-0.5">Dr. Ananya Sharma · Signed SOAP note · AI model Scribe v3.2 & Coder v2.1 · outcome <span className="font-medium text-ink">{signed.edits ? 'modified & signed' : 'accepted & signed'}</span> · {new Date(signed.signedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</div>
            <div className="mt-2 flex flex-wrap gap-1.5">{[...signed.icd, ...signed.cpt].map((c) => <span key={c.code} className="font-mono text-[11.5px] px-1.5 py-0.5 rounded bg-stone-100">{c.code}</span>)}</div>
          </div>
          <div className="text-[11.5px] text-muted font-mono">hash 9f3a…c21e</div>
        </div>
      </Card>

      <div className="mt-8 flex flex-col sm:flex-row justify-center gap-3">
        <Button variant="secondary" icon={<User className="size-4" />} onClick={onChart}>Open patient chart</Button>
        <Button icon={<Video className="size-4" />} onClick={onDone}>Back to waiting room</Button>
      </div>
    </div>
  )
}
