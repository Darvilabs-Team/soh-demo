import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  Activity, ArrowLeft, ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Clock, Eye, FileText, FileUp, Flame, FlaskConical,
  Focus, HeartPulse, Layers, Link2, Loader2, Pause, Pill, Play, RotateCcw, Share2, ShieldAlert, ShieldCheck,
  Stethoscope, Trash2, Watch,
} from 'lucide-react'
import {
  AIBadge, Badge, Button, Card, HumanReviewNote, Input, Progress, Skeleton, Tabs,
} from './ui'
import { BodyTwin3D, type LayerMode } from './BodyTwin3D'
import { DOMAIN_META, HealthLogComposer } from './DailyHealthLogger'
import {
  computeTwinState,
  getOrganDeepDive,
  ORGAN_LIST,
  ORGANS,
  SAMPLE_LAB_TEMPLATES,
  twinApi,
  useTwinStore,
  type BodySex,
  type InputSource,
  type LogDomain,
  type OrganHistoryEvent,
  type OrganId,
  type StressLevel,
} from '../lib/mock/bodyTwin'
import { ROLE_USER, useAiOutage, useSession, useToast } from '../lib/hooks'
import { cn } from '../lib/utils'

type PanelTab = 'connections' | 'log' | 'labs'
type OrganDetailTab = 'signals' | 'history'

const LEVEL_BADGE: Record<StressLevel, { label: string; tone: 'success' | 'warning' | 'danger'; bar: 'success' | 'warning' | 'danger' }> = {
  optimal: { label: 'Optimal', tone: 'success', bar: 'success' },
  watch: { label: 'Watch', tone: 'warning', bar: 'warning' },
  elevated: { label: 'Elevated stress', tone: 'warning', bar: 'warning' },
  high: { label: 'High strain', tone: 'danger', bar: 'danger' },
}

