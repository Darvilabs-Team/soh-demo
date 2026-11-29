import { useMemo, useState } from 'react'
import { Bar, BarChart, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts'
import { BarChart3, Database, LineChart as LineIcon, Save, Table2 } from '../../../components/icons'
import { Badge, Button, Card, Checkbox, Field, Input, Modal, Segmented, Select } from '../../../components/ui'
import { useToast } from '../../../lib/hooks'
import { cn } from '../../../lib/utils'
import { LOCS, PERIODS, SOURCES, builderPreview, saveCustomReport, type Period, type ReportDef, type Source } from '../../../lib/mock/insights'
import { ChartBox, ChartTip, axis, fmtMeasure, gridEl, short } from './kit'

const ROLES = ['Management', 'Practice admin', 'Finance', 'Medical director', 'Department heads', 'Quality & safety']

export function ReportBuilder({ onSaved }: { onSaved: (d: ReportDef) => void }) {
  const toast = useToast()
  const [src, setSrc] = useState<Source>('invoices')
  const [dim, setDim] = useState('department')
  const [measures, setMeasures] = useState<string[]>(['gross', 'net'])
  const [loc, setLoc] = useState('all')
  const [period, setPeriod] = useState<Period>('mtd')
  const [chart, setChart] = useState<'bar' | 'line' | 'table'>('bar')
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [roles, setRoles] = useState<string[]>(['Management'])
  const [busy, setBusy] = useState(false)
  const S = SOURCES[src]
  const pickSource = (s: Source) => { setSrc(s); setDim(SOURCES[s].dims[0].key); setMeasures([SOURCES[s].measures[0].key]) }
  const prev = useMemo(() => builderPreview(src, dim, measures, loc, period), [src, dim, measures, loc, period])
  const first = prev.measures[0]
  const totals = prev.measures.map((m) => {
    const vals = prev.rows.map((r) => Number(r[m.key]))
    return m.agg === 'sum' ? vals.reduce((a, b) => a + b, 0) : vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length)
  })
  const save = async () => {
    if (!name.trim()) { toast.error('Give the report a name.'); return }
    setBusy(true)
    const d = await saveCustomReport({ name: name.trim(), src, dim, measures, roles, chart })
    setBusy(false); setSaving(false); setName('')
    toast.success(`“${d.name}” saved to My reports and shared with ${roles.join(', ')}.`)
    onSaved(d)
  }
  return (
    <div className="grid xl:grid-cols-[340px_1fr] gap-4">
      <Card className="p-5 space-y-5 animate-fade-up h-fit">
        <div>
          <div className="text-[13px] font-semibold mb-2">1 · Data source</div>
          <div className="grid gap-1.5">
            {(Object.keys(SOURCES) as Source[]).map((k) => (
              <button key={k} type="button" onClick={() => pickSource(k)} className={cn('text-left rounded-xl border px-3 py-2.5 cursor-pointer transition', src === k ? 'border-brand bg-brand-50' : 'border-line hover:border-stone-300')}>
                <div className="flex items-center justify-between gap-2"><span className="text-[13px] font-medium flex items-center gap-2"><Database className="size-3.5 text-muted" />{SOURCES[k].label}</span><span className="text-[11px] text-muted tabular-nums">{SOURCES[k].records.toLocaleString('en-IN')} rows</span></div>
                <div className="text-[11.5px] text-muted mt-0.5">{SOURCES[k].desc}</div>
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="text-[13px] font-semibold mb-2">2 · Group by (dimension)</div>
          <div className="flex flex-wrap gap-1.5">{S.dims.map((d) => <button key={d.key} type="button" onClick={() => setDim(d.key)} className={cn('h-8 px-3 rounded-lg text-[12.5px] border cursor-pointer', dim === d.key ? 'bg-panel text-white border-panel' : 'border-line hover:border-stone-300')}>{d.label}</button>)}</div>
        </div>
        <div>
          <div className="text-[13px] font-semibold mb-2">3 · Measures</div>
          <div className="grid gap-2">{S.measures.map((m) => <Checkbox key={m.key} checked={measures.includes(m.key)} onChange={(v) => setMeasures((x) => (v ? [...x, m.key] : x.length > 1 ? x.filter((y) => y !== m.key) : x))} label={<span className="text-[13px]">{m.label} <span className="text-muted">· {m.agg === 'sum' ? 'sum' : 'average'}</span></span>} />)}</div>
        </div>
        <div>
          <div className="text-[13px] font-semibold mb-2">4 · Filters</div>
          <div className="grid grid-cols-2 gap-2">
            <Select aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value as Period)}>{(['mtd', 'qtd', 'ytd'] as Period[]).map((p) => <option key={p} value={p}>{PERIODS[p].label}</option>)}</Select>
            <Select aria-label="Location" value={loc} onChange={(e) => setLoc(e.target.value)}><option value="all">All locations</option>{LOCS.map((l) => <option key={l.id} value={l.id}>{l.short}</option>)}</Select>
          </div>
        </div>
      </Card>

      <Card className="animate-fade-up min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0">
            <div className="font-semibold text-[15px]">Live preview</div>
            <div className="text-[13px] text-muted">{S.label} · {prev.measures.map((m) => m.label).join(', ')} by {prev.dim.label.toLowerCase()} · {PERIODS[period].label}{loc !== 'all' ? ` · ${LOCS.find((l) => l.id === loc)?.short}` : ''}</div>
          </div>
          <div className="flex items-center gap-2">
            <Segmented value={chart} onChange={setChart} options={[{ id: 'bar', label: <BarChart3 className="size-4" aria-label="Bar chart" /> }, { id: 'line', label: <LineIcon className="size-4" aria-label="Line chart" /> }, { id: 'table', label: <Table2 className="size-4" aria-label="Table only" /> }]} />
            <Button size="sm" icon={<Save className="size-4" />} onClick={() => setSaving(true)}>Save as report</Button>
          </div>
        </div>
        {chart !== 'table' && first && (
          <ChartBox h={260}>
            {chart === 'line' ? (
              <LineChart data={prev.rows} margin={{ left: 0, right: 16, top: 8 }}>{gridEl}<XAxis dataKey="dim" tick={axis} axisLine={false} tickLine={false} interval="preserveStartEnd" /><YAxis tick={axis} axisLine={false} tickLine={false} width={48} tickFormatter={short} /><Tooltip content={<ChartTip fmt={(v, n) => fmtMeasure(v, prev.measures.find((m) => m.label === n)?.kind ?? 'int')} />} />{prev.measures.slice(0, 2).map((m, i) => <Line key={m.key} dataKey={m.key} name={m.label} stroke={i ? '#6d5dfc' : 'var(--brand)'} strokeWidth={2} dot={{ r: 2.5 }} />)}</LineChart>
            ) : (
              <BarChart data={prev.rows} margin={{ left: 0, right: 16, top: 8 }}>{gridEl}<XAxis dataKey="dim" tick={axis} axisLine={false} tickLine={false} interval="preserveStartEnd" /><YAxis tick={axis} axisLine={false} tickLine={false} width={48} tickFormatter={short} /><Tooltip content={<ChartTip fmt={(v, n) => fmtMeasure(v, prev.measures.find((m) => m.label === n)?.kind ?? 'int')} />} cursor={{ fill: 'var(--chart-cursor)' }} /><Bar dataKey={first.key} name={first.label} fill="var(--brand)" radius={[5, 5, 0, 0]} barSize={26} /></BarChart>
            )}
          </ChartBox>
        )}
        <div className="px-5 pb-5">
          <div className="overflow-x-auto scroll-thin rounded-xl border border-line">
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-muted bg-stone-50 border-b border-line"><th className="font-medium px-4 py-2.5">{prev.dim.label}</th>{prev.measures.map((m) => <th key={m.key} className="font-medium px-4 py-2.5 text-right whitespace-nowrap">{m.label}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">{prev.rows.map((r) => <tr key={String(r.dim)}><td className="px-4 py-2 font-medium whitespace-nowrap">{r.dim}</td>{prev.measures.map((m) => <td key={m.key} className="px-4 py-2 text-right tabular-nums whitespace-nowrap">{fmtMeasure(r[m.key], m.kind)}</td>)}</tr>)}</tbody>
              <tfoot><tr className="border-t-2 border-line bg-stone-50/70 font-semibold"><td className="px-4 py-2">Total</td>{prev.measures.map((m, i) => <td key={m.key} className="px-4 py-2 text-right tabular-nums whitespace-nowrap">{fmtMeasure(Math.round(totals[i] * 10) / 10, m.kind)}</td>)}</tr></tfoot>
            </table>
          </div>
          <p className="mt-2 text-[11.5px] text-muted">Aggregate only — patient-identifiable fields are not available in the builder. Averages in the total row are unweighted.</p>
        </div>
      </Card>

      <Modal open={saving} onClose={() => setSaving(false)} title="Save custom report" subtitle={`${S.label} by ${prev.dim.label.toLowerCase()}`} size="sm"
        footer={<><Button variant="secondary" onClick={() => setSaving(false)}>Cancel</Button><Button loading={busy} onClick={save} icon={<Save className="size-4" />}>Save report</Button></>}>
        <div className="space-y-4">
          <Field label="Report name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={`${S.label} by ${prev.dim.label.toLowerCase()}`} autoFocus /></Field>
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-2">Share with roles</div>
            <div className="grid grid-cols-2 gap-2">{ROLES.map((r) => <Checkbox key={r} checked={roles.includes(r)} onChange={(v) => setRoles((x) => (v ? [...x, r] : x.filter((y) => y !== r)))} label={<span className="text-[13px]">{r}</span>} />)}</div>
          </div>
          <Badge tone="neutral">Shared roles can run and schedule; only you can edit</Badge>
        </div>
      </Modal>
    </div>
  )
}
