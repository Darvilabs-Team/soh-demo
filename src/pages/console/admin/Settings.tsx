import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, ArrowRight, Building2, CornerDownLeft, FileClock, History, Palette, ScrollText, Search, ShieldCheck, Users } from '../../../components/icons'
import { Badge, Button, Card, Modal, PageHeader, Select, Skeleton } from '../../../components/ui'
import { useAsync, useBrand } from '../../../lib/hooks'
import { ago, cn } from '../../../lib/utils'
import { getOverview } from '../../../lib/mock/settings'
import { SEARCH, SECTIONS, sectionOf, type SectionId } from './settings/meta'
import { SettingsCtx } from './settings/kit'
import IdentitySection from './settings/identity'
import PrivacySection from './settings/privacy'
import SchedulingSection from './settings/scheduling'
import ClinicalSection from './settings/clinical'
import AISection from './settings/ai'
import CommsSection from './settings/comms'
import BillingSection from './settings/billing'
import IntegrationsSection from './settings/integrations'
import EscalationSection from './settings/escalation'
import LocalisationSection from './settings/localisation'
import EnvironmentSection from './settings/environment'
import HistorySection from './settings/history'

const VIEWS: Record<SectionId, () => ReactNode> = {
  identity: () => <IdentitySection />, privacy: () => <PrivacySection />, scheduling: () => <SchedulingSection />, clinical: () => <ClinicalSection />,
  ai: () => <AISection />, comms: () => <CommsSection />, billing: () => <BillingSection />, integrations: () => <IntegrationsSection />,
  escalation: () => <EscalationSection />, localisation: () => <LocalisationSection />, environment: () => <EnvironmentSection />, history: () => <HistorySection />,
}
const GROUPS = [...new Set(SECTIONS.map((s) => s.group))]

export default function Settings() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('section')
  const section = raw && sectionOf(raw) ? (raw as SectionId) : null
  const [dirty, setDirtyState] = useState(false)
  const setDirty = useCallback((d: boolean) => setDirtyState(d), [])
  const [leaveTo, setLeaveTo] = useState<Record<string, string> | null>(null)
  const ctx = useMemo(() => ({ setDirty }), [setDirty])

  const go = (next: Record<string, string>) => {
    if (dirty) { setLeaveTo(next); return }
    setParams(next)
    document.querySelector('main')?.scrollTo({ top: 0 })
  }

  return (
    <SettingsCtx.Provider value={ctx}>
      {section ? <SectionLayout section={section} go={go} /> : <Home go={go} />}
      <Modal open={!!leaveTo} onClose={() => setLeaveTo(null)} size="sm" title="Leave without saving?" subtitle="You have unsaved changes in this section. They will be discarded."
        footer={<><Button variant="secondary" onClick={() => setLeaveTo(null)}>Keep editing</Button><Button variant="danger" onClick={() => { const t = leaveTo; setLeaveTo(null); setDirtyState(false); if (t) setParams(t) }}>Discard changes</Button></>}>
        <p className="text-[13.5px] text-muted">Tip: use <b className="text-ink">Save changes</b> in the bar at the bottom to keep them as a new configuration version.</p>
      </Modal>
    </SettingsCtx.Provider>
  )
}

