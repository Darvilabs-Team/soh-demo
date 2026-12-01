import { useRef, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle, ArrowRight, BadgeCheck, CalendarClock, Check, CheckCircle2, ClipboardList, Download, FileHeart, FileText, FileUp,
  HeartPulse, Languages, Pill, Plus, QrCode, ScanLine, Share2, ShieldCheck, Sparkles, Stethoscope, Trash2, UploadCloud, X,
} from '../../components/icons'
import {
  AIBadge, Avatar, Badge, Button, Card, CardHeader, Checkbox, Confidence, EmptyState, Field, Input, Modal, PageHeader, Progress,
  Segmented, Select, Skeleton, Tabs,
} from '../../components/ui'
import { PortalHero, usePortalMember } from '../../components/PatientShell'
import { api } from '../../lib/api'
import { PROVIDERS } from '../../lib/data'
import { fromAiLang, toAiLang, useAction, useAsync, useLang, useToast } from '../../lib/hooks'
import { cn, fmtDate, fmtTime } from '../../lib/utils'
import * as M from '../../lib/mock/portal2'
import { ListenButton } from '../../lib/mock/portal3'
import { Mounted } from '../../components/motion'
import { useClinicalLists } from '../../lib/mock/clinicalLists'

type Tab = 'notes' | 'rx' | 'labs' | 'docs' | 'profile' | 'forms'
const prov = (id: string) => PROVIDERS.find((p) => p.id === id)!

export default function PRecords() {
  const { member, isFamilyManager } = usePortalMember()
  const { data, loading } = useAsync(() => api.patientRecords('u1'), [])
  const [tab, setTab] = useState<Tab>('notes')
  const [share, setShare] = useState(false)
  const first = member.name.split(' ')[0]
  const pending = M.QUESTIONNAIRES.filter((q) => q.status === 'pending').length

  return (
    <div>
      <PageHeader
        eyebrow="Health records"
        title={member.relation === 'Self' ? 'Your health, in one place' : `${first}'s health records`}
        subtitle="Visit notes approved by your doctors, prescriptions, lab results and documents — securely linked to your National Health ID."
        actions={<>
          <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => setTab('docs')}>Upload report</Button>
          <Button icon={<Share2 className="size-4" />} onClick={() => setShare(true)}>Share records</Button>
        </>}
      />

      <HealthIdCard name={member.name} onShare={() => setShare(true)} family={isFamilyManager} />

      <div className="mt-6 animate-fade-up">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'notes', label: 'Visit notes', count: data?.notes.filter((n) => n.signed).length },
            { id: 'rx', label: 'Prescriptions' },
            { id: 'labs', label: 'Lab results', count: data?.labs.length },
            { id: 'docs', label: 'Documents' },
            { id: 'profile', label: 'Health profile' },
            { id: 'forms', label: 'Questionnaires', count: pending || undefined },
          ]}
        />
        <div className="mt-5">
          {loading || !data ? (
            <div className="grid md:grid-cols-2 gap-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}</div>
          ) : (
            <>
              {tab === 'notes' && <NotesTab notes={data.notes} />}
              {tab === 'rx' && <RxTab rx={data.prescriptions} />}
              {tab === 'labs' && <LabsTab labs={data.labs} />}
              {tab === 'docs' && <DocsTab docs={data.documents} />}
              {tab === 'profile' && <ProfileTab />}
              {tab === 'forms' && <FormsTab />}
            </>
          )}
        </div>
      </div>
      <ShareModal open={share} onClose={() => setShare(false)} />
    </div>
  )
}

// ------------------------------------------------------------------ Health ID
function HealthIdCard({ name, onShare, family }: { name: string; onShare: () => void; family: boolean }) {
  const toast = useToast()
  return (
    <PortalHero className="p-6 md:p-7 animate-fade-up">
      <div className="relative flex flex-col md:flex-row md:items-center gap-6">
        <div className="flex items-center gap-4 flex-1 min-w-0">
          <div className="size-14 rounded-2xl bg-white/10 ring-1 ring-white/15 grid place-items-center shrink-0"><ShieldCheck className="size-7 text-brand-200" /></div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.14em] text-white/60 font-semibold">National Health ID <BadgeCheck className="size-4 text-emerald-300" /></div>
            <div className="font-display text-[26px] md:text-[30px] tabular-nums tracking-wide mt-0.5">91-4421-7782-0193</div>
            <div className="text-[13px] text-white/65 mt-0.5 truncate">{name} · Linked {fmtDate(new Date(Date.now() - 212 * 864e5).toISOString())} · 3 facilities · 11 records synced</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden sm:flex items-center gap-3 rounded-2xl bg-white/8 ring-1 ring-white/10 px-4 py-2.5 mr-2">
            <div className="text-right"><div className="text-[11px] text-white/55">Active shares</div><div className="font-semibold tabular-nums">2 facilities</div></div>
            <div className="h-8 w-px bg-white/15" />
            <div className="text-right"><div className="text-[11px] text-white/55">Last sync</div><div className="font-semibold">12 min ago</div></div>
          </div>
          <Button variant="secondary" icon={<QrCode className="size-4" />} onClick={() => toast.info('Health ID QR shown — valid for 10 minutes at reception kiosks')}>Show QR</Button>
          <Button variant="secondary" className="border-transparent" icon={<Share2 className="size-4" />} onClick={onShare}>Share records</Button>
        </div>
      </div>
      {family && <p className="relative mt-4 text-[12.5px] text-white/60">You are acting with delegated consent. Every share is logged and visible to the account holder.</p>}
    </PortalHero>
  )
}

