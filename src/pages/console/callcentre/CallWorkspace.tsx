import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight, ArrowRightLeft, BadgeCheck, CheckCircle2, ChevronRight, CircleDot, Clock, Copy, CreditCard, Crown, Grid3x3, Hash, Mic, MicOff, Pause,
  PhoneCall, PhoneIncoming, PhoneOff, PhoneOutgoing, Play, Repeat, ShieldAlert, ShieldCheck, Signal, Siren, Sparkles, ThumbsDown, ThumbsUp, UserPlus, UserRound, X,
} from '../../../components/icons'
import { AIBadge, Avatar, Badge, Button, Card, Confidence, Select, Spinner, Textarea } from '../../../components/ui'
import { useToast } from '../../../lib/hooks'
import {
  AMBULANCE, KB, PLAYBOOKS, PROFILES, ccApi, maskPhone, type CcPatient, type Line, type Scenario, type Sentiment,
} from '../../../lib/mock/callcentre'
import { hospitalById, type NetworkHospital } from '../../../lib/mock/network'
import { HospitalMark } from '../../../components/HospitalLogo'
import { cn, deepTone, fmtDate } from '../../../lib/utils'
import type { BookResult } from './booking'
import { BookModal, CallbackModal, MessageModal, RescheduleModal, TicketModal, TransferModal, type MsgKind, type TransferTarget } from './CallModals'
import { SENTIMENT_META, mmss } from './shared'

export type CallEvent = { t: number; text: string; tone?: 'good' | 'bad' | 'warn' | 'ai' }
export type ActiveCall = {
  id: string; sc: Scenario; h: NetworkHospital; dir: 'in' | 'out'; caller?: CcPatient; phone: string
  phase: 'dialling' | 'talking'; dial: number; talk: number; hold: number; onHold: boolean; muted: boolean; pci: boolean; pciSec: number
  manualVerify: { id1: boolean; id2: boolean }; checks: string[]; events: CallEvent[]; booked?: BookResult
  emergency?: { flag: string; advised: boolean; transferred: boolean; logged?: string; manual?: boolean }
  conference: string[]; consulting?: { target: TransferTarget; since: number }; dtmf: string; used: string[]; dismissed: string[]
}
export type Ring = { sc: Scenario; since: number; caller?: CcPatient }

export const RING_TIMEOUT = 30

export const SCRIPTS: Record<Scenario['reason'], string[]> = {
  booking: ['Greet with the hospital name', 'Verify 2 identifiers', 'Reason & preferred doctor', 'Screen for red-flag symptoms', 'Offer slot, confirm mode', 'Confirm fee & payment', 'Send confirmation', 'Closing line'],
  info: ['Greet with the hospital name', 'Clarify the question', 'Answer only from the playbook', 'Offer SMS / WhatsApp', 'Closing line'],
  billing: ['Greet with the hospital name', 'Verify 2 identifiers', 'Acknowledge repeat contact', 'Explain policy (no refunds by contact centre)', 'Raise ticket & give reference', 'Offer callback', 'Closing line'],
  reports: ['Greet with the hospital name', 'Verify 2 identifiers', 'Check report status', 'Never read results aloud', 'Send report-ready link', 'Closing line'],
  complaint: ['Greet with the hospital name', 'Listen & acknowledge', 'Log complaint', 'Explain next steps & timeline', 'Closing line'],
  paediatrics: ['Greet with the hospital name', 'Verify guardian & child DOB', 'Screen fever / red flags', 'Book with paediatrician', 'Remind: bring child health card', 'Closing line'],
  callback: ['Introduce: calling from the hospital', 'Verify 2 identifiers', 'Address the callback reason', 'Record the outcome', 'Closing line'],
}

const kbTitle = (id?: string) => {
  const k = KB.find((x) => x.id === id)
  return k ? k.title : 'Hospital playbook'
}
export const visibleLines = (c: ActiveCall) => (c.phase === 'talking' ? c.sc.lines.filter((l) => l.at <= c.talk) : [])
export const verifiedOf = (c: ActiveCall) => {
  const v = visibleLines(c)
  return { id1: c.manualVerify.id1 || v.some((l) => l.verify === 'id1'), id2: c.manualVerify.id2 || v.some((l) => l.verify === 'id2') }
}
export const redFlagOf = (c: ActiveCall) => visibleLines(c).find((l) => l.redFlag)?.redFlag ?? (c.emergency?.manual ? c.emergency.flag : undefined)