// ---------------------------------------------------------------------------
function SectionLayout({ section, go }: { section: SectionId; go: (p: Record<string, string>) => void }) {
  const meta = sectionOf(section)!
  return (
    <div>
      <div className="flex items-center gap-2 text-[13px] text-muted mb-4 animate-fade-up">
        <button type="button" onClick={() => go({})} className="inline-flex items-center gap-1.5 hover:text-ink cursor-pointer"><ArrowLeft className="size-3.5" /> Settings</button>
        <span>/</span><span className="text-ink font-medium truncate">{meta.label}</span>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)] gap-6 items-start">
        <nav aria-label="Settings sections" className="lg:sticky lg:top-4 animate-fade-up min-w-0">
          <div className="lg:hidden">
            <Select aria-label="Settings section" value={section} onChange={(e) => go({ section: e.target.value })}>
              {GROUPS.map((g) => <optgroup key={g} label={g}>{SECTIONS.filter((s) => s.group === g).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</optgroup>)}
            </Select>
          </div>
          <div className="hidden lg:block space-y-5">
            {GROUPS.map((g) => (
              <div key={g}>
                <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{g}</div>
                {SECTIONS.filter((s) => s.group === g).map((s) => (
                  <button key={s.id} type="button" aria-current={section === s.id ? 'page' : undefined} onClick={() => go({ section: s.id })}
                    className={cn('w-full flex items-center gap-2.5 h-9 px-3 rounded-lg text-[13.5px] text-left transition cursor-pointer [&>svg]:size-4 [&>svg]:shrink-0', section === s.id ? 'bg-surface text-ink font-medium shadow-card ring-1 ring-line [&>svg]:text-brand' : 'text-ink/65 hover:text-ink hover:bg-surface/60')}>
                    {s.icon}<span className="truncate">{s.label}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </nav>
        <div key={section} className="min-w-0">{VIEWS[section]()}</div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
function Home({ go }: { go: (p: Record<string, string>) => void }) {
  const { brand } = useBrand()
  const navigate = useNavigate()
  const { data: ov, loading } = useAsync(getOverview, [])
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === '/' && !/input|textarea|select/i.test(t.tagName) && !t.isContentEditable) { e.preventDefault(); inputRef.current?.focus() }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  const results = useMemo(() => {
    const terms = q.toLowerCase().trim().split(/\s+/).filter(Boolean)
    if (!terms.length) return []
    return SEARCH.map(([s, p, label, kw]) => {
      const sec = sectionOf(s)!
      const hay = `${label} ${kw ?? ''} ${sec.label}`.toLowerCase()
      if (!terms.every((t) => hay.includes(t))) return null
      const score = (label.toLowerCase().startsWith(terms[0]) ? 3 : 0) + (label.toLowerCase().includes(q.toLowerCase().trim()) ? 2 : 0)
      return { s, p, label, sec, score }
    }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.score - a.score).slice(0, 10)
  }, [q])
  useEffect(() => setActive(0), [q])
  const open = (r: (typeof results)[number]) => go(r.p ? { section: r.s, focus: r.p } : { section: r.s })

  const status: Partial<Record<SectionId, ReactNode>> = ov ? {
    identity: <>{ov.sso}{ov.certExpiryDays < 60 && <Badge tone="warning" className="ml-1.5">Cert {ov.certExpiryDays} d</Badge>}</>,
    privacy: <>{ov.dsrOpen} open data requests{ov.dsrOverdue > 0 && <Badge tone="danger" className="ml-1.5">{ov.dsrOverdue} overdue</Badge>}</>,
    ai: ov.killSwitch ? <Badge tone="danger" dot>All AI paused</Badge> : <>{ov.aiEnabled} of {ov.aiTotal} features on · human review locked</>,
    scheduling: <>15-min slots · 3 reminders · recording off by default</>,
    clinical: <>Resident co-sign · controlled-drug re-auth</>,
    escalation: <>{ov.rules} active escalation rules</>,
    comms: <>SMS · email · WhatsApp · push · 6 templates</>,
    localisation: <>{ov.languages} languages · Bikram Sambat shown</>,
    billing: <>{ov.gatewaysLive} gateways live · FY 2083/84</>,
    integrations: <>{ov.connectors.healthy} healthy{ov.connectors.issues > 0 && <Badge tone="danger" className="ml-1.5">{ov.connectors.issues} need attention</Badge>}</>,
    environment: ov.banner ? <Badge tone="warning" dot>Maintenance banner live</Badge> : <>Production · sandbox ready</>,
    history: <>v{ov.version}{ov.pending > 0 && <Badge tone="warning" className="ml-1.5">{ov.pending} pending approval</Badge>}</>,
  } : {}

  return (
    <div>
      <PageHeader eyebrow="Administration" title="Settings & configuration"
        subtitle={`How ${brand.name} runs on the platform — security, privacy, clinical rules, AI, communications, finance and integrations. Every change is versioned, attributed and reversible.`}
        actions={<>
          <Badge tone="success" dot>Production</Badge>
          <Button variant="secondary" icon={<History className="size-4" />} onClick={() => go({ section: 'history' })}>Change history</Button>
        </>} />

      <div className="relative mb-6 animate-fade-up">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-stone-400" />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search settings"
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
              if (e.key === 'Enter' && results[active]) open(results[active])
              if (e.key === 'Escape') setQ('')
            }}
            placeholder={`Search ${SEARCH.length >= 140 ? '140+' : SEARCH.length} settings — try "session timeout", "retention", "eSewa"`}
            className="w-full h-14 pl-12 pr-14 rounded-2xl border border-line bg-surface shadow-card text-[15px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 placeholder:text-stone-400" />
          <span className="hidden sm:grid absolute right-4 top-1/2 -translate-y-1/2 size-6 place-items-center rounded-md border border-line text-[12px] text-muted">/</span>
        </div>
        {q.trim() && (
          <Card className="absolute left-0 right-0 mt-2 z-30 overflow-hidden shadow-pop">
            {results.length ? (
              <ul role="listbox" className="py-1.5 max-h-[60vh] overflow-y-auto scroll-thin">
                {results.map((r, i) => (
                  <li key={`${r.s}-${r.label}`} role="option" aria-selected={i === active}>
                    <button type="button" onMouseEnter={() => setActive(i)} onClick={() => open(r)} className={cn('w-full flex items-center gap-3 px-4 py-2.5 text-left cursor-pointer', i === active && 'bg-brand-50/60')}>
                      <span className="size-8 shrink-0 rounded-lg bg-stone-100 text-ink/70 grid place-items-center [&>svg]:size-4">{r.sec.icon}</span>
                      <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium truncate">{r.label}</span><span className="block text-[12.5px] text-muted truncate">{r.sec.label}</span></span>
                      {i === active && <CornerDownLeft className="size-4 text-muted shrink-0" />}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-5 py-6 text-center text-[13.5px] text-muted">No settings match “{q}”. Try a broader word such as “password” or “invoice”.</div>
            )}
          </Card>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-6 animate-fade-up">
        {loading || !ov ? Array.from({ length: 4 }).map((_, i) => <Card key={i} className="p-4 md:p-5"><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-16 mt-3" /><Skeleton className="h-3 w-32 mt-2" /></Card>) : (
          <>
            <Tile label="Configuration version" value={`v${ov.version}`} hint={ov.lastChange ? `${ov.lastChange.author.split(' ').slice(-2).join(' ')} · ${ago(ov.lastChange.at)}` : '—'} onClick={() => go({ section: 'history' })} />
            <Tile label="Awaiting approval" value={String(ov.pending)} tone={ov.pending ? 'warning' : undefined} hint="Four-eyes changes" onClick={() => go({ section: 'history', status: 'pending' })} />
            <Tile label="Integrations" value={`${ov.connectors.healthy}/${ov.connectors.total - ov.connectors.disabled}`} tone={ov.connectors.issues ? 'danger' : undefined} hint={ov.connectors.issues ? `${ov.connectors.issues} need attention` : 'All healthy'} onClick={() => go({ section: 'integrations' })} />
            <Tile label="SSO certificate" value={`${ov.certExpiryDays} days`} tone={ov.certExpiryDays < 60 ? 'warning' : undefined} hint="Until expiry — roll over soon" onClick={() => go({ section: 'identity', focus: 'sso' })} />
          </>
        )}
      </div>

      {GROUPS.map((g) => (
        <section key={g} className="mb-6 animate-fade-up">
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted mb-3">{g}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 md:gap-4">
            {SECTIONS.filter((s) => s.group === g).map((s) => (
              <button key={s.id} type="button" onClick={() => go({ section: s.id })} className="group text-left bg-surface rounded-2xl border border-line shadow-card p-5 hover:border-brand-200 hover:shadow-pop transition cursor-pointer flex flex-col min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <span className="size-10 rounded-xl bg-brand-50 text-brand grid place-items-center [&>svg]:size-5">{s.icon}</span>
                  <ArrowRight className="size-4 text-stone-300 group-hover:text-brand group-hover:translate-x-0.5 transition" />
                </div>
                <div className="mt-3 font-semibold text-[15px] tracking-tight">{s.label}</div>
                <p className="text-[13px] text-muted mt-1 leading-relaxed flex-1">{s.description}</p>
                <div className="mt-3 pt-3 border-t border-line text-[12.5px] text-ink/70 flex flex-wrap items-center gap-y-1 min-h-[34px]">
                  {loading ? <Skeleton className="h-3 w-40" /> : status[s.id]}
                </div>
              </button>
            ))}
          </div>
        </section>
      ))}

      <section className="animate-fade-up">
        <h2 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted mb-3">Managed elsewhere</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {[
            { to: '/app/organization', icon: <Building2 />, title: 'Organisation & services', detail: 'Locations, departments, services, patient categories, registration, discounts, billable services, plan & limits' },
            { to: '/app/team', icon: <Users />, title: 'Team, roles & permissions', detail: 'Users, providers, role permissions and document signatures' },
            { to: '/app/branding', icon: <Palette />, title: 'Branding & portal', detail: 'White-label, portal website, portal language strings, API keys' },
            { to: '/app/audit', icon: <ShieldCheck />, title: 'Audit & compliance', detail: 'Access log, AI decision trail and compliance evidence' },
          ].map((l) => (
            <Link key={l.to} to={l.to} className="group flex gap-3 rounded-2xl border border-dashed border-line p-4 hover:border-brand-200 hover:bg-surface transition">
              <span className="size-9 shrink-0 rounded-xl bg-stone-100 text-ink/70 grid place-items-center [&>svg]:size-4">{l.icon}</span>
              <span className="min-w-0"><span className="text-[13.5px] font-medium flex items-center gap-1">{l.title}<ArrowRight className="size-3.5 text-brand opacity-0 group-hover:opacity-100 transition" /></span><span className="block text-[12.5px] text-muted mt-0.5 leading-relaxed">{l.detail}</span></span>
            </Link>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] text-muted">
          <span className="inline-flex items-center gap-1.5"><FileClock className="size-3.5" /> Changes are written to the tamper-evident audit log</span>
          <button type="button" onClick={() => navigate('/app/logs?source=config')} className="inline-flex items-center gap-1.5 text-brand font-medium hover:underline cursor-pointer"><ScrollText className="size-3.5" /> Configuration logs</button>
          {ov?.killSwitch && <span className="inline-flex items-center gap-1.5 text-rose-700"><AlertTriangle className="size-3.5" /> AI emergency stop is active</span>}
        </div>
      </section>
    </div>
  )
}

function Tile({ label, value, hint, tone, onClick }: { label: string; value: string; hint: string; tone?: 'warning' | 'danger'; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="text-left bg-surface rounded-2xl border border-line shadow-card p-4 md:p-5 hover:border-brand-200 transition cursor-pointer min-w-0">
      <div className="text-[12.5px] font-medium text-muted truncate">{label}</div>
      <div className={cn('mt-1.5 text-[24px] md:text-[26px] font-semibold tracking-tight tabular-nums', tone === 'warning' && 'text-amber-600', tone === 'danger' && 'text-rose-600')}>{value}</div>
      <div className="text-[12px] text-muted truncate">{hint}</div>
    </button>
  )
}
