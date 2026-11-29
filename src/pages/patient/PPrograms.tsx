import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity, Baby, Bandage, BellRing, Bluetooth, CalendarClock, Check, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, CreditCard,
  Droplet, Gauge, HeartPulse, Package, PencilLine, RefreshCw, ShieldCheck, Smartphone, Sparkles, Star, Stethoscope, Truck, Users, Wallet, Watch, Wind,
} from '../../components/icons'
import { Avatar, Badge, Button, Card, Checkbox, EmptyState, Input, Modal, PageHeader, Progress, Segmented, Select, Skeleton, Toggle } from '../../components/ui'
import { PortalHero, usePortalMember, type Member } from '../../components/PatientShell'
import { useAction, useAsync, useToast } from '../../lib/hooks'
import { cn, deepTone, fmtDate, money, onTone } from '../../lib/utils'
import { membershipBenefit } from '../../lib/mock/portal1'
import { PROGRAMMES, myProgrammes, saveReminders, setAutoRenew, subscribeProgramme, type Enrolment, type Programme, type Reminder } from '../../lib/mock/portal3'
import { Mounted } from '../../components/motion'

const ICONS: Record<Programme['icon'], ReactNode> = {
  glucose: <Droplet />, bp: <Gauge />, pregnancy: <Baby />, heart: <HeartPulse />, lungs: <Wind />, recovery: <Bandage />,
}
const PAY: { id: string; label: string; sub: string; icon: ReactNode }[] = [
  { id: 'card', label: 'Credit / debit card', sub: 'Visa •• 4021 saved', icon: <CreditCard className="size-4" /> },
  { id: 'esewa', label: 'eSewa', sub: 'Mobile wallet', icon: <Wallet className="size-4" /> },
  { id: 'khalti', label: 'Khalti', sub: 'Mobile wallet', icon: <Smartphone className="size-4" /> },
  { id: 'upi', label: 'UPI', sub: 'GPay, PhonePe, Paytm', icon: <Smartphone className="size-4" /> },
]
const first = (n: string) => n.split(' ')[0]
const t12 = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }
const daysTo = (iso: string) => Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 86400000))

