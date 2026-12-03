import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  AlertTriangle, ArrowRight, Building2, CheckCircle2, Circle, CloudCog, Copy, Database, Download, FileText, Globe2, HardDrive, KeyRound, Layers, Lock, Mail, MessageCircle,
  Mic, Pause, Phone, Play, Plus, Receipt, Search, Send, ShieldCheck, Smartphone, Users, Video,
} from '../../../components/icons'
import {
  Badge, Button, Card, CardHeader, Checkbox, Drawer, EmptyState, Field, Input, Modal, PageHeader, PhaseBadge, Progress, Select, Skeleton, Spinner, Table, Tabs, Td, Textarea, Toggle,
} from '../../../components/ui'
import { OPERATOR, VENDOR, useAsync, useSession, useToast } from '../../../lib/hooks'
import { cn, fmtDate } from '../../../lib/utils'
import * as P from '../../../lib/mock/platform'
import { AXIS, C2, GRID, HealthPill, KV, Meter, NoPhiNote, TenantCell, TenantMark, TypedConfirm, chartTip, downloadCsv } from './kit'
import { Mounted } from '../../../components/motion'

const COUNTRIES = ['Nepal', 'India', 'Bangladesh', 'UAE']
const useIsOperator = () => useSession().role === 'operator'
type Tab = 'overview' | 'licences' | 'modules' | 'residency' | 'billing' | 'contacts'

export default function Tenants() {
  const toast = useToast()
  const nav = useNavigate()
  const operator = useIsOperator()
  const [sp, setSp] = useSearchParams()
  const list = useAsync(() => P.tenants())
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [region, setRegion] = useState('all')
  const [plan, setPlan] = useState('all')
  const [country, setCountry] = useState('all')
  const openId = sp.get('t')
  const wizard = sp.get('new') === '1'

  const rows = useMemo(() => (list.data ?? []).filter((t) =>
    (status === 'all' || t.status === status) && (region === 'all' || t.region === region) && (plan === 'all' || t.plan === plan) && (country === 'all' || t.country === country) &&
    (!q || `${t.name} ${t.city} ${t.subdomain} ${t.customDomain ?? ''} ${t.csm}`.toLowerCase().includes(q.toLowerCase()))), [list.data, q, status, region, plan, country])
  const counts = useMemo(() => ({ all: list.data?.length ?? 0, live: list.data?.filter((t) => t.status === 'live').length ?? 0, pilot: list.data?.filter((t) => t.status === 'pilot').length ?? 0, onboarding: list.data?.filter((t) => t.status === 'onboarding').length ?? 0, suspended: list.data?.filter((t) => t.status === 'suspended').length ?? 0 }), [list.data])
  const tenant = list.data?.find((t) => t.id === openId)

  const setParam = (k: string, v: string | null) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }) }
  const exportCsv = () => {
    const date = new Date().toISOString().slice(0, 10)
    if (operator) downloadCsv(`soh-hospitals-${date}.csv`, ['hospital', 'city', 'country', 'status', 'plan', 'seats_used', 'seats_purchased', 'contract_value_usd', 'contract_value_local', 'health', 'renewal', 'csm'],
      rows.map((t) => { const s = P.seatsOf(t); return [t.name, t.city, t.country, t.status, t.plan, s.used, s.purchased, P.arrOf(t), P.local(t, P.arrOf(t)), t.health, t.renewal.slice(0, 10), t.csm] }))
    else downloadCsv(`arclight-tenants-${date}.csv`, ['tenant', 'subdomain', 'status', 'region', 'db', 'keys', 'version', 'pinned', 'p95_ms', 'uptime30', 'storage_gb', 'health'],
      rows.map((t) => [t.name, t.subdomain, t.status, t.region, t.db, t.keys, t.version, t.pinned?.version ?? '', t.p95, t.uptime30, t.storage.used, t.health]))
    toast.success(`Exported ${rows.length} hospitals (aggregates only)`)
  }

  return (
    <>
      {operator
        ? <PageHeader eyebrow={`${OPERATOR.name} · Hospital network`} title="Hospitals" subtitle="Contracts, plans and licences, modules, billing and contacts for every hospital we run on the platform."
            actions={<><Button variant="secondary" icon={<Download className="size-4" />} onClick={exportCsv} disabled={!list.data}>Export</Button><Button variant="secondary" onClick={() => nav('/app/onboarding')}>Onboarding pipeline</Button><Button icon={<Plus className="size-4" />} onClick={() => setParam('new', '1')}>Provision new hospital</Button></>} />
        : <PageHeader eyebrow={`${VENDOR.name} · Hosted tenants`} title="Hospital tenants" subtitle={`Technical view of every hospital ${OPERATOR.name} runs on the platform: environment, region, database, version and resource usage.`}
            actions={<Button variant="secondary" icon={<Download className="size-4" />} onClick={exportCsv} disabled={!list.data}>Export</Button>} />}
      {!operator && <div className="mb-4 flex items-start gap-2.5 rounded-xl bg-sky-50 ring-1 ring-inset ring-sky-200 p-3.5 text-[13px] text-sky-900 animate-fade-up"><Lock className="size-4 mt-0.5 shrink-0" /><span>Read-only for {VENDOR.short}. Plans, licences, modules, billing, provisioning and suspension are managed by {OPERATOR.name}; changes reach you as tickets or support-access requests.</span></div>}

      <Card className="animate-fade-up">
        <div className="p-4 md:p-5 border-b border-line space-y-3">
          <Tabs value={status} onChange={setStatus} tabs={[{ id: 'all', label: 'All', count: counts.all }, { id: 'live', label: 'Live', count: counts.live }, { id: 'pilot', label: 'Pilot', count: counts.pilot }, { id: 'onboarding', label: 'Onboarding', count: counts.onboarding }, { id: 'suspended', label: 'Suspended', count: counts.suspended }]} className="-mt-1" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_180px_160px_160px] gap-2.5">
            <Input icon={<Search />} placeholder="Search name, city, domain or CSM" value={q} onChange={(e) => setQ(e.target.value)} />
            <Select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Region"><option value="all">All regions</option>{P.REGIONS.map((r) => <option key={r.id} value={r.id}>{r.id} · {r.city}</option>)}</Select>
            <Select value={plan} onChange={(e) => setPlan(e.target.value)} aria-label="Plan"><option value="all">All plans</option>{['Starter', 'Professional', 'Enterprise'].map((p) => <option key={p}>{p}</option>)}</Select>
            <Select value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Country"><option value="all">All countries</option>{COUNTRIES.map((c) => <option key={c}>{c}</option>)}</Select>
          </div>
        </div>
        {list.loading ? <div className="p-5 space-y-3">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div> : rows.length === 0 ? (
          <EmptyState icon={<Building2 />} title="No tenants match" body="Try clearing a filter or searching by subdomain." action={<Button variant="secondary" onClick={() => { setQ(''); setStatus('all'); setRegion('all'); setPlan('all'); setCountry('all') }}>Clear filters</Button>} />
        ) : (
          <Table head={operator ? ['Hospital', 'Status', 'Plan', 'Licences used', 'Contract value / yr', 'Health', 'SOH owner', 'Renewal', ''] : ['Hospital', 'Status', 'Region · DB', 'Version', 'Health', 'p95', 'Uptime 30 d', 'Storage', 'Seats in use', '']}>
            {rows.map((t) => {
              if (!operator) return (
                <tr key={t.id} className="hover:bg-stone-50/70 cursor-pointer" onClick={() => setParam('t', t.id)}>
                  <Td className="min-w-[240px]"><TenantCell id={t.id} sub={`${t.subdomain}.secondoption.health`} /></Td>
                  <Td><StatusPill t={t} /></Td>
                  <Td className="whitespace-nowrap"><span className="font-mono text-[12px]">{t.region}</span><div className="text-[11px] text-muted">{t.db === 'dedicated' ? 'Dedicated · BYOK' : 'Shared · KMS'}</div></Td>
                  <Td className="whitespace-nowrap font-mono text-[12px]">{t.version}{t.pinned && <Lock className="inline size-3 ml-1 text-amber-600" />}</Td>
                  <Td><HealthPill v={t.health} /></Td>
                  <Td className={cn('tabular-nums whitespace-nowrap', t.p95 > 300 && 'text-amber-700 font-semibold')}>{t.p95 ? `${t.p95} ms` : '—'}</Td>
                  <Td className="tabular-nums">{t.status === 'live' ? `${t.uptime30.toFixed(2)}%` : '—'}</Td>
                  <Td className="min-w-[130px]"><div className="flex items-center gap-2"><Meter used={t.storage.used} ent={t.storage.ent} className="w-14" /><span className="text-[12.5px] tabular-nums">{P.num(t.storage.used)} GB</span></div></Td>
                  <Td className="tabular-nums">{P.seatsOf(t).used}</Td>
                  <Td><ArrowRight className="size-4 text-stone-400" /></Td>
                </tr>
              )
              const s = P.seatsOf(t)
              const over = t.seats.some((x) => x.used > x.purchased)
              return (
                <tr key={t.id} className="hover:bg-stone-50/70 cursor-pointer" onClick={() => setParam('t', t.id)}>
                  <Td className="min-w-[240px]"><TenantCell id={t.id} sub={`${t.kind} · ${t.city}, ${t.country}`} /></Td>
                  <Td><StatusPill t={t} /></Td>
                  <Td><Badge tone={t.plan === 'Enterprise' ? 'dark' : t.plan === 'Professional' ? 'brand' : 'neutral'}>{t.plan}</Badge></Td>
                  <Td className="min-w-[130px]"><div className="flex items-center gap-2"><Meter used={s.used} ent={s.purchased} className="w-14" /><span className={cn('text-[12.5px] tabular-nums', over && 'text-rose-600 font-semibold')}>{s.used}/{s.purchased}</span></div>{over && <div className="text-[11px] text-rose-600">Overage</div>}</Td>
                  <Td className="tabular-nums whitespace-nowrap">{t.status === 'pilot' ? <span className="text-muted">Free pilot</span> : <>{P.local(t, P.arrOf(t))}<div className="text-[11px] text-muted">{P.usd(P.arrOf(t))}</div></>}</Td>
                  <Td><HealthPill v={t.health} /></Td>
                  <Td className="whitespace-nowrap text-[12.5px]">{t.csm}</Td>
                  <Td className="whitespace-nowrap text-[12.5px] tabular-nums"><span className={cn(P.daysUntil(t.renewal) <= 30 && 'text-amber-700 font-semibold')}>{fmtDate(t.renewal, { day: 'numeric', month: 'short', year: 'numeric' })}</span><div className="text-[11px] text-muted">{t.status === 'pilot' ? 'pilot ends' : `${P.daysUntil(t.renewal)} d`}</div></Td>
                  <Td><ArrowRight className="size-4 text-stone-400" /></Td>
                </tr>
              )
            })}
          </Table>
        )}
        <div className="px-5 py-3 border-t border-line flex flex-wrap items-center justify-between gap-2">
          <NoPhiNote />
          <span className="text-[12px] text-muted tabular-nums">{rows.length} of {counts.all} hospitals{operator ? ` · contract value ${P.usd(rows.filter((t) => t.status !== 'pilot').reduce((s, t) => s + P.arrOf(t), 0))}/yr` : ` · ${rows.filter((t) => t.db === 'dedicated').length} dedicated DB`}</span>
        </div>
      </Card>

      <Mounted value={tenant}>{(tenant, isOpen) => <TenantDrawer open={isOpen} key={tenant.id} t={tenant} onClose={() => setParam('t', null)} onChange={(nt) => list.setData((x) => x?.map((y) => (y.id === nt.id ? nt : y)))} />}</Mounted>
      <ProvisionWizard open={wizard && operator} onClose={() => setParam('new', null)} onCreated={(nt) => { list.setData((x) => [...(x ?? []), nt]); const n = new URLSearchParams(); n.set('t', nt.id); setSp(n, { replace: true }) }} />
    </>
  )
}