const SOURCE_STYLE: Record<InputSource, { label: string; cls: string }> = {
  wearable: { label: 'Wearable', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
  lab: { label: 'Lab report', cls: 'bg-ai-50 text-ai ring-ai-100' },
  log: { label: 'User log', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
}

const HISTORY_ICON: Record<OrganHistoryEvent['kind'], { cls: string; label: string }> = {
  clinical: { cls: 'bg-brand-50 text-brand-700', label: 'Encounter' },
  imaging: { cls: 'bg-indigo-50 text-indigo-700', label: 'Imaging' },
  rx: { cls: 'bg-emerald-50 text-emerald-700', label: 'Prescription' },
  lab: { cls: 'bg-ai-50 text-ai', label: 'Lab' },
  wearable: { cls: 'bg-sky-50 text-sky-700', label: 'Wearable' },
  log: { cls: 'bg-amber-50 text-amber-800', label: 'Patient Log' },
}

export function BodyTwinWorkspace({
  mode,
  initialSex = 'M',
  initialOrgan = null,
  patientName = 'Rajesh Kumar Shrestha',
  patientId,
}: {
  mode: 'patient' | 'clinician'
  initialSex?: BodySex
  initialOrgan?: OrganId | null
  patientName?: string
  patientId?: string
}) {
  const nav = useNavigate()
  const toast = useToast()
  const { role } = useSession()
  const [aiDown] = useAiOutage()
  const clinicianName = ROLE_USER[role ?? 'provider'].name

  const store = useTwinStore(patientId)
  const [sex, setSex] = useState<BodySex>(initialSex)
  const [layer, setLayer] = useState<LayerMode>('twin')
  const [selected, setSelected] = useState<OrganId | null>(initialOrgan)
  const [isolated, setIsolated] = useState(true)
  const [organSubTab, setOrganSubTab] = useState<OrganDetailTab>('signals')
  const [tab, setTab] = useState<PanelTab>('connections')
  const [dayOffset, setDayOffset] = useState(0) // -30..0
  const [playing, setPlaying] = useState(false)
  const [autoRotate, setAutoRotate] = useState(true)
  const [camPreset, setCamPreset] = useState<{ id: 'full' | 'front' | 'back' | 'focus'; seq: number }>({ id: 'full', seq: 0 })

  // Action pending states
  const [syncingDev, setSyncingDev] = useState<string | null>(null)
  const [uploadingLab, setUploadingLab] = useState<number | 'file' | null>(null)
  const [sharing, setSharing] = useState(false)
  const [validating, setValidating] = useState(false)
  const [clinNote, setClinNote] = useState('')

  // Quick log domain state
  const [logDomain, setLogDomain] = useState<LogDomain>('food')

  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { setSex(initialSex) }, [initialSex])
  useEffect(() => {
    if (initialOrgan) {
      setSelected(initialOrgan)
      setIsolated(true)
      setTab('connections')
    }
  }, [initialOrgan])

  // Timeline playback loop (-30 -> 0)
  useEffect(() => {
    if (!playing) return
    const iv = setInterval(() => {
      setDayOffset((d) => {
        if (d >= 0) { setPlaying(false); return 0 }
        return d + 1
      })
    }, 260)
    return () => clearInterval(iv)
  }, [playing])

  const computed = useMemo(() => (store ? computeTwinState(store, dayOffset) : null), [store, dayOffset])

  const sortedOrgans = useMemo(() => {
    if (!computed) return []
    return ORGAN_LIST.map((id) => computed.organs[id]).sort((a, b) => b.score - a.score)
  }, [computed])

  const selectedOrgan = computed && selected ? computed.organs[selected] : null

  const handleSelectOrgan = (id: OrganId | null) => {
    setSelected(id)
    if (id) {
      setIsolated(true)
      setTab('connections')
    }
  }

  const handleStepOrgan = (dir: -1 | 1) => {
    if (!sortedOrgans.length) return
    const curIdx = selected ? sortedOrgans.findIndex((o) => o.id === selected) : 0
    const nextIdx = (curIdx + dir + sortedOrgans.length) % sortedOrgans.length
    handleSelectOrgan(sortedOrgans[nextIdx].id)
  }

  const handleResetView = () => {
    setSelected(null)
    setCamPreset((c) => ({ id: 'full', seq: c.seq + 1 }))
  }

  const handleToggleDevice = async (devId: string, name: string, wasConnected: boolean) => {
    setSyncingDev(devId)
    await twinApi.toggleDevice(devId)
    setSyncingDev(null)
    toast.success(wasConnected ? `${name} disconnected · 3D model updated` : `${name} connected & synced · 3D stress map recalculated`)
  }

  const handleUploadLab = async (templateIdx: number, filename?: string) => {
    setUploadingLab(filename ? 'file' : templateIdx)
    const { report } = await twinApi.uploadLab(templateIdx, filename)
    setUploadingLab(null)
    setDayOffset(0)
    const topOrgan = report.biomarkers.find((b) => b.flag !== 'normal')?.organ ?? 'liver'
    handleSelectOrgan(topOrgan)
    toast.ai(`Extracted ${report.biomarkers.length} biomarkers from ${report.title} → isolating ${ORGANS[topOrgan].name}`)
  }

  const handleShare = async () => {
    setSharing(true)
    const res = await twinApi.shareSnapshot('Dr. Ananya Sharma')
    setSharing(false)
    toast.success(`3D snapshot ${res.ref} shared with ${res.recipient}`)
  }

  const handleValidate = async (oid: OrganId) => {
    setValidating(true)
    await twinApi.validateOrgan(oid, clinicianName, clinNote.trim() || 'Correlation reviewed and clinically consistent with patient presentation.')
    setClinNote('')
    setValidating(false)
    toast.success(`AI correlation for ${ORGANS[oid].name} signed & logged to audit trail`)
  }

  if (!store || !computed) {
    return (
      <div className="grid xl:grid-cols-[1.35fr_1fr] gap-6">
        <Skeleton className="h-[620px] rounded-3xl" />
        <Skeleton className="h-[620px] rounded-3xl" />
      </div>
    )
  }

  const overallLevel = computed.overallStress >= 75 ? 'high' : computed.overallStress >= 55 ? 'elevated' : computed.overallStress >= 30 ? 'watch' : 'optimal'
  const connectedCount = store.devices.filter((d) => d.connected).length

  // Build dynamic 90d trend + combined longitudinal history for the selected organ
  const deepDive = selectedOrgan ? getOrganDeepDive(selectedOrgan.id, patientId) : null
  const organTrend = deepDive && selectedOrgan
    ? deepDive.trend90d.map((pt, idx, arr) => (idx === arr.length - 1 ? { ...pt, stress: selectedOrgan.score } : pt))
    : []
  const organTimeline: OrganHistoryEvent[] = selectedOrgan && deepDive
    ? [
        ...selectedOrgan.factors.map((f) => ({
          id: `live-${f.id}`,
          date: f.timestamp,
          kind: f.source as OrganHistoryEvent['kind'],
          title: f.label,
          detail: f.detail,
          clinicianOrSource: f.sourceLabel,
          badge: f.impact > 0 ? `+${f.impact} pts` : `${f.impact} pts`,
          flag: (f.impact < 0 ? 'normal' : f.severity === 'high' ? 'alert' : 'watch') as 'normal' | 'alert' | 'watch',
        })),
        ...deepDive.history,
      ]
    : []

  return (
    <div className="space-y-4">
      {aiDown && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-[12.5px] text-amber-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <ShieldAlert className="size-4 shrink-0 text-amber-700" />
            <span><b>Automated correlation degraded:</b> displaying deterministic wearable vitals, laboratory reference values, and longitudinal EHR history. Automated PDF lab parsing is temporarily paused.</span>
          </span>
          <Badge tone="warning">Fallback mode</Badge>
        </div>
      )}

      {/* Medical disclaimer / Appendix A banner */}
      {mode === 'patient' ? (
        <div className="rounded-xl bg-amber-50/80 border border-amber-200/80 px-4 py-2.5 text-[12.5px] text-amber-900 flex gap-2.5">
          <ShieldAlert className="size-4 shrink-0 mt-0.5 text-amber-700" />
          <span>
            <b>Decision-support visualization, not a medical diagnosis.</b> Select any organ to isolate it in 3D and inspect its recorded vitals, biomarkers, and clinical history. Review findings with your care team.
          </span>
        </div>
      ) : (
        <div className="rounded-xl bg-stone-50 border border-line px-4 py-2.5 text-[12.5px] text-ink flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AIBadge>3D Twin</AIBadge>
            <span>Physiological strain model for <b>{patientName}</b> — select any organ for isolated 3D inspection & longitudinal chart history.</span>
          </span>
          <HumanReviewNote />
        </div>
      )}

      {/* Front-and-center Linked Connected Devices Strip */}
      <Card className="p-3 sm:px-4 sm:py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 animate-fade-up">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink whitespace-nowrap mr-1">
            <Watch className="size-4 text-brand" />
            Devices
            <Badge tone={connectedCount > 0 ? 'success' : 'neutral'} dot={connectedCount > 0}>
              {connectedCount} live
            </Badge>
          </span>
          {store.devices.map((d) => {
            const busy = syncingDev === d.id
            const primaryMetric = d.metrics[0]?.value
            return (
              <button
                key={d.id}
                disabled={busy}
                onClick={() => handleToggleDevice(d.id, d.name, d.connected)}
                title={d.connected ? `Streaming (${d.lastSync}) — click to pause` : 'Disconnected — click to connect & stream into 3D Twin'}
                className={cn(
                  'h-8 px-2.5 rounded-xl border text-[12px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60',
                  d.connected
                    ? 'border-brand/40 bg-brand-50/50 text-ink hover:bg-brand-50'
                    : 'border-line bg-stone-50/70 text-muted hover:text-ink hover:border-stone-300',
                )}
              >
                <span className={cn('size-2 rounded-full shrink-0', d.connected ? 'bg-emerald-500 animate-pulse' : 'bg-stone-300')} />
                <span className="truncate max-w-[130px]">{d.name}</span>
                {d.connected && primaryMetric && (
                  <span className="text-[11px] font-semibold text-brand-700 tabular-nums hidden xl:inline">· {primaryMetric}</span>
                )}
              </button>
            )
          })}
        </div>

        <Button
          size="sm"
          variant="secondary"
          className="shrink-0 whitespace-nowrap"
          onClick={() => nav(mode === 'patient' ? '/portal/devices' : '/app/monitoring')}
        >
          {mode === 'patient' ? 'Open Device Hub' : 'RPM Devices'} <ArrowRight className="size-3.5" />
        </Button>
      </Card>

      <div className="grid xl:grid-cols-[1.35fr_1fr] gap-5 items-start">
        {/* ================= LEFT: 3D INTERACTIVE STAGE ================= */}
        <div className="relative rounded-2xl overflow-hidden bg-gradient-to-b from-[#07141d] via-[#0a1d29] to-[#061119] text-white border border-slate-800 shadow-card">
          {/* Top floating controls */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-2">
            {selectedOrgan ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleResetView}
                  className="h-8 px-3 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <ArrowLeft className="size-3.5" /> Full body
                </button>
                <div className="inline-flex p-0.5 rounded-xl bg-white/[0.08] ring-1 ring-white/10">
                  <button
                    onClick={() => setIsolated(true)}
                    className={cn(
                      'h-7 px-2.5 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 transition cursor-pointer',
                      isolated ? 'bg-brand text-white shadow-sm' : 'text-white/65 hover:text-white',
                    )}
                  >
                    <Focus className="size-3.5" /> Isolated 3D
                  </button>
                  <button
                    onClick={() => setIsolated(false)}
                    className={cn(
                      'h-7 px-2.5 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 transition cursor-pointer',
                      !isolated ? 'bg-white text-panel shadow-sm' : 'text-white/65 hover:text-white',
                    )}
                  >
                    In-Body
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Male / Female anatomy toggle */}
                <div className="inline-flex p-1 rounded-xl bg-white/[0.08] backdrop-blur-md ring-1 ring-white/10">
                  {([['M', 'Male'], ['F', 'Female']] as const).map(([code, label]) => (
                    <button
                      key={code}
                      onClick={() => setSex(code)}
                      className={cn(
                        'h-7 px-3 rounded-lg text-[12.5px] font-medium transition cursor-pointer',
                        sex === code ? 'bg-brand text-white shadow-sm' : 'text-white/65 hover:text-white',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Layer mode toggle */}
                <div className="inline-flex p-1 rounded-xl bg-white/[0.08] backdrop-blur-md ring-1 ring-white/10">
                  {([
                    ['twin', 'Twin', <Layers key="t" className="size-3.5" />],
                    ['organs', 'X-Ray', <Eye key="x" className="size-3.5" />],
                    ['heatmap', 'Stress Map', <Flame key="h" className="size-3.5" />],
                  ] as const).map(([id, label, icon]) => (
                    <button
                      key={id}
                      onClick={() => setLayer(id)}
                      className={cn(
                        'h-7 px-2.5 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 transition cursor-pointer',
                        layer === id ? 'bg-white text-panel shadow-sm' : 'text-white/65 hover:text-white',
                      )}
                    >
                      {icon}{label}
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* Camera presets */}
            <div className="flex items-center gap-1.5 ml-auto">
              <button
                onClick={() => setCamPreset((c) => ({ id: 'front', seq: c.seq + 1 }))}
                className="h-8 px-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[12px] text-white/80 cursor-pointer transition"
              >
                Front
              </button>
              <button
                onClick={() => setCamPreset((c) => ({ id: 'back', seq: c.seq + 1 }))}
                className="h-8 px-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[12px] text-white/80 cursor-pointer transition"
              >
                Back
              </button>
              {!selectedOrgan && (
                <button
                  onClick={handleResetView}
                  title="Reset camera"
                  className="h-8 px-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[12px] text-white/80 inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <RotateCcw className="size-3.5" /> Reset
                </button>
              )}
              <button
                onClick={() => setAutoRotate((a) => !a)}
                title="Toggle 360° orbit"
                className={cn(
                  'h-8 px-2.5 rounded-lg text-[12px] inline-flex items-center gap-1 cursor-pointer transition',
                  autoRotate ? 'bg-brand/30 text-teal-200 ring-1 ring-brand/50' : 'bg-white/[0.08] text-white/60 hover:text-white',
                )}
              >
                360°
              </button>
            </div>
          </div>

          {/* Sleek top telemetry bar */}
          <div className="relative z-10 flex flex-wrap items-center gap-3 px-4 py-2 border-y border-white/[0.08] bg-white/[0.03] text-[12px]">
            {selectedOrgan ? (
              <>
                <span className="text-teal-300 font-semibold">{selectedOrgan.meta.name}</span>
                <span className="text-white/35">·</span>
                <span className="font-display text-[18px] leading-none font-semibold tabular-nums">{selectedOrgan.score}</span>
                <span className="text-white/40">/100</span>
                <span className={cn(
                  'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold',
                  selectedOrgan.level === 'high' ? 'bg-rose-500/20 text-rose-300' : selectedOrgan.level === 'elevated' ? 'bg-orange-500/20 text-orange-300' : selectedOrgan.level === 'watch' ? 'bg-amber-500/20 text-amber-200' : 'bg-emerald-500/20 text-emerald-300',
                )}>
                  <span className="size-1.5 rounded-full bg-current" />
                  {LEVEL_BADGE[selectedOrgan.level].label}
                </span>
                <div className="ml-auto flex items-center gap-1">
                  <button
                    onClick={() => handleStepOrgan(-1)}
                    className="size-7 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] grid place-items-center cursor-pointer"
                    title="Previous organ"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <button
                    onClick={() => handleStepOrgan(1)}
                    className="size-7 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] grid place-items-center cursor-pointer"
                    title="Next organ"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-white/50 uppercase tracking-wider text-[10.5px] font-semibold">Systemic stress</span>
                  <span className="font-display text-[20px] leading-none font-semibold tabular-nums">{computed.overallStress}</span>
                  <span className="text-white/40">/100</span>
                  <span className={cn(
                    'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold',
                    overallLevel === 'high' ? 'bg-rose-500/20 text-rose-300' : overallLevel === 'elevated' ? 'bg-orange-500/20 text-orange-300' : overallLevel === 'watch' ? 'bg-amber-500/20 text-amber-200' : 'bg-emerald-500/20 text-emerald-300',
                  )}>
                    <span className="size-1.5 rounded-full bg-current" />
                    {LEVEL_BADGE[overallLevel].label}
                  </span>
                </div>
                <div className="h-4 w-px bg-white/10 hidden sm:block" />
                <div className="flex items-center gap-1.5 text-white/80">
                  <HeartPulse className="size-3.5 text-rose-400 animate-pulse" />
                  <span className="font-semibold tabular-nums">{computed.liveHr} bpm</span>
                  <span className="text-white/45 hidden md:inline">· live pulse</span>
                </div>
                {computed.pathways.length > 0 && (
                  <>
                    <div className="h-4 w-px bg-white/10 hidden sm:block" />
                    <div className="flex items-center gap-1.5 text-amber-200/90">
                      <Link2 className="size-3.5" />
                      <span className="font-medium">{computed.pathways.length} cross-organ {computed.pathways.length === 1 ? 'pathway' : 'pathways'}</span>
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          {/* 3D WebGL Canvas */}
          <div className="h-[540px] sm:h-[600px] w-full">
            <BodyTwin3D
              sex={sex}
              layer={layer}
              organs={computed.organs}
              pathways={computed.pathways}
              selected={selected}
              isolated={isolated}
              onSelect={handleSelectOrgan}
              liveHr={computed.liveHr}
              autoRotate={autoRotate}
              cameraPreset={camPreset}
              patientId={patientId}
            />
          </div>

          {/* Bottom floating 30-day timeline scrubber + legend */}
          <div className="relative z-10 px-4 pb-4 pt-2 border-t border-white/10 bg-[#051018]/90 backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => {
                  if (!playing && dayOffset === 0) setDayOffset(-30)
                  setPlaying((p) => !p)
                }}
                className="size-9 rounded-xl bg-brand hover:brightness-110 text-white grid place-items-center shrink-0 cursor-pointer transition"
                aria-label={playing ? 'Pause timeline' : 'Play 30-day progression'}
              >
                {playing ? <Pause className="size-4" /> : <Play className="size-4 ml-0.5" />}
              </button>
              <div className="flex-1 min-w-[180px]">
                <div className="flex items-center justify-between text-[11.5px] mb-1">
                  <span className="text-white/60">30-day stress scrubber</span>
                  <span className="font-semibold text-teal-300 tabular-nums">
                    {dayOffset === 0 ? 'Today · Live' : `${Math.abs(dayOffset)} days ago`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-30}
                  max={0}
                  value={dayOffset}
                  onChange={(e) => { setPlaying(false); setDayOffset(Number(e.target.value)) }}
                  className="w-full accent-[var(--brand)] cursor-pointer"
                />
              </div>
              <div className="hidden sm:flex items-center gap-3 text-[11px] text-white/60 pl-2 border-l border-white/10">
                {([['#14b8a6', 'Optimal'], ['#f59e0b', 'Watch'], ['#f97316', 'Elevated'], ['#f43f5e', 'High']] as const).map(([c, l]) => (
                  <span key={l} className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-full" style={{ background: c }} />{l}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ================= RIGHT: INTELLIGENCE, SINGLE-ORGAN HISTORY & INGESTION PANEL ================= */}
        <Card className="overflow-hidden animate-fade-up">
          <Tabs<PanelTab>
            className="px-3 pt-1"
            value={tab}
            onChange={setTab}
                            tabs={[
              { id: 'connections', label: selectedOrgan ? selectedOrgan.meta.name.split(' & ')[0] : 'Body systems', count: selectedOrgan ? selectedOrgan.factors.length : computed.pathways.length || undefined },
              { id: 'log', label: 'Daily logs', count: store.logs.length },
              { id: 'labs', label: 'Labs', count: store.labs.length },
            ]}
          />

          <div className="p-5 max-h-[660px] overflow-y-auto scroll-thin">
            {/* ---------- TAB 1A: DEDICATED SINGLE-ORGAN VIEW (Details + 90d Trend + Longitudinal History) ---------- */}
            {tab === 'connections' && selectedOrgan && deepDive && (
              <div className="space-y-5 animate-fade-up" key={selectedOrgan.id}>
                {/* Back to all systems + Prev/Next organ switcher */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={handleResetView}
                    className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-brand hover:underline cursor-pointer"
                  >
                    <ArrowLeft className="size-3.5" /> All 8 body systems
                  </button>
                  <div className="inline-flex items-center gap-1">
                    <button onClick={() => handleStepOrgan(-1)} className="h-7 px-2 rounded-lg border border-line hover:bg-stone-50 text-xs inline-flex items-center gap-1 cursor-pointer">
                      <ChevronLeft className="size-3.5" /> Prev
                    </button>
                    <button onClick={() => handleStepOrgan(1)} className="h-7 px-2 rounded-lg border border-line hover:bg-stone-50 text-xs inline-flex items-center gap-1 cursor-pointer">
                      Next <ChevronRight className="size-3.5" />
                    </button>
                  </div>
                </div>

                {/* Organ Hero Score Card */}
                <div className="rounded-2xl border border-line bg-stone-50/70 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-[17px]">{selectedOrgan.meta.name}</h3>
                        <Badge tone={LEVEL_BADGE[selectedOrgan.level].tone} dot>{LEVEL_BADGE[selectedOrgan.level].label}</Badge>
                      </div>
                      <div className="text-[12px] text-muted mt-0.5">
                        {mode === 'clinician' ? selectedOrgan.meta.icdHint : `${selectedOrgan.meta.system} · ${selectedOrgan.meta.specialty}`}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-display text-[30px] leading-none font-semibold tabular-nums">{selectedOrgan.score}</div>
                      <div className="text-[11px] text-muted">stress / 100</div>
                    </div>
                  </div>
                  <Progress value={selectedOrgan.score} tone={LEVEL_BADGE[selectedOrgan.level].bar} />
                  <p className="text-[13.5px] text-ink/85 leading-relaxed">
                    {mode === 'clinician' ? selectedOrgan.meta.clinicalNote[selectedOrgan.level] : selectedOrgan.meta.patientSummary[selectedOrgan.level]}
                  </p>
                </div>

                {/* 4 Organ-Specific Physiological Vitals KPIs */}
                <div className="grid grid-cols-2 gap-2.5">
                  {deepDive.vitals.map((v) => (
                    <div key={v.label} className="rounded-xl border border-line bg-surface px-3.5 py-2.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11.5px] text-muted font-medium">{v.label}</span>
                        <span
                          className={cn(
                            'size-2 rounded-full',
                            v.status === 'high' ? 'bg-rose-500' : v.status === 'elevated' ? 'bg-orange-500' : v.status === 'watch' ? 'bg-amber-500' : 'bg-emerald-500',
                          )}
                        />
                      </div>
                      <div className="text-[15px] font-semibold tabular-nums mt-0.5">{v.value}</div>
                      <div className="text-[11px] text-muted mt-0.5 truncate">{v.sub}</div>
                    </div>
                  ))}
                </div>

                {/* Sub-tabs: History & 90d Trend vs Active Causal Signals */}
                <div className="inline-flex p-1 rounded-xl bg-stone-100 border border-line w-full">
                  <button
                    onClick={() => setOrganSubTab('signals')}
                    className={cn(
                      'flex-1 h-8 rounded-lg text-[12.5px] font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5',
                      organSubTab === 'signals' ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink',
                    )}
                  >
                    <Activity className="size-3.5 text-brand" /> Active signals ({selectedOrgan.factors.length})
                  </button>
                  <button
                    onClick={() => setOrganSubTab('history')}
                    className={cn(
                      'flex-1 h-8 rounded-lg text-[12.5px] font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5',
                      organSubTab === 'history' ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink',
                    )}
                  >
                    <Clock className="size-3.5 text-brand" /> 90d trend & history ({organTimeline.length})
                  </button>
                </div>

                {organSubTab === 'signals' ? (
                  <div className="space-y-4">
                    {/* Causal Evidence Chain */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11.5px] font-semibold uppercase tracking-wider text-muted">Why {selectedOrgan.meta.name.split(' & ')[0]} is affected</span>
                        <AIBadge>Causal link</AIBadge>
                      </div>
                      {selectedOrgan.factors.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-line p-4 text-center text-[13px] text-muted">
                          No elevated stress signals on this organ right now. Switch to <b>90d trend & history</b> to view longitudinal baseline records.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {selectedOrgan.factors.map((f) => (
                            <div key={f.id} className="rounded-xl border border-line bg-surface p-3.5 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className={cn('inline-flex items-center px-2 h-5 rounded-md text-[11px] font-semibold ring-1 ring-inset', SOURCE_STYLE[f.source].cls)}>
                                  {f.sourceLabel}
                                </span>
                                <span className={cn('text-[12px] font-bold tabular-nums', f.impact < 0 ? 'text-emerald-600' : 'text-rose-600')}>
                                  {f.impact > 0 ? `+${f.impact} pts` : `${f.impact} pts · Protective`}
                                </span>
                              </div>
                              <div className="text-[13.5px] font-semibold text-ink">{f.label}</div>
                              <p className="text-[12.5px] text-muted leading-snug">{f.detail}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Connected organs for THIS organ */}
                    {computed.pathways.filter((pw) => pw.from === selectedOrgan.id || pw.to === selectedOrgan.id || pw.via === selectedOrgan.id).length > 0 && (
                      <div>
                        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2 flex items-center gap-1.5">
                          <Link2 className="size-3.5 text-brand" /> Linked upstream / downstream organs
                        </div>
                        <div className="space-y-2">
                          {computed.pathways
                            .filter((pw) => pw.from === selectedOrgan.id || pw.to === selectedOrgan.id || pw.via === selectedOrgan.id)
                            .map((pw) => (
                              <div key={pw.id} className="rounded-xl ai-border p-3.5 space-y-1.5">
                                <div className="text-[13px] font-semibold text-ink">{pw.name}</div>
                                <div className="flex items-center gap-1.5 text-[11.5px] font-medium flex-wrap">
                                  {[pw.from, pw.via, pw.to].filter(Boolean).map((oid, i, arr) => (
                                    <span key={oid as string} className="inline-flex items-center gap-1">
                                      <button
                                        onClick={() => handleSelectOrgan(oid as OrganId)}
                                        className={cn(
                                          'px-2 py-0.5 rounded-md border cursor-pointer transition',
                                          oid === selectedOrgan.id ? 'bg-brand text-white border-brand' : 'bg-surface border-line hover:border-brand text-ink',
                                        )}
                                      >
                                        {ORGANS[oid as OrganId].name.split(' & ')[0]}
                                      </button>
                                      {i < arr.length - 1 && <ArrowRight className="size-3 text-muted" />}
                                    </span>
                                  ))}
                                </div>
                                <p className="text-[12px] text-muted leading-snug">
                                  {mode === 'clinician' ? pw.clinicalMechanism : pw.summary}
                                </p>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-5 animate-fade-up">
                    {/* 90-Day Organ Stress & Biomarker Trajectory Chart */}
                    <div className="rounded-2xl border border-line bg-surface p-4">
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div>
                          <div className="text-[13px] font-semibold">90-day organ stress trajectory</div>
                          <div className="text-[11.5px] text-muted">Correlated with {deepDive.biomarkerLabel}</div>
                        </div>
                        <Badge tone={LEVEL_BADGE[selectedOrgan.level].tone}>Now {selectedOrgan.score}/100</Badge>
                      </div>
                      <div className="h-44 -mx-2">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={organTrend} margin={{ top: 6, right: 10, left: -22, bottom: 0 }}>
                            <defs>
                              <linearGradient id="organStressGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.28} />
                                <stop offset="100%" stopColor="#f43f5e" stopOpacity={0.0} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
                            <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                            <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                            <Tooltip
                              content={(p) => {
                                const pp = p as unknown as { active?: boolean; payload?: { payload: { label: string; stress: number; marker: number } }[] }
                                if (!pp.active || !pp.payload?.length) return null
                                const d = pp.payload[0].payload
                                return (
                                  <div className="rounded-xl bg-surface shadow-pop border border-line px-3 py-2 text-[12px]">
                                    <div className="font-semibold">{d.label}</div>
                                    <div className="mt-1">Stress index: <b className="tabular-nums">{d.stress}/100</b></div>
                                    <div className="text-muted">{deepDive.biomarkerLabel}: <b className="text-ink tabular-nums">{d.marker}</b></div>
                                  </div>
                                )
                              }}
                            />
                            <Area type="monotone" dataKey="stress" stroke="#f43f5e" strokeWidth={2.2} fill="url(#organStressGrad)" />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* Chronological Organ History Timeline */}
                    <div>
                      <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-3">
                        Chronological organ history (EHR, labs, Rx & wearables)
                      </div>
                      <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-line">
                        {organTimeline.map((ev) => {
                          const meta = HISTORY_ICON[ev.kind]
                          return (
                            <div key={ev.id} className="relative rounded-xl border border-line bg-surface p-3.5">
                              <span
                                className={cn(
                                  'absolute -left-[17px] top-4 size-2.5 rounded-full ring-4 ring-surface',
                                  ev.flag === 'alert' ? 'bg-rose-500' : ev.flag === 'watch' ? 'bg-amber-500' : 'bg-emerald-500',
                                )}
                              />
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className={cn('px-2 py-0.5 rounded text-[10.5px] font-semibold', meta.cls)}>{meta.label}</span>
                                <span className="text-[11.5px] text-muted">{ev.date}</span>
                              </div>
                              <div className="text-[13.5px] font-semibold mt-1.5 flex items-center justify-between gap-2">
                                <span>{ev.title}</span>
                                {ev.badge && <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-stone-100 text-ink/80 shrink-0">{ev.badge}</span>}
                              </div>
                              <p className="text-[12.5px] text-muted mt-1 leading-snug">{ev.detail}</p>
                              <div className="text-[11px] text-stone-400 mt-1.5 flex items-center gap-1">
                                {ev.kind === 'rx' ? <Pill className="size-3" /> : <FileText className="size-3" />}
                                {ev.clinicianOrSource}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Role-specific Actions */}
                {mode === 'patient' ? (
                  <div className="pt-2 border-t border-line flex flex-wrap gap-2">
                    <Button loading={sharing} onClick={handleShare} icon={<Share2 className="size-4" />}>
                      Share {selectedOrgan.meta.name.split(' & ')[0]} report
                    </Button>
                    <Button
                      variant="secondary"
                      icon={<Stethoscope className="size-4" />}
                      onClick={() => nav(`/portal/find?dept=${encodeURIComponent(selectedOrgan.meta.specialty)}`)}
                    >
                      Book {selectedOrgan.meta.specialty}
                    </Button>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-line space-y-2.5">
                    {store.clinicianValidated[selectedOrgan.id] ? (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-[12.5px] text-emerald-900 flex items-start gap-2">
                        <CheckCircle2 className="size-4 shrink-0 mt-0.5 text-emerald-600" />
                        <div>
                          <div className="font-semibold">Clinician validated · {store.clinicianValidated[selectedOrgan.id].by}</div>
                          <div className="text-emerald-800/80 mt-0.5">{store.clinicianValidated[selectedOrgan.id].note}</div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <Input
                          value={clinNote}
                          onChange={(e) => setClinNote(e.target.value)}
                          placeholder={`Add clinical note for ${selectedOrgan.meta.name.split(' & ')[0]}…`}
                        />
                        <div className="flex items-center justify-between gap-2">
                          <Button size="sm" loading={validating} icon={<ShieldCheck className="size-4" />} onClick={() => handleValidate(selectedOrgan.id)}>
                            Validate & sign correlation
                          </Button>
                          <Button size="sm" variant="ghost" onClick={async () => { await twinApi.resetDemo(); toast.info('Demo twin reset') }}>
                            Reset data
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ---------- TAB 1B: FULL-BODY OVERVIEW (when no single organ is isolated) ---------- */}
            {tab === 'connections' && !selectedOrgan && (
              <div className="space-y-5 animate-fade-up">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11.5px] font-semibold uppercase tracking-wider text-muted">Select an organ to isolate in 3D & view history</span>
                    <span className="text-[11.5px] text-muted">{computed.activeSignals.length} active inputs</span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {sortedOrgans.map((o) => {
                      const b = LEVEL_BADGE[o.level]
                      return (
                        <button
                          key={o.id}
                          onClick={() => handleSelectOrgan(o.id)}
                          className="group flex items-center justify-between gap-2 p-3.5 rounded-2xl border border-line hover:border-brand hover:bg-brand-50/40 text-left transition cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-semibold group-hover:text-brand-700 truncate">{o.meta.name}</div>
                            <div className="text-[11.5px] text-muted mt-0.5">{o.factors.length} active {o.factors.length === 1 ? 'signal' : 'signals'} · Isolate 3D →</div>
                          </div>
                          <span className={cn(
                            'px-2 py-1 rounded-lg text-[13px] font-bold tabular-nums shrink-0',
                            b.tone === 'danger' ? 'bg-rose-100 text-rose-700' : b.tone === 'warning' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700',
                          )}>
                            {o.score}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {computed.pathways.length > 0 && (
                  <div>
                    <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2.5 flex items-center gap-1.5">
                      <Link2 className="size-3.5 text-brand" /> Active cross-organ pathways
                    </div>
                    <div className="space-y-2.5">
                      {computed.pathways.map((pw) => (
                        <div key={pw.id} className="rounded-xl ai-border p-3.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-ink">{pw.name}</span>
                            <span className="text-[11px] font-semibold text-ai tabular-nums">{Math.round(pw.strength * 100)}% link</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11.5px] font-medium flex-wrap">
                            {[pw.from, pw.via, pw.to].filter(Boolean).map((oid, i, arr) => (
                              <span key={oid as string} className="inline-flex items-center gap-1">
                                <button
                                  onClick={() => handleSelectOrgan(oid as OrganId)}
                                  className="px-2 py-0.5 rounded-md bg-surface border border-line hover:border-brand text-ink cursor-pointer"
                                >
                                  {ORGANS[oid as OrganId].name.split(' & ')[0]}
                                </button>
                                {i < arr.length - 1 && <ArrowRight className="size-3 text-muted" />}
                              </span>
                            ))}
                          </div>
                          <p className="text-[12.5px] text-muted leading-snug">
                            {mode === 'clinician' ? pw.clinicalMechanism : pw.summary}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ---------- TAB 2: MULTI-CATEGORY DAILY HEALTH LOGS (Linked with /portal/log & Dashboard) ---------- */}
            {tab === 'log' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 border border-line px-3.5 py-2.5">
                  <span className="text-[12.5px] text-muted">
                    Synced live with your <b>Dashboard</b> & <b>Daily Health Log</b>
                  </span>
                  {mode === 'patient' && (
                    <Button size="sm" variant="ghost" onClick={() => nav('/portal/log')}>
                      Full journal <ArrowRight className="size-3.5" />
                    </Button>
                  )}
                </div>

                <HealthLogComposer
                  domain={logDomain}
                  onDomainChange={setLogDomain}
                  compact
                  onLoggedOrgan={(oid) => {
                    setDayOffset(0)
                    handleSelectOrgan(oid)
                  }}
                />

                <div className="pt-3 border-t border-line">
                  <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2.5">Logged entries ({store.logs.length})</div>
                  <div className="space-y-2">
                    {store.logs.map((l) => {
                      const dMeta = DOMAIN_META[l.logDomain ?? 'symptom']
                      return (
                        <div key={l.id} className="flex items-start gap-2.5 rounded-xl border border-line p-3 bg-stone-50/50">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <span className={cn('inline-flex items-center gap-1 px-1.5 h-5 rounded text-[10.5px] font-semibold ring-1 ring-inset', dMeta.chipCls)}>
                                {dMeta.short}
                              </span>
                              {l.metaChip && <span className="text-[11px] font-semibold tabular-nums text-ink/75">{l.metaChip}</span>}
                            </div>
                            <div className="text-[13px] font-semibold">{l.label}</div>
                            <div className="text-[12px] text-muted">{l.detail}</div>
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {Object.entries(l.organImpacts).map(([oid, pts]) => (
                                <button
                                  key={oid}
                                  onClick={() => handleSelectOrgan(oid as OrganId)}
                                  className={cn(
                                    'text-[10.5px] px-1.5 py-0.5 rounded border font-medium cursor-pointer',
                                    (pts ?? 0) < 0
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                      : 'bg-surface border-line hover:border-brand text-muted hover:text-ink',
                                  )}
                                >
                                  {ORGANS[oid as OrganId].name.split(' & ')[0]} {(pts ?? 0) > 0 ? `+${pts}` : pts}
                                </button>
                              ))}
                            </div>
                          </div>
                          <button
                            onClick={async () => { await twinApi.removeLog(l.id); toast.info('Log removed · 3D model recalculated') }}
                            className="p-1.5 rounded-lg text-muted hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            aria-label="Remove log"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ---------- TAB 3: LAB REPORTS ---------- */}
            {tab === 'labs' && (
              <div className="space-y-4">
                <div
                  onClick={() => !aiDown && fileInputRef.current?.click()}
                  className={cn(
                    'rounded-xl border border-dashed p-5 text-center transition',
                    aiDown ? 'border-line bg-stone-50 opacity-75 cursor-not-allowed' : 'border-brand/40 bg-brand-50/20 hover:bg-brand-50/40 cursor-pointer',
                  )}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,image/*"
                    className="hidden"
                    disabled={aiDown}
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) handleUploadLab(1, f.name)
                      e.target.value = ''
                    }}
                  />
                  {uploadingLab === 'file' ? (
                    <div className="py-2 flex flex-col items-center gap-2">
                      <Loader2 className="size-6 animate-spin text-brand" />
                      <div className="text-sm font-semibold">Extracting biomarkers & mapping to 3D organs…</div>
                    </div>
                  ) : (
                    <>
                      <div className="mx-auto size-10 rounded-xl bg-surface border border-line grid place-items-center text-brand">
                        <FileUp className="size-4" />
                      </div>
                      <div className="mt-2 text-sm font-semibold">
                        {aiDown ? 'Automated lab parsing unavailable during AI outage' : 'Upload a lab report (PDF / Image)'}
                      </div>
                      <p className="text-[12px] text-muted mt-0.5">
                        {aiDown ? 'Existing structured lab panels remain available below' : 'Extracts out-of-range biomarkers and highlights affected 3D organs'}
                      </p>
                    </>
                  )}
                </div>

                <div>
                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-2">Sample structured panels</div>
                  <div className="grid gap-2">
                    {SAMPLE_LAB_TEMPLATES.slice(1).map((tpl, idx) => (
                      <Button
                        key={tpl.title}
                        variant="secondary"
                        className="justify-between w-full"
                        disabled={aiDown}
                        loading={uploadingLab === idx + 1}
                        onClick={() => handleUploadLab(idx + 1)}
                      >
                        <span className="inline-flex items-center gap-2"><FlaskConical className="size-4 text-brand" /> {tpl.title}</span>
                        <span className="text-[11.5px] text-brand font-semibold">+ Import</span>
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-line space-y-3">
                  <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">Mapped lab reports ({store.labs.length})</div>
                  {store.labs.map((rep) => (
                    <div key={rep.id} className="rounded-2xl border border-line p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[13.5px] font-semibold">{rep.title}</div>
                          <div className="text-[11.5px] text-muted">{rep.labName} · {rep.uploadedAt}</div>
                        </div>
                        <AIBadge>Extracted</AIBadge>
                      </div>
                      <div className="space-y-1.5">
                        {rep.biomarkers.map((b) => (
                          <div key={b.name} className="flex items-center justify-between gap-2 text-[12.5px] py-1 border-t border-line/60 first:border-0">
                            <span className="font-medium">{b.name}</span>
                            <div className="flex items-center gap-2">
                              <span className="tabular-nums font-semibold">{b.value}</span>
                              <span className="text-[11px] text-muted">({b.range})</span>
                              {b.flag !== 'normal' ? (
                                <button
                                  onClick={() => handleSelectOrgan(b.organ)}
                                  className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10.5px] font-semibold uppercase hover:bg-rose-100 cursor-pointer"
                                >
                                  {b.flag} → {ORGANS[b.organ].name.split(' & ')[0]}
                                </button>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10.5px] font-semibold">OK</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}
