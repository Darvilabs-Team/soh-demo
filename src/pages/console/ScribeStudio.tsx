import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity, AlertTriangle, Archive, ArchiveRestore, ArrowDown, ArrowUp, Baby, Bone, BookOpen, Brain, Building2, Check, CheckCircle2, Copy, Droplets,
  ExternalLink, FileSignature, FileText, Flower2, HeartPulse, Keyboard, Languages, Library, Loader2, Lock, Mic, MicOff, Pause, Pencil, Play, Plus,
  Radio, ScanFace, ShieldCheck, Sparkles, Square, Star, Stethoscope, Trash2, Undo2, User, Users, Wand2, WifiOff, X,
} from '../../components/icons'
import {
  AIBadge, Avatar, Badge, Button, Card, CardHeader, Checkbox, Drawer, EmptyState, Field, HumanReviewNote, Input, Modal, PageHeader, Segmented,
  Select, Skeleton, SkeletonRows, StatusBadge, Table, Tabs, Td, Textarea, Toggle,
} from '../../components/ui'
import { api } from '../../lib/api'
import { PATIENTS, type Appointment } from '../../lib/data'
import { ROLE_USER, useAiOutage, useAsync, useSession, useToast } from '../../lib/hooks'
import {
  AMBIENT_ENTITIES, AMBIENT_TRANSCRIPT, DICTATION_SAMPLES, expandMacro, formatDictation, MACRO_CONTEXT, providerName, scribeApi, SEC_LABEL, SPECIALTIES,
  type AIService, type CodeSuggestion, type DictationSettings, type Governance, type Macro, type NoteTemplate, type Sec, type TemplateSection,
} from '../../lib/mock/coding'
import { ago, cn, fmtDate, fmtTime } from '../../lib/utils'
import { CodePanel, Highlighted, isAccepted, LinkSummary } from './Coding'
import { Mounted } from '../../components/motion'

type TabId = 'ambient' | 'templates' | 'macros' | 'reliability'
const SECS: Sec[] = ['S', 'O', 'A', 'P']
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Expands a macro trigger typed at the end of the text when followed by a space. */
function expandTyped(value: string, macros: Macro[]): { value: string; hit?: Macro } {
  const m = value.match(/(^|\s)(\.[a-z0-9]+)\s$/i)
  if (!m) return { value }
  const hit = macros.find((x) => x.trigger.toLowerCase() === m[2].toLowerCase())
  if (!hit) return { value }
  return { value: value.slice(0, value.length - m[2].length - 1) + expandMacro(hit.expansion) + ' ', hit }
}

// ===========================================================================
// Page
// ===========================================================================
export default function ScribeStudio() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as TabId) || 'ambient'
  const setTab = (t: TabId) => setParams((p) => { p.set('tab', t); return p }, { replace: true })
  const [outage, setOutage] = useAiOutage()

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence"
        title="AI Scribe studio"
        subtitle="Ambient documentation for in-person visits, specialty templates, macros and dictation — with clinician sign-off on every AI output."
        actions={<>
          {outage ? <Badge tone="warning" dot>AI degraded · manual mode</Badge> : <Badge tone="success" dot>All AI services operational</Badge>}
          <Button variant="secondary" icon={<ShieldCheck className="size-4" />} onClick={() => nav('/app/audit')}>AI audit trail</Button>
        </>}
      />
      {outage && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-col md:flex-row md:items-center gap-3 animate-fade-up">
          <span className="size-10 rounded-xl bg-amber-100 text-amber-700 grid place-items-center shrink-0"><WifiOff className="size-5" /></span>
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-[14.5px] text-amber-900">AI unavailable — manual documentation mode</div>
            <p className="text-[13px] text-amber-900/80">Transcription and note generation are paused. Templates, macros, dictation by keyboard and manual coding stay available — nothing blocks clinicians. Recorded audio is buffered encrypted and processed when service recovers.</p>
          </div>
          <Button variant="secondary" onClick={() => setOutage(false)}>Restore AI services</Button>
        </div>
      )}
      <Tabs<TabId> className="mb-6" value={tab} onChange={setTab} tabs={[
        { id: 'ambient', label: 'Ambient encounter' },
        { id: 'templates', label: 'Templates & libraries' },
        { id: 'macros', label: 'Macros & voice' },
        { id: 'reliability', label: 'Reliability & governance' },
      ]} />
      {tab === 'ambient' && <AmbientTab outage={outage} />}
      {tab === 'templates' && <TemplatesTab />}
      {tab === 'macros' && <MacrosTab />}
      {tab === 'reliability' && <ReliabilityTab outage={outage} setOutage={setOutage} onManual={() => setTab('ambient')} />}
    </div>
  )
}

// ===========================================================================
// Ambient encounter
// ===========================================================================
/** Simulated room-mic levels for the animated waveform (no real audio capture). */
function useMicLevels(active: boolean, paused: boolean, bars = 44) {
  const [levels, setLevels] = useState<number[]>(() => Array(bars).fill(0.06))
  useEffect(() => {
    if (!active) { setLevels(Array(bars).fill(0.06)); return }
    let tick = 0
    const t = setInterval(() => {
      tick++
      if (paused) { setLevels((l) => l.map((v) => Math.max(0.05, v * 0.6))); return }
      const talking = Math.sin(tick / 7) > -0.55
      setLevels(Array.from({ length: bars }, (_, i) => {
        const env = Math.exp(-((i - bars / 2) ** 2) / (bars * 6))
        return Math.max(0.06, talking ? (0.3 + Math.random() * 0.7) * env + Math.random() * 0.1 : Math.random() * 0.1)
      }))
    }, 80)
    return () => clearInterval(t)
  }, [active, paused, bars])
  return { levels }
}

type Phase = 'setup' | 'recording' | 'stopped' | 'generating' | 'review' | 'signed'
interface DraftNote { soap: Record<Sec, string>; codes: CodeSuggestion[]; manual: boolean; template: string }
interface SignedInfo { noteId: string; signedAt: string; codes: CodeSuggestion[]; edits: number; manual: boolean }

const speakerTone = { clinician: 'text-brand-700', patient: 'text-ink', nurse: 'text-sky-700' } as const
const entityTone: Record<string, string> = {
  Symptom: 'bg-rose-50 text-rose-700', Negative: 'bg-stone-100 text-stone-600', Vital: 'bg-sky-50 text-sky-700', History: 'bg-amber-50 text-amber-800',
  Medication: 'bg-brand-50 text-brand-700', Order: 'bg-ai-50 text-ai', 'Safety-net': 'bg-emerald-50 text-emerald-700',
}