function StatusPill({ t }: { t: P.Tenant }) {
  if (t.status === 'live') return <Badge tone="success" dot>Live</Badge>
  if (t.status === 'suspended') return <Badge tone="danger" dot>Suspended</Badge>
  if (t.status === 'pilot') return <Badge tone="info" dot>Pilot · {Math.max(0, P.daysUntil(t.pilotEnds ?? t.renewal))} d left</Badge>
  return <Badge tone="warning" dot>Onboarding · {t.onboardingPct}%</Badge>
}

// ====================================================================== drawer
function TenantDrawer({ open, t, onClose, onChange }: { open: boolean; t: P.Tenant; onClose: () => void; onChange: (t: P.Tenant) => void }) {
  const nav = useNavigate()
  const toast = useToast()
  const operator = useIsOperator()
  const [tab, setTab] = useState<Tab>('overview')
  const [confirm, setConfirm] = useState<'suspend' | 'reactivate' | null>(null)
  return (
    <Drawer open={open} onClose={onClose} width={900}
      title={<span className="flex items-center gap-3"><TenantMark id={t.id} size={36} /><span className="min-w-0"><span className="block truncate">{t.name}</span><span className="block text-[12.5px] font-normal text-muted">{t.subdomain}.secondoption.health{t.customDomain ? ` · ${t.customDomain}` : ''}</span></span></span>}
      footer={<div className="flex flex-wrap gap-2 w-full justify-between">
        <Button variant="secondary" icon={<KeyRound className="size-4" />} onClick={() => nav(`/app/platform/access?tenant=${t.id}`)}>{operator ? 'Request config access' : 'Request support access'}</Button>
        {!operator ? <span className="text-[12px] text-muted self-center">Suspend / reactivate is an {OPERATOR.short} action</span> : t.status === 'suspended'
          ? <Button icon={<Play className="size-4" />} onClick={() => setConfirm('reactivate')}>Reactivate tenant</Button>
          : <Button variant="danger" icon={<Pause className="size-4" />} onClick={() => setConfirm('suspend')}>Suspend tenant</Button>}
      </div>}>
      <div className="flex flex-wrap items-center gap-2 -mt-1 mb-4">
        <StatusPill t={t} /><Badge tone={t.plan === 'Enterprise' ? 'dark' : 'brand'}>{t.plan}</Badge><Badge>{t.city}, {t.country}</Badge><Badge><span className="font-mono">{t.region}</span></Badge><Badge>{t.version}</Badge>
      </div>
      {t.status === 'suspended' && <div className="mb-4 flex gap-2.5 rounded-xl bg-rose-50 ring-1 ring-inset ring-rose-200 p-3.5 text-[13px] text-rose-800"><AlertTriangle className="size-4 mt-0.5 shrink-0" /><span>{t.suspendedReason}</span></div>}
      <Tabs value={tab} onChange={setTab} className="mb-5 -mx-1" tabs={operator ? [
        { id: 'overview', label: 'Overview' }, { id: 'licences', label: 'Licences & usage' }, { id: 'modules', label: 'Modules & flags' }, { id: 'residency', label: 'Data & environment' }, { id: 'billing', label: 'Billing' }, { id: 'contacts', label: 'Contacts' },
      ] : [
        { id: 'overview', label: 'Overview' }, { id: 'licences', label: 'Resource usage' }, { id: 'modules', label: 'Modules (read-only)' }, { id: 'residency', label: 'Data & environment' }, { id: 'contacts', label: 'Contacts' },
      ]} />
      {tab === 'overview' && <OverviewTab t={t} />}
      {tab === 'licences' && <LicencesTab t={t} />}
      {tab === 'modules' && <ModulesTab t={t} onChange={onChange} />}
      {tab === 'residency' && <ResidencyTab t={t} />}
      {tab === 'billing' && operator && <BillingTab t={t} />}
      {tab === 'contacts' && <ContactsTab t={t} />}

      <TypedConfirm open={confirm === 'suspend'} onClose={() => setConfirm(null)} title={`Suspend ${t.short}?`} phrase={`suspend ${t.subdomain}`} confirmLabel="Suspend tenant"
        body={<ul className="list-disc pl-5 space-y-1"><li>{OPERATOR.name} suspends the hospital; {VENDOR.short} enforces it at the platform edge.</li><li>All {P.seatsOf(t).used} staff sign-ins are blocked and active video sessions end within 60 s.</li><li>Patient portal shows a read-only notice; scheduled reminders pause.</li><li>Data is retained (encrypted) and the hospital can still request a full export.</li><li>{P.adminOf(t).name} ({P.adminOf(t).title}) is notified by email and SMS.</li></ul>}
        onConfirm={async (reason) => { const nt = await P.setTenantStatus(t.id, 'suspended', reason); onChange(nt); toast.success(`${t.short} suspended — ${P.adminOf(t).name} notified`) }} />
      <TypedConfirm open={confirm === 'reactivate'} onClose={() => setConfirm(null)} title={`Reactivate ${t.short}?`} phrase={`reactivate ${t.subdomain}`} confirmLabel="Reactivate" tone="primary"
        body={<>Sign-ins, reminders and integrations resume immediately. The pinned version {t.pinned?.version ?? t.version} stays until the next maintenance window, then the tenant follows Ring 2.</>}
        onConfirm={async () => { const nt = await P.setTenantStatus(t.id, 'live'); onChange(nt); toast.success(`${t.short} reactivated — sign-ins restored`) }} />
    </Drawer>
  )
}

