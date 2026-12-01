import { Suspense, createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Activity, ArrowRight, Bell, BookHeart, ShieldCheck, Syringe, CalendarDays, ChevronDown, CreditCard, FileHeart, Globe, Headset, Home, LogOut, Menu, MessageCircle, Stethoscope, Users, Watch, X, Check } from './icons'
import { Avatar, Badge, Button, Card, PageHeader, StatusBadge, ThemeSegment, ThemeToggle } from './ui'
import { MenuCatcher, MenuPanel, PageTransition } from './motion'
import { BrandMark, ContentFallback, useSkeletonPreview } from './ConsoleShell'
import { LANG_LABELS, ROLE_USER, useBrand, useLang, useSession, type Role } from '../lib/hooks'
import { ago, cn } from '../lib/utils'
import { PATIENT_NOTIFICATIONS } from '../lib/mock/portal2'
import { setActiveTwinSubject, useTwinStore } from '../lib/mock/bodyTwin'
import { billStatus, MemberFocus, type MemberData } from './MemberArea'

// ---------- Family member context (whose care is being viewed) ----------
export type Member = { id: string; name: string; relation: string; age: number; patientId?: string }
const FAMILY: Member[] = [
  { id: 'm-rajesh', name: 'Rajesh Kumar Shrestha', relation: 'Self', age: 58, patientId: 'u1' },
  { id: 'm-kamala', name: 'Kamala Shrestha', relation: 'Spouse', age: 54 },
  { id: 'm-aarohi', name: 'Aarohi Shrestha', relation: 'Daughter', age: 19 },
  { id: 'm-hari', name: 'Hari Prasad Bhattarai', relation: 'Father-in-law', age: 70, patientId: 'u12' },
]
const MemberCtx = createContext<{ member: Member; members: Member[]; setMember: (m: Member) => void; isFamilyManager: boolean } | null>(null)
export const usePortalMember = () => useContext(MemberCtx)!

const LANGS = LANG_LABELS

// Interface labels for the portal chrome. Languages without a full pack fall back to English.
const UI: Record<string, Record<string, string>> = {
  'नेपाली': {
    Home: 'गृहपृष्ठ', 'Find care': 'डाक्टर खोज्नुहोस्', 'Find doctors': 'डाक्टर खोज्नुहोस्', Appointments: 'अपोइन्टमेन्ट', Records: 'रेकर्ड', 'My health': 'मेरो स्वास्थ्य',
    'Daily log': 'दैनिक लग', Devices: 'डिभाइसहरू', Messages: 'सन्देश', Billing: 'बिल', Services: 'सेवा र उपकरण',
    'See a doctor now': 'तुरुन्त डाक्टर भेट्नुहोस्', 'Symptom checker': 'लक्षण जाँच', 'Health scan': 'स्वास्थ्य स्क्यान',
    '3D body map': '3D शरीर नक्सा', 'Pharmacy & lab orders': 'फार्मेसी र ल्याब', 'Care programmes': 'हेरचाह कार्यक्रम', 'Health library': 'स्वास्थ्य पुस्तकालय',
    Membership: 'सदस्यता', 'Family members': 'परिवारका सदस्य', 'Concierge support': 'सहायता', 'Profile & privacy': 'प्रोफाइल र गोपनीयता',
    'Patient portal': 'बिरामी पोर्टल', 'Sign out': 'साइन आउट',
    'Good morning': 'शुभ प्रभात', 'Good afternoon': 'नमस्ते', 'Good evening': 'शुभ सन्ध्या',
    "Today's care plan": 'आजको उपचार योजना', 'Vitals & connected devices': 'प्रमुख संकेत र डिभाइसहरू',
    'Daily health & lifestyle log': 'दैनिक आहार र स्वास्थ्य लग', 'Manage devices': 'डिभाइस व्यवस्थापन',
    'Book visit': 'भेट बुक गर्नुहोस्', 'Text a doctor': 'डाक्टरलाई सन्देश', 'Upload report': 'रिपोर्ट अपलोड',
  },
  'हिन्दी': {
    Home: 'होम', 'Find care': 'डॉक्टर खोजें', 'Find doctors': 'डॉक्टर खोजें', Appointments: 'अपॉइंटमेंट', Records: 'रिकॉर्ड', 'My health': 'मेरा स्वास्थ्य',
    'Daily log': 'दैनिक लॉग', Devices: 'डिवाइस', Messages: 'संदेश', Billing: 'बिल', Services: 'सेवाएँ व टूल्स',
    'See a doctor now': 'अभी डॉक्टर से मिलें', 'Symptom checker': 'लक्षण जाँच', 'Health scan': 'हेल्थ स्कैन',
    '3D body map': '3D बॉडी मैप', 'Pharmacy & lab orders': 'फ़ार्मेसी और लैब', 'Care programmes': 'केयर प्रोग्राम', 'Health library': 'स्वास्थ्य पुस्तकालय',
    Membership: 'सदस्यता', 'Family members': 'परिवार के सदस्य', 'Concierge support': 'सहायता', 'Profile & privacy': 'प्रोफ़ाइल और गोपनीयता',
    'Patient portal': 'रोगी पोर्टल', 'Sign out': 'साइन आउट',
    'Good morning': 'सुप्रभात', 'Good afternoon': 'नमस्कार', 'Good evening': 'शुभ संध्या',
    "Today's care plan": 'आज की देखभाल योजना', 'Vitals & connected devices': 'वाइटल्स और जुड़े डिवाइस',
    'Daily health & lifestyle log': 'दैनिक आहार व स्वास्थ्य लॉग', 'Manage devices': 'डिवाइस प्रबंधन',
    'Book visit': 'अपॉइंटमेंट बुक करें', 'Text a doctor': 'डॉक्टर को संदेश', 'Upload report': 'रिपोर्ट अपलोड करें',
  },
}
export function useT() {
  const { app } = useLang()
  return (s: string) => UI[app]?.[s] ?? s
}

