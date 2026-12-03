import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  AlertTriangle, ArrowDown, ArrowUp, BarChart3, BookMarked, Check, CheckCircle2, ChevronRight, Clock, Database, Download, FileJson, FileSpreadsheet,
  FileText, Filter, GitCompareArrows, History, Link2, Loader2, Lock, MessageSquareWarning, Pencil, Plus, RefreshCw, Save, ScrollText, Search,
  ShieldCheck, Sparkles, Star, Stethoscope, Tags, Trash2, Undo2, X,
} from '../../components/icons'
import {
  AIBadge, Avatar, Badge, Button, Card, CardHeader, Checkbox, Confidence, Drawer, EmptyState, Field, HumanReviewNote, Input, Modal, PageHeader,
  Progress, Segmented, Select, Skeleton, SkeletonRows, Stat, Table, Tabs, Td, Textarea, Toggle,
} from '../../components/ui'
import { PROVIDERS } from '../../lib/data'
import { brandSlug, ROLE_USER, useAsync, useSession, useToast } from '../../lib/hooks'
import { SIGNED_IN_PROVIDER } from '../../lib/careScope'
import {
  codingApi, cptFee, cptSearch, ENCOUNTER_STATUS, icdSearch, newFavourite, patientOf, providerName, SEC_LABEL, SPECIALTIES,
  type CodeKind, type CodeSuggestion, type CodeStatus, type Encounter, type EncounterStatus, type ExportFormat, type Favourite, type Sec,
} from '../../lib/mock/coding'
import { ago, cn, fmtDate, fmtTime, money } from '../../lib/utils'
import { Mounted } from '../../components/motion'

// ===========================================================================
// Shared code-review building blocks (also used by AI Scribe studio)
// ===========================================================================
const SECS: Sec[] = ['S', 'O', 'A', 'P']
export const isAccepted = (c: CodeSuggestion) => c.status === 'accepted' || c.status === 'modified'
export const isLinkedToNote = (c: CodeSuggestion, soap: Record<Sec, string>) =>
  c.source !== 'ai' || c.evidence.some((e) => soap[c.section]?.toLowerCase().includes(e.toLowerCase()))

/** Renders note text with highlighted evidence spans. Strong spans belong to the focused code. */
export function Highlighted({ text, spans, onPick }: { text: string; spans: { text: string; code: string; strong?: boolean }[]; onPick?: (code: string) => void }) {
  const ranges: { a: number; b: number; code: string; strong: boolean }[] = []
  const lower = text.toLowerCase()
  spans.forEach((s) => {
    if (!s.text) return
    const f = s.text.toLowerCase()
    let i = lower.indexOf(f)
    while (i >= 0) { ranges.push({ a: i, b: i + f.length, code: s.code, strong: !!s.strong }); i = lower.indexOf(f, i + f.length) }
  })
  if (!ranges.length) return <>{text}</>
  ranges.sort((x, y) => x.a - y.a || Number(y.strong) - Number(x.strong))
  const merged: typeof ranges = []
  ranges.forEach((r) => {
    const l = merged[merged.length - 1]
    if (l && r.a < l.b) { l.b = Math.max(l.b, r.b); l.strong = l.strong || r.strong; if (r.strong) l.code = r.code } else merged.push({ ...r })
  })
  const out: ReactNode[] = []
  let pos = 0
  merged.forEach((r, k) => {
    if (r.a > pos) out.push(text.slice(pos, r.a))
    out.push(
      <mark key={k} title={`Source for ${r.code}`} onClick={(e) => { e.stopPropagation(); onPick?.(r.code) }}
        className={cn('rounded px-0.5 cursor-pointer transition', r.strong ? 'bg-ai-100 text-ink ring-1 ring-ai/40' : 'bg-ai-50 text-ink hover:bg-ai-100')}>{text.slice(r.a, r.b)}</mark>,
    )
    pos = r.b
  })
  if (pos < text.length) out.push(text.slice(pos))
  return <>{out}</>
}

function InlineSearch({ kind, placeholder, onPick, onCancel }: { kind: CodeKind; placeholder: string; onPick: (n: { code: string; label: string }) => void; onCancel: () => void }) {
  const [q, setQ] = useState('')
  const [res, setRes] = useState<{ code: string; label: string }[]>([])
  useEffect(() => {
    if (!q.trim()) { setRes([]); return }
    let live = true
    const t = setTimeout(() => (kind === 'icd' ? icdSearch(q) : cptSearch(q)).then((r) => live && setRes(r)), 160)
    return () => { live = false; clearTimeout(t) }
  }, [q, kind])
  return (
    <div className="rounded-xl border border-brand-200 bg-surface p-2" onClick={(e) => e.stopPropagation()}>
      <div className="flex gap-2"><Input autoFocus placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} className="h-9 flex-1" /><Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button></div>
      {res.map((r) => (
        <button key={r.code} onClick={() => onPick(r)} className="w-full flex items-center gap-2 px-2 py-1.5 text-left rounded-lg hover:bg-stone-50 cursor-pointer">
          <span className="font-mono text-[12px] font-semibold">{r.code}</span><span className="text-[12.5px] truncate">{r.label}</span>
        </button>
      ))}
    </div>
  )
}

