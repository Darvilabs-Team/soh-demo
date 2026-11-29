import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle, ArrowRight, Building2, Check, ChevronDown, Clock, Headset, MessageCircle, Paperclip, Phone, PhoneCall, Route, Send, Siren, Stethoscope,
} from '../../components/icons'
import {
  Avatar, Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, Select, SkeletonRows, StatusBadge,
} from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import { api } from '../../lib/api'
import { useAction, useAsync, useToast } from '../../lib/hooks'
import { cn, fmtDate, fmtTime } from '../../lib/utils'
import * as M from '../../lib/mock/portal2'

type Msg = { from: 'me' | 'agent' | 'system'; text: string; at: string }
const QUICK = ['Book an appointment', 'Question about my bill', 'Where are my medicines?', 'My referral to Dr. Batra']

export default function PSupport() {
  const { member, isFamilyManager } = usePortalMember()
  const [cb, setCb] = useState(false)
  const [wa, setWa] = useState(false)
  const chatRef = useRef<HTMLDivElement>(null)
  return (
    <div>
      <div className="mb-6 rounded-2xl bg-rose-700 text-white p-4 md:px-5 flex flex-col sm:flex-row sm:items-center gap-3 animate-fade-up shadow-sm shadow-rose-600/20">
        <span className="size-10 rounded-xl bg-white/15 grid place-items-center shrink-0"><Siren className="size-5" /></span>
        <div className="flex-1"><div className="font-semibold">Medical emergency?</div><div className="text-[13.5px] text-white/85">Chest pain, severe breathlessness, fainting or stroke signs — don’t wait for chat. Call 102 or go to the nearest emergency department.</div></div>
        <a href="tel:102" className="h-10 px-4 rounded-xl bg-surface text-rose-700 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-rose-50"><Phone className="size-4" /> Call 102</a>
      </div>
      <PageHeader eyebrow="24×7 care concierge" title="We’re here for you, day and night" subtitle={`Appointments, bills, referrals, medicines — your concierge handles it${isFamilyManager ? ` for ${member.name.split(' ')[0]} and the whole family` : ''}.`} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <Channel icon={<MessageCircle className="size-5" />} title="Chat now" sub="Avg. reply under 1 min" onClick={() => chatRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })} tone="brand" />
        <Channel icon={<PhoneCall className="size-5" />} title="Request a call-back" sub="We call you within 15 min" onClick={() => setCb(true)} />
        <Channel icon={<span className="font-bold text-[13px]">WA</span>} title="WhatsApp" sub="+977 980-1234567" onClick={() => setWa(true)} wa />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1.3fr_1fr] gap-6">
        <div ref={chatRef}><Chat /></div>
        <div className="space-y-6">
          <Referrals />
          <Faqs />
        </div>
      </div>

      <CallbackModal open={cb} onClose={() => setCb(false)} />
      <WhatsAppModal open={wa} onClose={() => setWa(false)} />
    </div>
  )
}

function Channel({ icon, title, sub, onClick, tone, wa }: { icon: React.ReactNode; title: string; sub: string; onClick: () => void; tone?: 'brand'; wa?: boolean }) {
  return (
    <button onClick={onClick} className="text-left cursor-pointer group animate-fade-up">
      <Card className="p-5 flex items-center gap-4 transition group-hover:shadow-pop group-hover:-translate-y-0.5">
        <span className={cn('size-12 rounded-2xl grid place-items-center text-white shrink-0', tone === 'brand' ? 'bg-brand' : wa ? 'bg-[#075e54]' : 'bg-panel')}>{icon}</span>
        <div className="flex-1"><div className="font-semibold">{title}</div><div className="text-[13px] text-muted">{sub}</div></div>
        <ArrowRight className="size-4 text-stone-300 group-hover:text-ink group-hover:translate-x-0.5 transition" />
      </Card>
    </button>
  )
}

