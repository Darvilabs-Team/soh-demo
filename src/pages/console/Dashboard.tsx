import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  Activity, AlertTriangle, ArrowRight, ArrowUpRight, BookOpenText, Building2, CalendarCheck2, CheckCircle2, ClipboardCheck, Clock, Copy, CreditCard, ExternalLink, Globe, HeartPulse, Headset, Lock, MessageSquareText,
  PenLine, PhoneCall, Send, ShieldCheck, Sparkles, Stethoscope, Timer, UserCheck, Users, Video, Wallet, Thermometer, ClipboardList,
} from '../../components/icons'
import { AIBadge, Avatar, Badge, Button, Card, CardHeader, Confidence, Field, Input, Modal, PageHeader, Progress, Skeleton, Stat, StatusBadge, Table, Td, Textarea, Toggle } from '../../components/ui'
import { api } from '../../lib/api'
import { ROLE_USER, useAsync, useBrand, useSession, useToast } from '../../lib/hooks'
import { ago, cn, fmtTime, money } from '../../lib/utils'
import { approvalState, contentApi } from '../../lib/mock/content'
import { getProviderPublicSettings, updateProviderPublicSettings, usePublicDirectory } from '../../lib/mock/publicDirectory'
import { getDoctorOpsRule, resolveDoctorTimeRequest, updateDoctorOpsRule, useHospitalOps } from '../../lib/mock/hospitalOps'
import PlatformHome from './platform/PlatformHome'
import { DEFAULT_FILTERS, scope } from '../../lib/mock/insights'
import OperatorHome from './operator/OperatorHome'
import ManagementHome from './management/ManagementHome'
import { APPOINTMENTS, ORG, PATIENTS, PROVIDERS, REFERRALS, REVENUE_TREND, type Appointment } from '../../lib/data'
import * as V from '../../lib/mock/videoVisits'
import { RequestList, sortRequests } from '../../components/CallAccess'

const patient = (id: string) => PATIENTS.find((p) => p.id === id)!
const provider = (id: string) => PROVIDERS.find((p) => p.id === id)!
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }
const today = () => new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

const tooltipStyle = { contentStyle: { borderRadius: 12, border: '1px solid var(--color-line)', background: 'var(--color-surface)', color: 'var(--color-ink)', boxShadow: '0 8px 24px -8px rgb(0 0 0 / .35)', fontSize: 12.5 } }

export default function Dashboard() {
  const { role } = useSession()
  if (role === 'superadmin') return <PlatformHome />
  if (role === 'operator') return <OperatorHome />
  if (role === 'management') return <ManagementHome />
  if (role === 'admin') return <AdminHome />
  if (role === 'team') return <TeamHome />
  if (role === 'concierge') return <ConciergeHome />
  return <ProviderHome />
}

