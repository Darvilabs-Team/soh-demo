import { useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Bell, CalendarX2, CheckCircle2, Clock, Loader2, MessageCircle, MoreHorizontal, Phone, Repeat, Send, Smartphone, Sparkles, Stethoscope, UserCheck, UserX, Video } from '../../components/icons'
import { AIBadge, Avatar, Badge, Button, Card, CardHeader, Field, Input, Modal, PageHeader, Select, Stat, Table, Tabs, Td, Toggle } from '../../components/ui'
import { MenuCatcher, MenuPanel } from '../../components/motion'
import { PATIENTS, PROVIDERS } from '../../lib/data'
import { useToast } from '../../lib/hooks'
import {
  BY_PROVIDER, CANCEL_REASONS, NO_SHOW_REASONS, RESCHEDULE_REASONS, TREND, saveRules, sendNudge, setOutcome, simulateCancellation, removeFromWaitlist, useApptOps,
  type OpsAppt, type Outcome, type Policy, type ReminderRule,
} from '../../lib/mock/apptOps'
import { ago, cn, fmtTime, money } from '../../lib/utils'

const pname = (id: string) => PATIENTS.find((p) => p.id === id)?.name ?? id
const dname = (id: string) => PROVIDERS.find((p) => p.id === id)?.name ?? id
const OUTCOME: Record<Outcome, { label: string; tone: 'success' | 'info' | 'warning' | 'danger' | 'neutral' | 'brand' }> = {
  confirmed: { label: 'Confirmed', tone: 'info' }, unconfirmed: { label: 'Not confirmed', tone: 'warning' }, cancelled: { label: 'Cancelled', tone: 'neutral' },
  'no-show': { label: 'No-show', tone: 'danger' }, completed: { label: 'Completed', tone: 'success' }, rescheduled: { label: 'Rescheduled', tone: 'neutral' }, arrived: { label: 'Arrived', tone: 'brand' },
}
const CH_ICON: Record<string, React.ReactNode> = { WhatsApp: <MessageCircle />, SMS: <Smartphone />, Push: <Bell />, Email: <Send /> }

