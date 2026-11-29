import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  Activity, AlertTriangle, Archive, Bookmark, BookmarkPlus, Building2, CalendarRange, CheckCircle2, ChevronDown, Download, FileJson, FileSpreadsheet, Gauge, Layers,
  Lightbulb, Lock, Pause, Play, Radio, RotateCcw, ScrollText, Search, Siren, Timer, X,
} from '../../../../components/icons'
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, Segmented, Select, Skeleton, SkeletonRows, Stat } from '../../../../components/ui'
import { brandSlug, useAsync, useBrand, useSession, useToast } from '../../../../lib/hooks'
import {
  errorGroups, exportLogs, flatten, HOME_TENANT, logAccess, logStats, PROFILE, searchLogs, SAVED_VIEWS_DEFAULT, sourceLabel, sourcesFor, tailEvent, TENANTS,
  type LogEvent, type LogQuery, type LogSource, type LogStatus, type RangeId,
} from '../../../../lib/mock/logs'
import { ago, cn } from '../../../../lib/utils'
import { columnsFor, hospitalCol } from './columns'
import { actionFor, IncidentModal, LogDrawer } from './LogDrawer'
import { ChartTip, fmtMs, MenuItem, Popover, SOURCE_ICON, SourceGlyph } from './shared'
import { Mounted } from '../../../../components/motion'

const RANGES: { id: RangeId; label: string }[] = [{ id: '15m', label: '15m' }, { id: '1h', label: '1h' }, { id: '24h', label: '24h' }, { id: '7d', label: '7d' }, { id: 'custom', label: 'Custom' }]
const PAGE = 50
// Settings → Integrations links here with connector ids; map them to a source + pre-filter.
const CONNECTORS: Record<string, [LogSource, string, string]> = {
  'his-adt': ['hl7', 'ADT', 'HIS — HL7 v2 ADT feed'], 'his-fhir': ['hl7', 'FHIR', 'HIS — FHIR'], 'emr-fhir': ['hl7', 'FHIR', 'EMR — FHIR R4'], lis: ['hl7', 'LIS', 'LIS — laboratory results'],
  'ris-pacs': ['hl7', 'RIS', 'RIS / PACS — imaging'], pacs: ['hl7', 'RIS', 'RIS / PACS — imaging'], nhid: ['nhid', 'NHID', 'National Health ID gateway'], abdm: ['nhid', 'ABDM', 'ABDM gateway'],
  esewa: ['payments', 'eSewa', 'eSewa'], khalti: ['payments', 'Khalti', 'Khalti'], fonepay: ['payments', 'Fonepay', 'Fonepay'], card: ['payments', 'Card', 'Card acquiring'], upi: ['payments', 'UPI', 'UPI'],
  sms: ['messaging', 'SMS', 'SMS'], sparrow: ['messaging', 'Sparrow', 'Sparrow SMS'], whatsapp: ['messaging', 'WhatsApp', 'WhatsApp Business'], email: ['messaging', 'Email', 'Email'],
  'apple-health': ['devices', 'Apple Health', 'Apple Health'], 'google-health': ['devices', 'Google Health Connect', 'Google Health Connect'], 'health-connect': ['devices', 'Google Health Connect', 'Google Health Connect'],
  omron: ['devices', 'Omron', 'Omron Connect'], dexcom: ['devices', 'Dexcom', 'Dexcom CGM'], ble: ['devices', '', 'Bluetooth devices'],
  erp: ['api', '', 'ERP'], tally: ['api', '', 'Tally Prime'], sap: ['api', '', 'SAP S/4HANA'], gcal: ['api', '', 'Google Calendar'], mscal: ['api', '', 'Microsoft 365 Calendar'], calendar: ['api', '', 'Calendar'],
}
type Resolved = { source: LogSource | 'all'; q: string; connector?: string; unknown?: boolean }
function resolveLink(s: string | null, qp: string | null, valid: (x: string) => boolean): Resolved {
  if (!s) return { source: 'all', q: qp ?? '' }
  if (valid(s)) return { source: s as LogSource, q: qp ?? '' }
  const c = CONNECTORS[s] ?? (/pay|razor|stripe|fonepay|imepay|connectips/i.test(s) ? (['payments', '', s] as [LogSource, string, string]) : /cal(endar)?$/i.test(s) ? (['api', '', s] as [LogSource, string, string]) : null)
  if (c) return { source: c[0], q: qp ?? c[1], connector: c[2] }
  return { source: 'all', q: qp ?? (s === 'telephony' ? '' : s), unknown: true }
}
const VIEWS_KEY = 'soh.logs.views'
type View = { id: string; name: string; q: Partial<LogQuery> }
const loadViews = (): View[] => { try { return JSON.parse(localStorage.getItem(VIEWS_KEY) || '[]') as View[] } catch { return [] } }