// ======================================================================
// Provider
// ======================================================================
function ProviderHome() {
  const nav = useNavigate()
  const { data, loading } = useAsync(() => api.dashboard())
  const waiting = data?.todays.find((a) => a.status === 'waiting')
  // The patient reaches the doctor only after the nurse's intake video.
  const { visits } = V.useVideoVisits()
  const vv = waiting ? visits.find((v) => v.appointmentId === waiting.id && v.stage !== 'done') : undefined
  const withNurse = vv?.stage === 'waiting-nurse' || vv?.stage === 'with-nurse'
  const nurseVitals = vv?.intake?.sentAt ? vv.intake.vitals : undefined
  return (
    <>
      <PageHeader eyebrow={today()} title={`${greeting()}, Dr. Sharma`} subtitle="You have a full clinic today. Here's what needs you first."
        actions={<>
          <Button variant="secondary" icon={<Globe className="size-4" />} onClick={() => nav('/doctors/p1')}>Public profile</Button>
          <Button variant="secondary" icon={<CalendarCheck2 className="size-4" />} onClick={() => nav('/app/schedule')}>Schedule</Button>
          <Button icon={<Video className="size-4" />} onClick={() => nav('/app/video')}>Start instant consult</Button>
        </>} />

      <ContentReviewBanner />

      {/* Next up hero */}
      {loading ? <Skeleton className="h-40 rounded-3xl mb-6" /> : waiting && (
        <div className="relative overflow-hidden rounded-3xl bg-panel text-white p-6 md:p-7 mb-6 grain animate-fade-up">
          <div className="relative flex flex-col lg:flex-row lg:items-center gap-6">
            <div className="flex items-center gap-4 flex-1 min-w-0">
              <div className="relative"><Avatar name={patient(waiting.patientId).name} size={64} className="animate-pulse-ring" /></div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-brand-200">
                  <span className={cn('size-2 rounded-full animate-pulse', withNurse ? 'bg-amber-400' : 'bg-emerald-400')} />
                  {!vv ? `Video visit · ${fmtTime(waiting.start)}` : vv.stage === 'waiting-nurse' ? `Waiting for ${V.ASSIGNED_NURSE.name} · intake video` : withNurse ? `With ${V.ASSIGNED_NURSE.name} · intake video` : vv.stage === 'with-doctor' ? 'In your call' : `Ready for you · intake sent by ${V.ASSIGNED_NURSE.first}`}
                </div>
                <div className="text-2xl font-semibold mt-1">{patient(waiting.patientId).name}</div>
                <div className="text-white/60 text-sm mt-0.5">{patient(waiting.patientId).age}{patient(waiting.patientId).sex} · {waiting.reason}</div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 lg:w-[420px]">
              {(nurseVitals
                ? [['BP', nurseVitals.bp, 'Nurse · on video'], ['Heart rate', nurseVitals.hr ? `${nurseVitals.hr} bpm` : '—', 'Nurse · on video'], ['SpO₂', nurseVitals.spo2 ? `${nurseVitals.spo2}%` : '—', 'Nurse · on video']]
                : [['Weight', '80.3 kg', '+2.1 · home scale'], ['Resting HR', '84 bpm', '+10 · RPM'], ['SpO₂', '94%', '−3 · RPM']]).map(([l, v, d]) => (
                <div key={l} className="rounded-2xl bg-white/[0.07] ring-1 ring-white/10 p-3 min-w-0">
                  <div className="text-[11.5px] text-white/50">{l}</div>
                  <div className="font-semibold tabular-nums mt-0.5 truncate">{v}</div>
                  <div className={cn('text-[11.5px] font-medium truncate', nurseVitals ? 'text-sky-200' : 'text-rose-300')}>{d}</div>
                </div>
              ))}
            </div>
            <div className="flex lg:flex-col gap-2">
              {withNurse
                ? <Button size="lg" variant="secondary" className="flex-1 lg:flex-none" onClick={() => nav('/app/video')} icon={<Clock className="size-4" />}>With nurse · view</Button>
                : !vv
                  ? <Button size="lg" variant="secondary" className="flex-1 lg:flex-none" onClick={() => nav('/app/video')} icon={<Video className="size-4" />}>Waiting room</Button>
                  : <Button size="lg" className="flex-1 lg:flex-none" onClick={() => nav(`/app/video/${waiting.id}`)} icon={<Video className="size-4" />}>{vv.stage === 'with-doctor' ? 'Rejoin call' : 'Admit & start'}</Button>}
              <Button size="lg" variant="ghost" className="flex-1 lg:flex-none text-white/80 hover:text-white hover:bg-white/10" onClick={() => nav(`/app/patients/${waiting.patientId}`)}>Open chart</Button>
            </div>
          </div>
          <div className="relative mt-5 flex items-start gap-2.5 rounded-2xl bg-white/[0.05] ring-1 ring-white/10 p-3.5 text-[13.5px]">
            <Sparkles className="size-4 text-violet-300 mt-0.5 shrink-0" />
            <span className="text-white/80">{withNurse && <><b className="text-white">{vv?.stage === 'waiting-nurse' ? `${V.ASSIGNED_NURSE.first} starts the intake video next` : `${V.ASSIGNED_NURSE.first} is taking details and vitals on video`}</b> — {patient(waiting.patientId).name.split(' ')[0]} joins your queue when {V.ASSIGNED_NURSE.first} sends them. </>}<b className="text-white">Pre-visit brief:</b> weight up 2.1 kg in 5 days with rising resting HR — pattern consistent with fluid retention (91% confidence). Patient reports salty food at a family event. Last NT-proBNP 640 pg/mL.</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {loading ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[124px] rounded-2xl" />) : <>
          <Stat label="Patients today" value={data!.kpis.patientsToday} icon={<Users />} hint="2 video · 4 in-person" />
          <Stat label="Waiting / checked in" value={data!.kpis.waiting} icon={<Clock />} tone="warning" hint="Avg wait 4 min" />
          <Stat label="Open text consults" value={data!.kpis.openConsults} icon={<MessageSquareText />} tone="ai" hint="2 AI drafts ready" />
          <Stat label="Critical RPM alerts" value={data!.kpis.criticalAlerts} icon={<HeartPulse />} tone="danger" hint="Needs review" />
        </>}
      </div>

      <div className="grid xl:grid-cols-[1.6fr_1fr] gap-6">
        <Card className="animate-fade-up">
          <CardHeader title="Today's clinic" subtitle={`${data?.todays.length ?? '—'} appointments · Meridian Heart Institute`} icon={<CalendarCheck2 />}
            action={<Button size="sm" variant="ghost" onClick={() => nav('/app/schedule')}>Full schedule <ArrowRight className="size-3.5" /></Button>} />
          <div className="px-2 pb-3">
            {loading ? <div className="p-4 space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div> :
              data!.todays.map((a) => <ApptRow key={a.id} a={a} />)}
          </div>
        </Card>

        <div className="space-y-6">
          <ClinicianPublicProfileCard providerId="p1" />

          <Card className="animate-fade-up">
            <CardHeader title="Monitoring alerts" subtitle="AI-prioritised from 214 enrolled patients" icon={<Activity />}
              action={<Button size="sm" variant="ghost" onClick={() => nav('/app/monitoring')}>Open <ArrowRight className="size-3.5" /></Button>} />
            <div className="px-5 pb-5 space-y-2.5">
              {loading ? <Skeleton className="h-40" /> : data!.alerts.map((al) => (
                <button key={al.id} onClick={() => nav(`/app/monitoring/${al.patientId}`)} className="w-full text-left flex gap-3 p-3 rounded-xl border border-line hover:border-stone-300 hover:bg-stone-50 transition cursor-pointer">
                  <span className={cn('mt-1 size-2.5 rounded-full shrink-0', al.severity === 'critical' ? 'bg-rose-500' : al.severity === 'warning' ? 'bg-amber-500' : 'bg-sky-500')} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-sm"><span className="font-semibold truncate">{patient(al.patientId).name}</span><span className="text-muted text-[12px]">· {al.metric}</span></div>
                    <div className="text-[13px] text-muted mt-0.5">{al.detail}</div>
                    {al.ai && <div className="mt-2 flex items-center gap-3"><AIBadge>Predictive</AIBadge>{al.confidence && <Confidence value={al.confidence} />}</div>}
                  </div>
                  <span className="text-[11.5px] text-stone-400 whitespace-nowrap">{ago(al.at)}</span>
                </button>
              ))}
            </div>
          </Card>

          <Card className="animate-fade-up">
            <CardHeader title="Text consultations" icon={<MessageSquareText />} action={<Button size="sm" variant="ghost" onClick={() => nav('/app/messages')}>Inbox <ArrowRight className="size-3.5" /></Button>} />
            <div className="px-5 pb-5 space-y-1">
              {data?.consults.map((c) => (
                <button key={c.id} onClick={() => nav('/app/messages')} className="w-full flex items-center gap-3 py-2.5 text-left cursor-pointer group">
                  <Avatar name={patient(c.patientId).name} size={34} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate group-hover:text-brand">{c.subject}</div>
                    <div className="text-[12px] text-muted truncate">{patient(c.patientId).name} · {ago(c.updated)}</div>
                  </div>
                  {c.aiDraft && <AIBadge>Draft</AIBadge>}
                  {c.priority === 'urgent' && <Badge tone="danger">Urgent</Badge>}
                </button>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mt-6">
        <Card className="p-5 ai-border animate-fade-up">
          <div className="flex items-center justify-between"><AIBadge>AI Scribe impact</AIBadge><span className="text-[12px] text-muted">This month</span></div>
          <div className="mt-4 flex items-baseline gap-2"><span className="font-display text-5xl font-semibold">142</span><span className="text-muted">notes drafted</span></div>
          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            {[['87%', 'accepted'], ['1.4', 'edits / note'], ['6.2 min', 'saved / visit']].map(([v, l]) => (
              <div key={l} className="rounded-xl bg-ai-50 p-2.5"><div className="font-semibold text-ai tabular-nums">{v}</div><div className="text-[11px] text-muted">{l}</div></div>
            ))}
          </div>
        </Card>
        <Card className="lg:col-span-2 animate-fade-up">
          <CardHeader title="Your open referrals" icon={<Send />} action={<Button size="sm" variant="ghost" onClick={() => nav('/app/referrals')}>All referrals <ArrowRight className="size-3.5" /></Button>} />
          <div className="px-5 pb-5 grid sm:grid-cols-2 gap-3">
            {data?.referrals.map((r) => (
              <div key={r.id} className="p-3.5 rounded-xl border border-line">
                <div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold truncate">{patient(r.patientId).name}</span><StatusBadge status={r.stage} /></div>
                <div className="text-[12.5px] text-muted mt-1 truncate">{r.specialty} · {r.facility}</div>
                <Progress className="mt-3" value={(r.steps.filter((s) => s.done).length / r.steps.length) * 100} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  )
}

function ClinicianPublicProfileCard({ providerId }: { providerId: string }) {
  const nav = useNavigate()
  const toast = useToast()
  const { brand } = useBrand()
  usePublicDirectory()
  const base = provider(providerId)
  const cfg = getProviderPublicSettings(providerId)
  const [editOpen, setEditOpen] = useState(false)
  const [bioDraft, setBioDraft] = useState(cfg.bioOverride ?? base.bio)
  const [feeDraft, setFeeDraft] = useState(String(cfg.feeOverride ?? base.fee))
  const [saving, setSaving] = useState(false)

  const toggle = async (patch: Parameters<typeof updateProviderPublicSettings>[1], msg: string) => {
    await updateProviderPublicSettings(providerId, patch, true)
    toast.success(msg)
  }

  return (
    <>
      <Card className="animate-fade-up">
        <CardHeader
          icon={<Globe />}
          title="Public profile & guest search"
          subtitle={cfg.isPublic ? `Visible on Second Option Health & ${brand.domain}` : 'Hidden from guest directory · internal referrals only'}
          action={
            cfg.isPublic ? (
              <Badge tone="success" dot>Public</Badge>
            ) : (
              <Badge tone="neutral"><Lock className="size-3" /> Internal</Badge>
            )
          }
        />
        <div className="px-5 pb-5 space-y-3.5">
          <div className="rounded-xl bg-stone-50 border border-line px-3.5 py-3 space-y-3">
            <Toggle
              checked={cfg.isPublic}
              onChange={(v) =>
                toggle(
                  { isPublic: v, marketplaceListed: v ? true : false },
                  v ? 'Your profile is now live in the public guest directory' : 'Profile hidden from public guest search',
                )
              }
              label="Set profile as public"
              description="Allow prospective patients & guests to view your credentials and reviews without signing in"
            />
            {cfg.isPublic && (
              <div className="pt-2.5 border-t border-line/80 space-y-2.5">
                <Toggle
                  checked={cfg.marketplaceListed}
                  onChange={(v) =>
                    toggle(
                      { marketplaceListed: v },
                      v ? 'Syndicated to Second Option Health network search' : 'Listed on hospital website only',
                    )
                  }
                  label="Second Option Health SaaS network"
                  description="Appear in cross-hospital specialty search"
                />
                <Toggle
                  checked={cfg.guestBookingEnabled}
                  onChange={(v) =>
                    toggle(
                      { guestBookingEnabled: v },
                      v ? 'Guests can book open slots via SMS OTP' : 'Direct guest booking disabled',
                    )
                  }
                  label="Allow guest self-booking"
                  description="Guests reserve open slots via mobile OTP"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 rounded-lg bg-stone-50 border border-line px-3 h-9 text-[12px]">
            <Globe className="size-3.5 text-muted shrink-0" />
            <span className="font-mono text-muted truncate flex-1">secondoption.health/doctors/{providerId}</span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(`${window.location.origin}/doctors/${providerId}`).catch(() => {})
                toast.success('Public profile link copied')
              }}
              className="text-brand font-medium inline-flex items-center gap-1 hover:underline cursor-pointer shrink-0"
            >
              <Copy className="size-3" /> Copy
            </button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="flex-1"
              icon={<PenLine className="size-3.5" />}
              onClick={() => {
                setBioDraft(cfg.bioOverride ?? base.bio)
                setFeeDraft(String(cfg.feeOverride ?? base.fee))
                setEditOpen(true)
              }}
            >
              Edit bio & fee
            </Button>
            <Button
              size="sm"
              className="flex-1"
              icon={<ExternalLink className="size-3.5" />}
              onClick={() => nav(`/doctors/${providerId}`)}
            >
              View as guest
            </Button>
          </div>
        </div>
      </Card>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        size="md"
        title="Edit public clinician profile"
        subtitle="Changes publish immediately to your guest profile and the patient portal."
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button
              loading={saving}
              onClick={async () => {
                setSaving(true)
                await updateProviderPublicSettings(providerId, {
                  bioOverride: bioDraft.trim() || base.bio,
                  feeOverride: Math.max(0, Number(feeDraft) || base.fee),
                })
                setSaving(false)
                setEditOpen(false)
                toast.success('Public profile updated')
              }}
            >
              Save changes
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Standard consultation fee (Rs.)">
            <Input type="number" value={feeDraft} onChange={(e) => setFeeDraft(e.target.value)} />
          </Field>
          <Field label="Public biography" hint="Displayed on /doctors and your hospital profile">
            <Textarea value={bioDraft} onChange={(e) => setBioDraft(e.target.value)} className="min-h-[110px]" />
          </Field>
        </div>
      </Modal>
    </>
  )
}

/** Articles sent to this clinician for sign-off. Nothing publishes under their name until they act. */
function ContentReviewBanner() {
  const nav = useNavigate()
  const queue = useAsync(() => contentApi.reviewQueue('p1'), [])
  const mine = queue.data?.mine ?? []
  if (queue.loading || mine.length === 0) return null
  const oldest = [...mine].sort((a, b) => a.review!.requestedAt.localeCompare(b.review!.requestedAt))[0]

  return (
    <Card className="p-5 mb-6 border-amber-200 bg-amber-50 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <span className="size-10 shrink-0 rounded-xl bg-amber-100 text-amber-700 grid place-items-center [&>svg]:size-5"><ClipboardCheck /></span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-[14.5px] text-amber-900">
            {mine.length} article{mine.length > 1 ? 's' : ''} waiting for your clinical sign-off
          </h3>
          <p className="text-[12.5px] text-amber-800/80 mt-1 leading-relaxed">
            “{oldest.title}” — sent by {oldest.review!.requestedBy} {ago(oldest.review!.requestedAt)}.
            It publishes under your name, so it needs your approval first.
          </p>
        </div>
        <Button className="shrink-0" onClick={() => nav('/app/content-review')}>Review now</Button>
      </div>
    </Card>
  )
}

/** Where every article in the health library currently sits. */
function ContentPipelineCard() {
  const nav = useNavigate()
  const posts = useAsync(() => contentApi.articles(), [])
  const all = posts.data ?? []
  const awaiting = all.filter((a) => a.review && !a.review.decision)
  const stale = all.filter((a) => a.review?.decision === 'approved' && !approvalState(a).ok && a.status !== 'published')
  const steps = [
    { id: 'draft', label: 'Draft', n: all.filter((a) => a.status === 'draft').length },
    { id: 'in-review', label: 'In clinical review', n: all.filter((a) => a.status === 'in-review').length },
    { id: 'approved', label: 'Approved, not yet live', n: all.filter((a) => a.status === 'approved').length },
    { id: 'scheduled', label: 'Scheduled', n: all.filter((a) => a.status === 'scheduled').length },
    { id: 'published', label: 'Live', n: all.filter((a) => a.status === 'published').length },
  ]

  return (
    <Card className="mb-6 animate-fade-up">
      <CardHeader
        icon={<BookOpenText />}
        title="Health library"
        subtitle="Patient education pipeline — every article needs a clinician's sign-off before it reaches patients"
        action={
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => nav('/app/content-review')}>Review queue</Button>
            <Button size="sm" onClick={() => nav('/app/branding')}>Manage content</Button>
          </div>
        }
      />
      <div className="px-5 pb-5">
        {posts.loading ? <Skeleton className="h-20 rounded-xl" /> : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {steps.map((st) => (
                <div key={st.id} className="rounded-xl bg-stone-50 border border-line p-3.5">
                  <div className="font-display text-[22px] font-semibold tabular-nums leading-none">{st.n}</div>
                  <div className="text-[12px] text-muted mt-1.5 leading-snug">{st.label}</div>
                </div>
              ))}
            </div>
            {(awaiting.length > 0 || stale.length > 0) && (
              <div className="mt-3.5 space-y-2">
                {awaiting.length > 0 && (
                  <div className="flex items-center gap-2 text-[12.5px] text-amber-800">
                    <ClipboardCheck className="size-4 shrink-0" />
                    {awaiting.length} waiting on a clinician — oldest {ago([...awaiting].sort((a, b) => a.review!.requestedAt.localeCompare(b.review!.requestedAt))[0].review!.requestedAt)}
                  </div>
                )}
                {stale.length > 0 && (
                  <div className="flex items-center gap-2 text-[12.5px] text-rose-700">
                    <AlertTriangle className="size-4 shrink-0" />
                    {stale.length} edited since approval — needs re-review before it can publish
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  )
}

function ApptRow({ a, actions }: { a: Appointment; actions?: React.ReactNode }) {
  const nav = useNavigate()
  const p = patient(a.patientId)
  const { visits } = V.useVideoVisits()
  const vv = a.mode === 'video' ? visits.find((v) => v.appointmentId === a.id && v.stage !== 'done') : undefined
  const withNurse = vv?.stage === 'waiting-nurse' || vv?.stage === 'with-nurse'
  const ModeIcon = a.mode === 'video' ? Video : a.mode === 'text' ? MessageSquareText : Stethoscope
  return (
    <div className={cn('flex items-center gap-4 px-3 py-3 rounded-xl hover:bg-stone-50 transition', a.status === 'cancelled' && 'opacity-50')}>
      <div className="w-[72px] text-right shrink-0"><div className="text-sm font-semibold tabular-nums whitespace-nowrap">{fmtTime(a.start)}</div><div className="text-[11.5px] text-muted">{a.duration} min</div></div>
      <div className={cn('w-1 self-stretch rounded-full', a.mode === 'video' ? 'bg-brand' : a.mode === 'text' ? 'bg-ai' : 'bg-amber-400')} />
      <Avatar name={p.name} size={36} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2"><button onClick={() => nav(`/app/patients/${p.id}`)} className="text-sm font-semibold truncate hover:text-brand cursor-pointer">{p.name}</button><span className="text-[12px] text-muted hidden 2xl:inline">{p.age}{p.sex} · {p.mrn}</span></div>
        <div className="text-[12.5px] text-muted truncate flex items-center gap-1.5"><ModeIcon className="size-3.5" />{a.reason}</div>
      </div>
      {vv ? <Badge tone={withNurse ? 'warning' : vv.stage === 'ready' ? 'success' : 'info'} dot>{V.STAGE_LABEL[vv.stage]}</Badge> : <StatusBadge status={a.status} />}
      {actions ?? (a.mode === 'video' && ['waiting', 'scheduled'].includes(a.status) ? (
        withNurse
          ? <Button size="sm" variant="secondary" onClick={() => nav('/app/video')}>View</Button>
          : <Button size="sm" variant={vv?.stage === 'ready' ? 'primary' : 'secondary'} onClick={() => nav(vv ? `/app/video/${a.id}` : a.status === 'waiting' ? '/app/video' : `/app/video/${a.id}`)}>{vv?.stage === 'ready' ? 'Admit' : vv?.stage === 'with-doctor' ? 'Rejoin' : a.status === 'waiting' ? 'View' : 'Join'}</Button>
      ) : <span className="w-[58px] hidden sm:block" />)}
    </div>
  )
}

// ======================================================================
// Practice admin
// ======================================================================
const LOCATION_PERF = [
  { name: 'Meridian Central Campus', consults: 9820, revenue: scope({ ...DEFAULT_FILTERS, loc: 'loc1' }).net, util: 0.86, nps: 71, wait: '6 min' },
  { name: 'Meridian Heart Institute', consults: 3410, revenue: scope({ ...DEFAULT_FILTERS, loc: 'loc3' }).net, util: 0.91, nps: 78, wait: '4 min' },
  { name: 'Meridian Lakeside Clinic', consults: 2260, revenue: scope({ ...DEFAULT_FILTERS, loc: 'loc2' }).net, util: 0.74, nps: 69, wait: '9 min' },
]
const DEPT_UTIL = [
  { dept: 'Cardiology', v: 92 }, { dept: 'Internal Med', v: 88 }, { dept: 'Endocrine', v: 81 }, { dept: 'OBGYN', v: 79 }, { dept: 'Pediatrics', v: 76 }, { dept: 'Ortho', v: 71 }, { dept: 'Derm', v: 64 },
]
function AdminHome() {
  const nav = useNavigate()
  usePublicDirectory()
  const publicCount = PROVIDERS.filter((p) => getProviderPublicSettings(p.id).isPublic).length
  const revenue = useMemo(() => REVENUE_TREND.map((r) => ({ ...r, total: r.video + r.inPerson + r.text + r.rpm })), [])
  return (
    <>
      <PageHeader eyebrow={`${today()} · All locations`} title="Organisation overview" subtitle={`${ORG.name} — 3 campuses, 128 providers, 46,210 active patients.`}
        actions={<>
          <Button variant="secondary" icon={<Globe className="size-4" />} onClick={() => nav('/doctors')}>Guest directory ({publicCount}/{PROVIDERS.length})</Button>
          <Button variant="secondary" icon={<Building2 className="size-4" />} onClick={() => nav('/app/organization')}>Settings</Button>
          <Button icon={<ArrowUpRight className="size-4" />} onClick={() => nav('/app/reports')}>Open reports</Button>
        </>} />
      <div className="grid grid-cols-2 xl:grid-cols-5 gap-4 mb-6">
        <Stat label="Revenue MTD" value="Rs. 48.3 L" icon={<Wallet />} delta={{ value: '12.4%', up: true }} hint="vs last month" />
        <Stat label="Consultations MTD" value="15,490" icon={<Stethoscope />} delta={{ value: '8.1%', up: true }} hint="31% virtual" />
        <Stat label="Active patients" value="46,210" icon={<Users />} delta={{ value: '1,284', up: true }} hint="new this month" />
        <Stat label="Patient NPS" value="72" icon={<CheckCircle2 />} tone="success" delta={{ value: '3 pts', up: true }} />
        <Stat label="AI note acceptance" value="87%" icon={<Sparkles />} tone="ai" hint="Human-in-loop 100%" />
      </div>

      <ContentPipelineCard />
      <div className="grid xl:grid-cols-[1.7fr_1fr] gap-6">
        <Card className="animate-fade-up">
          <CardHeader title="Revenue by service line" subtitle="Last 12 months · in thousands (Rs.)" icon={<CreditCard />} />
          <div className="h-[300px] px-3 pb-4">
            <ResponsiveContainer>
              <AreaChart data={revenue} margin={{ left: 0, right: 12, top: 8 }}>
                <defs>
                  {[['g1', 'var(--brand)'], ['g2', '#6d5dfc'], ['g3', '#f5a524'], ['g4', '#94a3b8']].map(([id, c]) => (
                    <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={0.35} /><stop offset="100%" stopColor={c} stopOpacity={0.02} /></linearGradient>
                  ))}
                </defs>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} width={44} />
                <Tooltip {...tooltipStyle} />
                <Area type="monotone" dataKey="inPerson" name="In-person" stackId="1" stroke="#94a3b8" fill="url(#g4)" strokeWidth={2} />
                <Area type="monotone" dataKey="video" name="Video" stackId="1" stroke="var(--brand)" fill="url(#g1)" strokeWidth={2} />
                <Area type="monotone" dataKey="rpm" name="RPM" stackId="1" stroke="#6d5dfc" fill="url(#g2)" strokeWidth={2} />
                <Area type="monotone" dataKey="text" name="Text" stackId="1" stroke="#f5a524" fill="url(#g3)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="animate-fade-up">
          <CardHeader title="Department utilisation" subtitle="Booked vs available slots, this week" icon={<Activity />} />
          <div className="h-[300px] px-3 pb-4">
            <ResponsiveContainer>
              <BarChart data={DEPT_UTIL} layout="vertical" margin={{ left: 8, right: 16 }}>
                <XAxis type="number" hide domain={[0, 100]} />
                <YAxis type="category" dataKey="dept" tick={{ fontSize: 12, fill: 'var(--color-muted)' }} axisLine={false} tickLine={false} width={86} />
                <Tooltip {...tooltipStyle} formatter={(v) => `${v}%`} cursor={{ fill: 'var(--chart-cursor)' }} />
                <Bar dataKey="v" name="Utilisation" fill="var(--brand)" radius={[0, 6, 6, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
      <Card className="mt-6 animate-fade-up">
        <CardHeader title="Location performance" subtitle="Month to date" icon={<Building2 />} />
        <Table head={['Location', 'Consultations', 'Revenue', 'Utilisation', 'NPS', 'Avg wait']}>
          {LOCATION_PERF.map((l) => (
            <tr key={l.name} className="hover:bg-stone-50/60">
              <Td><div className="font-medium">{l.name}</div></Td>
              <Td className="tabular-nums">{l.consults.toLocaleString('en-IN')}</Td>
              <Td className="tabular-nums font-medium">{money(l.revenue)}</Td>
              <Td><div className="flex items-center gap-2 w-40"><Progress value={l.util * 100} className="flex-1" /><span className="text-[12px] tabular-nums text-muted">{Math.round(l.util * 100)}%</span></div></Td>
              <Td><Badge tone={l.nps >= 75 ? 'success' : 'brand'}>{l.nps}</Badge></Td>
              <Td className="text-muted">{l.wait}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <div className="grid lg:grid-cols-3 gap-6 mt-6">
        <Card className="p-5 animate-fade-up">
          <div className="flex items-center gap-2 font-semibold text-[15px]"><ShieldCheck className="size-4 text-emerald-600" /> Compliance posture</div>
          <div className="mt-4 space-y-3">
            {[['HIPAA safeguards', 100], ['GDPR data subject requests', 100], ['2FA adoption (staff)', 94], ['Staff training current', 88]].map(([l, v]) => (
              <div key={l as string}><div className="flex justify-between text-[13px] mb-1"><span>{l}</span><span className="tabular-nums text-muted">{v}%</span></div><Progress value={v as number} tone={(v as number) === 100 ? 'success' : 'brand'} /></div>
            ))}
          </div>
          <Button variant="secondary" size="sm" className="mt-5" onClick={() => nav('/app/audit')}>View audit trail</Button>
        </Card>
        <Card className="p-5 animate-fade-up">
          <div className="font-semibold text-[15px]">Plan & usage</div>
          <div className="text-[13px] text-muted">Enterprise · renews 1 April</div>
          <div className="mt-4 space-y-3">
            {[['Concurrent video rooms', 58, 80], ['AI Scribe minutes', 41200, 60000], ['Provider seats', 128, 150], ['SMS & WhatsApp credits', 182000, 250000]].map(([l, u, m]) => (
              <div key={l as string}><div className="flex justify-between text-[13px] mb-1"><span>{l}</span><span className="tabular-nums text-muted">{(u as number).toLocaleString('en-IN')} / {(m as number).toLocaleString('en-IN')}</span></div><Progress value={((u as number) / (m as number)) * 100} tone={l === 'AI Scribe minutes' ? 'ai' : 'brand'} /></div>
            ))}
          </div>
        </Card>
        <Card className="p-5 animate-fade-up">
          <div className="font-semibold text-[15px]">Needs your attention</div>
          <div className="mt-3 divide-y divide-line">
            {[
              { t: '1 staff member without 2FA', a: 'Team', to: '/app/team', tone: 'warning' as const },
              { t: 'City Imaging Centre onboarding', a: 'Partners', to: '/app/orders', tone: 'info' as const },
              { t: '2 overdue invoices > 7 days', a: 'Billing', to: '/app/billing', tone: 'danger' as const },
              { t: 'Annual ICD-10 code set update ready', a: 'Coding', to: '/app/organization', tone: 'ai' as const },
            ].map((x) => (
              <button key={x.t} onClick={() => nav(x.to)} className="w-full flex items-center gap-3 py-3 text-left cursor-pointer group">
                <span className="flex-1 text-sm group-hover:text-brand">{x.t}</span><Badge tone={x.tone}>{x.a}</Badge>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </>
  )
}

// ======================================================================
// Team user (nurse / front desk)
// ======================================================================
/** The nurse's video work at a glance: who is waiting for an intake video, and who wants to join a call. */
function VideoIntakeCard() {
  const nav = useNavigate()
  const { visits, requests } = V.useVideoVisits()
  const live = visits.filter((v) => v.stage !== 'done')
  const queue = live.filter((v) => v.stage === 'waiting-nurse' || v.stage === 'with-nurse').sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))
  const sent = live.filter((v) => v.stage === 'ready').length
  const pending = sortRequests(requests.filter((r) => r.status === 'pending' && live.some((v) => v.appointmentId === r.appointmentId)))
  return (
    <Card className={cn('animate-fade-up', (queue.length > 0 || pending.length > 0) && 'border-amber-200')}>
      <CardHeader title="Video intake" icon={<Video />}
        subtitle={`Open the video first, record vitals, then send to the doctor · ${sent} sent and waiting`}
        action={<Button size="sm" variant="ghost" onClick={() => nav('/app/video')}>Open <ArrowRight className="size-3.5" /></Button>} />
      <div className="px-5 pb-5 space-y-3">
        {queue.length ? queue.map((v) => {
          const p = patient(v.patientId)
          return (
            <div key={v.appointmentId} className="flex items-center gap-3 p-2.5 rounded-xl border border-line">
              <Avatar name={p.name} size={34} />
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] font-medium truncate">{p.name}</div>
                <div className="text-[12px] text-muted truncate">{v.stage === 'with-nurse' ? 'Intake video in progress' : `Waiting ${Math.max(1, Math.round((Date.now() - new Date(v.joinedAt).getTime()) / 60000))} min`} · {v.previsit.complaint}</div>
              </div>
              <Button size="sm" variant={v.stage === 'with-nurse' ? 'secondary' : 'dark'} icon={<Video className="size-3.5" />} onClick={() => nav(`/app/video/${v.appointmentId}/intake`)}>{v.stage === 'with-nurse' ? 'Resume' : 'Start'}</Button>
            </div>
          )
        }) : <p className="text-[13px] text-muted">No one is waiting for an intake video.</p>}
        {pending.length > 0 && (
          <div className="pt-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted mb-2">Asking to join a call · your decision</div>
            <RequestList requests={pending} canDecide showVisit />
          </div>
        )}
      </div>
    </Card>
  )
}

function TeamHome() {
  const nav = useNavigate()
  const toast = useToast()
  const ops = useHospitalOps()
  const [clinicDocId, setClinicDocId] = useState('p1')
  const todays = useMemo(() => APPOINTMENTS.filter((a) => new Date(a.start).toDateString() === new Date().toDateString()).sort((a, b) => a.start.localeCompare(b.start)), [])
  const [checked, setChecked] = useState<Record<string, boolean>>(() => Object.fromEntries(todays.filter((a) => a.status === 'checked-in').map((a) => [a.id, true])))
  const [vitalsFor, setVitalsFor] = useState<Appointment | null>(null)
  const [saving, setSaving] = useState(false)
  const inPerson = todays.filter((a) => a.mode === 'in-person' && a.status !== 'cancelled' && a.status !== 'completed')
  const { data: ov } = useAsync(() => api.rpmOverview())
  const activeRule = getDoctorOpsRule(clinicDocId)
  const activeDoc = provider(clinicDocId)
  const pendingReqs = ops.timeRequests.filter((r) => r.status === 'pending')
  return (
    <>
      <PageHeader eyebrow={`${today()} · Cardiology & Multispeciality OPD`} title={`${greeting()}, Grace`} subtitle="OPD Nursing Station — manage fixed doctor clinic windows, token sequence, arrivals and intake vitals."
        actions={<><Button variant="secondary" icon={<PhoneCall className="size-4" />} onClick={() => nav('/app/support')}>Call-backs</Button><Button icon={<UserCheck className="size-4" />} onClick={() => nav('/app/schedule')}>Walk-in & clinic blocks</Button></>} />
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <Stat label="Arrivals expected" value={inPerson.length + 6} icon={<Users />} hint="across fixed OPD blocks" />
        <Stat label="Checked in" value={Object.values(checked).filter(Boolean).length + 3} icon={<UserCheck />} tone="success" />
        <Stat label="Doctor time requests" value={pendingReqs.length} icon={<Clock />} tone={pendingReqs.length ? 'warning' : 'brand'} hint="Nurse / Admin approval" />
        <Stat label="RPM triage queue" value={ov?.alerts.length ?? '—'} icon={<HeartPulse />} tone="danger" hint="2 critical" />
      </div>

      {/* Fixed OPD Clinic Service Window & Token Queue Control */}
      <Card className="mb-6 p-5 animate-fade-up">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-line">
          <div>
            <div className="flex items-center gap-2">
              <Stethoscope className="size-4.5 text-brand" />
              <h2 className="font-semibold text-[15.5px]">Fixed OPD clinic windows & token queue</h2>
              <Badge tone="brand">Nurse-managed</Badge>
            </div>
            <p className="text-[12.5px] text-muted mt-0.5">
              Service blocks are fixed per doctor at each campus; advance OPD tokens, manage clinic delays and regulate walk-in intake.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['p1', 'p5', 'p2', 'p6'].map((pid) => {
              const p = provider(pid)
              const r = getDoctorOpsRule(pid)
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => setClinicDocId(pid)}
                  className={cn(
                    'h-9 px-3 rounded-xl border text-[12.5px] font-medium inline-flex items-center gap-2 transition cursor-pointer',
                    clinicDocId === pid ? 'bg-panel text-white border-panel' : 'border-line hover:border-stone-300',
                  )}
                >
                  <span>{p.name.replace('Dr. ', '')}</span>
                  <span className={cn('text-[11px] tabular-nums', clinicDocId === pid ? 'text-white/70' : 'text-muted')}>
                    {r.clinic.fixedStart}–{r.clinic.fixedEnd}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-4 grid lg:grid-cols-[1.2fr_1fr] gap-5 items-start">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 border border-line p-3.5">
              <div className="flex items-center gap-3">
                <Avatar name={activeDoc.name} size={40} online={activeDoc.online} />
                <div>
                  <div className="font-semibold text-[14px] flex items-center gap-2">
                    {activeDoc.name}
                    {activeRule.slotMode === 'order' && <Badge tone="warning">Order mode</Badge>}
                  </div>
                  <div className="text-[12px] text-muted">
                    {activeRule.clinic.room} · Fixed {activeRule.clinic.daysLabel} <b className="text-ink tabular-nums">{activeRule.clinic.fixedStart}–{activeRule.clinic.fixedEnd}</b>
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-muted uppercase tracking-wider">Active OPD token</div>
                <div className="font-display text-[22px] font-semibold tabular-nums text-brand">
                  #{String(activeRule.clinic.activeToken).padStart(2, '0')} <span className="text-[13px] font-sans text-muted">/ {activeRule.clinic.tokenCap}</span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              {activeRule.clinic.tokens.map((tk) => (
                <div key={tk.tokenNo} className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-line text-[13px]">
                  <span className="font-mono font-semibold text-brand tabular-nums">#{String(tk.tokenNo).padStart(2, '0')}</span>
                  <span className="font-medium flex-1 truncate">{tk.patientName}</span>
                  <span className="text-muted tabular-nums text-[12px]">{tk.estTime}</span>
                  <Badge tone={tk.status === 'in-room' ? 'brand' : tk.status === 'completed' ? 'success' : tk.status === 'vitals-done' ? 'info' : 'neutral'}>
                    {tk.status}
                  </Badge>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-line p-4 space-y-3.5 bg-surface">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold">Live clinic block controls</span>
              <Badge tone={activeRule.clinic.delayMins > 0 ? 'warning' : 'success'}>
                {activeRule.clinic.delayMins > 0 ? `Delayed +${activeRule.clinic.delayMins}m` : 'Running on time'}
              </Badge>
            </div>
            <div>
              <div className="text-[11.5px] text-muted mb-1.5">Clinic delay broadcast (updates patient pre-alerts)</div>
              <div className="grid grid-cols-3 gap-1.5">
                {[0, 15, 30].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      updateDoctorOpsRule(
                        clinicDocId,
                        { clinic: { delayMins: mins, sessionStatus: mins > 0 ? 'delayed' : 'open' } },
                        true,
                      )
                      toast.info(
                        mins === 0
                          ? `${activeDoc.name}'s clinic marked On time`
                          : `+${mins}m delay set · patients in token queue notified via WhatsApp`,
                      )
                    }}
                    className={cn(
                      'h-8.5 rounded-lg border text-[12.5px] font-medium transition cursor-pointer',
                      activeRule.clinic.delayMins === mins ? 'bg-brand text-white border-brand' : 'border-line hover:border-stone-300',
                    )}
                  >
                    {mins === 0 ? 'On time' : `+${mins} min`}
                  </button>
                ))}
              </div>
            </div>
            <Toggle
              checked={activeRule.clinic.walkInsOpen}
              onChange={(v) => {
                updateDoctorOpsRule(clinicDocId, { clinic: { walkInsOpen: v } }, true)
                toast.info(v ? 'Walk-in token intake opened' : 'Walk-in tokens paused for this fixed block')
              }}
              label="Allow walk-in tokens inside fixed window"
              description={`Cap ${activeRule.clinic.tokenCap} patients · managed by ${activeRule.clinic.managedByNurse}`}
            />
            <div className="pt-1 flex gap-2">
              <Button
                size="sm"
                className="flex-1"
                onClick={() => {
                  const nextToken = Math.min(activeRule.clinic.tokenCap, activeRule.clinic.activeToken + 1)
                  const nextTokens = activeRule.clinic.tokens.map((t) =>
                    t.tokenNo < nextToken ? { ...t, status: 'completed' as const } : t.tokenNo === nextToken ? { ...t, status: 'in-room' as const } : t,
                  )
                  updateDoctorOpsRule(clinicDocId, { clinic: { activeToken: nextToken, tokens: nextTokens } }, true)
                  toast.success(`Called Token #${String(nextToken).padStart(2, '0')} into ${activeRule.clinic.room}`)
                }}
              >
                Call next token (#{String(Math.min(activeRule.clinic.tokenCap, activeRule.clinic.activeToken + 1)).padStart(2, '0')})
              </Button>
              <Button size="sm" variant="secondary" onClick={() => nav('/app/video')} icon={<Video className="size-3.5" />}>
                Video intake
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid xl:grid-cols-[1.5fr_1fr] gap-6">
        <Card className="animate-fade-up">
          <CardHeader title="Arrival & check-in queue" subtitle="In-person visits today" icon={<ClipboardList />} />
          <div className="px-2 pb-3">
            {todays.filter((a) => a.mode === 'in-person').map((a) => (
              <ApptRow key={a.id} a={checked[a.id] ? { ...a, status: 'checked-in' } : a} actions={
                a.status === 'completed' || a.status === 'cancelled' ? <span className="w-[150px] hidden sm:block" /> : checked[a.id] ? (
                  <Button size="sm" variant="secondary" icon={<Thermometer className="size-3.5" />} onClick={() => setVitalsFor(a)}>Record vitals</Button>
                ) : (
                  <Button size="sm" icon={<UserCheck className="size-3.5" />} onClick={() => { setChecked((c) => ({ ...c, [a.id]: true })); toast.success(`${patient(a.patientId).name.split(' ')[0]} checked in · provider notified`) }}>Check in</Button>
                )} />
            ))}
          </div>
        </Card>
        <div className="space-y-6">
          <VideoIntakeCard />
          {pendingReqs.length > 0 && (
            <Card className="p-5 border-amber-200 bg-amber-50/40 animate-fade-up">
              <div className="font-semibold text-[14.5px] flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2"><Clock className="size-4 text-amber-700" /> Doctor schedule requests</span>
                <Badge tone="warning">{pendingReqs.length} pending</Badge>
              </div>
              <div className="mt-3 space-y-2.5">
                {pendingReqs.map((r) => (
                  <div key={r.id} className="rounded-xl bg-surface border border-line p-3">
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="font-semibold">{r.providerName}</span>
                      <span className="text-[11.5px] text-muted">{r.dateLabel}</span>
                    </div>
                    <div className="text-[12.5px] text-ink/85 mt-0.5">{r.requestedChange}</div>
                    <div className="text-[11.5px] text-muted mt-0.5">{r.reason}</div>
                    <div className="mt-2.5 flex gap-2">
                      <Button
                        size="sm"
                        onClick={async () => {
                          await resolveDoctorTimeRequest(r.id, 'approved', 'Grace Thomas (RN)')
                          toast.success(`Approved ${r.providerName}'s request · OPD block updated`)
                        }}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await resolveDoctorTimeRequest(r.id, 'declined', 'Grace Thomas (RN)')
                          toast.info(`Declined ${r.providerName}'s request`)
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
          <Card className="animate-fade-up">
            <CardHeader title="Monitoring triage" subtitle="First-line review before escalation" icon={<HeartPulse />} action={<Button size="sm" variant="ghost" onClick={() => nav('/app/monitoring')}>Open <ArrowRight className="size-3.5" /></Button>} />
            <div className="px-5 pb-5 space-y-2">
              {ov ? ov.alerts.slice(0, 5).map((al) => (
                <div key={al.id} className="flex items-center gap-3 p-2.5 rounded-xl border border-line">
                  <span className={cn('size-2.5 rounded-full', al.severity === 'critical' ? 'bg-rose-500' : al.severity === 'warning' ? 'bg-amber-500' : 'bg-sky-500')} />
                  <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium truncate">{patient(al.patientId).name}</div><div className="text-[12px] text-muted truncate">{al.metric} · {al.detail}</div></div>
                  <Button size="sm" variant="ghost" onClick={() => toast.info(`Calling ${patient(al.patientId).phone}…`)}><PhoneCall className="size-3.5" /></Button>
                </div>
              )) : <Skeleton className="h-48" />}
            </div>
          </Card>
          <Card className="p-5 animate-fade-up">
            <div className="font-semibold text-[15px] flex items-center gap-2"><Timer className="size-4 text-brand" /> Provider status</div>
            <div className="mt-3 space-y-2.5">
              {[PROVIDERS[0], PROVIDERS[1], PROVIDERS[5]].map((p, i) => (
                <div key={p.id} className="flex items-center gap-3">
                  <Avatar name={p.name} size={32} online={p.online} />
                  <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium truncate">{p.name}</div><div className="text-[12px] text-muted">{['In video consult · 12 min', 'Available', 'Running 10 min late'][i]}</div></div>
                  <Badge tone={['brand', 'success', 'warning'][i] as 'brand'}>{['Busy', 'Free', 'Late'][i]}</Badge>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
      <Modal open={!!vitalsFor} onClose={() => setVitalsFor(null)} title="Record intake vitals" subtitle={vitalsFor ? `${patient(vitalsFor.patientId).name} · ${vitalsFor.reason}` : ''}
        footer={<><Button variant="secondary" onClick={() => setVitalsFor(null)}>Cancel</Button><Button loading={saving} onClick={async () => { setSaving(true); await new Promise((r) => setTimeout(r, 800)); setSaving(false); setVitalsFor(null); toast.success('Vitals saved to chart · Dr. Sharma notified') }}>Save to chart</Button></>}>
        <div className="grid grid-cols-2 gap-4">
          {[['Blood pressure', '134/82', 'mmHg'], ['Heart rate', '78', 'bpm'], ['SpO₂', '97', '%'], ['Temperature', '98.4', '°F'], ['Weight', '81.2', 'kg'], ['Respiratory rate', '16', '/min']].map(([l, v, u]) => (
            <Field key={l} label={`${l} (${u})`}><Input defaultValue={v} /></Field>
          ))}
        </div>
        <div className="mt-4 rounded-xl bg-amber-50 ring-1 ring-amber-200 p-3 text-[13px] text-amber-900 flex gap-2"><AlertTriangle className="size-4 shrink-0 mt-0.5" /> Weight is 3.1 kg above last clinic visit — flagged for the provider.</div>
      </Modal>
    </>
  )
}

// ======================================================================
// Concierge
// ======================================================================
function ConciergeHome() {
  const nav = useNavigate()
  const stages = ['requested', 'scheduled', 'in-care', 'completed'] as const
  const counts = stages.map((s) => REFERRALS.filter((r) => r.stage === s).length)
  const queue = [
    { who: 'Aisha Banerjee', ch: 'WhatsApp', text: 'Can I move my growth scan to tomorrow morning?', sla: '2 min', tone: 'success' as const },
    { who: 'Hari Prasad Bhattarai', ch: 'Call-back', text: 'Son requested a call about pulmonary rehab timings', sla: '6 min', tone: 'warning' as const },
    { who: 'Imran Qureshi', ch: 'Chat', text: 'Need a cost estimate for knee replacement', sla: '11 min', tone: 'warning' as const },
    { who: 'Lakshmi Venkatesh', ch: 'WhatsApp', text: 'Physiotherapist did not arrive today', sla: '14 min', tone: 'danger' as const },
  ]
  return (
    <>
      <PageHeader eyebrow={`${today()} · 24×7 desk`} title={`${greeting()}, Sunita`} subtitle="Care coordination — referrals, journeys and live patient conversations."
        actions={<><Button variant="secondary" icon={<Headset className="size-4" />} onClick={() => nav('/app/support')}>Open inbox</Button><Button icon={<Send className="size-4" />} onClick={() => nav('/app/referrals')}>New referral</Button></>} />
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <Stat label="Live conversations" value="4" icon={<Headset />} tone="warning" hint="1 breaching SLA" />
        <Stat label="Open referrals" value={counts[0] + counts[1] + counts[2]} icon={<Send />} hint={`${counts[0]} awaiting action`} />
        <Stat label="Avg time to appointment" value="2.4 days" icon={<Clock />} tone="success" delta={{ value: '0.6 d', up: false, good: true }} />
        <Stat label="Network leakage prevented" value="93%" icon={<ShieldCheck />} tone="ai" hint="kept in-network" />
      </div>
      <div className="grid xl:grid-cols-[1.2fr_1fr] gap-6">
        <Card className="animate-fade-up">
          <CardHeader title="Live queue" subtitle="Chat · WhatsApp · Call-back" icon={<Headset />} action={<Button size="sm" variant="ghost" onClick={() => nav('/app/support')}>Inbox <ArrowRight className="size-3.5" /></Button>} />
          <div className="px-5 pb-5 divide-y divide-line">
            {queue.map((q) => (
              <button key={q.who} onClick={() => nav('/app/support')} className="w-full flex items-center gap-3 py-3 text-left cursor-pointer group">
                <Avatar name={q.who} size={38} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2"><span className="text-sm font-semibold truncate group-hover:text-brand">{q.who}</span><Badge tone={q.ch === 'WhatsApp' ? 'success' : q.ch === 'Call-back' ? 'info' : 'neutral'}>{q.ch}</Badge></div>
                  <div className="text-[13px] text-muted truncate">{q.text}</div>
                </div>
                <Badge tone={q.tone}><Timer className="size-3" /> {q.sla}</Badge>
              </button>
            ))}
          </div>
        </Card>
        <Card className="animate-fade-up">
          <CardHeader title="Referral pipeline" icon={<Send />} action={<Button size="sm" variant="ghost" onClick={() => nav('/app/referrals')}>Board <ArrowRight className="size-3.5" /></Button>} />
          <div className="px-5 pb-5">
            <div className="grid grid-cols-4 gap-2">
              {stages.map((s, i) => (
                <div key={s} className="rounded-xl bg-stone-50 border border-line p-3 text-center">
                  <div className="text-2xl font-semibold tabular-nums">{counts[i]}</div>
                  <div className="text-[11.5px] text-muted capitalize">{s.replace('-', ' ')}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2.5">
              {REFERRALS.filter((r) => r.stage !== 'completed').slice(0, 4).map((r) => (
                <div key={r.id} className="flex items-center gap-3">
                  <Avatar name={patient(r.patientId).name} size={30} />
                  <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium truncate">{patient(r.patientId).name} → {r.specialty}</div><Progress className="mt-1.5" value={(r.steps.filter((s) => s.done).length / r.steps.length) * 100} /></div>
                  <Badge tone={r.urgency === 'urgent' ? 'danger' : r.urgency === 'priority' ? 'warning' : 'neutral'}>{r.urgency}</Badge>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>
      <Card className="mt-6 animate-fade-up">
        <CardHeader title="Patient journeys at a glance" subtitle="End-to-end: symptom check → consult → prescription → lab → referral → follow-up" icon={<Activity />} />
        <div className="px-5 pb-5 space-y-4">
          {[
            { p: 'Rajesh Kumar Shrestha', done: 4, label: 'Awaiting electrophysiology visit' },
            { p: 'Aisha Banerjee', done: 3, label: 'Growth scan to be scheduled — urgent' },
            { p: 'Hari Prasad Bhattarai', done: 5, label: 'In pulmonary rehab · week 2 of 6' },
          ].map((j) => (
            <div key={j.p} className="flex flex-col md:flex-row md:items-center gap-3">
              <div className="flex items-center gap-3 md:w-64"><Avatar name={j.p} size={32} /><div className="min-w-0"><div className="text-[13.5px] font-medium truncate">{j.p}</div><div className="text-[12px] text-muted truncate">{j.label}</div></div></div>
              <div className="flex-1 grid grid-cols-6 gap-1.5">
                {['Symptom check', 'Consult', 'e-Rx', 'Lab', 'Referral', 'Follow-up'].map((s, i) => (
                  <div key={s} className="text-center">
                    <div className={cn('h-2 rounded-full', i < j.done ? 'bg-brand' : i === j.done ? 'bg-brand-200 animate-pulse' : 'bg-stone-100')} />
                    <div className="text-[10.5px] text-muted mt-1 truncate">{s}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
      <p className="text-[12px] text-muted mt-4">Signed in as {ROLE_USER.concierge.name} · {provider('p1').location}</p>
    </>
  )
}
