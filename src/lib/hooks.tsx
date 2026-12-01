import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ORG } from './data'

/** Load data from a fake API promise. Re-runs when deps change. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | undefined>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | undefined>()
  const fnRef = useRef(fn)
  fnRef.current = fn
  const run = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const r = await fnRef.current()
      setData(r)
      setError(undefined)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { run() }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  return { data, loading, error, reload: () => run(true), setData }
}

/** Wrap a mutation: tracks pending state and surfaces toasts. */
export function useAction<A extends unknown[], R>(fn: (...a: A) => Promise<R>, opts: { success?: string | ((r: R) => string); error?: string } = {}) {
  const [pending, setPending] = useState(false)
  const toast = useToast()
  const run = useCallback(async (...a: A) => {
    setPending(true)
    try {
      const r = await fn(...a)
      if (opts.success) toast.success(typeof opts.success === 'function' ? opts.success(r) : opts.success)
      return r
    } catch (e) {
      toast.error(opts.error ?? (e instanceof Error ? e.message : 'Something went wrong'))
      throw e
    } finally {
      setPending(false)
    }
  }, [fn]) // eslint-disable-line react-hooks/exhaustive-deps
  return [run, pending] as const
}

// ---------------- Toasts ----------------
type Toast = { id: number; kind: 'success' | 'error' | 'info' | 'ai'; text: string }
const ToastCtx = createContext<{ push: (t: Omit<Toast, 'id'>) => void; toasts: Toast[]; dismiss: (id: number) => void } | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random()
    setToasts((x) => [...x, { ...t, id }])
    setTimeout(() => dismiss(id), 4200)
  }, [dismiss])
  return <ToastCtx.Provider value={{ push, toasts, dismiss }}>{children}</ToastCtx.Provider>
}
export function useToast() {
  const c = useContext(ToastCtx)!
  return {
    success: (text: string) => c.push({ kind: 'success', text }),
    error: (text: string) => c.push({ kind: 'error', text }),
    info: (text: string) => c.push({ kind: 'info', text }),
    ai: (text: string) => c.push({ kind: 'ai', text }),
  }
}
export function useToastState() {
  return useContext(ToastCtx)!
}

// ---------------- Branding (white-label) ----------------
type Brand = { name: string; short: string; color: string; logoText: string; domain: string }
const BrandCtx = createContext<{ brand: Brand; setBrand: (b: Partial<Brand>) => void } | null>(null)

export function BrandProvider({ children }: { children: ReactNode }) {
  const [brand, set] = useState<Brand>(() => {
    try {
      const s = localStorage.getItem('soh.brand')
      if (s) return JSON.parse(s)
    } catch { /* ignore */ }
    return { name: ORG.name, short: ORG.short, color: ORG.brand, logoText: 'M', domain: ORG.domain }
  })
  useEffect(() => {
    document.documentElement.style.setProperty('--brand', brand.color)
    document.title = `${brand.short} · Care Console`
    try { localStorage.setItem('soh.brand', JSON.stringify(brand)) } catch { /* ignore */ }
  }, [brand])
  useWhiteLabelText(brand)
  return <BrandCtx.Provider value={{ brand, setBrand: (b) => set((x) => ({ ...x, ...b })) }}>{children}</BrandCtx.Provider>
}

// White-label text layer. Seeded demo content (pathways, campuses, chat greetings,
// legal copy) is written with the default tenant's name. When the admin rebrands,
// every rendered occurrence of the default name is swapped for the new one, so a
// live rebrand holds on every screen, not just the shell.
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt']
// Original (React-rendered) text per node, and what this layer last wrote, so a
// second rebrand (or typing the name letter by letter) always swaps from the source.
const origText = new WeakMap<Node, string>()
const wroteText = new WeakMap<Node, string>()
const origAttr = new WeakMap<Element, Record<string, string>>()
const wroteAttr = new WeakMap<Element, Record<string, string>>()
function useWhiteLabelText(brand: Brand) {
  useEffect(() => {
    const isDefault = brand.name === ORG.name && brand.short === ORG.short
    const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(`${esc(ORG.name)}|${esc(ORG.short)}`, 'g')
    const swap = (t: string) => (isDefault ? t : t.replace(re, (m) => (m === ORG.name ? brand.name : brand.short)))
    const fixText = (n: Node) => {
      const v = n.nodeValue ?? ''
      let src = origText.get(n)
      if (src === undefined || wroteText.get(n) !== v) {
        if (!v.includes(ORG.short)) { origText.delete(n); return }
        src = v; origText.set(n, v)
      }
      const nv = swap(src)
      wroteText.set(n, nv)
      if (nv !== v) n.nodeValue = nv
    }
    const fixEl = (el: Element) => {
      for (const a of ATTRS) {
        const v = el.getAttribute(a)
        if (v == null) continue
        const o = origAttr.get(el) ?? {}
        const w = wroteAttr.get(el) ?? {}
        if (o[a] === undefined || w[a] !== v) {
          if (!v.includes(ORG.short)) { delete o[a]; continue }
          o[a] = v; origAttr.set(el, o)
        }
        const nv = swap(o[a])
        w[a] = nv; wroteAttr.set(el, w)
        if (nv !== v) el.setAttribute(a, nv)
      }
    }
    const walk = (root: Node) => {
      if (root.nodeType === 3) return fixText(root)
      if (root.nodeType !== 1) return
      fixEl(root as Element)
      const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
      let n: Node | null
      while ((n = tw.nextNode())) { if (n.nodeType === 3) fixText(n); else fixEl(n as Element) }
    }
    walk(document.body)
    if (isDefault) return
    const mo = new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === 'characterData') fixText(m.target)
        else if (m.type === 'attributes') fixEl(m.target as Element)
        else m.addedNodes.forEach(walk)
      }
    })
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS })
    return () => mo.disconnect()
  }, [brand.name, brand.short])
}
export const useBrand = () => useContext(BrandCtx)!

