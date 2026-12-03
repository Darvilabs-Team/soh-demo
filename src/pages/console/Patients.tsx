import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowDown, ArrowUp, ArrowUpDown, BadgeCheck, Ban, Building2, Check, CheckCircle2, ChevronRight, Download, Eraser, FileSpreadsheet, Fingerprint, HeartPulse,
  Lock, Mail, MessageSquare, Search, ShieldAlert, Stethoscope, Tag, Upload, UserPlus, Users, UserRoundCog, X, AlertTriangle, SlidersHorizontal, Sparkles, Crown,
} from '../../components/icons'
import {
  Avatar, Badge, Button, Card, Checkbox, EmptyState, Field, Input, Modal, PageHeader, Progress, Select, SkeletonRows, Stat, StatusBadge, Toggle,
} from '../../components/ui'
import { RESTRICTED } from '../../lib/mock/access'
import { api } from '../../lib/api'
import { type Patient, type Provider } from '../../lib/data'
import { brandSlug, useAsync, useSession, useToast } from '../../lib/hooks'
import { cn, fmtDate, ago } from '../../lib/utils'
import { CATEGORIES, IMPORT_COLUMNS, IMPORT_SAMPLE, NEW_THIS_MONTH, TARGET_FIELDS, TOTAL_PATIENTS, bulkUpdatePatients, sendVerification } from '../../lib/mock/patients'
import { getPatientReferral, recordPatientReferral, useHospitalOps, type ReferralSourceKind } from '../../lib/mock/hospitalOps'
import { SIGNED_IN_PROVIDER, useCareScope } from '../../lib/careScope'

type SortKey = 'name' | 'age' | 'risk' | 'lastVisit' | 'mrn' | 'category'
type Filters = { category: string; risk: string; provider: string; rpm: string; nhid: string; status: string }
const EMPTY: Filters = { category: '', risk: '', provider: '', rpm: '', nhid: '', status: '' }
const RISK_ORDER = { low: 0, moderate: 1, high: 2 }

const VIEWS: { id: string; label: string; icon: ReactNode; f: Partial<Filters> }[] = [
  { id: 'all', label: 'All patients', icon: <Users className="size-3.5" />, f: {} },
  { id: 'mine', label: 'My panel', icon: <BadgeCheck className="size-3.5" />, f: { provider: 'p1' } },
  { id: 'high', label: 'High risk', icon: <ShieldAlert className="size-3.5" />, f: { risk: 'high' } },
  { id: 'rpm', label: 'On remote monitoring', icon: <HeartPulse className="size-3.5" />, f: { rpm: 'yes' } },
  { id: 'nonhid', label: 'Health ID not linked', icon: <Fingerprint className="size-3.5" />, f: { nhid: 'no' } },
  { id: 'chronic', label: 'Chronic care', icon: <Tag className="size-3.5" />, f: { category: 'Chronic care' } },
]