function AmbientTab({ outage }: { outage: boolean }) {
  const toast = useToast()
  const { role } = useSession()
  const appts = useAsync(() => api.appointments(role === 'provider' ? { providerId: 'p1' } : undefined), [role])
  const today = useMemo(() => (appts.data ?? []).filter((a) => a.mode === 'in-person' && a.status !== 'cancelled' && new Date(a.start).toDateString() === new Date().toDateString()), [appts.data])
  const [apptId, setApptId] = useState<string | null>(null)
  const appt = today.find((a) => a.id === apptId) ?? today.find((a) => a.patientId === 'u5') ?? today[0]
  const patient = PATIENTS.find((p) => p.id === appt?.patientId)
  const [phase, setPhase] = useState<Phase>('setup')
  const [consent, setConsent] = useState(false)
  const [paused, setPaused] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [lineIdx, setLineIdx] = useState(0)
  const [draft, setDraft] = useState<DraftNote | null>(null)
  const [signed, setSigned] = useState<SignedInfo | null>(null)
  const recording = phase === 'recording'
  const { levels } = useMicLevels(recording, paused)

  useEffect(() => {
    if (!recording || paused) return
    const t = setInterval(() => setElapsed((e) => e + 1), 1000)
    return () => clearInterval(t)
  }, [recording, paused])
  useEffect(() => {
    if (!recording || paused || outage || lineIdx >= AMBIENT_TRANSCRIPT.length) return
    const t = setTimeout(() => setLineIdx((i) => i + 1), lineIdx === 0 ? 1200 : 2100)
    return () => clearTimeout(t)
  }, [recording, paused, outage, lineIdx])

  const reset = () => { setPhase('setup'); setConsent(false); setPaused(false); setElapsed(0); setLineIdx(0); setDraft(null); setSigned(null) }
  const startManual = async () => {
    const r = await scribeApi.manualNote('t-cp')
    setDraft({ soap: { S: '', O: '', A: '', P: '' }, codes: [], manual: true, template: r.template })
    setPhase('review')
    toast.info('Manual note opened from the "New chest pain" template')
  }

  if (appts.loading) return <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6"><Card><SkeletonRows rows={4} /></Card><Card className="p-6"><Skeleton className="h-72" /></Card></div>
  if (!appt || !patient) return <Card><EmptyState icon={<Users />} title="No in-person visits today" body="Ambient scribe sessions start from today's checked-in, in-person appointments." /></Card>

  if (phase === 'generating') return <Generating lines={lineIdx} onDone={(r) => { setDraft({ soap: r.soap, codes: r.codes, manual: false, template: r.template }); setPhase('review'); toast.ai('Draft note ready — review every section before signing') }} />
  if (phase === 'review' && draft) return <NoteReview patientId={patient.id} draft={draft} onDiscard={() => { setPhase(lineIdx ? 'stopped' : 'setup'); setDraft(null) }} onSigned={(s) => { setSigned(s); setPhase('signed') }} />
  if (phase === 'signed' && signed) return <SignedView info={signed} patientName={patient.name} onNext={reset} />

  const lines = AMBIENT_TRANSCRIPT.slice(0, lineIdx)
  const ents = AMBIENT_ENTITIES.filter((e) => lineIdx >= e.after)
  const selectable = (a: Appointment) => a.status === 'checked-in' || a.status === 'in-progress' || a.status === 'waiting'

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 animate-fade-up">
      <div className="space-y-4">
        <Card className="overflow-hidden">
          <CardHeader icon={<Users />} title="Today's in-person visits" subtitle={`${today.length} appointments · ${role === 'provider' ? 'Dr. Ananya Sharma' : 'all providers'}`} />
          <div className="px-3 pb-3 space-y-1.5">
            {today.map((a) => {
              const p = PATIENTS.find((x) => x.id === a.patientId)!
              const can = selectable(a)
              const on = a.id === appt.id
              return (
                <button key={a.id} disabled={!can || phase !== 'setup'} onClick={() => setApptId(a.id)}
                  className={cn('w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition', on ? 'bg-brand-50 ring-1 ring-brand-200' : can ? 'hover:bg-stone-50 cursor-pointer' : 'opacity-60', phase !== 'setup' && !on && 'opacity-40')}>
                  <Avatar name={p.name} size={34} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13.5px] font-medium truncate">{p.name}</span>
                    <span className="block text-[12px] text-muted truncate">{fmtTime(a.start)} · {a.reason}</span>
                  </span>
                  {a.status === 'completed' ? <Badge tone="success">Signed</Badge> : can ? <StatusBadge status={a.status} /> : <Badge tone="neutral">{fmtTime(a.start)}</Badge>}
                </button>
              )
            })}
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-3"><Avatar name={patient.name} size={40} /><div className="min-w-0"><div className="font-semibold truncate">{patient.name}</div><div className="text-[12px] text-muted">{patient.age}{patient.sex} · {patient.mrn}</div></div></div>
          <div className="mt-4 space-y-3 text-[13px]">
            <div><div className="text-[11.5px] uppercase tracking-wider text-muted font-semibold mb-1">Reason</div>{appt.reason}</div>
            <div><div className="text-[11.5px] uppercase tracking-wider text-muted font-semibold mb-1">Problems</div><div className="flex flex-wrap gap-1.5">{patient.conditions.map((c) => <Badge key={c}>{c}</Badge>)}</div></div>
            <div><div className="text-[11.5px] uppercase tracking-wider text-muted font-semibold mb-1">Allergies</div><div className="flex flex-wrap gap-1.5">{patient.allergies.length ? patient.allergies.map((c) => <Badge key={c} tone="danger"><AlertTriangle className="size-3" />{c}</Badge>) : <span className="text-muted">None recorded</span>}</div></div>
          </div>
        </Card>
      </div>

      <div className="space-y-4 min-w-0">
        <div className="rounded-2xl bg-panel text-white relative overflow-hidden">
          <div className="absolute inset-0 grain" />
          <div className="relative p-5 md:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-white/60"><Radio className="size-3.5" /> Ambient scribe</span>
              <span className="text-white/30">·</span>
              <span className="text-[12px] text-white/60">Exam room 3 · Meridian Heart Institute</span>
              <span className="ml-auto inline-flex items-center gap-1.5 text-[12px] text-white/60">
                {recording ? <><Mic className="size-3.5 text-violet-300" /> Room array mic</> : <><MicOff className="size-3.5" /> Mic idle</>}
              </span>
            </div>

            <div className="mt-6 flex flex-col md:flex-row md:items-center gap-6">
              <div className="flex items-center gap-5">
                {phase === 'setup' ? (
                  <button disabled={!consent} onClick={() => { setPhase('recording'); toast.info(outage ? 'Recording — audio buffered for later transcription' : 'Ambient recording started') }}
                    className={cn('relative size-20 rounded-full grid place-items-center transition shrink-0', consent ? 'bg-rose-500 hover:bg-rose-600 cursor-pointer shadow-lg shadow-rose-500/30' : 'bg-white/10 cursor-not-allowed')} aria-label="Start recording">
                    <span className={cn('size-7 rounded-full', consent ? 'bg-surface' : 'bg-white/30')} />
                  </button>
                ) : (
                  <span className={cn('relative size-20 rounded-full grid place-items-center shrink-0', recording && !paused ? 'bg-rose-500' : 'bg-white/10')}>
                    {recording && !paused && <span className="absolute inset-0 rounded-full bg-rose-500 animate-ping opacity-25" />}
                    {recording && !paused ? <Mic className="size-8 relative" /> : phase === 'stopped' ? <Check className="size-8" /> : <Pause className="size-8" />}
                  </span>
                )}
                <div>
                  <div className="font-display text-[40px] leading-none tabular-nums">{mmss(elapsed)}</div>
                  <div className="text-[12.5px] text-white/55 mt-1.5">{phase === 'setup' ? (consent ? 'Ready — tap to record' : 'Capture consent to begin') : phase === 'stopped' ? 'Recording stopped' : paused ? 'Paused — nothing is captured' : outage ? 'Recording · transcription queued' : 'Recording · transcribing live'}</div>
                </div>
              </div>
              <div className="flex-1 min-w-0 h-16 flex items-center gap-[3px]" aria-hidden>
                {levels.map((v, i) => <span key={i} className={cn('flex-1 min-w-[2px] rounded-full transition-[height] duration-75', recording && !paused ? 'bg-gradient-to-t from-violet-400 to-cyan-300' : 'bg-white/15')} style={{ height: `${Math.round(v * 100)}%` }} />)}
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center gap-3">
              {phase === 'setup' ? (
                <label className="flex items-start gap-2.5 text-[13.5px] cursor-pointer select-none flex-1">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 accent-[var(--brand)] cursor-pointer" />
                  <span>Patient consented to ambient recording<span className="block text-[12px] text-white/50">Verbal consent recorded to the chart with timestamp. Audio auto-deletes per retention policy.</span></span>
                </label>
              ) : (
                <div className="flex-1 text-[12.5px] text-white/55 inline-flex items-center gap-1.5"><ShieldCheck className="size-4 text-emerald-300" /> Consent captured {fmtTime(new Date(Date.now() - elapsed * 1000).toISOString())} · encrypted in-region (ap-south-1)</div>
              )}
              <div className="flex flex-wrap gap-2">
                {recording && <Button variant="secondary" icon={paused ? <Play className="size-4" /> : <Pause className="size-4" />} onClick={() => setPaused(!paused)}>{paused ? 'Resume' : 'Pause'}</Button>}
                {recording && <Button variant="danger" icon={<Square className="size-4" />} onClick={() => { setPhase('stopped'); setPaused(false); toast.success(`Recording stopped · ${mmss(elapsed)} captured`) }}>Stop</Button>}
                {phase === 'stopped' && !outage && <Button variant="ai" icon={<Wand2 className="size-4" />} disabled={!lineIdx} onClick={() => setPhase('generating')}>Generate note</Button>}
                {(phase === 'stopped' || phase === 'setup') && outage && <Button variant="secondary" icon={<FileText className="size-4" />} onClick={startManual}>Start manual note</Button>}
                {phase === 'stopped' && <Button variant="ghost" className="text-white/70 hover:text-white hover:bg-white/10" onClick={reset}>Discard</Button>}
              </div>
            </div>
          </div>
        </div>

        <Card className="overflow-hidden">
          <CardHeader icon={<Activity />} title={<span className="flex items-center gap-2">Live transcript {lines.length > 0 && <AIBadge>Diarised</AIBadge>}</span>}
            subtitle={outage ? 'Transcription unavailable — audio buffered' : `Scribe-ASR v3.2 · English + Nepali code-switching · ${lines.length ? `${new Set(lines.map((l) => l.who)).size} speakers` : 'speaker separation on'}`} />
          <div className="px-5 pb-5 max-h-[460px] overflow-y-auto scroll-thin space-y-3.5" ref={(el) => { if (el) el.scrollTop = el.scrollHeight }}>
            {outage && phase !== 'setup' && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-[13px] text-amber-900 flex gap-3"><WifiOff className="size-5 shrink-0" /><div><b>Transcription service is down.</b> {mmss(elapsed)} of audio is buffered on this workstation (AES-256) and will be transcribed automatically when the service recovers. Use <b>Start manual note</b> to document now.</div></div>
            )}
            {!lines.length && !outage && (
              <div className="text-center py-10">
                <span className="mx-auto size-11 rounded-2xl bg-ai-50 text-ai grid place-items-center"><Sparkles className="size-5" /></span>
                <p className="mt-3 text-[13.5px] font-medium">{phase === 'setup' ? 'Transcript appears here once you start recording' : 'Listening…'}</p>
                <p className="text-[12.5px] text-muted mt-1 max-w-sm mx-auto">Speakers are separated automatically — clinician, patient and nursing staff.</p>
              </div>
            )}
            {lines.map((l, i) => (
              <div key={i} className="flex gap-3 animate-fade-up">
                <Avatar name={l.who === 'clinician' ? 'Dr. Ananya Sharma' : l.who === 'nurse' ? 'Grace Thomas' : patient.name} size={28} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11.5px]"><span className={cn('font-semibold', speakerTone[l.who])}>{l.name}</span><span className="text-stone-400 tabular-nums">{l.t}</span></div>
                  <p className="text-[14px] leading-relaxed text-ink/90">{l.text}</p>
                </div>
              </div>
            ))}
            {recording && !paused && !outage && lineIdx > 0 && lineIdx < AMBIENT_TRANSCRIPT.length && (
              <div className="flex items-center gap-1 pl-10">{[0, 1, 2].map((i) => <span key={i} className="size-1.5 rounded-full bg-stone-300 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />)}</div>
            )}
          </div>
          {ents.length > 0 && (
            <div className="px-5 py-3.5 border-t border-line bg-stone-50/70">
              <div className="flex items-center justify-between mb-2"><span className="text-[11.5px] font-semibold uppercase tracking-wider text-muted">Clinical facts detected</span><AIBadge>Live</AIBadge></div>
              <div className="flex flex-wrap gap-1.5">{ents.map((e) => <span key={e.text} className={cn('text-[12px] px-2 py-0.5 rounded-md font-medium animate-fade-up', entityTone[e.kind])}>{e.text}</span>)}</div>
            </div>
          )}
        </Card>
        <HumanReviewNote />
      </div>
    </div>
  )
}