const NAV = [
  { to: '/portal', label: 'Home', icon: <Home /> },
  { to: '/portal/find', label: 'Find doctors', icon: <Stethoscope /> },
  { to: '/portal/appointments', label: 'Appointments', icon: <CalendarDays /> },
  { to: '/portal/health', label: 'My health', icon: <Activity /> },
  { to: '/portal/log', label: 'Daily log', icon: <BookHeart /> },
  { to: '/portal/records', label: 'Records', icon: <FileHeart /> },
  { to: '/portal/billing', label: 'Billing', icon: <CreditCard /> },
]
const MORE = [
  { to: '/portal/care-now', label: 'See a doctor now' },
  { to: '/portal/devices', label: 'Connected devices' },
  { to: '/portal/body-map', label: '3D body map' },
  { to: '/portal/symptoms', label: 'Symptom checker' },
  { to: '/portal/scan', label: 'Health scan' },
  { to: '/portal/messages', label: 'Messages' },
  { to: '/portal/orders', label: 'Pharmacy & lab orders' },
  { to: '/portal/programs', label: 'Care programmes' },
  { to: '/portal/learn', label: 'Health library' },
  { to: '/portal/membership', label: 'Membership' },
  { to: '/portal/family', label: 'Family members' },
  { to: '/portal/support', label: 'Concierge support' },
  { to: '/portal/profile', label: 'Profile & privacy' },
]

