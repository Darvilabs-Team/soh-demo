// Actionable panels for a dependent's portal tabs (Family account manager view).
// Each tab gets a real task for that person: pay their bill, message their care
// team, refill their medicine, change their plan. State lives at module level so
// it survives tab switches for the rest of the session, like the fake backend.

import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Activity, BellRing, Check, CreditCard, FileText, Pill, Receipt, Send, ShieldCheck, Sparkles, Truck } from 'lucide-react'
import { Avatar, Badge, Button, Card, CardHeader, Modal, StatusBadge, Textarea } from './ui'
import { useToast } from '../lib/hooks'
import { cn, sleep } from '../lib/utils'
import type { Member } from './PatientShell'

export type MemberData = {
  conditions: string[]; meds: string[]
  visits: { date: string; what: string; who: string }[]
  vaccines: { name: string; status: string }[]
  bills: { label: string; amount: string; status: string }[]
  plan: string; monitoring: string
}

type Msg = { from: 'me' | 'team'; who: string; text: string; at: string }
const now = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
const THREADS: Record<string, Msg[]> = {
  'm-kamala': [{ from: 'team', who: 'Dr. Rohan Mehta', text: 'Your TSH result is due. Please book the blood test before Thursday so I can review it at your next visit.', at: 'Mon 10:12' }],
  'm-aarohi': [{ from: 'team', who: 'Dr. Vikram Rao', text: 'How is the skin responding to the gel? Send a photo in good light if you can, and I will check progress.', at: 'Tue 16:40' }],
  'm-hari': [{ from: 'team', who: 'Respiratory nurse · Sita', text: 'Hari ji’s oxygen readings dipped this week. Please make sure the evening inhaler is taken. I will call at 6 PM.', at: 'Today 09:05' }],
}
const REPLY: Record<string, string> = {
  'm-kamala': 'Thank you. I have added the TSH test to the home-collection slot tomorrow at 7:30 AM. — Dr. Mehta’s team',
  'm-aarohi': 'Thanks! The photo shows good improvement. Keep going for another 6 weeks. — Dr. Rao',
  'm-hari': 'Thank you for letting us know. The nurse will call in 15 minutes to check his breathing. — Care team',
}
const paid = new Set<string>()
const refilled = new Set<string>()
const reminded = new Set<string>()
let familyPlanFor: string | null = null

const METHODS = [
  { id: 'esewa', label: 'eSewa', tone: 'bg-[#60bb46]' },
  { id: 'khalti', label: 'Khalti', tone: 'bg-[#5c2d91]' },
  { id: 'card', label: 'Card', tone: 'bg-panel' },
  { id: 'fonepay', label: 'Fonepay', tone: 'bg-[#c8102e]' },
]

export function MemberFocus({ member, area, d }: { member: Member; area: string; d: MemberData }) {
  const first = member.name.split(' ')[0]
  if (area === 'billing') return <BillsPanel member={member} first={first} d={d} />
  if (area === 'messages') return <MessagesPanel member={member} first={first} />
  if (area === 'orders') return <OrdersPanel member={member} first={first} d={d} />
  if (area === 'membership') return <PlanPanel member={member} first={first} d={d} />
  if (area === 'health') return <HealthPanel member={member} first={first} d={d} />
  return <RecordsPanel member={member} first={first} d={d} />
}

