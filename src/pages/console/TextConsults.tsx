import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle, ArrowLeft, Ban, CalendarClock, Check, CheckCircle2, ChevronRight, Clock, FileText, Image as ImageIcon, Inbox, Info, Lock,
  MessageSquareText, MoreHorizontal, Paperclip, Pill, RefreshCw, Search, Send, ShieldCheck, Sparkles, Stethoscope, Trash2, UserRound, Video, X, XCircle,
} from '../../components/icons'
import {
  AIBadge, Avatar, Badge, Button, Card, Confidence, Drawer, EmptyState, Field, HumanReviewNote, Input, Modal, PageHeader, Select, Skeleton,
  SkeletonRows, StatusBadge, Textarea, Toggle,
} from '../../components/ui'
import { api } from '../../lib/api'
import { PATIENTS, type Message, type TextConsult } from '../../lib/data'
import { SIGNED_IN_PROVIDER } from '../../lib/careScope'
import { useAiOutage, useAsync, useToast } from '../../lib/hooks'
import { ago, cn, fmtTime, money } from '../../lib/utils'
import * as M from '../../lib/mock/clinical'
import { MenuCatcher, MenuPanel } from '../../components/motion'

type Filter = 'all' | 'open' | 'awaiting-patient' | 'closed' | 'urgent'
const patientOf = (id: string) => PATIENTS.find((p) => p.id === id)!
const autoReplied = new Set<string>()