// ---------------- Session (role) ----------------
export type Role = 'superadmin' | 'operator' | 'callcentre' | 'management' | 'provider' | 'admin' | 'team' | 'concierge' | 'lab' | 'pharmacy' | 'patient' | 'family' | 'guest'
const SessionCtx = createContext<{ role: Role | null; setRole: (r: Role | null) => void } | null>(null)
export function SessionProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<Role | null>(() => {
    try { return (sessionStorage.getItem('soh.role') as Role) || null } catch { return null }
  })
  const setRole = (r: Role | null) => {
    setRoleState(r)
    try { r ? sessionStorage.setItem('soh.role', r) : sessionStorage.removeItem('soh.role') } catch { /* ignore */ }
  }
  return <SessionCtx.Provider value={{ role, setRole }}>{children}</SessionCtx.Provider>
}
export const useSession = () => useContext(SessionCtx)!

export const ROLE_USER: Record<Role, { name: string; title: string; seed: string; home: string; email: string; blurb: string }> = {
  superadmin: { name: 'Priya Nair', title: 'Platform Operations Lead · Arclight Health Tech', seed: 'PN', home: '/app', email: 'priya.nair@arclight.tech', blurb: 'Technology vendor: infrastructure health, incidents, releases, AI model governance, security, engineering access' },
  operator: { name: 'Rohan Shrestha', title: 'Head of Hospital Onboarding · Second Option Health', seed: 'RS', home: '/app', email: 'rohan@secondoption.health', blurb: 'Runs the SaaS: onboards and configures hospitals, plans & licences, hospital billing, the shared call centre' },
  callcentre: { name: 'Bina Gurung', title: 'Contact Centre Agent · Second Option Health', seed: 'BG', home: '/app', email: 'bina.g@secondoption.health', blurb: 'One call centre for every hospital: answer calls and WhatsApp, book into any hospital, callbacks, follow-ups' },
  management: { name: 'Dr. Sarita Koirala', title: 'Chief Executive Officer', seed: 'SK', home: '/app', email: 'ceo@meridian.health', blurb: 'Executive dashboards, finance, quality, patient experience, AI return on investment, board reports' },
  provider: { name: 'Dr. Ananya Sharma', title: 'Interventional Cardiologist', seed: 'AS', home: '/app', email: 'ananya.sharma@meridian.health', blurb: 'Clinic day, video consults with AI Scribe, text consults, RPM alerts, e-prescribing' },
  admin: { name: 'Anil Basnet', title: 'Practice Administrator', seed: 'AB', home: '/app', email: 'anil.b@meridian.health', blurb: 'Organisation performance, revenue, team, services, branding, compliance' },
  team: { name: 'Grace Thomas', title: 'Nurse · Cardiology OPD', seed: 'GT', home: '/app', email: 'grace.t@meridian.health', blurb: 'Front desk & nursing: check-ins, vitals intake, RPM triage, schedules' },
  concierge: { name: 'Sunita Maharjan', title: 'Care Concierge', seed: 'SM', home: '/app', email: 'sunita.m@meridian.health', blurb: 'Referrals, patient journeys, 24×7 support chat & WhatsApp, Health ID exchange' },
  lab: { name: 'Rina Tamang', title: 'Lab technologist · Precision Labs', seed: 'RT', home: '/app/partner', email: 'rina.t@precisionlabs.com.np', blurb: 'Reference laboratory: sees only orders routed to the lab, uploads reports or enters results' },
  pharmacy: { name: 'Bishnu Karki', title: 'Pharmacist · Sagarmatha Pharmacy', seed: 'BK', home: '/app/partner', email: 'bishnu@sagarmathapharmacy.com.np', blurb: 'Partner pharmacy: receives e-prescriptions, records what was dispensed, hands orders to riders' },
  patient: { name: 'Rajesh Kumar Shrestha', title: 'Patient · MRN-204118', seed: 'RS', home: '/portal', email: 'rajesh.s@example.com', blurb: 'Book care, join video visits, records, monitoring, AI symptom checker' },
  family: { name: 'Kamala Shrestha', title: 'Family account manager', seed: 'KS', home: '/portal', email: 'kamala.s@example.com', blurb: 'Manages care for spouse, daughter and parent from one account' },
  guest: { name: 'Dr. Nikhil Batra', title: 'Guest participant · external specialist', seed: 'NB', home: '/join/mer-7hq2k', email: '', blurb: 'Joins a live consult from an invite link — no account, time-limited access' },
}
export const STAFF_ROLES: Role[] = ['superadmin', 'operator', 'callcentre', 'management', 'provider', 'admin', 'team', 'concierge', 'lab', 'pharmacy']
export const PARTNER_ROLES: Role[] = ['lab', 'pharmacy']
export const isStaff = (r: Role | null) => !!r && STAFF_ROLES.includes(r)