// ------------------------------------------------------------------ Chat
function Chat() {
  const [msgs, setMsgs] = useState<Msg[]>(() => [
    { from: 'system', text: 'Conversation with Sunita Maharjan · Care Concierge', at: new Date(Date.now() - 4 * 60000).toISOString() },
    { from: 'agent', text: 'Namaste Rajesh ji 🙏 I’m Sunita, your care concierge. I can see Dr. Sharma adjusted your water tablet today and your home blood test is booked for tomorrow at 7 AM. How can I help you?', at: new Date(Date.now() - 4 * 60000).toISOString() },
  ])
  const [text, setText] = useState('')
  const [typing, setTyping] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }) }, [msgs.length, typing])
  const send = async (t: string) => {
    if (!t.trim()) return
    setMsgs((m) => [...m, { from: 'me', text: t.trim(), at: new Date().toISOString() }])
    setText('')
    await new Promise((r) => setTimeout(r, 500))
    setTyping(true)
    const reply = await M.conciergeReply(t)
    setTyping(false)
    setMsgs((m) => [...m, { from: 'agent', text: reply, at: new Date().toISOString() }])
  }
  return (
    <Card className="flex flex-col h-[620px] animate-fade-up overflow-hidden">
      <header className="flex items-center gap-3 px-5 h-16 border-b border-line shrink-0">
        <Avatar name="Sunita Maharjan" size={40} online />
        <div className="flex-1"><div className="font-semibold text-[14.5px]">Sunita Maharjan</div><div className="text-[12px] text-emerald-700 flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-emerald-500" />{typing ? 'typing…' : 'Online · Care concierge'}</div></div>
        <Badge tone="brand"><Headset className="size-3.5" /> 24×7</Badge>
      </header>
      <div ref={box} className="flex-1 overflow-y-auto scroll-thin px-5 py-5 space-y-3 bg-[linear-gradient(180deg,var(--color-surface-2),white)]">
        {msgs.map((m, i) => m.from === 'system' ? (
          <div key={i} className="mx-auto w-fit text-[11.5px] text-muted bg-stone-100 rounded-full px-3 py-1">{m.text}</div>
        ) : (
          <div key={i} className={cn('flex gap-2 animate-fade-up', m.from === 'me' ? 'justify-end' : 'justify-start')}>
            {m.from === 'agent' && <Avatar name="Sunita Maharjan" size={28} className="mt-auto" />}
            <div className={cn('max-w-[80%] rounded-2xl px-4 py-2.5', m.from === 'me' ? 'bg-brand text-white rounded-br-md' : 'bg-surface border border-line rounded-bl-md')}>
              <p className="text-[14px] leading-relaxed">{m.text}</p>
              <div className={cn('text-[11px] mt-1 text-right', m.from === 'me' ? 'text-white' : 'text-muted')}>{fmtTime(m.at)}</div>
            </div>
          </div>
        ))}
        {typing && (
          <div className="flex gap-2 items-end animate-fade-up">
            <Avatar name="Sunita Maharjan" size={28} />
            <div className="bg-surface border border-line rounded-2xl rounded-bl-md px-4 py-3 flex gap-1">{[0, 1, 2].map((d) => <span key={d} className="size-2 rounded-full bg-stone-400 animate-bounce" style={{ animationDelay: `${d * 140}ms` }} />)}</div>
          </div>
        )}
      </div>
      <div className="px-4 pt-3 flex gap-2 overflow-x-auto scroll-thin shrink-0">
        {QUICK.map((q) => <button key={q} onClick={() => send(q)} disabled={typing} className="h-8 px-3 rounded-full border border-brand-200 text-brand-700 bg-brand-50/60 text-[12.5px] font-medium whitespace-nowrap hover:bg-brand-50 cursor-pointer disabled:opacity-50">{q}</button>)}
      </div>
      <form className="p-4 flex items-center gap-2 shrink-0" onSubmit={(e) => { e.preventDefault(); send(text) }}>
        <button type="button" className="size-10 rounded-xl grid place-items-center text-ink/70 hover:bg-ink/5 cursor-pointer shrink-0" aria-label="Attach"><Paperclip className="size-5" /></button>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your message…" className="flex-1 h-10 rounded-xl border border-line px-3.5 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/10" />
        <Button type="submit" disabled={!text.trim() || typing} icon={<Send className="size-4" />}><span className="hidden sm:inline">Send</span></Button>
      </form>
    </Card>
  )
}