const FACILITIES = ['Grande International Hospital', 'Norvic International Hospital', 'Meridian Heart Institute (internal)', 'Apex Neuro Rehab', 'B&B Hospital, Lalitpur']
const SHARE_ITEMS = ['Visit notes (last 12 months)', 'Active prescriptions', 'Lab results', 'Echocardiogram report', 'Allergies & conditions', 'RPM readings (30 days)']
function ShareModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [facility, setFacility] = useState(FACILITIES[0])
  const [items, setItems] = useState<string[]>(SHARE_ITEMS.slice(0, 4))
  const [duration, setDuration] = useState<'24h' | '7d' | '30d' | 'visit'>('7d')
  const [agree, setAgree] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [run, pending] = useAction((f: string, it: string[]) => api.nhidShare('u1', it, f), { success: 'Records shared securely via National Health ID' })
  const close = () => { onClose(); setTimeout(() => { setDone(null); setAgree(false) }, 200) }
  return (
    <Modal open={open} onClose={close} title={done ? 'Records shared' : 'Share records with consent'} subtitle={done ? undefined : 'Uses your National Health ID. You can revoke access any time.'}
      footer={done ? <Button onClick={close}>Done</Button> : <>
        <Button variant="ghost" onClick={close}>Cancel</Button>
        <Button loading={pending} disabled={!agree || items.length === 0} icon={<ShieldCheck className="size-4" />} onClick={async () => { const r = await run(facility, items); setDone(r.consentId) }}>Give consent & share</Button>
      </>}>
      {done ? (
        <div className="text-center py-4">
          <div className="mx-auto size-16 rounded-full bg-emerald-50 text-emerald-600 grid place-items-center animate-fade-up"><CheckCircle2 className="size-8" /></div>
          <h3 className="mt-4 font-display text-2xl">Shared with {facility}</h3>
          <p className="text-sm text-muted mt-1">{items.length} items · access expires {duration === 'visit' ? 'after the visit' : `in ${duration.replace('h', ' hours').replace('d', ' days')}`}</p>
          <div className="mt-5 inline-flex items-center gap-2 rounded-xl bg-stone-50 border border-line px-4 py-2 text-sm"><span className="text-muted">Consent ID</span><b className="tabular-nums">{done}</b></div>
        </div>
      ) : (
        <div className="space-y-5">
          <Field label="Facility"><Select value={facility} onChange={(e) => setFacility(e.target.value)}>{FACILITIES.map((f) => <option key={f}>{f}</option>)}</Select></Field>
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-2">What to share</div>
            <div className="grid sm:grid-cols-2 gap-2">
              {SHARE_ITEMS.map((it) => {
                const on = items.includes(it)
                return (
                  <button key={it} onClick={() => setItems((x) => on ? x.filter((y) => y !== it) : [...x, it])} className={cn('flex items-center gap-2.5 text-left rounded-xl border px-3 py-2.5 text-[13.5px] transition cursor-pointer', on ? 'border-brand bg-brand-50 text-ink' : 'border-line hover:border-stone-300')}>
                    <span className={cn('size-5 rounded-md grid place-items-center shrink-0', on ? 'bg-brand text-white' : 'border border-stone-300')}>{on && <Check className="size-3.5" />}</span>{it}
                  </button>
                )
              })}
            </div>
          </div>
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-2">Access duration</div>
            <Segmented value={duration} onChange={setDuration} options={[{ id: '24h', label: '24 hours' }, { id: '7d', label: '7 days' }, { id: '30d', label: '30 days' }, { id: 'visit', label: 'One visit' }]} />
          </div>
          <div className="rounded-xl bg-brand-50/70 border border-brand-100 p-3.5"><Checkbox checked={agree} onChange={setAgree} label={<span className="text-[13px]">I consent to share the selected records with <b>{facility}</b> for the chosen period. I understand I can revoke this at any time.</span>} /></div>
        </div>
      )}
    </Modal>
  )
}

