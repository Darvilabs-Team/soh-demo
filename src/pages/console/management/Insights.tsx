import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarClock, CheckCircle2, FileDown, FileText, Presentation, Target } from '../../../components/icons'
import { Badge, Button, Card, Checkbox, Field, Input, Modal, PageHeader, Segmented, Select, Skeleton, Tabs, Toggle } from '../../../components/ui'
import { useAsync, useBrand, useSession, useToast } from '../../../lib/hooks'
import { cn } from '../../../lib/utils'
import { AS_OF, DEFAULT_FILTERS, DEPTS, PERIODS, exportDashboard, getTargets, locName, saveTargets, scheduleDashboard, type Filters, type KpiTarget, type Period } from '../../../lib/mock/insights'
import { FilterBar } from './kit'
import { ClinicalTab, FinanceTab, OperationsTab } from './InsightsCore'
import { ExperienceTab, GrowthTab, WorkforceTab } from './InsightsPeople'

type Tab = 'finance' | 'operations' | 'clinical' | 'experience' | 'workforce' | 'growth'
const TABS: { id: Tab; label: string }[] = [
  { id: 'finance', label: 'Finance' }, { id: 'operations', label: 'Operations' }, { id: 'clinical', label: 'Clinical quality & safety' },
  { id: 'experience', label: 'Patient experience' }, { id: 'workforce', label: 'Workforce & AI ROI' }, { id: 'growth', label: 'Growth' },
]

export default function Insights() {
  const [sp, setSp] = useSearchParams()
  const { brand } = useBrand()
  const { role } = useSession()
  const tab = (TABS.some((t) => t.id === sp.get('tab')) ? sp.get('tab') : 'finance') as Tab
  const f: Filters = {
    period: (['mtd', 'qtd', 'ytd'].includes(sp.get('period') ?? '') ? sp.get('period') : DEFAULT_FILTERS.period) as Period,
    loc: (['loc1', 'loc2', 'loc3'].includes(sp.get('loc') ?? '') ? sp.get('loc') : 'all') as Filters['loc'],
    dept: DEPTS.some((d) => d.name === sp.get('dept')) ? sp.get('dept')! : 'all',
    payer: (['self', 'corporate', 'insurance', 'government'].includes(sp.get('payer') ?? '') ? sp.get('payer') : 'all') as Filters['payer'],
  }
  const update = (patch: Partial<Filters> & { tab?: Tab }) => {
    const n = { tab, ...f, ...patch }
    const q = new URLSearchParams()
    q.set('tab', n.tab)
    if (n.period !== 'mtd') q.set('period', n.period)
    if (n.loc !== 'all') q.set('loc', n.loc)
    if (n.dept !== 'all') q.set('dept', n.dept)
    if (n.payer !== 'all') q.set('payer', n.payer)
    setSp(q, { replace: true })
  }
  const [modal, setModal] = useState<'export' | 'schedule' | 'targets' | null>(null)
  const tabLabel = TABS.find((t) => t.id === tab)!.label

  return (
    <div>
      <PageHeader
        eyebrow={role === 'admin' ? 'Intelligence · shared with leadership' : 'Executive insights'}
        title="Insights"
        subtitle={`Finance, operations, quality, experience, workforce and growth for ${brand.name}. Data as of ${AS_OF}.`}
        actions={<>
          <Button variant="secondary" icon={<Target className="size-4" />} onClick={() => setModal('targets')}>Targets</Button>
          <Button variant="secondary" icon={<CalendarClock className="size-4" />} onClick={() => setModal('schedule')}>Schedule</Button>
          <Button icon={<FileDown className="size-4" />} onClick={() => setModal('export')}>Export</Button>
        </>}
      />
      <Card className="p-4 mb-4 animate-fade-up"><FilterBar f={f} set={(n) => update(n)} /></Card>
      <Card className="mb-5 animate-fade-up"><Tabs className="px-3 border-b-0" tabs={TABS} value={tab} onChange={(t) => update({ tab: t })} /></Card>

      {tab === 'finance' && <FinanceTab f={f} />}
      {tab === 'operations' && <OperationsTab f={f} />}
      {tab === 'clinical' && <ClinicalTab f={f} />}
      {tab === 'experience' && <ExperienceTab f={f} />}
      {tab === 'workforce' && <WorkforceTab f={f} />}
      {tab === 'growth' && <GrowthTab f={f} />}

      <ExportModal open={modal === 'export'} onClose={() => setModal(null)} tab={tab} tabLabel={tabLabel} f={f} />
      <ScheduleModal open={modal === 'schedule'} onClose={() => setModal(null)} tabLabel={tabLabel} f={f} />
      <TargetsModal open={modal === 'targets'} onClose={() => setModal(null)} />
    </div>
  )
}

