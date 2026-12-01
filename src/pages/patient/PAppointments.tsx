import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BellRing, Building2, CalendarDays, CalendarPlus, CalendarX2, Clock, FileText, Headset, MapPin, MessageSquareText, Navigation, Pill, Receipt, RefreshCw, ShieldCheck,
  Star, Stethoscope, Video, XCircle,
} from '../../components/icons'
import { Avatar, Badge, Button, Card, EmptyState, Field, Modal, PageHeader, Select, Skeleton, SkeletonRows, StatusBadge, Tabs, Textarea } from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import { api } from '../../lib/api'
import { useAction, useAsync } from '../../lib/hooks'
import { cn, fmtDate, fmtDay, fmtTime, money } from '../../lib/utils'
import { at, type Appointment, type Provider } from '../../lib/data'
import { addToCalendar, cancelPolicy, memberAppointments, pidOf, submitFeedback, updateAppt } from '../../lib/mock/portal1'
import { useHospitalOps, type ConsultationOrder } from '../../lib/mock/hospitalOps'
import { Mounted } from '../../components/motion'
import { patientJoinWaitlist, patientLeaveWaitlist, patientRespond, usePatientAppt } from '../../lib/mock/apptOps'
import { CheckCircle2, Hourglass } from '../../components/icons'
import { useToast } from '../../lib/hooks'

type Tab = 'upcoming' | 'past' | 'cancelled'
const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString()
const joinable = (a: Appointment) => a.mode === 'video' && isToday(a.start) && a.status !== 'completed' && a.status !== 'cancelled' && Date.now() > new Date(a.start).getTime() - 60 * 60000
const dirUrl = (q: string) => `https://www.google.com/maps/search/${encodeURIComponent(q)}`

