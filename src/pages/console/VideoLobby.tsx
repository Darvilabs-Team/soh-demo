import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity, BellRing, Camera, CheckCircle2, ClipboardCheck, Clock, Copy, ExternalLink, HeartPulse, Link2, Mail, MessageCircle, Mic,
  MonitorCheck, RefreshCw, Search, ShieldCheck, Smartphone, Sparkles, Stethoscope, UserPlus, Users, Video, Wifi, Zap, AlertTriangle, ArrowRight, CreditCard,
} from '../../components/icons'
import {
  AIBadge, Avatar, Badge, Button, Card, CardHeader, Checkbox, EmptyState, Field, Input, Modal, PageHeader, Segmented, Select, Skeleton,
  SkeletonRows, Stat, StatusBadge, Textarea, Toggle,
} from '../../components/ui'
import { api } from '../../lib/api'
import { PATIENTS, type Appointment, type Patient } from '../../lib/data'
import { useAsync, useBrand, useSession, useToast } from '../../lib/hooks'
import { cn, fmtTime } from '../../lib/utils'
import * as M from '../../lib/mock/clinical'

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

export default function VideoLobby() {
  const { role } = useSession()
  const nurse = role === 'team'
  const nav = useNavigate()
  const toast = useToast()
  const appts = useAsync(() => api.appointments({ providerId: 'p1' }))
  const room = useAsync(() => M.waitingRoom())
  const [scribe, setScribe] = useState(true)
  const [instant, setInstant] = useState(false)
  const [guest, setGuest] = useState(false)
  const [vitalsFor, setVitalsFor] = useState<M.WaitingEntry | null>(null)

  const today = useMemo(() => {
    const d = new Date().toDateString()
    return (appts.data ?? []).filter((a) => a.mode === 'video' && new Date(a.start).toDateString() === d)
  }, [appts.data])

  const now = useNow()
  const waiting = room.data ?? []
  const avgWait = waiting.length ? waiting.reduce((s, w) => s + (now - new Date(w.joinedAt).getTime()) / 1000, 0) / waiting.length : 0
  const needVitals = waiting.filter((w) => !w.vitalsRecorded).length

  const updateEntry = (e?: M.WaitingEntry) => e && room.setData((d) => d?.map((x) => (x.appointmentId === e.appointmentId ? e : x)))

  return (
    <div>
      <PageHeader
        eyebrow="Virtual care"
        title={nurse ? 'Video intake & waiting room' : 'Video consults'}
        subtitle={nurse
          ? 'Check patients in, run device checks and record vitals before handing them to Dr. Ananya Sharma.'
          : 'Your virtual waiting room, today\'s video schedule and instant consults — with AI Scribe ready in every call.'}
        actions={<>
          <Button variant="secondary" icon={<UserPlus className="size-4" />} onClick={() => setGuest(true)}>Invite guest</Button>
          <Button icon={<Zap className="size-4" />} onClick={() => setInstant(true)}>Start instant consult</Button>
        </>}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-up">
        <Stat label="Video calls today" value={appts.loading ? <Skeleton className="h-8 w-12" /> : today.length} icon={<Video />} hint={`${waiting.length} in waiting room · ${Math.max(0, today.filter((a) => a.status !== 'completed').length - waiting.length)} upcoming`} />
        <Stat label="Average wait" value={room.loading ? <Skeleton className="h-8 w-16" /> : mmss(avgWait)} icon={<Clock />} tone="warning" delta={{ value: '38% vs last week', up: false, good: true }} />
        <Stat label="Connection quality" value="98.4%" icon={<Wifi />} tone="success" hint="HD 720p · TURN ap-south-1" />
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
      </div>

      {nurse && (
        <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 animate-fade-up">
          <span className="size-10 rounded-xl bg-amber-100 text-amber-700 grid place-items-center shrink-0"><ClipboardCheck className="size-5" /></span>
          <div className="flex-1">
            <div className="font-semibold text-[14.5px] text-amber-900">Pre-call intake · {needVitals} {needVitals === 1 ? 'patient needs' : 'patients need'} vitals</div>
            <div className="text-[13px] text-amber-800">Record vitals and confirm device checks, then hand off — Dr. Sharma sees your intake in the call side panel.</div>
          </div>
          {waiting.find((w) => !w.vitalsRecorded) && (
            <Button variant="dark" icon={<Stethoscope className="size-4" />} onClick={() => setVitalsFor(waiting.find((w) => !w.vitalsRecorded)!)}>Start next intake</Button>
          )}
        </div>
      )}

      <div className="mt-6 grid lg:grid-cols-12 gap-6">
        {/* Waiting room */}
        <div className="lg:col-span-7 space-y-4 animate-fade-up">
          <div className="relative overflow-hidden rounded-2xl bg-panel text-white p-5 sm:p-6">
            <div className="absolute inset-0 grain opacity-90 pointer-events-none" />
            <div className="relative flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/60">
                  <span className="relative flex size-2"><span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-70" /><span className="relative size-2 rounded-full bg-emerald-400" /></span>
                  Live waiting room
                </div>
                <div className="mt-2 font-display text-[28px] leading-none">{room.loading ? '—' : waiting.length} {waiting.length === 1 ? 'patient' : 'patients'} waiting</div>
              </div>
              <div className="flex items-center gap-2 text-[12.5px] text-white/60">
                <ShieldCheck className="size-4 text-emerald-400" /> End-to-end encrypted · identity verified
              </div>
            </div>
          </div>

          {room.loading && <Card><SkeletonRows rows={3} /></Card>}
          {!room.loading && !waiting.length && (
            <Card><EmptyState icon={<Users />} title="No one is waiting" body="Patients appear here the moment they open their join link and pass the device check." /></Card>
          )}
          {waiting.map((w) => (
            <WaitingCard key={w.appointmentId} w={w} now={now} nurse={nurse} appt={(appts.data ?? []).find((a) => a.id === w.appointmentId)}
              onAdmit={() => nav(`/app/video/${w.appointmentId}`)}
              onVitals={() => setVitalsFor(w)}
              onUpdate={updateEntry}
            />
          ))}
        </div>

        {/* Schedule + device check */}
        <div className="lg:col-span-5 space-y-6 animate-fade-up">
          <Card>
            <CardHeader title="Today's video schedule" subtitle="Dr. Ananya Sharma · Cardiology" icon={<Video />} action={<Button size="sm" variant="ghost" onClick={() => nav('/app/schedule')}>Full schedule</Button>} />
            {appts.loading ? <SkeletonRows rows={3} /> : today.length ? (
              <div className="px-5 pb-5">
                <ol className="relative border-l border-line ml-2 space-y-4">
                  {today.map((a) => {
                    const p = patientOf(a.patientId)!
                    const inRoom = waiting.some((w) => w.appointmentId === a.id)
                    return (
                      <li key={a.id} className="pl-5 relative">
                        <span className={cn('absolute -left-[5px] top-2 size-2.5 rounded-full ring-4 ring-surface', inRoom ? 'bg-emerald-500' : a.status === 'completed' ? 'bg-stone-300' : 'bg-brand')} />
                        <div className="flex items-center gap-3 p-3 rounded-xl border border-line hover:border-stone-300 hover:shadow-card transition">
                          <Avatar name={p.name} size={36} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[13.5px] font-semibold truncate">{p.name}</span>
                              <span className="text-[12px] text-muted tabular-nums">{fmtTime(a.start)}</span>
                            </div>
                            <div className="text-[12.5px] text-muted truncate">{a.reason}</div>
                          </div>
                          {inRoom ? <Badge tone="success" dot>In room</Badge> : <StatusBadge status={a.status} />}
                        </div>
                      </li>
                    )
                  })}
                </ol>
              </div>
            ) : <EmptyState icon={<Video />} title="No video consults today" body="Start an instant consult or share your booking link." />}
          </Card>
          <DeviceCheckCard />
        </div>
      </div>

      <InstantConsultModal open={instant} onClose={() => setInstant(false)} onStart={(id) => nav(`/app/video/${id}`)} />
      <GuestInviteModal open={guest} onClose={() => setGuest(false)} />
      <VitalsModal entry={vitalsFor} onClose={() => setVitalsFor(null)} onSaved={(e) => { updateEntry(e); setVitalsFor(null) }} />
    </div>
  )
}