export function PatientShell() {
  const { role, setRole } = useSession()
  const { brand } = useBrand()
  const nav = useNavigate()
  const loc = useLocation()
  const isFamilyManager = role === 'family'
  const members: Member[] = isFamilyManager
    ? [{ id: 'm-kamala', name: 'Kamala Shrestha', relation: 'Self', age: 54 }, { ...FAMILY[0], relation: 'Husband' }, FAMILY[2], FAMILY[3]]
    : [FAMILY[0], FAMILY[1], FAMILY[2]]
  const [member, setMember] = useState<Member>(isFamilyManager ? members[1] : members[0])
  // Switching between Patient and Family keeps this shell mounted, so reset whose care is shown.
  useEffect(() => { setMember(isFamilyManager ? members[1] : members[0]) }, [isFamilyManager]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setActiveTwinSubject(member.id) }, [member.id])
  const [menu, setMenu] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [switcher, setSwitcher] = useState(false)
  const { app: lang, setApp: setLang } = useLang()
  const t = useT()
  const [langOpen, setLangOpen] = useState(false)
  const user = ROLE_USER[(role as Role) ?? 'patient']
  useEffect(() => { setMenu(false); setMoreOpen(false) }, [loc.pathname])
  const scoped = SCOPED.find((r) => loc.pathname.startsWith(`/portal/${r}`))
  const skeletonPreview = useSkeletonPreview()
  const inMore = MORE.some((m) => loc.pathname.startsWith(m.to))

  return (
    <MemberCtx.Provider value={{ member, members, setMember, isFamilyManager }}>
      <div className="min-h-full bg-canvas">
        <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-md border-b border-line">
          <div className="max-w-[1280px] mx-auto px-4 md:px-6 h-15 flex items-center gap-3">
            <button className="lg:hidden p-2 -ml-2 rounded-lg hover:bg-ink/5 cursor-pointer" onClick={() => setMenu(true)} aria-label="Menu"><Menu className="size-5" /></button>
            <NavLink to="/portal" className="flex items-center gap-2.5 shrink-0">
              <BrandMark size={32} />
              <span className="hidden sm:block leading-tight">
                <span className="block font-semibold text-[14.5px]">{brand.short}</span>
                <span className="block text-[11px] text-muted -mt-0.5">{t('Patient portal')}</span>
              </span>
            </NavLink>
            <nav className="hidden lg:flex items-center gap-0.5 ml-3">
              {NAV.map((n) => (
                <NavLink key={n.to} to={n.to} end={n.to === '/portal'} className={({ isActive }) => cn('h-8.5 px-2.5 rounded-md text-[13px] font-medium whitespace-nowrap inline-flex items-center transition', (isActive || (n.to === '/portal/find' && loc.pathname.startsWith('/portal/providers'))) ? 'bg-stone-100 text-ink font-semibold' : 'text-ink/65 hover:text-ink hover:bg-stone-50')}>{t(n.label)}</NavLink>
              ))}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMoreOpen((o) => !o)}
                  className={cn('h-8.5 px-2.5 rounded-md text-[13px] font-medium whitespace-nowrap inline-flex items-center gap-1 transition cursor-pointer', inMore ? 'bg-stone-100 text-ink font-semibold' : 'text-ink/65 hover:text-ink hover:bg-stone-50')}
                >
                  {t('Services')} <ChevronDown className="size-3.5 text-muted" />
                </button>
                <MenuCatcher open={moreOpen} onClose={() => setMoreOpen(false)} />
                <MenuPanel open={moreOpen} origin="top-left" className="absolute left-0 mt-2 w-60 z-50 bg-surface rounded-xl shadow-pop border border-line p-1.5">

                      {MORE.map((m) => (
                        <NavLink
                          key={m.to}
                          to={m.to}
                          className={({ isActive }) => cn('flex items-center justify-between px-3 h-9 rounded-lg text-[13px] transition', isActive ? 'bg-brand-50 text-brand-700 font-medium' : 'text-ink/80 hover:bg-stone-50')}
                        >
                          {t(m.label)}
                        </NavLink>
                      ))}
                    </MenuPanel>
              </div>
            </nav>
            <div className="flex-1" />
            <HeaderDevicesPill />
            <div className="relative hidden md:block">
              <button onClick={() => setLangOpen((o) => !o)} className="h-9 px-2.5 rounded-lg text-[13px] font-medium text-ink/70 hover:bg-ink/5 inline-flex items-center gap-1.5 cursor-pointer"><Globe className="size-4" />{lang}</button>
              <MenuCatcher open={langOpen} onClose={() => setLangOpen(false)} />
              <MenuPanel open={langOpen} origin="top-right" className="absolute right-0 mt-2 w-44 z-50 bg-surface rounded-xl shadow-pop border border-line p-1">

                    {LANGS.map((l) => (
                      <button key={l} onClick={() => { setLang(l); setLangOpen(false) }} className="w-full flex items-center justify-between px-3 h-9 rounded-lg text-sm hover:bg-stone-50 cursor-pointer">{l}{l === lang && <Check className="size-4 text-brand" />}</button>
                    ))}
                  </MenuPanel>
            </div>
            <ThemeToggle />
            <PortalBell onAll={() => nav('/portal/messages')} />
            <div className="relative">
              <button onClick={() => setSwitcher((o) => !o)} className="flex items-center gap-2 pl-1 pr-2 h-10 rounded-xl hover:bg-ink/5 cursor-pointer">
                <Avatar name={member.name} size={32} />
                <span className="hidden md:block text-left leading-tight">
                  <span className="block text-[13px] font-semibold">{member.name.split(' ')[0]}</span>
                  <span className="block text-[11px] text-muted">{isFamilyManager ? `Managing · ${member.relation}` : member.relation === 'Self' ? 'My account' : `Viewing · ${member.relation}`}</span>
                </span>
                <ChevronDown className="size-4 text-muted" />
              </button>
              <MenuCatcher open={switcher} onClose={() => setSwitcher(false)} />
              <MenuPanel open={switcher} origin="top-right" className="absolute right-0 mt-2 w-72 z-50 bg-surface rounded-2xl shadow-pop border border-line p-1.5">

                    <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5"><Users className="size-3.5" /> {isFamilyManager ? 'Family you manage' : 'Switch profile'}</div>
                    {members.map((m) => (
                      <button key={m.id} onClick={() => { setMember(m); setSwitcher(false) }} className={cn('w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-stone-50 cursor-pointer', m.id === member.id && 'bg-brand-50')}>
                        <Avatar name={m.name} size={30} />
                        <span className="flex-1 min-w-0"><span className="block text-sm font-medium truncate">{m.name}</span><span className="block text-[11.5px] text-muted">{m.relation} · {m.age} yrs</span></span>
                        {m.id === member.id && <Check className="size-4 text-brand" />}
                      </button>
                    ))}
                    <div className="h-px bg-line my-1.5" />
                    <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">Appearance</div>
                    <div className="px-2.5 pb-1.5"><ThemeSegment /></div>
                    <div className="h-px bg-line my-1.5" />
                    <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">Demo: signed in as {user.name}</div>
                    {(['patient', 'family', 'provider', 'admin', 'management', 'operator', 'callcentre', 'superadmin', 'team', 'concierge', 'guest'] as Role[]).filter((r) => r !== role).map((r) => (
                      <button key={r} onClick={() => { setRole(r); nav(ROLE_USER[r].home) }} className="w-full flex items-center gap-2.5 px-3 h-9 rounded-xl text-[13px] hover:bg-stone-50 cursor-pointer text-ink/80">Switch to {ROLE_USER[r].title.split(' · ')[0]}</button>
                    ))}
                    <button onClick={() => { setRole(null); nav('/') }} className="w-full flex items-center gap-2.5 px-3 h-9 rounded-xl text-sm text-rose-600 hover:bg-rose-50 cursor-pointer"><LogOut className="size-4" /> Sign out</button>
                  </MenuPanel>
            </div>
          </div>
        </header>

        {isFamilyManager && member.relation !== 'Self' && (
          <div className="bg-panel text-white">
            <div className="max-w-[1280px] mx-auto px-4 md:px-6 py-2 text-[13px] flex items-center gap-2">
              <Users className="size-4 text-brand-200" /> You are managing care for <b>{member.name}</b> ({member.relation.toLowerCase()}) with delegated consent.
            </div>
          </div>
        )}

        {menu && (
          <div className="lg:hidden fixed inset-0 z-40">
            <div className="absolute inset-0 bg-scrim/40" onClick={() => setMenu(false)} />
            <aside className="absolute left-0 top-0 h-full w-[280px] bg-surface p-4 overflow-y-auto animate-[fade-up_.2s_ease_both]">
              <div className="flex items-center justify-between mb-3"><BrandMark size={32} /><button onClick={() => setMenu(false)} className="p-2 cursor-pointer"><X className="size-5" /></button></div>
              {NAV.map((n) => (
                <NavLink key={n.to} to={n.to} end={n.to === '/portal'} className={({ isActive }) => cn('flex items-center gap-3 h-10 px-3 rounded-lg text-[13.5px] font-medium [&>svg]:size-4', isActive ? 'bg-brand-50 text-brand-700' : 'text-ink/75')}>{n.icon}{t(n.label)}</NavLink>
              ))}
              <div className="h-px bg-line my-2" />
              {MORE.map((m) => (
                <NavLink key={m.to} to={m.to} className={({ isActive }) => cn('flex items-center h-9.5 px-3 rounded-lg text-[13px] font-medium', isActive ? 'bg-brand-50 text-brand-700' : 'text-muted hover:text-ink')}>{t(m.label)}</NavLink>
              ))}
            </aside>
          </div>
        )}

        <main className="max-w-[1280px] mx-auto px-4 md:px-6 py-5 md:py-7 pb-24 lg:pb-10">
          {scoped && member.patientId !== 'u1'
            ? <MemberSummary member={member} area={scoped} />
            : skeletonPreview
              ? <ContentFallback />
              : <Suspense fallback={<ContentFallback />}><PageTransition><Outlet /></PageTransition></Suspense>}
        </main>

        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur border-t border-line grid grid-cols-5 h-15 pb-[env(safe-area-inset-bottom)]">
          {[NAV[0], NAV[1], NAV[2], NAV[3], NAV[4]].map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/portal'} className={({ isActive }) => cn('flex flex-col items-center justify-center gap-1 text-[10.5px] font-medium [&>svg]:size-4.5', isActive ? 'text-brand' : 'text-muted')}>{n.icon}{t(n.label)}</NavLink>
          ))}
        </nav>

        <ConciergeFab />
      </div>
    </MemberCtx.Provider>
  )
}

