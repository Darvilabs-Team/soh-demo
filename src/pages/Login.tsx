import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpenText, Building2, Fingerprint, Globe, KeyRound, Lock, Mail, ShieldCheck, Smartphone, Stethoscope, Video } from '../components/icons'
import { Avatar, Button, Field, Input, ThemeToggle } from '../components/ui'
import { BrandMark } from '../components/ConsoleShell'
import { HospitalMark, SohLogoMark } from '../components/HospitalLogo'
import { NETWORK } from '../lib/mock/network'
import { api } from '../lib/api'
import { ROLE_USER, useBrand, useSession, useToast, type Role } from '../lib/hooks'
import { cn } from '../lib/utils'

type RoleTab = 'hospital' | 'patients' | 'partners' | 'network'

const ROLE_GROUPS: Record<RoleTab, { label: string; roles: Role[] }> = {
  hospital: {
    label: 'Hospital',
    roles: ['provider', 'admin', 'team', 'concierge', 'management'],
  },
  patients: {
    label: 'Patients',
    roles: ['patient', 'family', 'guest'],
  },
  partners: {
    label: 'Lab & pharmacy',
    roles: ['lab', 'pharmacy'],
  },
  network: {
    label: 'Network',
    roles: ['operator', 'callcentre', 'superadmin'],
  },
}

const ROLE_LABEL: Record<Role, string> = {
  superadmin: 'Vendor super-admin',
  operator: 'Network operator (SOH)',
  callcentre: 'Contact-centre agent',
  management: 'Hospital CEO / leadership',
  provider: 'Clinician / Cardiologist',
  admin: 'Practice administrator',
  team: 'Clinical nurse / intake',
  concierge: 'Care coordinator',
  lab: 'Reference laboratory',
  pharmacy: 'Partner pharmacy',
  patient: 'Patient',
  family: 'Family account manager',
  guest: 'Guest visitor / consult',
}