export default function LogsPage() {
  const { role } = useSession()
  const { brand } = useBrand()
  const toast = useToast()
  const [sp, setSp] = useSearchParams()
  const isPlatform = role === 'superadmin' || role === 'operator'
  const network = isPlatform
  const canAct = role === 'admin' || role === 'superadmin' || role === 'operator'
  const SRC = sourcesFor(network)
  const isSource = (s: string | null): s is LogSource => !!s && SRC.some((x) => x.id === s)
  // Admins see their own hospital under its current (white-label) brand name.
  const tName = useCallback((id: string) => (id === 'all' ? 'All hospitals' : !network && id === HOME_TENANT ? brand.name : TENANTS.find((t) => t.id === id)?.name ?? brand.name), [brand.name, network])
  const tShort = (id: string) => (!network && id === HOME_TENANT ? brand.short : TENANTS.find((t) => t.id === id)?.short ?? id)

  const navigate = useNavigate()
  const initial = resolveLink(sp.get('source'), sp.get('q'), isSource)
  const [link, setLink] = useState<Resolved | null>(initial.connector || initial.unknown ? { ...initial, connector: initial.connector ?? sp.get('source') ?? '' } : null)
  const [q, setQ] = useState<LogQuery>(() => ({ network, tenant: network ? 'all' : HOME_TENANT, range: '24h', source: initial.source, status: 'all', q: initial.q }))
  const [search, setSearch] = useState(q.q)
  const key = JSON.stringify(q)
  const list = useAsync(() => searchLogs(q), [key])
  const stats = useAsync(() => logStats(q), [key])
  const errs = useAsync(() => errorGroups(q), [q.tenant, q.range, q.source, q.from, q.to])
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<LogEvent | null>(null)
  const [tail, setTail] = useState(false)
  const [hover, setHover] = useState(false)
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  const [buffered, setBuffered] = useState(0)
  const [customOpen, setCustomOpen] = useState(false)
  const [saveOpen, setSaveOpen] = useState(false)
  const [views, setViews] = useState<View[]>(loadViews)
  const [redeliver, setRedeliver] = useState<LogEvent | null>(null)
  const [incident, setIncident] = useState<{ title: string; detail: string } | null>(null)
  const [exporting, setExporting] = useState<string | null>(null)

  useEffect(() => { logAccess(`Integration logs · ${tName(q.tenant)}`) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // deep link: ?source= & ?q=
  useEffect(() => {
    const s = sp.get('source')
    if (s === 'config') { navigate('/app/audit?tab=changes', { replace: true }); return }
    const r = resolveLink(s, sp.get('q'), isSource)
    if (r.connector || r.unknown) setLink({ ...r, connector: r.connector ?? s ?? '' })
    if (r.source !== q.source || r.q !== q.q) { setQ((x) => ({ ...x, source: r.source, q: r.q })); setSearch(r.q) }
  }, [sp]) // eslint-disable-line react-hooks/exhaustive-deps
  const patch = (p: Partial<LogQuery>) => {
    const next = { ...q, ...p }
    setQ(next); setPage(1)
    if ('source' in p) setLink(null)
    if ('source' in p || 'q' in p) {
      const n = new URLSearchParams(sp)
      if (next.source === 'all') n.delete('source'); else n.set('source', next.source)
      if (next.q) n.set('q', next.q); else n.delete('q')
      setSp(n, { replace: true })
    }
  }
  useEffect(() => { const t = window.setTimeout(() => { if (search !== q.q) patch({ q: search }) }, 350); return () => window.clearTimeout(t) }, [search]) // eslint-disable-line react-hooks/exhaustive-deps

  // Live tail
  const hoverRef = useRef(hover); hoverRef.current = hover
  useEffect(() => {
    if (!tail) return
    const t = window.setInterval(() => {
      if (hoverRef.current) { setBuffered((b) => b + 1); return }
      const e = tailEvent(q)
      if (q.status !== 'all' && e.status !== q.status) return
      list.setData((d) => (d ? { ...d, rows: [e, ...d.rows].slice(0, 600), matched: d.matched + 1 } : d))
      setFresh((f) => new Set(f).add(e.id))
      window.setTimeout(() => setFresh((f) => { const n = new Set(f); n.delete(e.id); return n }), 2600)
    }, 2200)
    return () => window.clearInterval(t)
  }, [tail, key]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!hover && buffered) { setBuffered(0); toast.info(`Live tail resumed — ${buffered} new event${buffered > 1 ? 's' : ''} arrived while paused`); setTail((t) => t) } }, [hover]) // eslint-disable-line react-hooks/exhaustive-deps

  const rows = list.data?.rows ?? []
  const shown = rows.slice(0, page * PAGE)
  const cols = columnsFor(q.source, q.tenant === 'all' ? hospitalCol(tShort) : undefined)
  const addEvent = (e: LogEvent) => {
    list.setData((d) => (d ? { ...d, rows: [e, ...d.rows] } : d))
    setFresh((f) => new Set(f).add(e.id))
    window.setTimeout(() => setFresh((f) => { const n = new Set(f); n.delete(e.id); return n }), 4000)
  }

  const applyView = (v: View) => {
    const next = { ...q, source: 'all' as const, status: 'all' as const, q: '', ...v.q }
    setQ(next); setSearch(next.q); setPage(1)
    const n = new URLSearchParams(); if (next.source !== 'all') n.set('source', next.source); if (next.q) n.set('q', next.q); setSp(n, { replace: true })
    toast.info(`Applied view “${v.name}”`)
  }
  const doExport = async (fmt: 'csv' | 'ndjson') => {
    if (!rows.length) { toast.error('Nothing to export — adjust filters first'); return }
    setExporting(fmt)
    const flat = rows.map(flatten)
    let blob: Blob
    if (fmt === 'csv') {
      const head = Array.from(new Set(flat.flatMap((r) => Object.keys(r))))
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
      blob = new Blob([[head.join(','), ...flat.map((r) => head.map((h) => esc(r[h])).join(','))].join('\n')], { type: 'text/csv;charset=utf-8' })
    } else blob = new Blob([flat.map((r) => JSON.stringify(r)).join('\n')], { type: 'application/x-ndjson' })
    await exportLogs(fmt, rows.length, `${q.source === 'all' ? 'All sources' : sourceLabel(q.source)} · ${q.range} · ${tName(q.tenant)}`)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = `${brandSlug()}-integration-logs-${q.source}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '')}.${fmt === 'csv' ? 'csv' : 'ndjson'}`; a.click()
    URL.revokeObjectURL(url)
    setExporting(null)
    toast.success(`Exported ${rows.length.toLocaleString()} events as ${fmt.toUpperCase()} — PHI masked, export recorded in the audit trail`)
  }

  const s = stats.data
  const sourceCounts = s?.perSource
  const rangeLabel = q.range === 'custom' && q.from && q.to ? `${new Date(q.from).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })} – ${new Date(q.to).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}` : { '15m': 'last 15 minutes', '1h': 'last hour', '24h': 'last 24 hours', '7d': 'last 7 days', custom: 'custom range' }[q.range]

  return (
    <div className="min-w-0">
      {/* z-20 keeps the header popovers above the animated cards below */}
      <div className="relative z-20">
      <PageHeader
        eyebrow="Administration"
        title="Integration & delivery logs"
        subtitle={`Every message ${isPlatform ? 'each hospital on the network' : brand.short} exchanges with third parties — APIs, webhooks, HL7/FHIR, payments, messaging, Health ID, devices and AI — traceable end to end.`}
        actions={<>
          <Popover width={300} trigger={(o, t) => <Button variant="secondary" icon={<Bookmark className="size-4" />} onClick={t} aria-expanded={o}>Saved views <ChevronDown className="size-3.5 -mr-1" /></Button>}>
            {(close) => <>
              <div className="px-3 pt-1.5 pb-1 text-[11px] uppercase tracking-wider text-muted font-semibold">Team views</div>
              {SAVED_VIEWS_DEFAULT.filter((v) => network || v.q.source !== 'telephony').map((v) => <MenuItem key={v.id} icon={SOURCE_ICON[v.q.source as LogSource]} hint={`${sourceLabel(v.q.source as LogSource)} · ${v.q.status} · ${v.q.range}`} onClick={() => { applyView(v); close() }}>{v.name}</MenuItem>)}
              {views.length > 0 && <div className="px-3 pt-2 pb-1 text-[11px] uppercase tracking-wider text-muted font-semibold border-t border-line mt-1">My views</div>}
              {views.map((v) => <MenuItem key={v.id} icon={<Bookmark />} hint={`${v.q.source === 'all' ? 'All sources' : sourceLabel(v.q.source as LogSource)} · ${v.q.status} · ${v.q.range}${v.q.q ? ` · “${v.q.q}”` : ''}`} onClick={() => { applyView(v); close() }}>{v.name}</MenuItem>)}
              <div className="border-t border-line mt-1 pt-1"><MenuItem icon={<BookmarkPlus />} onClick={() => { setSaveOpen(true); close() }}>Save current view…</MenuItem></div>
            </>}
          </Popover>
          <Popover width={280} trigger={(o, t) => <Button variant="secondary" icon={<Download className="size-4" />} loading={!!exporting} onClick={t} aria-expanded={o}>Export</Button>}>
            {(close) => <>
              <MenuItem icon={<FileSpreadsheet />} hint={`${rows.length.toLocaleString()} rows · spreadsheet-friendly`} onClick={() => { close(); doExport('csv') }}>CSV</MenuItem>
              <MenuItem icon={<FileJson />} hint="One JSON object per line · for SIEM / jq" onClick={() => { close(); doExport('ndjson') }}>NDJSON</MenuItem>
              <p className="px-3 py-2 text-[11.5px] text-muted border-t border-line mt-1 flex gap-1.5"><Lock className="size-3.5 shrink-0 mt-0.5" />PHI is always masked in exports. Each export is audited.</p>
            </>}
          </Popover>
          <Button variant={tail ? 'dark' : 'primary'} icon={tail ? <Pause className="size-4" /> : <Radio className="size-4" />} onClick={() => { setTail((t) => !t); toast.info(tail ? 'Live tail stopped' : 'Live tail on — new events stream in every few seconds') }}>{tail ? 'Stop live tail' : 'Live tail'}</Button>
        </>}
      />
      </div>

      {/* Filters */}
      <Card className="p-4 mb-4 animate-fade-up">
        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="overflow-x-auto scroll-thin -mx-1 px-1 shrink-0">
            <Segmented value={q.range} onChange={(r) => (r === 'custom' ? setCustomOpen(true) : patch({ range: r, from: undefined, to: undefined }))} options={RANGES.map((r) => ({ id: r.id, label: r.id === 'custom' ? <><CalendarRange className="size-3.5" />{q.range === 'custom' ? 'Custom ✓' : 'Custom'}</> : r.label }))} />
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-3 flex-1 min-w-0">
            <Select aria-label="Status" value={q.status} onChange={(e) => patch({ status: e.target.value as LogStatus | 'all' })} className="sm:w-40">
              <option value="all">All statuses</option><option value="success">Success</option><option value="failed">Failed</option><option value="retrying">Retrying</option><option value="pending">Pending</option>
            </Select>
            {isPlatform ? (
              <Select aria-label="Hospital" value={q.tenant} onChange={(e) => patch({ tenant: e.target.value })} className="sm:w-64">
                <option value="all">All hospitals ({TENANTS.length})</option>
                {TENANTS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            ) : (
              <span className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-stone-50 border border-line text-[13px] text-muted min-w-0" title="Your account is scoped to this hospital"><Building2 className="size-4 shrink-0" /><span className="truncate">{brand.name}</span><Lock className="size-3 shrink-0" /></span>
            )}
            <div className="col-span-2 sm:flex-1 sm:min-w-[260px] relative">
              <Input icon={<Search />} placeholder="Correlation / trace ID, txn ID, error code, MRN…" value={search} onChange={(e) => setSearch(e.target.value)} className="pr-9" />
              {search && <button type="button" aria-label="Clear search" onClick={() => { setSearch(''); patch({ q: '' }) }} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted hover:text-ink cursor-pointer"><X className="size-4" /></button>}
            </div>
          </div>
        </div>
        <div className="mt-3 -mx-1 px-1 overflow-x-auto scroll-thin">
          <div className="flex gap-2 w-max">
            {([{ id: 'all', label: 'All sources' }, ...SRC] as { id: LogSource | 'all'; label: string }[]).map((src) => {
              const on = q.source === src.id
              const c = src.id === 'all' ? (sourceCounts ? Object.values(sourceCounts).reduce((a, b) => a + b.total, 0) : null) : sourceCounts?.[src.id]?.total
              const fails = src.id !== 'all' ? sourceCounts?.[src.id]?.failed : undefined
              return (
                <button key={src.id} type="button" aria-pressed={on} onClick={() => patch({ source: src.id })}
                  className={cn('inline-flex items-center gap-2 h-9 pl-2.5 pr-3 rounded-xl border text-[13px] font-medium whitespace-nowrap transition cursor-pointer', on ? 'bg-panel text-white border-panel' : 'bg-surface border-line text-ink/80 hover:border-stone-300')}>
                  <span className="[&>svg]:size-4 opacity-80">{src.id === 'all' ? <Layers /> : SOURCE_ICON[src.id]}</span>{src.label}
                  {q.source === 'all' || on ? c != null && <span className={cn('text-[11px] tabular-nums px-1.5 rounded-md', on ? 'bg-white/15' : 'bg-stone-100 text-stone-600')}>{compact(c)}</span> : null}
                  {!!fails && fails > 0 && <span className={cn('text-[11px] tabular-nums px-1.5 rounded-md', on ? 'bg-rose-500/30 text-rose-100' : 'bg-rose-50 text-rose-700')}>{compact(fails)} err</span>}
                </button>
              )
            })}
          </div>
        </div>
      </Card>

      {link && (
        <div className="mb-4 rounded-xl bg-brand-50 ring-1 ring-inset ring-brand-200 px-4 py-2.5 text-[13px] text-brand-700 flex flex-wrap items-center gap-2 animate-fade-up">
          <Bookmark className="size-4 shrink-0" />
          {link.unknown && link.connector === 'telephony' ? <span>Contact-centre telephony logs are held by the network operator (Second Option Health) — showing your hospital’s own sources.</span> : link.unknown ? <span>No log source called <code className="font-mono">{link.connector}</code> — showing all sources searched for it.</span>
            : <span>Showing logs for connector <b className="font-semibold">{link.connector}</b> ({sourceLabel(link.source as LogSource)}{link.q ? `, filtered on “${link.q}”` : ''}).</span>}
          <button type="button" className="ml-auto font-medium hover:underline cursor-pointer" onClick={() => { setLink(null); setSearch(''); patch({ source: 'all', q: '' }) }}>Clear</button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-4 animate-fade-up">
        {!s || stats.loading ? Array.from({ length: 5 }).map((_, i) => <Card key={i} className={cn('p-5', i === 4 && 'col-span-2 lg:col-span-1')}><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-20 mt-3" /><Skeleton className="h-3 w-28 mt-3" /></Card>) : <>
          <Stat label="Total events" value={s.total.toLocaleString()} icon={<Activity />} hint={rangeLabel} />
          <Stat label="Success rate" value={`${(s.successRate * 100).toFixed(2)}%`} icon={<CheckCircle2 />} tone={s.successRate > 0.99 ? 'success' : 'warning'} hint={`SLO 99.5% · ${s.successRate >= 0.995 ? 'met' : 'at risk'}`} />
          <Stat label="Failures" value={s.failed.toLocaleString()} icon={<AlertTriangle />} tone="danger" hint={`${errs.data?.length ?? '—'} distinct error codes`} />
          <Stat label="p95 latency" value={fmtMs(s.p95)} icon={<Timer />} tone="ai" hint={q.source === 'all' ? 'volume-weighted' : `budget ${fmtMs(Math.round(PROFILE[q.source].p95 * 1.5))}`} />
          <div className="col-span-2 lg:col-span-1"><Stat label="Retries pending" value={s.retrying.toLocaleString()} icon={<RotateCcw />} tone="warning" hint="exponential backoff, max 5" /></div>
        </>}
      </div>

      <div className="grid xl:grid-cols-[1.65fr_1fr] gap-4 mb-4 animate-fade-up">
        <Card className="min-w-0">
          <CardHeader icon={<Gauge />} title="Volume & errors" subtitle={`${q.source === 'all' ? 'All sources' : sourceLabel(q.source)} · ${rangeLabel} · ${tName(q.tenant)}`}
            action={<div className="hidden sm:flex items-center gap-3 text-[12px] text-muted">{[['Success', 'var(--brand)'], ['Retrying', '#f5a524'], ['Failed', '#e11d48']].map(([l, c]) => <span key={l} className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: c }} />{l}</span>)}</div>} />
          <div className="h-64 px-2 pb-4">
            {!s || stats.loading ? <div className="px-3 h-full"><Skeleton className="h-full" /></div> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={s.buckets} margin={{ top: 4, right: 12, left: 0, bottom: 0 }} barCategoryGap="18%">
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={28} />
                  <YAxis tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} width={44} tickFormatter={compact} />
                  <Tooltip cursor={{ fill: 'rgba(11,29,38,0.03)' }} content={(p) => <ChartTip {...(p as unknown as Parameters<typeof ChartTip>[0])} />} />
                  <Bar dataKey="ok" name="Success" stackId="a" fill="var(--brand)" />
                  <Bar dataKey="retrying" name="Retrying" stackId="a" fill="#f5a524" />
                  <Bar dataKey="failed" name="Failed" stackId="a" fill="#e11d48" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="min-w-0 flex flex-col">
          <CardHeader icon={<Lightbulb />} title="Error analysis" subtitle="Grouped by code, with the likely fix" />
          <div className="px-5 pb-5 flex-1 overflow-y-auto scroll-thin max-h-[300px] xl:max-h-[256px]">
            {errs.loading ? <SkeletonRows rows={3} /> : !errs.data?.length ? (
              <div className="py-8 text-center text-[13px] text-muted"><CheckCircle2 className="size-6 text-emerald-500 mx-auto mb-2" />No errors in this window.</div>
            ) : (
              <ul className="space-y-2.5">
                {errs.data.map((e) => (
                  <li key={e.code} className="rounded-xl border border-line p-3">
                    <div className="flex items-start gap-2.5">
                      <SourceGlyph s={e.source} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2"><span className="text-[13px] font-medium">{e.title}</span><span className="text-[13px] font-semibold tabular-nums text-rose-700 whitespace-nowrap">×{e.count.toLocaleString()}</span></div>
                        <p className="text-[12px] text-muted mt-1 leading-relaxed"><b className="text-ink/80 font-medium">Fix: </b>{e.fix}</p>
                        <div className="flex flex-wrap items-center gap-1 mt-2 -ml-2">
                          <button type="button" className="h-7 px-2 rounded-lg text-[12px] font-medium text-brand hover:bg-brand-50 cursor-pointer" onClick={() => { setSearch(e.code); patch({ source: e.source, q: e.code, status: 'all' }) }}>Show events</button>
                          <button type="button" className="h-7 px-2 rounded-lg text-[12px] font-medium text-muted hover:text-ink hover:bg-ink/5 cursor-pointer inline-flex items-center gap-1" onClick={() => setIncident({ title: `${e.title} (×${e.count} in ${rangeLabel})`, detail: `Error code ${e.code}\n${e.detail}\nSuggested fix: ${e.fix}` })}><Siren className="size-3.5" />Incident</button>
                          {e.last && <span className="text-[11.5px] text-muted ml-auto">last {ago(e.last)}</span>}
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      {/* Events */}
      <Card className="mb-4 animate-fade-up overflow-hidden min-w-0">
        <CardHeader icon={<ScrollText />}
          title={<span className="flex items-center gap-2 flex-wrap">{q.source === 'all' ? 'Events' : sourceLabel(q.source)}{tail && <Badge tone={hover ? 'warning' : 'success'} dot className={cn(!hover && 'animate-pulse')}>{hover ? `Paused${buffered ? ` · ${buffered} waiting` : ''}` : 'Live'}</Badge>}</span>}
          subtitle={list.loading ? 'Querying…' : `${rows.length.toLocaleString()} newest matching events loaded${list.data ? ` · query ${list.data.tookMs} ms` : ''}${tail ? ' · hover the table to pause' : ''}`} />
        {list.loading ? <SkeletonRows rows={8} /> : !rows.length ? (
          <EmptyState icon={<Search />} title="No events match" body={q.q ? `Nothing for “${q.q}” in the ${rangeLabel}. IDs older than the hot window are in the archive.` : 'Try a wider time range or a different status.'}
            action={<Button variant="secondary" onClick={() => { setSearch(''); patch({ q: '', status: 'all', range: '24h', source: 'all' }) }}>Reset filters</Button>} />
        ) : (
          <div onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
            <div className="overflow-x-auto scroll-thin">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted border-y border-line bg-stone-50/50">{cols.map((c, i) => <th key={i} className="font-medium px-4 py-2.5 whitespace-nowrap">{c.h}</th>)}</tr></thead>
                <tbody className="divide-y divide-line">
                  {shown.map((e) => (
                    <tr key={e.id} onClick={() => setOpen(e)} tabIndex={0} onKeyDown={(k) => k.key === 'Enter' && setOpen(e)}
                      className={cn('cursor-pointer transition-colors duration-700 hover:bg-stone-50/80 focus-visible:outline-2 focus-visible:outline-brand', fresh.has(e.id) && 'bg-brand-50 animate-fade-up', e.status === 'failed' && !fresh.has(e.id) && 'bg-rose-50/30')}>
                      {cols.map((c, i) => <td key={i} className="px-4 py-3 align-middle">{c.c(e, { onRedeliver: setRedeliver, canAct })}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3 border-t border-line text-[12.5px] text-muted">
              <span>Showing {shown.length.toLocaleString()} of {rows.length.toLocaleString()} loaded</span>
              {shown.length < rows.length ? <Button size="sm" variant="secondary" onClick={() => setPage((p) => p + 1)}>Load {Math.min(PAGE, rows.length - shown.length)} more</Button>
                : <span>End of loaded results — narrow the range or search an ID to go further back</span>}
            </div>
          </div>
        )}
      </Card>

      {/* Retention */}
      <div className="rounded-2xl border border-dashed border-line bg-surface/60 px-5 py-4 flex flex-col md:flex-row md:items-center gap-3 text-[12.5px] text-muted animate-fade-up">
        <Archive className="size-5 text-brand shrink-0" />
        <p className="flex-1"><b className="text-ink font-medium">Retention:</b> 90 days hot (searchable here) · 7 years archived on write-once storage (restore within 12 h) · payload bodies encrypted with the {isPlatform ? 'tenant' : 'hospital'}’s key · PHI masked by default, every reveal audited.</p>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><Lock className="size-3.5" />Region: {TENANTS.find((t) => t.id === (q.tenant === 'all' ? TENANTS[0].id : q.tenant))?.region}</span>
      </div>

      <Mounted value={open}>{(open, isOpen) => <LogDrawer open={isOpen} ev={open} onClose={() => setOpen(null)} onOpen={setOpen} onNewEvent={(e) => { addEvent(e); setOpen(e) }} canAct={canAct} isPlatform={isPlatform} tenantName={tName(open.tenant)} />}</Mounted>
      <Mounted value={redeliver}>{(redeliver, isOpen) => <QuickRedeliver open={isOpen} ev={redeliver} onClose={() => setRedeliver(null)} onDone={(e) => { addEvent(e); setRedeliver(null) }} />}</Mounted>
      <IncidentModal open={!!incident} onClose={() => setIncident(null)} ev={null} preset={incident ?? undefined} />
      <CustomRange open={customOpen} onClose={() => setCustomOpen(false)} onApply={(from, to) => { patch({ range: 'custom', from, to }); setCustomOpen(false) }} />
      <SaveView open={saveOpen} onClose={() => setSaveOpen(false)} q={q} onSave={(name) => {
        const v: View = { id: `u${Date.now()}`, name, q: { source: q.source, status: q.status, range: q.range === 'custom' ? '24h' : q.range, q: q.q } }
        const next = [...views, v]; setViews(next)
        try { localStorage.setItem(VIEWS_KEY, JSON.stringify(next)) } catch { /* ignore */ }
        setSaveOpen(false); toast.success(`View “${name}” saved`)
      }} />
    </div>
  )
}

const compact = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n))

function QuickRedeliver({ open, ev, onClose, onDone }: { open: boolean; ev: LogEvent; onClose: () => void; onDone: (e: LogEvent) => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const a = actionFor(ev)
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Redeliver webhook?" subtitle={ev.source === 'webhooks' ? `${ev.d.eventType} · attempt ${ev.d.attempt} of 5` : ev.id}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={<RotateCcw className="size-4" />} loading={busy} onClick={async () => {
        setBusy(true)
        const { redeliver } = await import('../../../../lib/mock/logs')
        const ne = await redeliver(ev, a?.mode ?? 'redeliver')
        setBusy(false); toast.success(`Redelivered — receiver answered 200 in ${fmtMs(ne.latency)}. Recorded in the audit trail.`); onDone(ne)
      }}>Redeliver now</Button></>}>
      <p className="text-[13.5px] text-ink/80 leading-relaxed">The original payload is re-sent{ev.source === 'webhooks' ? <> to <code className="font-mono break-all">{ev.d.endpoint}</code></> : null} with the same event ID and a fresh signature. Idempotent receivers will ignore duplicates; pending automatic retries are cancelled.</p>
    </Modal>
  )
}

function CustomRange({ open, onClose, onApply }: { open: boolean; onClose: () => void; onApply: (from: number, to: number) => void }) {
  const toLocal = (t: number) => { const d = new Date(t - new Date().getTimezoneOffset() * 60e3); return d.toISOString().slice(0, 16) }
  const [from, setFrom] = useState(() => toLocal(Date.now() - 6 * 3600e3))
  const [to, setTo] = useState(() => toLocal(Date.now()))
  const f = Date.parse(from), t = Date.parse(to)
  const err = !f || !t ? 'Pick both dates' : f >= t ? 'Start must be before end' : t - f > 7 * 86400e3 ? 'Maximum 7 days per query — use export for longer windows' : f < Date.now() - 90 * 86400e3 ? 'Older than 90 days — request an archive restore' : ''
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Custom time range" subtitle="Times are in your local timezone."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!!err} onClick={() => onApply(f, t)}>Apply range</Button></>}>
      <div className="grid gap-4">
        <Field label="From"><Input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><Input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        {useMemo(() => err && <p className="text-[12.5px] text-rose-700">{err}</p>, [err])}
      </div>
    </Modal>
  )
}

function SaveView({ open, onClose, q, onSave }: { open: boolean; onClose: () => void; q: LogQuery; onSave: (name: string) => void }) {
  const [name, setName] = useState('')
  useEffect(() => { if (open) setName('') }, [open])
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Save current view" subtitle="Saved to your profile on this device."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={name.trim().length < 3} onClick={() => onSave(name.trim())}>Save view</Button></>}>
      <div className="space-y-4">
        <Field label="Name"><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. LIS NACKs this week" onKeyDown={(e) => e.key === 'Enter' && name.trim().length >= 3 && onSave(name.trim())} /></Field>
        <div className="flex flex-wrap gap-1.5 text-[12px]">
          <Badge>{q.source === 'all' ? 'All sources' : sourceLabel(q.source)}</Badge><Badge>{q.status === 'all' ? 'Any status' : q.status}</Badge><Badge>{q.range}</Badge>{q.q && <Badge tone="brand">“{q.q}”</Badge>}
        </div>
      </div>
    </Modal>
  )
}
