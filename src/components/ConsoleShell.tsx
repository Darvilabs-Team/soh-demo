import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity, BarChart3, Building, BrainCircuit, ClipboardCheck, ServerCog, Rocket, LockKeyhole, KeySquare, Gauge, Library, Settings2, ScrollText, Bell, BookOpenText, Building2, CalendarDays, ChevronDown, ChevronsUpDown, CreditCard, FileClock, Globe2,
  HeartPulse, LayoutDashboard, FlaskConical, Certificate, UserCheck, CalendarCheck, Package, LogOut, Menu, MessageSquareText, Network, Palette, Pill, Search, Send, ShieldCheck, Sparkles, Stethoscope, Headset, UserCog, Mic, Tags, Users, Video, Crown, X,
} from './icons'
import { Avatar, Badge, Button, Card, Kbd, ThemeSegment, ThemeToggle } from './ui'
import { MenuCatcher, MenuPanel, PageTransition } from './motion'
import { RouteSkeleton } from './skeletons'
import { MeridianLogoMark, SohLogoMark, VendorLogoMark } from './HospitalLogo'
import { NETWORK_ROLES, OPERATOR, PARTNER_ROLES, ROLE_USER, VENDOR, useAiOutage, useAsync, useBrand, useSession, useToast, type Role } from '../lib/hooks'
import { supportOpenCount } from '../lib/mock/care'
import { pendingReviewCountSync } from '../lib/mock/content'
import { labReviewCount, rxReviewCount, LAB_USER, PHARMACY_USER } from '../lib/mock/orderTracking'
import { pendingRegistrationCount } from '../lib/mock/access'
import { ConnectivityPill, OfflineBanner, OfflineToggle } from './Offline'
import { useOffline } from '../lib/mock/offline'
import { Navigate } from 'react-router-dom'
import { api } from '../lib/api'
import { ago, cn } from '../lib/utils'
import { ORG, PATIENTS } from '../lib/data'
import { useCareScope } from '../lib/careScope'
import { useVideoVisits, videoBadgeCount } from '../lib/mock/videoVisits'
import { CallAccessTray } from './CallAccess'

