import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft, Award, BadgeCheck, Banknote, BellRing, Building2, CalendarCheck, CalendarPlus, Check, ChevronLeft, ChevronRight, Clock, CreditCard, Crown, FileUp,
  Globe, GraduationCap, Headset, MapPin, MessageSquareText, Paperclip, Plus, ShieldCheck, Smartphone, Star, Trash2, Users, Video, Wallet,
} from '../../components/icons'
import { Avatar, Badge, Button, Card, CardHeader, Field, Input, Modal, Select, Skeleton, SkeletonRows, Textarea } from '../../components/ui'
import { usePortalMember, type Member } from '../../components/PatientShell'
import { api } from '../../lib/api'
import { useAction, useAsync, useToast } from '../../lib/hooks'
import { cn, fmtDate, fmtDay, fmtTime, money } from '../../lib/utils'
import { at, type Appointment, type Mode, type Provider } from '../../lib/data'
import { addToCalendar, bookFor, createTextConsult, membershipBenefit, pidOf, providerReviews, ratingBreakdown, uploadAttachment } from '../../lib/mock/portal1'
import { getDoctorOpsRule, placeConsultationOrder, useHospitalOps, type ConsultationOrder } from '../../lib/mock/hospitalOps'

const MODE_INFO: Record<Mode, { label: string; sub: string; icon: ReactNode; minutes: number }> = {
  video: { label: 'Video consultation', sub: 'See the doctor from home · HD, secure', icon: <Video className="size-5" />, minutes: 20 },
  'in-person': { label: 'In-clinic visit', sub: 'Face-to-face at the hospital', icon: <MapPin className="size-5" />, minutes: 30 },
  text: { label: 'Text consultation', sub: 'Chat with photos & reports · reply in ~2 hrs', icon: <MessageSquareText className="size-5" />, minutes: 0 },
}
const SYMPTOMS = ['Breathlessness', 'Chest discomfort', 'Swelling', 'Fatigue', 'Dizziness', 'Palpitations', 'Fever', 'Cough', 'Pain', 'Rash']
const PAY: { id: string; label: string; sub: string; icon: ReactNode }[] = [
  { id: 'card', label: 'Credit / debit card', sub: 'Visa •• 4021 saved', icon: <CreditCard className="size-4" /> },
  { id: 'esewa', label: 'eSewa', sub: 'Mobile wallet', icon: <Wallet className="size-4" /> },
  { id: 'khalti', label: 'Khalti', sub: 'Mobile wallet', icon: <Smartphone className="size-4" /> },
  { id: 'upi', label: 'UPI', sub: 'GPay, PhonePe, Paytm', icon: <Smartphone className="size-4" /> },
  { id: 'clinic', label: 'Pay at clinic', sub: 'Cash or card at reception', icon: <Banknote className="size-4" /> },
]