export default function Patients() {
  const nav = useNavigate()
  const toast = useToast()
  const { role } = useSession()
  useHospitalOps()
  const care = useCareScope()
  const { data: fetched, loading, setData } = useAsync(() => api.patients())
  // A doctor sees only patients under their own care; other roles see the whole hospital.
  const data = useMemo(() => (fetched ? fetched.filter((p) => care.canSee(p.id)) : fetched), [fetched, care.scoped, care.ids?.size])
  const provs = useAsync(() => api.providers())
  const providerMap = useMemo(() => Object.fromEntries((provs.data ?? []).map((p) => [p.id, p])), [provs.data])

  const [q, setQ] = useState('')
  const [f, setF] = useState<Filters>(EMPTY)
  const [view, setView] = useState('all')
  const [showFilters, setShowFilters] = useState(false)
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'lastVisit', dir: -1 })
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [regOpen, setRegOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [bulk, setBulk] = useState<null | 'category' | 'provider' | 'disable'>(null)
  const [fresh, setFresh] = useState<string | null>(null)

  const rows = useMemo(() => {
    let r = data ?? []
    if (q) r = r.filter((p) => (p.name + p.mrn + p.phone + p.email + p.conditions.join(' ')).toLowerCase().includes(q.toLowerCase()))
    if (f.category) r = r.filter((p) => p.category === f.category)
    if (f.risk) r = r.filter((p) => p.risk === f.risk)
    if (f.provider) r = r.filter((p) => p.provider === f.provider)
    if (f.rpm) r = r.filter((p) => p.rpm === (f.rpm === 'yes'))
    if (f.nhid) r = r.filter((p) => !!p.nhid === (f.nhid === 'yes'))
    if (f.status) r = r.filter((p) => p.status === f.status)
    const k = sort.key
    const val = (p: Patient): string | number => (k === 'risk' ? RISK_ORDER[p.risk] : k === 'age' ? p.age : p[k])
    return [...r].sort((a, b) => {
      if (fresh && a.id === fresh) return -1
      if (fresh && b.id === fresh) return 1
      const x = val(a), y = val(b)
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir
    })
  }, [data, q, f, sort, fresh])

  const all = data ?? []
  const linkedPct = all.length ? Math.round((all.filter((p) => p.nhid).length / all.length) * 100) : 0
  const activeFilters = Object.values(f).filter(Boolean).length
  const selected = all.filter((p) => sel.has(p.id))
  const allChecked = rows.length > 0 && rows.every((r) => sel.has(r.id))

  const applyView = (id: string) => { setView(id); setF({ ...EMPTY, ...VIEWS.find((v) => v.id === id)!.f }) }
  const toggleSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: 1 }))

  const exportCsv = (list: Patient[]) => {
    const head = ['MRN', 'Name', 'Age', 'Sex', 'Phone', 'Email', 'City', 'Category', 'Provider', 'Conditions', 'Allergies', 'Risk', 'RPM', 'Health ID', 'Membership', 'Last visit', 'Status']
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const lines = list.map((p) => [p.mrn, p.name, p.age, p.sex, p.phone, p.email, p.city, p.category, providerMap[p.provider]?.name ?? p.provider, p.conditions.join('; '), p.allergies.join('; '), p.risk, p.rpm ? 'Yes' : 'No', p.nhid ?? '', p.membership ?? '', fmtDate(p.lastVisit), p.status].map(esc).join(','))
    const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${brandSlug()}-patients-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast.success(`Exported ${list.length} patient${list.length > 1 ? 's' : ''} to CSV · logged to audit trail`)
  }

  const sortHead = (key: SortKey, l: string) => (
    <button onClick={() => toggleSort(key)} className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-ink cursor-pointer">
      {l}{sort.key === key ? (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : <ArrowUpDown className="size-3 opacity-40" />}
    </button>
  )

  return (
    <div>
      <PageHeader
        eyebrow={care.scoped ? 'My patients' : 'Patient administration'}
        title="Patients"
        subtitle={care.scoped
          ? 'Patients under your care — registered to you, or booked, messaged or referred by you. Other patients’ records are not visible to you.'
          : 'Register, organise and manage every patient across Meridian — linked to the National Health ID for longitudinal records.'}
        actions={<>
          <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => setImportOpen(true)}>Bulk import</Button>
          <Button icon={<UserPlus className="size-4" />} onClick={() => setRegOpen(true)}>Register patient</Button>
        </>}
      />

      {care.scoped ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6 animate-fade-up">
          <Stat label="Under your care" value={all.length} icon={<Users />} hint="Registered, booked, messaged or referred" />
          <Stat label="Registered to you" value={all.filter((p) => p.provider === SIGNED_IN_PROVIDER).length} icon={<BadgeCheck />} tone="success" hint="Your own panel" />
          <Stat label="On remote monitoring" value={all.filter((p) => p.rpm).length} icon={<HeartPulse />} tone="danger" hint={`${all.filter((p) => p.risk === 'high').length} high risk`} />
          <Stat label="Health ID linked" value={`${linkedPct}%`} icon={<Fingerprint />} tone="ai" hint="Of your patients" />
        </div>
      ) : (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6 animate-fade-up">
        <Stat label="Total patients" value={(TOTAL_PATIENTS + all.length - 12).toLocaleString('en-IN')} icon={<Users />} delta={{ value: '4.2%', up: true }} hint="vs last month" />
        <Stat label="New this month" value={NEW_THIS_MONTH + Math.max(0, all.length - 12)} icon={<UserPlus />} tone="success" delta={{ value: '18%', up: true }} hint="62% self-registered" />
        <Stat label="RPM enrolled" value="1,486" icon={<HeartPulse />} tone="danger" hint={`${all.filter((p) => p.rpm).length} in this view · 86% adherent`} />
        <Stat label="Health ID linked" value={`${linkedPct}%`} icon={<Fingerprint />} tone="ai" delta={{ value: '6 pts', up: true }} hint="this quarter" />
      </div>
      )}

      <Card className="animate-fade-up overflow-hidden">
        <div className="p-4 border-b border-line space-y-3">
          <div className="flex flex-col md:flex-row gap-3">
            <Input icon={<Search />} placeholder="Search by name, MRN, phone, email or condition…" value={q} onChange={(e) => setQ(e.target.value)} className="flex-1" />
            <div className="flex gap-2">
              <Button variant={showFilters || activeFilters ? 'outline' : 'secondary'} icon={<SlidersHorizontal className="size-4" />} onClick={() => setShowFilters((s) => !s)}>
                Filters{activeFilters > 0 && <span className="ml-0.5 min-w-5 h-5 px-1.5 grid place-items-center rounded-full bg-brand text-white text-[11px]">{activeFilters}</span>}
              </Button>
              <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => exportCsv(rows)} disabled={!rows.length}>Export</Button>
            </div>
          </div>
          <div className="flex gap-1.5 overflow-x-auto scroll-thin -mx-1 px-1 pb-0.5">
            {VIEWS.map((v) => ({ ...v, label: care.scoped && v.id === 'all' ? 'All my patients' : care.scoped && v.id === 'mine' ? 'Registered to me' : v.label })).map((v) => (
              <button key={v.id} onClick={() => applyView(v.id)} className={cn('shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[12.5px] font-medium border transition cursor-pointer',
                view === v.id ? 'bg-panel text-white border-panel' : 'bg-surface border-line text-ink/75 hover:border-stone-300 hover:text-ink')}>
                {v.icon}{v.label}
              </button>
            ))}
          </div>
          {showFilters && (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 pt-1 animate-fade-up">
              <FilterSel label="Category" value={f.category} onChange={(v) => setF({ ...f, category: v })} options={CATEGORIES.map((c) => [c, c])} />
              <FilterSel label="Risk" value={f.risk} onChange={(v) => setF({ ...f, risk: v })} options={[['high', 'High'], ['moderate', 'Moderate'], ['low', 'Low']]} />
              <FilterSel label="Provider" value={f.provider} onChange={(v) => setF({ ...f, provider: v })} options={(provs.data ?? []).map((p) => [p.id, p.name])} />
              <FilterSel label="RPM" value={f.rpm} onChange={(v) => setF({ ...f, rpm: v })} options={[['yes', 'Enrolled'], ['no', 'Not enrolled']]} />
              <FilterSel label="Health ID" value={f.nhid} onChange={(v) => setF({ ...f, nhid: v })} options={[['yes', 'Linked'], ['no', 'Not linked']]} />
              <FilterSel label="Status" value={f.status} onChange={(v) => setF({ ...f, status: v })} options={[['active', 'Active'], ['disabled', 'Disabled']]} />
              {activeFilters > 0 && <button onClick={() => { setF(EMPTY); setView('all') }} className="col-span-2 md:col-span-3 xl:col-span-6 justify-self-start text-[12.5px] font-medium text-brand cursor-pointer">Clear all filters</button>}
            </div>
          )}
        </div>

        {sel.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 bg-panel text-white animate-fade-up">
            <span className="text-[13px] font-medium mr-2">{sel.size} selected</span>
            <Button size="sm" variant="dark" className="!bg-white/10 hover:!bg-white/15" icon={<Tag className="size-3.5" />} onClick={() => setBulk('category')}>Assign category</Button>
            {!care.scoped && <Button size="sm" variant="dark" className="!bg-white/10 hover:!bg-white/15" icon={<UserRoundCog className="size-3.5" />} onClick={() => setBulk('provider')}>Assign provider</Button>}
            <Button size="sm" variant="dark" className="!bg-white/10 hover:!bg-white/15" icon={<Download className="size-3.5" />} onClick={() => exportCsv(selected)}>Export CSV</Button>
            {role === 'admin' || role === 'provider' ? <Button size="sm" variant="dark" className="!bg-white/10 hover:!bg-rose-500/80" icon={<Ban className="size-3.5" />} onClick={() => setBulk('disable')}>Disable</Button> : null}
            <button onClick={() => setSel(new Set())} className="ml-auto text-[12.5px] text-white/60 hover:text-white cursor-pointer inline-flex items-center gap-1"><X className="size-3.5" /> Clear</button>
          </div>
        )}

        {loading ? <SkeletonRows rows={8} /> : !rows.length ? (
          <EmptyState icon={<Search />} title="No patients match" body="Try a different search or clear the filters." action={<Button variant="secondary" onClick={() => { setQ(''); setF(EMPTY); setView('all') }}>Reset</Button>} />
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11.5px] uppercase tracking-wide text-muted border-b border-line bg-stone-50/50">
                  <th className="pl-4 pr-1 py-3 w-8"><Checkbox checked={allChecked} onChange={(v) => setSel(v ? new Set(rows.map((r) => r.id)) : new Set())} /></th>
                  <th className="px-3 py-3 font-medium">{sortHead('name', 'Patient')}</th>
                  <th className="px-3 py-3 font-medium">{sortHead('age', 'Age/Sex')}</th>
                  <th className="px-3 py-3 font-medium">{sortHead('category', 'Category')}</th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap">Assigned provider</th>
                  <th className="px-3 py-3 font-medium">Conditions</th>
                  <th className="px-3 py-3 font-medium">{sortHead('risk', 'Risk')}</th>
                  <th className="px-3 py-3 font-medium text-center">RPM</th>
                  <th className="px-3 py-3 font-medium text-center whitespace-nowrap">Health ID</th>
                  <th className="px-3 py-3 font-medium">Membership</th>
                  <th className="px-3 py-3 font-medium whitespace-nowrap">{sortHead('lastVisit', 'Last visit')}</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((p) => {
                  const pr = providerMap[p.provider] as Provider | undefined
                  const ref = getPatientReferral(p.id)
                  return (
                    <tr key={p.id} onClick={() => nav(`/app/patients/${p.id}`)} className={cn('group cursor-pointer transition-colors', sel.has(p.id) ? 'bg-brand-50/60' : 'hover:bg-stone-50/80', fresh === p.id && 'bg-emerald-50/60', p.status === 'disabled' && 'opacity-60')}>
                      <td className="pl-4 pr-1 py-3" onClick={(e) => e.stopPropagation()}><Checkbox checked={sel.has(p.id)} onChange={(v) => setSel((s) => { const n = new Set(s); if (v) n.add(p.id); else n.delete(p.id); return n })} /></td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          <Avatar name={p.name} size={36} />
                          <div className="min-w-0">
                            <div className="font-medium text-ink flex items-center gap-1.5">{p.name}{RESTRICTED[p.id] && <span title="Restricted record · care team only"><Lock className="size-3.5 text-muted" /></span>}{fresh === p.id && <Badge tone="success">New</Badge>}</div>
                            <div className="text-[12px] text-muted tabular-nums flex items-center gap-1.5 flex-wrap">
                              <span>{p.mrn} · {p.city}</span>
                              {ref && ref.source !== 'self' && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-brand-50 text-brand-700 text-[11px] font-medium">
                                  {ref.source === 'hospital' ? <Building2 className="size-3" /> : <Stethoscope className="size-3" />}
                                  Ref: {(ref.source === 'hospital' ? ref.referrerFacility : ref.referrerName)?.split(' · ')[0]}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 tabular-nums whitespace-nowrap">{p.age} <span className="text-muted">· {p.sex}</span></td>
                      <td className="px-3 py-3"><Badge>{p.category}</Badge></td>
                      <td className="px-3 py-3 whitespace-nowrap">{pr ? <div className="flex items-center gap-2"><Avatar name={pr.name} size={22} /><span className="text-[13px]">{pr.name}</span></div> : '—'}</td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1 max-w-[260px]">
                          {p.conditions.slice(0, 2).map((c) => <span key={c} className="text-[12px] px-1.5 py-0.5 rounded-md bg-stone-100 text-stone-700 whitespace-nowrap">{c}</span>)}
                          {p.conditions.length > 2 && <span className="text-[12px] px-1.5 py-0.5 rounded-md bg-stone-100 text-muted">+{p.conditions.length - 2}</span>}
                          {!p.conditions.length && <span className="text-[12px] text-muted">None recorded</span>}
                        </div>
                      </td>
                      <td className="px-3 py-3"><StatusBadge status={p.risk} /></td>
                      <td className="px-3 py-3 text-center">{p.rpm ? <span title="Enrolled in RPM" className="inline-grid place-items-center size-7 rounded-lg bg-rose-50 text-rose-600"><HeartPulse className="size-4" /></span> : <span className="text-stone-300">—</span>}</td>
                      <td className="px-3 py-3 text-center">{p.nhid ? <span title={`NHID ${p.nhid}`} className="inline-grid place-items-center size-7 rounded-lg bg-emerald-50 text-emerald-600"><Fingerprint className="size-4" /></span> : <span title="Not linked" className="inline-grid place-items-center size-7 rounded-lg bg-stone-50 text-stone-300"><Fingerprint className="size-4" /></span>}</td>
                      <td className="px-3 py-3 whitespace-nowrap">{p.membership ? <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-ai"><Crown className="size-3.5" />{p.membership}</span> : <span className="text-muted text-[12.5px]">—</span>}</td>
                      <td className="px-3 py-3 whitespace-nowrap"><div className="text-[13px]">{fmtDate(p.lastVisit, { day: 'numeric', month: 'short' })}</div><div className="text-[11.5px] text-muted">{ago(p.lastVisit)}</div></td>
                      <td className="px-3 py-3"><StatusBadge status={p.status} /></td>
                      <td className="pr-4"><ChevronRight className="size-4 text-stone-300 group-hover:text-ink transition" /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {!loading && rows.length > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-line text-[12.5px] text-muted">
            <span>Showing <b className="text-ink tabular-nums">{rows.length}</b> of {care.scoped ? `${all.length} under your care` : (TOTAL_PATIENTS + all.length - 12).toLocaleString('en-IN')} · sorted by {sort.key === 'lastVisit' ? 'last visit' : sort.key}</span>
            {!care.scoped && <div className="flex items-center gap-1">
              <button className="h-8 px-3 rounded-lg border border-line bg-surface text-ink/50 cursor-not-allowed">Previous</button>
              <button onClick={() => toast.info('Loading next 25 patients…')} className="h-8 px-3 rounded-lg border border-line bg-surface hover:bg-stone-50 text-ink cursor-pointer">Next</button>
            </div>}
          </div>
        )}
      </Card>

      <RegisterModal open={regOpen} onClose={() => setRegOpen(false)} providers={provs.data ?? []} defaultProvider={care.scoped ? SIGNED_IN_PROVIDER : 'p6'} onCreated={(p) => { setData((l) => [p, ...(l ?? [])]); setFresh(p.id); setView('all'); setF(EMPTY); setQ('') }} />
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      <BulkModal kind={bulk} onClose={() => setBulk(null)} count={sel.size} providers={provs.data ?? []}
        onApply={async (value) => {
          const ids = [...sel]
          await bulkUpdatePatients(ids, {})
          setData((l) => l?.map((p) => (sel.has(p.id) ? { ...p, ...(bulk === 'category' ? { category: value } : bulk === 'provider' ? { provider: value } : { status: 'disabled' as const }) } : p)))
          toast.success(bulk === 'disable' ? `${ids.length} patient accounts disabled · portal access revoked` : `Updated ${ids.length} patient${ids.length > 1 ? 's' : ''} · ${bulk === 'category' ? `category set to ${value}` : `assigned to ${providerMap[value]?.name}`}`)
          setSel(new Set())
          setBulk(null)
        }} />
    </div>
  )
}

function FilterSel({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <Field label={label}>
      <Select value={value} onChange={(e) => onChange(e.target.value)} className="!h-9 text-[13px]">
        <option value="">Any</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </Select>
    </Field>
  )
}

function BulkModal({ kind, onClose, count, providers, onApply }: { kind: null | 'category' | 'provider' | 'disable'; onClose: () => void; count: number; providers: Provider[]; onApply: (v: string) => Promise<void> }) {
  const [v, setV] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setV(kind === 'category' ? CATEGORIES[1] : kind === 'provider' ? providers[0]?.id ?? '' : '') }, [kind]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal open={!!kind} onClose={onClose} size="sm"
      title={kind === 'category' ? 'Assign category' : kind === 'provider' ? 'Assign provider' : 'Disable patient accounts'}
      subtitle={`${count} patient${count > 1 ? 's' : ''} selected`}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant={kind === 'disable' ? 'danger' : 'primary'} loading={busy} onClick={async () => { setBusy(true); try { await onApply(v) } finally { setBusy(false) } }}>{kind === 'disable' ? 'Disable accounts' : 'Apply to all'}</Button>
      </>}>
      {kind === 'category' && <Field label="Category"><Select value={v} onChange={(e) => setV(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>}
      {kind === 'provider' && <Field label="Primary provider" hint="Patients will see this provider as their care lead in the app."><Select value={v} onChange={(e) => setV(e.target.value)}>{providers.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.department}</option>)}</Select></Field>}
      {kind === 'disable' && <div className="flex gap-3 p-3.5 rounded-xl bg-rose-50 text-rose-800 text-[13px]"><AlertTriangle className="size-5 shrink-0" />Patients will lose access to the portal and app. Clinical records are retained per the 10-year retention policy and the action is logged.</div>}
    </Modal>
  )
}

