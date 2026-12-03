import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, Bot, CalendarPlus, Check, CheckCheck, ChevronDown, Clock, CreditCard, Grid3x3, Headset, MessageCircle, MessagesSquare, Mic, MicOff,
  Pause, Phone, PhoneCall, PhoneIncoming, PhoneOff, Play, RefreshCw, Route, Send, ShieldAlert, Sparkles, Stethoscope, UserPlus, Users, X, Zap,
} from '../../components/icons'
import {
  AIBadge, Avatar, Badge, Button, Card, Confidence, EmptyState, Field, HumanReviewNote, Input, Modal, PageHeader, Segmented, Select, Skeleton,
  SkeletonRows, StatusBadge, Textarea,
} from '../../components/ui'
import { api } from '../../lib/api'
import { PATIENTS, PROVIDERS, type Referral } from '../../lib/data'
import { ROLE_USER, useAction, useAsync, useSession, useToast } from '../../lib/hooks'
import { ago, cn, fmtDate, fmtDay, fmtTime, money } from '../../lib/utils'
import {
  CANNED, FACILITIES, JOURNEYS, SPECIALTIES, regenerateSupportReply, sendSupportMessage, supportAction, supportThreads, updateThread,
  type Channel, type SupportThread,
} from '../../lib/mock/care'
import { MenuCatcher, MenuPanel } from '../../components/motion'

const patientOf = (id: string) => PATIENTS.find((p) => p.id === id) ?? PATIENTS[0]
// WhatsApp's header green: its brand #25d366 only scores 2:1 under white.
const WA = '#075e54'

const CH: Record<Channel, { label: string; icon: ReactNode; cls: string }> = {
  whatsapp: { label: 'WhatsApp', icon: <MessageCircle />, cls: 'bg-[var(--wa-chip-bg)] text-[var(--wa-chip-ink)] ring-[var(--wa-chip-ring)]' },
  chat: { label: 'In-app chat', icon: <MessagesSquare />, cls: 'bg-brand-50 text-brand-700 ring-brand-200' },
  callback: { label: 'Call-back', icon: <PhoneIncoming />, cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  call: { label: 'Call', icon: <Phone />, cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
}
const ChannelIcon = ({ c, size = 28 }: { c: Channel; size?: number }) => (
  <span className={cn('grid place-items-center rounded-lg ring-1 ring-inset shrink-0 [&>svg]:size-3.5', CH[c].cls)} style={{ width: size, height: size }}>{CH[c].icon}</span>
)

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t) }, [ms])
  return now
}
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function Sla({ t, now }: { t: SupportThread; now: number }) {
  if (t.status === 'resolved') return <span className="inline-flex items-center gap-1 text-[11.5px] text-emerald-700 font-medium"><Check className="size-3" /> Resolved</span>
  if (t.status === 'pending') return <span className="inline-flex items-center gap-1 text-[11.5px] text-muted font-medium"><Pause className="size-3" /> Awaiting patient</span>
  const rem = (new Date(t.opened).getTime() + t.slaMins * 60000 - now) / 1000
  const breached = rem < 0
  return (
    <span className={cn('inline-flex items-center gap-1 text-[11.5px] font-semibold tabular-nums', breached ? 'text-rose-600' : rem < 300 ? 'text-amber-600' : 'text-muted')}>
      <Clock className="size-3" /> {breached ? `Breached +${mmss(-rem)}` : `${mmss(rem)} left`}
    </span>
  )
}

type AgentStatus = 'available' | 'busy' | 'away'
const STATUS: Record<AgentStatus, { label: string; dot: string }> = {
  available: { label: 'Available', dot: 'bg-emerald-500' },
  busy: { label: 'Busy', dot: 'bg-amber-500' },
  away: { label: 'Away', dot: 'bg-stone-400' },
}