export default function AppointmentOps() {
  const ops = useApptOps()
  const [tab, setTab] = useState<'today' | 'waitlist' | 'insights' | 'policy'>('today')
  const waiting = ops.waitlist.filter((w) => w.state !== 'booked')
  const today = ops.appts
  const confirmed = today.filter((a) => ['confirmed', 'arrived', 'completed'].includes(a.outcome)).length
  return (
    <div>
      <PageHeader eyebrow="Scheduling" title="Attendance and waiting list"
        subtitle="Reminders go out on each patient’s preferred channel. Patients confirm or cancel from the message, no-shows are marked automatically after the grace period, and freed slots are offered to the waiting list." />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-fade-up">
        <Stat label="No-show rate · 30 days" value="6.8%" delta={{ value: '7.4 pts since reminders', up: false, good: true }} icon={<UserX />} />
        <Stat label="Confirmed today" value={`${confirmed} of ${today.length}`} hint={`${today.filter((a) => a.outcome === 'unconfirmed').length} not yet confirmed`} icon={<UserCheck />} />
        <Stat label="On the waiting list" value={waiting.length} hint={`${ops.waitlist.filter((w) => w.state === 'booked').length} booked from it today`} icon={<Clock />} />
        <Stat label="Freed slots refilled · this month" value="84%" delta={{ value: '212 visits recovered', up: true }} icon={<Repeat />} />
      </div>
      <Tabs value={tab} onChange={setTab} className="mt-6 mb-5" tabs={[
        { id: 'today', label: 'Today' }, { id: 'waitlist', label: 'Waiting list', count: waiting.length }, { id: 'insights', label: 'Trends' }, { id: 'policy', label: 'Reminders and policy' },
      ]} />
      <div key={tab} className="animate-fade-up">
        {tab === 'today' && <Today appts={today} />}
        {tab === 'waitlist' && <Waitlist />}
        {tab === 'insights' && <Insights />}
        {tab === 'policy' && <PolicyTab rules={ops.rules} policy={ops.policy} />}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
function Today({ appts }: { appts: OpsAppt[] }) {
  const toast = useToast()
  const [sim, setSim] = useState(-1)
  const [result, setResult] = useState<string | null>(null)
  const steps = ['Patient cancels from the WhatsApp reminder', 'Slot released and matched against the waiting list', 'Offered to the best match by WhatsApp', 'Accepted and booked · reminders scheduled']
  return (
    <div className="space-y-5">
      <Card className="p-4 md:p-5 flex flex-col md:flex-row md:items-center gap-4">
        <div className="flex-1">
          <div className="text-[14px] font-semibold">Fill a cancelled slot automatically</div>
          <p className="text-[13px] text-muted mt-0.5">When a patient cancels, the slot is offered to the best waiting-list match and held for 20 minutes.</p>
          {sim >= 0 && (
            <ol className="mt-3 grid sm:grid-cols-4 gap-2">
              {steps.map((s, i) => (
                <li key={s} className={cn('rounded-lg border px-3 py-2 text-[12.5px] flex items-start gap-2', i < sim || sim === 4 ? 'border-emerald-200 bg-emerald-50/60' : i === sim ? 'border-brand-200 bg-brand-50/50' : 'border-line text-muted')}>
                  <span className="mt-0.5 shrink-0">{i < sim || sim === 4 ? <CheckCircle2 className="size-3.5 text-emerald-600" /> : i === sim ? <Loader2 className="size-3.5 animate-spin text-brand" /> : <span className="block size-1.5 mt-1 rounded-full bg-stone-300" />}</span>{s}
                </li>
              ))}
            </ol>
          )}
          {result && <p className="mt-2 text-[13px] text-emerald-800">{result}</p>}
        </div>
        <Button variant="secondary" disabled={sim >= 0 && sim < 4} onClick={async () => {
          setResult(null); setSim(0)
          const r = await simulateCancellation((i) => setSim(i))
          setSim(4)
          if (r.match) { const msg = `${pname(r.match.patientId).split(' ')[0]} took ${pname(r.target.patientId).split(' ')[0]}’s ${fmtTime(r.target.time)} slot with ${dname(r.target.providerId)}`; setResult(msg); toast.success(msg) }
        }}>Simulate a cancellation</Button>
      </Card>

      <Card className="overflow-hidden">
        <Table head={['Time', 'Patient', 'Provider', 'Reminders', 'No-show risk', 'Status', '']}>
          {appts.map((a) => (
            <tr key={a.id} className={cn(a.filledFrom && 'bg-emerald-50/40')}>
              <Td className="tabular-nums font-medium whitespace-nowrap">{fmtTime(a.time)}<div className="text-[12px] text-muted font-normal flex items-center gap-1">{a.mode === 'video' ? <Video className="size-3" /> : <Stethoscope className="size-3" />}{a.mode === 'video' ? 'Video' : 'In person'}</div></Td>
              <Td><div className="flex items-center gap-2.5"><Avatar name={pname(a.patientId)} size={28} /><div className="min-w-0"><div className="text-[13.5px] font-medium truncate">{pname(a.patientId)}</div>{a.filledFrom && <div className="text-[12px] text-emerald-700">From waiting list</div>}</div></div></Td>
              <Td className="text-[13px] whitespace-nowrap">{dname(a.providerId)}</Td>
              <Td><div className="flex items-center gap-1">{a.reminders.map((r, i) => (
                <span key={i} title={`${r.channel} · ${r.state} · ${ago(r.at)}`} className={cn('size-6 rounded-md grid place-items-center [&>svg]:size-3.5', r.state === 'replied' ? 'bg-emerald-50 text-emerald-700' : r.state === 'read' ? 'bg-sky-50 text-sky-700' : 'bg-stone-100 text-stone-600')}>{CH_ICON[r.channel]}</span>
              ))}</div></Td>
              <Td>{['completed', 'cancelled', 'no-show', 'arrived'].includes(a.outcome) ? <span className="text-muted text-[12.5px]">—</span> : <span className={cn('text-[12.5px] tabular-nums font-medium', a.risk > 0.3 ? 'text-amber-700' : 'text-muted')}>{Math.round(a.risk * 100)}%</span>}</Td>
              <Td><Badge tone={OUTCOME[a.outcome].tone}>{OUTCOME[a.outcome].label}</Badge>{a.reason && <div className="text-[11.5px] text-muted mt-1 max-w-[180px] truncate" title={a.reason}>{a.reason}</div>}</Td>
              <Td className="text-right"><RowMenu a={a} /></Td>
            </tr>
          ))}
        </Table>
        <div className="px-5 py-3 border-t border-line flex items-center gap-2 text-[12px] text-muted"><AIBadge>No-show risk</AIBadge> Predicted from attendance history, reminder replies, distance and weather. Patients above 30% get an extra call from the front desk.</div>
      </Card>
    </div>
  )
}

function RowMenu({ a }: { a: OpsAppt }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [modal, setModal] = useState<null | 'no-show' | 'cancelled' | 'rescheduled'>(null)
  const done = ['completed', 'cancelled', 'no-show', 'rescheduled'].includes(a.outcome)
  const act = async (o: Outcome, msg: string) => { setOpen(false); await setOutcome(a.id, o); toast.success(msg) }
  return (
    <div className="relative inline-block">
      <button aria-label="Actions" onClick={() => setOpen((x) => !x)} className="size-8 grid place-items-center rounded-lg hover:bg-ink/5 cursor-pointer"><MoreHorizontal className="size-4.5" /></button>
      <MenuCatcher open={open} onClose={() => setOpen(false)} />
      <MenuPanel open={open} origin="top-right" className="absolute right-0 mt-1 w-52 z-30 bg-surface rounded-xl border border-line shadow-pop p-1 text-left">
        {!done && a.outcome !== 'arrived' && <MenuItem icon={<UserCheck />} onClick={() => act('arrived', `${pname(a.patientId).split(' ')[0]} marked arrived`)}>Mark arrived</MenuItem>}
        {!done && <MenuItem icon={<CheckCircle2 />} onClick={() => act('completed', 'Marked completed')}>Mark completed</MenuItem>}
        {!done && <MenuItem icon={<UserX />} onClick={() => { setOpen(false); setModal('no-show') }}>Mark no-show</MenuItem>}
        {!done && <MenuItem icon={<Repeat />} onClick={() => { setOpen(false); setModal('rescheduled') }}>Reschedule</MenuItem>}
        {!done && <MenuItem icon={<CalendarX2 />} onClick={() => { setOpen(false); setModal('cancelled') }}>Cancel</MenuItem>}
        {a.outcome === 'unconfirmed' && <MenuItem icon={<Phone />} onClick={async () => { setOpen(false); await sendNudge(a.id, 'SMS'); toast.success('Confirmation request sent again by SMS') }}>Send reminder again</MenuItem>}
        {done && <div className="px-3 py-2 text-[12.5px] text-muted">No actions for a closed visit</div>}
      </MenuPanel>
      {modal && <ReasonModal kind={modal} onClose={() => setModal(null)} onSave={async (r) => { await setOutcome(a.id, modal, r); setModal(null); toast.success(modal === 'no-show' ? 'Marked no-show · rebooking link sent' : modal === 'cancelled' ? 'Cancelled · slot offered to the waiting list' : 'Rescheduled · patient notified') }} />}
    </div>
  )
}
function MenuItem({ icon, children, onClick }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void }) {
  return <button onClick={onClick} className="w-full flex items-center gap-2.5 px-3 h-9 rounded-lg text-[13px] hover:bg-stone-50 cursor-pointer [&>svg]:size-4 [&>svg]:text-muted">{icon}{children}</button>
}
function ReasonModal({ kind, onClose, onSave }: { kind: 'no-show' | 'cancelled' | 'rescheduled'; onClose: () => void; onSave: (r: string) => Promise<void> }) {
  const opts = kind === 'no-show' ? NO_SHOW_REASONS : kind === 'cancelled' ? CANCEL_REASONS : RESCHEDULE_REASONS
  const [r, setR] = useState(opts[0])
  const [busy, setBusy] = useState(false)
  return (
    <Modal open onClose={onClose} size="sm" title={kind === 'no-show' ? 'Mark as no-show' : kind === 'cancelled' ? 'Cancel appointment' : 'Reschedule'} subtitle="A reason code is required and kept for reporting."
      footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button loading={busy} onClick={async () => { setBusy(true); await onSave(r); setBusy(false) }}>Save</Button></>}>
      <Field label="Reason code"><Select value={r} onChange={(e) => setR(e.target.value)}>{opts.map((o) => <option key={o}>{o}</option>)}</Select></Field>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
function Waitlist() {
  const { waitlist } = useApptOps()
  const toast = useToast()
  return (
    <Card className="overflow-hidden">
      <Table head={['Patient', 'Wants', 'Preferred window', 'Joined', 'Status', '']}>
        {waitlist.map((w) => (
          <tr key={w.id}>
            <Td><div className="flex items-center gap-2.5"><Avatar name={pname(w.patientId)} size={28} /><div className="min-w-0"><div className="text-[13.5px] font-medium truncate">{pname(w.patientId)}</div>{w.note && <div className="text-[12px] text-muted truncate max-w-[260px]" title={w.note}>{w.note}</div>}</div></div></Td>
            <Td className="text-[13px] whitespace-nowrap">{dname(w.providerId)}<div className="text-[12px] text-muted">{w.mode === 'video' ? 'Video' : 'In person'}</div></Td>
            <Td className="text-[13px]">{w.window}</Td>
            <Td className="text-[12.5px] text-muted whitespace-nowrap">{ago(w.joined)}</Td>
            <Td>{w.state === 'booked' ? <Badge tone="success">Booked</Badge> : w.state === 'offered' ? <Badge tone="info" dot>Offer sent</Badge> : w.priority === 'priority' ? <Badge tone="warning">Priority</Badge> : <Badge>Waiting</Badge>}</Td>
            <Td className="text-right whitespace-nowrap">{w.state === 'waiting' && <Button size="sm" variant="ghost" onClick={async () => { await removeFromWaitlist(w.id); toast.info('Removed from the waiting list') }}>Remove</Button>}</Td>
          </tr>
        ))}
      </Table>
      <div className="px-5 py-3 border-t border-line text-[12px] text-muted">Patients join from the booking screen when no slot suits them, or the front desk adds them. Offers expire after 20 minutes and move to the next match.</div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
function Insights() {
  return (
    <div className="grid xl:grid-cols-[1.3fr_1fr] gap-5">
      <Card>
        <CardHeader title="No-shows and late cancellations" subtitle="Share of booked visits, last 12 weeks" />
        <div className="h-[280px] px-3 pb-4">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={TREND} margin={{ top: 10, right: 20, bottom: 0, left: -12 }}>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="week" tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} unit="%" />
              <Tooltip contentStyle={{ background: 'var(--color-surface)', color: 'var(--color-ink)', border: '1px solid var(--color-line)', borderRadius: 12, fontSize: 12 }} cursor={{ stroke: 'var(--chart-cursor)' }} />
              <ReferenceLine x="W5" stroke="var(--chart-ref)" strokeDasharray="3 3" label={{ value: 'Reminders on', position: 'insideTopRight', fontSize: 11, fill: 'var(--chart-axis)' }} />
              <Line type="monotone" dataKey="noShow" name="No-show %" stroke="var(--brand)" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="cancel" name="Late cancel %" stroke="#94a3b8" strokeWidth={1.75} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="px-5 pb-4 flex gap-5 text-[12px] text-muted"><span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-brand" />No-show</span><span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-slate-400" />Late cancellation</span></div>
      </Card>
      <Card className="overflow-hidden self-start">
        <CardHeader title="By provider" subtitle="Last 30 days" icon={<Sparkles />} />
        <Table head={['Provider', 'Booked', 'No-shows', 'Refilled']}>
          {BY_PROVIDER.map((p) => (
            <tr key={p.id}>
              <Td className="text-[13px] font-medium whitespace-nowrap">{p.name}<div className="text-[12px] text-muted font-normal">{p.dept}</div></Td>
              <Td className="tabular-nums text-[13px]">{p.booked}</Td>
              <Td className={cn('tabular-nums text-[13px]', p.rate > 9 && 'text-amber-700 font-medium')}>{p.noShows} <span className="text-muted">({p.rate}%)</span></Td>
              <Td className="tabular-nums text-[13px]">{p.filled}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------------
function PolicyTab({ rules: r0, policy: p0 }: { rules: ReminderRule[]; policy: Policy }) {
  const toast = useToast()
  const [rules, setRules] = useState(r0)
  const [p, setP] = useState(p0)
  const [busy, setBusy] = useState(false)
  const num = (k: keyof Policy) => (e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, [k]: Number(e.target.value) })
  return (
    <div className="grid xl:grid-cols-2 gap-5">
      <Card>
        <CardHeader title="Reminder schedule" subtitle="Sent in the patient’s language on their preferred channel" icon={<Bell />} />
        <div className="px-5 pb-5 divide-y divide-line">
          {rules.map((x) => (
            <div key={x.id} className="py-3 flex items-center gap-3">
              <span className="size-8 rounded-lg bg-stone-100 grid place-items-center text-ink/70 [&>svg]:size-4">{CH_ICON[x.channel]}</span>
              <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium">{x.when} · {x.channel}</div><div className="text-[12.5px] text-muted">{x.template}</div></div>
              <Toggle checked={x.on} onChange={(v) => setRules((rs) => rs.map((y) => (y.id === x.id ? { ...y, on: v } : y)))} />
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <CardHeader title="No-show and cancellation policy" subtitle="Applies to all locations unless overridden" icon={<UserX />} />
        <div className="px-5 pb-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Grace period" hint="Then marked no-show automatically"><Input type="number" value={p.graceMinutes} onChange={num('graceMinutes')} /></Field>
            <Field label="Late cancellation window" hint="Hours before the visit"><Input type="number" value={p.lateCancelHours} onChange={num('lateCancelHours')} /></Field>
            <Field label="Late cancellation fee" hint={money(p.lateFee)}><Input type="number" value={p.lateFee} onChange={num('lateFee')} /></Field>
            <Field label="No-show fee" hint={money(p.noShowFee)}><Input type="number" value={p.noShowFee} onChange={num('noShowFee')} /></Field>
          </div>
          <Toggle checked={p.waiveFirst} onChange={(v) => setP({ ...p, waiveFirst: v })} label="Waive the fee for a first missed visit" />
          <Toggle checked={p.autoOffer} onChange={(v) => setP({ ...p, autoOffer: v })} label="Offer freed slots to the waiting list automatically" description={`Each offer is held for ${p.offerMinutes} minutes`} />
          <Field label="Membership impact" hint="Members lose priority booking for 30 days after this many no-shows in 90 days"><Input type="number" value={p.membershipStrikes} onChange={num('membershipStrikes')} /></Field>
          <div className="flex justify-end"><Button loading={busy} onClick={async () => { setBusy(true); await saveRules(rules, p); setBusy(false); toast.success('Policy saved · applies to new bookings') }}>Save policy</Button></div>
        </div>
      </Card>
    </div>
  )
}