type BadgeKey = 'video' | 'messages' | 'monitoring' | 'support' | 'content' | 'labs' | 'rx' | 'approvals'
type NavItem = { to: string; label: string; icon: ReactNode; roles?: Role[]; badge?: BadgeKey }
const HOSPITAL_ROLES: Role[] = ['superadmin', 'operator', 'management', 'provider', 'admin', 'team', 'concierge']
const NAV: { section: string; items: NavItem[] }[] = [
  { section: 'Home', items: [
    { to: '/app', label: 'Overview', icon: <LayoutDashboard />, roles: HOSPITAL_ROLES },
  ] },
  { section: 'Partner portal', items: [
    { to: '/app/partner', label: 'Orders', icon: <Package />, roles: ['lab', 'pharmacy'] },
  ] },
  { section: 'Hospital network', items: [
    { to: '/app/tenants', label: 'Hospitals & licences', icon: <Building />, roles: ['operator', 'superadmin'] },
    { to: '/app/onboarding', label: 'Onboarding pipeline', icon: <Rocket />, roles: ['operator'] },
    { to: '/app/config-templates', label: 'Configuration templates', icon: <Settings2 />, roles: ['operator'] },
    { to: '/app/plans-billing', label: 'Plans & hospital billing', icon: <CreditCard />, roles: ['operator'] },
  ] },
  { section: 'Platform & access', items: [
    { to: '/app/platform/ai', label: 'AI governance', icon: <BrainCircuit />, roles: ['superadmin'] },
    { to: '/app/platform/ops', label: 'Health & incidents', icon: <ServerCog />, roles: ['superadmin'] },
    { to: '/app/platform/releases', label: 'Releases & flags', icon: <Rocket />, roles: ['superadmin'] },
    { to: '/app/platform/security', label: 'Security & compliance', icon: <LockKeyhole />, roles: ['superadmin'] },
    { to: '/app/platform/access', label: 'Support access', icon: <KeySquare />, roles: ['superadmin', 'operator'] },
  ] },
  { section: 'Clinical', items: [
    { to: '/app/schedule', label: 'Schedule', icon: <CalendarDays />, roles: ['provider', 'admin', 'team', 'concierge'] },
    { to: '/app/attendance', label: 'Attendance & waitlist', icon: <CalendarCheck />, roles: ['admin', 'team', 'concierge', 'provider'] },
    { to: '/app/patients', label: 'Patients', icon: <Users />, roles: ['provider', 'admin', 'team', 'concierge'] },
    { to: '/app/approvals', label: 'Account approvals', icon: <UserCheck />, roles: ['team', 'admin'], badge: 'approvals' },
    { to: '/app/video', label: 'Video consults', icon: <Video />, roles: ['provider', 'team'], badge: 'video' },
    { to: '/app/messages', label: 'Text consults', icon: <MessageSquareText />, roles: ['provider'], badge: 'messages' },
    { to: '/app/monitoring', label: 'Remote monitoring', icon: <HeartPulse />, roles: ['provider', 'team', 'admin'], badge: 'monitoring' },
    // Lab and pharmacy order tracking is run by the nurses, front desk and admin — not part of the doctor's console.
    { to: '/app/lab-orders', label: 'Lab orders', icon: <FlaskConical />, roles: ['admin', 'team', 'concierge'], badge: 'labs' },
    { to: '/app/pharmacy-orders', label: 'Pharmacy orders', icon: <Pill />, roles: ['admin', 'team', 'concierge'], badge: 'rx' },
    { to: '/app/referrals', label: 'Referrals & journeys', icon: <Send />, roles: ['provider', 'admin', 'team', 'concierge'] },
    { to: '/app/support', label: 'Support inbox', icon: <Headset />, roles: ['concierge', 'team', 'admin'], badge: 'support' },
  ] },
  { section: 'Commerce', items: [
    { to: '/app/billing', label: 'Billing & payments', icon: <CreditCard />, roles: ['admin', 'provider', 'team', 'management'] },
    { to: '/app/orders', label: 'Partners & ordering', icon: <Package />, roles: ['concierge', 'admin'] },
    { to: '/app/memberships', label: 'Membership plans', icon: <Crown />, roles: ['admin', 'concierge'] },
  ] },
  { section: 'Intelligence', items: [
    { to: '/app/scribe', label: 'AI Scribe studio', icon: <Mic />, roles: ['provider', 'admin'] },
    { to: '/app/coding', label: 'Clinical coding', icon: <Tags />, roles: ['provider', 'admin'] },
    { to: '/app/knowledge', label: 'Knowledge assistant', icon: <BookOpenText />, roles: ['provider', 'admin', 'concierge', 'team'] },
    { to: '/app/content-review', label: 'Content review', icon: <ClipboardCheck />, roles: ['provider', 'admin'], badge: 'content' },
    { to: '/app/reports', label: 'Reports & analytics', icon: <BarChart3 />, roles: ['admin', 'provider'] },
    { to: '/app/insights', label: 'Executive insights', icon: <Gauge />, roles: ['management', 'admin'] },
    { to: '/app/report-library', label: 'Report library', icon: <Library />, roles: ['management', 'admin'] },
  ] },
  { section: 'Administration', items: [
    { to: '/app/team', label: 'Team & providers', icon: <UserCog />, roles: ['admin'] },
    { to: '/app/credentials', label: 'Provider credentials', icon: <Certificate />, roles: ['admin'] },
    { to: '/app/organization', label: 'Organisation & services', icon: <Building2 />, roles: ['admin'] },
    { to: '/app/branding', label: 'Branding & website', icon: <Palette />, roles: ['admin'] },
    { to: '/app/interop', label: 'Health ID exchange', icon: <Network />, roles: ['admin', 'concierge', 'provider'] },
    { to: '/app/settings', label: 'Settings & configuration', icon: <Settings2 />, roles: ['admin'] },
    { to: '/app/logs', label: 'Integration logs', icon: <ScrollText />, roles: ['admin', 'superadmin', 'operator'] },
    { to: '/app/audit', label: 'Audit & compliance', icon: <ShieldCheck />, roles: ['admin', 'management'] },
  ] },
]

