import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity, AlertCircle, CalendarClock, CalendarDays, CalendarPlus, CalendarX2, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock, CreditCard, Gift,
  HeartPulse, List, Lock, MapPin, MessageSquareText, Plus, Search, Send, Settings2, Stethoscope, Thermometer, Trash2, UserCheck, UserX, Users, Video, Weight, X, Columns3,
} from '../../components/icons'
import {
  Avatar, Badge, Button, Card, CardHeader, Drawer, EmptyState, Field, Input, Modal, PageHeader, Segmented, Select, Skeleton, StatusBadge, Table, Td, Textarea, Toggle,
} from '../../components/ui'
import { api } from '../../lib/api'
import { ORG, type Appointment, type Mode, type Patient, type Provider } from '../../lib/data'
import { useAsync, useSession, useToast, type Role } from '../../lib/hooks'
import { useCareScope } from '../../lib/careScope'
import { ago, cn, fmtDate, fmtTime, money } from '../../lib/utils'
import {
  CANCEL_REASONS, PROVIDER_LOCATION, SERVICES, getAvailability, recordVitals, saveAvailability, type Availability, type Vitals,
} from '../../lib/mock/patients'
import {
  getDoctorOpsRule,
  resolveDoctorTimeRequest,
  submitDoctorTimeRequest,
  updateDoctorOpsRule,
  useHospitalOps,
  type DoctorTimeRequest,
} from '../../lib/mock/hospitalOps'
import { Mounted } from '../../components/motion'

type View = 'day' | 'week' | 'list'
const START_H = 8
const END_H = 19
const HOUR = 64
const DAY_MS = 86400000

const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()
const offsetOf = (d: Date) => Math.round((startOfDay(d).getTime() - startOfDay(new Date()).getTime()) / DAY_MS)
const mondayOf = (d: Date) => { const x = startOfDay(d); const wd = (x.getDay() + 6) % 7; return addDays(x, -wd) }
const minsFromStart = (iso: string) => { const d = new Date(iso); return (d.getHours() - START_H) * 60 + d.getMinutes() }

const MODE_META: Record<Mode, { label: string; icon: ReactNode; block: string; dot: string }> = {
  'in-person': { label: 'In-person', icon: <Stethoscope className="size-3.5" />, block: 'bg-brand-50 border-brand text-brand-700 hover:bg-brand-100', dot: 'bg-brand' },
  video: { label: 'Video', icon: <Video className="size-3.5" />, block: 'bg-ai-50 border-ai text-ai hover:bg-ai-100', dot: 'bg-ai' },
  text: { label: 'Text', icon: <MessageSquareText className="size-3.5" />, block: 'bg-amber-50 border-amber-500 text-amber-800 hover:bg-amber-100', dot: 'bg-amber-500' },
}

const ARRIVAL_STATUSES = ['scheduled', 'waiting', 'checked-in']

