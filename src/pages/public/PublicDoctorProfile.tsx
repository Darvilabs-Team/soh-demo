import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft, Award, BadgeCheck, Banknote, BellRing, Building2, CalendarCheck, CalendarPlus, Check, ChevronLeft, ChevronRight,
  Clock, CreditCard, Crown, Eye, Globe, GraduationCap, Headset, Lock, MapPin, MessageSquareText, Phone, ShieldCheck, Smartphone, Star, Users, Video, Wallet,
} from '../../components/icons'
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, Field, Input, SkeletonRows, Textarea } from '../../components/ui'
import { HospitalMark } from '../../components/HospitalLogo'
import { isStaff, useAction, useAsync, useBrand, useSession, useToast } from '../../lib/hooks'
import { at, type Mode } from '../../lib/data'
import { addToCalendar, providerReviews, ratingBreakdown } from '../../lib/mock/portal1'
import { cn, fmtDate, fmtDay, fmtTime, money } from '../../lib/utils'
import {
  bookGuestAppointment,
  getPublicDoctorById,
  updateProviderPublicSettings,
  usePublicDirectory,
  type GuestBookingRecord,
  type PublicDoctor,
} from '../../lib/mock/publicDirectory'
import { bookableLocationsFor, getDoctorOpsRule, placeConsultationOrder, useHospitalOps, type ConsultationOrder } from '../../lib/mock/hospitalOps'
import {
  describeLocation,
  hoursLabel,
  locationFee,
  nextOpening,
  sessionsOn,
  slotsAt,
  type PracticeLocation,
} from '../../lib/mock/practiceLocations'
import { PublicHeader } from './PublicDoctors'

const MODE_INFO: Record<Mode, { label: string; sub: string; icon: ReactNode; minutes: number }> = {
  video: { label: 'Video consultation', sub: 'Browser HD video · SMS & WhatsApp join link', icon: <Video className="size-5" />, minutes: 20 },
  'in-person': { label: 'In-clinic visit', sub: 'Face-to-face OPD appointment at hospital', icon: <MapPin className="size-5" />, minutes: 30 },
  text: { label: 'Text consultation', sub: 'Secure async consult · reply within ~2 hrs', icon: <MessageSquareText className="size-5" />, minutes: 0 },
}

const PAY_METHODS: { id: string; label: string; sub: string; icon: ReactNode }[] = [
  { id: 'esewa', label: 'eSewa', sub: 'Instant mobile wallet', icon: <Wallet className="size-4" /> },
  { id: 'khalti', label: 'Khalti', sub: 'Mobile wallet', icon: <Smartphone className="size-4" /> },
  { id: 'card', label: 'Debit / credit card', sub: 'Visa, Mastercard, SCT', icon: <CreditCard className="size-4" /> },
  { id: 'upi', label: 'UPI / Fonepay QR', sub: 'Instant bank transfer', icon: <Smartphone className="size-4" /> },
  { id: 'clinic', label: 'Pay at hospital reception', sub: 'Cash or card on arrival', icon: <Banknote className="size-4" /> },
]

const STEPS = ['Visit & slot', 'Guest verify', 'Confirm']

