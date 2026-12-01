import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Area, AreaChart, ResponsiveContainer, YAxis } from 'recharts'
import {
  Activity, AlertTriangle, ArrowRight, Bell, BookOpenText, CalendarDays, Check, ChevronRight, CircleDot, Clock, CreditCard, Droplet, FileHeart, FileText, FlaskConical,
  Gauge, HeartPulse, Link2, MapPin, Zap, MessageCircle, Pill, RefreshCw, Scale, ShieldCheck, Sparkles, Stethoscope, Target, Upload, Users, Video, Watch,
} from '../../components/icons'
import { AIBadge, Avatar, Badge, Button, Card, CardHeader, Field, Input, Modal, PhaseBadge, Progress, Skeleton, SkeletonRows, Toggle } from '../../components/ui'
import { PortalHero, usePortalMember, useT, type Member } from '../../components/PatientShell'
import { DashboardHealthLogCard } from '../../components/DailyHealthLogger'
import { twinApi, useTwinStore, type DeviceIconKind } from '../../lib/mock/bodyTwin'
import { api } from '../../lib/api'
import { fromAiLang, toAiLang, useAction, useAsync, useLang, useToast } from '../../lib/hooks'
import { cn, fmtDate, fmtDay, fmtTime, money } from '../../lib/utils'
import type { Appointment, Provider } from '../../lib/data'
import {
  familyOverview, logReading, markMed, memberAppointments, memberCoachTip, memberMeta, memberVitals, pidOf, recentRecords, todaysMeds, type VitalTile,
} from '../../lib/mock/portal1'
import { AiLangSwitch, CARE_NOW_SPECIALTIES, coachInLang, ListenButton, myProgrammes } from '../../lib/mock/portal3'
import { authorOf, categoryLabel, contentApi } from '../../lib/mock/content'
import { getPatientGoals, toggleGoalCheckInToday, useHospitalOps } from '../../lib/mock/hospitalOps'

const firstName = (n: string) => n.split(' ')[0]
const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}
const possessive = (m: Member) => (m.relation === 'Self' ? 'Your' : `${firstName(m.name)}'s`)

