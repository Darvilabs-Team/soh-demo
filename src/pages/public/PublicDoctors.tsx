import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft, BadgeCheck, Building2, CalendarCheck, CheckCircle2, Crown, Globe, Headset, Lock, MapPin, MessageSquareText,
  Search, ShieldCheck, SlidersHorizontal, Star, Stethoscope, UserPlus, Video, X,
} from '../../components/icons'
import { Avatar, Badge, Button, Card, Drawer, EmptyState, Input, Select, ThemeToggle, Toggle } from '../../components/ui'
import { BrandMark } from '../../components/ConsoleShell'
import { HospitalMark, SohLogoMark } from '../../components/HospitalLogo'
import { isStaff, useBrand, useSession } from '../../lib/hooks'
import { at, DEPARTMENTS, type Mode } from '../../lib/data'
import { cn, fmtDay, fmtTime, money } from '../../lib/utils'
import {
  getLiveSlotTimes,
  getVisiblePublicDoctors,
  usePublicDirectory,
  type PublicDoctor,
} from '../../lib/mock/publicDirectory'
import { getDoctorOpsRule, useHospitalOps } from '../../lib/mock/hospitalOps'

const MODE_META: Record<Mode, { label: string; icon: ReactNode }> = {
  video: { label: 'Video', icon: <Video className="size-3.5" /> },
  'in-person': { label: 'In-person', icon: <MapPin className="size-3.5" /> },
  text: { label: 'Text', icon: <MessageSquareText className="size-3.5" /> },
}

const FEES = [
  { id: 'any', label: 'Any fee', min: 0, max: Infinity },
  { id: 'lt1000', label: 'Under Rs. 1,000', min: 0, max: 999 },
  { id: '1000-1400', label: 'Rs. 1,000 – 1,400', min: 1000, max: 1400 },
  { id: 'gt1400', label: 'Above Rs. 1,400', min: 1401, max: Infinity },
]

type Sort = 'recommended' | 'soonest' | 'rating' | 'fee' | 'experience'
type Scope = 'network' | 'tenant'