// ---------------------------------------------------------------- ringing
export function RingCard({ ring, agent, onAccept, onDecline }: { ring: Ring; agent: string; onAccept: () => void; onDecline: () => void }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t) }, [])
  const { sc, caller } = ring
  const ringSec = (now - ring.since) / 1000
  const pb = PLAYBOOKS[sc.hospitalId]
  const net = hospitalById(sc.hospitalId)!
  return (
    <Card className="overflow-hidden animate-fade-up ring-2 ring-sky-300/60">
      <div className="relative p-5 sm:p-6 text-white" style={{ background: `linear-gradient(120deg, ${deepTone(net.brand)}, color-mix(in oklab, ${deepTone(net.brand)} 55%, #0b1d26))` }}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/80"><PhoneIncoming className="size-4 animate-pulse" /> Incoming call · {net.status === 'pilot' ? 'Pilot hospital' : 'Network DID'}</div>
            <div className="mt-2 font-display text-[26px] sm:text-[30px] leading-tight font-semibold">{net.name}</div>
            <div className="text-[13px] text-white/80 mt-0.5">Dialled {net.did} · {net.city} · {sc.language}</div>
          </div>
          <HospitalMark id={net.id} brandColor={net.brand} shortName={net.short} size={56} rounded="2xl" glassOnDark className="ring-4 ring-white/20 animate-pulse" />
        </div>
        <div className="mt-4 rounded-xl bg-black/20 px-3.5 py-2.5 text-[14px]"><span className="text-white/70">Greet with: </span><span className="font-semibold">“{pb.greeting.replace('{agent}', agent.split(' ')[0])}”</span></div>
        <div className="absolute left-0 bottom-0 h-1 bg-white/70 transition-all" style={{ width: `${Math.max(0, 100 - (ringSec / RING_TIMEOUT) * 100)}%` }} />
      </div>
      <div className="p-5 grid sm:grid-cols-2 gap-4 text-[13.5px]">
        <div className="space-y-3">
          <Info label="Caller"><span className="tabular-nums font-medium">{maskPhone(sc.phone)}</span> <span className="text-muted text-[12px]">· full number on answer</span></Info>
          <Info label="IVR path"><span className="flex flex-wrap items-center gap-1">{sc.ivr.map((s, i) => <span key={i} className="inline-flex items-center gap-1">{i > 0 && <ChevronRight className="size-3 text-muted" />}<span className="px-1.5 py-0.5 rounded-md bg-stone-100 text-[12.5px]">{s}</span></span>)}</span></Info>
          <Info label="Queue">{sc.queue} · waited <span className="tabular-nums font-medium">{mmss(sc.waitSec + ringSec)}</span></Info>
        </div>
        <div className="space-y-3">
          <Info label={`Caller match at ${net.short}`}>
            {caller ? (
              <div className="flex items-center gap-2.5"><Avatar name={caller.name} size={34} /><div className="min-w-0"><div className="font-semibold truncate">{caller.name}</div><div className="text-[12px] text-muted">{caller.mrn} · last visit {fmtDate(caller.lastVisit, { day: 'numeric', month: 'short' })} with {caller.lastDoctor}</div></div></div>
            ) : <span className="inline-flex items-center gap-1.5"><UserRound className="size-4 text-muted" /> New caller · no record at {net.short}</span>}
          </Info>
          <div className="flex flex-wrap gap-1.5">
            {sc.repeat && <Badge tone="warning"><Repeat className="size-3" /> {sc.repeat === 2 ? '2nd' : '3rd'} call in 48 h</Badge>}
            {sc.vip && <Badge tone="ai"><Crown className="size-3" /> {sc.vip}</Badge>}
            <Badge>{sc.reasonText}</Badge>
          </div>
        </div>
      </div>
      <div className="px-5 pb-5 flex flex-wrap items-center gap-2">
        <Button size="lg" className="!bg-emerald-600 hover:!bg-emerald-700 flex-1 sm:flex-none" onClick={onAccept} icon={<PhoneCall className="size-5" />}>Accept</Button>
        <Button size="lg" variant="secondary" onClick={onDecline} icon={<PhoneOff className="size-5 text-rose-600" />}>Decline</Button>
        <span className="ml-auto text-[12.5px] text-muted tabular-nums">Auto-routes to next agent in {Math.max(0, Math.ceil(RING_TIMEOUT - ringSec))} s</span>
      </div>
    </Card>
  )
}
function Info({ label, children }: { label: string; children: ReactNode }) {
  return <div><div className="text-[11.5px] font-medium text-muted mb-0.5">{label}</div><div>{children}</div></div>
}