export default function Login() {
  const { brand } = useBrand()
  const { setRole } = useSession()
  const nav = useNavigate()
  const toast = useToast()
  const [group, setGroup] = useState<RoleTab>('hospital')
  const [selected, setSelected] = useState<Role>('provider')
  const [step, setStep] = useState<'creds' | 'otp'>('creds')
  const [email, setEmail] = useState(ROLE_USER.provider.email)
  const [password, setPassword] = useState('demo-password')
  const [busy, setBusy] = useState(false)
  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const refs = useRef<(HTMLInputElement | null)[]>([])

  const pick = (r: Role) => {
    setSelected(r)
    setEmail(ROLE_USER[r].email)
    setStep('creds')
  }

  const switchGroup = (g: RoleTab) => {
    setGroup(g)
    const firstRole = ROLE_GROUPS[g].roles[0]
    if (!ROLE_GROUPS[g].roles.includes(selected)) {
      pick(firstRole)
    }
  }

  const submit = async () => {
    if (selected === 'guest') { setRole('guest'); nav(ROLE_USER.guest.home); return }
    setBusy(true)
    await api.signIn(email, password)
    setBusy(false)
    setStep('otp')
    setTimeout(() => refs.current[0]?.focus(), 50)
  }

  const verify = async (code = otp.join('')) => {
    setBusy(true)
    try {
      await api.verifyOtp(code)
      setRole(selected)
      toast.success(`Signed in as ${ROLE_USER[selected].name.split(' ').slice(0, 2).join(' ')}`)
      nav(ROLE_USER[selected].home)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const autofill = () => {
    const c = '482913'.split('')
    c.forEach((d, i) => setTimeout(() => setOtp((o) => { const n = [...o]; n[i] = d; return n }), i * 75))
    setTimeout(() => verify('482913'), 580)
  }

  useEffect(() => { setOtp(['', '', '', '', '', '']) }, [step])

  const isStaff = ['superadmin', 'operator', 'callcentre', 'management', 'provider', 'admin', 'team', 'concierge'].includes(selected)

  return (
    <div className="min-h-full grid lg:grid-cols-[1fr_1.05fr] bg-surface">
      {/* Left — calm architectural hospital identity */}
      <section className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-panel text-white p-11 grain">
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandMark dark size={42} />
            <div>
              <div className="font-semibold text-[16px] leading-tight">{brand.name}</div>
              <div className="text-[12.5px] text-white/60">Flagship Multispeciality Campus</div>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 rounded-lg bg-white/[0.05] border border-white/10 px-2.5 py-1.5 text-[11.5px] text-white/80">
            <SohLogoMark size={20} />
            <span>Second Option Health</span>
          </div>
        </div>

        <div className="relative max-w-lg">
          <div className="inline-flex items-center gap-2 text-[12px] font-medium text-white/70 border border-white/15 bg-white/[0.04] px-3 py-1 rounded-md mb-5">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            Outpatient, virtual & longitudinal care
          </div>
          <h1 className="font-display text-[44px] leading-[1.06] font-semibold tracking-tight">
            One clinical workspace across every stage of care.
          </h1>
          <p className="mt-4 text-[15.5px] text-white/65 leading-relaxed">
            Scheduled and walk-in consultations, remote physiological monitoring, structured clinical documentation, and multi-hospital operations in one unified record.
          </p>
          <div className="mt-7 flex items-center gap-3.5 rounded-xl bg-white/[0.04] border border-white/10 px-4 py-3">
            <div className="flex -space-x-2.5 shrink-0">
              {['Dr. Ananya Sharma', 'Dr. Vikram Rao', 'Grace Thomas', 'Sunita Maharjan'].map((n) => (
                <Avatar key={n} name={n} size={34} className="ring-2 ring-panel" />
              ))}
            </div>
            <div className="min-w-0 flex-1 text-[12.5px]">
              <div className="font-medium text-white/90">On-call clinical & coordination team</div>
              <div className="text-white/60 truncate">Cardiology, Internal Medicine, OPD Nursing & 24×7 Care Desk</div>
            </div>
            <button
              type="button"
              onClick={() => { setRole(null); nav('/doctors') }}
              className="shrink-0 h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-[12px] font-medium text-white inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Stethoscope className="size-3.5 text-emerald-300" />
              Search doctors
            </button>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/10 pt-6">
            {[
              ['14 hospitals', 'Multi-tenant network'],
              ['99.98%', '30-day availability'],
              ['3 languages', 'English · नेपाली · हिन्दी'],
            ].map(([v, l]) => (
              <div key={l}>
                <div className="text-[20px] font-semibold tabular-nums">{v}</div>
                <div className="text-[12px] text-white/60 mt-0.5">{l}</div>
              </div>
            ))}
          </div>

          <div className="mt-5 pt-4 border-t border-white/10">
            <div className="text-[11px] font-medium uppercase tracking-wider text-white/60 mb-2.5">
              Partner hospitals on Second Option Health
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {NETWORK.filter((h) => h.status === 'live').slice(0, 6).map((h) => (
                <span
                  key={h.id}
                  title={`${h.name} · ${h.city}`}
                  className="inline-flex items-center gap-1.5 h-7 pl-1.5 pr-2.5 rounded-lg bg-white/[0.05] border border-white/10 text-[11.5px] text-white/80"
                >
                  <HospitalMark id={h.id} brandColor={h.brand} shortName={h.short} size={20} rounded="md" />
                  <span className="truncate max-w-[110px]">{h.short}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="relative flex flex-wrap items-center gap-5 text-[12px] text-white/60">
          {['HIPAA', 'GDPR', 'National Health ID', 'WCAG 2.1 AA', 'ISO 27001'].map((c) => (
            <span key={c} className="flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-emerald-400/85" />{c}</span>
          ))}
        </div>
      </section>

      {/* Right — above-the-fold sign in */}
      <section className="flex flex-col min-h-full">
        <div className="flex items-center justify-between px-6 md:px-10 py-4 border-b border-line/60 lg:border-0">
          <div className="flex items-center gap-2.5 lg:hidden"><BrandMark size={32} /><span className="font-semibold text-sm">{brand.short}</span></div>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-2.5">
            <Link
              to="/doctors"
              onClick={() => setRole(null)}
              className="inline-flex items-center gap-1.5 h-8.5 px-3 rounded-lg border border-line bg-surface hover:bg-stone-50 text-[12.5px] font-medium text-ink transition"
            >
              <Globe className="size-3.5 text-brand" />
              Find doctors
            </Link>
            <Link
              to="/blog"
              onClick={() => setRole(null)}
              className="hidden sm:inline-flex items-center gap-1.5 h-8.5 px-3 rounded-lg border border-line bg-surface hover:bg-stone-50 text-[12.5px] font-medium text-ink transition"
            >
              <BookOpenText className="size-3.5 text-brand" />
              Health library
            </Link>
            <ThemeToggle />
            <Link to="/register" className="text-[13px] text-muted hover:text-ink">
              New patient? <span className="text-brand-700 font-semibold">Register</span>
            </Link>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center px-6 md:px-10 py-6">
          <div className="w-full max-w-[500px] animate-fade-up">
            {step === 'creds' ? (
              <>
                <h2 className="text-[24px] font-semibold tracking-tight text-ink">Sign in</h2>
                <p className="text-[13.5px] text-muted mt-1">Select a role perspective to preview the platform.</p>

                {/* Compact persona switcher */}
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-0.5 p-1 rounded-lg bg-stone-100 border border-line text-[12.5px]">
                  {(Object.keys(ROLE_GROUPS) as RoleTab[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => switchGroup(g)}
                      className={cn(
                        'h-8 rounded-md font-medium transition cursor-pointer',
                        group === g ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink',
                      )}
                    >
                      {ROLE_GROUPS[g].label}
                    </button>
                  ))}
                </div>

                <div className="mt-2.5 grid sm:grid-cols-2 gap-2">
                  {ROLE_GROUPS[group].roles.map((r) => {
                    const active = selected === r
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => pick(r)}
                        className={cn(
                          'flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left transition cursor-pointer',
                          active
                            ? 'border-brand bg-brand-50/70 ring-2 ring-brand/15'
                            : 'border-line bg-surface hover:border-stone-300 hover:bg-stone-50/60',
                        )}
                      >
                        <Avatar name={ROLE_USER[r].name} size={32} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] font-semibold text-ink truncate">{ROLE_LABEL[r]}</span>
                          <span className="block text-[11.5px] text-muted truncate">{ROLE_USER[r].name}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>

                <div className="mt-2 px-3 py-2 rounded-lg bg-stone-50 border border-line/80 text-[12px] text-muted">
                  <b className="text-ink/85">{ROLE_LABEL[selected]}:</b> {ROLE_USER[selected].blurb}
                </div>

                {selected === 'guest' ? (
                  <div className="mt-4 space-y-2.5">
                    <div className="rounded-xl border border-line p-4 bg-surface">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Globe className="size-4 text-brand" /> Public doctor directory & guest booking
                      </div>
                      <p className="text-[12.5px] text-muted mt-1">
                        Browse public clinician profiles across Second Option Health hospitals and book slots via SMS OTP without an account.
                      </p>
                      <Button
                        className="mt-3 w-full"
                        onClick={() => { setRole(null); nav('/doctors') }}
                        icon={<Stethoscope className="size-4" />}
                      >
                        Browse doctors as guest
                      </Button>
                    </div>
                    <div className="rounded-xl border border-line p-3.5 bg-stone-50/70 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                          <Video className="size-3.5 text-brand" /> External consult invite
                        </div>
                        <p className="text-[12px] text-muted truncate">Join a multi-party consult via link (no login)</p>
                      </div>
                      <Button size="sm" variant="secondary" onClick={submit} icon={<ArrowRight className="size-3.5" />}>
                        mer-7hq2k
                      </Button>
                    </div>
                  </div>
                ) : (
                  <form className="mt-4 space-y-3.5" onSubmit={(e) => { e.preventDefault(); submit() }}>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <Field label={isStaff ? 'Work email' : 'Email or mobile'}>
                        <Input icon={<Mail />} value={email} onChange={(e) => setEmail(e.target.value)} />
                      </Field>
                      <Field label={<span className="flex justify-between">Password <a className="text-brand-700 font-medium cursor-pointer" onClick={() => toast.info('Password reset link sent')}>Forgot?</a></span>}>
                        <Input icon={<Lock />} type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
                      </Field>
                    </div>
                    <Button type="submit" size="lg" className="w-full" loading={busy}>Continue <ArrowRight className="size-4" /></Button>
                    <div className="grid grid-cols-2 gap-2">
                      {isStaff ? (
                        <>
                          <Button type="button" size="sm" variant="secondary" icon={<Building2 className="size-3.5" />} onClick={submit}>{selected === 'superadmin' ? 'Okta SSO' : 'Hospital SSO'}</Button>
                          <Button type="button" size="sm" variant="secondary" icon={<KeyRound className="size-3.5" />} onClick={submit}>Passkey</Button>
                        </>
                      ) : (
                        <>
                          <Button type="button" size="sm" variant="secondary" icon={<Smartphone className="size-3.5" />} onClick={submit}>Mobile OTP</Button>
                          <Button type="button" size="sm" variant="secondary" icon={<Fingerprint className="size-3.5" />} onClick={submit}>National Health ID</Button>
                        </>
                      )}
                    </div>
                  </form>
                )}
              </>
            ) : (
              <div>
                <button onClick={() => setStep('creds')} className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink mb-5 cursor-pointer"><ArrowLeft className="size-4" /> Back</button>
                <div className="size-11 rounded-xl bg-stone-100 text-ink grid place-items-center"><ShieldCheck className="size-5.5 text-brand" /></div>
                <h2 className="text-[22px] font-semibold tracking-tight mt-4">Two-step verification</h2>
                <p className="text-[13.5px] text-muted mt-1">Enter the 6-digit code sent to {isStaff ? 'your authenticator app' : '+977 98•• ••841 via SMS'}.</p>
                <div className="flex gap-2 sm:gap-2.5 mt-6">
                  {otp.map((d, i) => (
                    <input key={i} ref={(el) => { refs.current[i] = el }} value={d} inputMode="numeric" maxLength={1}
                      onChange={(e) => {
                        const v = e.target.value.replace(/\D/g, '').slice(-1)
                        const n = [...otp]; n[i] = v; setOtp(n)
                        if (v && i < 5) refs.current[i + 1]?.focus()
                        if (n.every(Boolean)) verify(n.join(''))
                      }}
                      onKeyDown={(e) => { if (e.key === 'Backspace' && !otp[i] && i > 0) refs.current[i - 1]?.focus() }}
                      className="w-full aspect-square max-w-14 text-center text-xl font-semibold rounded-lg border border-stone-300 outline-none focus:border-brand focus:ring-3 focus:ring-brand/10 tabular-nums" />
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between text-[13px]">
                  <span className="text-muted">Didn't receive it? <a className="text-brand-700 font-medium cursor-pointer" onClick={() => toast.info('A new code has been sent')}>Resend</a></span>
                  <button onClick={autofill} className="inline-flex items-center gap-1.5 text-[12.5px] font-medium px-2.5 h-7.5 rounded-md bg-stone-100 hover:bg-stone-200 text-ink cursor-pointer">Auto-fill demo code</button>
                </div>
                <Button size="lg" className="w-full mt-5" loading={busy} onClick={() => verify()}>Verify & sign in</Button>
                <p className="text-[12px] text-muted mt-3.5 flex items-center gap-1.5"><Lock className="size-3.5" /> End-to-end encrypted session · all PHI access is logged.</p>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