// ---------------- Signature pad ----------------
export function SignaturePad({ onChange, height = 140, label = 'Sign here' }: { onChange: (signed: boolean) => void; height?: number; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const [signed, setSigned] = useState(false)
  useEffect(() => {
    const c = ref.current!
    const r = c.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1
    c.width = r.width * dpr
    c.height = r.height * dpr
    const ctx = c.getContext('2d')!
    ctx.scale(dpr, dpr)
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#0b1d26'
  }, [])
  const pos = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  return (
    <div className="relative rounded-xl border border-dashed border-stone-300 bg-stone-50/50 overflow-hidden" style={{ height }}>
      <canvas ref={ref} className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
        onPointerDown={(e) => { drawing.current = true; (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId); const ctx = ref.current!.getContext('2d')!; const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y) }}
        onPointerMove={(e) => { if (!drawing.current) return; const ctx = ref.current!.getContext('2d')!; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); if (!signed) { setSigned(true); onChange(true) } }}
        onPointerUp={() => { drawing.current = false }} onPointerLeave={() => { drawing.current = false }} />
      {!signed && <div className="absolute inset-0 grid place-items-center pointer-events-none text-[13px] text-stone-400">{label}</div>}
      <div className="absolute left-4 right-4 bottom-7 border-b border-stone-300 pointer-events-none" />
      <span className="absolute left-4 bottom-2 text-[10.5px] text-stone-400 pointer-events-none">✕ Signature · {new Date().toLocaleDateString('en-GB')}</span>
      {signed && (
        <button type="button" onClick={() => { const c = ref.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setSigned(false); onChange(false) }} className="absolute top-2 right-2 inline-flex items-center gap-1 h-7 px-2 rounded-lg bg-surface border border-line text-[12px] text-muted hover:text-ink cursor-pointer">
          <Eraser className="size-3.5" /> Clear
        </button>
      )}
    </div>
  )
}

