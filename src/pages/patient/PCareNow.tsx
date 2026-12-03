import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BadgeCheck, Check, CheckCircle2, Clock, CreditCard, Headphones, Languages, Lightbulb, Moon, Phone, Pill, Send, ShieldCheck,
  Smartphone, Sparkles, Star, Stethoscope, UserPlus, Users, Video, Wallet, X, Zap,
} from '../../components/icons'
import { Avatar, Badge, Button, Card, Field, Input, Modal, PageHeader, Textarea } from '../../components/ui'
import { PortalHero, usePortalMember, type Member } from '../../components/PatientShell'
import { useAction, useAsync, useToast } from '../../lib/hooks'
import { cn, money } from '../../lib/utils'
import { PROVIDERS } from '../../lib/data'
import { membershipBenefit, pidOf } from '../../lib/mock/portal1'
import { inviteToCall } from '../../lib/mock/videoVisits'
import {
  CARE_NOW_REASONS, CARE_NOW_SPECIALTIES, MEMBER_PHONES, careNowStatus, createInstantVisit, leaveQueue, payInstantVisit, sendCallInvite, type CareNowSpecialty,
} from '../../lib/mock/portal3'

const PAY: { id: string; label: string; sub: string; icon: ReactNode }[] = [
  { id: 'card', label: 'Credit / debit card', sub: 'Visa •• 4021 saved', icon: <CreditCard className="size-4" /> },
  { id: 'esewa', label: 'eSewa', sub: 'Mobile wallet', icon: <Wallet className="size-4" /> },
  { id: 'khalti', label: 'Khalti', sub: 'Mobile wallet', icon: <Smartphone className="size-4" /> },
  { id: 'upi', label: 'UPI', sub: 'GPay, PhonePe, Paytm', icon: <Smartphone className="size-4" /> },
]
const first = (n: string) => n.split(' ')[0]
const isNight = () => { const h = new Date().getHours(); return h >= 21 || h < 7 }

type Phase = 'request' | 'queue' | 'matched'
type Invitee = { id: string; name: string; phone: string; role: string; status: 'invited' | 'ready' }
type Paid = { ref: string; amount: number; method: string }