/** ICD-10 or CPT review list: accept / modify / reject / manual add, with evidence and note-link indicators. */
export function CodePanel({ kind, codes, onCodes, soap, focus, setFocus, linked = true, readOnly, model = 'Coder v2.1' }: {
  kind: CodeKind; codes: CodeSuggestion[]; onCodes: (next: CodeSuggestion[]) => void; soap: Record<Sec, string>; focus: string | null; setFocus: (c: string | null) => void
  linked?: boolean; readOnly?: boolean; model?: string
}) {
  const toast = useToast()
  const items = codes.filter((c) => c.kind === kind)
  const [q, setQ] = useState('')
  const [sec, setSec] = useState<Sec>(kind === 'icd' ? 'A' : 'P')
  const [res, setRes] = useState<{ code: string; label: string }[]>([])
  const [searching, setSearching] = useState(false)
  const [modifying, setModifying] = useState<string | null>(null)
  useEffect(() => {
    if (!q.trim()) { setRes([]); setSearching(false); return }
    let live = true
    setSearching(true)
    const t = setTimeout(() => (kind === 'icd' ? icdSearch(q) : cptSearch(q)).then((r) => { if (live) { setRes(r); setSearching(false) } }), 180)
    return () => { live = false; clearTimeout(t) }
  }, [q, kind])

  const update = (code: string, patch: Partial<CodeSuggestion>) => onCodes(codes.map((c) => (c.kind === kind && c.code === code ? { ...c, ...patch } : c)))
  const add = (n: { code: string; label: string }) => {
    if (codes.some((c) => c.kind === kind && c.code === n.code)) { toast.info(`${n.code} is already on this note`); return }
    onCodes([...codes, { ...n, kind, section: sec, evidence: [], status: 'accepted', source: 'manual' }])
    toast.success(`Added ${n.code} · linked to ${SEC_LABEL[sec]}`)
    setQ('')
  }
  const pending = items.filter((c) => c.status === 'pending').length

  return (
    <Card className="animate-fade-up">
      <div className="flex items-center gap-2 px-5 pt-5 pb-3">
        <span className="size-8 rounded-lg bg-ai-50 text-ai grid place-items-center">{kind === 'icd' ? <Stethoscope className="size-4" /> : <ScrollText className="size-4" />}</span>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-[15px]">{kind === 'icd' ? 'ICD-10 diagnoses' : 'CPT procedures'}</div>
          <div className="text-[12px] text-muted">{items.length} codes · {pending ? `${pending} to review` : 'all reviewed'}</div>
        </div>
        {model === 'Manual' ? <Badge tone="neutral">Manual</Badge> : <AIBadge>{model}</AIBadge>}
      </div>
      <div className="px-3 pb-3 space-y-2">
        {!items.length && <p className="px-2 py-4 text-[13px] text-muted text-center">No {kind === 'icd' ? 'diagnoses' : 'procedures'} yet — search below to add manually.</p>}
        {items.map((c) => {
          const key = c.code
          const isFocus = focus === key
          const lk = linked && isAccepted(c) && isLinkedToNote(c, soap)
          return (
            <div key={key} onClick={() => setFocus(isFocus ? null : key)}
              className={cn('rounded-xl border p-3 transition cursor-pointer', c.status === 'rejected' ? 'border-line bg-stone-50 opacity-70' : isFocus ? 'border-ai/40 bg-ai-50/40' : isAccepted(c) ? 'border-emerald-200 hover:border-emerald-300' : 'border-line hover:border-stone-300')}>
              <div className="flex items-start gap-2.5">
                <span className={cn('font-mono text-[12.5px] font-semibold px-1.5 py-0.5 rounded-md shrink-0', c.status === 'rejected' ? 'bg-stone-200 text-stone-600 line-through' : 'bg-panel text-white')}>{c.code}</span>
                <div className="flex-1 min-w-0">
                  <div className={cn('text-[13.5px] font-medium leading-snug', c.status === 'rejected' && 'line-through text-muted')}>{c.label}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    {c.confidence !== undefined && c.source === 'ai' && c.status !== 'modified' && <Confidence value={c.confidence} />}
                    {c.source === 'manual' && <Badge tone="neutral">Added by you</Badge>}
                    {c.source === 'favourite' && <Badge tone="neutral"><Star className="size-3" /> Favourite</Badge>}
                    {c.status === 'modified' && <Badge tone="warning">Modified from {c.was}</Badge>}
                    {c.status === 'accepted' && <Badge tone="success">Accepted</Badge>}
                    {c.status === 'rejected' && <Badge tone="danger">Rejected</Badge>}
                    {lk && <span className="inline-flex items-center gap-1 text-[11.5px] text-brand-700 font-medium"><Link2 className="size-3" /> {SEC_LABEL[c.section]}</span>}
                  </div>
                </div>
              </div>
              {c.flag && c.status !== 'rejected' && <div className="mt-2 flex items-start gap-1.5 text-[12px] text-amber-800 bg-amber-50 rounded-lg px-2.5 py-1.5"><AlertTriangle className="size-3.5 mt-0.5 shrink-0" />{c.flag}</div>}
              {c.rationale && c.status !== 'rejected' && <div className="mt-2 flex items-start gap-1.5 text-[12px] text-ink/70"><Sparkles className="size-3.5 mt-0.5 shrink-0 text-ai" />{c.rationale}</div>}
              {c.evidence.length > 0 && c.status !== 'rejected' && (
                <div className="mt-2 text-[12px] text-ink/75 bg-surface rounded-lg border border-line px-2.5 py-1.5 leading-relaxed">
                  <span className="text-muted mr-1">{c.section} ·</span>
                  {c.evidence.map((f, i) => <span key={i}><mark className="bg-ai-100 text-ink rounded px-0.5">{f}</mark>{i < c.evidence.length - 1 && ' … '}</span>)}
                </div>
              )}
              {modifying === key && <div className="mt-2"><InlineSearch kind={kind} placeholder={`Replace ${c.code}…`} onPick={(n) => { update(key, { code: n.code, label: n.label, status: 'modified', was: c.was ?? c.code }); setModifying(null); setFocus(null); toast.success(`Modified ${c.code} → ${n.code}`) }} onCancel={() => setModifying(null)} /></div>}
              {!readOnly && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  {c.status === 'pending' || c.status === 'rejected' ? (
                    <>
                      <Button size="sm" variant="secondary" icon={<Check className="size-3.5 text-emerald-600" />} onClick={() => update(key, { status: 'accepted' })}>Accept</Button>
                      <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setModifying(key)}>Modify</Button>
                      {c.status === 'pending' && <Button size="sm" variant="ghost" icon={<X className="size-3.5" />} onClick={() => update(key, { status: 'rejected' })}>Reject</Button>}
                    </>
                  ) : c.source === 'ai' ? (
                    <button onClick={() => update(key, { status: 'pending' })} className="text-[12px] text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"><Undo2 className="size-3.5" /> Undo</button>
                  ) : (
                    <button onClick={() => onCodes(codes.filter((x) => !(x.kind === kind && x.code === key)))} className="text-[12px] text-muted hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"><Trash2 className="size-3.5" /> Remove</button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
      {!readOnly && (
        <div className="px-5 pb-5 pt-4 border-t border-line">
          <div className="text-[12px] font-medium text-muted mb-1.5">Manual selection</div>
          <div className="flex gap-2">
            <Input className="flex-1 min-w-0" icon={searching ? <Loader2 className="animate-spin" /> : <Search />} placeholder={kind === 'icd' ? 'Search ICD-10 (e.g. hypertension, I10)' : 'Search CPT (e.g. 99214, ECG)'} value={q} onChange={(e) => setQ(e.target.value)} />
            <Select value={sec} onChange={(e) => setSec(e.target.value as Sec)} className="w-[92px] shrink-0" title="Link to note section">{SECS.map((s) => <option key={s} value={s}>→ {s}</option>)}</Select>
          </div>
          {res.length > 0 && (
            <div className="mt-2 rounded-xl border border-line divide-y divide-line max-h-52 overflow-y-auto scroll-thin animate-fade-up">
              {res.map((r) => (
                <button key={r.code} onClick={() => add(r)} className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-stone-50 cursor-pointer">
                  <span className="font-mono text-[12px] font-semibold">{r.code}</span><span className="text-[13px] flex-1 truncate">{r.label}</span><Plus className="size-3.5 text-muted" />
                </button>
              ))}
            </div>
          )}
          {q && !searching && !res.length && <p className="mt-2 text-[12.5px] text-muted">No codes match "{q}".</p>}
        </div>
      )}
    </Card>
  )
}

/** "Codes linked to note sections" indicator */
export function LinkSummary({ codes, soap }: { codes: CodeSuggestion[]; soap: Record<Sec, string> }) {
  const acc = codes.filter(isAccepted)
  const linkedN = acc.filter((c) => isLinkedToNote(c, soap)).length
  return (
    <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
      <span className={cn('inline-flex items-center gap-1.5 font-medium', linkedN === acc.length && acc.length ? 'text-emerald-700' : 'text-amber-700')}>
        <Link2 className="size-4" /> {linkedN}/{acc.length} accepted codes linked to note
      </span>
      {SECS.map((s) => {
        const n = acc.filter((c) => c.section === s && isLinkedToNote(c, soap)).length
        return <span key={s} className={cn('px-1.5 h-5 inline-flex items-center rounded-md font-mono text-[11px]', n ? 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200' : 'bg-stone-100 text-stone-600')}>{s} {n}</span>
      })}
    </div>
  )
}

export function ChartTip(p: unknown) {
  const pp = p as { active?: boolean; payload?: { name: string; value: number; color: string; unit?: string }[]; label?: string }
  if (!pp.active || !pp.payload?.length) return null
  return (
    <div className="rounded-xl bg-surface shadow-pop border border-line px-3 py-2 text-[12px]">
      <div className="font-semibold mb-1">{pp.label}</div>
      {pp.payload.map((x) => <div key={x.name} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: x.color }} />{x.name}: <b className="tabular-nums">{x.value}{x.unit ?? ''}</b></div>)}
    </div>
  )
}

const StatusPill = ({ s }: { s: EncounterStatus }) => <Badge tone={ENCOUNTER_STATUS[s].tone} dot>{ENCOUNTER_STATUS[s].label}</Badge>
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d) }

// ===========================================================================
// Page
// ===========================================================================
type TabId = 'queue' | 'export' | 'codesets' | 'favourites' | 'analytics'

export default function Coding() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as TabId) || 'queue'
  const setTab = (t: TabId) => setParams((p) => { p.set('tab', t); return p }, { replace: true })
  const queue = useAsync(() => codingApi.queue())
  const summary = useAsync(() => codingApi.summary())
  const sets = useAsync(() => codingApi.codeSets())
  const [openId, setOpenId] = useState<string | null>(null)
  // A doctor codes and reviews only their own encounters.
  const { role } = useSession()
  const rows = role === 'provider' ? queue.data?.filter((e) => e.providerId === SIGNED_IN_PROVIDER) : queue.data
  const open = rows?.find((e) => e.id === openId) ?? null
  const myQueue = rows?.filter((x) => x.status === 'ai-suggested' || x.status === 'reviewed' || x.status === 'query').length
  const refresh = () => { queue.reload(); summary.reload() }
  const icdVer = sets.data?.sets.find((s) => s.id === 'icd10cm')?.version
  const s = summary.data

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence"
        title="Clinical coding"
        subtitle="AI-suggested ICD-10 and CPT codes, linked to the source note, reviewed by clinicians and exported for billing and national reporting."
        actions={<>
          {icdVer ? <Badge tone="neutral"><Database className="size-3" /> ICD-10-CM {icdVer}</Badge> : <Skeleton className="h-6 w-32" />}
          <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => setTab('export')}>Export claims</Button>
        </>}
      />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6 animate-fade-up">
        {!s ? Array.from({ length: 4 }).map((_, i) => <Card key={i} className="p-5 space-y-3"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-7 w-1/3" /></Card>) : <>
          <Stat label="Awaiting coding" value={role === 'provider' ? myQueue ?? 0 : s.queue} icon={<Tags />} hint={role === 'provider' ? 'of your encounters' : 'encounters in queue'} />
          <Stat label="AI code accuracy" value={`${(s.aiAccuracy * 100).toFixed(1)}%`} icon={<Sparkles />} tone="ai" delta={{ value: '2.3 pts', up: true }} hint="vs last month" />
          <Stat label="Median time to code" value={`${s.medianHours} h`} icon={<Clock />} tone="success" delta={{ value: '71%', up: false, good: true }} hint="vs manual baseline" />
          <Stat label="Ready to export" value={s.readyToExport} icon={<Download />} tone="warning" hint={`${money(s.denialRiskValue)} at denial risk`} />
        </>}
      </div>

      <Tabs<TabId> className="mb-6" value={tab} onChange={setTab} tabs={[
        { id: 'queue', label: 'Coding queue', count: role === 'provider' ? myQueue : s?.queue },
        { id: 'export', label: 'Export' },
        { id: 'codesets', label: 'Code sets' },
        { id: 'favourites', label: 'Favourites' },
        { id: 'analytics', label: 'Analytics' },
      ]} />

      {tab === 'queue' && <QueueTab rows={rows} loading={queue.loading} onOpen={setOpenId} />}
      {tab === 'export' && <ExportTab onExported={refresh} />}
      {tab === 'codesets' && <CodeSetsTab data={sets.data} loading={sets.loading} onUpdated={(d) => sets.setData(d)} />}
      {tab === 'favourites' && <FavouritesTab />}
      {tab === 'analytics' && <AnalyticsTab onOpen={(id) => { setTab('queue'); setOpenId(id) }} />}

      <Mounted value={open}>{(open, isOpen) => <EncounterDrawer open={isOpen} key={open.id} enc={open} onClose={() => setOpenId(null)} onSaved={(e) => { queue.setData((l) => l?.map((x) => (x.id === e.id ? e : x))); summary.reload() }} />}</Mounted>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Queue
// ---------------------------------------------------------------------------
function QueueTab({ rows, loading, onOpen }: { rows?: Encounter[]; loading: boolean; onOpen: (id: string) => void }) {
  const { role } = useSession()
  const admin = role === 'admin'
  const [filter, setFilter] = useState<'all' | EncounterStatus>('all')
  const [q, setQ] = useState('')
  const list = useMemo(() => (rows ?? []).filter((e) => (filter === 'all' || e.status === filter) &&
    (!q || (patientOf(e.patientId).name + e.id + providerName(e.providerId) + e.codes.map((c) => c.code).join(' ')).toLowerCase().includes(q.toLowerCase()))), [rows, filter, q])
  const count = (f: 'all' | EncounterStatus) => (rows ?? []).filter((e) => f === 'all' || e.status === f).length
  const head = ['Encounter', 'Date', 'Provider', 'Codes', 'AI confidence', 'Status', ...(admin ? ['Charge'] : []), '']
  return (
    <Card className="overflow-hidden animate-fade-up">
      <div className="flex flex-col xl:flex-row xl:items-center gap-3 p-5 pb-4">
        <div className="overflow-x-auto scroll-thin -mx-1 px-1">
          <Segmented value={filter} onChange={setFilter} options={(['all', 'ai-suggested', 'reviewed', 'query', 'coded', 'exported'] as const).map((f) => ({ id: f, label: <>{f === 'all' ? 'All' : ENCOUNTER_STATUS[f].label}<span className="text-[11px] text-muted tabular-nums">{count(f)}</span></> }))} />
        </div>
        <div className="flex-1" />
        <Input icon={<Search />} placeholder="Patient, encounter, code…" value={q} onChange={(e) => setQ(e.target.value)} className="xl:w-64" />
      </div>
      {loading ? <SkeletonRows rows={7} /> : !list.length ? (
        <EmptyState icon={<Tags />} title="Nothing in this view" body="No encounters match the current filters." action={<Button variant="secondary" onClick={() => { setFilter('all'); setQ('') }}>Reset filters</Button>} />
      ) : (
        <Table head={head}>
          {list.map((e) => {
            const p = patientOf(e.patientId)
            const acc = e.codes.filter((c) => c.status !== 'rejected')
            const charge = e.codes.filter((c) => c.kind === 'cpt' && isAccepted(c)).reduce((s, c) => s + cptFee(c.code), 0)
            return (
              <tr key={e.id} onClick={() => onOpen(e.id)} className="cursor-pointer hover:bg-stone-50/70 transition">
                <Td><div className="flex items-center gap-2.5 min-w-[190px]"><Avatar name={p.name} size={32} /><div><div className="text-[13.5px] font-medium whitespace-nowrap">{p.name}</div><div className="text-[11.5px] text-muted font-mono">{e.id} · {e.mode}</div></div></div></Td>
                <Td className="whitespace-nowrap"><div className="text-[13px]">{fmtDate(e.date, { day: 'numeric', month: 'short' })}</div><div className="text-[11.5px] text-muted">{fmtTime(e.date)}</div></Td>
                <Td><div className="text-[13px] whitespace-nowrap">{providerName(e.providerId)}</div><div className="text-[11.5px] text-muted">{e.specialty}</div></Td>
                <Td><div className="flex flex-wrap gap-1 min-w-[170px] max-w-[240px]">{acc.slice(0, 4).map((c) => <span key={c.code} className={cn('font-mono text-[11.5px] px-1.5 py-0.5 rounded', c.kind === 'icd' ? 'bg-brand-50 text-brand-700' : 'bg-stone-100 text-stone-700')}>{c.code}</span>)}{acc.length > 4 && <span className="text-[11.5px] text-muted px-1">+{acc.length - 4}</span>}</div></Td>
                <Td><Confidence value={e.accuracy} /></Td>
                <Td><StatusPill s={e.status} /></Td>
                {admin && <Td className="tabular-nums whitespace-nowrap text-[13px]">{money(charge)}</Td>}
                <Td><ChevronRight className="size-4 text-muted" /></Td>
              </tr>
            )
          })}
        </Table>
      )}
    </Card>
  )
}

function EncounterDrawer({ open, enc, onClose, onSaved }: { open: boolean; enc: Encounter; onClose: () => void; onSaved: (e: Encounter) => void }) {
  const toast = useToast()
  const { role } = useSession()
  const [codes, setCodes] = useState<CodeSuggestion[]>(enc.codes)
  const [focus, setFocus] = useState<string | null>(null)
  const [busy, setBusy] = useState<'save' | 'code' | 'query' | null>(null)
  const [queryOpen, setQueryOpen] = useState(false)
  const [queryText, setQueryText] = useState('')
  const p = patientOf(enc.patientId)
  const locked = enc.status === 'exported'
  const pending = codes.filter((c) => c.status === 'pending').length
  const spansFor = (sec: Sec) => codes.filter((c) => c.status !== 'rejected' && c.section === sec).flatMap((c) => c.evidence.map((t) => ({ text: t, code: c.code, strong: focus === c.code })))
  const dirty = JSON.stringify(codes) !== JSON.stringify(enc.codes)

  const save = async (status?: EncounterStatus) => {
    setBusy(status === 'coded' ? 'code' : 'save')
    const r = await codingApi.saveCodes(enc.id, codes, status)
    setBusy(null)
    onSaved(r)
    toast.success(status === 'coded' ? `${enc.id} marked coded · ready for export` : 'Coding draft saved')
    if (status === 'coded') onClose()
  }

  return (
    <Drawer open={open} onClose={onClose} width={1120} title={<span className="flex items-center gap-2 flex-wrap">{p.name} <span className="font-mono text-[13px] font-normal text-muted">{enc.id}</span></span>}
      subtitle={`${fmtDate(enc.date)} · ${fmtTime(enc.date)} · ${enc.service} · ${providerName(enc.providerId)}`}
      footer={locked ? <><span className="mr-auto text-[12.5px] text-muted inline-flex items-center gap-1.5"><Lock className="size-3.5" /> Exported — corrections create a replacement claim</span><Button onClick={onClose}>Close</Button></> : <>
        <Button variant="ghost" className="mr-auto" icon={<MessageSquareWarning className="size-4" />} onClick={() => setQueryOpen(true)}><span className="hidden sm:inline">Query provider</span><span className="sm:hidden">Query</span></Button>
        <Button variant="secondary" loading={busy === 'save'} disabled={!dirty} icon={<Save className="size-4" />} onClick={() => save(enc.status === 'ai-suggested' ? 'reviewed' : undefined)}>Save</Button>
        <Button loading={busy === 'code'} disabled={pending > 0} icon={<CheckCircle2 className="size-4" />} onClick={() => save('coded')}>{pending ? `${pending} to review` : 'Mark coded'}</Button>
      </>}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill s={enc.status} />
          <Badge>{enc.mode}</Badge>
          <Badge tone="neutral">{enc.payer}</Badge>
          <AIBadge>{enc.model}</AIBadge>
          {enc.codedBy && <span className="text-[12px] text-muted">Coded by {enc.codedBy} · {ago(enc.codedAt!)}</span>}
        </div>
        {enc.status === 'query' && enc.query && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
            <MessageSquareWarning className="size-5 text-amber-700 shrink-0" />
            <div className="flex-1 text-[13px] text-amber-900"><span className="font-semibold">Open provider query · </span>{enc.query}</div>
            {role === 'provider' && <Button size="sm" variant="secondary" onClick={() => { setCodes((l) => l.map((c) => (c.code === 'J96.01' ? { ...c, status: 'accepted' } : c))); toast.success('Query answered — documentation addendum recorded') }}>Answer: confirmed</Button>}
          </div>
        )}
        <div className="rounded-xl bg-stone-50 border border-line px-4 py-3"><LinkSummary codes={codes} soap={enc.soap} /></div>

        <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between"><h4 className="text-[13px] font-semibold flex items-center gap-1.5"><FileText className="size-4 text-brand" /> Signed SOAP note</h4><span className="text-[11.5px] text-muted">Click a highlight to see its code</span></div>
            {SECS.map((k) => {
              const linkedCodes = codes.filter((c) => isAccepted(c) && c.section === k && isLinkedToNote(c, enc.soap))
              const hot = focus && codes.find((c) => c.code === focus)?.section === k
              return (
                <Card key={k} className={cn('p-4 transition', hot && 'ring-2 ring-ai/40')}>
                  <div className="flex items-center gap-2.5 mb-2">
                    <span className="size-7 rounded-lg grid place-items-center font-display font-semibold text-[14px] bg-brand-50 text-brand-700">{k}</span>
                    <span className="font-semibold text-[14px] flex-1">{SEC_LABEL[k]}</span>
                    <div className="flex flex-wrap justify-end gap-1">{linkedCodes.map((c) => <button key={c.code} onClick={() => setFocus(focus === c.code ? null : c.code)} className={cn('font-mono text-[11px] px-1.5 py-0.5 rounded cursor-pointer', focus === c.code ? 'bg-ai text-white' : 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200')}>{c.code}</button>)}</div>
                  </div>
                  <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap text-ink/90"><Highlighted text={enc.soap[k]} spans={spansFor(k)} onPick={setFocus} /></p>
                </Card>
              )
            })}
          </div>
          <div className="space-y-4">
            <CodePanel kind="icd" codes={codes} onCodes={setCodes} soap={enc.soap} focus={focus} setFocus={setFocus} readOnly={locked} model={enc.model} />
            <CodePanel kind="cpt" codes={codes} onCodes={setCodes} soap={enc.soap} focus={focus} setFocus={setFocus} readOnly={locked} model={enc.model} />
            <HumanReviewNote />
          </div>
        </div>
      </div>
      <Modal open={queryOpen} onClose={() => setQueryOpen(false)} title="Query provider" subtitle={`Sent to ${providerName(enc.providerId)} in their task inbox. Claim is held until answered.`}
        footer={<><Button variant="ghost" onClick={() => setQueryOpen(false)}>Cancel</Button><Button loading={busy === 'query'} disabled={queryText.trim().length < 8} icon={<MessageSquareWarning className="size-4" />}
          onClick={async () => { setBusy('query'); const r = await codingApi.raiseQuery(enc.id, queryText.trim()); setBusy(null); setQueryOpen(false); onSaved(r); toast.success('Query sent to provider') }}>Send query</Button></>}>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {['Please specify laterality.', 'Is the diagnosis confirmed or still suspected?', 'Please document time spent / MDM complexity.', 'Was the service performed today or only ordered?'].map((t) => <button key={t} onClick={() => setQueryText(t)} className="text-[12px] h-7 px-2.5 rounded-lg border border-line hover:bg-stone-50 cursor-pointer">{t}</button>)}
        </div>
        <Textarea value={queryText} onChange={(e) => setQueryText(e.target.value)} placeholder="Describe what needs clarification…" />
      </Modal>
    </Drawer>
  )
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------
const FORMATS: { id: ExportFormat; label: string; sub: string; icon: ReactNode; ext: string }[] = [
  { id: 'csv', label: 'CSV', sub: 'Finance & reporting spreadsheets', icon: <FileSpreadsheet className="size-4" />, ext: 'csv' },
  { id: 'x12', label: 'X12 837P', sub: 'Professional claim to clearinghouse', icon: <FileText className="size-4" />, ext: '837' },
  { id: 'fhir', label: 'FHIR Claim JSON', sub: 'R4 Bundle for HMIS / insurers', icon: <FileJson className="size-4" />, ext: 'json' },
]
interface ClaimLine { enc: Encounter; icd: CodeSuggestion[]; cpt: CodeSuggestion[]; total: number }
const toClaims = (rows: Encounter[]): ClaimLine[] => rows.map((enc) => {
  const icd = enc.codes.filter((c) => c.kind === 'icd' && isAccepted(c))
  const cpt = enc.codes.filter((c) => c.kind === 'cpt' && isAccepted(c))
  return { enc, icd, cpt, total: cpt.reduce((s, c) => s + cptFee(c.code), 0) }
})
const modifierFor = (e: Encounter, code: string) => (e.mode === 'Video' && /^992/.test(code) ? '95' : '')

function buildFile(format: ExportFormat, claims: ClaimLine[], provenance: boolean) {
  const stamp = new Date()
  const d8 = (iso: string) => iso.slice(0, 10).replace(/-/g, '')
  if (format === 'csv') {
    const head = ['claim_id', 'encounter_id', 'date_of_service', 'patient_mrn', 'patient_name', 'rendering_provider', 'specialty', 'place_of_service', 'icd10_primary', 'icd10_secondary', 'cpt', 'modifier', 'units', 'charge_npr', 'payer', ...(provenance ? ['code_source', 'ai_model', 'ai_confidence'] : [])]
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const lines = claims.flatMap((c, i) => c.cpt.map((p) => [
      `CLM-${c.enc.id.slice(4)}-${i + 1}`, c.enc.id, c.enc.date.slice(0, 10), patientOf(c.enc.patientId).mrn, patientOf(c.enc.patientId).name, providerName(c.enc.providerId), c.enc.specialty,
      c.enc.mode === 'Video' ? '10' : '11', c.icd[0]?.code ?? '', c.icd.slice(1).map((x) => x.code).join(' '), p.code, modifierFor(c.enc, p.code), 1, cptFee(p.code), c.enc.payer,
      ...(provenance ? [p.source === 'ai' ? (p.status === 'modified' ? 'ai-modified' : 'ai-accepted') : p.source, c.enc.model, p.confidence ?? ''] : []),
    ].map(esc).join(',')))
    return { content: [head.join(','), ...lines].join('\n'), mime: 'text/csv;charset=utf-8' }
  }
  if (format === 'fhir') {
    const bundle = {
      resourceType: 'Bundle', type: 'collection', timestamp: stamp.toISOString(), meta: { source: 'Meridian Multispeciality Hospital · Second Option Health' },
      entry: claims.map((c) => ({
        fullUrl: `urn:uuid:claim-${c.enc.id.toLowerCase()}`,
        resource: {
          resourceType: 'Claim', id: c.enc.id, status: 'active', use: 'claim', created: stamp.toISOString(),
          type: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/claim-type', code: 'professional' }] },
          patient: { reference: `Patient/${patientOf(c.enc.patientId).mrn}`, display: patientOf(c.enc.patientId).name },
          provider: { display: providerName(c.enc.providerId) }, priority: { coding: [{ code: 'normal' }] },
          insurance: [{ sequence: 1, focal: true, coverage: { display: c.enc.payer } }],
          diagnosis: c.icd.map((d, i) => ({ sequence: i + 1, diagnosisCodeableConcept: { coding: [{ system: 'http://hl7.org/fhir/sid/icd-10-cm', code: d.code, display: d.label }] } })),
          item: c.cpt.map((p, i) => ({
            sequence: i + 1, diagnosisSequence: c.icd.map((_, k) => k + 1).slice(0, 4), servicedDate: c.enc.date.slice(0, 10),
            productOrService: { coding: [{ system: 'http://www.ama-assn.org/go/cpt', code: p.code, display: p.label }] },
            ...(modifierFor(c.enc, p.code) ? { modifier: [{ coding: [{ code: modifierFor(c.enc, p.code) }] }] } : {}),
            unitPrice: { value: cptFee(p.code), currency: 'NPR' }, net: { value: cptFee(p.code), currency: 'NPR' },
          })),
          total: { value: c.total, currency: 'NPR' },
          ...(provenance ? { extension: [{ url: 'https://soh.health/fhir/ai-provenance', valueString: `${c.enc.model}; clinician-reviewed` }] } : {}),
        },
      })),
    }
    return { content: JSON.stringify(bundle, null, 2), mime: 'application/fhir+json' }
  }
  const t = `${stamp.toISOString().slice(2, 10).replace(/-/g, '')}*${stamp.toISOString().slice(11, 16).replace(':', '')}`
  const segs: string[] = [
    `ISA*00*          *00*          *ZZ*MERIDIAN       *ZZ*NHICLEARING    *${t}*^*00501*000000123*0*P*:`,
    `GS*HC*MERIDIAN*NHICLEARING*${d8(stamp.toISOString())}*${stamp.toISOString().slice(11, 16).replace(':', '')}*123*X*005010X222A1`,
    'ST*837*0001*005010X222A1', `BHT*0019*00*${Date.now().toString().slice(-8)}*${d8(stamp.toISOString())}*${stamp.toISOString().slice(11, 16).replace(':', '')}*CH`,
    'NM1*41*2*MERIDIAN MULTISPECIALITY HOSPITAL*****46*MER001', 'HL*1**20*1', 'NM1*85*2*MERIDIAN MULTISPECIALITY HOSPITAL*****XX*1407263511',
  ]
  claims.forEach((c, i) => {
    const pt = patientOf(c.enc.patientId)
    const [first, ...rest] = pt.name.split(' ')
    segs.push(`HL*${i + 2}*1*22*0`, `NM1*IL*1*${rest.join(' ').toUpperCase()}*${first.toUpperCase()}****MI*${pt.mrn}`, `CLM*${c.enc.id}*${c.total}***${c.enc.mode === 'Video' ? '10' : '11'}:B:1*Y*A*Y*Y`,
      `HI*${c.icd.map((d, k) => `${k ? 'ABF' : 'ABK'}:${d.code.replace('.', '')}`).join('*')}`, `NM1*82*1*${providerName(c.enc.providerId).replace('Dr. ', '').toUpperCase().split(' ').reverse().join('*')}****XX*NMC10482`)
    c.cpt.forEach((p, k) => { const m = modifierFor(c.enc, p.code); segs.push(`LX*${k + 1}`, `SV1*HC:${p.code}${m ? ':' + m : ''}*${cptFee(p.code)}*UN*1***1`, `DTP*472*D8*${d8(c.enc.date)}`) })
  })
  segs.push(`SE*${segs.length - 1}*0001`, 'GE*1*123', 'IEA*1*000000123')
  return { content: segs.map((s) => s + '~').join('\n'), mime: 'text/plain;charset=utf-8' }
}

function ExportTab({ onExported }: { onExported: () => void }) {
  const toast = useToast()
  const { role } = useSession()
  const [preset, setPreset] = useState<'7' | '30' | 'mtd' | 'custom'>('7')
  const [from, setFrom] = useState(daysAgo(7))
  const [to, setTo] = useState(daysAgo(0))
  const [format, setFormat] = useState<ExportFormat>('csv')
  const [providerId, setProviderId] = useState(role === 'provider' ? SIGNED_IN_PROVIDER : '')
  const [statuses, setStatuses] = useState<EncounterStatus[]>(['coded', 'reviewed'])
  const [provenance, setProvenance] = useState(true)
  const [busy, setBusy] = useState(false)
  const preview = useAsync(() => codingApi.exportPreview({ from, to, providerId, statuses }), [from, to, providerId, statuses.join()])
  const history = useAsync(() => codingApi.exports())
  const claims = useMemo(() => toClaims(preview.data ?? []), [preview.data])
  const lines = claims.reduce((s, c) => s + c.cpt.length, 0)
  const total = claims.reduce((s, c) => s + c.total, 0)
  const setRange = (p: typeof preset) => {
    setPreset(p)
    if (p === '7') { setFrom(daysAgo(7)); setTo(daysAgo(0)) }
    if (p === '30') { setFrom(daysAgo(30)); setTo(daysAgo(0)) }
    if (p === 'mtd') { const d = new Date(); d.setDate(1); setFrom(ymd(d)); setTo(daysAgo(0)) }
  }
  const toggleStatus = (s: EncounterStatus, v: boolean) => setStatuses((l) => (v ? [...l, s] : l.filter((x) => x !== s)))
  const fmt = FORMATS.find((f) => f.id === format)!

  const doExport = async () => {
    setBusy(true)
    const { content, mime } = buildFile(format, claims, provenance)
    const url = URL.createObjectURL(new Blob([content], { type: mime }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${brandSlug()}-claims-${from}_to_${to}.${fmt.ext}`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    await codingApi.runExport(claims.map((c) => c.enc.id), format, total, lines, preset === 'custom' ? `${from} → ${to}` : preset === 'mtd' ? 'Month to date' : `Last ${preset} days`, ROLE_USER[role ?? 'provider'].name)
    setBusy(false)
    history.reload()
    preview.reload()
    onExported()
    toast.success(`Exported ${claims.length} claims (${fmt.label}) — logged to the audit trail`)
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="grid grid-cols-1 xl:grid-cols-[400px_1fr] gap-6">
        <Card className="p-5 space-y-5 self-start">
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-1.5">Date of service</div>
            <div className="overflow-x-auto scroll-thin"><Segmented value={preset} onChange={setRange} options={[{ id: '7', label: '7 days' }, { id: '30', label: '30 days' }, { id: 'mtd', label: 'Month' }, { id: 'custom', label: 'Custom' }]} /></div>
            <div className="grid grid-cols-2 gap-2 mt-2.5">
              <Input type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPreset('custom') }} aria-label="From" />
              <Input type="date" value={to} min={from} onChange={(e) => { setTo(e.target.value); setPreset('custom') }} aria-label="To" />
            </div>
          </div>
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-1.5">Format</div>
            <div className="space-y-2">
              {FORMATS.map((f) => (
                <button key={f.id} onClick={() => setFormat(f.id)} className={cn('w-full flex items-center gap-3 p-3 rounded-xl border text-left transition cursor-pointer', format === f.id ? 'border-brand bg-brand-50/50 ring-4 ring-brand/10' : 'border-line hover:border-stone-300')}>
                  <span className={cn('size-8 rounded-lg grid place-items-center', format === f.id ? 'bg-brand text-white' : 'bg-stone-100 text-ink/70')}>{f.icon}</span>
                  <span className="flex-1 min-w-0"><span className="block text-[13.5px] font-medium">{f.label}</span><span className="block text-[12px] text-muted">{f.sub}</span></span>
                  {format === f.id && <CheckCircle2 className="size-4 text-brand" />}
                </button>
              ))}
            </div>
          </div>
          <Field label="Rendering provider">
            <Select value={providerId} onChange={(e) => setProviderId(e.target.value)} disabled={role === 'provider'}>
              {role !== 'provider' && <option value="">All providers</option>}
              {PROVIDERS.filter((p) => role !== 'provider' || p.id === SIGNED_IN_PROVIDER).map((p) => <option key={p.id} value={p.id}>{p.name} — {p.department}</option>)}
            </Select>
          </Field>
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-2 flex items-center gap-1.5"><Filter className="size-3.5" /> Include encounters</div>
            <div className="space-y-2">
              <Checkbox checked={statuses.includes('coded')} onChange={(v) => toggleStatus('coded', v)} label="Coded (finalised)" />
              <Checkbox checked={statuses.includes('reviewed')} onChange={(v) => toggleStatus('reviewed', v)} label="Provider reviewed" />
              <Checkbox checked={statuses.includes('exported')} onChange={(v) => toggleStatus('exported', v)} label="Previously exported (re-send)" />
            </div>
          </div>
          <Toggle checked={provenance} onChange={setProvenance} label="AI provenance columns" description="Code source, model version and confidence for audit" />
        </Card>

        <Card className="overflow-hidden self-start">
          <CardHeader icon={<FileSpreadsheet />} title="Preview" subtitle={`${claims.length} claims · ${lines} service lines · ${money(total)}`}
            action={<Button loading={busy} disabled={!claims.length || !lines} icon={<Download className="size-4" />} onClick={doExport}>Export {fmt.label}</Button>} />
          {preview.loading ? <SkeletonRows rows={5} /> : !claims.length ? (
            <EmptyState icon={<Filter />} title="No claims in range" body="Widen the date range or include more encounter statuses." action={<Button variant="secondary" onClick={() => setRange('30')}>Last 30 days</Button>} />
          ) : (
            <Table head={['Claim', 'DOS', 'Patient', 'ICD-10', 'CPT', 'Charge']}>
              {claims.map((c) => (
                <tr key={c.enc.id}>
                  <Td className="font-mono text-[12.5px] whitespace-nowrap">{c.enc.id}<div className="font-sans"><StatusPill s={c.enc.status} /></div></Td>
                  <Td className="whitespace-nowrap text-[13px]">{fmtDate(c.enc.date, { day: 'numeric', month: 'short' })}</Td>
                  <Td><div className="text-[13px] font-medium whitespace-nowrap">{patientOf(c.enc.patientId).name}</div><div className="text-[11.5px] text-muted whitespace-nowrap">{providerName(c.enc.providerId)}</div></Td>
                  <Td><div className="flex flex-wrap gap-1 min-w-[140px]">{c.icd.map((d, i) => <span key={d.code} className={cn('font-mono text-[11.5px] px-1.5 py-0.5 rounded', i ? 'bg-stone-100' : 'bg-brand-50 text-brand-700 font-semibold')}>{d.code}</span>)}</div></Td>
                  <Td><div className="flex flex-wrap gap-1 min-w-[120px]">{c.cpt.map((p) => <span key={p.code} className="font-mono text-[11.5px] px-1.5 py-0.5 rounded bg-stone-100">{p.code}{modifierFor(c.enc, p.code) && `-${modifierFor(c.enc, p.code)}`}</span>)}</div></Td>
                  <Td className="tabular-nums whitespace-nowrap text-[13px] font-medium">{money(c.total)}</Td>
                </tr>
              ))}
            </Table>
          )}
          <div className="px-5 py-3 border-t border-line text-[12px] text-muted flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-emerald-600" /> Only clinician-accepted codes are exported. Every export is recorded in the audit trail.</div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader icon={<History />} title="Export history" subtitle="Manual and scheduled exports, with clearinghouse acknowledgements" />
        {history.loading ? <SkeletonRows rows={4} /> : (
          <Table head={['Export', 'When', 'By', 'Format', 'Claims', 'Total', 'Destination', 'Status']}>
            {history.data?.map((h) => (
              <tr key={h.id}>
                <Td className="font-mono text-[12.5px] whitespace-nowrap">{h.id}</Td>
                <Td className="whitespace-nowrap"><div className="text-[13px]">{fmtDate(h.at, { day: 'numeric', month: 'short' })} · {fmtTime(h.at)}</div><div className="text-[11.5px] text-muted">{h.range}</div></Td>
                <Td className="text-[13px] whitespace-nowrap">{h.by}</Td>
                <Td><Badge>{FORMATS.find((f) => f.id === h.format)?.label}</Badge></Td>
                <Td className="tabular-nums text-[13px]">{h.claims} <span className="text-muted">· {h.lines} lines</span></Td>
                <Td className="tabular-nums text-[13px] whitespace-nowrap">{money(h.total)}</Td>
                <Td className="text-[13px] text-muted min-w-[180px]">{h.destination}</Td>
                <Td>{h.status === 'acknowledged' ? <Badge tone="success" dot>Acknowledged</Badge> : h.status === 'rejected' ? <Badge tone="danger" dot>2 rejected</Badge> : <Badge tone="brand" dot>Delivered</Badge>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Code sets
// ---------------------------------------------------------------------------
type SetsData = Awaited<ReturnType<typeof codingApi.codeSets>>
const UPDATE_STEPS = ['Verify package signatures (CMS · AMA)', 'Snapshot current code sets for rollback', 'Load 312 new · 148 revised · 41 retired codes', 'Remap favourites & template coding hints', 'Re-index search & AI coder vocabulary', 'Notify providers and coders']

function CodeSetsTab({ data, loading, onUpdated }: { data?: SetsData; loading: boolean; onUpdated: (d: SetsData) => void }) {
  const toast = useToast()
  const { role } = useSession()
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState(-1)
  const [done, setDone] = useState(false)
  if (loading || !data) return <div className="grid grid-cols-1 md:grid-cols-3 gap-4">{Array.from({ length: 3 }).map((_, i) => <Card key={i} className="p-5 space-y-3"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-8 w-1/3" /><Skeleton className="h-3 w-full" /></Card>)}</div>
  const u = data.update
  const run = async () => {
    setDone(false)
    for (let i = 0; i < UPDATE_STEPS.length; i++) { setStep(i); await codingApi.applyUpdateStep(i) }
    const r = await codingApi.finishUpdate(ROLE_USER[role ?? 'provider'].name)
    setStep(UPDATE_STEPS.length)
    setDone(true)
    onUpdated(r)
    toast.success('Code sets updated to ICD-10-CM FY2027 & CPT 2027')
  }
  const changeTone = { added: 'success', revised: 'warning', deleted: 'danger' } as const

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {data.sets.map((s) => (
          <Card key={s.id} className="p-5">
            <div className="flex items-start justify-between">
              <span className="size-10 rounded-xl bg-brand-50 text-brand grid place-items-center"><BookMarked className="size-5" /></span>
              <Badge tone="success" dot>Active</Badge>
            </div>
            <div className="mt-4 text-[13px] text-muted">{s.name}</div>
            <div className="font-display text-[30px] leading-none font-semibold mt-1">{s.version}</div>
            <div className="mt-3 text-[12.5px] text-muted">{s.use}</div>
            <div className="mt-3 pt-3 border-t border-line flex justify-between text-[12px] text-muted"><span>{s.codes.toLocaleString()} codes · {s.source}</span><span>Effective {fmtDate(s.effective, { day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
          </Card>
        ))}
      </div>

      {!data.updateApplied ? (
        <div className="rounded-2xl bg-panel text-white relative overflow-hidden">
          <div className="absolute inset-0 grain opacity-90" />
          <div className="relative p-6 md:p-8 grid lg:grid-cols-[1.3fr_1fr] gap-6 items-center">
            <div>
              <Badge tone="dark" className="bg-white/10 ring-white/15"><RefreshCw className="size-3" /> Annual update available</Badge>
              <h3 className="font-display text-[28px] leading-tight mt-3">{u.title}</h3>
              <p className="text-white/65 text-[14px] mt-2 max-w-xl">Published {fmtDate(u.published)} · recommended adoption by {fmtDate(u.recommendedBy)}. Applies organisation-wide with automatic rollback snapshot; AI coder vocabulary is retrained on the new set.</p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button variant="secondary" icon={<GitCompareArrows className="size-4" />} onClick={() => { setOpen(true); setStep(-1); setDone(false) }}>Review & apply update</Button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {([['Added', u.diff.added, 'text-emerald-300'], ['Revised', u.diff.revised, 'text-amber-300'], ['Retired', u.diff.deleted, 'text-rose-300']] as const).map(([l, v, c]) => (
                <div key={l} className="rounded-xl bg-white/[0.06] ring-1 ring-white/10 p-4 text-center">
                  <div className={cn('font-display text-[30px] leading-none font-semibold tabular-nums', c)}>{v}</div>
                  <div className="text-[12px] text-white/55 mt-1.5">{l}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <Card className="p-5 flex flex-col sm:flex-row sm:items-center gap-4">
          <span className="size-11 rounded-xl bg-emerald-50 text-emerald-600 grid place-items-center shrink-0"><CheckCircle2 className="size-6" /></span>
          <div className="flex-1"><div className="font-semibold">You're on the latest code sets</div><div className="text-[13px] text-muted">ICD-10-CM FY2027 and CPT 2027 are active. Rollback snapshot retained for 90 days.</div></div>
          <Badge tone="success" dot>Up to date</Badge>
        </Card>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1.4fr_1fr] gap-6">
        <Card className="overflow-hidden">
          <CardHeader icon={<GitCompareArrows />} title="What changes" subtitle="Highlights relevant to your organisation's coding history" />
          <Table head={['Change', 'Code', 'Description', 'Set']}>
            {u.examples.map((x) => (
              <tr key={x.code + x.change}>
                <Td><Badge tone={changeTone[x.change]}>{x.change === 'deleted' ? 'Retired' : x.change[0].toUpperCase() + x.change.slice(1)}</Badge></Td>
                <Td className="font-mono text-[12.5px] font-semibold whitespace-nowrap">{x.code}</Td>
                <Td className="text-[13px] min-w-[240px]">{x.label}</Td>
                <Td className="text-[12.5px] text-muted whitespace-nowrap">{x.set}</Td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card>
          <CardHeader icon={<AlertTriangle />} title="Impact analysis" subtitle="Computed against favourites, templates and open encounters" />
          <div className="px-5 pb-5 space-y-4">
            <div>
              <div className="text-[11.5px] uppercase tracking-wider font-semibold text-muted mb-2">Favourites affected · {u.impact.favourites.length}</div>
              <div className="space-y-2">{u.impact.favourites.map((f) => (
                <div key={f.code} className="flex items-start gap-2.5 text-[13px]"><span className="font-mono text-[12px] font-semibold px-1.5 py-0.5 rounded bg-stone-100 shrink-0">{f.code}</span><div className="min-w-0 flex-1"><div>{f.where}</div><div className="text-[12px] text-muted">{f.action}</div></div></div>
              ))}</div>
            </div>
            <div>
              <div className="text-[11.5px] uppercase tracking-wider font-semibold text-muted mb-2">Templates affected · {u.impact.templates.length}</div>
              {u.impact.templates.map((t) => <div key={t.name} className="flex items-center justify-between gap-2 text-[13px] py-1"><span>{t.name} <span className="text-muted">· {t.specialty}</span></span><span className="text-[12px] text-muted text-right">{t.action}</span></div>)}
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[12.5px] text-amber-900">{u.impact.openEncounters} open encounters will keep the code set in force on their date of service.</div>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader icon={<History />} title="Update history" />
        <Table head={['Version', 'Applied', 'By', 'Added', 'Revised', 'Retired', 'Duration']}>
          {data.history.map((h) => (
            <tr key={h.version + h.appliedAt}>
              <Td className="font-medium text-[13px] min-w-[220px]">{h.version}</Td>
              <Td className="text-[13px] whitespace-nowrap">{fmtDate(h.appliedAt)}</Td>
              <Td className="text-[13px] whitespace-nowrap">{h.by}</Td>
              <Td className="tabular-nums text-emerald-700">+{h.added.toLocaleString()}</Td>
              <Td className="tabular-nums text-amber-700">{h.revised}</Td>
              <Td className="tabular-nums text-rose-700">−{h.deleted}</Td>
              <Td className="tabular-nums text-muted">{h.duration}</Td>
            </tr>
          ))}
        </Table>
      </Card>

      <Modal open={open} onClose={() => step >= 0 && !done ? undefined : setOpen(false)} title={done ? 'Update applied' : 'Apply annual code set update'} subtitle={done ? 'All providers now code against ICD-10-CM FY2027 and CPT 2027.' : u.title}
        footer={done ? <Button onClick={() => setOpen(false)}>Done</Button> : <><Button variant="ghost" disabled={step >= 0} onClick={() => setOpen(false)}>Cancel</Button><Button loading={step >= 0} icon={<RefreshCw className="size-4" />} onClick={run}>{step >= 0 ? 'Applying…' : 'Apply update'}</Button></>}>
        <div className="space-y-1">
          {UPDATE_STEPS.map((s, i) => {
            const st = i < step || done ? 'done' : i === step ? 'active' : 'todo'
            return (
              <div key={s} className={cn('flex items-center gap-3 px-3 py-2.5 rounded-xl', st === 'active' && 'bg-brand-50/60')}>
                <span className={cn('size-7 rounded-full grid place-items-center shrink-0', st === 'done' ? 'bg-emerald-500 text-white' : st === 'active' ? 'ring-2 ring-brand text-brand bg-surface' : 'bg-stone-100 text-stone-400')}>
                  {st === 'done' ? <Check className="size-4" /> : st === 'active' ? <Loader2 className="size-4 animate-spin" /> : <span className="text-[11px] font-semibold">{i + 1}</span>}
                </span>
                <span className={cn('text-[13.5px]', st === 'todo' && 'text-muted')}>{s}</span>
              </div>
            )
          })}
        </div>
        {!done && step < 0 && <p className="mt-4 text-[12.5px] text-muted">Takes under a minute. Coding is not interrupted — in-flight encounters continue on the current set until saved.</p>}
        {done && <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-[13px] text-emerald-900 flex items-center gap-2"><CheckCircle2 className="size-4" /> 3 favourites remapped · 2 templates updated · rollback snapshot saved</div>}
      </Modal>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Favourites
// ---------------------------------------------------------------------------
const AI_FAV_SUGGESTIONS: { code: string; label: string; kind: CodeKind; why: string }[] = [
  { code: 'R07.89', label: 'Other chest pain', kind: 'icd', why: 'Coded 38× by you in 90 days' },
  { code: 'Z82.49', label: 'Family history of ischemic heart disease', kind: 'icd', why: 'Frequently added manually' },
  { code: '93306', label: 'Echocardiography, transthoracic, complete with Doppler', kind: 'cpt', why: 'Ordered in 41% of new chest-pain visits' },
]

function FavouritesTab() {
  const toast = useToast()
  const { role } = useSession()
  const data = useAsync(() => codingApi.favourites())
  const [scope, setScope] = useState<'org' | 'mine'>('mine')
  const [spec, setSpec] = useState('Cardiology')
  const [kind, setKind] = useState<'all' | CodeKind>('all')
  const [q, setQ] = useState('')
  const [res, setRes] = useState<{ code: string; label: string; kind: CodeKind }[]>([])
  const canEdit = scope === 'mine' || role === 'admin'
  const list = data.data?.[scope][spec] ?? []
  const shown = list.filter((f) => kind === 'all' || f.kind === kind)
  const max = Math.max(1, ...list.map((f) => f.uses))

  useEffect(() => {
    if (!q.trim()) { setRes([]); return }
    let live = true
    const t = setTimeout(async () => {
      const [a, b] = await Promise.all([icdSearch(q), cptSearch(q)])
      if (live) setRes([...a.map((x) => ({ ...x, kind: 'icd' as const })), ...b.map((x) => ({ ...x, kind: 'cpt' as const }))].slice(0, 8))
    }, 180)
    return () => { live = false; clearTimeout(t) }
  }, [q])

  const persist = async (next: Favourite[]) => {
    data.setData((d) => d && { ...d, [scope]: { ...d[scope], [spec]: next } })
    await codingApi.saveFavourites(scope, spec, next)
  }
  const add = (n: { code: string; label: string; kind: CodeKind }) => {
    if (list.some((f) => f.code === n.code)) { toast.info(`${n.code} is already a favourite`); return }
    persist([...list, newFavourite(n.kind, n.code, n.label)])
    toast.success(`${n.code} added to ${scope === 'org' ? 'organisation' : 'my'} ${spec} favourites`)
    setQ('')
  }
  const move = (id: string, dir: -1 | 1) => {
    const i = list.findIndex((f) => f.id === id)
    const j = i + dir
    if (j < 0 || j >= list.length) return
    const next = [...list]
    ;[next[i], next[j]] = [next[j], next[i]]
    persist(next)
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-6 animate-fade-up">
      <Card className="overflow-hidden self-start">
        <div className="p-5 pb-4 flex flex-col lg:flex-row lg:items-center gap-3">
          <Segmented value={scope} onChange={setScope} options={[{ id: 'mine', label: <><Star className="size-3.5" /> My favourites</> }, { id: 'org', label: 'Organisation' }]} />
          <Select value={spec} onChange={(e) => setSpec(e.target.value)} className="lg:w-52">{SPECIALTIES.map((s) => <option key={s}>{s}</option>)}</Select>
          <div className="flex-1" />
          <Segmented value={kind} onChange={setKind} options={[{ id: 'all', label: 'All' }, { id: 'icd', label: 'ICD-10' }, { id: 'cpt', label: 'CPT' }]} />
        </div>
        {canEdit ? (
          <div className="px-5 pb-4">
            <Input icon={<Plus />} placeholder={`Add to ${scope === 'org' ? 'organisation' : 'my'} ${spec} favourites — search ICD-10 or CPT`} value={q} onChange={(e) => setQ(e.target.value)} />
            {res.length > 0 && (
              <div className="mt-2 rounded-xl border border-line divide-y divide-line max-h-60 overflow-y-auto scroll-thin animate-fade-up">
                {res.map((r) => (
                  <button key={r.kind + r.code} onClick={() => add(r)} className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-stone-50 cursor-pointer">
                    <Badge tone={r.kind === 'icd' ? 'brand' : 'neutral'} className="w-14 justify-center">{r.kind === 'icd' ? 'ICD-10' : 'CPT'}</Badge>
                    <span className="font-mono text-[12px] font-semibold">{r.code}</span><span className="text-[13px] flex-1 truncate">{r.label}</span><Plus className="size-3.5 text-muted" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="mx-5 mb-4 rounded-xl bg-stone-50 border border-line px-3.5 py-2.5 text-[12.5px] text-muted flex flex-wrap items-center gap-2">
            <Lock className="size-3.5" /> Organisation favourites are managed by the Clinical Documentation Committee.
            <button className="text-brand font-medium cursor-pointer" onClick={() => toast.success('Suggestion sent to the Documentation Committee')}>Suggest a change</button>
          </div>
        )}
        {data.loading ? <SkeletonRows rows={5} /> : !shown.length ? (
          <EmptyState icon={<Star />} title="No favourites yet" body={`Add the codes you use most for ${spec} — they appear one click away during note review.`} />
        ) : (
          <div className="divide-y divide-line border-t border-line">
            {shown.map((f) => {
              const idx = list.findIndex((x) => x.id === f.id)
              return (
                <div key={f.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="w-5 text-[12px] text-muted tabular-nums text-right">{idx + 1}</span>
                  <span className={cn('font-mono text-[12px] font-semibold px-1.5 py-0.5 rounded shrink-0', f.kind === 'icd' ? 'bg-brand-50 text-brand-700' : 'bg-stone-100')}>{f.code}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13.5px] truncate">{f.label}</div>
                    <div className="flex items-center gap-2 mt-1"><Progress value={(f.uses / max) * 100} className="h-1 w-24 sm:w-40" /><span className="text-[11.5px] text-muted tabular-nums">{f.uses.toLocaleString()} uses</span></div>
                  </div>
                  {canEdit && (
                    <div className="flex items-center shrink-0">
                      <button aria-label="Move up" disabled={idx === 0} onClick={() => move(f.id, -1)} className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-ink/5 disabled:opacity-30 cursor-pointer"><ArrowUp className="size-4" /></button>
                      <button aria-label="Move down" disabled={idx === list.length - 1} onClick={() => move(f.id, 1)} className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-ink/5 disabled:opacity-30 cursor-pointer"><ArrowDown className="size-4" /></button>
                      <button aria-label="Remove" onClick={() => { persist(list.filter((x) => x.id !== f.id)); toast.success(`${f.code} removed`) }} className="p-1.5 rounded-lg text-muted hover:text-rose-600 hover:bg-rose-50 cursor-pointer"><Trash2 className="size-4" /></button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Card>
      <div className="space-y-6">
        <Card>
          <CardHeader icon={<Sparkles />} title={<span className="flex items-center gap-2">Suggested for you <AIBadge>AI</AIBadge></span>} subtitle="Based on your last 90 days of coding" />
          <div className="px-5 pb-5 space-y-3">
            {AI_FAV_SUGGESTIONS.map((s) => {
              const have = (data.data?.mine.Cardiology ?? []).some((f) => f.code === s.code)
              return (
                <div key={s.code} className="flex items-start gap-3">
                  <span className="font-mono text-[12px] font-semibold px-1.5 py-0.5 rounded bg-stone-100 shrink-0 mt-0.5">{s.code}</span>
                  <div className="flex-1 min-w-0"><div className="text-[13px] leading-snug">{s.label}</div><div className="text-[11.5px] text-muted">{s.why}</div></div>
                  <Button size="sm" variant={have ? 'ghost' : 'secondary'} disabled={have} icon={have ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
                    onClick={async () => { const cur = data.data?.mine.Cardiology ?? []; const next = [...cur, newFavourite(s.kind, s.code, s.label)]; data.setData((d) => d && { ...d, mine: { ...d.mine, Cardiology: next } }); await codingApi.saveFavourites('mine', 'Cardiology', next); toast.success(`${s.code} added to my Cardiology favourites`) }}>{have ? 'Added' : 'Add'}</Button>
                </div>
              )
            })}
            <HumanReviewNote className="pt-1" />
          </div>
        </Card>
        <Card className="p-5">
          <div className="text-[13px] font-semibold">How favourites are used</div>
          <ul className="mt-2 space-y-1.5 text-[12.5px] text-muted list-disc pl-4">
            <li>Shown one click away in note review and the coding drawer</li>
            <li>Personal favourites rank above organisation favourites</li>
            <li>Remapped automatically during annual code set updates</li>
          </ul>
        </Card>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------
function AnalyticsTab({ onOpen }: { onOpen: (id: string) => void }) {
  const a = useAsync(() => codingApi.analytics())
  if (a.loading || !a.data) return <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">{[0, 1].map((i) => <Card key={i} className="p-5"><Skeleton className="h-4 w-1/3 mb-4" /><Skeleton className="h-64" /></Card>)}</div>
  const d = a.data
  const sevTone = { high: 'danger', moderate: 'warning', low: 'neutral' } as const
  return (
    <div className="space-y-6 animate-fade-up">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card>
          <CardHeader icon={<BarChart3 />} title="AI suggestion outcomes by specialty" subtitle="Share of AI-suggested codes, last 90 days" />
          <div className="h-80 px-3 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.bySpecialty} layout="vertical" margin={{ top: 4, right: 12, left: 4, bottom: 0 }} barSize={16}>
                <CartesianGrid horizontal={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
                <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="specialty" width={92} tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: 'rgba(11,29,38,0.03)' }} content={ChartTip} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="accepted" name="Accepted" stackId="a" fill="var(--brand)" unit="%" />
                <Bar dataKey="modified" name="Modified" stackId="a" fill="#6d5dfc" unit="%" />
                <Bar dataKey="rejected" name="Rejected" stackId="a" fill="#f5a524" unit="%" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader icon={<Clock />} title="Time to code" subtitle="Median hours from note signed to coded, per week" />
          <div className="h-80 px-3 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={d.timeToCode} margin={{ top: 4, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
                <XAxis dataKey="week" tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                <YAxis unit="h" tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                <Tooltip content={ChartTip} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="manual" name="Manual coding" stroke="#94a3b8" strokeWidth={2} dot={false} unit="h" />
                <Line type="monotone" dataKey="ai" name="AI-assisted" stroke="var(--brand)" strokeWidth={2.5} dot={false} unit="h" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_1.1fr] gap-6">
        <Card className="overflow-hidden">
          <CardHeader icon={<Tags />} title="Top codes" subtitle="Volume and AI acceptance, last 90 days" />
          <Table head={['Code', 'Description', 'Volume', 'AI accepted']}>
            {d.topCodes.map((c) => (
              <tr key={c.code}>
                <Td><span className={cn('font-mono text-[12px] font-semibold px-1.5 py-0.5 rounded', c.kind === 'icd' ? 'bg-brand-50 text-brand-700' : 'bg-stone-100')}>{c.code}</span></Td>
                <Td className="text-[13px] min-w-[200px]">{c.label}</Td>
                <Td className="tabular-nums text-[13px]">{c.count.toLocaleString()}</Td>
                <Td><Confidence value={c.accept} /></Td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card>
          <CardHeader icon={<AlertTriangle />} title={<span className="flex items-center gap-2">Denial-risk flags <AIBadge>Pre-submission</AIBadge></span>} subtitle={`${money(d.denialRisks.reduce((s, r) => s + r.impact, 0))} of charges at risk this week`} />
          <div className="px-5 pb-5 space-y-3">
            {d.denialRisks.map((r) => (
              <div key={r.id} className="rounded-xl border border-line p-3.5">
                <div className="flex items-start gap-2.5">
                  <Badge tone={sevTone[r.severity]} dot>{r.severity[0].toUpperCase() + r.severity.slice(1)}</Badge>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13.5px] font-medium">{r.title}</div>
                    <p className="text-[12.5px] text-muted mt-0.5">{r.detail}</p>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2 pl-0.5">
                  <span className="text-[12px] text-muted font-mono">{r.encounterId}{r.impact ? <span className="font-sans"> · {money(r.impact)} at risk</span> : null}</span>
                  <Button size="sm" variant="secondary" onClick={() => onOpen(r.encounterId)}>Review encounter</Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}