// ------------------------------------------------------------------ Referrals
function Referrals() {
  const { data, loading } = useAsync(() => api.referrals(), [])
  const mine = useMemo(() => (data ?? []).filter((r) => r.patientId === 'u1'), [data])
  return (
    <Card className="animate-fade-up">
      <CardHeader title="My referrals" subtitle="Your care journey, step by step" icon={<Route />} />
      {loading ? <SkeletonRows rows={2} /> : mine.length === 0 ? <EmptyState icon={<Route />} title="No referrals" body="When your doctor refers you to a specialist, you can follow every step here." /> : (
        <div className="px-5 pb-5 space-y-4">
          {mine.map((r) => {
            const cur = r.steps.findIndex((s) => !s.done)
            return (
              <div key={r.id} className="rounded-2xl border border-line p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex gap-3">
                    <span className="size-10 rounded-xl bg-brand-50 text-brand grid place-items-center shrink-0"><Stethoscope className="size-5" /></span>
                    <div><div className="font-semibold text-[14.5px]">{r.specialty} · {r.to}</div><div className="text-[12.5px] text-muted flex items-center gap-1"><Building2 className="size-3.5" />{r.facility}</div></div>
                  </div>
                  <StatusBadge status={r.stage} />
                </div>
                <p className="text-[13px] text-ink/75 mt-2">{r.reason}</p>
                <ol className="mt-4 relative">
                  {r.steps.map((s, i) => (
                    <li key={s.label} className="flex gap-3 pb-4 last:pb-0 relative">
                      {i < r.steps.length - 1 && <span className={cn('absolute left-[11px] top-6 bottom-0 w-0.5', s.done ? 'bg-brand' : 'bg-stone-200')} />}
                      <span className={cn('relative z-10 size-6 rounded-full grid place-items-center shrink-0', s.done ? 'bg-brand text-white' : i === cur ? 'bg-surface border-2 border-brand animate-pulse-ring' : 'bg-surface border-2 border-stone-200')}>{s.done ? <Check className="size-3.5" /> : i === cur ? <span className="size-2 rounded-full bg-brand" /> : null}</span>
                      <div className="pt-0.5"><div className={cn('text-[13.5px]', s.done ? 'font-medium' : i === cur ? 'font-semibold text-brand-700' : 'text-muted')}>{s.label}</div>{s.at ? <div className="text-[11.5px] text-muted">{fmtDate(s.at)}</div> : i === cur ? <div className="text-[11.5px] text-muted flex items-center gap-1"><Clock className="size-3" /> Next step</div> : null}</div>
                    </li>
                  ))}
                </ol>
                <div className="mt-3 pt-3 border-t border-line flex items-center gap-2 text-[12.5px] text-muted"><Avatar name="Sunita Maharjan" size={22} /> Coordinated by {r.coordinator}</div>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

// ------------------------------------------------------------------ FAQs
function Faqs() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <Card className="animate-fade-up">
      <CardHeader title="Frequently asked questions" />
      <div className="px-5 pb-4 divide-y divide-line">
        {M.FAQS.map((f, i) => (
          <div key={f.q}>
            <button onClick={() => setOpen(open === i ? null : i)} className="w-full flex items-center justify-between gap-3 py-3.5 text-left cursor-pointer">
              <span className="text-[14px] font-medium">{f.q}</span>
              <ChevronDown className={cn('size-4 text-muted shrink-0 transition-transform duration-200', open === i && 'rotate-180')} />
            </button>
            <div className={cn('grid transition-all duration-300', open === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
              <div className="overflow-hidden"><p className="text-[13.5px] text-muted leading-relaxed pb-4">{f.a}</p></div>
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

// ------------------------------------------------------------------ Modals
function CallbackModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [phone, setPhone] = useState('+977 98010 22841')
  const [slot, setSlot] = useState('As soon as possible')
  const [topic, setTopic] = useState('Appointments')
  const [ref, setRef] = useState<string | null>(null)
  const [run, pending] = useAction(M.requestCallback, { success: 'Call-back requested' })
  const close = () => { onClose(); setTimeout(() => setRef(null), 200) }
  return (
    <Modal open={open} onClose={close} size="sm" title={ref ? 'We’ll call you shortly' : 'Request a call-back'} subtitle={ref ? undefined : 'A concierge will call you on this number'}
      footer={ref ? <Button onClick={close}>Done</Button> : <><Button variant="ghost" onClick={close}>Cancel</Button><Button loading={pending} disabled={phone.replace(/\D/g, '').length < 10} icon={<PhoneCall className="size-4" />} onClick={async () => setRef((await run({ phone, slot, topic })).ref)}>Request call</Button></>}>
      {ref ? (
        <div className="text-center py-2">
          <div className="mx-auto size-16 rounded-full bg-emerald-50 text-emerald-600 grid place-items-center animate-fade-up"><PhoneCall className="size-7" /></div>
          <p className="mt-4 text-sm">Reference <b>{ref}</b></p>
          <p className="text-[13px] text-muted mt-1">{slot === 'As soon as possible' ? 'Expect a call within 15 minutes' : `We’ll call ${slot.toLowerCase()}`} on {phone}.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <Field label="Phone number"><Input icon={<Phone />} value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          <Field label="When"><Select value={slot} onChange={(e) => setSlot(e.target.value)}>{['As soon as possible', 'This morning (9–12)', 'This afternoon (12–4)', 'This evening (4–8)', 'Tomorrow morning'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
          <Field label="Topic"><Select value={topic} onChange={(e) => setTopic(e.target.value)}>{['Appointments', 'Billing & insurance', 'Medicines & orders', 'Referrals', 'Technical help', 'Something else'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
        </div>
      )}
    </Modal>
  )
}
function WhatsAppModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const cells = useMemo(() => { let h = 2166136261; return Array.from({ length: 625 }, () => { h = (h * 16777619 + 7) >>> 0; return (h >> 13) & 1 }) }, [])
  const finder = (x: number, y: number) => (x < 7 && y < 7) || (x > 17 && y < 7) || (x < 7 && y > 17)
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Continue on WhatsApp" subtitle="Verified business account · end-to-end encrypted"
      footer={<><Button variant="ghost" onClick={onClose}>Close</Button><button className="h-10 px-4 rounded-xl text-sm font-medium text-white bg-[#075e54] hover:brightness-110 inline-flex items-center gap-2 cursor-pointer active:scale-[0.98] transition" onClick={() => { toast.success('Opening WhatsApp · chat with Meridian Care Concierge'); onClose() }}><MessageCircle className="size-4" />Continue on WhatsApp</button></>}>
      <div className="text-center">
        <div className="inline-block rounded-3xl p-4 bg-gradient-to-br from-[#25d366]/15 to-[#128c7e]/10 border border-[#25d366]/30">
          <div className="rounded-2xl bg-surface p-3 shadow-card relative">
            <svg viewBox="0 0 25 25" className="size-48" shapeRendering="crispEdges">
              {cells.map((on, i) => { const x = i % 25, y = Math.floor(i / 25); return !finder(x, y) && on ? <rect key={i} x={x} y={y} width={1} height={1} rx={0.3} fill="#075e54" /> : null })}
              {[[0, 0], [18, 0], [0, 18]].map(([x, y]) => <g key={`${x}-${y}`}><rect x={x} y={y} width={7} height={7} rx={1.5} fill="#075e54" /><rect x={x + 1} y={y + 1} width={5} height={5} rx={1} fill="white" /><rect x={x + 2} y={y + 2} width={3} height={3} rx={0.8} fill="#25d366" /></g>)}
              <rect x={9.5} y={9.5} width={6} height={6} rx={1.5} fill="white" />
            </svg>
            <span className="absolute inset-0 m-auto size-9 rounded-xl bg-[#075e54] text-white grid place-items-center font-bold text-[11px]">WA</span>
          </div>
        </div>
        <p className="mt-4 font-semibold">Scan with your phone camera</p>
        <p className="text-[13px] text-muted">or message <b className="text-ink">+977 980-1234567</b></p>
        <div className="mt-4 rounded-xl bg-stone-50 border border-line p-3 text-[12.5px] text-muted flex gap-2 text-left"><AlertTriangle className="size-4 shrink-0 text-amber-600" /> Don’t share passwords or card numbers on WhatsApp. Our team will never ask for them.</div>
      </div>
    </Modal>
  )
}
