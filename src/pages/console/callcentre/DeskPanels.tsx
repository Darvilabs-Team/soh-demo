import { useState } from 'react'
import { AlertTriangle, BookOpen, Building2, Clock, Globe2, MapPin, MessageCircle, MessagesSquare, Phone, PhoneOutgoing, Send, ShieldPlus, Siren, Star, Timer } from '../../../components/icons'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { Badge, Button, Card, Drawer, EmptyState, Input, Select, Skeleton, Tabs } from '../../../components/ui'
import { useToast } from '../../../lib/hooks'
import {
  AMBULANCE, LIVE, PLAYBOOKS, PROFILES, ccApi, canTakeCalls, fee, hospitalNow, kbOf, maskName, maskPhone,
  type Callback, type Chat, type QueueRow, type Skill,
} from '../../../lib/mock/callcentre'
import { NETWORK, hospitalById } from '../../../lib/mock/network'
import { ago, cn, fmtTime } from '../../../lib/utils'
import { HospitalTag, MiniStat, mmss } from './shared'

// ---------------------------------------------------------------- hospital quick reference
export function HospitalReference({ hospitalId, locked, onChange }: { hospitalId: string; locked: boolean; onChange: (id: string) => void }) {
  const h = hospitalById(hospitalId)!
  const p = PROFILES[hospitalId]
  const [tab, setTab] = useState<'info' | 'doctors' | 'kb'>('info')
  const [q, setQ] = useState('')
  const hr = Number(hospitalNow(h).slice(0, 2))
  const open = canTakeCalls(h) && hr >= p.opdOpen && hr < p.opdClose
  const kb = kbOf(hospitalId).filter((k) => !q || (k.title + k.body + k.tags.join(' ')).toLowerCase().includes(q.toLowerCase()))
  return (
    <Card className="overflow-hidden animate-fade-up">
      <div className="h-1.5" style={{ background: h.brand }} />
      <div className="p-4 pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11.5px] font-semibold uppercase tracking-wide text-muted flex items-center gap-1.5"><Building2 className="size-3.5" /> Hospital quick reference</div>
            <div className="mt-1 font-semibold text-[15px] leading-tight">{h.name}</div>
            <div className="text-[12.5px] text-muted">{h.city}, {h.country} · {hospitalNow(h)} local</div>
          </div>
          {locked ? <Badge tone="danger" dot>On call</Badge> : (
            <Select aria-label="Hospital" value={hospitalId} onChange={(e) => onChange(e.target.value)} className="!w-36 !h-8 text-[12.5px]">
              {NETWORK.map((x) => <option key={x.id} value={x.id}>{x.short}</option>)}
            </Select>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Badge tone={open ? 'success' : 'neutral'} dot>{open ? 'OPD open now' : 'OPD closed now'}</Badge>
          <Badge tone="danger"><Siren className="size-3" /> ED {p.emergency}</Badge>
          <Badge tone="neutral">Ambulance {AMBULANCE[h.country].number}</Badge>
        </div>
      </div>
      <Tabs className="px-2" value={tab} onChange={setTab} tabs={[{ id: 'info', label: 'Info' }, { id: 'doctors', label: 'Doctors', count: p.doctors.length }, { id: 'kb', label: 'Knowledge', count: kbOf(hospitalId).length }]} />
      <div className="p-4 max-h-[420px] overflow-y-auto scroll-thin text-[13px]">
        {tab === 'info' && (
          <dl className="space-y-2.5">
            {[
              [<MapPin key="a" />, 'Address', `${p.address} · ${p.landmark}`],
              [<Clock key="b" />, 'OPD hours', p.opd],
              [<Timer key="c" />, 'Visiting', p.visiting],
              [<ShieldPlus key="d" />, 'Insurance accepted', p.insurance.join(' · ')],
              [<Globe2 key="e" />, 'Languages', h.languages.join(' · ')],
            ].map(([i, l, v]) => (
              <div key={String(l)} className="flex gap-2.5"><span className="text-muted mt-0.5 [&>svg]:size-3.5">{i}</span><div><dt className="text-[11.5px] text-muted">{l}</dt><dd>{v}</dd></div></div>
            ))}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="rounded-xl bg-stone-50 p-2.5"><div className="text-[11.5px] text-muted">Registration</div><div className="font-semibold tabular-nums">{fee(h, p.regFee)}</div></div>
              <div className="rounded-xl bg-stone-50 p-2.5"><div className="text-[11.5px] text-muted">Follow-up ≤14 d</div><div className="font-semibold tabular-nums">{fee(h, p.followUpFee)}</div></div>
            </div>
            <div><dt className="text-[11.5px] text-muted mb-1">Departments</dt><dd className="flex flex-wrap gap-1">{p.departments.map((d) => <Badge key={d}>{d}</Badge>)}</dd></div>
            <div><dt className="text-[11.5px] text-muted mb-1">Agent permissions</dt><dd className="space-y-1">{PLAYBOOKS[hospitalId].permissions.map((x) => <div key={x.key} className="flex items-center gap-2 text-[12.5px]"><span className={cn('size-1.5 rounded-full', x.allowed ? 'bg-emerald-500' : 'bg-rose-500')} /><span className={cn(!x.allowed && 'text-muted line-through')}>{x.label}</span></div>)}</dd></div>
          </dl>
        )}
        {tab === 'doctors' && (p.doctors.length ? (
          <div className="space-y-2">
            {p.doctors.map((d) => (
              <div key={d.id} className="rounded-xl border border-line p-2.5">
                <div className="flex justify-between gap-2"><span className="font-medium truncate">{d.name}</span><span className="tabular-nums font-medium">{fee(h, d.fee)}</span></div>
                <div className="text-[12px] text-muted">{d.specialty} · {d.days} {d.hours}</div>
                <div className="text-[12px] text-muted">Speaks {d.languages.join(', ')} · {d.modes.join(' / ')}</div>
              </div>
            ))}
          </div>
        ) : <p className="text-muted">No OPD roster: services are paused at {h.short}.</p>)}
        {tab === 'kb' && (
          <div className="space-y-2">
            <Input icon={<BookOpen />} value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${h.short} knowledge`} />
            {kb.map((k) => (
              <details key={k.id} className="rounded-xl border border-line p-2.5 group">
                <summary className="cursor-pointer font-medium list-none flex justify-between gap-2">{k.title}<span className="text-[11px] text-muted shrink-0">{ago(k.updated)}</span></summary>
                <p className="mt-1.5 text-[12.5px] text-ink/80 leading-relaxed">{k.body}</p>
                <p className="mt-1 text-[11px] text-muted">Approved by {k.approvedBy}</p>
              </details>
            ))}
            {!kb.length && <p className="text-muted text-center py-4">No article matches "{q}".</p>}
          </div>
        )}
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------- work panels
type PanelTab = 'queue' | 'callbacks' | 'chats' | 'stats'
export function WorkPanels({ loading, queues, skills, callbacks, chats, setChats, stats, activeHospital, onCallback, busy }: {
  loading: boolean; queues: QueueRow[]; skills: Skill[]; callbacks: Callback[]; chats: Chat[]; setChats: (f: (c: Chat[]) => Chat[]) => void
  stats: { handled: number; ahtSec: number; fcr: number; csat: number; hourly: { h: string; calls: number }[] }; activeHospital?: string; onCallback: (cb: Callback) => void; busy: boolean
}) {
  const [tab, setTab] = useState<PanelTab>('queue')
  const [open, setOpen] = useState<Chat | null>(null)
  const myQ = queues.filter((q) => q.skills.some((s) => skills.includes(s.skill)))
  const unread = chats.reduce((s, c) => s + c.unread, 0)
  return (
    <Card className="overflow-hidden animate-fade-up">
      <Tabs className="px-2" value={tab} onChange={setTab} tabs={[
        { id: 'queue', label: 'My queue', count: myQ.reduce((s, q) => s + q.waiting, 0) },
        { id: 'callbacks', label: 'Callbacks', count: callbacks.length },
        { id: 'chats', label: 'Chats', count: unread },
        { id: 'stats', label: 'My stats' },
      ]} />
      <div className="max-h-[460px] overflow-y-auto scroll-thin">
        {loading ? <div className="p-4 space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : (
          <>
            {tab === 'queue' && (
              <div className="divide-y divide-line">
                <div className="px-4 py-2.5 text-[12px] text-muted">Calls waiting in queues you're logged into · refreshes every 5 s</div>
                {myQ.sort((a, b) => b.longestSec - a.longestSec).map((q) => (
                  <div key={q.hospitalId} className="px-4 py-2.5 flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <HospitalTag id={q.hospitalId} />
                      <div className="mt-1 flex flex-wrap gap-1">{q.skills.filter((s) => skills.includes(s.skill)).map((s) => <span key={s.skill} className="text-[11px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-600">{s.skill} · {s.waiting}</span>)}</div>
                    </div>
                    <div className="text-right">
                      <div className={cn('text-[15px] font-semibold tabular-nums', q.waiting === 0 ? 'text-muted' : 'text-ink')}>{q.waiting}</div>
                      <div className={cn('text-[11px] tabular-nums', q.longestSec > 120 ? 'text-rose-600 font-semibold' : q.longestSec > 60 ? 'text-amber-600' : 'text-muted')}>{q.waiting ? `longest ${mmss(q.longestSec)}` : 'empty'}</div>
                    </div>
                  </div>
                ))}
                {!myQ.length && <EmptyState icon={<Phone />} title="Not logged into any queue" body="Use Queue login to start receiving calls." />}
              </div>
            )}
            {tab === 'callbacks' && (
              <div className="divide-y divide-line">
                {callbacks.map((c) => {
                  const due = new Date(c.due).getTime() - Date.now()
                  const showName = activeHospital === c.hospitalId
                  return (
                    <div key={c.id} className="px-4 py-3">
                      <div className="flex items-center justify-between gap-2"><HospitalTag id={c.hospitalId} /><span className={cn('text-[11.5px] font-semibold tabular-nums', due < 0 ? 'text-rose-600' : due < 15 * 60000 ? 'text-amber-600' : 'text-muted')}>{due < 0 ? `Overdue ${Math.round(-due / 60000)} min` : `Due ${fmtTime(c.due)}`}</span></div>
                      <div className="mt-1 text-[13.5px] font-medium">{showName ? c.name : maskName(c.name)} <span className="text-muted font-normal tabular-nums">· {maskPhone(c.phone)}</span></div>
                      <div className="text-[12.5px] text-muted">{c.reason}</div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-[11.5px] text-muted">Attempt {c.attempts}/{c.maxAttempts} · {c.source}</span>
                        <Button size="sm" variant={c.priority === 'high' ? 'primary' : 'secondary'} disabled={busy} onClick={() => onCallback(c)} icon={<PhoneOutgoing className="size-3.5" />}>Call now</Button>
                      </div>
                    </div>
                  )
                })}
                {!callbacks.length && <EmptyState icon={<PhoneOutgoing />} title="No callbacks due" body="Scheduled callbacks for your queues appear here." />}
              </div>
            )}
            {tab === 'chats' && (
              <div className="divide-y divide-line">
                {chats.map((c) => (
                  <button key={c.id} type="button" onClick={() => { setOpen(c); setChats((x) => x.map((y) => (y.id === c.id ? { ...y, unread: 0 } : y))) }} className="w-full text-left px-4 py-3 hover:bg-stone-50 cursor-pointer">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 min-w-0"><span className={cn('size-6 rounded-md grid place-items-center [&>svg]:size-3.5', c.channel === 'whatsapp' ? 'bg-[var(--wa-chip-bg)] text-[var(--wa-chip-ink)]' : 'bg-sky-50 text-sky-700')}>{c.channel === 'whatsapp' ? <MessageCircle /> : <MessagesSquare />}</span><HospitalTag id={c.hospitalId} /></span>
                      <span className="text-[11px] text-muted">{ago(c.messages[c.messages.length - 1].at)}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2"><span className="text-[13px] font-medium">{maskName(c.name)}</span>{c.unread > 0 && <span className="ml-auto text-[11px] font-semibold bg-brand text-white rounded-full px-1.5 tabular-nums">{c.unread}</span>}</div>
                    <div className="text-[12.5px] text-muted truncate">{c.messages[c.messages.length - 1].text}</div>
                  </button>
                ))}
              </div>
            )}
            {tab === 'stats' && (
              <div className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <MiniStat label="Handled today" value={stats.handled} hint="Team avg 26" />
                  <MiniStat label="AHT" value={mmss(stats.ahtSec)} hint="Target 5:00" tone={stats.ahtSec < 300 ? 'good' : 'warn'} />
                  <MiniStat label="First-contact resolution" value={`${stats.fcr}%`} hint="Target 80%" tone="good" />
                  <MiniStat label="CSAT" value={<span className="inline-flex items-center gap-1">{stats.csat.toFixed(1)} <Star className="size-3.5 fill-amber-400 text-amber-400" /></span>} hint="27 surveys" />
                  <MiniStat label="Occupancy" value="82%" hint="Since 08:00" />
                  <MiniStat label="Schedule adherence" value="97%" hint="Break 15 min left" />
                </div>
                <div>
                  <div className="text-[12px] text-muted mb-1">Calls handled per hour</div>
                  <div className="h-28">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.hourly} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                        <XAxis dataKey="h" tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                        <Tooltip cursor={{ fill: 'var(--chart-cursor)' }} contentStyle={{ borderRadius: 12, border: '1px solid var(--color-line)', background: 'var(--color-surface)', color: 'var(--color-ink)', fontSize: 12 }} />
                        <Bar dataKey="calls" fill="var(--brand)" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
      <ChatDrawer chat={open} onClose={() => setOpen(null)} onSend={(id, msg) => setChats((x) => x.map((y) => (y.id === id ? { ...y, status: 'waiting', messages: [...y.messages, msg] } : y)))} />
    </Card>
  )
}

function ChatDrawer({ chat, onClose, onSend }: { chat: Chat | null; onClose: () => void; onSend: (id: string, m: Chat['messages'][number]) => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [local, setLocal] = useState<Chat['messages']>([])
  const toast = useToast()
  const h = chat ? hospitalById(chat.hospitalId) : undefined
  const wa = chat?.channel === 'whatsapp'
  const msgs = chat ? [...chat.messages, ...local] : []
  const quick = chat ? [
    `Namaste from ${h?.short}! I can help with that. May I have the patient's full name and date of birth?`,
    `Thank you. I've checked ${h?.short}'s schedule; I'll share the available slots in a moment.`,
    `Reports are released after doctor review. I'll send you a secure link as soon as it is ready.`,
  ] : []
  const send = async (t: string) => {
    if (!chat || !t.trim()) return
    setBusy(true)
    try {
      const r = await ccApi.chatReply(chat.id, t.trim())
      setLocal((x) => [...x, r.msg]); onSend(chat.id, r.msg); setText('')
      toast.success(`Replied on ${chat.channel === 'whatsapp' ? 'WhatsApp' : 'web chat'} as ${h?.short}`)
    } finally { setBusy(false) }
  }
  return (
    <Drawer open={!!chat} onClose={() => { onClose(); setLocal([]) }} title={chat ? chat.name : ''} subtitle={chat && h ? <span className="inline-flex items-center gap-2"><HospitalTag h={h} /> · {chat.phone} · {chat.channel === 'whatsapp' ? 'WhatsApp' : 'Web chat'}</span> : undefined}
      footer={chat && <div className="w-full space-y-2">
        <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1">{quick.map((q) => <button key={q} type="button" onClick={() => setText(q)} className="shrink-0 max-w-[220px] truncate text-[12px] px-2.5 h-7 rounded-lg border border-line hover:border-brand-200 cursor-pointer">{q}</button>)}</div>
        <div className="flex gap-2"><Input className="flex-1" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send(text) }} placeholder={`Reply as ${h?.short}…`} /><Button loading={busy} onClick={() => send(text)} icon={<Send className="size-4" />}>Send</Button></div>
      </div>}>
      {chat && (
        <div className={cn('rounded-2xl p-3 space-y-2 min-h-full', chat.channel === 'whatsapp' ? 'bg-[var(--wa-canvas)]' : 'bg-stone-50')}>
          <div className="text-center"><span className="text-[11px] bg-surface/80 rounded-md px-2 py-0.5 text-muted">Conversation with {h?.name} · SLA {chat.slaMins} min</span></div>
          {msgs.map((m, i) => (
            <div key={i} className={cn('flex', m.from === 'patient' ? 'justify-start' : 'justify-end')}>
              <div className={cn('max-w-[82%] rounded-2xl px-3 py-2 text-[13.5px] shadow-xs',
                m.from === 'patient' ? cn('rounded-tl-md', wa ? 'bg-[var(--wa-in)] text-[var(--wa-ink)]' : 'bg-surface')
                  : m.from === 'bot' ? 'bg-sky-50 rounded-tr-md'
                    : 'bg-[var(--wa-out)] text-[var(--wa-ink)] rounded-tr-md')}>
                {m.from === 'bot' && <div className="text-[10.5px] font-semibold text-sky-700 mb-0.5">Auto-reply</div>}
                {m.text}<div className={cn('text-[10.5px] text-right mt-0.5', m.from === 'patient' ? (wa ? 'text-[var(--wa-meta)]' : 'text-muted') : 'text-[var(--wa-meta-out)]')}>{fmtTime(m.at)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Drawer>
  )
}

// ---------------------------------------------------------------- idle softphone
export function IdlePanel({ state, onDial, waiting, skills }: { state: string; onDial: (hid: string, num: string) => void; waiting: number; skills: Skill[] }) {
  const [hid, setHid] = useState('h-meridian')
  const [num, setNum] = useState('')
  const h = hospitalById(hid)!
  const avail = state === 'available'
  return (
    <Card className="p-5 sm:p-6 animate-fade-up">
      <div className="grid md:grid-cols-[1fr_280px] gap-6">
        <div className="flex flex-col items-center justify-center text-center py-6">
          <div className={cn('size-20 rounded-full grid place-items-center', avail ? 'bg-emerald-50 text-emerald-600 animate-pulse-ring' : 'bg-stone-100 text-stone-500')}><Phone className="size-8" /></div>
          <h3 className="mt-4 font-display text-[24px] font-semibold">{avail ? 'Ready for the next call' : state === 'acw' ? 'Wrapping up' : 'Not receiving calls'}</h3>
          <p className="text-sm text-muted mt-1 max-w-sm">{avail ? `${waiting} callers waiting across ${skills.length} queues. The next matching call rings here with the hospital's name and greeting.` : 'Set yourself Available in the state bar to receive calls from the network.'}</p>
          {!avail && <p className="mt-3 text-[12.5px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5"><AlertTriangle className="size-3.5" /> Inbound calls skip you while you're not Available</p>}
        </div>
        <div className="rounded-2xl border border-line p-4 bg-stone-50/60">
          <div className="text-[12px] font-semibold uppercase tracking-wide text-muted">Outbound on behalf of</div>
          <Select className="mt-2" value={hid} onChange={(e) => setHid(e.target.value)}>{LIVE.map((x) => <option key={x.id} value={x.id}>{x.short}</option>)}</Select>
          <div className="mt-1 text-[11.5px] text-muted">Caller ID shown: {h.did}</div>
          <Input className="mt-3" value={num} onChange={(e) => setNum(e.target.value.replace(/[^\d+ ]/g, ''))} placeholder={h.country === 'India' ? '+91 98xxx xxxxx' : '+977 98xxx xxxxx'} inputMode="tel" />
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '+', '0', '⌫'].map((k) => (
              <button key={k} type="button" onClick={() => setNum((n) => (k === '⌫' ? n.slice(0, -1) : n + k))} className="h-9 rounded-lg bg-surface border border-line text-[15px] font-medium tabular-nums hover:border-stone-300 cursor-pointer">{k}</button>
            ))}
          </div>
          <Button className="w-full mt-3" disabled={num.replace(/\D/g, '').length < 8 || state === 'on-call'} onClick={() => { onDial(hid, num); setNum('') }} icon={<PhoneOutgoing className="size-4" />}>Call as {h.short}</Button>
        </div>
      </div>
    </Card>
  )
}