const GEN_STEPS = [
  { label: 'Finalising transcript', detail: (n: number) => `${n} utterances · 3 speakers diarised · 0 inaudible segments` },
  { label: 'Extracting clinical facts', detail: () => '14 facts · 4 medications · 1 allergy conflict avoided (aspirin)' },
  { label: 'Drafting SOAP note', detail: () => 'Template: New chest pain · Cardiology library' },
  { label: 'Suggesting ICD-10 & CPT', detail: () => '8 ICD-10 · 3 CPT · each linked to source text' },
]
function Generating({ lines, onDone }: { lines: number; onDone: (r: Awaited<ReturnType<typeof scribeApi.generateAmbientNote>>) => void }) {
  const [step, setStep] = useState(0)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    let live = true
    const timers = GEN_STEPS.map((_, i) => setTimeout(() => live && setStep(i + 1), 700 * (i + 1)))
    Promise.all([scribeApi.generateAmbientNote('u5', lines), new Promise((r) => setTimeout(r, 700 * GEN_STEPS.length + 400))]).then(([r]) => { if (live) done.current(r) })
    return () => { live = false; timers.forEach(clearTimeout) }
  }, [lines])
  return (
    <div className="py-8 grid place-items-center animate-fade-up">
      <div className="w-full max-w-lg">
        <div className="relative mx-auto size-16 rounded-2xl ai-gradient grid place-items-center shadow-lg shadow-ai/30"><Sparkles className="size-7 text-white" /><span className="absolute inset-0 rounded-2xl animate-ping ai-gradient opacity-20" /></div>
        <h2 className="mt-6 text-center font-display text-[28px] leading-tight">Drafting the encounter note</h2>
        <p className="mt-2 text-center text-[14px] text-muted">The conversation is being structured into a coded SOAP note. Nothing reaches the chart or the patient until you sign.</p>
        <Card className="mt-8 p-2">
          {GEN_STEPS.map((s, i) => {
            const st = i < step ? 'done' : i === step ? 'active' : 'todo'
            return (
              <div key={s.label} className={cn('flex items-center gap-3.5 px-4 py-3.5 rounded-xl transition', st === 'active' && 'bg-ai-50/60')}>
                <span className={cn('size-8 rounded-full grid place-items-center shrink-0', st === 'done' ? 'bg-emerald-500 text-white' : st === 'active' ? 'bg-surface ring-2 ring-ai text-ai' : 'bg-stone-100 text-stone-400')}>
                  {st === 'done' ? <Check className="size-4" /> : st === 'active' ? <Loader2 className="size-4 animate-spin" /> : <span className="text-[12px] font-semibold">{i + 1}</span>}
                </span>
                <div className="flex-1 min-w-0">
                  <div className={cn('text-[14px] font-medium', st === 'todo' && 'text-muted')}>{s.label}{st === 'active' && '…'}</div>
                  {st !== 'todo' && <div className="text-[12.5px] text-muted animate-fade-up">{s.detail(lines)}</div>}
                </div>
              </div>
            )
          })}
        </Card>
        <p className="mt-4 text-center text-[12px] text-muted flex items-center justify-center gap-1.5"><Lock className="size-3.5" /> Processed in-region · PHI never used for model training</p>
      </div>
    </div>
  )
}