function HeaderDevicesPill() {
  const nav = useNavigate()
  const loc = useLocation()
  const { member } = usePortalMember()
  const store = useTwinStore(member.id)
  const liveCount = store.devices.filter((d) => d.connected).length
  const active = loc.pathname.startsWith('/portal/devices')
  return (
    <button
      onClick={() => nav('/portal/devices')}
      title="Connected devices & wearables"
      className={cn(
        'hidden sm:inline-flex items-center gap-1.5 h-8.5 px-2.5 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 border transition cursor-pointer',
        active
          ? 'bg-brand-50 border-brand/40 text-brand-700'
          : 'bg-surface border-line text-ink/80 hover:bg-stone-50',
      )}
    >
      <span className={cn('size-1.5 rounded-full', liveCount > 0 ? 'bg-emerald-500' : 'bg-stone-300')} />
      <Watch className="size-3.5 text-muted" />
      <span className="tabular-nums">{liveCount} live</span>
    </button>
  )
}

function ConciergeFab() {
  const nav = useNavigate()
  const loc = useLocation()
  if (
    loc.pathname.startsWith('/portal/support') ||
    loc.pathname.startsWith('/portal/consult') ||
    loc.pathname.startsWith('/portal/body-map')
  ) return null
  return (
    <button
      onClick={() => nav('/portal/support')}
      aria-label="24×7 care concierge"
      title="24×7 care concierge"
      className="fixed z-20 right-4 bottom-18 lg:bottom-5 size-10 rounded-full bg-panel text-white shadow-pop grid place-items-center hover:bg-panel-2 transition cursor-pointer"
    >
      <Headset className="size-4.5" />
    </button>
  )
}