function BillsPanel({ member, first, d }: { member: Member; first: string; d: MemberData }) {
  const toast = useToast()
  const [, force] = useState(0)
  const [open, setOpen] = useState<MemberData['bills'][number] | null>(null)
  const [method, setMethod] = useState('esewa')
  const [busy, setBusy] = useState(false)
  const key = (b: { label: string }) => `${member.id}:${b.label}`
  const status = (b: MemberData['bills'][number]) => (paid.has(key(b)) ? 'paid' : b.status)
  const due = d.bills.filter((b) => status(b) === 'due')
  return (
    <Card className="p-5 md:p-6 animate-fade-up">
      <CardHeader icon={<Receipt />} title={`${first}'s bills`} subtitle={due.length ? `${due.length} bill due. You can pay on ${first}'s behalf.` : 'Nothing due. All bills are settled.'} />
      <div className="mt-4 divide-y divide-line">
        {d.bills.map((b) => (
          <div key={b.label} className="flex flex-wrap items-center gap-3 py-3">
            <span className="size-9 rounded-xl bg-brand-50 text-brand grid place-items-center shrink-0"><CreditCard className="size-4" /></span>
            <span className="flex-1 min-w-0"><span className="block text-sm font-medium">{b.label}</span><span className="block text-[12.5px] text-muted">Billed to {member.name}</span></span>
            <span className="tabular-nums font-semibold">{b.amount}</span>
            <StatusBadge status={status(b)} />
            {status(b) === 'due' && <Button size="sm" onClick={() => setOpen(b)}>Pay now</Button>}
          </div>
        ))}
      </div>
      <Modal open={!!open} onClose={() => !busy && setOpen(null)} size="sm" title={`Pay for ${first}`} subtitle={open ? `${open.label} · ${open.amount}` : ''}
        footer={<><Button variant="ghost" onClick={() => setOpen(null)} disabled={busy}>Cancel</Button><Button loading={busy} onClick={async () => {
          setBusy(true); await sleep(1400); paid.add(key(open!)); setBusy(false); setOpen(null); force((x) => x + 1); window.dispatchEvent(new Event('soh:member-update'))
          toast.success(`Paid ${open!.amount} for ${first} · receipt sent to your email`)
        }}>Pay {open?.amount}</Button></>}>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Payment method">
          {METHODS.map((m) => (
            <button key={m.id} type="button" role="radio" aria-checked={method === m.id} onClick={() => setMethod(m.id)}
              className={cn('h-14 rounded-xl border flex items-center gap-2.5 px-3 text-sm font-medium cursor-pointer transition', method === m.id ? 'border-brand ring-2 ring-brand/20 bg-brand-50/40' : 'border-line hover:border-ink/20')}>
              <span className={cn('size-7 rounded-lg text-white text-[11px] font-bold grid place-items-center', m.tone)}>{m.label[0]}</span>{m.label}
              {method === m.id && <Check className="size-4 text-brand ml-auto" />}
            </button>
          ))}
        </div>
        <p className="text-[12.5px] text-muted mt-4 flex gap-1.5"><ShieldCheck className="size-4 text-brand shrink-0" />Paid from your account under delegated family consent. The receipt is saved to both of your records.</p>
      </Modal>
    </Card>
  )
}

function MessagesPanel({ member, first }: { member: Member; first: string }) {
  const [msgs, setMsgs] = useState<Msg[]>(() => (THREADS[member.id] ??= []))
  const [text, setText] = useState('')
  const [typing, setTyping] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { setMsgs(THREADS[member.id] ??= []) }, [member.id])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [msgs.length, typing])
  const send = async () => {
    const t = text.trim(); if (!t) return
    const list = THREADS[member.id]
    list.push({ from: 'me', who: 'You (on behalf of ' + first + ')', text: t, at: now() }); setMsgs([...list]); setText('')
    setTyping(true); await sleep(1800); setTyping(false)
    list.push({ from: 'team', who: 'Care team', text: REPLY[member.id] ?? 'Thank you. The care team will reply shortly.', at: now() }); setMsgs([...list])
  }
  return (
    <Card className="p-5 md:p-6 animate-fade-up">
      <CardHeader icon={<Send />} title={`Message ${first}'s care team`} subtitle={`Messages are sent on ${first}'s behalf and marked as from a family manager.`} />
      <div className="mt-4 rounded-2xl bg-stone-50 border border-line p-4 space-y-3 max-h-80 overflow-y-auto" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={cn('flex gap-2.5', m.from === 'me' && 'flex-row-reverse')}>
            <Avatar name={m.from === 'me' ? 'Kamala Shrestha' : m.who} size={30} />
            <div className={cn('max-w-[78%] rounded-2xl px-3.5 py-2.5 text-[14px]', m.from === 'me' ? 'bg-brand text-white' : 'bg-surface border border-line')}>
              <div className={cn('text-[11.5px] font-semibold mb-0.5', m.from === 'me' ? 'text-white/75' : 'text-muted')}>{m.who} · {m.at}</div>{m.text}
            </div>
          </div>
        ))}
        {typing && <div className="text-[12.5px] text-muted flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-muted animate-pulse" /> Care team is typing…</div>}
        <div ref={end} />
      </div>
      <div className="mt-3 flex gap-2 items-end">
        <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Write to ${first}'s care team…`} aria-label="Message"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} />
        <Button icon={<Send className="size-4" />} onClick={send} disabled={!text.trim() || typing}>Send</Button>
      </div>
    </Card>
  )
}