export function PublicHeader({
  scope,
  onScopeChange,
}: {
  scope: Scope
  onScopeChange?: (s: Scope) => void
}) {
  const { brand } = useBrand()
  const { role } = useSession()
  const nav = useNavigate()
  const staffPreview = isStaff(role)
  const patientSignedIn = role === 'patient' || role === 'family'

  return (
    <>
      {staffPreview && (
        <div className="bg-panel text-white border-b border-white/10">
          <div className="max-w-[1280px] mx-auto px-4 md:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
            <span className="inline-flex items-center gap-2 text-white/85">
              <span className="size-2 rounded-full bg-emerald-400" />
              Viewing live <b>Guest Public Directory</b> as staff ({role}) — changes to public visibility apply immediately here.
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => nav(role === 'admin' ? '/app/team' : '/app')}
                className="text-brand-200 hover:text-white font-medium cursor-pointer"
              >
                Configure visibility
              </button>
              <span className="text-white/30">·</span>
              <button
                type="button"
                onClick={() => nav('/app')}
                className="inline-flex items-center gap-1 text-white hover:text-brand-200 font-medium cursor-pointer"
              >
                <ArrowLeft className="size-3.5" /> Back to console
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-md border-b border-line">
        <div className="max-w-[1280px] mx-auto px-4 md:px-6 h-16 flex items-center gap-3 justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/doctors" className="flex items-center gap-2.5 min-w-0">
              {scope === 'network' ? (
                <SohLogoMark size={36} />
              ) : (
                <BrandMark size={36} />
              )}
              <span className="leading-tight min-w-0">
                <span className="block font-semibold text-[14.5px] text-ink truncate">
                  {scope === 'network' ? 'Second Option Health' : brand.name}
                </span>
                <span className="block text-[11px] text-muted truncate">
                  {scope === 'network' ? 'Multi-hospital SaaS doctor directory' : `Public front door · ${brand.domain}`}
                </span>
              </span>
            </Link>

            {onScopeChange && (
              <div className="hidden md:inline-flex items-center p-0.5 rounded-lg bg-stone-100 border border-line text-[12px] ml-3">
                <button
                  type="button"
                  onClick={() => onScopeChange('network')}
                  className={cn(
                    'h-7 px-2.5 rounded-md font-medium transition cursor-pointer',
                    scope === 'network' ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink',
                  )}
                >
                  SOH Network
                </button>
                <button
                  type="button"
                  onClick={() => onScopeChange('tenant')}
                  className={cn(
                    'h-7 px-2.5 rounded-md font-medium transition cursor-pointer',
                    scope === 'tenant' ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink',
                  )}
                >
                  {brand.short} only
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <nav className="hidden sm:flex items-center gap-1 mr-1">
              <Link
                to="/doctors?scope=tenant"
                className="h-9 px-3 rounded-lg text-[13px] font-medium text-ink/70 hover:text-ink hover:bg-ink/[0.04] inline-flex items-center"
              >
                Find a doctor
              </Link>
              <Link
                to="/blog"
                className="h-9 px-3 rounded-lg text-[13px] font-medium text-ink/70 hover:text-ink hover:bg-ink/[0.04] inline-flex items-center"
              >
                Health library
              </Link>
            </nav>
            <ThemeToggle />
            {patientSignedIn ? (
              <Button size="sm" onClick={() => nav('/portal')}>Open patient portal</Button>
            ) : staffPreview ? (
              <Button size="sm" variant="secondary" onClick={() => nav('/app')}>Console</Button>
            ) : (
              <>
                <Button size="sm" variant="ghost" onClick={() => nav('/')}>Sign in</Button>
                <Button size="sm" icon={<UserPlus className="size-3.5" />} onClick={() => nav('/register')}>
                  Register
                </Button>
              </>
            )}
          </div>
        </div>
      </header>
    </>
  )
}

function quickOpenSlots(d: PublicDoctor): { dayOffset: number; dayLabel: string; times: string[] } {
  const rawDay = Math.min(
    13,
    Math.max(
      0,
      Math.round(
        (new Date(new Date(d.nextSlot).toDateString()).getTime() - new Date(new Date().toDateString()).getTime()) /
          86400000,
      ),
    ),
  )
  for (let off = rawDay; off <= Math.min(13, rawDay + 2); off++) {
    const open = getLiveSlotTimes(off).filter((s) => s.available).map((s) => s.time)
    if (open.length > 0) {
      return { dayOffset: off, dayLabel: fmtDay(at(off, '12:00')), times: open.slice(0, 3) }
    }
  }
  return { dayOffset: 1, dayLabel: 'Tomorrow', times: ['09:30', '10:00', '11:00'] }
}

export default function PublicDoctors() {
  const nav = useNavigate()
  const { brand } = useBrand()
  const [params, setParams] = useSearchParams()
  const store = usePublicDirectory()
  useHospitalOps()

  const scope: Scope = params.get('scope') === 'tenant' ? 'tenant' : 'network'
  const setScope = (s: Scope) => {
    const next = new URLSearchParams(params)
    if (s === 'tenant') next.set('scope', 'tenant')
    else next.delete('scope')
    setHospital('')
    setParams(next, { replace: true })
  }

  const [search, setSearch] = useState(params.get('q') ?? '')
  const [dept, setDept] = useState(params.get('dept') ?? '')
  const [hospital, setHospital] = useState(params.get('hospital') ?? '')
  const [city, setCity] = useState('')
  const [mode, setMode] = useState<Mode | ''>('')
  const [lang, setLang] = useState('')
  const [today, setToday] = useState(false)
  const [fee, setFee] = useState('any')
  const [sort, setSort] = useState<Sort>('recommended')
  const [filtersOpen, setFiltersOpen] = useState(false)

  // Recomputes automatically whenever store changes (isPublic, marketplace syndication, brand, etc.)
  const visible = useMemo(
    () => getVisiblePublicDoctors(scope, brand),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scope, brand, store],
  )

  const hospitals = useMemo(() => {
    const m = new Map<string, { id: string; name: string; city: string }>()
    visible.forEach((d) => m.set(d.hospitalId, { id: d.hospitalId, name: d.hospitalName, city: d.hospitalCity }))
    return Array.from(m.values())
  }, [visible])

  const cities = useMemo(() => Array.from(new Set(visible.map((d) => d.hospitalCity))).sort(), [visible])
  const languages = useMemo(() => Array.from(new Set(visible.flatMap((d) => d.languages))).sort(), [visible])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const feeBand = FEES.find((x) => x.id === fee)!
    const list = visible.filter((d) => {
      if (q && !(d.name + ' ' + d.specialty + ' ' + d.department + ' ' + d.hospitalName + ' ' + d.hospitalCity).toLowerCase().includes(q)) return false
      if (dept && d.department !== dept) return false
      if (scope === 'network' && hospital && d.hospitalId !== hospital) return false
      if (city && d.hospitalCity !== city) return false
      if (mode && !d.modes.includes(mode)) return false
      if (lang && !d.languages.includes(lang)) return false
      if (today && quickOpenSlots(d).dayLabel !== 'Today') return false
      if (d.fee < feeBand.min || d.fee > feeBand.max) return false
      return true
    })

    return [...list].sort((a, b) =>
      sort === 'rating'
        ? b.rating - a.rating
        : sort === 'fee'
          ? a.fee - b.fee
          : sort === 'soonest'
            ? a.nextSlot.localeCompare(b.nextSlot)
            : sort === 'experience'
              ? b.years - a.years
              : Number(b.online) - Number(a.online) || b.rating * Math.log(b.reviews) - a.rating * Math.log(a.reviews),
    )
  }, [visible, search, dept, scope, hospital, city, mode, lang, today, fee, sort])

  const clearAll = () => {
    setSearch('')
    setDept('')
    setHospital('')
    setCity('')
    setMode('')
    setLang('')
    setToday(false)
    setFee('any')
  }

  const activeFilters = [
    hospital && { k: 'hosp', label: hospitals.find((h) => h.id === hospital)?.name ?? hospital, clear: () => setHospital('') },
    city && { k: 'city', label: city, clear: () => setCity('') },
    mode && { k: 'mode', label: MODE_META[mode].label, clear: () => setMode('') },
    lang && { k: 'lang', label: lang, clear: () => setLang('') },
    today && { k: 'today', label: 'Available today', clear: () => setToday(false) },
    fee !== 'any' && { k: 'fee', label: FEES.find((x) => x.id === fee)!.label, clear: () => setFee('any') },
  ].filter(Boolean) as { k: string; label: string; clear: () => void }[]

  const filterPanel = (
    <div className="space-y-5">
      {scope === 'network' && (
        <FilterGroup label="Hospital">
          <Select value={hospital} onChange={(e) => setHospital(e.target.value)}>
            <option value="">All network hospitals ({hospitals.length})</option>
            {hospitals.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} · {h.city}
              </option>
            ))}
          </Select>
        </FilterGroup>
      )}
      {scope === 'network' && cities.length > 1 && (
        <FilterGroup label="City">
          <Select value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">All cities</option>
            {cities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </FilterGroup>
      )}
      <FilterGroup label="Visit type">
        <div className="flex flex-wrap gap-2">
          {(['', 'video', 'in-person', 'text'] as const).map((m) => (
            <Chip key={m || 'all'} active={mode === m} onClick={() => setMode(m)}>
              {m ? (
                <>
                  {MODE_META[m].icon}
                  {MODE_META[m].label}
                </>
              ) : (
                'Any'
              )}
            </Chip>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup label="Language">
        <Select value={lang} onChange={(e) => setLang(e.target.value)}>
          <option value="">Any language</option>
          {languages.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </Select>
      </FilterGroup>
      {store.tenantConfig.showFeesPublicly && (
        <FilterGroup label="Consultation fee">
          <Select value={fee} onChange={(e) => setFee(e.target.value)}>
            {FEES.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </Select>
        </FilterGroup>
      )}
      <Toggle checked={today} onChange={setToday} label="Available today" description="Clinicians with open slots today" />
    </div>
  )

  const tenantDirectoryDisabled = scope === 'tenant' && !store.tenantConfig.publicDirectoryEnabled

  return (
    <div className="min-h-full bg-canvas flex flex-col">
      <PublicHeader scope={scope} onScopeChange={setScope} />

      {/* Hero banner */}
      <section className="bg-panel text-white grain border-b border-white/10">
        <div className="max-w-[1280px] mx-auto px-4 md:px-6 py-8 md:py-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-[12px] font-medium text-white/75 border border-white/15 bg-white/[0.05] px-3 py-1 rounded-md mb-3">
                <Globe className="size-3.5 text-emerald-400" />
                {scope === 'network'
                  ? `Second Option Health SaaS Marketplace · ${hospitals.length} participating hospitals`
                  : `${brand.name} · Public Doctor Directory`}
              </div>
              <h1 className="font-display text-[30px] sm:text-[36px] md:text-[42px] leading-[1.08] font-semibold tracking-tight">
                {scope === 'network'
                  ? 'Find verified specialists across partner hospitals.'
                  : `Book ${brand.short} specialists online — no account needed.`}
              </h1>
              <p className="mt-2.5 text-[14.5px] text-white/70 leading-relaxed">
                {scope === 'network'
                  ? 'Search public clinician profiles published by hospitals on Second Option Health, compare credentials and real-time availability, and book video or in-clinic visits directly as a guest.'
                  : `Browse clinicians whose profiles are published to ${brand.domain}, inspect qualifications and verified reviews, and reserve a slot with mobile OTP verification.`}
              </p>
            </div>

            {/* Mobile scope switcher */}
            <div className="flex md:hidden items-center p-1 rounded-lg bg-white/10 text-[12.5px] w-fit">
              <button
                type="button"
                onClick={() => setScope('network')}
                className={cn('h-8 px-3 rounded-md font-medium cursor-pointer', scope === 'network' ? 'bg-surface text-ink' : 'text-white/75')}
              >
                SOH Network
              </button>
              <button
                type="button"
                onClick={() => setScope('tenant')}
                className={cn('h-8 px-3 rounded-md font-medium cursor-pointer', scope === 'tenant' ? 'bg-surface text-ink' : 'text-white/75')}
              >
                {brand.short} only
              </button>
            </div>

            <div className="grid grid-cols-3 gap-4 sm:gap-6 border-t lg:border-t-0 border-white/10 pt-4 lg:pt-0 text-left">
              <div>
                <div className="text-[22px] font-semibold tabular-nums">{visible.length}</div>
                <div className="text-[12px] text-white/60">Public doctors</div>
              </div>
              <div>
                <div className="text-[22px] font-semibold tabular-nums">{visible.filter((d) => d.online).length}</div>
                <div className="text-[12px] text-white/60">Online for video</div>
              </div>
              <div>
                <div className="text-[22px] font-semibold tabular-nums">SMS OTP</div>
                <div className="text-[12px] text-white/60">Instant guest booking</div>
              </div>
            </div>
          </div>

          {/* Search bar */}
          <div className="mt-6 bg-surface text-ink rounded-2xl p-3 md:p-4 shadow-pop border border-line">
            <div className="flex flex-col md:flex-row gap-3">
              <Input
                icon={<Search />}
                className="flex-1"
                placeholder={
                  scope === 'network'
                    ? 'Search doctor, specialty, hospital or city — e.g. “Cardiology”, “Pokhara”, “Dr. Sharma”'
                    : `Search ${brand.short} doctors or specialties — e.g. “heart”, “pediatrics”, “Dr. Thapa”`
                }
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className="flex gap-2">
                <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="md:w-48">
                  <option value="recommended">Sort: Recommended</option>
                  <option value="soonest">Earliest available</option>
                  <option value="rating">Highest rated</option>
                  <option value="fee">Lowest fee</option>
                  <option value="experience">Most experienced</option>
                </Select>
                <Button variant="secondary" className="lg:hidden" icon={<SlidersHorizontal className="size-4" />} onClick={() => setFiltersOpen(true)}>
                  Filters{activeFilters.length > 0 && ` · ${activeFilters.length}`}
                </Button>
              </div>
            </div>
            <div className="mt-3 flex gap-2 overflow-x-auto scroll-thin pb-1 -mx-1 px-1">
              <Chip active={!dept} onClick={() => setDept('')}>All specialties</Chip>
              {DEPARTMENTS.map((d) => (
                <Chip key={d} active={dept === d} onClick={() => setDept(dept === d ? '' : d)}>
                  {d}
                </Chip>
              ))}
            </div>
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 md:px-6 py-7">
        {/* Session guest bookings strip */}
        {store.guestBookings.length > 0 && (
          <Card className="mb-6 p-4 border-emerald-200 bg-emerald-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-up">
            <div className="flex items-center gap-3">
              <span className="size-9 rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 grid place-items-center shrink-0">
                <CheckCircle2 className="size-4.5" />
              </span>
              <div className="text-[13.5px]">
                <div className="font-semibold text-ink">
                  Guest booking confirmed · Ref {store.guestBookings[0].ref}
                </div>
                <div className="text-muted text-[12.5px]">
                  {store.guestBookings[0].doctorName} ({store.guestBookings[0].hospitalName}) · {fmtDay(store.guestBookings[0].startIso)}, {fmtTime(store.guestBookings[0].startIso)} for {store.guestBookings[0].patientName}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => nav('/register')}>
                Save to patient account
              </Button>
            </div>
          </Card>
        )}

        {tenantDirectoryDisabled ? (
          <Card className="p-10">
            <EmptyState
              icon={<Lock />}
              title={`${brand.name}'s public directory is currently disabled`}
              body="The hospital administrator has turned off unauthenticated public browsing for this portal. Registered patients can still sign in to book."
              action={
                <div className="flex justify-center gap-2">
                  <Button variant="secondary" onClick={() => setScope('network')}>Browse SOH Network</Button>
                  <Button onClick={() => nav('/')}>Patient sign in</Button>
                </div>
              }
            />
          </Card>
        ) : (
          <div className="grid lg:grid-cols-[260px_1fr] gap-6 items-start">
            <aside className="hidden lg:block">
              <Card className="p-5 sticky top-24">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-semibold text-[15px] flex items-center gap-2">
                    <SlidersHorizontal className="size-4 text-brand" />
                    Filters
                  </h2>
                  {activeFilters.length > 0 && (
                    <button onClick={clearAll} className="text-[12.5px] text-brand font-medium cursor-pointer">
                      Clear all
                    </button>
                  )}
                </div>
                {filterPanel}
              </Card>
            </aside>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                <p className="text-[13.5px] text-muted">
                  Showing <b className="text-ink">{filtered.length}</b> public clinician{filtered.length === 1 ? '' : 's'}
                  {dept && <> in <b className="text-ink">{dept}</b></>}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {activeFilters.map((f) => (
                    <button
                      key={f.k}
                      onClick={f.clear}
                      className="h-7 px-2.5 rounded-full bg-brand-50 text-brand-700 text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-brand-100"
                    >
                      {f.label}
                      <X className="size-3" />
                    </button>
                  ))}
                </div>
              </div>

              {filtered.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={<Stethoscope />}
                    title="No public clinicians match those filters"
                    body="Only clinicians who have enabled public profile visibility appear in guest search. Try broadening your filters."
                    action={<Button variant="secondary" onClick={clearAll}>Reset filters</Button>}
                  />
                </Card>
              ) : (
                <div className="grid md:grid-cols-2 gap-4">
                  {filtered.map((doc, i) => (
                    <PublicDoctorCard
                      key={doc.id}
                      doc={doc}
                      i={i}
                      showHospital={scope === 'network'}
                      showFee={!doc.isPrimaryTenant || store.tenantConfig.showFeesPublicly}
                      activeMode={mode || undefined}
                      onView={() => nav(`/doctors/${doc.id}${scope === 'tenant' ? '?scope=tenant' : ''}`)}
                      onBook={(dayOffset, slotTime) => {
                        const q = new URLSearchParams({ book: '1' })
                        if (scope === 'tenant') q.set('scope', 'tenant')
                        if (mode) q.set('mode', mode)
                        if (dayOffset !== undefined) q.set('day', String(dayOffset))
                        if (slotTime) q.set('slot', slotTime)
                        nav(`/doctors/${doc.id}?${q.toString()}`)
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-line bg-surface mt-12">
        <div className="max-w-[1280px] mx-auto px-4 md:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12.5px] text-muted">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-emerald-600" />
            <span>Powered by <b className="text-ink">Second Option Health</b> · Verified medical council credentials · HIPAA & NHID compliant</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/blog" className="hover:text-ink">Health library</Link>
            <Link to="/" className="hover:text-ink">Staff & patient sign in</Link>
            <Link to="/register" className="hover:text-ink">Patient registration</Link>
          </div>
        </div>
      </footer>

      <Drawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filters"
        footer={
          <>
            <Button variant="ghost" onClick={clearAll}>Clear all</Button>
            <Button onClick={() => setFiltersOpen(false)}>Show {filtered.length} doctors</Button>
          </>
        }
        width={380}
      >
        {filterPanel}
      </Drawer>
    </div>
  )
}

function PublicDoctorCard({
  doc,
  i,
  showHospital,
  showFee,
  activeMode,
  onView,
  onBook,
}: {
  doc: PublicDoctor
  i: number
  showHospital: boolean
  showFee: boolean
  activeMode?: Mode
  onView: () => void
  onBook: (dayOffset?: number, slotTime?: string) => void
}) {
  const qs = quickOpenSlots(doc)
  const rule = getDoctorOpsRule(doc.id)
  const isOrderMode = rule.slotMode === 'order'
  return (
    <Card className="p-5 flex flex-col hover:shadow-pop transition animate-fade-up" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
      {showHospital && (
        <div className="flex items-center justify-between gap-2 mb-3 pb-2.5 border-b border-line/70 text-[12px]">
          <span className="inline-flex items-center gap-2 min-w-0 font-medium text-ink/85 truncate">
            <HospitalMark id={doc.hospitalId} brandColor={doc.hospitalBrand} shortName={doc.hospitalShort} size={22} rounded="md" />
            <span className="truncate">{doc.hospitalName}</span>
          </span>
          <span className="text-muted shrink-0">{doc.hospitalCity}</span>
        </div>
      )}

      <div className="flex items-start gap-4">
        <button type="button" onClick={onView} className="shrink-0 cursor-pointer" aria-label={`View ${doc.name}'s public profile`}>
          <Avatar name={doc.name} size={60} online={doc.online} />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={onView}
                  className="font-semibold text-[16px] text-ink hover:text-brand transition cursor-pointer inline-flex items-center gap-1.5 text-left max-w-full"
                >
                  <span className="truncate">{doc.name}</span>
                  <BadgeCheck className="size-4 text-brand shrink-0" />
                </button>
                {rule.entitlements.sohFeaturedSpotlight && <Badge tone="ai"><Crown className="size-3" />Featured</Badge>}
              </div>
              <div className="text-[12.5px] text-muted truncate">{doc.title} · {doc.registration}</div>
            </div>
            {doc.online && (
              <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-emerald-700 whitespace-nowrap">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                Online
              </span>
            )}
          </div>
          <div className="text-[13.5px] text-brand-700 font-medium mt-1">{doc.specialty}</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
            <span className="inline-flex items-center gap-1 text-ink font-semibold">
              <Star className="size-3.5 fill-amber-400 text-amber-400" />
              {doc.rating}
              <span className="font-normal text-muted">({doc.reviews.toLocaleString('en-IN')})</span>
            </span>
            <span>{doc.years} yrs exp.</span>
            <span className="inline-flex items-center gap-1">
              <Globe className="size-3.5" />
              {doc.languages.join(', ')}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-2 text-[12.5px] text-muted">
        <span className="inline-flex items-center gap-1.5 truncate">
          <Building2 className="size-3.5 shrink-0" />
          {doc.location}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {doc.modes.map((m) => (
            <span
              key={m}
              className={cn(
                'inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11.5px]',
                activeMode === m ? 'bg-brand-50 text-brand-700 font-medium' : 'bg-stone-100 text-ink/75',
              )}
            >
              {MODE_META[m].icon}
              {MODE_META[m].label}
            </span>
          ))}
        </div>
      </div>

      {doc.guestBookingEnabled ? (
        isOrderMode ? (
          <div className="mt-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2 text-[11.5px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900">
                <Headset className="size-3.5 text-amber-700" />
                Visiting specialist · Call-centre slotted
              </span>
              <Badge tone="warning">Order mode</Badge>
            </div>
            <div className="mt-1 text-[12px] text-ink/80 leading-snug">
              {rule.visitingNote ?? `${rule.clinic.daysLabel} · ${rule.clinic.fixedStart}–${rule.clinic.fixedEnd}`}
            </div>
          </div>
        ) : (
          <div className="mt-3.5 rounded-xl bg-stone-50/80 border border-line/70 px-3 py-2.5">
            <div className="flex items-center justify-between text-[11.5px] mb-1.5">
              <span className="text-muted">
                Open guest slots ·{' '}
                <b className={cn('font-semibold', qs.dayLabel === 'Today' ? 'text-emerald-700' : 'text-ink')}>{qs.dayLabel}</b>
              </span>
              <button type="button" onClick={() => onBook(qs.dayOffset)} className="text-brand font-medium hover:underline cursor-pointer">
                More times →
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {qs.times.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onBook(qs.dayOffset, t)}
                  className="h-7.5 px-2.5 rounded-lg bg-surface border border-line text-[12px] font-medium tabular-nums text-ink hover:border-brand hover:text-brand hover:bg-brand-50/40 transition cursor-pointer"
                >
                  {fmtTime(at(0, t))}
                </button>
              ))}
            </div>
          </div>
        )
      ) : (
        <div className="mt-3.5 rounded-xl bg-stone-50 border border-line px-3 py-2.5 text-[12px] text-muted flex items-center justify-between">
          <span>Sign-in or hospital referral required to book</span>
          <Badge tone="neutral">Registered patients</Badge>
        </div>
      )}

      <div className="flex-1" />
      <div className="mt-4 pt-3.5 border-t border-line flex items-center gap-2">
        <div className="mr-auto">
          <div className="text-[11px] text-muted">Consult fee</div>
          <div className="text-[14px] font-semibold tabular-nums">
            {showFee ? money(doc.fee) : <span className="text-[12.5px] font-medium text-muted">Sign in to view</span>}
          </div>
        </div>
        <Button size="sm" variant="secondary" onClick={onView}>
          Public profile
        </Button>
        {doc.guestBookingEnabled && (
          isOrderMode ? (
            <Button size="sm" icon={<Headset className="size-3.5" />} onClick={() => onBook(qs.dayOffset)}>
              Place order
            </Button>
          ) : (
            <Button size="sm" icon={<CalendarCheck className="size-3.5" />} onClick={() => onBook(qs.dayOffset, qs.times[0])}>
              Book slot
            </Button>
          )
        )}
      </div>
    </Card>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'h-9 px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 border transition cursor-pointer',
        active ? 'bg-panel text-white border-panel' : 'bg-surface text-ink/75 border-line hover:border-stone-300 hover:text-ink',
      )}
    >
      {children}
    </button>
  )
}

function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2">{label}</div>
      {children}
    </div>
  )
}