// ------------------------------------------------------------------ Notes
type Note = { id: string; date: string; provider: string; type: string; title: string; ai: boolean; signed: boolean }
function NotesTab({ notes }: { notes: Note[] }) {
  const [open, setOpen] = useState<Note | null>(null)
  const signed = notes.filter((n) => n.signed)
  if (!signed.length) return <Card><EmptyState icon={<FileText />} title="No visit notes yet" body="Notes appear here once your doctor has reviewed and approved them." /></Card>
  return (
    <>
      <p className="text-[13px] text-muted mb-4 flex items-center gap-1.5"><ShieldCheck className="size-4 text-brand" /> Only notes reviewed and approved by your doctor are shown here.</p>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {signed.map((n, i) => {
          const p = prov(n.provider)
          return (
            <button key={n.id} onClick={() => setOpen(n)} className="text-left animate-fade-up cursor-pointer group" style={{ animationDelay: `${i * 60}ms` }}>
              <Card className="p-5 h-full transition group-hover:shadow-pop group-hover:-translate-y-0.5">
                <div className="flex items-center justify-between">
                  <Badge tone="brand">{n.type}</Badge>
                  <span className="text-[12px] text-muted">{fmtDate(n.date)}</span>
                </div>
                <h3 className="mt-3 font-semibold text-[16px]">{n.title}</h3>
                <p className="text-[13px] text-muted mt-1 line-clamp-2">{M.NOTE_DETAILS[n.id]?.summary}</p>
                <div className="mt-4 flex items-center gap-2.5">
                  <Avatar name={p.name} size={30} />
                  <div className="min-w-0 flex-1"><div className="text-[13px] font-medium truncate">{p.name}</div><div className="text-[12px] text-muted truncate">{p.department}</div></div>
                  <span className="text-[12px] text-emerald-700 inline-flex items-center gap-1"><BadgeCheck className="size-4" /> Approved</span>
                </div>
              </Card>
            </button>
          )
        })}
      </div>
      <Modal open={!!open} onClose={() => setOpen(null)} size="lg" title={open?.title} subtitle={open ? `${prov(open.provider).name} · ${fmtDate(open.date)} at ${fmtTime(open.date)}` : ''}
        footer={<><Button variant="secondary" icon={<Download className="size-4" />} onClick={() => setOpen(null)}>Download PDF</Button><Button onClick={() => setOpen(null)}>Close</Button></>}>
        {open && <NoteBody note={open} />}
      </Modal>
    </>
  )
}
function NoteBody({ note }: { note: Note }) {
  const d = M.NOTE_DETAILS[note.id]
  const nav = useNavigate()
  if (!d) return null
  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-brand-50 border border-brand-100 p-5">
        <div className="text-[12px] uppercase tracking-wider font-semibold text-brand-700 mb-1.5">In short</div>
        <p className="text-[15.5px] leading-relaxed text-ink">{d.summary}</p>
      </div>
      {d.vitals && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {d.vitals.map((v) => <div key={v.label} className="rounded-xl border border-line p-3"><div className="text-[12px] text-muted">{v.label}</div><div className="font-semibold tabular-nums mt-0.5">{v.value}</div></div>)}
        </div>
      )}
      <NoteSection icon={<Stethoscope className="size-4" />} title="What we talked about" items={d.discussed} />
      <NoteSection icon={<Pill className="size-4" />} title="Your treatment plan" items={d.plan} />
      <NoteSection icon={<CheckCircle2 className="size-4" />} title="What to do next" items={d.nextSteps} check />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4">
        <p className="text-[13px] text-muted">Questions about this note? Message your doctor securely.</p>
        <Button size="sm" variant="outline" icon={<ArrowRight className="size-4" />} onClick={() => nav('/portal/messages')}>Ask a question</Button>
      </div>
      {note.ai && <p className="text-[12px] text-muted flex items-center gap-1.5"><Sparkles className="size-3.5 text-ai" /> Drafted with AI Scribe and reviewed, edited and signed by your doctor.</p>}
    </div>
  )
}
function NoteSection({ icon, title, items, check }: { icon: React.ReactNode; title: string; items: string[]; check?: boolean }) {
  return (
    <div>
      <h4 className="flex items-center gap-2 font-semibold text-[15px] mb-2"><span className="size-7 rounded-lg bg-stone-100 grid place-items-center text-ink/70">{icon}</span>{title}</h4>
      <ul className="space-y-1.5 pl-9">
        {items.map((t) => <li key={t} className="text-[14.5px] leading-relaxed text-ink/85 flex gap-2">{check ? <Check className="size-4 text-brand mt-1 shrink-0" /> : <span className="size-1.5 rounded-full bg-brand mt-2.5 shrink-0" />}{t}</li>)}
      </ul>
    </div>
  )
}

