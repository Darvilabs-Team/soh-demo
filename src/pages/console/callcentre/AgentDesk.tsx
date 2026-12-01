import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarPlus, Check, ChevronDown, Coffee, GraduationCap, Headset, ListChecks, PhoneIncoming, PhoneOff, Radio, Wifi } from '../../../components/icons'
import { Avatar, Button, Card, PageHeader, Skeleton } from '../../../components/ui'
import { ROLE_USER, useAsync, useToast } from '../../../lib/hooks'
import {
  SCENARIOS, SPECIAL_DIALS, ccApi, findCaller, queueSnapshot, type AgentState, type Callback, type Chat, type Scenario, type Skill,
} from '../../../lib/mock/callcentre'
import { hospitalById } from '../../../lib/mock/network'
import { cn } from '../../../lib/utils'
import { ACW_SECONDS, OnCall, RING_TIMEOUT, RingCard, WrapUp, type ActiveCall, type CallEvent, type Ring } from './CallWorkspace'
import { QueueLoginModal } from './CallModals'
import { HospitalReference, IdlePanel, WorkPanels } from './DeskPanels'
import { VipConsultationOrdersQueue } from './CcBookings'
import { Dropdown, HospitalTag, STATE_META, mmss, useTick, useTimeouts } from './shared'

type St = { state: AgentState; since: number; reason?: string }
const HOURLY = [{ h: '08', calls: 4 }, { h: '09', calls: 7 }, { h: '10', calls: 8 }, { h: '11', calls: 6 }, { h: '12', calls: 3 }, { h: '13', calls: 3 }]

const outboundScenario = (hid: string, phone: string, reason: string, agent: string, name?: string): Scenario => {
  const h = hospitalById(hid)!
  return {
    id: `out-${Date.now()}`, label: 'Outbound', hospitalId: hid, phone, ivr: [`Outbound · caller ID ${h.did}`], queue: 'General enquiries', language: 'Nepali', waitSec: 0, reason: 'callback', reasonText: reason,
    lines: [
      { who: 'agent', at: 1, text: `Namaste, this is ${agent.split(' ')[0]} calling from ${h.name}${name ? ` for ${name.split(' ')[0]} ji` : ''}. Is this a good time to talk?` },
      { who: 'caller', at: 6, text: 'Yes, go ahead. Is this about my request?', sentiment: 'neutral' },
      { who: 'agent', at: 10, text: `Yes, about: ${reason.toLowerCase()}. Before we continue, may I confirm your date of birth?` },
      { who: 'caller', at: 15, text: 'Yes, I can confirm my date of birth.', verify: 'id1' },
      { who: 'caller', at: 19, text: 'And yes, this is my registered number.', verify: 'id2' },
      { who: 'caller', at: 25, text: 'Okay, what are the options?', sentiment: 'positive', kb: `${hid}-roster`, suggest: `Offer the next available slots from ${h.short}'s roster. Confirm mode and fee before booking.` },
    ],
  }
}