export default function PPrograms() {
  const { member } = usePortalMember()
  const mine = useAsync(() => myProgrammes(member.id), [member.id])
  const [subscribe, setSubscribe] = useState<Programme | null>(null)
  const self = member.relation === 'Self'
  const enrolled = new Set((mine.data ?? []).map((e) => e.programmeId).filter(Boolean))
  const sorted = [...PROGRAMMES].sort((a, b) => Number(!!b.recommendedFor?.includes(member.id)) - Number(!!a.recommendedFor?.includes(member.id)))

  return (
    <div>
      <PageHeader eyebrow="Remote monitoring" title="Care programmes"
        subtitle={self ? 'Daily readings from home, watched by a dedicated care team. Join a programme yourself, or follow one your doctor has assigned.' : `Monitoring programmes for ${first(member.name)} — managed by you with delegated consent.`}
        actions={<Badge tone="brand" className="h-7 px-2.5"><ShieldCheck className="size-3.5" />Reviewed by Meridian clinicians</Badge>} />

      <section className="space-y-4">
        <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted">{self ? 'Your programmes' : `${first(member.name)}’s programmes`}</h2>
        {mine.loading ? (
          <Card className="p-6 space-y-4"><Skeleton className="h-28 rounded-2xl" /><div className="grid md:grid-cols-3 gap-4"><Skeleton className="h-40" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div></Card>
        ) : (mine.data ?? []).length === 0 ? (
          <Card className="animate-fade-up">
            <EmptyState icon={<Activity />} title={`${self ? 'You’re' : `${first(member.name)} is`} not on a monitoring programme`} body="Doctors assign programmes after a visit, or you can join one below. Readings sync from your phone, watch or a kit we deliver." />
          </Card>
        ) : (
          (mine.data ?? []).map((e) => <EnrolmentCard key={e.id} e={e} member={member} onChange={mine.reload} />)
        )}
      </section>

      <section className="mt-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display text-[24px] font-semibold">Explore programmes</h2>
            <p className="text-[13.5px] text-muted mt-0.5">Subscribe in two minutes. Devices delivered in 24–48 hours, or connect your own.</p>
          </div>
          <span className="text-[12.5px] text-muted inline-flex items-center gap-1.5"><Users className="size-3.5" />{PROGRAMMES.reduce((s, p) => s + p.enrolled, 0).toLocaleString('en-IN')} people enrolled</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {sorted.map((p, i) => <ProgrammeCard key={p.id} p={p} recommended={!!p.recommendedFor?.includes(member.id)} subscribed={enrolled.has(p.id)} onSubscribe={() => setSubscribe(p)} delay={i * 50} />)}
        </div>
      </section>

      <Mounted value={subscribe}>{(subscribe, isOpen) => <SubscribeModal open={isOpen} p={subscribe} member={member} onClose={() => setSubscribe(null)} onDone={mine.reload} />}</Mounted>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Current programme
// ---------------------------------------------------------------------------
function EnrolmentCard({ e, member, onChange }: { e: Enrolment; member: Member; onChange: () => void }) {
  const toast = useToast()
  const [auto, setAuto] = useState(e.autoRenew)
  const [confirmOff, setConfirmOff] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [save, saving] = useAction((on: boolean) => setAutoRenew(member.id, e.id, on))
  const toggleAuto = async (on: boolean) => {
    if (!on) return setConfirmOff(true)
    await save(true); setAuto(true); toast.success(`Auto-renew is on — ${e.name} renews on ${fmtDate(e.renews)}`)
  }
  const pct = (e.day / e.totalDays) * 100
  const left = daysTo(e.renews)

  return (
    <Card className="overflow-hidden animate-fade-up">
      <PortalHero className="rounded-none p-5 md:p-6">
        <div className="relative flex flex-col md:flex-row md:items-center gap-5">
          <span className="size-12 rounded-2xl bg-white/10 ring-1 ring-white/20 grid place-items-center shrink-0 text-rose-300 [&>svg]:size-6">{ICONS[PROGRAMMES.find((x) => x.id === e.programmeId)?.icon ?? 'heart']}</span>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {e.source === 'assigned'
                ? <Badge className="bg-white/10 ring-white/20 text-white"><Stethoscope className="size-3.5" />Assigned by your doctor</Badge>
                : <Badge className="bg-white/10 ring-white/20 text-white"><Sparkles className="size-3.5" />Self-subscribed</Badge>}
              {e.status === 'onboarding' ? <Badge tone="warning" dot>Setting up</Badge> : <Badge tone="success" dot>Active</Badge>}
            </div>
            <h3 className="font-display text-[26px] md:text-[30px] font-semibold leading-tight mt-2">{e.name}</h3>
            <p className="text-white/65 text-[13.5px] mt-1 flex flex-wrap items-center gap-x-2">
              {e.assignedBy && <span className="inline-flex items-center gap-1.5"><Avatar name={e.assignedBy} size={20} />Prescribed by {e.assignedBy}</span>}
              {e.assignedBy && <span className="text-white/30">·</span>}
              <span>Since {fmtDate(e.started)}</span>
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 md:w-[300px]">
            <div className="rounded-xl bg-white/[0.07] ring-1 ring-white/10 p-3">
              <div className="text-[11px] text-white/55">Programme day</div>
              <div className="font-display text-[22px] font-semibold tabular-nums">{e.day}<span className="text-[13px] text-white/50"> / {e.totalDays}</span></div>
              <div className="mt-1.5 h-1 rounded-full bg-white/10 overflow-hidden"><div className="h-full bg-brand-200 rounded-full" style={{ width: `${pct}%` }} /></div>
            </div>
            <div className="rounded-xl bg-white/[0.07] ring-1 ring-white/10 p-3">
              <div className="text-[11px] text-white/55">Readings on time</div>
              <div className="font-display text-[22px] font-semibold tabular-nums">{Math.round(e.adherence * 100)}%</div>
              <div className="mt-1.5 h-1 rounded-full bg-white/10 overflow-hidden"><div className={cn('h-full rounded-full', e.adherence >= 0.85 ? 'bg-emerald-400' : 'bg-amber-400')} style={{ width: `${e.adherence * 100}%` }} /></div>
            </div>
          </div>
        </div>
      </PortalHero>

      <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-line">
        {/* Trackers */}
        <div className="p-5">
          <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-3">Today’s readings</div>
          <div className="space-y-2.5">
            {e.trackers.map((t) => (
              <div key={t.name} className="flex items-start gap-2.5">
                <span className={cn('mt-1.5 size-2 rounded-full shrink-0', t.status === 'alert' ? 'bg-rose-500' : t.status === 'watch' ? 'bg-amber-500' : 'bg-emerald-500')} />
                <div className="min-w-0 flex-1"><div className="text-[13.5px] font-medium">{t.name}</div><div className="text-[12px] text-muted">{t.last}</div></div>
                {t.status === 'alert' && <Badge tone="danger" className="h-5 text-[11px]">Care team notified</Badge>}
              </div>
            ))}
          </div>
          <div className="mt-4 text-[12px] text-muted flex items-center gap-1.5"><Watch className="size-3.5" />{e.devices.join(' · ')}</div>
        </div>

        {/* Reminders */}
        <div className="p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">Monitoring reminders</div>
            <Button variant="ghost" size="sm" className="-mr-2" icon={<PencilLine className="size-3.5" />} onClick={() => setEditOpen(true)}>Edit</Button>
          </div>
          <div className="space-y-2">
            {e.reminders.map((r) => (
              <div key={r.id} className={cn('flex items-center gap-3 rounded-xl px-3 py-2 border', r.on ? 'border-line bg-surface' : 'border-dashed border-line bg-stone-50/60 opacity-70')}>
                <BellRing className={cn('size-4 shrink-0', r.on ? 'text-brand' : 'text-muted')} />
                <div className="flex-1 min-w-0"><div className="text-[13px] font-medium truncate">{r.title}</div><div className="text-[11.5px] text-muted">{r.days} · {t12(r.time)}</div></div>
                <Badge className="h-5 text-[11px]">{r.on ? r.channel : 'Off'}</Badge>
              </div>
            ))}
          </div>
        </div>

        {/* Renewal & team */}
        <div className="p-5">
          <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-3">Subscription</div>
          <div className="rounded-2xl bg-stone-50 border border-line/70 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[12px] text-muted">{auto ? 'Renews on' : 'Ends on'}</div>
                <div className="font-semibold text-[15px]">{fmtDate(e.renews)}</div>
                <div className="text-[12px] text-muted">in {left} days</div>
              </div>
              <div className="text-right">
                <div className="font-semibold tabular-nums">{money(e.price)}<span className="text-[12px] text-muted font-normal">/mo</span></div>
                {e.covered && <div className="text-[11.5px] text-emerald-700 font-medium">Included in {e.covered}</div>}
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-line">
              <Toggle checked={auto} onChange={(v) => { if (!saving) toggleAuto(v) }} label="Auto-renew" description={`Reminder ${e.renewalNotice === 'App' ? 'in the app' : `by ${e.renewalNotice}`} 7 days before`} />
            </div>
          </div>
          <div className="mt-4 text-[12px] font-semibold uppercase tracking-wider text-muted mb-2">Care team</div>
          <div className="space-y-2">
            {e.careTeam.map((c) => <div key={c.name} className="flex items-center gap-2.5"><Avatar name={c.name} size={28} /><div className="min-w-0"><div className="text-[13px] font-medium truncate">{c.name}</div><div className="text-[11.5px] text-muted truncate">{c.role}</div></div></div>)}
          </div>
        </div>
      </div>

      <Modal open={confirmOff} onClose={() => setConfirmOff(false)} size="sm" title="Turn off auto-renew?"
        subtitle={`${e.name} will end on ${fmtDate(e.renews)}. ${e.source === 'assigned' ? `${e.assignedBy} assigned this programme and will be told it’s ending.` : 'Your care team will stop reviewing your readings after that date.'}`}
        footer={<><Button variant="ghost" onClick={() => setConfirmOff(false)}>Keep auto-renew</Button><Button variant="danger" loading={saving} onClick={async () => { await save(false); setAuto(false); setConfirmOff(false); toast.info(`Auto-renew off — we’ll remind you before ${fmtDate(e.renews)}`) }}>Turn off</Button></>}>
        <p className="text-[13px] text-muted">You can switch it back on any time before the end date.</p>
      </Modal>
      <Mounted value={editOpen}>{(editOpen, isOpen) => <RemindersModal open={isOpen} e={e} member={member} onClose={() => setEditOpen(false)} onSaved={onChange} />}</Mounted>
    </Card>
  )
}

const DAY_OPTIONS = ['Every day', 'Weekdays', 'Mon, Wed, Fri', 'Sundays', 'Saturdays']
function RemindersModal({ open, e, member, onClose, onSaved }: { open: boolean; e: Enrolment; member: Member; onClose: () => void; onSaved: () => void }) {
  const [rows, setRows] = useState<Reminder[]>(() => structuredClone(e.reminders))
  const [notice, setNotice] = useState<Enrolment['renewalNotice']>(e.renewalNotice)
  const [save, saving] = useAction(() => saveReminders(member.id, e.id, rows, notice), { success: 'Reminder schedule saved' })
  const set = (id: string, patch: Partial<Reminder>) => setRows((x) => x.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  return (
    <Modal open={open} onClose={onClose} size="lg" title="Reminder schedule" subtitle={`${e.name} · reminders go to ${member.relation === 'Self' ? 'your' : `${first(member.name)}’s`} phone`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={saving} onClick={async () => { await save(); onSaved(); onClose() }}>Save schedule</Button></>}>
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.id} className={cn('rounded-2xl border p-3.5 transition', r.on ? 'border-line' : 'border-dashed border-line bg-stone-50/60')}>
            <div className="flex items-center justify-between gap-3">
              <div className="font-medium text-[14px] flex items-center gap-2"><BellRing className={cn('size-4', r.on ? 'text-brand' : 'text-muted')} />{r.title}</div>
              <Toggle checked={r.on} onChange={(v) => set(r.id, { on: v })} />
            </div>
            <div className={cn('grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3', !r.on && 'opacity-50 pointer-events-none')}>
              <Input type="time" value={r.time} onChange={(ev) => set(r.id, { time: ev.target.value })} aria-label="Time" />
              <Select value={r.days} onChange={(ev) => set(r.id, { days: ev.target.value })} aria-label="Days">{DAY_OPTIONS.map((d) => <option key={d}>{d}</option>)}</Select>
              <Select value={r.channel} onChange={(ev) => set(r.id, { channel: ev.target.value as Reminder['channel'] })} aria-label="Channel">{['App', 'SMS', 'WhatsApp'].map((c) => <option key={c}>{c}</option>)}</Select>
            </div>
          </div>
        ))}
        <div className="rounded-2xl bg-brand-50/60 border border-brand-100 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <RefreshCw className="size-4 text-brand shrink-0" />
          <div className="flex-1 text-[13px]"><div className="font-medium">Renewal reminder</div><div className="text-muted">7 days and 1 day before {fmtDate(e.renews)}</div></div>
          <Segmented value={notice} onChange={setNotice} options={[{ id: 'App', label: 'App' }, { id: 'SMS', label: 'SMS' }, { id: 'WhatsApp', label: 'WhatsApp' }]} />
        </div>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------
function ProgrammeCard({ p, recommended, subscribed, onSubscribe, delay }: { p: Programme; recommended: boolean; subscribed: boolean; onSubscribe: () => void; delay: number }) {
  return (
    <Card className={cn('p-5 flex flex-col animate-fade-up hover:shadow-pop transition', recommended && 'ring-2 ring-brand-200')} style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-start justify-between gap-3">
        <span className="size-11 rounded-2xl grid place-items-center text-white [&>svg]:size-5 shrink-0" style={{ background: `linear-gradient(135deg, ${deepTone(p.color)}, color-mix(in oklab, ${deepTone(p.color)} 55%, #0b1d26))` }}>{ICONS[p.icon]}</span>
        <div className="flex flex-wrap justify-end gap-1.5">
          {recommended && <Badge tone="brand"><Sparkles className="size-3" />Recommended for you</Badge>}
          {subscribed ? <Badge tone="success" dot>Subscribed</Badge> : <Badge>Self-subscribe</Badge>}
        </div>
      </div>
      <h3 className="font-semibold text-[16.5px] mt-4 tracking-tight">{p.name}</h3>
      <p className="text-[13px] text-muted mt-1 leading-relaxed">{p.tagline}</p>
      <ul className="mt-4 space-y-1.5 text-[13px]">
        {p.included.slice(0, 3).map((x) => <li key={x} className="flex gap-2"><Check className="size-4 text-emerald-600 shrink-0 mt-px" />{x}</li>)}
        <li className="text-[12px] text-muted pl-6">+ {p.included.length - 3} more included</li>
      </ul>
      <div className="mt-4">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted mb-1.5">Trackers</div>
        <div className="flex flex-wrap gap-1.5">{p.trackers.map((t) => <span key={t} className="h-6 px-2 rounded-md bg-stone-100 text-[11.5px] font-medium text-ink/75 inline-flex items-center">{t}</span>)}</div>
      </div>
      <div className="mt-4 rounded-xl bg-stone-50 border border-line/70 p-3 text-[12.5px] space-y-1.5">
        <div className="flex items-start gap-2"><Package className="size-3.5 mt-0.5 text-muted shrink-0" /><span><b className="font-medium">Devices shipped:</b> {p.devices.map((d) => d.name).join(', ')}</span></div>
        <div className="flex items-center gap-2"><Users className="size-3.5 text-muted shrink-0" /><span className="flex -space-x-1.5">{p.careTeam.map((c) => <Avatar key={c.name} name={c.name} size={20} ring />)}</span><span className="truncate">{p.careTeam.map((c) => c.role).join(' · ')}</span></div>
      </div>
      <div className="flex-1" />
      <div className="mt-5 flex items-end justify-between gap-3">
        <div>
          <div className="font-display text-[24px] font-semibold tabular-nums leading-none">{money(p.price)}<span className="text-[13px] font-sans text-muted font-normal">/month</span></div>
          <div className="text-[11.5px] text-muted mt-1 flex items-center gap-1"><Star className="size-3 fill-amber-400 text-amber-400" />{p.rating} · {p.duration}</div>
        </div>
        <Button disabled={subscribed} variant={recommended ? 'primary' : 'secondary'} onClick={onSubscribe}>{subscribed ? 'Active' : 'Subscribe'}</Button>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Subscribe flow
// ---------------------------------------------------------------------------
const STEPS = ['Plan', 'Devices', 'Consent', 'Payment']
const SOURCES = [
  { id: 'Apple Health', sub: 'iPhone & Apple Watch', icon: <HeartPulse className="size-4" /> },
  { id: 'Google Health Connect', sub: 'Android phones & Wear OS', icon: <Activity className="size-4" /> },
  { id: 'Bluetooth device', sub: 'Pair a monitor you already own', icon: <Bluetooth className="size-4" /> },
]
const CONSENTS = [
  { id: 'share', text: 'Share my readings with the programme care team, who will review them and contact me if something needs attention.', req: true },
  { id: 'alerts', text: 'Contact me by phone, SMS or WhatsApp about alerts, reminders and renewals.', req: true },
  { id: 'emergency', text: 'I understand remote monitoring is not an emergency service — in an emergency I will call 102.', req: true },
  { id: 'research', text: 'Use my anonymised readings to improve care programmes (optional).', req: false },
]

function SubscribeModal({ open, p, member, onClose, onDone }: { open: boolean; p: Programme; member: Member; onClose: () => void; onDone: () => void }) {
  const nav = useNavigate()
  const toast = useToast()
  const [step, setStep] = useState(0)
  const [billing, setBilling] = useState<'monthly' | 'quarterly'>('monthly')
  const [devices, setDevices] = useState<'own' | 'rent'>(p.rentPrice === 0 ? 'rent' : 'own')
  const [sources, setSources] = useState<string[]>(['Apple Health'])
  const [consent, setConsent] = useState<Record<string, boolean>>({})
  const [pay, setPay] = useState('card')
  const [done, setDone] = useState<Awaited<ReturnType<typeof subscribeProgramme>> | null>(null)
  const [checked, setChecked] = useState<string[]>([])

  const benefit = membershipBenefit(member.id)
  const months = billing === 'quarterly' ? 3 : 1
  const base = p.price * months
  const quarterly = billing === 'quarterly' ? Math.round(base * 0.1) : 0
  const member$ = Math.round(((base - quarterly) * benefit.pct) / 100)
  const kit = devices === 'rent' ? p.rentPrice * months : 0
  const total = base - quarterly - member$ + kit
  const [submit, submitting] = useAction(() => subscribeProgramme({ memberId: member.id, programmeId: p.id, devices, sources, billing, method: pay, amount: total }), { success: `Welcome to ${p.name}` })

  const canNext = [true, devices === 'rent' || sources.length > 0, CONSENTS.every((c) => !c.req || consent[c.id]), true][step]
  const checklist = [
    { id: 'device', title: devices === 'rent' ? `Kit arriving ${done?.delivery ? fmtDate(done.delivery, { weekday: 'short', day: 'numeric', month: 'short' }) : 'in 24–48 hrs'}` : `Connect ${sources[0] ?? 'your device'}`, sub: devices === 'rent' ? 'We’ll call before delivery and help you set it up' : 'Takes about a minute', icon: devices === 'rent' ? <Truck /> : <Bluetooth /> },
    { id: 'reading', title: `Take your first reading · ${p.trackers[0]}`, sub: 'Sets your personal baseline', icon: <Activity /> },
    { id: 'meet', title: `Meet your care team`, sub: `15-min welcome video with ${p.careTeam[p.careTeam.length - 1].name}`, icon: <Users /> },
    { id: 'baseline', title: 'Complete the baseline questionnaire', sub: '5 minutes · helps tailor your targets', icon: <ClipboardCheck /> },
    { id: 'reminders', title: 'Choose reminder times', sub: 'App, SMS or WhatsApp', icon: <CalendarClock /> },
  ]

  if (done)
    return (
      <Modal open={open} onClose={() => { onDone(); onClose() }} size="lg" title="You’re enrolled" subtitle={`${p.name} · ${member.relation === 'Self' ? 'for you' : `for ${first(member.name)}`} · ref ${done.ref}`}
        footer={<><Button variant="ghost" onClick={() => { onDone(); onClose() }}>Done</Button><Button onClick={() => { onDone(); onClose(); nav('/portal/health') }} icon={<Activity className="size-4" />}>Go to My health</Button></>}>
        <div className="flex items-center gap-4 rounded-2xl bg-emerald-50 border border-emerald-200 p-4 animate-fade-up">
          <span className="size-12 rounded-full bg-emerald-500 text-white grid place-items-center shrink-0"><Check className="size-6" strokeWidth={3} /></span>
          <div className="text-[13.5px]"><div className="font-semibold text-[15px]">{money(total)} paid · auto-renews {fmtDate(done.enrolment.renews)}</div><div className="text-emerald-900/70">Your care team has been notified and will review your first readings within 24 hours.</div></div>
        </div>
        <div className="mt-5 flex items-center justify-between">
          <div className="font-semibold">Getting started</div>
          <span className="text-[12.5px] text-muted tabular-nums">{checked.length} of {checklist.length} done</span>
        </div>
        <Progress value={(checked.length / checklist.length) * 100} className="mt-2" tone="success" />
        <div className="mt-4 space-y-2">
          {checklist.map((c, i) => {
            const on = checked.includes(c.id)
            return (
              <button key={c.id} onClick={() => { setChecked((x) => (on ? x.filter((y) => y !== c.id) : [...x, c.id])); if (!on && c.id === 'meet') toast.success('Welcome call booked for tomorrow, 10:00 AM') }}
                className={cn('w-full flex items-center gap-3 rounded-xl border p-3 text-left transition cursor-pointer animate-fade-up', on ? 'border-emerald-200 bg-emerald-50/50' : 'border-line hover:border-stone-300')} style={{ animationDelay: `${i * 60}ms` }}>
                <span className={cn('size-9 rounded-xl grid place-items-center shrink-0 [&>svg]:size-4', on ? 'bg-emerald-500 text-white' : 'bg-brand-50 text-brand')}>{on ? <Check strokeWidth={3} /> : c.icon}</span>
                <span className="flex-1 min-w-0"><span className={cn('block text-[13.5px] font-medium', on && 'line-through text-muted')}>{c.title}</span><span className="block text-[12px] text-muted">{c.sub}</span></span>
                <ChevronRight className="size-4 text-muted" />
              </button>
            )
          })}
        </div>
      </Modal>
    )

  return (
    <Modal open={open} onClose={onClose} size="lg" title={<span className="inline-flex items-center gap-2.5"><span className="size-8 rounded-xl grid place-items-center [&>svg]:size-4" style={onTone(p.color)}>{ICONS[p.icon]}</span>{p.name}</span>}
      subtitle={`Subscribing ${member.relation === 'Self' ? 'yourself' : first(member.name)} · ${p.duration}`}
      footer={<>
        {step > 0 && <Button variant="ghost" icon={<ChevronLeft className="size-4" />} onClick={() => setStep((s) => s - 1)}>Back</Button>}
        <div className="flex-1" />
        {step < 3
          ? <Button disabled={!canNext} onClick={() => setStep((s) => s + 1)}>Continue <ChevronRight className="size-4" /></Button>
          : <Button loading={submitting} icon={<ShieldCheck className="size-4" />} onClick={async () => setDone(await submit())}>Pay {money(total)} & subscribe</Button>}
      </>}>
      <div className="flex items-center gap-1.5 mb-5">
        {STEPS.map((s, i) => (
          <div key={s} className="flex-1">
            <div className={cn('h-1 rounded-full transition', i <= step ? 'bg-brand' : 'bg-stone-200')} />
            <div className={cn('mt-1.5 text-[11.5px] font-medium', i === step ? 'text-ink' : 'text-muted')}>{s}</div>
          </div>
        ))}
      </div>

      {step === 0 && (
        <div className="space-y-5 animate-fade-up">
          <p className="text-[14px] text-ink/80 leading-relaxed">{p.tagline}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2">What’s included</div>
              <ul className="space-y-1.5 text-[13px]">{p.included.map((x) => <li key={x} className="flex gap-2"><Check className="size-4 text-emerald-600 shrink-0 mt-px" />{x}</li>)}</ul>
            </div>
            <div className="space-y-4">
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2">Trackers</div>
                <div className="flex flex-wrap gap-1.5">{p.trackers.map((t) => <span key={t} className="h-6 px-2 rounded-md bg-stone-100 text-[11.5px] font-medium inline-flex items-center">{t}</span>)}</div>
              </div>
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2">Your care team</div>
                <div className="space-y-2">{p.careTeam.map((c) => <div key={c.name} className="flex items-center gap-2.5 text-[13px]"><Avatar name={c.name} size={26} /><span className="font-medium">{c.name}</span><span className="text-muted truncate">· {c.role}</span></div>)}</div>
              </div>
            </div>
          </div>
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-2">Billing</div>
            <div className="grid grid-cols-2 gap-2">
              {(['monthly', 'quarterly'] as const).map((b) => (
                <button key={b} onClick={() => setBilling(b)} className={cn('p-3 rounded-xl border-2 text-left transition cursor-pointer', billing === b ? 'border-brand bg-brand-50/50' : 'border-line hover:border-stone-300')}>
                  <div className="text-[13.5px] font-semibold capitalize flex items-center gap-2">{b}{b === 'quarterly' && <Badge tone="success" className="h-5 text-[11px]">Save 10%</Badge>}</div>
                  <div className="text-[12px] text-muted tabular-nums">{b === 'monthly' ? `${money(p.price)} every month` : `${money(p.price * 3 * 0.9)} every 3 months`}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-3 animate-fade-up">
          <DeviceOption on={devices === 'own'} onClick={() => setDevices('own')} icon={<Smartphone className="size-5" />} title="Use my own device" sub="Sync readings from your phone, watch or a monitor you already have">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3">
              {SOURCES.map((s) => {
                const picked = sources.includes(s.id)
                const on = devices === 'own' && picked
                return (
                  <button key={s.id} onClick={(ev) => { ev.stopPropagation(); setDevices('own'); setSources((x) => (on ? x.filter((y) => y !== s.id) : picked ? x : [...x, s.id])) }} className={cn('p-2.5 rounded-xl border text-left transition cursor-pointer', on ? 'border-brand bg-surface ring-2 ring-brand/15' : 'border-line bg-surface hover:border-stone-300')}>
                    <div className="flex items-center justify-between"><span className={cn('size-7 rounded-lg grid place-items-center', on ? 'bg-brand text-white' : 'bg-stone-100 text-ink/70')}>{s.icon}</span>{on && <CheckCircle2 className="size-4 text-brand" />}</div>
                    <div className="text-[12.5px] font-medium mt-2">{s.id}</div><div className="text-[11px] text-muted">{s.sub}</div>
                  </button>
                )
              })}
            </div>
          </DeviceOption>
          <DeviceOption on={devices === 'rent'} onClick={() => setDevices('rent')} icon={<Package className="size-5" />} title={p.rentPrice ? `Rent a kit · ${money(p.rentPrice)}/month` : 'Programme kit · included'} sub="Clinically validated devices, pre-paired and delivered in 24–48 hours">
            <div className="mt-3 space-y-1.5">
              {p.devices.map((d) => <div key={d.name} className="flex items-center gap-2 text-[12.5px]"><Check className="size-3.5 text-emerald-600" /><span className="font-medium">{d.name}</span><span className="text-muted">· {d.detail}</span></div>)}
              <div className="text-[11.5px] text-muted pt-1 flex items-center gap-1.5"><Truck className="size-3.5" />Free delivery & pickup · returned when you leave the programme</div>
            </div>
          </DeviceOption>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3 animate-fade-up">
          <p className="text-[13px] text-muted">Please confirm before {member.relation === 'Self' ? 'you join' : `${first(member.name)} joins`}. You can withdraw consent any time from Profile & privacy.</p>
          {CONSENTS.map((c) => (
            <div key={c.id} className={cn('rounded-xl border p-3.5 transition', consent[c.id] ? 'border-brand-200 bg-brand-50/40' : 'border-line')}>
              <Checkbox checked={!!consent[c.id]} onChange={(v) => setConsent((x) => ({ ...x, [c.id]: v }))} label={<span className="text-[13px] leading-snug">{c.text}{c.req && <span className="text-rose-600"> *</span>}</span>} />
            </div>
          ))}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4 animate-fade-up">
          <div className="space-y-2 text-[13.5px]">
            <div className="flex justify-between"><span className="text-muted">{p.name} · {months} month{months > 1 ? 's' : ''}</span><span className="tabular-nums">{money(base)}</span></div>
            {quarterly > 0 && <div className="flex justify-between text-emerald-700"><span>Quarterly saving (10%)</span><span className="tabular-nums">− {money(quarterly)}</span></div>}
            {member$ > 0 && <div className="flex justify-between text-emerald-700"><span className="inline-flex items-center gap-1.5"><Sparkles className="size-3.5" />{benefit.plan} benefit ({benefit.pct}%)</span><span className="tabular-nums">− {money(member$)}</span></div>}
            {devices === 'rent' && <div className="flex justify-between"><span className="text-muted">Kit rental</span><span className="tabular-nums">{kit ? money(kit) : 'Included'}</span></div>}
            <div className="flex items-center justify-between pt-2 border-t border-line"><span className="font-semibold">Due today</span><span className="font-display text-[24px] font-semibold tabular-nums">{money(total)}</span></div>
            <p className="text-[12px] text-muted">Auto-renews every {months > 1 ? '3 months' : 'month'}. We’ll remind you 7 days before each renewal. Cancel any time.</p>
          </div>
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
      )}
    </Modal>
  )
}

function DeviceOption({ on, onClick, icon, title, sub, children }: { on: boolean; onClick: () => void; icon: ReactNode; title: string; sub: string; children: ReactNode }) {
  return (
    <div role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => e.key === 'Enter' && onClick()} className={cn('rounded-2xl border-2 p-4 transition cursor-pointer', on ? 'border-brand bg-brand-50/40' : 'border-line hover:border-stone-300')}>
      <div className="flex items-start gap-3">
        <span className={cn('size-10 rounded-xl grid place-items-center shrink-0', on ? 'bg-brand text-white' : 'bg-stone-100 text-ink/70')}>{icon}</span>
        <div className="flex-1 min-w-0"><div className="font-semibold text-[14.5px]">{title}</div><div className="text-[12.5px] text-muted">{sub}</div></div>
        <span className={cn('size-5 rounded-full border-2 shrink-0 mt-1', on ? 'border-brand bg-brand ring-2 ring-inset ring-white' : 'border-stone-300')} />
      </div>
      {children}
    </div>
  )
}
