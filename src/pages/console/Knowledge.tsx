import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowUp, BookOpenText, Check, ClipboardList, Copy, FileText, FilePlus2, FolderOpen, Layers, Loader2, Pill, RotateCcw, Route, Search, ShieldAlert, Sparkles,
  SquarePen, ThumbsDown, ThumbsUp, Upload, Users, CircleAlert,
} from '../../components/icons'
import {
  AIBadge, Badge, Button, Card, Drawer, Field, Input, Modal, PageHeader, Progress, Select, Skeleton,
} from '../../components/ui'
import { api } from '../../lib/api'
import { useAsync, useBrand, useSession, ROLE_USER, useToast } from '../../lib/hooks'
import { adminApi, COLLECTIONS, SOURCE_EXCERPTS, SUGGESTED_PROMPTS, type KnowledgeSource } from '../../lib/mock/admin'
import { ago, cn, onTone } from '../../lib/utils'
import { useExitValue } from '../../components/motion'

type Source = { title: string; section: string; page: number }
type Msg = { id: string; role: 'user' | 'assistant'; text: string; full?: string; sources?: Source[]; streaming?: boolean; pending?: boolean; feedback?: 'up' | 'down'; confidence?: number }

const collIcon: Record<string, React.ReactNode> = {
  'Clinical pathways': <Route className="size-4" />, SOPs: <ClipboardList className="size-4" />, Formulary: <Pill className="size-4" />, 'HR policies': <Users className="size-4" />,
}
const STAGES = ['Parsing document', 'Chunking sections', 'Generating embeddings', 'Indexing']