export default function AgentDesk() {
  const toast = useToast()
  const nav = useNavigate()
  const agent = ROLE_USER.callcentre.name
  const later = useTimeouts()
  const desk = useAsync(() => ccApi.desk(), [])
  const [st, setSt] = useState<St>({ state: 'available', since: Date.now() - 64_000 })
  const [pending, setPending] = useState<AgentState | null>(null)
  const [skills, setSkills] = useState<Skill[]>(['Nepali', 'Hindi', 'English', 'Cardiology booking', 'Billing', 'Reports', 'Complaints'])
  const [ring, setRing] = useState<Ring | null>(null)
  const [call, setCallState] = useState<ActiveCall | null>(null)
  const [wrap, setWrap] = useState<{ call: ActiveCall; endedAt: number; left: number } | null>(null)
  const [refH, setRefH] = useState('h-meridian')
  const [simOpen, setSimOpen] = useState(false)
  const [stateOpen, setStateOpen] = useState(false)
  const [qOpen, setQOpen] = useState(false)
  const [callbacks, setCallbacks] = useState<Callback[]>([])
  const [chats, setChats] = useState<Chat[]>([])
  const [stats, setStats] = useState({ handled: 31, ahtSec: 262, fcr: 84, csat: 4.7, hourly: HOURLY })
  const nextSc = useRef(1)
  const simRef = useRef<HTMLDivElement>(null)
  const stateRef = useRef<HTMLDivElement>(null)
  const autoRang = useRef(false)
  const tick = useTick(5000)
  const sec = useTick(1000)
  void sec
  const queues = queueSnapshot(tick)
  const live = useRef({ st, busy: false })
  live.current = { st, busy: !!(call || wrap || ring) }
  const setCall = (f: (c: ActiveCall) => ActiveCall) => setCallState((c) => (c ? f(c) : c))

  useEffect(() => { if (desk.data) { setCallbacks(desk.data.callbacks); setChats(desk.data.chats) } }, [desk.data])

  const changeState = (state: AgentState, reason?: string) => { setSt({ state, since: Date.now(), reason }); ccApi.setState(state) }

  // ring
  const startRing = (sc: Scenario) => {
    if (call || wrap || ring) { toast.info('You are already handling a contact'); return }
    if (st.state !== 'available') { toast.info(`Call to ${hospitalById(sc.hospitalId)!.short} skipped you: you are on ${STATE_META[st.state].label}. Set Available to receive calls.`); return }
    setRing({ sc, since: Date.now(), caller: findCaller(sc.hospitalId, sc.phone) })
    setRefH(sc.hospitalId)
    changeState('ringing')
  }
  // auto ring a few seconds after load
  useEffect(() => {
    later(() => {
      if (autoRang.current) return
      autoRang.current = true
      if (live.current.st.state !== 'available' || live.current.busy) return
      const sc = SCENARIOS[0]
      setRing({ sc, since: Date.now(), caller: findCaller(sc.hospitalId, sc.phone) })
      setRefH(sc.hospitalId)
      setSt({ state: 'ringing', since: Date.now() })
    }, 4000)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // ring timeout → RONA
  useEffect(() => {
    if (!ring) return
    const t = setTimeout(() => {
      setRing(null)
      setSt({ state: 'break', since: Date.now(), reason: 'Not ready · missed call' })
      toast.error(`Missed call from ${hospitalById(ring.sc.hospitalId)!.short} queue · re-routed to Pooja Chaudhary. You were set to Not ready.`)
    }, RING_TIMEOUT * 1000)
    return () => clearTimeout(t)
  }, [ring]) // eslint-disable-line react-hooks/exhaustive-deps

  const accept = () => {
    if (!ring) return
    const { sc, caller } = ring
    setCallState({ id: `call-${Date.now()}`, sc, h: hospitalById(sc.hospitalId)!, dir: 'in', caller, phone: sc.phone, phase: 'talking', dial: 0, talk: 0, hold: 0, onHold: false, muted: false, pci: false, pciSec: 0, manualVerify: { id1: false, id2: false }, checks: [], events: [], conference: [], dtmf: '', used: [], dismissed: [] })
    setRing(null)
    changeState('on-call')
  }
  const decline = () => {
    if (!ring) return
    toast.info(`Declined · call returned to the ${ring.sc.queue} queue at its original position`)
    setRing(null)
    changeState('available')
  }
  const dialOut = (hid: string, phone: string, reason: string, name?: string, cbId?: string) => {
    if (call || wrap || ring) { toast.info('Finish the current contact first'); return }
    const sc = outboundScenario(hid, phone, reason, agent, name)
    setRefH(hid)
    setCallState({ id: `call-${Date.now()}`, sc, h: hospitalById(hid)!, dir: 'out', caller: findCaller(hid, phone), phone, phase: 'dialling', dial: 0, talk: 0, hold: 0, onHold: false, muted: false, pci: false, pciSec: 0, manualVerify: { id1: false, id2: false }, checks: [], events: [], conference: [], dtmf: '', used: [], dismissed: [] })
    changeState('on-call')
    if (cbId) setCallbacks((x) => x.filter((c) => c.id !== cbId))
  }

  // per-second call clock
  useEffect(() => {
    if (!call) return
    const t = setInterval(() => setCallState((c) => {
      if (!c) return c
      if (c.phase === 'dialling') return c.dial >= 3 ? { ...c, phase: 'talking', events: [...c.events, { t: 0, text: 'Connected' }] } : { ...c, dial: c.dial + 1 }
      return { ...c, talk: c.onHold ? c.talk : c.talk + 1, hold: c.onHold ? c.hold + 1 : c.hold, pciSec: c.pci ? c.pciSec + 1 : 0 }
    }), 1000)
    return () => clearInterval(t)
  }, [!!call]) // eslint-disable-line react-hooks/exhaustive-deps

  const endCall = (ev?: CallEvent) => {
    if (!call) return
    const c = ev ? { ...call, events: [...call.events, ev] } : call
    setWrap({ call: c, endedAt: Date.now(), left: ACW_SECONDS })
    setCallState(null)
    changeState('acw')
  }
  // ACW countdown
  useEffect(() => {
    if (!wrap) return
    const t = setInterval(() => setWrap((w) => (w ? { ...w, left: w.left - 1 } : w)), 1000)
    return () => clearInterval(t)
  }, [!!wrap]) // eslint-disable-line react-hooks/exhaustive-deps

  const finishWrap = async (p: { disposition: string; notes: string; followUp: string }) => {
    if (!wrap) return
    await ccApi.wrapUp(p)
    const dur = wrap.call.talk + wrap.call.hold + (ACW_SECONDS - Math.max(0, wrap.left))
    setStats((s) => ({ ...s, handled: s.handled + 1, ahtSec: Math.round((s.ahtSec * s.handled + dur) / (s.handled + 1)), hourly: s.hourly.map((x, i) => (i === s.hourly.length - 1 ? { ...x, calls: x.calls + 1 } : x)) }))
    toast.success(`${p.disposition} · interaction saved to ${wrap.call.h.short}${p.followUp !== 'None' ? ` · task: ${p.followUp}` : ''}`)
    setWrap(null)
    const next = pending ?? 'available'
    setPending(null)
    changeState(next)
    if (next !== 'available') toast.info(`Pending state applied: ${STATE_META[next].label}`)
  }

  const pickState = (s: AgentState) => {
    setStateOpen(false)
    if (call || wrap || ring) { setPending(s); toast.info(`${STATE_META[s].label} will apply after this contact`); return }
    changeState(s)
    toast.info(s === 'available' ? 'Available · calls from your queues will ring here' : `${STATE_META[s].label} · inbound calls will skip you`)
  }

  const simulate = (sc?: Scenario) => {
    setSimOpen(false)
    const s = sc ?? SCENARIOS[nextSc.current++ % SCENARIOS.length]
    startRing(s)
  }

  const activeH = call?.h.id ?? wrap?.call.h.id ?? ring?.sc.hospitalId
  const timeInState = Math.floor((Date.now() - st.since) / 1000)
  const waiting = queues.filter((q) => q.skills.some((s) => skills.includes(s.skill))).reduce((s, q) => s + q.waiting, 0)

  return (
    <div>
      <PageHeader
        eyebrow="Second Option Health · Contact centre"
        title="Agent desk"
        subtitle="One softphone for every hospital in the network. Each call arrives with the dialled hospital's name, greeting, playbook and patient record."
        actions={<>
          <Button variant="secondary" icon={<CalendarPlus className="size-4" />} onClick={() => nav('/app/cc-bookings')}>Book for any hospital</Button>
          <div ref={simRef} className="relative">
            <Button icon={<PhoneIncoming className="size-4" />} onClick={() => setSimOpen((o) => !o)}>Simulate incoming call <ChevronDown className="size-4 -mr-1" /></Button>
            <Dropdown anchor={simRef} open={simOpen} onClose={() => setSimOpen(false)} className="w-[min(340px,calc(100vw-32px))]">
              <div className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">Live hospitals</div>
              {SCENARIOS.map((s) => (
                <button key={s.id} type="button" onClick={() => simulate(s)} className="w-full text-left px-3 py-2 rounded-xl hover:bg-stone-50 cursor-pointer">
                  <HospitalTag id={s.hospitalId} /><div className="text-[12px] text-muted mt-0.5">{s.reasonText} · {s.language}</div>
                </button>
              ))}
              <div className="px-3 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">Not routed to agents</div>
              {SPECIAL_DIALS.map((d) => (
                <button key={d.hospitalId} type="button" onClick={() => { setSimOpen(false); toast.info(`${hospitalById(d.hospitalId)!.did}: ${d.outcome}`) }} className="w-full text-left px-3 py-2 rounded-xl hover:bg-stone-50 cursor-pointer">
                  <HospitalTag id={d.hospitalId} /><div className="text-[12px] text-muted mt-0.5">{hospitalById(d.hospitalId)!.status === 'onboarding' ? 'Number porting in progress' : 'Suspended · closure message'}</div>
                </button>
              ))}
            </Dropdown>
          </div>
        </>}
      />

      {/* agent state bar */}
      <Card className="mb-5 overflow-hidden animate-fade-up !border-0">
        <div className="bg-panel-2 text-white grain relative p-4 sm:p-5 flex flex-wrap items-center gap-x-6 gap-y-4">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={agent} size={42} ring />
            <div className="min-w-0">
              <div className="font-semibold leading-tight">{agent}</div>
              <div className="text-[12px] text-white/60 flex items-center gap-1.5"><Wifi className="size-3 text-emerald-400" /> Ext 2041 · WebRTC softphone · 38 ms</div>
            </div>
          </div>
          <div ref={stateRef} className="relative">
            <button type="button" onClick={() => setStateOpen((o) => !o)} className="h-11 pl-3 pr-2.5 rounded-xl bg-white/10 hover:bg-white/15 inline-flex items-center gap-2.5 cursor-pointer">
              <span className={cn('size-2.5 rounded-full', STATE_META[st.state].dot)} />
              <span className="text-left">
                <span className="block text-[14px] font-semibold leading-tight">{st.reason ?? STATE_META[st.state].label}</span>
                <span className="block text-[11.5px] text-white/60 tabular-nums">{wrap ? (wrap.left >= 0 ? `ACW ${mmss(wrap.left)} left` : `ACW overrun +${mmss(-wrap.left)}`) : `${mmss(timeInState)} in state`}{pending && ` · next: ${STATE_META[pending].label}`}</span>
              </span>
              <ChevronDown className="size-4 text-white/60" />
            </button>
            <Dropdown anchor={stateRef} align="left" open={stateOpen} onClose={() => setStateOpen(false)} className="w-64 text-ink">
              {([['available', <Radio key="a" />], ['break', <Coffee key="b" />], ['training', <GraduationCap key="t" />]] as const).map(([s, icon]) => (
                <button key={s} type="button" onClick={() => pickState(s)} className={cn('w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-sm hover:bg-stone-50 cursor-pointer [&>svg]:size-4 [&>svg]:text-muted', st.state === s && 'bg-stone-50')}>
                  {icon}<span className="flex-1">{STATE_META[s].label}</span><span className={cn('size-2 rounded-full', STATE_META[s].dot)} />{st.state === s && <Check className="size-4 text-brand" />}
                </button>
              ))}
              <div className="px-3 py-2 text-[11.5px] text-muted border-t border-line mt-1">On call and After-call work are set by the system.</div>
            </Dropdown>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['available', 'on-call', 'acw', 'break', 'training'] as AgentState[]).map((s) => (
              <span key={s} className={cn('h-7 px-2.5 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5', (st.state === s || (s === 'on-call' && st.state === 'ringing')) ? 'bg-white text-panel' : 'text-white/60')}>
                <span className={cn('size-1.5 rounded-full', STATE_META[s].dot)} />{STATE_META[s].label}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <div className="hidden 2xl:flex flex-wrap gap-1 max-w-[320px] justify-end">{skills.map((s) => <span key={s} className="text-[11px] px-1.5 py-0.5 rounded bg-white/10 text-white/80">{s}</span>)}</div>
            <Button size="sm" variant="secondary" icon={<ListChecks className="size-3.5" />} onClick={() => setQOpen(true)}>Queues · {skills.length}</Button>
          </div>
        </div>
      </Card>

      <VipConsultationOrdersQueue compact className="mb-5" />

      <div className="grid xl:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
        <div className="min-w-0">
          {desk.loading ? (
            <Card className="p-6 space-y-4"><Skeleton className="h-8 w-1/3" /><Skeleton className="h-40" /><Skeleton className="h-24" /></Card>
          ) : ring ? (
            <RingCard ring={ring} agent={agent} onAccept={accept} onDecline={decline} />
          ) : call ? (
            <OnCall call={call} setCall={setCall} agent={agent} onEnd={endCall} />
          ) : wrap ? (
            <WrapUp call={wrap.call} endedAt={wrap.endedAt} acwLeft={wrap.left} onExtend={() => setWrap((w) => (w ? { ...w, left: w.left + 30 } : w))} onDone={finishWrap} />
          ) : (
            <IdlePanel state={st.state} waiting={waiting} skills={skills} onDial={(hid, num) => dialOut(hid, num, 'Outbound call')} />
          )}
        </div>
        <div className="space-y-5 min-w-0">
          <HospitalReference hospitalId={activeH ?? refH} locked={!!(call || wrap || ring)} onChange={setRefH} />
          <WorkPanels loading={desk.loading} queues={queues} skills={skills} callbacks={callbacks} chats={chats} setChats={(f) => setChats(f)} stats={stats} activeHospital={activeH}
            busy={!!(call || wrap || ring)} onCallback={(cb) => dialOut(cb.hospitalId, cb.phone, cb.reason, cb.name, cb.id)} />
        </div>
      </div>

      {st.state === 'break' && !call && !wrap && !ring && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 bg-panel text-white rounded-2xl shadow-pop px-4 py-2.5 flex items-center gap-3 text-sm animate-fade-up max-w-[calc(100vw-32px)]">
          <PhoneOff className="size-4 text-amber-300 shrink-0" /><span className="truncate">{st.reason ?? 'On break'} · {mmss(timeInState)}</span>
          <Button size="sm" onClick={() => pickState('available')} icon={<Headset className="size-3.5" />}>Go Available</Button>
        </div>
      )}
      <QueueLoginModal open={qOpen} onClose={() => setQOpen(false)} value={skills} onSave={(s) => { setSkills(s); toast.success(`Logged into ${s.length} queues`) }} />
    </div>
  )
}