function OrdersPanel({ member, first, d }: { member: Member; first: string; d: MemberData }) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const [, force] = useState(0)
  const meds = d.meds.filter((m) => m !== 'None')
  return (
    <Card className="p-5 md:p-6 animate-fade-up">
      <CardHeader icon={<Pill />} title={`Refill ${first}'s medicines`} subtitle="Delivered to the family address. Payment is taken from your account." />
      {meds.length === 0 ? <p className="text-sm text-muted mt-4">{first} has no repeat prescriptions.</p> : (
        <div className="mt-4 divide-y divide-line">
          {meds.map((m) => {
            const k = `${member.id}:${m}`
            return (
              <div key={m} className="flex flex-wrap items-center gap-3 py-3">
                <span className="flex-1 min-w-0 text-sm font-medium">{m}</span>
                {refilled.has(k)
                  ? <Badge tone="success"><Truck className="size-3.5" /> Arriving today, 5–7 PM</Badge>
                  : <Button size="sm" variant="secondary" loading={busy === k} onClick={async () => { setBusy(k); await sleep(1200); refilled.add(k); setBusy(null); force((x) => x + 1); toast.success(`Refill ordered for ${first}`) }}>Order refill</Button>}
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

function PlanPanel({ member, first, d }: { member: Member; first: string; d: MemberData }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [, force] = useState(0)
  const covered = d.plan.includes('covered') || familyPlanFor === member.id
  return (
    <Card className="p-5 md:p-6 animate-fade-up">
      <CardHeader icon={<Sparkles />} title={`${first}'s plan`} subtitle={covered ? 'Covered by your Family Care membership.' : 'Not on a membership yet.'} />
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-line p-4">
        <span className="flex-1 min-w-0"><span className="block font-semibold">{covered ? 'Family Care' : d.plan}</span>
          <span className="block text-[13px] text-muted">{covered ? '15% off consultations · free text consults · priority booking' : 'Add for Rs. 450 a month: 15% off visits, free text consults, home sample collection'}</span></span>
        {covered ? <Badge tone="success"><Check className="size-3.5" /> Active</Badge>
          : <Button loading={busy} onClick={async () => { setBusy(true); await sleep(1300); familyPlanFor = member.id; setBusy(false); force((x) => x + 1); toast.success(`${first} added to Family Care`) }}>Add {first} to Family Care</Button>}
      </div>
    </Card>
  )
}

function HealthPanel({ member, first, d }: { member: Member; first: string; d: MemberData }) {
  const toast = useToast()
  const [, force] = useState(0)
  return (
    <Card className="p-5 md:p-6 animate-fade-up">
      <CardHeader icon={<Activity />} title={`${first}'s health today`} subtitle={d.monitoring} />
      <div className="mt-4 divide-y divide-line">
        {d.meds.filter((m) => m !== 'None').map((m) => {
          const k = `${member.id}:${m}`
          return (
            <div key={m} className="flex flex-wrap items-center gap-3 py-3">
              <span className="flex-1 min-w-0 text-sm">{m}</span>
              {reminded.has(k) ? <Badge tone="brand"><BellRing className="size-3.5" /> Reminder on</Badge>
                : <Button size="sm" variant="ghost" icon={<BellRing className="size-4" />} onClick={() => { reminded.add(k); force((x) => x + 1); toast.success(`${first} will get a reminder on WhatsApp`) }}>Remind {first}</Button>}
            </div>
          )
        })}
        {d.meds.every((m) => m === 'None') && <p className="text-sm text-muted py-3">No daily medicines to track.</p>}
      </div>
    </Card>
  )
}

function RecordsPanel({ member, first, d }: { member: Member; first: string; d: MemberData }) {
  const nav = useNavigate()
  return (
    <Card className="p-5 md:p-6 animate-fade-up">
      <CardHeader icon={<FileText />} title={`${first}'s visit summaries`} subtitle="Notes approved by the treating doctor and shared with you." />
      <div className="mt-4 divide-y divide-line">
        {d.visits.map((v) => (
          <div key={v.what} className="flex flex-wrap items-center gap-3 py-3">
            <span className="w-24 text-[13px] text-muted shrink-0">{v.date}</span>
            <span className="flex-1 min-w-0"><span className="block text-sm font-medium">{v.what}</span><span className="block text-[12.5px] text-muted">{v.who} · signed</span></span>
            <Button size="sm" variant="ghost" onClick={() => nav('/portal/messages')}>Ask a question</Button>
          </div>
        ))}
      </div>
      <p className="text-[12.5px] text-muted mt-3 flex gap-1.5"><ShieldCheck className="size-4 text-brand shrink-0" />{member.name} controls this sharing and can withdraw it at any time.</p>
    </Card>
  )
}

/** Current status of a dependent's bill, including payments made this session. */
export const billStatus = (memberId: string, b: { label: string; status: string }) => (paid.has(`${memberId}:${b.label}`) ? 'paid' : b.status)