export function BrandMark({ size = 36, dark, className }: { size?: number; dark?: boolean; className?: string }) {
  const { brand } = useBrand()
  const isCustomMonogram = brand.logoText.toUpperCase() !== 'M' && brand.short !== ORG.short
  return (
    <MeridianLogoMark
      size={size}
      dark={dark}
      customMonogram={isCustomMonogram ? brand.logoText : undefined}
      className={className}
    />
  )
}

export function ConsoleShell() {
  const { role, setRole } = useSession()
  const { online } = useOffline()
  const { brand } = useBrand()
  const nav = useNavigate()
  const loc = useLocation()
  const [mobile, setMobile] = useState(false)
  const [palette, setPalette] = useState(false)
  const user = ROLE_USER[role ?? 'provider']

  useEffect(() => setMobile(false), [loc.pathname])
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p) }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  // Sidebar badges read the live store, so clearing the waiting room or an alert updates them.
  const liveCounts = () => ({ ...api.navCounts(), video: videoBadgeCount(role === 'team'), support: supportOpenCount(), content: pendingReviewCountSync(), labs: labReviewCount(), rx: rxReviewCount(), approvals: pendingRegistrationCount() })
  const [counts, setCounts] = useState(liveCounts)
  // The video badge follows the visit store directly, so a nurse's decision shows at once.
  useVideoVisits()
  const videoCount = videoBadgeCount(role === 'team')
  useEffect(() => {
    const tick = () => setCounts(liveCounts())
    tick()
    const t = setInterval(tick, 2500)
    return () => clearInterval(t)
  }, [loc.pathname, role])
  const [aiDown] = useAiOutage()
  const isPartner = !!role && PARTNER_ROLES.includes(role)
  const isNetwork = (!!role && NETWORK_ROLES.includes(role)) || isPartner
  const [campusOpen, setCampusOpen] = useState(false)
  const [campus, setCampus] = useState<string>(() => { try { return sessionStorage.getItem('soh.campus') || ORG.locations[2].id } catch { return ORG.locations[2].id } })
  const toast = useToast()
  const campusName = campus === 'all' ? 'All locations' : (ORG.locations.find((l) => l.id === campus)?.name ?? ORG.locations[2].name).replace(`${ORG.short} `, '')

  const match = NAV.flatMap((s) => s.items).filter((i) => i.to !== '/app' && loc.pathname.startsWith(i.to)).sort((a, b) => b.to.length - a.to.length)[0]
  const restricted = match?.roles && !match.roles.includes(role ?? 'provider') ? match : null
  const skeletonPreview = useSkeletonPreview()
  const sections = NAV.map((s) => ({ ...s, items: s.items.filter((i) => !i.roles || i.roles.includes(role ?? 'provider')) })).filter((s) => s.items.length)

  const sidebar = (
    <div className="flex flex-col h-full bg-panel text-white">
      <div className="px-4 pt-5 pb-4">
        <div className="relative">
          <button onClick={() => !isNetwork && setCampusOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={campusOpen} className="w-full flex items-center gap-3 p-2 -m-2 rounded-xl hover:bg-white/5 transition text-left cursor-pointer">
            {role === 'superadmin' ? <VendorLogoMark size={36} /> : role === 'operator' ? <SohLogoMark size={36} /> : <BrandMark dark />}
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold truncate">{role === 'superadmin' ? VENDOR.name : role === 'operator' ? OPERATOR.name : role === 'lab' ? LAB_USER.org : role === 'pharmacy' ? PHARMACY_USER.org : brand.short}</span>
              <span className="block text-[12px] text-white/50 truncate">{role === 'superadmin' ? 'Technology vendor · infrastructure' : role === 'operator' ? 'Hospital network · 14 hospitals' : isPartner ? `Partner of ${brand.short}` : campusName}</span>
            </span>
            <ChevronsUpDown className="size-4 text-white/60" />
          </button>
          <MenuCatcher open={campusOpen} onClose={() => setCampusOpen(false)} />
          <MenuPanel open={campusOpen} origin="top" role="listbox" label="Location" className="absolute left-0 right-0 top-full mt-3 z-50 rounded-xl bg-surface text-ink shadow-pop border border-line p-1.5">
              <div className="px-2.5 pt-1.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">Switch location</div>
              {[{ id: 'all', name: 'All locations' }, ...ORG.locations].map((l) => (
                <button key={l.id} role="option" aria-selected={campus === l.id} onClick={() => {
                  setCampus(l.id); setCampusOpen(false)
                  try { sessionStorage.setItem('soh.campus', l.id) } catch { /* ignore */ }
                  toast.success(`Now working in ${l.name.replace(`${ORG.short} `, '')}`)
                }} className="w-full flex items-center gap-2 px-2.5 h-9 rounded-lg text-[13.5px] hover:bg-stone-50 cursor-pointer text-left">
                  <Building2 className="size-4 text-muted shrink-0" /><span className="flex-1 truncate">{l.name.replace(`${ORG.short} `, '')}</span>{campus === l.id && <span className="size-1.5 rounded-full bg-brand" />}
                </button>
              ))}
          </MenuPanel>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto sidebar-scroll px-3 pb-4">
        {sections.map((s) => (
          <div key={s.section} className="mt-4 first:mt-0">
            <div className="px-3 mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/60">{s.section}</div>
            {s.items.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.to === '/app'}
                className={({ isActive }) => cn('group flex items-center gap-3 h-9 px-3 rounded-lg text-[13.5px] transition relative [&>svg]:size-[18px]',
                  isActive ? 'bg-white/[0.09] text-white font-medium' : 'text-white/65 hover:text-white hover:bg-white/[0.05]')}>
                {({ isActive }) => (
                  <>
                    {isActive && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-brand" style={{ filter: 'brightness(1.5)' }} />}
                    {i.icon}
                    <span className="flex-1 truncate">{i.label}</span>
                                        {(() => {
                                          const n = i.badge === 'video' ? videoCount : i.badge ? counts[i.badge] : 0
                                          return n > 0 && <span aria-label={`${n} pending`} className="min-w-5 h-5 px-1.5 grid place-items-center rounded-full bg-brand text-[11px] font-semibold text-white" style={{ filter: 'brightness(1.15)' }}>{n}</span>
                                        })()}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      {(role === 'provider' || role === 'admin') && <div className="m-3 p-3.5 rounded-2xl bg-gradient-to-br from-white/[0.08] to-white/[0.02] ring-1 ring-white/10">
        <div className="flex items-center gap-2 text-[12.5px] font-semibold"><Sparkles className="size-4 text-violet-300" /> {role === 'admin' ? 'AI Scribe · all providers' : 'AI Scribe this week'}</div>
        <div className="mt-2 flex items-baseline gap-1.5"><span className="text-2xl font-semibold tabular-nums">{role === 'admin' ? '1.4k h' : '11.8 h'}</span><span className="text-[12px] text-white/50">documentation saved</span></div>
        <div className="mt-2.5 h-1.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full w-[78%] ai-gradient rounded-full" /></div>
      </div>}
      <div className="px-4 py-3 border-t border-white/10 flex items-center gap-2.5">
        <ShieldCheck className="size-4 text-emerald-400" />
        <span className="text-[11.5px] text-white/50 leading-tight">HIPAA · GDPR · NHID compliant<br />Data region: ap-south-1</span>
      </div>
    </div>
  )

  return (
    <div className="h-full flex">
      <aside className="hidden lg:block w-[264px] shrink-0 h-full">{sidebar}</aside>
      {mobile && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-scrim/50" onClick={() => setMobile(false)} />
          <aside className="absolute left-0 top-0 h-full w-[280px] animate-[fade-up_.2s_ease_both]">{sidebar}</aside>
        </div>
      )}
      <div className="flex-1 min-w-0 flex flex-col h-full">
        <header className="h-16 shrink-0 flex items-center gap-3 px-4 md:px-6 bg-surface/80 backdrop-blur-md border-b border-line sticky top-0 z-30">
          <button className="lg:hidden p-2 -ml-2 rounded-lg hover:bg-ink/5 cursor-pointer" onClick={() => setMobile(true)} aria-label="Open menu"><Menu className="size-5" /></button>
          <button onClick={() => setPalette(true)} className="flex-1 min-w-0 max-w-md flex items-center gap-2.5 h-10 px-3.5 rounded-xl bg-stone-100/80 border border-transparent hover:border-line text-sm text-muted transition cursor-pointer">
            <Search className="size-4" />
            <span className="flex-1 text-left truncate">Search patients, MRN, actions…</span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-stone-600 border border-stone-300 rounded px-1.5 h-5">⌘K</span>
          </button>
          <div className="flex-1" />
          {aiDown
            ? <button onClick={() => nav('/app/scribe')} title="Simulated AI outage. Click to manage" className="inline-flex items-center gap-2 h-8 px-3 rounded-full bg-amber-50 border border-amber-200 text-[12.5px] font-medium text-amber-900 mr-1 cursor-pointer"><span className="size-2 rounded-full bg-amber-500 animate-pulse" /><span className="hidden sm:inline">AI degraded · manual mode</span><span className="sm:hidden">AI down</span></button>
            : online && <span className="hidden xl:inline-flex items-center gap-2 text-[12.5px] text-muted mr-1"><span className="size-2 rounded-full bg-emerald-500 animate-pulse" /> All systems operational</span>}
          <ConnectivityPill />
          <ThemeToggle />
          {role === 'team' && <CallAccessTray />}
          <Notifications />
          <UserMenu name={user.name} title={user.title} role={role ?? 'provider'} onSwitch={(r) => { setRole(r); nav(ROLE_USER[r].home) }} onSignOut={() => { setRole(null); nav('/') }} />
        </header>
        <OfflineBanner />
        <main className="flex-1 overflow-y-auto scroll-thin">
          <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-6 md:py-8">
            {isPartner && loc.pathname === '/app'
              ? <Navigate to="/app/partner" replace />
              : restricted
              ? <Restricted label={restricted.label} />
              : skeletonPreview
                ? <ContentFallback />
                : <Suspense fallback={<ContentFallback />}><PageTransition><Outlet /></PageTransition></Suspense>}
          </div>
        </main>
      </div>
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </div>
  )
}

function Notifications() {
  const [open, setOpen] = useState(false)
  const { data, setData } = useAsync(() => api.notifications())
  const unread = data?.filter((n) => n.unread).length ?? 0
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="relative size-10 grid place-items-center rounded-xl hover:bg-ink/5 cursor-pointer" aria-label="Notifications">
        <Bell className="size-5 text-ink/70" />
        {unread > 0 && <span className="absolute top-2 right-2 size-2.5 rounded-full bg-rose-500 ring-2 ring-surface" />}
      </button>
      <MenuCatcher open={open} onClose={() => setOpen(false)} />
      <MenuPanel open={open} origin="top-right" className="absolute right-0 mt-2 w-[380px] max-w-[calc(100vw-2rem)] z-50 bg-surface rounded-2xl shadow-pop border border-line overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-line">
              <span className="font-semibold text-sm">Notifications</span>
              <button className="text-[12.5px] text-brand font-medium cursor-pointer" onClick={async () => setData(await api.markAllRead())}>Mark all read</button>
            </div>
            <div className="max-h-[420px] overflow-y-auto scroll-thin divide-y divide-line">
              {data?.map((n) => (
                <div key={n.id} className={cn('flex gap-3 px-4 py-3', n.unread && 'bg-brand-50/50')}>
                  <span className={cn('mt-1 size-2 rounded-full shrink-0', n.unread ? 'bg-brand' : 'bg-transparent')} />
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{n.title}</div>
                    <div className="text-[13px] text-muted">{n.body}</div>
                    <div className="text-[11.5px] text-stone-400 mt-1">{ago(n.at)}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="px-4 py-2.5 border-t border-line text-[12px] text-muted flex items-center gap-1.5"><Globe2 className="size-3.5" /> Delivered via in-app, push, SMS & WhatsApp per your preferences</div>
      </MenuPanel>
    </div>
  )
}

function UserMenu({ name, title, role, onSwitch, onSignOut }: { name: string; title: string; role: Role; onSwitch: (r: Role) => void; onSignOut: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2.5 pl-1 pr-2 h-10 rounded-xl hover:bg-ink/5 cursor-pointer">
        <Avatar name={name} size={32} />
        <span className="hidden md:block text-left leading-tight">
          <span className="block text-[13px] font-semibold">{name}</span>
          <span className="block text-[11.5px] text-muted">{title}</span>
        </span>
        <ChevronDown className="size-4 text-muted hidden md:block" />
      </button>
      <MenuCatcher open={open} onClose={() => setOpen(false)} />
      <MenuPanel open={open} origin="top-right" className="absolute right-0 mt-2 w-64 z-50 bg-surface rounded-2xl shadow-pop border border-line p-1.5 max-h-[calc(100vh-5rem)] overflow-y-auto scroll-thin">
            <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Demo: view as</div>
            {(['operator', 'superadmin', 'management', 'admin', 'provider', 'team', 'concierge', 'lab', 'pharmacy', 'patient', 'family', 'guest'] as Role[]).map((r) => (
              <button key={r} onClick={() => { setOpen(false); onSwitch(r) }} className={cn('w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-sm hover:bg-stone-50 cursor-pointer', r === role && 'bg-brand-50')}>
                <Avatar name={ROLE_USER[r].name} size={28} />
                <span className="flex-1 min-w-0"><span className="block font-medium truncate">{ROLE_USER[r].name}</span><span className="block text-[11.5px] text-muted truncate">{ROLE_USER[r].title}</span></span>
                {r === role && <Badge tone="brand">Active</Badge>}
              </button>
            ))}
            <div className="h-px bg-line my-1.5" />
            <div className="px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">Appearance</div>
            <div className="px-2.5 pb-1.5"><ThemeSegment /></div>
            <div className="h-px bg-line my-1.5" />
            <OfflineToggle />
            <div className="h-px bg-line my-1.5" />
            <button onClick={onSignOut} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-rose-600 hover:bg-rose-50 cursor-pointer"><LogOut className="size-4" /> Sign out</button>
      </MenuPanel>
    </div>
  )
}

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('')
  const nav = useNavigate()
  const care = useCareScope()
  const { role } = useSession()
  useEffect(() => { if (open) setQ('') }, [open])
  const items = useMemo(() => {
    const actions = [
      { label: 'Start instant video consult', hint: 'Action', to: '/app/video', icon: <Video className="size-4" /> },
      { label: 'Open waiting room', hint: 'Action', to: '/app/video', icon: <Activity className="size-4" /> },
      { label: 'New appointment', hint: 'Action', to: '/app/schedule', icon: <CalendarDays className="size-4" /> },
      { label: 'Create referral', hint: 'Action', to: '/app/referrals', icon: <Send className="size-4" /> },
      { label: 'Ask the knowledge assistant', hint: 'AI', to: '/app/knowledge', icon: <Sparkles className="size-4" /> },
      { label: 'View AI audit trail', hint: 'Compliance', to: '/app/audit', icon: <FileClock className="size-4" /> },
    ]
    // A doctor can jump only to patients under their care.
    // Offer only the shortcuts this role can open.
    const allowed = (to: string) => { const item = NAV.flatMap((sec) => sec.items).find((i) => i.to === to); return !item?.roles || item.roles.includes(role ?? 'provider') }
    const patients = PATIENTS.filter((p) => care.canSee(p.id) && allowed('/app/patients')).map((p) => ({ label: p.name, hint: `${p.mrn} · ${p.age}${p.sex}`, to: `/app/patients/${p.id}`, icon: <Stethoscope className="size-4" /> }))
    const all = [...actions.filter((a) => allowed(a.to)), ...patients]
    return q ? all.filter((i) => (i.label + i.hint).toLowerCase().includes(q.toLowerCase())) : all.slice(0, 10)
  }, [q, role, care.scoped, care.ids?.size])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4">
      <div className="absolute inset-0 bg-scrim/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-xl bg-panel text-white rounded-2xl shadow-pop overflow-hidden animate-fade-up ring-1 ring-white/10">
        <div className="flex items-center gap-3 px-4 h-14 border-b border-white/10">
          <Search className="size-5 text-white/50" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patients, MRN or type a command…" className="flex-1 bg-transparent outline-none text-[15px] placeholder:text-white/60"
            onKeyDown={(e) => { if (e.key === 'Escape') onClose(); if (e.key === 'Enter' && items[0]) { nav(items[0].to); onClose() } }} />
          <button onClick={onClose} className="text-white/60 hover:text-white cursor-pointer"><X className="size-4" /></button>
        </div>
        <div className="max-h-[380px] overflow-y-auto sidebar-scroll p-2">
          {items.map((i, idx) => (
            <button key={idx} onClick={() => { nav(i.to); onClose() }} className="w-full flex items-center gap-3 px-3 h-11 rounded-xl hover:bg-white/[0.07] text-left cursor-pointer">
              <span className="size-7 rounded-lg bg-white/[0.07] grid place-items-center text-white/70">{i.icon}</span>
              <span className="flex-1 text-sm">{i.label}</span>
              <span className="text-[12px] text-white/60">{i.hint}</span>
            </button>
          ))}
          {!items.length && <div className="p-6 text-center text-sm text-white/50">No matches</div>}
        </div>
        <div className="px-4 py-2.5 border-t border-white/10 flex items-center gap-4 text-[11.5px] text-white/60">
          <span className="flex items-center gap-1.5"><Kbd>↵</Kbd> open</span>
          <span className="flex items-center gap-1.5"><Kbd>esc</Kbd> close</span>
        </div>
      </div>
    </div>
  )
}

function Restricted({ label }: { label: string }) {
  const nav = useNavigate()
  const { role } = useSession()
  useEffect(() => { const u = ROLE_USER[role ?? 'provider']; api.accessDenied(u.name, u.title, label) }, [label, role])
  return (
    <Card className="max-w-xl mx-auto mt-10 p-8 text-center animate-fade-up">
      <div className="mx-auto size-14 rounded-2xl bg-rose-50 text-rose-600 grid place-items-center"><ShieldCheck className="size-7" /></div>
      <h1 className="font-display text-[28px] font-semibold mt-5">Access restricted</h1>
      <p className="text-muted mt-2">Your role (<b className="text-ink">{ROLE_USER[role ?? 'provider'].title}</b>) does not include <b className="text-ink">{label}</b>. Access is governed by role-based permissions set by your practice administrator.</p>
      <p className="text-[12.5px] text-muted mt-4 flex items-center justify-center gap-1.5"><FileClock className="size-3.5" /> This attempt has been recorded in the audit trail.</p>
      <div className="mt-6 flex justify-center gap-2">
        <Button variant="secondary" onClick={() => nav(-1)}>Go back</Button>
        {role === 'superadmin'
          ? <Button onClick={() => nav('/app/platform/access')}>Request support access</Button>
          : <Button onClick={() => nav('/app')}>Go to overview</Button>}
      </div>
      {(role === 'superadmin' || role === 'operator') && <p className="text-[12.5px] text-muted mt-4 leading-relaxed">{role === 'superadmin' ? `${VENDOR.name} engineers` : `${OPERATOR.name} staff`} never see patient data by default. Access to a hospital's records needs a time-limited support grant approved by that hospital's admin.</p>}
    </Card>
  )
}

/**
 * The placeholder shown while a lazy route's chunk loads. It reads the route
 * about to mount and picks the skeleton whose shape matches it, so a table
 * page is held open by a table and a chart page by a chart — the layout does
 * not reflow when the real screen arrives. Shared with PatientShell.
 */
export function ContentFallback() {
  const { pathname, search } = useLocation()
  return <RouteSkeleton pathname={pathname} template={new URLSearchParams(search).get('skeleton')} />
}

/**
 * In development, `?skeleton` on any route holds that route's placeholder on
 * screen instead of loading the page, and `?skeleton=<name>` pins a specific
 * template (dashboard, index, detail, form, calendar, conversation, board,
 * report, portal, auth). Loading states are otherwise visible for a few dozen
 * milliseconds, which makes them impossible to review or show anyone.
 *
 * `import.meta.env.DEV` is a compile-time constant, so this and the query
 * parsing are removed entirely from production builds.
 */
export function useSkeletonPreview() {
  const { search } = useLocation()
  return import.meta.env.DEV && new URLSearchParams(search).has('skeleton')
}