function OverviewTab({ t }: { t: P.Tenant }) {
  const nav = useNavigate()
  const operator = useIsOperator()
  const seats = P.seatsOf(t)
  const modules = P.MODULES.filter((m) => t.modules.includes(m.id))
  const ONBOARD = ['Contract & DPA signed', 'Tenant provisioned', 'SSO configured', 'Reference data loaded', 'Legacy data migration', 'Staff training', 'UAT sign-off', 'Go-live']
  const done = t.onboardingPct ? Math.round((t.onboardingPct / 100) * ONBOARD.length) : 0
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(operator ? [['Contract value / yr', t.status === 'pilot' ? 'Pilot' : P.local(t, P.arrOf(t)), t.status === 'pilot' ? 'no charge' : P.usd(P.arrOf(t))], ['Seats', `${seats.used}/${seats.purchased}`, `${Math.round((seats.used / seats.purchased) * 100)}% used`], ['Health', String(t.health), t.status === 'live' ? `${t.adoption}% weekly active` : t.status], ['Active patients', P.compact(t.activePatients), 'count only']] : [['API p95', t.p95 ? `${t.p95} ms` : '—', 'last 30 d'], ['Uptime 30 d', t.status === 'live' ? `${t.uptime30.toFixed(2)}%` : '—', `RPO ${t.rpoMin} min`], ['Health', String(t.health), 'technical score'], ['Storage', `${P.num(t.storage.used)} GB`, `of ${P.num(t.storage.ent)} GB`]]).map(([l, v, s]) => (
          <div key={l} className="rounded-xl bg-stone-50 p-3"><div className="text-[12px] text-muted">{l}</div><div className="text-lg font-semibold tabular-nums">{v}</div><div className="text-[11.5px] text-muted">{s}</div></div>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-5">
        {operator ? (
          <div>
            <h4 className="text-[13px] font-semibold mb-1">Contract with {OPERATOR.short}</h4>
            <KV k="Plan tier" v={t.status === 'pilot' ? `${t.plan} · 30-day pilot` : `${t.plan} · ${t.termMonths}-month term`} />
            <KV k="Contract start" v={fmtDate(t.contractStart)} />
            <KV k={t.status === 'onboarding' ? 'Planned go-live' : 'Go-live'} v={fmtDate(t.goLive)} />
            <KV k={t.status === 'pilot' ? 'Pilot ends' : 'Renewal'} v={`${fmtDate(t.renewal)} (${P.daysUntil(t.renewal)} d)`} />
            <KV k="Purchase order" v={t.po} mono />
            <KV k="Billing currency" v={t.currency} />
            <KV k="SOH customer success" v={t.csm} />
            <KV k="SOH account owner" v={t.owner} />
            <KV k="Front-desk number" v={<span className="font-mono">{t.did}</span>} />
            <KV k="Facility" v={`${t.kind}${t.beds ? ` · ${t.beds} beds` : ''}`} />
          </div>
        ) : (
          <div>
            <h4 className="text-[13px] font-semibold mb-1">Environment</h4>
            <KV k="Tenant ID" v={t.id} mono />
            <KV k="Region / DB" v={`${t.region} · ${t.db === 'dedicated' ? 'dedicated Aurora' : 'shared cluster'}`} />
            <KV k="Encryption" v={t.keys === 'byok' ? 'BYOK (customer CMK)' : 'Platform KMS'} />
            <KV k="Version" v={<span className="font-mono">{t.version}{t.pinned ? ' (pinned)' : ''}</span>} />
            <KV k="Release ring" v={t.ring === 'pilot' ? 'Ring 1 · Pilot' : 'Ring 2 · General'} />
            <KV k="Go-live" v={fmtDate(t.goLive)} />
            <KV k="SSO" v={t.sso} />
            <KV k="Languages" v={t.languages.join(', ')} />
            <KV k="Commercial owner" v={`${OPERATOR.name} · ${t.csm}`} />
          </div>
        )}
        <div>
          <h4 className="text-[13px] font-semibold mb-2">Seats by role</h4>
          <div className="space-y-3">
            {t.seats.filter((s) => s.purchased || s.used).map((s) => (
              <div key={s.role}>
                <div className="flex justify-between text-[13px]"><span>{s.role}</span><span className={cn('tabular-nums', s.used > s.purchased && 'text-rose-600 font-semibold')}>{s.used} / {s.purchased}{operator ? ` · ${P.local(t, P.seatPrice(t, s.role))}/mo` : ''}</span></div>
                <Meter used={s.used} ent={s.purchased} className="mt-1.5" />
              </div>
            ))}
          </div>
          {t.status === 'onboarding' && (
            <div className="mt-5 rounded-xl border border-line p-3.5">
              <div className="flex justify-between text-[13px] font-semibold"><span>Onboarding plan</span><span className="tabular-nums">{t.onboardingPct}%</span></div>
              <Progress value={t.onboardingPct ?? 0} className="mt-2 h-1.5" />
              <ul className="mt-3 space-y-1.5">{ONBOARD.map((s, i) => <li key={s} className="flex items-center gap-2 text-[12.5px]">{i < done ? <CheckCircle2 className="size-3.5 text-emerald-600" /> : i === done ? <Spinner className="size-3.5" /> : <Circle className="size-3.5 text-stone-300" />}<span className={cn(i >= done && 'text-muted')}>{s}</span></li>)}</ul>
              {operator && <Button size="sm" variant="ghost" className="mt-2 -ml-2" onClick={() => nav('/app/onboarding')}>View onboarding plan <ArrowRight className="size-3.5" /></Button>}
            </div>
          )}
        </div>
      </div>
      <div>
        <h4 className="text-[13px] font-semibold mb-2">Modules enabled ({modules.length} of {P.MODULES.length})</h4>
        <div className="flex flex-wrap gap-1.5">{modules.map((m) => <Badge key={m.id} tone={m.ai ? 'ai' : m.phase === 2 ? 'info' : 'neutral'}>{m.name}{m.phase === 2 ? ' · P2' : ''}</Badge>)}</div>
      </div>
      {t.notes && <div className="rounded-xl bg-amber-50 ring-1 ring-inset ring-amber-200 p-3.5 text-[13px] text-amber-900">{t.notes}</div>}
    </div>
  )
}

function LicencesTab({ t }: { t: P.Tenant }) {
  const toast = useToast()
  const operator = useIsOperator()
  const u = useAsync(() => P.tenantUsage(t.id), [t.id])
  const ov = P.overageOf(t)
  const [quoting, setQuoting] = useState(false)
  const meters: { icon: React.ReactNode; label: string; v: P.Usage; unit: string }[] = [
    { icon: <Video />, label: 'Video minutes', v: t.video, unit: 'min' },
    { icon: <Smartphone />, label: 'SMS', v: t.sms, unit: 'msgs' },
    { icon: <MessageCircle />, label: 'WhatsApp conversations', v: t.whatsapp, unit: 'conv' },
    { icon: <Mic />, label: 'AI scribe hours', v: t.scribeHours, unit: 'h' },
    { icon: <HardDrive />, label: 'Storage', v: t.storage, unit: 'GB' },
  ]
  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-2 gap-3">
        {meters.map((m) => {
          const over = m.v.ent > 0 && m.v.used > m.v.ent
          return (
            <div key={m.label} className={cn('rounded-xl border p-3.5', over ? 'border-rose-200 bg-rose-50/40' : 'border-line')}>
              <div className="flex items-center gap-2 text-[13px] font-medium [&>svg]:size-4 [&>svg]:text-muted">{m.icon}{m.label}{over && <Badge tone="danger" className="ml-auto">Over</Badge>}</div>
              <div className="mt-1.5 text-[13px] tabular-nums"><b className="text-base">{P.num(m.v.used)}</b> <span className="text-muted">/ {m.v.ent ? `${P.num(m.v.ent)} ${m.unit}` : 'not entitled'} this month</span></div>
              <Meter used={m.v.used} ent={m.v.ent || 1} className="mt-2" />
            </div>
          )
        })}
      </div>
      <Card className="shadow-none">
        <CardHeader title="Usage vs entitlement, 6 months" subtitle="Video minutes (bars) against monthly entitlement (line)" />
        <div className="h-52 px-2 pb-3">
          {!u.data ? <Skeleton className="h-full mx-3" /> : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={u.data.months} margin={{ top: 4, right: 8, left: -6, bottom: 0 }}>
                <CartesianGrid {...GRID} />
                <XAxis dataKey="m" {...AXIS} />
                <YAxis {...AXIS} tickFormatter={(v: number) => P.compact(v)} />
                <Tooltip cursor={{ fill: 'rgba(11,29,38,0.03)' }} content={chartTip()} />
                <Bar dataKey="video" name="Video minutes" fill="var(--brand)" radius={[6, 6, 0, 0]} barSize={22} />
                <Line dataKey="videoEnt" name="Entitlement" stroke="#f5a524" strokeDasharray="5 4" dot={false} strokeWidth={1.5} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>
      <Card className="shadow-none">
        <CardHeader title="Messaging & scribe" subtitle="SMS and WhatsApp volume, AI scribe hours" />
        <div className="h-48 px-2 pb-3">
          {!u.data ? <Skeleton className="h-full mx-3" /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={u.data.months} margin={{ top: 4, right: 8, left: -6, bottom: 0 }}>
                <CartesianGrid {...GRID} />
                <XAxis dataKey="m" {...AXIS} />
                <YAxis {...AXIS} tickFormatter={(v: number) => P.compact(v)} />
                <Tooltip cursor={{ fill: 'rgba(11,29,38,0.03)' }} content={chartTip()} />
                <Bar dataKey="sms" name="SMS" fill="var(--brand)" radius={[4, 4, 0, 0]} barSize={12} />
                <Bar dataKey="wa" name="WhatsApp" fill={C2} radius={[4, 4, 0, 0]} barSize={12} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>
      {operator && <div className="rounded-xl border border-line p-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div><div className="text-[13px] font-semibold">Projected overage this month</div><div className="text-[12px] text-muted">Billed on the next quarterly invoice unless an add-on is signed</div></div>
          <div className="text-right"><div className="text-2xl font-semibold tabular-nums">{P.local(t, ov.total)}</div><div className="text-[11.5px] text-muted tabular-nums">{P.usd(ov.total, 2)}</div></div>
        </div>
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12.5px]">
          {[['Seats', ov.seatOver], ['Storage', ov.storageOver], ['SMS', ov.smsOver], ['Video', ov.videoOver]].map(([l, v]) => <div key={l as string} className="rounded-lg bg-stone-50 px-3 py-2"><div className="text-muted">{l}</div><div className="font-semibold tabular-nums">{P.local(t, v as number)}</div></div>)}
        </div>
        {ov.total > 0 && <Button size="sm" className="mt-3" loading={quoting} icon={<Send className="size-3.5" />} onClick={async () => { setQuoting(true); await P.fakeCall(900); setQuoting(false); toast.success(`Add-on quote sent to ${P.adminOf(t).name}`) }}>Send add-on quote</Button>}
      </div>}
      {!operator && <NoPhiNote>Usage counters only. Overage and pricing are handled by {OPERATOR.name}.</NoPhiNote>}
    </div>
  )
}

function ModulesTab({ t, onChange }: { t: P.Tenant; onChange: (t: P.Tenant) => void }) {
  const toast = useToast()
  const nav = useNavigate()
  const operator = useIsOperator()
  const [pending, setPending] = useState<{ m: P.ModuleDef; on: boolean } | null>(null)
  const [reason, setReason] = useState('')
  const [notify, setNotify] = useState(true)
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState<{ at: string; text: string; id: string }[]>([
    { at: P.dAgo(6), text: 'Priya Nair (Arclight) enabled “Smart report explainer” canary (25%) — AI rollout', id: 'CHG-30871' },
    { at: P.dAgo(41), text: 'Rohan Shrestha (SOH) enabled “3D body twin” (Phase 2 pilot, signed addendum A-3)', id: 'CHG-30412' },
  ])
  const apply = async () => {
    if (!pending) return
    setBusy(true)
    const r = await P.setModule(t.id, pending.m.id, pending.on)
    onChange({ ...t, modules: pending.on ? [...new Set([...t.modules, pending.m.id])] : t.modules.filter((x) => x !== pending.m.id) })
    setLog((l) => [{ at: r.at, id: r.change, text: `Rohan Shrestha (SOH) ${pending.on ? 'enabled' : 'disabled'} “${pending.m.name}” — ${reason}` }, ...l])
    toast.success(`${pending.m.name} ${pending.on ? 'enabled' : 'disabled'} for ${t.short} · ${r.change}`)
    setBusy(false); setPending(null); setReason('')
  }
  return (
    <div className="space-y-5">
      {operator ? <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-muted"><span>Changes apply within 60 s and are written to the audit log.</span><Button size="sm" variant="ghost" onClick={() => nav('/app/config-templates')}>Apply a config template <ArrowRight className="size-3.5" /></Button></div>
        : <NoPhiNote>Module entitlements are set by {OPERATOR.name}. {VENDOR.short} controls platform-wide kill switches in Releases & flags.</NoPhiNote>}
      <div className="rounded-xl border border-line divide-y divide-line">
        {P.MODULES.map((m) => {
          const on = t.modules.includes(m.id)
          return (
            <div key={m.id} className="flex items-center gap-3 p-3.5">
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium">{m.name}{m.phase === 2 && <PhaseBadge />}{m.ai && <Badge tone="ai">AI</Badge>}</div>
                <div className="text-[12.5px] text-muted mt-0.5">{m.desc}</div>
              </div>
              {!operator ? <Badge tone={on ? 'success' : 'neutral'} dot>{on ? 'On' : 'Off'}</Badge> : <Toggle checked={on} onChange={(v) => { if (t.status === 'suspended') { toast.error('Tenant is suspended — reactivate before changing modules'); return } setPending({ m, on: v }) }} />}
            </div>
          )
        })}
      </div>
      <div>
        <h4 className="text-[13px] font-semibold mb-2">Change history</h4>
        <ul className="space-y-2">{log.map((l) => <li key={l.id} className="flex gap-3 text-[12.5px]"><span className="font-mono text-muted shrink-0">{l.id}</span><span className="flex-1">{l.text}</span><span className="text-muted shrink-0">{fmtDate(l.at, { day: 'numeric', month: 'short' })}</span></li>)}</ul>
      </div>
      <Modal open={!!pending} onClose={() => !busy && setPending(null)} title={pending ? `${pending.on ? 'Enable' : 'Disable'} ${pending.m.name}?` : ''} subtitle={`${t.name} · takes effect within 60 seconds`}
        footer={<><Button variant="ghost" onClick={() => setPending(null)}>Cancel</Button><Button variant={pending?.on ? 'primary' : 'danger'} disabled={reason.trim().length < 6} loading={busy} onClick={apply}>{pending?.on ? 'Enable module' : 'Disable module'}</Button></>}>
        {pending && <div className="space-y-4 text-[13.5px]">
          <p className="text-ink/80">{pending.on
            ? `${pending.m.name} appears for ${t.short} staff on next page load.${pending.m.phase === 2 ? ' Phase-2 module: requires the signed addendum and is billed from next month.' : ''}${pending.m.ai ? ' AI module: outputs remain subject to clinician review and the tenant\'s AI policy.' : ''}`
            : `${pending.m.name} is hidden for all ${t.short} users. Existing data is retained and reappears if re-enabled.`}</p>
          <Field label="Reason / ticket (audit log)"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Signed addendum A-4, ticket ZD-48230" /></Field>
          <Checkbox checked={notify} onChange={setNotify} label={`Notify ${P.adminOf(t).name} (tenant admin)`} />
        </div>}
      </Modal>
    </div>
  )
}

function ResidencyTab({ t }: { t: P.Tenant }) {
  const toast = useToast()
  const operator = useIsOperator()
  const r = P.REGIONS.find((x) => x.id === t.region)!
  const [testing, setTesting] = useState(false)
  const [rotating, setRotating] = useState(false)
  return (
    <div className="space-y-5">
      <div className="grid md:grid-cols-2 gap-5">
        <div>
          <h4 className="text-[13px] font-semibold mb-1 flex items-center gap-2"><Globe2 className="size-4 text-muted" />Residency</h4>
          <KV k="Primary region" v={<><span className="font-mono">{r.id}</span> · {r.name}</>} />
          <KV k="Disaster recovery" v={r.dr} />
          <KV k="Legal basis" v={r.residency} />
          <KV k="Database" v={t.db === 'dedicated' ? 'Dedicated Aurora PostgreSQL cluster' : 'Shared cluster, schema-isolated + row-level security'} />
          <KV k="Encryption at rest" v={t.keys === 'byok' ? 'BYOK — customer-managed key (KMS external key store)' : 'Platform KMS CMK, AES-256'} />
          <KV k="Encryption in transit" v="TLS 1.2+ (TLS 1.3 preferred), HSTS" />
        </div>
        <div>
          <h4 className="text-[13px] font-semibold mb-1 flex items-center gap-2"><Database className="size-4 text-muted" />Backups & continuity</h4>
          <KV k="Backups" v={t.db === 'dedicated' ? 'Continuous PITR (35 d) + daily snapshot' : 'PITR (14 d) + 6-hourly snapshot'} />
          <KV k="RPO / RTO (contract)" v={`${t.rpoMin} min / ${t.rtoMin >= 60 ? `${t.rtoMin / 60} h` : `${t.rtoMin} min`}`} />
          <KV k="Last restore test" v={`${fmtDate(P.dAgo(t.db === 'dedicated' ? 12 : 26))} · passed`} />
          <KV k="Retention after exit" v="90 days, then crypto-shred with certificate" />
          <div className="flex flex-wrap gap-2 mt-3">
            {!operator && <Button size="sm" variant="secondary" loading={testing} icon={<CloudCog className="size-3.5" />} onClick={async () => { setTesting(true); await P.fakeCall(2200); setTesting(false); toast.success(`Restore test to isolated sandbox passed — RPO ${t.db === 'dedicated' ? '1.2' : '4.1'} min, RTO ${t.db === 'dedicated' ? '34' : '88'} min`) }}>Run restore test</Button>}
            {operator ? <Badge tone="info">Restore tests and key rotation are run by {VENDOR.short}</Badge> : t.keys === 'kms'
              ? <Button size="sm" variant="secondary" loading={rotating} icon={<KeyRound className="size-3.5" />} onClick={async () => { setRotating(true); await P.rotateKey(); setRotating(false); toast.success('Data key rotated — envelope keys re-wrapped, no downtime') }}>Rotate data key</Button>
              : <Badge tone="info">Key rotation is customer-controlled</Badge>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-5">
        <div>
          <h4 className="text-[13px] font-semibold mb-1 flex items-center gap-2"><Layers className="size-4 text-muted" />Environment</h4>
          <KV k="Version" v={<span className="font-mono">{t.version}</span>} />
          <KV k="Release ring" v={t.ring === 'pilot' ? 'Ring 1 · Pilot' : 'Ring 2 · General'} />
          {t.pinned && <KV k="Pinned" v={`${t.pinned.version} until ${fmtDate(t.pinned.until, { day: 'numeric', month: 'short' })}`} />}
          <KV k="Time zone" v={t.tz} />
          <KV k="SMS sender ID" v={<span className="font-mono">{t.smsSender}</span>} />
          <KV k="API p95 (30 d)" v={t.p95 ? `${t.p95} ms` : '—'} />
        </div>
        <div>
          <h4 className="text-[13px] font-semibold mb-1 flex items-center gap-2"><ShieldCheck className="size-4 text-muted" />Domains & identity</h4>
          <KV k="Platform URL" v={<span className="font-mono">{t.subdomain}.secondoption.health</span>} />
          <KV k="Custom domain" v={t.customDomain ? <span className="font-mono">{t.customDomain}</span> : '—'} />
          <KV k="TLS certificate" v={<span className={cn(P.daysUntil(t.sslExpiry) <= 14 && 'text-rose-600')}>Expires {fmtDate(t.sslExpiry)} ({P.daysUntil(t.sslExpiry)} d)</span>} />
          <KV k="SSO" v={t.sso} />
          {t.ssoCertExpiry && <KV k="IdP signing cert" v={<span className={cn(P.daysUntil(t.ssoCertExpiry) <= 14 && 'text-amber-700')}>Expires {fmtDate(t.ssoCertExpiry)} ({P.daysUntil(t.ssoCertExpiry)} d)</span>} />}
        </div>
      </div>
    </div>
  )
}

function BillingTab({ t }: { t: P.Tenant }) {
  const toast = useToast()
  const nav = useNavigate()
  const inv = useAsync(() => P.tenantInvoices(t.id), [t.id])
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const tone = (s: P.Invoice['status']) => (s === 'paid' ? 'success' : s === 'overdue' ? 'danger' : 'warning') as 'success' | 'danger' | 'warning'
  const outstanding = (inv.data ?? []).filter((i) => i.status !== 'paid').reduce((s, i) => s + (i.status === 'partial' ? i.amount * 0.5 : i.amount), 0)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-stone-50 p-3"><div className="text-[12px] text-muted">Billing cycle</div><div className="font-semibold">Quarterly in advance</div><div className="text-[11.5px] text-muted">Net 30 · invoiced in {t.currency}</div></div>
        <div className="rounded-xl bg-stone-50 p-3"><div className="text-[12px] text-muted">Outstanding</div><div className={cn('font-semibold tabular-nums', outstanding > 0 && t.status === 'suspended' && 'text-rose-600')}>{P.local(t, outstanding)}</div><div className="text-[11.5px] text-muted">{P.usd(outstanding)}</div></div>
        <div className="rounded-xl bg-stone-50 p-3 col-span-2 sm:col-span-1"><div className="text-[12px] text-muted">Purchase order</div><div className="font-semibold font-mono text-[13px] truncate">{t.po}</div><div className="text-[11.5px] text-muted">Local tax handled by the hospital</div></div>
      </div>
      {!inv.data ? <Skeleton className="h-48" /> : inv.data.length === 0 ? <EmptyState icon={<Receipt />} title="No invoices during the pilot" body="The first invoice is raised when the pilot converts to a paid plan." /> : (
        <div className="rounded-xl border border-line overflow-hidden">
          <Table head={['Invoice', 'Period', 'Issued', 'Amount', 'Status', '']}>
            {inv.data.map((i) => (
              <>
                <tr key={i.id} className="hover:bg-stone-50/70 cursor-pointer" onClick={() => setOpen(open === i.id ? null : i.id)}>
                  <Td className="font-mono text-[12.5px] whitespace-nowrap">{i.id}</Td>
                  <Td className="whitespace-nowrap">{i.period}</Td>
                  <Td className="whitespace-nowrap text-[12.5px]">{fmtDate(i.issued)}</Td>
                  <Td className="tabular-nums whitespace-nowrap">{P.local(t, i.amount)}<div className="text-[11px] text-muted">{P.usd(i.amount)}</div></Td>
                  <Td><Badge tone={tone(i.status)} dot>{i.status === 'paid' ? `Paid ${i.paidOn ? fmtDate(i.paidOn, { day: 'numeric', month: 'short' }) : ''}` : i.status === 'partial' ? 'Part-paid' : i.status === 'overdue' ? 'Overdue' : 'Due'}</Badge></Td>
                  <Td className="whitespace-nowrap">
                    <div className="flex gap-1.5 justify-end" onClick={(e) => e.stopPropagation()}>
                      {i.status !== 'paid' && <Button size="sm" variant="secondary" loading={busy === i.id} icon={<Mail className="size-3.5" />} onClick={async () => { setBusy(i.id); await P.fakeCall(800); setBusy(null); toast.success(`Reminder for ${i.id} sent to ${t.contacts.find((c) => /account|billing/i.test(c.title + c.level))?.name ?? P.adminOf(t).name}`) }}>Remind</Button>}
                      <Button size="sm" variant="ghost" icon={<FileText className="size-3.5" />} onClick={() => toast.info(`${i.id}.pdf prepared — download started`)}>PDF</Button>
                    </div>
                  </Td>
                </tr>
                {open === i.id && (
                  <tr key={`${i.id}-x`} className="bg-stone-50/60"><td colSpan={6} className="px-5 py-3">
                    <div className="space-y-1.5 text-[12.5px]">
                      {i.lines.map((l) => <div key={l.item} className="flex justify-between gap-4"><span>{l.item} <span className="text-muted">· {l.qty}</span></span><span className="tabular-nums">{P.local(t, l.amount)}</span></div>)}
                      <div className="pt-2 mt-1 border-t border-line flex justify-between text-muted"><span>PO {i.po}{i.method ? ` · ${i.method}` : ''}</span><span>Due {fmtDate(i.due)}</span></div>
                    </div>
                  </td></tr>
                )}
              </>
            ))}
          </Table>
        </div>
      )}
      <Button size="sm" variant="ghost" onClick={() => nav('/app/plans-billing')}>Plans & billing for all hospitals <ArrowRight className="size-3.5" /></Button>
    </div>
  )
}

function ContactsTab({ t }: { t: P.Tenant }) {
  const toast = useToast()
  const MATRIX = [
    ['Sev1 — platform down / data risk', '15 min', 'SOH helpdesk → Arclight on-call → Arclight Platform Ops', 'SOH CSM to executive sponsor + hospital admin, every 30 min'],
    ['Sev2 — major feature unavailable', '30 min', 'SOH helpdesk → Arclight Support L2 → on-call', 'SOH CSM to hospital admin, hourly'],
    ['Sev3 — degraded / single workflow', '4 business h', 'SOH helpdesk L1 → Arclight L2', 'Hospital admin, daily'],
    ['Sev4 — question / configuration', '1 business day', 'SOH helpdesk L1', 'Ticket updates'],
  ]
  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-2 gap-3">
        {t.contacts.map((c) => (
          <div key={c.email} className="rounded-xl border border-line p-3.5">
            <div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="text-sm font-semibold truncate">{c.name}</div><div className="text-[12.5px] text-muted">{c.title}</div></div>{c.approver && <Badge tone="brand">Access approver</Badge>}</div>
            <div className="text-[12px] text-muted mt-2">{c.level}</div>
            <div className="mt-2 flex flex-col gap-1 text-[12.5px]">
              <button className="flex items-center gap-1.5 hover:text-brand cursor-pointer text-left truncate" onClick={() => { navigator.clipboard?.writeText(c.email).catch(() => {}); toast.info(`Copied ${c.email}`) }}><Mail className="size-3.5 shrink-0" />{c.email}<Copy className="size-3 text-stone-400" /></button>
              <span className="flex items-center gap-1.5"><Phone className="size-3.5" />{c.phone}</span>
            </div>
          </div>
        ))}
      </div>
      <div>
        <h4 className="text-[13px] font-semibold mb-2">Escalation matrix (hospital → {OPERATOR.short} → {VENDOR.short})</h4>
        <div className="rounded-xl border border-line overflow-hidden">
          <Table head={['Severity', 'Response', 'Support path', 'Hospital comms']}>
            {MATRIX.map((m) => <tr key={m[0]}>{m.map((c, i) => <Td key={i} className={cn('text-[12.5px]', i === 0 ? 'font-medium min-w-[180px]' : 'min-w-[130px]')}>{c}</Td>)}</tr>)}
          </Table>
        </div>
        <p className="text-[12px] text-muted mt-2">SOH CSM: {t.csm} · SOH account owner: {t.owner} · SOH 24×7 helpdesk +977 1-5970 000 · help@secondoption.health · Arclight NOC (SOH-only line) +977 1-5970 400</p>
      </div>
    </div>
  )
}