export default function TextConsults() {
  const q = useAsync(() => api.consults())
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [sel, setSel] = useState<string | null>(null)
  const [pane, setPane] = useState<'list' | 'chat'>('list')
  const [ctxOpen, setCtxOpen] = useState(false)

  // The inbox holds only this doctor's own consultations.
  const consults = useMemo(() => (q.data ?? []).filter((c) => c.providerId === SIGNED_IN_PROVIDER), [q.data])
  useEffect(() => { if (!sel && consults.length) setSel(consults[0].id) }, [consults.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => ({
    all: consults.length,
    open: consults.filter((c) => c.status === 'open').length,
    'awaiting-patient': consults.filter((c) => c.status === 'awaiting-patient').length,
    closed: consults.filter((c) => c.status === 'closed').length,
    urgent: consults.filter((c) => c.priority === 'urgent' && c.status !== 'closed').length,
  }), [consults])
  const unread = consults.reduce((s, c) => s + c.unread, 0)

  const list = consults
    .filter((c) => (filter === 'all' ? true : filter === 'urgent' ? c.priority === 'urgent' : c.status === filter))
    .filter((c) => (patientOf(c.patientId).name + c.subject).toLowerCase().includes(search.toLowerCase()))
  const current = consults.find((c) => c.id === sel)

  const upsert = (c: TextConsult) => q.setData((d) => d?.map((x) => (x.id === c.id ? c : x)))
  const open = (id: string) => {
    setSel(id)
    setPane('chat')
    q.setData((d) => d?.map((x) => (x.id === id ? { ...x, unread: 0 } : x)))
  }

  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' }, { id: 'open', label: 'Open' }, { id: 'awaiting-patient', label: 'Awaiting patient' }, { id: 'closed', label: 'Closed' }, { id: 'urgent', label: 'Urgent' },
  ]

  return (
    <div>
      <PageHeader
        eyebrow="Asynchronous care"
        title="Text consultations"
        subtitle="Secure, asynchronous consults with AI-drafted replies you review before anything reaches the patient."
        actions={<>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[12.5px] text-muted mr-1"><Lock className="size-3.5" /> End-to-end encrypted</span>
          <Badge tone="brand" dot>{unread} unread</Badge>
          <Badge tone="danger" dot>{counts.urgent} urgent</Badge>
        </>}
      />

      <Card className="overflow-hidden animate-fade-up h-[calc(100dvh-14rem)] min-h-[560px] lg:h-[calc(100dvh-15.5rem)] lg:min-h-[620px]">
        <div className="h-full grid lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_300px]">
          {/* list */}
          <div className={cn('min-h-0 flex-col border-r border-line', pane === 'list' ? 'flex' : 'hidden lg:flex')}>
            <div className="p-3 space-y-3 border-b border-line">
              <Input icon={<Search />} placeholder="Search patient or subject" value={search} onChange={(e) => setSearch(e.target.value)} />
              <div className="flex gap-1 overflow-x-auto scroll-thin -mx-1 px-1 pb-0.5">
                {filters.map((f) => (
                  <button key={f.id} onClick={() => setFilter(f.id)} className={cn('shrink-0 h-7 px-2.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition cursor-pointer', filter === f.id ? 'bg-panel text-white' : 'text-muted hover:bg-stone-100 hover:text-ink')}>
                    {f.id === 'urgent' && <span className="size-1.5 rounded-full bg-rose-500" />}{f.label}<span className={cn('tabular-nums text-[11px]', filter === f.id ? 'text-white/60' : 'text-stone-400')}>{counts[f.id]}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto scroll-thin">
              {q.loading ? <SkeletonRows rows={5} /> : list.length ? list.map((c) => {
                const p = patientOf(c.patientId)
                const last = [...c.messages].reverse().find((m) => m.from !== 'system') ?? c.messages[c.messages.length - 1]
                return (
                  <button key={c.id} onClick={() => open(c.id)} className={cn('w-full text-left flex gap-3 px-3.5 py-3.5 border-b border-line/70 transition cursor-pointer relative', sel === c.id ? 'bg-brand-50/70' : 'hover:bg-stone-50')}>
                    {sel === c.id && <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r bg-brand" />}
                    <Avatar name={p.name} size={38} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={cn('text-[13.5px] truncate flex-1', c.unread ? 'font-semibold' : 'font-medium')}>{p.name}</span>
                        <span className="text-[11.5px] text-stone-400 shrink-0">{ago(c.updated)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        {c.priority === 'urgent' && <AlertTriangle className="size-3.5 text-rose-500 shrink-0" />}
                        <span className={cn('text-[13px] truncate', c.unread ? 'text-ink' : 'text-ink/80')}>{c.subject}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[12.5px] text-muted truncate flex-1">{last.from === 'provider' ? 'You: ' : ''}{last.text}</span>
                        {c.unread > 0 && <span className="min-w-5 h-5 px-1.5 rounded-full bg-brand text-white text-[11px] font-semibold grid place-items-center">{c.unread}</span>}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <StatusBadge status={c.status} />
                        {c.aiDraft && c.status !== 'closed' && <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ai"><Sparkles className="size-3" /> Draft ready</span>}
                      </div>
                    </div>
                  </button>
                )
              }) : <EmptyState icon={<Inbox />} title="Nothing here" body="No consultations match this filter." />}
            </div>
          </div>

          {/* conversation */}
          <div className={cn('min-h-0 min-w-0 flex-col', pane === 'chat' ? 'flex' : 'hidden lg:flex')}>
            {q.loading ? <div className="p-6 space-y-4"><Skeleton className="h-12 w-1/2" /><Skeleton className="h-20 w-2/3" /><Skeleton className="h-20 w-1/2 ml-auto" /></div>
              : current ? <Conversation key={current.id} c={current} onUpdate={upsert} onBack={() => setPane('list')} onContext={() => setCtxOpen(true)} />
                : <EmptyState icon={<MessageSquareText />} title="Select a consultation" body="Choose a conversation from the list to read and reply." />}
          </div>

          {/* context */}
          <div className="hidden xl:block min-h-0 border-l border-line overflow-y-auto scroll-thin bg-stone-50/40">
            {current && <ContextPane key={current.patientId} patientId={current.patientId} consultId={current.id} consults={consults} />}
          </div>
        </div>
      </Card>

      <Drawer open={ctxOpen} onClose={() => setCtxOpen(false)} title="Patient context" width={420}>
        {current && <div className="-mx-6 -my-5"><ContextPane patientId={current.patientId} consultId={current.id} consults={consults} /></div>}
      </Drawer>
    </div>
  )
}

// ---------------------------------------------------------------------------
function Conversation({ c, onUpdate, onBack, onContext }: { c: TextConsult; onUpdate: (c: TextConsult) => void; onBack: () => void; onContext: () => void }) {
  const p = patientOf(c.patientId)
  const first = p.name.split(' ')[0]
  const toast = useToast()
  const nav = useNavigate()
  const [draft, setDraft] = useState<string | undefined>(c.aiDraft)
  const [aiDown] = useAiOutage()
  const [regen, setRegen] = useState(false)
  const [text, setText] = useState('')
  const [fromAi, setFromAi] = useState(false)
  const [files, setFiles] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  const [typing, setTyping] = useState(false)
  const [menu, setMenu] = useState<'more' | 'attach' | null>(null)
  const [modal, setModal] = useState<'extend' | 'video' | 'close' | 'cancel' | null>(null)
  const [requesting, setRequesting] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const closed = c.status === 'closed'
  const att = M.CONSULT_ATTACHMENTS[c.id]

  useEffect(() => { const el = thread.current; if (el) el.scrollTop = el.scrollHeight }, [c.messages.length, typing])

  const pushLocal = (m: Message, patch: Partial<TextConsult> = {}) => onUpdate({ ...c, ...patch, messages: [...c.messages, m], updated: m.at })

  const send = async () => {
    const body = text.trim()
    if (!body && !files.length) return
    setSending(true)
    const full = body + files.map((f) => `\n[Attachment] ${f}`).join('')
    const r = await api.sendMessage(c.id, full, fromAi)
    setSending(false)
    setText(''); setFiles([]); setDraft(undefined)
    onUpdate(r)
    toast.success(fromAi ? 'Reply sent · AI draft reviewed & logged' : `Reply sent to ${first}`)
    setFromAi(false)
    const reply = M.PATIENT_AUTO_REPLIES[c.id]
    if (reply && !autoReplied.has(c.id)) {
      autoReplied.add(c.id)
      setTimeout(() => setTyping(true), 1400)
      setTimeout(() => { setTyping(false); onUpdate({ ...r, messages: [...r.messages, { from: 'patient', text: reply, at: new Date().toISOString() }], updated: new Date().toISOString() }) }, 4200)
    }
  }

  const regenerate = async () => {
    setRegen(true)
    const d = await api.regenerateDraft(c.id)
    setDraft(d)
    setRegen(false)
    toast.ai('New draft generated · review before sending')
  }

  return (
    <>
      {/* header */}
      <div className="shrink-0 flex items-center gap-3 px-4 sm:px-5 h-[68px] border-b border-line">
        <button onClick={onBack} className="lg:hidden p-1.5 -ml-1.5 rounded-lg hover:bg-stone-100 cursor-pointer" aria-label="Back to list"><ArrowLeft className="size-5" /></button>
        <Avatar name={p.name} size={38} online />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[14.5px] truncate">{p.name}</span>
            {c.priority === 'urgent' && <Badge tone="danger" dot>Urgent</Badge>}
            <span className="hidden sm:inline"><StatusBadge status={c.status} /></span>
          </div>
          <div className="text-[12.5px] text-muted truncate">{c.subject} · {p.age}{p.sex} · {p.mrn}</div>
        </div>
        <div className="flex items-center gap-1.5">
          {c.status === 'open' && (
            <Button size="sm" variant="secondary" className="hidden md:inline-flex" loading={requesting} icon={<Clock className="size-3.5" />} onClick={async () => {
              setRequesting(true); const r = await api.setConsultStatus(c.id, 'awaiting-patient'); setRequesting(false); onUpdate(r); toast.success(`Response requested from ${first} · reminder in 24h`)
            }}>Request response</Button>
          )}
          {!closed && <Button size="sm" variant="secondary" className="hidden sm:inline-flex" icon={<Video className="size-3.5" />} onClick={() => setModal('video')}>Convert to video</Button>}
          <button onClick={onContext} className="xl:hidden size-8 grid place-items-center rounded-lg hover:bg-stone-100 cursor-pointer" aria-label="Patient context"><UserRound className="size-4" /></button>
          <div className="relative">
            <button onClick={() => setMenu(menu === 'more' ? null : 'more')} className="size-8 grid place-items-center rounded-lg hover:bg-stone-100 cursor-pointer" aria-label="More actions"><MoreHorizontal className="size-4" /></button>
              <Menu open={menu === 'more'} onClose={() => setMenu(null)}>
                {c.status === 'open' && <MenuItem className="md:hidden" icon={<Clock />} onClick={async () => { setMenu(null); onUpdate(await api.setConsultStatus(c.id, 'awaiting-patient')); toast.success(`Response requested from ${first}`) }}>Request response from patient</MenuItem>}
                {!closed && <MenuItem className="sm:hidden" icon={<Video />} onClick={() => { setMenu(null); setModal('video') }}>Convert to video consult</MenuItem>}
                <MenuItem icon={<CalendarClock />} onClick={() => { setMenu(null); setModal('extend') }}>Extend follow-up window</MenuItem>
                {!closed && <MenuItem icon={<CheckCircle2 />} onClick={() => { setMenu(null); setModal('close') }}>Close consultation</MenuItem>}
                {!closed && <MenuItem danger icon={<Ban />} onClick={() => { setMenu(null); setModal('cancel') }}>Cancel & refund</MenuItem>}
              </Menu>
          </div>
        </div>
      </div>

      {/* thread */}
      <div ref={thread} className="flex-1 min-h-0 overflow-y-auto scroll-thin px-4 sm:px-6 py-5 space-y-4 bg-[linear-gradient(180deg,var(--color-surface-2),var(--color-surface))]">
        <div className="text-center"><span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted px-2.5 py-1 rounded-full bg-surface border border-line"><ShieldCheck className="size-3.5 text-emerald-600" /> Messages are encrypted and part of the medical record</span></div>
        {c.messages.map((m, i) => (
          <div key={i}>
            <Bubble m={m} name={p.name} />
            {att && att.afterIndex === i && <ImageTriage att={att} />}
          </div>
        ))}
        {typing && (
          <div className="flex items-end gap-2 animate-fade-up">
            <Avatar name={p.name} size={28} />
            <div className="px-4 py-3 rounded-2xl rounded-bl-md bg-surface border border-line flex gap-1">{[0, 1, 2].map((k) => <span key={k} className="size-1.5 rounded-full bg-stone-400 animate-bounce" style={{ animationDelay: `${k * 0.15}s` }} />)}</div>
            <span className="text-[11.5px] text-muted">{first} is typing…</span>
          </div>
        )}
        <div ref={end} />
      </div>

      {/* draft + composer */}
      {closed ? (
        <div className="shrink-0 px-5 py-4 border-t border-line bg-stone-50 flex flex-col sm:flex-row sm:items-center gap-3">
          <Lock className="size-4 text-muted" />
          <span className="text-[13px] text-muted flex-1">This consultation is closed. The patient can start a new consult or you can follow up by video.</span>
          <Button size="sm" variant="secondary" icon={<CalendarClock className="size-3.5" />} onClick={() => setModal('extend')}>Extend follow-up</Button>
        </div>
      ) : (
        <div className="shrink-0 border-t border-line bg-surface">
          {aiDown && (
            <div role="status" className="mx-3 sm:mx-4 mt-3 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-[13px] text-amber-900">
              AI reply drafting is unavailable right now. Write your reply as usual; drafts return automatically when the service is restored.
            </div>
          )}
          {!aiDown && (draft || regen) && (
            <div className="mx-3 sm:mx-4 mt-3 rounded-2xl ai-border p-4 animate-fade-up">
              <div className="flex flex-wrap items-center gap-2">
                <AIBadge>Draft reply</AIBadge>
                <span className="text-[12px] text-muted">Reply v2.0 · grounded in chart, meds & latest readings</span>
                <span className="ml-auto"><Confidence value={c.id === 't1' ? 0.88 : 0.83} /></span>
              </div>
              {regen ? (
                <div className="mt-3 space-y-2"><Skeleton className="h-3.5 w-full" /><Skeleton className="h-3.5 w-11/12" /><Skeleton className="h-3.5 w-4/5" /></div>
              ) : (
                <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink/90 max-h-32 overflow-y-auto scroll-thin">{draft}</p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <HumanReviewNote className="flex-1 min-w-[220px]" />
                <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => { setDraft(undefined); toast.info('Draft discarded') }} disabled={regen}>Discard</Button>
                <Button size="sm" variant="secondary" icon={<RefreshCw className={cn('size-3.5', regen && 'animate-spin')} />} onClick={regenerate} disabled={regen}>Regenerate</Button>
                <Button size="sm" variant="ai" icon={<Check className="size-3.5" />} disabled={regen} onClick={() => { setText(draft ?? ''); setFromAi(true); setDraft(undefined); setTimeout(() => box.current?.focus(), 0) }}>Use draft</Button>
              </div>
            </div>
          )}
          {!draft && !regen && !text && (
            <div className="px-4 pt-3 flex gap-1.5 overflow-x-auto scroll-thin">
              {!aiDown && <button onClick={regenerate} className="shrink-0 h-7 px-2.5 rounded-lg text-[12px] font-medium inline-flex items-center gap-1 bg-ai-50 text-ai hover:bg-ai-100 cursor-pointer"><Sparkles className="size-3.5" /> Draft with AI</button>}
              {M.QUICK_REPLIES.map((r) => <button key={r} onClick={() => { setText(r); box.current?.focus() }} className="shrink-0 h-7 px-2.5 rounded-lg text-[12px] border border-line hover:bg-stone-50 cursor-pointer whitespace-nowrap">{r}</button>)}
            </div>
          )}
          <div className="p-3 sm:p-4">
            <div className="rounded-2xl border border-line focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10 transition">
              {fromAi && <div className="px-3 pt-2.5 flex items-center gap-2 text-[12px] text-ai font-medium"><Sparkles className="size-3.5" /> Editing AI draft — your edits are tracked in the audit log <button onClick={() => setFromAi(false)} className="ml-auto text-muted hover:text-ink cursor-pointer" aria-label="Clear AI flag"><X className="size-3.5" /></button></div>}
              {files.length > 0 && (
                <div className="px-3 pt-2.5 flex flex-wrap gap-1.5">
                  {files.map((f) => <span key={f} className="inline-flex items-center gap-1.5 h-7 pl-2 pr-1 rounded-lg bg-stone-100 text-[12px]"><FileText className="size-3.5 text-brand" />{f}<button onClick={() => setFiles((x) => x.filter((y) => y !== f))} className="p-0.5 rounded hover:bg-stone-200 cursor-pointer" aria-label={`Remove ${f}`}><X className="size-3" /></button></span>)}
                </div>
              )}
              <textarea ref={box} value={text} onChange={(e) => setText(e.target.value)} rows={text.length > 120 ? 5 : 2} placeholder={`Reply to ${first}…`}
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send() } }}
                className="w-full resize-none bg-transparent px-3 py-2.5 text-[14px] leading-relaxed outline-none" />
              <div className="flex items-center gap-1 px-2 pb-2">
                <div className="relative">
                  <button onClick={() => setMenu(menu === 'attach' ? null : 'attach')} className="size-8 grid place-items-center rounded-lg text-muted hover:text-ink hover:bg-stone-100 cursor-pointer" aria-label="Attach"><Paperclip className="size-4" /></button>
                    <Menu open={menu === 'attach'} onClose={() => setMenu(null)} up left>
                      <div className="px-3 pt-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Patient education library</div>
                      {M.ATTACHABLE.map((a) => (
                        <MenuItem key={a.name} icon={<FileText />} onClick={async () => { setMenu(null); await M.attachFile(a.name); setFiles((x) => (x.includes(a.name) ? x : [...x, a.name])) }}>
                          <span className="flex-1">{a.name}</span><span className="text-[11px] text-muted">{a.size}</span>
                        </MenuItem>
                      ))}
                      <MenuItem icon={<ImageIcon />} onClick={async () => { setMenu(null); await M.attachFile('Photo.jpg'); setFiles((x) => [...x, 'Annotated image.jpg']) }}>Upload image from device</MenuItem>
                    </Menu>
                </div>
                <span className="text-[11.5px] text-stone-400 ml-1 hidden sm:inline">⌘ + Enter to send</span>
                <div className="flex-1" />
                <Button size="sm" loading={sending} disabled={!text.trim() && !files.length} icon={<Send className="size-3.5" />} onClick={send}>Send</Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ExtendModal open={modal === 'extend'} onClose={() => setModal(null)} first={first} onDone={(m) => { pushLocal(m); setModal(null) }} c={c} />
      <ConvertModal open={modal === 'video'} onClose={() => setModal(null)} c={c} first={first} onScheduled={(m) => { pushLocal(m); setModal(null) }} onStartNow={(id) => nav(`/app/video/${id}`)} />
      <CloseModal open={modal === 'close'} onClose={() => setModal(null)} c={c} first={first} onDone={(r) => { onUpdate(r); setModal(null) }} />
      <CancelModal open={modal === 'cancel'} onClose={() => setModal(null)} c={c} first={first} onDone={(r) => { onUpdate(r); setModal(null) }} />
    </>
  )
}

function Bubble({ m, name }: { m: Message; name: string }) {
  if (m.from === 'system') {
    return (
      <div className="flex justify-center">
        <span className="inline-flex items-center gap-1.5 max-w-[90%] text-center text-[12px] text-muted px-3 py-1.5 rounded-full bg-stone-100">
          <Info className="size-3.5 shrink-0" /> <span>{m.text}</span> <span className="text-stone-400 shrink-0">· {fmtTime(m.at)}</span>
        </span>
      </div>
    )
  }
  const mine = m.from === 'provider'
  const lines = m.text.split('\n')
  const body = lines.filter((l) => !l.startsWith('[Attachment] ')).join('\n')
  const files = lines.filter((l) => l.startsWith('[Attachment] ')).map((l) => l.replace('[Attachment] ', ''))
  return (
    <div className={cn('flex items-end gap-2', mine && 'flex-row-reverse')}>
      <Avatar name={mine ? 'Dr. Ananya Sharma' : name} size={28} />
      <div className={cn('max-w-[78%] sm:max-w-[70%]', mine && 'items-end flex flex-col')}>
        {body && <div className={cn('px-4 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap', mine ? 'bg-brand text-white rounded-2xl rounded-br-md' : 'bg-surface border border-line rounded-2xl rounded-bl-md shadow-xs')}>{body}</div>}
        {files.map((f) => (
          <div key={f} className="mt-1.5 flex items-center gap-2.5 p-2.5 pr-4 rounded-xl bg-surface border border-line">
            <span className="size-8 rounded-lg bg-brand-50 text-brand grid place-items-center"><FileText className="size-4" /></span>
            <span className="text-[12.5px] font-medium text-ink">{f}</span>
          </div>
        ))}
        <div className={cn('mt-1 text-[11px] text-stone-400 px-1', mine && 'text-right')}>{mine ? 'You' : name.split(' ')[0]} · {fmtTime(m.at)}{mine && ' · Delivered'}</div>
      </div>
    </div>
  )
}

function ImageTriage({ att }: { att: (typeof M.CONSULT_ATTACHMENTS)[string] }) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <div className="mt-2 ml-9 max-w-md animate-fade-up">
      <div className="grid grid-cols-2 gap-2">
        {att.images.map((img, i) => (
          <button key={i} onClick={() => setOpen(i)} className="group relative aspect-[4/3] rounded-xl overflow-hidden border border-line cursor-zoom-in">
            <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at ${35 + i * 20}% 45%, hsl(${img.hue} 55% 62%) 0, hsl(${img.hue + 10} 40% 74%) 35%, hsl(28 35% 78%) 70%)` }} />
            <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(hsl(0 50% 55%) 1px, transparent 1.5px)', backgroundSize: '9px 9px', maskImage: `radial-gradient(ellipse at ${35 + i * 20}% 45%, black 20%, transparent 55%)` }} />
            <span className="absolute left-2 bottom-2 text-[11px] font-medium text-white bg-black/35 backdrop-blur px-1.5 py-0.5 rounded">{img.label}</span>
          </button>
        ))}
      </div>
      <div className="mt-2 p-3 rounded-xl ai-border">
        <div className="flex items-center gap-2"><AIBadge>Image triage</AIBadge><Badge tone="neutral">{att.triage.urgency}</Badge></div>
        <div className="mt-2 flex items-center justify-between gap-3"><span className="text-[13.5px] font-semibold">{att.triage.label}</span><Confidence value={att.triage.confidence} /></div>
        <div className="mt-1.5 space-y-1">
          {att.triage.differentials.map((d) => <div key={d.label} className="flex items-center justify-between text-[12px] text-muted"><span>{d.label}</span><span className="tabular-nums">{Math.round(d.confidence * 100)}%</span></div>)}
        </div>
        <p className="mt-2 text-[11.5px] text-muted">Decision support only — not a diagnosis. Confirm clinically.</p>
      </div>
      <Modal open={open !== null} onClose={() => setOpen(null)} title={open !== null ? att.images[open].label : ''} subtitle="Patient-uploaded image · EXIF stripped · stored in encounter" size="lg">
        {open !== null && <div className="aspect-[4/3] rounded-2xl" style={{ background: `radial-gradient(ellipse at 45% 45%, hsl(${att.images[open].hue} 55% 60%) 0, hsl(${att.images[open].hue + 10} 40% 74%) 35%, hsl(28 35% 80%) 72%)` }} />}
      </Modal>
    </div>
  )
}

/**
 * Takes `open` rather than being mounted conditionally by the caller: an exit
 * animation can only run if the element is still mounted while it plays.
 */
function Menu({ open, children, onClose, up, left }: { open: boolean; children: ReactNode; onClose: () => void; up?: boolean; left?: boolean }) {
  return (
    <>
      <MenuCatcher open={open} onClose={onClose} className="z-30" />
      <MenuPanel
        open={open}
        origin={up ? (left ? 'bottom-left' : 'bottom-right') : left ? 'top-left' : 'top-right'}
        className={cn('absolute z-40 w-72 bg-surface rounded-2xl shadow-pop border border-line p-1.5', up ? 'bottom-full mb-2' : 'top-full mt-2', left ? 'left-0' : 'right-0')}
      >
        {children}
      </MenuPanel>
    </>
  )
}
function MenuItem({ children, icon, onClick, danger, className }: { children: ReactNode; icon: ReactNode; onClick: () => void; danger?: boolean; className?: string }) {
  return (
    <button onClick={onClick} className={cn('w-full flex items-center gap-2.5 px-3 h-9 rounded-xl text-[13px] text-left cursor-pointer [&>svg]:size-4', danger ? 'text-rose-600 hover:bg-rose-50' : 'hover:bg-stone-50', className)}>
      {icon}<span className="flex-1 flex items-center gap-2 min-w-0 truncate">{children}</span>
    </button>
  )
}

// ---------------------------------------------------------------------------
function ExtendModal({ open, onClose, c, first, onDone }: { open: boolean; onClose: () => void; c: TextConsult; first: string; onDone: (m: Message) => void }) {
  const toast = useToast()
  const [days, setDays] = useState('7')
  const [charge, setCharge] = useState(false)
  const [amount, setAmount] = useState('600')
  const [busy, setBusy] = useState(false)
  const invalid = charge && (!Number(amount) || Number(amount) <= 0)
  return (
    <Modal open={open} onClose={onClose} title="Extend follow-up" subtitle={`Keep this thread open so ${first} can send updates without starting a new consult.`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={invalid} icon={<CalendarClock className="size-4" />} onClick={async () => {
        setBusy(true)
        const r = await M.extendFollowUp(c.id, { days: Number(days), charge, amount: Number(amount) })
        setBusy(false)
        const until = new Date(r.until).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
        onDone({ from: 'system', text: `Follow-up extended by ${days} days (until ${until})${charge ? ` · payment link for ${money(Number(amount))} sent to patient` : ' · no charge'}`, at: new Date().toISOString() })
        toast.success(charge ? `Follow-up extended · ${money(Number(amount))} payment link sent` : 'Follow-up extended at no charge')
      }}>Extend follow-up</Button></>}>
      <div className="space-y-4">
        <Field label="Extend by">
          <Select value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="3">3 days</option><option value="7">7 days</option><option value="14">14 days</option><option value="30">30 days</option>
          </Select>
        </Field>
        <div className="p-4 rounded-2xl border border-line space-y-4">
          <Toggle checked={charge} onChange={setCharge} label="Charge patient" description="Send a payment link via the patient app and SMS" />
          {charge && (
            <Field label="Amount" hint="Standard text follow-up fee is Rs. 600 · membership discounts apply automatically">
              <Input value={amount} inputMode="numeric" onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} icon={<span className="text-[12px] font-semibold">Rs.</span>} />
            </Field>
          )}
          {invalid && <p className="text-[12.5px] text-rose-600">Enter an amount greater than zero.</p>}
        </div>
      </div>
    </Modal>
  )
}

function ConvertModal({ open, onClose, c, first, onScheduled, onStartNow }: { open: boolean; onClose: () => void; c: TextConsult; first: string; onScheduled: (m: Message) => void; onStartNow: (id: string) => void }) {
  const toast = useToast()
  const [when, setWhen] = useState<'now' | 'slot'>('now')
  const [slot, setSlot] = useState('15:30')
  const [busy, setBusy] = useState(false)
  const slots = ['15:30', '16:00', '16:30', '17:15']
  return (
    <Modal open={open} onClose={onClose} title="Convert to video consult" subtitle={`The thread and attachments carry over into the video encounter with ${first}.`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} icon={<Video className="size-4" />} onClick={async () => {
        setBusy(true)
        const start = new Date()
        if (when === 'slot') { const [h, m] = slot.split(':').map(Number); start.setHours(h, m, 0, 0) }
        const a = await api.book({ patientId: c.patientId, providerId: 'p1', start: start.toISOString(), duration: 20, mode: 'video', reason: c.subject, service: 'Video consultation', fee: 1500 })
        setBusy(false)
        if (when === 'now') { toast.success(`Video invite sent to ${first}`); onStartNow(a.id) }
        else { toast.success(`Video consult booked for ${fmtTime(a.start)}`); onScheduled({ from: 'system', text: `Converted to video consultation · booked today ${fmtTime(a.start)} · invite sent`, at: new Date().toISOString() }) }
      }}>{when === 'now' ? 'Start video now' : 'Book & notify'}</Button></>}>
      <div className="grid sm:grid-cols-2 gap-3">
        {([['now', 'Start now', 'Send a join link and open the room'], ['slot', 'Book a slot', 'Pick a time later today']] as const).map(([id, l, d]) => (
          <button key={id} onClick={() => setWhen(id)} className={cn('p-4 rounded-2xl border text-left cursor-pointer transition', when === id ? 'border-brand bg-brand-50/60 ring-4 ring-brand/10' : 'border-line hover:bg-stone-50')}>
            <div className="font-semibold text-[14px]">{l}</div><div className="text-[12.5px] text-muted mt-0.5">{d}</div>
          </button>
        ))}
      </div>
      {when === 'slot' && (
        <div className="mt-4 flex flex-wrap gap-2 animate-fade-up">
          {slots.map((s) => <button key={s} onClick={() => setSlot(s)} className={cn('h-9 px-3.5 rounded-xl border text-[13px] font-medium tabular-nums cursor-pointer', slot === s ? 'border-brand bg-brand text-white' : 'border-line hover:bg-stone-50')}>{s}</button>)}
        </div>
      )}
      <p className="mt-4 text-[12.5px] text-muted flex items-center gap-1.5"><Info className="size-3.5" /> Text consult fee is credited against the video consult ({money(1500)}).</p>
    </Modal>
  )
}

function CloseModal({ open, onClose, c, first, onDone }: { open: boolean; onClose: () => void; c: TextConsult; first: string; onDone: (c: TextConsult) => void }) {
  const toast = useToast()
  const [summary, setSummary] = useState(true)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Close this consultation?" subtitle={`${first} will no longer be able to reply in this thread.`}
      footer={<><Button variant="ghost" onClick={onClose}>Keep open</Button><Button variant="dark" loading={busy} icon={<CheckCircle2 className="size-4" />} onClick={async () => {
        setBusy(true)
        if (note.trim()) await api.sendMessage(c.id, note.trim())
        const r = await api.setConsultStatus(c.id, 'closed')
        setBusy(false)
        onDone(r)
        toast.success('Consultation closed · summary saved to chart')
      }}>Close consultation</Button></>}>
      <Field label="Closing message (optional)"><Textarea placeholder="e.g. Glad you're feeling better — reach out any time." value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="mt-4"><Toggle checked={summary} onChange={setSummary} label="Send visit summary to patient" description="Plain-language summary in the patient app" /></div>
    </Modal>
  )
}

function CancelModal({ open, onClose, c, first, onDone }: { open: boolean; onClose: () => void; c: TextConsult; first: string; onDone: (c: TextConsult) => void }) {
  const toast = useToast()
  const pay = M.CONSULT_PAYMENTS[c.id] ?? { amount: 600, method: 'original method' }
  const [reason, setReason] = useState('Better suited to an in-person visit')
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Cancel & refund" subtitle={`Ends the consultation and refunds ${first} in full.`}
      footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button variant="danger" loading={busy} icon={<XCircle className="size-4" />} onClick={async () => {
        setBusy(true)
        const rf = await M.cancelConsult(c.id, reason)
        const r = await api.setConsultStatus(c.id, 'closed')
        setBusy(false)
        onDone({ ...r, messages: [...r.messages, { from: 'system', text: `Cancelled by provider (${reason}) · refund ${money(rf.amount)} to ${rf.method} initiated · ${rf.refundId}`, at: new Date().toISOString() }] })
        toast.success(`Refund of ${money(rf.amount)} initiated to ${rf.method}`)
      }}>Cancel & refund {money(pay.amount)}</Button></>}>
      <div className="p-4 rounded-2xl bg-stone-50 border border-line flex items-center justify-between">
        <div><div className="text-[12px] text-muted">Refund amount</div><div className="text-xl font-semibold tabular-nums">{money(pay.amount)}</div></div>
        <div className="text-right"><div className="text-[12px] text-muted">To</div><div className="text-[13.5px] font-medium">{pay.method}</div></div>
      </div>
      <Field label="Reason" className="mt-4">
        <Select value={reason} onChange={(e) => setReason(e.target.value)}>
          <option>Better suited to an in-person visit</option>
          <option>Outside my specialty — referred</option>
          <option>Requires emergency care</option>
          <option>Patient request</option>
        </Select>
      </Field>
      <p className="mt-3 text-[12.5px] text-muted">Refunds settle in 3–5 working days. The patient is notified by SMS and in-app.</p>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
function Spark({ data, flag }: { data: number[]; flag?: 'high' | 'low' }) {
  const min = Math.min(...data), max = Math.max(...data), span = max - min || 1
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${26 - ((v - min) / span) * 22}`).join(' ')
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" className="w-20 h-7 shrink-0">
      <polyline points={pts} fill="none" stroke={flag === 'high' ? '#e5484d' : flag === 'low' ? '#f5a524' : 'var(--brand)'} strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  )
}

function ContextPane({ patientId, consultId, consults }: { patientId: string; consultId: string; consults: TextConsult[] }) {
  const nav = useNavigate()
  const ctx = useAsync(() => M.clinicalContext(patientId), [patientId])
  const p = patientOf(patientId)
  const prev = consults.filter((c) => c.patientId === patientId && c.id !== consultId)
  return (
    <div className="p-5 space-y-6">
      <div className="text-center">
        <Avatar name={p.name} size={56} className="mx-auto" />
        <div className="mt-3 font-semibold text-[15px]">{p.name}</div>
        <div className="text-[12.5px] text-muted">{p.age} yrs · {p.sex === 'F' ? 'Female' : 'Male'} · {p.blood} · {p.city}</div>
        <div className="mt-2 flex justify-center gap-1.5 flex-wrap">
          <Badge tone={p.risk === 'high' ? 'danger' : p.risk === 'moderate' ? 'warning' : 'success'}>{p.risk} risk</Badge>
          {p.membership && <Badge tone="brand">{p.membership}</Badge>}
          {p.rpm && <Badge tone="info" dot>RPM</Badge>}
        </div>
        <Button size="sm" variant="secondary" className="mt-3" icon={<Stethoscope className="size-3.5" />} onClick={() => nav(`/app/patients/${p.id}`)}>Open chart</Button>
      </div>

      <section>
        <H>Conditions</H>
        <div className="flex flex-wrap gap-1.5">{p.conditions.map((c) => <span key={c} className="text-[12px] px-2 py-1 rounded-lg bg-surface border border-line">{c}</span>)}</div>
        {p.allergies.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{p.allergies.map((a) => <span key={a} className="text-[12px] px-2 py-1 rounded-lg bg-rose-50 text-rose-700 ring-1 ring-rose-200 inline-flex items-center gap-1"><AlertTriangle className="size-3" /> {a}</span>)}</div>}
      </section>

      <section>
        <H>Recent vitals</H>
        {ctx.loading ? <div className="space-y-2"><Skeleton className="h-12" /><Skeleton className="h-12" /></div> : (
          <div className="space-y-2">
            {ctx.data?.vitals.map((v) => (
              <div key={v.key} className="flex items-center gap-3 p-2.5 rounded-xl bg-surface border border-line">
                <div className="flex-1 min-w-0">
                  <div className="text-[11.5px] text-muted truncate">{v.label}</div>
                  <div className="flex items-baseline gap-1"><span className={cn('text-[15px] font-semibold tabular-nums', v.flag === 'high' && 'text-rose-600', v.flag === 'low' && 'text-amber-600')}>{v.value}</span><span className="text-[11px] text-muted truncate">{v.unit}</span></div>
                  {v.delta && <div className="text-[11px] text-muted">{v.delta}</div>}
                </div>
                <Spark data={v.series} flag={v.flag} />
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <H>Medications</H>
        {ctx.loading ? <Skeleton className="h-24" /> : (
          <ul className="space-y-1.5">
            {ctx.data?.meds.map((m) => (
              <li key={m.drug} className="flex gap-2 text-[13px]"><Pill className="size-3.5 text-brand mt-0.5 shrink-0" /><span className="min-w-0"><span className="font-medium">{m.drug}</span> <span className="text-muted">{m.strength}</span>{m.freq && <span className="block text-[11.5px] text-muted">{m.freq}</span>}</span></li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <H>Previous consults</H>
        <ul className="space-y-1">
          {prev.map((c) => (
            <li key={c.id} className="flex items-center gap-2 p-2 rounded-lg hover:bg-surface text-[13px]"><MessageSquareText className="size-3.5 text-muted" /><span className="flex-1 truncate">{c.subject}</span><StatusBadge status={c.status} /></li>
          ))}
          {ctx.data?.history.map((h) => (
            <li key={h.date + h.title} className="flex items-center gap-2 p-2 rounded-lg hover:bg-surface text-[13px]">
              {h.type === 'Video' ? <Video className="size-3.5 text-muted" /> : h.type === 'Text' ? <MessageSquareText className="size-3.5 text-muted" /> : <Stethoscope className="size-3.5 text-muted" />}
              <span className="flex-1 truncate">{h.title}</span>
              <span className="text-[11.5px] text-muted shrink-0">{new Date(h.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
              <ChevronRight className="size-3.5 text-stone-300" />
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
const H = ({ children }: { children: ReactNode }) => <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">{children}</div>
