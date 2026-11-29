import { useEffect, useState } from 'react'
import { Bar, BarChart, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts'
import { BarChart3, CalendarClock, Download, FileSpreadsheet, FileText, Lock, Play, ShieldAlert, Table2 } from '../../../components/icons'
import { Badge, Button, Checkbox, Field, Input, Modal, PhaseBadge, Segmented, Select, Skeleton, Spinner, Toggle } from '../../../components/ui'
import { brandSlug, useToast } from '../../../lib/hooks'
import { cn } from '../../../lib/utils'
import { DEPTS, LOCS, PAYERS, PHI_COLUMN_NOTE, logRun, runReport, saveSchedule, type Fmt, type ParamKey, type Preview, type ReportDef, type Schedule } from '../../../lib/mock/insights'
import { ChartBox, ChartTip, axis, fmtMeasure, gridEl, short } from './kit'
import { PROVIDERS } from '../../../lib/data'
import { useExitValue } from '../../../components/motion'

const PARAM_LABEL: Record<ParamKey, string> = { period: 'Period', location: 'Location', department: 'Department', payer: 'Payer', channel: 'Channel', provider: 'Clinician', month: 'Month (BS)' }
const PARAM_OPTS: Record<ParamKey, [string, string][]> = {
  period: [['mtd', 'Month to date (1–27 Nov)'], ['qtd', 'Quarter to date (Q2 FY 83/84)'], ['ytd', 'Fiscal year to date'], ['last', 'Last full month (Oct)']],
  location: [['all', 'All locations'], ...LOCS.map((l) => [l.id, l.name] as [string, string])],
  department: [['all', 'All departments'], ...DEPTS.map((d) => [d.name, d.name] as [string, string])],
  payer: [['all', 'All payers'], ...PAYERS.map((p) => [p.id, p.name] as [string, string])],
  channel: [['all', 'All channels'], ['video', 'Video'], ['inPerson', 'In-person'], ['text', 'Text'], ['rpm', 'RPM'], ['packages', 'Packages']],
  provider: [['all', 'All clinicians'], ...PROVIDERS.map((p) => [p.id, p.name] as [string, string])],
  month: [['kartik', 'Kartik 2083 (Oct–Nov 2026)'], ['asoj', 'Asoj 2083 (Sep–Oct 2026)'], ['bhadra', 'Bhadra 2083 (Aug–Sep 2026)']],
}
const optLabel = (k: ParamKey, v: string) => PARAM_OPTS[k].find((o) => o[0] === v)?.[1] ?? v

export function downloadCsv(name: string, p: Preview) {
  const rows = [p.columns.map((c) => c.label), ...p.rows.map((r) => p.columns.map((c) => r[c.key])), p.columns.map((c) => p.totals[c.key])]
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = `${brandSlug()}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '')}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  return a.download
}

export function PreviewTable({ p }: { p: Preview }) {
  return (
    <div className="overflow-x-auto scroll-thin rounded-xl border border-line">
      <table className="w-full text-[13px]">
        <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-muted bg-stone-50 border-b border-line">{p.columns.map((c, i) => <th key={c.key} className={cn('font-medium px-4 py-2.5 whitespace-nowrap', i > 0 && 'text-right')}>{c.label}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">
          {p.rows.map((r, j) => <tr key={j}>{p.columns.map((c, i) => <td key={c.key} className={cn('px-4 py-2.5 whitespace-nowrap', i > 0 ? 'text-right tabular-nums' : 'font-medium')}>{fmtMeasure(r[c.key], c.kind)}</td>)}</tr>)}
        </tbody>
        <tfoot><tr className="border-t-2 border-line bg-stone-50/70 font-semibold">{p.columns.map((c, i) => <td key={c.key} className={cn('px-4 py-2.5 whitespace-nowrap', i > 0 && 'text-right tabular-nums')}>{fmtMeasure(p.totals[c.key], c.kind)}</td>)}</tr></tfoot>
      </table>
    </div>
  )
}
export function PreviewChart({ p, type = 'bar' }: { p: Preview; type?: 'bar' | 'line' }) {
  const m = p.columns[1]
  const fmt = (v: number) => fmtMeasure(v, m.kind)
  const data = p.rows.map((r) => ({ name: String(r.dim).length > 16 ? String(r.dim).slice(0, 15) + '…' : r.dim, v: Number(r[m.key]) }))
  return (
    <div>
      <div className="text-[12.5px] text-muted mb-1">{m.label} by {p.columns[0].label.toLowerCase()}</div>
      <ChartBox h={260} className="!px-0">
        {type === 'line' ? (
          <LineChart data={data} margin={{ left: 0, right: 12, top: 8 }}>{gridEl}<XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} interval={0} angle={-20} textAnchor="end" height={54} /><YAxis tick={axis} axisLine={false} tickLine={false} width={48} tickFormatter={short} /><Tooltip content={<ChartTip fmt={fmt} />} /><Line dataKey="v" name={m.label} stroke="var(--brand)" strokeWidth={2} dot={{ r: 3 }} /></LineChart>
        ) : (
          <BarChart data={data} margin={{ left: 0, right: 12, top: 8 }}>{gridEl}<XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} interval={0} angle={-20} textAnchor="end" height={54} /><YAxis tick={axis} axisLine={false} tickLine={false} width={48} tickFormatter={short} /><Tooltip content={<ChartTip fmt={fmt} />} cursor={{ fill: 'var(--chart-cursor)' }} /><Bar dataKey="v" name={m.label} fill="var(--brand)" radius={[5, 5, 0, 0]} barSize={28} /></BarChart>
        )}
      </ChartBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
export function RunModal({ def: live, onClose, aggregate, user, roleLabel, onSchedule }: { def: ReportDef | null; onClose: () => void; aggregate: boolean; user: string; roleLabel: string; onSchedule: (d: ReportDef) => void }) {
  // Held so the panel still has something to draw while it animates out;
  // `live` is the real prop and is what decides whether it is open.
  const def = useExitValue(live)
  const toast = useToast()
  const [params, setParams] = useState<Record<string, string>>({})
  const [stage, setStage] = useState<'params' | 'running' | 'preview'>('params')
  const [p, setP] = useState<Preview | null>(null)
  const [view, setView] = useState<'table' | 'chart'>('table')
  const [exporting, setExporting] = useState<Fmt | null>(null)
  // Keyed on the live prop, not the held one: the held value survives the close,
  // so depending on it would leave the previous run's stage in place when the
  // same report is opened again.
  useEffect(() => {
    if (!live) return
    setParams(Object.fromEntries(live.params.map((k) => [k, PARAM_OPTS[k][0][0]])))
    setStage('params'); setP(null); setView('table')
  }, [live])
  if (!def) return null
  const paramText = def.params.map((k) => optLabel(k, params[k] ?? '')).join(' · ')
  const run = async () => {
    setStage('running')
    const r = await runReport(def, params, { aggregate })
    setP(r); setStage('preview')
    logRun({ reportId: def.id, name: def.name, by: user, role: roleLabel, at: 'Just now', params: paramText, rows: r.rowsCount, ms: r.ms, status: 'completed', format: '—' })
  }
  const exp = async (fmt: Fmt) => {
    if (!p) return
    setExporting(fmt)
    await new Promise((r) => setTimeout(r, fmt === 'PDF' ? 1400 : 800))
    setExporting(null)
    if (fmt === 'CSV') { const n = downloadCsv(def.name, p); toast.success(`Downloaded ${n} (${p.rowsCount} rows + total).`) }
    else toast.success(`${def.name}.${fmt.toLowerCase()} generated${def.phi && !aggregate ? ' with password protection' : ''} — download started. Export logged to audit trail.`)
  }
  return (
    <Modal open={!!live} onClose={onClose} size="xl" title={def.name} subtitle={<span>{def.desc} <span className="text-stone-400">· Owner {def.owner}</span></span>}
      footer={stage === 'preview' && p ? <div className="flex flex-wrap items-center justify-end gap-2 w-full">
        <Button variant="ghost" size="sm" onClick={() => setStage('params')} className="mr-auto">Change parameters</Button>
        <Button variant="secondary" size="sm" icon={<CalendarClock className="size-4" />} onClick={() => onSchedule(def)}>Schedule</Button>
        {def.formats.map((fmt) => <Button key={fmt} variant={fmt === 'PDF' ? 'primary' : 'secondary'} size="sm" loading={exporting === fmt} disabled={!!exporting} icon={fmt === 'CSV' ? <Download className="size-4" /> : fmt === 'XLSX' ? <FileSpreadsheet className="size-4" /> : <FileText className="size-4" />} onClick={() => exp(fmt)}>{fmt}</Button>)}
      </div> : stage === 'params' ? <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={<Play className="size-4" />} onClick={run}>Run report</Button></> : undefined}>
      <div className="flex flex-wrap gap-2 mb-4">
        <Badge tone="neutral">{def.cat}</Badge>
        {def.statutory && <Badge tone="info">{def.statutory}</Badge>}
        {def.phi && <Badge tone="danger"><Lock className="size-3" />Contains PHI · restricted</Badge>}
        {def.phase2 && <PhaseBadge />}
        {def.custom && <Badge tone="ai">Custom report</Badge>}
      </div>
      {def.phi && (
        <div className={cn('mb-4 rounded-xl border p-3 text-[12.5px] flex gap-2', aggregate ? 'bg-amber-50 border-amber-100 text-amber-900' : 'bg-rose-50 border-rose-100 text-rose-900')}>
          <ShieldAlert className="size-4 shrink-0 mt-0.5" />{aggregate ? PHI_COLUMN_NOTE : 'Row-level PHI. Your access is logged with purpose “operational review”; exports are password-protected and watermarked.'}
        </div>
      )}
      {stage === 'params' && (
        <div className="grid sm:grid-cols-2 gap-4">
          {def.params.map((k) => (
            <Field key={k} label={PARAM_LABEL[k]}>
              <Select value={params[k] ?? ''} onChange={(e) => setParams((x) => ({ ...x, [k]: e.target.value }))}>{PARAM_OPTS[k].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
            </Field>
          ))}
          <div className="sm:col-span-2 text-[12.5px] text-muted">Last run {def.lastRun} · formats {def.formats.join(', ')} · grouped by {def.dim.toLowerCase()}</div>
        </div>
      )}
      {stage === 'running' && (
        <div className="py-6">
          <div className="flex items-center gap-3 text-sm"><Spinner />Querying {def.dim.toLowerCase()} data for {paramText}…</div>
          <div className="mt-5 space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-9" />)}</div>
        </div>
      )}
      {stage === 'preview' && p && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="text-[12.5px] text-muted">{paramText} · {p.rowsCount} rows · {(p.ms / 1000).toFixed(1)} s{p.aggregate && <Badge tone="warning" className="ml-2">Aggregate version</Badge>}</div>
            <Segmented value={view} onChange={setView} options={[{ id: 'table', label: <><Table2 className="size-3.5" />Table</> }, { id: 'chart', label: <><BarChart3 className="size-3.5" />Chart</> }]} />
          </div>
          {view === 'table' ? <PreviewTable p={p} /> : <PreviewChart p={p} type={def.dim.startsWith('Month') ? 'line' : 'bar'} />}
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
export type ScheduleDraft = Omit<Schedule, 'id' | 'nextRun' | 'status' | 'owner'> & { id?: string }
export function ScheduleModal({ open, draft, onClose, onSaved, owner }: { open: boolean; draft: ScheduleDraft | null; onClose: () => void; onSaved: (s: Schedule) => void; owner: string }) {
  const toast = useToast()
  const [s, setS] = useState<ScheduleDraft | null>(draft)
  const [rcpt, setRcpt] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setS(draft); setRcpt(draft?.recipients.join(', ') ?? '') }, [draft])
  if (!s) return null
  const set = (p: Partial<ScheduleDraft>) => setS((x) => (x ? { ...x, ...p } : x))
  const days = s.freq === 'Weekly' ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] : s.freq === 'Monthly' ? ['1st', '3rd (BS month)', '5th', 'Last working day'] : s.freq === 'Fiscal quarter' ? ['Day 5 after quarter close', 'Day 10 after quarter close'] : ['—']
  const save = async () => {
    const list = rcpt.split(/[,;\s]+/).filter(Boolean)
    if (s.delivery === 'Email' && (!list.length || list.some((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)))) { toast.error('Add at least one valid email recipient.'); return }
    setBusy(true)
    const r = await saveSchedule({ ...s, recipients: s.delivery === 'SFTP' ? ['sftp://reports.meridianhospital.health/outbound'] : list }, owner)
    setBusy(false)
    onSaved(r)
    toast.success(`${s.id ? 'Updated' : 'Scheduled'} “${s.name}” — next run ${r.nextRun}.`)
  }
  return (
    <Modal open={open} onClose={onClose} title={s.id ? 'Edit schedule' : 'Schedule report'} subtitle={s.name} size="md"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save} icon={<CalendarClock className="size-4" />}>{s.id ? 'Save changes' : 'Create schedule'}</Button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Frequency"><Select value={s.freq} onChange={(e) => { const freq = e.target.value as Schedule['freq']; set({ freq, day: freq === 'Daily' ? '—' : freq === 'Weekly' ? 'Sunday' : freq === 'Monthly' ? '1st' : 'Day 5 after quarter close' }) }}>{['Daily', 'Weekly', 'Monthly', 'Fiscal quarter'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Day"><Select value={s.day} disabled={s.freq === 'Daily'} onChange={(e) => set({ day: e.target.value })}>{days.map((d) => <option key={d}>{d}</option>)}</Select></Field>
        <Field label="Time (NPT)"><Input type="time" value={s.time} onChange={(e) => set({ time: e.target.value })} /></Field>
        <Field label="Format"><Select value={s.format} onChange={(e) => set({ format: e.target.value as Fmt })}>{['PDF', 'XLSX', 'CSV'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Delivery" className="sm:col-span-2"><Segmented value={s.delivery} onChange={(v) => set({ delivery: v })} options={[{ id: 'Email', label: 'Email' }, { id: 'SFTP', label: 'SFTP drop' }]} /></Field>
        {s.delivery === 'Email' ? <Field label="Recipients" hint="Comma-separated. Distribution lists allowed (board@, finance@)." className="sm:col-span-2"><Input value={rcpt} onChange={(e) => setRcpt(e.target.value)} placeholder="cfo@meridian.health" /></Field>
          : <div className="sm:col-span-2 text-[12.5px] rounded-xl bg-stone-50 border border-line p-3 text-muted">Delivered to <b className="text-ink font-medium">sftp://reports.meridianhospital.health/outbound</b> using the hospital's SSH key (rotated 1 Kartik). Used for DHIS2 / ERP imports.</div>}
        <div className="sm:col-span-2 rounded-xl border border-line p-3.5"><Toggle checked={s.password} onChange={(v) => set({ password: v })} label="Password-protect attachments" description="Password is sent separately by SMS to each recipient's registered mobile." /></div>
        <div className="sm:col-span-2"><Checkbox checked onChange={() => toast.info('Skip-if-empty is always on for statutory reports.')} label={<span className="text-[13px] text-muted">Skip delivery if the report has no rows</span>} /></div>
      </div>
    </Modal>
  )
}