// ====================================================================== wizard
const STEPS = ['Organisation', 'Domains', 'Region', 'Plan & seats', 'Modules', 'Admin invite', 'Single sign-on', 'Data import', 'Review']
type Draft = { name: string; city: string; country: string; kind: string; beds: string; subdomain: string; customDomain: string; dns: 'idle' | 'checking' | 'ok' | 'fail'; region: P.RegionId; db: 'shared' | 'dedicated'; plan: P.Plan; seats: Record<P.SeatRole, number>; modules: string[]; adminName: string; adminEmail: string; adminPhone: string; sso: string; ssoMeta: string; source: string; records: string; dryRun: string }
const blank = (): Draft => ({ name: '', city: '', country: 'Nepal', kind: 'Multispeciality', beds: '', subdomain: '', customDomain: '', dns: 'idle', region: 'ap-south-1', db: 'shared', plan: 'Professional', seats: { Clinicians: 40, 'Nurses & allied': 60, 'Front desk & admin': 15, 'Care concierge': 4 }, modules: ['video', 'text', 'scribe', 'portal', 'billing', 'referrals'], adminName: '', adminEmail: '', adminPhone: '', sso: 'Microsoft Entra ID (SAML 2.0)', ssoMeta: '', source: 'Legacy HIS — CSV export', records: '', dryRun: '' })
const RUN = ['Create tenant record & isolate database schema', 'Apply migrations (412) and row-level security policies', 'Seed reference data — ICD-10, CPT, drug formulary, country holidays', 'Issue TLS certificates (ACM) for platform & custom domain', 'Configure SMTP (DKIM/SPF) and SMS / WhatsApp sender IDs', 'Register SSO application & SCIM endpoint', 'Create admin account and send invitation', 'Run smoke tests & publish to status page']