export default function PublicDoctorProfile() {
  const { id = 'p1' } = useParams()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const { brand } = useBrand()
  const { role } = useSession()
  const toast = useToast()
  const store = usePublicDirectory()
  useHospitalOps()
  const bookRef = useRef<HTMLDivElement>(null)

  // The chosen practice location lives in the URL (?loc=) so a link opens the same clinic.
  const chooseLocation = (locId: string, scrollToBooking = false) => {
    setParams((p) => {
      const next = new URLSearchParams(p)
      next.set('loc', locId)
      next.delete('slot')
      next.delete('day')
      return next
    }, { replace: true })
    if (scrollToBooking) setTimeout(() => bookRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }

  const scope = params.get('scope') === 'tenant' ? 'tenant' : 'network'
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const doc = useMemo(() => getPublicDoctorById(id, brand), [id, brand, store])
  const reviews = useAsync(() => providerReviews(doc?.isPrimaryTenant ? doc.id : 'p1'), [doc?.id])

  useEffect(() => {
    if (doc && (params.get('book') === '1' || params.get('slot')) && window.innerWidth < 1024) {
      setTimeout(() => bookRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120)
    }
  }, [doc, params])

  if (!doc) {
    return (
      <div className="min-h-full bg-canvas flex flex-col">
        <PublicHeader scope={scope} />
        <main className="max-w-2xl mx-auto px-4 py-12 w-full">
          <Card>
            <EmptyState
              icon={<Users />}
              title="Clinician not found"
              body="This public profile link may have changed or been removed."
              action={<Button onClick={() => nav('/doctors')}>Browse public directory</Button>}
            />
          </Card>
        </main>
      </div>
    )
  }

  const isVisibleToGuest = doc.isPublic && (!doc.isPrimaryTenant || store.tenantConfig.publicDirectoryEnabled)
  const showFee = !doc.isPrimaryTenant || store.tenantConfig.showFeesPublicly
  const breakdown = ratingBreakdown(doc.rating)
  const rule = getDoctorOpsRule(doc.id)
  // On a hospital's own site only its campuses are listed; fall back to all if it has none.
  const locations = bookableLocationsFor(doc.id, scope).length ? bookableLocationsFor(doc.id, scope) : bookableLocationsFor(doc.id)
  const activeLoc = locations.find((l) => l.id === params.get('loc')) ?? locations[0]
  const hospitalCount = new Set(locations.map((l) => l.hospitalId)).size
  const feesVary = locations.some((l) => l.fee !== undefined && l.fee !== doc.fee)

  if (!isVisibleToGuest) {
    return (
      <div className="min-h-full bg-canvas flex flex-col">
        <PublicHeader scope={scope} />
        <main className="max-w-2xl mx-auto px-4 py-12 w-full">
          <Card className="p-6 md:p-8">
            <EmptyState
              icon={<Lock />}
              title="This clinician profile is not set to public"
              body={`${doc.name}'s profile is currently configured for internal hospital referrals and registered patients only.`}
              action={
                <div className="flex flex-wrap justify-center gap-2.5">
                  <Button variant="secondary" onClick={() => nav('/doctors')}>
                    Browse public doctors
                  </Button>
                  {isStaff(role) ? (
                    <Button
                      icon={<Eye className="size-4" />}
                      onClick={async () => {
                        await updateProviderPublicSettings(doc.id, { isPublic: true, marketplaceListed: true })
                        toast.success(`${doc.name}'s profile is now public`)
                      }}
                    >
                      Set profile as public now
                    </Button>
                  ) : (
                    <Button onClick={() => nav('/')}>Patient sign in</Button>
                  )}
                </div>
              }
            />
          </Card>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-full bg-canvas flex flex-col">
      <PublicHeader scope={scope} />

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 md:px-6 py-6 md:py-8">
        <button
          onClick={() => nav(`/doctors${scope === 'tenant' ? '?scope=tenant' : ''}`)}
          className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink cursor-pointer"
        >
          <ArrowLeft className="size-4" />
          Back to public directory
        </button>

        <div className="grid lg:grid-cols-[1fr_420px] gap-6 items-start">
          <div className="space-y-6 min-w-0">
            {/* Hero */}
            <Card className="overflow-hidden animate-fade-up">
              <div className="h-28 md:h-32 grain bg-panel relative flex items-start justify-between p-4">
                <span className="inline-flex items-center gap-2 pl-1.5 pr-3 h-8 rounded-lg bg-white/10 ring-1 ring-white/15 text-white text-[12px] font-semibold">
                  <HospitalMark id={doc.hospitalId} brandColor={doc.hospitalBrand} shortName={doc.hospitalShort} size={22} rounded="md" />
                  {doc.hospitalName} · {doc.hospitalCity}
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg bg-white/10 text-white text-[11.5px] font-medium">
                  <Globe className="size-3.5 text-emerald-300" />
                  Verified public profile
                </span>
              </div>

              <div className="px-5 md:px-7 pb-6 -mt-12 relative">
                <div className="flex flex-col md:flex-row md:items-end gap-4">
                  <div className="rounded-full p-1 bg-surface w-fit shadow-card">
                    <Avatar name={doc.name} size={96} online={doc.online} />
                  </div>
                  <div className="flex-1 min-w-0 md:pb-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="font-display text-[28px] md:text-[32px] font-semibold leading-tight">{doc.name}</h1>
                      <BadgeCheck className="size-6 text-brand" />
                      {rule.entitlements.sohFeaturedSpotlight && <Badge tone="ai"><Crown className="size-3" />Featured</Badge>}
                    </div>
                    <div className="text-[14px] text-muted">
                      {doc.title} · {doc.specialty}
                    </div>
                  </div>
                  <Button
                    size="lg"
                    className="lg:hidden"
                    icon={<CalendarCheck className="size-4" />}
                    onClick={() => bookRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  >
                    Book consultation
                  </Button>
                </div>

                <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <HeroStat icon={<Star className="fill-amber-400 text-amber-400" />} value={String(doc.rating)} label={`${doc.reviews.toLocaleString('en-IN')} reviews`} />
                  <HeroStat icon={<Award />} value={`${doc.years} yrs`} label="Clinical experience" />
                  <HeroStat icon={<ShieldCheck />} value={doc.registration} label="Council licence" />
                  <HeroStat icon={<Clock />} value={doc.online ? 'Available' : 'Scheduled'} label={doc.acceptingNewPatients ? 'Accepting new patients' : 'Follow-ups'} />
                </div>

                <div className="mt-5 flex flex-wrap gap-2 text-[12.5px]">
                  {doc.online && <Badge tone="success" dot>Online for video</Badge>}
                  <Badge tone="brand"><Building2 className="size-3" />{doc.department}</Badge>
                  <Badge><Globe className="size-3" />{doc.languages.join(' · ')}</Badge>
                  <Badge>
                    <MapPin className="size-3" />
                    {locations.length > 1
                      ? `${locations.length} practice locations${hospitalCount > 1 ? ` · ${hospitalCount} hospitals` : ''}`
                      : describeLocation(locations[0], brand).title}
                  </Badge>
                  {rule.slotMode === 'order' && <Badge tone="warning"><Headset className="size-3" />Order mode · Front-desk slotted</Badge>}
                </div>
              </div>
            </Card>

            {/* Practice locations */}
            <Card className="animate-fade-up">
              <CardHeader
                icon={<MapPin />}
                title="Practice locations"
                subtitle={
                  locations.length > 1
                    ? `Sees patients at ${locations.length} locations${hospitalCount > 1 ? ` across ${hospitalCount} hospitals` : ''}. Days, times and fees differ by location.`
                    : 'Where this doctor sees patients'
                }
              />
              <div className="px-5 pb-5 grid sm:grid-cols-2 gap-3">
                {locations.map((l) => (
                  <PracticeLocationCard
                    key={l.id}
                    loc={l}
                    doc={doc}
                    showFee={showFee}
                    selected={l.id === activeLoc.id}
                    orderMode={rule.slotMode === 'order' && l.hospitalId === doc.hospitalId}
                    onBook={() => chooseLocation(l.id, true)}
                  />
                ))}
              </div>
            </Card>

            {/* About & Credentials */}
            <Card className="p-5 md:p-6 animate-fade-up">
              <h2 className="font-semibold text-[16px]">Clinical background</h2>
              <p className="text-[14.5px] leading-relaxed text-ink/85 mt-2">{doc.bio}</p>

              <div className="mt-6 grid md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-[12px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
                    <GraduationCap className="size-4" />
                    Education & fellowships
                  </h3>
                  <ol className="mt-3 relative border-l border-line ml-1.5 space-y-3">
                    {doc.education.map((e) => (
                      <li key={e} className="pl-4 relative text-[14px]">
                        <span className="absolute -left-[5px] top-1.5 size-2.5 rounded-full bg-brand ring-4 ring-brand-50" />
                        {e}
                      </li>
                    ))}
                  </ol>
                </div>

                <div>
                  <h3 className="text-[12px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
                    <Globe className="size-4" />
                    Consultation modes & fees
                  </h3>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {doc.languages.map((l) => (
                      <Badge key={l} tone="brand">{l}</Badge>
                    ))}
                  </div>
                  <div className="mt-3 space-y-2 text-[13.5px]">
                    {doc.modes.map((m) => (
                      <div key={m} className="flex items-center gap-2 text-ink/85 [&>svg]:size-4 [&>svg]:text-brand">
                        {MODE_INFO[m].icon}
                        <span>{MODE_INFO[m].label}</span>
                        <span className="ml-auto tabular-nums text-muted font-medium">
                          {showFee ? money(locationFee(undefined, doc.fee, m)) : 'Sign in for fee'}
                        </span>
                      </div>
                    ))}
                  </div>
                  {showFee && feesVary && (
                    <p className="mt-2 text-[12px] text-muted">
                      Standard fees at {describeLocation(locations[0], brand).title}. Visiting-clinic fees are shown under Practice locations.
                    </p>
                  )}
                </div>
              </div>
            </Card>

            {/* Reviews */}
            <Card className="animate-fade-up">
              <CardHeader icon={<Star />} title="Verified patient feedback" subtitle="Submitted by patients following completed consultations" />
              <div className="px-5 pb-5 grid md:grid-cols-[200px_1fr] gap-6">
                <div>
                  <div className="font-display text-[48px] font-semibold leading-none">{doc.rating}</div>
                  <div className="flex gap-0.5 mt-2">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className={cn('size-4', i < Math.round(doc.rating) ? 'fill-amber-400 text-amber-400' : 'text-stone-300')} />
                    ))}
                  </div>
                  <div className="text-[12.5px] text-muted mt-1">{doc.reviews.toLocaleString('en-IN')} verified reviews</div>
                  <div className="mt-4 space-y-1.5">
                    {breakdown.map((v, i) => (
                      <div key={i} className="flex items-center gap-2 text-[12px]">
                        <span className="w-3 text-muted">{5 - i}</span>
                        <div className="flex-1 h-1.5 rounded-full bg-stone-100 overflow-hidden">
                          <div className="h-full bg-amber-400 rounded-full" style={{ width: `${v}%` }} />
                        </div>
                        <span className="w-8 text-right tabular-nums text-muted">{v}%</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-4">
                  {reviews.loading ? (
                    <SkeletonRows rows={3} />
                  ) : (
                    (reviews.data ?? []).map((r) => (
                      <div key={r.id} className="pb-4 border-b border-line last:border-0 last:pb-0">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={r.name} size={32} />
                          <div className="flex-1">
                            <div className="text-[13.5px] font-medium flex items-center gap-1.5">
                              {r.name}
                              {r.verified && (
                                <span className="text-[11px] text-emerald-700 inline-flex items-center gap-0.5">
                                  <ShieldCheck className="size-3" />
                                  Verified visit
                                </span>
                              )}
                            </div>
                            <div className="text-[11.5px] text-muted">{fmtDate(r.date)} · {MODE_INFO[r.mode].label}</div>
                          </div>
                          <div className="flex gap-0.5">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star key={i} className={cn('size-3.5', i < r.rating ? 'fill-amber-400 text-amber-400' : 'text-stone-300')} />
                            ))}
                          </div>
                        </div>
                        <p className="text-[14px] text-ink/80 mt-2 leading-relaxed">{r.text}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </Card>
          </div>

          {/* Right column: Guest Self-Booking */}
          <div ref={bookRef} className="min-w-0 lg:sticky lg:top-24 scroll-mt-24">
            <GuestBookingCard
              doc={doc}
              showFee={showFee}
              locations={locations}
              loc={activeLoc}
              onLocation={(id) => chooseLocation(id)}
            />
          </div>
        </div>
      </main>
    </div>
  )
}

function HeroStat({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-xl bg-stone-50 border border-line/70 p-3">
      <div className="flex items-center gap-1.5 [&>svg]:size-4 text-brand">
        {icon}
        <span className="text-[16px] font-semibold text-ink tabular-nums truncate">{value}</span>
      </div>
      <div className="text-[12px] text-muted mt-0.5 truncate">{label}</div>
    </div>
  )
}

function PracticeLocationCard({
  loc,
  doc,
  showFee,
  selected,
  orderMode,
  onBook,
}: {
  loc: PracticeLocation
  doc: PublicDoctor
  showFee: boolean
  selected: boolean
  orderMode: boolean
  onBook: () => void
}) {
  const { brand } = useBrand()
  const where = describeLocation(loc, brand)
  const next = nextOpening(loc)
  return (
    <div
      className={cn(
        'rounded-xl border p-3.5 flex flex-col gap-2.5 transition-colors',
        selected ? 'border-brand ring-1 ring-brand/30 bg-brand-50/40' : 'border-line',
      )}
    >
      <div className="flex items-start gap-2.5">
        <HospitalMark
          id={loc.hospitalId}
          brandColor={loc.hospitalId === 'h-meridian' ? brand.color : where.brandColor ?? brand.color}
          shortName={where.hospitalShort}
          size={32}
          rounded="md"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[14px] font-semibold leading-tight">{where.title}</span>
            {loc.primary && <Badge tone="brand">Main</Badge>}
          </div>
          <div className="text-[12px] text-muted mt-0.5">{loc.address}</div>
        </div>
      </div>

      <div className="space-y-1 text-[12.5px]">
        <div className="flex items-start gap-1.5 text-ink/85">
          <Building2 className="size-3.5 mt-0.5 shrink-0 text-muted" />
          <span>{loc.room}</span>
        </div>
        {loc.sessions.map((x, i) => (
          <div key={i} className="flex items-start gap-1.5 text-ink/85">
            <Clock className="size-3.5 mt-0.5 shrink-0 text-muted" />
            <span className="tabular-nums">{hoursLabel({ ...loc, sessions: [x] })}</span>
          </div>
        ))}
        {loc.note && <div className="text-[12px] text-muted pl-5">{loc.note}</div>}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {doc.modes.filter((m) => loc.modes.includes(m)).map((m) => (
          <Badge key={m}>
            {m === 'video' ? <Video className="size-3" /> : m === 'text' ? <MessageSquareText className="size-3" /> : <MapPin className="size-3" />}
            {m === 'video' ? 'Video' : m === 'text' ? 'Text' : 'In person'}
          </Badge>
        ))}
        {showFee && <span className="ml-auto text-[13px] font-semibold tabular-nums">{money(locationFee(loc, doc.fee))}</span>}
      </div>

      <div className="mt-auto pt-2.5 border-t border-line flex items-center justify-between gap-2">
        <span className="text-[12px] text-muted min-w-0">
          {orderMode
            ? 'Front desk assigns your time'
            : next
              ? <>Next: <b className="text-ink font-medium">{fmtDay(at(next.day, '12:00'))}, {fmtTime(at(next.day, next.time))}</b></>
              : 'Fully booked for 2 weeks'}
        </span>
        <Button size="sm" variant={selected ? 'primary' : 'secondary'} disabled={!orderMode && !next} onClick={onBook}>
          {selected ? 'Selected' : 'Book here'}
        </Button>
      </div>
    </div>
  )
}

const GUEST_ORDER_WINDOWS: ConsultationOrder['preferredWindow'][] = [
  'Afternoon (13:00–16:30)',
  'Morning (09:00–12:00)',
  'Earliest available',
]

/** Visit types offered at a location (the doctor's own modes that this location runs). */
const modesAt = (doc: PublicDoctor, loc: PracticeLocation) => {
  const here = doc.modes.filter((m) => loc.modes.includes(m))
  return here.length ? here : loc.modes
}

/** The first bookable day at a location, preferring `wanted` (from the URL) when it has free times. */
function pickDay(loc: PracticeLocation, wanted?: number | null) {
  if (wanted != null && wanted >= 0 && wanted < 14 && slotsAt(loc, wanted).some((x) => x.available)) return wanted
  return nextOpening(loc)?.day ?? 0
}

function GuestBookingCard({
  doc,
  showFee,
  locations,
  loc,
  onLocation,
}: {
  doc: PublicDoctor
  showFee: boolean
  locations: PracticeLocation[]
  loc: PracticeLocation
  onLocation: (id: string) => void
}) {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const toast = useToast()
  const { role } = useSession()
  const { brand } = useBrand()
  const ops = useHospitalOps()
  const rule = getDoctorOpsRule(doc.id)
  const where = describeLocation(loc, brand)
  const modesHere = modesAt(doc, loc)

  const [step, setStep] = useState(0)
  const [mode, setMode] = useState<Mode>(() => {
    const m = params.get('mode') as Mode | null
    return m && modesHere.includes(m) ? m : modesHere[0]
  })
  const [day, setDay] = useState(() => {
    const q = params.get('day')
    return pickDay(loc, q !== null && q !== '' && !Number.isNaN(Number(q)) ? Number(q) : null)
  })
  const [slot, setSlot] = useState<string>(() => {
    const q = params.get('slot')
    return q && slotsAt(loc, day).some((x) => x.time === q && x.available) ? q : ''
  })
  const [preferredWindow, setPreferredWindow] = useState<ConsultationOrder['preferredWindow']>('Afternoon (13:00–16:30)')

  // Switching location: its own days, times and visit types apply, so pick again from the first step.
  const shownLoc = useRef(loc.id)
  useEffect(() => {
    if (shownLoc.current === loc.id) return
    shownLoc.current = loc.id
    setDay(pickDay(loc))
    setSlot('')
    setStep(0)
    setMode((m) => (modesAt(doc, loc).includes(m) ? m : modesAt(doc, loc)[0]))
  }, [loc, doc])

  const [guestName, setGuestName] = useState('')
  const [phone, setPhone] = useState('+977 98')
  const [email, setEmail] = useState('')
  const [city, setCity] = useState(doc.hospitalCity)
  const [reason, setReason] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [otpVerified, setOtpVerified] = useState(false)

  const [pay, setPay] = useState<string>('esewa')
  const [done, setDone] = useState<GuestBookingRecord | null>(null)
  const [orderDone, setOrderDone] = useState<ConsultationOrder | null>(null)

  // Order mode is the home hospital's front-desk process; visiting clinics elsewhere publish their own slots.
  const isOrderMode = rule.slotMode === 'order' && mode !== 'text' && loc.hospitalId === doc.hospitalId

  useEffect(() => {
    if (mode !== 'in-person' && pay === 'clinic') setPay('esewa')
  }, [mode, pay])

  const days = Array.from({ length: 14 }, (_, i) => {
    const times = slotsAt(loc, i)
    const now = new Date().toTimeString().slice(0, 5)
    // Today's session already finished, as opposed to every time being taken.
    const over = i === 0 && times.length > 0 && times.every((x) => x.time <= now)
    return { i, iso: at(i, '12:00'), open: times.length > 0, over, free: times.filter((x) => x.available).length }
  })
  const slots = slotsAt(loc, day)
  const fee = locationFee(loc, doc.fee, mode)
  const startIso = slot ? at(day, slot) : at(day, sessionsOn(loc, day)[0]?.start ?? '10:00')

  // Preferred windows that overlap this location's hours on the chosen day.
  const daySessions = sessionsOn(loc, day)
  const orderWindows = GUEST_ORDER_WINDOWS.filter((w) =>
    w === 'Earliest available'
      ? true
      : w.startsWith('Morning')
        ? daySessions.some((x) => x.start < '12:00')
        : daySessions.some((x) => x.end > '13:00'),
  )
  const orderWindowKey = orderWindows.join('|')
  useEffect(() => {
    if (!orderWindowKey.split('|').includes(preferredWindow)) setPreferredWindow(orderWindowKey.split('|')[0] as ConsultationOrder['preferredWindow'])
  }, [orderWindowKey, preferredWindow])

  const [submitBooking, submitting] = useAction(
    async () => {
      if (isOrderMode) {
        const ord = await placeConsultationOrder({
          patientName: guestName.trim(),
          phone: phone.trim(),
          hospitalId: loc.hospitalId,
          hospitalShort: where.hospitalShort,
          locationId: loc.id,
          providerId: doc.id,
          providerName: doc.name,
          specialty: doc.specialty,
          mode,
          preferredDayOffset: day,
          preferredWindow,
          reason: reason.trim() || 'Guest consultation order',
          fee,
          paid: pay !== 'clinic',
        })
        setOrderDone(ord)
        return null
      }
      const booked = await bookGuestAppointment({
        doctor: doc,
        mode,
        startIso,
        patientName: guestName.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        city: city.trim() || doc.hospitalCity,
        reason: reason.trim() || 'Consultation',
        paymentMethod: PAY_METHODS.find((m) => m.id === pay)?.label ?? pay,
        paid: pay !== 'clinic',
        location: loc,
        brand,
      })
      setDone(booked)
      return booked
    },
    {
      success: isOrderMode
        ? 'Guest consultation order placed — the hospital front desk will assign your exact slot'
        : 'Guest booking confirmed — SMS & WhatsApp confirmation sent',
    },
  )

  if (!doc.guestBookingEnabled) {
    return (
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="size-9 rounded-xl bg-stone-100 text-ink grid place-items-center">
            <Lock className="size-4.5" />
          </span>
          <div>
            <h2 className="font-semibold text-[15.5px]">Patient sign-in required</h2>
            <p className="text-[12.5px] text-muted">Direct guest booking is disabled for this clinician</p>
          </div>
        </div>
        <p className="text-[13.5px] text-muted leading-relaxed">
          {doc.name} accepts online bookings from registered hospital patients, or by phone through the hospital’s front desk.
        </p>
        <div className="grid gap-2">
          <Button onClick={() => nav('/')}>Sign in to book</Button>
          <Button variant="secondary" onClick={() => nav('/register')}>Create patient account</Button>
          <Button
            variant="ghost"
            icon={<Phone className="size-4" />}
            onClick={() => toast.success('Callback requested — the hospital front desk will call you back during OPD hours')}
          >
            Request a callback from the hospital
          </Button>
        </div>
      </Card>
    )
  }

  if (orderDone) {
    return (
      <Card className="p-6 text-center animate-fade-up">
        <div className="mx-auto size-14 rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-200 grid place-items-center">
          <Headset className="size-7" />
        </div>
        <h2 className="font-display text-[24px] font-semibold mt-4">Consultation order placed</h2>
        <p className="text-[13.5px] text-muted mt-1">
          {MODE_INFO[orderDone.mode].label} request with {orderDone.providerName}
        </p>

        <div className="mt-5 rounded-2xl bg-stone-50 border border-line/70 p-4 text-left space-y-2 text-[13.5px]">
          <Row label="Order ref" value={orderDone.orderRef} />
          <Row label="Location" value={where.title} />
          <Row label="Preferred window" value={`${fmtDay(at(orderDone.preferredDayOffset, '12:00'))} · ${orderDone.preferredWindow}`} />
          <Row label="Slot status" value="Front desk assigning exact time" />
          <Row label="Patient" value={`${orderDone.patientName} · ${orderDone.phone}`} />
          <Row label={orderDone.paid ? 'Paid' : 'Due at clinic'} value={money(orderDone.fee)} />
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-brand-50 text-brand-700 p-3 text-left text-[12.5px]">
          <BellRing className="size-4 shrink-0 mt-0.5" />
          <span>
            The hospital front desk will confirm your exact OPD token / video slot via SMS & WhatsApp to {orderDone.phone}, plus send a {ops.preAlert.leadMinutes}-minute pre-visit alert.
          </span>
        </div>

        <div className="mt-5 grid gap-2">
          <Button onClick={() => nav('/register')}>Create account to track order</Button>
          <Button
            variant="ghost"
            onClick={() => {
              setOrderDone(null)
              setStep(0)
              setSlot('')
              setReason('')
            }}
          >
            Place another order
          </Button>
        </div>
      </Card>
    )
  }

  if (done) {
    return (
      <Card className="p-6 text-center animate-fade-up">
        <div className="mx-auto size-14 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 grid place-items-center">
          <Check className="size-7" strokeWidth={2.5} />
        </div>
        <h2 className="font-display text-[24px] font-semibold mt-4">Guest booking confirmed</h2>
        <p className="text-[13.5px] text-muted mt-1">
          {MODE_INFO[done.mode].label} with {done.doctorName}
        </p>

        <div className="mt-5 rounded-2xl bg-stone-50 border border-line/70 p-4 text-left space-y-2 text-[13.5px]">
          <Row label="Booking ref" value={done.ref} />
          {done.mode !== 'text' && <Row label="When" value={`${fmtDay(done.startIso)}, ${fmtTime(done.startIso)}`} />}
          <Row label="Patient" value={done.patientName} />
          <Row label={done.mode === 'in-person' ? 'Where' : 'Hospital'} value={done.mode === 'in-person' ? done.location : done.hospitalName} />
          <Row label={done.paid ? 'Paid via ' + done.paymentMethod : 'Due at clinic'} value={money(done.fee)} />
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-brand-50 text-brand-700 p-3 text-left text-[12.5px]">
          <BellRing className="size-4 shrink-0 mt-0.5" />
          <span>
            {done.mode === 'video'
              ? `Browser video join link sent via SMS & WhatsApp to ${done.phone}. Pre-visit alert set for ${ops.preAlert.leadMinutes} minutes before.`
              : `OPD token & directions sent via SMS & WhatsApp to ${done.phone}. Pre-visit alert set for ${ops.preAlert.leadMinutes} minutes before.`}
          </span>
        </div>

        <div className="mt-5 grid gap-2">
          {done.mode !== 'text' && (
            <Button
              variant="secondary"
              icon={<CalendarPlus className="size-4" />}
              onClick={() =>
                addToCalendar({
                  title: `${MODE_INFO[done.mode].label} — ${done.doctorName}`,
                  start: done.startIso,
                  minutes: done.duration,
                  location: done.mode === 'video' ? 'Second Option Health · Video consult' : done.location,
                })
              }
            >
              Add to calendar
            </Button>
          )}
          <Button onClick={() => nav('/register')}>Create account to save records</Button>
          <Button
            variant="ghost"
            onClick={() => {
              setDone(null)
              setStep(0)
              setSlot('')
              setReason('')
            }}
          >
            Book another visit
          </Button>
        </div>
      </Card>
    )
  }

  const canStep0 = mode === 'text' || isOrderMode || !!slot
  const canStep1 = guestName.trim().length >= 2 && phone.replace(/\D/g, '').length >= 8 && otpVerified

  return (
    <Card className="overflow-hidden animate-fade-up">
      <div className="px-5 pt-5 pb-4 border-b border-line">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-[16px]">{isOrderMode ? 'Place consultation order' : 'Book as guest'}</h2>
            <p className="text-[12px] text-muted">{isOrderMode ? 'Front desk confirms exact slot · OTP verified' : 'No account needed · verify mobile via OTP'}</p>
          </div>
          <Badge tone="brand">Step {step + 1} / 3</Badge>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          {STEPS.map((s, i) => (
            <button
              key={s}
              type="button"
              onClick={() => i < step && setStep(i)}
              className={cn('text-left', i < step && 'cursor-pointer')}
            >
              <div className={cn('h-1 rounded-full transition-colors', i <= step ? 'bg-brand' : 'bg-stone-200')} />
              <div className={cn('text-[11px] mt-1.5 font-medium truncate', i === step ? 'text-ink' : 'text-muted')}>{s}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="p-5 space-y-4">
        {step === 0 && (
          <>
            {locations.length > 1 ? (
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-1.5">Location</div>
                <div className="space-y-1.5" role="radiogroup" aria-label="Practice location">
                  {locations.map((l) => {
                    const w = describeLocation(l, brand)
                    const sel = l.id === loc.id
                    const next = nextOpening(l)
                    const ordered = rule.slotMode === 'order' && l.hospitalId === doc.hospitalId
                    return (
                      <button
                        key={l.id}
                        type="button"
                        role="radio"
                        aria-checked={sel}
                        onClick={() => onLocation(l.id)}
                        className={cn(
                          'w-full p-2.5 rounded-xl border text-left flex items-start gap-2.5 transition cursor-pointer',
                          sel ? 'border-brand bg-brand-50/70 ring-1 ring-brand/30' : 'border-line hover:border-stone-300',
                        )}
                      >
                        <MapPin className={cn('size-4 mt-0.5 shrink-0', sel ? 'text-brand' : 'text-muted')} />
                        <span className="flex-1 min-w-0">
                          <span className="block text-[13px] font-semibold leading-tight truncate">{w.title}</span>
                          <span className="block text-[11.5px] text-muted truncate tabular-nums">{w.city} · {hoursLabel(l)}</span>
                        </span>
                        <span className="text-right shrink-0">
                          {showFee && <span className="block text-[12px] font-semibold tabular-nums">{money(locationFee(l, doc.fee))}</span>}
                          <span className="block text-[11px] text-muted">
                            {ordered ? 'By order' : next ? `${fmtDay(at(next.day, '12:00'))}` : 'Full'}
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2 text-[12.5px] text-muted">
                <MapPin className="size-4 text-brand shrink-0 mt-0.5" />
                <span>
                  <b className="text-ink font-medium">{where.title}</b> · <span className="tabular-nums">{hoursLabel(loc)}</span>
                </span>
              </div>
            )}

            <div className="grid grid-cols-3 gap-1.5">
              {modesHere.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={cn(
                    'p-2.5 rounded-xl border text-left transition cursor-pointer',
                    mode === m ? 'border-brand bg-brand-50/70 ring-1 ring-brand/30' : 'border-line hover:border-stone-300',
                  )}
                >
                  <div className="flex items-center justify-between text-brand [&>svg]:size-4">
                    {MODE_INFO[m].icon}
                    {showFee && (
                      <span className="text-[11.5px] font-semibold text-ink tabular-nums">
                        {money(locationFee(loc, doc.fee, m))}
                      </span>
                    )}
                  </div>
                  <div className="text-[12.5px] font-semibold mt-1.5 truncate">{MODE_INFO[m].label.split(' ')[0]}</div>
                </button>
              ))}
            </div>

            {mode === 'text' ? (
              <div className="rounded-xl bg-stone-50 border border-line p-4 text-[13px] text-muted">
                Async text consultation starts immediately after confirmation. {doc.name} typically responds within <b className="text-ink">2 hours</b>.
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-[13px] font-semibold">{fmtDate(days[day].iso, { month: 'long', year: 'numeric' })}</div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      aria-label="Earlier"
                      onClick={() => document.getElementById('guest-daystrip')?.scrollBy({ left: -220, behavior: 'smooth' })}
                      className="size-7 rounded-lg hover:bg-stone-100 grid place-items-center cursor-pointer"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Later"
                      onClick={() => document.getElementById('guest-daystrip')?.scrollBy({ left: 220, behavior: 'smooth' })}
                      className="size-7 rounded-lg hover:bg-stone-100 grid place-items-center cursor-pointer"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </div>
                </div>

                <div id="guest-daystrip" className="flex gap-2 overflow-x-auto scroll-thin pb-2 -mx-1 px-1">
                  {days.map((d) => {
                    const dt = new Date(d.iso)
                    const sel = d.i === day
                    const bookable = d.free > 0
                    return (
                      <button
                        key={d.i}
                        type="button"
                        disabled={!bookable}
                        title={!d.open ? `Not at ${where.title} on this day` : d.over ? 'Today’s session has ended' : !bookable ? 'No free times left' : undefined}
                        onClick={() => {
                          setDay(d.i)
                          setSlot('')
                        }}
                        className={cn(
                          'shrink-0 w-14 py-2 rounded-xl border text-center transition',
                          sel
                            ? 'bg-panel border-panel text-white'
                            : bookable
                              ? 'border-line hover:border-stone-300 cursor-pointer'
                              : 'border-transparent bg-stone-50 text-stone-400 cursor-not-allowed',
                        )}
                      >
                        <div className={cn('text-[11px] font-medium', sel ? 'text-white/70' : 'text-muted')}>
                          {d.i === 0 ? 'Today' : dt.toLocaleDateString('en-GB', { weekday: 'short' })}
                        </div>
                        <div className="text-[16px] font-semibold tabular-nums">{dt.getDate()}</div>
                        <div className={cn('text-[10px] font-medium mt-0.5', sel ? 'text-white/70' : bookable ? 'text-emerald-700' : 'text-stone-400')}>
                          {!d.open ? 'Off' : d.over ? 'Closed' : !bookable ? 'Full' : isOrderMode ? 'Clinic' : `${d.free} free`}
                        </div>
                      </button>
                    )
                  })}
                </div>

                {isOrderMode ? (
                  <div className="mt-3 space-y-2.5">
                    <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3 text-[12px] text-ink/85">
                      <div className="font-semibold text-amber-900 flex items-center gap-1.5">
                        <Headset className="size-3.5 text-amber-700" />
                        Visiting specialist · Front-desk coordinated
                      </div>
                      <div className="mt-0.5">
                        {loc.primary && rule.visitingNote
                          ? rule.visitingNote
                          : `${doc.name} sees patients at ${where.title} ${hoursLabel(loc)}.`}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      {orderWindows.map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => setPreferredWindow(w)}
                          className={cn(
                            'w-full h-9.5 px-3 rounded-xl border text-left text-[12.5px] font-medium flex items-center justify-between transition cursor-pointer',
                            preferredWindow === w ? 'bg-brand text-white border-brand' : 'border-line hover:border-brand/60',
                          )}
                        >
                          <span>{w}</span>
                          {preferredWindow === w && <Check className="size-3.5" />}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : !slots.some((x) => x.available) ? (
                  <div className="mt-3 rounded-xl bg-stone-50 border border-line p-3 text-[12.5px] text-muted">
                    {slots.length ? 'All times on this day are taken.' : `${doc.name} isn’t at ${where.title} on this day.`} Pick another day above
                    {locations.length > 1 ? ' or another location.' : '.'}
                  </div>
                ) : (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {slots.map((s) => (
                      <button
                        key={s.time}
                        type="button"
                        disabled={!s.available}
                        onClick={() => setSlot(s.time)}
                        className={cn(
                          'h-9.5 rounded-xl text-[12.5px] font-medium tabular-nums border transition cursor-pointer',
                          slot === s.time
                            ? 'bg-brand text-white border-brand'
                            : s.available
                              ? 'border-line hover:border-brand hover:text-brand'
                              : 'border-transparent bg-stone-50 text-stone-500 line-through cursor-not-allowed',
                        )}
                      >
                        {fmtTime(at(0, s.time))}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {role !== 'patient' && role !== 'family' && (
              <div className="rounded-xl bg-stone-50 border border-line px-3.5 py-2.5 text-[12px] text-muted flex items-center justify-between gap-2">
                <span>Already a patient or member?</span>
                <Link to={doc.isPrimaryTenant ? '/' : '/register'} className="text-brand font-semibold hover:underline shrink-0">
                  Sign in for member benefits →
                </Link>
              </div>
            )}
          </>
        )}

        {step === 1 && (
          <div className="space-y-3.5">
            <Field label="Patient full name">
              <Input placeholder="e.g. Suman Adhikari" value={guestName} onChange={(e) => setGuestName(e.target.value)} autoFocus />
            </Field>
            <div className="grid sm:grid-cols-[1.2fr_1fr] gap-3">
              <Field label="Mobile number (for join link)">
                <Input icon={<Phone />} value={phone} onChange={(e) => { setPhone(e.target.value); setOtpVerified(false) }} />
              </Field>
              <Field label="City">
                <Input value={city} onChange={(e) => setCity(e.target.value)} />
              </Field>
            </div>
            <Field label="Reason for consultation">
              <Textarea
                placeholder="Briefly describe symptoms or questions for the doctor"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="min-h-[68px]"
              />
            </Field>

            {/* Quick SMS OTP verification */}
            <div className="rounded-xl bg-stone-50 border border-line p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-medium text-ink">
                  {otpVerified ? 'Mobile verified via OTP' : 'Verify mobile via SMS OTP'}
                </span>
                {otpVerified ? (
                  <Badge tone="success" dot>Verified</Badge>
                ) : !otpSent ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={phone.replace(/\D/g, '').length < 8}
                    onClick={() => {
                      setOtpSent(true)
                      toast.info(`Verification code sent to ${phone}`)
                    }}
                  >
                    Send code
                  </Button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setOtpCode('482913')
                      setOtpVerified(true)
                      toast.success('Mobile number verified')
                    }}
                    className="text-[12px] font-medium text-brand hover:underline cursor-pointer"
                  >
                    Auto-fill demo OTP
                  </button>
                )}
              </div>

              {otpSent && !otpVerified && (
                <div className="flex gap-2">
                  <Input
                    placeholder="6-digit code (try 482913)"
                    value={otpCode}
                    maxLength={6}
                    onChange={(e) => {
                      const v = e.target.value.replace(/\D/g, '')
                      setOtpCode(v)
                      if (v.length === 6) {
                        setOtpVerified(true)
                        toast.success('Mobile number verified')
                      }
                    }}
                    className="font-mono tabular-nums"
                  />
                  <Button
                    size="sm"
                    disabled={otpCode.length !== 6}
                    onClick={() => {
                      setOtpVerified(true)
                      toast.success('Mobile number verified')
                    }}
                  >
                    Verify
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-stone-50 border border-line/70 p-4 space-y-2 text-[13.5px]">
              <Row label="Clinician" value={doc.name} />
              <Row label="Hospital" value={where.hospitalName} />
              {mode !== 'text' && <Row label="Location" value={mode === 'in-person' ? `${where.title} · ${loc.room}` : where.title} />}
              <Row label="Visit" value={isOrderMode ? `${MODE_INFO[mode].label} (Order)` : MODE_INFO[mode].label} />
              {mode !== 'text' && (
                <Row
                  label={isOrderMode ? 'Preferred window' : 'When'}
                  value={isOrderMode ? `${fmtDay(days[day].iso)} · ${preferredWindow}` : `${fmtDay(startIso)}, ${fmtTime(startIso)}`}
                />
              )}
              <Row label="Guest patient" value={`${guestName} · ${phone}`} />
              <div className="flex items-center justify-between pt-2 border-t border-line">
                <span className="font-semibold">Consultation fee</span>
                <span className="font-display text-[21px] font-semibold tabular-nums">{money(fee)}</span>
              </div>
            </div>

            <div>
              <div className="text-[13px] font-medium text-ink/80 mb-2">Payment method</div>
              <div className="space-y-1.5">
                {PAY_METHODS.filter((m) => m.id !== 'clinic' || mode === 'in-person').map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPay(m.id)}
                    className={cn(
                      'w-full flex items-center gap-3 h-11 px-3 rounded-xl border text-left transition cursor-pointer',
                      pay === m.id ? 'border-brand bg-brand-50/50 ring-1 ring-brand/30' : 'border-line hover:border-stone-300',
                    )}
                  >
                    <span className={cn('size-7.5 rounded-lg grid place-items-center', pay === m.id ? 'bg-brand text-white' : 'bg-stone-100 text-ink/70')}>
                      {m.icon}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13px] font-medium leading-tight truncate">{m.label}</span>
                      <span className="block text-[11px] text-muted truncate">{m.sub}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="px-5 py-3.5 border-t border-line bg-stone-50/60 flex items-center gap-2">
        {step > 0 && (
          <Button variant="ghost" onClick={() => setStep((s) => s - 1)} icon={<ChevronLeft className="size-4" />}>
            Back
          </Button>
        )}
        <div className="flex-1 text-[12px] text-muted truncate">
          {step === 0 && slot && mode !== 'text' && (
            <>
              {fmtDay(startIso)} · {fmtTime(startIso)}
            </>
          )}
        </div>
        {step === 0 && (
          <Button disabled={!canStep0} onClick={() => setStep(1)}>
            Continue <ChevronRight className="size-4" />
          </Button>
        )}
        {step === 1 && (
          <Button disabled={!canStep1} onClick={() => setStep(2)}>
            Review & pay <ChevronRight className="size-4" />
          </Button>
        )}
        {step === 2 && (
          <Button loading={submitting} onClick={() => submitBooking()} icon={<ShieldCheck className="size-4" />}>
            {isOrderMode ? (pay === 'clinic' ? 'Place order' : `Pay ${money(fee)} & place order`) : pay === 'clinic' ? 'Confirm booking' : `Pay ${money(fee)}`}
          </Button>
        )}
      </div>
    </Card>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-muted">{label}</span>
      <span className="font-medium text-right">{value}</span>
    </div>
  )
}
