import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  Bell, BookOpenText, CalendarDays, Check, CheckCircle2, Copy, ExternalLink, Eye, FileText, Globe, HeartPulse, Image, KeyRound, Languages, Loader2,
  Palette, Pill, Plus, RefreshCw, Search, ShieldCheck, Smartphone, Sparkles, Stethoscope, TriangleAlert, Video, Webhook, Code2, Ban, Pencil,
} from '../../components/icons'
import {
  Badge, Button, Card, CardHeader, Field, Input, Modal, PageHeader, Progress, Select, Skeleton, StatusBadge, Table, Tabs, Td, Textarea, ThemeChoice, Toggle,
} from '../../components/ui'
import { BrandMark } from '../../components/ConsoleShell'
import { SohLogoMark } from '../../components/HospitalLogo'
import { useAsync, useBrand, useToast } from '../../lib/hooks'
import { adminApi, BANNERS, BRAND_PRESETS, LANGUAGES, RATE_LIMITS, TRAFFIC, WEBHOOKS, WEBSITE_PAGES } from '../../lib/mock/admin'
import { ORG, PROVIDERS } from '../../lib/data'
import { api } from '../../lib/api'
import { getProviderPublicSettings, updateTenantPublicConfig, usePublicDirectory } from '../../lib/mock/publicDirectory'
import { ago, cn, fmtDate, inkOn } from '../../lib/utils'
import ContentTab from './branding/ContentTab'

type TabId = 'brand' | 'website' | 'content' | 'languages' | 'api'

export default function Branding() {
  const [tab, setTab] = useState<TabId>('brand')
  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Branding & website"
        subtitle="Your hospital's identity across the console, patient portal, mobile apps and public website — fully white-labelled."
        actions={<><Button variant="secondary" icon={<Smartphone className="size-4" />} onClick={() => setTab('brand')}>App preview</Button><Button variant="secondary" icon={<Globe className="size-4" />} onClick={() => setTab('website')}>Manage website</Button></>}
      />
      <Tabs<TabId> className="mb-6" value={tab} onChange={setTab} tabs={[
        { id: 'brand', label: 'White-label' },
        { id: 'website', label: 'Portal website' },
        { id: 'content', label: 'Content' },
        { id: 'languages', label: 'Languages', count: LANGUAGES.filter((l) => l.enabled).length },
        { id: 'api', label: 'API access' },
      ]} />
      {tab === 'brand' && <WhiteLabel />}
      {tab === 'website' && <Website />}
      {tab === 'content' && <ContentTab />}
      {tab === 'languages' && <LanguagesTab />}
      {tab === 'api' && <ApiAccess />}
    </div>
  )
}