// ---------------- Register ----------------
const STEPS = ['Personal', 'Contact', 'Care', 'Consent']
function RegisterModal({ open, onClose, providers, onCreated, defaultProvider }: { open: boolean; onClose: () => void; providers: Provider[]; onCreated: (p: Patient) => void; defaultProvider: string }) {
  const toast = useToast()
  const blank = {
    first: '', last: '', dob: '', sex: 'F' as 'F' | 'M', blood: '', phone: '', email: '', city: 'Kathmandu', address: '', emergency: '',
    category: 'General', provider: defaultProvider, nhid: '', consentCare: true, consentData: false, consentTele: true,
    refSource: 'self' as ReferralSourceKind, refName: '', refFacility: '', refCode: '',
  }
  const [s, setS] = useState(blank)
  const [step, setStep] = useState(0)
  const [signed, setSigned] = useState(false)
  const [sms, setSms] = useState(true)
  const [mail, setMail] = useState(true)
  const [busy, setBusy] = useState(false)
  const [touched, setTouched] = useState(false)
  useEffect(() => { if (open) { setS(blank); setStep(0); setSigned(false); setTouched(false) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const up = <K extends keyof typeof blank>(k: K, v: (typeof blank)[K]) => setS((x) => ({ ...x, [k]: v }))
  const age = s.dob ? Math.max(0, Math.floor((Date.now() - new Date(s.dob).getTime()) / (365.25 * 86400000))) : null
  const errors: string[][] = [
    [!s.first && 'first', !s.last && 'last', !s.dob && 'dob'].filter(Boolean) as string[],
    [!/^\+?[\d\s-]{9,}$/.test(s.phone) && 'phone', s.email && !/^\S+@\S+\.\S+$/.test(s.email) && 'email'].filter(Boolean) as string[],
    [],
    [!signed && 'sign', !s.consentCare && 'care'].filter(Boolean) as string[],
  ]
  const err = (k: string) => touched && errors[step].includes(k)
  const next = () => { setTouched(true); if (!errors[step].length) { setStep(step + 1); setTouched(false) } }
  const submit = async () => {
    setTouched(true)
    if (errors[3].length) return
    setBusy(true)
    try {
      const p = await api.createPatient({ name: `${s.first} ${s.last}`.trim(), age: age ?? 30, sex: s.sex, phone: s.phone, email: s.email, city: s.city, category: s.category, provider: s.provider })
      await recordPatientReferral({
        patientId: p.id,
        source: s.refSource,
        referrerName: s.refSource !== 'self' ? s.refName.trim() || undefined : undefined,
        referrerFacility: s.refSource !== 'self' ? s.refFacility.trim() || undefined : undefined,
        referrerCode: s.refSource !== 'self' ? s.refCode.trim() || undefined : undefined,
        enrolledAt: new Date().toISOString(),
      })
      const ch = [sms && 'SMS', mail && s.email && 'email'].filter(Boolean) as string[]
      if (ch.length) await sendVerification(ch)
      toast.success(`${p.name} registered · ${p.mrn}${ch.length ? ` · verification sent by ${ch.join(' & ')}` : ''}`)
      onCreated(p)
      onClose()
    } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} size="lg" title="Register patient" subtitle="Admin-assisted registration. The patient receives a link to set their password and complete their profile."
      footer={<>
        {step > 0 && <Button variant="ghost" className="mr-auto" onClick={() => setStep(step - 1)}>Back</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        {step < 3 ? <Button onClick={next}>Continue</Button> : <Button loading={busy} icon={<Check className="size-4" />} onClick={submit}>Register patient</Button>}
      </>}>
      <div className="flex items-center gap-2 mb-6">
        {STEPS.map((l, i) => (
          <div key={l} className="flex items-center gap-2 flex-1 last:flex-none">
            <button onClick={() => i < step && setStep(i)} className={cn('flex items-center gap-2 text-[13px] font-medium shrink-0', i <= step ? 'text-ink' : 'text-muted', i < step && 'cursor-pointer')}>
              <span className={cn('size-6 rounded-full grid place-items-center text-[11.5px] font-semibold', i < step ? 'bg-brand text-white' : i === step ? 'bg-panel text-white' : 'bg-stone-100 text-muted')}>{i < step ? <Check className="size-3.5" /> : i + 1}</span>
              <span className="hidden sm:inline">{l}</span>
            </button>
            {i < STEPS.length - 1 && <span className={cn('h-px flex-1', i < step ? 'bg-brand' : 'bg-line')} />}
          </div>
        ))}
      </div>

      {step === 0 && (
        <div className="grid sm:grid-cols-2 gap-4 animate-fade-up">
          <Field label="First name"><Input autoFocus value={s.first} onChange={(e) => up('first', e.target.value)} placeholder="Sabina" className={cn(err('first') && '!border-rose-400')} /></Field>
          <Field label="Last name"><Input value={s.last} onChange={(e) => up('last', e.target.value)} placeholder="Tamang" className={cn(err('last') && '!border-rose-400')} /></Field>
          <Field label="Date of birth" hint={age !== null ? `${age} years` : undefined}><Input type="date" value={s.dob} onChange={(e) => up('dob', e.target.value)} className={cn(err('dob') && '!border-rose-400')} /></Field>
          <Field label="Sex">
            <div className="grid grid-cols-2 gap-2">{(['F', 'M'] as const).map((x) => <button key={x} type="button" onClick={() => up('sex', x)} className={cn('h-10 rounded-xl border text-sm font-medium cursor-pointer', s.sex === x ? 'border-brand bg-brand-50 text-brand-700' : 'border-line hover:bg-stone-50')}>{x === 'F' ? 'Female' : 'Male'}</button>)}</div>
          </Field>
          <Field label="Blood group (optional)"><Select value={s.blood} onChange={(e) => up('blood', e.target.value)}><option value="">Unknown</option>{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => <option key={b}>{b}</option>)}</Select></Field>
          <Field label="National Health ID (optional)" hint="Can be linked later from the chart."><Input icon={<Fingerprint />} value={s.nhid} onChange={(e) => up('nhid', e.target.value)} placeholder="91-XXXX-XXXX-XXXX" /></Field>
          {touched && errors[0].length > 0 && <p className="sm:col-span-2 text-[13px] text-rose-600">Please complete the highlighted fields.</p>}
        </div>
      )}
      {step === 1 && (
        <div className="grid sm:grid-cols-2 gap-4 animate-fade-up">
          <Field label="Mobile number"><Input autoFocus value={s.phone} onChange={(e) => up('phone', e.target.value)} placeholder="+977 98XXX XXXXX" className={cn(err('phone') && '!border-rose-400')} /></Field>
          <Field label="Email (optional)"><Input type="email" value={s.email} onChange={(e) => up('email', e.target.value)} placeholder="name@example.com" className={cn(err('email') && '!border-rose-400')} /></Field>
          <Field label="City"><Input value={s.city} onChange={(e) => up('city', e.target.value)} /></Field>
          <Field label="Address"><Input value={s.address} onChange={(e) => up('address', e.target.value)} placeholder="Street, ward" /></Field>
          <Field label="Emergency contact" className="sm:col-span-2"><Input value={s.emergency} onChange={(e) => up('emergency', e.target.value)} placeholder="Name · relationship · phone" /></Field>
          {touched && errors[1].length > 0 && <p className="sm:col-span-2 text-[13px] text-rose-600">Enter a valid mobile number{errors[1].includes('email') ? ' and email' : ''}.</p>}
        </div>
      )}
      {step === 2 && (
        <div className="space-y-4 animate-fade-up">
          <Field label="Patient category">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{CATEGORIES.map((c) => <button key={c} type="button" onClick={() => up('category', c)} className={cn('h-11 rounded-xl border text-[13px] font-medium cursor-pointer', s.category === c ? 'border-brand bg-brand-50 text-brand-700' : 'border-line hover:bg-stone-50')}>{c}</button>)}</div>
          </Field>
          <Field label="Assigned provider"><Select value={s.provider} onChange={(e) => up('provider', e.target.value)}>{providers.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.department}</option>)}</Select></Field>
          <div className="space-y-3 pt-1">
            <div className="text-[13px] font-medium text-ink/85">Inbound enrollment referral</div>
            <div className="grid sm:grid-cols-3 gap-2">
              {([
                ['self', 'Self / Walk-in', <Users key="s" className="size-4" />],
                ['doctor', 'Referred by Doctor', <Stethoscope key="d" className="size-4" />],
                ['hospital', 'Referred by Hospital', <Building2 key="h" className="size-4" />],
              ] as const).map(([id, label, icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => up('refSource', id)}
                  className={cn(
                    'h-10 px-3 rounded-xl border text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer',
                    s.refSource === id ? 'border-brand bg-brand-50 text-brand-700' : 'border-line hover:bg-stone-50',
                  )}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              ))}
            </div>
            {s.refSource !== 'self' && (
              <div className="grid sm:grid-cols-3 gap-3 rounded-xl bg-stone-50 border border-line p-3.5 animate-fade-up">
                <Field label={s.refSource === 'doctor' ? 'Referring doctor' : 'Referring clinician / desk'}>
                  <Input value={s.refName} onChange={(e) => up('refName', e.target.value)} placeholder="Dr. Dipak Gurung" />
                </Field>
                <Field label={s.refSource === 'hospital' ? 'Referring hospital' : 'Clinic / practice'}>
                  <Input value={s.refFacility} onChange={(e) => up('refFacility', e.target.value)} placeholder="Himal Care Hospital" />
                </Field>
                <Field label="Referral code">
                  <Input value={s.refCode} onChange={(e) => up('refCode', e.target.value)} placeholder="REF-HCH-209" />
                </Field>
              </div>
            )}
          </div>
          <div className="rounded-xl bg-ai-50/60 border border-ai-100 p-3.5 text-[13px] flex gap-2.5"><Sparkles className="size-4 text-ai shrink-0 mt-0.5" /><span>Category drives default care pathways, reminders and pricing. <b className="font-medium">{s.category}</b> patients get {s.category === 'Chronic care' ? 'quarterly reviews and RPM eligibility' : s.category === 'Maternity' ? 'antenatal visit schedule and Mother & Baby plan offer' : s.category === 'Senior care' ? 'senior citizen discount and home sample collection' : 'standard reminders and annual health check offer'}.</span></div>
        </div>
      )}
      {step === 3 && (
        <div className="space-y-4 animate-fade-up">
          <div className="space-y-2.5 rounded-xl border border-line p-4">
            <Checkbox checked={s.consentCare} onChange={(v) => up('consentCare', v)} label={<span>Consent to treatment and processing of health data for care <span className="text-rose-600">*</span></span>} />
            <Checkbox checked={s.consentTele} onChange={(v) => up('consentTele', v)} label="Consent to telemedicine (video & text consultations)" />
            <Checkbox checked={s.consentData} onChange={(v) => up('consentData', v)} label="Share de-identified data for quality improvement & research" />
          </div>
          <Field label={<span className="flex items-center justify-between">Patient eSignature {err('sign') && <span className="text-rose-600 text-[12px] font-normal">Signature required</span>}</span>} hint="Hand the device to the patient, or capture on the front-desk signature pad.">
            <SignaturePad onChange={setSigned} label="Patient signs here" />
          </Field>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-line p-3"><Toggle checked={sms} onChange={setSms} label={<span className="inline-flex items-center gap-1.5"><MessageSquare className="size-4" /> Verification SMS</span>} description={s.phone || 'Mobile number'} /></div>
            <div className="rounded-xl border border-line p-3"><Toggle checked={mail} onChange={setMail} label={<span className="inline-flex items-center gap-1.5"><Mail className="size-4" /> Verification email</span>} description={s.email || 'No email provided'} /></div>
          </div>
        </div>
      )}
    </Modal>
  )
}