export function PortalHero({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('relative overflow-hidden rounded-2xl bg-panel text-white grain', className)}>{children}</div>
}

// ---------- Dependent view ----------
// Detailed clinical screens are built around Rajesh's record. When another family
// member is selected, those screens show that member's own (lighter) summary.
const SCOPED = ['health', 'records', 'messages', 'billing', 'orders', 'membership']
const AREA_TITLE: Record<string, string> = { health: 'Health & monitoring', records: 'Health records', messages: 'Messages', billing: 'Bills & payments', orders: 'Pharmacy & lab orders', membership: 'Membership' }
const MEMBER_DATA: Record<string, MemberData> = {
  'm-kamala': {
    conditions: ['Hypothyroidism (controlled)'], meds: ['Levothyroxine 50 mcg · once daily before breakfast'],
    visits: [{ date: '12 Oct', what: 'Annual health check', who: 'Dr. Arjun Thapa' }, { date: '28 Jun', what: 'Thyroid review (video)', who: 'Dr. Rohan Mehta' }],
    vaccines: [{ name: 'Influenza 2025–26', status: 'completed' }, { name: 'Td booster', status: 'scheduled' }],
    bills: [{ label: 'Annual health check', amount: 'Rs. 6,500', status: 'paid' }], plan: 'Family Care · covered', monitoring: 'Not enrolled — no monitoring programme needed',
  },
  'm-aarohi': {
    conditions: ['No long-term conditions'], meds: ['None'],
    visits: [{ date: '3 Sep', what: 'Acne follow-up (text)', who: 'Dr. Vikram Rao' }, { date: '14 Jan', what: 'College fitness certificate', who: 'Dr. Arjun Thapa' }],
    vaccines: [{ name: 'HPV (dose 2 of 2)', status: 'completed' }, { name: 'Influenza 2025–26', status: 'due' }],
    bills: [{ label: 'Text consultation', amount: 'Rs. 600', status: 'paid' }], plan: 'Family Care · covered', monitoring: 'Not enrolled',
  },
  'm-hari': {
    conditions: ['COPD', 'Hypertension'], meds: ['Tiotropium inhaler · once daily', 'Amlodipine 5 mg · once daily', 'Salbutamol inhaler · as needed'],
    visits: [{ date: '7 days ago', what: 'COPD exacerbation', who: 'Dr. Arjun Thapa' }, { date: '2 months ago', what: 'BP review', who: 'Dr. Arjun Thapa' }],
    vaccines: [{ name: 'Pneumococcal (PCV20)', status: 'completed' }, { name: 'Influenza 2025–26', status: 'completed' }],
    bills: [{ label: 'Consultation, X-ray, nebulisation', amount: 'Rs. 2,050', status: 'due' }], plan: 'Senior care · no membership', monitoring: 'Pulse oximeter monitoring · SpO₂ alert reviewed by care team',
  },
}