// ---------------------------------------------------------------------------
const checkIcon = (s: M.CheckState) =>
  s === 'ok' ? <CheckCircle2 className="size-4 text-emerald-500" /> : s === 'warn' ? <AlertTriangle className="size-4 text-amber-500" /> : <AlertTriangle className="size-4 text-rose-500" />

function Bars({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-end gap-[2px] h-3.5', className)}>
      {[1, 2, 3, 4].map((i) => <span key={i} className={cn('w-[3px] rounded-sm', i <= n ? (n <= 2 ? 'bg-amber-500' : 'bg-emerald-500') : 'bg-stone-200')} style={{ height: `${i * 25}%` }} />)}
    </span>
  )
}

function WaitingCard({ w, now, nurse, appt, onAdmit, onVitals, onUpdate }: { w: M.WaitingEntry; now: number; nurse: boolean; appt?: Appointment; onAdmit: () => void; onVitals: () => void; onUpdate: (e?: M.WaitingEntry) => void }) {
  const p = patientOf(w.patientId)!
  const toast = useToast()
  const [checking, setChecking] = useState(false)
  const [nudging, setNudging] = useState(false)
  const secs = (now - new Date(w.joinedAt).getTime()) / 1000
  const long = secs > 300
  const deviceIssue = w.device.mic !== 'ok' || w.device.network !== 'ok'

  return (
    <Card className={cn('overflow-hidden', nurse && !w.vitalsRecorded && 'ring-2 ring-amber-200')}>
      <div className="p-5 flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className="relative">
            <Avatar name={p.name} size={48} />
            <span className="absolute -bottom-0.5 -right-0.5 size-4 rounded-full bg-emerald-500 ring-2 ring-surface" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[15px]">{p.name}</span>
              <span className="text-[12.5px] text-muted">{p.age}{p.sex} · {p.mrn}</span>
              {p.risk === 'high' && <Badge tone="danger">High risk</Badge>}
            </div>
            <div className="text-[13px] text-muted mt-0.5">{appt ? `${fmtTime(appt.start)} · ${appt.service}` : 'Video consultation'} · {w.intake.language}</div>
            {w.intake.companion && <div className="text-[12.5px] text-muted mt-0.5 flex items-center gap-1.5"><Users className="size-3.5" /> With {w.intake.companion}</div>}
          </div>
        </div>
        <div className={cn('shrink-0 flex sm:flex-col items-center sm:items-end gap-2 sm:gap-0.5', long ? 'text-amber-600' : 'text-ink')}>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Waiting</span>
          <span className="font-semibold text-[22px] tabular-nums leading-none">{mmss(secs)}</span>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-px bg-line border-t border-line">
        <div className="bg-surface p-4">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[12px] font-semibold uppercase tracking-wider text-muted">Device check</span>
            <button className="text-[12px] text-brand font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50" disabled={checking}
              onClick={async () => { setChecking(true); onUpdate(await M.rerunDeviceCheck(w.appointmentId)); setChecking(false); toast.success(`Device check re-run for ${p.name.split(' ')[0]}`) }}>
              <RefreshCw className={cn('size-3.5', checking && 'animate-spin')} /> Re-run
            </button>
          </div>
          <ul className="space-y-2 text-[13px]">
            <li className="flex items-center gap-2"><Camera className="size-4 text-muted" /> <span className="flex-1">Camera</span> {checkIcon(w.device.camera)}</li>
            <li className="flex items-center gap-2"><Mic className="size-4 text-muted" /> <span className="flex-1">Microphone</span> {w.device.mic === 'warn' && <span className="text-[12px] text-amber-600">low input</span>} {checkIcon(w.device.mic)}</li>
            <li className="flex items-center gap-2"><Wifi className="size-4 text-muted" /> <span className="flex-1">Network · {w.device.bandwidth}</span> <Bars n={w.device.networkBars} /></li>
            <li className="flex items-center gap-2"><Smartphone className="size-4 text-muted" /> <span className="flex-1 text-muted">{w.device.browser}</span></li>
          </ul>
        </div>
        <div className="bg-surface p-4">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[12px] font-semibold uppercase tracking-wider text-muted">Pre-visit intake</span>
            <AIBadge>Summary</AIBadge>
          </div>
          <p className="text-[13px] font-medium leading-snug">{w.intake.complaint}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {w.intake.symptoms.map((s) => <span key={s} className="text-[11.5px] px-2 py-0.5 rounded-md bg-stone-100 text-stone-700">{s}</span>)}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-1.5">
            {w.intake.reported.map((r) => (
              <div key={r.label} className="flex items-baseline justify-between gap-2 px-2 py-1 rounded-lg bg-stone-50 text-[12px]">
                <span className="text-muted">{r.label}</span>
                <span className={cn('font-semibold tabular-nums', r.flag === 'high' && 'text-rose-600', r.flag === 'low' && 'text-amber-600')}>{r.value}</span>
              </div>
            ))}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted">
            <span className="inline-flex items-center gap-1"><CheckCircle2 className="size-3.5 text-emerald-500" /> Consent signed</span>
            <span className="inline-flex items-center gap-1">{w.intake.paid ? <CheckCircle2 className="size-3.5 text-emerald-500" /> : <CreditCard className="size-3.5 text-amber-500" />} {w.intake.paid ? 'Paid' : 'Payment pending'}</span>
            {w.vitalsRecorded && <span className="inline-flex items-center gap-1 text-emerald-700"><HeartPulse className="size-3.5" /> Nurse vitals recorded</span>}
          </div>
        </div>
      </div>

      <div className="px-5 py-3.5 bg-stone-50/70 border-t border-line flex flex-wrap items-center gap-2 justify-end">
        {deviceIssue && <span className="mr-auto text-[12.5px] text-amber-700 inline-flex items-center gap-1.5"><AlertTriangle className="size-3.5" /> Weak connection — call will auto-adapt to audio-first</span>}
        <Button size="sm" variant="ghost" loading={nudging} icon={<BellRing className="size-4" />}
          onClick={async () => { setNudging(true); await M.nudgePatient(w.appointmentId); setNudging(false); toast.info(`"The doctor will be with you shortly" sent to ${p.name.split(' ')[0]}`) }}>Message patient</Button>
        {nurse ? (
          w.vitalsRecorded
            ? <Button size="sm" icon={<ArrowRight className="size-4" />} onClick={() => toast.success(`${p.name.split(' ')[0]} handed off — Dr. Sharma notified`)}>Hand off to Dr. Sharma</Button>
            : <Button size="sm" variant="dark" icon={<Stethoscope className="size-4" />} onClick={onVitals}>Record vitals</Button>
        ) : (
          <>
            {!w.vitalsRecorded && <Button size="sm" variant="secondary" icon={<Stethoscope className="size-4" />} onClick={onVitals}>Add vitals</Button>}
            <Button size="sm" icon={<Video className="size-4" />} onClick={onAdmit}>Admit</Button>
          </>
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
  const list = PATIENTS.filter((p) => (p.name + p.mrn + p.phone).toLowerCase().includes(q.toLowerCase())).slice(0, 6)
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

// ---------------------------------------------------------------------------
function GuestInviteModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const { brand } = useBrand()
  const [name, setName] = useState('Dr. Nikhil Batra')
  const [contact, setContact] = useState('nikhil.batra@meridian.health')
  const [expiry, setExpiry] = useState('2h')
  const [perm, setPerm] = useState({ screen: true, chat: true, chart: false })
  const [loading, setLoading] = useState(false)
  const [link, setLink] = useState<{ code: string; pin: string } | null>(null)
  const nav = useNavigate()
  useEffect(() => { if (open) setLink(null) }, [open])
  const url = link ? `${brand.domain}/join/${link.code}` : ''

  return (
    <Modal open={open} onClose={onClose} title="Invite a guest" subtitle="External specialists, interpreters or family join from a time-limited link — no account needed."
      footer={link ? <>
        <Button variant="ghost" icon={<ExternalLink className="size-4" />} onClick={() => { onClose(); nav(`/join/${link.code}`) }}>Preview guest view</Button>
        <Button onClick={onClose}>Done</Button>
      </> : <>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button loading={loading} disabled={!name.trim()} icon={<Link2 className="size-4" />} onClick={async () => {
          setLoading(true)
          setLink(await M.createGuestLink({ name, expiry }))
          setLoading(false)
          toast.success(`Guest link created for ${name}`)
        }}>Generate link</Button>
      </>}>
      {link ? (
        <div className="space-y-4 animate-fade-up">
          <div className="rounded-2xl bg-panel text-white p-5 relative overflow-hidden">
            <div className="absolute inset-0 grain opacity-80" />
            <div className="relative">
              <div className="text-[12px] uppercase tracking-[0.14em] text-white/50 font-semibold">Guest link · expires in {expiry === '30m' ? '30 minutes' : expiry === '2h' ? '2 hours' : '24 hours'}</div>
              <div className="mt-2 font-mono text-[17px] break-all">{url}</div>
              <div className="mt-3 flex items-center gap-4 text-[13px] text-white/70"><span>PIN <span className="font-mono font-semibold text-white tracking-widest">{link.pin}</span></span><span>For {name}</span></div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<Copy className="size-4" />} onClick={async () => { await copy('https://' + url); toast.success('Guest link copied') }}>Copy link</Button>
            <Button variant="secondary" icon={<Mail className="size-4" />} onClick={() => toast.success(`Link emailed to ${contact}`)}>Email link</Button>
            <Button variant="secondary" icon={<MessageCircle className="size-4" />} onClick={() => toast.success('Link sent on WhatsApp')}>WhatsApp</Button>
          </div>
          <p className="text-[12.5px] text-muted flex items-center gap-1.5"><ShieldCheck className="size-4 text-emerald-600" /> Guest waits in the lobby until you admit them. Access is logged to the audit trail.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {M.GUEST_DIRECTORY.map((g) => (
              <button key={g.name} onClick={() => setName(g.name)} className={cn('text-[12.5px] px-2.5 h-8 rounded-lg border transition cursor-pointer', name === g.name ? 'border-brand bg-brand-50 text-brand-700' : 'border-line hover:bg-stone-50')}>{g.name}</button>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Guest name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="Email or phone"><Input value={contact} onChange={(e) => setContact(e.target.value)} /></Field>
          </div>
          <Field label="Link expires">
            <Select value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              <option value="30m">30 minutes</option><option value="2h">2 hours</option><option value="24h">24 hours</option>
            </Select>
          </Field>
          <div className="space-y-2.5 p-4 rounded-2xl border border-line">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">Guest permissions</div>
            <Checkbox checked={perm.screen} onChange={(v) => setPerm({ ...perm, screen: v })} label="View shared screen & images" />
            <Checkbox checked={perm.chat} onChange={(v) => setPerm({ ...perm, chat: v })} label="In-call chat" />
            <Checkbox checked={perm.chart} onChange={(v) => setPerm({ ...perm, chart: v })} label="Read-only access to the patient summary" />
          </div>
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
function VitalsModal({ entry, onClose, onSaved }: { entry: M.WaitingEntry | null; onClose: () => void; onSaved: (e?: M.WaitingEntry) => void }) {
  const toast = useToast()
  const [v, setV] = useState({ bp: '', hr: '', spo2: '', weight: '', temp: '', notes: '' })
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!entry) return
    const g = (l: string) => entry.intake.reported.find((r) => r.label === l)?.value ?? ''
    setV({ bp: g('BP'), hr: g('HR').replace(/[^\d]/g, '').slice(0, 3), spo2: g('SpO₂').replace('%', ''), weight: g('Weight').replace(' kg', ''), temp: '36.8', notes: '' })
  }, [entry])
  const p = entry ? patientOf(entry.patientId) : undefined
  const valid = /^\d{2,3}\/\d{2,3}$/.test(v.bp) && !!v.hr
  return (
    <Modal open={!!entry} onClose={onClose} title={`Pre-call intake · ${p?.name ?? ''}`} subtitle="Readings are pre-filled from the patient's RPM devices — confirm on camera before saving."
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button disabled={!valid} loading={saving} icon={<CheckCircle2 className="size-4" />} onClick={async () => {
          if (!entry) return
          setSaving(true)
          const e = await M.recordVitals(entry.appointmentId, { bp: v.bp, hr: `${v.hr} bpm`, spo2: v.spo2 ? `${v.spo2}%` : '', weight: v.weight ? `${v.weight} kg` : '', temp: v.temp ? `${v.temp} °C` : '' })
          setSaving(false)
          toast.success('Vitals recorded to chart · patient ready for doctor')
          onSaved(e)
        }}>Save & mark ready</Button>
      </>}>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <Field label="Blood pressure" hint="mmHg"><Input value={v.bp} placeholder="120/80" onChange={(e) => setV({ ...v, bp: e.target.value })} /></Field>
        <Field label="Heart rate" hint="bpm"><Input value={v.hr} inputMode="numeric" onChange={(e) => setV({ ...v, hr: e.target.value })} /></Field>
        <Field label="SpO₂" hint="%"><Input value={v.spo2} inputMode="numeric" onChange={(e) => setV({ ...v, spo2: e.target.value })} /></Field>
        <Field label="Weight" hint="kg"><Input value={v.weight} inputMode="decimal" onChange={(e) => setV({ ...v, weight: e.target.value })} /></Field>
        <Field label="Temperature" hint="°C"><Input value={v.temp} inputMode="decimal" onChange={(e) => setV({ ...v, temp: e.target.value })} /></Field>
      </div>
      <Field label="Intake notes for the doctor" className="mt-4"><Textarea placeholder="e.g. Pitting edema visible on camera, patient using two pillows" value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
      {!valid && v.bp && <p className="mt-2 text-[12.5px] text-rose-600">Enter blood pressure as systolic/diastolic, e.g. 128/80.</p>}
    </Modal>
  )
}
