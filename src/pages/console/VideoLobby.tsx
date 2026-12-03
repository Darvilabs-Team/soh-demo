import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity, BellRing, Camera, CheckCircle2, ClipboardCheck, Clock, Copy, CreditCard, HeartPulse, MessageCircle, Mic, MonitorCheck, RefreshCw, Search,
  Send, Smartphone, Sparkles, Stethoscope, UserPlus, Users, Video, Wifi, Zap, AlertTriangle, Mail,
} from '../../components/icons'
import {
  AIBadge, Avatar, Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, Segmented, Skeleton, SkeletonRows, Stat, StatusBadge, Toggle,
} from '../../components/ui'
import { InviteModal, RequestList, sortRequests } from '../../components/CallAccess'
import { IntakeSummary } from '../../components/NurseIntake'
import { api } from '../../lib/api'
import { PATIENTS, type Appointment, type Patient } from '../../lib/data'
import { useAsync, useBrand, useSession, useToast } from '../../lib/hooks'
import { useCareScope } from '../../lib/careScope'
import { cn, fmtTime, sleep } from '../../lib/utils'
import * as M from '../../lib/mock/clinical'
import * as V from '../../lib/mock/videoVisits'

const NURSE = V.ASSIGNED_NURSE
const DOCTOR = V.VISIT_DOCTOR
const patientOf = (id: string) => PATIENTS.find((p) => p.id === id)

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

async function copy(text: string) {
  try { await navigator.clipboard.writeText(text) } catch { /* clipboard may be blocked in demo iframes */ }
}

// The order cards appear in: each role sees first what is waiting on them.
const ORDER: Record<'nurse' | 'doctor', V.VisitStage[]> = {
  nurse: ['waiting-nurse', 'with-nurse', 'ready', 'with-doctor'],
  doctor: ['ready', 'with-doctor', 'with-nurse', 'waiting-nurse'],
}