/** File-name-safe short name of the current brand, for exported files. */
export function brandSlug() {
  try {
    const b = JSON.parse(localStorage.getItem('soh.brand') || 'null') as Brand | null
    return (b?.short || ORG.short).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'export'
  } catch { return ORG.short.toLowerCase() }
}

// ---------------- Language (patient portal) ----------------
// One setting shared by the header picker, Profile, the symptom checker and the
// Smart Report. `app` is the interface language; `ai` is what AI assistants speak.
export const LANG_LABELS = ['English', 'नेपाली', 'हिन्दी', 'বাংলা', 'தமிழ்'] as const
export type LangLabel = (typeof LANG_LABELS)[number]
export type AiLang = 'en' | 'ne' | 'hi'
export const toAiLang = (l: string): AiLang => (l === 'नेपाली' ? 'ne' : l === 'हिन्दी' ? 'hi' : 'en')
export const fromAiLang = (l: AiLang): LangLabel => (l === 'ne' ? 'नेपाली' : l === 'hi' ? 'हिन्दी' : 'English')
type LangState = { app: LangLabel; ai: LangLabel }
const LangCtx = createContext<{ app: LangLabel; ai: LangLabel; setApp: (l: LangLabel) => void; setAi: (l: LangLabel) => void } | null>(null)
export function LangProvider({ children }: { children: ReactNode }) {
  const [s, set] = useState<LangState>(() => {
    try { const v = JSON.parse(localStorage.getItem('soh.lang') || 'null'); if (v?.app && v?.ai) return v } catch { /* ignore */ }
    return { app: 'English', ai: 'English' }
  })
  useEffect(() => { try { localStorage.setItem('soh.lang', JSON.stringify(s)) } catch { /* ignore */ } }, [s])
  return <LangCtx.Provider value={{ ...s, setApp: (app) => set({ app, ai: app }), setAi: (ai) => set((x) => ({ ...x, ai })) }}>{children}</LangCtx.Provider>
}
export const useLang = () => useContext(LangCtx) ?? { app: 'English' as LangLabel, ai: 'English' as LangLabel, setApp: () => {}, setAi: () => {} }

// ---------------- AI service status (shared) ----------------
// "Simulate AI outage" in Scribe studio flips this for the whole console: the
// header status, the video-room scribe and text-consult drafts all fall back.
let aiOutage = false
const aiSubs = new Set<() => void>()
export function setAiOutage(v: boolean) { aiOutage = v; aiSubs.forEach((f) => f()) }
export function useAiOutage(): [boolean, (v: boolean) => void] {
  const v = useSyncExternalStore((f) => { aiSubs.add(f); return () => { aiSubs.delete(f) } }, () => aiOutage)
  return [v, setAiOutage]
}

// ---------------- Business tiers ----------------
// Vendor (builds & hosts the software) → Operator (Second Option Health, runs it as a
// SaaS for many hospitals) → Hospitals (tenants). Rename the vendor here in one place.
export const VENDOR = { name: 'Arclight Health Tech', short: 'Arclight' }
export const OPERATOR = { name: 'Second Option Health', short: 'SOH' }
export const NETWORK_ROLES: Role[] = ['superadmin', 'operator', 'callcentre']