export default function Support() {
  const { role } = useSession()
  const me = ROLE_USER[role ?? 'concierge'].name
  const toast = useToast()
  const now = useNow()
  const threads = useAsync(() => supportThreads(), [])
  const [sel, setSel] = useState<string | null>(null)
  const [channel, setChannel] = useState<'all' | Channel>('all')
  const [queue, setQueue] = useState<'open' | 'mine' | 'unassigned' | 'resolved'>('open')
  const [status, setStatus] = useState<AgentStatus>('available')
  const [statusOpen, setStatusOpen] = useState(false)
  const [mobileThread, setMobileThread] = useState(false)

  const all = threads.data ?? []
  const filtered = all
    .filter((t) => channel === 'all' || t.channel === channel || (channel === 'callback' && t.channel === 'call'))
    .filter((t) => (queue === 'open' ? t.status !== 'resolved' : queue === 'mine' ? t.assignee === me && t.status !== 'resolved' : queue === 'unassigned' ? !t.assignee && t.status !== 'resolved' : t.status === 'resolved'))
    .sort((a, b) => {
      const pr = { urgent: 0, high: 1, normal: 2 }
      return pr[a.priority] - pr[b.priority] || (new Date(a.opened).getTime() + a.slaMins * 60000) - (new Date(b.opened).getTime() + b.slaMins * 60000)
    })
  useEffect(() => { if (!sel && filtered.length) setSel(filtered[0].id) }, [filtered.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const current = all.find((t) => t.id === sel) ?? null
  const upsert = (t: SupportThread) => threads.setData((d) => d?.map((x) => (x.id === t.id ? t : x)))

  const waiting = all.filter((t) => t.status === 'new').length
  const assignToMe = async (t: SupportThread) => {
    const u = await updateThread(t.id, { assignee: me, status: t.status === 'new' ? 'open' : t.status }, `Assigned to ${me}`)
    upsert(u)
    toast.success(`Conversation with ${patientOf(t.patientId).name.split(' ')[0]} assigned to you`)
  }

  return (
    <div>
      <PageHeader
        eyebrow="24×7 concierge"
        title="Support inbox"
        subtitle="Omnichannel patient support — WhatsApp, in-app chat and call-backs in one queue, with AI-suggested replies and full patient context."
        actions={
          <div className="relative">
            <button onClick={() => setStatusOpen((o) => !o)} className="h-10 pl-3 pr-2.5 rounded-xl border border-line bg-surface shadow-xs inline-flex items-center gap-2.5 text-sm font-medium cursor-pointer hover:border-stone-300">
              <Avatar name={me} size={24} />
              <span className={cn('size-2 rounded-full', STATUS[status].dot)} />
              {STATUS[status].label}
              <ChevronDown className="size-4 text-muted" />
            </button>
            <MenuCatcher open={statusOpen} onClose={() => setStatusOpen(false)} className="z-30" />
            <MenuPanel open={statusOpen} origin="top-right" className="absolute right-0 mt-2 w-60 z-40 bg-surface rounded-2xl border border-line shadow-pop p-1.5">

                  {(Object.keys(STATUS) as AgentStatus[]).map((s) => (
                    <button key={s} onClick={() => { setStatus(s); setStatusOpen(false); toast.info(s === 'available' ? 'You are available · new conversations will be routed to you' : s === 'busy' ? 'Busy · only urgent conversations will be routed' : 'Away · conversations re-routed to Ravi Kumar') }} className={cn('w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-sm hover:bg-stone-50 cursor-pointer', status === s && 'bg-stone-50')}>
                      <span className={cn('size-2.5 rounded-full', STATUS[s].dot)} />
                      <span className="flex-1">{STATUS[s].label}</span>
                      {status === s && <Check className="size-4 text-brand" />}
                    </button>
                  ))}
                </MenuPanel>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5 animate-fade-up">
        {[
          { l: 'Waiting now', v: threads.loading ? '—' : String(waiting), i: <Headset />, tone: 'text-amber-600 bg-amber-50' },
          { l: 'First response (median)', v: '1m 48s', i: <Zap />, tone: 'text-brand bg-brand-50' },
          { l: 'SLA met · 7 days', v: '96.4%', i: <Clock />, tone: 'text-emerald-600 bg-emerald-50' },
          { l: 'CSAT', v: '4.8 / 5', i: <Users />, tone: 'text-ai bg-ai-50' },
        ].map((s) => (
          <Card key={s.l} className="px-4 py-3.5 flex items-center gap-3">
            <span className={cn('size-9 rounded-xl grid place-items-center [&>svg]:size-4', s.tone)}>{s.i}</span>
            <div className="min-w-0"><div className="text-[12px] text-muted truncate">{s.l}</div><div className="text-[18px] font-semibold tabular-nums leading-tight">{s.v}</div></div>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden animate-fade-up grid lg:grid-cols-[330px_minmax(0,1fr)] xl:grid-cols-[330px_minmax(0,1fr)_300px] lg:h-[calc(100vh-300px)] lg:min-h-[640px]">
        {/* queue */}
        <aside className={cn('border-r border-line flex flex-col min-h-0', mobileThread && 'hidden lg:flex')}>
          <div className="p-3 border-b border-line space-y-2.5">
            <Segmented className="w-full [&>button]:flex-1" value={queue} onChange={setQueue} options={[{ id: 'open', label: 'Open' }, { id: 'mine', label: 'Mine' }, { id: 'unassigned', label: 'New' }, { id: 'resolved', label: 'Done' }]} />
            <div className="flex gap-1.5 overflow-x-auto scroll-thin">
              {(['all', 'whatsapp', 'chat', 'callback'] as const).map((c) => (
                <button key={c} onClick={() => setChannel(c)} className={cn('h-7 px-2.5 rounded-lg text-[12px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition cursor-pointer [&>svg]:size-3.5', channel === c ? 'bg-panel text-white' : 'bg-stone-100 text-ink/70 hover:bg-stone-200')}>
                  {c !== 'all' && CH[c].icon}{c === 'all' ? 'All channels' : CH[c].label}
                  <span className="tabular-nums opacity-60">{all.filter((t) => t.status !== 'resolved' && (c === 'all' || t.channel === c)).length}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto scroll-thin">
            {threads.loading ? <SkeletonRows rows={6} /> : filtered.length === 0 ? (
              <EmptyState icon={<Check />} title="Nothing here" body="No conversations match this view." />
            ) : filtered.map((t) => {
              const p = patientOf(t.patientId)
              const last = t.messages[t.messages.length - 1]
              const unread = t.status === 'new'
              return (
                <div key={t.id} onClick={() => { setSel(t.id); setMobileThread(true) }} className={cn('px-3.5 py-3 border-b border-line cursor-pointer transition relative', sel === t.id ? 'bg-brand-50/70' : 'hover:bg-stone-50')}>
                  {sel === t.id && <span className="absolute left-0 top-0 bottom-0 w-0.5 bg-brand" />}
                  <div className="flex items-start gap-3">
                    <div className="relative">
                      <Avatar name={p.name} size={36} />
                      <span className="absolute -bottom-1 -right-1"><ChannelIcon c={t.channel} size={18} /></span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn('text-[13.5px] truncate', unread ? 'font-semibold' : 'font-medium')}>{p.name}</span>
                        <span className="text-[11px] text-muted shrink-0">{ago(last.at)}</span>
                      </div>
                      <div className="text-[12.5px] text-ink/80 truncate">{t.subject}</div>
                      <div className="text-[12px] text-muted truncate mt-0.5">{last.from === 'agent' ? 'You: ' : ''}{last.text}</div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5">
                          {t.priority !== 'normal' && <Badge tone={t.priority === 'urgent' ? 'danger' : 'warning'} className="h-5 text-[10.5px]">{t.priority}</Badge>}
                          <Sla t={t} now={now} />
                        </span>
                        {!t.assignee && t.status !== 'resolved' ? (
                          <button onClick={(e) => { e.stopPropagation(); assignToMe(t) }} className="text-[11.5px] font-medium text-brand hover:underline cursor-pointer inline-flex items-center gap-1"><UserPlus className="size-3" /> Assign to me</button>
                        ) : <span className="text-[11px] text-muted truncate">{t.assignee === me ? 'You' : t.assignee}</span>}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </aside>

        {/* conversation */}
        <section className={cn('flex flex-col min-h-[600px] lg:min-h-0 min-w-0', !mobileThread && 'hidden lg:flex')}>
          {current ? <Conversation key={current.id} t={current} me={me} now={now} onBack={() => setMobileThread(false)} onUpdate={upsert} onAssign={() => assignToMe(current)} /> : threads.loading ? <div className="p-6"><Skeleton className="h-10 w-64" /><Skeleton className="h-64 mt-6" /></div> : <EmptyState icon={<MessagesSquare />} title="Select a conversation" />}
        </section>

        {/* context */}
        <aside className="hidden xl:flex flex-col border-l border-line min-h-0 overflow-y-auto scroll-thin bg-stone-50/40">
          {current && <PatientContext t={current} threads={all} onOpen={setSel} />}
        </aside>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------- conversation
type ActionKind = 'book' | 'referral' | 'payment' | 'escalate' | 'outcome' | 'dialer' | null

function Conversation({ t, me, now, onBack, onUpdate, onAssign }: { t: SupportThread; me: string; now: number; onBack: () => void; onUpdate: (t: SupportThread) => void; onAssign: () => void }) {
  // Nurses see payment status only, so they don't send payment links.
  const statusOnly = useSession().role === 'team'
  const p = patientOf(t.patientId)
  const toast = useToast()
  const wa = t.channel === 'whatsapp'
  const call = t.channel === 'callback' || t.channel === 'call'
  const [draft, setDraft] = useState('')
  const [fromAi, setFromAi] = useState(false)
  const [suggestion, setSuggestion] = useState({ text: t.aiSuggestion, confidence: t.aiConfidence, hidden: t.status === 'resolved' })
  const [regen, setRegen] = useState(false)
  const [cannedOpen, setCannedOpen] = useState(false)
  const [action, setAction] = useState<ActionKind>(null)
  const [callSecs, setCallSecs] = useState(0)
  const endRef = useRef<HTMLDivElement>(null)
  const [send, sending] = useAction(sendSupportMessage)

  useEffect(() => { const c = endRef.current?.closest('.overflow-y-auto') as HTMLElement | null; if (c) c.scrollTo({ top: c.scrollHeight, behavior: 'smooth' }) }, [t.messages.length])

  const doSend = async () => {
    const text = draft.trim()
    if (!text) return
    const u = await send(t.id, text, fromAi)
    onUpdate(u)
    setDraft('')
    if (fromAi) { setFromAi(false); setSuggestion((s) => ({ ...s, hidden: true })) }
  }
  const note = async (patch: Partial<SupportThread>, sys: string) => onUpdate(await updateThread(t.id, patch, sys))

  return (
    <>
      <header className="px-4 sm:px-5 py-3 border-b border-line flex items-center gap-3">
        <button onClick={onBack} className="lg:hidden -ml-1 p-1.5 rounded-lg hover:bg-stone-100 cursor-pointer"><ArrowLeft className="size-4" /></button>
        <Avatar name={p.name} size={38} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-[14.5px] truncate">{p.name}</span>
            <span className={cn('inline-flex items-center gap-1 h-5 px-1.5 rounded-md text-[11px] font-medium ring-1 ring-inset [&>svg]:size-3', CH[t.channel].cls)}>{CH[t.channel].icon}{CH[t.channel].label}</span>
          </div>
          <div className="text-[12px] text-muted truncate">{t.subject} · <Sla t={t} now={now} /></div>
        </div>
        <div className="flex items-center gap-2">
          {!t.assignee && <Button size="sm" variant="outline" icon={<UserPlus className="size-3.5" />} onClick={onAssign}>Assign to me</Button>}
          <Select value={t.status} onChange={(e) => { const s = e.target.value as SupportThread['status']; note({ status: s }, `Status changed to ${s} by ${me}`); toast.success(`Conversation marked ${s}`) }} className="h-8 text-[13px] w-[120px] hidden sm:block">
            {['new', 'open', 'pending', 'resolved'].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
          </Select>
        </div>
      </header>

      <div className={cn('flex-1 overflow-y-auto scroll-thin px-4 sm:px-6 py-5 space-y-3', wa ? 'bg-[var(--wa-canvas)]' : 'bg-surface')} style={wa ? { backgroundImage: 'radial-gradient(var(--wa-dots) 1px, transparent 1px)', backgroundSize: '14px 14px' } : undefined}>
        {wa && <div className="mx-auto w-fit text-[11.5px] text-[var(--wa-note-ink)] bg-[var(--wa-note-bg)] rounded-lg px-3 py-1.5 shadow-xs text-center max-w-sm">🔒 Messages are end-to-end encrypted. Business account verified · Meridian Care</div>}
        {call && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="size-10 rounded-xl bg-amber-100 text-amber-700 grid place-items-center"><PhoneCall className="size-5" /></span>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-semibold">Call-back requested · {p.phone}</div>
              <div className="text-[12.5px] text-muted">Requested {ago(t.opened)} · SLA {t.slaMins} min · preferred language {p.city === 'Kathmandu' || p.city === 'Chitwan' ? 'Nepali' : 'English'}</div>
            </div>
            <Button icon={<Phone className="size-4" />} onClick={() => setAction('dialer')}>Call now</Button>
          </div>
        )}
        {t.messages.map((m, i) => {
          if (m.from === 'system') return <div key={i} className="flex justify-center"><span className={cn('text-[11.5px] px-3 py-1 rounded-lg max-w-[85%] text-center', wa ? 'bg-[var(--wa-system-bg)] text-[var(--wa-note-ink)] shadow-xs' : 'bg-stone-100 text-muted')}>{m.text} · {fmtTime(m.at)}</span></div>
          const mine = m.from === 'agent'
          const bot = m.from === 'bot'
          return (
            <div key={i} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[78%] px-3.5 py-2 text-[13.5px] leading-relaxed shadow-xs',
                wa ? (mine ? 'bg-[var(--wa-out)] text-[var(--wa-ink)] rounded-2xl rounded-tr-md' : 'bg-[var(--wa-in)] text-[var(--wa-ink)] rounded-2xl rounded-tl-md')
                  : mine ? 'bg-brand text-white rounded-2xl rounded-br-md' : bot ? 'bg-ai-50 text-ink rounded-2xl rounded-bl-md ring-1 ring-ai-100' : 'bg-stone-100 text-ink rounded-2xl rounded-bl-md')}>
                {bot && <div className="text-[11px] font-semibold text-ai mb-0.5 inline-flex items-center gap-1"><Bot className="size-3" /> Meridian assistant</div>}
                <div className="whitespace-pre-wrap">{m.text}</div>
                <div className={cn('mt-0.5 flex items-center justify-end gap-1 text-[10.5px]', wa ? (mine ? 'text-[var(--wa-meta-out)]' : 'text-[var(--wa-meta)]') : mine ? 'text-white/70' : 'text-muted')}>
                  {fmtTime(m.at)}
                  {mine && (m.status === 'read' ? <CheckCheck className={cn('size-3.5', wa ? 'text-[var(--wa-tick)]' : 'text-white')} /> : m.status === 'delivered' ? <CheckCheck className="size-3.5" /> : <Check className="size-3.5" />)}
                </div>
              </div>
            </div>
          )
        })}
        <div ref={endRef} />
      </div>

      {/* AI suggestion */}
      {!suggestion.hidden && (
        <div className="mx-3 sm:mx-4 mt-3 rounded-2xl ai-border bg-ai-50/40 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2"><AIBadge>{call ? 'Suggested call script' : 'Suggested reply'}</AIBadge>{suggestion.confidence > 0 && <Confidence value={suggestion.confidence} />}</div>
            <button onClick={() => setSuggestion((s) => ({ ...s, hidden: true }))} className="p-1 rounded-md text-muted hover:text-ink hover:bg-surface cursor-pointer"><X className="size-4" /></button>
          </div>
          <p className={cn('text-[13px] text-ink/85 mt-2 leading-relaxed', regen && 'opacity-40')}>{suggestion.text}</p>
          <div className="mt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <HumanReviewNote />
            <div className="flex gap-1.5">
              <Button size="sm" variant="ghost" loading={regen} icon={<RefreshCw className="size-3.5" />} onClick={async () => { setRegen(true); const r = await regenerateSupportReply(t.id); setSuggestion({ text: r.text, confidence: r.confidence, hidden: false }); setRegen(false) }}>Regenerate</Button>
              {!call && <Button size="sm" variant="ai" icon={<Sparkles className="size-3.5" />} onClick={() => { setDraft(suggestion.text); setFromAi(true) }}>Use & edit</Button>}
            </div>
          </div>
        </div>
      )}

      {/* quick actions */}
      <div className="px-3 sm:px-4 pt-3 flex gap-1.5 overflow-x-auto scroll-thin">
        {([
          ['book', 'Book appointment', <CalendarPlus />],
          ['referral', 'Create referral', <Route />],
          ['payment', 'Send payment link', <CreditCard />],
          ['escalate', 'Escalate to clinician', <Stethoscope />],
          ['outcome', 'Log call outcome', <PhoneCall />],
        ] as [ActionKind, string, ReactNode][]).filter(([k]) => !(statusOnly && k === 'payment')).map(([k, l, i]) => (
          <button key={k} onClick={() => { setCallSecs(0); setAction(k) }} className="h-8 px-2.5 rounded-lg border border-line bg-surface text-[12.5px] font-medium text-ink/75 whitespace-nowrap inline-flex items-center gap-1.5 hover:border-brand-200 hover:text-brand-700 hover:bg-brand-50 transition cursor-pointer [&>svg]:size-3.5">{i}{l}</button>
        ))}
      </div>

      {/* composer */}
      <div className="p-3 sm:p-4">
        <div className={cn('rounded-2xl border bg-surface transition focus-within:ring-4', wa ? 'border-[var(--wa-chip-ring)] focus-within:ring-[#25d366]/10' : 'border-line focus-within:border-brand focus-within:ring-brand/10')}>
          {fromAi && <div className="px-3.5 pt-2.5 text-[11.5px] text-ai font-medium inline-flex items-center gap-1"><Sparkles className="size-3" /> AI draft inserted — review and edit before sending</div>}
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doSend() } }}
            rows={2}
            placeholder={call ? `Send SMS follow-up to ${p.phone}…` : wa ? 'Type a WhatsApp message' : 'Write a reply…'}
            className="w-full resize-none px-3.5 pt-2.5 pb-1 text-[13.5px] outline-none bg-transparent placeholder:text-stone-400"
          />
          <div className="flex items-center justify-between px-2 pb-2">
            <div className="relative">
              <button onClick={() => setCannedOpen((o) => !o)} className="h-8 px-2.5 rounded-lg text-[12.5px] font-medium text-muted hover:text-ink hover:bg-stone-100 inline-flex items-center gap-1.5 cursor-pointer"><Zap className="size-3.5" /> Canned responses</button>
              <MenuCatcher open={cannedOpen} onClose={() => setCannedOpen(false)} className="z-30" />
              <MenuPanel open={cannedOpen} origin="top-left" className="absolute bottom-10 left-0 z-40 w-[320px] bg-surface rounded-2xl border border-line shadow-pop p-1.5">

                    {CANNED.map((c) => (
                      <button key={c.id} onClick={() => { setDraft((d) => (d ? `${d} ${c.text}` : c.text)); setCannedOpen(false) }} className="w-full text-left px-3 py-2 rounded-xl hover:bg-stone-50 cursor-pointer">
                        <div className="text-[13px] font-medium">{c.title}</div>
                        <div className="text-[12px] text-muted line-clamp-1">{c.text}</div>
                      </button>
                    ))}
                  </MenuPanel>
            </div>
            <button onClick={doSend} disabled={!draft.trim() || sending} className={cn('size-9 rounded-xl grid place-items-center text-white transition disabled:opacity-40 cursor-pointer', !wa && 'bg-brand hover:bg-brand-600')} style={wa ? { background: WA } : undefined} aria-label="Send">
              {sending ? <RefreshCw className="size-4 animate-spin" /> : <Send className="size-4" />}
            </button>
          </div>
        </div>
      </div>

      <BookModal open={action === 'book'} onClose={() => setAction(null)} patientId={t.patientId} onBooked={(txt) => note({}, txt)} />
      <QuickReferralModal open={action === 'referral'} onClose={() => setAction(null)} patientId={t.patientId} onCreated={(r) => note({}, `Referral created · ${r.specialty} at ${r.facility} (${r.urgency})`)} />
      <PaymentModal open={action === 'payment'} onClose={() => setAction(null)} channel={t.channel} onSent={(txt) => note({}, txt)} tid={t.id} />
      <EscalateModal open={action === 'escalate'} onClose={() => setAction(null)} patientName={p.name} onEscalated={(txt) => note({ priority: 'urgent' }, txt)} />
      <OutcomeModal open={action === 'outcome'} onClose={() => setAction(null)} duration={callSecs} onLogged={(status, txt) => note({ status }, txt)} />
      <DialerModal open={action === 'dialer'} name={p.name} phone={p.phone} onEnd={(secs) => { setCallSecs(secs); setAction('outcome') }} onClose={() => setAction(null)} />
    </>
  )
}

// ---------------------------------------------------------------- context pane
function PatientContext({ t, threads, onOpen }: { t: SupportThread; threads: SupportThread[]; onOpen: (id: string) => void }) {
  const nav = useNavigate()
  const p = patientOf(t.patientId)
  const refs = useAsync(() => api.referrals(), [])
  const appts = useAsync(() => api.appointments({ patientId: t.patientId }), [t.patientId])
  const journeys = JOURNEYS.filter((j) => j.patientId === p.id)
  const openRefs = (refs.data ?? []).filter((r) => r.patientId === p.id && r.stage !== 'completed')
  const upcoming = (appts.data ?? []).filter((a) => new Date(a.start).getTime() > Date.now() - 3600000 && a.status !== 'cancelled').slice(0, 2)
  const others = threads.filter((x) => x.patientId === p.id && x.id !== t.id)

  return (
    <div className="p-4 space-y-5">
      <div className="text-center pt-2">
        <Avatar name={p.name} size={56} className="mx-auto" />
        <div className="mt-2.5 font-semibold">{p.name}</div>
        <div className="text-[12px] text-muted">{p.age}{p.sex} · {p.mrn} · {p.city}</div>
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">
          {p.membership && <Badge tone="ai">{p.membership}</Badge>}
          <Badge tone={p.risk === 'high' ? 'danger' : p.risk === 'moderate' ? 'warning' : 'success'}>{p.risk} risk</Badge>
        </div>
        <Button size="sm" variant="secondary" className="mt-3" onClick={() => nav(`/app/patients/${p.id}`)}>Open chart</Button>
      </div>
      <dl className="rounded-2xl bg-surface border border-line p-3.5 space-y-2 text-[12.5px]">
        <div className="flex justify-between gap-3"><dt className="text-muted">Phone</dt><dd className="font-medium tabular-nums">{p.phone}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted">Health ID</dt><dd className="font-medium tabular-nums">{p.nhid ?? 'Not linked'}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted">Allergies</dt><dd className={cn('font-medium text-right', p.allergies.length > 0 && 'text-rose-600')}>{p.allergies.join(', ') || 'None known'}</dd></div>
        <div><dt className="text-muted mb-1">Conditions</dt><dd className="flex flex-wrap gap-1">{p.conditions.map((c) => <span key={c} className="px-1.5 py-0.5 rounded-md bg-stone-100 text-[11.5px]">{c}</span>)}</dd></div>
      </dl>

      <div>
        <h4 className="text-[11.5px] font-semibold uppercase tracking-wide text-muted mb-2">Open journeys</h4>
        {refs.loading ? <Skeleton className="h-16 rounded-xl" /> : journeys.length + openRefs.length === 0 ? <p className="text-[12.5px] text-muted">No open journeys.</p> : (
          <div className="space-y-2">
            {journeys.map((j) => (
              <div key={j.title} className="rounded-xl bg-surface border border-line p-3">
                <div className="text-[13px] font-medium">{j.title}</div>
                <div className="mt-2 flex gap-1">{j.steps.map((_, i) => <span key={i} className={cn('h-1.5 flex-1 rounded-full', i < j.current ? 'bg-brand' : i === j.current ? 'bg-brand-200' : 'bg-stone-200')} />)}</div>
                <div className="text-[11.5px] text-muted mt-1.5">Now: {j.steps[j.current].label}</div>
              </div>
            ))}
            {openRefs.map((r) => (
              <button key={r.id} onClick={() => nav('/app/referrals')} className="w-full text-left rounded-xl bg-surface border border-line p-3 hover:border-stone-300 cursor-pointer">
                <div className="flex items-center justify-between gap-2"><span className="text-[13px] font-medium truncate">{r.specialty} referral</span><StatusBadge status={r.stage} /></div>
                <div className="text-[11.5px] text-muted mt-1 truncate">{r.to} · {r.facility}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        <h4 className="text-[11.5px] font-semibold uppercase tracking-wide text-muted mb-2">Upcoming</h4>
        {appts.loading ? <Skeleton className="h-12 rounded-xl" /> : upcoming.length === 0 ? <p className="text-[12.5px] text-muted">No upcoming appointments.</p> : upcoming.map((a) => (
          <div key={a.id} className="rounded-xl bg-surface border border-line p-3 mb-2">
            <div className="text-[13px] font-medium">{a.reason}</div>
            <div className="text-[11.5px] text-muted mt-0.5">{fmtDay(a.start)} · {fmtTime(a.start)} · {PROVIDERS.find((x) => x.id === a.providerId)?.name} · {a.mode}</div>
          </div>
        ))}
      </div>

      {others.length > 0 && (
        <div>
          <h4 className="text-[11.5px] font-semibold uppercase tracking-wide text-muted mb-2">Other conversations</h4>
          {others.map((o) => (
            <button key={o.id} onClick={() => onOpen(o.id)} className="w-full flex items-center gap-2 text-left rounded-xl px-2 py-2 hover:bg-surface cursor-pointer">
              <ChannelIcon c={o.channel} size={22} /><span className="text-[12.5px] truncate flex-1">{o.subject}</span><span className="text-[11px] text-muted">{ago(o.opened)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- modals
function BookModal({ open, onClose, patientId, onBooked }: { open: boolean; onClose: () => void; patientId: string; onBooked: (t: string) => void }) {
  const statusOnly = useSession().role === 'team'
  const [providerId, setProviderId] = useState('p1')
  const [mode, setMode] = useState<'video' | 'in-person'>('video')
  const [day, setDay] = useState(0)
  const [slot, setSlot] = useState('')
  const slots = useAsync(() => (open ? api.slots(providerId, day) : Promise.resolve([])), [providerId, day, open])
  const [run, pending] = useAction((a: Parameters<typeof api.book>[0]) => api.book(a), { success: 'Appointment booked · confirmation sent to patient' })
  const prov = PROVIDERS.find((x) => x.id === providerId)!
  return (
    <Modal open={open} onClose={onClose} title="Book appointment" subtitle={`For ${patientOf(patientId).name}`} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} disabled={!slot} icon={<CalendarPlus className="size-4" />} onClick={async () => {
      const d = new Date(); d.setDate(d.getDate() + day); const [h, m] = slot.split(':').map(Number); d.setHours(h, m, 0, 0)
      const a = await run({ patientId, providerId, start: d.toISOString(), duration: 20, mode, reason: 'Booked via concierge', service: mode === 'video' ? 'Video consultation' : 'Follow-up consultation', fee: prov.fee, paid: false })
      onBooked(`Appointment booked · ${prov.name} · ${fmtDay(a.start)} ${fmtTime(a.start)} (${mode}) · payment link to follow`)
      setSlot(''); onClose()
    }}>Confirm booking</Button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Provider"><Select value={providerId} onChange={(e) => { setProviderId(e.target.value); setSlot('') }}>{PROVIDERS.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.department}</option>)}</Select></Field>
        <Field label="Mode"><Segmented value={mode} onChange={setMode} options={[{ id: 'video', label: 'Video' }, { id: 'in-person', label: 'In person' }]} /></Field>
      </div>
      <div className="mt-4 flex gap-2">
        {[0, 1, 2].map((d) => <button key={d} onClick={() => { setDay(d); setSlot('') }} className={cn('h-9 px-3 rounded-xl border text-[13px] font-medium cursor-pointer', day === d ? 'border-brand bg-brand-50 text-brand-700' : 'border-line')}>{d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : fmtDate(new Date(Date.now() + 2 * 864e5).toISOString(), { weekday: 'short', day: 'numeric' })}</button>)}
      </div>
      <div className="mt-4 grid grid-cols-4 sm:grid-cols-5 gap-2">
        {slots.loading ? Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-9 rounded-xl" />) : (slots.data ?? []).map((s) => (
          <button key={s.time} disabled={!s.available} onClick={() => setSlot(s.time)} className={cn('h-9 rounded-xl border text-[13px] tabular-nums transition cursor-pointer disabled:bg-stone-50 disabled:border-transparent disabled:text-stone-500 disabled:line-through disabled:cursor-not-allowed', slot === s.time ? 'bg-brand text-white border-brand' : 'border-line hover:border-brand-200')}>{s.time}</button>
        ))}
      </div>
      <div className="mt-4 text-[12.5px] text-muted">{statusOnly ? 'A payment link is sent to the patient on booking' : <>Fee {money(prov.fee)} · membership discounts apply automatically</>}</div>
    </Modal>
  )
}

function QuickReferralModal({ open, onClose, patientId, onCreated }: { open: boolean; onClose: () => void; patientId: string; onCreated: (r: Referral) => void }) {
  const [specialty, setSpecialty] = useState('Cardiology')
  const [facility, setFacility] = useState(FACILITIES.internal[0])
  const [urgency, setUrgency] = useState<Referral['urgency']>('routine')
  const [reason, setReason] = useState('')
  const [run, pending] = useAction((r: Partial<Referral>) => api.createReferral(r), { success: 'Referral created · visible on the referrals board' })
  return (
    <Modal open={open} onClose={onClose} title="Create referral" subtitle={`For ${patientOf(patientId).name}`} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} disabled={reason.trim().length < 3} onClick={async () => { const r = await run({ patientId, specialty, facility, to: `${specialty} OPD`, urgency, reason }); onCreated(r); setReason(''); onClose() }}>Create referral</Button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Specialty"><Select value={specialty} onChange={(e) => setSpecialty(e.target.value)}>{SPECIALTIES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
        <Field label="Facility"><Select value={facility} onChange={(e) => setFacility(e.target.value)}><optgroup label="Meridian">{FACILITIES.internal.map((f) => <option key={f}>{f}</option>)}</optgroup><optgroup label="Partner network">{FACILITIES.partner.map((f) => <option key={f}>{f}</option>)}</optgroup></Select></Field>
      </div>
      <div className="mt-4"><Segmented value={urgency} onChange={setUrgency} options={[{ id: 'routine', label: 'Routine' }, { id: 'priority', label: 'Priority' }, { id: 'urgent', label: 'Urgent' }]} /></div>
      <Field label="Reason" className="mt-4"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What does the patient need?" /></Field>
    </Modal>
  )
}

function PaymentModal({ open, onClose, channel, onSent, tid }: { open: boolean; onClose: () => void; channel: Channel; onSent: (t: string) => void; tid: string }) {
  const [amount, setAmount] = useState('1500')
  const [purpose, setPurpose] = useState('Video consultation')
  const [via, setVia] = useState<'whatsapp' | 'sms' | 'email'>(channel === 'whatsapp' ? 'whatsapp' : 'sms')
  const [run, pending] = useAction(supportAction, { success: 'Payment link sent' })
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Send payment link" subtitle="Secure hosted checkout · eSewa, Khalti, cards, UPI" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} disabled={!Number(amount)} icon={<CreditCard className="size-4" />} onClick={async () => { const r = await run(tid, 'payment-link'); onSent(`Payment link ${money(Number(amount))} for ${purpose} sent via ${via} · ref ${r.ref} · expires in 24h`); onClose() }}>Send link</Button></>}>
      <Field label="Amount (Rs.)"><Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} /></Field>
      <Field label="For" className="mt-4"><Select value={purpose} onChange={(e) => setPurpose(e.target.value)}>{['Video consultation', 'Lab tests', 'Pharmacy order', 'Membership renewal', 'RPM subscription', 'Outstanding invoice'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
      <div className="mt-4"><div className="text-[13px] font-medium text-ink/80 mb-1.5">Send via</div><Segmented value={via} onChange={setVia} options={[{ id: 'whatsapp', label: 'WhatsApp' }, { id: 'sms', label: 'SMS' }, { id: 'email', label: 'Email' }]} /></div>
    </Modal>
  )
}

function EscalateModal({ open, onClose, patientName, onEscalated }: { open: boolean; onClose: () => void; patientName: string; onEscalated: (t: string) => void }) {
  const [to, setTo] = useState('On-call cardiac nurse')
  const [why, setWhy] = useState('')
  const [run, pending] = useAction(async () => { await new Promise((r) => setTimeout(r, 800)); return true }, { success: 'Escalated · clinician paged via app and SMS' })
  return (
    <Modal open={open} onClose={onClose} title="Escalate to clinician" subtitle={`Clinical concern for ${patientName}`} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" loading={pending} disabled={why.trim().length < 3} icon={<ShieldAlert className="size-4" />} onClick={async () => { await run(); onEscalated(`Escalated to ${to}: ${why}`); setWhy(''); onClose() }}>Escalate now</Button></>}>
      <div className="rounded-xl bg-rose-50 border border-rose-100 p-3 text-[12.5px] text-rose-700 mb-4">For emergencies — chest pain, severe breathlessness, stroke signs — advise the patient to call 102 immediately, then escalate.</div>
      <Field label="Escalate to"><Select value={to} onChange={(e) => setTo(e.target.value)}>{['On-call cardiac nurse', 'Dr. Ananya Sharma (treating cardiologist)', 'Duty medical officer', 'Respiratory nurse', 'Obstetric triage'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
      <Field label="Clinical concern" className="mt-4"><Textarea value={why} onChange={(e) => setWhy(e.target.value)} placeholder="What did the patient report? Include readings if shared." /></Field>
    </Modal>
  )
}

function OutcomeModal({ open, onClose, duration, onLogged }: { open: boolean; onClose: () => void; duration: number; onLogged: (s: SupportThread['status'], t: string) => void }) {
  const [outcome, setOutcome] = useState('Resolved on call')
  const [notes, setNotes] = useState('')
  const [run, pending] = useAction(async () => { await new Promise((r) => setTimeout(r, 600)); return true }, { success: 'Call outcome logged to patient record' })
  const opts = ['Resolved on call', 'Appointment booked', 'Call-back scheduled', 'No answer — retry in 30 min', 'Escalated to clinician']
  return (
    <Modal open={open} onClose={onClose} title="Log call outcome" subtitle={duration ? `Call duration ${mmss(duration)}` : 'Record what happened on the call'} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} onClick={async () => { await run(); onLogged(outcome.startsWith('Resolved') || outcome.startsWith('Appointment') ? 'resolved' : 'pending', `Call outcome: ${outcome}${duration ? ` · ${mmss(duration)}` : ''}${notes ? ` · ${notes}` : ''}`); setNotes(''); onClose() }}>Save outcome</Button></>}>
      <div className="grid gap-2">
        {opts.map((o) => (
          <button key={o} onClick={() => setOutcome(o)} className={cn('text-left h-11 px-3.5 rounded-xl border text-[13.5px] flex items-center justify-between cursor-pointer transition', outcome === o ? 'border-brand bg-brand-50 font-medium' : 'border-line hover:border-stone-300')}>{o}{outcome === o && <Check className="size-4 text-brand" />}</button>
        ))}
      </div>
      <Field label="Notes" className="mt-4"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Summary of the conversation" /></Field>
    </Modal>
  )
}

function DialerModal({ open, name, phone, onEnd, onClose }: { open: boolean; name: string; phone: string; onEnd: (secs: number) => void; onClose: () => void }) {
  const [phase, setPhase] = useState<'dialling' | 'ringing' | 'connected'>('dialling')
  const [secs, setSecs] = useState(0)
  const [muted, setMuted] = useState(false)
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (!open) { setPhase('dialling'); setSecs(0); setMuted(false); setHeld(false); return }
    const a = setTimeout(() => setPhase('ringing'), 900)
    const b = setTimeout(() => setPhase('connected'), 2600)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [open])
  useEffect(() => {
    if (!open || phase !== 'connected' || held) return
    const t = setInterval(() => setSecs((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [open, phase, held])
  const ctl = useMemo(() => [
    { k: 'mute', l: muted ? 'Unmute' : 'Mute', i: muted ? <MicOff /> : <Mic />, on: muted, f: () => setMuted((m) => !m) },
    { k: 'hold', l: held ? 'Resume' : 'Hold', i: held ? <Play /> : <Pause />, on: held, f: () => setHeld((h) => !h) },
    { k: 'pad', l: 'Keypad', i: <Grid3x3 />, on: false, f: () => {} },
  ], [muted, held])
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Outbound call" subtitle="Recorded for quality · routed via Meridian SIP trunk">
      <div className="rounded-3xl bg-panel text-white p-6 text-center relative overflow-hidden grain">
        <div className="relative mx-auto w-fit">
          {phase !== 'connected' && <span className="absolute inset-0 rounded-full bg-white/20 animate-ping" />}
          <Avatar name={name} size={76} className="relative ring-4 ring-white/10" />
        </div>
        <div className="mt-4 text-[17px] font-semibold">{name}</div>
        <div className="text-[13px] text-white/60 tabular-nums">{phone}</div>
        <div className={cn('mt-3 text-[13px] font-medium tabular-nums', phase === 'connected' ? 'text-emerald-300' : 'text-white/70')}>
          {phase === 'dialling' ? 'Dialling…' : phase === 'ringing' ? 'Ringing…' : held ? `On hold · ${mmss(secs)}` : `Connected · ${mmss(secs)}`}
        </div>
        <div className="mt-6 grid grid-cols-3 gap-3">
          {ctl.map((c) => (
            <button key={c.k} onClick={c.f} disabled={phase !== 'connected'} className={cn('flex flex-col items-center gap-1.5 text-[11.5px] text-white/70 disabled:opacity-40 cursor-pointer')}>
              <span className={cn('size-12 rounded-full grid place-items-center transition [&>svg]:size-5', c.on ? 'bg-surface text-ink' : 'bg-white/10 hover:bg-white/15')}>{c.i}</span>{c.l}
            </button>
          ))}
        </div>
        <button onClick={() => onEnd(secs)} className="mt-6 mx-auto size-14 rounded-full bg-rose-600 hover:bg-rose-700 grid place-items-center cursor-pointer shadow-lg shadow-rose-900/30" aria-label="End call"><PhoneOff className="size-6" /></button>
      </div>
    </Modal>
  )
}
