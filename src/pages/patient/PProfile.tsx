import { useEffect, useRef, useState } from 'react'
import {
  BadgeCheck, Bell, Download, FileSignature, Globe, KeyRound, Laptop, Link2, Lock, LogOut, Mail, MapPin, Phone, QrCode, RefreshCw, Save, ShieldCheck,
  Smartphone, Sun, Trash2, User, X,
} from '../../components/icons'
import {
  Avatar, Badge, Button, Card, CardHeader, Field, Input, Modal, PageHeader, Select, Tabs, Textarea, ThemeChoice, Toggle,
} from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import { api } from '../../lib/api'
import { PATIENTS } from '../../lib/data'
import { useAction, useLang, useToast, type LangLabel } from '../../lib/hooks'
import { ago, cn, fmtDate } from '../../lib/utils'
import * as M from '../../lib/mock/portal2'
import { useExitValue } from '../../components/motion'
import { PURPOSES, setConsent, useConsents } from '../../lib/mock/access'

type Tab = 'personal' | 'prefs' | 'privacy' | 'security' | 'nhid'
const me = PATIENTS.find((p) => p.id === 'u1')!

export default function PProfile() {
  const { member, isFamilyManager } = usePortalMember()
  const [tab, setTab] = useState<Tab>('personal')
  const name = isFamilyManager ? 'Kamala Shrestha' : me.name
  return (
    <div>
      <PageHeader eyebrow="Account" title="Profile & privacy" subtitle="Your details, how we contact you, and full control over your data." />
      <Card className="p-5 md:p-6 mb-6 flex flex-col sm:flex-row sm:items-center gap-4 animate-fade-up">
        <Avatar name={name} size={64} />
        <div className="flex-1 min-w-0">
          <div className="font-display text-[24px] leading-tight">{name}</div>
          <div className="text-[13.5px] text-muted">{isFamilyManager ? 'Family account manager · 3 dependents' : `${me.mrn} · ${me.age} yrs · Blood ${me.blood} · ${me.city}`}</div>
          <div className="flex flex-wrap gap-1.5 mt-2"><Badge tone="success" dot>Identity verified</Badge><Badge tone="brand">Health ID linked</Badge>{member.relation !== 'Self' && <Badge tone="info">Currently viewing {member.name.split(' ')[0]}</Badge>}</div>
        </div>
      </Card>
      <Tabs<Tab> value={tab} onChange={setTab} className="mb-5" tabs={[{ id: 'personal', label: 'Personal info' }, { id: 'prefs', label: 'Language & notifications' }, { id: 'privacy', label: 'Privacy & consents' }, { id: 'security', label: 'Security' }, { id: 'nhid', label: 'Health ID' }]} />
      {tab === 'personal' && <Personal name={name} />}
      {tab === 'prefs' && <Prefs />}
      {tab === 'privacy' && <Privacy proxy={isFamilyManager ? 'Kamala Shrestha (proxy)' : null} />}
      {tab === 'security' && <Security />}
      {tab === 'nhid' && <HealthId />}
    </div>
  )
}