const filterText = (f: Filters) => [PERIODS[f.period].label, locName(f.loc), f.dept === 'all' ? 'All departments' : f.dept, f.payer === 'all' ? 'All payers' : f.payer].join(' · ')

function ExportModal({ open, onClose, tab, tabLabel, f }: { open: boolean; onClose: () => void; tab: Tab; tabLabel: string; f: Filters }) {
  const toast = useToast()
  const [fmt, setFmt] = useState<'PDF' | 'PPT'>('PDF')
  const [all, setAll] = useState(false)
  const [notes, setNotes] = useState(true)
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    const r = await exportDashboard(fmt, all ? 'all' : tab)
    setBusy(false); onClose()
    toast.success(`${r.file} ready — ${all ? r.pages * 6 : r.pages} ${fmt === 'PDF' ? 'pages' : 'slides'}, watermarked "Confidential · ${filterText(f)}". Download started.`)
  }
  return (
    <Modal open={open} onClose={onClose} title="Export dashboard" subtitle={`${tabLabel} · ${filterText(f)}`} size="sm"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={run} icon={fmt === 'PDF' ? <FileText className="size-4" /> : <Presentation className="size-4" />}>Export {fmt === 'PDF' ? 'PDF' : 'PowerPoint'}</Button></>}>
      <div className="space-y-4">
        <Segmented value={fmt} onChange={setFmt} options={[{ id: 'PDF', label: 'PDF report' }, { id: 'PPT', label: 'PowerPoint (16:9)' }]} />
        <Toggle checked={all} onChange={setAll} label="Include all six dashboards" description="Otherwise only the current tab is exported." />
        <Toggle checked={notes} onChange={setNotes} label="Add filter & data-source footnotes" description={`Every page states filters, refresh time (${AS_OF}) and source reports.`} />
        <p className="text-[12px] text-muted">Exports contain aggregate data only and are logged in the audit trail.</p>
      </div>
    </Modal>
  )
}