export default function PHome() {
  const { member, members, setMember, isFamilyManager } = usePortalMember()
  const providers = useAsync(() => api.providers(), [])
  const provMap = useMemo(() => Object.fromEntries((providers.data ?? []).map((p) => [p.id, p])), [providers.data])

  return (
    <div className="space-y-6">
      {isFamilyManager && <FamilyOverview members={members} active={member} onView={setMember} provMap={provMap} />}
      <MemberHome key={member.id} member={member} provMap={provMap} familyMode={isFamilyManager} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Family overview (family manager)
// ---------------------------------------------------------------------------
function FamilyOverview({ members, active, onView, provMap }: { members: Member[]; active: Member; onView: (m: Member) => void; provMap: Record<string, Provider> }) {
  const { data, loading } = useAsync(() => familyOverview(members), [])
  const alerts = (data ?? []).reduce((s, r) => s + r.alerts.filter((a) => a.tone === 'danger').length, 0)
  return (
    <section className="space-y-4">
      <PortalHero className="p-6 md:p-8 animate-fade-up">
        <div className="relative flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-200 flex items-center gap-2"><Users className="size-4" /> Family care hub</div>
            <h1 className="font-display text-[30px] sm:text-[34px] md:text-[44px] leading-[1.06] font-semibold mt-3 text-balance break-words">{greeting()}, Kamala</h1>
            <p className="text-white/70 mt-3 max-w-xl text-[15px]">
              You're caring for {members.length - 1} family members. {loading ? 'Gathering today’s updates…' : alerts > 0 ? `${alerts} item${alerts > 1 ? 's' : ''} need${alerts > 1 ? '' : 's'} your attention today.` : 'Everyone is on track today.'}
            </p>
          </div>
          <div className="flex items-center -space-x-2">
            {members.map((m) => <Avatar key={m.id} name={m.name} size={44} ring className="ring-panel" />)}
          </div>
        </div>
      </PortalHero>

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {loading || !data
          ? Array.from({ length: 4 }).map((_, i) => <Card key={i} className="p-5 space-y-3"><Skeleton className="h-10 w-10 rounded-full" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-16 w-full" /></Card>)
          : data.map((r, i) => {
              const isActive = r.member.id === active.id
              const prov = r.next ? provMap[r.next.providerId] : undefined
              return (
                <Card key={r.member.id} className={cn('p-5 flex flex-col animate-fade-up transition', isActive ? 'ring-2 ring-brand shadow-pop' : 'hover:shadow-pop')} style={{ animationDelay: `${i * 60}ms` }}>
                  <div className="flex items-center gap-3">
                    <Avatar name={r.member.name} size={44} />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold truncate">{r.member.relation === 'Self' ? 'You' : firstName(r.member.name)}</div>
                      <div className="text-[12.5px] text-muted">{r.member.relation} · {r.member.age} yrs</div>
                    </div>
                    {r.rpm && <Badge tone="brand"><HeartPulse className="size-3" />RPM</Badge>}
                  </div>

                  <div className="mt-4 rounded-xl bg-stone-50 border border-line/70 p-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Next appointment</div>
                    {r.next ? (
                      <div className="mt-1.5 text-[13px]">
                        <div className="font-medium flex items-center gap-1.5">{r.next.mode === 'video' ? <Video className="size-3.5 text-brand" /> : <MapPin className="size-3.5 text-brand" />}{fmtDay(r.next.start)} · {fmtTime(r.next.start)}</div>
                        <div className="text-muted truncate">{prov?.name ?? 'Meridian clinician'}</div>
                      </div>
                    ) : <div className="mt-1.5 text-[13px] text-muted">Nothing booked</div>}
                  </div>

                  <div className="mt-3 space-y-1.5 min-h-[44px]">
                    {r.alerts.slice(0, 2).map((a) => (
                      <div key={a.text} className={cn('flex items-start gap-2 text-[12.5px] leading-snug', a.tone === 'danger' ? 'text-rose-700' : a.tone === 'warning' ? 'text-amber-800' : 'text-sky-700')}>
                        {a.tone === 'danger' ? <AlertTriangle className="size-3.5 mt-0.5 shrink-0" /> : <Bell className="size-3.5 mt-0.5 shrink-0" />}{a.text}
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 text-[12.5px]">
                    <div>
                      <div className="text-muted">Medication</div>
                      <div className="flex items-center gap-2 mt-1"><Progress value={r.adherence * 100} tone={r.adherence >= 0.85 ? 'success' : 'warning'} className="flex-1 h-1.5" /><span className="font-semibold tabular-nums">{Math.round(r.adherence * 100)}%</span></div>
                    </div>
                    <div>
                      <div className="text-muted">Pending bills</div>
                      <div className={cn('font-semibold mt-0.5 tabular-nums', r.due > 0 ? 'text-ink' : 'text-emerald-600')}>{r.due > 0 ? money(r.due) : 'All paid'}</div>
                    </div>
                  </div>

                  <div className="flex-1" />
                  <Button variant={isActive ? 'primary' : 'secondary'} size="sm" className="mt-5 w-full" icon={isActive ? <Check className="size-4" /> : undefined} onClick={() => { onView(r.member); window.scrollTo({ top: 520, behavior: 'smooth' }) }}>
                    {isActive ? 'Viewing below' : `View as ${r.member.relation === 'Self' ? 'me' : firstName(r.member.name)}`}
                  </Button>
                </Card>
              )
            })}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Member home
// ---------------------------------------------------------------------------
function MemberHome({ member, provMap, familyMode }: { member: Member; provMap: Record<string, Provider>; familyMode: boolean }) {
  const pid = pidOf(member)
  const appts = useAsync(() => memberAppointments(pid), [pid])
  const [vitalsRev, setVitalsRev] = useState(0)
  const next = useMemo(
    () => (appts.data ?? []).find((a) => a.status === 'waiting' || a.status === 'in-progress')
      ?? (appts.data ?? []).find((a) => a.status !== 'completed' && a.status !== 'cancelled' && new Date(a.start).getTime() > Date.now() - 3 * 3600_000),
    [appts.data],
  )
  const meta = memberMeta(member.id)

  return (
    <div className="space-y-5">
      {familyMode ? (
        <div className="flex items-end justify-between gap-4 pt-1 animate-fade-up">
          <div>
            <div className="text-[12px] font-medium text-muted mb-1">{member.relation === 'Self' ? 'Your health' : `Managing · ${member.relation}`}</div>
            <h2 className="text-[24px] font-semibold tracking-tight leading-tight">{member.relation === 'Self' ? 'Your care today' : `${firstName(member.name)}'s care today`}</h2>
          </div>
          <Avatar name={member.name} size={44} />
        </div>
      ) : (
        <Hero member={member} next={next} provider={next ? provMap[next.providerId] : undefined} loading={appts.loading} />
      )}
      {familyMode && <NextVisitCard next={next} provider={next ? provMap[next.providerId] : undefined} loading={appts.loading} member={member} />}

      <div className="grid lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 space-y-5 min-w-0">
          <CareTasks member={member} rpm={meta.rpm} onWeightLogged={() => setVitalsRev((r) => r + 1)} />
          <DoctorGoalsHomeCard pid={pid} />
          <VitalsAndDevicesCard member={member} rev={vitalsRev} />
          <DashboardHealthLogCard memberName={member.name} memberId={member.id} />
          <CoachCard member={member} />
        </div>
        <div className="space-y-5 min-w-0">
          <CareNowSidebarCard member={member} />
          <QuickActions />
          <RecentRecords member={member} />
          <ReadingCard member={member} />
          <OutstandingBill pid={pid} member={member} />
          <MembershipCard member={member} />
          <CareTeam provMap={provMap} appts={appts.data ?? []} />
        </div>
      </div>
    </div>
  )
}

function DoctorGoalsHomeCard({ pid }: { pid: string }) {
  const nav = useNavigate()
  const toast = useToast()
  useHospitalOps()
  const goals = getPatientGoals(pid)
  if (goals.length === 0) return null

  return (
    <Card>
      <CardHeader
        icon={<Target />}
        title="Personalized goals from your doctor"
        subtitle={`${goals.filter((g) => g.completedToday).length} of ${goals.length} daily targets checked off`}
        action={<Button size="sm" variant="ghost" onClick={() => nav('/portal/health')}>All goals <ArrowRight className="size-3.5" /></Button>}
      />
      <div className="px-5 pb-5 grid sm:grid-cols-2 gap-3">
        {goals.slice(0, 4).map((g) => (
          <div key={g.id} className={cn('rounded-xl border p-3.5 flex flex-col justify-between gap-2.5', g.completedToday ? 'border-emerald-200 bg-emerald-50/35' : 'border-line')}>
            <div>
              <div className="flex items-center justify-between gap-2 text-[11.5px]">
                <Badge tone={g.status === 'needs-attention' ? 'warning' : 'brand'}>{g.category}</Badge>
                <span className="text-muted truncate">{g.prescribedBy}</span>
              </div>
              <div className="font-medium text-[13.5px] mt-1.5 leading-snug">{g.title}</div>
              <div className="text-[12px] text-muted mt-0.5 truncate">Target: {g.targetLabel}</div>
            </div>
            <div className="flex items-center gap-2.5">
              <Progress value={g.progressPct} tone={g.completedToday ? 'success' : 'brand'} className="flex-1" />
              <button
                type="button"
                onClick={async () => {
                  await toggleGoalCheckInToday(pid, g.id)
                  toast.success(g.completedToday ? 'Unmarked today' : `Checked in: ${g.title}`)
                }}
                className={cn(
                  'h-7 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 border transition cursor-pointer shrink-0',
                  g.completedToday ? 'bg-emerald-600 text-white border-emerald-600' : 'border-line hover:border-brand hover:text-brand',
                )}
              >
                <Check className="size-3" /> {g.completedToday ? 'Done' : 'Check in'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

function ReadingCard({ member }: { member: Member }) {
  const nav = useNavigate()
  const feed = useAsync(() => contentApi.feed(member.id), [member.id])
  const items = (feed.data?.items ?? []).filter((i) => i.score > 0 && !(i.read && i.read.pct >= 95)).slice(0, 2)
  const self = member.relation === 'Self'
  if (!feed.loading && items.length === 0) return null

  return (
    <Card className="animate-fade-up">
      <CardHeader
        icon={<BookOpenText />}
        title="Reading for your condition"
        subtitle={self ? 'Written & reviewed by your doctors' : `Chosen for ${firstName(member.name)}'s conditions`}
        action={<Button size="sm" variant="ghost" onClick={() => nav('/portal/learn')}>Library <ArrowRight className="size-3.5" /></Button>}
      />
      <div className="px-4 pb-4 space-y-2.5">
        {feed.loading ? (
          <><Skeleton className="h-20 rounded-xl" /><Skeleton className="h-20 rounded-xl" /></>
        ) : items.map((i) => {
          const author = authorOf(i.article)
          return (
            <button
              key={i.article.id}
              onClick={() => nav(`/portal/learn?post=${i.article.id}`)}
              className="w-full text-left rounded-xl border border-line p-3 hover:bg-ink/[0.02] hover:border-brand-200 transition-colors cursor-pointer"
            >
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 size-8 shrink-0 rounded-lg bg-brand-50 text-brand grid place-items-center [&>svg]:size-4"><BookOpenText /></span>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-[13px] leading-snug line-clamp-2">{i.article.title}</div>
                  <div className="text-[11.5px] text-muted mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span>{categoryLabel(i.article.category)}</span>
                    <span aria-hidden>·</span>
                    <span className="tabular-nums">{i.article.readMins} min</span>
                    <span aria-hidden>·</span>
                    <span className="truncate">{author.name}</span>
                  </div>
                  {i.because.length > 0 && (
                    <span className="inline-flex items-center gap-1.5 h-5 px-2 mt-1.5 rounded text-[10.5px] font-medium bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200">
                      For {self ? 'your' : 'their'} {i.because[0].toLowerCase()}
                    </span>
                  )}
                </div>
                <ChevronRight className="size-4 text-stone-400 shrink-0 mt-1.5" />
              </div>
            </button>
          )
        })}
      </div>
    </Card>
  )
}

function useCountdown(iso?: string) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  if (!iso) return { diff: 0, label: '' }
  const diff = new Date(iso).getTime() - now
  if (diff <= 0) return { diff, label: 'Your doctor is ready to admit you' }
  const s = Math.floor(diff / 1000)
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return { diff, label: d > 0 ? `${d}d ${h}h ${pad(m)}m` : h > 0 ? `${h}h ${pad(m)}m ${pad(sec)}s` : `${pad(m)}:${pad(sec)}` }
}
const canJoin = (a?: Appointment) => !!a && a.mode === 'video' && new Date(a.start).toDateString() === new Date().toDateString() && a.status !== 'completed' && a.status !== 'cancelled'

function Hero({ member, next, provider, loading }: { member: Member; next?: Appointment; provider?: Provider; loading: boolean }) {
  const nav = useNavigate()
  const t = useT()
  const self = member.relation === 'Self'
  return (
    <PortalHero className="p-5 md:p-6 animate-fade-up">
      <div className="relative grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-6 items-center">
        <div className="min-w-0">
          <div className="text-[12px] font-medium text-white/60 flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            {fmtDate(new Date().toISOString(), { weekday: 'long', day: 'numeric', month: 'long' })}
          </div>
          <h1 className="font-display text-[28px] sm:text-[32px] md:text-[38px] leading-[1.08] font-semibold mt-2 text-balance break-words">
            {self ? `${t(greeting())}, ${firstName(member.name)}` : `${firstName(member.name)}'s care`}
          </h1>
          <p className="text-white/65 mt-2 text-[14px] max-w-md leading-relaxed">
            {self
              ? 'Daily medications, home readings, and upcoming consultations with your Meridian care team.'
              : `Delegated family access for ${firstName(member.name)}. Every action is logged under consent.`}
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-[12px]">
            <span className="inline-flex items-center gap-1.5 h-6.5 px-2.5 rounded-md bg-white/[0.08] ring-1 ring-white/12"><ShieldCheck className="size-3.5 text-emerald-300" />Health ID verified</span>
            {memberMeta(member.id).rpm && <span className="inline-flex items-center gap-1.5 h-6.5 px-2.5 rounded-md bg-white/[0.08] ring-1 ring-white/12"><HeartPulse className="size-3.5 text-white/75" />Remote monitoring enrolled</span>}
          </div>
        </div>
        <div className="rounded-xl bg-white/[0.06] ring-1 ring-white/12 p-4">
          <HeroAppt next={next} provider={provider} loading={loading} onJoin={() => next && nav(`/portal/consult/${next.id}`)} onBook={() => nav('/portal/find')} onAll={() => nav('/portal/appointments')} />
        </div>
      </div>
    </PortalHero>
  )
}

function HeroAppt({ next, provider, loading, onJoin, onBook, onAll }: { next?: Appointment; provider?: Provider; loading: boolean; onJoin: () => void; onBook: () => void; onAll: () => void }) {
  const cd = useCountdown(next?.start)
  if (loading) return <div className="space-y-3"><div className="h-4 w-1/3 rounded bg-white/10" /><div className="h-12 rounded bg-white/10" /><div className="h-10 rounded bg-white/10" /></div>
  if (!next)
    return (
      <div className="text-center py-4">
        <CalendarDays className="size-8 mx-auto text-brand-200" />
        <div className="font-semibold mt-3">No upcoming visits</div>
        <p className="text-white/60 text-sm mt-1">Book a video or in-clinic visit in under a minute.</p>
        <Button className="mt-4" onClick={onBook} icon={<Stethoscope className="size-4" />}>Find care</Button>
      </div>
    )
  const joinable = canJoin(next)
  return (
    <div>
      <div className="flex items-center justify-between text-[12px] font-semibold uppercase tracking-wider text-white/55">
        <span>Next appointment</span>
        <div className="flex items-center gap-3 normal-case tracking-normal font-medium">
          <button onClick={onBook} className="text-white/75 hover:text-white inline-flex items-center gap-1 cursor-pointer">+ Book visit</button>
          <span className="text-white/25">·</span>
          <button onClick={onAll} className="text-brand-200 hover:text-white inline-flex items-center gap-1 cursor-pointer">All visits <ChevronRight className="size-3.5" /></button>
        </div>
      </div>
      <div className="flex items-center gap-3 mt-4">
        <Avatar name={provider?.name ?? 'Dr'} size={48} online={provider?.online} />
        <div className="min-w-0">
          <div className="font-semibold truncate">{provider?.name ?? '—'}</div>
          <div className="text-[13px] text-white/60 truncate">{provider?.specialty} · {next.reason}</div>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-4 text-[13px] text-white/80">
        <span className="inline-flex items-center gap-1.5">{next.mode === 'video' ? <Video className="size-4" /> : <MapPin className="size-4" />}{next.mode === 'video' ? 'Video visit' : provider?.location}</span>
        <span className="inline-flex items-center gap-1.5"><Clock className="size-4" />{fmtDay(next.start)}, {fmtTime(next.start)}</span>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <div className="flex-1 rounded-xl bg-white/10 px-3 py-2">
          <div className="text-[11px] text-white/55">{cd.diff > 0 ? 'Starts in' : 'Status'}</div>
          <div className={cn('font-semibold tabular-nums', cd.diff > 0 ? 'text-[20px] font-display' : 'text-[13.5px] text-emerald-300')}>{cd.label}</div>
        </div>
        {joinable ? (
          <Button size="lg" onClick={onJoin} icon={<Video className="size-4" />} className="animate-pulse-ring">Join</Button>
        ) : (
          <Button size="lg" variant="secondary" onClick={onAll}>Details</Button>
        )}
      </div>
    </div>
  )
}

function NextVisitCard({ next, provider, loading, member }: { next?: Appointment; provider?: Provider; loading: boolean; member: Member }) {
  const nav = useNavigate()
  const cd = useCountdown(next?.start)
  if (loading) return <Card className="p-5"><SkeletonRows rows={1} /></Card>
  return (
    <Card className="p-5 animate-fade-up">
      {next ? (
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="size-12 rounded-2xl bg-brand-50 text-brand grid place-items-center shrink-0">{next.mode === 'video' ? <Video className="size-5" /> : <MapPin className="size-5" />}</div>
            <div className="min-w-0">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">{possessive(member)} next appointment</div>
              <div className="font-semibold mt-0.5">{provider?.name} · {fmtDay(next.start)}, {fmtTime(next.start)}</div>
              <div className="text-[13px] text-muted truncate">{next.reason} · {next.mode === 'video' ? 'Video visit' : provider?.location}</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-[11px] text-muted">{cd.diff > 0 ? 'Starts in' : 'Status'}</div>
              <div className={cn('font-semibold tabular-nums', cd.diff <= 0 && 'text-emerald-600 text-[13px]')}>{cd.label}</div>
            </div>
            {canJoin(next)
              ? <Button onClick={() => nav(`/portal/consult/${next.id}`)} icon={<Video className="size-4" />}>Join {member.relation !== 'Self' && 'as carer'}</Button>
              : <Button variant="secondary" onClick={() => nav('/portal/appointments')}>Manage</Button>}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-4">
          <div className="text-sm text-muted">No upcoming appointments for {firstName(member.name)}.</div>
          <Button size="sm" onClick={() => nav('/portal/find')} icon={<Stethoscope className="size-4" />}>Book a visit</Button>
        </div>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------------------
// See a doctor now · Care programmes entry points
function CareNowSidebarCard({ member }: { member: Member }) {
  const nav = useNavigate()
  const t = useT()
  const progs = useAsync(() => myProgrammes(member.id), [member.id])
  const gp = CARE_NOW_SPECIALTIES[0]
  const current = progs.data?.[0]
  return (
    <Card className="overflow-hidden animate-fade-up">
      <button onClick={() => nav('/portal/care-now')} className="w-full text-left p-4 bg-panel text-white hover:bg-panel-2 transition cursor-pointer flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="size-9 rounded-lg bg-brand grid place-items-center shrink-0"><Video className="size-4.5" /></span>
          <div className="min-w-0">
            <div className="font-semibold text-[14px] flex items-center gap-2">
              {t('See a doctor now')}
              <span className="text-[11.5px] font-normal text-emerald-300">~{gp.wait}m wait</span>
            </div>
            <div className="text-[12px] text-white/60 truncate">{gp.online.length} clinicians on call · 24×7 video</div>
          </div>
        </div>
        <span className="h-8 px-3 rounded-md bg-surface text-ink text-[12.5px] font-medium inline-flex items-center gap-1 shrink-0"><Zap className="size-3.5 text-brand" />Start</span>
      </button>
      <button onClick={() => nav('/portal/programs')} className="w-full text-left px-4 py-3 bg-surface hover:bg-stone-50 transition cursor-pointer flex items-center justify-between gap-3 border-t border-line">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-muted">Enrolled care programme</div>
          <div className="text-[13.5px] font-semibold truncate mt-0.5">
            {progs.loading ? 'Loading…' : current ? current.name : 'Remote home monitoring'}
          </div>
        </div>
        <ChevronRight className="size-4 text-muted shrink-0" />
      </button>
    </Card>
  )
}

// ---------------------------------------------------------------------------
const ACTIONS: { label: string; sub: string; icon: ReactNode; to: string; phase?: boolean }[] = [
  { label: 'Find doctors', sub: 'Profiles & book slots', icon: <Stethoscope />, to: '/portal/find' },
  { label: 'Text a doctor', sub: 'Reply in ~2 hrs', icon: <MessageCircle />, to: '/portal/messages' },
  { label: 'Symptom checker', sub: 'Clinical triage', icon: <Activity />, to: '/portal/symptoms' },
  { label: 'Upload report', sub: 'Structured lab import', icon: <Upload />, to: '/portal/records' },
  { label: 'Order medicines', sub: 'From e-prescription', icon: <Pill />, to: '/portal/orders', phase: true },
  { label: 'Book lab test', sub: 'Home collection', icon: <FlaskConical />, to: '/portal/orders', phase: true },
]
function QuickActions() {
  const nav = useNavigate()
  const t = useT()
  return (
    <Card className="p-2 animate-fade-up">
      <div className="grid grid-cols-2 gap-1">
        {ACTIONS.map((a) => (
          <button key={a.label} onClick={() => nav(a.to)} className="group text-left rounded-lg p-3 hover:bg-stone-50 transition cursor-pointer flex items-start gap-2.5">
            <span className="size-8 rounded-md bg-stone-100 text-ink/75 group-hover:bg-brand-50 group-hover:text-brand-700 grid place-items-center [&>svg]:size-4 shrink-0 transition">{a.icon}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-medium text-[13px] text-ink truncate">{t(a.label)}</span>
                {a.phase && <span className="text-[9.5px] font-semibold text-muted border border-line px-1 rounded">P2</span>}
              </div>
              <div className="text-[11.5px] text-muted truncate">{a.sub}</div>
            </div>
          </button>
        ))}
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
function CareTasks({ member, rpm, onWeightLogged }: { member: Member; rpm: boolean; onWeightLogged?: () => void }) {
  const meds = useAsync(() => todaysMeds(member.id), [member.id])
  const toast = useToast()
  const t = useT()
  const [weightOpen, setWeightOpen] = useState(false)
  const [weight, setWeight] = useState('')
  const [weightDone, setWeightDone] = useState<string | null>(null)
  const [logWeight, logging] = useAction((v: number) => logReading(member.id, 'weight', v), { success: 'Weight saved — updated across My Health, RPM & 3D Body Map' })

  const toggle = async (id: string, taken: boolean) => {
    meds.setData((m) => m?.map((x) => (x.id === id ? { ...x, taken } : x)))
    await markMed(member.id, id, taken)
    if (taken) toast.success('Dose marked as taken')
  }
  const list = meds.data ?? []
  const total = list.length + (rpm ? 1 : 0)
  const done = list.filter((m) => m.taken).length + (weightDone ? 1 : 0)
  const pct = total ? (done / total) * 100 : 0

  return (
    <Card className="animate-fade-up">
      <CardHeader
        icon={<Check />}
        title={t("Today's care plan")}
        subtitle={`${done} of ${total} completed${member.relation !== 'Self' ? ` · ${firstName(member.name)}` : ''}`}
        action={<Ring pct={pct} />}
      />
      <div className="px-5 pb-5 space-y-2">
        {rpm && (
          <div className={cn('flex items-center gap-3 p-3 rounded-lg border transition', weightDone ? 'bg-emerald-50/50 border-emerald-200' : 'bg-amber-50/40 border-amber-200/90')}>
            <span className={cn('size-9 rounded-md grid place-items-center shrink-0', weightDone ? 'bg-emerald-600 text-white' : 'bg-surface text-amber-700 border border-amber-200')}>{weightDone ? <Check className="size-4" /> : <Scale className="size-4" />}</span>
            <div className="flex-1 min-w-0">
              <div className="font-medium text-[13.5px]">Morning weight check</div>
              <div className="text-[12px] text-muted">{weightDone ? `Recorded ${weightDone} kg · shared with cardiac nurse` : 'Last smart-scale sync: 80.3 kg · target 76–80 kg'}</div>
            </div>
            {!weightDone && <Button size="sm" onClick={() => setWeightOpen(true)}>Record</Button>}
          </div>
        )}
        {meds.loading ? <SkeletonRows rows={3} /> : list.map((m) => (
          <button key={m.id} onClick={() => toggle(m.id, !m.taken)} className={cn('w-full flex items-center gap-3 p-2.5 rounded-lg border text-left transition cursor-pointer', m.taken ? 'border-line bg-stone-50/60' : 'border-line hover:border-stone-300 hover:bg-stone-50/40')}>
            <span className={cn('size-5 rounded border grid place-items-center shrink-0 transition', m.taken ? 'bg-brand border-brand text-white' : 'border-stone-300 bg-surface')}>{m.taken && <Check className="size-3.5" strokeWidth={3} />}</span>
            <Pill className="size-4 shrink-0 text-muted" />
            <div className="flex-1 min-w-0">
              <div className={cn('text-[13.5px] font-medium truncate', m.taken && 'text-muted line-through decoration-stone-300')}>{m.name}</div>
              <div className="text-[12px] text-muted">{m.dose}</div>
            </div>
            <span className="text-[12px] text-muted tabular-nums">{m.time}</span>
          </button>
        ))}
      </div>
      <Modal open={weightOpen} onClose={() => setWeightOpen(false)} title="Record morning weight" subtitle="Daily weight helps detect fluid retention early." size="sm"
        footer={<><Button variant="ghost" onClick={() => setWeightOpen(false)}>Cancel</Button><Button loading={logging} disabled={!weight || Number(weight) < 20 || Number(weight) > 250} onClick={async () => { await logWeight(Number(weight)); setWeightDone(weight); setWeightOpen(false); onWeightLogged?.() }}>Save reading</Button></>}>
        <Field label="Weight (kg)" hint="Previous reading: 80.3 kg · Target range 76.0–80.0 kg">
          <Input type="number" step="0.1" inputMode="decimal" placeholder="e.g. 79.8" value={weight} onChange={(e) => setWeight(e.target.value)} autoFocus />
        </Field>
        {Number(weight) > 80 && <p className="mt-3 text-[12.5px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 flex gap-2"><AlertTriangle className="size-4 shrink-0 mt-0.5" />Above target range — your cardiac nurse will be notified automatically.</p>}
      </Modal>
    </Card>
  )
}

function Ring({ pct }: { pct: number }) {
  const r = 18, c = 2 * Math.PI * r
  return (
    <div className="relative size-12">
      <svg viewBox="0 0 44 44" className="size-12 -rotate-90">
        <circle cx="22" cy="22" r={r} fill="none" stroke="var(--chart-grid)" strokeWidth="4" />
        <circle cx="22" cy="22" r={r} fill="none" stroke="var(--brand)" strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (c * pct) / 100} style={{ transition: 'stroke-dashoffset .6s cubic-bezier(.2,.7,.2,1)' }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[11px] font-semibold tabular-nums">{Math.round(pct)}%</span>
    </div>
  )
}

// ---------------------------------------------------------------------------
const HOME_DEV_ICON: Record<DeviceIconKind, ReactNode> = {
  watch: <Watch className="size-4" />,
  'bp-scale': <Gauge className="size-4" />,
  band: <Activity className="size-4" />,
  ring: <CircleDot className="size-4" />,
  cgm: <Droplet className="size-4" />,
}

function VitalsAndDevicesCard({ member, rev }: { member: Member; rev: number }) {
  const nav = useNavigate()
  const toast = useToast()
  const t = useT()
  const { data, loading } = useAsync(() => memberVitals(member.id), [member.id, rev])
  const store = useTwinStore(member.id)
  const connected = store.devices.filter((d) => d.connected)

  return (
    <Card className="animate-fade-up">
      <CardHeader
        icon={<Activity />}
        title={t('Vitals & connected devices')}
        subtitle={connected.length > 0 ? `${connected.length} active ${connected.length === 1 ? 'device' : 'devices'} streaming to care team & 3D body map` : 'No active devices — connect in Device Hub'}
        action={
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="ghost" onClick={() => nav('/portal/body-map')}>3D map</Button>
            <Button size="sm" variant="secondary" onClick={() => nav('/portal/devices')}>{t('Manage devices')}</Button>
          </div>
        }
      />

      {/* Compact Connected Device Strip */}
      <div className="px-5 pb-3.5 flex flex-wrap items-center gap-2">
        {store.devices.slice(0, 4).map((d) => (
          <div
            key={d.id}
            className={cn(
              'inline-flex items-center gap-2 h-9 pl-2.5 pr-2 rounded-lg border text-[12.5px] transition',
              d.connected ? 'border-stone-300 bg-stone-50/70 text-ink' : 'border-line bg-surface text-muted',
            )}
          >
            <span className={cn('size-1.5 rounded-full shrink-0', d.connected ? 'bg-emerald-500' : 'bg-stone-300')} />
            <span className="text-muted [&>svg]:size-3.5">{HOME_DEV_ICON[d.iconKind]}</span>
            <span className="font-medium truncate max-w-[140px]">{d.name}</span>
            <Toggle
              checked={d.connected}
              onChange={async () => {
                await twinApi.toggleDevice(d.id)
                toast.info(d.connected ? `${d.name} paused` : `${d.name} connected`)
              }}
            />
          </div>
        ))}
      </div>

      {/* 14-day Vital Sparkline Tiles */}
      <div className="px-5 pb-5 pt-1 grid grid-cols-2 md:grid-cols-4 gap-3">
        {loading || !data ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[112px] rounded-lg" />) : data.map((v) => <VitalCard key={v.key} v={v} />)}
      </div>
    </Card>
  )
}
function VitalCard({ v }: { v: VitalTile }) {
  const color = v.status === 'alert' ? '#e5484d' : v.status === 'watch' ? '#f5a524' : 'var(--brand)'
  const gid = `g-${v.key}`
  return (
    <div className={cn('rounded-xl border p-3.5 relative overflow-hidden', v.status === 'alert' ? 'border-rose-200 bg-rose-50/40' : 'border-line bg-surface')}>
      <div className="flex items-center justify-between">
        <span className="text-[12px] text-muted font-medium truncate">{v.label}</span>
        {v.status === 'alert' && <span className="size-2 rounded-full bg-rose-500 animate-pulse" />}
      </div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="text-[22px] font-semibold tabular-nums tracking-tight">{v.value.toLocaleString('en-IN')}</span>
        <span className="text-[12px] text-muted">{v.unit}</span>
      </div>
      <div className={cn('text-[11.5px] font-medium tabular-nums', v.status === 'alert' ? 'text-rose-600' : v.status === 'watch' ? 'text-amber-600' : 'text-emerald-600')}>
        {v.delta > 0 ? '▲' : v.delta < 0 ? '▼' : '•'} {Math.abs(v.delta).toLocaleString('en-IN')} {v.unit} this week
      </div>
      <div className="h-10 -mx-1 mt-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={v.data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.25} /><stop offset="100%" stopColor={color} stopOpacity={0} /></linearGradient>
            </defs>
            <YAxis hide domain={['dataMin', 'dataMax']} />
            <Area type="monotone" dataKey="value" stroke={color} strokeWidth={1.75} fill={`url(#${gid})`} dot={false} isAnimationActive />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
function CoachCard({ member }: { member: Member }) {
  const nav = useNavigate()
  const { data, loading, reload } = useAsync(() => memberCoachTip(member.id), [member.id])
  const L = useLang()
  const lang = toAiLang(L.ai)
  const shown = data ? coachInLang(data, lang) : data
  const [ack, setAck] = useState(false)
  const toast = useToast()
  return (
    <Card className="p-5 animate-fade-up">
      <div className="flex items-start gap-3.5">
        <span className="size-8 rounded-md bg-stone-100 text-ink/75 grid place-items-center shrink-0 mt-0.5"><Stethoscope className="size-4" /></span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-[14.5px]">{member.relation === 'Self' ? 'Care plan guidance' : `${firstName(member.name)}'s care guidance`}</h3>
            <AIBadge>Care summary</AIBadge>
            <AiLangSwitch className="ml-auto" value={lang} onChange={(l) => L.setAi(fromAiLang(l))} />
          </div>
          {loading ? (
            <div className="space-y-2 mt-3"><Skeleton className="h-3.5 w-full" /><Skeleton className="h-3.5 w-11/12" /><Skeleton className="h-3.5 w-2/3" /></div>
          ) : (
            <p key={lang} className="text-[14px] leading-relaxed text-ink/85 mt-2 animate-fade-up">{shown}</p>
          )}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <Button size="sm" variant={ack ? 'secondary' : 'primary'} icon={<Check className="size-3.5" />} onClick={() => { setAck(true); toast.success('Noted — we’ll check in again tomorrow') }}>{ack ? 'Noted' : 'Mark read'}</Button>
            <Button size="sm" variant="secondary" icon={<MessageCircle className="size-3.5" />} onClick={() => nav('/portal/messages')}>Message nurse</Button>
            <Button size="sm" variant="ghost" onClick={() => reload()}>Next note</Button>
            {shown && <ListenButton text={shown} lang={lang} />}
          </div>
          <p className="mt-3 text-[11.5px] text-muted leading-relaxed">
            Guidance drafted from your recent readings against your care plan. Not a diagnosis — in an emergency call 102.
          </p>
        </div>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
function RecentRecords({ member }: { member: Member }) {
  const nav = useNavigate()
  const { data, loading } = useAsync(() => recentRecords(member.id), [member.id])
  const icon = { note: <FileText />, lab: <FlaskConical />, rx: <Pill />, doc: <FileHeart /> }
  return (
    <Card className="animate-fade-up">
      <CardHeader icon={<FileHeart />} title="Recent records" subtitle="Summaries, labs & prescriptions" action={<Button size="sm" variant="ghost" onClick={() => nav('/portal/records')}>All <ArrowRight className="size-3.5" /></Button>} />
      {loading ? <SkeletonRows rows={3} /> : (
        <div className="divide-y divide-line">
          {(data ?? []).map((r) => (
            <button key={r.id} onClick={() => nav('/portal/records')} className="w-full flex items-center gap-2.5 px-4 py-2.5 text-left hover:bg-stone-50/70 transition cursor-pointer">
              <span className="size-8 rounded-md bg-stone-100 text-ink/75 grid place-items-center [&>svg]:size-4 shrink-0">{icon[r.kind]}</span>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-medium truncate">{r.title}</div>
                <div className="text-[11.5px] text-muted truncate">{r.sub}</div>
              </div>
              {r.flag === 'high' && <Badge tone="warning">Review</Badge>}
              <span className="text-[11.5px] text-muted whitespace-nowrap tabular-nums">{fmtDate(r.date, { day: 'numeric', month: 'short' })}</span>
              <ChevronRight className="size-4 text-stone-300 shrink-0" />
            </button>
          ))}
        </div>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------------------
function OutstandingBill({ pid, member }: { pid: string; member: Member }) {
  const nav = useNavigate()
  const { data, loading } = useAsync(() => api.invoices({ patientId: pid }), [pid])
  const due = (data ?? []).filter((i) => i.status === 'due' || i.status === 'overdue')
  const total = due.reduce((s, i) => s + i.items.reduce((x, it) => x + it.amount, 0) - i.discount + i.tax, 0)
  return (
    <Card className="p-5 animate-fade-up">
      <div className="flex items-center gap-2 text-[13px] font-medium text-muted"><CreditCard className="size-4" /> Billing</div>
      {loading ? <Skeleton className="h-16 mt-3" /> : total > 0 ? (
        <>
          <div className="mt-3 text-[12px] text-muted">Outstanding balance</div>
          <div className="font-display text-[32px] font-semibold tabular-nums leading-tight">{money(total)}</div>
          <div className="mt-2 space-y-1">
            {due.map((i) => (
              <div key={i.id} className="flex items-center justify-between text-[12.5px]">
                <span className="text-muted truncate">{i.items[0].label.split(' — ')[0]}{i.items.length > 1 && ` +${i.items.length - 1}`}</span>
                <Badge tone={i.status === 'overdue' ? 'danger' : 'warning'}>{i.status === 'overdue' ? 'Overdue' : 'Due'}</Badge>
              </div>
            ))}
          </div>
          <Button className="w-full mt-4" onClick={() => nav('/portal/billing')}>Pay now</Button>
          <p className="text-[11.5px] text-muted text-center mt-2">Card · eSewa · Khalti · UPI · Membership credit</p>
        </>
      ) : (
        <div className="mt-3 flex items-center gap-3">
          <span className="size-10 rounded-xl bg-emerald-50 text-emerald-600 grid place-items-center"><Check className="size-5" /></span>
          <div><div className="font-semibold">All settled</div><div className="text-[12.5px] text-muted">No pending bills for {member.relation === 'Self' ? 'you' : firstName(member.name)}</div></div>
        </div>
      )}
    </Card>
  )
}

function MembershipCard({ member }: { member: Member }) {
  const nav = useNavigate()
  const meta = memberMeta(member.id)
  const colors: Record<string, string> = { 'Heart Care Plus': '#172b36', 'Family Care': '#1b383d', 'Senior Care': '#232f42' }
  return (
    <div className="animate-fade-up">
      <button onClick={() => nav('/portal/membership')} className="w-full text-left relative overflow-hidden rounded-xl p-5 text-white border border-white/10 shadow-card flex flex-col gap-5 cursor-pointer hover:brightness-105 transition" style={{ background: colors[meta.plan] ?? colors['Family Care'] }}>
        <div className="relative flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider text-white/60">Care membership</span>
          <PhaseBadge />
        </div>
        <div>
          <div className="text-[20px] font-semibold tracking-tight">{meta.plan}</div>
          <div className="text-[12.5px] text-white/70 mt-0.5">{meta.benefitPct}% consultation benefit · auto-applied</div>
        </div>
        <div className="relative flex items-end justify-between border-t border-white/10 pt-3">
          <div>
            <div className="text-[10.5px] text-white/55">Member</div>
            <div className="text-[13.5px] font-medium">{member.name}</div>
          </div>
          <div className="text-right">
            <div className="text-[10.5px] text-white/55">ID</div>
            <div className="text-[12.5px] font-mono text-white/85">{meta.memberNo}</div>
          </div>
        </div>
      </button>
    </div>
  )
}

function CareTeam({ provMap, appts }: { provMap: Record<string, Provider>; appts: Appointment[] }) {
  const nav = useNavigate()
  const ids = Array.from(new Set(appts.map((a) => a.providerId))).slice(0, 3)
  if (!ids.length) return null
  return (
    <Card className="animate-fade-up">
      <CardHeader icon={<Stethoscope />} title="Care team" subtitle="Clinicians you've seen recently" action={<Button size="sm" variant="ghost" onClick={() => nav('/portal/find')}>All doctors <ArrowRight className="size-3.5" /></Button>} />
      <div className="px-3 pb-3">
        {ids.map((id) => {
          const p = provMap[id]
          if (!p) return null
          return (
            <button key={id} onClick={() => nav(`/portal/providers/${id}`)} className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-stone-50 text-left cursor-pointer">
              <Avatar name={p.name} size={38} online={p.online} />
              <div className="flex-1 min-w-0"><div className="text-[14px] font-medium truncate">{p.name}</div><div className="text-[12px] text-muted truncate">{p.specialty}</div></div>
              <ChevronRight className="size-4 text-stone-300" />
            </button>
          )
        })}
      </div>
    </Card>
  )
}