export default function VideoLobby() {
  const { role } = useSession()
  const nurse = role === 'team'
  const nav = useNavigate()
  const toast = useToast()
  const appts = useAsync(() => api.appointments({ providerId: 'p1' }))
  const { visits, requests } = V.useVideoVisits()
  const [scribe, setScribe] = useState(true)
  const [instant, setInstant] = useState(false)
  const [inviteFor, setInviteFor] = useState<string | null>(null)

  const today = useMemo(() => {
    const d = new Date().toDateString()
    return (appts.data ?? []).filter((a) => a.mode === 'video' && new Date(a.start).toDateString() === d)
  }, [appts.data])

  const now = useNow()
  const order = ORDER[nurse ? 'nurse' : 'doctor']
  const live = visits
    .filter((v) => v.stage !== 'done' && patientOf(v.patientId))
    .sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage) || a.joinedAt.localeCompare(b.joinedAt))
  const waiting = live.filter((v) => v.stage !== 'with-doctor')
  const avgWait = waiting.length ? waiting.reduce((s, v) => s + (now - new Date(v.joinedAt).getTime()) / 1000, 0) / waiting.length : 0
  const forNurse = live.filter((v) => v.stage === 'waiting-nurse')
  const inIntake = live.filter((v) => v.stage === 'with-nurse')
  const ready = live.filter((v) => v.stage === 'ready')
  const pending = sortRequests(requests.filter((r) => r.status === 'pending' && live.some((v) => v.appointmentId === r.appointmentId)))
  const recent = sortRequests(requests.filter((r) => r.status !== 'pending' && live.some((v) => v.appointmentId === r.appointmentId))).slice(0, 4)
  const next = forNurse[0]
  const nextReady = ready[0]

  return (
    <div>
      <PageHeader
        eyebrow="Virtual care"
        title={nurse ? 'Video intake & waiting room' : 'Video consults'}
        subtitle={nurse
          ? `Open the video with each patient first: go over their details, record vitals, then send them to ${DOCTOR.name}. You also accept or decline anyone asking to join a call.`
          : `Patients reach your queue after ${NURSE.name}'s intake video, with their details and vitals ready. AI Scribe is ready in every call.`}
        actions={nurse ? undefined : <Button icon={<Zap className="size-4" />} onClick={() => setInstant(true)}>Start instant consult</Button>}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-up">
        {nurse ? <>
          <Stat label="Waiting for you" value={forNurse.length} icon={<Users />} tone="warning" hint={`${inIntake.length} in intake now`} />
          <Stat label={`Sent to ${DOCTOR.short}`} value={ready.length} icon={<Send />} hint={`${live.filter((v) => v.stage === 'with-doctor').length} with the doctor`} />
          <Stat label="Join requests" value={pending.length} icon={<UserPlus />} tone={pending.length ? 'warning' : 'success'} hint={pending.length ? 'Need your answer' : 'Nothing to decide'} />
          <Stat label="Average wait" value={mmss(avgWait)} icon={<Clock />} hint="Until the doctor" />
        </> : <>
          <Stat label="Video calls today" value={appts.loading ? <Skeleton className="h-8 w-12" /> : today.length} icon={<Video />} hint={`${live.length} in the waiting room`} />
          <Stat label="Ready for you" value={ready.length} icon={<Stethoscope />} tone={ready.length ? 'success' : 'brand'} hint={`${forNurse.length + inIntake.length} with ${NURSE.first} for intake`} />
          <Stat label="Average wait" value={mmss(avgWait)} icon={<Clock />} tone="warning" delta={{ value: '38% vs last week', up: false, good: true }} />
          <Card className="p-5">
            <div className="flex items-start justify-between">
              <span className="text-[13px] font-medium text-muted">AI Scribe</span>
              <span className="size-8 rounded-lg grid place-items-center bg-ai-50 text-ai"><Sparkles className="size-4" /></span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="text-[28px] font-semibold tracking-tight">{scribe ? 'Enabled' : 'Off'}</span>
              <Toggle checked={scribe} onChange={(v) => { setScribe(v); toast.ai(v ? 'AI Scribe will join your next calls' : 'AI Scribe disabled for today') }} />
            </div>
            <div className="mt-1 text-[12.5px] text-muted">Patient consent captured at check-in</div>
          </Card>
        </>}
      </div>

      {nurse && next && (
        <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 animate-fade-up">
          <span className="size-10 rounded-xl bg-amber-100 text-amber-700 grid place-items-center shrink-0"><ClipboardCheck className="size-5" /></span>
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-[14.5px] text-amber-900">{forNurse.length} {forNurse.length === 1 ? 'patient is' : 'patients are'} waiting for your intake video</div>
            <div className="text-[13px] text-amber-800">Next: {patientOf(next.patientId)!.name}, waiting {mmss((now - new Date(next.joinedAt).getTime()) / 1000)}. {DOCTOR.short} sees them only after you send their details.</div>
          </div>
          <Button variant="dark" icon={<Video className="size-4" />} onClick={() => nav(`/app/video/${next.appointmentId}/intake`)}>Start intake video</Button>
        </div>
      )}
      {!nurse && nextReady && (
        <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 animate-fade-up">
          <span className="size-10 rounded-xl bg-emerald-100 text-emerald-700 grid place-items-center shrink-0"><Stethoscope className="size-5" /></span>
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-[14.5px] text-emerald-900">{patientOf(nextReady.patientId)!.name} is ready for you</div>
            <div className="text-[13px] text-emerald-800">{nextReady.intake?.sentBy ?? NURSE.name} sent the intake{nextReady.readyAt ? ` at ${fmtTime(nextReady.readyAt)}` : ''} · vitals and details are in the call side panel.</div>
          </div>
          <Button icon={<Video className="size-4" />} onClick={() => nav(`/app/video/${nextReady.appointmentId}`)}>Admit</Button>
        </div>
      )}

      <div className="mt-6 grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4 animate-fade-up min-w-0">
          <div className="relative overflow-hidden rounded-2xl bg-panel text-white p-5 sm:p-6">
            <div className="absolute inset-0 grain opacity-90 pointer-events-none" />
            <div className="relative flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/60">
                  <span className="relative flex size-2"><span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-70" /><span className="relative size-2 rounded-full bg-emerald-400" /></span>
                  Live waiting room
                </div>
                <div className="mt-2 font-display text-[28px] leading-none">{waiting.length} {waiting.length === 1 ? 'patient' : 'patients'} waiting</div>
              </div>
              <ol className="flex items-center gap-1.5 text-[11.5px] text-white/60 flex-wrap">
                <li className="h-6 px-2 rounded-md bg-white/[0.07] inline-flex items-center">1 · Nurse intake video</li>
                <li className="text-white/30">→</li>
                <li className="h-6 px-2 rounded-md bg-white/[0.07] inline-flex items-center">2 · Sent to doctor</li>
                <li className="text-white/30">→</li>
                <li className="h-6 px-2 rounded-md bg-white/[0.07] inline-flex items-center">3 · Doctor's call</li>
              </ol>
            </div>
          </div>

          {!live.length && (
            <Card><EmptyState icon={<Users />} title="No one is waiting" body={`Patients appear here the moment they open their visit link and pass the device check. ${NURSE.first} sees them first.`} /></Card>
          )}
          {live.map((v) => (
            <WaitingCard key={v.appointmentId} v={v} now={now} nurse={nurse}
              appt={(appts.data ?? []).find((a) => a.id === v.appointmentId)}
              requests={requests.filter((r) => r.appointmentId === v.appointmentId)}
              onOpen={() => nav(nurse ? `/app/video/${v.appointmentId}/intake` : `/app/video/${v.appointmentId}`)}
              onInvite={() => setInviteFor(v.appointmentId)}
            />
          ))}
        </div>

        <div className="lg:col-span-5 space-y-6 animate-fade-up min-w-0">
          <Card>
            <CardHeader title="Requests to join a call" icon={<UserPlus />}
              subtitle={nurse ? 'You are the assigned nurse — nobody joins until you accept' : `${NURSE.name} accepts or declines every request`} />
            <div className="px-5 pb-5 space-y-4">
              <RequestList requests={pending} canDecide={nurse} showVisit empty="No one is waiting to join a call."
                onRemind={nurse ? undefined : (r) => toast.info(`Reminder sent to ${NURSE.name} about ${r.name}`)} />
              {recent.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted mb-2">Decided</div>
                  <RequestList requests={recent} canDecide={false} showVisit />
                </div>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Today's video schedule" subtitle={`${DOCTOR.name} · Cardiology`} icon={<Video />} action={<Button size="sm" variant="ghost" onClick={() => nav('/app/schedule')}>Full schedule</Button>} />
            {appts.loading ? <SkeletonRows rows={3} /> : today.length ? (
              <div className="px-5 pb-5">
                <ol className="relative border-l border-line ml-2 space-y-4">
                  {today.map((a) => {
                    const p = patientOf(a.patientId)!
                    const v = live.find((x) => x.appointmentId === a.id)
                    return (
                      <li key={a.id} className="pl-5 relative">
                        <span className={cn('absolute -left-[5px] top-2 size-2.5 rounded-full ring-4 ring-surface', v ? 'bg-emerald-500' : a.status === 'completed' ? 'bg-stone-300' : 'bg-brand')} />
                        <div className="flex items-center gap-3 p-3 rounded-xl border border-line hover:border-stone-300 hover:shadow-card transition">
                          <Avatar name={p.name} size={36} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[13.5px] font-semibold truncate">{p.name}</span>
                              <span className="text-[12px] text-muted tabular-nums">{fmtTime(a.start)}</span>
                            </div>
                            <div className="text-[12.5px] text-muted truncate">{a.reason}</div>
                          </div>
                          {v ? <StageBadge stage={v.stage} /> : <StatusBadge status={a.status} />}
                        </div>
                      </li>
                    )
                  })}
                </ol>
              </div>
            ) : <EmptyState icon={<Video />} title="No video consults today" body={nurse ? 'Patients booked for video appear here.' : 'Start an instant consult or share your booking link.'} />}
          </Card>
          <DeviceCheckCard />
        </div>
      </div>

      {!nurse && <InstantConsultModal open={instant} onClose={() => setInstant(false)} onStart={(id) => nav(`/app/video/${id}`)} />}
      <InviteModal open={!!inviteFor} onClose={() => setInviteFor(null)} appointmentId={inviteFor ?? ''}
        invitedBy={nurse ? { name: NURSE.name, role: 'nurse' } : { name: DOCTOR.name, role: 'doctor' }} />
    </div>
  )
}

