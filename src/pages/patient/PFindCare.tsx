import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity, Baby, Bone, Brain, Building2, CalendarCheck, Clock, Crown, Droplet, FlaskConical, Globe, Headset, Heart, MapPin, MessageSquareText, Phone, Search, ShieldCheck,
  SlidersHorizontal, Smile, Star, Stethoscope, Video, X,
} from '../../components/icons'
import { AIBadge, Avatar, Badge, Button, Card, Drawer, EmptyState, Input, PageHeader, Select, Skeleton, Toggle } from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import { api } from '../../lib/api'
import { useAsync, useBrand } from '../../lib/hooks'
import { cn, fmtDay, fmtTime, money } from '../../lib/utils'
import { at, DEPARTMENTS, type Mode, type Provider } from '../../lib/data'
import { organisation } from '../../lib/mock/portal1'
import { bookableLocationsFor, getDoctorOpsRule, useHospitalOps } from '../../lib/mock/hospitalOps'
import { describeLocation, hoursLabel, nextOpening, slotsAt, type BrandNames, type PracticeLocation } from '../../lib/mock/practiceLocations'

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
type Sort = 'recommended' | 'rating' | 'fee' | 'soonest' | 'experience'

export default function PFindCare() {
  const nav = useNavigate()
  const { member } = usePortalMember()
  const { brand } = useBrand()
  const ops = useHospitalOps()
  const [params] = useSearchParams()
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [dept, setDept] = useState<string>(params.get('dept') ?? '')
  const [mode, setMode] = useState<Mode | ''>('')
  const [lang, setLang] = useState('')
  const [loc, setLoc] = useState('')
  const [today, setToday] = useState(false)
  const [fee, setFee] = useState('any')
  const [sort, setSort] = useState<Sort>('recommended')
  const [filtersOpen, setFiltersOpen] = useState(false)

  const { data, loading } = useAsync(() => api.providers({ search: search.trim() || undefined, dept: dept || undefined, mode: mode || undefined }), [search, dept, mode])
  const all = useAsync(() => api.providers(), [])
  const org = useAsync(() => organisation(), [])

  const languages = useMemo(() => Array.from(new Set((all.data ?? []).flatMap((p) => p.languages))).sort(), [all.data])
  // Every campus a clinician sees patients at — a doctor can practise at more than one.
  const locations = useMemo(
    () => Array.from(new Set((all.data ?? []).flatMap((p) => bookableLocationsFor(p.id, 'tenant').map((l) => describeLocation(l, brand).title)))).sort(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all.data, brand, ops],
  )

  const list = useMemo(() => {
    const f = FEES.find((x) => x.id === fee)!
    let r = (data ?? []).filter((p) => {
      const here = matchingLocations(p, loc, mode || undefined, brand)
      if (!here.length) return false
      if (today && !here.some((l) => !isOrderDoctor(p) && quickSlotsAt(l)?.dayOffset === 0)) return false
      return (!lang || p.languages.includes(lang)) && p.fee >= f.min && p.fee <= f.max
    })
    r = [...r].sort((a, b) =>
      sort === 'rating' ? b.rating - a.rating
        : sort === 'fee' ? a.fee - b.fee
          : sort === 'soonest' ? soonest(a) - soonest(b)
            : sort === 'experience' ? b.years - a.years
              : Number(b.online) - Number(a.online) || b.rating * Math.log(b.reviews) - a.rating * Math.log(a.reviews))
    return r
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, lang, loc, today, fee, sort, mode, brand, ops])

  const activeFilters = [lang && { k: 'lang', label: lang, clear: () => setLang('') }, loc && { k: 'loc', label: loc, clear: () => setLoc('') }, today && { k: 'today', label: 'Available today', clear: () => setToday(false) }, fee !== 'any' && { k: 'fee', label: FEES.find((x) => x.id === fee)!.label, clear: () => setFee('any') }, mode && { k: 'mode', label: MODE_META[mode].label, clear: () => setMode('') }].filter(Boolean) as { k: string; label: string; clear: () => void }[]
  const clearAll = () => { setLang(''); setLoc(''); setToday(false); setFee('any'); setMode(''); setDept(''); setSearch('') }

  const filterPanel = (
    <div className="space-y-5">
      <FilterGroup label="Visit type">
        <div className="flex flex-wrap gap-2">
          {(['', 'video', 'in-person', 'text'] as const).map((m) => (
            <Chip key={m || 'all'} active={mode === m} onClick={() => setMode(m)}>{m ? <>{MODE_META[m].icon}{MODE_META[m].label}</> : 'Any'}</Chip>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup label="Language"><Select value={lang} onChange={(e) => setLang(e.target.value)}><option value="">Any language</option>{languages.map((l) => <option key={l}>{l}</option>)}</Select></FilterGroup>
      <FilterGroup label="Location"><Select value={loc} onChange={(e) => setLoc(e.target.value)}><option value="">All locations</option>{locations.map((l) => <option key={l}>{l}</option>)}</Select></FilterGroup>
      <FilterGroup label="Consultation fee"><Select value={fee} onChange={(e) => setFee(e.target.value)}>{FEES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</Select></FilterGroup>
      <Toggle checked={today} onChange={setToday} label="Available today" description="Show clinicians with a slot today" />
    </div>
  )

  return (
    <div>
      <PageHeader
        eyebrow="Find doctors & book"
        title={member.relation === 'Self' ? 'Search doctors & book directly' : `Find a doctor for ${member.name.split(' ')[0]}`}
        subtitle="Compare Meridian specialists, review credentials and verified patient feedback, and book video, in-clinic, or text consultations directly — no phone call to reception required."
      />

      <Card className="p-4 md:p-5 animate-fade-up">
        <div className="flex flex-col md:flex-row gap-3">
          <Input icon={<Search />} className="flex-1" placeholder="Search by doctor, specialty or condition — e.g. “heart”, “skin”, “Dr. Thapa”" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="flex gap-2">
            <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="md:w-48">
              <option value="recommended">Sort: Recommended</option>
              <option value="soonest">Earliest available</option>
              <option value="rating">Highest rated</option>
              <option value="fee">Lowest fee</option>
              <option value="experience">Most experienced</option>
            </Select>
            <Button variant="secondary" className="lg:hidden" icon={<SlidersHorizontal className="size-4" />} onClick={() => setFiltersOpen(true)}>Filters{activeFilters.length > 0 && ` · ${activeFilters.length}`}</Button>
          </div>
        </div>
        <div className="mt-4 flex gap-2 overflow-x-auto scroll-thin pb-1 -mx-1 px-1">
          <Chip active={!dept} onClick={() => setDept('')}>All specialties</Chip>
          {DEPARTMENTS.map((d) => <Chip key={d} active={dept === d} onClick={() => setDept(dept === d ? '' : d)}>{d}</Chip>)}
        </div>
      </Card>

      <div className="mt-6 grid lg:grid-cols-[260px_1fr] gap-6">
        <aside className="hidden lg:block">
          <Card className="p-5 sticky top-32">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-[15px] flex items-center gap-2"><SlidersHorizontal className="size-4 text-brand" />Filters</h3>
              {activeFilters.length > 0 && <button onClick={clearAll} className="text-[12.5px] text-brand font-medium cursor-pointer">Clear all</button>}
            </div>
            {filterPanel}
          </Card>
        </aside>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="text-[13.5px] text-muted">{loading ? 'Searching…' : <><b className="text-ink">{list.length}</b> clinician{list.length === 1 ? '' : 's'} {dept && <>in {dept}</>}</>}</p>
            <div className="flex flex-wrap gap-1.5">
              {activeFilters.map((f) => (
                <button key={f.k} onClick={f.clear} className="h-7 px-2.5 rounded-full bg-brand-50 text-brand-700 text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-brand-100">{f.label}<X className="size-3" /></button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid md:grid-cols-2 gap-4">{Array.from({ length: 4 }).map((_, i) => <Card key={i} className="p-5 space-y-3"><div className="flex gap-3"><Skeleton className="size-14 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/2" /></div></div><Skeleton className="h-16" /><Skeleton className="h-10" /></Card>)}</div>
          ) : list.length === 0 ? (
            <Card><EmptyState icon={<Stethoscope />} title="No clinicians match those filters" body="Try a different specialty or remove a filter. Our care concierge can also find a specialist for you." action={<div className="flex justify-center gap-2"><Button variant="secondary" onClick={clearAll}>Clear filters</Button><Button onClick={() => nav('/portal/support')}>Ask concierge</Button></div>} /></Card>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {list.map((p, i) => (
                <ProviderCard
                  key={p.id}
                  p={p}
                  i={i}
                  activeMode={mode || undefined}
                  locationFilter={loc}
                  todayOnly={today}
                  onView={() => nav(`/portal/providers/${p.id}${mode ? `?mode=${mode}` : ''}`)}
                  onBook={(locId, dayOffset, slotTime) => {
                    const q = new URLSearchParams({ book: '1', loc: locId })
                    if (mode) q.set('mode', mode)
                    if (dayOffset !== undefined) q.set('day', String(dayOffset))
                    if (slotTime) q.set('slot', slotTime)
                    nav(`/portal/providers/${p.id}?${q.toString()}`)
                  }}
                />
              ))}
            </div>
          )}

          <Card className="mt-5 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="size-9 rounded-lg bg-stone-100 text-ink/75 grid place-items-center shrink-0"><Stethoscope className="size-4.5" /></span>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-[14px] flex items-center gap-2">Not sure which specialist to book? <AIBadge>Triage</AIBadge></div>
              <div className="text-[13px] text-muted">Answer a few clinical intake questions to route to the right department and urgency level.</div>
            </div>
            <Button variant="secondary" onClick={() => nav('/portal/symptoms')}>Check symptoms</Button>
          </Card>
        </div>
      </div>

      {/* Organisation & services */}
      <section className="mt-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-5">
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-[0.12em] text-brand mb-2">Organisation & services</div>
            <h2 className="font-display text-[26px] font-semibold leading-tight">{org.data?.name ?? 'Meridian Multispeciality Hospital'}</h2>
            <p className="text-[14px] text-muted mt-1 max-w-2xl">NABH accredited multispeciality group with 620 beds, 29 departments and 340+ specialists. Your records follow you across every campus.</p>
          </div>
          <div className="flex gap-6 text-center">
            {[['620', 'Beds'], ['340+', 'Specialists'], ['4.8★', 'Patient rating']].map(([v, l]) => <div key={l}><div className="font-display text-[24px] font-semibold">{v}</div><div className="text-[12px] text-muted">{l}</div></div>)}
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          {org.loading || !org.data ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-2xl" />) : org.data.locations.map((l, i) => (
            <Card key={l.id} className="overflow-hidden animate-fade-up" style={{ animationDelay: `${i * 60}ms` }}>
              <MiniMap seed={i} />
              <div className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div><div className="font-semibold">{l.name}</div><div className="text-[13px] text-muted">{l.address} · {l.distance} away</div></div>
                  {l.emergency && <Badge tone="danger" dot>24×7 ER</Badge>}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">{l.highlights.map((h) => <Badge key={h}>{h}</Badge>)}</div>
                <div className="mt-4 grid grid-cols-2 gap-2 text-[12.5px] text-muted">
                  <span className="flex items-center gap-1.5"><Building2 className="size-3.5" />{l.beds} beds · {l.depts} depts</span>
                  <span className="flex items-center gap-1.5"><Clock className="size-3.5" />{l.hours}</span>
                </div>
                <div className="mt-4 flex gap-2">
                  <Button size="sm" variant="secondary" className="flex-1" icon={<MapPin className="size-3.5" />} onClick={() => window.open(`https://www.google.com/maps/search/${encodeURIComponent(l.name)}`, '_blank', 'noopener')}>Directions</Button>
                  <Button size="sm" variant="secondary" className="flex-1" icon={<Phone className="size-3.5" />} onClick={() => { window.location.href = `tel:${l.phone.replace(/\s/g, '')}` }}>Call</Button>
                </div>
              </div>
            </Card>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3">
          {(org.data?.services ?? []).map((s, i) => (
            <button key={s.name} onClick={() => { setSearch(''); setDept(SERVICE_DEPT[s.name] ?? ''); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className="group text-left bg-surface rounded-2xl border border-line shadow-card p-4 hover:shadow-pop hover:-translate-y-0.5 transition cursor-pointer animate-fade-up" style={{ animationDelay: `${i * 40}ms` }}>
              <span className="size-10 rounded-xl bg-brand-50 text-brand grid place-items-center [&>svg]:size-5 group-hover:bg-brand group-hover:text-white transition">{SERVICE_ICON[s.icon]}</span>
              <div className="mt-3 font-semibold text-[14px]">{s.name}</div>
              <div className="text-[12.5px] text-muted leading-snug mt-0.5">{s.blurb}</div>
              <div className="text-[12px] text-brand font-medium mt-2">{s.count} services →</div>
            </button>
          ))}
        </div>
      </section>

      <Drawer open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filters" footer={<><Button variant="ghost" onClick={clearAll}>Clear all</Button><Button onClick={() => setFiltersOpen(false)}>Show {list.length} results</Button></>} width={400}>
        {filterPanel}
      </Drawer>
    </div>
  )
}

const SERVICE_ICON: Record<string, ReactNode> = { heart: <Heart />, droplet: <Droplet />, baby: <Baby />, bone: <Bone />, brain: <Brain />, flask: <FlaskConical />, smile: <Smile />, activity: <Activity /> }
const SERVICE_DEPT: Record<string, string> = { 'Heart & Vascular': 'Cardiology', 'Diabetes & Endocrine': 'Endocrinology', 'Women & Child': 'Pediatrics', 'Bone & Joint': 'Orthopedics', 'Brain & Spine': 'Neurology', 'Mind & Wellbeing': 'Psychiatry', 'Remote monitoring': 'Cardiology' }

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className={cn('h-9 px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 border transition cursor-pointer', active ? 'bg-panel text-white border-panel' : 'bg-surface text-ink/75 border-line hover:border-stone-300 hover:text-ink')}>
      {children}
    </button>
  )
}
function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return <div><div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2">{label}</div>{children}</div>
}

const isOrderDoctor = (p: Provider) => getDoctorOpsRule(p.id).slotMode === 'order'

/** The next open times at one location: the first day with free slots, up to three times. */
function quickSlotsAt(l: PracticeLocation): { dayOffset: number; dayLabel: string; times: string[] } | null {
  const next = nextOpening(l)
  if (!next) return null
  const times = slotsAt(l, next.day).filter((s) => s.available).map((s) => s.time).slice(0, 3)
  return { dayOffset: next.day, dayLabel: fmtDay(at(next.day, '12:00')), times }
}

/** A doctor's campuses that match the location and visit-type filters. */
function matchingLocations(p: Provider, place: string, mode: Mode | undefined, brand: BrandNames) {
  return bookableLocationsFor(p.id, 'tenant').filter(
    (l) => (!place || describeLocation(l, brand).title === place) && (!mode || l.modes.includes(mode)),
  )
}

/** Minutes from the start of today to the doctor's earliest open slot at any campus. */
function soonest(p: Provider) {
  if (isOrderDoctor(p)) return Infinity
  const opens = bookableLocationsFor(p.id, 'tenant')
    .map((l) => nextOpening(l))
    .filter((x): x is { day: number; time: string } => !!x)
    .map((x) => x.day * 1440 + Number(x.time.slice(0, 2)) * 60 + Number(x.time.slice(3)))
  return opens.length ? Math.min(...opens) : Infinity
}

function ProviderCard({ p, i, activeMode, locationFilter, todayOnly, onView, onBook }: { p: Provider; i: number; activeMode?: Mode; locationFilter: string; todayOnly: boolean; onView: () => void; onBook: (locationId: string, dayOffset?: number, slotTime?: string) => void }) {
  const { brand } = useBrand()
  const rule = getDoctorOpsRule(p.id)
  const isOrderMode = rule.slotMode === 'order'
  const all = bookableLocationsFor(p.id, 'tenant')
  const matching = matchingLocations(p, locationFilter, activeMode, brand)
  // The campus this card offers times for: the first matching one (open today, when that filter is on).
  const focus = (todayOnly ? matching.find((l) => quickSlotsAt(l)?.dayOffset === 0) : undefined) ?? matching[0] ?? all[0]
  const focusName = describeLocation(focus, brand).title
  const others = all.length - 1
  const qs = isOrderMode ? null : quickSlotsAt(focus)
  return (
    <Card className="p-5 min-w-0 flex flex-col hover:shadow-pop transition animate-fade-up" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
      <div className="flex items-start gap-4">
        <button type="button" onClick={onView} className="shrink-0 cursor-pointer" aria-label={`View ${p.name}'s profile`}>
          <Avatar name={p.name} size={60} online={p.online} />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button type="button" onClick={onView} className="font-semibold text-[16px] truncate hover:text-brand transition cursor-pointer text-left block max-w-full">{p.name}</button>
                {rule.entitlements.sohFeaturedSpotlight && <Badge tone="ai"><Crown className="size-3" />VIP</Badge>}
              </div>
              <div className="text-[12.5px] text-muted">{p.title}</div>
            </div>
            {p.online && <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-emerald-700 whitespace-nowrap"><span className="size-1.5 rounded-full bg-emerald-500" />Online now</span>}
          </div>
          <div className="text-[13.5px] text-brand-700 font-medium mt-1">{p.specialty}</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
            <span className="inline-flex items-center gap-1 text-ink font-semibold"><Star className="size-3.5 fill-amber-400 text-amber-400" />{p.rating}<span className="font-normal text-muted">({p.reviews.toLocaleString('en-IN')})</span></span>
            <span>{p.years} yrs exp.</span>
            <span className="inline-flex items-center gap-1"><Globe className="size-3.5" />{p.languages.join(', ')}</span>
          </div>
        </div>
      </div>
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-muted">
        <span className="inline-flex items-center gap-1.5 min-w-0" title={all.map((l) => `${describeLocation(l, brand).title} — ${hoursLabel(l)}`).join('\n')}>
          <MapPin className="size-3.5 shrink-0" />
          <span className="truncate">{focusName}</span>
          {others > 0 && <span className="shrink-0 h-5 px-1.5 rounded-md bg-brand-50 text-brand-700 text-[11px] font-medium inline-flex items-center">+{others} {others === 1 ? 'location' : 'locations'}</span>}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {p.modes.map((m) => <span key={m} className={cn('inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11.5px]', activeMode === m ? 'bg-brand-50 text-brand-700 font-medium' : 'bg-stone-100 text-ink/75')}>{MODE_META[m].icon}{MODE_META[m].label}</span>)}
        </div>
      </div>

      {/* Quick slot strip or Visiting Specialist Order mode */}
      {isOrderMode ? (
        <div className="mt-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2 text-[11.5px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900">
              <Headset className="size-3.5 text-amber-700" />
              Visiting window · Front-desk slotted
            </span>
            <Badge tone="warning">Order mode</Badge>
          </div>
          <div className="mt-1 text-[12px] text-ink/80 leading-snug">
            {focus.primary && rule.visitingNote ? rule.visitingNote : `${focusName} · ${hoursLabel(focus)}`}
          </div>
        </div>
      ) : !qs ? (
        <div className="mt-3.5 rounded-xl bg-stone-50 border border-line px-3 py-2.5 text-[12px] text-muted">
          No free times at {focusName} in the next 2 weeks{others > 0 ? ' — see other locations on the profile' : ''}.
        </div>
      ) : (
        <div className="mt-3.5 rounded-xl bg-stone-50/80 border border-line/70 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2 text-[11.5px] mb-1.5">
            <span className="text-muted min-w-0 truncate"><b className={cn('font-semibold', qs.dayLabel === 'Today' ? 'text-emerald-700' : 'text-ink')}>{qs.dayLabel}</b> at {focusName}</span>
            <button type="button" onClick={() => onBook(focus.id, qs.dayOffset)} className="text-brand font-medium hover:underline cursor-pointer shrink-0">All times →</button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {qs.times.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onBook(focus.id, qs.dayOffset, t)}
                className="h-7.5 px-2.5 rounded-lg bg-surface border border-line text-[12px] font-medium tabular-nums text-ink hover:border-brand hover:text-brand hover:bg-brand-50/40 transition cursor-pointer"
              >
                {fmtTime(at(0, t))}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex-1" />
      <div className="mt-4 pt-3.5 border-t border-line flex items-center gap-2">
        <div className="mr-auto">
          <div className="text-[11px] text-muted">Consult fee</div>
          <div className="text-[14px] font-semibold tabular-nums">{money(p.fee)}</div>
        </div>
        <Button size="sm" variant="secondary" onClick={onView}>View profile</Button>
        {isOrderMode ? (
          <Button size="sm" icon={<Headset className="size-3.5" />} onClick={() => onBook(focus.id)}>Place order</Button>
        ) : (
          <Button size="sm" icon={<CalendarCheck className="size-3.5" />} disabled={!qs} onClick={() => qs && onBook(focus.id, qs.dayOffset, qs.times[0])}>Book slot</Button>
        )}
      </div>
      <div className="mt-2.5 text-[11.5px] text-muted flex items-center gap-1"><ShieldCheck className="size-3.5 text-emerald-600" />Membership discounts applied automatically at checkout</div>
    </Card>
  )
}

function MiniMap({ seed = 0, className }: { seed?: number; className?: string }) {
  const off = seed * 37
  return (
    <div className={cn('relative h-32 bg-[var(--map-bg)] overflow-hidden', className)}>
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 400 130" preserveAspectRatio="xMidYMid slice">
        <rect width="400" height="130" fill="var(--map-bg)" />
        <path d={`M${-20 + off % 60} 140 C 80 90, 160 110, 420 ${20 + (off % 40)}`} stroke="var(--map-water)" strokeWidth="16" fill="none" />
        {[20, 60, 100].map((y) => <path key={y} d={`M0 ${y + (off % 13)} L400 ${y - 10 + (off % 9)}`} stroke="var(--map-road)" strokeWidth="5" />)}
        {[60, 150, 250, 330].map((x) => <path key={x} d={`M${x + (off % 17)} 0 L${x - 20 + (off % 11)} 130`} stroke="var(--map-road)" strokeWidth="4" />)}
        <rect x={110 + (off % 40)} y="30" width="46" height="28" rx="4" fill="var(--map-block)" />
        <rect x={270 - (off % 30)} y="74" width="58" height="30" rx="4" fill="var(--map-block)" />
      </svg>
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[70%]">
        <span className="absolute left-1/2 top-full -translate-x-1/2 size-6 rounded-full bg-brand/25 animate-ping" />
        <span className="relative grid place-items-center size-9 rounded-full rounded-br-none rotate-45 bg-brand shadow-pop"><Building2 className="size-4 text-white -rotate-45" /></span>
      </div>
    </div>
  )
}