// ---------------------------------------------------------------------------
// White-label
// ---------------------------------------------------------------------------
function WhiteLabel() {
  const { brand, setBrand } = useBrand()
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  const [domain, setDomain] = useState(brand.domain)
  const [verify, setVerify] = useState<'idle' | 'checking' | 'verified'>('verified')
  const [checkedAt, setCheckedAt] = useState(new Date(Date.now() - 3 * 3600000).toISOString())
  const isHex = /^#[0-9a-f]{6}$/i.test(brand.color)
  const [hexDraft, setHexDraft] = useState(brand.color)

  const runVerify = async () => {
    setVerify('checking')
    const r = await adminApi.verifyDomain(domain)
    setBrand({ domain })
    setCheckedAt(r.checkedAt)
    setVerify('verified')
    toast.success(`${domain} verified · SSL certificate issued`)
  }

  return (
    <div className="grid xl:grid-cols-[1fr_400px] gap-6 items-start">
      <div className="space-y-6 animate-fade-up">
        <Card>
          <CardHeader icon={<Palette />} title="Brand identity" subtitle="Changes apply instantly across the whole product — try a colour." action={<Badge tone="brand" dot>Live preview</Badge>} />
          <div className="px-5 pb-5 space-y-6">
            <div className="flex items-center gap-4 rounded-2xl bg-stone-50 border border-line p-4">
              <BrandMark size={52} />
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] font-semibold text-ink">{brand.name} · Vector Emblem</div>
                <div className="text-[12px] text-muted mt-0.5">
                  Scales across console, patient portal, invoices & mobile apps — recolours live with your brand swatch.
                </div>
              </div>
              <div className="hidden sm:flex items-center gap-2 pl-3 border-l border-line">
                <SohLogoMark size={34} />
                <div className="text-[11.5px] leading-tight">
                  <div className="font-semibold text-ink">SOH Network</div>
                  <div className="text-muted">Co-brand</div>
                </div>
              </div>
            </div>
            <div className="grid sm:grid-cols-[1fr_1fr_120px] gap-4">
              <Field label="Hospital name"><Input value={brand.name} onChange={(e) => setBrand({ name: e.target.value })} /></Field>
              <Field label="Short name" hint="Sidebar, app icon, SMS sender"><Input value={brand.short} onChange={(e) => setBrand({ short: e.target.value })} maxLength={18} /></Field>
              <Field label="Logo letter"><Input value={brand.logoText} onChange={(e) => setBrand({ logoText: e.target.value.slice(0, 2) || 'M' })} className="text-center font-display text-lg font-bold" /></Field>
            </div>
            <div>
              <div className="text-[13px] font-medium text-ink/80 mb-2">Brand colour</div>
              <div className="flex flex-wrap items-center gap-2.5">
                {BRAND_PRESETS.map((p) => (
                  <button key={p.color} title={p.name} onClick={() => { setBrand({ color: p.color }); setHexDraft(p.color) }}
                    className={cn('relative size-10 rounded-xl transition cursor-pointer hover:scale-105 ring-offset-2', brand.color.toLowerCase() === p.color && 'ring-2 ring-ink')}
                    style={{ background: p.color }}>
                    {brand.color.toLowerCase() === p.color && <Check className="size-4 absolute inset-0 m-auto" style={{ color: inkOn(p.color) }} />}
                  </button>
                ))}
                <div className="h-10 w-px bg-line mx-1" />
                <label className="relative size-10 rounded-xl overflow-hidden cursor-pointer ring-1 ring-line" title="Custom colour" style={{ background: 'conic-gradient(from 0deg, #f43f5e, #f59e0b, #84cc16, #06b6d4, #6366f1, #d946ef, #f43f5e)' }}>
                  <input type="color" value={isHex ? brand.color : '#0e7c86'} onChange={(e) => { setBrand({ color: e.target.value }); setHexDraft(e.target.value) }} className="absolute inset-0 opacity-0 cursor-pointer" />
                </label>
                <Input value={hexDraft} onChange={(e) => { setHexDraft(e.target.value); if (/^#[0-9a-f]{6}$/i.test(e.target.value)) setBrand({ color: e.target.value }) }} className="!w-28 font-mono uppercase" />
              </div>
              <div className="mt-4 grid grid-cols-6 gap-1.5 max-w-md">
                {['bg-brand-50', 'bg-brand-100', 'bg-brand-200', 'bg-brand-400', 'bg-brand', 'bg-brand-700'].map((c) => <div key={c} className={cn('h-8 rounded-lg', c)} />)}
              </div>
              <div className="flex flex-wrap gap-2 mt-4">
                <Button size="sm">Primary action</Button>
                <Button size="sm" variant="outline">Outline</Button>
                <Badge tone="brand" dot>Checked-in</Badge>
                <span className="inline-flex items-center h-8 px-3 rounded-lg bg-brand-50 text-brand-700 text-[13px] font-medium">Selected filter</span>
              </div>
            </div>
            <div className="pt-5 border-t border-line">
              <div className="text-[13px] font-medium text-ink/80">Appearance</div>
              <p className="text-[12.5px] text-muted mt-0.5 mb-3">Each user keeps their own choice on their device. Clinicians on night shifts and reading rooms usually prefer dark.</p>
              <ThemeChoice />
            </div>
            <div className="flex justify-between items-center pt-4 border-t border-line">
              <button className="text-[13px] text-muted hover:text-ink cursor-pointer" onClick={() => { setBrand({ name: ORG.name, short: ORG.short, color: ORG.brand, logoText: 'M' }); setHexDraft(ORG.brand); toast.info('Brand reset to Meridian defaults') }}>Reset to default</button>
              <Button loading={saving} onClick={async () => { setSaving(true); await api.saveSettings('Branding', brand); setSaving(false); toast.success('Brand published to portal, apps & emails') }}>Publish brand</Button>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader icon={<Globe />} title="Custom domain" subtitle="Patients reach your portal at your own domain with automatic SSL." action={verify === 'verified' ? <Badge tone="success" dot>Verified</Badge> : verify === 'checking' ? <Badge tone="info"><Loader2 className="size-3 animate-spin" /> Checking</Badge> : <Badge tone="warning" dot>Pending</Badge>} />
          <div className="px-5 pb-5">
            <div className="flex flex-col sm:flex-row gap-2">
              <Input icon={<Globe />} value={domain} onChange={(e) => { setDomain(e.target.value); setVerify('idle') }} className="flex-1 font-mono" />
              <Button variant="secondary" loading={verify === 'checking'} icon={<RefreshCw className="size-4" />} onClick={runVerify}>Verify DNS</Button>
            </div>
            <div className="mt-4 rounded-xl border border-line overflow-x-auto scroll-thin">
              <table className="w-full text-[13px] min-w-[520px]">
                <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-muted bg-stone-50/60 border-b border-line"><th className="px-3 py-2 font-medium">Type</th><th className="px-3 py-2 font-medium">Host</th><th className="px-3 py-2 font-medium">Value</th><th className="px-3 py-2 font-medium text-right">Status</th></tr></thead>
                <tbody className="divide-y divide-line font-mono">
                  {[['CNAME', domain.split('.')[0] || '@', 'edge.secondoption.health'], ['TXT', '_soh-verify', 'soh-site-verification=8f3a91c2e7'], ['CAA', '@', '0 issue "letsencrypt.org"']].map(([t, h, v]) => (
                    <tr key={t}>
                      <td className="px-3 py-2.5 font-semibold">{t}</td><td className="px-3 py-2.5">{h}</td><td className="px-3 py-2.5 text-muted truncate max-w-[220px]">{v}</td>
                      <td className="px-3 py-2.5 text-right font-sans">{verify === 'verified' ? <span className="inline-flex items-center gap-1 text-emerald-700 font-medium"><CheckCircle2 className="size-3.5" />Found</span> : verify === 'checking' ? <Loader2 className="size-3.5 animate-spin inline text-muted" /> : <span className="text-amber-700 font-medium">Not checked</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 text-[12.5px] text-muted flex flex-wrap gap-x-5 gap-y-1">
              <span className="flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-emerald-600" /> SSL: Let's Encrypt · auto-renews</span>
              <span>Last checked {ago(checkedAt)}</span>
            </div>
          </div>
        </Card>
      </div>

      <div className="xl:sticky xl:top-4 animate-fade-up">
        <PhonePreview />
        <div className="mt-4 flex justify-center gap-2">
          <Badge><Smartphone className="size-3" /> iOS & Android</Badge>
          <Badge tone="success" dot>Build 4.12 live</Badge>
        </div>
      </div>
    </div>
  )
}

function PhonePreview() {
  const { brand } = useBrand()
  return (
    <div className="mx-auto w-[300px] rounded-[44px] bg-panel p-3 shadow-pop ring-1 ring-black/10">
      <div className="relative rounded-[34px] overflow-hidden bg-canvas h-[600px] flex flex-col">
        <div className="absolute top-2 left-1/2 -translate-x-1/2 h-6 w-24 rounded-full bg-panel z-10" />
        <div className="bg-brand text-white px-5 pt-11 pb-6 relative overflow-hidden transition-colors duration-500">
          <div className="absolute -right-10 -top-10 size-40 rounded-full bg-white/10" />
          <div className="absolute -right-4 top-16 size-24 rounded-full bg-white/5" />
          <div className="flex items-center justify-between relative">
            <div className="flex items-center gap-2">
              <BrandMark size={30} className="ring-1 ring-white/25" />
              <span className="text-[13px] font-semibold">{brand.short}</span>
            </div>
            <Bell className="size-4" />
          </div>
          <div className="mt-5 relative">
            <div className="text-[12px] text-white/70">Namaste,</div>
            <div className="font-display text-[22px] font-semibold leading-tight">Rajesh</div>
          </div>
          <div className="mt-4 relative flex items-center gap-2 h-9 px-3 rounded-xl bg-white/15 text-[12px] text-white/80"><Search className="size-3.5" /> Search doctors, services</div>
        </div>
        <div className="flex-1 p-4 space-y-3 overflow-hidden">
          <div className="rounded-2xl bg-surface p-3.5 shadow-card border border-line">
            <div className="flex items-center justify-between"><span className="text-[10.5px] font-semibold uppercase tracking-wider text-brand">Next visit · Today</span><Badge tone="brand" className="!h-5 !text-[10px]">Video</Badge></div>
            <div className="mt-2 text-[13px] font-semibold">Dr. Ananya Sharma</div>
            <div className="text-[11.5px] text-muted">Cardiology · 10:30 AM</div>
            <div className="mt-3 h-8 rounded-lg bg-brand text-white text-[12px] font-semibold grid place-items-center">Join waiting room</div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[[<Stethoscope />, 'Doctors'], [<Video />, 'Consult'], [<FileText />, 'Records'], [<Pill />, 'Pharmacy']].map(([i, l], k) => (
              <div key={k} className="flex flex-col items-center gap-1.5">
                <span className="size-11 rounded-2xl bg-brand-50 text-brand grid place-items-center [&>svg]:size-[18px]">{i}</span>
                <span className="text-[10.5px] text-ink/75">{l}</span>
              </div>
            ))}
          </div>
          <div className="rounded-2xl bg-surface p-3.5 shadow-card border border-line">
            <div className="flex items-center gap-2"><HeartPulse className="size-4 text-brand" /><span className="text-[12px] font-semibold">Today's readings</span></div>
            <div className="grid grid-cols-3 gap-2 mt-2.5 text-center">
              {[['72.4', 'kg'], ['128/82', 'BP'], ['96%', 'SpO₂']].map(([v, l]) => <div key={l} className="rounded-lg bg-stone-50 py-1.5"><div className="text-[13px] font-semibold tabular-nums">{v}</div><div className="text-[10px] text-muted">{l}</div></div>)}
            </div>
          </div>
          <div className="rounded-2xl ai-border p-3 flex gap-2.5 items-start">
            <Sparkles className="size-4 text-ai shrink-0 mt-0.5" />
            <div className="text-[11.5px] text-ink/75 leading-snug">Check your symptoms with AI — for guidance only, not a diagnosis.</div>
          </div>
        </div>
        <div className="h-14 bg-surface border-t border-line grid grid-cols-4 text-[10px]">
          {[[<HeartPulse />, 'Home'], [<CalendarDays />, 'Visits'], [<FileText />, 'Records'], [<Bell />, 'Inbox']].map(([i, l], k) => (
            <div key={k} className={cn('flex flex-col items-center justify-center gap-0.5 [&>svg]:size-4', k === 0 ? 'text-brand font-semibold' : 'text-muted')}>{i}{l}</div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Website
// ---------------------------------------------------------------------------
const tooltipBox = ({ active, payload, label }: { active?: boolean; payload?: { value: number; name: string; color: string }[]; label?: string }) =>
  active && payload?.length ? (
    <div className="rounded-xl bg-surface shadow-pop border border-line px-3 py-2 text-[12px]">
      <div className="font-semibold mb-1">{label}</div>
      {payload.map((p) => <div key={p.name} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: p.color }} />{p.name}: <span className="font-semibold tabular-nums">{p.value.toLocaleString()}</span></div>)}
    </div>
  ) : null

function Website() {
  const nav = useNavigate()
  const toast = useToast()
  const { brand } = useBrand()
  const pubStore = usePublicDirectory()
  const tc = pubStore.tenantConfig
  const publicCount = PROVIDERS.filter((p) => getProviderPublicSettings(p.id).isPublic).length
  const [pages, setPages] = useState(WEBSITE_PAGES)
  const [busy, setBusy] = useState<string | null>(null)
  const [banners, setBanners] = useState(BANNERS)
  const [bannerIdx, setBannerIdx] = useState(0)
  const [seo, setSeo] = useState({ title: `${brand.short} Hospital — Book doctors, video consults & lab tests`, description: 'Consult top specialists in person or by video, manage prescriptions and lab reports, and monitor your health at home — all in one place.' })
  const [ids, setIds] = useState({ ga4: 'G-8KQ2M4XH1Z', meta: '738102944613027', gtm: '' })
  const [saving, setSaving] = useState(false)
  const b = banners[bannerIdx]
  const totalV = TRAFFIC.reduce((a, t) => a + t.visitors, 0)
  const totalB = TRAFFIC.reduce((a, t) => a + t.bookings, 0)

  return (
    <div className="grid xl:grid-cols-2 gap-6 animate-fade-up">
      <Card className="xl:col-span-2">
        <CardHeader
          icon={<Globe />}
          title="Public guest directory & SaaS discovery"
          subtitle={`${publicCount} of ${PROVIDERS.length} clinicians currently set to public · manage individual profiles in Team & providers`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => nav('/app/team')}>Manage clinicians</Button>
              <Button size="sm" icon={<ExternalLink className="size-3.5" />} onClick={() => nav('/doctors?scope=tenant')}>
                Open {brand.short} directory
              </Button>
            </div>
          }
        />
        <div className="px-5 pb-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-line pt-4">
          <div className="rounded-xl bg-stone-50 border border-line p-3.5">
            <Toggle
              checked={tc.publicDirectoryEnabled}
              onChange={async (v) => {
                await updateTenantPublicConfig({ publicDirectoryEnabled: v }, true)
                toast.success(v ? 'Public doctor directory enabled' : 'Public doctor directory paused')
              }}
              label="Public doctor directory"
              description={`Expose /doctors on ${brand.domain}`}
            />
          </div>
          <div className="rounded-xl bg-stone-50 border border-line p-3.5">
            <Toggle
              checked={tc.sohMarketplaceSyndication}
              onChange={async (v) => {
                await updateTenantPublicConfig({ sohMarketplaceSyndication: v }, true)
                toast.success(v ? 'Syndicated to Second Option Health network' : 'Removed from SOH network search')
              }}
              label="SOH SaaS marketplace"
              description="List public doctors in network-wide search"
            />
          </div>
          <div className="rounded-xl bg-stone-50 border border-line p-3.5">
            <Toggle
              checked={tc.allowGuestBooking}
              onChange={async (v) => {
                await updateTenantPublicConfig({ allowGuestBooking: v }, true)
                toast.success(v ? 'Guest SMS-OTP booking enabled' : 'Guest booking requires account sign-in')
              }}
              label="Guest self-booking"
              description="Book open slots via SMS OTP without login"
            />
          </div>
          <div className="rounded-xl bg-stone-50 border border-line p-3.5">
            <Toggle
              checked={tc.showFeesPublicly}
              onChange={async (v) => {
                await updateTenantPublicConfig({ showFeesPublicly: v }, true)
                toast.success(v ? 'Consultation fees visible publicly' : 'Fees hidden until patient sign-in')
              }}
              label="Public fee display"
              description="Show consultation fees to guest visitors"
            />
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader icon={<FileText />} title="Pages" subtitle={`${pages.filter((p) => p.status === 'published').length} published on ${brand.domain}`} />
        <div className="divide-y divide-line border-t border-line">
          {pages.map((p) => (
            <div key={p.id} className="flex items-center gap-3 px-5 py-3.5 hover:bg-stone-50/60">
              <span className="size-9 rounded-lg bg-stone-100 grid place-items-center text-ink/70"><FileText className="size-4" /></span>
              <div className="flex-1 min-w-0"><div className="font-medium text-sm">{p.title}</div><div className="text-[12px] text-muted font-mono truncate">{p.path} · edited {ago(p.updated)}</div></div>
              <span className="hidden sm:block text-[12.5px] text-muted tabular-nums w-20 text-right">{p.views ? `${(p.views / 1000).toFixed(1)}k views` : '—'}</span>
              {p.status === 'published' ? <Badge tone="success" dot>Published</Badge> : <Badge tone="warning" dot>Draft</Badge>}
              {p.status === 'draft' ? (
                <Button size="sm" loading={busy === p.id} onClick={async () => { setBusy(p.id); await adminApi.publishPage(p.id); setPages(pages.map((x) => (x.id === p.id ? { ...x, status: 'published', updated: new Date().toISOString() } : x))); setBusy(null); toast.success(`${p.title} published`) }}>Publish</Button>
              ) : (
                <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => toast.info(`Opening ${p.title} in the page builder`)}>Edit</Button>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader icon={<Image />} title="Homepage banners" subtitle="Rotating hero banners with scheduling" action={<Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => { setBanners([...banners, { id: 'bn' + Date.now(), title: 'New banner headline', cta: 'Learn more', active: false, from: 'Today', to: '', tone: 'brand' }]); setBannerIdx(banners.length) }}>New</Button>} />
        <div className="px-5 pb-5">
          <div className={cn('relative rounded-2xl p-6 h-40 overflow-hidden text-white flex flex-col justify-end transition-colors', b.tone === 'brand' ? 'bg-brand' : b.tone === 'ai' ? 'ai-gradient' : 'bg-amber-600')}>
            <div className="absolute -right-8 -top-8 size-40 rounded-full bg-white/10" />
            <div className="absolute right-16 -bottom-10 size-32 rounded-full bg-white/10" />
            <div className="relative text-[10.5px] uppercase tracking-wider text-white/70 font-semibold">{brand.short}</div>
            <div className="relative font-display text-xl font-semibold leading-tight max-w-md">{b.title}</div>
            <span className="relative mt-3 self-start h-8 px-3 rounded-lg bg-surface text-ink text-[12.5px] font-semibold grid place-items-center">{b.cta}</span>
          </div>
          <div className="mt-3 grid sm:grid-cols-2 gap-3">
            <Field label="Headline" className="sm:col-span-2"><Input value={b.title} onChange={(e) => setBanners(banners.map((x, i) => (i === bannerIdx ? { ...x, title: e.target.value } : x)))} /></Field>
            <Field label="Button label"><Input value={b.cta} onChange={(e) => setBanners(banners.map((x, i) => (i === bannerIdx ? { ...x, cta: e.target.value } : x)))} /></Field>
            <Field label="Style"><Select value={b.tone} onChange={(e) => setBanners(banners.map((x, i) => (i === bannerIdx ? { ...x, tone: e.target.value as typeof b.tone } : x)))}><option value="brand">Brand</option><option value="ai">Gradient</option><option value="amber">Seasonal</option></Select></Field>
          </div>
          <div className="mt-4 space-y-2">
            {banners.map((x, i) => (
              <div key={x.id} onClick={() => setBannerIdx(i)} className={cn('flex items-center gap-3 px-3 py-2 rounded-xl border cursor-pointer transition', i === bannerIdx ? 'border-brand-200 bg-brand-50/50' : 'border-line hover:bg-stone-50')}>
                <span className={cn('size-2.5 rounded-full shrink-0', x.tone === 'brand' ? 'bg-brand' : x.tone === 'ai' ? 'bg-ai' : 'bg-amber-500')} />
                <span className="flex-1 text-[13px] truncate">{x.title}</span>
                <span className="text-[11.5px] text-muted hidden sm:inline">{x.from}{x.to && ` – ${x.to}`}</span>
                <span onClick={(e) => e.stopPropagation()}><Toggle checked={x.active} onChange={(active) => setBanners(banners.map((y, j) => (j === i ? { ...y, active } : y)))} /></span>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader icon={<Search />} title="SEO & social sharing" subtitle="How your portal appears in search and when shared" />
        <div className="px-5 pb-5 space-y-4">
          <Field label="Meta title" hint={<span className={cn(seo.title.length > 60 && 'text-amber-700')}>{seo.title.length}/60 characters</span>}><Input value={seo.title} onChange={(e) => setSeo({ ...seo, title: e.target.value })} /></Field>
          <Field label="Meta description" hint={<span className={cn(seo.description.length > 160 && 'text-amber-700')}>{seo.description.length}/160 characters</span>}><Textarea value={seo.description} onChange={(e) => setSeo({ ...seo, description: e.target.value })} className="min-h-[72px]" /></Field>
          <div className="rounded-xl border border-line p-4">
            <div className="text-[11px] uppercase tracking-wider text-muted font-semibold mb-2">Google preview</div>
            <div className="text-[12px] text-ink/70">https://{brand.domain}</div>
            <div className="text-[17px] text-[var(--serp-link)] leading-snug truncate">{seo.title}</div>
            <div className="text-[13px] text-ink/70 line-clamp-2">{seo.description}</div>
          </div>
          <div className="rounded-xl border border-line overflow-hidden">
            <div className="h-28 bg-brand relative overflow-hidden grid place-items-center">
              <div className="absolute -left-10 -bottom-10 size-40 rounded-full bg-white/10" />
              <div className="flex items-center gap-3 text-white relative"><span className="size-12 rounded-xl bg-white/20 grid place-items-center font-display text-2xl font-bold">{brand.logoText}</span><span className="font-display text-2xl font-semibold">{brand.short}</span></div>
            </div>
            <div className="p-3 bg-stone-50">
              <div className="text-[11px] uppercase text-muted">{brand.domain}</div>
              <div className="text-[14px] font-semibold truncate">{seo.title}</div>
              <div className="text-[12.5px] text-muted line-clamp-1">{seo.description}</div>
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader icon={<Code2 />} title="Analytics & traffic" subtitle="Last 14 days on your portal" />
        <div className="px-5">
          <div className="flex gap-6 mb-3">
            <div><div className="text-2xl font-semibold tabular-nums">{totalV.toLocaleString()}</div><div className="text-[12px] text-muted flex items-center gap-1.5"><span className="size-2 rounded-full bg-brand" />Visitors</div></div>
            <div><div className="text-2xl font-semibold tabular-nums">{totalB.toLocaleString()}</div><div className="text-[12px] text-muted flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#6d5dfc]" />Bookings</div></div>
            <div><div className="text-2xl font-semibold tabular-nums">{((totalB / totalV) * 100).toFixed(1)}%</div><div className="text-[12px] text-muted">Conversion</div></div>
          </div>
          <div className="h-44 -mx-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={TRAFFIC} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="tv" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--brand)" stopOpacity={0.25} /><stop offset="100%" stopColor="var(--brand)" stopOpacity={0} /></linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} interval={3} />
                <YAxis tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                <Tooltip content={(p) => tooltipBox(p as unknown as Parameters<typeof tooltipBox>[0])} />
                <Area type="monotone" dataKey="visitors" name="Visitors" stroke="var(--brand)" strokeWidth={2} fill="url(#tv)" />
                <Area type="monotone" dataKey="bookings" name="Bookings" stroke="#6d5dfc" strokeWidth={2} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="p-5 grid sm:grid-cols-3 gap-3 border-t border-line mt-3">
          <Field label="GA4 measurement ID"><Input value={ids.ga4} onChange={(e) => setIds({ ...ids, ga4: e.target.value })} className="font-mono text-[13px]" /></Field>
          <Field label="Meta pixel ID"><Input value={ids.meta} onChange={(e) => setIds({ ...ids, meta: e.target.value })} className="font-mono text-[13px]" /></Field>
          <Field label="GTM container"><Input value={ids.gtm} placeholder="GTM-XXXXXXX" onChange={(e) => setIds({ ...ids, gtm: e.target.value })} className="font-mono text-[13px]" /></Field>
          <p className="sm:col-span-2 text-[12px] text-muted flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-emerald-600 shrink-0" /> Tracking is never loaded on authenticated pages containing PHI.</p>
          <div className="flex justify-end"><Button size="sm" loading={saving} onClick={async () => { setSaving(true); await api.saveSettings('Website', { seo, ids, banners }); setSaving(false); toast.success('Website settings published') }}>Save website</Button></div>
        </div>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Languages
// ---------------------------------------------------------------------------
function LanguagesTab() {
  const toast = useToast()
  const [langs, setLangs] = useState(LANGUAGES)
  const [busy, setBusy] = useState<string | null>(null)
  return (
    <Card className="animate-fade-up overflow-hidden">
      <CardHeader icon={<Languages />} title="Multi-language" subtitle="Portal, mobile apps, notifications and AI patient tools. Clinical content is translated by certified medical translators." action={<Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => toast.info('Request sent for Urdu & Marathi translation packs')}>Request language</Button>} />
      <div className="divide-y divide-line border-t border-line">
        {langs.map((l, i) => (
          <div key={l.code} className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 px-5 py-4">
            <div className="flex items-center gap-3 sm:w-64">
              <span className="size-10 rounded-xl bg-stone-100 grid place-items-center text-[12px] font-bold uppercase text-ink/70">{l.code}</span>
              <div><div className="font-medium text-sm flex items-center gap-2">{l.name}{l.default && <Badge tone="dark" className="!h-5 !text-[10.5px]">Default</Badge>}</div><div className="text-[13px] text-muted">{l.native}</div></div>
            </div>
            <div className="flex-1 flex items-center gap-3">
              <Progress value={l.completion} tone={l.completion === 100 ? 'success' : l.completion > 85 ? 'brand' : 'warning'} className="flex-1" />
              <span className="text-[13px] font-semibold tabular-nums w-11 text-right">{l.completion}%</span>
            </div>
            <div className="flex items-center gap-3">
              {l.completion < 100 && <Button size="sm" variant="ghost" loading={busy === l.code} icon={<Sparkles className="size-3.5 text-ai" />} onClick={async () => { setBusy(l.code); await new Promise((r) => setTimeout(r, 1800)); setLangs(langs.map((x) => (x.code === l.code ? { ...x, completion: Math.min(100, x.completion + Math.round((100 - x.completion) * 0.8)) } : x))); setBusy(null); toast.ai(`AI drafted ${l.name} strings — queued for human translator review`) }}>AI fill gaps</Button>}
              <Toggle checked={l.enabled} onChange={(enabled) => { if (l.default) return toast.info('The default language cannot be disabled'); setLangs(langs.map((x, j) => (j === i ? { ...x, enabled } : x))) }} />
            </div>
          </div>
        ))}
      </div>
      <div className="px-5 py-3.5 border-t border-line text-[12.5px] text-muted flex items-center gap-1.5"><TriangleAlert className="size-3.5 text-amber-600" /> Languages below 90% fall back to English for missing strings.</div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// API access
// ---------------------------------------------------------------------------
function ApiAccess() {
  const toast = useToast()
  const keys = useAsync(() => adminApi.apiKeys())
  const [createOpen, setCreateOpen] = useState(false)
  const [nk, setNk] = useState({ name: '', scope: 'Read only' })
  const [creating, setCreating] = useState(false)
  const [secret, setSecret] = useState<string | null>(null)
  const [revoke, setRevoke] = useState<{ id: string; name: string } | null>(null)
  const [revoking, setRevoking] = useState(false)
  const [testing, setTesting] = useState<string | null>(null)

  return (
    <div className="space-y-6 animate-fade-up">
      <Card className="overflow-hidden">
        <CardHeader icon={<KeyRound />} title="API keys" subtitle="Server-to-server access to the FHIR R4 & REST APIs. Keys are shown once at creation." action={<div className="flex gap-2"><Button size="sm" variant="ghost" icon={<BookOpenText className="size-4" />} onClick={() => toast.info('Developer portal: developers.' + (location.hostname === '127.0.0.1' ? 'meridianhospital.health' : location.hostname) + ' — OpenAPI 3.1 & FHIR R4 reference')}>API docs</Button><Button size="sm" icon={<Plus className="size-4" />} onClick={() => { setNk({ name: '', scope: 'Read only' }); setSecret(null); setCreateOpen(true) }}>Create key</Button></div>} />
        {keys.loading || !keys.data ? <div className="p-5 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div> : (
          <Table head={['Name', 'Key', 'Scope', 'Created', 'Last used', 'Status', '']}>
            {keys.data.map((k) => (
              <tr key={k.id} className={cn(k.status === 'revoked' && 'opacity-55')}>
                <Td className="font-medium whitespace-nowrap">{k.name}</Td>
                <Td><code className="text-[12.5px] font-mono px-2 py-1 rounded-md bg-stone-100">{k.prefix}••••••••{k.last4}</code></Td>
                <Td><Badge>{k.scope}</Badge></Td>
                <Td className="text-muted whitespace-nowrap">{fmtDate(k.created)}</Td>
                <Td className="text-muted whitespace-nowrap">{k.lastUsed ? ago(k.lastUsed) : 'Never'}</Td>
                <Td><StatusBadge status={k.status === 'revoked' ? 'disabled' : 'active'} /></Td>
                <Td className="text-right">{k.status === 'active' && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" icon={<Ban className="size-3.5" />} onClick={() => setRevoke({ id: k.id, name: k.name })}>Revoke</Button>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <div className="grid xl:grid-cols-2 gap-6">
        <Card className="overflow-hidden">
          <CardHeader icon={<Webhook />} title="Webhooks" subtitle="Signed with HMAC-SHA256 · retries with exponential back-off" />
          <div className="divide-y divide-line border-t border-line">
            {WEBHOOKS.map((w) => (
              <div key={w.id} className="px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className={cn('size-2 rounded-full', w.status === 'healthy' ? 'bg-emerald-500' : 'bg-amber-500')} />
                  <code className="flex-1 text-[12.5px] font-mono truncate">{w.url}</code>
                  <Button size="sm" variant="ghost" loading={testing === w.id} onClick={async () => { setTesting(w.id); const r = await adminApi.testWebhook(w.url); setTesting(null); toast.success(`Test event delivered · HTTP ${r.status} in ${r.ms} ms`) }}>Send test</Button>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2 pl-5">{w.events.map((e) => <span key={e} className="text-[11.5px] font-mono px-1.5 py-0.5 rounded bg-stone-100 text-ink/70">{e}</span>)}<span className="text-[11.5px] text-muted ml-auto tabular-nums">{w.success}% success (7d)</span></div>
              </div>
            ))}
          </div>
        </Card>
        <Card className="overflow-hidden">
          <CardHeader icon={<RefreshCw />} title="Rate limits" subtitle="Per API key · 429 returned with Retry-After when exceeded" />
          <Table head={['Plan', 'Req / min', 'Burst', 'Daily', 'Webhooks']}>
            {RATE_LIMITS.map((r) => (
              <tr key={r.plan} className={cn(r.current && 'bg-brand-50/50')}>
                <Td className="font-medium">{r.plan} {r.current && <Badge tone="brand" className="ml-1.5">Your plan</Badge>}</Td>
                <Td className="tabular-nums">{r.rpm.toLocaleString()}</Td>
                <Td className="tabular-nums">{r.burst.toLocaleString()}</Td>
                <Td className="tabular-nums">{r.daily}</Td>
                <Td className="tabular-nums">{r.webhooks}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title={secret ? 'Your new API key' : 'Create API key'} subtitle={secret ? 'Copy it now — for security, it will never be shown again.' : 'Keys inherit your organisation\'s data-residency and audit policies.'}
        footer={secret ? <Button onClick={() => setCreateOpen(false)}>I've stored it safely</Button> : <><Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button><Button loading={creating} onClick={async () => {
          if (!nk.name.trim()) return toast.error('Give the key a descriptive name')
          setCreating(true)
          const r = await adminApi.createApiKey(nk.name, nk.scope)
          setCreating(false)
          setSecret(r.secret)
          keys.reload()
        }}>Create key</Button></>}>
        {secret ? (
          <div>
            <div className="flex items-center gap-2 p-3 rounded-xl bg-panel text-white">
              <code className="flex-1 font-mono text-[13px] break-all">{secret}</code>
              <Button size="sm" variant="secondary" icon={<Copy className="size-3.5" />} onClick={() => { navigator.clipboard?.writeText(secret).catch(() => {}); toast.success('API key copied to clipboard') }}>Copy</Button>
            </div>
            <p className="mt-3 text-[13px] text-amber-800 bg-amber-50 rounded-xl p-3 ring-1 ring-inset ring-amber-200 flex gap-2"><TriangleAlert className="size-4 shrink-0 mt-0.5" /> Store this key in your secrets manager. Anyone with it can access data within its scope.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <Field label="Key name"><Input autoFocus placeholder="e.g. PACS image sync" value={nk.name} onChange={(e) => setNk({ ...nk, name: e.target.value })} /></Field>
            <Field label="Scope"><Select value={nk.scope} onChange={(e) => setNk({ ...nk, scope: e.target.value })}><option>Read only</option><option>Read & write</option><option>Write: results</option><option>Appointments only</option></Select></Field>
          </div>
        )}
      </Modal>

      <Modal open={!!revoke} onClose={() => setRevoke(null)} size="sm" title="Revoke API key?" subtitle={`"${revoke?.name}" will stop working immediately. Integrations using it will receive 401 errors.`}
        footer={<><Button variant="ghost" onClick={() => setRevoke(null)}>Cancel</Button><Button variant="danger" loading={revoking} onClick={async () => { if (!revoke) return; setRevoking(true); keys.setData(await adminApi.revokeApiKey(revoke.id)); setRevoking(false); toast.success(`${revoke.name} revoked`); setRevoke(null) }}>Revoke key</Button></>}>
        <p className="text-sm text-muted">This action is recorded in the audit log and cannot be undone.</p>
      </Modal>
    </div>
  )
}