// ---------------------------------------------------------------------------
function StageBadge({ stage }: { stage: V.VisitStage }) {
  const tone = stage === 'waiting-nurse' ? 'warning' : stage === 'with-nurse' ? 'brand' : stage === 'ready' ? 'success' : stage === 'with-doctor' ? 'info' : 'neutral'
  return <Badge tone={tone} dot>{V.STAGE_LABEL[stage]}</Badge>
}

const checkIcon = (s: V.CheckState) =>
  s === 'ok' ? <CheckCircle2 className="size-4 text-emerald-500" /> : s === 'warn' ? <AlertTriangle className="size-4 text-amber-500" /> : <AlertTriangle className="size-4 text-rose-500" />

function Bars({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-end gap-[2px] h-3.5', className)}>
      {[1, 2, 3, 4].map((i) => <span key={i} className={cn('w-[3px] rounded-sm', i <= n ? (n <= 2 ? 'bg-amber-500' : 'bg-emerald-500') : 'bg-stone-200')} style={{ height: `${i * 25}%` }} />)}
    </span>
  )
}

function WaitingCard({ v, now, nurse, appt, requests, onOpen, onInvite }: { v: V.VideoVisit; now: number; nurse: boolean; appt?: Appointment; requests: V.JoinRequest[]; onOpen: () => void; onInvite: () => void }) {
  const p = patientOf(v.patientId)!
  const first = p.name.split(' ')[0]
  const toast = useToast()
  const [checking, setChecking] = useState(false)
  const [nudging, setNudging] = useState(false)
  const secs = (now - new Date(v.joinedAt).getTime()) / 1000
  const long = secs > 300 && v.stage === 'waiting-nurse'
  const deviceIssue = v.device.mic !== 'ok' || v.device.network !== 'ok'
  const sent = (v.stage === 'ready' || v.stage === 'with-doctor') && v.intake?.sentAt
  const onCall = requests.filter((r) => r.status === 'accepted' && r.arrived)
  const asking = requests.filter((r) => r.status === 'pending')
  const yourTurn = nurse ? v.stage === 'waiting-nurse' || v.stage === 'with-nurse' : v.stage === 'ready'

  const nudge = async () => {
    setNudging(true)
    await sleep(500)
    setNudging(false)
    toast.info(nurse ? `"The nurse will be with you shortly" sent to ${first}` : `"The doctor will be with you shortly" sent to ${first}`)
  }

  return (
    <Card className={cn('overflow-hidden', yourTurn && (nurse ? 'ring-2 ring-amber-200' : 'ring-2 ring-emerald-200'))}>
      <div className="p-5 flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className="relative shrink-0">
            <Avatar name={p.name} size={48} />
            <span className="absolute -bottom-0.5 -right-0.5 size-4 rounded-full bg-emerald-500 ring-2 ring-surface" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[15px]">{p.name}</span>
              <span className="text-[12.5px] text-muted">{p.age}{p.sex} · {p.mrn}</span>
              {p.risk === 'high' && <Badge tone="danger">High risk</Badge>}
            </div>
            <div className="text-[13px] text-muted mt-0.5">{appt ? `${fmtTime(appt.start)} · ${appt.service}` : 'Video consultation'} · {v.previsit.language}</div>
            {onCall.length > 0 && <div className="text-[12.5px] text-muted mt-0.5 flex items-center gap-1.5"><Users className="size-3.5 shrink-0" /> With {onCall.map((r) => `${r.name} (${r.relation.split(' · ')[0].toLowerCase()})`).join(', ')}</div>}
          </div>
        </div>
        <div className={cn('shrink-0 flex sm:flex-col items-center sm:items-end gap-2 sm:gap-1', long ? 'text-amber-600' : 'text-ink')}>
          <StageBadge stage={v.stage} />
          <span className="font-semibold text-[20px] tabular-nums leading-none">{mmss(secs)}</span>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-px bg-line border-t border-line">
        <div className="bg-surface p-4">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[12px] font-semibold uppercase tracking-wider text-muted">Device check</span>
            <button className="text-[12px] text-brand font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50" disabled={checking}
              onClick={async () => { setChecking(true); await V.rerunDeviceCheck(v.appointmentId); setChecking(false); toast.success(`Device check re-run for ${first}`) }}>
              <RefreshCw className={cn('size-3.5', checking && 'animate-spin')} /> Re-run
            </button>
          </div>
          <ul className="space-y-2 text-[13px]">
            <li className="flex items-center gap-2"><Camera className="size-4 text-muted" /> <span className="flex-1">Camera</span> {checkIcon(v.device.camera)}</li>
            <li className="flex items-center gap-2"><Mic className="size-4 text-muted" /> <span className="flex-1">Microphone</span> {v.device.mic === 'warn' && <span className="text-[12px] text-amber-600">low input</span>} {checkIcon(v.device.mic)}</li>
            <li className="flex items-center gap-2"><Wifi className="size-4 text-muted" /> <span className="flex-1">Network · {v.device.bandwidth}</span> <Bars n={v.device.networkBars} /></li>
            <li className="flex items-center gap-2"><Smartphone className="size-4 text-muted" /> <span className="flex-1 text-muted truncate">{v.device.browser}</span></li>
          </ul>
        </div>
        <div className="bg-surface p-4 min-w-0">
          {sent && v.intake ? (
            <>
              <div className="flex items-center justify-between mb-2.5 gap-2">
                <span className="text-[12px] font-semibold uppercase tracking-wider text-muted">Nurse intake</span>
                <span className="text-[11.5px] text-muted">{v.intake.sentBy?.split(' ')[0] ?? NURSE.first} · {v.intake.sentAt ? fmtTime(v.intake.sentAt) : ''}</span>
              </div>
              <IntakeSummary intake={v.intake} compact />
            </>
          ) : (
            <>
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[12px] font-semibold uppercase tracking-wider text-muted">Before the call</span>
                <AIBadge>Summary</AIBadge>
              </div>
              <p className="text-[13px] font-medium leading-snug">{v.previsit.complaint}</p>
              {v.previsit.symptoms.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {v.previsit.symptoms.map((s) => <span key={s} className="text-[11.5px] px-2 py-0.5 rounded-md bg-stone-100 text-stone-700">{s}</span>)}
                </div>
              )}
              {v.previsit.reported.length > 0 && (
                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  {v.previsit.reported.map((r) => (
                    <div key={r.label} className="flex items-baseline justify-between gap-2 px-2 py-1 rounded-lg bg-stone-50 text-[12px]">
                      <span className="text-muted">{r.label}</span>
                      <span className={cn('font-semibold tabular-nums', r.flag === 'high' && 'text-rose-600', r.flag === 'low' && 'text-amber-600')}>{r.value}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-2.5 text-[12px] text-muted">Home readings — {nurse ? 'confirm them on the intake video' : `${NURSE.first} confirms them on the intake video`}.</div>
            </>
          )}
          <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted">
            <span className="inline-flex items-center gap-1"><CheckCircle2 className="size-3.5 text-emerald-500" /> Consent signed</span>
            <span className="inline-flex items-center gap-1">{v.previsit.paid ? <CheckCircle2 className="size-3.5 text-emerald-500" /> : <CreditCard className="size-3.5 text-amber-500" />} {v.previsit.paid ? 'Paid' : 'Payment pending'}</span>
          </div>
        </div>
      </div>

      {asking.length > 0 && (
        <div className="px-5 py-2.5 border-t border-line bg-amber-50/60 text-[12.5px] text-amber-900 flex items-center gap-2">
          <UserPlus className="size-3.5 shrink-0" />
          <span className="flex-1 min-w-0 truncate"><b className="font-semibold">{asking[0].name}</b>{asking.length > 1 ? ` and ${asking.length - 1} more` : ''} asked to join · {nurse ? 'decide in Requests to join a call' : `awaiting ${NURSE.first}`}</span>
        </div>
      )}

      <div className="px-5 py-3.5 bg-stone-50/70 border-t border-line flex flex-wrap items-center gap-2 justify-end">
        {deviceIssue && <span className="mr-auto text-[12.5px] text-amber-700 inline-flex items-center gap-1.5"><AlertTriangle className="size-3.5" /> Weak connection — calls adapt to audio-first</span>}
        {!deviceIssue && !nurse && (v.stage === 'waiting-nurse' || v.stage === 'with-nurse') && (
          <span className="mr-auto text-[12.5px] text-muted inline-flex items-center gap-1.5"><Clock className="size-3.5" /> {v.stage === 'with-nurse' ? `${NURSE.first} is taking details and vitals on video` : `Waiting for ${NURSE.first}'s intake video`}</span>
        )}
        {!deviceIssue && nurse && v.stage === 'ready' && (
          <span className="mr-auto text-[12.5px] text-emerald-700 inline-flex items-center gap-1.5"><Send className="size-3.5" /> In {DOCTOR.short}'s queue</span>
        )}
        <Button size="sm" variant="ghost" icon={<UserPlus className="size-4" />} onClick={onInvite}>Invite</Button>
        {v.stage !== 'with-doctor' && (
          <Button size="sm" variant="ghost" loading={nudging} icon={<BellRing className="size-4" />} onClick={nudge}>Message</Button>
        )}
        {nurse ? (
          v.stage === 'waiting-nurse' ? <Button size="sm" variant="dark" icon={<Video className="size-4" />} onClick={onOpen}>Start intake video</Button>
            : v.stage === 'with-nurse' ? <Button size="sm" variant="dark" icon={<Video className="size-4" />} onClick={onOpen}>Resume intake video</Button>
              : <Button size="sm" variant="secondary" icon={<Video className="size-4" />} onClick={onOpen}>{v.stage === 'with-doctor' ? 'Join call' : 'Open call'}</Button>
        ) : (
          v.stage === 'ready' ? <Button size="sm" icon={<Video className="size-4" />} onClick={onOpen}>Admit</Button>
            : v.stage === 'with-doctor' ? <Button size="sm" variant="secondary" icon={<Video className="size-4" />} onClick={onOpen}>Rejoin call</Button>
              : <Button size="sm" variant="secondary" disabled title={`${first} joins your queue after ${NURSE.first} sends the intake`} icon={<HeartPulse className="size-4" />}>With {NURSE.first}</Button>
        )}
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
function DeviceCheckCard() {
  const [level, setLevel] = useState(0)
  const [testing, setTesting] = useState(false)
  const [done, setDone] = useState(false)
  const toast = useToast()
  useEffect(() => {
    const t = setInterval(() => setLevel(0.25 + Math.random() * 0.75), 160)
    return () => clearInterval(t)
  }, [])
  return (
    <Card>
      <CardHeader title="Your devices" subtitle="Checked automatically before every call" icon={<MonitorCheck />} />
      <div className="px-5 pb-5">
        <div className="relative aspect-video rounded-xl overflow-hidden bg-panel">
          <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 35%, color-mix(in oklab, var(--brand) 55%, #0b1d26) 0, #0b1d26 70%)' }} />
          <div className="absolute inset-0 grid place-items-center"><Avatar name="Dr. Ananya Sharma" size={64} className="ring-4 ring-white/10" /></div>
          <span className="absolute left-3 bottom-3 text-[11.5px] text-white/80 bg-black/30 backdrop-blur px-2 py-1 rounded-md">FaceTime HD Camera · 720p</span>
          <span className="absolute right-3 top-3 text-[11px] font-semibold text-white bg-emerald-500/90 px-2 py-0.5 rounded-md">Background blur on</span>
        </div>
        <div className="mt-4 space-y-3 text-[13px]">
          <div className="flex items-center gap-3">
            <Mic className="size-4 text-muted" /><span className="w-24">Microphone</span>
            <div className="flex-1 flex items-end gap-[3px] h-4">
              {Array.from({ length: 18 }).map((_, i) => <span key={i} className={cn('flex-1 rounded-sm transition-all duration-150', i / 18 < level ? 'bg-brand' : 'bg-stone-200')} style={{ height: `${40 + (i % 3) * 20}%` }} />)}
            </div>
          </div>
          <div className="flex items-center gap-3"><Wifi className="size-4 text-muted" /><span className="w-24">Network</span><span className="flex-1 text-muted">42 Mbps down · 18 ms latency</span><Bars n={4} /></div>
          <div className="flex items-center gap-3"><Activity className="size-4 text-muted" /><span className="w-24">Relay</span><span className="flex-1 text-muted">TURN ap-south-1 · Mumbai</span><CheckCircle2 className="size-4 text-emerald-500" /></div>
        </div>
        <Button variant="secondary" className="w-full mt-4" loading={testing} icon={done ? <CheckCircle2 className="size-4 text-emerald-500" /> : <RefreshCw className="size-4" />}
          onClick={async () => { setTesting(true); await new Promise((r) => setTimeout(r, 1400)); setTesting(false); setDone(true); toast.success('All devices ready · HD video available') }}>
          {done ? 'All checks passed' : 'Run full test'}
        </Button>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
function InstantConsultModal({ open, onClose, onStart }: { open: boolean; onClose: () => void; onStart: (id: string) => void }) {
  const toast = useToast()
  const { brand } = useBrand()
  const [q, setQ] = useState('')
  const [pick, setPick] = useState<Patient | null>(null)
  const [reason, setReason] = useState('')
  const [channel, setChannel] = useState<M.InviteChannel>('whatsapp')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  useEffect(() => { if (open) { setQ(''); setPick(null); setReason(''); setSent(null); setChannel('whatsapp') } }, [open])
  // A doctor can start an instant consult only with patients under their care.
  const care = useCareScope()
  const list = PATIENTS.filter((p) => care.canSee(p.id) && (p.name + p.mrn + p.phone).toLowerCase().includes(q.toLowerCase())).slice(0, 6)
  const dest = pick ? (channel === 'email' ? pick.email : pick.phone) : ''
  const link = sent ?? `${brand.domain}/join/mer-…`

  return (
    <Modal open={open} onClose={onClose} size="lg" title="Start an instant consult" subtitle="Invite a patient to a secure video room right now — no appointment needed."
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        {sent ? (
          <Button loading={starting} icon={<Video className="size-4" />} onClick={async () => {
            if (!pick) return
            setStarting(true)
            const a = await api.book({ patientId: pick.id, providerId: 'p1', start: new Date().toISOString(), duration: 20, mode: 'video', reason: reason || 'Instant video consult', service: 'Video consultation', fee: 1500 })
            setStarting(false)
            onClose()
            onStart(a.id)
          }}>Start call now</Button>
        ) : (
          <Button disabled={!pick} loading={sending} icon={<MessageCircle className="size-4" />} onClick={async () => {
            setSending(true)
            const r = await M.sendInvite(channel, dest)
            setSending(false)
            setSent(`${brand.domain}${r.link}`)
            toast.success(`Invite sent via ${channel === 'sms' ? 'SMS' : channel === 'whatsapp' ? 'WhatsApp' : 'email'} to ${pick!.name}`)
          }}>Send invite</Button>
        )}
      </>}>
      <div className="grid md:grid-cols-2 gap-6">
        <div>
          <Input icon={<Search />} placeholder="Search patients, MRN or phone" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="mt-3 space-y-1.5 max-h-[300px] overflow-y-auto scroll-thin">
            {list.map((p) => (
              <button key={p.id} onClick={() => { setPick(p); setSent(null) }} className={cn('w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition cursor-pointer', pick?.id === p.id ? 'border-brand bg-brand-50' : 'border-transparent hover:bg-stone-50')}>
                <Avatar name={p.name} size={34} />
                <span className="flex-1 min-w-0"><span className="block text-[13.5px] font-medium truncate">{p.name}</span><span className="block text-[12px] text-muted truncate">{p.mrn} · {p.age}{p.sex} · {p.conditions[0] ?? 'No conditions'}</span></span>
                {pick?.id === p.id && <CheckCircle2 className="size-4 text-brand" />}
              </button>
            ))}
            {!list.length && <p className="text-[13px] text-muted p-3">No patients match "{q}".</p>}
          </div>
        </div>
        <div className="space-y-4">
          <Field label="Reason for consult"><Input placeholder="e.g. Review of RPM weight alert" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <Field label="Send invite via">
            <Segmented value={channel} onChange={(v) => { setChannel(v); setSent(null) }} options={[
              { id: 'whatsapp', label: <><MessageCircle className="size-3.5" /> WhatsApp</> },
              { id: 'sms', label: <><Smartphone className="size-3.5" /> SMS</> },
              { id: 'email', label: <><Mail className="size-3.5" /> Email</> },
            ]} />
          </Field>
          <div className="rounded-2xl border border-line bg-stone-50 p-4">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">Message preview</div>
            <p className="mt-2 text-[13px] leading-relaxed">
              {pick ? <>Namaste {pick.name.split(' ')[0]}, Dr. Ananya Sharma from {brand.short} is ready to see you on a secure video call. Tap to join: <span className="text-brand font-medium">{link}</span></> : <span className="text-muted">Select a patient to preview the invite.</span>}
            </p>
            {pick && <div className="mt-2 text-[12px] text-muted">To {dest}</div>}
          </div>
          {sent && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 animate-fade-up">
              <CheckCircle2 className="size-4 text-emerald-600" />
              <span className="flex-1 text-[13px] text-emerald-800 truncate">{sent}</span>
              <Button size="sm" variant="secondary" icon={<Copy className="size-3.5" />} onClick={async () => { await copy('https://' + sent); toast.success('Join link copied') }}>Copy</Button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
