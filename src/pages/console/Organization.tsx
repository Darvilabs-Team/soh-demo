import { useEffect, useState, type ReactNode } from 'react'
import {
  Bell, Building2, Check, CheckCircle2, ClipboardList, CreditCard, Eye, Gauge, Globe2, HeartPulse, KeyRound, Lock, MapPin, MessageSquare, Plus, Receipt,
  Send, Settings2, ShieldCheck, Smartphone, Sparkles, Star, Tag, Trash2, UserPlus, Users, Video, X, Mail, MessageCircle, BadgePercent, Server, FileText,
} from '../../components/icons'
import {
  Badge, Button, Card, Checkbox, Field, Input, Modal, PageHeader, Progress, Segmented, Select, Textarea, Toggle,
} from '../../components/ui'
import { api } from '../../lib/api'
import { DEPARTMENTS, ORG, PROVIDERS } from '../../lib/data'
import { useBrand, useToast } from '../../lib/hooks'
import { getDoctorOpsRule, TIER_PRESETS, updateDoctorOpsRule, updatePreAlertConfig, useHospitalOps, type DoctorSeatTier, type PreAlertConfig } from '../../lib/mock/hospitalOps'
import { ago, cn, money } from '../../lib/utils'
import { Avatar, Table, Td } from '../../components/ui'

type SectionId = 'general' | 'locations' | 'services' | 'payments' | 'discounts' | 'billable' | 'notifications' | 'security' | 'registration' | 'categories' | 'feedback' | 'plan'

const SECTIONS: { id: SectionId; label: string; icon: ReactNode; group: string }[] = [
  { id: 'general', label: 'General', icon: <Settings2 />, group: 'Organisation' },
  { id: 'locations', label: 'Locations & departments', icon: <MapPin />, group: 'Organisation' },
  { id: 'services', label: 'Services', icon: <Video />, group: 'Care delivery' },
  { id: 'categories', label: 'Patient categories & records', icon: <HeartPulse />, group: 'Care delivery' },
  { id: 'registration', label: 'Registration', icon: <UserPlus />, group: 'Care delivery' },
  { id: 'feedback', label: 'Feedback', icon: <Star />, group: 'Care delivery' },
  { id: 'payments', label: 'Payments', icon: <CreditCard />, group: 'Commerce' },
  { id: 'discounts', label: 'Discount rules', icon: <BadgePercent />, group: 'Commerce' },
  { id: 'billable', label: 'Billable services', icon: <Receipt />, group: 'Commerce' },
  { id: 'notifications', label: 'Notifications', icon: <Bell />, group: 'Platform' },
  { id: 'security', label: 'Security', icon: <ShieldCheck />, group: 'Platform' },
  { id: 'plan', label: 'Plan & limits', icon: <Gauge />, group: 'Platform' },
]

// Shared save behaviour — every section saves via api.saveSettings
function useSave(section: string) {
  const toast = useToast()
  const [pending, setPending] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(t) }, [])
  const save = async (values: unknown) => {
    setPending(true)
    try {
      const r = await api.saveSettings(section, values)
      setSavedAt(r.savedAt)
      toast.success(`${section} settings saved`)
    } catch { toast.error('Could not save settings') } finally { setPending(false) }
  }
  return { save, pending, savedAt }
}

function SectionHead({ title, subtitle, s, values }: { title: string; subtitle: string; s: ReturnType<typeof useSave>; values: unknown }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 mb-6 border-b border-line">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        <p className="text-sm text-muted mt-1 max-w-xl">{subtitle}</p>
      </div>
      <div className="flex items-center gap-3 shrink-0">
        {s.savedAt && <span className="text-[12.5px] text-emerald-700 font-medium flex items-center gap-1.5 animate-fade-up"><CheckCircle2 className="size-4" /> Saved · {ago(s.savedAt)}</span>}
        <Button loading={s.pending} onClick={() => s.save(values)}>Save changes</Button>
      </div>
    </div>
  )
}

const Panel = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cn('rounded-2xl border border-line bg-surface p-5', className)}>{children}</div>
const PanelTitle = ({ children, hint, action }: { children: ReactNode; hint?: ReactNode; action?: ReactNode }) => (
  <div className="flex items-start justify-between gap-3 mb-4"><div><h3 className="font-semibold text-[15px] tracking-tight">{children}</h3>{hint && <p className="text-[13px] text-muted mt-0.5">{hint}</p>}</div>{action}</div>
)