function MemberSummary({ member, area }: { member: Member; area: string }) {
  const nav = useNavigate()
  const d = MEMBER_DATA[member.id] ?? MEMBER_DATA['m-kamala']
  const [, refresh] = useState(0)
  useEffect(() => { const f = () => refresh((x) => x + 1); window.addEventListener('soh:member-update', f); return () => window.removeEventListener('soh:member-update', f) }, [])
  const first = member.name.split(' ')[0]
  return (
    <>
      <PageHeader eyebrow={`${member.relation} · ${member.age} yrs`} title={`${first}'s ${AREA_TITLE[area].toLowerCase()}`} subtitle={`Shared with you under delegated family consent. ${first} can change this at any time.`}
        actions={<Button icon={<Stethoscope className="size-4" />} onClick={() => nav('/portal/find')}>Book for {first}</Button>} />
      <div className="mb-6"><MemberFocus member={member} area={area} d={d} /></div>
      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="p-5 lg:col-span-2 animate-fade-up">
          <div className="flex items-center gap-4">
            <Avatar name={member.name} size={56} />
            <div className="min-w-0">
              <div className="text-lg font-semibold">{member.name}</div>
              <div className="text-sm text-muted">{d.plan}</div>
            </div>
            <span className="flex-1" />
            <Badge tone="success"><ShieldCheck className="size-3.5" /> Consent active</Badge>
          </div>
          <div className="grid sm:grid-cols-2 gap-4 mt-6">
            <div className="rounded-2xl bg-stone-50 border border-line p-4">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">Conditions</div>
              <ul className="mt-2 space-y-1.5 text-sm">{d.conditions.map((c) => <li key={c}>{c}</li>)}</ul>
            </div>
            <div className="rounded-2xl bg-stone-50 border border-line p-4">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">Medicines</div>
              <ul className="mt-2 space-y-1.5 text-sm">{d.meds.map((c) => <li key={c}>{c}</li>)}</ul>
            </div>
          </div>
          <div className="mt-6">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-muted mb-2">Recent visits</div>
            <div className="divide-y divide-line">
              {d.visits.map((v) => (
                <div key={v.what} className="flex items-center gap-3 py-3">
                  <span className="w-24 text-[13px] text-muted shrink-0">{v.date}</span>
                  <span className="flex-1 text-sm font-medium">{v.what}</span>
                  <span className="text-[13px] text-muted hidden sm:block">{v.who}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
        <div className="space-y-6">
          <Card className="p-5 animate-fade-up">
            <div className="font-semibold flex items-center gap-2"><Activity className="size-4 text-brand" /> Monitoring</div>
            <p className="text-sm text-muted mt-2">{d.monitoring}</p>
          </Card>
          <Card className="p-5 animate-fade-up">
            <div className="font-semibold flex items-center gap-2"><Syringe className="size-4 text-brand" /> Vaccinations</div>
            <div className="mt-3 space-y-2.5">{d.vaccines.map((v) => <div key={v.name} className="flex items-center justify-between gap-2 text-sm"><span>{v.name}</span><StatusBadge status={v.status} /></div>)}</div>
          </Card>
          <Card className="p-5 animate-fade-up">
            <div className="font-semibold flex items-center gap-2"><CreditCard className="size-4 text-brand" /> Bills</div>
            <div className="mt-3 space-y-2.5">{d.bills.map((b) => <div key={b.label} className="flex items-center justify-between gap-2 text-sm"><span className="min-w-0 truncate">{b.label}</span><span className="flex items-center gap-2 shrink-0"><span className="tabular-nums font-medium">{b.amount}</span><StatusBadge status={billStatus(member.id, b)} /></span></div>)}</div>
            <Button variant="ghost" size="sm" className="mt-3 -ml-2" onClick={() => nav('/portal/family')}>Manage {first}'s permissions <ArrowRight className="size-3.5" /></Button>
          </Card>
        </div>
      </div>
    </>
  )
}

// Notification bell: a real list, and the dot clears once they have been seen.
function PortalBell({ onAll }: { onAll: () => void }) {
  const [open, setOpen] = useState(false)
  const [, refresh] = useState(0)
  const unread = PATIENT_NOTIFICATIONS.filter((n) => n.unread).length
  const close = () => { PATIENT_NOTIFICATIONS.forEach((n) => { n.unread = false }); setOpen(false); refresh((x) => x + 1) }
  return (
    <div className="relative">
      <button className="relative size-10 grid place-items-center rounded-xl hover:bg-ink/5 cursor-pointer" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        <Bell className="size-5 text-ink/70" />{unread > 0 && <span className="absolute top-2 right-2 size-2.5 rounded-full bg-rose-500 ring-2 ring-surface" />}
      </button>
      <MenuCatcher open={open} onClose={close} className="z-40" />
      <MenuPanel open={open} origin="top-right" className="fixed sm:absolute inset-x-3 sm:inset-x-auto sm:right-0 top-16 sm:top-full sm:mt-2 z-50 sm:w-[360px] rounded-2xl bg-surface shadow-pop border border-line overflow-hidden">

          <div className="px-4 py-3 border-b border-line flex items-center justify-between"><span className="font-semibold text-sm">Notifications</span>{unread > 0 && <Badge tone="brand">{unread} new</Badge>}</div>
          <div className="max-h-[360px] overflow-y-auto divide-y divide-line">
            {PATIENT_NOTIFICATIONS.slice(0, 6).map((n) => (
              <div key={n.id} className={cn('px-4 py-3 text-[13.5px]', n.unread && 'bg-brand-50/40')}>
                <div className="flex items-start gap-2"><span className="font-medium flex-1">{n.title}</span>{n.unread && <span className="size-2 rounded-full bg-brand mt-1.5 shrink-0" />}</div>
                <div className="text-muted text-[12.5px] mt-0.5">{n.body}</div>
                <div className="text-muted text-[11.5px] mt-1">{ago(n.at)}</div>
              </div>
            ))}
          </div>
          <button onClick={() => { close(); onAll() }} className="w-full h-11 text-[13px] font-medium text-brand-700 hover:bg-stone-50 border-t border-line cursor-pointer">See all in Messages</button>
        </MenuPanel>
    </div>
  )
}
