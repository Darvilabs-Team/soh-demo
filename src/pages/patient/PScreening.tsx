import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity, AlertTriangle, Brain, Camera, CameraOff, Check, Droplets, FileHeart, HeartPulse, ImagePlus, Lightbulb, RotateCcw, ScanFace, Send,
  ShieldAlert, Sparkles, Stethoscope, Upload, Wind, X,
} from '../../components/icons'
import { AIBadge, Badge, Button, Card, Confidence, PageHeader, Segmented } from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import { api } from '../../lib/api'
import { useAction, useToast } from '../../lib/hooks'
import { cn } from '../../lib/utils'
import { ORAL_FINDINGS, saveScanToRecord, sendToSpecialist } from '../../lib/mock/portal1'

type Tab = 'vitals' | 'image'
const SCAN_SECONDS = 30

export default function PScreening() {
  const { member } = usePortalMember()
  const [tab, setTab] = useState<Tab>('vitals')
  return (
    <div>
      <PageHeader eyebrow={<span className="inline-flex items-center gap-1.5 text-ai"><Sparkles className="size-3.5" />AI health scan</span>}
        title={member.relation === 'Self' ? 'Quick health check' : `Health check for ${member.name.split(' ')[0]}`}
        subtitle="Measure vital signs with your phone camera in 30 seconds, or get an AI review of a skin or mouth concern."
        actions={<Segmented<Tab> value={tab} onChange={setTab} options={[{ id: 'vitals', label: <><HeartPulse className="size-4" />Camera vitals</> }, { id: 'image', label: <><ScanFace className="size-4" />Skin & oral</> }]} />} />
      <Disclaimer />
      <div className="mt-5" key={tab}>{tab === 'vitals' ? <VitalsScan /> : <ImageScan />}</div>
    </div>
  )
}

