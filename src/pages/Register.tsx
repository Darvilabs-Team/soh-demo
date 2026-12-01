import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Building2, Check, Eraser, Fingerprint, Mail, PenLine, Phone, ShieldCheck, Stethoscope, Users } from '../components/icons'
import { Badge, Button, Checkbox, Field, Input, Select, ThemeToggle } from '../components/ui'
import { BrandMark } from '../components/ConsoleShell'
import { useBrand, useSession, useToast } from '../lib/hooks'
import { recordPatientReferral, type ReferralSourceKind } from '../lib/mock/hospitalOps'
import { submitRegistration } from '../lib/mock/access'
import { Clock, IdCard, UserCheck } from '../components/icons'
import { cn, sleep } from '../lib/utils'

const STEPS = ['Account', 'Verify', 'About you', 'Health ID', 'Consent']

export default function Register() {
  const { brand } = useBrand()
  const { setRole } = useSession()
  const toast = useToast()
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({
    phone: '+977 98415 63027',
    email: 'sushila.tamang@example.com',
    first: 'Sushila',
    last: 'Tamang',
    dob: '1979-06-22',
    sex: 'F',
    lang: 'English',
    city: 'Bhaktapur',
    nhid: '',
    refSource: 'hospital' as ReferralSourceKind,
    refName: 'Dr. Dipak Gurung',
    refFacility: 'Himal Care Hospital · Pokhara',
    refCode: 'REF-HCH-209',
  })
  const [verified, setVerified] = useState({ phone: false, email: false })
  const [consents, setConsents] = useState({ terms: false, privacy: false, tele: false, ai: true, marketing: false })
  const [signed, setSigned] = useState(false)
  const [nhidState, setNhidState] = useState<'idle' | 'checking' | 'linked'>('idle')
  const [pendingId, setPendingId] = useState<string | null>(null)

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const next = async () => {
    setBusy(true)
    await sleep(600)
    setBusy(false)
    if (step === STEPS.length - 1) {
      await recordPatientReferral({
        patientId: 'u1',
        source: form.refSource,
        referrerName: form.refSource !== 'self' ? form.refName.trim() || undefined : undefined,
        referrerFacility: form.refSource !== 'self' ? form.refFacility.trim() || undefined : undefined,
        referrerCode: form.refSource !== 'self' ? form.refCode.trim() || undefined : undefined,
        enrolledAt: new Date().toISOString(),
      })
      const age = Math.floor((Date.now() - new Date(form.dob).getTime()) / (365.25 * 864e5))
      const id = await submitRegistration({ name: `${form.first} ${form.last}`.trim(), age, sex: form.sex === 'F' ? 'F' : 'M', phone: form.phone, email: form.email, city: form.city, nhid: nhidState === 'linked' })
      setPendingId(id)
      toast.success('Registration received · pending nurse approval')
      return
    }
    setStep((s) => s + 1)
  }
  const canNext = [true, verified.phone && verified.email, !!form.first && !!form.last, true, consents.terms && consents.privacy && consents.tele && signed][step]

  return (
    <div className="min-h-full bg-canvas">
      <header className="h-16 px-6 md:px-10 flex items-center justify-between bg-surface border-b border-line">
        <Link to="/" className="flex items-center gap-2.5"><BrandMark size={34} /><span className="font-semibold">{brand.short}</span></Link>
        <div className="flex items-center gap-3">
          <Link to="/doctors" className="text-sm font-medium text-ink/80 hover:text-brand">Find doctors</Link>
          <ThemeToggle />
          <Link to="/" className="text-sm text-muted hover:text-ink">Already registered? <span className="text-brand font-semibold">Sign in</span></Link>
        </div>
      </header>
      <div className="max-w-2xl mx-auto px-5 py-10">
        <div className="flex items-center gap-2 mb-8 overflow-x-auto">
          {STEPS.map((s, i) => (
            <div key={s} className="flex items-center gap-2 shrink-0">
              <span className={cn('size-7 rounded-full grid place-items-center text-[12px] font-semibold transition', i < step || pendingId ? 'bg-brand text-white' : i === step ? 'bg-panel text-white' : 'bg-surface border border-line text-muted')}>
                {i < step || pendingId ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span className={cn('text-[13px] font-medium', i === step ? 'text-ink' : 'text-muted')}>{s}</span>
              {i < STEPS.length - 1 && <span className="w-6 h-px bg-line" />}
            </div>
          ))}
        </div>

        {pendingId ? (
          <div className="bg-surface rounded-3xl border border-line shadow-card p-6 md:p-8 animate-fade-up">
            <span className="size-12 rounded-2xl bg-amber-50 text-amber-700 grid place-items-center"><Clock className="size-6" /></span>
            <h1 className="font-display text-[28px] font-semibold mt-4">Thanks, {form.first}. We’re checking your details.</h1>
            <p className="text-muted mt-1.5">Your account is <b className="text-ink font-semibold">pending approval</b>. A nurse at {brand.short} confirms every new account before it can be used for care — usually within 2 working hours.</p>
            <div className="mt-6 rounded-2xl border border-line divide-y divide-line">
              {[
                [<Check className="size-4 text-emerald-600" />, 'Phone and email verified', 'Done'],
                [<IdCard className="size-4 text-emerald-600" />, 'ID document received', 'Done'],
                [<UserCheck className="size-4 text-amber-600" />, 'Nurse review', 'In progress'],
              ].map(([icon, l, st]) => (
                <div key={l as string} className="flex items-center gap-3 px-4 py-3 text-[13.5px]"><span className="shrink-0">{icon}</span><span className="flex-1">{l}</span><span className="text-[12.5px] text-muted">{st}</span></div>
              ))}
            </div>
            <p className="text-[13px] text-muted mt-4">Until then you can browse doctors and services. We’ll send an SMS to {form.phone} as soon as your account is approved. Reference <span className="font-mono text-ink">{pendingId}</span>.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button onClick={() => { setRole('team'); nav(`/app/approvals?open=${pendingId}`) }} icon={<ShieldCheck className="size-4" />}>Open the nurse’s queue</Button>
              <Button variant="secondary" onClick={() => nav('/doctors')}>Browse doctors</Button>
            </div>
            <p className="text-[12px] text-muted mt-3">Demo: the first button switches to Grace Thomas (Nurse) with this application open.</p>
          </div>
        ) : (
        <div key={step} className="bg-surface rounded-3xl border border-line shadow-card p-6 md:p-8 animate-fade-up">
          {step === 0 && (
            <>
              <h1 className="font-display text-[30px] font-semibold">Create your health account</h1>
              <p className="text-muted mt-1">One account for appointments, video visits, records and your whole family.</p>
              <div className="grid gap-4 mt-6">
                <Field label="Mobile number"><Input icon={<Phone />} value={form.phone} onChange={set('phone')} /></Field>
                <Field label="Email address"><Input icon={<Mail />} value={form.email} onChange={set('email')} /></Field>
                <Field label="Create password" hint="At least 10 characters with a number and symbol"><Input type="password" defaultValue="Meridian@2025" /></Field>
              </div>
              <div className="mt-5 rounded-2xl bg-brand-50 p-4 flex gap-3 text-[13px]">
                <Users className="size-5 text-brand shrink-0" />
                <span>Registering for a parent or child? Create your own account first — you can add dependents and manage their care from <b>Family</b>.</span>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <h1 className="font-display text-[30px] font-semibold">Verify it's you</h1>
              <p className="text-muted mt-1">We sent one-time codes to your phone and email.</p>
              <div className="grid gap-3 mt-6">
                {(['phone', 'email'] as const).map((k) => (
                  <VerifyRow key={k} kind={k} target={form[k]} done={verified[k]} onDone={() => setVerified((v) => ({ ...v, [k]: true }))} />
                ))}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h1 className="font-display text-[30px] font-semibold">Tell us about you</h1>
              <p className="text-muted mt-1">This helps your care team personalise your care.</p>
              <div className="grid sm:grid-cols-2 gap-4 mt-6">
                <Field label="First name"><Input value={form.first} onChange={set('first')} /></Field>
                <Field label="Last name"><Input value={form.last} onChange={set('last')} /></Field>
                <Field label="Date of birth"><Input type="date" value={form.dob} onChange={set('dob')} /></Field>
                <Field label="Sex"><Select value={form.sex} onChange={set('sex')}><option value="M">Male</option><option value="F">Female</option><option value="O">Other / prefer not to say</option></Select></Field>
                <Field label="City"><Input value={form.city} onChange={set('city')} /></Field>
                <Field label="Preferred language" hint="Used by AI tools and notifications"><Select value={form.lang} onChange={set('lang')}>{['English', 'नेपाली (Nepali)', 'हिन्दी (Hindi)', 'বাংলা (Bengali)', 'தமிழ் (Tamil)'].map((l) => <option key={l}>{l}</option>)}</Select></Field>
              </div>

              <div className="mt-6 pt-5 border-t border-line space-y-3.5">
                <div>
                  <div className="text-[13px] font-semibold text-ink">Enrollment referral source</div>
                  <div className="text-[12px] text-muted">Were you referred to {brand.short} by a doctor or partner hospital?</div>
                </div>
                <div className="grid sm:grid-cols-3 gap-2">
                  {([
                    ['self', 'Self / Walk-in', <Users key="s" className="size-4" />],
                    ['doctor', 'Referred by Doctor', <Stethoscope key="d" className="size-4" />],
                    ['hospital', 'Referred by Hospital', <Building2 key="h" className="size-4" />],
                  ] as const).map(([id, label, icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, refSource: id }))}
                      className={cn(
                        'h-11 px-3 rounded-xl border text-[13px] font-medium inline-flex items-center justify-center gap-2 transition cursor-pointer',
                        form.refSource === id ? 'border-brand bg-brand-50 text-brand-700' : 'border-line hover:border-stone-300',
                      )}
                    >
                      {icon}
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
                {form.refSource !== 'self' && (
                  <div className="grid sm:grid-cols-3 gap-3 rounded-2xl bg-stone-50 border border-line p-4 animate-fade-up">
                    <Field label={form.refSource === 'doctor' ? 'Referring doctor name' : 'Referring clinician / desk'}>
                      <Input value={form.refName} onChange={set('refName')} placeholder="e.g. Dr. Dipak Gurung" />
                    </Field>
                    <Field label={form.refSource === 'hospital' ? 'Referring hospital / clinic' : 'Clinic / practice'}>
                      <Input value={form.refFacility} onChange={set('refFacility')} placeholder="e.g. Himal Care Hospital" />
                    </Field>
                    <Field label="Referral ID / code (optional)">
                      <Input value={form.refCode} onChange={set('refCode')} placeholder="REF-HCH-209" />
                    </Field>
                  </div>
                )}
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h1 className="font-display text-[30px] font-semibold">Link your National Health ID</h1>
              <p className="text-muted mt-1">Bring in records from other hospitals and share yours securely — always with your consent.</p>
              <div className="mt-6 rounded-2xl border border-line p-5">
                <Field label="National Health ID / NID number"><Input icon={<Fingerprint />} placeholder="91-XXXX-XXXX-XXXX" value={form.nhid} onChange={set('nhid')} /></Field>
                {nhidState === 'linked' ? (
                  <div className="mt-4 rounded-xl bg-emerald-50 ring-1 ring-emerald-200 p-4 text-[13.5px] text-emerald-800 flex gap-3">
                    <ShieldCheck className="size-5 shrink-0" />
                    <div><b>Health ID verified.</b> 3 facilities and 11 health records found. You'll be asked for consent before anything is imported.</div>
                  </div>
                ) : (
                  <Button className="mt-4" variant="secondary" loading={nhidState === 'checking'} onClick={async () => {
                    if (!form.nhid) setForm((f) => ({ ...f, nhid: '91-4421-7782-0193' }))
                    setNhidState('checking'); await sleep(1800); setNhidState('linked')
                  }}>Verify with Health ID gateway</Button>
                )}
              </div>
              <p className="text-[13px] text-muted mt-4">You can skip this and link later from Profile.</p>
            </>
          )}

          {step === 4 && (
            <>
              <h1 className="font-display text-[30px] font-semibold">Terms & consent</h1>
              <p className="text-muted mt-1">Please review and sign. Terms v3.2 · privacy notice v2.8</p>
              <div className="mt-6 space-y-3">
                <Checkbox checked={consents.terms} onChange={(v) => setConsents((c) => ({ ...c, terms: v }))} label={<span>I agree to the <a className="text-brand font-medium">Terms of Service</a></span>} />
                <Checkbox checked={consents.privacy} onChange={(v) => setConsents((c) => ({ ...c, privacy: v }))} label={<span>I have read the <a className="text-brand font-medium">Privacy Notice</a> (HIPAA & GDPR)</span>} />
                <Checkbox checked={consents.tele} onChange={(v) => setConsents((c) => ({ ...c, tele: v }))} label="I consent to receive care via video and text consultation" />
                <Checkbox checked={consents.ai} onChange={(v) => setConsents((c) => ({ ...c, ai: v }))} label={<span className="flex items-center gap-2">AI-assisted documentation during my visits <Badge tone="ai">Optional</Badge></span>} />
                <Checkbox checked={consents.marketing} onChange={(v) => setConsents((c) => ({ ...c, marketing: v }))} label="Health tips and offers via WhatsApp (optional)" />
              </div>
              <div className="mt-6">
                <div className="flex items-center justify-between mb-2"><span className="text-[13px] font-medium flex items-center gap-1.5"><PenLine className="size-4" /> Sign below</span></div>
                <SignaturePad onSigned={setSigned} />
              </div>
            </>
          )}

          <div className="mt-8 flex items-center justify-between">
            {step > 0 ? <Button variant="ghost" onClick={() => setStep((s) => s - 1)} icon={<ArrowLeft className="size-4" />}>Back</Button> : <span />}
            <div className="flex items-center gap-2">
              {step === 3 && nhidState !== 'linked' && <Button variant="ghost" onClick={() => setStep(4)}>Skip for now</Button>}
              <Button size="lg" disabled={!canNext} loading={busy} onClick={next}>{step === STEPS.length - 1 ? 'Create account' : 'Continue'} <ArrowRight className="size-4" /></Button>
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  )
}

function VerifyRow({ kind, target, done, onDone }: { kind: 'phone' | 'email'; target: string; done: boolean; onDone: () => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <div className={cn('rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center gap-3', done ? 'border-emerald-200 bg-emerald-50/50' : 'border-line')}>
      <span className="size-10 rounded-xl bg-brand-50 text-brand grid place-items-center shrink-0">{kind === 'phone' ? <Phone className="size-5" /> : <Mail className="size-5" />}</span>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold">{kind === 'phone' ? 'Mobile' : 'Email'}</div>
        <div className="text-[13px] text-muted truncate">{target}</div>
      </div>
      {done ? (
        <Badge tone="success"><Check className="size-3.5" /> Verified</Badge>
      ) : (
        <div className="flex items-center gap-2">
          <Input className="w-32 tracking-[0.3em] text-center" placeholder="••••••" value={code} maxLength={6} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          <Button variant="secondary" size="sm" onClick={() => setCode('204118')}>Demo code</Button>
          <Button size="sm" loading={busy} disabled={code.length !== 6} onClick={async () => { setBusy(true); await sleep(700); setBusy(false); onDone() }}>Verify</Button>
        </div>
      )}
    </div>
  )
}

export function SignaturePad({ onSigned, height = 150 }: { onSigned: (v: boolean) => void; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const [has, setHas] = useState(false)
  useEffect(() => {
    const c = ref.current!
    const ratio = window.devicePixelRatio || 1
    c.width = c.offsetWidth * ratio
    c.height = height * ratio
    const ctx = c.getContext('2d')!
    ctx.scale(ratio, ratio)
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#0b1d26'
  }, [height])
  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const clear = () => {
    const c = ref.current!
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
    setHas(false); onSigned(false)
  }
  return (
    <div className="relative rounded-2xl border border-dashed border-stone-300 bg-stone-50/60">
      <canvas ref={ref} style={{ height }} className="w-full touch-none cursor-crosshair"
        onPointerDown={(e) => { drawing.current = true; const [x, y] = pos(e); const ctx = ref.current!.getContext('2d')!; ctx.beginPath(); ctx.moveTo(x, y) }}
        onPointerMove={(e) => { if (!drawing.current) return; const [x, y] = pos(e); const ctx = ref.current!.getContext('2d')!; ctx.lineTo(x, y); ctx.stroke(); if (!has) { setHas(true); onSigned(true) } }}
        onPointerUp={() => (drawing.current = false)} onPointerLeave={() => (drawing.current = false)} />
      {!has && <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-stone-400">Draw your signature here</span>}
      <div className="absolute bottom-2 left-4 right-3 flex items-center justify-between pointer-events-none">
        <span className="text-[11px] text-stone-400 border-t border-stone-300 pt-1 w-48">Signature · timestamped & hashed</span>
        {has && <button onClick={clear} className="pointer-events-auto text-[12px] text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"><Eraser className="size-3.5" /> Clear</button>}
      </div>
    </div>
  )
}