// ---------------- Bulk import ----------------
function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const [stage, setStage] = useState<'upload' | 'map' | 'validate' | 'importing' | 'done'>('upload')
  const [file, setFile] = useState<{ name: string; size: number } | null>(null)
  const [drag, setDrag] = useState(false)
  const [map, setMap] = useState<string[]>(TARGET_FIELDS.slice(0, IMPORT_COLUMNS.length))
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<{ imported: number; skipped: number; errors: string[] } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const TOTAL = 248
  useEffect(() => { if (open) { setStage('upload'); setFile(null); setProgress(0); setResult(null); setMap(['name', 'phone', 'email', 'dob', 'sex', 'category', 'city', '— skip —']) } }, [open])
  const pick = (f?: File | null) => { if (!f) return; setFile({ name: f.name, size: f.size }); setTimeout(() => setStage('map'), 500) }
  const run = async () => {
    setStage('importing')
    setProgress(0)
    const t = setInterval(() => setProgress((p) => Math.min(94, p + 3 + Math.random() * 7)), 120)
    const r = await api.bulkImport(TOTAL)
    clearInterval(t)
    setProgress(100)
    setResult(r)
    setTimeout(() => setStage('done'), 300)
    toast.success(`${r.imported} patients imported · welcome SMS queued`)
  }
  const errorsCount = IMPORT_SAMPLE.filter((r) => r.error).length
  return (
    <Modal open={open} onClose={onClose} size="lg" title="Bulk import patients" subtitle="Migrate from your HIS or a spreadsheet. CSV, XLSX or XLS up to 50,000 rows."
      footer={stage === 'map' ? <><Button variant="ghost" className="mr-auto" onClick={() => setStage('upload')}>Back</Button><Button onClick={() => setStage('validate')}>Validate data</Button></>
        : stage === 'validate' ? <><Button variant="ghost" className="mr-auto" onClick={() => setStage('map')}>Back</Button><Button onClick={run} icon={<Upload className="size-4" />}>Import {TOTAL - 2} valid rows</Button></>
          : stage === 'done' ? <Button onClick={onClose}>Done</Button> : undefined}>
      <div className="flex items-center gap-2 mb-5 text-[12.5px]">
        {['Upload', 'Map columns', 'Validate', 'Import'].map((l, i) => {
          const idx = { upload: 0, map: 1, validate: 2, importing: 3, done: 3 }[stage]
          return <span key={l} className={cn('flex items-center gap-1.5 font-medium', i <= idx ? 'text-ink' : 'text-muted')}><span className={cn('size-5 rounded-full grid place-items-center text-[10.5px]', i < idx || stage === 'done' ? 'bg-brand text-white' : i === idx ? 'bg-panel text-white' : 'bg-stone-100')}>{i < idx || stage === 'done' ? <Check className="size-3" /> : i + 1}</span>{l}{i < 3 && <ChevronRight className="size-3.5 text-stone-300" />}</span>
        })}
      </div>

      {stage === 'upload' && (
        <div>
          <div onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]) }} onClick={() => inputRef.current?.click()}
            className={cn('rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition', drag ? 'border-brand bg-brand-50' : 'border-stone-300 hover:border-brand-200 hover:bg-brand-50/40')}>
            <input ref={inputRef} type="file" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
            {file ? (
              <div className="flex flex-col items-center gap-2"><FileSpreadsheet className="size-10 text-brand" /><div className="font-medium">{file.name}</div><div className="text-[12.5px] text-muted">Reading file…</div></div>
            ) : (
              <>
                <div className="mx-auto size-14 rounded-2xl bg-brand-50 text-brand grid place-items-center"><Upload className="size-6" /></div>
                <div className="mt-4 font-semibold">Drop your file here, or click to browse</div>
                <div className="text-[13px] text-muted mt-1">CSV, Excel (.xlsx, .xls) · max 25 MB</div>
              </>
            )}
          </div>
          <div className="mt-4 flex items-center justify-between text-[13px]">
            <span className="text-muted">Need a template? Columns: name, mobile, email, DOB, sex, category.</span>
            <button className="font-medium text-brand cursor-pointer" onClick={() => {
              const blob = new Blob(['Full name,Mobile,Email address,Date of birth,Gender,Patient type,City\n'], { type: 'text/csv' })
              const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'patient-import-template.csv'; a.click()
            }}>Download template</button>
          </div>
        </div>
      )}

      {stage === 'map' && (
        <div className="animate-fade-up">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-stone-50 border border-line mb-4">
            <FileSpreadsheet className="size-5 text-brand" /><span className="text-sm font-medium flex-1 truncate">{file?.name}</span><span className="text-[12.5px] text-muted">{TOTAL} rows · {IMPORT_COLUMNS.length} columns</span>
          </div>
          <div className="rounded-2xl border border-line divide-y divide-line">
            <div className="grid grid-cols-[1fr_24px_1fr] gap-3 px-4 py-2 text-[11.5px] uppercase tracking-wide text-muted font-medium"><span>Column in file</span><span /><span>SOH field</span></div>
            {IMPORT_COLUMNS.map((c, i) => (
              <div key={c} className="grid grid-cols-[1fr_24px_1fr] gap-3 items-center px-4 py-2.5">
                <div><div className="text-[13.5px] font-medium">{c}</div><div className="text-[11.5px] text-muted truncate">e.g. {['Sabina Tamang', '+977 98010 55123', 'sabina.t@example.com', '14/03/1987', 'F', 'General', 'Kathmandu', 'Dr. Arjun Thapa'][i]}</div></div>
                <ChevronRight className="size-4 text-stone-300" />
                <div className="flex items-center gap-2">
                  <Select value={map[i]} onChange={(e) => setMap((m) => m.map((x, j) => (j === i ? e.target.value : x)))} className="!h-9 text-[13px]">{TARGET_FIELDS.map((t) => <option key={t}>{t}</option>)}</Select>
                  {map[i] !== '— skip —' && <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12.5px] text-muted flex items-center gap-1.5"><Sparkles className="size-3.5 text-ai" /> Columns auto-matched by header name — 7 of 8 mapped.</p>
        </div>
      )}

      {stage === 'validate' && (
        <div className="animate-fade-up">
          <div className="grid grid-cols-3 gap-3 mb-4">
            <div className="rounded-xl bg-emerald-50 p-3"><div className="text-xl font-semibold tabular-nums text-emerald-700">{TOTAL - 2}</div><div className="text-[12px] text-emerald-800">Ready to import</div></div>
            <div className="rounded-xl bg-rose-50 p-3"><div className="text-xl font-semibold tabular-nums text-rose-700">{errorsCount}</div><div className="text-[12px] text-rose-800">Errors (will skip)</div></div>
            <div className="rounded-xl bg-amber-50 p-3"><div className="text-xl font-semibold tabular-nums text-amber-700">11</div><div className="text-[12px] text-amber-800">Possible duplicates merged</div></div>
          </div>
          <div className="overflow-x-auto scroll-thin rounded-2xl border border-line">
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-muted border-b border-line bg-stone-50/60">{['Row', 'Name', 'Mobile', 'Email', 'DOB', 'Sex', 'Category', ''].map((h) => <th key={h} className="px-3 py-2 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {IMPORT_SAMPLE.map((r) => (
                  <tr key={r.row} className={cn(r.error && 'bg-rose-50/50')}>
                    <td className="px-3 py-2 tabular-nums text-muted">{r.row}</td>
                    <td className="px-3 py-2 whitespace-nowrap font-medium">{r.name}</td>
                    <td className={cn('px-3 py-2 whitespace-nowrap tabular-nums', r.error.includes('phone') && 'text-rose-600 font-medium')}>{r.phone}</td>
                    <td className={cn('px-3 py-2 whitespace-nowrap', r.error.includes('email') && 'text-rose-600 font-medium')}>{r.email}</td>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">{r.dob}</td>
                    <td className="px-3 py-2">{r.sex}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.category}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.error ? <Badge tone="danger"><AlertTriangle className="size-3" />{r.error}</Badge> : <CheckCircle2 className="size-4 text-emerald-500" />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[12px] text-muted">Showing first 7 of {TOTAL} rows.</p>
        </div>
      )}

      {stage === 'importing' && (
        <div className="py-10 text-center animate-fade-up">
          <div className="mx-auto size-14 rounded-2xl bg-brand-50 text-brand grid place-items-center"><Upload className="size-6 animate-pulse" /></div>
          <div className="mt-4 font-semibold">Importing patients…</div>
          <div className="text-[13px] text-muted mt-1 tabular-nums">{Math.round((progress / 100) * TOTAL)} of {TOTAL} rows · creating MRNs & sending invites</div>
          <Progress value={progress} className="mt-5 max-w-md mx-auto" />
        </div>
      )}

      {stage === 'done' && result && (
        <div className="py-6 text-center animate-fade-up">
          <div className="mx-auto size-14 rounded-full bg-emerald-50 text-emerald-600 grid place-items-center"><CheckCircle2 className="size-7" /></div>
          <div className="mt-4 font-display text-2xl font-semibold">{result.imported} patients imported</div>
          <div className="text-[13px] text-muted mt-1">{result.skipped} rows skipped · welcome SMS queued for delivery</div>
          <div className="mt-5 text-left max-w-md mx-auto rounded-xl border border-line divide-y divide-line">
            {result.errors.map((e) => <div key={e} className="flex items-center gap-2 px-3 py-2 text-[13px]"><AlertTriangle className="size-4 text-rose-500" />{e}</div>)}
          </div>
          <button className="mt-4 text-[13px] font-medium text-brand cursor-pointer" onClick={() => {
            const blob = new Blob(['row,error\n' + result.errors.map((e) => `"${e}"`).join('\n')], { type: 'text/csv' })
            const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'import-errors.csv'; a.click()
          }}>Download error report</button>
        </div>
      )}
    </Modal>
  )
}
