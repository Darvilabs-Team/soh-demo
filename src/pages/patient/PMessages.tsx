import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle, ArrowLeft, Bell, CalendarDays, Camera, Check, CheckCheck, CreditCard, FileText, FlaskConical, Image as ImageIcon,
  Lock, MessageCircle, MoreHorizontal, Package, Paperclip, Plus, Receipt, Reply, Send, ShieldCheck, Stethoscope, Activity, X, XCircle,
} from '../../components/icons'
import {
  Avatar, Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Skeleton, SkeletonRows, StatusBadge, Tabs, Textarea,
} from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import { PROVIDERS } from '../../lib/data'
import { useAction, useAsync, useToast } from '../../lib/hooks'
import { ago, cn, fmtDay, fmtTime, money, onTone, sleep } from '../../lib/utils'
import * as M from '../../lib/mock/portal2'
import { MenuCatcher, MenuPanel } from '../../components/motion'

const prov = (id: string) => PROVIDERS.find((p) => p.id === id)!
type Tab = 'consults' | 'notifications'

export default function PMessages() {
  const { member } = usePortalMember()
  const [tab, setTab] = useState<Tab>('consults')
  const [newOpen, setNewOpen] = useState(false)
  const { data: threads, loading, setData } = useAsync(() => M.patientThreads(), [])
  const [sel, setSel] = useState<string | null>(null)
  const [notifs, setNotifs] = useState(() => M.PATIENT_NOTIFICATIONS.map((n) => ({ ...n })))
  const unreadN = notifs.filter((n) => n.unread).length
  const unreadT = threads?.reduce((a, t) => a + t.unread, 0) ?? 0

  useEffect(() => { if (threads && !sel && window.innerWidth >= 1024) setSel(threads[0]?.id ?? null) }, [threads]) // eslint-disable-line react-hooks/exhaustive-deps
  const current = threads?.find((t) => t.id === sel) ?? null
  const update = (t: M.PThread) => setData((ts) => ts?.map((x) => x.id === t.id ? t : x))

  return (
    <div>
      <PageHeader
        eyebrow="Messages"
        title="Talk to your care team"
        subtitle={`Secure text consultations with your doctors${member.relation !== 'Self' ? ` · for ${member.name.split(' ')[0]}` : ''}. Replies usually within 4 hours, 8 AM – 8 PM.`}
        actions={<Button icon={<Plus className="size-4" />} onClick={() => setNewOpen(true)}>New text consultation</Button>}
      />
      <Tabs<Tab> value={tab} onChange={setTab} className="mb-5" tabs={[{ id: 'consults', label: 'Consultations', count: unreadT || undefined }, { id: 'notifications', label: 'Notifications', count: unreadN || undefined }]} />

      {tab === 'consults' ? (
        <Card className="overflow-hidden animate-fade-up">
          <div className="grid lg:grid-cols-[340px_1fr] min-h-[620px]">
            <aside className={cn('border-r border-line', current && 'hidden lg:block')}>
              {loading || !threads ? <SkeletonRows rows={4} /> : threads.length === 0 ? (
                <EmptyState icon={<MessageCircle />} title="No consultations yet" body="Start a text consultation with any of your doctors." action={<Button onClick={() => setNewOpen(true)}>Start one</Button>} />
              ) : (
                <div className="divide-y divide-line">
                  {threads.map((t) => {
                    const p = prov(t.providerId)
                    const last = t.messages.filter((m) => m.from !== 'system').slice(-1)[0] ?? t.messages[t.messages.length - 1]
                    return (
                      <button key={t.id} onClick={() => { setSel(t.id); if (t.unread) update({ ...t, unread: 0 }) }} className={cn('w-full text-left px-4 py-4 flex gap-3 transition cursor-pointer', sel === t.id ? 'bg-brand-50/70' : 'hover:bg-stone-50')}>
                        <Avatar name={p.name} size={40} online={p.online} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2"><span className="text-[13.5px] font-semibold truncate">{p.name}</span><span className="text-[11.5px] text-muted shrink-0">{ago(t.updated)}</span></div>
                          <div className="text-[13px] font-medium truncate mt-0.5">{t.subject}</div>
                          <div className="text-[12.5px] text-muted truncate">{last.from === 'me' ? 'You: ' : ''}{last.text}</div>
                          <div className="flex items-center gap-1.5 mt-1.5">
                            {t.status === 'awaiting-patient' ? <Badge tone="warning" dot>Reply requested</Badge> : <StatusBadge status={t.status} />}
                            {t.unread > 0 && <span className="ml-auto size-5 rounded-full bg-brand text-white text-[11px] font-semibold grid place-items-center">{t.unread}</span>}
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </aside>
            <section className={cn('flex flex-col min-w-0', !current && 'hidden lg:flex')}>
              {current ? <Conversation key={current.id} t={current} onBack={() => setSel(null)} onUpdate={update} /> : loading ? <div className="p-6"><Skeleton className="h-full min-h-[400px] rounded-2xl" /></div> : (
                <EmptyState icon={<MessageCircle />} title="Select a conversation" body="Choose a consultation on the left to read and reply." />
              )}
            </section>
          </div>
        </Card>
      ) : (
        <Notifications list={notifs} setList={setNotifs} />
      )}

      <NewConsult open={newOpen} onClose={() => setNewOpen(false)} onCreated={(t) => { setData((ts) => [t, ...(ts ?? [])]); setSel(t.id); setTab('consults') }} />
    </div>
  )
}

// ------------------------------------------------------------------ Conversation
function Conversation({ t, onBack, onUpdate }: { t: M.PThread; onBack: () => void; onUpdate: (t: M.PThread) => void }) {
  const p = prov(t.providerId)
  const [text, setText] = useState('')
  const [files, setFiles] = useState<string[]>([])
  const [typing, setTyping] = useState(false)
  const [menu, setMenu] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const toast = useToast()
  const [send, sending] = useAction(M.sendPatientMessage)
  const [setStatus, statusPending] = useAction(M.setThreadStatus)
  useEffect(() => { const c = end.current?.closest('.overflow-y-auto') as HTMLElement | null; if (c) c.scrollTo({ top: c.scrollHeight, behavior: 'smooth' }) }, [t.messages.length, typing])

  const submit = async () => {
    if (!text.trim() && !files.length) return
    const r = await send(t.id, text.trim() || 'Sent attachments', files)
    setText(''); setFiles([])
    onUpdate(r)
    if (r.status !== 'closed') {
      await sleep(900); setTyping(true); await sleep(2400); setTyping(false)
      const reply = { from: 'provider' as const, text: t.id === 'pt1' ? 'Thank you Rajesh ji, that is helpful. The weight is coming down which means the extra water tablet is working. Continue the plan and I will review your blood results tomorrow afternoon.' : 'Thank you for the update — noted. I will review this and get back to you shortly.', at: new Date().toISOString() }
      const thread = M.PATIENT_THREADS.find((x) => x.id === t.id)
      thread?.messages.push(reply)
      onUpdate({ ...r, messages: [...r.messages, reply] })
    }
  }
  const followUp = async () => { setMenu(false); onUpdate(await setStatus(t.id, 'open', 'Follow-up requested by you · included free within 7 days')); toast.success('Follow-up requested — Dr. ' + p.name.split(' ').pop() + ' will reply soon') }
  const cancel = async () => { onUpdate(await setStatus(t.id, 'closed', 'Consultation cancelled by you · Rs. 600 refunded to payment credits')); setCancelOpen(false); toast.success('Consultation cancelled · Rs. 600 credited to your account') }
  const replied = t.messages.some((m) => m.from === 'provider')

  return (
    <>
      <header className="flex items-center gap-3 px-4 md:px-5 h-16 border-b border-line shrink-0">
        <button onClick={onBack} className="lg:hidden p-2 -ml-2 rounded-lg hover:bg-ink/5 cursor-pointer" aria-label="Back"><ArrowLeft className="size-5" /></button>
        <Avatar name={p.name} size={38} online={p.online} />
        <div className="flex-1 min-w-0"><div className="font-semibold text-[14.5px] truncate">{t.subject}</div><div className="text-[12px] text-muted truncate">{p.name} · {p.specialty}{p.online ? ' · online now' : ''}</div></div>
        <div className="relative">
          <button onClick={() => setMenu((m) => !m)} className="size-9 rounded-xl grid place-items-center hover:bg-ink/5 cursor-pointer" aria-label="More"><MoreHorizontal className="size-5" /></button>
          <MenuCatcher open={menu} onClose={() => setMenu(false)} className="z-10" />
          <MenuPanel open={menu} origin="top-right" className="absolute right-0 mt-1 w-60 z-20 bg-surface rounded-xl shadow-pop border border-line p-1">

              <button onClick={followUp} disabled={statusPending} className="w-full flex items-center gap-2.5 px-3 h-10 rounded-lg text-sm hover:bg-stone-50 cursor-pointer"><Reply className="size-4" /> Request follow-up</button>
              <button onClick={() => { setMenu(false); toast.success('Conversation exported as PDF') }} className="w-full flex items-center gap-2.5 px-3 h-10 rounded-lg text-sm hover:bg-stone-50 cursor-pointer"><FileText className="size-4" /> Download transcript</button>
              {t.status !== 'closed' && <button onClick={() => { setMenu(false); setCancelOpen(true) }} className="w-full flex items-center gap-2.5 px-3 h-10 rounded-lg text-sm text-rose-600 hover:bg-rose-50 cursor-pointer"><XCircle className="size-4" /> Cancel consultation</button>}
            </MenuPanel>
        </div>
      </header>

      {t.status === 'awaiting-patient' && (
        <div className="mx-4 md:mx-5 mt-4 rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 animate-fade-up">
          <span className="size-9 rounded-xl bg-amber-100 text-amber-700 grid place-items-center shrink-0"><Reply className="size-4" /></span>
          <div className="flex-1"><div className="font-semibold text-amber-900 text-[14px]">{p.name} is waiting for your response</div><div className="text-[13px] text-amber-800">Please reply with the information requested. We’ll send a reminder in 24 hours.</div></div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto scroll-thin px-4 md:px-5 py-5 space-y-3 bg-[linear-gradient(180deg,var(--color-surface-2),white)] max-h-[520px]">
        <div className="mx-auto w-fit text-[11.5px] text-muted flex items-center gap-1.5 bg-surface border border-line rounded-full px-3 py-1"><Lock className="size-3" /> End-to-end encrypted · stored in your medical record</div>
        {t.messages.map((m, i) => {
          const showDay = i === 0 || fmtDay(m.at) !== fmtDay(t.messages[i - 1].at)
          return (
            <div key={i}>
              {showDay && <div className="text-center text-[11.5px] text-muted my-3">{fmtDay(m.at)}</div>}
              {m.from === 'system' ? (
                <div className="mx-auto w-fit max-w-[90%] text-center text-[12px] text-muted bg-stone-100 rounded-full px-3 py-1">{m.text}</div>
              ) : (
                <div className={cn('flex gap-2 animate-fade-up', m.from === 'me' ? 'justify-end' : 'justify-start')}>
                  {m.from === 'provider' && <Avatar name={p.name} size={28} className="mt-auto" />}
                  <div className={cn('max-w-[78%] rounded-2xl px-4 py-2.5', m.from === 'me' ? 'bg-brand text-white rounded-br-md' : 'bg-surface border border-line rounded-bl-md shadow-xs')}>
                    <p className="text-[14px] leading-relaxed whitespace-pre-wrap">{m.text}</p>
                    {m.attachments && m.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">{m.attachments.map((a) => <span key={a} className={cn('inline-flex items-center gap-1.5 text-[12px] rounded-lg px-2 py-1', m.from === 'me' ? 'bg-black/15' : 'bg-stone-100')}><ImageIcon className="size-3.5" />{a}</span>)}</div>
                    )}
                    <div className={cn('text-[11px] mt-1 flex items-center gap-1 justify-end', m.from === 'me' ? 'text-white' : 'text-muted')}>{fmtTime(m.at)}{m.from === 'me' && <CheckCheck className="size-3.5" />}</div>
                  </div>
                </div>
              )}
            </div>
          )
        })}
        {typing && (
          <div className="flex gap-2 items-end animate-fade-up">
            <Avatar name={p.name} size={28} />
            <div className="bg-surface border border-line rounded-2xl rounded-bl-md px-4 py-3 flex gap-1">{[0, 1, 2].map((d) => <span key={d} className="size-2 rounded-full bg-stone-400 animate-bounce" style={{ animationDelay: `${d * 140}ms` }} />)}</div>
            <span className="text-[11.5px] text-muted">{p.name.replace('Dr. ', 'Dr. ').split(' ').slice(0, 2).join(' ')} is typing…</span>
          </div>
        )}
        <div ref={end} />
      </div>

      {t.status === 'closed' ? (
        <div className="border-t border-line p-4 flex flex-wrap items-center justify-between gap-3 bg-stone-50/60">
          <span className="text-[13px] text-muted">This consultation is closed.{replied ? ' Free follow-up available for 7 days.' : ''}</span>
          <Button size="sm" variant="outline" icon={<Reply className="size-4" />} loading={statusPending} onClick={followUp}>Request follow-up</Button>
        </div>
      ) : (
        <div className="border-t border-line p-3 md:p-4">
          {files.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-2">{files.map((f) => <span key={f} className="inline-flex items-center gap-1.5 h-8 pl-2.5 pr-1 rounded-lg bg-stone-100 text-[12.5px]"><ImageIcon className="size-3.5" />{f}<button className="p-1 rounded hover:bg-stone-200 cursor-pointer" onClick={() => setFiles((x) => x.filter((y) => y !== f))}><X className="size-3" /></button></span>)}</div>
          )}
          <div className="flex items-end gap-2">
            <button onClick={() => fileRef.current?.click()} className="size-10 rounded-xl grid place-items-center text-ink/70 hover:bg-ink/5 cursor-pointer shrink-0" aria-label="Attach"><Paperclip className="size-5" /></button>
            <button onClick={() => setFiles((x) => [...x, `photo-${x.length + 1}.jpg`])} className="size-10 rounded-xl grid place-items-center text-ink/70 hover:bg-ink/5 cursor-pointer shrink-0 hidden sm:grid" aria-label="Take photo"><Camera className="size-5" /></button>
            <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { setFiles((x) => [...x, ...Array.from(e.target.files ?? []).map((f) => f.name)]); e.target.value = '' }} />
            <textarea value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit() } }} rows={1} placeholder={t.status === 'awaiting-patient' ? 'Type your response…' : 'Write a message…'}
              className="flex-1 min-h-10 max-h-32 resize-none rounded-xl border border-line px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/10" />
            <Button className="shrink-0" loading={sending} onClick={submit} icon={<Send className="size-4" />} disabled={!text.trim() && !files.length}><span className="hidden sm:inline">Send</span></Button>
          </div>
          <p className="text-[11.5px] text-muted mt-2 flex items-center gap-1.5"><AlertCircle className="size-3.5" /> Not for emergencies. If you have chest pain or severe breathlessness, call 102.</p>
        </div>
      )}

      <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} size="sm" title="Cancel this consultation?" subtitle="Your Rs. 600 fee will be refunded to your payment credits."
        footer={<><Button variant="ghost" onClick={() => setCancelOpen(false)}>Keep it</Button><Button variant="danger" loading={statusPending} onClick={cancel}>Cancel consultation</Button></>}>
        <p className="text-sm text-muted">The conversation so far stays in your records. You can start a new consultation at any time.</p>
      </Modal>
    </>
  )
}

// ------------------------------------------------------------------ New consult
const METHODS = [{ id: 'eSewa', c: '#60bb46' }, { id: 'Khalti', c: '#5c2d91' }, { id: 'Card •• 4242', c: '#0b1d26' }, { id: 'Membership credit', c: 'var(--brand)' }]
function NewConsult({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (t: M.PThread) => void }) {
  const [step, setStep] = useState(0)
  const [pid, setPid] = useState('p1')
  const [subject, setSubject] = useState('')
  const [text, setText] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [method, setMethod] = useState('eSewa')
  const [paying, setPaying] = useState(false)
  const toast = useToast()
  const textProviders = PROVIDERS.filter((p) => p.modes.includes('text'))
  const close = () => { onClose(); setTimeout(() => { setStep(0); setSubject(''); setText(''); setPhotos([]) }, 200) }
  const pay = async () => {
    setPaying(true)
    const t = await M.startConsult({ providerId: pid, subject, text, attachments: photos, method })
    setPaying(false)
    setStep(3)
    onCreated(t)
    toast.success('Consultation started · Rs. 600 paid')
  }
  const p = prov(pid)
  return (
    <Modal open={open} onClose={close} size="lg" title={step === 3 ? 'You’re all set' : 'Start a new text consultation'} subtitle={step < 3 ? `Step ${step + 1} of 3 · ${['Choose a doctor', 'Describe your concern', 'Payment'][step]}` : undefined}
      footer={step === 3 ? <Button onClick={close}>Open conversation</Button> : <>
        <Button variant="ghost" onClick={() => step === 0 ? close() : setStep(step - 1)}>{step === 0 ? 'Cancel' : 'Back'}</Button>
        {step < 2 ? <Button disabled={step === 1 && (!subject.trim() || text.trim().length < 10)} onClick={() => setStep(step + 1)}>Continue</Button>
          : <Button loading={paying} icon={<ShieldCheck className="size-4" />} onClick={pay}>Pay {money(method === 'Membership credit' ? 0 : 600)} & send</Button>}
      </>}>
      <div className="flex gap-1.5 mb-5">{[0, 1, 2].map((s) => <span key={s} className={cn('h-1 flex-1 rounded-full transition-colors', step >= s ? 'bg-brand' : 'bg-stone-200')} />)}</div>
      {step === 0 && (
        <div className="grid sm:grid-cols-2 gap-2.5">
          {textProviders.map((d) => (
            <button key={d.id} onClick={() => setPid(d.id)} className={cn('flex items-center gap-3 rounded-2xl border p-3.5 text-left transition cursor-pointer', pid === d.id ? 'border-brand bg-brand-50 ring-4 ring-brand/10' : 'border-line hover:border-stone-300')}>
              <Avatar name={d.name} size={42} online={d.online} />
              <div className="flex-1 min-w-0"><div className="font-semibold text-[14px] truncate">{d.name}</div><div className="text-[12px] text-muted truncate">{d.specialty}</div><div className="text-[11.5px] text-muted mt-0.5">{d.online ? 'Replies in ~2 h' : 'Replies in ~6 h'}</div></div>
              {pid === d.id && <Check className="size-5 text-brand" />}
            </button>
          ))}
        </div>
      )}
      {step === 1 && (
        <div className="space-y-4">
          <Field label="What’s it about?"><Input autoFocus placeholder="e.g. Swelling in ankles since yesterday" value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
          <Field label="Describe your concern" hint="Include when it started, how it’s changing, and any readings. Minimum 10 characters."><Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Tell your doctor what’s happening…" /></Field>
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-2">Photos (optional)</div>
            <div className="flex flex-wrap gap-2">
              {photos.map((ph) => <div key={ph} className="relative size-20 rounded-xl bg-gradient-to-br from-stone-200 to-stone-100 grid place-items-center text-[11px] text-muted"><ImageIcon className="size-5" /><button onClick={() => setPhotos((x) => x.filter((y) => y !== ph))} className="absolute -top-1.5 -right-1.5 size-5 rounded-full bg-panel text-white grid place-items-center cursor-pointer"><X className="size-3" /></button></div>)}
              <button onClick={() => setPhotos((x) => [...x, `photo-${x.length + 1}.jpg`])} className="size-20 rounded-xl border-2 border-dashed border-stone-300 grid place-items-center text-muted hover:border-brand hover:text-brand transition cursor-pointer"><Camera className="size-5" /></button>
            </div>
          </div>
        </div>
      )}
      {step === 2 && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-line p-4 flex items-center gap-3">
            <Avatar name={p.name} size={40} />
            <div className="flex-1 min-w-0"><div className="font-semibold text-[14px]">{subject}</div><div className="text-[12.5px] text-muted">{p.name} · text consultation{photos.length ? ` · ${photos.length} photo${photos.length > 1 ? 's' : ''}` : ''}</div></div>
          </div>
          <div className="rounded-2xl bg-stone-50 border border-line p-4 space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted">Text consultation fee</span><span className="tabular-nums">{money(600)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Includes</span><span>Replies for 7 days</span></div>
            <div className="h-px bg-line" />
            <div className="flex justify-between font-semibold"><span>Total</span><span className="tabular-nums">{money(method === 'Membership credit' ? 0 : 600)}</span></div>
          </div>
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-2">Pay with</div>
            <div className="grid grid-cols-2 gap-2">
              {METHODS.map((m) => (
                <button key={m.id} onClick={() => setMethod(m.id)} className={cn('flex items-center gap-2.5 rounded-xl border px-3 h-12 text-sm font-medium transition cursor-pointer', method === m.id ? 'border-brand bg-brand-50' : 'border-line hover:border-stone-300')}>
                  <span className="size-7 rounded-lg grid place-items-center text-[10px] font-bold" style={onTone(m.c)}>{m.id === 'Card •• 4242' ? <CreditCard className="size-4" /> : m.id[0]}</span>{m.id}
                </button>
              ))}
            </div>
          </div>
          {paying && <div className="flex items-center gap-2 text-[13px] text-muted animate-fade-up"><span className="size-4 rounded-full border-2 border-brand border-t-transparent animate-spin" /> Processing payment securely via {method}…</div>}
        </div>
      )}
      {step === 3 && (
        <div className="text-center py-4">
          <div className="mx-auto size-16 rounded-full bg-emerald-50 text-emerald-600 grid place-items-center animate-fade-up"><Check className="size-8" /></div>
          <h3 className="mt-4 font-display text-2xl">Sent to {p.name}</h3>
          <p className="text-sm text-muted mt-1 max-w-sm mx-auto">You’ll get an SMS and app notification when your doctor replies — usually within 4 hours.</p>
        </div>
      )}
    </Modal>
  )
}

// ------------------------------------------------------------------ Notifications
const N_ICON: Record<string, React.ReactNode> = {
  message: <MessageCircle className="size-4" />, lab: <FlaskConical className="size-4" />, order: <Package className="size-4" />, appointment: <CalendarDays className="size-4" />,
  billing: <Receipt className="size-4" />, referral: <Stethoscope className="size-4" />, rpm: <Activity className="size-4" />,
}
const N_TO: Record<string, string> = { message: '/portal/messages', lab: '/portal/orders', order: '/portal/orders', appointment: '/portal/appointments', billing: '/portal/billing', referral: '/portal/support', rpm: '/portal/health' }
function Notifications({ list, setList }: { list: typeof M.PATIENT_NOTIFICATIONS; setList: (f: (l: typeof M.PATIENT_NOTIFICATIONS) => typeof M.PATIENT_NOTIFICATIONS) => void }) {
  const nav = useNavigate()
  const toast = useToast()
  return (
    <Card className="animate-fade-up">
      <div className="flex items-center justify-between px-5 pt-5 pb-3">
        <div className="flex items-center gap-2 font-semibold"><Bell className="size-4 text-brand" /> In-app notifications</div>
        <Button size="sm" variant="ghost" icon={<CheckCheck className="size-4" />} onClick={() => { setList((l) => l.map((n) => ({ ...n, unread: false }))); toast.success('All notifications marked as read') }}>Mark all read</Button>
      </div>
      <div className="divide-y divide-line">
        {list.map((n) => (
          <button key={n.id} onClick={() => { setList((l) => l.map((x) => x.id === n.id ? { ...x, unread: false } : x)); if (N_TO[n.kind] !== '/portal/messages') nav(N_TO[n.kind]) }} className={cn('w-full text-left px-5 py-4 flex gap-3.5 transition cursor-pointer hover:bg-stone-50', n.unread && 'bg-brand-50/40')}>
            <span className={cn('size-9 rounded-xl grid place-items-center shrink-0', n.unread ? 'bg-brand text-white' : 'bg-stone-100 text-ink/70')}>{N_ICON[n.kind]}</span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-3"><span className={cn('text-[14px] truncate', n.unread ? 'font-semibold' : 'font-medium')}>{n.title}</span><span className="text-[11.5px] text-muted shrink-0">{ago(n.at)}</span></div>
              <div className="text-[13px] text-muted mt-0.5">{n.body}</div>
            </div>
            {n.unread && <span className="size-2.5 rounded-full bg-brand mt-1.5 shrink-0" />}
          </button>
        ))}
      </div>
    </Card>
  )
}