export default function PCareNow() {
  const { member, members, isFamilyManager } = usePortalMember()
  const nav = useNavigate()
  const [phase, setPhase] = useState<Phase>('request')
  const [whoId, setWhoId] = useState(member.id)
  const [reasons, setReasons] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [specId, setSpecId] = useState('gp')
  const [pay, setPay] = useState('card')
  const [paid, setPaid] = useState<Paid | null>(null)
  const [invitees, setInvitees] = useState<Invitee[]>([])
  useEffect(() => setWhoId(member.id), [member.id])

  const who = members.find((m) => m.id === whoId) ?? member
  const spec = CARE_NOW_SPECIALTIES.find((s) => s.id === specId)!
  const benefit = membershipBenefit(who.id)
  const discount = Math.round((spec.fee * benefit.pct) / 100)
  const total = spec.fee - discount
  const reasonText = [reasons.join(', '), note.trim()].filter(Boolean).join(' — ')

  const [payNow, paying] = useAction(() => payInstantVisit({ memberId: who.id, specialtyId: spec.id, amount: total, method: pay }), { success: () => `${money(total)} paid · finding a doctor for ${who.relation === 'Self' ? 'you' : first(who.name)}` })

  if (phase === 'queue' && paid)
    return <Queue who={who} spec={spec} paid={paid} reason={reasonText} invitees={invitees} setInvitees={setInvitees} members={members} onMatched={() => setPhase('matched')} onLeave={() => { setPhase('request'); setPaid(null) }} />
  if (phase === 'matched' && paid)
    return <Matched who={who} spec={spec} reason={reasonText} invitees={invitees} onJoin={async () => {
      try {
        const a = await createInstantVisit({ patientId: pidOf(who), specialtyId: spec.id, reason: reasonText || 'Instant consultation', fee: total })
        // People invited while queueing still wait for the visit nurse's approval.
        const inviter = isFamilyManager ? { name: 'Kamala Shrestha', role: 'family' as const } : { name: who.name, role: 'patient' as const }
        await Promise.all(invitees.map((i) => inviteToCall({ appointmentId: a.id, name: i.name, relation: i.role, contact: i.phone, invitedBy: inviter })))
        nav(`/portal/consult/${a.id}`)
      } catch { nav('/portal/consult/a2') }
    }} />

  return (
    <div>
      <PageHeader
        eyebrow={<span className="inline-flex items-center gap-1.5"><Zap className="size-3.5" />Instant video consultation</span>}
        title="See a doctor now"
        subtitle="No appointment needed. Tell us what’s wrong, and a Meridian doctor joins you on video in minutes — day or night."
        actions={<>
          <Badge tone="success" dot className="h-7 px-2.5">Available 24×7</Badge>
          <Button variant="secondary" size="sm" icon={<Phone className="size-4 text-rose-600" />} onClick={() => { window.location.href = 'tel:102' }}>Emergency? Call 102</Button>
        </>} />

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-6 items-start">
        <div className="space-y-5 min-w-0">
          {/* 1 · Who */}
          <Section n={1} title="Who is this consultation for?" delay={0}>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {members.map((m) => (
                <button key={m.id} onClick={() => setWhoId(m.id)} className={cn('flex items-center gap-2.5 p-3 rounded-2xl border-2 text-left transition cursor-pointer', whoId === m.id ? 'border-brand bg-brand-50/60' : 'border-line hover:border-stone-300')}>
                  <Avatar name={m.name} size={34} />
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-medium truncate">{m.relation === 'Self' ? 'Myself' : first(m.name)}</span>
                    <span className="block text-[11.5px] text-muted truncate">{m.relation} · {m.age} yrs</span>
                  </span>
                </button>
              ))}
            </div>
            {who.relation !== 'Self' && <p className="mt-3 text-[12.5px] text-muted flex gap-1.5"><ShieldCheck className="size-3.5 shrink-0 mt-0.5 text-emerald-600" />You’ll join as {first(who.name)}’s carer. {first(who.name)} should be with you for the call.</p>}
          </Section>

          {/* 2 · Reason */}
          <Section n={2} title="What’s bothering you?" hint="Pick any that apply, then add a line in your own words." delay={60}>
            <div className="flex flex-wrap gap-2">
              {CARE_NOW_REASONS.map((r) => {
                const on = reasons.includes(r)
                return (
                  <button key={r} onClick={() => setReasons((x) => (on ? x.filter((y) => y !== r) : [...x, r]))} className={cn('h-9 px-3.5 rounded-full border-2 text-[13px] font-medium transition cursor-pointer active:scale-95', on ? 'bg-brand border-brand text-white' : 'border-line bg-surface hover:border-stone-300')}>
                    {on && <Check className="inline size-3.5 mr-1 -mt-0.5" strokeWidth={3} />}{r}
                  </button>
                )
              })}
            </div>
            <Textarea className="mt-3 min-h-[76px]" maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Fever since yesterday evening, 101°F this morning, mild body ache" />
            <div className="mt-1 flex items-center justify-between text-[11.5px] text-muted">
              <span className="inline-flex items-center gap-1"><Languages className="size-3.5" />Write in English, नेपाली or हिन्दी</span>
              <span className="tabular-nums">{note.length}/280</span>
            </div>
          </Section>

          {/* 3 · Specialty */}
          <Section n={3} title="Choose a doctor type" hint="Not sure? A general physician can help with most things and refer you if needed." delay={120}>
            <div className="grid sm:grid-cols-2 gap-2">
              {CARE_NOW_SPECIALTIES.map((s) => (
                <button key={s.id} onClick={() => setSpecId(s.id)} className={cn('p-3.5 rounded-2xl border-2 text-left transition cursor-pointer', specId === s.id ? 'border-brand bg-brand-50/60' : 'border-line hover:border-stone-300')}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[14px]">{s.label}</span>
                    {s.id === 'gp' ? <Badge tone="brand" className="h-5 text-[11px]">Recommended</Badge> : <span className="text-[12.5px] font-medium tabular-nums text-muted">{money(s.fee)}</span>}
                  </div>
                  <div className="text-[12px] text-muted mt-0.5 leading-snug">{s.sub}</div>
                  <div className="mt-2.5 flex items-center gap-3 text-[12px]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700"><span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />{s.online.length} online</span>
                    <span className="inline-flex items-center gap-1 text-muted"><Clock className="size-3.5" />~{s.wait} min</span>
                  </div>
                </button>
              ))}
            </div>
          </Section>
        </div>

        {/* Summary & pay */}
        <aside className="lg:sticky lg:top-32 space-y-4">
          <Card className="overflow-hidden animate-fade-up" style={{ animationDelay: '80ms' }}>
            <LiveStatus spec={spec} />
            <div className="p-5 space-y-4">
              <div className="space-y-2 text-[13.5px]">
                <Row label="Patient" value={`${who.name}${who.relation !== 'Self' ? ` (${who.relation.toLowerCase()})` : ''}`} />
                <Row label="Doctor" value={spec.label} />
                <Row label="Visit" value="Video · up to 15 min" />
              </div>
              <div className="space-y-2 text-[13.5px] pt-3 border-t border-line">
                <Row label="Consultation fee" value={money(spec.fee)} />
                {discount > 0 && (
                  <div key={who.id + spec.id} className="flex items-center justify-between text-emerald-700 animate-fade-up">
                    <span className="inline-flex items-center gap-1.5"><Sparkles className="size-3.5" />{benefit.plan} benefit ({benefit.pct}%)</span>
                    <span className="tabular-nums font-medium">− {money(discount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-line"><span className="font-semibold">Total</span><span className="font-display text-[24px] font-semibold tabular-nums">{money(total)}</span></div>
                {discount > 0 && <p className="text-[11.5px] text-muted">Membership benefit applied automatically.</p>}
              </div>
              <div>
                <div className="text-[13px] font-medium text-ink/80 mb-2">Payment method</div>
                <div className="space-y-1.5">
                  {PAY.map((m) => (
                    <button key={m.id} onClick={() => setPay(m.id)} className={cn('w-full flex items-center gap-3 h-12 px-3 rounded-xl border-2 text-left transition cursor-pointer', pay === m.id ? 'border-brand bg-brand-50/50' : 'border-line hover:border-stone-300')}>
                      <span className={cn('size-8 rounded-lg grid place-items-center', pay === m.id ? 'bg-brand text-white' : 'bg-stone-100 text-ink/70')}>{m.icon}</span>
                      <span className="flex-1"><span className="block text-[13.5px] font-medium leading-tight">{m.label}</span><span className="block text-[11.5px] text-muted">{m.sub}</span></span>
                      <span className={cn('size-4 rounded-full border-2', pay === m.id ? 'border-brand bg-brand ring-2 ring-inset ring-white' : 'border-stone-300')} />
                    </button>
                  ))}
                </div>
              </div>
              <Button size="lg" className="w-full" loading={paying} disabled={!reasonText} icon={<ShieldCheck className="size-4" />}
                onClick={async () => { const r = await payNow(); setPaid({ ref: r.ref, amount: total, method: PAY.find((p) => p.id === pay)!.label }); setPhase('queue'); window.scrollTo({ top: 0 }) }}>
                Pay {money(total)} & find a doctor
              </Button>
              {!reasonText && <p className="text-[12px] text-muted text-center -mt-2">Tell us what’s bothering you to continue.</p>}
              <ul className="space-y-1.5 text-[12px] text-muted">
                <li className="flex gap-1.5"><Check className="size-3.5 shrink-0 mt-0.5 text-emerald-600" />Full refund if we can’t connect you within 20 minutes</li>
                <li className="flex gap-1.5"><Check className="size-3.5 shrink-0 mt-0.5 text-emerald-600" />Prescription & visit notes saved to your records</li>
              </ul>
            </div>
          </Card>
          <Card className="p-4 flex gap-3 animate-fade-up" style={{ animationDelay: '140ms' }}>
            <span className="size-9 rounded-xl bg-panel text-white grid place-items-center shrink-0"><Moon className="size-4" /></span>
            <div className="text-[12.5px]">
              <div className="font-semibold text-[13.5px]">Available 24×7, including nights & holidays</div>
              <p className="text-muted mt-0.5 leading-relaxed">{isNight() ? 'It’s night-time — on-call doctors are online now. Waits may be a few minutes longer than usual.' : 'On-call doctors cover nights and public holidays, so you can get care any time.'}</p>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  )
}

function Section({ n, title, hint, delay, children }: { n: number; title: string; hint?: string; delay: number; children: ReactNode }) {
  return (
    <Card className="p-5 md:p-6 animate-fade-up" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-start gap-3 mb-4">
        <span className="size-7 rounded-full bg-panel text-white text-[12.5px] font-semibold grid place-items-center shrink-0">{n}</span>
        <div>
          <h2 className="font-semibold text-[15.5px] tracking-tight">{title}</h2>
          {hint && <p className="text-[13px] text-muted mt-0.5">{hint}</p>}
        </div>
      </div>
      {children}
    </Card>
  )
}
function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex items-start justify-between gap-4"><span className="text-muted shrink-0">{label}</span><span className="font-medium text-right min-w-0">{value}</span></div>
}

/** Live doctors-online strip with a gently fluctuating wait estimate. */
function LiveStatus({ spec }: { spec: CareNowSpecialty }) {
  const { data, loading } = useAsync(() => careNowStatus(spec.id), [spec.id])
  const [jitter, setJitter] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setJitter(Math.round(Math.random() * 2 - 1)), 5000)
    return () => clearInterval(t)
  }, [])
  const wait = Math.max(2, (data?.wait ?? spec.wait) + jitter)
  return (
    <div className="bg-panel text-white grain relative px-5 py-4">
      {loading || !data ? (
        <div className="space-y-2"><div className="h-4 w-2/3 rounded bg-white/10" /><div className="h-7 w-1/3 rounded bg-white/10" /></div>
      ) : (
        <div className="relative flex items-center justify-between gap-4">
          <div>
            <div className="text-[12.5px] font-medium text-emerald-300 inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-emerald-400 animate-pulse" />{data.online} doctors online now</div>
            <div className="mt-1 flex items-baseline gap-1.5"><span className="text-[12px] text-white/60">Est. wait</span><span key={wait} className="font-display text-[26px] font-semibold tabular-nums animate-fade-up">~{wait} min</span></div>
          </div>
          <div className="flex -space-x-2">{data.doctors.slice(0, 4).map((d) => <Avatar key={d} name={d} size={34} ring className="ring-panel" />)}</div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Live queue
// ---------------------------------------------------------------------------
function Queue({ who, spec, paid, reason, invitees, setInvitees, members, onMatched, onLeave }: {
  who: Member; spec: CareNowSpecialty; paid: Paid; reason: string; invitees: Invitee[]; setInvitees: (f: (x: Invitee[]) => Invitee[]) => void; members: Member[]; onMatched: () => void; onLeave: () => void
}) {
  const toast = useToast()
  const [pos, setPos] = useState(spec.queue)
  const [connecting, setConnecting] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [leave, leaving] = useAction(() => leaveQueue(paid.ref))

  useEffect(() => {
    const t = setInterval(() => setElapsed((e) => e + 1), 1000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    if (pos > 0) { const t = setTimeout(() => setPos((p) => p - 1), 2800); return () => clearTimeout(t) }
    setConnecting(true)
    const t = setTimeout(onMatched, 1800)
    return () => clearTimeout(t)
  }, [pos]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const pending = invitees.filter((i) => i.status === 'invited')
    if (!pending.length) return
    const t = setTimeout(() => {
      setInvitees((x) => x.map((i) => (i.status === 'invited' ? { ...i, status: 'ready' } : i)))
      toast.info(`${first(pending[0].name)} opened the link and is waiting to join`)
    }, 3500)
    return () => clearTimeout(t)
  }, [invitees]) // eslint-disable-line react-hooks/exhaustive-deps

  const wait = Math.max(1, Math.round(pos * (spec.wait / spec.queue)))
  const progress = connecting ? 100 : ((spec.queue - pos) / (spec.queue + 0.6)) * 100
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0'), ss = String(elapsed % 60).padStart(2, '0')

  return (
    <div>
      <style>{`@keyframes cn-ripple{0%{transform:scale(.55);opacity:.5}100%{transform:scale(1.9);opacity:0}}@keyframes cn-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}@keyframes cn-orbit{to{transform:rotate(360deg)}}`}</style>
      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-6 items-start">
        <PortalHero className="p-6 md:p-10 animate-fade-up">
          <div className="relative flex flex-col items-center text-center">
            <Badge tone="dark" className="bg-white/10 ring-white/15 text-white/80"><Video className="size-3.5" />{spec.label} · video</Badge>
            <div className="relative size-52 md:size-60 my-8 grid place-items-center">
              {[0, 1, 2].map((i) => <span key={i} className="absolute inset-0 rounded-full border border-brand-200/50 bg-brand/10" style={{ animation: `cn-ripple 3.6s ease-out ${i * 1.2}s infinite` }} />)}
              <div className="absolute inset-4" style={{ animation: 'cn-orbit 14s linear infinite' }}>
                {spec.online.slice(0, 4).map((d, i) => {
                  const a = (i / Math.min(4, spec.online.length)) * Math.PI * 2
                  return <span key={d} className="absolute" style={{ left: `calc(50% + ${Math.cos(a) * 46}% - 16px)`, top: `calc(50% + ${Math.sin(a) * 46}% - 16px)`, animation: 'cn-orbit 14s linear infinite reverse' }}><Avatar name={d} size={32} ring className="ring-panel" /></span>
                })}
              </div>
              <div className="relative size-24 rounded-full bg-white/10 ring-1 ring-white/20 backdrop-blur grid place-items-center" style={{ animation: 'cn-breathe 4s ease-in-out infinite' }}>
                <Avatar name={who.name} size={72} />
              </div>
            </div>
            {connecting ? (
              <div key="c" className="animate-fade-up">
                <div className="text-[12px] font-semibold uppercase tracking-[0.14em] text-emerald-300">A doctor is joining</div>
                <h1 className="font-display text-[30px] md:text-[38px] font-semibold leading-tight mt-2">Connecting you now…</h1>
              </div>
            ) : (
              <div key="q" className="animate-fade-up">
                <div className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-200">Finding a doctor</div>
                <h1 className="font-display text-[30px] md:text-[38px] font-semibold leading-tight mt-2">You’re <span key={pos} className="inline-block tabular-nums animate-fade-up">#{pos}</span> in line</h1>
                <p className="text-white/65 mt-2 text-[14.5px]">Estimated wait <b className="text-white tabular-nums">~{wait} min</b> · you can relax, we’ll alert you.</p>
              </div>
            )}
            <div className="w-full max-w-sm mt-6">
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full rounded-full bg-brand-200 transition-all duration-1000" style={{ width: `${progress}%` }} /></div>
              <div className="mt-2 flex justify-between text-[11.5px] text-white/50 tabular-nums"><span>Waiting {mm}:{ss}</span><span>{spec.online.length} doctors online</span></div>
            </div>
            <div className="mt-6 flex flex-wrap justify-center gap-2 text-[12px]">
              {spec.online.map((d) => <span key={d} className="inline-flex items-center gap-1.5 h-7 pl-1 pr-2.5 rounded-full bg-white/[0.07] ring-1 ring-white/10"><Avatar name={d} size={20} online />{d}</span>)}
            </div>
          </div>
        </PortalHero>

        <div className="space-y-4 min-w-0">
          <Card className="p-5 animate-fade-up" style={{ animationDelay: '60ms' }}>
            <div className="flex items-start gap-3">
              <span className="size-10 rounded-xl bg-brand-50 text-brand grid place-items-center shrink-0"><UserPlus className="size-5" /></span>
              <div className="flex-1 min-w-0">
                <div className="font-semibold">Invite a family member to join</div>
                <p className="text-[13px] text-muted mt-0.5">Add a relative, carer or interpreter to the call. They get a secure link by SMS — no app needed.</p>
              </div>
            </div>
            {invitees.length > 0 && (
              <div className="mt-4 space-y-2">
                {invitees.map((i) => (
                  <div key={i.id} className="flex items-center gap-3 rounded-xl bg-stone-50 border border-line/70 px-3 py-2.5 animate-fade-up">
                    <Avatar name={i.name} size={30} />
                    <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium truncate">{i.name}</div><div className="text-[11.5px] text-muted truncate">{i.role} · {i.phone}</div></div>
                    {i.status === 'ready' ? <Badge tone="success" dot>Ready to join</Badge> : <Badge tone="warning" dot>Invited</Badge>}
                  </div>
                ))}
              </div>
            )}
            <Button variant="secondary" className="w-full mt-4" icon={<UserPlus className="size-4" />} onClick={() => setInviteOpen(true)}>{invitees.length ? 'Invite someone else' : 'Invite to the call'}</Button>
          </Card>

          <Card className="p-5 animate-fade-up" style={{ animationDelay: '120ms' }}>
            <div className="font-semibold flex items-center gap-2"><Lightbulb className="size-4 text-amber-500" />While you wait</div>
            <ul className="mt-3 space-y-2.5 text-[13px]">
              {[
                [<Headphones key="h" className="size-4" />, 'Find a quiet, well-lit spot and plug in earphones if you can.'],
                [<Pill key="p" className="size-4" />, 'Keep your current medicines or their photos handy.'],
                [<Stethoscope key="s" className="size-4" />, 'If you have a BP monitor or thermometer, take a reading now.'],
              ].map(([icon, t], i) => <li key={i} className="flex gap-2.5"><span className="text-brand mt-0.5 shrink-0">{icon}</span><span className="text-ink/80">{t}</span></li>)}
            </ul>
          </Card>

          <Card className="p-5 animate-fade-up" style={{ animationDelay: '180ms' }}>
            <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">Your request</div>
            <div className="mt-3 space-y-2 text-[13px]">
              <Row label="Patient" value={who.name} />
              <Row label="Reason" value={reason} />
              <Row label="Paid" value={`${money(paid.amount)} · ${paid.method}`} />
              <Row label="Reference" value={paid.ref} />
            </div>
            <Button variant="ghost" size="sm" className="mt-3 -ml-2 text-rose-600 hover:bg-rose-50" icon={<X className="size-4" />} onClick={() => setLeaveOpen(true)}>Leave queue</Button>
          </Card>
        </div>
      </div>

      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} members={members.filter((m) => m.id !== who.id && !invitees.some((i) => i.name === m.name))}
        onSent={(i) => setInvitees((x) => [...x, i])} />
      <Modal open={leaveOpen} onClose={() => setLeaveOpen(false)} size="sm" title="Leave the queue?" subtitle={`You’ll lose your place (#${pos}). Your payment of ${money(paid.amount)} will be refunded in full.`}
        footer={<><Button variant="ghost" onClick={() => setLeaveOpen(false)}>Stay in queue</Button><Button variant="danger" loading={leaving} onClick={async () => { const r = await leave(); toast.success(r.refund); setLeaveOpen(false); onLeave() }}>Leave & refund</Button></>}>
        <p className="text-[13px] text-muted">If you’re feeling worse, stay in the queue — or call 102 in an emergency.</p>
      </Modal>
    </div>
  )
}

function InviteModal({ open, onClose, members, onSent }: { open: boolean; onClose: () => void; members: Member[]; onSent: (i: Invitee) => void }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState('Family member')
  const [send, sending] = useAction((v: { name: string; phone: string; role: string }) => sendCallInvite(v), { success: (r) => `Invite sent to ${first(r.name)} by SMS & WhatsApp` })
  const reset = () => { setName(''); setPhone(''); setRole('Family member') }
  const valid = name.trim().length > 1 && phone.replace(/\D/g, '').length >= 9
  return (
    <Modal open={open} onClose={onClose} title="Invite someone to the call" subtitle="They join the same secure video room once the visit nurse approves them." size="sm"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={sending} disabled={!valid} icon={<Send className="size-4" />} onClick={async () => { const r = await send({ name: name.trim(), phone: phone.trim(), role }); onSent({ id: r.link, name: r.name, phone: r.phone, role: r.role, status: 'invited' }); reset(); onClose() }}>Send invite</Button></>}>
      <div className="space-y-4">
        {members.length > 0 && (
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-1.5">From your family</div>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => (
                <button key={m.id} onClick={() => { setName(m.name); setPhone(MEMBER_PHONES[m.id] ?? ''); setRole('Family member') }} className={cn('inline-flex items-center gap-2 h-10 pl-1.5 pr-3 rounded-full border-2 text-[13px] font-medium transition cursor-pointer', name === m.name ? 'border-brand bg-brand-50/60' : 'border-line hover:border-stone-300')}>
                  <Avatar name={m.name} size={26} />{first(m.name)} <span className="text-muted font-normal">· {m.relation}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" /></Field>
        <Field label="Mobile number" hint="Nepal (+977) or India (+91)"><Input icon={<Phone />} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+977 98XXX XXXXX" /></Field>
        <div>
          <div className="text-[13px] font-medium text-ink/80 mb-1.5">Joining as</div>
          <div className="grid grid-cols-3 gap-2">
            {[['Family member', <Users key="u" className="size-4" />], ['Carer / assisted', <ShieldCheck key="s" className="size-4" />], ['Interpreter', <Languages key="l" className="size-4" />]].map(([r, icon]) => (
              <button key={r as string} onClick={() => setRole(r as string)} className={cn('p-2.5 rounded-xl border-2 text-[12px] font-medium flex flex-col items-center gap-1 text-center transition cursor-pointer', role === r ? 'border-brand bg-brand-50/60 text-brand-700' : 'border-line hover:border-stone-300 text-ink/75')}>{icon}{r}</button>
            ))}
          </div>
        </div>
        <p className="text-[12px] text-muted flex gap-1.5"><ShieldCheck className="size-3.5 shrink-0 mt-0.5 text-emerald-600" />The link works for this visit only and expires when the call ends.</p>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Matched
// ---------------------------------------------------------------------------
function Matched({ who, spec, reason, invitees, onJoin }: { who: Member; spec: CareNowSpecialty; reason: string; invitees: Invitee[]; onJoin: () => Promise<void> }) {
  const toast = useToast()
  const p = useMemo(() => PROVIDERS.find((x) => x.id === spec.providerId)!, [spec.providerId])
  const [left, setLeft] = useState(300)
  const [joining, setJoining] = useState(false)
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [])
  const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0')
  return (
    <div className="max-w-3xl mx-auto">
      <PortalHero className="p-6 md:p-10 animate-fade-up">
        <div className="relative flex flex-col items-center text-center">
          <div className="relative">
            <span className="absolute -inset-3 rounded-full bg-emerald-400/15 animate-ping" style={{ animationDuration: '2.4s' }} />
            <div className="relative rounded-full p-1.5 bg-white/10 ring-1 ring-white/20"><Avatar name={p.name} size={112} /></div>
            <span className="absolute bottom-1 right-1 size-9 rounded-full bg-emerald-500 ring-4 ring-panel grid place-items-center"><Check className="size-5 text-white" strokeWidth={3} /></span>
          </div>
          <div className="mt-6 text-[12px] font-semibold uppercase tracking-[0.14em] text-emerald-300">Request accepted</div>
          <h1 className="font-display text-[30px] md:text-[40px] font-semibold leading-tight mt-2">{p.name} accepted</h1>
          <p className="text-white/70 mt-2 text-[15px]">{p.specialty} · {p.years} yrs experience · speaks {p.languages.join(', ')}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2 text-[12.5px]">
            <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-white/10 ring-1 ring-white/15"><Star className="size-3.5 fill-amber-400 text-amber-400" />{p.rating} · {p.reviews.toLocaleString('en-IN')} reviews</span>
            <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-white/10 ring-1 ring-white/15"><BadgeCheck className="size-3.5 text-brand-200" />NMC registered</span>
          </div>
          <div className="mt-8 flex flex-col sm:flex-row items-center gap-3">
            <Button size="lg" className="animate-pulse-ring min-w-[200px]" loading={joining} icon={<Video className="size-5" />} onClick={async () => { setJoining(true); await onJoin() }}>Join now</Button>
            <Button size="lg" variant="ghost" className="text-white/80 hover:text-white hover:bg-white/10" onClick={() => { setLeft(300); toast.info(`We’ve asked ${p.name} to hold your room for a few more minutes`) }}>I need 2 minutes</Button>
          </div>
          <p className="mt-4 text-[12.5px] text-white/55 tabular-nums inline-flex items-center gap-1.5"><Clock className="size-3.5" />Your doctor is in the room · held for {mm}:{ss}</p>
        </div>
      </PortalHero>
      <div className="grid sm:grid-cols-2 gap-4 mt-4">
        <Card className="p-5 animate-fade-up" style={{ animationDelay: '80ms' }}>
          <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">Shared with {first(p.name)} {p.name.split(' ').slice(-1)[0]}</div>
          <div className="mt-3 space-y-2 text-[13px]">
            <Row label="Patient" value={`${who.name} · ${who.age} yrs`} />
            <Row label="Reason" value={reason} />
            <Row label="Records" value="Allergies, medicines, recent labs" />
          </div>
        </Card>
        <Card className="p-5 animate-fade-up" style={{ animationDelay: '140ms' }}>
          <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">On this call</div>
          <div className="mt-3 space-y-2.5">
            <div className="flex items-center gap-2.5 text-[13.5px]"><Avatar name={who.name} size={28} /><span className="flex-1 truncate">{who.relation === 'Self' ? 'You' : who.name}</span><CheckCircle2 className="size-4 text-emerald-600" /></div>
            {invitees.map((i) => <div key={i.id} className="flex items-center gap-2.5 text-[13.5px]"><Avatar name={i.name} size={28} /><span className="flex-1 truncate">{i.name} <span className="text-muted">· {i.role}</span></span>{i.status === 'ready' ? <CheckCircle2 className="size-4 text-emerald-600" /> : <Clock className="size-4 text-amber-500" />}</div>)}
            {invitees.length === 0 && <p className="text-[12.5px] text-muted">Just you. You can still add family from inside the call.</p>}
          </div>
        </Card>
      </div>
    </div>
  )
}