// ---------------------------------------------------------------- on call
type ModalKind = null | 'book' | 'reschedule' | MsgKind | 'ticket' | 'complaint' | 'callback' | 'transfer' | 'conference' | 'ed'
export function OnCall({ call, setCall, agent, onEnd }: { call: ActiveCall; setCall: (f: (c: ActiveCall) => ActiveCall) => void; agent: string; onEnd: (ev?: CallEvent) => void }) {
  const toast = useToast()
  const [modal, setModal] = useState<ModalKind>(null)
  const [keypad, setKeypad] = useState(false)
  const [logging, setLogging] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const { sc, h } = call
  const lines = visibleLines(call)
  const verified = verifiedOf(call)
  const flag = redFlagOf(call)
  const pb = PLAYBOOKS[h.id]
  const ev = (text: string, tone?: CallEvent['tone']) => setCall((c) => ({ ...c, events: [...c.events, { t: c.talk, text, tone }] }))
  const lastSent = [...lines].reverse().find((l) => l.who === 'caller' && l.sentiment)?.sentiment ?? 'neutral'
  const quality = 4.1 + ((call.talk * 7) % 4) / 10
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight }, [lines.length])
  // emergency auto-raise: first time a red-flag line appears
  useEffect(() => {
    if (flag && !call.emergency) {
      setCall((c) => ({ ...c, emergency: { flag, advised: false, transferred: false }, events: [...c.events, { t: c.talk, text: `Red flag detected: ${flag}`, tone: 'bad' }] }))
    }
  }, [flag]) // eslint-disable-line react-hooks/exhaustive-deps

  const checks = SCRIPTS[sc.reason]
  const autoChecked = (i: number) => (i === 0 && call.talk > 2) || (/verify/i.test(checks[i]) && verified.id1 && verified.id2) || (/confirmation|link|ticket/i.test(checks[i]) && call.used.some((u) => checks[i].toLowerCase().includes(u)))
  const isChecked = (i: number) => autoChecked(i) || call.checks.includes(checks[i])

  const toggleHold = () => {
    setCall((c) => ({ ...c, onHold: !c.onHold, events: [...c.events, { t: c.talk, text: c.onHold ? `Resumed after ${mmss(c.hold)} on hold` : 'Caller placed on hold' }] }))
  }
  const doTransfer = (t: TransferTarget, mode: 'warm' | 'blind') => {
    if (t.kind === 'doctor') { onEnd({ t: call.talk, text: `Routed to ${t.label}; WhatsApp link sent to caller`, tone: 'good' }); toast.success(`Caller added to ${t.label}`); return }
    if (mode === 'blind') { onEnd({ t: call.talk, text: `Blind transfer to ${t.label} (${t.detail})` }); toast.info(`Transferred to ${t.label}`); return }
    setCall((c) => ({ ...c, onHold: true, consulting: { target: t, since: c.talk }, events: [...c.events, { t: c.talk, text: `Consulting ${t.label} · caller on hold` }] }))
  }
  const addConference = (t: TransferTarget) => {
    setCall((c) => ({ ...c, conference: [...c.conference, t.label], events: [...c.events, { t: c.talk, text: `${t.label} joined the conference`, tone: 'good' }] }))
    toast.success(`${t.label} joined · 3-way conference`)
  }
  const edTransfer = () => {
    const p = PROFILES[h.id]
    setCall((c) => ({ ...c, conference: [...c.conference, 'ED triage nurse'], emergency: c.emergency ? { ...c.emergency, transferred: true } : c.emergency, events: [...c.events, { t: c.talk, text: `Warm transfer: ${h.short} emergency ${p.emergency} joined`, tone: 'warn' }] }))
    toast.success(`${h.short} emergency department joined the call`)
  }
  const logEmergency = async () => {
    if (!call.emergency) return
    setLogging(true)
    try {
      const actions = [call.emergency.advised && `Advised ${AMBULANCE[h.country].number}`, call.emergency.transferred && 'Warm transfer to ED'].filter(Boolean) as string[]
      const r = await ccApi.logEmergency({ hospitalId: h.id, phone: call.phone, flag: call.emergency.flag, actions })
      setCall((c) => ({ ...c, emergency: c.emergency && { ...c.emergency, logged: r.id }, events: [...c.events, { t: c.talk, text: `Emergency event ${r.id} logged · supervisor & ${h.short} ED notified`, tone: 'bad' }] }))
      toast.success(`Emergency event ${r.id} logged · supervisor alerted`)
    } finally { setLogging(false) }
  }
  const used = (u: string, text: string, tone: CallEvent['tone'] = 'good') => setCall((c) => ({ ...c, used: [...c.used, u], events: [...c.events, { t: c.talk, text, tone }] }))

  const Ctl = ({ on, icon, label, onClick, danger, disabled }: { on?: boolean; icon: ReactNode; label: string; onClick: () => void; danger?: boolean; disabled?: boolean }) => (
    <button type="button" disabled={disabled} onClick={onClick} aria-pressed={on} className={cn('flex flex-col items-center justify-center gap-1 min-w-[64px] h-16 px-2 rounded-xl text-[11.5px] font-medium transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed [&>svg]:size-5', on ? 'bg-surface text-ink' : danger ? 'bg-rose-600 text-white hover:bg-rose-700' : 'bg-white/10 text-white hover:bg-white/15')}>
      {icon}<span className="whitespace-nowrap">{label}</span>
    </button>
  )
  const actions: { k: ModalKind; label: string; icon: ReactNode; disabled?: boolean; hint?: string }[] = [
    { k: 'book', label: 'Book appointment', icon: <PhoneCall />, disabled: !pb.permissions[0].allowed },
    { k: 'reschedule', label: 'Reschedule / cancel', icon: <Clock /> },
    { k: 'payment', label: 'Payment link', icon: <CreditCard />, disabled: !pb.permissions[1].allowed, hint: pb.permissions[1].allowed ? undefined : 'Not allowed' },
    { k: 'ticket', label: 'Raise ticket', icon: <Hash /> },
    { k: 'complaint', label: 'Log complaint', icon: <ShieldAlert /> },
    { k: 'callback', label: 'Request callback', icon: <PhoneOutgoing /> },
    { k: 'report', label: 'Report ready', icon: <ShieldCheck />, disabled: !(verified.id1 && verified.id2), hint: verified.id1 && verified.id2 ? undefined : 'Verify first' },
    { k: 'directions', label: 'Send directions', icon: <ArrowRight /> },
  ]

  return (
    <div className="space-y-4">
      {/* call bar */}
      <Card className="overflow-hidden animate-fade-up !border-0">
        <div className="bg-panel text-white relative">
          <div className="absolute inset-y-0 left-0 w-1.5" style={{ background: h.brand }} />
          <div className="p-4 sm:p-5 pl-5 sm:pl-6">
            <div className="flex flex-wrap items-start gap-x-6 gap-y-3 justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-white/60">
                  <HospitalMark id={h.id} brandColor={h.brand} shortName={h.short} size={18} rounded="sm" />
                  {call.dir === 'in' ? 'Inbound' : 'Outbound'} · {h.short} · {sc.queue}
                </div>
                <div className="mt-1 text-[20px] font-semibold leading-tight">{call.caller ? call.caller.name : 'Unknown caller'}</div>
                <div className="text-[13px] text-white/70 tabular-nums">{call.phone}{call.caller && <> · {call.caller.mrn} · {call.caller.age} y · {call.caller.language}</>}</div>
              </div>
              <div className="flex items-center gap-5">
                <div className="text-right">
                  <div className="text-[11px] text-white/50 uppercase tracking-wide">{call.phase === 'dialling' ? 'Dialling' : call.onHold ? 'On hold' : 'Talk time'}</div>
                  <div className={cn('font-display text-[30px] leading-none tabular-nums', call.onHold && 'text-amber-300')}>{call.phase === 'dialling' ? mmss(call.dial) : mmss(call.talk + call.hold)}</div>
                </div>
                <div className="hidden sm:block text-[11.5px] text-white/60 space-y-1">
                  <div className="flex items-center gap-1.5"><Signal className={cn('size-3.5', quality > 4.2 ? 'text-emerald-400' : 'text-amber-300')} /> MOS {quality.toFixed(1)} · {32 + (call.talk % 9)} ms</div>
                  <div className={cn('flex items-center gap-1.5', call.pci ? 'text-amber-300' : 'text-rose-300')}><CircleDot className={cn('size-3.5', !call.pci && 'animate-pulse')} /> {call.pci ? `Rec paused ${mmss(call.pciSec)}` : 'Recording'}</div>
                </div>
              </div>
            </div>
            <div className="mt-3 text-[13px] rounded-lg bg-white/5 px-3 py-2"><span className="text-white/50">Greeting · </span>“{pb.greeting.replace('{agent}', agent.split(' ')[0])}”</div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Ctl on={call.muted} icon={call.muted ? <MicOff /> : <Mic />} label={call.muted ? 'Unmute' : 'Mute'} onClick={() => setCall((c) => ({ ...c, muted: !c.muted }))} disabled={call.phase === 'dialling'} />
              <Ctl on={call.onHold} icon={call.onHold ? <Play /> : <Pause />} label={call.onHold ? 'Resume' : 'Hold'} onClick={toggleHold} disabled={call.phase === 'dialling' || !!call.consulting} />
              <Ctl on={keypad} icon={<Grid3x3 />} label="Keypad" onClick={() => setKeypad((k) => !k)} />
              <Ctl icon={<ArrowRightLeft />} label="Transfer" onClick={() => setModal('transfer')} disabled={call.phase === 'dialling' || !!call.consulting} />
              <Ctl icon={<UserPlus />} label="Conference" onClick={() => setModal('conference')} disabled={call.phase === 'dialling'} />
              <Ctl on={call.pci} icon={<CreditCard />} label={call.pci ? 'Resume rec' : 'PCI pause'} onClick={() => { setCall((c) => ({ ...c, pci: !c.pci, pciSec: 0, events: [...c.events, { t: c.talk, text: c.pci ? 'Recording resumed' : 'Recording paused for card details (PCI DSS)', tone: 'warn' }] })) }} disabled={call.phase === 'dialling'} />
              <Ctl icon={<Siren />} label="Red flag" onClick={() => { if (!call.emergency) setCall((c) => ({ ...c, emergency: { flag: 'Flagged by agent', advised: false, transferred: false, manual: true }, events: [...c.events, { t: c.talk, text: 'Red flag raised manually by agent', tone: 'bad' }] })) }} disabled={!!call.emergency || call.phase === 'dialling'} />
              <div className="flex-1" />
              <Ctl danger icon={<PhoneOff />} label="End call" onClick={() => onEnd()} />
            </div>
            {keypad && (
              <div className="mt-3 rounded-xl bg-white/5 p-3 max-w-xs">
                <div className="h-8 rounded-lg bg-black/30 px-3 flex items-center font-mono tracking-[0.3em] text-[15px] tabular-nums">{call.dtmf || <span className="text-white/60 tracking-normal text-[12px] font-sans">DTMF tones sent to the far end</span>}</div>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((k) => <button key={k} type="button" onClick={() => setCall((c) => ({ ...c, dtmf: (c.dtmf + k).slice(-16) }))} className="h-9 rounded-lg bg-white/10 hover:bg-white/20 font-medium cursor-pointer">{k}</button>)}
                </div>
              </div>
            )}
          </div>
        </div>
        {(call.muted || call.onHold || call.pci || call.consulting || call.conference.length > 0) && (
          <div className="px-5 py-2.5 bg-stone-50 border-t border-line flex flex-wrap items-center gap-2 text-[12.5px]">
            {call.muted && <Badge tone="danger"><MicOff className="size-3" /> You are muted</Badge>}
            {call.onHold && !call.consulting && <Badge tone={call.hold > 60 ? 'danger' : 'warning'}><Pause className="size-3" /> {h.short} hold music · {mmss(call.hold)}{call.hold > 60 && ' · check back with caller'}</Badge>}
            {call.pci && <Badge tone="warning"><CreditCard className="size-3" /> PCI pause: card details are not recorded or transcribed</Badge>}
            {call.conference.map((p) => <Badge key={p} tone="info"><UserPlus className="size-3" /> {p}</Badge>)}
            {call.consulting && (
              <div className="w-full flex flex-wrap items-center gap-2 pt-1">
                <span className="font-medium">Consulting {call.consulting.target.label}… caller on hold {mmss(call.talk - call.consulting.since + call.hold)}</span>
                <div className="flex gap-2 ml-auto">
                  <Button size="sm" onClick={() => onEnd({ t: call.talk, text: `Warm transfer completed to ${call.consulting!.target.label}`, tone: 'good' })}>Complete transfer</Button>
                  <Button size="sm" variant="secondary" onClick={() => setCall((c) => ({ ...c, onHold: false, conference: [...c.conference, c.consulting!.target.label], consulting: undefined, events: [...c.events, { t: c.talk, text: `Conferenced ${c.consulting!.target.label}` }] }))}>Conference in</Button>
                  <Button size="sm" variant="ghost" onClick={() => setCall((c) => ({ ...c, onHold: false, consulting: undefined, events: [...c.events, { t: c.talk, text: 'Consult cancelled, back to caller' }] }))}>Cancel</Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {call.emergency && (
        <div className="rounded-2xl border-2 border-rose-400 bg-rose-50 p-4 sm:p-5 animate-fade-up" role="alert">
          <div className="flex items-start gap-3">
            <span className="size-10 shrink-0 rounded-xl bg-rose-600 text-white grid place-items-center animate-pulse"><Siren className="size-5" /></span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-rose-900 text-[15px]">Emergency protocol · {call.emergency.flag}</div>
              <p className="text-[13px] text-rose-900/80 mt-0.5">Do not book an OPD slot. Tell the caller to call <b>{AMBULANCE[h.country].label}</b> now or go to the nearest emergency department. Stay on the line until help is arranged.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant={call.emergency.advised ? 'secondary' : 'danger'} icon={call.emergency.advised ? <CheckCircle2 className="size-4 text-emerald-600" /> : <Siren className="size-4" />} onClick={() => { if (!call.emergency?.advised) { setCall((c) => ({ ...c, emergency: c.emergency && { ...c.emergency, advised: true }, events: [...c.events, { t: c.talk, text: `Advised caller to call ${AMBULANCE[h.country].number}`, tone: 'bad' }] })) } }}>{call.emergency.advised ? `Advised ${AMBULANCE[h.country].number}` : `Advise ambulance ${AMBULANCE[h.country].number}`}</Button>
                <Button size="sm" variant={call.emergency.transferred ? 'secondary' : 'dark'} disabled={call.emergency.transferred} onClick={edTransfer} icon={call.emergency.transferred ? <CheckCircle2 className="size-4 text-emerald-600" /> : <ArrowRightLeft className="size-4" />}>{call.emergency.transferred ? 'ED on the line' : `Warm transfer to ${h.short} ED`}</Button>
                <Button size="sm" variant="secondary" loading={logging} disabled={!!call.emergency.logged} onClick={logEmergency} icon={call.emergency.logged ? <CheckCircle2 className="size-4 text-emerald-600" /> : <ShieldAlert className="size-4" />}>{call.emergency.logged ? `Logged ${call.emergency.logged}` : 'Log emergency event'}</Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-[minmax(0,1fr)_300px] gap-4">
        {/* transcript */}
        <Card className="flex flex-col min-h-[420px] lg:h-[560px] animate-fade-up">
          <div className="px-4 sm:px-5 py-3 border-b border-line flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="font-semibold text-[15px] flex items-center gap-2">Live transcript <AIBadge>Live · {sc.language === 'English' ? 'English' : `${sc.language} → English`}</AIBadge></div>
            <div className="ml-auto flex items-center gap-2 text-[12px]">
              <span className="text-muted">Sentiment</span>
              <div className="w-20 h-1.5 rounded-full bg-stone-100 overflow-hidden"><div className={cn('h-full rounded-full transition-all duration-700', SENTIMENT_META[lastSent].bar)} style={{ width: `${SENTIMENT_META[lastSent].v}%` }} /></div>
              <span className={cn('font-semibold', SENTIMENT_META[lastSent].cls)}>{SENTIMENT_META[lastSent].label}</span>
            </div>
          </div>
          <div ref={scroller} className="flex-1 overflow-y-auto scroll-thin p-4 sm:p-5 space-y-3">
            {call.phase === 'dialling' && <div className="text-center text-sm text-muted py-10 flex flex-col items-center gap-3"><Spinner /> Dialling {call.phone} with caller ID {h.did}…</div>}
            {lines.map((l, i) => <TranscriptLine key={i} l={l} h={h} call={call} setCall={setCall} />)}
            {call.phase === 'talking' && call.onHold && <div className="text-center text-[12px] text-muted">Transcript paused while the caller is on hold</div>}
            {call.phase === 'talking' && !call.onHold && lines.length < sc.lines.length && (
              <div className="flex items-center gap-2 text-[12px] text-muted"><span className="flex gap-0.5">{[0, 1, 2].map((i) => <span key={i} className="size-1.5 rounded-full bg-stone-300 animate-pulse" style={{ animationDelay: `${i * 150}ms` }} />)}</span> Listening…</div>
            )}
          </div>
        </Card>

        {/* caller & script & actions */}
        <div className="space-y-4">
          <Card className="p-4 animate-fade-up">
            <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Identity verification</div>
            {call.caller ? (
              <div className="space-y-1.5 text-[13px]">
                {([['id1', `MRN / date of birth (${call.caller.mrn})`], ['id2', `Registered mobile ends ${call.caller.phone.slice(-4)}`]] as const).map(([k, lbl]) => (
                  <button key={k} type="button" onClick={() => setCall((c) => ({ ...c, manualVerify: { ...c.manualVerify, [k]: !c.manualVerify[k] } }))} className="w-full flex items-center gap-2 text-left cursor-pointer">
                    {verified[k] ? <BadgeCheck className="size-4 text-emerald-600" /> : <span className="size-4 rounded-full border-2 border-stone-300" />}
                    <span className={cn(verified[k] && 'text-emerald-800')}>{lbl}</span>
                  </button>
                ))}
                <div className={cn('mt-2 text-[12px] font-medium', verified.id1 && verified.id2 ? 'text-emerald-700' : 'text-amber-700')}>{verified.id1 && verified.id2 ? 'Verified · 2 identifiers' : 'Not yet verified: no clinical or report details'}</div>
              </div>
            ) : <p className="text-[13px] text-muted">New caller: register during booking. Verify name + date of birth before sharing any details.</p>}
          </Card>
          <Card className="p-4 animate-fade-up">
            <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Script · {sc.reasonText}</div>
            <ol className="space-y-1">
              {checks.map((c, i) => (
                <li key={c}>
                  <button type="button" disabled={autoChecked(i)} onClick={() => setCall((x) => ({ ...x, checks: x.checks.includes(c) ? x.checks.filter((y) => y !== c) : [...x.checks, c] }))} className="w-full flex items-start gap-2 text-left text-[13px] cursor-pointer disabled:cursor-default">
                    {isChecked(i) ? <CheckCircle2 className="size-4 mt-0.5 shrink-0 text-emerald-600" /> : <span className="size-4 mt-0.5 shrink-0 rounded-full border-2 border-stone-300" />}
                    <span className={cn(isChecked(i) && 'text-muted line-through decoration-stone-300')}>{c}</span>
                  </button>
                </li>
              ))}
            </ol>
          </Card>
          <Card className="p-4 animate-fade-up">
            <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Actions for {h.short}</div>
            <div className="grid grid-cols-2 gap-2">
              {actions.map((a) => (
                <button key={a.label} type="button" disabled={a.disabled || call.phase === 'dialling'} onClick={() => setModal(a.k)} title={a.hint} className="flex items-center gap-2 p-2.5 rounded-xl border border-line text-left text-[12.5px] font-medium hover:border-brand-200 hover:bg-brand-50/40 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed [&>svg]:size-4 [&>svg]:text-brand [&>svg]:shrink-0">
                  {a.icon}<span className="leading-tight">{a.label}{a.hint && <span className="block text-[10.5px] text-muted font-normal">{a.hint}</span>}</span>
                </button>
              ))}
            </div>
            {call.booked && <div className="mt-3 text-[12.5px] rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-emerald-900"><b>Booked {call.booked.ref}</b> · {call.booked.doctor.name} · {fmtDate(call.booked.start, { weekday: 'short', day: 'numeric', month: 'short' })}</div>}
          </Card>
        </div>
      </div>

      <BookModal open={modal === 'book'} onClose={() => setModal(null)} hospitalId={h.id} caller={call.caller} reason={sc.reasonText} preferDoctor={call.caller ? PROFILES[h.id].doctors.find((d) => d.name === call.caller!.lastDoctor)?.id : undefined}
        onBooked={(r) => setCall((c) => ({ ...c, booked: r, used: [...c.used, 'confirmation', 'slot', 'fee'], events: [...c.events, { t: c.talk, text: `Booked ${r.ref}: ${r.doctor.name}, ${fmtDate(r.start, { day: 'numeric', month: 'short' })}${r.inSchedule ? ' · written to Meridian schedule' : ''}`, tone: 'good' }] }))} />
      <RescheduleModal open={modal === 'reschedule'} onClose={() => setModal(null)} hospitalId={h.id} caller={call.caller} onDone={(t) => used('rescheduled', t)} />
      {(modal === 'payment' || modal === 'report' || modal === 'directions') && <MessageModal open onClose={() => setModal(null)} hospitalId={h.id} phone={call.phone} kind={modal} caller={call.caller} onSent={(t) => used(modal === 'payment' ? 'payment' : modal === 'report' ? 'link' : 'sms', t)} />}
      <TicketModal open={modal === 'ticket' || modal === 'complaint'} onClose={() => setModal(null)} hospitalId={h.id} kind={modal === 'complaint' ? 'complaint' : 'ticket'} prefill={sc.reason === 'billing' ? 'Health Insurance Board claim rejected; full bill charged to patient. Third contact in 48 h; caller requests reference and callback.' : ''} onDone={(t) => used(modal === 'complaint' ? 'complaint' : 'ticket', t, modal === 'complaint' ? 'warn' : 'good')} />
      <CallbackModal open={modal === 'callback'} onClose={() => setModal(null)} hospitalId={h.id} phone={call.phone} onDone={(t) => used('callback', t)} />
      <TransferModal open={modal === 'transfer'} onClose={() => setModal(null)} hospitalId={h.id} emergencyFirst={!!call.emergency} onTransfer={doTransfer} />
      <TransferModal open={modal === 'conference'} conference onClose={() => setModal(null)} hospitalId={h.id} onTransfer={(t) => addConference(t)} />
    </div>
  )
}

function TranscriptLine({ l, h, call, setCall }: { l: Line; h: NetworkHospital; call: ActiveCall; setCall: (f: (c: ActiveCall) => ActiveCall) => void }) {
  const toast = useToast()
  const key = `${l.at}`
  const sugg = l.suggest && !call.dismissed.includes(key)
  const conf = 0.84 + ((l.at * 13) % 12) / 100
  return (
    <div className="animate-fade-up space-y-2">
      <div className={cn('flex gap-2.5', l.who === 'agent' && 'flex-row-reverse')}>
        <span className={cn('size-7 shrink-0 rounded-full grid place-items-center text-[11px] font-semibold', l.who === 'agent' ? 'bg-brand-50 text-brand-700' : 'bg-stone-100 text-stone-600')}>{l.who === 'agent' ? 'You' : 'C'}</span>
        <div className={cn('max-w-[85%] rounded-2xl px-3.5 py-2 text-[13.5px] leading-relaxed', l.who === 'agent' ? 'bg-brand-50/70 rounded-tr-md' : 'bg-stone-100 rounded-tl-md', l.redFlag && 'bg-rose-100 ring-2 ring-rose-300')}>
          {l.redFlag && <div className="text-[11px] font-semibold text-rose-700 uppercase tracking-wide mb-0.5 flex items-center gap-1"><Siren className="size-3" /> Red-flag phrase</div>}
          {l.text}
          <div className="text-[10.5px] text-muted mt-0.5 tabular-nums">{mmss(l.at)}{l.verify && <span className="ml-1.5 text-emerald-700 font-medium">· identifier captured</span>}</div>
        </div>
      </div>
      {sugg && (
        <div className={cn('ml-9 rounded-2xl border p-3', l.redFlag ? 'border-rose-200 bg-surface' : 'ai-border bg-ai-50/40 border-ai-100')}>
          <div className="flex flex-wrap items-center gap-2">
            <AIBadge>Suggested answer</AIBadge>
            <span className="text-[11.5px] text-muted inline-flex items-center gap-1"><Sparkles className="size-3 text-ai" /> Source: <b className="font-semibold text-ink">{h.short} · {kbTitle(l.kb)}</b></span>
            <Confidence value={conf} className="ml-auto" />
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed">{l.suggest}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="secondary" icon={<Copy className="size-3.5" />} onClick={() => { setCall((c) => ({ ...c, dismissed: [...c.dismissed, key], events: [...c.events, { t: c.talk, text: `Used AI answer: ${kbTitle(l.kb)}`, tone: 'ai' }] })); toast.ai('Answer marked as used · added to call notes') }}>Use answer</Button>
            <button type="button" aria-label="Helpful" onClick={() => toast.info('Thanks: feedback sent to the knowledge team')} className="size-8 grid place-items-center rounded-lg hover:bg-surface cursor-pointer text-muted"><ThumbsUp className="size-3.5" /></button>
            <button type="button" aria-label="Not helpful" onClick={() => { setCall((c) => ({ ...c, dismissed: [...c.dismissed, key] })); toast.info(`Flagged for ${h.short} playbook review`) }} className="size-8 grid place-items-center rounded-lg hover:bg-surface cursor-pointer text-muted"><ThumbsDown className="size-3.5" /></button>
            <button type="button" aria-label="Dismiss" onClick={() => setCall((c) => ({ ...c, dismissed: [...c.dismissed, key] }))} className="size-8 grid place-items-center rounded-lg hover:bg-surface cursor-pointer text-muted ml-auto"><X className="size-3.5" /></button>
          </div>
          <p className="mt-1.5 text-[11px] text-muted">Drawn only from {h.short}'s approved playbook. Agent reads and decides; no clinical advice.</p>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- wrap-up
export const DISPOSITIONS = ['Booked', 'Rescheduled', 'Info given', 'Complaint', 'Billing query', 'Wrong number', 'Escalated to clinician', 'Emergency redirected'] as const
export const ACW_SECONDS = 90
export function WrapUp({ call, endedAt, onDone, onExtend, acwLeft }: { call: ActiveCall; endedAt: number; onDone: (p: { disposition: string; notes: string; followUp: string }) => Promise<void>; onExtend: () => void; acwLeft: number }) {
  const suggested = call.emergency ? 'Emergency redirected' : call.booked ? 'Booked' : call.used.includes('rescheduled') ? 'Rescheduled' : call.used.includes('complaint') ? 'Complaint' : call.sc.reason === 'billing' ? 'Billing query' : call.events.some((e) => /doctor|clinician/i.test(e.text)) ? 'Escalated to clinician' : 'Info given'
  const [dispo, setDispo] = useState<string>('')
  const [notes, setNotes] = useState('')
  const [follow, setFollow] = useState('None')
  const [ai, setAi] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const autoRef = useRef(false)
  useEffect(() => {
    let live = true
    ccApi.aiWrapSummary(call.sc, verifiedOf(call).id1 && verifiedOf(call).id2).then((s) => {
      if (!live) return
      const extra = call.events.filter((e) => e.tone === 'good' || e.tone === 'bad').map((e) => e.text).join('. ')
      setAi(`${s}${extra ? ` ${extra}.` : ''}`)
    })
    return () => { live = false }
  }, [call])
  const submit = async () => {
    if (!dispo) return
    setSaving(true)
    try { await onDone({ disposition: dispo, notes, followUp: follow }) } finally { setSaving(false) }
  }
  // ACW expiry: auto-complete when a disposition is chosen
  useEffect(() => {
    if (acwLeft <= 0 && dispo && !autoRef.current) { autoRef.current = true; submit() }
  }, [acwLeft, dispo]) // eslint-disable-line react-hooks/exhaustive-deps
  const over = acwLeft < 0
  return (
    <div className="space-y-4 animate-fade-up">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-4" data-acw>
          <div className="min-w-0">
            <div className="text-[12px] font-semibold uppercase tracking-[0.12em] text-amber-700">After-call work</div>
            <div className="font-semibold text-[17px] mt-0.5 flex items-center gap-2 flex-wrap"><HospitalMark id={call.h.id} brandColor={call.h.brand} shortName={call.h.short} size={20} rounded="sm" />{call.h.short} · {call.caller?.name ?? maskPhone(call.phone)}</div>
            <div className="text-[12.5px] text-muted">Talk {mmss(call.talk)} · hold {mmss(call.hold)} · ended {new Date(endedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</div>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <div className="text-right">
              <div className={cn('font-display text-[30px] leading-none tabular-nums', over ? 'text-rose-600' : acwLeft < 20 ? 'text-amber-600' : 'text-ink')}>{over ? `+${mmss(-acwLeft)}` : mmss(acwLeft)}</div>
              <div className={cn('text-[11.5px]', over ? 'text-rose-600 font-semibold' : 'text-muted')}>{over ? 'ACW overrun: choose a disposition' : 'Auto-ready when timer ends'}</div>
            </div>
            <Button size="sm" variant="secondary" onClick={onExtend}>+30 s</Button>
          </div>
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-stone-100 overflow-hidden"><div className={cn('h-full rounded-full transition-all duration-1000', over ? 'bg-rose-500' : 'bg-amber-500')} style={{ width: `${over ? 100 : (acwLeft / ACW_SECONDS) * 100}%` }} /></div>
      </Card>
      <div className="grid 2xl:grid-cols-[minmax(0,1fr)_300px] gap-4">
        <Card className="p-4 sm:p-5 space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2"><span className="text-[13px] font-medium text-ink/80">Disposition</span><span className="text-[12px] text-muted">Suggested: <button type="button" className="font-semibold text-brand cursor-pointer" onClick={() => setDispo(suggested)}>{suggested}</button></span></div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {DISPOSITIONS.map((d) => (
                <button key={d} type="button" onClick={() => setDispo(d)} className={cn('h-auto min-h-11 px-2.5 py-2 rounded-xl border text-[12.5px] font-medium text-left cursor-pointer', dispo === d ? 'border-brand bg-brand text-white' : d === suggested ? 'border-brand-200 bg-brand-50/50' : 'border-line hover:border-stone-300', d.startsWith('Emergency') && dispo !== d && 'text-rose-700')}>{d}</button>
              ))}
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5"><span className="text-[13px] font-medium text-ink/80">Notes</span>{ai && !notes && <Button size="sm" variant="ai" icon={<Sparkles className="size-3.5" />} onClick={() => setNotes(ai)}>Insert AI summary</Button>}</div>
            {ai ? (
              <div className="mb-2 rounded-xl border border-ai-100 bg-ai-50/40 p-3 text-[13px]"><div className="flex items-center gap-2 mb-1"><AIBadge>Call summary</AIBadge><Confidence value={0.9} /></div>{ai}</div>
            ) : <div className="mb-2 rounded-xl border border-line p-3 text-[13px] text-muted flex items-center gap-2"><Spinner className="size-4" /> Summarising the call…</div>}
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What was agreed, anything the hospital should know" />
            <p className="text-[11.5px] text-muted mt-1">Saved to {call.h.short}'s patient contact history. Agent reviews and edits the AI summary before saving.</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 items-end">
            <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Follow-up task</span>
              <Select value={follow} onChange={(e) => setFollow(e.target.value)}>{['None', 'Callback tomorrow', `Notify ${call.h.short} billing`, 'Send reminder 24 h before visit', 'Supervisor review'].map((x) => <option key={x}>{x}</option>)}</Select>
            </label>
            <Button size="lg" disabled={!dispo} loading={saving} onClick={submit} icon={<CheckCircle2 className="size-5" />}>Complete & go Available</Button>
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-3">Interaction timeline</div>
          <ol className="relative border-l border-line ml-1.5 space-y-3">
            <li className="pl-4 text-[12.5px]"><span className="absolute -left-[5px] mt-1 size-2.5 rounded-full bg-sky-500" />{call.dir === 'in' ? `Answered · ${call.sc.ivr.join(' → ')}` : `Dialled from ${call.h.did}`}</li>
            {call.events.map((e, i) => (
              <li key={i} className="pl-4 text-[12.5px]"><span className={cn('absolute -left-[5px] mt-1 size-2.5 rounded-full', e.tone === 'good' ? 'bg-emerald-500' : e.tone === 'bad' ? 'bg-rose-500' : e.tone === 'warn' ? 'bg-amber-500' : e.tone === 'ai' ? 'bg-ai' : 'bg-stone-300')} /><span className="text-muted tabular-nums mr-1.5">{mmss(e.t)}</span>{e.text}</li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  )
}