// ------------------------------------------------------------------ Personal
function Personal({ name }: { name: string }) {
  const [f, setF] = useState({ name, dob: '1968-04-14', sex: 'Male', email: me.email, phone: me.phone, address: 'House 42, Baluwatar-4, Kathmandu', emergency: 'Kamala Shrestha · +977 98010 22842', occupation: 'Retired bank manager' })
  const [verified, setVerified] = useState({ email: true, phone: true })
  const [otpFor, setOtpFor] = useState<null | 'email' | 'phone'>(null)
  const [save, saving] = useAction(M.saveProfile, { success: 'Profile saved' })
  const orig = useRef(f)
  const change = (k: keyof typeof f, v: string) => {
    setF({ ...f, [k]: v })
    if (k === 'email' || k === 'phone') setVerified((x) => ({ ...x, [k]: v === orig.current[k] }))
  }
  return (
    <div className="grid lg:grid-cols-[1fr_340px] gap-6">
      <Card className="p-5 md:p-6 animate-fade-up">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Full name"><Input icon={<User />} value={f.name} onChange={(e) => change('name', e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date of birth"><Input type="date" value={f.dob} onChange={(e) => change('dob', e.target.value)} /></Field>
            <Field label="Sex"><Select value={f.sex} onChange={(e) => change('sex', e.target.value)}><option>Male</option><option>Female</option><option>Other</option></Select></Field>
          </div>
          <Field label={<span className="flex items-center gap-2">Email <VerifyBadge ok={verified.email} onVerify={() => setOtpFor('email')} /></span>}><Input icon={<Mail />} type="email" value={f.email} onChange={(e) => change('email', e.target.value)} /></Field>
          <Field label={<span className="flex items-center gap-2">Mobile <VerifyBadge ok={verified.phone} onVerify={() => setOtpFor('phone')} /></span>}><Input icon={<Phone />} value={f.phone} onChange={(e) => change('phone', e.target.value)} /></Field>
          <Field label="Address" className="sm:col-span-2"><Input icon={<MapPin />} value={f.address} onChange={(e) => change('address', e.target.value)} /></Field>
          <Field label="Emergency contact"><Input value={f.emergency} onChange={(e) => change('emergency', e.target.value)} /></Field>
          <Field label="Occupation"><Input value={f.occupation} onChange={(e) => change('occupation', e.target.value)} /></Field>
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <Button variant="ghost" onClick={() => setF(orig.current)}>Reset</Button>
          <Button loading={saving} icon={<Save className="size-4" />} disabled={!verified.email || !verified.phone} onClick={async () => { await save('personal', f); orig.current = f }}>Save changes</Button>
        </div>
        {(!verified.email || !verified.phone) && <p className="text-[12px] text-amber-700 text-right mt-2">Verify your new {!verified.email ? 'email' : 'mobile number'} to save.</p>}
      </Card>
      <Card className="p-5 h-fit animate-fade-up">
        <div className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-4 text-brand" /> Why we verify</div>
        <p className="text-[13.5px] text-muted mt-2 leading-relaxed">Your email and mobile are used for sign-in codes, appointment reminders and lab results. Changing either requires a one-time code so nobody else can take over your account.</p>
      </Card>
      <OtpModal target={otpFor ? (otpFor === 'email' ? f.email : f.phone) : null} onClose={() => setOtpFor(null)} onVerified={() => { if (otpFor) { setVerified((v) => ({ ...v, [otpFor]: true })); orig.current = { ...orig.current, [otpFor]: f[otpFor] } } setOtpFor(null) }} />
    </div>
  )
}
function VerifyBadge({ ok, onVerify }: { ok: boolean; onVerify: () => void }) {
  return ok
    ? <span className="inline-flex items-center gap-1 text-[11.5px] text-emerald-700 font-medium"><BadgeCheck className="size-3.5" /> Verified</span>
    : <button type="button" onClick={(e) => { e.preventDefault(); onVerify() }} className="text-[11.5px] font-semibold text-amber-700 bg-amber-50 rounded-md px-1.5 h-5 cursor-pointer hover:bg-amber-100">Verify now</button>
}
function OtpModal({ target: live, onClose, onVerified }: { target: string | null; onClose: () => void; onVerified: () => void }) {
  // Held so the panel still has something to draw while it animates out;
  // `live` is the real prop and is what decides whether it is open.
  const target = useExitValue(live)
  const [digits, setDigits] = useState(['', '', '', '', '', ''])
  const [sent, setSent] = useState(false)
  const [timer, setTimer] = useState(30)
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const toast = useToast()
  const [verify, verifying] = useAction(M.verifyOtp, { success: 'Verified successfully' })
  // Keyed on the live prop, not the held one: the held value does not clear on
  // close, so depending on it would skip the resend when the same address is
  // reopened.
  useEffect(() => {
    if (!live) return
    setDigits(['', '', '', '', '', '']); setSent(false); setTimer(30)
    M.sendOtp(live).then(() => { setSent(true); toast.info(`Code sent to ${live} (demo: any 6 digits)`); refs.current[0]?.focus() })
  }, [live]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!sent || timer <= 0) return; const t = setTimeout(() => setTimer((x) => x - 1), 1000); return () => clearTimeout(t) }, [sent, timer])
  if (!target) return null
  const set = (i: number, v: string) => {
    const d = v.replace(/\D/g, '')
    if (d.length > 1) { const n = d.slice(0, 6).split(''); setDigits([...n, ...Array(6 - n.length).fill('')]); refs.current[Math.min(5, n.length)]?.focus(); return }
    const next = [...digits]; next[i] = d; setDigits(next)
    if (d && i < 5) refs.current[i + 1]?.focus()
  }
  const code = digits.join('')
  return (
    <Modal open={!!live} onClose={onClose} size="sm" title="Enter verification code" subtitle={sent ? `We sent a 6-digit code to ${target}` : 'Sending code…'}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={verifying} disabled={code.length !== 6} onClick={async () => { await verify(code); onVerified() }}>Verify</Button></>}>
      <div className="flex justify-between gap-2">
        {digits.map((d, i) => (
          <input key={i} ref={(el) => { refs.current[i] = el }} value={d} inputMode="numeric" maxLength={6} onChange={(e) => set(i, e.target.value)} onKeyDown={(e) => { if (e.key === 'Backspace' && !d && i > 0) refs.current[i - 1]?.focus() }}
            className={cn('w-12 h-14 rounded-xl border text-center text-xl font-semibold tabular-nums outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10', d ? 'border-brand bg-brand-50/50' : 'border-line')} />
        ))}
      </div>
      <div className="mt-4 text-[13px] text-muted text-center">{timer > 0 ? `Resend code in 0:${String(timer).padStart(2, '0')}` : <button className="text-brand font-medium cursor-pointer" onClick={() => { setTimer(30); M.sendOtp(target); toast.info('New code sent') }}>Resend code</button>}</div>
    </Modal>
  )
}