function Disclaimer({ className }: { className?: string }) {
  return (
    <div className={cn('rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-[13px] text-amber-900 flex gap-2.5 animate-fade-up', className)}>
      <ShieldAlert className="size-4 shrink-0 mt-0.5" />
      <span><b>Screening tool, not a diagnosis.</b> Results are estimates from AI models and may be affected by lighting, movement and skin tone. Always confirm with a clinician; in an emergency call 102.</span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Camera vitals
// ---------------------------------------------------------------------------
type VState = 'idle' | 'starting' | 'scanning' | 'analysing' | 'done'
type Vitals = Awaited<ReturnType<typeof api.cameraVitals>>

function VitalsScan() {
  const toast = useToast()
  const [state, setState] = useState<VState>('idle')
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [fallback, setFallback] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [tick, setTick] = useState(0)
  const [res, setRes] = useState<Vitals | null>(null)
  const [saved, setSaved] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [save, saving] = useAction(() => saveScanToRecord('camera-vitals'), { success: 'Saved to your health record · visible to your care team' })

  const stop = () => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; setStream(null) }
  useEffect(() => () => stop(), [])
  useEffect(() => { if (videoRef.current && stream) videoRef.current.srcObject = stream }, [stream, state])

  useEffect(() => {
    if (state !== 'scanning') return
    const started = Date.now()
    const iv = setInterval(() => {
      const e = (Date.now() - started) / 1000
      setElapsed(e)
      setTick((t) => t + 1)
      if (e >= SCAN_SECONDS) {
        clearInterval(iv)
        setState('analysing')
      }
    }, 60)
    return () => clearInterval(iv)
  }, [state])
  useEffect(() => {
    if (state !== 'analysing') return
    let live = true
    api.cameraVitals().then(async (r) => {
      await new Promise((x) => setTimeout(x, 900))
      if (!live) return
      stop()
      setRes(r)
      setState('done')
    })
    return () => { live = false }
  }, [state])

  const start = async () => {
    setState('starting'); setRes(null); setSaved(false); setElapsed(0)
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported')
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } }, audio: false })
      streamRef.current = s
      setStream(s)
      setFallback(false)
    } catch {
      setFallback(true)
      toast.info('Camera unavailable — running the scan in demo mode')
    }
    setState('scanning')
  }
  const cancel = () => { stop(); setState('idle'); setElapsed(0) }

  const pct = Math.min(100, (elapsed / SCAN_SECONDS) * 100)
  const liveHr = elapsed > 6 ? Math.round(75 + Math.sin(tick / 22) * 3) : null
  const guide = elapsed < 4 ? 'Centre your face inside the circle' : elapsed < 10 ? 'Great — hold still and breathe normally' : elapsed < 20 ? 'Good lighting detected · reading pulse signal' : 'Almost there — keep looking at the screen'
  const R = 152, C = 2 * Math.PI * R

  return (
    <div className="grid lg:grid-cols-[1.2fr_1fr] gap-6 items-start">
      <Card className="p-6 md:p-8 overflow-hidden animate-fade-up">
        <div className="flex flex-col items-center">
          <div className="relative size-[300px] sm:size-[340px]">
            {/* progress ring */}
            <svg viewBox="0 0 340 340" className="absolute inset-0 w-full h-full -rotate-90">
              <circle cx="170" cy="170" r={R} fill="none" stroke="var(--chart-grid)" strokeWidth="8" />
              <circle cx="170" cy="170" r={R} fill="none" stroke="url(#scanGrad)" strokeWidth="8" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C - (C * (state === 'done' || state === 'analysing' ? 100 : pct)) / 100} style={{ transition: 'stroke-dashoffset .15s linear' }} />
              <defs><linearGradient id="scanGrad" x1="0" x2="1"><stop offset="0%" stopColor="#6d5dfc" /><stop offset="100%" stopColor="var(--brand)" /></linearGradient></defs>
            </svg>
            <div className="absolute inset-[22px] rounded-full overflow-hidden bg-panel grain">
              {stream && (state === 'scanning' || state === 'analysing') && <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover -scale-x-100" />}
              {(!stream || state === 'idle' || state === 'done') && (
                <div className="absolute inset-0 grid place-items-center">
                  <style>{`@keyframes soh-sweep{0%{transform:translateY(-120%)}100%{transform:translateY(120%)}}`}</style>
                  {state === 'done' ? <Check className="size-16 text-emerald-300" strokeWidth={2.5} /> : <ScanFace className={cn('size-24 text-white/25', state === 'scanning' && 'text-white/60')} strokeWidth={1.2} />}
                  {fallback && state === 'scanning' && <div className="absolute inset-0 bg-gradient-to-b from-transparent via-brand/30 to-transparent" style={{ animation: 'soh-sweep 2.2s ease-in-out infinite' }} />}
                </div>
              )}
              {state === 'scanning' && (
                <>
                  <div className="absolute inset-[16%] rounded-[46%] border-2 border-dashed border-white/50" />
                  {[[30, 38], [62, 36], [46, 58], [38, 70], [56, 70]].map(([x, y], i) => <span key={i} className="absolute size-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_#6ee7b7] animate-pulse" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 0.2}s` }} />)}
                  <div className="absolute top-5 inset-x-0 flex justify-center"><span className="h-7 px-2.5 rounded-full bg-black/50 text-white text-[11.5px] font-medium flex items-center gap-1.5 backdrop-blur"><span className="size-1.5 rounded-full bg-rose-400 animate-pulse" />{fallback ? 'Demo mode' : 'Live'} · {Math.ceil(SCAN_SECONDS - elapsed)}s</span></div>
                </>
              )}
              {state === 'analysing' && <div className="absolute inset-0 bg-scrim/70 backdrop-blur-sm grid place-items-center text-white text-center"><div><span className="mx-auto block size-10 rounded-full border-[3px] border-white/30 border-t-white animate-spin" /><div className="mt-3 text-sm font-medium">Analysing signal…</div></div></div>}
            </div>
          </div>

          <div className="mt-6 h-16 w-full max-w-md">
            {state === 'scanning' ? <Waveform tick={tick} active={elapsed > 2} /> : <div className="h-full grid place-items-center text-[13px] text-muted">{state === 'done' ? 'Scan complete' : state === 'starting' ? 'Requesting camera access…' : 'Pulse signal will appear here'}</div>}
          </div>

          <div className="mt-4 text-center min-h-[52px]">
            {state === 'scanning' ? (
              <>
                <div key={guide} className="text-[15px] font-medium animate-fade-up">{guide}</div>
                <div className="text-[13px] text-muted mt-1 tabular-nums">{liveHr ? <>Live pulse <b className="text-ink">{liveHr} bpm</b></> : 'Detecting pulse…'}</div>
              </>
            ) : state === 'done' ? (
              <div className="text-[15px] font-medium text-emerald-700">Your results are ready</div>
            ) : (
              <div className="text-[14px] text-muted max-w-sm">Sit in good, even light. Remove glasses and keep your face still for 30 seconds.</div>
            )}
          </div>

          <div className="mt-5 flex gap-2">
            {state === 'idle' && <Button size="lg" onClick={start} icon={<Camera className="size-5" />}>Start 30-second scan</Button>}
            {state === 'starting' && <Button size="lg" loading>Starting camera…</Button>}
            {state === 'scanning' && <Button size="lg" variant="secondary" onClick={cancel} icon={<X className="size-4" />}>Cancel</Button>}
            {state === 'done' && <Button size="lg" variant="secondary" onClick={start} icon={<RotateCcw className="size-4" />}>Scan again</Button>}
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        {res && state === 'done' ? (
          <Card className="p-6 animate-fade-up">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-[16px]">Your vitals</h2>
              <div className="flex items-center gap-2"><AIBadge>AI estimate</AIBadge></div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <VitalOut icon={<HeartPulse />} tone="text-rose-500 bg-rose-50" label="Heart rate" value={res.heartRate} unit="bpm" note="Normal range" />
              <VitalOut icon={<Wind />} tone="text-sky-600 bg-sky-50" label="Respiratory rate" value={res.respiratoryRate} unit="/min" note="Normal range" />
              <VitalOut icon={<Droplets />} tone="text-brand bg-brand-50" label="SpO₂ (estimate)" value={res.spo2} unit="%" note="Normal range" />
              <VitalOut icon={<Brain />} tone="text-ai bg-ai-50" label="Stress level" value={res.stress} unit="" note="HRV based" />
            </div>
            <div className="mt-5 flex items-center justify-between rounded-xl bg-stone-50 border border-line/70 px-4 py-3">
              <span className="text-[13px] text-muted">Signal confidence</span>
              <Confidence value={res.confidence} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button disabled={saved} loading={saving} onClick={async () => { await save(); setSaved(true) }} icon={saved ? <Check className="size-4" /> : <FileHeart className="size-4" />}>{saved ? 'Saved to health record' : 'Save to health record'}</Button>
            </div>
            <p className="mt-4 text-[12px] text-muted leading-relaxed">Screening tool, not a diagnosis. Camera SpO₂ is less accurate than a finger pulse oximeter — if you have heart or lung disease, use your RPM device for decisions.</p>
          </Card>
        ) : (
          <Card className="p-6 animate-fade-up">
            <h2 className="font-semibold text-[16px]">How it works</h2>
            <ol className="mt-4 space-y-4">
              {[
                [<ScanFace key="a" />, 'Face detection', 'AI locates your forehead and cheeks — tiny colour changes reveal blood flow.'],
                [<Activity key="b" />, 'Pulse signal (rPPG)', 'We extract a pulse waveform from the light reflected by your skin.'],
                [<Sparkles key="c" />, 'Vital estimates', 'Heart rate, breathing rate, SpO₂ and stress are estimated from the signal.'],
              ].map(([icon, t, d]) => (
                <li key={t as string} className="flex gap-3"><span className="size-9 rounded-xl bg-ai-50 text-ai grid place-items-center shrink-0 [&>svg]:size-4">{icon}</span><div><div className="font-medium text-[14px]">{t}</div><div className="text-[13px] text-muted">{d}</div></div></li>
              ))}
            </ol>
          </Card>
        )}
        <Card className="p-5 animate-fade-up">
          <div className="flex items-center gap-2 font-medium text-[14px]"><Lightbulb className="size-4 text-amber-500" />For the best reading</div>
          <ul className="mt-2 space-y-1.5 text-[13px] text-muted">
            <li>• Face a window or soft lamp — avoid backlight</li><li>• Rest for 2 minutes before scanning</li><li>• Video is processed on-device and never stored</li>
          </ul>
        </Card>
      </div>
    </div>
  )
}

function VitalOut({ icon, tone, label, value, unit, note }: { icon: ReactNode; tone: string; label: string; value: number | string; unit: string; note: string }) {
  return (
    <div className="rounded-2xl border border-line p-4">
      <span className={cn('size-9 rounded-xl grid place-items-center [&>svg]:size-4', tone)}>{icon}</span>
      <div className="mt-3 text-[12px] text-muted">{label}</div>
      <div className="flex items-baseline gap-1"><span className="font-display text-[30px] font-semibold tabular-nums leading-tight">{value}</span><span className="text-[13px] text-muted">{unit}</span></div>
      <div className="text-[11.5px] text-emerald-600 font-medium flex items-center gap-1"><Check className="size-3" />{note}</div>
    </div>
  )
}

function Waveform({ tick, active }: { tick: number; active: boolean }) {
  const W = 440, H = 64, N = 110
  const pts = Array.from({ length: N }, (_, i) => {
    const x = (i / (N - 1)) * W
    if (!active) return `${x},${H / 2 + Math.sin(i + tick) * 1.5}`
    const ph = ((i + tick * 1.4) / 20) % 1
    const beat = Math.exp(-Math.pow((ph - 0.18) / 0.05, 2)) * 1 + Math.exp(-Math.pow((ph - 0.42) / 0.07, 2)) * 0.32
    const noise = Math.sin(i * 2.3 + tick) * 0.03
    return `${x},${H - 8 - (beat + noise) * (H - 18)}`
  }).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" preserveAspectRatio="none">
      <defs><linearGradient id="wf" x1="0" x2="1"><stop offset="0%" stopColor="var(--brand)" stopOpacity="0" /><stop offset="30%" stopColor="var(--brand)" /><stop offset="100%" stopColor="#e5484d" /></linearGradient></defs>
      <polyline points={pts} fill="none" stroke="url(#wf)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

// ---------------------------------------------------------------------------
// Skin & oral image analysis
// ---------------------------------------------------------------------------
type Kind = 'skin' | 'oral'
type Analysis = Awaited<ReturnType<typeof api.analyzeImage>>
const AREAS: Record<Kind, string[]> = {
  skin: ['Face', 'Scalp', 'Neck', 'Arms', 'Hands', 'Chest', 'Back', 'Legs', 'Feet'],
  oral: ['Teeth', 'Gums', 'Tongue', 'Inner cheek', 'Lips', 'Palate'],
}
const SAMPLE = {
  skin: `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450"><defs><radialGradient id="a" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="#d9927a"/><stop offset=".5" stop-color="#e2b49a"/><stop offset="1" stop-color="#e9c4ab"/></radialGradient><filter id="n"><feTurbulence baseFrequency=".9" numOctaves="2"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .3 0 0 0 0 .25 0 0 0 .12 0"/></filter></defs><rect width="600" height="450" fill="#e8c2a8"/><ellipse cx="300" cy="225" rx="170" ry="120" fill="url(#a)"/><g fill="#c9705a" opacity=".55"><circle cx="260" cy="210" r="9"/><circle cx="300" cy="240" r="12"/><circle cx="330" cy="200" r="7"/><circle cx="280" cy="260" r="8"/><circle cx="350" cy="250" r="10"/></g><rect width="600" height="450" filter="url(#n)"/></svg>')}`,
  oral: `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450"><rect width="600" height="450" fill="#3b1414"/><ellipse cx="300" cy="230" rx="240" ry="150" fill="#b3474f"/><path d="M110 170 Q300 90 490 170 L490 205 Q300 150 110 205Z" fill="#d76a72"/><g fill="#f5efe4">' + Array.from({ length: 8 }, (_, i) => `<rect x="${150 + i * 38}" y="${150 - Math.abs(i - 3.5) * 6}" width="32" height="44" rx="10"/>`).join('') + '</g><ellipse cx="300" cy="300" rx="150" ry="70" fill="#c45861"/></svg>')}`,
}

function ImageScan() {
  const nav = useNavigate()
  const toast = useToast()
  const [kind, setKind] = useState<Kind>('skin')
  const [area, setArea] = useState('')
  const [img, setImg] = useState<string | null>(null)
  const [fileName, setFileName] = useState('')
  const [extra, setExtra] = useState<string[]>([])
  const [analysing, setAnalysing] = useState(false)
  const [res, setRes] = useState<Analysis | null>(null)
  const [sent, setSent] = useState<string | null>(null)
  const uploadRef = useRef<HTMLInputElement>(null)
  const captureRef = useRef<HTMLInputElement>(null)
  const [send, sending] = useAction(() => sendToSpecialist(kind), { success: (r) => `Sent to ${r.to} · reference ${r.ref}` })

  const reset = (k?: Kind) => { setImg(null); setFileName(''); setRes(null); setArea(''); setExtra([]); setSent(null); if (k) setKind(k) }
  const onFile = (f?: File) => {
    if (!f) return
    if (!f.type.startsWith('image/')) { toast.error('Please choose a photo (JPG or PNG)'); return }
    const r = new FileReader()
    r.onload = () => { setImg(String(r.result)); setFileName(f.name); setRes(null) }
    r.readAsDataURL(f)
  }
  const analyse = async () => {
    setAnalysing(true); setRes(null)
    try {
      const r = await api.analyzeImage(kind)
      setRes(kind === 'oral' ? { ...ORAL_FINDINGS } : r)
    } finally { setAnalysing(false) }
  }
  const extras = kind === 'skin' ? ['Itchy', 'Painful', 'Spreading', 'Bleeding', 'Changed colour', 'Over 2 weeks'] : ['Bleeding gums', 'Painful', 'Bad breath', 'Sensitive to cold', 'Over 2 weeks']

  return (
    <div className="grid lg:grid-cols-[1.2fr_1fr] gap-6 items-start">
      <Card className="p-5 md:p-6 animate-fade-up">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented<Kind> value={kind} onChange={(k) => reset(k)} options={[{ id: 'skin', label: 'Skin' }, { id: 'oral', label: 'Mouth & teeth' }]} />
          {img && <button onClick={() => reset()} className="text-[13px] text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"><RotateCcw className="size-3.5" />New photo</button>}
        </div>

        <input ref={uploadRef} type="file" accept="image/*" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
        <input ref={captureRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />

        <div className="mt-5">
          {img ? (
            <div className="relative rounded-2xl overflow-hidden bg-panel aspect-[4/3]">
              <img src={img} alt="Uploaded for analysis" className="absolute inset-0 w-full h-full object-cover" />
              {analysing && (
                <>
                  <style>{`@keyframes soh-scanline{0%{top:0}100%{top:100%}}`}</style>
                  <div className="absolute inset-0 bg-ai/10" />
                  <div className="absolute inset-x-0 h-16 -translate-y-1/2 bg-gradient-to-b from-transparent via-ai/40 to-transparent" style={{ animation: 'soh-scanline 1.4s ease-in-out infinite alternate' }} />
                  <div className="absolute inset-x-0 h-0.5 bg-white shadow-[0_0_12px_#a78bfa]" style={{ animation: 'soh-scanline 1.4s ease-in-out infinite alternate' }} />
                  <div className="absolute bottom-3 left-3 h-8 px-3 rounded-full bg-black/60 text-white text-[12.5px] font-medium flex items-center gap-2 backdrop-blur"><span className="size-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />Analysing image…</div>
                </>
              )}
              {res && !analysing && <div className="absolute border-2 border-white/90 rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.25)] animate-fade-up" style={{ left: '32%', top: '30%', width: '36%', height: '40%' }}><span className="absolute -top-7 left-0 h-6 px-2 rounded-md bg-surface text-ink text-[11.5px] font-semibold whitespace-nowrap">{res.findings[0].label} · {Math.round(res.findings[0].confidence * 100)}%</span></div>}
              <div className="absolute top-3 left-3 h-7 px-2.5 rounded-full bg-black/50 text-white text-[11.5px] backdrop-blur truncate max-w-[60%]">{fileName}</div>
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-line bg-stone-50/50 p-8 text-center"
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files?.[0]) }}>
              <span className="mx-auto size-14 rounded-2xl bg-brand-50 text-brand grid place-items-center"><ImagePlus className="size-6" /></span>
              <div className="font-semibold mt-4">{kind === 'skin' ? 'Add a clear photo of the skin concern' : 'Add a clear photo inside your mouth'}</div>
              <p className="text-[13px] text-muted mt-1">Good light, in focus, about 10–15 cm away. Drag & drop or choose below.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Button icon={<Camera className="size-4" />} onClick={() => captureRef.current?.click()}>Take photo</Button>
                <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => uploadRef.current?.click()}>Upload image</Button>
              </div>
              <button onClick={() => { setImg(SAMPLE[kind]); setFileName(kind === 'skin' ? 'sample-forearm.jpg' : 'sample-gums.jpg') }} className="mt-4 text-[12.5px] text-brand font-medium hover:underline cursor-pointer">Use a sample photo</button>
            </div>
          )}
        </div>

        <div className="mt-5">
          <div className="text-[13px] font-medium text-ink/80 mb-2">{kind === 'skin' ? 'Where on the body?' : 'Which area?'}</div>
          <div className="flex flex-wrap gap-1.5">
            {AREAS[kind].map((a) => <button key={a} onClick={() => setArea(a)} className={cn('h-9 px-3.5 rounded-full border text-[13px] font-medium transition cursor-pointer', area === a ? 'bg-panel text-white border-panel' : 'border-line hover:border-stone-300')}>{a}</button>)}
          </div>
        </div>
        <div className="mt-4">
          <div className="text-[13px] font-medium text-ink/80 mb-2">Anything else? <span className="text-muted font-normal">(optional)</span></div>
          <div className="flex flex-wrap gap-1.5">
            {extras.map((a) => { const on = extra.includes(a); return <button key={a} onClick={() => setExtra((x) => (on ? x.filter((y) => y !== a) : [...x, a]))} className={cn('h-8 px-3 rounded-full border text-[12.5px] font-medium transition cursor-pointer', on ? 'bg-brand text-white border-brand' : 'border-line hover:border-stone-300')}>{a}</button> })}
          </div>
        </div>
        <Button variant="ai" size="lg" className="w-full mt-6" disabled={!img || !area} loading={analysing} onClick={analyse} icon={<Sparkles className="size-4" />}>
          {!img ? 'Add a photo to continue' : !area ? 'Select an area to continue' : res ? 'Analyse again' : 'Analyse photo'}
        </Button>
      </Card>

      <div className="space-y-4">
        {res ? (
          <Card className="p-6 animate-fade-up">
            <div className="flex items-center justify-between gap-2"><h2 className="font-semibold text-[16px]">AI findings</h2><AIBadge /></div>
            <div className="mt-1 text-[12.5px] text-muted">{kind === 'skin' ? 'Skin' : 'Oral'} · {area}{extra.length > 0 && ` · ${extra.join(', ')}`}</div>
            <div className="mt-4 space-y-3.5">
              {res.findings.map((f, i) => (
                <div key={f.label}>
                  <div className="flex items-center justify-between text-[14px]"><span className={cn(i === 0 ? 'font-semibold' : 'text-ink/80')}>{f.label}</span><Confidence value={f.confidence} /></div>
                  <div className="mt-1.5 h-2 rounded-full bg-stone-100 overflow-hidden"><div className={cn('h-full rounded-full', i === 0 ? 'ai-gradient' : 'bg-stone-300')} style={{ width: `${f.confidence * 100}%` }} /></div>
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-center gap-2">
              <span className="text-[13px] text-muted">Urgency</span>
              <Badge tone={res.urgency === 'routine' ? 'success' : 'warning'} dot>{res.urgency === 'routine' ? 'Routine — book within 1–2 weeks' : 'Soon — book within 48 hours'}</Badge>
            </div>
            <p className="mt-4 text-[14px] leading-relaxed text-ink/85 rounded-xl bg-stone-50 border border-line/70 p-4">{res.advice}</p>
            <div className="mt-5 grid gap-2">
              <Button size="lg" disabled={!!sent} loading={sending} icon={sent ? <Check className="size-4" /> : <Send className="size-4" />} onClick={async () => { const r = await send(); setSent(r.to) }}>
                {sent ? `Sent to ${sent.split(' · ')[0]}` : kind === 'skin' ? 'Send to dermatologist' : 'Send to dentist'}
              </Button>
              <Button variant="secondary" icon={<Stethoscope className="size-4" />} onClick={() => nav(kind === 'skin' ? '/portal/providers/p4' : '/portal/find')}>Book a {kind === 'skin' ? 'skin' : 'dental'} consultation</Button>
            </div>
            <p className="mt-4 text-[12px] text-muted flex gap-1.5"><AlertTriangle className="size-3.5 shrink-0 mt-0.5 text-amber-600" />Screening tool, not a diagnosis. A specialist will review the photo before any treatment is advised.</p>
          </Card>
        ) : (
          <Card className="p-6 animate-fade-up">
            <h2 className="font-semibold text-[16px]">What we can screen</h2>
            <div className="mt-4 grid grid-cols-2 gap-2 text-[13px]">
              {(kind === 'skin' ? ['Eczema & dermatitis', 'Fungal infections', 'Acne', 'Psoriasis', 'Moles to watch', 'Insect bites'] : ['Gum inflammation', 'Plaque & tartar', 'Mouth ulcers', 'Visible tooth decay', 'Oral thrush', 'White patches']).map((x) => (
                <div key={x} className="flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2"><Check className="size-3.5 text-brand" />{x}</div>
              ))}
            </div>
            <div className="mt-5 rounded-xl bg-ai-50 text-ai p-3.5 text-[12.5px] flex gap-2"><Sparkles className="size-4 shrink-0" />Trained on 380,000+ clinician-labelled images across South Asian skin tones. Photos are encrypted and deleted after 30 days unless saved.</div>
          </Card>
        )}
        <Card className="p-5 animate-fade-up">
          <div className="flex items-center gap-2 font-medium text-[14px] text-rose-700"><CameraOff className="size-4" />When not to use this</div>
          <p className="mt-1.5 text-[13px] text-muted">Rapidly spreading redness with fever, a bleeding or quickly changing mole, swelling of lips or tongue, or difficulty swallowing — seek urgent care instead.</p>
        </Card>
      </div>
    </div>
  )
}