function ScheduleModal({ open, onClose, tabLabel, f }: { open: boolean; onClose: () => void; tabLabel: string; f: Filters }) {
  const toast = useToast()
  const [freq, setFreq] = useState('Weekly')
  const [day, setDay] = useState('Sunday')
  const [time, setTime] = useState('07:00')
  const [rcpt, setRcpt] = useState('ceo@meridian.health, cfo@meridian.health')
  const [fmt, setFmt] = useState('PDF')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const list = rcpt.split(/[,;\s]+/).filter(Boolean)
    if (!list.length || list.some((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))) { toast.error('Enter valid email addresses, separated by commas.'); return }
    setBusy(true)
    await scheduleDashboard({ freq, recipients: list })
    setBusy(false); onClose()
    toast.success(`Scheduled: ${tabLabel} (${fmt}) ${freq.toLowerCase()}${freq === 'Daily' ? '' : ` on ${day}`} at ${time} NPT to ${list.length} recipient${list.length > 1 ? 's' : ''}. Manage it in Report library → My schedules.`)
  }
  return (
    <Modal open={open} onClose={onClose} title="Schedule this dashboard" subtitle={`${tabLabel} · ${filterText(f)}`} size="md"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save} icon={<CalendarClock className="size-4" />}>Save schedule</Button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Frequency"><Select value={freq} onChange={(e) => setFreq(e.target.value)}><option>Daily</option><option>Weekly</option><option>Monthly</option><option>Fiscal quarter</option></Select></Field>
        <Field label={freq === 'Monthly' ? 'Day of month' : freq === 'Fiscal quarter' ? 'When' : 'Day'}>
          <Select value={day} onChange={(e) => setDay(e.target.value)} disabled={freq === 'Daily'}>
            {freq === 'Monthly' ? ['1st', '2nd', '5th', 'Last working day'].map((d) => <option key={d}>{d}</option>) : freq === 'Fiscal quarter' ? ['5 days after quarter close', '10 days after quarter close'].map((d) => <option key={d}>{d}</option>) : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((d) => <option key={d}>{d}</option>)}
          </Select>
        </Field>
        <Field label="Time (NPT)"><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        <Field label="Format"><Select value={fmt} onChange={(e) => setFmt(e.target.value)}><option>PDF</option><option>PowerPoint</option></Select></Field>
        <Field label="Recipients" hint="Internal addresses only; external recipients need CEO approval." className="sm:col-span-2"><Input value={rcpt} onChange={(e) => setRcpt(e.target.value)} /></Field>
      </div>
    </Modal>
  )
}

function TargetsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const t = useAsync(() => (open ? getTargets() : Promise.resolve(undefined)), [open])
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const rows = t.data ?? []
  const val = (x: KpiTarget) => draft[x.id] ?? String(x.target)
  const save = async () => {
    const next = rows.map((x) => ({ ...x, target: Number(val(x)) }))
    if (next.some((x) => !Number.isFinite(x.target) || x.target <= 0)) { toast.error('Targets must be positive numbers.'); return }
    setBusy(true)
    await saveTargets(next)
    setBusy(false); setDraft({}); onClose()
    const changed = rows.filter((x) => draft[x.id] !== undefined && Number(draft[x.id]) !== x.target).length
    toast.success(changed ? `${changed} target${changed > 1 ? 's' : ''} updated. KPI variances on the home briefing recalculate immediately; change logged to audit.` : 'No changes to save.')
  }
  return (
    <Modal open={open} onClose={() => { setDraft({}); onClose() }} title="KPI targets" subtitle="FY 2083/84 · monthly targets are pro-rated for MTD, QTD and YTD views" size="lg"
      footer={<><Button variant="secondary" onClick={() => { setDraft({}); onClose() }}>Cancel</Button><Button loading={busy} onClick={save} icon={<CheckCircle2 className="size-4" />}>Save targets</Button></>}>
      {t.loading || !t.data ? <div className="space-y-3">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div> : (
        <div className="divide-y divide-line">
          {rows.map((x) => (
            <div key={x.id} className="grid sm:grid-cols-[1fr_200px] gap-3 py-3 items-center">
              <div className="min-w-0">
                <div className="text-sm font-medium flex items-center gap-2 flex-wrap">{x.label}<Badge tone="neutral">{x.better === 'up' ? 'Higher is better' : 'Lower is better'}</Badge></div>
                <div className="text-[12px] text-muted mt-0.5">{x.note} · Owner: {x.owner}</div>
              </div>
              <div className="flex items-center gap-2">
                <Input type="number" inputMode="decimal" value={val(x)} onChange={(e) => setDraft((d) => ({ ...d, [x.id]: e.target.value }))} className={cn('text-right tabular-nums', draft[x.id] !== undefined && Number(draft[x.id]) !== x.target && 'border-brand')} aria-label={`${x.label} target`} />
                <span className="text-[12px] text-muted w-20 shrink-0">{x.unit}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3"><Checkbox checked onChange={() => toast.info('Board-approved targets always notify the CFO when changed.')} label={<span className="text-[13px] text-muted">Notify KPI owners of changes</span>} /></div>
    </Modal>
  )
}