export default function Schedule() {
  const { role } = useSession()
  const nav = useNavigate()
  const toast = useToast()
  const ops = useHospitalOps()
  const pendingTimeReqs = ops.timeRequests.filter((r) => r.status === 'pending')
  const [view, setView] = useState<View>('day')
  const [date, setDate] = useState(() => startOfDay(new Date()))
  const [providerFilter, setProviderFilter] = useState<string>(role === 'provider' ? 'p1' : 'all')
  const care = useCareScope()
  const [location, setLocation] = useState('all')
  const [selected, setSelected] = useState<string | null>(null)
  const [newOpen, setNewOpen] = useState(false)
  const [availFor, setAvailFor] = useState<string | null>(null)
  const [vitalsFor, setVitalsFor] = useState<string | null>(null)
  const [noShows, setNoShows] = useState<Set<string>>(new Set())
  const [now, setNow] = useState(() => new Date())

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t) }, [])

  const appts = useAsync(() => api.appointments())
  const pats = useAsync(() => api.patients())
  const provs = useAsync(() => api.providers())

  const patientMap = useMemo(() => Object.fromEntries((pats.data ?? []).map((p) => [p.id, p])), [pats.data])
  const providerMap = useMemo(() => Object.fromEntries((provs.data ?? []).map((p) => [p.id, p])), [provs.data])

  const visibleProviders = useMemo(() => (provs.data ?? []).filter((p) =>
    (location === 'all' || PROVIDER_LOCATION[p.id] === location) && (providerFilter === 'all' || p.id === providerFilter)), [provs.data, location, providerFilter])

  const weekProvider = providerFilter !== 'all' ? providerFilter : visibleProviders[0]?.id ?? 'p1'

  const patch = (a: Appointment) => appts.setData((list) => list?.map((x) => (x.id === a.id ? a : x)))
  const selectedAppt = appts.data?.find((a) => a.id === selected) ?? null

  const step = view === 'week' ? 7 : 1
  const isToday = sameDay(date, now)
  const weekStart = mondayOf(date)

  const dayAppts = (appts.data ?? []).filter((a) => sameDay(new Date(a.start), date) && visibleProviders.some((p) => p.id === a.providerId))
  const stats = {
    total: dayAppts.filter((a) => a.status !== 'cancelled').length,
    arrived: dayAppts.filter((a) => a.status === 'checked-in' || a.status === 'waiting' || a.status === 'in-progress').length,
    video: dayAppts.filter((a) => a.mode === 'video' && a.status !== 'cancelled').length,
    unpaid: dayAppts.filter((a) => !a.paid && a.status !== 'cancelled').length,
    utilisation: Math.min(96, Math.round((dayAppts.reduce((s, a) => s + (a.status !== 'cancelled' ? a.duration : 0), 0) / Math.max(1, visibleProviders.length * 8 * 60)) * 100 * 3.2)),
  }

  const loading = appts.loading || pats.loading || provs.loading
  const rangeLabel = view === 'week'
    ? `${fmtDate(weekStart.toISOString(), { day: 'numeric', month: 'short' })} – ${fmtDate(addDays(weekStart, 6).toISOString(), { day: 'numeric', month: 'short', year: 'numeric' })}`
    : date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div>
      <PageHeader
        eyebrow={role === 'team' ? 'Front desk · Cardiology OPD' : 'Scheduling'}
        title="Schedule"
        subtitle={
          role === 'team'
            ? 'Manage fixed doctor clinic blocks, OPD tokens, arrivals and clinician schedule change requests.'
            : role === 'provider'
              ? 'Your fixed OPD service hours are managed by Nursing & Practice Admin. Submit a request to shift clinic time or block leave.'
              : 'Every provider, location and consultation mode in one calendar — in-person, video and text.'
        }
        actions={<>
          <Button
            variant="secondary"
            icon={role === 'provider' ? <Clock className="size-4" /> : <Settings2 className="size-4" />}
            onClick={() => setAvailFor(providerFilter !== 'all' ? providerFilter : 'p1')}
          >
            {role === 'provider'
              ? 'Request schedule change'
              : `Clinic hours & requests${pendingTimeReqs.length ? ` · ${pendingTimeReqs.length}` : ''}`}
          </Button>
          <Button icon={<CalendarPlus className="size-4" />} onClick={() => setNewOpen(true)}>New appointment</Button>
        </>}
      />

      {(role === 'team' || role === 'admin') && pendingTimeReqs.length > 0 && (
        <Card className="p-4 mb-4 border-amber-200 bg-amber-50/50 animate-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="text-[13.5px] font-semibold text-amber-950 flex items-center gap-2">
              <Clock className="size-4 text-amber-700" />
              Doctor clinic-time requests awaiting {role === 'team' ? 'Nurse' : 'Admin'} approval ({pendingTimeReqs.length})
            </div>
            <span className="text-[12px] text-muted">Doctors cannot edit fixed clinic hours directly</span>
          </div>
          <div className="grid md:grid-cols-2 gap-2.5">
            {pendingTimeReqs.map((req) => (
              <div key={req.id} className="rounded-xl bg-surface border border-line p-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[13.5px]">{req.providerName}</span>
                    <Badge tone="warning">{req.dateLabel}</Badge>
                  </div>
                  <div className="text-[12.5px] text-ink/85 mt-0.5">{req.requestedChange}</div>
                  <div className="text-[11.5px] text-muted mt-0.5">{req.reason} · {ago(req.createdAt)}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    onClick={async () => {
                      await resolveDoctorTimeRequest(req.id, 'approved', role === 'team' ? 'Grace Thomas (RN)' : 'Practice Admin')
                      toast.success(`Approved ${req.providerName}'s clinic window update`)
                    }}
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await resolveDoctorTimeRequest(req.id, 'declined', role === 'team' ? 'Grace Thomas (RN)' : 'Practice Admin')
                      toast.info(`Declined request from ${req.providerName}`)
                    }}
                  >
                    Decline
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5 animate-fade-up">
        <MiniStat icon={<CalendarDays />} label={isToday ? 'Booked today' : 'Booked'} value={stats.total} loading={loading} />
        <MiniStat icon={<UserCheck />} label="Arrived / in clinic" value={stats.arrived} loading={loading} tone="success" />
        <MiniStat icon={<Video />} label="Video visits" value={stats.video} loading={loading} tone="ai" />
        <MiniStat icon={<CreditCard />} label="Awaiting payment" value={stats.unpaid} loading={loading} tone="warning" />
        <MiniStat icon={<Activity />} label="Utilisation" value={`${stats.utilisation}%`} loading={loading} className="col-span-2 md:col-span-1" />
      </div>

      {/* Toolbar */}
      <Card className="p-3 mb-4 flex flex-col xl:flex-row xl:items-center gap-3 animate-fade-up">
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-xl border border-line bg-surface">
            <button aria-label="Previous" onClick={() => setDate((d) => addDays(d, -step))} className="size-9 grid place-items-center text-ink/70 hover:text-ink cursor-pointer"><ChevronLeft className="size-4" /></button>
            <button onClick={() => setDate(startOfDay(new Date()))} className="h-9 px-3 text-[13px] font-medium border-x border-line hover:bg-stone-50 cursor-pointer">Today</button>
            <button aria-label="Next" onClick={() => setDate((d) => addDays(d, step))} className="size-9 grid place-items-center text-ink/70 hover:text-ink cursor-pointer"><ChevronRight className="size-4" /></button>
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-semibold tracking-tight truncate">{rangeLabel}</div>
            {view !== 'week' && <div className="text-[12px] text-muted">{isToday ? 'Today' : offsetOf(date) > 0 ? `In ${offsetOf(date)} day${offsetOf(date) > 1 ? 's' : ''}` : `${-offsetOf(date)} day${offsetOf(date) < -1 ? 's' : ''} ago`} · {ORG.timezone}</div>}
          </div>
        </div>
        <div className="flex-1" />
        <div className="flex flex-wrap items-center gap-2">
          <Select value={location} onChange={(e) => setLocation(e.target.value)} className="!h-9 !w-auto text-[13px]" aria-label="Location">
            <option value="all">All locations</option>
            {ORG.locations.map((l) => <option key={l.id} value={l.id}>{l.name.replace('Meridian ', '')}</option>)}
          </Select>
          {/* A doctor works from their own calendar only; other clinicians' lists are not shown. */}
          {role !== 'provider' && <Select value={providerFilter} onChange={(e) => setProviderFilter(e.target.value)} className="!h-9 !w-auto text-[13px]" aria-label="Provider">
            <option value="all">All providers</option>
            {(provs.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>}
          <Segmented value={view} onChange={setView} options={[
            { id: 'day', label: <><Columns3 className="size-3.5" /> Day</> },
            { id: 'week', label: <><CalendarDays className="size-3.5" /> Week</> },
            { id: 'list', label: <><List className="size-3.5" /> List</> },
          ]} />
        </div>
      </Card>

      <div className={cn('grid gap-4', role === 'team' && 'xl:grid-cols-[minmax(0,1fr)_360px]')}>
        <div className="min-w-0 animate-fade-up">
          {loading ? (
            <Card className="p-5 space-y-3"><Skeleton className="h-8 w-1/3" /><Skeleton className="h-[480px] w-full" /></Card>
          ) : view === 'day' ? (
            visibleProviders.length ? (
              <TimeGrid
                columns={visibleProviders.map((p) => ({ key: p.id, header: <ProviderHead p={p} count={dayAppts.filter((a) => a.providerId === p.id && a.status !== 'cancelled').length} onAvail={() => setAvailFor(p.id)} />, appts: dayAppts.filter((a) => a.providerId === p.id) }))}
                showNow={isToday} now={now} patientMap={patientMap} noShows={noShows} onOpen={setSelected}
                onEmpty={() => setNewOpen(true)}
              />
            ) : <Card><EmptyState icon={<Users />} title="No providers at this location" body="Try another location or clear the provider filter." action={<Button variant="secondary" onClick={() => { setLocation('all'); setProviderFilter(role === 'provider' ? 'p1' : 'all') }}>Clear filters</Button>} /></Card>
          ) : view === 'week' ? (
            <>
              {providerFilter === 'all' && <div className="mb-3 text-[13px] text-muted flex items-center gap-2"><AlertCircle className="size-4" /> Week view shows one provider at a time — showing <b className="text-ink font-medium">{providerMap[weekProvider]?.name}</b>. Pick a provider above to switch.</div>}
              <TimeGrid
                columns={Array.from({ length: 7 }, (_, i) => {
                  const d = addDays(weekStart, i)
                  const list = (appts.data ?? []).filter((a) => a.providerId === weekProvider && sameDay(new Date(a.start), d))
                  return {
                    key: d.toISOString(),
                    header: (
                      <button onClick={() => { setDate(d); setView('day') }} className="w-full text-left cursor-pointer">
                        <div className={cn('text-[11.5px] uppercase tracking-wider font-semibold', sameDay(d, now) ? 'text-brand' : 'text-muted')}>{d.toLocaleDateString('en-GB', { weekday: 'short' })}</div>
                        <div className="flex items-center gap-2"><span className={cn('text-lg font-semibold tabular-nums', sameDay(d, now) && 'text-brand')}>{d.getDate()}</span><span className="text-[12px] text-muted">{list.filter((a) => a.status !== 'cancelled').length} appts</span></div>
                      </button>
                    ),
                    appts: list,
                    now: sameDay(d, now),
                  }
                })}
                showNow={weekStart <= now && now < addDays(weekStart, 7)} now={now} patientMap={patientMap} noShows={noShows} onOpen={setSelected} compact
                onEmpty={() => setNewOpen(true)}
              />
            </>
          ) : (
            <ListView appts={(appts.data ?? []).filter((a) => { const d = new Date(a.start); return d >= date && d < addDays(date, 7) && visibleProviders.some((p) => p.id === a.providerId) })}
              patientMap={patientMap} providerMap={providerMap} noShows={noShows} onOpen={setSelected} statusOnly={role === 'team'} />
          )}
          <Legend />
        </div>

        {role === 'team' && (
          <CheckInQueue
            appts={(appts.data ?? []).filter((a) => sameDay(new Date(a.start), new Date()) && ARRIVAL_STATUSES.includes(a.status) && (location === 'all' || PROVIDER_LOCATION[a.providerId] === location))}
            patientMap={patientMap} providerMap={providerMap}
            onCheckIn={async (a) => { const r = await api.updateAppointment(a.id, { status: 'checked-in' }); patch(r); toast.success(`${patientMap[a.patientId]?.name} checked in · ${providerMap[a.providerId]?.name} notified`); setVitalsFor(a.id) }}
            onVitals={setVitalsFor} onOpen={setSelected}
          />
        )}
      </div>

      <Mounted value={selectedAppt}>{(selectedAppt, isOpen) => (
      <ApptDrawer
        open={isOpen} appt={selectedAppt} onClose={() => setSelected(null)} patient={patientMap[selectedAppt.patientId]} provider={providerMap[selectedAppt.providerId]}
        noShow={noShows.has(selectedAppt.id)}
        onChange={patch}
        onNoShow={(id) => setNoShows((s) => new Set(s).add(id))}
        onStart={(a) => { if (a.mode === 'video') nav(`/app/video/${a.id}`); else if (a.mode === 'text') nav('/app/messages') }}
        onVitals={(id) => setVitalsFor(id)}
        role={role}
      />
      )}</Mounted>
      <NewAppointment open={newOpen} onClose={() => setNewOpen(false)} patients={(pats.data ?? []).filter((p) => care.canSee(p.id))} providers={(provs.data ?? []).filter((p) => role !== 'provider' || p.id === 'p1')} defaultProvider={providerFilter !== 'all' ? providerFilter : 'p1'} defaultOffset={Math.max(0, offsetOf(date))}
        onBooked={(a) => { appts.setData((l) => [...(l ?? []), a]); setDate(startOfDay(new Date(a.start))); setSelected(a.id) }} />
      <AvailabilityDrawer role={role} providerId={availFor} onClose={() => setAvailFor(null)} providers={provs.data ?? []} onSwitch={setAvailFor} />
      <VitalsModal apptId={vitalsFor} onClose={() => setVitalsFor(null)} patient={vitalsFor ? patientMap[appts.data?.find((a) => a.id === vitalsFor)?.patientId ?? ''] : undefined} />
    </div>
  )
}

// ---------------- Pieces ----------------
function MiniStat({ icon, label, value, loading, tone = 'brand', className }: { icon: ReactNode; label: string; value: ReactNode; loading?: boolean; tone?: 'brand' | 'success' | 'ai' | 'warning'; className?: string }) {
  const t = { brand: 'bg-brand-50 text-brand', success: 'bg-emerald-50 text-emerald-600', ai: 'bg-ai-50 text-ai', warning: 'bg-amber-50 text-amber-600' }[tone]
  return (
    <Card className={cn('px-4 py-3.5 flex items-center gap-3', className)}>
      <span className={cn('size-9 rounded-xl grid place-items-center shrink-0 [&>svg]:size-[18px]', t)}>{icon}</span>
      <div className="min-w-0">
        <div className="text-[12px] text-muted leading-snug line-clamp-2 sm:truncate">{label}</div>
        {loading ? <Skeleton className="h-5 w-10 mt-1" /> : <div className="text-xl font-semibold tabular-nums tracking-tight leading-tight">{value}</div>}
      </div>
    </Card>
  )
}

function ProviderHead({ p, count, onAvail }: { p: Provider; count: number; onAvail: () => void }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <Avatar name={p.name} size={32} online={p.online} />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold truncate">{p.name}</div>
        <div className="text-[11.5px] text-muted truncate">{p.department} · {count} booked</div>
      </div>
      <button onClick={onAvail} title="Availability" className="p-1 rounded-md text-stone-400 hover:text-ink hover:bg-ink/5 cursor-pointer"><Settings2 className="size-3.5" /></button>
    </div>
  )
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-3 text-[12px] text-muted">
      {(Object.keys(MODE_META) as Mode[]).map((m) => <span key={m} className="inline-flex items-center gap-1.5"><span className={cn('size-2.5 rounded-sm', MODE_META[m].dot)} /> {MODE_META[m].label}</span>)}
      <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-amber-500 animate-pulse" /> Waiting</span>
      <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-emerald-500" /> Checked in</span>
      <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-rose-500 rounded" /> Now</span>
      <span className="inline-flex items-center gap-1.5"><Gift className="size-3.5" /> Free</span>
    </div>
  )
}

type Col = { key: string; header: ReactNode; appts: Appointment[]; now?: boolean }
function TimeGrid({ columns, showNow, now, patientMap, noShows, onOpen, compact, onEmpty }: { columns: Col[]; showNow: boolean; now: Date; patientMap: Record<string, Patient>; noShows: Set<string>; onOpen: (id: string) => void; compact?: boolean; onEmpty: () => void }) {
  const hours = Array.from({ length: END_H - START_H }, (_, i) => START_H + i)
  const nowTop = ((now.getHours() - START_H) * 60 + now.getMinutes()) / 60 * HOUR
  const nowVisible = showNow && now.getHours() >= START_H && now.getHours() < END_H
  const minCol = compact ? 132 : 210
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto scroll-thin">
        <div style={{ minWidth: 64 + columns.length * minCol }}>
          <div className="flex border-b border-line bg-stone-50/60 sticky top-0 z-10">
            <div className="w-16 shrink-0" />
            {columns.map((c) => <div key={c.key} className={cn('flex-1 px-3 py-3 border-l border-line min-w-0', c.now && 'bg-brand-50/60')} style={{ minWidth: minCol }}>{c.header}</div>)}
          </div>
          <div className="flex relative" style={{ height: hours.length * HOUR }}>
            <div className="w-16 shrink-0 relative">
              {hours.map((h, i) => <div key={h} className="absolute right-2 -translate-y-1/2 text-[11px] text-muted tabular-nums" style={{ top: i * HOUR }}>{i === 0 ? '' : `${String(h).padStart(2, '0')}:00`}</div>)}
            </div>
            {columns.map((c) => (
              <div key={c.key} className={cn('flex-1 relative border-l border-line', c.now && 'bg-brand-50/30')} style={{ minWidth: minCol }}>
                {hours.map((h, i) => (
                  <div key={h} onDoubleClick={onEmpty} className="absolute inset-x-0 border-t border-line/70 group" style={{ top: i * HOUR, height: HOUR }}>
                    <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-line/50" />
                    {(h === 13) && <div className="absolute inset-0 bg-[repeating-linear-gradient(135deg,transparent,transparent_6px,rgba(0,0,0,0.025)_6px,rgba(0,0,0,0.025)_12px)]" title="Lunch break" />}
                  </div>
                ))}
                {c.appts.map((a) => <ApptBlock key={a.id} a={a} patient={patientMap[a.patientId]} noShow={noShows.has(a.id)} compact={compact} onClick={() => onOpen(a.id)} />)}
              </div>
            ))}
            {nowVisible && (
              <div className="absolute left-12 right-0 z-20 pointer-events-none flex items-center" style={{ top: nowTop }}>
                <span className="text-[10px] font-semibold text-white bg-rose-500 rounded px-1 -ml-1 tabular-nums">{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                <span className="size-2 rounded-full bg-rose-500 -ml-0.5" />
                <span className="flex-1 h-[2px] bg-rose-500/90 shadow-[0_0_8px_rgba(244,63,94,0.5)]" />
              </div>
            )}
          </div>
        </div>
      </div>
    </Card>
  )
}

function ApptBlock({ a, patient, noShow, compact, onClick }: { a: Appointment; patient?: Patient; noShow: boolean; compact?: boolean; onClick: () => void }) {
  const top = (minsFromStart(a.start) / 60) * HOUR
  const height = Math.max(30, (a.duration / 60) * HOUR - 3)
  const meta = MODE_META[a.mode]
  const cancelled = a.status === 'cancelled'
  return (
    <button onClick={onClick}
      className={cn('absolute left-1.5 right-1.5 rounded-lg border-l-[3px] px-2 py-1 text-left overflow-hidden transition shadow-xs hover:shadow-card hover:z-10 cursor-pointer',
        cancelled ? 'bg-stone-50 border-stone-300 text-stone-400 hover:bg-stone-100' : meta.block,
        a.status === 'completed' && 'opacity-70',
        a.status === 'in-progress' && 'ring-2 ring-offset-1 ring-brand')}
      style={{ top: top + 1, height }}>
      <div className="flex items-center gap-1.5 text-[12px] font-semibold leading-tight">
        {a.status === 'waiting' && <span className="size-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />}
        {a.status === 'checked-in' && <span className="size-1.5 rounded-full bg-emerald-500 shrink-0" />}
        {a.status === 'completed' && <Check className="size-3 shrink-0" />}
        <span className={cn('truncate', cancelled && 'line-through')}>{patient?.name ?? 'Patient'}</span>
        {a.fee === 0 && <Gift className="size-3 shrink-0" />}
      </div>
      {height > 34 && (
        <div className="flex items-center gap-1 text-[11px] opacity-80 leading-tight mt-0.5">
          {meta.icon}<span className="tabular-nums">{fmtTime(a.start)}</span>{!compact && <span className="truncate">· {a.reason}</span>}
        </div>
      )}
      {noShow && <span className="absolute top-1 right-1 text-[9.5px] font-bold uppercase tracking-wide bg-rose-100 text-rose-700 rounded px-1">No-show</span>}
    </button>
  )
}

function ListView({ appts, patientMap, providerMap, noShows, onOpen, statusOnly }: { statusOnly: boolean; appts: Appointment[]; patientMap: Record<string, Patient>; providerMap: Record<string, Provider>; noShows: Set<string>; onOpen: (id: string) => void }) {
  if (!appts.length) return <Card><EmptyState icon={<CalendarX2 />} title="No appointments in the next 7 days" body="Adjust the filters or book a new appointment." /></Card>
  return (
    <Card className="overflow-hidden">
      <Table head={['When', 'Patient', 'Provider', 'Service', 'Mode', ...(statusOnly ? [] : ['Fee']), 'Payment', 'Status']}>
        {appts.map((a) => {
          const p = patientMap[a.patientId]
          return (
            <tr key={a.id} onClick={() => onOpen(a.id)} className="hover:bg-stone-50/80 cursor-pointer">
              <Td className="whitespace-nowrap"><div className="font-medium tabular-nums">{fmtTime(a.start)}</div><div className="text-[12px] text-muted">{new Date(a.start).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</div></Td>
              <Td><div className="flex items-center gap-2.5"><Avatar name={p?.name ?? '?'} size={30} /><div><div className="font-medium whitespace-nowrap">{p?.name}</div><div className="text-[12px] text-muted">{p?.mrn}</div></div></div></Td>
              <Td className="whitespace-nowrap">{providerMap[a.providerId]?.name}</Td>
              <Td><div className="whitespace-nowrap">{a.service}</div><div className="text-[12px] text-muted truncate max-w-[220px]">{a.reason}</div></Td>
              <Td><span className="inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap"><span className={cn('size-2 rounded-sm', MODE_META[a.mode].dot)} />{MODE_META[a.mode].label}</span></Td>
              {!statusOnly && <Td className="tabular-nums whitespace-nowrap">{a.fee === 0 ? <Badge tone="ai"><Gift className="size-3" /> Free</Badge> : money(a.fee)}</Td>}
              <Td>{a.fee === 0 ? (statusOnly ? <Badge tone="ai"><Gift className="size-3" /> Free</Badge> : <span className="text-muted text-[13px]">—</span>) : <StatusBadge status={a.paid ? 'paid' : 'due'} />}</Td>
              <Td>{noShows.has(a.id) ? <Badge tone="danger" dot>No-show</Badge> : <StatusBadge status={a.status} />}</Td>
            </tr>
          )
        })}
      </Table>
    </Card>
  )
}

// ---------------- Check-in queue (team) ----------------
function CheckInQueue({ appts, patientMap, providerMap, onCheckIn, onVitals, onOpen }: { appts: Appointment[]; patientMap: Record<string, Patient>; providerMap: Record<string, Provider>; onCheckIn: (a: Appointment) => Promise<void>; onVitals: (id: string) => void; onOpen: (id: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const list = appts.filter((a) => a.mode !== 'text' && (!q || patientMap[a.patientId]?.name.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => a.start.localeCompare(b.start))
  const arrived = list.filter((a) => a.status !== 'scheduled')
  const expected = list.filter((a) => a.status === 'scheduled')
  return (
    <Card className="self-start xl:sticky xl:top-4 animate-fade-up overflow-hidden">
      <div className="px-5 pt-5 pb-4 bg-panel text-white relative grain">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13px] font-semibold"><UserCheck className="size-4" /> Check-in queue</div>
          <Badge tone="dark" className="!bg-white/10 !ring-white/15">Live</Badge>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-white/[0.07] py-2"><div className="text-xl font-semibold tabular-nums">{expected.length}</div><div className="text-[11px] text-white/55">Expected</div></div>
          <div className="rounded-xl bg-white/[0.07] py-2"><div className="text-xl font-semibold tabular-nums">{arrived.length}</div><div className="text-[11px] text-white/55">Arrived</div></div>
          <div className="rounded-xl bg-white/[0.07] py-2"><div className="text-xl font-semibold tabular-nums">7m</div><div className="text-[11px] text-white/55">Avg wait</div></div>
        </div>
      </div>
      <div className="p-3 border-b border-line"><Input icon={<Search />} placeholder="Find arriving patient…" value={q} onChange={(e) => setQ(e.target.value)} className="[&_input]:h-9" /></div>
      <div className="max-h-[560px] overflow-y-auto scroll-thin divide-y divide-line">
        {!list.length && <EmptyState icon={<CheckCircle2 />} title="Queue is clear" body="Everyone due today has been seen." />}
        {list.map((a) => {
          const p = patientMap[a.patientId]
          const late = a.status === 'scheduled' && new Date(a.start).getTime() < Date.now() - 10 * 60000
          return (
            <div key={a.id} className="px-4 py-3 flex items-center gap-3 hover:bg-stone-50/70">
              <button onClick={() => onOpen(a.id)} className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer">
                <Avatar name={p?.name ?? '?'} size={34} />
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium truncate">{p?.name}</div>
                  <div className="text-[12px] text-muted truncate flex items-center gap-1"><span className="tabular-nums">{fmtTime(a.start)}</span> · {providerMap[a.providerId]?.name.replace('Dr. ', 'Dr ')}</div>
                  <div className="mt-1 flex items-center gap-1.5">
                    {a.status === 'scheduled' ? (late ? <Badge tone="danger">Late</Badge> : <Badge>Expected</Badge>) : <StatusBadge status={a.status} />}
                    {a.mode === 'video' && <Badge tone="ai"><Video className="size-3" /> Video</Badge>}
                    {!a.paid && a.fee > 0 && <Badge tone="warning">Unpaid</Badge>}
                  </div>
                </div>
              </button>
              {a.status === 'scheduled'
                ? <Button size="sm" loading={busy === a.id} onClick={async () => { setBusy(a.id); try { await onCheckIn(a) } finally { setBusy(null) } }}>{a.mode === 'video' ? 'Admit' : 'Check in'}</Button>
                : <Button size="sm" variant="secondary" icon={<HeartPulse className="size-3.5" />} onClick={() => onVitals(a.id)}>Vitals</Button>}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

function VitalsModal({ apptId, onClose, patient }: { apptId: string | null; onClose: () => void; patient?: Patient }) {
  const toast = useToast()
  const [v, setV] = useState<Vitals>({ bp: '', hr: '', spo2: '', temp: '', weight: '', notes: '' })
  const [saving, setSaving] = useState(false)
  useEffect(() => { if (apptId) setV({ bp: '', hr: '', spo2: '', temp: '', weight: '', notes: '' }) }, [apptId])
  const flags = {
    bp: (() => { const [s, d] = v.bp.split('/').map(Number); return s >= 140 || d >= 90 ? 'High' : s && s < 90 ? 'Low' : '' })(),
    hr: Number(v.hr) > 100 ? 'High' : v.hr && Number(v.hr) < 50 ? 'Low' : '',
    spo2: v.spo2 && Number(v.spo2) < 94 ? 'Low' : '',
    temp: Number(v.temp) >= 38 ? 'Fever' : '',
  }
  const valid = /^\d{2,3}\/\d{2,3}$/.test(v.bp) && v.hr && v.spo2
  const set = (k: keyof Vitals) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((x) => ({ ...x, [k]: e.target.value }))
  const flagged = (Object.values(flags) as string[]).filter(Boolean).length
  return (
    <Modal open={!!apptId} onClose={onClose} title="Capture intake vitals" subtitle={patient ? `${patient.name} · ${patient.mrn} · ${patient.age}${patient.sex}` : undefined}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Skip for now</Button>
        <Button disabled={!valid} loading={saving} icon={<Check className="size-4" />} onClick={async () => {
          setSaving(true)
          await recordVitals(apptId!, v)
          setSaving(false)
          toast.success(`Vitals saved to ${patient?.name.split(' ')[0]}'s chart${flagged ? ` · ${flagged} value${flagged > 1 ? 's' : ''} flagged for clinician` : ''}`)
          onClose()
        }}>Save to chart</Button>
      </>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <VitalField label="Blood pressure" unit="mmHg" icon={<HeartPulse />} placeholder="120/80" value={v.bp} onChange={set('bp')} flag={flags.bp} />
        <VitalField label="Heart rate" unit="bpm" icon={<Activity />} placeholder="72" value={v.hr} onChange={set('hr')} flag={flags.hr} type="number" />
        <VitalField label="SpO₂" unit="%" icon={<Activity />} placeholder="98" value={v.spo2} onChange={set('spo2')} flag={flags.spo2} type="number" />
        <VitalField label="Temperature" unit="°C" icon={<Thermometer />} placeholder="36.8" value={v.temp} onChange={set('temp')} flag={flags.temp} type="number" />
        <VitalField label="Weight" unit="kg" icon={<Weight />} placeholder="72.4" value={v.weight} onChange={set('weight')} type="number" />
        <div className="rounded-xl border border-dashed border-line p-3 text-[12.5px] text-muted flex items-start gap-2">
          <Clock className="size-4 shrink-0 mt-0.5" /> Captured {new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} by Grace Thomas · device: Omron HBP-1320 (bay 2)
        </div>
        <Field label="Intake notes" className="sm:col-span-2"><Textarea placeholder="Chief complaint in patient's words, allergies confirmed…" value={v.notes} onChange={set('notes')} /></Field>
      </div>
    </Modal>
  )
}
function VitalField({ label, unit, icon, flag, ...rest }: { label: string; unit: string; icon: ReactNode; flag?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={<span className="flex items-center justify-between">{label}{flag && <Badge tone="danger" className="!h-5">{flag}</Badge>}</span>}>
      <div className="relative">
        <Input icon={icon} {...rest} className={cn(flag && '[&_input]:border-rose-300 [&_input]:bg-rose-50/40')} step="any" />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-muted pointer-events-none">{unit}</span>
      </div>
    </Field>
  )
}

// ---------------- Appointment drawer ----------------
function ApptDrawer({ open, appt, onClose, patient, provider, noShow, onChange, onNoShow, onStart, onVitals, role }: { open: boolean;
  appt: Appointment; onClose: () => void; patient?: Patient; provider?: Provider; noShow: boolean; onChange: (a: Appointment) => void; onNoShow: (id: string) => void; onStart: (a: Appointment) => void; onVitals: (id: string) => void; role: string | null
}) {
  const toast = useToast()
  const nav = useNavigate()
  const [panel, setPanel] = useState<'none' | 'reschedule' | 'cancel' | 'pay'>('none')
  const [busy, setBusy] = useState<string | null>(null)
  const [reason, setReason] = useState(CANCEL_REASONS[0])
  const [cancelNote, setCancelNote] = useState('')
  const [method, setMethod] = useState('Cash')
  const [dayOff, setDayOff] = useState(0)
  const [slot, setSlot] = useState<string | null>(null)
  const slots = useAsync(() => (panel === 'reschedule' ? api.slots(appt.providerId, dayOff) : Promise.resolve([])), [appt.id, panel, dayOff])

  useEffect(() => { setPanel('none'); setSlot(null); setCancelNote(''); setDayOff(Math.max(0, offsetOf(new Date(appt.start)))) }, [appt.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (key: string, p: Partial<Appointment>, msg: string) => {
    setBusy(key)
    try { const r = await api.updateAppointment(appt.id, p); onChange(r); toast.success(msg); setPanel('none') } finally { setBusy(null) }
  }
  const closed = appt.status === 'cancelled' || appt.status === 'completed'
  const meta = MODE_META[appt.mode]

  return (
    <Drawer open={open} onClose={onClose} width={540} title={patient?.name ?? 'Appointment'} subtitle={`${appt.service} · ${new Date(appt.start).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`}
      footer={!closed ? <>
        <Button variant="ghost" className="mr-auto" onClick={() => nav(`/app/patients/${appt.patientId}`)}>Open chart</Button>
        {appt.status === 'scheduled' && <Button variant="secondary" loading={busy === 'checkin'} icon={<UserCheck className="size-4" />} onClick={() => run('checkin', { status: 'checked-in' }, `${patient?.name} checked in`)}>Check in</Button>}
        <Button icon={appt.mode === 'video' ? <Video className="size-4" /> : <Stethoscope className="size-4" />} loading={busy === 'start'} onClick={async () => {
          if (appt.mode === 'in-person') await run('start', { status: 'in-progress' }, 'Consultation started · timer running')
          else { await run('start', { status: 'in-progress' }, appt.mode === 'video' ? 'Opening secure video room…' : 'Opening text consultation…'); onStart(appt) }
        }}>Start consult</Button>
      </> : <Button variant="secondary" onClick={() => nav(`/app/patients/${appt.patientId}`)}>Open chart</Button>}>
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <Avatar name={patient?.name ?? '?'} size={48} />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {noShow ? <Badge tone="danger" dot>No-show</Badge> : <StatusBadge status={appt.status} />}
              <Badge tone={appt.mode === 'video' ? 'ai' : appt.mode === 'text' ? 'warning' : 'brand'}>{meta.icon} {meta.label}</Badge>
              {patient && <Badge tone={patient.risk === 'high' ? 'danger' : patient.risk === 'moderate' ? 'warning' : 'success'}>{patient.risk} risk</Badge>}
            </div>
            <div className="text-[13px] text-muted mt-1">{patient?.mrn} · {patient?.age}{patient?.sex} · {patient?.phone}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-px bg-line rounded-2xl overflow-hidden border border-line">
          <Info label="Time" value={<span className="tabular-nums">{fmtTime(appt.start)} – {fmtTime(new Date(new Date(appt.start).getTime() + appt.duration * 60000).toISOString())}</span>} icon={<Clock />} />
          <Info label="Provider" value={provider?.name} icon={<Stethoscope />} />
          <Info label="Location" value={appt.mode === 'in-person' ? (ORG.locations.find((l) => l.id === PROVIDER_LOCATION[appt.providerId])?.name ?? '—') : 'Virtual · secure room'} icon={<MapPin />} />
          <Info label={role === 'team' ? 'Payment' : 'Fee'} value={appt.fee === 0 ? <span className="inline-flex items-center gap-1 text-ai"><Gift className="size-3.5" /> Free appointment</span> : <span className="flex items-center gap-2">{role !== 'team' && money(appt.fee)} <StatusBadge status={appt.paid ? 'paid' : 'due'} /></span>} icon={<CreditCard />} />
        </div>

        <div>
          <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-1.5">Reason for visit</div>
          <p className="text-sm leading-relaxed">{appt.reason}</p>
          {patient && patient.allergies.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{patient.allergies.map((a) => <Badge key={a} tone="danger">Allergy: {a}</Badge>)}</div>}
        </div>

        {!closed && (
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2">Actions</div>
            <div className="grid grid-cols-2 gap-2">
              <ActionTile icon={<CalendarClock />} label="Reschedule" active={panel === 'reschedule'} onClick={() => setPanel(panel === 'reschedule' ? 'none' : 'reschedule')} />
              {/* Nurses see payment status only; payments are taken by the billing counter. */}
              {role !== 'team' && <ActionTile icon={<CreditCard />} label={appt.paid ? 'Payment received' : 'Record payment'} disabled={appt.paid || appt.fee === 0} active={panel === 'pay'} onClick={() => setPanel(panel === 'pay' ? 'none' : 'pay')} />}
              {(role === 'team' || appt.status !== 'scheduled') && <ActionTile icon={<HeartPulse />} label="Capture vitals" onClick={() => onVitals(appt.id)} />}
              <ActionTile icon={<UserX />} label="Mark no-show" disabled={noShow} onClick={async () => { await run('noshow', { status: 'cancelled' }, `Marked as no-show · ${patient?.name.split(' ')[0]} will receive a rebooking link`); onNoShow(appt.id) }} />
              <ActionTile icon={<CalendarX2 />} label="Cancel" danger active={panel === 'cancel'} onClick={() => setPanel(panel === 'cancel' ? 'none' : 'cancel')} />
            </div>
          </div>
        )}

        {panel === 'reschedule' && (
          <div className="rounded-2xl border border-line p-4 animate-fade-up">
            <div className="font-medium text-sm mb-3">Pick a new slot with {provider?.name}</div>
            <DayStrip value={dayOff} onChange={(d) => { setDayOff(d); setSlot(null) }} />
            <SlotGrid loading={slots.loading} slots={slots.data ?? []} value={slot} onChange={setSlot} />
            <div className="flex justify-end gap-2 mt-4">
              <Button variant="ghost" size="sm" onClick={() => setPanel('none')}>Back</Button>
              <Button size="sm" disabled={!slot} loading={busy === 'resched'} onClick={() => {
                const d = addDays(startOfDay(new Date()), dayOff); const [h, m] = slot!.split(':').map(Number); d.setHours(h, m)
                run('resched', { start: d.toISOString(), status: 'scheduled' }, `Rescheduled to ${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} at ${slot} · patient notified by SMS & app`)
              }}>Confirm new time</Button>
            </div>
          </div>
        )}
        {panel === 'cancel' && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 space-y-3 animate-fade-up">
            <Field label="Cancellation reason"><Select value={reason} onChange={(e) => setReason(e.target.value)}>{CANCEL_REASONS.map((r) => <option key={r}>{r}</option>)}</Select></Field>
            <Field label="Note to patient (optional)"><Textarea value={cancelNote} onChange={(e) => setCancelNote(e.target.value)} placeholder="We apologise for the inconvenience…" className="min-h-[70px]" /></Field>
            {appt.paid && appt.fee > 0 && <p className="text-[12.5px] text-muted">{role === 'team' ? 'The fee paid will be refunded to the original payment method.' : `A refund of ${money(appt.fee)} will be issued to the original payment method.`}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setPanel('none')}>Keep appointment</Button>
              <Button variant="danger" size="sm" loading={busy === 'cancel'} onClick={() => run('cancel', { status: 'cancelled' }, `Appointment cancelled · ${reason.toLowerCase()}`)}>Cancel appointment</Button>
            </div>
          </div>
        )}
        {panel === 'pay' && role !== 'team' && (
          <div className="rounded-2xl border border-line p-4 space-y-3 animate-fade-up">
            <div className="flex items-center justify-between"><span className="font-medium text-sm">Record offline payment</span><span className="text-lg font-semibold tabular-nums">{money(appt.fee)}</span></div>
            <div className="grid grid-cols-3 gap-2">
              {['Cash', 'Card (POS)', 'eSewa', 'Khalti', 'UPI', 'Insurance'].map((m) => (
                <button key={m} onClick={() => setMethod(m)} className={cn('h-10 rounded-xl border text-[13px] font-medium transition cursor-pointer', method === m ? 'border-brand bg-brand-50 text-brand-700' : 'border-line hover:bg-stone-50')}>{m}</button>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setPanel('none')}>Back</Button>
              <Button size="sm" loading={busy === 'pay'} icon={<Check className="size-4" />} onClick={() => run('pay', { paid: true }, `${money(appt.fee)} received via ${method} · receipt sent`)}>Mark paid</Button>
            </div>
          </div>
        )}

        <div>
          <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2">Timeline</div>
          <ol className="relative border-l border-line ml-1.5 space-y-3 text-[13px]">
            <li className="pl-4"><span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full bg-brand" /><b className="font-medium">Booked</b> <span className="text-muted">· via patient app · confirmation sent (SMS, WhatsApp)</span></li>
            <li className="pl-4"><span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full bg-stone-300" /><b className="font-medium">Reminder</b> <span className="text-muted">· 24 h and 1 h before</span></li>
            {appt.status !== 'scheduled' && <li className="pl-4"><span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full bg-emerald-500" /><b className="font-medium">{label(appt.status)}</b> <span className="text-muted">· just now</span></li>}
          </ol>
        </div>
      </div>
    </Drawer>
  )
}
const label = (s: string) => s.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())

function Info({ label: l, value, icon }: { label: string; value: ReactNode; icon: ReactNode }) {
  return (
    <div className="bg-surface p-3.5">
      <div className="flex items-center gap-1.5 text-[11.5px] text-muted [&>svg]:size-3.5">{icon}{l}</div>
      <div className="text-[13.5px] font-medium mt-1">{value}</div>
    </div>
  )
}
function ActionTile({ icon, label: l, onClick, active, danger, disabled }: { icon: ReactNode; label: string; onClick: () => void; active?: boolean; danger?: boolean; disabled?: boolean }) {
  return (
    <button disabled={disabled} onClick={onClick} className={cn('flex items-center gap-2.5 h-11 px-3 rounded-xl border text-[13px] font-medium transition cursor-pointer disabled:opacity-45 disabled:pointer-events-none [&>svg]:size-4',
      active ? 'border-brand bg-brand-50 text-brand-700' : danger ? 'border-line text-rose-600 hover:bg-rose-50 hover:border-rose-200' : 'border-line hover:bg-stone-50')}>
      {icon}{l}
    </button>
  )
}

function DayStrip({ value, onChange, days = 10 }: { value: number; onChange: (d: number) => void; days?: number }) {
  return (
    <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1 -mx-1 px-1">
      {Array.from({ length: days }, (_, i) => {
        const d = addDays(startOfDay(new Date()), i)
        const sun = d.getDay() === 0
        return (
          <button key={i} disabled={sun} onClick={() => onChange(i)} className={cn('shrink-0 w-14 py-2 rounded-xl border text-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed', value === i ? 'border-brand bg-brand text-white' : 'border-line hover:border-brand-200 hover:bg-brand-50/50')}>
            <div className={cn('text-[10.5px] uppercase font-semibold tracking-wider', value === i ? 'text-white/80' : 'text-muted')}>{i === 0 ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short' })}</div>
            <div className="text-[15px] font-semibold tabular-nums">{d.getDate()}</div>
          </button>
        )
      })}
    </div>
  )
}
function SlotGrid({ slots, loading, value, onChange }: { slots: { time: string; available: boolean }[]; loading: boolean; value: string | null; onChange: (s: string) => void }) {
  if (loading) return <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 mt-3">{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-9 rounded-xl" />)}</div>
  const groups = [{ name: 'Morning', s: slots.filter((s) => Number(s.time.slice(0, 2)) < 12) }, { name: 'Afternoon', s: slots.filter((s) => Number(s.time.slice(0, 2)) >= 12) }]
  return (
    <div className="mt-3 space-y-3">
      {groups.map((g) => (
        <div key={g.name}>
          <div className="text-[11.5px] text-muted mb-1.5">{g.name} · {g.s.filter((x) => x.available).length} open</div>
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
            {g.s.map((s) => (
              <button key={s.time} disabled={!s.available} onClick={() => onChange(s.time)}
                className={cn('h-9 rounded-xl border text-[13px] font-medium tabular-nums transition cursor-pointer disabled:cursor-not-allowed',
                  !s.available ? 'border-transparent bg-stone-100 text-stone-600 line-through' : value === s.time ? 'border-brand bg-brand text-white shadow-sm' : 'border-line hover:border-brand hover:text-brand')}>
                {s.time}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// ---------------- New appointment ----------------
function NewAppointment({ open, onClose, patients, providers, defaultProvider, defaultOffset, onBooked }: { open: boolean; onClose: () => void; patients: Patient[]; providers: Provider[]; defaultProvider: string; defaultOffset: number; onBooked: (a: Appointment) => void }) {
  const toast = useToast()
  const [q, setQ] = useState('')
  const [patientId, setPatientId] = useState<string | null>(null)
  const [service, setService] = useState(SERVICES[0].id)
  const [providerId, setProviderId] = useState(defaultProvider)
  const [mode, setMode] = useState<Mode>('in-person')
  const [dayOff, setDayOff] = useState(defaultOffset)
  const [slot, setSlot] = useState<string | null>(null)
  const [free, setFree] = useState(false)
  const { role } = useSession()
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  useEffect(() => { if (open) { setQ(''); setPatientId(null); setSlot(null); setNotes(''); setFree(false); setProviderId(defaultProvider); setDayOff(Math.min(9, defaultOffset)) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const slots = useAsync(() => (open ? api.slots(providerId, dayOff) : Promise.resolve([])), [open, providerId, dayOff])
  const prov = providers.find((p) => p.id === providerId)
  const svc = SERVICES.find((s) => s.id === service)!
  const modes = (prov?.modes ?? ['in-person']).filter((m) => svc.modes.includes(m))
  useEffect(() => { if (modes.length && !modes.includes(mode)) setMode(modes[0]) }, [service, providerId]) // eslint-disable-line react-hooks/exhaustive-deps
  const patient = patients.find((p) => p.id === patientId)
  const matches = patients.filter((p) => !q || (p.name + p.mrn + p.phone).toLowerCase().includes(q.toLowerCase())).slice(0, 5)
  const fee = free ? 0 : prov?.fee ?? 0
  const ready = patientId && slot && prov

  const book = async () => {
    if (!ready) return
    setSaving(true)
    try {
      const d = addDays(startOfDay(new Date()), dayOff); const [h, m] = slot!.split(':').map(Number); d.setHours(h, m)
      const a = await api.book({ patientId: patientId!, providerId, start: d.toISOString(), duration: svc.duration, mode, reason: notes || svc.name, service: svc.name, fee, paid: free })
      toast.success(`Booked ${patient?.name} with ${prov!.name} · ${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} ${slot}${free ? ' · free of charge' : ''}`)
      onBooked(a)
      onClose()
    } finally { setSaving(false) }
  }

  return (
    <Modal open={open} onClose={onClose} size="lg" title="New appointment" subtitle="Book on behalf of a patient — confirmation goes out by SMS, WhatsApp and the patient app."
      footer={<>
        <div className="mr-auto text-[13px] text-muted hidden sm:block">{!ready ? 'Select patient and time slot' : role === 'team' ? 'Payment link sent to the patient on booking' : <>Total <b className="text-ink tabular-nums">{fee === 0 ? 'Free' : money(fee)}</b>{!free && ' · payment link sent to patient'}</>}</div>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button disabled={!ready} loading={saving} icon={<CalendarPlus className="size-4" />} onClick={book}>Book appointment</Button>
      </>}>
      <div className="grid md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <Field label="Patient">
            {patient ? (
              <div className="flex items-center gap-3 p-2.5 rounded-xl border border-brand-200 bg-brand-50/50">
                <Avatar name={patient.name} size={34} />
                <div className="flex-1 min-w-0"><div className="text-sm font-medium truncate">{patient.name}</div><div className="text-[12px] text-muted">{patient.mrn} · {patient.age}{patient.sex} · {patient.phone}</div></div>
                <button onClick={() => setPatientId(null)} className="p-1 text-muted hover:text-ink cursor-pointer"><X className="size-4" /></button>
              </div>
            ) : (
              <div>
                <Input icon={<Search />} autoFocus placeholder="Search name, MRN or phone…" value={q} onChange={(e) => setQ(e.target.value)} />
                <div className="mt-2 rounded-xl border border-line divide-y divide-line overflow-hidden">
                  {matches.map((p) => (
                    <button key={p.id} onClick={() => setPatientId(p.id)} className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-stone-50 cursor-pointer">
                      <Avatar name={p.name} size={26} /><span className="flex-1 text-[13px] font-medium truncate">{p.name}</span><span className="text-[11.5px] text-muted">{p.mrn}</span>
                    </button>
                  ))}
                  {!matches.length && <div className="px-3 py-3 text-[13px] text-muted">No match — register the patient from Patients first.</div>}
                </div>
              </div>
            )}
          </Field>
          <Field label="Service"><Select value={service} onChange={(e) => setService(e.target.value)}>{SERVICES.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.duration} min</option>)}</Select></Field>
          <Field label="Provider"><Select value={providerId} onChange={(e) => { setProviderId(e.target.value); setSlot(null) }}>{providers.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.department}</option>)}</Select></Field>
          <Field label="Consultation mode">
            <Segmented value={mode} onChange={setMode} options={(['in-person', 'video', 'text'] as Mode[]).filter((m) => modes.includes(m)).map((m) => ({ id: m, label: <>{MODE_META[m].icon}{MODE_META[m].label}</> }))} />
          </Field>
          {role !== 'team' && <div className="rounded-xl border border-line p-3.5">
            <Toggle checked={free} onChange={setFree} label={<span className="inline-flex items-center gap-1.5"><Gift className="size-4 text-ai" /> Free appointment</span>} description="Waive the consultation fee — follow-ups, charity or staff care. Logged for audit." />
          </div>}
        </div>
        <div className="space-y-4">
          <Field label="Date"><DayStrip value={dayOff} onChange={(d) => { setDayOff(d); setSlot(null) }} days={14} /></Field>
          <Field label={<span className="flex items-center justify-between">Available slots <span className="text-[12px] text-muted font-normal">{svc.duration} min · {prov?.location.replace('Meridian ', '')}</span></span>}>
            <SlotGrid loading={slots.loading} slots={slots.data ?? []} value={slot} onChange={setSlot} />
          </Field>
          <Field label="Notes / reason"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Review echo report, bring previous prescriptions" className="min-h-[72px]" /></Field>
        </div>
      </div>
    </Modal>
  )
}

// ---------------- Availability & Clinic-Time Requests ----------------
function AvailabilityDrawer({ role, providerId, onClose, providers, onSwitch }: { role: Role | null; providerId: string | null; onClose: () => void; providers: Provider[]; onSwitch: (id: string) => void }) {
  const toast = useToast()
  const ops = useHospitalOps()
  const { data, loading, setData } = useAsync(() => (providerId ? getAvailability(providerId) : Promise.resolve(undefined)), [providerId])
  const [saving, setSaving] = useState(false)
  const [leave, setLeave] = useState({ from: '', to: '', reason: '' })
  const [reqKind, setReqKind] = useState<DoctorTimeRequest['kind']>('shift-window')
  const [reqDate, setReqDate] = useState('Tomorrow')
  const [reqChange, setReqChange] = useState('Shift OPD window 09:30–13:30 → 10:30–14:30')
  const [reqReason, setReqReason] = useState('')
  const [submittingReq, setSubmittingReq] = useState(false)

  const set = (fn: (a: Availability) => Availability) => setData((a) => (a ? fn(a) : a))
  const prov = providers.find((p) => p.id === providerId)
  const rule = getDoctorOpsRule(providerId ?? 'p1')
  const isDoctorReadOnly = role === 'provider'
  const provRequests = ops.timeRequests.filter((r) => r.providerId === (providerId ?? 'p1'))
  const weeklyHours = data ? data.hours.filter((h) => h.enabled).reduce((s, h) => { const [a, b] = [h.start, h.end].map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))); return s + Math.max(0, b - a) }, 0) / 60 : 0

  return (
    <Drawer
      open={!!providerId}
      onClose={onClose}
      width={620}
      title={isDoctorReadOnly ? 'Clinic service hours & change requests' : 'Manage fixed clinic hours & availability'}
      subtitle={prov ? `${prov.name} · ${prov.department} · ${rule.clinic.room}` : undefined}
      footer={
        isDoctorReadOnly ? (
          <>
            <span className="mr-auto text-[12px] text-muted flex items-center gap-1.5">
              <Lock className="size-3.5 text-amber-600" /> Fixed clinic hours managed by {rule.clinic.managedByNurse}
            </span>
            <Button variant="secondary" onClick={onClose}>Close</Button>
          </>
        ) : (
          <>
            <span className="mr-auto text-[12.5px] text-muted">{data && <><b className="text-ink tabular-nums">{weeklyHours.toFixed(1)} h</b>/week · ~{Math.floor((weeklyHours * 60) / (data.slot + data.buffer))} bookable slots</>}</span>
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button loading={saving} disabled={!data} onClick={async () => {
              setSaving(true)
              const r = await saveAvailability(data!)
              setSaving(false)
              toast.success(`Availability published · ${r.slotsPublished} slots opened on patient app & website`)
              onClose()
            }}>Save & publish</Button>
          </>
        )
      }
    >
      {loading || !data ? <div className="space-y-3"><Skeleton className="h-10 w-full" />{Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div> : isDoctorReadOnly ? (
        <div className="space-y-5">
          <div className="rounded-2xl bg-amber-50/80 border border-amber-200 p-4 flex items-start gap-3">
            <span className="size-9 rounded-xl bg-amber-100 text-amber-800 grid place-items-center shrink-0">
              <Lock className="size-4.5" />
            </span>
            <div className="text-[13px] leading-relaxed">
              <div className="font-semibold text-amber-950">Allotted clinic hours are locked for clinicians</div>
              <p className="text-ink/80 mt-0.5">
                Hospital OPD service windows and token caps are fixed by Nursing & Practice Administration so room allocations and patient tokens stay synchronised. Submit a request below to shift hours, adjust slot duration, or block leave.
              </p>
            </div>
          </div>

          {/* Read-only allotted clinic block */}
          <div className="rounded-2xl border border-line bg-stone-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">Current fixed OPD block</div>
              <Badge tone="brand">{rule.slotMode === 'order' ? 'Front-desk order mode' : `${data.slot} min direct slots`}</Badge>
            </div>
            <div className="grid sm:grid-cols-3 gap-3 text-[13px]">
              <div className="rounded-xl bg-surface border border-line p-3">
                <div className="text-[11px] text-muted">Service days & hours</div>
                <div className="font-semibold mt-0.5 tabular-nums">{rule.clinic.daysLabel} · {rule.clinic.fixedStart}–{rule.clinic.fixedEnd}</div>
              </div>
              <div className="rounded-xl bg-surface border border-line p-3">
                <div className="text-[11px] text-muted">Assigned OPD room</div>
                <div className="font-semibold mt-0.5 truncate">{rule.clinic.room}</div>
              </div>
              <div className="rounded-xl bg-surface border border-line p-3">
                <div className="text-[11px] text-muted">Token cap / Nurse</div>
                <div className="font-semibold mt-0.5">{rule.clinic.tokenCap} tokens · {rule.clinic.managedByNurse.split(' ')[0]}</div>
              </div>
            </div>
          </div>

          {/* Submit schedule request form */}
          <div className="rounded-2xl border border-line p-4 space-y-3.5">
            <div className="font-semibold text-[14.5px] flex items-center gap-2">
              <Send className="size-4 text-brand" />
              Request schedule / clinic-time change
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Request type">
                <Select
                  value={reqKind}
                  onChange={(e) => {
                    const k = e.target.value as DoctorTimeRequest['kind']
                    setReqKind(k)
                    if (k === 'extend-clinic') setReqChange(`Extend OPD end time ${rule.clinic.fixedEnd} → 14:30 (+2 follow-up tokens)`)
                    else if (k === 'shift-window') setReqChange(`Shift OPD window ${rule.clinic.fixedStart}–${rule.clinic.fixedEnd} → 10:30–14:30`)
                    else if (k === 'slot-duration') setReqChange('Change new-patient slot duration 20 min → 30 min')
                    else setReqChange('Block afternoon clinic for cath-lab / academic conference')
                  }}
                >
                  <option value="shift-window">Shift clinic start / end window</option>
                  <option value="extend-clinic">Extend clinic / add follow-up tokens</option>
                  <option value="slot-duration">Change slot duration</option>
                  <option value="leave-block">Leave / OT block unavailability</option>
                </Select>
              </Field>
              <Field label="Effective date / period">
                <Input value={reqDate} onChange={(e) => setReqDate(e.target.value)} placeholder="e.g. Tomorrow, This Thursday, 12–14 Dec" />
              </Field>
            </div>
            <Field label="Requested change">
              <Input value={reqChange} onChange={(e) => setReqChange(e.target.value)} />
            </Field>
            <Field label="Clinical / operational reason">
              <Textarea value={reqReason} onChange={(e) => setReqReason(e.target.value)} placeholder="e.g. Emergency cath-lab procedure or inpatient round overlap" className="min-h-[68px]" />
            </Field>
            <div className="flex justify-end">
              <Button
                loading={submittingReq}
                disabled={!reqChange.trim()}
                icon={<Send className="size-4" />}
                onClick={async () => {
                  setSubmittingReq(true)
                  await submitDoctorTimeRequest({
                    providerId: providerId ?? 'p1',
                    providerName: prov?.name ?? 'Dr. Ananya Sharma',
                    kind: reqKind,
                    requestedChange: reqChange.trim(),
                    dateLabel: reqDate.trim() || 'Upcoming clinic',
                    reason: reqReason.trim() || 'Clinical schedule coordination',
                  })
                  setSubmittingReq(false)
                  setReqReason('')
                  toast.success('Request sent to OPD Charge Nurse & Practice Admin')
                }}
              >
                Submit request for approval
              </Button>
            </div>
          </div>

          {/* Submitted requests list */}
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2">Submitted requests ({provRequests.length})</div>
            <div className="space-y-2">
              {provRequests.map((r) => (
                <div key={r.id} className="rounded-xl border border-line p-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium">{r.requestedChange}</div>
                    <div className="text-[12px] text-muted mt-0.5">{r.dateLabel} · {r.reason} · {ago(r.createdAt)}</div>
                    {r.reviewedBy && <div className="text-[11.5px] text-muted mt-0.5">Reviewed by {r.reviewedBy}</div>}
                  </div>
                  <Badge tone={r.status === 'approved' ? 'success' : r.status === 'declined' ? 'danger' : 'warning'}>
                    {r.status}
                  </Badge>
                </div>
              ))}
              {!provRequests.length && <p className="text-[13px] text-muted">No schedule requests submitted yet.</p>}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <Field label="Provider"><Select value={providerId ?? ''} onChange={(e) => onSwitch(e.target.value)}>{providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>

          {/* Nurse / Admin Fixed Clinic Service Block */}
          <div className="rounded-2xl border border-brand-200/80 bg-brand-50/40 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[13px] font-semibold text-ink flex items-center gap-1.5">
                <Stethoscope className="size-4 text-brand" />
                Fixed OPD clinic block (Nurse-managed)
              </div>
              <Badge tone="brand">{rule.clinic.managedByNurse}</Badge>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="Fixed start">
                <Input
                  type="time"
                  value={rule.clinic.fixedStart}
                  onChange={(e) => updateDoctorOpsRule(providerId ?? 'p1', { clinic: { fixedStart: e.target.value } }, true)}
                />
              </Field>
              <Field label="Fixed end">
                <Input
                  type="time"
                  value={rule.clinic.fixedEnd}
                  onChange={(e) => updateDoctorOpsRule(providerId ?? 'p1', { clinic: { fixedEnd: e.target.value } }, true)}
                />
              </Field>
              <Field label="OPD token cap">
                <Input
                  type="number"
                  value={rule.clinic.tokenCap}
                  onChange={(e) => updateDoctorOpsRule(providerId ?? 'p1', { clinic: { tokenCap: Number(e.target.value) || 10 } }, true)}
                />
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Field label="Slot duration"><Select value={data.slot} onChange={(e) => set((a) => ({ ...a, slot: Number(e.target.value) }))}>{[10, 15, 20, 30, 45, 60].map((n) => <option key={n} value={n}>{n} min</option>)}</Select></Field>
            <Field label="Buffer"><Select value={data.buffer} onChange={(e) => set((a) => ({ ...a, buffer: Number(e.target.value) }))}>{[0, 5, 10, 15].map((n) => <option key={n} value={n}>{n} min</option>)}</Select></Field>
            <Field label="Max / day"><Input type="number" value={data.maxPerDay} onChange={(e) => set((a) => ({ ...a, maxPerDay: Number(e.target.value) }))} /></Field>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 rounded-xl border border-line p-3"><Toggle checked={data.allowInPerson} onChange={(v) => set((a) => ({ ...a, allowInPerson: v }))} label="In-person" /></div>
            <div className="flex-1 rounded-xl border border-line p-3"><Toggle checked={data.allowVideo} onChange={(v) => set((a) => ({ ...a, allowVideo: v }))} label="Video & text" /></div>
          </div>

          <div>
            <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2">Weekly hours</div>
            <div className="rounded-2xl border border-line divide-y divide-line">
              {data.hours.map((h, i) => (
                <div key={h.day} className={cn('flex flex-wrap items-center gap-2 sm:gap-3 px-3 py-2.5', !h.enabled && 'bg-stone-50/60')}>
                  <div className="w-28 flex items-center gap-2.5">
                    <button type="button" role="switch" aria-checked={h.enabled} onClick={() => set((a) => ({ ...a, hours: a.hours.map((x, j) => (j === i ? { ...x, enabled: !x.enabled } : x)) }))} className={cn('relative shrink-0 h-5 w-9 rounded-full transition-colors cursor-pointer', h.enabled ? 'bg-brand' : 'bg-stone-300')}>
                      <span className={cn('absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform', h.enabled && 'translate-x-4')} />
                    </button>
                    <span className="text-[13px] font-medium">{h.day.slice(0, 3)}</span>
                  </div>
                  {h.enabled ? (
                    <>
                      <input type="time" value={h.start} onChange={(e) => set((a) => ({ ...a, hours: a.hours.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)) }))} className="h-9 px-2 rounded-lg border border-line text-[13px] tabular-nums" />
                      <span className="text-muted text-[12px]">to</span>
                      <input type="time" value={h.end} onChange={(e) => set((a) => ({ ...a, hours: a.hours.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)) }))} className="h-9 px-2 rounded-lg border border-line text-[13px] tabular-nums" />
                      <select value={h.location} onChange={(e) => set((a) => ({ ...a, hours: a.hours.map((x, j) => (j === i ? { ...x, location: e.target.value } : x)) }))} className="h-9 px-2 rounded-lg border border-line text-[13px] flex-1 min-w-[140px] bg-surface cursor-pointer">
                        {ORG.locations.map((l) => <option key={l.id} value={l.id}>{l.name.replace('Meridian ', '')}</option>)}
                      </select>
                    </>
                  ) : <span className="text-[13px] text-muted">Unavailable</span>}
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2">Leave & unavailability</div>
            <div className="space-y-2">
              {data.leave.map((l) => (
                <div key={l.id} className="flex items-center gap-3 p-3 rounded-xl bg-amber-50/60 border border-amber-200">
                  <CalendarX2 className="size-4 text-amber-600 shrink-0" />
                  <div className="flex-1 min-w-0"><div className="text-[13px] font-medium">{fmtDate(l.from)} – {fmtDate(l.to)}</div><div className="text-[12px] text-muted truncate">{l.reason}</div></div>
                  <button onClick={() => set((a) => ({ ...a, leave: a.leave.filter((x) => x.id !== l.id) }))} className="p-1.5 rounded-lg text-muted hover:text-rose-600 hover:bg-rose-50 cursor-pointer"><Trash2 className="size-4" /></button>
                </div>
              ))}
              {!data.leave.length && <p className="text-[13px] text-muted">No leave scheduled.</p>}
            </div>
            <div className="mt-3 grid sm:grid-cols-[1fr_1fr_1.4fr_auto] gap-2 items-end">
              <Field label="From"><Input type="date" value={leave.from} onChange={(e) => setLeave((l) => ({ ...l, from: e.target.value }))} /></Field>
              <Field label="To"><Input type="date" value={leave.to} onChange={(e) => setLeave((l) => ({ ...l, to: e.target.value }))} /></Field>
              <Field label="Reason"><Input value={leave.reason} placeholder="Annual leave" onChange={(e) => setLeave((l) => ({ ...l, reason: e.target.value }))} /></Field>
              <Button variant="secondary" icon={<Plus className="size-4" />} disabled={!leave.from} onClick={() => {
                set((a) => ({ ...a, leave: [...a.leave, { id: `lv${Date.now()}`, from: leave.from, to: leave.to || leave.from, reason: leave.reason || 'Unavailable' }] }))
                setLeave({ from: '', to: '', reason: '' })
                toast.info('Leave added — 4 booked appointments will be offered rescheduling')
              }}>Add</Button>
            </div>
          </div>
        </div>
      )}
    </Drawer>
  )
}