export default function PProvider() {
  const { id = 'p1' } = useParams()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const { data: p, loading } = useAsync(() => api.provider(id), [id])
  const reviews = useAsync(() => providerReviews(id), [id])
  const bookRef = useRef<HTMLDivElement>(null)
  useHospitalOps()

  useEffect(() => {
    if (!loading && p && (params.get('book') === '1' || params.get('slot')) && window.innerWidth < 1024) {
      setTimeout(() => bookRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120)
    }
  }, [loading, p, params])

  if (loading || !p)
    return (
      <div className="grid lg:grid-cols-[1fr_420px] gap-6">
        <div className="space-y-6"><Skeleton className="h-64 rounded-3xl" /><Skeleton className="h-48 rounded-2xl" /><Skeleton className="h-64 rounded-2xl" /></div>
        <Skeleton className="h-[560px] rounded-2xl" />
      </div>
    )

  const breakdown = ratingBreakdown(p.rating)
  const rule = getDoctorOpsRule(p.id)
  return (
    <div>
      <button onClick={() => nav('/portal/find')} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink cursor-pointer"><ArrowLeft className="size-4" />Back to find doctors</button>
      <div className="grid lg:grid-cols-[1fr_420px] gap-6 items-start">
        <div className="space-y-6 min-w-0">
          {/* Hero */}
          <Card className="overflow-hidden animate-fade-up">
            <div className="h-28 md:h-32 grain bg-panel relative" />
            <div className="px-5 md:px-7 pb-6 -mt-12 relative">
              <div className="flex flex-col md:flex-row md:items-end gap-4">
                <div className="rounded-full p-1 bg-surface w-fit shadow-card"><Avatar name={p.name} size={96} online={p.online} /></div>
                <div className="flex-1 min-w-0 md:pb-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-[28px] md:text-[32px] font-semibold leading-tight">{p.name}</h1>
                    <BadgeCheck className="size-6 text-brand" />
                    {rule.seatTier === 'Flagship VIP' && <Badge tone="ai"><Crown className="size-3" />Flagship VIP</Badge>}
                  </div>
                  <div className="text-[14px] text-muted">{p.title} · {p.specialty}</div>
                </div>
                <Button size="lg" className="lg:hidden" icon={rule.slotMode === 'order' ? <Headset className="size-4" /> : <CalendarCheck className="size-4" />} onClick={() => bookRef.current?.scrollIntoView({ behavior: 'smooth' })}>
                  {rule.slotMode === 'order' ? 'Place order' : 'Book appointment'}
                </Button>
              </div>
              <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <HeroStat icon={<Star className="fill-amber-400 text-amber-400" />} value={String(p.rating)} label={`${p.reviews.toLocaleString('en-IN')} reviews`} />
                <HeroStat icon={<Award />} value={`${p.years} yrs`} label="Experience" />
                <HeroStat icon={<Users />} value={`${(p.reviews * 6.4 / 1000).toFixed(1)}k`} label="Patients treated" />
                <HeroStat icon={<Clock />} value={rule.slotMode === 'order' ? 'Order mode' : '< 4 min'} label={rule.slotMode === 'order' ? 'Call-centre slotted' : 'Avg. wait (video)'} />
              </div>
              <div className="mt-5 flex flex-wrap gap-2 text-[12.5px]">
                {p.online && <Badge tone="success" dot>Online now</Badge>}
                <Badge tone="brand"><Building2 className="size-3" />{p.department}</Badge>
                <Badge><Globe className="size-3" />{p.languages.join(' · ')}</Badge>
                <Badge><MapPin className="size-3" />{p.location}</Badge>
                {rule.slotMode === 'order' && <Badge tone="warning"><Headset className="size-3" />Visiting window · Call-centre coordinated</Badge>}
              </div>
            </div>
          </Card>

          <Card className="p-5 md:p-6 animate-fade-up">
            <h2 className="font-semibold text-[16px]">About</h2>
            <p className="text-[14.5px] leading-relaxed text-ink/80 mt-2">{p.bio} {p.name.split(' ').slice(0, 2).join(' ')} believes in unhurried consultations, clear explanations in your own language and close follow-up through Meridian's connected care programme.</p>
            <div className="mt-6 grid md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-[12px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5"><GraduationCap className="size-4" />Education & training</h3>
                <ol className="mt-3 relative border-l border-line ml-1.5 space-y-3">
                  {p.education.map((e) => <li key={e} className="pl-4 relative text-[14px]"><span className="absolute -left-[5px] top-1.5 size-2.5 rounded-full bg-brand ring-4 ring-brand-50" />{e}</li>)}
                </ol>
              </div>
              <div>
                <h3 className="text-[12px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5"><Globe className="size-4" />Languages & services</h3>
                <div className="mt-3 flex flex-wrap gap-1.5">{p.languages.map((l) => <Badge key={l} tone="brand">{l}</Badge>)}</div>
                <div className="mt-3 space-y-1.5 text-[13.5px]">
                  {p.modes.map((m) => <div key={m} className="flex items-center gap-2 text-ink/80 [&>svg]:size-4 [&>svg]:text-brand">{MODE_INFO[m].icon}{MODE_INFO[m].label}<span className="ml-auto tabular-nums text-muted">{money(m === 'text' ? Math.round(p.fee * 0.5) : p.fee)}</span></div>)}
                </div>
              </div>
            </div>
          </Card>

          <Card className="animate-fade-up">
            <CardHeader icon={<MapPin />} title="Practice location" subtitle="In-clinic visits" />
            <div className="px-5 pb-5 grid md:grid-cols-[1.2fr_1fr] gap-4 items-center">
              <ProviderMap />
              <div className="text-[14px] space-y-2">
                <div className="font-semibold">{p.location}</div>
                <div className="text-muted text-[13px]">{rule.clinic.room} · Managed by {rule.clinic.managedByNurse}</div>
                <div className="text-muted text-[13px] flex items-center gap-1.5"><Clock className="size-3.5" />Fixed OPD block: {rule.clinic.daysLabel} · {fmtTime(at(0, rule.clinic.fixedStart))} – {fmtTime(at(0, rule.clinic.fixedEnd))}</div>
                <Button size="sm" variant="secondary" icon={<MapPin className="size-3.5" />} onClick={() => window.open(`https://www.google.com/maps/search/${encodeURIComponent(p.location)}`, '_blank', 'noopener')}>Get directions</Button>
              </div>
            </div>
          </Card>

          <Card className="animate-fade-up">
            <CardHeader icon={<Star />} title="Patient reviews" subtitle="Only verified patients who completed a visit can review" />
            <div className="px-5 pb-5 grid md:grid-cols-[200px_1fr] gap-6">
              <div>
                <div className="font-display text-[48px] font-semibold leading-none">{p.rating}</div>
                <div className="flex gap-0.5 mt-2">{Array.from({ length: 5 }).map((_, i) => <Star key={i} className={cn('size-4', i < Math.round(p.rating) ? 'fill-amber-400 text-amber-400' : 'text-stone-300')} />)}</div>
                <div className="text-[12.5px] text-muted mt-1">{p.reviews.toLocaleString('en-IN')} reviews</div>
                <div className="mt-4 space-y-1.5">
                  {breakdown.map((v, i) => (
                    <div key={i} className="flex items-center gap-2 text-[12px]"><span className="w-3 text-muted">{5 - i}</span><div className="flex-1 h-1.5 rounded-full bg-stone-100 overflow-hidden"><div className="h-full bg-amber-400 rounded-full" style={{ width: `${v}%` }} /></div><span className="w-8 text-right tabular-nums text-muted">{v}%</span></div>
                  ))}
                </div>
              </div>
              <div className="space-y-4">
                {reviews.loading ? <SkeletonRows rows={3} /> : (reviews.data ?? []).map((r) => (
                  <div key={r.id} className="pb-4 border-b border-line last:border-0 last:pb-0">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={r.name} size={32} />
                      <div className="flex-1">
                        <div className="text-[13.5px] font-medium flex items-center gap-1.5">{r.name}{r.verified && <span className="text-[11px] text-emerald-700 inline-flex items-center gap-0.5"><ShieldCheck className="size-3" />Verified visit</span>}</div>
                        <div className="text-[11.5px] text-muted">{fmtDate(r.date)} · {MODE_INFO[r.mode].label}</div>
                      </div>
                      <div className="flex gap-0.5">{Array.from({ length: 5 }).map((_, i) => <Star key={i} className={cn('size-3.5', i < r.rating ? 'fill-amber-400 text-amber-400' : 'text-stone-300')} />)}</div>
                    </div>
                    <p className="text-[14px] text-ink/80 mt-2 leading-relaxed">{r.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>

        <div ref={bookRef} className="lg:sticky lg:top-32 scroll-mt-24">
          <BookingCard p={p} />
        </div>
      </div>
    </div>
  )
}

function HeroStat({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-xl bg-stone-50 border border-line/70 p-3">
      <div className="flex items-center gap-1.5 [&>svg]:size-4 text-brand">{icon}<span className="text-[17px] font-semibold text-ink tabular-nums">{value}</span></div>
      <div className="text-[12px] text-muted mt-0.5">{label}</div>
    </div>
  )
}

function ProviderMap() {
  return (
    <div className="relative h-40 rounded-xl overflow-hidden bg-[var(--map-bg)] border border-line">
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 400 160" preserveAspectRatio="xMidYMid slice">
        <path d="M-10 120 C 90 70, 200 140, 420 40" stroke="var(--map-water)" strokeWidth="18" fill="none" />
        {[30, 80, 130].map((y) => <path key={y} d={`M0 ${y} L400 ${y - 14}`} stroke="var(--map-road)" strokeWidth="6" />)}
        {[70, 170, 260, 350].map((x) => <path key={x} d={`M${x} 0 L${x - 26} 160`} stroke="var(--map-road)" strokeWidth="5" />)}
        <rect x="190" y="44" width="54" height="30" rx="5" fill="var(--map-block)" />
        <rect x="80" y="92" width="60" height="26" rx="5" fill="var(--map-block)" />
      </svg>
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[70%]">
        <span className="relative grid place-items-center size-10 rounded-full rounded-br-none rotate-45 bg-brand shadow-pop"><Building2 className="size-4 text-white -rotate-45" /></span>
      </div>
      <div className="absolute bottom-2 left-2 h-7 px-2.5 rounded-lg bg-surface/95 shadow-card text-[11.5px] font-medium flex items-center gap-1.5"><MapPin className="size-3 text-brand" />4.1 km · 14 min drive</div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Booking stepper
// ---------------------------------------------------------------------------
const ORDER_WINDOWS: ConsultationOrder['preferredWindow'][] = [
  'Afternoon (13:00–16:30)',
  'Morning (09:00–12:00)',
  'Earliest available',
]

function BookingCard({ p }: { p: Provider }) {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const toast = useToast()
  const { member, members } = usePortalMember()
  const ops = useHospitalOps()
  const rule = getDoctorOpsRule(p.id)
  const nowHHMM = new Date().toTimeString().slice(0, 5)
  const initialMode = useMemo<Mode>(() => {
    const m = params.get('mode') as Mode | null
    return m && p.modes.includes(m) ? m : p.modes[0]
  }, [params, p.modes])
  const initialDay = useMemo(() => {
    const qDay = params.get('day')
    if (qDay !== null && !Number.isNaN(Number(qDay))) return Math.min(13, Math.max(0, Number(qDay)))
    const raw = Math.min(13, Math.max(0, Math.round((new Date(new Date(p.nextSlot).toDateString()).getTime() - new Date(new Date().toDateString()).getTime()) / 86400000)))
    return raw === 0 && nowHHMM >= '17:00' ? 1 : raw
  }, [params, p.nextSlot, nowHHMM])

  const [step, setStep] = useState(() => (params.get('book') === '1' || params.get('slot') ? 1 : 0))
  const [mode, setMode] = useState<Mode>(initialMode)
  const [day, setDay] = useState(initialDay)
  const [slot, setSlot] = useState<string>(() => params.get('slot') ?? '')
  const [preferredWindow, setPreferredWindow] = useState<ConsultationOrder['preferredWindow']>('Afternoon (13:00–16:30)')
  const [extra, setExtra] = useState<Member[]>([])
  const [forId, setForId] = useState(member.id)
  const [reason, setReason] = useState('')
  const [symptoms, setSymptoms] = useState<string[]>([])
  const [files, setFiles] = useState<{ id: string; name: string; size: number }[]>([])
  const [uploading, setUploading] = useState(false)
  const [pay, setPay] = useState('card')
  const [addOpen, setAddOpen] = useState(false)
  const [done, setDone] = useState<{ appt?: Appointment; consultId?: string; order?: ConsultationOrder } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const isOrderMode = rule.slotMode === 'order' && mode !== 'text'
  const stepLabels = useMemo(
    () => ['Visit type', isOrderMode ? 'Preferred window' : 'Date & time', 'Details', 'Review & pay'],
    [isOrderMode],
  )

  useEffect(() => setForId(member.id), [member.id])
  useEffect(() => { if (mode !== 'in-person' && pay === 'clinic') setPay('card') }, [mode, pay])

  const people = [...members, ...extra]
  const who = people.find((m) => m.id === forId) ?? member
  const slots = useAsync(() => api.slots(p.id, day), [p.id, day])
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => ({ i, iso: at(i, '12:00') })), [])

  const base = mode === 'text' ? Math.round(p.fee * 0.5) : p.fee
  const benefit = membershipBenefit(who.id)
  const discount = Math.round((base * benefit.pct) / 100)
  const total = base - discount
  const startIso = slot ? at(day, slot) : days[day].iso

  const [confirm, confirming] = useAction(async () => {
    if (mode === 'text') {
      const c = await createTextConsult({ patientId: pidOf(who), providerId: p.id, subject: reason || 'Text consultation', message: [reason, symptoms.join(', ')].filter(Boolean).join(' — ') })
      return { consultId: c.id }
    }
    if (isOrderMode) {
      const order = await placeConsultationOrder({
        patientId: pidOf(who),
        patientName: who.name,
        phone: '+977 98010 22841',
        hospitalId: 'h-meridian',
        hospitalShort: 'Meridian',
        providerId: p.id,
        providerName: p.name,
        specialty: p.specialty,
        mode,
        preferredDayOffset: day,
        preferredWindow,
        reason: [reason, symptoms.join(', ')].filter(Boolean).join(' — ') || 'Specialist consultation order',
        fee: total,
        paid: pay !== 'clinic',
      })
      return { order }
    }
    const a = await bookFor({ patientId: pidOf(who), providerId: p.id, start: startIso, duration: MODE_INFO[mode].minutes, mode, reason: reason || (symptoms.length ? symptoms.join(', ') : 'Consultation'), service: mode === 'video' ? 'Video consultation' : 'New consultation', fee: total, paid: pay !== 'clinic' })
    return { appt: a }
  }, {
    success: mode === 'text'
      ? 'Consultation started — the doctor has been notified'
      : isOrderMode
        ? 'Consultation order placed — call centre will confirm your exact time'
        : 'Appointment confirmed',
  })

  const canNext = step === 0 ? !!mode : step === 1 ? mode === 'text' || isOrderMode || !!slot : step === 2 ? reason.trim().length >= 3 || symptoms.length > 0 : true

  const onFiles = async (list: FileList | null) => {
    if (!list?.length) return
    setUploading(true)
    try {
      const up = await Promise.all(Array.from(list).map(uploadAttachment))
      setFiles((f) => [...f, ...up])
      toast.success(`${up.length} file${up.length > 1 ? 's' : ''} attached securely`)
    } finally { setUploading(false) }
  }

  if (done) return <Success p={p} mode={mode} who={who} total={total} done={done} startIso={startIso} leadMinutes={ops.preAlert.leadMinutes} payAtClinic={pay === 'clinic'} onAgain={() => { setDone(null); setStep(0); setSlot(''); setReason(''); setSymptoms([]); setFiles([]) }} onNav={nav} />

  return (
    <Card className="overflow-hidden animate-fade-up">
      <div className="px-5 pt-5 pb-4 border-b border-line">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-[16px]">{isOrderMode ? 'Place consultation order' : 'Book an appointment'}</h2>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <button type="button" onClick={() => setStep(0)} className="text-[11.5px] font-medium text-brand bg-brand-50 px-2 py-0.5 rounded-md hover:bg-brand-100 transition cursor-pointer">
                {MODE_INFO[mode].label.split(' ')[0]} · Change
              </button>
            )}
            <span className="text-[12px] text-muted">Step {step + 1} of 4</span>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {stepLabels.map((s, i) => (
            <button key={s} onClick={() => i < step && setStep(i)} className={cn('text-left', i < step && 'cursor-pointer')}>
              <div className={cn('h-1 rounded-full transition-colors duration-500', i <= step ? 'bg-brand' : 'bg-stone-200')} />
              <div className={cn('text-[11px] mt-1.5 font-medium truncate', i === step ? 'text-ink' : 'text-muted')}>{s}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="p-5 min-h-[360px]" key={step}>
        <div className="animate-fade-up">
          {step === 0 && (
            <div className="space-y-2.5">
              {p.modes.map((m) => (
                <button key={m} onClick={() => setMode(m)} className={cn('w-full flex items-center gap-3 p-4 rounded-2xl border-2 text-left transition cursor-pointer', mode === m ? 'border-brand bg-brand-50/60' : 'border-line hover:border-stone-300')}>
                  <span className={cn('size-11 rounded-xl grid place-items-center shrink-0 transition', mode === m ? 'bg-brand text-white' : 'bg-stone-100 text-ink/70')}>{MODE_INFO[m].icon}</span>
                  <div className="flex-1 min-w-0"><div className="font-semibold text-[14.5px]">{MODE_INFO[m].label}</div><div className="text-[12.5px] text-muted">{MODE_INFO[m].sub}</div></div>
                  <div className="text-right"><div className="font-semibold tabular-nums text-[14px]">{money(m === 'text' ? Math.round(p.fee * 0.5) : p.fee)}</div>{MODE_INFO[m].minutes > 0 && <div className="text-[11.5px] text-muted">{MODE_INFO[m].minutes} min</div>}</div>
                </button>
              ))}
              <p className="text-[12px] text-muted pt-2 flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-emerald-600" />Free rescheduling up to 2 hours before your visit.</p>
            </div>
          )}

          {step === 1 && (mode === 'text' ? (
            <div className="text-center py-6">
              <span className="mx-auto size-14 rounded-2xl bg-brand-50 text-brand grid place-items-center"><MessageSquareText className="size-6" /></span>
              <div className="font-semibold mt-4">No time slot needed</div>
              <p className="text-[13.5px] text-muted mt-1 max-w-xs mx-auto">Start the conversation now. {p.name} typically replies within <b className="text-ink">2 hours</b> (8 AM – 10 PM). You can share photos and reports.</p>
              <div className="mt-4 inline-flex items-center gap-2 h-8 px-3 rounded-full bg-emerald-50 text-emerald-700 text-[12.5px] font-medium"><span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />{p.online ? 'Online now' : 'Back online at 9:00 AM'}</div>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="text-[13px] font-semibold">{fmtDate(days[day].iso, { month: 'long', year: 'numeric' })}</div>
                <div className="flex gap-1">
                  <button aria-label="Earlier" onClick={() => document.getElementById('daystrip')?.scrollBy({ left: -240, behavior: 'smooth' })} className="size-7 rounded-lg hover:bg-stone-100 grid place-items-center cursor-pointer"><ChevronLeft className="size-4" /></button>
                  <button aria-label="Later" onClick={() => document.getElementById('daystrip')?.scrollBy({ left: 240, behavior: 'smooth' })} className="size-7 rounded-lg hover:bg-stone-100 grid place-items-center cursor-pointer"><ChevronRight className="size-4" /></button>
                </div>
              </div>
              <div id="daystrip" className="flex gap-2 overflow-x-auto scroll-thin pb-2 -mx-1 px-1 snap-x">
                {days.map((d) => {
                  const dt = new Date(d.iso)
                  const sel = d.i === day
                  return (
                    <button key={d.i} onClick={() => { setDay(d.i); setSlot('') }} className={cn('snap-start shrink-0 w-14 py-2 rounded-xl border text-center transition cursor-pointer', sel ? 'bg-panel border-panel text-white shadow-pop' : 'border-line hover:border-stone-300')}>
                      <div className={cn('text-[11px] font-medium', sel ? 'text-white' : 'text-muted')}>{d.i === 0 ? 'Today' : dt.toLocaleDateString('en-GB', { weekday: 'short' })}</div>
                      <div className="text-[17px] font-semibold tabular-nums">{dt.getDate()}</div>
                      <div className={cn('mx-auto mt-0.5 size-1 rounded-full', dt.getDay() === 6 ? 'bg-transparent' : sel ? 'bg-brand-200' : 'bg-brand')} />
                    </button>
                  )
                })}
              </div>
              <div className="mt-3">
                {isOrderMode ? (
                  <div className="space-y-3">
                    <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3.5 text-[12.5px]">
                      <div className="font-semibold text-amber-900 flex items-center gap-1.5">
                        <Headset className="size-4 text-amber-700" />
                        Visiting specialist · Call-centre coordinated slots
                      </div>
                      <p className="mt-1 text-ink/80 leading-relaxed">
                        {rule.visitingNote ?? `${p.name} sees patients during fixed visiting hours (${rule.clinic.daysLabel} · ${rule.clinic.fixedStart}–${rule.clinic.fixedEnd}).`} Place an order for your preferred day and our call-centre team will assign your exact slot.
                      </p>
                    </div>
                    <div>
                      <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-1.5">Preferred session window</div>
                      <div className="space-y-1.5">
                        {ORDER_WINDOWS.map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => setPreferredWindow(w)}
                            className={cn(
                              'w-full h-10 px-3.5 rounded-xl border text-left text-[13px] font-medium flex items-center justify-between transition cursor-pointer',
                              preferredWindow === w ? 'bg-brand text-white border-brand shadow-xs' : 'border-line hover:border-brand/60',
                            )}
                          >
                            <span>{w}</span>
                            {preferredWindow === w && <Check className="size-4" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : slots.loading ? (
                  <div className="grid grid-cols-3 gap-2">{Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="h-10 rounded-xl" />)}</div>
                ) : (
                  <>
                    {(['Morning', 'Afternoon'] as const).map((part) => {
                      const s = (slots.data ?? []).filter((x) => (part === 'Morning' ? x.time < '12:00' : x.time >= '12:00'))
                      return (
                        <div key={part} className="mb-3">
                          <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-1.5">{part}</div>
                          <div className="grid grid-cols-3 gap-2">
                            {s.map((x) => {
                              const past = day === 0 && x.time <= nowHHMM
                              const ok = x.available && !past
                              return (
                                <button key={x.time} disabled={!ok} onClick={() => setSlot(x.time)} className={cn('h-10 rounded-xl text-[13px] font-medium tabular-nums border transition cursor-pointer', slot === x.time ? 'bg-brand text-white border-brand shadow-sm scale-[1.03]' : ok ? 'border-line hover:border-brand hover:text-brand' : 'border-transparent bg-stone-50 text-stone-500 line-through cursor-not-allowed')}>
                                  {fmtTime(at(0, x.time))}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </>
                )}
              </div>
            </div>
          ))}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <div className="text-[13px] font-medium text-ink/80 mb-2">Who is this appointment for?</div>
                <div className="grid grid-cols-2 gap-2">
                  {people.map((m) => (
                    <button key={m.id} onClick={() => setForId(m.id)} className={cn('flex items-center gap-2 p-2.5 rounded-xl border-2 text-left transition cursor-pointer', forId === m.id ? 'border-brand bg-brand-50/60' : 'border-line hover:border-stone-300')}>
                      <Avatar name={m.name} size={30} />
                      <span className="min-w-0"><span className="block text-[13px] font-medium truncate">{m.relation === 'Self' ? 'Myself' : m.name.split(' ')[0]}</span><span className="block text-[11px] text-muted">{m.relation} · {m.age}</span></span>
                    </button>
                  ))}
                  <button onClick={() => setAddOpen(true)} className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl border-2 border-dashed border-line text-[13px] font-medium text-muted hover:text-brand hover:border-brand-200 cursor-pointer"><Plus className="size-4" />Add dependent</button>
                </div>
              </div>
              <Field label="Reason for visit">
                <Textarea placeholder="Describe what's been happening, in your own words" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[76px]" />
              </Field>
              <div>
                <div className="text-[13px] font-medium text-ink/80 mb-2">Symptoms <span className="text-muted font-normal">(optional)</span></div>
                <div className="flex flex-wrap gap-1.5">
                  {SYMPTOMS.map((s) => {
                    const on = symptoms.includes(s)
                    return <button key={s} onClick={() => setSymptoms((x) => (on ? x.filter((y) => y !== s) : [...x, s]))} className={cn('h-8 px-3 rounded-full text-[12.5px] font-medium border transition cursor-pointer', on ? 'bg-brand text-white border-brand' : 'border-line hover:border-stone-300')}>{on && <Check className="inline size-3 mr-1 -mt-0.5" />}{s}</button>
                  })}
                </div>
              </div>
              <div>
                <input ref={fileRef} type="file" multiple accept="image/*,.pdf" className="hidden" onChange={(e) => { onFiles(e.target.files); e.target.value = '' }} />
                <button onClick={() => fileRef.current?.click()} className="w-full p-3.5 rounded-xl border-2 border-dashed border-line hover:border-brand-200 hover:bg-brand-50/40 transition flex items-center gap-3 cursor-pointer text-left">
                  <span className="size-9 rounded-lg bg-brand-50 text-brand grid place-items-center">{uploading ? <Clock className="size-4 animate-spin" /> : <FileUp className="size-4" />}</span>
                  <span><span className="block text-[13.5px] font-medium">{uploading ? 'Uploading securely…' : 'Attach reports or photos'}</span><span className="block text-[12px] text-muted">PDF, JPG, PNG · encrypted, shared only with your doctor</span></span>
                </button>
                {files.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {files.map((f) => (
                      <div key={f.id} className="flex items-center gap-2 h-9 px-3 rounded-lg bg-stone-50 text-[12.5px]">
                        <Paperclip className="size-3.5 text-muted" /><span className="flex-1 truncate">{f.name}</span><span className="text-muted tabular-nums">{(f.size / 1024).toFixed(0)} KB</span>
                        <button aria-label="Remove" onClick={() => setFiles((x) => x.filter((y) => y.id !== f.id))} className="text-muted hover:text-rose-600 cursor-pointer"><Trash2 className="size-3.5" /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-stone-50 border border-line/70 p-4 space-y-2.5 text-[13.5px]">
                <Row label="Clinician" value={p.name} />
                <Row label="Visit" value={isOrderMode ? `${MODE_INFO[mode].label} (Order)` : MODE_INFO[mode].label} />
                <Row
                  label={isOrderMode ? 'Preferred window' : 'When'}
                  value={mode === 'text' ? 'Starts now · reply in ~2 hrs' : isOrderMode ? `${fmtDay(days[day].iso)} · ${preferredWindow}` : `${fmtDay(startIso)}, ${fmtTime(startIso)}`}
                />
                <Row label="Patient" value={`${who.name}${who.relation !== 'Self' ? ` (${who.relation.toLowerCase()})` : ''}`} />
                {mode === 'in-person' && <Row label="Location" value={p.location} />}
              </div>
              <div className="space-y-2 text-[13.5px]">
                <Row label="Consultation fee" value={money(base)} />
                {discount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700 animate-fade-up">
                    <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-3.5" />{benefit.plan} benefit ({benefit.pct}%)</span>
                    <span className="tabular-nums font-medium">− {money(discount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-line"><span className="font-semibold">Total</span><span className="font-display text-[22px] font-semibold tabular-nums">{money(total)}</span></div>
              </div>
              <div>
                <div className="text-[13px] font-medium text-ink/80 mb-2">Payment method</div>
                <div className="space-y-1.5">
                  {PAY.filter((m) => m.id !== 'clinic' || mode === 'in-person').map((m) => (
                    <button key={m.id} onClick={() => setPay(m.id)} className={cn('w-full flex items-center gap-3 h-12 px-3 rounded-xl border-2 text-left transition cursor-pointer', pay === m.id ? 'border-brand bg-brand-50/50' : 'border-line hover:border-stone-300')}>
                      <span className={cn('size-8 rounded-lg grid place-items-center', pay === m.id ? 'bg-brand text-white' : 'bg-stone-100 text-ink/70')}>{m.icon}</span>
                      <span className="flex-1"><span className="block text-[13.5px] font-medium leading-tight">{m.label}</span><span className="block text-[11.5px] text-muted">{m.sub}</span></span>
                      <span className={cn('size-4 rounded-full border-2', pay === m.id ? 'border-brand bg-brand ring-2 ring-inset ring-white' : 'border-stone-300')} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="px-5 py-4 border-t border-line bg-stone-50/60 flex items-center gap-2">
        {step > 0 && <Button variant="ghost" onClick={() => setStep((s) => s - 1)} icon={<ChevronLeft className="size-4" />}>Back</Button>}
        <div className="flex-1 text-[12.5px] text-muted truncate">
          {step === 1 && mode !== 'text' && (isOrderMode ? <>{fmtDay(days[day].iso)} · Order</> : slot && <>{fmtDay(startIso)} · {fmtTime(startIso)}</>)}
          {step === 2 && <>For {who.relation === 'Self' ? 'you' : who.name.split(' ')[0]}</>}
        </div>
        {step < 3 ? (
          <Button disabled={!canNext} onClick={() => setStep((s) => s + 1)}>Continue <ChevronRight className="size-4" /></Button>
        ) : (
          <Button loading={confirming} onClick={async () => setDone(await confirm())} icon={<ShieldCheck className="size-4" />}>
            {isOrderMode ? (pay === 'clinic' ? 'Place order' : `Pay ${money(total)} & place order`) : pay === 'clinic' ? 'Confirm booking' : mode === 'text' ? `Pay ${money(total)} & start` : `Pay ${money(total)}`}
          </Button>
        )}
      </div>

      <AddDependent open={addOpen} onClose={() => setAddOpen(false)} onAdded={(m) => { setExtra((x) => [...x, m]); setForId(m.id) }} />
    </Card>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex items-start justify-between gap-4"><span className="text-muted">{label}</span><span className="font-medium text-right">{value}</span></div>
}

function AddDependent({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (m: Member) => void }) {
  const [name, setName] = useState('')
  const [relation, setRelation] = useState('Son')
  const [age, setAge] = useState('')
  const [add, adding] = useAction((d: { name: string; relation: string; age: number }) => api.addDependent(d), { success: (d) => `${d.name} added to your family account` })
  return (
    <Modal open={open} onClose={onClose} title="Add a dependent" subtitle="Book and manage care for a family member under your account." size="sm"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={adding} disabled={name.trim().length < 2 || !age} onClick={async () => { const d = await add({ name: name.trim(), relation, age: Number(age) }); onAdded({ id: d.id, name: d.name, relation: d.relation, age: d.age }); setName(''); setAge(''); onClose() }}>Add dependent</Button></>}>
      <div className="space-y-4">
        <Field label="Full name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Aayush Shrestha" autoFocus /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Relationship"><Select value={relation} onChange={(e) => setRelation(e.target.value)}>{['Son', 'Daughter', 'Spouse', 'Mother', 'Father', 'Grandparent', 'Other'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
          <Field label="Age"><Input type="number" min={0} max={120} value={age} onChange={(e) => setAge(e.target.value)} /></Field>
        </div>
        <p className="text-[12px] text-muted flex gap-1.5"><ShieldCheck className="size-3.5 shrink-0 mt-0.5 text-emerald-600" />Dependents over 18 will be asked to confirm consent by SMS.</p>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
function Success({ p, mode, who, total, done, startIso, leadMinutes, payAtClinic, onAgain, onNav }: { p: Provider; mode: Mode; who: Member; total: number; done: { appt?: Appointment; consultId?: string; order?: ConsultationOrder }; startIso: string; leadMinutes: number; payAtClinic: boolean; onAgain: () => void; onNav: (to: string) => void }) {
  const text = mode === 'text'
  const order = done.order
  return (
    <Card className="relative overflow-hidden animate-fade-up">
      <div className="relative p-6 text-center">
        <div className={cn('mx-auto size-14 rounded-full ring-1 grid place-items-center', order ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-emerald-50 text-emerald-600 ring-emerald-200')}>
          {order ? <Headset className="size-7" /> : <Check className="size-7" strokeWidth={2.5} />}
        </div>
        <h2 className="font-display text-[25px] font-semibold mt-4">
          {order ? 'Consultation order placed' : text ? 'Consultation started' : 'Appointment confirmed'}
        </h2>
        <p className="text-[14px] text-muted mt-1">
          {order
            ? `Our call-centre desk is slotting your ${MODE_INFO[mode].label.toLowerCase()} with ${p.name}.`
            : text
              ? `${p.name} will reply within about 2 hours.`
              : `${MODE_INFO[mode].label} with ${p.name}`}
        </p>

        <div className="mt-5 rounded-2xl bg-stone-50 border border-line/70 p-4 text-left space-y-2.5 text-[13.5px]">
          {order ? (
            <>
              <Row label="Preferred day" value={`${fmtDay(at(order.preferredDayOffset, '12:00'))} · ${order.preferredWindow}`} />
              <Row label="Slot status" value="Awaiting call-centre assignment" />
            </>
          ) : (
            !text && <Row label="When" value={`${fmtDay(startIso)}, ${fmtTime(startIso)}`} />
          )}
          <Row label="Patient" value={who.name} />
          <Row label={payAtClinic ? 'Due at clinic' : 'Paid'} value={money(total)} />
          <Row label="Reference" value={(order?.orderRef ?? done.appt?.id ?? done.consultId ?? '').toUpperCase()} />
        </div>

        {!text && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-brand-50 text-brand-700 p-3 text-left text-[13px]">
            <BellRing className="size-4 shrink-0 mt-0.5" />
            <span>
              {order
                ? `Call-centre coordinator will SMS & WhatsApp your exact time slot shortly, plus a ${leadMinutes}-minute pre-visit alert before your session.`
                : `${mode === 'video' ? 'Join link sent via SMS & WhatsApp' : 'Confirmation & directions sent via SMS & WhatsApp'} to ${who.relation === 'Self' ? 'your phone' : `you and ${who.name.split(' ')[0]}`}. Pre-visit alert set for ${leadMinutes} minutes before.`}
            </span>
          </div>
        )}

        <div className="mt-5 grid gap-2">
          {text ? (
            <Button size="lg" onClick={() => onNav('/portal/messages')} icon={<MessageSquareText className="size-4" />}>Open conversation</Button>
          ) : (
            <>
              {!order && (
                <Button size="lg" variant="secondary" icon={<CalendarPlus className="size-4" />} onClick={() => addToCalendar({ title: `${MODE_INFO[mode].label} — ${p.name}`, start: startIso, minutes: MODE_INFO[mode].minutes, location: mode === 'video' ? 'Meridian app · video visit' : p.location })}>Add to calendar</Button>
              )}
              <Button size="lg" onClick={() => onNav('/portal/appointments')} icon={<CalendarCheck className="size-4" />}>
                {order ? 'Track order in My Appointments' : 'View my appointments'}
              </Button>
            </>
          )}
          <Button variant="ghost" onClick={onAgain}>Book another</Button>
        </div>
      </div>
    </Card>
  )
}