export default function Knowledge() {
  const toast = useToast()
  const { brand } = useBrand()
  const { role } = useSession()
  const user = ROLE_USER[role ?? 'provider']
  const sources = useAsync(() => adminApi.knowledgeSources())
  const [collection, setCollection] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [cite, setCite] = useState<Source | null>(null)
  const [insert, setInsert] = useState<string | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [indexing, setIndexing] = useState<Record<string, number>>({})
  const scroller = useRef<HTMLDivElement>(null)
  const ta = useRef<HTMLTextAreaElement>(null)

  // Type out streaming answers character by character
  const streamingId = msgs.find((m) => m.streaming)?.id
  useEffect(() => {
    if (!streamingId) return
    const t = setInterval(() => {
      setMsgs((ms) => ms.map((m) => {
        if (m.id !== streamingId || !m.full) return m
        const n = Math.min(m.full.length, m.text.length + 3 + Math.floor(Math.random() * 3))
        return { ...m, text: m.full.slice(0, n), streaming: n < m.full.length }
      }))
    }, 18)
    return () => clearInterval(t)
  }, [streamingId])

  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: streamingId ? 'auto' : 'smooth' }) }, [msgs])

  const ask = async (q: string) => {
    const text = q.trim()
    if (!text || busy) return
    setInput('')
    setBusy(true)
    const aid = 'a' + Date.now()
    setMsgs((m) => [...m, { id: 'u' + Date.now(), role: 'user', text }, { id: aid, role: 'assistant', text: '', pending: true }])
    try {
      const r = await api.askKnowledge(text)
      setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, pending: false, streaming: true, full: r.answer, sources: r.sources, confidence: r.sources[0]?.title.includes('Heart') ? 0.93 : 0.81 } : x)))
    } catch {
      setMsgs((m) => m.filter((x) => x.id !== aid))
      toast.error('The knowledge assistant is unavailable — please retry')
    } finally {
      setBusy(false)
    }
  }

  const startUpload = async (name: string, coll: string) => {
    const s = await adminApi.uploadSource(name, coll)
    sources.setData((d) => [s, ...(d ?? [])])
    let p = 0
    setIndexing((x) => ({ ...x, [s.id]: 0 }))
    const t = setInterval(async () => {
      p = Math.min(100, p + 4 + Math.random() * 7)
      setIndexing((x) => ({ ...x, [s.id]: p }))
      if (p >= 100) {
        clearInterval(t)
        sources.setData(await adminApi.markIndexed(s.id))
        setIndexing((x) => { const { [s.id]: _, ...rest } = x; return rest })
        toast.success(`${s.title} indexed · ${s.pages} pages, ${s.pages * 6} passages searchable`)
      }
    }, 180)
  }

  const list = (sources.data ?? []).filter((s) => (!collection || s.collection === collection) && (!search || s.title.toLowerCase().includes(search.toLowerCase())))
  const total = sources.data?.reduce((a, s) => a + s.pages, 0) ?? 0

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence"
        title={<span className="flex items-center gap-3">Knowledge assistant <AIBadge>RAG</AIBadge></span>}
        subtitle={`Ask anything about ${brand.short}'s clinical pathways, SOPs, formulary and policies. Every answer is grounded in cited, version-controlled sources.`}
        actions={<>
          {msgs.length > 0 && <Button variant="secondary" icon={<SquarePen className="size-4" />} onClick={() => setMsgs([])}>New chat</Button>}
          <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => setUploadOpen(true)}>Upload document</Button>
        </>}
      />

      <div className="grid lg:grid-cols-[320px_1fr] gap-6 items-start">
        {/* Library */}
        <aside className="space-y-4 animate-fade-up lg:sticky lg:top-4">
          <Card className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[13px] font-semibold flex items-center gap-1.5"><Layers className="size-4 text-brand" /> Collections</h3>
              {collection && <button className="text-[12px] text-brand font-medium cursor-pointer" onClick={() => setCollection(null)}>Show all</button>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {COLLECTIONS.map((c) => {
                const n = (sources.data ?? []).filter((s) => s.collection === c.id).length
                return (
                  <button key={c.id} onClick={() => setCollection(collection === c.id ? null : c.id)} className={cn('text-left p-3 rounded-xl border transition cursor-pointer', collection === c.id ? 'border-brand bg-brand-50/60 ring-1 ring-brand-200' : 'border-line hover:border-stone-300 hover:bg-stone-50')}>
                    <span className="size-7 rounded-lg grid place-items-center" style={onTone(c.color)}>{collIcon[c.id]}</span>
                    <div className="mt-2 text-[12.5px] font-semibold leading-tight">{c.id}</div>
                    <div className="text-[11.5px] text-muted tabular-nums">{n} docs</div>
                  </button>
                )
              })}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="p-4 pb-3">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-[13px] font-semibold flex items-center gap-1.5"><FolderOpen className="size-4 text-brand" /> Sources</h3>
                <span className="text-[11.5px] text-muted tabular-nums">{sources.data?.length ?? '—'} docs · {total.toLocaleString()} pages</span>
              </div>
              <Input icon={<Search />} placeholder="Filter sources" value={search} onChange={(e) => setSearch(e.target.value)} className="[&_input]:h-9" />
            </div>
            <div className="max-h-[440px] overflow-y-auto scroll-thin border-t border-line divide-y divide-line">
              {sources.loading ? <div className="p-4 space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div> : list.map((s) => <SourceRow key={s.id} s={s} progress={indexing[s.id]} onOpen={() => s.status !== 'indexing' && setCite({ title: s.title, section: s.version, page: 1 })} />)}
              {!sources.loading && !list.length && <p className="p-6 text-center text-[13px] text-muted">No sources in this view.</p>}
            </div>
            <button onClick={() => setUploadOpen(true)} className="w-full flex items-center justify-center gap-2 h-11 border-t border-line text-[13px] font-medium text-brand hover:bg-brand-50/50 cursor-pointer"><FilePlus2 className="size-4" /> Add document</button>
          </Card>
        </aside>

        {/* Chat */}
        <Card className="flex flex-col h-[calc(100vh-220px)] min-h-[560px] overflow-hidden animate-fade-up">
          <div ref={scroller} className="flex-1 overflow-y-auto scroll-thin">
            {!msgs.length ? (
              <div className="h-full flex flex-col items-center justify-center px-6 py-10 text-center">
                <span className="size-14 rounded-2xl ai-gradient grid place-items-center text-white shadow-lg shadow-ai/30"><Sparkles className="size-7" /></span>
                <h2 className="font-display text-[28px] font-semibold mt-5">Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, {user.name.replace(/^Dr\.\s*/, '').split(' ')[0]}</h2>
                <p className="text-muted text-[15px] mt-1.5 max-w-md">Searching {sources.data?.length ?? 9} approved documents{collection ? ` in ${collection}` : ''}. Answers cite the exact section and page.</p>
                <div className="grid sm:grid-cols-2 gap-3 mt-8 w-full max-w-2xl">
                  {SUGGESTED_PROMPTS.map((p) => (
                    <button key={p.title} onClick={() => ask(p.prompt)} className="group text-left p-4 rounded-2xl border border-line bg-surface hover:border-ai-100 hover:bg-ai-50/40 hover:shadow-card transition cursor-pointer">
                      <div className="text-[13.5px] font-semibold flex items-center justify-between">{p.title}<ArrowUp className="size-4 text-muted rotate-45 group-hover:text-ai transition" /></div>
                      <div className="text-[12.5px] text-muted mt-1 line-clamp-2">{p.prompt}</div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-8">
                {msgs.map((m) => m.role === 'user' ? (
                  <div key={m.id} className="flex justify-end animate-fade-up">
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-panel text-white px-4 py-3 text-[14.5px] leading-relaxed">{m.text}</div>
                  </div>
                ) : (
                  <AssistantMessage key={m.id} m={m}
                    onCite={setCite}
                    onCopy={() => { navigator.clipboard?.writeText(m.full ?? m.text).catch(() => {}); toast.success('Answer copied with citations') }}
                    onInsert={() => setInsert(m.full ?? m.text)}
                    onFeedback={async (f) => { setMsgs((ms) => ms.map((x) => (x.id === m.id ? { ...x, feedback: f } : x))); await adminApi.knowledgeFeedback(m.id, f === 'up'); toast.info(f === 'up' ? 'Thanks — feedback helps pathway owners' : 'Flagged for review by the pathway owner') }}
                    onRetry={() => { const idx = msgs.findIndex((x) => x.id === m.id); const q = msgs[idx - 1]?.text; if (q) { setMsgs(msgs.slice(0, idx - 1)); ask(q) } }}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-line bg-surface p-3 sm:p-4">
            <div className="max-w-3xl mx-auto">
              <form onSubmit={(e) => { e.preventDefault(); ask(input) }} className="relative rounded-2xl border border-line bg-surface shadow-card focus-within:border-ai-100 focus-within:ring-4 focus-within:ring-ai/10 transition">
                <textarea
                  ref={ta}
                  rows={1}
                  value={input}
                  onChange={(e) => { setInput(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(160, e.target.scrollHeight) + 'px' }}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input) } }}
                  placeholder="Ask about a protocol, dose, threshold or policy…"
                  className="w-full resize-none bg-transparent outline-none px-4 pt-3.5 pb-12 text-[14.5px] placeholder:text-stone-400 max-h-40"
                />
                <div className="absolute left-3 bottom-2.5 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-stone-100 text-[12px] text-ink/70 font-medium">
                    <Layers className="size-3.5" />{collection ?? 'All collections'}
                  </span>
                </div>
                <button type="submit" disabled={!input.trim() || busy} aria-label="Send" className="absolute right-2.5 bottom-2.5 size-8 rounded-xl ai-gradient text-white grid place-items-center disabled:opacity-35 transition cursor-pointer disabled:cursor-default">
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}
                </button>
              </form>
              <p className="text-[11.5px] text-muted text-center mt-2 flex items-center justify-center gap-1.5">
                <ShieldAlert className="size-3.5 text-ai" /> Clinical decision support only. Verify against the cited source and apply clinical judgement. Not for patient-facing use.
              </p>
            </div>
          </div>
        </Card>
      </div>

      <CitationDrawer src={cite} onClose={() => setCite(null)} onInsert={(t) => { setCite(null); setInsert(t) }} />
      <InsertModal text={insert} onClose={() => setInsert(null)} />
      <UploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} defaultCollection={collection ?? 'Clinical pathways'} onUpload={(n, c) => { setUploadOpen(false); startUpload(n, c) }} />
    </div>
  )
}

function SourceRow({ s, progress, onOpen }: { s: KnowledgeSource; progress?: number; onOpen: () => void }) {
  const stage = progress !== undefined ? STAGES[Math.min(STAGES.length - 1, Math.floor((progress / 100) * STAGES.length))] : ''
  return (
    <button onClick={onOpen} className="w-full text-left flex gap-3 px-4 py-3 hover:bg-stone-50/80 transition cursor-pointer">
      <span className="size-8 rounded-lg bg-stone-100 grid place-items-center text-ink/70 shrink-0 mt-0.5"><FileText className="size-4" /></span>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-medium leading-snug line-clamp-2">{s.title}</div>
        {progress !== undefined ? (
          <div className="mt-1.5">
            <Progress value={progress} tone="ai" className="h-1.5" />
            <div className="text-[11px] text-ai mt-1 flex items-center gap-1"><Loader2 className="size-3 animate-spin" />{stage} · {Math.round(progress)}%</div>
          </div>
        ) : (
          <div className="flex items-center gap-2 mt-1 text-[11.5px] text-muted">
            {s.status === 'indexed' ? <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="size-3" />Indexed</span> : <span className="inline-flex items-center gap-1 text-amber-700"><CircleAlert className="size-3" />Review due</span>}
            <span>·</span><span className="tabular-nums">{s.pages} pp</span><span>·</span><span>{ago(s.updated)}</span>
          </div>
        )}
      </div>
    </button>
  )
}

function AssistantMessage({ m, onCite, onCopy, onInsert, onFeedback, onRetry }: { m: Msg; onCite: (s: Source) => void; onCopy: () => void; onInsert: () => void; onFeedback: (f: 'up' | 'down') => void; onRetry: () => void }) {
  return (
    <div className="flex gap-3.5 animate-fade-up">
      <span className="size-8 rounded-xl ai-gradient grid place-items-center text-white shrink-0"><Sparkles className="size-4" /></span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-2"><span className="text-[13px] font-semibold">Knowledge assistant</span><AIBadge /></div>
        {m.pending ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-[13px] text-muted"><Loader2 className="size-4 animate-spin text-ai" /> Searching approved sources…</div>
            <div className="space-y-2"><Skeleton className="h-3 w-11/12" /><Skeleton className="h-3 w-4/5" /><Skeleton className="h-3 w-2/3" /></div>
          </div>
        ) : (
          <>
            <p className="text-[15px] leading-[1.7] text-ink/90 whitespace-pre-line">
              {m.text}
              {m.streaming && <span className="inline-block w-[7px] h-[18px] -mb-[3px] ml-0.5 bg-ai/70 rounded-sm animate-pulse" />}
              {!m.streaming && m.sources?.map((_, i) => <sup key={i} className="ml-0.5 text-[10.5px] font-semibold text-ai">[{i + 1}]</sup>)}
            </p>
            {!m.streaming && m.sources && (
              <div className="mt-4 animate-fade-up">
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">Sources</div>
                <div className="flex flex-wrap gap-2">
                  {m.sources.map((s, i) => (
                    <button key={i} onClick={() => onCite(s)} className="group inline-flex items-center gap-2 h-9 pl-1.5 pr-3 rounded-xl border border-line bg-surface hover:border-ai-100 hover:bg-ai-50/50 transition cursor-pointer text-left max-w-full">
                      <span className="size-6 rounded-lg bg-ai-50 text-ai text-[11px] font-bold grid place-items-center shrink-0">{i + 1}</span>
                      <span className="text-[12.5px] font-medium truncate">{s.title}</span>
                      <span className="text-[11.5px] text-muted whitespace-nowrap">{s.section} · p.{s.page}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-1">
                  <Button size="sm" variant="ghost" icon={<Copy className="size-3.5" />} onClick={onCopy}>Copy</Button>
                  <Button size="sm" variant="ghost" icon={<SquarePen className="size-3.5" />} onClick={onInsert}>Insert into note</Button>
                  <Button size="sm" variant="ghost" icon={<RotateCcw className="size-3.5" />} onClick={onRetry}>Regenerate</Button>
                  <span className="w-px h-5 bg-line mx-1" />
                  <button onClick={() => onFeedback('up')} aria-label="Helpful" className={cn('size-8 rounded-lg grid place-items-center transition cursor-pointer', m.feedback === 'up' ? 'bg-emerald-50 text-emerald-600' : 'text-muted hover:bg-ink/5 hover:text-ink')}><ThumbsUp className="size-4" /></button>
                  <button onClick={() => onFeedback('down')} aria-label="Not helpful" className={cn('size-8 rounded-lg grid place-items-center transition cursor-pointer', m.feedback === 'down' ? 'bg-rose-50 text-rose-600' : 'text-muted hover:bg-ink/5 hover:text-ink')}><ThumbsDown className="size-4" /></button>
                  {m.confidence && <span className="ml-auto text-[11.5px] text-muted flex items-center gap-1.5">Grounding <span className={cn('font-semibold tabular-nums', m.confidence > 0.9 ? 'text-emerald-700' : 'text-amber-700')}>{Math.round(m.confidence * 100)}%</span></span>}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function CitationDrawer({ src: live, onClose, onInsert }: { src: Source | null; onClose: () => void; onInsert: (t: string) => void }) {
  // Held so the panel still has something to draw while it animates out;
  // `live` is the real prop and is what decides whether it is open.
  const src = useExitValue(live)
  const toast = useToast()
  if (!src) return null
  const ex = SOURCE_EXCERPTS[src.title] ?? {
    before: 'This document is part of the approved knowledge base and is reviewed annually by its owner. ',
    highlight: 'The relevant guidance for this section is reproduced verbatim from the controlled copy held by the Quality office.',
    after: ' Refer to the full document for context, exceptions and version history.',
  }
  return (
    <Drawer open={!!live} onClose={onClose} width={600} title={src.title} subtitle={`${src.section} · page ${src.page}`}
      footer={<>
        <Button variant="secondary" icon={<Copy className="size-4" />} onClick={() => { navigator.clipboard?.writeText(ex.highlight).catch(() => {}); toast.success('Passage copied with citation') }}>Copy passage</Button>
        <Button icon={<SquarePen className="size-4" />} onClick={() => onInsert(`${ex.highlight} [${src.title}, ${src.section}, p.${src.page}]`)}>Insert into note</Button>
      </>}>
      <div className="flex flex-wrap gap-2 mb-5">
        <Badge tone="success" dot>Approved · current version</Badge>
        <Badge><BookOpenText className="size-3" /> Page {src.page}</Badge>
      </div>
      <div className="rounded-2xl border border-line bg-surface shadow-card p-6 sm:p-8">
        <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-muted mb-5 pb-3 border-b border-line">
          <span>{src.title}</span><span className="tabular-nums">p. {src.page}</span>
        </div>
        <p className="font-display text-[16px] leading-[1.85] text-ink/75" style={{ fontVariationSettings: '"SOFT" 0, "opsz" 14' }}>
          {ex.before}
          <mark className="bg-amber-100 text-ink rounded px-1 py-0.5 box-decoration-clone ring-1 ring-amber-200">{ex.highlight}</mark>
          {ex.after}
        </p>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3 text-center">
        {[['Relevance', '0.94'], ['Chunk', '#' + (src.page * 7 + 3)], ['Reviewed', '18d ago']].map(([l, v]) => <div key={l} className="rounded-xl bg-stone-50 p-3"><div className="text-[13px] font-semibold tabular-nums">{v}</div><div className="text-[11px] text-muted">{l}</div></div>)}
      </div>
    </Drawer>
  )
}

function InsertModal({ text, onClose }: { text: string | null; onClose: () => void }) {
  const toast = useToast()
  const nav = useNavigate()
  const [target, setTarget] = useState('enc1')
  const [section, setSection] = useState('Plan')
  const [saving, setSaving] = useState(false)
  return (
    <Modal open={!!text} onClose={onClose} title="Insert into clinical note" subtitle="The excerpt is added as a cited, editable block — you remain the author."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={saving} onClick={async () => { setSaving(true); await new Promise((r) => setTimeout(r, 700)); setSaving(false); onClose(); toast.success(`Inserted into ${section} — review before signing`); if (target === 'enc1') nav('/app/patients/u1') }}>Insert</Button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Encounter"><Select value={target} onChange={(e) => setTarget(e.target.value)}><option value="enc1">Rajesh K. Shrestha — today, video</option><option value="enc2">Thomas D'Souza — today, in-person</option><option value="enc3">Lakshmi Venkatesh — today, video</option></Select></Field>
        <Field label="Section"><Select value={section} onChange={(e) => setSection(e.target.value)}><option>Assessment</option><option>Plan</option><option>Patient instructions</option></Select></Field>
      </div>
      <div className="mt-4 rounded-xl ai-border p-4 text-[13.5px] leading-relaxed text-ink/85 max-h-48 overflow-y-auto scroll-thin">{text}</div>
      <p className="mt-3 text-[12px] text-muted flex items-center gap-1.5"><Sparkles className="size-3.5 text-ai" /> AI-sourced content is tagged in the note and requires clinician sign-off.</p>
    </Modal>
  )
}

function UploadModal({ open, onClose, onUpload, defaultCollection }: { open: boolean; onClose: () => void; onUpload: (name: string, coll: string) => void; defaultCollection: string }) {
  const [file, setFile] = useState<File | null>(null)
  const [coll, setColl] = useState(defaultCollection)
  const [drag, setDrag] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (open) { setFile(null); setColl(defaultCollection) } }, [open, defaultCollection])
  return (
    <Modal open={open} onClose={onClose} title="Add to knowledge base" subtitle="PDF, DOCX or HTML. Documents are chunked, embedded and searchable within a minute."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!file} icon={<Upload className="size-4" />} onClick={() => file && onUpload(file.name, coll)}>Upload & index</Button></>}>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) setFile(f) }}
        onClick={() => ref.current?.click()}
        className={cn('rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition', drag ? 'border-ai bg-ai-50/50' : 'border-line hover:border-stone-300 hover:bg-stone-50')}
      >
        <span className="mx-auto size-12 rounded-2xl bg-ai-50 text-ai grid place-items-center"><Upload className="size-6" /></span>
        {file ? (
          <div className="mt-3"><div className="font-medium text-sm">{file.name}</div><div className="text-[12px] text-muted">{(file.size / 1024).toFixed(0)} KB · ready to index</div></div>
        ) : (
          <div className="mt-3"><div className="font-medium text-sm">Drop a file or click to browse</div><div className="text-[12px] text-muted">Up to 50 MB</div></div>
        )}
        <input ref={ref} type="file" accept=".pdf,.doc,.docx,.html,.txt" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </div>
      <div className="mt-4 grid sm:grid-cols-2 gap-4">
        <Field label="Collection"><Select value={coll} onChange={(e) => setColl(e.target.value)}>{COLLECTIONS.map((c) => <option key={c.id}>{c.id}</option>)}</Select></Field>
        <Field label="Access"><Select defaultValue="clinical"><option value="clinical">All clinical staff</option><option value="all">All staff</option><option value="admin">Admins only</option></Select></Field>
      </div>
      <button type="button" className="mt-3 text-[12.5px] text-brand font-medium cursor-pointer" onClick={() => setFile(new File(['x'.repeat(184000)], 'Anticoagulation Bridging Protocol 2025.pdf'))}>Use sample document</button>
    </Modal>
  )
}