// ------------------------------------------------------------------ Prescriptions
type Rx = { id: string; date: string; provider: string; status: string; items: { drug: string; strength: string; dose: string; freq: string; duration: string }[] }
const slotsFor = (freq: string) => {
  const f = freq.toLowerCase()
  if (f.includes('twice')) return [true, false, true, false]
  if (f.includes('bedtime')) return [false, false, false, true]
  if (f.includes('dinner')) return [false, false, true, false]
  return [true, false, false, false]
}
function RxTab({ rx }: { rx: Rx[] }) {
  const nav = useNavigate()
  const toast = useToast()
  const active = rx.filter((r) => r.status === 'active')
  const past = rx.filter((r) => r.status !== 'active')
  return (
    <div className="space-y-6">
      {active.map((r) => {
        const p = prov(r.provider)
        return (
          <Card key={r.id} className="animate-fade-up overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 pt-5 pb-4">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-brand-50 text-brand grid place-items-center"><Pill className="size-5" /></div>
                <div><div className="font-semibold">Active e-prescription <span className="text-muted font-normal">· {r.id.toUpperCase()}</span></div><div className="text-[13px] text-muted">{p.name} · {fmtDate(r.date)} · valid 90 days</div></div>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" icon={<Download className="size-4" />} onClick={() => toast.success('Prescription PDF downloaded (digitally signed)')}>Download</Button>
                <Button size="sm" icon={<ArrowRight className="size-4" />} onClick={() => nav('/portal/orders')}>Order refill</Button>
              </div>
            </div>
            <div className="hidden md:grid grid-cols-[1.6fr_1fr_1.3fr_auto] gap-4 px-5 py-2 text-[12px] uppercase tracking-wide text-muted border-y border-line bg-stone-50/60">
              <span>Medicine</span><span>Dose</span><span>When to take</span><span className="w-40 text-center">Morning · Noon · Eve · Night</span>
            </div>
            <div className="divide-y divide-line">
              {r.items.map((it) => (
                <div key={it.drug} className="grid md:grid-cols-[1.6fr_1fr_1.3fr_auto] gap-2 md:gap-4 px-5 py-3.5 items-center">
                  <div><div className="font-medium">{it.drug} <span className="text-muted font-normal">{it.strength}</span></div><div className="text-[12px] text-muted md:hidden">{it.dose} · {it.freq}</div></div>
                  <div className="hidden md:block text-sm">{it.dose}</div>
                  <div className="hidden md:block text-sm">{it.freq}</div>
                  <div className="flex md:w-40 md:justify-center gap-2">
                    {slotsFor(it.freq).map((on, i) => <span key={i} className={cn('size-7 rounded-lg grid place-items-center text-[11px] font-semibold', on ? 'bg-brand text-white' : 'bg-stone-100 text-stone-400')}>{['M', 'N', 'E', 'B'][i]}</span>)}
                  </div>
                </div>
              ))}
            </div>
            <div className="px-5 py-3.5 bg-amber-50/60 border-t border-amber-100 text-[13px] text-amber-900 flex items-center gap-2"><CalendarClock className="size-4" /> Refill due in 12 days · your Heart Care Plus membership saves 10% on pharmacy orders.</div>
          </Card>
        )
      })}
      {past.length > 0 && (
        <Card>
          <CardHeader title="Past prescriptions" subtitle="Completed or replaced" />
          <div className="divide-y divide-line">
            {past.map((r) => (
              <div key={r.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0"><div className="text-sm font-medium truncate">{r.items.map((i) => `${i.drug} ${i.strength}`).join(', ')}</div><div className="text-[12px] text-muted">{prov(r.provider).name} · {fmtDate(r.date)}</div></div>
                <Badge>Completed</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ Labs
type Lab = { id: string; date: string; name: string; value: string; unit: string; ref: string; flag: string }
type Lang = 'en' | 'ne' | 'hi'
function LabsTab({ labs }: { labs: Lab[] }) {
  const [open, setOpen] = useState(false)
  const langCtx = useLang()
  const lang: Lang = toAiLang(langCtx.ai)
  const setLang = (l: Lang) => langCtx.setAi(fromAiLang(l))
  const [res, setRes] = useState<Awaited<ReturnType<typeof api.explainReport>> | null>(null)
  const [loading, setLoading] = useState(false)
  const explain = async () => {
    setOpen(true)
    if (res) return
    setLoading(true)
    setRes(await api.explainReport('l-panel'))
    setLoading(false)
  }
  const tr = lang === 'en' ? null : M.EXPLAIN_TRANSLATIONS[lang]
  const flagged = labs.filter((l) => l.flag !== 'normal').length
  return (
    <>
      <Card className="ai-border p-5 mb-5 flex flex-col md:flex-row md:items-center gap-4 animate-fade-up">
        <div className="size-11 rounded-2xl ai-gradient text-white grid place-items-center shrink-0"><Sparkles className="size-5" /></div>
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap"><h3 className="font-semibold">Cardiac & metabolic panel · {fmtDate(labs[0].date)}</h3><AIBadge>Smart Report</AIBadge></div>
          <p className="text-[13.5px] text-muted mt-0.5">{labs.length} results · {flagged} outside the reference range. Get a plain-language explanation in English, नेपाली or हिन्दी.</p>
        </div>
        <Button variant="ai" icon={<Sparkles className="size-4" />} onClick={explain}>Explain my report</Button>
      </Card>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {labs.map((l, i) => (
          <Card key={l.id} className={cn('p-4 animate-fade-up', l.flag !== 'normal' && 'ring-1 ring-amber-200')} style={{ animationDelay: `${i * 40}ms` }}>
            <div className="flex items-center justify-between"><span className="text-[13px] font-medium text-muted">{l.name}</span>{l.flag === 'normal' ? <Badge tone="success">Normal</Badge> : <Badge tone="warning" dot>High</Badge>}</div>
            <div className="mt-2 flex items-baseline gap-1"><span className="text-[26px] font-semibold tabular-nums">{l.value}</span><span className="text-[13px] text-muted">{l.unit}</span></div>
            <div className="text-[12px] text-muted mt-1">Reference {l.ref}</div>
          </Card>
        ))}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} size="lg" title={<span className="inline-flex items-center gap-2">Your report, explained <AIBadge>Smart Report</AIBadge></span>} subtitle="Plain-language summary of your latest lab results">
        {loading || !res ? (
          <div className="py-10 text-center">
            <div className="mx-auto size-14 rounded-2xl ai-gradient text-white grid place-items-center animate-pulse"><Sparkles className="size-6" /></div>
            <p className="mt-4 font-medium">Reading your report…</p>
            <p className="text-sm text-muted">Comparing values to your personal targets</p>
            <div className="max-w-xs mx-auto mt-5 space-y-2"><Skeleton className="h-3" /><Skeleton className="h-3 w-4/5 mx-auto" /><Skeleton className="h-3 w-3/5 mx-auto" /></div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <span className="inline-flex items-center gap-1.5 text-[13px] text-muted"><Languages className="size-4" /> Language</span>
              <div className="flex items-center gap-2 flex-wrap">
                <ListenButton lang={lang} text={[tr?.summary ?? res.summary, ...res.items.map((it, i) => `${tr?.items[i]?.name ?? it.name}. ${tr?.items[i]?.plain ?? it.plain}`)].join(' ')} />
                <Segmented value={lang} onChange={setLang} options={[{ id: 'en', label: 'English' }, { id: 'ne', label: 'नेपाली' }, { id: 'hi', label: 'हिन्दी' }]} />
              </div>
            </div>
            <div key={lang} className="rounded-2xl bg-ai-50/70 border border-ai-100 p-5 animate-fade-up">
              <p className="text-[15.5px] leading-relaxed">{tr?.summary ?? res.summary}</p>
            </div>
            <div className="space-y-3">
              {res.items.map((it, i) => (
                <div key={it.name + lang} className="flex gap-3 rounded-xl border border-line p-4 animate-fade-up" style={{ animationDelay: `${i * 70}ms` }}>
                  <span className={cn('size-8 rounded-lg grid place-items-center shrink-0', it.flag === 'normal' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600')}>{it.flag === 'normal' ? <CheckCircle2 className="size-4" /> : <AlertCircle className="size-4" />}</span>
                  <div><div className="font-semibold text-[14.5px]">{tr?.items[i]?.name ?? it.name}</div><p className="text-[14px] text-ink/80 leading-relaxed mt-0.5">{tr?.items[i]?.plain ?? it.plain}</p></div>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between gap-3 flex-wrap"><span className="text-[12px] text-muted">Model confidence</span><Confidence value={0.92} /></div>
            <Disclaimer />
          </div>
        )}
      </Modal>
    </>
  )
}
function Disclaimer() {
  return (
    <div className="rounded-xl bg-stone-50 border border-line p-3.5 text-[12.5px] text-muted leading-relaxed flex gap-2">
      <AlertCircle className="size-4 shrink-0 mt-0.5" />
      This explanation is generated by AI to help you understand your results. It is not a diagnosis or medical advice. Your doctor has the full picture — please discuss any questions or changes with them.
    </div>
  )
}

// ------------------------------------------------------------------ Documents
type Doc = { id: string; name: string; date: string; size: string; source: string; extracted: boolean }
type Upload = { id: string; name: string; size: string; progress: number; stage: 'uploading' | 'extracting' | 'done'; result?: Awaited<ReturnType<typeof M.extractDocument>> }
function DocsTab({ docs }: { docs: Doc[] }) {
  const [drag, setDrag] = useState(false)
  const [uploads, setUploads] = useState<Upload[]>([])
  const [list, setList] = useState(docs)
  const input = useRef<HTMLInputElement>(null)
  const toast = useToast()

  const start = (files: { name: string; size: number }[]) => {
    files.forEach((f) => {
      const id = Math.random().toString(36).slice(2)
      const size = f.size > 1e6 ? `${(f.size / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(f.size / 1e3))} KB`
      setUploads((u) => [{ id, name: f.name, size, progress: 0, stage: 'uploading' }, ...u])
      let p = 0
      const t = setInterval(async () => {
        p = Math.min(100, p + 8 + Math.random() * 18)
        setUploads((u) => u.map((x) => x.id === id ? { ...x, progress: p } : x))
        if (p >= 100) {
          clearInterval(t)
          setUploads((u) => u.map((x) => x.id === id ? { ...x, stage: 'extracting' } : x))
          const result = await M.extractDocument(f.name)
          setUploads((u) => u.map((x) => x.id === id ? { ...x, stage: 'done', result } : x))
          toast.ai(`Extracted ${result.values.length} values from ${f.name}`)
        }
      }, 220)
    })
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault(); setDrag(false)
    const files = Array.from(e.dataTransfer.files)
    start(files.length ? files : [{ name: 'Blood test report.pdf', size: 820000 }])
  }
  const save = (u: Upload) => {
    setList((l) => [{ id: u.id, name: u.name, date: new Date().toISOString(), size: u.size, source: 'Uploaded by you', extracted: true }, ...l])
    setUploads((x) => x.filter((y) => y.id !== u.id))
    toast.success('Values added to your health record')
  }

  return (
    <div className="grid lg:grid-cols-[1.1fr_1fr] gap-6">
      <div className="space-y-4">
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
          onClick={() => input.current?.click()}
          className={cn('rounded-3xl border-2 border-dashed p-8 md:p-10 text-center cursor-pointer transition-all animate-fade-up', drag ? 'border-brand bg-brand-50 scale-[1.01]' : 'border-stone-300 bg-surface hover:border-brand-200 hover:bg-brand-50/40')}>
          <div className={cn('mx-auto size-14 rounded-2xl grid place-items-center transition', drag ? 'bg-brand text-white' : 'bg-brand-50 text-brand')}><UploadCloud className="size-7" /></div>
          <h3 className="mt-4 font-semibold text-[16px]">Drop a medical report here</h3>
          <p className="text-sm text-muted mt-1">PDF, JPG or PNG up to 25 MB · AI reads the values for you</p>
          <Button className="mt-5" variant="secondary" icon={<FileUp className="size-4" />} onClick={(e) => { e.stopPropagation(); input.current?.click() }}>Choose file</Button>
          <input ref={input} type="file" className="hidden" multiple accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => { const f = Array.from(e.target.files ?? []); if (f.length) start(f); e.target.value = '' }} />
          <div className="mt-4 text-[12px] text-muted">or try a sample: <button className="text-brand font-medium hover:underline cursor-pointer" onClick={(e) => { e.stopPropagation(); start([{ name: 'Lipid profile — Nov.pdf', size: 1240000 }]) }}>Lipid profile</button> · <button className="text-brand font-medium hover:underline cursor-pointer" onClick={(e) => { e.stopPropagation(); start([{ name: 'Blood test — Norvic.jpg', size: 2100000 }]) }}>Blood test</button></div>
        </div>
        {uploads.map((u) => (
          <Card key={u.id} className={cn('p-4 animate-fade-up', u.stage === 'extracting' && 'ai-border')}>
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-xl bg-stone-100 grid place-items-center"><FileText className="size-5 text-ink/70" /></div>
              <div className="flex-1 min-w-0"><div className="font-medium text-sm truncate">{u.name}</div><div className="text-[12px] text-muted">{u.size}</div></div>
              {u.stage === 'done' ? <Badge tone="success">Ready</Badge> : u.stage === 'extracting' ? <AIBadge>Extracting</AIBadge> : <span className="text-[12px] tabular-nums text-muted">{Math.round(u.progress)}%</span>}
            </div>
            {u.stage === 'uploading' && <Progress value={u.progress} className="mt-3 h-1.5" />}
            {u.stage === 'extracting' && (
              <div className="mt-3 flex items-center gap-2 text-[13px] text-ai"><ScanLine className="size-4 animate-pulse" /> AI is extracting values…<div className="flex-1"><Progress value={70} tone="ai" className="h-1.5" /></div></div>
            )}
            {u.stage === 'done' && u.result && (
              <div className="mt-3">
                <div className="flex items-center justify-between text-[12.5px] mb-2"><span className="text-muted">Detected: <b className="text-ink">{u.result.type}</b></span><Confidence value={u.result.confidence} /></div>
                <div className="rounded-xl border border-line divide-y divide-line">
                  {u.result.values.map((v) => (
                    <div key={v.name} className="flex items-center justify-between px-3 py-2 text-sm">
                      <span>{v.name}</span>
                      <span className="flex items-center gap-2"><b className="tabular-nums">{v.value}</b><span className="text-muted text-[12px]">{v.unit}</span>{v.flag !== 'normal' && <span className="size-2 rounded-full bg-amber-500" />}</span>
                    </div>
                  ))}
                </div>
                <p className="text-[12px] text-muted mt-2">Please check the values match your report before saving. Your doctor will see them marked "patient uploaded".</p>
                <div className="flex justify-end gap-2 mt-3">
                  <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setUploads((x) => x.filter((y) => y.id !== u.id))}>Discard</Button>
                  <Button size="sm" icon={<Check className="size-4" />} onClick={() => save(u)}>Save to record</Button>
                </div>
              </div>
            )}
          </Card>
        ))}
      </div>
      <Card className="animate-fade-up">
        <CardHeader title="My documents" subtitle={`${list.length} files · encrypted at rest`} icon={<FileHeart />} />
        <div className="divide-y divide-line">
          {list.map((d) => (
            <div key={d.id} className="px-5 py-3.5 flex items-center gap-3">
              <div className="size-9 rounded-lg bg-brand-50 text-brand grid place-items-center text-[10px] font-bold uppercase">{d.name.split('.').pop()}</div>
              <div className="flex-1 min-w-0"><div className="text-sm font-medium truncate">{d.name}</div><div className="text-[12px] text-muted">{fmtDate(d.date)} · {d.size} · {d.source}</div></div>
              {d.extracted && <Badge tone="ai" className="hidden sm:inline-flex">Values read</Badge>}
              <button className="p-2 rounded-lg hover:bg-ink/5 text-ink/70 cursor-pointer" aria-label="Download" onClick={() => toast.success(`Downloading ${d.name}`)}><Download className="size-4" /></button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

// ------------------------------------------------------------------ Health profile
/** The structured lists your clinicians keep (SRS 3.23), read-only for the patient. */
function CareTeamLists() {
  const l = useClinicalLists('u1')
  const nav = useNavigate()
  const cols: { title: string; icon: React.ReactNode; rows: { main: string; sub: string; warn?: boolean }[] }[] = [
    { title: 'Conditions', icon: <Stethoscope />, rows: l.problems.filter((x) => x.status !== 'resolved').map((x) => ({ main: x.name, sub: `Since ${fmtDate(x.onset, { month: 'short', year: 'numeric' })}` })) },
    { title: 'Medicines', icon: <Pill />, rows: l.meds.filter((m) => m.status === 'active').map((m) => ({ main: m.drug, sub: `${m.dose} · ${m.freq}` })) },
    { title: 'Allergies', icon: <AlertCircle />, rows: l.allergies.length ? l.allergies.map((a) => ({ main: a.allergen, sub: a.reaction, warn: a.severity === 'severe' })) : [{ main: 'No known allergies', sub: 'Confirmed by your care team' }] },
    { title: 'Vaccines', icon: <ShieldCheck />, rows: l.immunizations.map((i) => ({ main: i.vaccine, sub: i.nextDue && new Date(i.nextDue).getTime() < Date.now() ? 'Booster due now' : fmtDate(i.date, { month: 'short', year: 'numeric' }), warn: !!i.nextDue && new Date(i.nextDue).getTime() < Date.now() })) },
  ]
  return (
    <Card className="mb-4 animate-fade-up">
      <CardHeader title="Kept by your care team" subtitle={l.reconciledAt ? `Medicines last checked with you ${fmtDate(l.reconciledAt, { day: 'numeric', month: 'short' })}` : 'Updated whenever your doctor changes something'} icon={<BadgeCheck />}
        action={<Button size="sm" variant="ghost" onClick={() => nav('/portal/messages')}>Something wrong?</Button>} />
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-px bg-line border-t border-line">
        {cols.map((c) => (
          <div key={c.title} className="bg-surface p-4">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-muted [&>svg]:size-3.5">{c.icon}{c.title}</div>
            <ul className="mt-2 space-y-2">
              {c.rows.slice(0, 5).map((r) => <li key={r.main}><div className={cn('text-[13.5px] font-medium leading-snug', r.warn && 'text-rose-700')}>{r.main}</div><div className="text-[12px] text-muted">{r.sub}</div></li>)}
              {c.rows.length > 5 && <li className="text-[12px] text-muted">+{c.rows.length - 5} more</li>}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  )
}

function ProfileTab() {
  const [p, setP] = useState(() => structuredClone(M.HEALTH_PROFILE))
  const [edit, setEdit] = useState<null | 'allergy' | 'condition' | 'family' | 'lifestyle'>(null)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [save, saving] = useAction(M.saveHealthProfile, { success: 'Health profile updated · your care team has been notified' })
  const open = (k: typeof edit) => { setDraft(k === 'lifestyle' ? { ...p.lifestyle } : {}); setEdit(k) }
  const commit = async () => {
    const next = structuredClone(p)
    if (edit === 'allergy' && draft.name) next.allergies.push({ name: draft.name, reaction: draft.reaction ?? '', severity: draft.severity ?? 'Mild' })
    if (edit === 'condition' && draft.name) next.conditions.push({ name: draft.name, since: draft.since ?? '', status: 'Self-reported' })
    if (edit === 'family' && draft.relation) next.family.push({ relation: draft.relation, condition: draft.condition ?? '' })
    if (edit === 'lifestyle') next.lifestyle = draft as typeof p.lifestyle
    await save(next)
    setP(next); setEdit(null)
  }
  const Section = ({ title, icon, k, children }: { title: string; icon: React.ReactNode; k: typeof edit; children: React.ReactNode }) => (
    <Card className="animate-fade-up">
      <CardHeader title={title} icon={icon} action={<Button size="sm" variant="ghost" icon={k === 'lifestyle' ? undefined : <Plus className="size-4" />} onClick={() => open(k)}>{k === 'lifestyle' ? 'Edit' : 'Add'}</Button>} />
      <div className="px-5 pb-5">{children}</div>
    </Card>
  )
  return (
    <>
      <CareTeamLists />
      <div className="grid md:grid-cols-3 gap-4 mb-4">
        {[['Blood group', p.blood], ['Height', p.height], ['Emergency contact', p.emergencyContact]].map(([l, v]) => (
          <Card key={l} className="p-4 animate-fade-up"><div className="text-[12px] text-muted">{l}</div><div className="font-semibold mt-0.5">{v}</div></Card>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <Section title="Allergies" icon={<AlertCircle />} k="allergy">
          <div className="space-y-2">{p.allergies.map((a) => (
            <div key={a.name} className="flex items-center justify-between rounded-xl bg-rose-50/70 border border-rose-100 px-3.5 py-2.5"><div><div className="font-medium text-rose-900">{a.name}</div><div className="text-[12px] text-rose-800/70">{a.reaction}</div></div><Badge tone="danger">{a.severity}</Badge></div>
          ))}</div>
        </Section>
        <Section title="Conditions" icon={<HeartPulse />} k="condition">
          <div className="space-y-2">{p.conditions.map((c) => (
            <div key={c.name} className="flex items-center justify-between rounded-xl border border-line px-3.5 py-2.5"><div><div className="font-medium">{c.name}</div><div className="text-[12px] text-muted">Since {c.since || '—'}</div></div><Badge tone={c.status === 'Self-reported' ? 'neutral' : 'brand'}>{c.status}</Badge></div>
          ))}</div>
        </Section>
        <Section title="Family history" icon={<ClipboardList />} k="family">
          <div className="space-y-2">{p.family.map((f) => (
            <div key={f.relation + f.condition} className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-2.5"><Avatar name={f.relation} size={28} /><div><div className="text-[13px] text-muted">{f.relation}</div><div className="font-medium text-sm">{f.condition}</div></div></div>
          ))}</div>
        </Section>
        <Section title="Lifestyle" icon={<Sparkles />} k="lifestyle">
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">{Object.entries(p.lifestyle).map(([k, v]) => (
            <div key={k}><dt className="text-[12px] text-muted capitalize">{k}</dt><dd className="text-sm font-medium">{v}</dd></div>
          ))}</dl>
        </Section>
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} size="sm" title={{ allergy: 'Add allergy', condition: 'Add condition', family: 'Add family history', lifestyle: 'Edit lifestyle' }[edit ?? 'allergy']}
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={saving} onClick={commit}>Save</Button></>}>
        <div className="space-y-3">
          {edit === 'allergy' && <>
            <Field label="Allergen"><Input autoFocus placeholder="e.g. Ibuprofen" value={draft.name ?? ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
            <Field label="Reaction"><Input placeholder="e.g. Swelling of lips" value={draft.reaction ?? ''} onChange={(e) => setDraft({ ...draft, reaction: e.target.value })} /></Field>
            <Field label="Severity"><Select value={draft.severity ?? 'Mild'} onChange={(e) => setDraft({ ...draft, severity: e.target.value })}><option>Mild</option><option>Moderate</option><option>Severe</option></Select></Field>
          </>}
          {edit === 'condition' && <>
            <Field label="Condition"><Input autoFocus placeholder="e.g. Gout" value={draft.name ?? ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
            <Field label="Since (year)"><Input placeholder="2022" value={draft.since ?? ''} onChange={(e) => setDraft({ ...draft, since: e.target.value })} /></Field>
          </>}
          {edit === 'family' && <>
            <Field label="Relation"><Select value={draft.relation ?? ''} onChange={(e) => setDraft({ ...draft, relation: e.target.value })}><option value="">Select…</option>{['Father', 'Mother', 'Brother', 'Sister', 'Grandparent', 'Child'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
            <Field label="Condition"><Input placeholder="e.g. Stroke (age 70)" value={draft.condition ?? ''} onChange={(e) => setDraft({ ...draft, condition: e.target.value })} /></Field>
          </>}
          {edit === 'lifestyle' && Object.keys(p.lifestyle).map((k) => (
            <Field key={k} label={<span className="capitalize">{k}</span>}><Input value={draft[k] ?? ''} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} /></Field>
          ))}
        </div>
      </Modal>
    </>
  )
}

// ------------------------------------------------------------------ Questionnaires
function FormsTab() {
  const [, force] = useState(0)
  const [active, setActive] = useState<(typeof M.QUESTIONNAIRES)[number] | null>(null)
  return (
    <>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {M.QUESTIONNAIRES.map((q, i) => (
          <Card key={q.id} className="p-5 flex flex-col animate-fade-up" style={{ animationDelay: `${i * 60}ms` }}>
            <div className="flex items-center justify-between">
              <div className="size-10 rounded-xl bg-brand-50 text-brand grid place-items-center"><ClipboardList className="size-5" /></div>
              {q.status === 'pending' ? <Badge tone="warning" dot>Due {fmtDate(q.due, { day: 'numeric', month: 'short' })}</Badge> : <Badge tone="success">Completed</Badge>}
            </div>
            <h3 className="mt-3 font-semibold">{q.name}</h3>
            <p className="text-[13px] text-muted mt-1 flex-1">{q.reason}</p>
            <div className="mt-4 flex items-center justify-between">
              <span className="text-[12px] text-muted">From {q.from} · ~{q.minutes} min</span>
              {q.status === 'pending' ? <Button size="sm" onClick={() => setActive(q)}>Start</Button> : <span className="text-[12px] text-emerald-700 inline-flex items-center gap-1"><Check className="size-4" /> Sent</span>}
            </div>
          </Card>
        ))}
      </div>
      <Mounted value={active}>{(active, isOpen) => <QuestionnaireModal open={isOpen} q={active} onClose={() => { setActive(null); force((x) => x + 1) }} />}</Mounted>
    </>
  )
}
function QuestionnaireModal({ open, q, onClose }: { open: boolean; q: (typeof M.QUESTIONNAIRES)[number]; onClose: () => void }) {
  const qs = q.id === 'q1' ? M.KCCQ : M.PHQ2
  const [i, setI] = useState(0)
  const [ans, setAns] = useState<Record<string, number>>({})
  const [result, setResult] = useState<{ score: number; sentTo: string } | null>(null)
  const [submit, pending] = useAction(M.submitQuestionnaire, { success: 'Questionnaire submitted to your care team' })
  const cur = qs[i]
  const last = i === qs.length - 1
  return (
    <Modal open={open} onClose={onClose} size="lg" title={q.short} subtitle={result ? undefined : `${cur.section} · question ${i + 1} of ${qs.length}`}
      footer={result ? <Button onClick={onClose}>Done</Button> : <>
        <Button variant="ghost" disabled={i === 0} onClick={() => setI(i - 1)}>Back</Button>
        {last
          ? <Button loading={pending} disabled={ans[cur.id] === undefined} onClick={async () => setResult(await submit(q.id, ans))}>Submit</Button>
          : <Button disabled={ans[cur.id] === undefined} onClick={() => setI(i + 1)} icon={<ArrowRight className="size-4" />}>Next</Button>}
      </>}>
      {result ? (
        <div className="text-center py-4">
          <div className="mx-auto size-16 rounded-full bg-emerald-50 text-emerald-600 grid place-items-center"><CheckCircle2 className="size-8" /></div>
          <h3 className="mt-4 font-display text-2xl">Thank you, it’s with {result.sentTo}</h3>
          <p className="text-sm text-muted mt-1 max-w-sm mx-auto">Your answers help your doctor tailor your care. They’ll discuss them at your next review.</p>
          <div className="mt-6 max-w-xs mx-auto">
            <div className="flex justify-between text-[13px] mb-1.5"><span className="text-muted">{q.id === 'q1' ? 'KCCQ summary score' : 'Wellbeing score'}</span><b className="tabular-nums">{result.score} / 100</b></div>
            <Progress value={result.score} tone={result.score >= 60 ? 'success' : 'warning'} />
            <p className="text-[12px] text-muted mt-2">Higher scores mean fewer limitations.</p>
          </div>
        </div>
      ) : (
        <div>
          <Progress value={((i + (ans[cur.id] !== undefined ? 1 : 0)) / qs.length) * 100} className="h-1.5 mb-6" />
          <h3 key={cur.id} className="text-[18px] font-semibold leading-snug animate-fade-up">{cur.q}</h3>
          <div className="mt-5 space-y-2">
            {cur.options.map((o, oi) => (
              <button key={o} onClick={() => { setAns({ ...ans, [cur.id]: oi }); if (!last) setTimeout(() => setI((x) => Math.min(x + 1, qs.length - 1)), 260) }}
                className={cn('w-full flex items-center gap-3 rounded-xl border px-4 py-3 text-left text-[14.5px] transition cursor-pointer', ans[cur.id] === oi ? 'border-brand bg-brand-50 ring-4 ring-brand/10' : 'border-line hover:border-stone-300 hover:bg-stone-50')}>
                <span className={cn('size-5 rounded-full border-2 grid place-items-center shrink-0', ans[cur.id] === oi ? 'border-brand' : 'border-stone-300')}>{ans[cur.id] === oi && <span className="size-2.5 rounded-full bg-brand" />}</span>
                {o}
              </button>
            ))}
          </div>
          <button className="mt-4 text-[12px] text-muted inline-flex items-center gap-1 hover:text-ink cursor-pointer" onClick={onClose}><X className="size-3.5" /> Save and finish later</button>
        </div>
      )}
    </Modal>
  )
}