function NoteReview({ patientId, draft, onDiscard, onSigned }: { patientId: string; draft: DraftNote; onDiscard: () => void; onSigned: (s: SignedInfo) => void }) {
  const toast = useToast()
  const macros = useAsync(() => scribeApi.macros())
  const original = draft.soap
  const [soap, setSoap] = useState<Record<Sec, string>>({ ...original })
  const [codes, setCodes] = useState<CodeSuggestion[]>(draft.codes)
  const [editing, setEditing] = useState<Sec | null>(draft.manual ? 'S' : null)
  const [focus, setFocus] = useState<string | null>(null)
  const [linked, setLinked] = useState(false)
  const [signOpen, setSignOpen] = useState(false)
  const [attest, setAttest] = useState(false)
  const [busy, setBusy] = useState(false)
  const patient = PATIENTS.find((p) => p.id === patientId)!
  const edits = SECS.filter((k) => soap[k] !== original[k]).length
  const pending = codes.filter((c) => c.status === 'pending').length
  const accepted = codes.filter(isAccepted)
  const empty = SECS.some((k) => !soap[k].trim())
  const spansFor = (k: Sec) => codes.filter((c) => c.status !== 'rejected' && c.section === k).flatMap((c) => c.evidence.map((t) => ({ text: t, code: c.code, strong: focus === c.code })))
  const onType = (k: Sec, v: string) => {
    const r = expandTyped(v, macros.data ?? [])
    setSoap((s) => ({ ...s, [k]: r.value }))
    if (r.hit) toast.info(`Macro ${r.hit.trigger} expanded`)
  }

  return (
    <div className="animate-fade-up">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-brand mb-2">{patient.name} · {draft.template} {draft.manual ? <Badge tone="warning">Manual documentation</Badge> : <AIBadge>Drafted by Scribe v3.2</AIBadge>}</div>
          <h2 className="font-display text-[26px] leading-tight font-semibold">{draft.manual ? 'Document manually' : 'Review, code & sign'}</h2>
          <p className="text-[14px] text-muted mt-1 max-w-2xl">{draft.manual ? 'AI is unavailable. Type or use macros (e.g. .vitals, .safety then space). Codes are searched manually.' : 'Edit any section. Select a code to see the transcript-derived text it came from.'}</p>
        </div>
        <Button variant="ghost" icon={<Undo2 className="size-4" />} onClick={onDiscard}>Back to recording</Button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 space-y-4 min-w-0">
          {SECS.map((k) => {
            const changed = !draft.manual && soap[k] !== original[k]
            const isEdit = editing === k
            const lk = linked ? accepted.filter((c) => c.section === k) : []
            return (
              <Card key={k} className={cn('overflow-hidden transition', changed && 'ring-1 ring-amber-200', focus && codes.find((c) => c.code === focus)?.section === k && 'ring-2 ring-ai/40')}>
                <div className="flex items-center gap-3 px-5 pt-4 pb-2">
                  <span className={cn('size-8 rounded-lg grid place-items-center font-display font-semibold text-[15px]', changed ? 'bg-amber-100 text-amber-800' : 'bg-brand-50 text-brand-700')}>{k}</span>
                  <span className="font-semibold text-[15px] flex-1">{SEC_LABEL[k]}</span>
                  {draft.manual ? <Badge tone="neutral"><Keyboard className="size-3" /> Manual</Badge> : changed ? <Badge tone="warning"><Pencil className="size-3" /> Edited by you</Badge> : <AIBadge />}
                  <Button size="sm" variant={isEdit ? 'primary' : 'ghost'} icon={isEdit ? <Check className="size-3.5" /> : <Pencil className="size-3.5" />} onClick={() => setEditing(isEdit ? null : k)}>{isEdit ? 'Done' : 'Edit'}</Button>
                </div>
                <div className="px-5 pb-5">
                  {isEdit ? (
                    <textarea autoFocus value={soap[k]} onChange={(e) => onType(k, e.target.value)} placeholder={`${SEC_LABEL[k]} — try ${k === 'O' ? '.vitals' : k === 'P' ? '.safety' : k === 'S' ? '.ros' : '.hf'} then space`}
                      className="w-full min-h-[140px] rounded-xl border border-brand bg-surface p-3 text-[14px] leading-relaxed outline-none ring-4 ring-brand/10 resize-y" />
                  ) : (
                    <div onClick={() => setEditing(k)} className="text-[14px] leading-relaxed whitespace-pre-wrap cursor-text rounded-xl -mx-2 px-2 py-1 hover:bg-stone-50 transition min-h-[28px]">
                      {soap[k] ? <Highlighted text={soap[k]} spans={spansFor(k)} onPick={setFocus} /> : <span className="text-muted italic">Click to document {SEC_LABEL[k].toLowerCase()}…</span>}
                    </div>
                  )}
                  {changed && !isEdit && <button onClick={() => setSoap((s) => ({ ...s, [k]: original[k] }))} className="mt-2 text-[12px] text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"><Undo2 className="size-3.5" /> Revert to AI draft</button>}
                  {lk.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-dashed border-line flex flex-wrap gap-1.5 animate-fade-up">
                      <span className="text-[11.5px] text-muted mr-1 self-center inline-flex items-center gap-1"><Lock className="size-3" /> Linked codes</span>
                      {lk.map((c) => <span key={c.code} className="text-[12px] font-mono px-2 py-0.5 rounded-md bg-brand-50 text-brand-700 ring-1 ring-brand-200">{c.code}</span>)}
                    </div>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
        <div className="xl:col-span-5 space-y-4 min-w-0">
          <CodePanel kind="icd" codes={codes} onCodes={setCodes} soap={soap} focus={focus} setFocus={setFocus} linked={linked} model={draft.manual ? 'Manual' : 'Coder v2.1'} />
          <CodePanel kind="cpt" codes={codes} onCodes={setCodes} soap={soap} focus={focus} setFocus={setFocus} linked={linked} model={draft.manual ? 'Manual' : 'Coder v2.1'} />
          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-3">
              <span className="size-9 rounded-xl bg-brand-50 text-brand grid place-items-center shrink-0"><FileText className="size-4" /></span>
              <div className="flex-1 min-w-0"><div className="text-[13.5px] font-semibold">Link codes to note</div><div className="text-[12px] text-muted">Attach accepted codes to their SOAP sections for claims & problem list</div></div>
              <Button size="sm" variant={linked ? 'ghost' : 'secondary'} disabled={!accepted.length} icon={linked ? <Check className="size-3.5" /> : undefined} onClick={() => { setLinked(!linked); if (!linked) toast.success(`${accepted.length} codes linked to note sections`) }}>{linked ? 'Linked' : 'Link'}</Button>
            </div>
            {linked && <div className="pt-3 border-t border-line"><LinkSummary codes={codes} soap={soap} /></div>}
          </Card>
        </div>
      </div>

      <Card className="sticky bottom-4 mt-6 z-20 px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3 shadow-pop">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
          <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="size-4 text-emerald-600" /> {accepted.length} codes accepted</span>
          <span className={cn('inline-flex items-center gap-1.5', pending ? 'text-amber-700 font-medium' : 'text-muted')}><AlertTriangle className="size-4" /> {pending} to review</span>
          {!draft.manual && <span className="inline-flex items-center gap-1.5 text-muted"><Pencil className="size-4" /> {edits} edited</span>}
        </div>
        <div className="sm:ml-auto flex items-center gap-2">
          {pending > 0 && <Button variant="ghost" onClick={() => setCodes((l) => l.map((c) => (c.status === 'pending' && (c.confidence ?? 0) >= 0.7 ? { ...c, status: 'accepted' } : c)))}>Accept ≥ 70%</Button>}
          <Button disabled={pending > 0 || empty} icon={<FileSignature className="size-4" />} onClick={() => { setAttest(false); setSignOpen(true) }}>Sign note</Button>
        </div>
      </Card>

      <Modal open={signOpen} onClose={() => setSignOpen(false)} title="Sign encounter note" subtitle={`Finalises the note for ${patient.name} and releases codes to the coding queue.`}
        footer={<><Button variant="ghost" onClick={() => setSignOpen(false)}>Cancel</Button><Button disabled={!attest} loading={busy} icon={<FileSignature className="size-4" />}
          onClick={async () => { setBusy(true); const r = await scribeApi.signNote(patientId, accepted.map((c) => c.code), edits); setBusy(false); setSignOpen(false); toast.success(`Note signed · ${r.noteId}`); onSigned({ noteId: r.noteId, signedAt: r.signedAt, codes: accepted, edits, manual: draft.manual }) }}>Sign note</Button></>}>
        <div className="rounded-xl bg-stone-50 border border-line p-3.5 text-[13px] flex flex-wrap gap-x-4 gap-y-1 text-muted">
          <span><b className="text-ink">{accepted.filter((c) => c.kind === 'icd').length}</b> ICD-10</span>
          <span><b className="text-ink">{accepted.filter((c) => c.kind === 'cpt').length}</b> CPT</span>
          {!draft.manual && <span><b className="text-ink">{edits}</b> clinician edits</span>}
          <span>Signed as <b className="text-ink">Dr. Ananya Sharma</b> · NMC 10482</span>
        </div>
        <div className="mt-4"><Checkbox checked={attest} onChange={setAttest} label={<span className="text-[13px]">{draft.manual ? 'I confirm this note is accurate and complete.' : 'I have reviewed the AI-generated note and codes and take clinical responsibility for their content.'}</span>} /></div>
      </Modal>
    </div>
  )
}

function SignedView({ info, patientName, onNext }: { info: SignedInfo; patientName: string; onNext: () => void }) {
  const nav = useNavigate()
  return (
    <div className="max-w-3xl mx-auto py-6 animate-fade-up">
      <div className="text-center">
        <span className="mx-auto size-16 rounded-full bg-emerald-500 text-white grid place-items-center shadow-lg shadow-emerald-500/30"><Check className="size-8" strokeWidth={2.5} /></span>
        <h2 className="mt-5 font-display text-[30px] leading-tight">Note signed</h2>
        <p className="mt-2 text-muted text-[14.5px]">{patientName} · {info.noteId} · {fmtTime(info.signedAt)} · {info.codes.length} codes{info.manual ? ' · manual documentation' : ` · ${info.edits} clinician edit${info.edits === 1 ? '' : 's'}`}</p>
      </div>
      <div className="mt-8 grid sm:grid-cols-3 gap-4">
        {[
          { icon: <Library className="size-4" />, t: 'Sent to coding queue', d: 'Codes linked to note sections, ready for billing export' },
          { icon: <Mic className="size-4" />, t: 'Audio deletion scheduled', d: 'Recording purged 24 h after transcription per policy' },
          { icon: <ShieldCheck className="size-4" />, t: 'Audit entry recorded', d: info.manual ? 'Manual note · no AI involvement' : 'Scribe v3.2 & Coder v2.1 · decisions logged' },
        ].map((x) => <Card key={x.t} className="p-4"><span className="size-8 rounded-lg bg-brand-50 text-brand grid place-items-center">{x.icon}</span><div className="mt-3 font-semibold text-[14px]">{x.t}</div><div className="text-[12.5px] text-muted mt-0.5">{x.d}</div></Card>)}
      </div>
      <Card className="mt-4 p-4"><div className="text-[12px] text-muted mb-2">Final codes</div><div className="flex flex-wrap gap-1.5">{info.codes.map((c) => <span key={c.code} title={c.label} className={cn('font-mono text-[12px] px-2 py-0.5 rounded', c.kind === 'icd' ? 'bg-brand-50 text-brand-700' : 'bg-stone-100')}>{c.code}</span>)}</div></Card>
      <div className="mt-8 flex flex-col sm:flex-row justify-center gap-3">
        <Button variant="secondary" icon={<ExternalLink className="size-4" />} onClick={() => nav('/app/coding')}>Open coding queue</Button>
        <Button variant="secondary" icon={<ShieldCheck className="size-4" />} onClick={() => nav('/app/audit')}>View AI audit trail</Button>
        <Button icon={<User className="size-4" />} onClick={onNext}>Next patient</Button>
      </div>
    </div>
  )
}

// ===========================================================================
// Templates & libraries
// ===========================================================================
const SPEC_ICON: Record<string, ReactNode> = {
  Cardiology: <HeartPulse />, Endocrinology: <Droplets />, Pediatrics: <Baby />, OBGYN: <Flower2 />, Orthopedics: <Bone />, Dermatology: <ScanFace />, Psychiatry: <Brain />, 'General medicine': <Stethoscope />,
}

function TemplatesTab() {
  const toast = useToast()
  const { role } = useSession()
  const data = useAsync(() => scribeApi.templates())
  const [spec, setSpec] = useState<string>('Cardiology')
  const [scope, setScope] = useState<'all' | 'org' | 'personal' | 'archived'>('all')
  const [edit, setEdit] = useState<NoteTemplate | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const all = data.data ?? []
  const list = all.filter((t) => t.specialty === spec && (scope === 'archived' ? t.archived : !t.archived && (scope === 'all' || t.scope === scope)))
  const act = async (id: string, label: string, fn: () => Promise<NoteTemplate[]>) => { setBusy(id + label); const r = await fn(); data.setData(r); setBusy(null); toast.success(label) }
  const blank = (): NoteTemplate => ({ id: '', name: '', specialty: spec, scope: 'personal', owner: ROLE_USER[role ?? 'provider'].name, description: '', uses: 0, updated: new Date().toISOString(),
    sections: SECS.map((k, i) => ({ id: `n${i}`, title: SEC_LABEL[k], instruction: '', required: true })) })

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {SPECIALTIES.map((s) => {
          const ts = all.filter((t) => t.specialty === s && !t.archived)
          const def = ts.find((t) => t.isDefault)
          return (
            <button key={s} onClick={() => setSpec(s)} className={cn('text-left rounded-2xl border p-4 transition cursor-pointer bg-surface', spec === s ? 'border-brand ring-4 ring-brand/10' : 'border-line hover:border-stone-300 shadow-card')}>
              <span className={cn('size-9 rounded-xl grid place-items-center [&>svg]:size-[18px]', spec === s ? 'bg-brand text-white' : 'bg-brand-50 text-brand')}>{SPEC_ICON[s]}</span>
              <div className="mt-3 font-semibold text-[14px]">{s}</div>
              {data.loading ? <Skeleton className="h-3 w-2/3 mt-1.5" /> : <div className="text-[12px] text-muted mt-0.5 truncate">{ts.length} templates{def ? ` · ${def.name}` : ''}</div>}
            </button>
          )
        })}
      </div>

      <Card className="overflow-hidden">
        <div className="p-5 pb-4 flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <span className="size-8 rounded-lg bg-brand-50 text-brand grid place-items-center [&>svg]:size-4 shrink-0">{SPEC_ICON[spec]}</span>
            <div className="min-w-0"><div className="font-semibold text-[15px]">{spec} library</div><div className="text-[12.5px] text-muted">Organisation templates are governed by the Clinical Documentation Committee</div></div>
          </div>
          <div className="overflow-x-auto scroll-thin"><Segmented value={scope} onChange={setScope} options={[{ id: 'all', label: 'All' }, { id: 'org', label: 'Organisation' }, { id: 'personal', label: 'Personal' }, { id: 'archived', label: 'Archived' }]} /></div>
          <Button icon={<Plus className="size-4" />} onClick={() => setEdit(blank())}>New template</Button>
        </div>
        {data.loading ? <SkeletonRows rows={4} /> : !list.length ? (
          <EmptyState icon={<BookOpen />} title={scope === 'archived' ? 'No archived templates' : 'No templates in this view'} body="Create a personal template or duplicate an organisation one to tailor it." action={<Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setEdit(blank())}>New template</Button>} />
        ) : (
          <div className="divide-y divide-line border-t border-line">
            {list.map((t) => (
              <div key={t.id} className="flex flex-col md:flex-row md:items-center gap-3 px-5 py-4 hover:bg-stone-50/60 transition">
                <button onClick={() => setEdit(t)} className="flex-1 min-w-0 text-left cursor-pointer">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[14px]">{t.name}</span>
                    {t.scope === 'org' ? <Badge tone="brand"><Building2 className="size-3" /> Organisation</Badge> : <Badge tone="neutral"><User className="size-3" /> Personal</Badge>}
                    {t.isDefault && <Badge tone="success"><Star className="size-3" /> Default</Badge>}
                    {t.archived && <Badge tone="neutral"><Archive className="size-3" /> Archived</Badge>}
                  </div>
                  <div className="text-[12.5px] text-muted mt-1">{t.description}</div>
                  <div className="text-[12px] text-muted mt-1">{t.sections.length} sections · {t.uses.toLocaleString()} notes · updated {ago(t.updated)} · {t.owner}</div>
                </button>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <Button size="sm" variant="secondary" icon={<Pencil className="size-3.5" />} onClick={() => setEdit(t)}>Edit</Button>
                  <Button size="sm" variant="ghost" loading={busy === t.id + 'Duplicated to your personal library'} icon={<Copy className="size-3.5" />} onClick={() => act(t.id, 'Duplicated to your personal library', () => scribeApi.duplicateTemplate(t.id))}>Duplicate</Button>
                  {!t.archived && !t.isDefault && <Button size="sm" variant="ghost" loading={busy === t.id + `"${t.name}" is now your ${t.specialty} default`} icon={<Star className="size-3.5" />} onClick={() => act(t.id, `"${t.name}" is now your ${t.specialty} default`, () => scribeApi.setDefaultTemplate(t.id))}>Set default</Button>}
                  <Button size="sm" variant="ghost" icon={t.archived ? <ArchiveRestore className="size-3.5" /> : <Archive className="size-3.5" />} onClick={() => act(t.id, t.archived ? 'Template restored' : 'Template archived', () => scribeApi.archiveTemplate(t.id, !t.archived))}>{t.archived ? 'Restore' : 'Archive'}</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Mounted value={edit}>{(edit, isOpen) => <TemplateEditor open={isOpen} key={edit.id || 'new'} tpl={edit} onClose={() => setEdit(null)} onSaved={(r) => { data.setData(r); setEdit(null) }} />}</Mounted>
    </div>
  )
}

function TemplateEditor({ open, tpl, onClose, onSaved }: { open: boolean; tpl: NoteTemplate; onClose: () => void; onSaved: (r: NoteTemplate[]) => void }) {
  const toast = useToast()
  const { role } = useSession()
  const [t, setT] = useState<NoteTemplate>(() => structuredClone(tpl))
  const [mode, setMode] = useState<'edit' | 'preview'>('edit')
  const [busy, setBusy] = useState(false)
  const isNew = !tpl.id
  const orgLocked = t.scope === 'org' && role !== 'admin'
  const setSec = (i: number, patch: Partial<TemplateSection>) => setT((x) => ({ ...x, sections: x.sections.map((s, k) => (k === i ? { ...s, ...patch } : s)) }))
  const move = (i: number, d: -1 | 1) => setT((x) => { const s = [...x.sections]; const j = i + d; if (j < 0 || j >= s.length) return x; [s[i], s[j]] = [s[j], s[i]]; return { ...x, sections: s } })
  const valid = t.name.trim().length > 2 && t.sections.length > 0 && t.sections.every((s) => s.title.trim())
  return (
    <Drawer open={open} onClose={onClose} width={760} title={isNew ? 'New template' : t.name} subtitle={`${t.specialty} · ${t.scope === 'org' ? 'Organisation library' : 'Personal library'}`}
      footer={<>
        <span className="mr-auto text-[12px] text-muted hidden sm:inline">{orgLocked ? 'Changes go to the Documentation Committee for approval' : 'Available on your next encounter'}</span>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button disabled={!valid} loading={busy} icon={<Check className="size-4" />} onClick={async () => { setBusy(true); const r = await scribeApi.saveTemplate(t); setBusy(false); toast.success(orgLocked ? 'Submitted for committee review' : isNew ? 'Template created' : 'Template saved'); onSaved(r) }}>{orgLocked ? 'Submit for review' : 'Save template'}</Button>
      </>}>
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Segmented value={mode} onChange={setMode} options={[{ id: 'edit', label: <><Pencil className="size-3.5" /> Edit</> }, { id: 'preview', label: <><FileText className="size-3.5" /> Preview</> }]} />
          <span className="text-[12px] text-muted">{t.sections.length} sections</span>
        </div>
        {mode === 'edit' ? (
          <>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Template name"><Input value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} placeholder="e.g. Heart failure follow-up" /></Field>
              <Field label="Specialty"><Select value={t.specialty} onChange={(e) => setT({ ...t, specialty: e.target.value })}>{SPECIALTIES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
            </div>
            <Field label="Description"><Input value={t.description} onChange={(e) => setT({ ...t, description: e.target.value })} placeholder="When should clinicians use this template?" /></Field>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented value={t.scope} onChange={(v) => setT({ ...t, scope: v })} options={[{ id: 'personal', label: <><User className="size-3.5" /> Personal</> }, { id: 'org', label: <><Building2 className="size-3.5" /> Organisation</> }]} />
              {orgLocked && <span className="text-[12px] text-muted inline-flex items-center gap-1"><Lock className="size-3.5" /> Requires committee approval</span>}
            </div>
            <div>
              <div className="flex items-center justify-between mb-2"><span className="text-[13px] font-semibold">Sections & AI instructions</span><AIBadge>Guides Scribe</AIBadge></div>
              <div className="space-y-3">
                {t.sections.map((s, i) => (
                  <div key={s.id} className="rounded-xl border border-line p-3.5 bg-stone-50/40">
                    <div className="flex items-center gap-2">
                      <span className="size-6 rounded-md bg-surface border border-line grid place-items-center text-[11px] font-semibold text-muted shrink-0">{i + 1}</span>
                      <Input value={s.title} onChange={(e) => setSec(i, { title: e.target.value })} className="h-9 flex-1 min-w-0" placeholder="Section title" />
                      <button aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-ink/5 disabled:opacity-30 cursor-pointer"><ArrowUp className="size-4" /></button>
                      <button aria-label="Move down" disabled={i === t.sections.length - 1} onClick={() => move(i, 1)} className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-ink/5 disabled:opacity-30 cursor-pointer"><ArrowDown className="size-4" /></button>
                      <button aria-label="Remove section" onClick={() => setT((x) => ({ ...x, sections: x.sections.filter((_, k) => k !== i) }))} className="p-1.5 rounded-lg text-muted hover:text-rose-600 hover:bg-rose-50 cursor-pointer"><Trash2 className="size-4" /></button>
                    </div>
                    <Textarea value={s.instruction} onChange={(e) => setSec(i, { instruction: e.target.value })} className="mt-2 min-h-[64px] text-[13px]" placeholder="Tell the AI what to capture in this section, in what format, and what never to infer." />
                    <div className="mt-2"><Checkbox checked={!!s.required} onChange={(v) => setSec(i, { required: v })} label={<span className="text-[12.5px] text-muted">Required before signing</span>} /></div>
                  </div>
                ))}
              </div>
              <Button variant="secondary" size="sm" className="mt-3" icon={<Plus className="size-3.5" />} onClick={() => setT((x) => ({ ...x, sections: [...x.sections, { id: `n${Date.now()}`, title: 'New section', instruction: '' }] }))}>Add section</Button>
            </div>
            <div className="rounded-xl border border-line p-4">
              <Toggle checked={!!t.isDefault} onChange={(v) => setT({ ...t, isDefault: v })} label="Set as default for my specialty" description={`Scribe uses this template automatically for new ${t.specialty} encounters`} />
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-line p-6 bg-surface">
            <div className="text-[11.5px] uppercase tracking-wider font-semibold text-muted">{t.specialty} · {t.scope === 'org' ? 'Meridian template' : 'Personal template'}</div>
            <h3 className="font-display text-[22px] mt-1">{t.name || 'Untitled template'}</h3>
            <div className="text-[12.5px] text-muted mt-1">Patient: Bikash Gurung · 45M · MRN-204402 · {fmtDate(new Date().toISOString())}</div>
            <div className="mt-5 space-y-5">
              {t.sections.map((s) => (
                <div key={s.id}>
                  <div className="text-[13px] font-semibold flex items-center gap-2">{s.title}{s.required && <span className="text-rose-500">*</span>}</div>
                  <div className="mt-1.5 rounded-lg bg-ai-50/60 border border-dashed border-ai/25 px-3 py-2 text-[12.5px] text-ink/70 flex gap-2"><Sparkles className="size-3.5 text-ai shrink-0 mt-0.5" />{s.instruction || 'AI will summarise relevant content from the encounter.'}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Drawer>
  )
}

// ===========================================================================
// Macros & voice
// ===========================================================================
const PLACEHOLDERS = ['patient', 'bp', 'hr', 'spo2', 'bmi', 'date', 'followup', 'provider']
const LANGS: { id: DictationSettings['language']; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'ne', label: 'नेपाली' }, { id: 'hi', label: 'हिन्दी' }]

function MacrosTab() {
  const toast = useToast()
  const macros = useAsync(() => scribeApi.macros())
  const voice = useAsync(() => scribeApi.voiceCommands())
  const dict = useAsync(() => scribeApi.dictationSettings())
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Macro | null>(null)
  const [savingDict, setSavingDict] = useState(false)
  const list = (macros.data ?? []).filter((m) => !q || (m.trigger + m.name + m.expansion).toLowerCase().includes(q.toLowerCase()))
  const d = dict.data

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="grid grid-cols-1 xl:grid-cols-[1.5fr_1fr] gap-6">
        <Card className="overflow-hidden self-start">
          <CardHeader icon={<Keyboard />} title="Text macros" subtitle="Type a trigger followed by space in any note field to expand it"
            action={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setEdit({ id: '', trigger: '.', name: '', expansion: '', scope: 'personal', uses: 0, updated: '' })}>New macro</Button>} />
          <div className="px-5 pb-4"><Input icon={<Keyboard />} placeholder="Search macros" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {macros.loading ? <SkeletonRows rows={5} /> : (
            <Table head={['Trigger', 'Macro', 'Scope', 'Uses', '']}>
              {list.map((m) => (
                <tr key={m.id} onClick={() => setEdit(m)} className="cursor-pointer hover:bg-stone-50/70">
                  <Td><span className="font-mono text-[12.5px] font-semibold px-2 py-0.5 rounded-md bg-panel text-white whitespace-nowrap">{m.trigger}</span></Td>
                  <Td><div className="text-[13.5px] font-medium whitespace-nowrap">{m.name}</div><div className="text-[12px] text-muted line-clamp-1 max-w-[340px] min-w-[200px]">{expandMacro(m.expansion)}</div></Td>
                  <Td>{m.scope === 'org' ? <Badge tone="brand">Organisation</Badge> : <Badge>Personal</Badge>}</Td>
                  <Td className="tabular-nums text-[13px]">{m.uses.toLocaleString()}</Td>
                  <Td><Pencil className="size-4 text-muted" /></Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <div className="space-y-6">
          <Card className="overflow-hidden">
            <CardHeader icon={<Mic />} title="Voice commands" subtitle={'Say "Scribe," followed by a command'} />
            {voice.loading ? <SkeletonRows rows={4} /> : (
              <div className="divide-y divide-line border-t border-line">
                {voice.data?.map((v) => (
                  <div key={v.id} className="px-5 py-3">
                    <Toggle checked={v.enabled} onChange={async (val) => { voice.setData((l) => l?.map((x) => (x.id === v.id ? { ...x, enabled: val } : x))); await scribeApi.setVoiceCommand(v.id, val); toast.success(`"${v.phrase}" ${val ? 'enabled' : 'disabled'}`) }}
                      label={<span className="flex items-center gap-2">{v.phrase}<Badge tone="neutral" className="text-[11px] h-5">{v.category}</Badge></span>}
                      description={<>{v.action} <span className="text-stone-400">· {v.example}</span></>} />
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card>
            <CardHeader icon={<Languages />} title="Dictation settings" />
            {!d ? <div className="px-5 pb-5 space-y-3"><Skeleton className="h-9" /><Skeleton className="h-9" /></div> : (
              <div className="px-5 pb-5 space-y-4">
                <Field label="Language"><Segmented value={d.language} onChange={(v) => dict.setData({ ...d, language: v })} options={LANGS} /></Field>
                <Field label="Punctuation"><Segmented value={d.punctuation} onChange={(v) => dict.setData({ ...d, punctuation: v })} options={[{ id: 'auto', label: 'Automatic' }, { id: 'spoken', label: 'Spoken ("full stop")' }]} /></Field>
                <Field label="Medical vocabulary pack" hint="Improves recognition of drug names, eponyms and abbreviations">
                  <Select value={d.vocabulary} onChange={(e) => dict.setData({ ...d, vocabulary: e.target.value })}>{['Cardiology', 'Endocrinology', 'Pediatrics', 'OBGYN', 'Orthopedics', 'Dermatology', 'Psychiatry', 'General medicine'].map((s) => <option key={s}>{s}</option>)}</Select>
                </Field>
                <Toggle checked={d.translateToEnglish} onChange={(v) => dict.setData({ ...d, translateToEnglish: v })} label="Translate to English for the note" description="Original language kept alongside for audit" />
                <Button variant="secondary" loading={savingDict} onClick={async () => { setSavingDict(true); await scribeApi.saveDictation(d); setSavingDict(false); toast.success('Dictation settings saved') }}>Save settings</Button>
              </div>
            )}
          </Card>
        </div>
      </div>
      {d && <TryDictation settings={d} macros={macros.data ?? []} />}
      <Mounted value={edit}>{(edit, isOpen) => <MacroModal open={isOpen} macro={edit} onClose={() => setEdit(null)} onSaved={(r) => { macros.setData(r); setEdit(null) }} />}</Mounted>
    </div>
  )
}

function TryDictation({ settings, macros }: { settings: DictationSettings; macros: Macro[] }) {
  const toast = useToast()
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const [translated, setTranslated] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => () => { if (timer.current) clearInterval(timer.current) }, [])
  const sample = DICTATION_SAMPLES[settings.language]
  const start = () => {
    if (listening) { if (timer.current) clearInterval(timer.current); setListening(false); return }
    const target = settings.language === 'en' ? formatDictation(sample.text) : sample.text
    const words = target.split(' ')
    const base = text ? text.trimEnd() + ' ' : ''
    let i = 0
    setTranslated(null)
    setListening(true)
    timer.current = setInterval(() => {
      i++
      setText(base + words.slice(0, i).join(' '))
      if (i >= words.length) {
        if (timer.current) clearInterval(timer.current)
        setListening(false)
        if (settings.language !== 'en' && settings.translateToEnglish && sample.english) { setTranslated(sample.english); toast.ai('Dictation translated to English for the note') }
      }
    }, 140)
  }
  return (
    <Card>
      <CardHeader icon={<Radio />} title="Try dictation" subtitle={`${LANGS.find((l) => l.id === settings.language)?.label} · ${settings.vocabulary} vocabulary · ${settings.punctuation === 'auto' ? 'automatic' : 'spoken'} punctuation`}
        action={<Button variant={listening ? 'danger' : 'ai'} icon={listening ? <Square className="size-4" /> : <Mic className="size-4" />} onClick={start}>{listening ? 'Stop' : 'Dictate'}</Button>} />
      <div className="px-5 pb-5 grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div>
          <div className="relative">
            <Textarea value={text} onChange={(e) => { const r = expandTyped(e.target.value, macros); setText(r.value); if (r.hit) toast.info(`Macro ${r.hit.trigger} expanded`) }} className="min-h-[150px]" placeholder="Press Dictate and speak — or type a macro such as .safety followed by space." />
            {listening && <span className="absolute right-3 bottom-3 inline-flex items-end gap-[3px] h-5">{Array.from({ length: 10 }).map((_, i) => <span key={i} className="w-[3px] rounded-full bg-ai wave-bar" style={{ height: `${40 + ((i * 37) % 60)}%`, animationDelay: `${(i * 0.09) % 0.9}s` }} />)}</span>}
          </div>
          <div className="mt-2 flex items-center justify-between text-[12px] text-muted"><span>{text.split(/\s+/).filter(Boolean).length} words</span><button className="hover:text-ink cursor-pointer" onClick={() => { setText(''); setTranslated(null) }}>Clear</button></div>
        </div>
        <div className="rounded-xl bg-stone-50 border border-line p-4">
          <div className="text-[11.5px] uppercase tracking-wider font-semibold text-muted mb-2">What the engine does</div>
          <ul className="space-y-1.5 text-[13px] text-ink/80">
            <li className="flex gap-2"><Check className="size-4 text-emerald-600 shrink-0" /> Spoken numbers to clinical notation — "one fifty two over ninety four" → 152/94</li>
            <li className="flex gap-2"><Check className="size-4 text-emerald-600 shrink-0" /> Drug & dose normalisation — "seventy five milligrams" → 75 mg</li>
            <li className="flex gap-2"><Check className="size-4 text-emerald-600 shrink-0" /> Macros expand inline: {macros.slice(0, 4).map((m) => <code key={m.id} className="font-mono text-[12px] mx-0.5">{m.trigger}</code>)}</li>
          </ul>
          {translated && (
            <div className="mt-4 rounded-xl ai-border p-3 animate-fade-up">
              <div className="flex items-center justify-between mb-1.5"><span className="text-[12px] font-semibold">English for the note</span><AIBadge>Translated</AIBadge></div>
              <p className="text-[13px] leading-relaxed">{translated}</p>
              <HumanReviewNote className="mt-2" />
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}

function MacroModal({ open, macro, onClose, onSaved }: { open: boolean; macro: Macro; onClose: () => void; onSaved: (r: Macro[]) => void }) {
  const toast = useToast()
  const [m, setM] = useState<Macro>({ ...macro })
  const [busy, setBusy] = useState<'save' | 'del' | null>(null)
  const isNew = !macro.id
  const valid = /^\.[a-z0-9]{2,}$/i.test(m.trigger) && m.name.trim().length > 1 && m.expansion.trim().length > 3
  return (
    <Modal open={open} onClose={onClose} size="lg" title={isNew ? 'New text macro' : `Edit ${macro.trigger}`} subtitle="Placeholders in braces are filled from the current encounter."
      footer={<>
        {!isNew && <Button variant="ghost" className="mr-auto text-rose-600" loading={busy === 'del'} icon={<Trash2 className="size-4" />} onClick={async () => { setBusy('del'); const r = await scribeApi.deleteMacro(m.id); toast.success(`${m.trigger} deleted`); onSaved(r) }}>Delete</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button disabled={!valid} loading={busy === 'save'} onClick={async () => { setBusy('save'); const r = await scribeApi.saveMacro(m); toast.success(isNew ? `${m.trigger} created` : `${m.trigger} saved`); onSaved(r) }}>Save macro</Button>
      </>}>
      <div className="grid sm:grid-cols-[160px_1fr] gap-3">
        <Field label="Trigger" hint="Starts with a dot"><Input value={m.trigger} onChange={(e) => setM({ ...m, trigger: '.' + e.target.value.replace(/^\.+/, '').replace(/\s/g, '').toLowerCase() })} className="font-mono" /></Field>
        <Field label="Name"><Input value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} placeholder="e.g. Chest pain safety-net" /></Field>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Segmented value={m.scope} onChange={(v) => setM({ ...m, scope: v })} options={[{ id: 'personal', label: 'Personal' }, { id: 'org', label: 'Organisation' }]} />
      </div>
      <Field label="Expansion" className="mt-3"><Textarea value={m.expansion} onChange={(e) => setM({ ...m, expansion: e.target.value })} className="min-h-[110px]" /></Field>
      <div className="mt-2 flex flex-wrap gap-1.5">{PLACEHOLDERS.map((p) => <button key={p} onClick={() => setM({ ...m, expansion: m.expansion + `{${p}}` })} className="font-mono text-[11.5px] h-6 px-2 rounded-md border border-line hover:bg-stone-50 cursor-pointer">{`{${p}}`}</button>)}</div>
      <div className="mt-4 rounded-xl bg-stone-50 border border-line p-4">
        <div className="flex items-center justify-between mb-1.5"><span className="text-[11.5px] uppercase tracking-wider font-semibold text-muted">Live preview</span><span className="text-[11.5px] text-muted">for {MACRO_CONTEXT.patient}</span></div>
        <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap">{m.expansion ? expandMacro(m.expansion) : <span className="text-muted italic">Type an expansion to preview it.</span>}</p>
      </div>
    </Modal>
  )
}

// ===========================================================================
// Reliability & governance
// ===========================================================================
const statusStyle = { operational: { dot: 'bg-emerald-500', label: 'Operational', tone: 'success' }, degraded: { dot: 'bg-amber-500', label: 'Degraded', tone: 'warning' }, down: { dot: 'bg-rose-500', label: 'Unavailable', tone: 'danger' } } as const

function LockedSwitch({ label, description, tip }: { label: string; description: string; tip: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span><span className="flex items-center gap-1.5 text-sm font-medium">{label}<Lock className="size-3.5 text-muted" /></span><span className="block text-[13px] text-muted mt-0.5">{description}</span></span>
      <span className="relative group shrink-0" title={tip}>
        <span role="switch" aria-checked aria-disabled className="relative block h-6 w-11 rounded-full bg-brand opacity-70 cursor-not-allowed"><span className="absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow translate-x-5" /></span>
        <span className="pointer-events-none absolute right-0 top-8 z-20 w-60 rounded-xl bg-panel text-white text-[12px] leading-snug p-2.5 shadow-pop opacity-0 group-hover:opacity-100 transition">{tip}</span>
      </span>
    </div>
  )
}

function ReliabilityTab({ outage, setOutage, onManual }: { outage: boolean; setOutage: (v: boolean) => void; onManual: () => void }) {
  const toast = useToast()
  const nav = useNavigate()
  const services = useAsync(() => scribeApi.services(outage), [outage])
  const gov = useAsync(() => scribeApi.governance())
  const audit = useAsync(() => api.audit({ aiOnly: true }))
  const [saving, setSaving] = useState(false)
  const g = gov.data
  const set = (patch: Partial<Governance>) => g && gov.setData({ ...g, ...patch })
  const bars = (s: AIService) => Array.from({ length: 30 }, (_, i) => (s.status !== 'operational' && i >= 28 ? s.status : (i * 7 + s.p50) % 41 === 0 ? 'degraded' : 'operational'))

  return (
    <div className="space-y-6 animate-fade-up">
      <Card className="overflow-hidden">
        <CardHeader icon={<Activity />} title="AI service status" subtitle="Latency (p50 / p95), 30-day uptime and fallback behaviour"
          action={<div className="rounded-xl border border-line px-3 py-2 bg-stone-50"><Toggle checked={outage} onChange={(v) => { setOutage(v); v ? toast.info('Simulated outage — manual documentation mode on') : toast.success('AI services restored') }} label={<span className="text-[13px] whitespace-nowrap">Simulate AI outage</span>} /></div>} />
        {services.loading ? <SkeletonRows rows={5} /> : (
          <div className="divide-y divide-line border-t border-line">
            {services.data?.map((s) => {
              const st = statusStyle[s.status]
              return (
                <div key={s.id} className="px-5 py-4 grid md:grid-cols-[1.3fr_0.8fr_1.2fr] gap-3 md:items-center">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={cn('size-2.5 rounded-full shrink-0', st.dot, s.status !== 'operational' && 'animate-pulse')} />
                    <div className="min-w-0"><div className="text-[14px] font-medium">{s.name}</div><div className="text-[12px] text-muted truncate">{s.model} · {s.calls24h.toLocaleString()} calls / 24h</div></div>
                    <Badge tone={st.tone} className="ml-auto md:hidden">{st.label}</Badge>
                  </div>
                  <div className="flex items-center gap-4 text-[12.5px]">
                    <Badge tone={st.tone} className="hidden md:inline-flex">{st.label}</Badge>
                    <span className="tabular-nums text-muted">{s.status === 'down' ? '—' : `${s.p50} / ${s.p95} ms`}</span>
                  </div>
                  <div className="min-w-0">
                    {s.status === 'operational' ? (
                      <div className="flex items-center gap-3">
                        <div className="flex-1 flex gap-[2px] h-6">{bars(s).map((b, i) => <span key={i} className={cn('flex-1 rounded-sm', b === 'operational' ? 'bg-emerald-400/80' : 'bg-amber-400')} />)}</div>
                        <span className="text-[12px] tabular-nums text-muted w-14 text-right">{s.uptime}%</span>
                      </div>
                    ) : <div className="text-[12.5px] text-amber-900 bg-amber-50 rounded-lg px-2.5 py-1.5"><b>Fallback:</b> {s.fallback}</div>}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      {outage && (
        <Card className="p-5 animate-fade-up ring-1 ring-amber-200">
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="flex-1"><div className="font-semibold text-[15px]">Manual documentation mode is active</div><p className="text-[13px] text-muted">Clinical work continues without AI. Nothing is blocked; AI drafts are simply not offered until services recover.</p></div>
            <Button icon={<FileText className="size-4" />} onClick={onManual}>Open manual note</Button>
          </div>
          <div className="mt-4 grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {[
              { i: <BookOpen className="size-4" />, t: 'Templates & libraries', d: 'All specialty templates load from local cache' },
              { i: <Keyboard className="size-4" />, t: 'Macros & keyboard', d: 'Text macros expand offline in every note field' },
              { i: <Library className="size-4" />, t: 'Manual coding', d: 'ICD-10 / CPT search, favourites and code sets' },
              { i: <Mic className="size-4" />, t: 'Audio buffering', d: 'Encrypted on-device; transcribed on recovery' },
            ].map((x) => <div key={x.t} className="rounded-xl border border-line p-3.5"><span className="size-8 rounded-lg bg-emerald-50 text-emerald-700 grid place-items-center">{x.i}</span><div className="mt-2.5 text-[13.5px] font-semibold flex items-center gap-1.5">{x.t}<CheckCircle2 className="size-3.5 text-emerald-600" /></div><div className="text-[12.5px] text-muted mt-0.5">{x.d}</div></div>)}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card>
          <CardHeader icon={<ShieldCheck />} title={<span className="flex items-center gap-2">Human-in-the-loop policy <AIBadge>Appendix A</AIBadge></span>} subtitle="Organisation-wide controls for AI clinical outputs" />
          {!g ? <div className="px-5 pb-5 space-y-3"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div> : (
            <div className="px-5 pb-5 space-y-5">
              <LockedSwitch label="Require clinician approval" description="No AI note, code or reply reaches a patient or claim without explicit sign-off" tip="Locked on by platform policy. Required by the client specification (Appendix A) and cannot be disabled." />
              <LockedSwitch label="Auto-label AI content" description="AI-generated text carries a visible label in the chart, exports and patient views" tip="Locked on. All AI suggestions are clearly labelled — a non-negotiable platform rule." />
              <Toggle checked={g.storeTranscripts} onChange={(v) => set({ storeTranscripts: v })} label="Keep transcripts with the signed note" description="Text transcript retained for explainability; audio follows the retention rule below" />
              <Toggle checked={g.allowPatientFacing} onChange={(v) => set({ allowPatientFacing: v })} label="Offer AI-drafted patient summaries" description="Plain-language visit summaries drafted for clinician approval before sending" />
              <div>
                <div className="flex items-center justify-between text-sm font-medium"><span>Hide code suggestions below</span><span className="tabular-nums text-brand-700">{Math.round(g.minConfidence * 100)}%</span></div>
                <input type="range" min={30} max={80} step={5} value={Math.round(g.minConfidence * 100)} onChange={(e) => set({ minConfidence: Number(e.target.value) / 100 })} className="w-full mt-2" aria-label="Minimum confidence" />
              </div>
              <div>
                <div className="text-sm font-medium mb-1.5">Delete encounter audio after transcription</div>
                <Segmented value={g.audioRetention} onChange={(v) => set({ audioRetention: v })} options={[{ id: '24h', label: '24 hours' }, { id: '7d', label: '7 days' }, { id: '30d', label: '30 days' }]} />
                <p className="text-[12px] text-muted mt-1.5">Hard-deleted by nightly lifecycle job; legal holds override. Deletion events are written to the audit log.</p>
              </div>
              <Button loading={saving} onClick={async () => { setSaving(true); await scribeApi.saveGovernance(g); setSaving(false); toast.success('AI governance policy saved · change logged') }}>Save policy</Button>
            </div>
          )}
        </Card>
        <Card className="overflow-hidden self-start">
          <CardHeader icon={<Sparkles />} title="AI audit & explainability" subtitle="Every AI output stores input context, model version, output, clinician decision and edit diff"
            action={<Button size="sm" variant="secondary" icon={<ExternalLink className="size-3.5" />} onClick={() => nav('/app/audit')}>View AI audit trail</Button>} />
          {audit.loading ? <SkeletonRows rows={5} /> : (
            <div className="divide-y divide-line border-t border-line">
              {audit.data?.slice(0, 6).map((e) => (
                <div key={e.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="flex-1 min-w-0"><div className="text-[13px] font-medium truncate">{e.action}</div><div className="text-[11.5px] text-muted truncate">{e.actor} · {e.resource} · {ago(e.at)}</div></div>
                  <AIBadge className="hidden sm:inline-flex whitespace-nowrap">{e.model}</AIBadge>
                  <StatusBadge status={e.outcome} />
                </div>
              ))}
            </div>
          )}
          <div className="px-5 py-3 border-t border-line text-[12px] text-muted flex items-center gap-1.5"><Lock className="size-3.5" /> Append-only, hash-chained log · retained 7 years · {providerName('p1')} and all staff covered</div>
        </Card>
      </div>
    </div>
  )
}