// ------------------------------------------------------------------ Preferences
const CATS = ['Appointment reminders', 'Lab & test results', 'Billing & payments', 'Health tips & offers'] as const
const CHANNELS = ['Email', 'SMS', 'Push', 'In-app', 'WhatsApp'] as const
function Prefs() {
  const { app: lang, ai: aiLang, setApp, setAi } = useLang()
  const setLang = (l: string) => setApp(l as LangLabel)
  const setAiLang = (l: string) => setAi(l as LangLabel)
  const [matrix, setMatrix] = useState<Record<string, Record<string, boolean>>>(() => Object.fromEntries(CATS.map((c, ci) => [c, Object.fromEntries(CHANNELS.map((ch, i) => [ch, ci === 3 ? i === 3 : !(ch === 'Email' && ci === 0) && !(ch === 'WhatsApp' && ci === 2)]))])))
  const [quiet, setQuiet] = useState(true)
  const [save, saving] = useAction(M.saveProfile, { success: 'Preferences saved' })
  return (
    <div className="space-y-6">
      <Card className="animate-fade-up">
        <CardHeader title="Appearance" subtitle="Choose a light or dark look — this device only" icon={<Sun />} />
        <div className="px-5 pb-5"><ThemeChoice /></div>
      </Card>
      <Card className="animate-fade-up">
        <CardHeader title="Language" subtitle="Choose how the app and AI assistants speak to you" icon={<Globe />} />
        <div className="px-5 pb-5 grid sm:grid-cols-2 gap-4">
          <Field label="App language"><Select value={lang} onChange={(e) => setLang(e.target.value)}>{['English', 'नेपाली', 'हिन्दी', 'বাংলা', 'தமிழ்'].map((l) => <option key={l}>{l}</option>)}</Select></Field>
          <Field label="AI explanations & symptom checker" hint="Smart Report and AI coach will reply in this language"><Select value={aiLang} onChange={(e) => setAiLang(e.target.value)}>{['English', 'नेपाली', 'हिन्दी', 'বাংলা', 'தமிழ்'].map((l) => <option key={l}>{l}</option>)}</Select></Field>
        </div>
      </Card>
      <Card className="animate-fade-up">
        <CardHeader title="Notification preferences" subtitle="Pick how you hear about each kind of update" icon={<Bell />} />
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full text-sm min-w-[560px]">
            <thead><tr className="text-[12px] uppercase tracking-wide text-muted border-y border-line bg-stone-50/60"><th className="text-left font-medium px-5 py-3">Category</th>{CHANNELS.map((c) => <th key={c} className="font-medium px-3 py-3 text-center">{c}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {CATS.map((c) => (
                <tr key={c}>
                  <td className="px-5 py-3.5 font-medium">{c}{c === 'Health tips & offers' && <div className="text-[12px] text-muted font-normal">Marketing · off by default</div>}</td>
                  {CHANNELS.map((ch) => {
                    const on = matrix[c][ch]
                    return (
                      <td key={ch} className="px-3 py-3.5 text-center">
                        <button onClick={() => setMatrix((m) => ({ ...m, [c]: { ...m[c], [ch]: !on } }))} aria-label={`${c} via ${ch}`} className={cn('size-7 rounded-lg inline-grid place-items-center transition cursor-pointer', on ? 'bg-brand text-white shadow-sm' : 'bg-stone-100 text-stone-300 hover:bg-stone-200')}>
                          {on ? <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={3}><path d="M5 12l5 5L20 7" /></svg> : <X className="size-3.5" />}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-4 border-t border-line flex flex-wrap items-center justify-between gap-4">
          <Toggle checked={quiet} onChange={setQuiet} label="Quiet hours" description="No SMS or push between 10 PM – 7 AM, except urgent care alerts" />
          <Button loading={saving} icon={<Save className="size-4" />} onClick={() => save('prefs', { lang, aiLang, matrix, quiet })}>Save preferences</Button>
        </div>
      </Card>
    </div>
  )
}

// ------------------------------------------------------------------ Privacy
function Privacy({ proxy }: { proxy: string | null }) {
  const [view, setView] = useState<(typeof M.CONSENTS)[number] | null>(null)
  const [del, setDel] = useState(false)
  const [reason, setReason] = useState('')
  const [delDone, setDelDone] = useState<string | null>(null)
  const [exp, exporting] = useAction(M.exportMyData, { success: (r) => `${r.file} (${r.size}) is ready — download link sent to your email` })
  const [req, requesting] = useAction(M.requestDeletion)
  const toast = useToast()
  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <Card className="animate-fade-up">
        <CardHeader title="Signed agreements" subtitle="Versioned and eSigned" icon={<FileSignature />} />
        <div className="divide-y divide-line">
          {M.CONSENTS.map((c) => (
            <button key={c.id} onClick={() => setView(c)} className="w-full text-left px-5 py-3.5 flex items-center gap-3 hover:bg-stone-50 cursor-pointer">
              <span className="size-9 rounded-lg bg-brand-50 text-brand grid place-items-center"><FileSignature className="size-4" /></span>
              <div className="flex-1 min-w-0"><div className="text-sm font-medium truncate">{c.name}</div><div className="text-[12px] text-muted">{c.version} · signed {fmtDate(c.signed)}</div></div>
              <Badge tone="success">Signed</Badge>
            </button>
          ))}
        </div>
      </Card>
      <div className="space-y-6">
        <ConsentCentre proxy={proxy} />
        <Card className="p-5 animate-fade-up">
          <div className="flex flex-col sm:flex-row gap-3">
            <Button variant="secondary" className="flex-1" loading={exporting} icon={<Download className="size-4" />} onClick={() => exp()}>Download my data</Button>
            <Button variant="ghost" className="flex-1 text-rose-600 hover:bg-rose-50 hover:text-rose-700" icon={<Trash2 className="size-4" />} onClick={() => setDel(true)}>Request account deletion</Button>
          </div>
          <p className="text-[12px] text-muted mt-3">Exports include records, readings, messages and invoices in FHIR R4 + PDF. Clinical records are retained as required by law even after deletion.</p>
        </Card>
      </div>
      <Modal open={!!view} onClose={() => setView(null)} size="lg" title={view?.name} subtitle={view ? `${view.version} · eSigned ${fmtDate(view.signed)}` : ''} footer={<><Button variant="secondary" icon={<Download className="size-4" />} onClick={() => toast.success('Signed PDF downloaded')}>Download PDF</Button><Button onClick={() => setView(null)}>Close</Button></>}>
        {view && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-line bg-stone-50/60 p-5 text-[13.5px] leading-relaxed text-ink/80 max-h-60 overflow-y-auto scroll-thin space-y-3">
              <p>This agreement sets out how Meridian Multispeciality Hospital ("we") provides digital health services to you through the patient portal and mobile app, including video and text consultations, remote monitoring and access to your health records.</p>
              <p>You agree that information you provide is accurate, that digital consultations may not be suitable for emergencies, and that clinical decisions are made by licensed clinicians. AI tools assist clinicians and are never used to make decisions about your care without clinician review.</p>
              <p>Your data is processed in accordance with applicable law, stored encrypted, and shared only with your consent or where required for your care. You may withdraw consent at any time from Profile & privacy.</p>
            </div>
            <div className="rounded-2xl border border-line p-5 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex-1">
                <div className="text-[12px] text-muted uppercase tracking-wider">eSignature</div>
                <svg viewBox="0 0 260 60" className="h-14 w-60 mt-1 text-ink"><path d="M8 42 C 20 10, 32 10, 30 38 S 48 50, 58 26 C 64 14, 70 44, 82 34 C 92 26, 96 18, 104 36 C 110 48, 122 22, 134 30 S 152 44, 166 28 C 176 18, 186 40, 198 32 C 212 24, 228 30, 250 22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
                <div className="text-[13px] font-medium">Rajesh Kumar Shrestha</div>
              </div>
              <div className="text-[12px] text-muted space-y-0.5 sm:text-right">
                <div>Signed {fmtDate(view.signed)} · 10:42 NPT</div><div>IP 103.10.28.•• · iPhone app</div><div>OTP verified · +977 98010 •• 841</div><div className="font-mono text-[11px]">SHA-256 9f2c…a71e</div>
              </div>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={del} onClose={() => { setDel(false); setDelDone(null) }} size="sm" title={delDone ? 'Request received' : 'Delete your account?'} subtitle={delDone ? undefined : 'This closes your portal account after a 30-day cooling-off period.'}
        footer={delDone ? <Button onClick={() => { setDel(false); setDelDone(null) }}>Close</Button> : <><Button variant="ghost" onClick={() => setDel(false)}>Keep my account</Button><Button variant="danger" loading={requesting} onClick={async () => { const r = await req(reason); setDelDone(r.ticket) }}>Request deletion</Button></>}>
        {delDone ? <p className="text-sm">Ticket <b>{delDone}</b>. Our privacy officer will confirm by email within 2 working days. You can cancel any time in the next 30 days.</p> : (
          <div className="space-y-3">
            <ul className="text-[13px] text-muted space-y-1 list-disc pl-4"><li>Active RPM monitoring and memberships will stop.</li><li>Family members you manage will lose delegated access.</li><li>Clinical records are retained as required by law.</li></ul>
            <Field label="Reason (optional)"><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          </div>
        )}
      </Modal>
    </div>
  )
}

// ------------------------------------------------------------------ Consent centre (SRS 3.25)
function ConsentCentre({ proxy }: { proxy: string | null }) {
  const toast = useToast()
  const { app } = useLang()
  const [ne, setNe] = useState(app === 'नेपाली')
  const { state, history } = useConsents('u1')
  const [busy, setBusy] = useState<string | null>(null)
  const [log, setLog] = useState(false)
  return (
    <Card className="animate-fade-up">
      <CardHeader title={ne ? 'सहमति' : 'Your consents'} subtitle={proxy ? 'Changes are recorded as made by you on Rajesh’s behalf' : 'Change any of these at any time. Your care team sees the change immediately.'} icon={<ShieldCheck />}
        action={<div className="inline-flex rounded-lg border border-line p-0.5 text-[12px]">{(['EN', 'नेपाली'] as const).map((l, i) => <button key={l} onClick={() => setNe(i === 1)} className={cn('px-2 h-6 rounded-md cursor-pointer', ne === (i === 1) ? 'bg-ink text-surface font-medium' : 'text-muted')}>{l}</button>)}</div>} />
      <div className="px-5 pb-2 space-y-2.5">
        {PURPOSES.map((x) => {
          const c = state[x.id]
          return (
            <div key={x.id} className={cn('rounded-xl border border-line px-4 py-3', busy === x.id && 'opacity-60')}>
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{ne ? x.ne : x.title}</div>
                  <div className="text-[12.5px] text-muted mt-0.5 leading-relaxed">{ne ? x.bodyNe : x.body}</div>
                  <div className="text-[11.5px] text-muted mt-1">{c.granted ? 'Agreed' : 'Not agreed'} {fmtDate(c.at)} · {c.by}</div>
                </div>
                {x.required ? <Badge tone="neutral" className="shrink-0">Needed for care</Badge> : (
                  <div className={cn('shrink-0', busy && 'pointer-events-none')}>
                    <Toggle checked={c.granted} onChange={async (v) => {
                      setBusy(x.id)
                      await setConsent('u1', x.id, v, proxy ?? 'Rajesh Kumar Shrestha', proxy ? 'Family account' : 'Patient app')
                      setBusy(null)
                      toast.success(`${x.title}: ${v ? 'consent given' : 'consent withdrawn'} · confirmation sent by SMS`)
                    }} />
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <div className="px-5 py-3 border-t border-line mt-3">
        <button onClick={() => setLog((l) => !l)} className="text-[12.5px] font-medium text-brand cursor-pointer">{log ? 'Hide' : 'View'} consent history</button>
        {log && (
          <ul className="mt-2 space-y-1.5 text-[12.5px]">
            {history.map((h, i) => <li key={i} className="flex gap-3"><span className="text-muted tabular-nums w-20 shrink-0">{fmtDate(h.at, { day: 'numeric', month: 'short', year: '2-digit' })}</span><span>{PURPOSES.find((p) => p.id === h.purpose)!.title} · {h.granted ? 'agreed' : 'withdrawn'} by {h.by}</span></li>)}
          </ul>
        )}
      </div>
    </Card>
  )
}

// ------------------------------------------------------------------ Security
function Security() {
  const [twofa, setTwofa] = useState(true)
  const [bio, setBio] = useState(true)
  const [sessions, setSessions] = useState(() => [...M.SESSIONS])
  const [busy, setBusy] = useState<string | null>(null)
  const [pw, setPw] = useState(false)
  const toast = useToast()
  const out = async (id: string) => { setBusy(id); setSessions(await M.signOutSession(id)); setBusy(null); toast.success('Signed out of that device') }
  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <Card className="animate-fade-up">
        <CardHeader title="Sign-in security" icon={<Lock />} />
        <div className="px-5 pb-5 space-y-3">
          <div className="rounded-xl border border-line px-4 py-3"><Toggle checked={twofa} onChange={(v) => { setTwofa(v); toast.info(v ? 'Two-factor authentication enabled' : 'Two-factor authentication turned off — we recommend keeping it on') }} label="Two-factor authentication" description="SMS or authenticator app code at every new sign-in" /></div>
          <div className="rounded-xl border border-line px-4 py-3"><Toggle checked={bio} onChange={setBio} label="Face ID / fingerprint" description="Unlock the mobile app with biometrics" /></div>
          <div className="rounded-xl border border-line px-4 py-3 flex items-center justify-between gap-3"><div><div className="text-sm font-medium">Password</div><div className="text-[13px] text-muted">Last changed 74 days ago</div></div><Button size="sm" variant="secondary" icon={<KeyRound className="size-4" />} onClick={() => setPw(true)}>Change</Button></div>
        </div>
      </Card>
      <Card className="animate-fade-up">
        <CardHeader title="Active sessions" subtitle="Devices signed in to your account" icon={<Laptop />} action={sessions.length > 1 ? <Button size="sm" variant="ghost" onClick={async () => { for (const s of sessions.filter((x) => !x.current)) await M.signOutSession(s.id); setSessions((x) => x.filter((s) => s.current)); toast.success('Signed out of all other devices') }}>Sign out others</Button> : undefined} />
        <div className="divide-y divide-line">
          {sessions.map((s) => (
            <div key={s.id} className="px-5 py-3.5 flex items-center gap-3">
              <span className="size-9 rounded-lg bg-stone-100 grid place-items-center text-ink/70">{s.device.includes('iPhone') || s.device.includes('iPad') ? <Smartphone className="size-4" /> : <Laptop className="size-4" />}</span>
              <div className="flex-1 min-w-0"><div className="text-sm font-medium truncate">{s.device}</div><div className="text-[12px] text-muted">{s.place} · {s.current ? 'Active now' : ago(s.last)}</div></div>
              {s.current ? <Badge tone="success" dot>This device</Badge> : <Button size="sm" variant="ghost" loading={busy === s.id} icon={<LogOut className="size-4" />} onClick={() => out(s.id)}>Sign out</Button>}
            </div>
          ))}
        </div>
      </Card>
      <PasswordModal open={pw} onClose={() => setPw(false)} />
    </div>
  )
}
function PasswordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [a, setA] = useState(''); const [b, setB] = useState(''); const [c, setC] = useState('')
  const [save, saving] = useAction(M.saveProfile, { success: 'Password updated · other devices signed out' })
  const strong = b.length >= 10 && /\d/.test(b) && /[A-Za-z]/.test(b)
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Change password" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={saving} disabled={!a || !strong || b !== c} onClick={async () => { await save('password', {}); setA(''); setB(''); setC(''); onClose() }}>Update password</Button></>}>
      <div className="space-y-3">
        <Field label="Current password"><Input type="password" value={a} onChange={(e) => setA(e.target.value)} /></Field>
        <Field label="New password" hint={b ? (strong ? 'Strong password' : 'At least 10 characters with letters and numbers') : undefined}><Input type="password" value={b} onChange={(e) => setB(e.target.value)} /></Field>
        <Field label="Confirm new password" hint={c && b !== c ? 'Passwords don’t match' : undefined}><Input type="password" value={c} onChange={(e) => setC(e.target.value)} /></Field>
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ Health ID
function HealthId() {
  const [linked, setLinked] = useState(true)
  const [relinking, setRelinking] = useState(false)
  const toast = useToast()
  const sync = async () => { setRelinking(true); const r = await api.linkNhid('u1', me.nhid!); setRelinking(false); setLinked(true); toast.success(`Synced · ${r.records} records from ${r.facilitiesFound} facilities`) }
  return (
    <div className="grid lg:grid-cols-[1.2fr_1fr] gap-6">
      <Card className="p-6 animate-fade-up">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[12px] uppercase tracking-[0.14em] text-muted font-semibold">National Health ID</div>
            <div className="font-display text-[30px] tabular-nums mt-1">{me.nhid}</div>
            <div className="mt-2">{linked ? <Badge tone="success" dot>Linked & verified</Badge> : <Badge tone="warning">Unlinked</Badge>}</div>
          </div>
          <div className="rounded-2xl border border-line p-2.5"><QrCode className="size-16 text-ink" /></div>
        </div>
        <div className="mt-6 grid sm:grid-cols-3 gap-3">
          {[['Facilities', '3'], ['Records synced', '11'], ['Active consents', '2']].map(([l, v]) => <div key={l} className="rounded-xl bg-stone-50 border border-line p-3"><div className="text-[12px] text-muted">{l}</div><div className="text-xl font-semibold tabular-nums">{v}</div></div>)}
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button loading={relinking} icon={<RefreshCw className="size-4" />} onClick={sync}>{linked ? 'Sync now' : 'Link Health ID'}</Button>
          {linked && <Button variant="ghost" className="text-rose-600 hover:bg-rose-50" icon={<Link2 className="size-4" />} onClick={() => { setLinked(false); toast.info('Health ID unlinked · existing shares remain until they expire') }}>Unlink</Button>}
        </div>
      </Card>
      <Card className="animate-fade-up">
        <CardHeader title="Connected facilities" subtitle="Where your Health ID has been used" />
        <div className="divide-y divide-line">
          {[['Meridian Multispeciality Hospital', 'Home facility', 'Today'], ['Grande International Hospital', 'Discharge summary imported', '7 months ago'], ['Norvic International Hospital', 'Consent active · 7 days', '2 days ago']].map(([n, d, w]) => (
            <div key={n} className="px-5 py-3.5 flex items-center gap-3"><Avatar name={n} size={34} /><div className="flex-1 min-w-0"><div className="text-sm font-medium truncate">{n}</div><div className="text-[12px] text-muted">{d}</div></div><span className="text-[12px] text-muted">{w}</span></div>
          ))}
        </div>
      </Card>
    </div>
  )
}