function ProvisionWizard({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (t: P.Tenant) => void }) {
  const toast = useToast()
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [d, setD] = useState<Draft>(blank)
  const [run, setRun] = useState<number | null>(null)
  const [created, setCreated] = useState<P.Tenant | null>(null)
  useEffect(() => { if (open) { setStep(0); setD(blank()); setRun(null); setCreated(null) } }, [open])
  const up = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }))
  const price = P.PLAN_PRICES[d.plan]
  const cur = { currency: ({ Nepal: 'NPR', India: 'INR', Bangladesh: 'BDT', UAE: 'AED' } as Record<string, string>)[d.country] ?? 'NPR' }
  const arr = price.fee + (Object.keys(d.seats) as P.SeatRole[]).reduce((s, r) => s + d.seats[r] * price.seat[r] * 12, 0)
  const subOk = /^[a-z][a-z0-9-]{2,30}$/.test(d.subdomain)
  const valid = [d.name.trim().length > 3 && d.city.trim().length > 1, subOk && (!d.customDomain || d.dns === 'ok'), true, Object.values(d.seats).some((v) => v > 0), d.modules.length > 0, d.adminName.trim().length > 2 && /\S+@\S+\.\S+/.test(d.adminEmail), true, true, true][step]
  const gulf = ['UAE', 'Oman', 'Qatar'].includes(d.country)

  const provision = async () => {
    setRun(0)
    for (let i = 0; i < RUN.length; i++) { setRun(i); await P.provisionStep() }
    const nt = await P.addTenant({ name: d.name, city: d.city, country: d.country, plan: d.plan, region: d.region, subdomain: d.subdomain, customDomain: d.customDomain, db: d.db, seats: (Object.keys(d.seats) as P.SeatRole[]).map((r) => ({ role: r, purchased: d.seats[r], used: 0 })), modules: d.modules, adminName: d.adminName, adminEmail: d.adminEmail, sso: d.sso })
    setRun(RUN.length)
    setCreated(nt)
    toast.success(`${d.name} provisioned — invitation sent to ${d.adminEmail}`)
  }

  const footer = run !== null ? (
    created ? <><Button variant="ghost" onClick={onClose}>Close</Button><Button onClick={() => { onCreated(created); }}>Open tenant</Button></> : <span className="text-[13px] text-muted flex items-center gap-2"><Spinner className="size-4" /> Provisioning — do not close this window</span>
  ) : (
    <>
      <span className="mr-auto text-[12.5px] text-muted hidden sm:block">Step {step + 1} of {STEPS.length}</span>
      {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>Back</Button>}
      {step < STEPS.length - 1 ? <Button disabled={!valid} onClick={() => setStep(step + 1)}>Continue</Button> : <Button icon={<CloudCog className="size-4" />} onClick={provision}>Provision tenant</Button>}
    </>
  )

  return (
    <Modal open={open} onClose={() => (run === null || created) && onClose()} size="xl" title="Provision new tenant" subtitle={run === null ? STEPS[step] : created ? 'Tenant ready' : 'Provisioning'} footer={footer}>
      {run === null && (
        <div className="flex gap-1 mb-5 overflow-x-auto scroll-thin pb-1">
          {STEPS.map((s, i) => (
            <button key={s} onClick={() => i < step && setStep(i)} className={cn('shrink-0 h-7 px-2.5 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer', i === step ? 'bg-panel text-white' : i < step ? 'bg-brand-50 text-brand-700' : 'bg-stone-100 text-muted')}>
              {i < step ? <CheckCircle2 className="size-3.5" /> : <span className="tabular-nums">{i + 1}</span>}{s}
            </button>
          ))}
        </div>
      )}

      {run !== null ? (
        <div className="space-y-2.5">
          {RUN.map((s, i) => (
            <div key={s} className={cn('flex items-center gap-3 rounded-xl border p-3 text-[13.5px] transition', i < run || created ? 'border-emerald-200 bg-emerald-50/40' : i === run ? 'border-brand-200 bg-brand-50/40' : 'border-line opacity-60')}>
              {i < run || created ? <CheckCircle2 className="size-4 text-emerald-600 shrink-0" /> : i === run ? <Spinner className="size-4 shrink-0" /> : <Circle className="size-4 text-stone-300 shrink-0" />}
              <span className="flex-1">{s}</span>
              {(i < run || created) && <span className="text-[11.5px] text-muted font-mono">{['schema t_' + d.subdomain, '412 ok', '71,204 rows', 'ACM issued', `${d.subdomain.slice(0, 6).toUpperCase()} registered`, 'SCIM token issued', d.adminEmail, '18/18 passed'][i]}</span>}
            </div>
          ))}
          {created && <div className="rounded-xl bg-panel text-white p-4 mt-3 text-[13px]"><div className="font-semibold">{created.name} is in onboarding</div><button className="text-brand-200 underline text-[12.5px] mt-1 cursor-pointer" onClick={() => { onClose(); nav('/app/onboarding') }}>Continue in the onboarding pipeline →</button><div className="text-white/60 mt-1">https://{created.subdomain}.secondoption.health · {created.region} · {created.db === 'dedicated' ? 'dedicated DB' : 'shared cluster'} · CSM {created.csm}. The admin invitation expires in 72 h.</div></div>}
        </div>
      ) : (
        <div className="min-h-[300px]">
          {step === 0 && <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Legal name of the organisation" className="sm:col-span-2"><Input value={d.name} onChange={(e) => up({ name: e.target.value })} placeholder="e.g. Lumbini Provincial Hospital" autoFocus /></Field>
            <Field label="City"><Input value={d.city} onChange={(e) => up({ city: e.target.value })} placeholder="Butwal" /></Field>
            <Field label="Country"><Select value={d.country} onChange={(e) => { const c = e.target.value; up({ country: c, region: ['UAE', 'Oman', 'Qatar'].includes(c) ? 'me-central-1' : 'ap-south-1' }) }}>{COUNTRIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
            <Field label="Facility type"><Select value={d.kind} onChange={(e) => up({ kind: e.target.value })}>{['Multispeciality', 'Teaching hospital', 'Paediatric', 'Maternity', 'Diagnostics', 'Day surgery', 'Primary care network'].map((k) => <option key={k}>{k}</option>)}</Select></Field>
            <Field label="Beds"><Input type="number" min={0} value={d.beds} onChange={(e) => up({ beds: e.target.value })} placeholder="250" /></Field>
          </div>}
          {step === 1 && <div className="space-y-4">
            <Field label="Platform subdomain" hint={d.subdomain && !subOk ? 'Lowercase letters, numbers and hyphens, 3–31 characters' : 'Used for staff sign-in and as fallback when the custom domain is unavailable'}>
              <div className="flex items-center gap-2"><Input value={d.subdomain} onChange={(e) => up({ subdomain: e.target.value.toLowerCase().replace(/\s/g, '') })} placeholder="lumbinihospital" className="font-mono" /><span className="text-sm text-muted font-mono shrink-0">.secondoption.health</span></div>
            </Field>
            <Field label="Custom domain (optional)" hint="Patients see this in the portal and in emails">
              <div className="flex gap-2"><Input value={d.customDomain} onChange={(e) => up({ customDomain: e.target.value.toLowerCase(), dns: 'idle' })} placeholder="care.lumbinihospital.org.np" className="font-mono" />
                <Button variant="secondary" disabled={!d.customDomain} loading={d.dns === 'checking'} onClick={async () => { up({ dns: 'checking' }); const r = await P.verifyDns(d.customDomain); up({ dns: r.ok ? 'ok' : 'fail' }) }}>Verify DNS</Button></div>
            </Field>
            {d.customDomain && <div className="rounded-xl border border-line overflow-hidden text-[12.5px]">
              <Table head={['Type', 'Host', 'Value', 'Status']}>
                <tr><Td>TXT</Td><Td className="font-mono">_soh-verify.{d.customDomain}</Td><Td className="font-mono">soh-site-verification=9f2c71ab</Td><Td>{d.dns === 'ok' ? <Badge tone="success" dot>Found</Badge> : d.dns === 'fail' ? <Badge tone="danger" dot>Not found</Badge> : <Badge>Pending</Badge>}</Td></tr>
                <tr><Td>CNAME</Td><Td className="font-mono">{d.customDomain}</Td><Td className="font-mono">edge.{d.region}.arclight.cloud</Td><Td>{d.dns === 'ok' ? <Badge tone="success" dot>Found</Badge> : <Badge>Pending</Badge>}</Td></tr>
                <tr><Td>CAA</Td><Td className="font-mono">{d.customDomain.split('.').slice(-3).join('.')}</Td><Td className="font-mono">0 issue "amazon.com"</Td><Td>{d.dns === 'ok' ? <Badge tone="success" dot>OK</Badge> : <Badge>Pending</Badge>}</Td></tr>
              </Table>
            </div>}
            {d.dns === 'fail' && <p className="text-[12.5px] text-rose-600">TXT record not found yet. DNS can take up to an hour; you can continue without a custom domain and add it later.</p>}
          </div>}
          {step === 2 && <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              {P.REGIONS.map((r) => (
                <button key={r.id} onClick={() => up({ region: r.id })} className={cn('text-left rounded-2xl border p-4 cursor-pointer transition', d.region === r.id ? 'border-brand ring-4 ring-brand/10' : 'border-line hover:border-stone-300')}>
                  <div className="font-semibold text-sm"><span className="font-mono">{r.id}</span> · {r.name}</div>
                  <div className="text-[12.5px] text-muted mt-1">{r.residency}</div>
                  <div className="text-[12px] mt-2">DR: {r.dr}</div>
                </button>
              ))}
            </div>
            {gulf && d.region !== 'me-central-1' && <p className="text-[12.5px] text-amber-700 flex items-center gap-1.5"><AlertTriangle className="size-3.5" /> Gulf health regulators expect in-region hosting — me-central-1 is recommended.</p>}
            <Field label="Database isolation">
              <div className="grid sm:grid-cols-2 gap-3">
                {([['shared', 'Shared cluster', 'Schema-isolated, RLS, platform KMS. RPO 15 min / RTO 4 h.'], ['dedicated', 'Dedicated cluster', 'Own Aurora cluster, BYOK option. RPO 5 min / RTO 1 h. +$1,200/month.']] as const).map(([id, l, s]) => (
                  <button key={id} type="button" onClick={() => up({ db: id })} className={cn('text-left rounded-xl border p-3 cursor-pointer', d.db === id ? 'border-brand bg-brand-50/50' : 'border-line')}><div className="text-sm font-medium">{l}</div><div className="text-[12px] text-muted mt-0.5">{s}</div></button>
                ))}
              </div>
            </Field>
          </div>}
          {step === 3 && <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {(['Starter', 'Professional', 'Enterprise'] as P.Plan[]).map((p) => (
                <button key={p} onClick={() => up({ plan: p })} className={cn('rounded-xl border p-3 text-left cursor-pointer', d.plan === p ? 'border-brand bg-brand-50/50' : 'border-line')}><div className="text-sm font-semibold">{p}</div><div className="text-[11.5px] text-muted">{P.local(cur, P.PLAN_PRICES[p].fee)}/yr platform fee</div></button>
              ))}
            </div>
            <div className="rounded-xl border border-line divide-y divide-line">
              {(Object.keys(d.seats) as P.SeatRole[]).map((r) => (
                <div key={r} className="flex items-center gap-3 p-3">
                  <div className="flex-1"><div className="text-sm font-medium">{r}</div><div className="text-[12px] text-muted">{P.local(cur, price.seat[r])} per licence / month</div></div>
                  <Input type="number" min={0} value={d.seats[r]} onChange={(e) => up({ seats: { ...d.seats, [r]: Math.max(0, Number(e.target.value) || 0) } })} className="w-24 text-right tabular-nums" aria-label={`${r} seats`} />
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-panel text-white p-4"><span className="text-sm text-white/70">Annual contract value</span><span className="text-2xl font-semibold tabular-nums">{P.local(cur, arr)} <span className="text-sm text-white/50">≈ {P.usd(arr)}</span></span></div>
          </div>}
          {step === 4 && <div className="grid sm:grid-cols-2 gap-2">
            {P.MODULES.map((m) => (
              <label key={m.id} className={cn('flex items-start gap-3 rounded-xl border p-3 cursor-pointer', d.modules.includes(m.id) ? 'border-brand-200 bg-brand-50/40' : 'border-line')}>
                <input type="checkbox" className="mt-1 size-4 accent-[var(--brand)]" checked={d.modules.includes(m.id)} onChange={(e) => up({ modules: e.target.checked ? [...d.modules, m.id] : d.modules.filter((x) => x !== m.id) })} />
                <span className="min-w-0"><span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">{m.name}{m.phase === 2 && <PhaseBadge />}{m.ai && <Badge tone="ai">AI</Badge>}</span><span className="block text-[12px] text-muted mt-0.5">{m.desc}</span></span>
              </label>
            ))}
          </div>}
          {step === 5 && <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Tenant administrator — full name"><Input value={d.adminName} onChange={(e) => up({ adminName: e.target.value })} placeholder="Ramesh Bhandari" /></Field>
            <Field label="Work email"><Input type="email" value={d.adminEmail} onChange={(e) => up({ adminEmail: e.target.value })} placeholder="admin@lumbinihospital.org.np" /></Field>
            <Field label="Mobile (for MFA & incident calls)"><Input value={d.adminPhone} onChange={(e) => up({ adminPhone: e.target.value })} placeholder="+977 98…" /></Field>
            <div className="rounded-xl bg-stone-50 p-3.5 text-[12.5px] text-muted sm:col-span-2 leading-relaxed">The hospital admin becomes the <b className="text-ink">approver for every support-access request</b> to this hospital, from {OPERATOR.short} or {VENDOR.short}. Invitation link valid 72 h; MFA enrolment is mandatory on first sign-in.</div>
          </div>}
          {step === 6 && <div className="space-y-4">
            <Field label="Identity provider"><Select value={d.sso} onChange={(e) => up({ sso: e.target.value })}>{['Microsoft Entra ID (SAML 2.0)', 'Google Workspace (OIDC)', 'Okta (SAML 2.0)', 'Local accounts + TOTP MFA'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
            {!d.sso.startsWith('Local') && <>
              <Field label="IdP metadata URL" hint="Can be added later by the tenant admin"><Input value={d.ssoMeta} onChange={(e) => up({ ssoMeta: e.target.value })} placeholder="https://login.microsoftonline.com/…/federationmetadata.xml" className="font-mono text-[12.5px]" /></Field>
              <div className="rounded-xl border border-line p-3.5 text-[12.5px] space-y-1.5">
                <div className="flex justify-between gap-3"><span className="text-muted">ACS URL</span><span className="font-mono truncate">https://{d.subdomain || 'tenant'}.secondoption.health/sso/saml/acs</span></div>
                <div className="flex justify-between gap-3"><span className="text-muted">Entity ID</span><span className="font-mono truncate">urn:soh:{d.subdomain || 'tenant'}</span></div>
                <div className="flex justify-between gap-3"><span className="text-muted">SCIM base URL</span><span className="font-mono truncate">https://{d.subdomain || 'tenant'}.secondoption.health/scim/v2</span></div>
              </div>
            </>}
          </div>}
          {step === 7 && <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Source system"><Select value={d.source} onChange={(e) => up({ source: e.target.value })}>{['Legacy HIS — CSV export', 'HL7 v2 ADT backfill', 'FHIR R4 bulk export ($export)', 'No migration — start fresh'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
            <Field label="Approx. patient records"><Input value={d.records} onChange={(e) => up({ records: e.target.value })} placeholder="120,000" /></Field>
            <Field label="Dry-run date"><Input type="date" value={d.dryRun} onChange={(e) => up({ dryRun: e.target.value })} /></Field>
            <Field label="Notes for the migration team" className="sm:col-span-2"><Textarea value="" readOnly placeholder="Data is transferred over SFTP to an in-region quarantine bucket, validated, then loaded. Arclight and SOH staff see row counts and validation errors only." /></Field>
          </div>}
          {step === 8 && <div className="grid md:grid-cols-2 gap-5">
            <div>
              <KV k="Organisation" v={`${d.name} · ${d.city}, ${d.country}`} />
              <KV k="Domains" v={<span className="font-mono text-[12px]">{d.subdomain}.secondoption.health{d.customDomain ? ` · ${d.customDomain}` : ''}</span>} />
              <KV k="Region / DB" v={`${d.region} · ${d.db}`} />
              <KV k="Plan" v={`${d.plan} · ${Object.values(d.seats).reduce((a, b) => a + b, 0)} seats`} />
              <KV k="Annual value" v={`${P.local(cur, arr)} (${P.usd(arr)})`} />
            </div>
            <div>
              <KV k="Modules" v={`${d.modules.length} enabled`} />
              <KV k="Admin" v={`${d.adminName} · ${d.adminEmail}`} />
              <KV k="SSO" v={d.sso} />
              <KV k="Data import" v={`${d.source}${d.records ? ` · ~${d.records} records` : ''}`} />
              <KV k="Sender IDs" v={<span className="font-mono">{d.subdomain.slice(0, 6).toUpperCase()}</span>} />
            </div>
            <div className="md:col-span-2 rounded-xl bg-amber-50 ring-1 ring-inset ring-amber-200 p-3.5 text-[12.5px] text-amber-900">Provisioning asks {VENDOR.name} to create infrastructure in {d.region} under the {OPERATOR.short} platform agreement (hospital {P.tenantsSync().length + 1} of 20). The tenant stays in <b>onboarding</b> (no patient access) until the go-live checklist is complete.</div>
          </div>}
        </div>
      )}
    </Modal>
  )
}
