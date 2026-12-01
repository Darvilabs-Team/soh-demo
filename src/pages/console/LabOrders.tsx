import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowUp, Eye, FileText, FlaskConical, Handshake, Search, ShieldCheck } from '../../components/icons'
import {
  AIBadge, Badge, Button, Card, Confidence, Drawer, EmptyState, Field, HumanReviewNote, Input, Modal, PageHeader, Segmented, Select, Table, Tabs, Td, Textarea,
} from '../../components/ui'
import { useSession, useToast } from '../../lib/hooks'
import {
  LAB_STATUS_LABEL, holdLabResults, labStats, patientName, releaseLabResults, useOrderTracking, type LabOrder, type LabResult,
} from '../../lib/mock/orderTracking'
import { cn } from '../../lib/utils'
import { AiTrackBadge, FilterStat, PatientCell, Section, Timeline, when } from './orders/kit'

type Filter = 'all' | 'pending-collection' | 'in-progress' | 'results-ready' | 'overdue' | 'released'

export default function LabOrders() {
  const { labs } = useOrderTracking()
  const nav = useNavigate()
  const loc = useLocation()
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(() => new URLSearchParams(loc.search).get('open'))
  const s = labStats(labs)
  const rows = useMemo(() => labs
    .filter((o) => filter === 'all' ? true : filter === 'overdue' ? o.ai === 'overdue' : filter === 'released' ? o.status === 'released' : filter === 'results-ready' ? o.status === 'results-ready' || o.status === 'on-hold' : o.status === filter)
    .filter((o) => !q || (o.id + patientName(o.patientId) + o.tests.join(' ') + o.refLab).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => rank(a) - rank(b) || b.orderedAt.localeCompare(a.orderedAt)), [labs, filter, q])
  const open = labs.find((o) => o.id === openId) ?? null

  return (
    <div>
      <PageHeader eyebrow="Diagnostics" title="Lab orders"
        subtitle="Every test from order to patient release. AI reads each report as it arrives, flags what needs attention and keeps the full history. Patients see results only after a clinician releases them."
        actions={<Button variant="secondary" icon={<Handshake className="size-4" />} onClick={() => nav('/app/orders')}>Partners & SLAs</Button>} />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 animate-fade-up">
        <FilterStat label="Total orders" value={s.total} active={filter === 'all'} onClick={() => setFilter('all')} />
        <FilterStat label="Pending collection" value={s.pending} active={filter === 'pending-collection'} onClick={() => setFilter('pending-collection')} />
        <FilterStat label="In progress" value={s.progress} active={filter === 'in-progress'} onClick={() => setFilter('in-progress')} />
        <FilterStat label="Results ready" value={s.ready} tone="warning" active={filter === 'results-ready'} onClick={() => setFilter('results-ready')} />
        <FilterStat label="Overdue" value={s.overdue} tone="danger" active={filter === 'overdue'} onClick={() => setFilter('overdue')} />
      </div>

      <Card className="mt-5 overflow-hidden animate-fade-up">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-3.5 border-b border-line">
          <Input icon={<Search />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search order, patient, test or lab" className="sm:max-w-xs flex-1" />
          <div className="sm:ml-auto"><Segmented value={filter === 'released' ? 'released' : 'open'} onChange={(v) => setFilter(v === 'released' ? 'released' : 'all')} options={[{ id: 'open', label: 'All orders' }, { id: 'released', label: 'Released' }]} /></div>
        </div>
        {rows.length === 0 ? <EmptyState icon={<FlaskConical />} title="No orders match" body="Try a different filter or search." /> : (
          <Table head={['Order', 'Patient', 'Tests', 'Status', 'Reference lab', 'Ordered · due', 'AI tracking']}>
            {rows.map((o) => (
              <tr key={o.id} onClick={() => setOpenId(o.id)} className="cursor-pointer hover:bg-stone-50/70">
                <Td className="font-mono text-[12.5px] font-medium whitespace-nowrap">{o.id}{o.priority === 'stat' && <Badge tone="danger" className="ml-2 h-5 text-[10.5px]">STAT</Badge>}</Td>
                <Td><PatientCell id={o.patientId} /></Td>
                <Td className="text-[13px] max-w-[220px]"><span className="line-clamp-2">{o.tests.join(', ')}</span></Td>
                <Td><Badge tone={o.status === 'released' ? 'success' : o.status === 'results-ready' ? 'warning' : o.status === 'on-hold' ? 'danger' : o.status === 'in-progress' ? 'info' : 'neutral'}>{LAB_STATUS_LABEL[o.status]}</Badge></Td>
                <Td className="text-[13px] whitespace-nowrap">{o.refLab}<div className="text-[12px] text-muted">{o.collection === 'home' ? 'Home collection' : 'Clinic draw'}</div></Td>
                <Td className="text-[12.5px] tabular-nums whitespace-nowrap">{when(o.orderedAt)}<div className="text-muted">Due {when(o.dueAt)}</div></Td>
                <Td className="min-w-[220px]"><AiTrackBadge s={o.ai} /><div className="text-[12px] text-muted mt-1 line-clamp-1" title={o.aiNote}>{o.aiNote}</div></Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {open && <LabOrderDrawer key={open.id} o={open} onClose={() => setOpenId(null)} />}
    </div>
  )
}
const rank = (o: LabOrder) => ({ 'results-ready': 0, 'on-hold': 1, 'in-progress': o.ai === 'overdue' ? 1 : 2, 'pending-collection': 3, released: 4 }[o.status])

// ---------------------------------------------------------------------------
function LabOrderDrawer({ o, onClose }: { o: LabOrder; onClose: () => void }) {
  const { role } = useSession()
  const toast = useToast()
  const [tab, setTab] = useState<'results' | 'timeline'>(o.report ? 'results' : 'timeline')
  const [summary, setSummary] = useState(o.report?.summary ?? '')
  const [patientText, setPatientText] = useState(o.report?.patientSummary ?? '')
  const [editing, setEditing] = useState(false)
  const [preview, setPreview] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [hold, setHold] = useState(false)
  useEffect(() => { setSummary(o.report?.summary ?? ''); setPatientText(o.report?.patientSummary ?? '') }, [o.report?.summary, o.report?.patientSummary])
  const canRelease = role === 'provider' || role === 'admin'
  const edits = (summary !== o.report?.summary ? 1 : 0) + (patientText !== o.report?.patientSummary ? 1 : 0)
  const reviewable = o.status === 'results-ready' || o.status === 'on-hold'

  return (
    <Drawer open onClose={onClose} width={760}
      title={<span className="flex items-center gap-2.5">{o.id}<AiTrackBadge s={o.ai} /></span>}
      subtitle={`${patientName(o.patientId)} · ${o.tests.join(', ')} · ${o.refLab}`}
      footer={reviewable && o.report ? (canRelease ? <>
        <span className="mr-auto text-[12.5px] text-muted">{o.status === 'on-hold' ? 'On hold · repeat requested' : 'Hidden from the patient until released'}</span>
        <Button variant="secondary" onClick={() => setHold(true)}>Hold and request repeat</Button>
        <Button loading={busy} icon={<ShieldCheck className="size-4" />} onClick={async () => {
          setBusy(true); await releaseLabResults(o.id, note, edits); setBusy(false)
          toast.success(`Results released to ${patientName(o.patientId).split(' ')[0]} with a plain-language summary`)
        }}>Approve and release</Button>
      </> : <span className="text-[12.5px] text-muted">Only the ordering clinician can release results to the patient.</span>) : undefined}>
      <Tabs value={tab} onChange={setTab} className="-mt-2 mb-5" tabs={[
        ...(o.report ? [{ id: 'results' as const, label: 'Results review' }] : []),
        { id: 'timeline' as const, label: 'Tracking timeline', count: o.timeline.length },
      ]} />

      {tab === 'timeline' && (
        <div>
          <div className="rounded-xl border border-line bg-stone-50/60 p-4 mb-5 flex items-start gap-3">
            <AIBadge>AI tracking</AIBadge>
            <p className="text-[13px] text-ink/85 leading-relaxed">{o.aiNote}</p>
          </div>
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6 text-[13px]">
            <Meta k="Ordered by" v={o.orderedBy} /><Meta k="Collection" v={`${o.collection === 'home' ? 'Home' : 'Clinic'} · ${when(o.collectAt)}`} />
            <Meta k="Due" v={when(o.dueAt)} /><Meta k="Priority" v={o.priority === 'stat' ? 'STAT' : 'Routine'} />
          </dl>
          <Timeline events={o.timeline} />
        </div>
      )}

      {tab === 'results' && o.report && (
        <div>
          <div className="grid grid-cols-3 gap-px bg-line rounded-xl overflow-hidden border border-line">
            <div className="bg-surface p-3.5"><div className="text-[12px] text-muted">Report quality</div><div className="mt-1 text-[20px] font-semibold tabular-nums">{o.report.quality}<span className="text-[13px] text-muted font-normal">/100</span></div></div>
            <div className="bg-surface p-3.5"><div className="text-[12px] text-muted">Extraction confidence</div><Confidence value={o.report.confidence} className="mt-2.5" /></div>
            <div className="bg-surface p-3.5"><div className="text-[12px] text-muted">Source</div><div className="mt-1 text-[13px] font-medium truncate flex items-center gap-1.5"><FileText className="size-3.5 text-muted" />{o.report.fileName}</div><div className="text-[11.5px] text-muted truncate">{o.report.uploadedBy}</div></div>
          </div>

          <Section title={<span className="inline-flex items-center gap-2">AI summary for the clinician <AIBadge /></span>} action={reviewable && canRelease && <button onClick={() => setEditing((e) => !e)} className="text-[12.5px] font-medium text-brand-700 cursor-pointer">{editing ? 'Done' : 'Edit'}</button>}>
            {editing ? <Textarea value={summary} onChange={(e) => setSummary(e.target.value)} className="min-h-[110px]" />
              : <p className="text-[13.5px] leading-relaxed text-ink/90 rounded-xl ai-border bg-ai-50/40 p-4">{summary}</p>}
            {(o.report.flags.length > 0 || o.report.discrepancies.length > 0) && (
              <div className="mt-3 space-y-1.5">
                {o.report.flags.map((f) => <div key={f} className="flex items-center gap-2 text-[13px]"><span className="size-1.5 rounded-full bg-rose-500" />{f}</div>)}
                {o.report.discrepancies.map((f) => <div key={f} className="flex items-start gap-2 text-[13px] text-amber-900"><span className="size-1.5 mt-1.5 rounded-full bg-amber-500 shrink-0" />{f}</div>)}
              </div>
            )}
          </Section>

          <Section title="Results">
            <div className="rounded-xl border border-line overflow-hidden">
              <Table head={['Test', 'Result', 'Reference', 'Previous', 'Confidence']}>
                {o.report.results.map((r) => <ResultRow key={r.analyte} r={r} />)}
              </Table>
            </div>
            {o.report.labComment && <p className="mt-2 text-[12.5px] text-muted">Lab comment: “{o.report.labComment}”</p>}
          </Section>

          <Section title="What the patient will see" action={<button onClick={() => setPreview(true)} className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-brand-700 cursor-pointer"><Eye className="size-3.5" /> Preview</button>}>
            {reviewable && canRelease ? <Textarea value={patientText} onChange={(e) => setPatientText(e.target.value)} className="min-h-[90px]" />
              : <p className="text-[13.5px] leading-relaxed text-ink/85">{patientText}</p>}
            {reviewable && canRelease && <Field label="Note to patient (optional)" className="mt-3"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. I’ve booked you a video review tomorrow" /></Field>}
            <HumanReviewNote className="mt-3" />
          </Section>

          {o.review && <div className="mt-6 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-[13px] text-emerald-900">Released by {o.review.by} · {when(o.review.at)}{o.review.edits ? ` · ${o.review.edits} AI statement${o.review.edits > 1 ? 's' : ''} edited` : ' · AI summary accepted unchanged'}</div>}
          {o.hold && <div className="mt-6 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-[13px] text-amber-900">On hold · {o.hold.reason}</div>}
        </div>
      )}

      {preview && o.report && <PatientPreview o={o} text={patientText} onClose={() => setPreview(false)} />}
      <HoldModal open={hold} onClose={() => setHold(false)} onHold={async (reason) => { await holdLabResults(o.id, reason); toast.info('Held · repeat sample requested from the lab'); setHold(false) }} />
    </Drawer>
  )
}

function Meta({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-[12px] text-muted">{k}</dt><dd className="mt-0.5 font-medium">{v}</dd></div>
}

function ResultRow({ r }: { r: LabResult }) {
  const delta = r.prev !== undefined && !Number.isNaN(Number(r.value)) ? Number(r.value) - Number(r.prev) : 0
  return (
    <tr>
      <Td className="font-medium whitespace-nowrap">{r.analyte}</Td>
      <Td className={cn('tabular-nums font-semibold whitespace-nowrap', r.flag === 'critical' ? 'text-rose-700' : r.flag !== 'normal' && 'text-rose-600')}>
        {r.value} <span className="font-normal text-muted text-[12px]">{r.unit}</span>
        {r.flag !== 'normal' && <Badge tone={r.flag === 'critical' ? 'danger' : 'warning'} className="ml-2 h-5 text-[10.5px] uppercase">{r.flag}</Badge>}
      </Td>
      <Td className="text-muted tabular-nums text-[12.5px] whitespace-nowrap">{r.ref}</Td>
      <Td className="tabular-nums text-[12.5px] text-muted whitespace-nowrap">
        {r.prev ?? '—'}{delta !== 0 && <span className="inline-flex items-center ml-1.5 text-ink/70">{delta > 0 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}</span>}
      </Td>
      <Td><span title={r.source}><Confidence value={r.confidence} /></span></Td>
    </tr>
  )
}

function HoldModal({ open, onClose, onHold }: { open: boolean; onClose: () => void; onHold: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState('Repeat sample — possible haemolysis')
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Hold these results" subtitle="The patient will not see them. The lab is asked for a repeat."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={async () => { setBusy(true); await onHold(reason); setBusy(false) }}>Hold and notify lab</Button></>}>
      <Field label="Reason"><Select value={reason} onChange={(e) => setReason(e.target.value)}>
        {['Repeat sample — possible haemolysis', 'Value inconsistent with clinical picture', 'Wrong patient or sample suspected', 'Report incomplete'].map((r) => <option key={r}>{r}</option>)}
      </Select></Field>
    </Modal>
  )
}

/** A faithful preview of the patient app card, so the clinician sees exactly what will be released. */
function PatientPreview({ o, text, onClose }: { o: LabOrder; text: string; onClose: () => void }) {
  return (
    <Modal open onClose={onClose} size="sm" title="Patient view" subtitle="As shown in the patient app after release">
      <div className="mx-auto max-w-[340px] rounded-[28px] border-[6px] border-panel bg-canvas p-3 shadow-pop">
        <div className="rounded-2xl bg-surface border border-line p-4">
          <div className="flex items-center justify-between gap-2"><span className="text-[13px] font-semibold">{o.tests.join(', ')}</span><Badge tone="success">Reviewed</Badge></div>
          <p className="mt-2.5 text-[13px] leading-relaxed text-ink/85">{text}</p>
          <div className="mt-3 space-y-1.5">
            {o.report!.results.slice(0, 4).map((r) => (
              <div key={r.analyte} className="flex items-center justify-between text-[12.5px]"><span>{r.analyte}</span>
                <Badge tone={r.flag === 'normal' ? 'success' : 'warning'} className="h-5 text-[11px]">{r.flag === 'normal' ? 'In range' : r.flag === 'low' ? 'Low' : 'High'}</Badge></div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-muted leading-snug">Explained by AI and checked by your doctor. This is not a diagnosis.</p>
        </div>
      </div>
    </Modal>
  )
}