export default function PAppointments() {
  const nav = useNavigate()
  const { member } = usePortalMember()
  const pid = pidOf(member)
  const ops = useHospitalOps()
  const [tab, setTab] = useState<Tab>('upcoming')
  const appts = useAsync(() => memberAppointments(pid), [pid, ops.consultOrders.length])
  const provs = useAsync(() => api.providers(), [])
  const pm = useMemo(() => Object.fromEntries((provs.data ?? []).map((p) => [p.id, p])), [provs.data])

  const myPendingOrders = useMemo(
    () => ops.consultOrders.filter((o) => (o.patientId === pid || o.patientName === member.name) && o.status === 'pending-slot'),
    [ops.consultOrders, pid, member.name],
  )

  const [resched, setResched] = useState<Appointment | null>(null)
  const [cancel, setCancel] = useState<Appointment | null>(null)
  const [notes, setNotes] = useState<{ a: Appointment; kind: 'notes' | 'rx' | 'invoice' } | null>(null)
  const [feedback, setFeedback] = useState<Appointment | null>(null)
  const [rated, setRated] = useState<Record<string, number>>({})

  const startOfToday = new Date(new Date().toDateString()).getTime()
  const groups = useMemo(() => {
    const all = appts.data ?? []
    return {
      upcoming: all.filter((a) => a.status !== 'cancelled' && a.status !== 'completed' && new Date(a.start).getTime() >= startOfToday),
      past: all.filter((a) => a.status === 'completed' || (a.status !== 'cancelled' && new Date(a.start).getTime() < startOfToday)).reverse(),
      cancelled: all.filter((a) => a.status === 'cancelled').reverse(),
    }
  }, [appts.data, startOfToday])
  const list = groups[tab]
  const patch = (a: Appointment) => appts.setData((x) => x?.map((y) => (y.id === a.id ? a : y)))
  const first = member.name.split(' ')[0]

  // Today's visit is already live, so confirmation and the waiting list apply to the next one after it.
  const nextToConfirm = groups.upcoming.find((a) => !isToday(a.start))
  return (
    <div>
      <PageHeader eyebrow="My visits" title={member.relation === 'Self' ? 'Appointments' : `${first}'s appointments`} subtitle="Join video visits, reschedule in a tap and find every summary, prescription and receipt in one place." actions={<Button onClick={() => nav('/portal/find')} icon={<CalendarPlus className="size-4" />}>Book a visit</Button>} />

      {ops.preAlert.enabled && (
        <Card className="mb-4 px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-brand-50/50 border-brand-200/70">
          <div className="flex items-center gap-2.5 text-[13px] text-ink/85">
            <span className="size-8 rounded-lg bg-brand text-white grid place-items-center shrink-0"><BellRing className="size-4" /></span>
            <span>
              <b className="text-ink">{ops.preAlert.leadMinutes}-minute pre-visit alert active</b> — automatic reminder via{' '}
              {[ops.preAlert.channels.whatsapp && 'WhatsApp', ops.preAlert.channels.sms && 'SMS', ops.preAlert.channels.push && 'App push', ops.preAlert.channels.email && 'Email'].filter(Boolean).join(' & ')}
              {ops.preAlert.secondaryReminderHours > 0 && ` (+ ${ops.preAlert.secondaryReminderHours}h advance notice)`}.
            </span>
          </div>
          <Badge tone="brand">{ops.preAlert.leadMinutes}m pre-alert</Badge>
        </Card>
      )}

      <Tabs<Tab> className="mb-5" value={tab} onChange={setTab} tabs={[{ id: 'upcoming', label: 'Upcoming', count: groups.upcoming.length + myPendingOrders.length }, { id: 'past', label: 'Past', count: groups.past.length }, { id: 'cancelled', label: 'Cancelled', count: groups.cancelled.length }]} />

      {tab === 'upcoming' && nextToConfirm && pm[nextToConfirm.providerId] && (
        <div className="grid md:grid-cols-2 gap-4 mb-4">
          <ConfirmCard a={nextToConfirm} p={pm[nextToConfirm.providerId]} onResched={() => setResched(nextToConfirm)} onCancel={() => setCancel(nextToConfirm)} />
          <WaitlistCard p={pm[nextToConfirm.providerId]} a={nextToConfirm} />
        </div>
      )}

      {tab === 'upcoming' && myPendingOrders.length > 0 && (
        <div className="space-y-3 mb-4">
          {myPendingOrders.map((ord) => (
            <OrderPendingCard key={ord.id} ord={ord} />
          ))}
        </div>
      )}

      {appts.loading || provs.loading ? (
        <div className="space-y-4">{Array.from({ length: 3 }).map((_, i) => <Card key={i} className="p-5"><div className="flex gap-4"><Skeleton className="size-16 rounded-2xl" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-3 w-1/2" /><Skeleton className="h-9 w-2/3" /></div></div></Card>)}</div>
      ) : list.length === 0 && !(tab === 'upcoming' && myPendingOrders.length > 0) ? (
        <Card>
          <EmptyState icon={tab === 'cancelled' ? <CalendarX2 /> : <CalendarDays />} title={tab === 'upcoming' ? 'No upcoming appointments' : tab === 'past' ? 'No past visits yet' : 'No cancelled appointments'}
            body={tab === 'upcoming' ? `Book a video, in-clinic or text consultation${member.relation !== 'Self' ? ` for ${first}` : ''} — many specialists have slots today.` : undefined}
            action={tab === 'upcoming' ? <Button onClick={() => nav('/portal/find')} icon={<Stethoscope className="size-4" />}>Find care</Button> : undefined} />
        </Card>
      ) : (
        <div className="space-y-4">
          {list.map((a, i) => {
            const p = pm[a.providerId]
            if (!p) return null
            return tab === 'past'
              ? <PastCard key={a.id} a={a} p={p} i={i} rating={rated[a.id]} onDoc={(kind) => setNotes({ a, kind })} onFeedback={() => setFeedback(a)} onRebook={() => nav(`/portal/providers/${p.id}`)} />
              : <UpcomingCard key={a.id} a={a} p={p} i={i} cancelled={tab === 'cancelled'} onJoin={() => nav(`/portal/consult/${a.id}`)} onResched={() => setResched(a)} onCancel={() => setCancel(a)} onRebook={() => nav(`/portal/providers/${p.id}`)} />
          })}
        </div>
      )}

      <Mounted value={resched}>{(resched, isOpen) => <RescheduleModal open={isOpen} a={resched} p={pm[resched.providerId]} onClose={() => setResched(null)} onDone={(a) => { patch(a); setResched(null) }} />}</Mounted>
      <Mounted value={cancel}>{(cancel, isOpen) => <CancelModal open={isOpen} a={cancel} p={pm[cancel.providerId]} onClose={() => setCancel(null)} onDone={(a) => { patch(a); setCancel(null); setTab('cancelled') }} />}</Mounted>
      <Mounted value={notes}>{(notes, isOpen) => <DocModal open={isOpen} a={notes.a} p={pm[notes.a.providerId]} kind={notes.kind} pid={pid} onClose={() => setNotes(null)} />}</Mounted>
      <Mounted value={feedback}>{(feedback, isOpen) => <FeedbackModal open={isOpen} a={feedback} p={pm[feedback.providerId]} onClose={() => setFeedback(null)} onDone={(n) => { setRated((r) => ({ ...r, [feedback.id]: n })); setFeedback(null) }} />}</Mounted>
    </div>
  )
}

// ---- Reminder confirmation and waiting list (SRS 3.26) ----
/** "today" / "tomorrow" read naturally mid-sentence; other days keep their date. */
const dayWord = (iso: string) => { const d = fmtDay(iso); return /^(today|tomorrow|yesterday)$/i.test(d) ? d.toLowerCase() : d }
const drShort = (name: string) => { const w = name.split(' '); return w[0].startsWith('Dr') ? `${w[0]} ${w[w.length - 1]}` : w[0] }

function ConfirmCard({ a, p, onResched, onCancel }: { a: Appointment; p: Provider; onResched: () => void; onCancel: () => void }) {
  const st = usePatientAppt()
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const r = st.confirmed[a.id]
  const when = `${dayWord(a.start)} at ${fmtTime(a.start)}`
  return (
    <Card className="p-4 flex flex-col">
      <div className="flex items-center gap-2 text-[12px] text-muted"><BellRing className="size-3.5" /> Reminder · sent on WhatsApp and in the app</div>
      <div className="mt-2 text-[14px]"><b className="font-semibold">{p.name}</b> {when} · {a.mode === 'video' ? 'video visit' : a.mode === 'text' ? 'text consult' : 'in clinic'}</div>
      {r === 'confirmed' ? (
        <div className="mt-auto pt-3 flex items-center gap-2 text-[13px] text-emerald-700"><CheckCircle2 className="size-4" /> You confirmed. See you {when}.</div>
      ) : (
        <>
          <p className="text-[12.5px] text-muted mt-0.5">Can you make it? If not, cancelling now gives your slot to someone on the waiting list.</p>
          <div className="mt-auto pt-3 flex flex-wrap gap-2">
            <Button size="sm" loading={busy} onClick={async () => { setBusy(true); await patientRespond(a.id, 'confirmed'); setBusy(false); toast.success('Thanks — your clinic has been told you are coming') }}>Yes, I’ll be there</Button>
            <Button size="sm" variant="secondary" onClick={onResched}>Change time</Button>
            <Button size="sm" variant="ghost" onClick={() => { patientRespond(a.id, 'cancelled'); onCancel() }}>Can’t make it</Button>
          </div>
        </>
      )}
    </Card>
  )
}
function WaitlistCard({ a, p }: { a: Appointment; p: Provider }) {
  const st = usePatientAppt()
  const toast = useToast()
  const [win, setWin] = useState('Any time this week')
  const [busy, setBusy] = useState(false)
  const w = st.waitlist
  return (
    <Card className="p-4 flex flex-col">
      <div className="flex items-center gap-2 text-[12px] text-muted"><Hourglass className="size-3.5" /> Waiting list</div>
      {w ? (
        <>
          <div className="mt-2 text-[14px]">You’re on the list for an earlier slot with <b className="font-semibold">{p.name}</b></div>
          <p className="text-[12.5px] text-muted mt-0.5">{w.window}. If a slot opens we’ll send it on WhatsApp — you’ll have 15 minutes to accept. Your current booking stays until then.</p>
          <div className="mt-auto pt-3"><Button size="sm" variant="ghost" onClick={async () => { await patientLeaveWaitlist(); toast.info('Removed from the waiting list') }}>Leave waiting list</Button></div>
        </>
      ) : (
        <>
          <div className="mt-2 text-[14px]">Want to see {drShort(p.name)} sooner than {dayWord(a.start)}?</div>
          <p className="text-[12.5px] text-muted mt-0.5">Join the waiting list and we’ll offer you the first cancellation that suits you.</p>
          <div className="mt-auto pt-3 flex flex-wrap gap-2">
            <Select value={win} onChange={(e) => setWin(e.target.value)} className="h-8 text-[13px] w-auto">{['Any time this week', 'Weekday mornings', 'Weekday evenings', 'Today only'].map((x) => <option key={x}>{x}</option>)}</Select>
            <Button size="sm" variant="secondary" loading={busy} onClick={async () => { setBusy(true); await patientJoinWaitlist(p.id, win); setBusy(false); toast.success(`You’re on ${drShort(p.name)}’s waiting list`) }}>Join</Button>
          </div>
        </>
      )}
    </Card>
  )
}

function OrderPendingCard({ ord }: { ord: ConsultationOrder }) {
  const prefIso = at(ord.preferredDayOffset, '12:00')
  return (
    <Card className="p-5 border-amber-200 bg-amber-50/40 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <span className="size-12 rounded-2xl bg-amber-100 text-amber-800 grid place-items-center shrink-0">
          <Headset className="size-6" />
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[15px]">Consultation Order · {ord.orderRef}</span>
            <Badge tone="warning" dot>Awaiting call-centre slot</Badge>
            <Badge>{ord.mode === 'video' ? 'Video' : 'In-clinic'}</Badge>
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-[13.5px]">
            <Avatar name={ord.providerName} size={24} />
            <span className="font-medium">{ord.providerName}</span>
            <span className="text-muted">· {ord.specialty}</span>
          </div>
          <div className="mt-1 text-[12.5px] text-muted">
            Preferred: <b className="text-ink">{fmtDay(prefIso)} · {ord.preferredWindow}</b> · {ord.reason}
          </div>
        </div>
        <div className="text-left sm:text-right shrink-0">
          <div className="text-[13.5px] font-semibold tabular-nums">{money(ord.fee)}</div>
          <div className="text-[11.5px] text-muted">{ord.paid ? 'Paid · Priority queue' : 'Pay at clinic'}</div>
        </div>
      </div>
    </Card>
  )
}

function DateBlock({ iso, dim }: { iso: string; dim?: boolean }) {
  const d = new Date(iso)
  return (
    <div className={cn('w-16 shrink-0 rounded-2xl text-center py-2.5 border', dim ? 'bg-stone-50 border-line text-muted' : isToday(iso) ? 'bg-brand text-white border-brand' : 'bg-brand-50 border-brand-100 text-brand-700')}>
      <div className="text-[11px] font-semibold uppercase tracking-wider opacity-80">{d.toLocaleDateString('en-GB', { month: 'short' })}</div>
      <div className="font-display text-[26px] font-semibold leading-none mt-0.5">{d.getDate()}</div>
      <div className="text-[11px] font-medium opacity-80 mt-0.5">{d.toLocaleDateString('en-GB', { weekday: 'short' })}</div>
    </div>
  )
}
const ModeBadge = ({ a }: { a: Appointment }) => a.mode === 'video' ? <Badge tone="brand"><Video className="size-3" />Video</Badge> : a.mode === 'text' ? <Badge tone="info"><MessageSquareText className="size-3" />Text</Badge> : <Badge><MapPin className="size-3" />In-person</Badge>

function UpcomingCard({ a, p, i, cancelled, onJoin, onResched, onCancel, onRebook }: { a: Appointment; p: Provider; i: number; cancelled: boolean; onJoin: () => void; onResched: () => void; onCancel: () => void; onRebook: () => void }) {
  const canJoin = joinable(a)
  return (
    <Card className={cn('overflow-hidden animate-fade-up', canJoin && 'ring-2 ring-brand/40')} style={{ animationDelay: `${i * 50}ms` }}>
      {canJoin && <div className="px-5 py-2 bg-brand text-white text-[13px] font-medium flex items-center gap-2"><span className="size-2 rounded-full bg-white animate-pulse" />Your video visit is open — {a.status === 'waiting' ? 'the doctor is ready to admit you' : 'join a few minutes early to test your device'}</div>}
      <div className={cn('grid gap-0', a.mode === 'in-person' && !cancelled && 'md:grid-cols-[1fr_280px]')}>
        <div className="p-5 flex gap-4">
          <DateBlock iso={a.start} dim={cancelled} />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn('font-semibold text-[15px]', cancelled && 'line-through text-muted')}>{fmtDay(a.start)} · {fmtTime(a.start)}</span>
              <ModeBadge a={a} />
              <StatusBadge status={a.status} />
            </div>
            <div className="mt-3 flex items-center gap-3">
              <Avatar name={p.name} size={40} online={p.online} />
              <div className="min-w-0"><div className="font-medium text-[14px] truncate">{p.name}</div><div className="text-[12.5px] text-muted truncate">{p.specialty}</div></div>
            </div>
            <div className="mt-3 text-[13px] text-ink/75"><span className="text-muted">Reason:</span> {a.reason}</div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted">
              <span className="inline-flex items-center gap-1"><Clock className="size-3.5" />{a.duration} min</span>
              <span className="inline-flex items-center gap-1">{a.mode === 'video' ? <Video className="size-3.5" /> : <Building2 className="size-3.5" />}{a.mode === 'video' ? 'Secure video · Meridian app' : p.location}</span>
              <span className="inline-flex items-center gap-1"><Receipt className="size-3.5" />{money(a.fee)} · {a.paid ? 'Paid' : 'Pay at clinic'}</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {cancelled ? (
                <Button size="sm" onClick={onRebook} icon={<RefreshCw className="size-3.5" />}>Book again</Button>
              ) : (
                <>
                  {a.mode === 'video' && <Button size="sm" disabled={!canJoin} onClick={onJoin} icon={<Video className="size-3.5" />} title={canJoin ? 'Join video visit' : 'Opens 60 minutes before your visit'}>{canJoin ? 'Join now' : 'Join (opens 1h before)'}</Button>}
                  {a.mode === 'in-person' && <Button size="sm" onClick={() => window.open(dirUrl(p.location), '_blank', 'noopener')} icon={<Navigation className="size-3.5" />}>Directions</Button>}
                  <Button size="sm" variant="secondary" onClick={onResched} icon={<RefreshCw className="size-3.5" />}>Reschedule</Button>
                  <Button size="sm" variant="secondary" icon={<CalendarPlus className="size-3.5" />} onClick={() => addToCalendar({ title: `${a.service} — ${p.name}`, start: a.start, minutes: a.duration, location: a.mode === 'video' ? 'Meridian app · video visit' : p.location, description: a.reason })}>Add to calendar</Button>
                  <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={onCancel} icon={<XCircle className="size-3.5" />}>Cancel</Button>
                </>
              )}
            </div>
          </div>
        </div>
        {a.mode === 'in-person' && !cancelled && <MapPanel location={p.location} />}
      </div>
    </Card>
  )
}

function MapPanel({ location }: { location: string }) {
  return (
    <button onClick={() => window.open(dirUrl(location), '_blank', 'noopener')} className="relative min-h-[180px] bg-[var(--map-bg)] overflow-hidden border-t md:border-t-0 md:border-l border-line cursor-pointer group">
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 280 200" preserveAspectRatio="xMidYMid slice">
        <path d="M-10 160 C 70 110, 150 170, 300 60" stroke="var(--map-water)" strokeWidth="20" fill="none" />
        {[40, 95, 150].map((y) => <path key={y} d={`M0 ${y} L280 ${y - 18}`} stroke="var(--map-road)" strokeWidth="6" />)}
        {[50, 130, 210].map((x) => <path key={x} d={`M${x} 0 L${x - 30} 200`} stroke="var(--map-road)" strokeWidth="5" />)}
        <rect x="140" y="56" width="44" height="26" rx="5" fill="var(--map-block)" />
        <rect x="40" y="110" width="52" height="24" rx="5" fill="var(--map-block)" />
        <path d="M60 175 Q 110 130 140 100" stroke="var(--brand)" strokeWidth="3" strokeDasharray="6 5" fill="none" />
        <circle cx="60" cy="175" r="6" fill="var(--map-pin)" stroke="var(--brand)" strokeWidth="3" />
      </svg>
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[80%] transition-transform group-hover:-translate-y-[90%]">
        <span className="relative grid place-items-center size-10 rounded-full rounded-br-none rotate-45 bg-brand shadow-pop"><Building2 className="size-4 text-white -rotate-45" /></span>
      </div>
      <div className="absolute bottom-3 inset-x-3 rounded-xl bg-surface/95 backdrop-blur shadow-card px-3 py-2 text-left">
        <div className="text-[12.5px] font-semibold truncate">{location}</div>
        <div className="text-[11.5px] text-muted flex items-center gap-1"><Navigation className="size-3" />14 min drive · parking at Gate 2</div>
      </div>
    </button>
  )
}

function PastCard({ a, p, i, rating, onDoc, onFeedback, onRebook }: { a: Appointment; p: Provider; i: number; rating?: number; onDoc: (k: 'notes' | 'rx' | 'invoice') => void; onFeedback: () => void; onRebook: () => void }) {
  return (
    <Card className="p-5 animate-fade-up" style={{ animationDelay: `${i * 50}ms` }}>
      <div className="flex gap-4">
        <DateBlock iso={a.start} dim />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[15px]">{a.reason}</span>
            <ModeBadge a={a} />
            <StatusBadge status={a.status} />
          </div>
          <div className="mt-2 flex items-center gap-2.5 text-[13px]">
            <Avatar name={p.name} size={28} />
            <span className="font-medium">{p.name}</span><span className="text-muted">· {p.specialty}</span>
          </div>
          <div className="text-[12.5px] text-muted mt-1">{fmtDate(a.start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {fmtTime(a.start)}</div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={<FileText className="size-3.5" />} onClick={() => onDoc('notes')}>Visit notes</Button>
            <Button size="sm" variant="secondary" icon={<Pill className="size-3.5" />} onClick={() => onDoc('rx')}>Prescription</Button>
            <Button size="sm" variant="secondary" icon={<Receipt className="size-3.5" />} onClick={() => onDoc('invoice')}>Invoice</Button>
            {rating ? (
              <span className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-amber-50 text-amber-800 text-[13px] font-medium">{Array.from({ length: rating }).map((_, k) => <Star key={k} className="size-3.5 fill-amber-400 text-amber-400" />)} Thanks!</span>
            ) : (
              <Button size="sm" variant="outline" icon={<Star className="size-3.5" />} onClick={onFeedback}>Leave feedback</Button>
            )}
            <Button size="sm" variant="ghost" icon={<RefreshCw className="size-3.5" />} onClick={onRebook}>Book follow-up</Button>
          </div>
        </div>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
function RescheduleModal({ open, a, p, onClose, onDone }: { open: boolean; a: Appointment; p?: Provider; onClose: () => void; onDone: (a: Appointment) => void }) {
  const [day, setDay] = useState(1)
  const [slot, setSlot] = useState('')
  const slots = useAsync(() => api.slots(a.providerId, day), [day])
  const [save, saving] = useAction(() => updateAppt(a.id, { start: at(day, slot), status: 'scheduled' }), { success: (r) => `Rescheduled to ${fmtDay(r.start)}, ${fmtTime(r.start)} — new link sent by SMS` })
  const nowHHMM = new Date().toTimeString().slice(0, 5)
  return (
    <Modal open={open} onClose={onClose} title="Reschedule appointment" subtitle={`${p?.name ?? ''} · currently ${fmtDay(a.start)}, ${fmtTime(a.start)}`} size="md"
      footer={<><Button variant="ghost" onClick={onClose}>Keep current time</Button><Button disabled={!slot} loading={saving} onClick={async () => onDone(await save())}>Confirm new time</Button></>}>
      <div className="flex gap-2 overflow-x-auto scroll-thin pb-2">
        {Array.from({ length: 14 }, (_, i) => i).map((i) => {
          const d = new Date(at(i, '12:00'))
          return (
            <button key={i} onClick={() => { setDay(i); setSlot('') }} className={cn('shrink-0 w-14 py-2 rounded-xl border text-center transition cursor-pointer', day === i ? 'bg-panel border-panel text-white' : 'border-line hover:border-stone-300')}>
              <div className={cn('text-[11px]', day === i ? 'text-white' : 'text-muted')}>{i === 0 ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short' })}</div>
              <div className="text-[17px] font-semibold">{d.getDate()}</div>
            </button>
          )
        })}
      </div>
      <div className="mt-4 grid grid-cols-3 sm:grid-cols-4 gap-2">
        {slots.loading ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10 rounded-xl" />) : (slots.data ?? []).map((s) => {
          const ok = s.available && !(day === 0 && s.time <= nowHHMM)
          return <button key={s.time} disabled={!ok} onClick={() => setSlot(s.time)} className={cn('h-10 rounded-xl text-[13px] font-medium border transition cursor-pointer tabular-nums', slot === s.time ? 'bg-brand text-white border-brand' : ok ? 'border-line hover:border-brand hover:text-brand' : 'bg-stone-50 border-transparent text-stone-500 line-through cursor-not-allowed')}>{fmtTime(at(0, s.time))}</button>
        })}
      </div>
      <p className="mt-4 text-[12.5px] text-muted flex gap-1.5"><ShieldCheck className="size-3.5 text-emerald-600 shrink-0 mt-0.5" />Rescheduling is free. Your payment carries over to the new time.</p>
    </Modal>
  )
}

const REASONS = ['Feeling better — no longer needed', 'Schedule conflict', 'Want to see a different doctor', 'Booked by mistake', 'Financial reasons', 'Other']
function CancelModal({ open, a, p, onClose, onDone }: { open: boolean; a: Appointment; p?: Provider; onClose: () => void; onDone: (a: Appointment) => void }) {
  const [reason, setReason] = useState(REASONS[1])
  const [note, setNote] = useState('')
  const policy = useAsync(() => cancelPolicy(a), [a.id])
  const [run, running] = useAction(() => updateAppt(a.id, { status: 'cancelled' }), { success: () => (policy.data?.refundPct ? `Appointment cancelled · ${money((a.fee * policy.data.refundPct) / 100)} refund initiated` : 'Appointment cancelled') })
  return (
    <Modal open={open} onClose={onClose} title="Cancel appointment?" subtitle={`${p?.name ?? ''} · ${fmtDay(a.start)}, ${fmtTime(a.start)}`} size="sm"
      footer={<><Button variant="ghost" onClick={onClose}>Keep appointment</Button><Button variant="danger" loading={running} onClick={async () => onDone(await run())}>Cancel appointment</Button></>}>
      <div className="space-y-4">
        <Field label="Reason for cancelling"><Select value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</Select></Field>
        {reason === 'Other' && <Field label="Tell us more"><Textarea value={note} onChange={(e) => setNote(e.target.value)} className="min-h-[70px]" /></Field>}
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-[13px] text-amber-900">
          <div className="font-semibold mb-1 flex items-center gap-1.5"><Receipt className="size-4" />Refund policy</div>
          {policy.loading ? <Skeleton className="h-8" /> : <p className="leading-relaxed">{policy.data?.text}</p>}
          {a.paid && policy.data && policy.data.refundPct > 0 && <p className="mt-2 font-medium">Refund: {money((a.fee * policy.data.refundPct) / 100)}</p>}
        </div>
        <p className="text-[12.5px] text-muted">Would a different time work better? You can reschedule for free instead.</p>
      </div>
    </Modal>
  )
}

function DocModal({ open, a, p, kind, pid, onClose }: { open: boolean; a: Appointment; p?: Provider; kind: 'notes' | 'rx' | 'invoice'; pid: string; onClose: () => void }) {
  const recs = useAsync(() => api.patientRecords(pid), [pid])
  const note = recs.data?.notes.find((n) => n.provider === a.providerId && n.soap) ?? recs.data?.notes.find((n) => n.soap)
  const rx = recs.data?.prescriptions[0]
  const title = kind === 'notes' ? 'Visit summary' : kind === 'rx' ? 'Prescription' : 'Invoice'
  const discount = Math.round(a.fee * 0.2)
  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={`${p?.name ?? ''} · ${fmtDate(a.start)}`} size="lg"
      footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button variant="secondary" onClick={() => window.print()}>Print / save PDF</Button></>}>
      {recs.loading ? <SkeletonRows rows={4} /> : kind === 'notes' ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2"><Badge tone="success" dot>Signed by clinician</Badge><span className="text-[12.5px] text-muted">{a.reason}</span></div>
          {note?.soap ? (
            [['What you told us', note.soap.S], ['What we found', note.soap.O], ['Our assessment', note.soap.A], ['Your plan', note.soap.P]].map(([h, t]) => (
              <div key={h} className="rounded-xl border border-line p-4"><div className="text-[12px] font-semibold uppercase tracking-wider text-brand">{h}</div><p className="text-[14px] mt-1.5 leading-relaxed text-ink/85">{t}</p></div>
            ))
          ) : <p className="text-sm text-muted">Summary is being finalised by your clinician.</p>}
        </div>
      ) : kind === 'rx' ? (
        <div>
          <div className="rounded-xl bg-stone-50 border border-line p-4 flex items-center justify-between text-[13px]"><span><b>Rx ID:</b> {rx?.id.toUpperCase()}-{a.id.toUpperCase()}</span><Badge tone="success">Valid · e-prescription</Badge></div>
          <div className="mt-3 divide-y divide-line">
            {(rx?.items ?? []).map((it) => (
              <div key={it.drug} className="py-3 flex items-start gap-3">
                <span className="size-9 rounded-xl bg-emerald-50 text-emerald-600 grid place-items-center shrink-0"><Pill className="size-4" /></span>
                <div className="flex-1"><div className="font-medium text-[14px]">{it.drug} {it.strength}</div><div className="text-[12.5px] text-muted">{it.dose} · {it.freq} · {it.duration}</div></div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="text-[14px]">
          <div className="flex justify-between text-[13px] text-muted"><span>Invoice INV-{a.id.toUpperCase()}</span><span>{fmtDate(a.start)}</span></div>
          <div className="mt-4 space-y-2">
            <div className="flex justify-between"><span>{a.service} — {p?.name}</span><span className="tabular-nums">{money(a.fee)}</span></div>
            <div className="flex justify-between text-emerald-700"><span>Membership benefit</span><span className="tabular-nums">− {money(discount)}</span></div>
            <div className="flex justify-between pt-3 border-t border-line font-semibold"><span>Total paid</span><span className="tabular-nums">{money(a.fee - discount)}</span></div>
          </div>
          <div className="mt-4 text-[12.5px] text-muted">Paid via Card •• 4021 · Stripe · Receipt emailed to you</div>
        </div>
      )}
    </Modal>
  )
}

function FeedbackModal({ open, a, p, onClose, onDone }: { open: boolean; a: Appointment; p?: Provider; onClose: () => void; onDone: (n: number) => void }) {
  const [stars, setStars] = useState(0)
  const [hover, setHover] = useState(0)
  const [comment, setComment] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [send, sending] = useAction(() => submitFeedback(a.id, stars, comment), { success: 'Thank you — your feedback helps us improve care' })
  const labels = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']
  return (
    <Modal open={open} onClose={onClose} title="How was your visit?" subtitle={`${p?.name ?? ''} · ${fmtDate(a.start)}`} size="sm"
      footer={<><Button variant="ghost" onClick={onClose}>Later</Button><Button disabled={!stars} loading={sending} onClick={async () => { await send(); onDone(stars) }}>Submit feedback</Button></>}>
      <div className="text-center">
        <div className="flex justify-center gap-1.5" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} onMouseEnter={() => setHover(n)} onClick={() => setStars(n)} className="p-1 cursor-pointer transition-transform hover:scale-110 active:scale-95" aria-label={`${n} stars`}>
              <Star className={cn('size-9 transition-colors', n <= (hover || stars) ? 'fill-amber-400 text-amber-400' : 'text-stone-300')} />
            </button>
          ))}
        </div>
        <div className="h-5 mt-1 text-[13px] font-medium text-amber-700">{labels[hover || stars]}</div>
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5 justify-center">
        {['Listened well', 'Clear explanation', 'On time', 'Good video quality', 'Kind & caring'].map((t) => {
          const on = tags.includes(t)
          return <button key={t} onClick={() => setTags((x) => (on ? x.filter((y) => y !== t) : [...x, t]))} className={cn('h-8 px-3 rounded-full text-[12.5px] font-medium border transition cursor-pointer', on ? 'bg-brand text-white border-brand' : 'border-line hover:border-stone-300')}>{t}</button>
        })}
      </div>
      <Field label="Anything else? (optional)" className="mt-4"><Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Share what went well or what we could do better" className="min-h-[80px]" /></Field>
    </Modal>
  )
}