export default function Organization() {
  const [section, setSection] = useState<SectionId>('general')
  const groups = [...new Set(SECTIONS.map((s) => s.group))]
  return (
    <div>
      <PageHeader eyebrow="Administration" title="Organisation & services" subtitle="Configure how Meridian runs on the platform — locations, services, payments, notifications, security and plan limits." actions={<Badge tone="success" dot>All changes audited</Badge>} />
      <div className="grid lg:grid-cols-[240px_1fr] gap-6 items-start">
        <nav className="lg:sticky lg:top-4 animate-fade-up">
          <div className="lg:hidden">
            <Select value={section} onChange={(e) => setSection(e.target.value as SectionId)}>{SECTIONS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select>
          </div>
          <div className="hidden lg:block space-y-5">
            {groups.map((g) => (
              <div key={g}>
                <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{g}</div>
                {SECTIONS.filter((s) => s.group === g).map((s) => (
                  <button key={s.id} onClick={() => setSection(s.id)} className={cn('w-full flex items-center gap-2.5 h-9 px-3 rounded-lg text-[13.5px] text-left transition cursor-pointer [&>svg]:size-4', section === s.id ? 'bg-surface text-ink font-medium shadow-card ring-1 ring-line [&>svg]:text-brand' : 'text-ink/65 hover:text-ink hover:bg-surface/60')}>
                    {s.icon}{s.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </nav>
        <Card key={section} className="p-5 md:p-7 animate-fade-up min-w-0">
          {section === 'general' && <General />}
          {section === 'locations' && <Locations />}
          {section === 'services' && <Services />}
          {section === 'payments' && <Payments />}
          {section === 'discounts' && <Discounts />}
          {section === 'billable' && <Billable />}
          {section === 'notifications' && <Notifications />}
          {section === 'security' && <Security />}
          {section === 'registration' && <Registration />}
          {section === 'categories' && <Categories />}
          {section === 'feedback' && <Feedback />}
          {section === 'plan' && <Plan />}
        </Card>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
function General() {
  const { brand } = useBrand()
  const s = useSave('General')
  const [v, setV] = useState({ name: brand.name, legal: 'Meridian Healthcare Pvt. Ltd.', reg: 'HOSP-REG-2009-0418', timezone: ORG.timezone, locale: 'en-IN', dateFormat: 'DD/MM/YYYY', week: 'Sunday', email: 'care@meridianhospital.health', phone: '+977 1 4410 000', emergency: '+977 1 4410 911' })
  const f = (k: keyof typeof v) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value }) })
  return (
    <>
      <SectionHead title="General" subtitle="Legal identity, regional formats and public contact details." s={s} values={v} />
      <div className="grid md:grid-cols-2 gap-5">
        <Field label="Organisation name"><Input {...f('name')} /></Field>
        <Field label="Legal entity"><Input {...f('legal')} /></Field>
        <Field label="Registration number"><Input {...f('reg')} /></Field>
        <Field label="Timezone"><Select {...f('timezone')}>{[ORG.timezone, 'Asia/Kolkata (UTC+05:30)', 'Asia/Dhaka (UTC+06:00)', 'Asia/Dubai (UTC+04:00)'].map((t) => <option key={t}>{t}</option>)}</Select></Field>
        <Field label="Locale"><Select {...f('locale')}><option value="en-IN">English (India / Nepal)</option><option value="en-GB">English (UK)</option><option value="ne-NP">नेपाली</option><option value="hi-IN">हिन्दी</option></Select></Field>
        <Field label="Date format"><Select {...f('dateFormat')}><option>DD/MM/YYYY</option><option>MM/DD/YYYY</option><option>YYYY-MM-DD</option><option>Bikram Sambat (BS)</option></Select></Field>
        <Field label="Public contact email"><Input {...f('email')} /></Field>
        <Field label="Main phone"><Input {...f('phone')} /></Field>
        <Field label="Emergency line" hint="Shown on every patient-facing AI tool"><Input {...f('emergency')} /></Field>
        <Field label="Week starts on"><Select {...f('week')}><option>Sunday</option><option>Monday</option></Select></Field>
      </div>
    </>
  )
}

function Locations() {
  const s = useSave('Locations & departments')
  const toast = useToast()
  const [locs, setLocs] = useState(ORG.locations.map((l, i) => ({ ...l, active: true, phone: ['+977 1 4410 000', '+977 61 465 220', '+977 1 4433 120'][i], hours: i === 1 ? '08:00 – 20:00' : '24 × 7' })))
  const [depts, setDepts] = useState(DEPARTMENTS.map((d, i) => ({ name: d, head: ['Dr. Ananya Sharma', 'Dr. Rohan Mehta', 'Dr. Arjun Thapa', 'Dr. Sita Karki', 'Dr. Vikram Rao', 'Dr. Priya Nair', 'Dr. Kabir Joshi', 'Dr. Meera Iyer', 'Dr. Hari Koirala', 'Dr. Nisha Pradhan'][i], locations: i % 3 === 0 ? 3 : i % 3 === 1 ? 2 : 1 })))
  const [open, setOpen] = useState(false)
  const [nl, setNl] = useState({ name: '', address: '' })
  const [nd, setNd] = useState('')
  return (
    <>
      <SectionHead title="Locations & departments" subtitle="Each location has its own services, hours and payment settings. Departments map providers to clinical specialties." s={s} values={{ locs, depts }} />
      <div className="flex items-center justify-between mb-3"><h3 className="font-semibold text-[15px]">Locations <span className="text-muted font-normal">· {locs.length}</span></h3><Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>Add location</Button></div>
      <div className="grid md:grid-cols-3 gap-4 mb-8">
        {locs.map((l, i) => (
          <div key={l.id} className={cn('rounded-2xl border p-5 transition', l.active ? 'border-line bg-surface hover:shadow-card' : 'border-dashed border-line bg-stone-50 opacity-70')}>
            <div className="flex items-start justify-between">
              <span className="size-10 rounded-xl bg-brand-50 text-brand grid place-items-center"><Building2 className="size-5" /></span>
              <Toggle checked={l.active} onChange={(a) => setLocs(locs.map((x, j) => (j === i ? { ...x, active: a } : x)))} />
            </div>
            <div className="mt-4 font-semibold">{l.name}</div>
            <div className="text-[13px] text-muted">{l.address}</div>
            <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-line text-center">
              <div><div className="text-lg font-semibold tabular-nums">{l.beds}</div><div className="text-[11px] text-muted">Beds</div></div>
              <div><div className="text-lg font-semibold tabular-nums">{l.depts}</div><div className="text-[11px] text-muted">Depts</div></div>
              <div><div className="text-[13px] font-semibold pt-1">{l.hours}</div><div className="text-[11px] text-muted">Hours</div></div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between mb-3"><h3 className="font-semibold text-[15px]">Departments <span className="text-muted font-normal">· {depts.length}</span></h3></div>
      <div className="rounded-2xl border border-line divide-y divide-line overflow-hidden">
        {depts.map((d, i) => (
          <div key={d.name} className="flex items-center gap-4 px-4 py-3 hover:bg-stone-50/60">
            <span className="size-8 rounded-lg bg-stone-100 grid place-items-center text-[12px] font-semibold text-ink/70">{d.name.slice(0, 2)}</span>
            <div className="flex-1 min-w-0"><div className="text-sm font-medium">{d.name}</div><div className="text-[12px] text-muted truncate">Head: {d.head}</div></div>
            <Badge>{d.locations} location{d.locations > 1 ? 's' : ''}</Badge>
            <button className="text-muted hover:text-rose-600 cursor-pointer" onClick={() => setDepts(depts.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="size-4" /></button>
          </div>
        ))}
        <form className="flex gap-2 p-3 bg-stone-50/60" onSubmit={(e) => { e.preventDefault(); if (!nd.trim()) return; setDepts([...depts, { name: nd.trim(), head: 'Unassigned', locations: 1 }]); setNd(''); toast.success(`${nd.trim()} department added`) }}>
          <Input placeholder="New department, e.g. Nephrology" value={nd} onChange={(e) => setNd(e.target.value)} />
          <Button type="submit" variant="secondary" icon={<Plus className="size-4" />}>Add</Button>
        </form>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Add a location" subtitle="New locations start with no services — configure them after creation."
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => { if (!nl.name) return toast.error('Enter a location name'); setLocs([...locs, { id: 'loc' + Date.now(), name: nl.name, address: nl.address || '—', beds: 0, depts: 0, active: true, phone: '', hours: '09:00 – 17:00' }]); setOpen(false); setNl({ name: '', address: '' }); toast.success(`${nl.name} added`) }}>Add location</Button></>}>
        <div className="space-y-4">
          <Field label="Location name"><Input autoFocus value={nl.name} onChange={(e) => setNl({ ...nl, name: e.target.value })} placeholder="Meridian Bhaktapur Clinic" /></Field>
          <Field label="Address"><Input value={nl.address} onChange={(e) => setNl({ ...nl, address: e.target.value })} placeholder="Street, ward, city" /></Field>
        </div>
      </Modal>
    </>
  )
}

const SERVICE_CATALOGUE = [
  { name: 'Video consultation', kind: 'video', duration: 15, price: 1200, enabled: true },
  { name: 'Instant video (on-demand)', kind: 'video', duration: 10, price: 900, enabled: true },
  { name: 'Second opinion — video', kind: 'video', duration: 30, price: 3500, enabled: true },
  { name: 'New consultation (OPD)', kind: 'in-person', duration: 20, price: 1500, enabled: true },
  { name: 'Follow-up consultation', kind: 'in-person', duration: 15, price: 1000, enabled: true },
  { name: 'Executive health check', kind: 'in-person', duration: 180, price: 18500, enabled: true },
  { name: 'Text consultation', kind: 'text', duration: 0, price: 600, enabled: true },
  { name: 'Prescription refill request', kind: 'text', duration: 0, price: 300, enabled: false },
  { name: 'RPM — Heart failure programme', kind: 'rpm', duration: 30, price: 4500, enabled: true },
  { name: 'RPM — Diabetes (CGM)', kind: 'rpm', duration: 30, price: 3800, enabled: true },
  { name: 'RPM — Hypertension', kind: 'rpm', duration: 30, price: 2200, enabled: true },
]
const kindMeta: Record<string, { label: string; icon: ReactNode }> = {
  video: { label: 'Video', icon: <Video className="size-4" /> },
  'in-person': { label: 'In-person', icon: <Building2 className="size-4" /> },
  text: { label: 'Text', icon: <MessageSquare className="size-4" /> },
  rpm: { label: 'Remote monitoring', icon: <HeartPulse className="size-4" /> },
}

function Services() {
  const s = useSave('Services')
  const [rows, setRows] = useState(SERVICE_CATALOGUE)
  const [model, setModel] = useState<'provider' | 'service'>('provider')
  const [kind, setKind] = useState<'all' | string>('all')
  const upd = (i: number, p: Partial<(typeof rows)[number]>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)))
  return (
    <>
      <SectionHead title="Services" subtitle="The service catalogue patients can book. Duration controls slot length; price is the default before provider or location overrides." s={s} values={{ rows, model }} />
      <Panel className="mb-6">
        <PanelTitle hint="How patients choose when booking">Appointment model</PanelTitle>
        <div className="grid sm:grid-cols-2 gap-3">
          {([['provider', 'Provider-based', 'Patient picks a specific doctor, then a slot from their calendar.'], ['service', 'Service-only', 'Patient picks a service and time; the system assigns the next available clinician.']] as const).map(([id, t, d]) => (
            <button key={id} onClick={() => setModel(id)} className={cn('text-left p-4 rounded-xl border-2 transition cursor-pointer', model === id ? 'border-brand bg-brand-50/60' : 'border-line hover:border-stone-300')}>
              <div className="flex items-center justify-between"><span className="font-semibold text-sm">{t}</span>{model === id && <span className="size-5 rounded-full bg-brand text-white grid place-items-center"><Check className="size-3" /></span>}</div>
              <p className="text-[13px] text-muted mt-1">{d}</p>
            </button>
          ))}
        </div>
      </Panel>
      <div className="flex items-center gap-3 mb-3 overflow-x-auto scroll-thin">
        <Segmented value={kind} onChange={setKind} options={[{ id: 'all', label: 'All' }, ...Object.entries(kindMeta).map(([id, m]) => ({ id, label: m.label }))]} />
      </div>
      <div className="rounded-2xl border border-line overflow-x-auto scroll-thin">
        <table className="w-full text-sm min-w-[640px]">
          <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted border-b border-line bg-stone-50/60"><th className="px-4 py-3 font-medium">Service</th><th className="px-4 py-3 font-medium">Type</th><th className="px-4 py-3 font-medium">Duration</th><th className="px-4 py-3 font-medium">Price</th><th className="px-4 py-3 font-medium text-right">Enabled</th></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map((r, i) => (kind === 'all' || r.kind === kind) && (
              <tr key={r.name} className={cn(!r.enabled && 'opacity-60')}>
                <td className="px-4 py-3 font-medium">{r.name}</td>
                <td className="px-4 py-3"><span className="inline-flex items-center gap-1.5 text-[13px] text-ink/75"><span className="text-brand">{kindMeta[r.kind].icon}</span>{kindMeta[r.kind].label}</span></td>
                <td className="px-4 py-3">{r.kind === 'text' ? <span className="text-muted text-[13px]">Async · 24h SLA</span> : <div className="flex items-center gap-1.5"><Input type="number" value={r.duration} onChange={(e) => upd(i, { duration: Number(e.target.value) })} className="!w-20 !h-8 tabular-nums" /><span className="text-[12px] text-muted">{r.kind === 'rpm' ? 'days' : 'min'}</span></div>}</td>
                <td className="px-4 py-3"><div className="flex items-center gap-1.5"><span className="text-[12px] text-muted">{ORG.currency}</span><Input type="number" value={r.price} onChange={(e) => upd(i, { price: Number(e.target.value) })} className="!w-24 !h-8 tabular-nums" /></div></td>
                <td className="px-4 py-3"><div className="flex justify-end"><Toggle checked={r.enabled} onChange={(v) => upd(i, { enabled: v })} /></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Payments() {
  const s = useSave('Payments')
  const [gw, setGw] = useState([
    { name: 'eSewa', desc: 'Nepal digital wallet', on: true, mode: 'Live', fee: '1.5%' },
    { name: 'Khalti', desc: 'Nepal digital wallet', on: true, mode: 'Live', fee: '1.5%' },
    { name: 'Fonepay', desc: 'QR & mobile banking', on: true, mode: 'Live', fee: '0.75%' },
    { name: 'Razorpay', desc: 'Cards, UPI, net-banking (India)', on: true, mode: 'Live', fee: '2.0%' },
    { name: 'Stripe', desc: 'International cards', on: false, mode: 'Test', fee: '2.9% + 30¢' },
  ])
  const [v, setV] = useState({ currency: 'NPR', multi: true, prepay: true, refundWindow: '24', offline: true })
  const [tax, setTax] = useState([{ name: 'VAT', rate: 13, applies: 'Pharmacy, lab packages' }, { name: 'Health service tax', rate: 5, applies: 'Executive health checks' }, { name: 'GST (India)', rate: 18, applies: 'Non-clinical services · IN patients' }])
  return (
    <>
      <SectionHead title="Payments" subtitle="Gateways, currency and tax. Clinical consultations are tax-exempt by default." s={s} values={{ gw, v, tax }} />
      <div className="grid md:grid-cols-2 gap-3 mb-6">
        {gw.map((g, i) => (
          <div key={g.name} className="flex items-center gap-4 p-4 rounded-2xl border border-line">
            <span className="size-11 rounded-xl bg-stone-100 grid place-items-center font-bold text-[13px] text-ink/80">{g.name.slice(0, 2)}</span>
            <div className="flex-1 min-w-0"><div className="font-semibold text-sm flex items-center gap-2">{g.name}<Badge tone={g.mode === 'Live' ? 'success' : 'warning'}>{g.mode}</Badge></div><div className="text-[12.5px] text-muted truncate">{g.desc} · MDR {g.fee}</div></div>
            <Toggle checked={g.on} onChange={(on) => setGw(gw.map((x, j) => (j === i ? { ...x, on } : x)))} />
          </div>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-5 mb-6">
        <Field label="Settlement currency"><Select value={v.currency} onChange={(e) => setV({ ...v, currency: e.target.value })}><option value="NPR">NPR — Nepalese rupee (Rs.)</option><option value="INR">INR — Indian rupee (₹)</option><option value="USD">USD — US dollar</option></Select></Field>
        <Field label="Refund window (hours before appointment)"><Input type="number" value={v.refundWindow} onChange={(e) => setV({ ...v, refundWindow: e.target.value })} /></Field>
      </div>
      <div className="space-y-4 mb-8">
        <Toggle checked={v.multi} onChange={(multi) => setV({ ...v, multi })} label="Multi-currency checkout" description="International patients pay in USD/INR; settled in NPR at daily rate." />
        <Toggle checked={v.prepay} onChange={(prepay) => setV({ ...v, prepay })} label="Require prepayment for video consults" description="Slot is held for 10 minutes during checkout." />
        <Toggle checked={v.offline} onChange={(offline) => setV({ ...v, offline })} label="Allow offline payments at reception" description="Cash, card POS and cheque recorded by front desk." />
      </div>
      <PanelTitle hint="Applied automatically on invoices" action={<Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setTax([...tax, { name: 'New tax', rate: 0, applies: '—' }])}>Add tax rule</Button>}>Tax rules</PanelTitle>
      <div className="rounded-2xl border border-line divide-y divide-line">
        {tax.map((t, i) => (
          <div key={i} className="grid grid-cols-[1fr_90px_auto] sm:grid-cols-[1fr_100px_1.5fr_auto] gap-3 items-center p-3">
            <Input value={t.name} onChange={(e) => setTax(tax.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            <div className="relative"><Input type="number" value={t.rate} onChange={(e) => setTax(tax.map((x, j) => (j === i ? { ...x, rate: Number(e.target.value) } : x)))} className="pr-7 tabular-nums" /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted text-sm">%</span></div>
            <span className="hidden sm:block text-[13px] text-muted truncate">{t.applies}</span>
            <button className="text-muted hover:text-rose-600 cursor-pointer px-1" onClick={() => setTax(tax.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button>
          </div>
        ))}
      </div>
    </>
  )
}

type Rule = { id: string; name: string; type: 'senior' | 'membership' | 'corporate' | 'promo'; value: number; unit: '%' | 'flat'; conditions: { field: string; op: string; value: string }[]; active: boolean; stack: boolean; code?: string }
const RULE_TYPES = { senior: 'Senior citizen', membership: 'Membership', corporate: 'Corporate', promo: 'Promo code' }
function Discounts() {
  const s = useSave('Discount rules')
  const [rules, setRules] = useState<Rule[]>([
    { id: 'r1', name: 'Senior citizen 15%', type: 'senior', value: 15, unit: '%', conditions: [{ field: 'Patient age', op: '≥', value: '60' }, { field: 'Service type', op: 'is', value: 'Any consultation' }], active: true, stack: false },
    { id: 'r2', name: 'Heart Care Plus members', type: 'membership', value: 25, unit: '%', conditions: [{ field: 'Membership plan', op: 'is', value: 'Heart Care Plus' }, { field: 'Department', op: 'is', value: 'Cardiology' }], active: true, stack: true },
    { id: 'r3', name: 'Corporate — TechCorp', type: 'corporate', value: 20, unit: '%', conditions: [{ field: 'Employer', op: 'is', value: 'TechCorp Nepal' }, { field: 'Email domain', op: 'ends with', value: '@techcorp.com.np' }], active: true, stack: false },
    { id: 'r4', name: 'Festival offer', type: 'promo', value: 300, unit: 'flat', conditions: [{ field: 'Booking date', op: 'between', value: '1–15 Nov' }, { field: 'Mode', op: 'is', value: 'Video' }], active: false, stack: false, code: 'TIHAR300' },
  ])
  const [sel, setSel] = useState('r1')
  const r = rules.find((x) => x.id === sel) ?? rules[0]
  const upd = (p: Partial<Rule>) => setRules(rules.map((x) => (x.id === r.id ? { ...x, ...p } : x)))
  const example = 1500
  const after = r.unit === '%' ? example * (1 - r.value / 100) : Math.max(0, example - r.value)
  return (
    <>
      <SectionHead title="Discount rules" subtitle="Build discounts from conditions. Rules are evaluated at checkout in priority order; non-stackable rules stop evaluation." s={s} values={rules} />
      <div className="grid xl:grid-cols-[280px_1fr] gap-5">
        <div className="space-y-2">
          {rules.map((x) => (
            <button key={x.id} onClick={() => setSel(x.id)} className={cn('w-full text-left p-3.5 rounded-xl border transition cursor-pointer', sel === x.id ? 'border-brand bg-brand-50/50 ring-1 ring-brand-200' : 'border-line hover:border-stone-300')}>
              <div className="flex items-center justify-between gap-2"><span className="font-medium text-sm truncate">{x.name}</span>{x.active ? <Badge tone="success" dot>Active</Badge> : <Badge dot>Paused</Badge>}</div>
              <div className="text-[12px] text-muted mt-1">{RULE_TYPES[x.type]} · {x.unit === '%' ? `${x.value}% off` : `${money(x.value)} off`}</div>
            </button>
          ))}
          <Button variant="outline" className="w-full" icon={<Plus className="size-4" />} onClick={() => { const n: Rule = { id: 'r' + Date.now(), name: 'New rule', type: 'promo', value: 10, unit: '%', conditions: [{ field: 'Promo code', op: 'equals', value: 'WELCOME10' }], active: false, stack: false, code: 'WELCOME10' }; setRules([...rules, n]); setSel(n.id) }}>New rule</Button>
        </div>
        <Panel>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Rule name"><Input value={r.name} onChange={(e) => upd({ name: e.target.value })} /></Field>
            <Field label="Rule type"><Select value={r.type} onChange={(e) => upd({ type: e.target.value as Rule['type'] })}>{Object.entries(RULE_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            <Field label="Discount"><div className="flex gap-2"><Input type="number" value={r.value} onChange={(e) => upd({ value: Number(e.target.value) })} className="tabular-nums" /><Segmented value={r.unit} onChange={(unit) => upd({ unit })} options={[{ id: '%', label: '%' }, { id: 'flat', label: ORG.currency }]} /></div></Field>
            {r.type === 'promo' && <Field label="Promo code"><Input value={r.code ?? ''} onChange={(e) => upd({ code: e.target.value.toUpperCase() })} className="font-mono tracking-wider" /></Field>}
          </div>
          <div className="mt-6">
            <div className="text-[13px] font-medium text-ink/80 mb-2">Conditions <span className="text-muted font-normal">· all must match</span></div>
            <div className="space-y-2">
              {r.conditions.map((c, i) => (
                <div key={i} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted w-10">{i === 0 ? 'If' : 'And'}</span>
                  <Select value={c.field} onChange={(e) => upd({ conditions: r.conditions.map((x, j) => (j === i ? { ...x, field: e.target.value } : x)) })} className="sm:!w-44">{['Patient age', 'Membership plan', 'Employer', 'Email domain', 'Promo code', 'Service type', 'Department', 'Mode', 'Booking date', 'Patient category'].map((o) => <option key={o}>{o}</option>)}</Select>
                  <Select value={c.op} onChange={(e) => upd({ conditions: r.conditions.map((x, j) => (j === i ? { ...x, op: e.target.value } : x)) })} className="!w-28">{['is', 'equals', '≥', '≤', 'between', 'ends with'].map((o) => <option key={o}>{o}</option>)}</Select>
                  <Input value={c.value} onChange={(e) => upd({ conditions: r.conditions.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} className="flex-1" />
                  <button className="text-muted hover:text-rose-600 cursor-pointer" onClick={() => upd({ conditions: r.conditions.filter((_, j) => j !== i) })}><X className="size-4" /></button>
                </div>
              ))}
            </div>
            <Button size="sm" variant="ghost" className="mt-2" icon={<Plus className="size-3.5" />} onClick={() => upd({ conditions: [...r.conditions, { field: 'Service type', op: 'is', value: '' }] })}>Add condition</Button>
          </div>
          <div className="mt-6 pt-5 border-t border-line grid sm:grid-cols-2 gap-5 items-center">
            <div className="space-y-3">
              <Toggle checked={r.active} onChange={(active) => upd({ active })} label="Rule active" />
              <Toggle checked={r.stack} onChange={(stack) => upd({ stack })} label="Stackable with other rules" />
            </div>
            <div className="rounded-xl bg-stone-50 border border-line p-4">
              <div className="text-[12px] text-muted">Preview · Cardiology video consult</div>
              <div className="flex items-baseline gap-2 mt-1"><span className="text-muted line-through tabular-nums text-sm">{money(example)}</span><span className="text-xl font-semibold tabular-nums">{money(after)}</span><Badge tone="brand">−{money(example - after)}</Badge></div>
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}

function Billable() {
  const s = useSave('Billable services')
  const [rows, setRows] = useState([
    { code: 'CON-101', name: 'Specialist consultation', cat: 'Consultation', price: 1500, cpt: '99214', tax: 'Exempt', on: true },
    { code: 'CON-102', name: 'Follow-up consultation', cat: 'Consultation', price: 1000, cpt: '99213', tax: 'Exempt', on: true },
    { code: 'DX-210', name: 'ECG (12-lead)', cat: 'Diagnostics', price: 800, cpt: '93000', tax: 'Exempt', on: true },
    { code: 'DX-221', name: '2D Echocardiography', cat: 'Diagnostics', price: 4500, cpt: '93306', tax: 'Exempt', on: true },
    { code: 'DX-305', name: 'HbA1c', cat: 'Laboratory', price: 950, cpt: '83036', tax: 'VAT 13%', on: true },
    { code: 'RPM-01', name: 'RPM device setup', cat: 'Remote monitoring', price: 2500, cpt: '99453', tax: 'Exempt', on: true },
    { code: 'RPM-02', name: 'RPM monthly monitoring', cat: 'Remote monitoring', price: 3500, cpt: '99454', tax: 'Exempt', on: true },
    { code: 'ADM-01', name: 'Medical certificate', cat: 'Administrative', price: 500, cpt: '—', tax: 'VAT 13%', on: true },
    { code: 'ADM-02', name: 'Records copy (per request)', cat: 'Administrative', price: 300, cpt: '—', tax: 'VAT 13%', on: false },
  ])
  const [q, setQ] = useState('')
  return (
    <>
      <SectionHead title="Billable services" subtitle="Price master for invoices. Codes map to CPT for insurance and to your HIS charge master." s={s} values={rows} />
      <div className="flex gap-3 mb-3"><Input placeholder="Search code or service" value={q} onChange={(e) => setQ(e.target.value)} className="sm:w-72" /><div className="flex-1" /><Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setRows([{ code: 'NEW-' + (rows.length + 1), name: 'New billable item', cat: 'Administrative', price: 0, cpt: '—', tax: 'Exempt', on: true }, ...rows])}>Add item</Button></div>
      <div className="rounded-2xl border border-line overflow-x-auto scroll-thin">
        <table className="w-full text-sm min-w-[720px]">
          <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted border-b border-line bg-stone-50/60">{['Code', 'Service', 'Category', 'CPT', 'Tax', 'Price', ''].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {rows.filter((r) => !q || (r.code + r.name).toLowerCase().includes(q.toLowerCase())).map((r) => (
              <tr key={r.code} className={cn(!r.on && 'opacity-55')}>
                <td className="px-4 py-3 font-mono text-[12.5px] text-muted">{r.code}</td>
                <td className="px-4 py-3"><input value={r.name} onChange={(e) => setRows(rows.map((x) => (x.code === r.code ? { ...x, name: e.target.value } : x)))} className="bg-transparent outline-none font-medium w-full focus:bg-stone-50 rounded px-1 -mx-1" /></td>
                <td className="px-4 py-3"><Badge>{r.cat}</Badge></td>
                <td className="px-4 py-3 font-mono text-[12.5px]">{r.cpt}</td>
                <td className="px-4 py-3 text-[13px] text-muted">{r.tax}</td>
                <td className="px-4 py-3"><Input type="number" value={r.price} onChange={(e) => setRows(rows.map((x) => (x.code === r.code ? { ...x, price: Number(e.target.value) } : x)))} className="!w-24 !h-8 tabular-nums" /></td>
                <td className="px-4 py-3"><Toggle checked={r.on} onChange={(on) => setRows(rows.map((x) => (x.code === r.code ? { ...x, on } : x)))} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

const CHANNELS = [
  { id: 'email', label: 'Email', icon: <Mail className="size-4" /> },
  { id: 'sms', label: 'SMS', icon: <Smartphone className="size-4" /> },
  { id: 'push', label: 'Push', icon: <Bell className="size-4" /> },
  { id: 'inapp', label: 'In-app', icon: <MessageSquare className="size-4" /> },
  { id: 'whatsapp', label: 'WhatsApp', icon: <MessageCircle className="size-4" /> },
] as const
type Ch = (typeof CHANNELS)[number]['id']
const EVENTS: { event: string; group: string; on: Ch[] }[] = [
  { event: 'Appointment booked', group: 'Appointments', on: ['email', 'sms', 'push', 'inapp', 'whatsapp'] },
  { event: 'Reminder — 24 h before', group: 'Appointments', on: ['sms', 'push', 'whatsapp'] },
  { event: 'Reminder — 15 min before video', group: 'Appointments', on: ['push', 'inapp', 'sms'] },
  { event: 'Appointment cancelled / rescheduled', group: 'Appointments', on: ['email', 'sms', 'push', 'inapp'] },
  { event: 'Provider joined waiting room', group: 'Video', on: ['push', 'inapp'] },
  { event: 'New text consult reply', group: 'Messaging', on: ['push', 'inapp', 'email'] },
  { event: 'Lab results ready', group: 'Records', on: ['push', 'inapp', 'email'] },
  { event: 'Prescription issued', group: 'Records', on: ['email', 'push', 'inapp', 'whatsapp'] },
  { event: 'RPM critical alert (care team)', group: 'Monitoring', on: ['sms', 'push', 'inapp'] },
  { event: 'Invoice / payment receipt', group: 'Billing', on: ['email', 'inapp'] },
]
function Notifications() {
  const s = useSave('Notifications')
  const toast = useToast()
  const ops = useHospitalOps()
  const pre = ops.preAlert
  const [m, setM] = useState(EVENTS)
  const [sms, setSms] = useState({ provider: 'Sparrow SMS', sender: 'MERIDIAN', fallback: 'Aakash SMS', dlt: 'Registered' })
  const [msg, setMsg] = useState({ audience: 'All RPM patients', channel: 'push' as Ch, title: 'Winter heart health check-in', body: 'Cold weather can raise blood pressure. Log your readings today and book a free review with your care team.' })
  const [sending, setSending] = useState(false)
  const toggle = (i: number, c: Ch) => setM(m.map((r, j) => (j === i ? { ...r, on: r.on.includes(c) ? r.on.filter((x) => x !== c) : [...r.on, c] } : r)))
  const { brand } = useBrand()
  return (
    <>
      <SectionHead title="Notifications" subtitle="Choose which channels fire for each event, including configurable pre-consultation client alerts." s={s} values={{ m, sms, pre }} />

      <Panel className="mb-6 bg-stone-50/70">
        <PanelTitle
          hint="Fires automatically before every scheduled video or in-clinic visit so patients & family carers join on time"
          action={<Badge tone="brand" dot>{pre.enabled ? `${pre.leadMinutes} min pre-alert active` : 'Paused'}</Badge>}
        >
          Pre-consultation client alert (configurable)
        </PanelTitle>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <Field label="Primary pre-visit alert">
            <Select
              value={String(pre.leadMinutes)}
              onChange={async (e) => {
                const mins = Number(e.target.value) as PreAlertConfig['leadMinutes']
                await updatePreAlertConfig({ leadMinutes: mins }, true)
                toast.success(`Pre-visit client alert updated to ${mins} minutes before`)
              }}
            >
              {[5, 10, 15, 30, 60].map((mins) => (
                <option key={mins} value={mins}>{mins} minutes before{mins === 15 ? ' (Recommended)' : ''}</option>
              ))}
            </Select>
          </Field>
          <Field label="Advance day-before reminder">
            <Select
              value={String(pre.secondaryReminderHours)}
              onChange={(e) => updatePreAlertConfig({ secondaryReminderHours: Number(e.target.value) as PreAlertConfig['secondaryReminderHours'] }, true)}
            >
              <option value="24">24 hours before</option>
              <option value="12">12 hours before</option>
              <option value="0">Off (pre-alert only)</option>
            </Select>
          </Field>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pb-1">
            {(['whatsapp', 'sms', 'push', 'email'] as const).map((ch) => (
              <Checkbox
                key={ch}
                checked={pre.channels[ch]}
                onChange={(v) => updatePreAlertConfig({ channels: { ...pre.channels, [ch]: v } }, true)}
                label={ch === 'whatsapp' ? 'WhatsApp' : ch.toUpperCase()}
              />
            ))}
            <Toggle
              checked={pre.enabled}
              onChange={(enabled) => updatePreAlertConfig({ enabled }, true)}
              label="Enabled"
            />
          </div>
        </div>
      </Panel>

      <div className="rounded-2xl border border-line overflow-x-auto scroll-thin mb-8">
        <table className="w-full text-sm min-w-[680px]">
          <thead><tr className="border-b border-line bg-stone-50/60"><th className="text-left px-4 py-3 text-[12px] uppercase tracking-wide text-muted font-medium">Event</th>{CHANNELS.map((c) => <th key={c.id} className="px-3 py-3"><span className="flex flex-col items-center gap-1 text-[12px] font-medium text-ink/75"><span className="text-brand">{c.icon}</span>{c.label}</span></th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {m.map((r, i) => (
              <tr key={r.event} className="hover:bg-stone-50/50">
                <td className="px-4 py-3"><div className="font-medium">{r.event}</div><div className="text-[12px] text-muted">{r.group}</div></td>
                {CHANNELS.map((c) => <td key={c.id} className="text-center px-3"><span className="inline-flex"><Checkbox checked={r.on.includes(c.id)} onChange={() => toggle(i, c.id)} /></span></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid xl:grid-cols-2 gap-5">
        <Panel>
          <PanelTitle hint="Primary route with automatic failover" action={<Badge tone="success" dot>Connected</Badge>}>SMS gateway</PanelTitle>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Primary provider"><Select value={sms.provider} onChange={(e) => setSms({ ...sms, provider: e.target.value })}><option>Sparrow SMS</option><option>Aakash SMS</option><option>Twilio</option><option>MSG91</option></Select></Field>
            <Field label="Failover provider"><Select value={sms.fallback} onChange={(e) => setSms({ ...sms, fallback: e.target.value })}><option>Aakash SMS</option><option>Twilio</option><option>None</option></Select></Field>
            <Field label="Sender ID"><Input value={sms.sender} onChange={(e) => setSms({ ...sms, sender: e.target.value.toUpperCase().slice(0, 11) })} className="font-mono" /></Field>
            <Field label="API key"><Input value="••••••••••••3f9a" readOnly className="font-mono text-muted" /></Field>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[['98.7%', 'Delivered (30d)'], ['2.4 s', 'Median latency'], ['48,210', 'Sent this month']].map(([v, l]) => <div key={l} className="rounded-xl bg-stone-50 p-3"><div className="font-semibold tabular-nums">{v}</div><div className="text-[11px] text-muted">{l}</div></div>)}
          </div>
        </Panel>
        <Panel>
          <PanelTitle hint="One-off broadcast to a patient segment">Custom notification</PanelTitle>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Audience"><Select value={msg.audience} onChange={(e) => setMsg({ ...msg, audience: e.target.value })}>{['All RPM patients', 'Heart Care Plus members', 'Seniors (60+)', 'Patients with appointments tomorrow', 'All active patients'].map((a) => <option key={a}>{a}</option>)}</Select></Field>
            <Field label="Channel"><Select value={msg.channel} onChange={(e) => setMsg({ ...msg, channel: e.target.value as Ch })}>{CHANNELS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
            <Field label="Title" className="sm:col-span-2"><Input value={msg.title} onChange={(e) => setMsg({ ...msg, title: e.target.value })} /></Field>
            <Field label="Message" className="sm:col-span-2" hint={`${msg.body.length} characters${msg.channel === 'sms' ? ` · ${Math.ceil(msg.body.length / 160)} SMS segment(s)` : ''}`}><Textarea value={msg.body} onChange={(e) => setMsg({ ...msg, body: e.target.value })} /></Field>
          </div>
          <div className="mt-4 rounded-2xl bg-panel p-4 grain">
            <div className="text-[10.5px] uppercase tracking-wider text-white/60 mb-2">Preview · {CHANNELS.find((c) => c.id === msg.channel)?.label}</div>
            <div className="rounded-xl bg-surface/95 backdrop-blur p-3 flex gap-3 shadow-pop">
              <span className="size-9 rounded-lg bg-brand text-white grid place-items-center font-display font-bold shrink-0">{brand.logoText}</span>
              <div className="min-w-0"><div className="flex items-center justify-between gap-2"><span className="text-[12.5px] font-semibold">{brand.short}</span><span className="text-[11px] text-muted">now</span></div><div className="text-[13px] font-medium">{msg.title}</div><div className="text-[12.5px] text-ink/70 line-clamp-2">{msg.body}</div></div>
            </div>
          </div>
          <div className="flex justify-end mt-4">
            <Button loading={sending} icon={<Send className="size-4" />} onClick={async () => { setSending(true); await api.saveSettings('Custom notification', msg); setSending(false); toast.success(`Scheduled to ${msg.audience.toLowerCase()} — 1,482 recipients`) }}>Send notification</Button>
          </div>
        </Panel>
      </div>
    </>
  )
}

function Security() {
  const s = useSave('Security')
  const toast = useToast()
  const [v, setV] = useState({ twofa: 'required' as 'required' | 'optional', methods: { totp: true, sms: true, webauthn: true }, timeout: '30', idle: '15', minLen: 12, upper: true, number: true, symbol: true, rotate: '90', reuse: '5', lockout: '5' })
  const [ips, setIps] = useState(['10.12.0.0/16', '203.78.164.0/24', '49.244.12.18/32'])
  const [ip, setIp] = useState('')
  return (
    <>
      <SectionHead title="Security" subtitle="Authentication policy for all staff accounts. Patient accounts follow the Registration settings." s={s} values={{ v, ips }} />
      <div className="flex flex-wrap gap-2 mb-6">
        {['AES-256 at rest', 'TLS 1.3 in transit', 'Keys in AWS KMS · auto-rotated', 'Data region: ap-south-1', 'Daily encrypted backups · 35-day PITR'].map((b) => (
          <span key={b} className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-emerald-50 text-emerald-800 text-[12.5px] font-medium ring-1 ring-inset ring-emerald-200"><Lock className="size-3.5" />{b}</span>
        ))}
      </div>
      <div className="grid xl:grid-cols-2 gap-5">
        <Panel>
          <PanelTitle hint="Applies to every staff role">Two-factor authentication</PanelTitle>
          <Segmented value={v.twofa} onChange={(twofa) => setV({ ...v, twofa })} options={[{ id: 'required', label: 'Required' }, { id: 'optional', label: 'Optional' }]} />
          <div className="mt-4 space-y-3">
            <Checkbox checked={v.methods.totp} onChange={(totp) => setV({ ...v, methods: { ...v.methods, totp } })} label="Authenticator app (TOTP)" />
            <div><Checkbox checked={v.methods.webauthn} onChange={(webauthn) => setV({ ...v, methods: { ...v.methods, webauthn } })} label="Passkeys & security keys (WebAuthn)" /></div>
            <div><Checkbox checked={v.methods.sms} onChange={(sms) => setV({ ...v, methods: { ...v.methods, sms } })} label="SMS one-time code (fallback)" /></div>
          </div>
          {v.twofa === 'optional' && <p className="mt-4 text-[13px] text-amber-800 bg-amber-50 rounded-xl p-3 ring-1 ring-inset ring-amber-200">Optional 2FA is not recommended for accounts with PHI access and will be flagged in the HIPAA compliance report.</p>}
        </Panel>
        <Panel>
          <PanelTitle hint="Auto sign-out protects shared workstations">Sessions</PanelTitle>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Session timeout"><Select value={v.timeout} onChange={(e) => setV({ ...v, timeout: e.target.value })}>{['15', '30', '60', '240', '480'].map((t) => <option key={t} value={t}>{Number(t) >= 60 ? `${Number(t) / 60} hour${t === '60' ? '' : 's'}` : `${t} minutes`}</option>)}</Select></Field>
            <Field label="Idle lock"><Select value={v.idle} onChange={(e) => setV({ ...v, idle: e.target.value })}>{['5', '10', '15', '30'].map((t) => <option key={t} value={t}>{t} minutes</option>)}</Select></Field>
            <Field label="Lockout after failed attempts"><Input type="number" value={v.lockout} onChange={(e) => setV({ ...v, lockout: e.target.value })} /></Field>
          </div>
        </Panel>
        <Panel>
          <PanelTitle hint="Strength rules for staff passwords">Password policy</PanelTitle>
          <Field label={`Minimum length · ${v.minLen} characters`}><input type="range" min={8} max={24} value={v.minLen} onChange={(e) => setV({ ...v, minLen: Number(e.target.value) })} className="w-full" /></Field>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <Checkbox checked={v.upper} onChange={(upper) => setV({ ...v, upper })} label="Upper & lower case" />
            <Checkbox checked={v.number} onChange={(number) => setV({ ...v, number })} label="At least one number" />
            <Checkbox checked={v.symbol} onChange={(symbol) => setV({ ...v, symbol })} label="At least one symbol" />
            <Checkbox checked onChange={() => toast.info('Breached-password screening is always on')} label="Block breached passwords" />
          </div>
          <div className="grid grid-cols-2 gap-4 mt-4">
            <Field label="Rotate every"><Select value={v.rotate} onChange={(e) => setV({ ...v, rotate: e.target.value })}><option value="0">Never</option><option value="90">90 days</option><option value="180">180 days</option></Select></Field>
            <Field label="Prevent reuse of last"><Input type="number" value={v.reuse} onChange={(e) => setV({ ...v, reuse: e.target.value })} /></Field>
          </div>
        </Panel>
        <Panel>
          <PanelTitle hint="Staff console is reachable only from these ranges. Patients are unaffected.">IP allow-list</PanelTitle>
          <div className="space-y-2">
            {ips.map((x) => (
              <div key={x} className="flex items-center gap-3 px-3 h-10 rounded-xl bg-stone-50 border border-line">
                <Server className="size-4 text-muted" /><span className="font-mono text-[13px] flex-1">{x}</span>
                <button className="text-muted hover:text-rose-600 cursor-pointer" onClick={() => setIps(ips.filter((y) => y !== x))}><X className="size-4" /></button>
              </div>
            ))}
          </div>
          <form className="flex gap-2 mt-3" onSubmit={(e) => { e.preventDefault(); if (!/^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/.test(ip)) return toast.error('Enter a valid IPv4 address or CIDR range'); setIps([...ips, ip.includes('/') ? ip : ip + '/32']); setIp('') }}>
            <Input placeholder="e.g. 103.10.28.0/24" value={ip} onChange={(e) => setIp(e.target.value)} className="font-mono" />
            <Button type="submit" variant="secondary" icon={<Plus className="size-4" />}>Add</Button>
          </form>
        </Panel>
      </div>
    </>
  )
}

function Registration() {
  const s = useSave('Registration')
  const toast = useToast()
  const [v, setV] = useState({ self: true, assisted: true, bulk: true, emailVerify: true, phoneVerify: true, nhid: false, fields: { 'Full name': true, 'Date of birth': true, Sex: true, Phone: true, Email: true, Address: false, 'National Health ID': false, 'Emergency contact': true, 'Blood group': false, Insurance: false } as Record<string, boolean> })
  const [terms, setTerms] = useState({ version: '3.2', effective: '2025-10-01', esign: true, reconsent: true })
  const [preview, setPreview] = useState(false)
  return (
    <>
      <SectionHead title="Registration" subtitle="How patients create accounts, what you collect, and which consent version they accept." s={s} values={{ v, terms }} />
      <div className="grid xl:grid-cols-2 gap-5">
        <Panel>
          <PanelTitle>Registration channels</PanelTitle>
          <div className="space-y-4">
            <Toggle checked={v.self} onChange={(self) => setV({ ...v, self })} label="Patient self-registration" description="Web portal and mobile app sign-up." />
            <Toggle checked={v.assisted} onChange={(assisted) => setV({ ...v, assisted })} label="Staff-assisted registration" description="Front desk registers walk-in patients." />
            <Toggle checked={v.bulk} onChange={(bulk) => setV({ ...v, bulk })} label="Bulk import (CSV / HL7)" description="Corporate rosters and HIS migration." />
          </div>
          <div className="h-px bg-line my-5" />
          <PanelTitle>Verification</PanelTitle>
          <div className="space-y-4">
            <Toggle checked={v.emailVerify} onChange={(emailVerify) => setV({ ...v, emailVerify })} label="Verify email address" description="Magic link valid 30 minutes." />
            <Toggle checked={v.phoneVerify} onChange={(phoneVerify) => setV({ ...v, phoneVerify })} label="Verify phone via OTP" description="6-digit SMS code, 3 attempts." />
            <Toggle checked={v.nhid} onChange={(nhid) => setV({ ...v, nhid })} label="Require National Health ID link" description="Optional — patients can link later." />
          </div>
        </Panel>
        <div className="space-y-5">
          <Panel>
            <PanelTitle hint="Fields marked required block sign-up until completed">Required fields</PanelTitle>
            <div className="grid grid-cols-2 gap-3">
              {Object.entries(v.fields).map(([k, on]) => <Checkbox key={k} checked={on} onChange={(x) => setV({ ...v, fields: { ...v.fields, [k]: x } })} label={k} />)}
            </div>
          </Panel>
          <Panel>
            <PanelTitle hint="Patients accept on sign-up; changes trigger re-consent" action={<Badge tone="success" dot>v{terms.version} live</Badge>}>Terms & consent</PanelTitle>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Version"><Input value={terms.version} onChange={(e) => setTerms({ ...terms, version: e.target.value })} /></Field>
              <Field label="Effective from"><Input type="date" value={terms.effective} onChange={(e) => setTerms({ ...terms, effective: e.target.value })} /></Field>
            </div>
            <div className="space-y-3 mt-4">
              <Toggle checked={terms.esign} onChange={(esign) => setTerms({ ...terms, esign })} label="Capture eSignature on consent" description="Signature, timestamp, IP and device stored with the consent record." />
              <Toggle checked={terms.reconsent} onChange={(reconsent) => setTerms({ ...terms, reconsent })} label="Require re-consent on new version" />
            </div>
            <div className="flex gap-2 mt-4">
              <Button size="sm" variant="secondary" icon={<Eye className="size-3.5" />} onClick={() => setPreview(true)}>Preview consent</Button>
              <Button size="sm" variant="ghost" icon={<FileText className="size-3.5" />} onClick={() => toast.info('Version history: v3.2 (current), v3.1, v3.0, v2.4')}>Version history</Button>
            </div>
          </Panel>
        </div>
      </div>
      <Modal open={preview} onClose={() => setPreview(false)} title={`Terms of service & privacy consent · v${terms.version}`} subtitle={`Effective ${terms.effective}`} footer={<Button onClick={() => setPreview(false)}>Close preview</Button>}>
        <div className="space-y-3 text-[14px] text-ink/80 leading-relaxed">
          <p>By creating an account you agree that Meridian Multispeciality Hospital may collect and process your health information to provide care, including video and text consultations, remote monitoring and AI-assisted documentation reviewed by your clinician.</p>
          <p>Your records are encrypted, never sold, and shared with other facilities only with your explicit consent through the National Health ID exchange.</p>
          <div className="space-y-2 pt-2">
            {['I agree to the Terms of Service', 'I consent to processing of my health data', 'I consent to AI-assisted documentation (optional)'].map((c, i) => <Checkbox key={c} checked={i < 2} onChange={() => {}} label={c} />)}
          </div>
          {terms.esign && <div className="mt-3 h-20 rounded-xl border border-dashed border-stone-300 grid place-items-center text-sm text-muted">Patient signs here</div>}
        </div>
      </Modal>
    </>
  )
}

function Categories() {
  const s = useSave('Patient categories')
  const [cats, setCats] = useState([
    { name: 'General', color: '#94a3b8', count: 18420, rpm: false },
    { name: 'Chronic care', color: '#0e7c86', count: 6210, rpm: true },
    { name: 'Senior care', color: '#f5a524', count: 3988, rpm: true },
    { name: 'Maternity', color: '#d6409f', count: 1204, rpm: true },
    { name: 'Pediatric', color: '#22b8cf', count: 4102, rpm: false },
    { name: 'Corporate', color: '#6d5dfc', count: 2840, rpm: false },
  ])
  const [rec, setRec] = useState({ patientUpload: true, aiExtract: true, shareDefault: 'ask', vitals: true, familyAccess: true, releaseLabs: 'after-review' })
  const [nc, setNc] = useState('')
  return (
    <>
      <SectionHead title="Patient categories & health records" subtitle="Categories drive care pathways, pricing and reporting. Record settings control what patients see and contribute." s={s} values={{ cats, rec }} />
      <div className="grid xl:grid-cols-2 gap-5">
        <Panel>
          <PanelTitle hint="Used for segmentation, discounts and dashboards">Patient categories</PanelTitle>
          <div className="space-y-2">
            {cats.map((c, i) => (
              <div key={c.name} className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-line">
                <input type="color" value={c.color} onChange={(e) => setCats(cats.map((x, j) => (j === i ? { ...x, color: e.target.value } : x)))} className="size-6 rounded-md cursor-pointer bg-transparent border-0 p-0" />
                <div className="flex-1"><div className="text-sm font-medium">{c.name}</div><div className="text-[12px] text-muted tabular-nums">{c.count.toLocaleString()} patients</div></div>
                <span className="text-[12px] text-muted">RPM</span>
                <Toggle checked={c.rpm} onChange={(rpm) => setCats(cats.map((x, j) => (j === i ? { ...x, rpm } : x)))} />
              </div>
            ))}
          </div>
          <form className="flex gap-2 mt-3" onSubmit={(e) => { e.preventDefault(); if (nc.trim()) { setCats([...cats, { name: nc.trim(), color: '#64748b', count: 0, rpm: false }]); setNc('') } }}>
            <Input placeholder="New category" value={nc} onChange={(e) => setNc(e.target.value)} /><Button type="submit" variant="secondary" icon={<Plus className="size-4" />}>Add</Button>
          </form>
        </Panel>
        <Panel>
          <PanelTitle>Health record settings</PanelTitle>
          <div className="space-y-4">
            <Toggle checked={rec.patientUpload} onChange={(patientUpload) => setRec({ ...rec, patientUpload })} label="Patients can upload documents" description="Reports, prescriptions and images from other facilities." />
            <Toggle checked={rec.aiExtract} onChange={(aiExtract) => setRec({ ...rec, aiExtract })} label={<span className="flex items-center gap-2">AI value extraction <Sparkles className="size-3.5 text-ai" /></span>} description="Extracted values need clinician review before filing." />
            <Toggle checked={rec.vitals} onChange={(vitals) => setRec({ ...rec, vitals })} label="Self-reported vitals" description="BP, weight, glucose logged from the patient app." />
            <Toggle checked={rec.familyAccess} onChange={(familyAccess) => setRec({ ...rec, familyAccess })} label="Family / proxy access" description="Guardians manage dependents' records." />
            <Field label="Release lab results to patients"><Select value={rec.releaseLabs} onChange={(e) => setRec({ ...rec, releaseLabs: e.target.value })}><option value="immediate">Immediately</option><option value="after-review">After clinician review</option><option value="72h">Automatically after 72 hours</option></Select></Field>
            <Field label="External sharing default"><Select value={rec.shareDefault} onChange={(e) => setRec({ ...rec, shareDefault: e.target.value })}><option value="ask">Ask patient each time</option><option value="treating">Allow treating facilities</option><option value="never">Never</option></Select></Field>
          </div>
        </Panel>
      </div>
    </>
  )
}

function Feedback() {
  const s = useSave('Feedback')
  const [v, setV] = useState({ after: true, delay: '2', nps: true, publicReviews: true, moderation: true, minRating: '3', alert: true, questions: ['How satisfied were you with your consultation?', 'How clear were the doctor\'s instructions?', 'How was the video / audio quality?'] })
  return (
    <>
      <SectionHead title="Feedback" subtitle="Collect post-visit ratings and NPS. Low scores alert the patient-experience team." s={s} values={v} />
      <div className="grid md:grid-cols-4 gap-3 mb-6">
        {[['4.8', 'Avg rating'], ['72', 'NPS'], ['38%', 'Response rate'], ['14', 'Open detractors']].map(([a, b]) => <div key={b} className="rounded-2xl border border-line p-4"><div className="text-2xl font-semibold tabular-nums">{a}</div><div className="text-[12.5px] text-muted">{b}</div></div>)}
      </div>
      <div className="grid xl:grid-cols-2 gap-5">
        <Panel>
          <PanelTitle>Collection</PanelTitle>
          <div className="space-y-4">
            <Toggle checked={v.after} onChange={(after) => setV({ ...v, after })} label="Request feedback after each visit" />
            <Field label="Send after"><Select value={v.delay} onChange={(e) => setV({ ...v, delay: e.target.value })}><option value="0">Immediately</option><option value="2">2 hours</option><option value="24">24 hours</option></Select></Field>
            <Toggle checked={v.nps} onChange={(nps) => setV({ ...v, nps })} label="Include NPS question" />
            <Toggle checked={v.alert} onChange={(alert) => setV({ ...v, alert })} label="Alert on low score" description="Rating ≤ 2 creates a support ticket for the concierge team." />
          </div>
        </Panel>
        <Panel>
          <PanelTitle>Public reviews</PanelTitle>
          <div className="space-y-4">
            <Toggle checked={v.publicReviews} onChange={(publicReviews) => setV({ ...v, publicReviews })} label="Show ratings on provider profiles" />
            <Toggle checked={v.moderation} onChange={(moderation) => setV({ ...v, moderation })} label="Moderate written reviews" description="PHI is auto-redacted before publishing." />
            <Field label="Minimum rating to auto-publish"><Select value={v.minRating} onChange={(e) => setV({ ...v, minRating: e.target.value })}>{['1', '2', '3', '4'].map((x) => <option key={x} value={x}>{x} stars and above</option>)}</Select></Field>
          </div>
        </Panel>
        <Panel className="xl:col-span-2">
          <PanelTitle hint="1–5 star questions shown after the visit" action={<Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setV({ ...v, questions: [...v.questions, 'New question'] })}>Add question</Button>}>Survey questions</PanelTitle>
          <div className="space-y-2">
            {v.questions.map((q, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="size-7 rounded-lg bg-stone-100 grid place-items-center text-[12px] font-semibold text-muted">{i + 1}</span>
                <Input value={q} onChange={(e) => setV({ ...v, questions: v.questions.map((x, j) => (j === i ? e.target.value : x)) })} />
                <span className="hidden sm:flex gap-0.5">{Array.from({ length: 5 }).map((_, k) => <Star key={k} className="size-4 text-amber-400 fill-amber-400" />)}</span>
                <button className="text-muted hover:text-rose-600 cursor-pointer" onClick={() => setV({ ...v, questions: v.questions.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></button>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </>
  )
}

function Plan() {
  const s = useSave('Plan & limits')
  const toast = useToast()
  useHospitalOps()
  const meters = [
    { label: 'Concurrent video sessions', used: 46, limit: 100, unit: '' , icon: <Video className="size-4" /> },
    { label: 'AI Scribe minutes (this month)', used: 38420, limit: 50000, unit: ' min', icon: <Sparkles className="size-4" /> },
    { label: 'Knowledge assistant queries', used: 6210, limit: 20000, unit: '', icon: <ClipboardList className="size-4" /> },
    { label: 'Staff seats', used: 298, limit: 350, unit: '', icon: <Users className="size-4" /> },
    { label: 'RPM devices connected', used: 1462, limit: 2500, unit: '', icon: <HeartPulse className="size-4" /> },
    { label: 'SMS credits', used: 48210, limit: 75000, unit: '', icon: <Smartphone className="size-4" /> },
  ]
  const [over, setOver] = useState(true)
  return (
    <>
      <SectionHead title="Plan & limits" subtitle="Your subscription, usage against limits, and overage behaviour." s={s} values={{ over }} />
      <div className="rounded-2xl bg-panel text-white p-6 grain relative overflow-hidden mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <div className="text-[12px] uppercase tracking-[0.14em] text-white/50 font-semibold">Current plan</div>
            <div className="font-display text-3xl font-semibold mt-1">Enterprise</div>
            <div className="text-white/60 text-sm mt-1">Annual contract · renews 1 Apr 2027 · 3 locations · dedicated success manager</div>
          </div>
          <div className="flex gap-6">
            <div><div className="text-2xl font-semibold tabular-nums">99.95%</div><div className="text-[12px] text-white/50">Uptime SLA</div></div>
            <div><div className="text-2xl font-semibold tabular-nums">24×7</div><div className="text-[12px] text-white/50">P1 support</div></div>
            <Button variant="secondary" onClick={() => toast.info('Your success manager, Priyanka R., will reach out within 1 business day')}>Contact account team</Button>
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        {meters.map((m) => {
          const pct = (m.used / m.limit) * 100
          return (
            <div key={m.label} className="rounded-2xl border border-line p-5">
              <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm font-medium"><span className="text-brand">{m.icon}</span>{m.label}</span><span className={cn('text-[12px] font-semibold tabular-nums', pct > 85 ? 'text-amber-700' : 'text-muted')}>{Math.round(pct)}%</span></div>
              <div className="mt-3 flex items-baseline gap-1.5"><span className="text-2xl font-semibold tabular-nums">{m.used.toLocaleString()}</span><span className="text-sm text-muted tabular-nums">/ {m.limit.toLocaleString()}{m.unit}</span></div>
              <Progress value={pct} className="mt-3" tone={m.label.startsWith('AI') ? 'ai' : pct > 85 ? 'warning' : 'brand'} />
            </div>
          )
        })}
      </div>
      <div className="mt-6 rounded-2xl border border-line overflow-hidden">
        <div className="px-5 py-4 bg-stone-50/70 border-b border-line flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-[15px]">Per-doctor plans & feature limits</h3>
            <p className="text-[12.5px] text-muted">Enable flagship capabilities (unlimited AI Scribe, 4-party Nurse video, Call-centre order queue & SOH spotlight) per clinician.</p>
          </div>
          <Badge tone="ai">Per-doctor entitlements</Badge>
        </div>
        <Table head={['Clinician', 'Department', 'Doctor tier', 'AI Scribe limit', 'Booking mode', 'Key unlocked features']}>
          {PROVIDERS.map((p) => {
            const r = getDoctorOpsRule(p.id)
            return (
              <tr key={p.id} className="hover:bg-stone-50/50">
                <Td><div className="flex items-center gap-2.5"><Avatar name={p.name} size={30} /><span className="font-medium whitespace-nowrap">{p.name}</span></div></Td>
                <Td className="text-muted whitespace-nowrap">{p.department}</Td>
                <Td>
                  <Select
                    value={r.seatTier}
                    onChange={async (e) => {
                      const next = e.target.value as DoctorSeatTier
                      await updateDoctorOpsRule(p.id, { seatTier: next }, true)
                      toast.success(`${p.name} moved to ${next} doctor tier`)
                    }}
                    className="!h-8 !w-38 text-[12.5px]"
                  >
                    <option value="Standard">Standard</option>
                    <option value="Pro Clinical">Pro Clinical</option>
                    <option value="Flagship VIP">Flagship VIP</option>
                  </Select>
                </Td>
                <Td className="tabular-nums whitespace-nowrap">{r.entitlements.aiScribeMinutesLimit === 'unlimited' ? 'Unlimited' : `${r.entitlements.aiScribeMinutesLimit.toLocaleString()} min`}</Td>
                <Td>{r.slotMode === 'order' ? <Badge tone="warning">Order (Call centre)</Badge> : <Badge tone="neutral">Direct slots</Badge>}</Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {r.entitlements.nurseAssistedVideo && <Badge tone="brand">4-party Nurse call</Badge>}
                    {r.entitlements.callCentrePriorityQueue && <Badge tone="info">Call-centre VIP desk</Badge>}
                    {r.entitlements.sohFeaturedSpotlight && <Badge tone="ai">SOH Spotlight</Badge>}
                    {!r.entitlements.nurseAssistedVideo && !r.entitlements.sohFeaturedSpotlight && <span className="text-[12px] text-muted">Core OPD & video</span>}
                  </div>
                </Td>
              </tr>
            )
          })}
        </Table>
      </div>

      <div className="mt-6 space-y-4">
        <Toggle checked={over} onChange={setOver} label="Allow overage billing" description="Usage beyond plan limits is billed at contract rates instead of being blocked. Video sessions are never interrupted mid-call." />
        <div className="flex items-center gap-2 text-[13px] text-muted"><Globe2 className="size-4" /> Billing contact: finance@meridianhospital.health · <Tag className="size-4" /> PO-2026-0418 · <KeyRound className="size-4" /> Contract ID ENT-MER-0091</div>
      </div>
    </>
  )
}
