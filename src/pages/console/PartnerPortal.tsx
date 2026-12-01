import { useRef, useState } from 'react'
import { CheckCircle2, FileUp, FlaskConical, Keyboard, Loader2, Lock, Pill, Truck, UploadCloud } from '../../components/icons'
import { AIBadge, Badge, Button, Card, Drawer, EmptyState, Field, Input, Modal, PageHeader, Segmented, Select, Table, Tabs, Td } from '../../components/ui'
import { useSession, useToast } from '../../lib/hooks'
import {
  LAB_STATUS_LABEL, LAB_USER, PHARMACY_USER, RX_STATUS_LABEL, UPLOAD_STAGES, markCollected, setRxStatus, structuredFields, submitDispense, uploadLabReport, useOrderTracking,
  type LabOrder, type PharmacyOrder,
} from '../../lib/mock/orderTracking'
import { cn } from '../../lib/utils'
import { AiTrackBadge, PatientCell, Timeline, when } from './orders/kit'
import { MATCH_META } from './PharmacyOrders'

/**
 * The portal an external partner signs in to. A reference laboratory sees
 * only the orders routed to it and uploads results; a partner pharmacy sees
 * its own orders and records what it dispensed. Neither can open the rest of
 * the patient's record.
 */
export default function PartnerPortal() {
  const { role } = useSession()
  const [preview, setPreview] = useState<'lab' | 'pharmacy'>('lab')
  const kind = role === 'pharmacy' ? 'pharmacy' : role === 'lab' ? 'lab' : preview
  return (
    <div>
      <PageHeader eyebrow={kind === 'lab' ? `${LAB_USER.org} · reference laboratory` : `${PHARMACY_USER.org} · partner pharmacy`}
        title={kind === 'lab' ? 'Laboratory orders' : 'Pharmacy orders'}
        subtitle={kind === 'lab' ? 'Orders routed to your laboratory. Upload a report or enter results; the hospital’s AI checks them and the ordering clinician releases them to the patient.' : 'Prescriptions routed to your pharmacy. Record what you dispense; the hospital checks it against the prescription before delivery.'}
        actions={role !== 'lab' && role !== 'pharmacy' ? <Segmented value={preview} onChange={setPreview} options={[{ id: 'lab', label: 'Lab portal' }, { id: 'pharmacy', label: 'Pharmacy portal' }]} /> : undefined} />
      <div className="mb-5 flex items-center gap-2 text-[12.5px] text-muted"><Lock className="size-3.5" /> Minimum necessary access: name, MRN and the items on each order. The rest of the patient record is not visible to partners.</div>
      {kind === 'lab' ? <LabPortal /> : <PharmacyPortal />}
    </div>
  )
}

// ---------------------------------------------------------------------------
function LabPortal() {
  const { labs } = useOrderTracking()
  const mine = labs.filter((o) => o.refLab === LAB_USER.org)
  const [tab, setTab] = useState<'collect' | 'results' | 'sent'>('results')
  const [open, setOpen] = useState<string | null>(null)
  const lists = {
    collect: mine.filter((o) => o.status === 'pending-collection'),
    results: mine.filter((o) => o.status === 'in-progress' || o.status === 'on-hold'),
    sent: mine.filter((o) => o.status === 'results-ready' || o.status === 'released'),
  }
  const o = mine.find((x) => x.id === open)
  return (
    <Card className="overflow-hidden animate-fade-up">
      <Tabs className="px-3" value={tab} onChange={setTab} tabs={[
        { id: 'results', label: 'Awaiting results', count: lists.results.length },
        { id: 'collect', label: 'To collect', count: lists.collect.length },
        { id: 'sent', label: 'Submitted', count: lists.sent.length },
      ]} />
      {lists[tab].length === 0 ? <EmptyState icon={<FlaskConical />} title="Nothing here" body="New orders from the hospital appear automatically." /> : (
        <Table head={['Order', 'Patient', 'Tests', 'Status', 'Due', '']}>
          {lists[tab].map((x) => (
            <tr key={x.id} className="hover:bg-stone-50/70">
              <Td className="font-mono text-[12.5px] font-medium whitespace-nowrap">{x.id}{x.priority === 'stat' && <Badge tone="danger" className="ml-2 h-5 text-[10.5px]">STAT</Badge>}</Td>
              <Td><PatientCell id={x.patientId} /></Td>
              <Td className="text-[13px]">{x.tests.join(', ')}</Td>
              <Td><Badge tone={x.status === 'released' ? 'success' : x.status === 'on-hold' ? 'danger' : x.status === 'results-ready' ? 'warning' : 'info'}>{x.status === 'results-ready' ? 'With clinician' : LAB_STATUS_LABEL[x.status]}</Badge></Td>
              <Td className="text-[12.5px] tabular-nums whitespace-nowrap">{when(x.dueAt)}</Td>
              <Td className="text-right whitespace-nowrap">
                {tab === 'results' && <Button size="sm" icon={<UploadCloud className="size-4" />} onClick={() => setOpen(x.id)}>{x.status === 'on-hold' ? 'Upload repeat' : 'Upload results'}</Button>}
                {tab === 'collect' && <CollectButton id={x.id} />}
                {tab === 'sent' && <Button size="sm" variant="ghost" onClick={() => setOpen(x.id)}>View</Button>}
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {o && (o.status === 'in-progress' || o.status === 'on-hold'
        ? <UploadModal o={o} onClose={() => setOpen(null)} />
        : <Drawer open onClose={() => setOpen(null)} title={o.id} subtitle={o.tests.join(', ')}><Timeline events={o.timeline.filter((e) => e.actor !== 'clinician' || e.text.startsWith('Order'))} /></Drawer>)}
    </Card>
  )
}

function CollectButton({ id }: { id: string }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  return <Button size="sm" variant="secondary" loading={busy} onClick={async () => { setBusy(true); await markCollected(id); setBusy(false); toast.success(`${id} · sample collected and received`) }}>Mark collected</Button>
}

function UploadModal({ o, onClose }: { o: LabOrder; onClose: () => void }) {
  const toast = useToast()
  const [mode, setMode] = useState<'file' | 'structured'>('file')
  const [file, setFile] = useState<string | null>(null)
  const [drag, setDrag] = useState(false)
  const [stage, setStage] = useState(-1)
  const [done, setDone] = useState(false)
  const fields = structuredFields(o.id)
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.analyte, f.value])))
  const input = useRef<HTMLInputElement>(null)
  const busy = stage >= 0 && !done
  const submit = async () => {
    await uploadLabReport(o.id, { method: mode, fileName: file ?? undefined, values: mode === 'structured' ? values : undefined }, setStage)
    setDone(true)
    toast.success(`${o.id} sent to the ordering clinician for review`)
  }
  return (
    <Modal open onClose={busy ? () => {} : onClose} size="lg" title={`Results for ${o.id}`} subtitle={`${o.tests.join(', ')} · ordered by ${o.orderedBy}`}
      footer={done ? <Button onClick={onClose}>Done</Button> : <>
        <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={mode === 'file' && !file} icon={<FileUp className="size-4" />} onClick={submit}>Submit to hospital</Button>
      </>}>
      {stage < 0 ? (
        <div className="space-y-4">
          <Segmented value={mode} onChange={setMode} options={[{ id: 'file', label: <><FileUp className="size-4" /> Upload report</> }, { id: 'structured', label: <><Keyboard className="size-4" /> Enter values</> }]} />
          {mode === 'file' ? (
            <div onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); setFile(e.dataTransfer.files[0]?.name ?? `${o.id}-report.pdf`) }}
              onClick={() => input.current?.click()}
              className={cn('rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition', drag ? 'border-brand bg-brand-50/60' : file ? 'border-emerald-300 bg-emerald-50/40' : 'border-stone-300 hover:border-stone-400')}>
              <input ref={input} type="file" accept=".pdf,image/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0]?.name ?? null)} />
              {file ? <><CheckCircle2 className="size-7 mx-auto text-emerald-600" /><div className="mt-2 text-[14px] font-medium">{file}</div><div className="text-[12.5px] text-muted">Click to choose a different file</div></>
                : <><UploadCloud className="size-7 mx-auto text-muted" /><div className="mt-2 text-[14px] font-medium">Drop the PDF or photo of the report here</div><div className="text-[12.5px] text-muted">or click to browse · PDF, JPG or PNG up to 20 MB</div>
                  <button type="button" onClick={(e) => { e.stopPropagation(); setFile(`${o.id}-report.pdf`) }} className="mt-3 text-[12.5px] font-medium text-brand-700 hover:underline cursor-pointer">Use the sample report</button></>}
            </div>
          ) : (
            <div className="rounded-xl border border-line overflow-hidden">
              <Table head={['Test', 'Value', 'Unit', 'Reference']}>
                {fields.map((f) => (
                  <tr key={f.analyte}>
                    <Td className="font-medium whitespace-nowrap">{f.analyte}</Td>
                    <Td><Input value={values[f.analyte] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [f.analyte]: e.target.value }))} className="h-8 w-24 tabular-nums" /></Td>
                    <Td className="text-muted text-[12.5px]">{f.unit}</Td>
                    <Td className="text-muted text-[12.5px] tabular-nums">{f.ref}</Td>
                  </tr>
                ))}
              </Table>
            </div>
          )}
          <p className="text-[12.5px] text-muted">The report is linked to this order automatically. The patient does not see it until the clinician approves it.</p>
        </div>
      ) : (
        <div className="py-2">
          <div className="flex items-center gap-2 mb-4"><AIBadge>Hospital AI</AIBadge><span className="text-[13px] text-muted">{done ? 'Checked and sent' : 'Checking your report'}</span></div>
          <ol className="space-y-3">
            {UPLOAD_STAGES.map((s, i) => (
              <li key={s} className="flex items-center gap-3 text-[13.5px]">
                <span className="size-5 grid place-items-center">{i < stage || done ? <CheckCircle2 className="size-5 text-emerald-600" /> : i === stage ? <Loader2 className="size-4 animate-spin text-ai" /> : <span className="size-2 rounded-full bg-stone-300" />}</span>
                <span className={cn(i > stage && !done && 'text-muted')}>{s}</span>
              </li>
            ))}
          </ol>
          {done && <div className="mt-5 rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-[13px] text-emerald-900">Received by {o.orderedBy}. You will be notified if a repeat sample is needed.</div>}
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
function PharmacyPortal() {
  const { rx } = useOrderTracking()
  const toast = useToast()
  const mine = rx.filter((o) => o.pharmacy === PHARMACY_USER.org)
  const [tab, setTab] = useState<'new' | 'progress' | 'done'>('new')
  const [dispense, setDispense] = useState<string | null>(null)
  const [rider, setRider] = useState<string | null>(null)
  const [view, setView] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const lists = {
    new: mine.filter((o) => o.status === 'received' || (o.status === 'preparing' && !o.lines.some((l) => l.dispensed))),
    progress: mine.filter((o) => (o.status === 'preparing' && o.lines.some((l) => l.dispensed)) || o.status === 'ready' || o.status === 'dispatched'),
    done: mine.filter((o) => o.status === 'delivered'),
  }
  const step = async (o: PharmacyOrder, s: PharmacyOrder['status'], msg: string) => { setBusy(o.id); await setRxStatus(o.id, s); setBusy(null); toast.success(msg) }
  return (
    <Card className="overflow-hidden animate-fade-up">
      <Tabs className="px-3" value={tab} onChange={setTab} tabs={[
        { id: 'new', label: 'New', count: lists.new.length },
        { id: 'progress', label: 'In progress', count: lists.progress.length },
        { id: 'done', label: 'Delivered', count: lists.done.length },
      ]} />
      {lists[tab].length === 0 ? <EmptyState icon={<Pill />} title="Nothing here" body="New prescriptions from the hospital appear automatically." /> : (
        <Table head={['Order', 'Patient', 'Items', 'Status', 'Promised by', '']}>
          {lists[tab].map((o) => {
            const held = o.ai === 'mismatch' || (o.ai === 'needs-review' && !o.review)
            return (
              <tr key={o.id} className="hover:bg-stone-50/70">
                <Td className="whitespace-nowrap"><div className="font-mono text-[12.5px] font-medium">{o.id}</div><div className="text-[12px] text-muted font-mono">{o.rxId}</div></Td>
                <Td><PatientCell id={o.patientId} sub={o.delivery.mode === 'home' ? o.delivery.address : 'Pickup'} /></Td>
                <Td className="text-[13px] max-w-[240px]"><span className="line-clamp-2">{o.lines.map((l) => `${l.drug} ${l.strength} ×${l.qty}`).join(', ')}</span></Td>
                <Td><div className="flex flex-col items-start gap-1"><Badge tone={o.status === 'delivered' ? 'success' : 'neutral'}>{RX_STATUS_LABEL[o.status]}</Badge>{o.lines.some((l) => l.dispensed) && <AiTrackBadge s={o.review?.decision === 'approved' ? 'verified' : o.ai} />}</div></Td>
                <Td className="text-[12.5px] tabular-nums whitespace-nowrap">{when(o.promisedBy)}</Td>
                <Td className="text-right whitespace-nowrap space-x-1.5">
                  {o.status === 'received' && <Button size="sm" variant="secondary" loading={busy === o.id} onClick={() => step(o, 'preparing', `${o.id} accepted · preparation started`)}>Accept</Button>}
                  {(o.status === 'received' || o.status === 'preparing') && !o.lines.some((l) => l.dispensed) && <Button size="sm" onClick={() => setDispense(o.id)}>Record dispensing</Button>}
                  {o.status === 'ready' && !held && o.delivery.mode === 'home' && <Button size="sm" icon={<Truck className="size-4" />} onClick={() => setRider(o.id)}>Hand to rider</Button>}
                  {o.status === 'ready' && !held && o.delivery.mode === 'pickup' && <Button size="sm" loading={busy === o.id} onClick={() => step(o, 'delivered', `${o.id} collected by patient`)}>Mark collected</Button>}
                  {o.status === 'dispatched' && <Button size="sm" loading={busy === o.id} onClick={() => step(o, 'delivered', `${o.id} delivered`)}>Mark delivered</Button>}
                  {held && o.lines.some((l) => l.dispensed) && <span className="text-[12px] text-amber-800">Held for prescriber</span>}
                  <Button size="sm" variant="ghost" onClick={() => setView(o.id)}>Details</Button>
                </Td>
              </tr>
            )
          })}
        </Table>
      )}
      {dispense && <DispenseModal o={mine.find((x) => x.id === dispense)!} onClose={() => setDispense(null)} />}
      {rider && <RiderModal o={mine.find((x) => x.id === rider)!} onClose={() => setRider(null)} />}
      {view && (() => { const o = mine.find((x) => x.id === view)!; return (
        <Drawer open onClose={() => setView(null)} title={o.id} subtitle={`${o.rxId} · ${o.prescribedBy}`}>
          <div className="rounded-xl border border-line divide-y divide-line mb-6">
            {o.lines.map((l) => <div key={l.drug} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]"><span>{l.drug} {l.strength} ×{l.qty}</span><Badge tone={MATCH_META[l.match].tone}>{MATCH_META[l.match].label}</Badge></div>)}
          </div>
          <Timeline events={o.timeline} />
        </Drawer>
      ) })()}
    </Card>
  )
}

const STRENGTHS: Record<string, string[]> = {
  'Insulin glargine': ['100 IU/mL pen', '300 IU/mL pen'], Metformin: ['500 mg', '850 mg', '1000 mg'], Empagliflozin: ['10 mg', '25 mg'],
}
function DispenseModal({ o, onClose }: { o: PharmacyOrder; onClose: () => void }) {
  const toast = useToast()
  const [lines, setLines] = useState(() => o.lines.map((l, i) => ({ drug: l.drug, strength: l.strength, qty: l.qty, batch: `B${2600 + i * 17}${o.id.slice(-2)}`, expiry: '2027-10' })))
  const [stage, setStage] = useState(-1)
  const [done, setDone] = useState(false)
  const busy = stage >= 0 && !done
  const live = useOrderTracking().rx.find((x) => x.id === o.id)!
  return (
    <Modal open onClose={busy ? () => {} : onClose} size="lg" title={`Record dispensing · ${o.id}`} subtitle={`${o.rxId} · ${o.prescribedBy}`}
      footer={done ? <Button onClick={onClose}>Done</Button> : <><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} onClick={async () => { await submitDispense(o.id, lines, setStage); setDone(true); toast.success(`${o.id} recorded · checked against the prescription`) }}>Submit</Button></>}>
      {!done && stage < 0 && (
        <div className="space-y-3">
          {lines.map((l, i) => (
            <div key={i} className="rounded-xl border border-line p-3.5">
              <div className="text-[12px] text-muted mb-2">Prescribed: <b className="text-ink font-medium">{o.lines[i].drug} {o.lines[i].strength} ×{o.lines[i].qty}</b></div>
              <div className="grid grid-cols-2 md:grid-cols-[1.3fr_1fr_0.6fr_0.9fr_1.25fr] gap-2.5">
                <Field label="Medicine"><Input value={l.drug} onChange={(e) => setLines((x) => x.map((y, j) => j === i ? { ...y, drug: e.target.value } : y))} /></Field>
                <Field label="Strength"><Select value={l.strength} onChange={(e) => setLines((x) => x.map((y, j) => j === i ? { ...y, strength: e.target.value } : y))}>{(STRENGTHS[o.lines[i].drug] ?? [o.lines[i].strength]).map((s) => <option key={s}>{s}</option>)}</Select></Field>
                <Field label="Qty"><Input type="number" value={l.qty} onChange={(e) => setLines((x) => x.map((y, j) => j === i ? { ...y, qty: Number(e.target.value) } : y))} className="tabular-nums" /></Field>
                <Field label="Batch"><Input value={l.batch} onChange={(e) => setLines((x) => x.map((y, j) => j === i ? { ...y, batch: e.target.value } : y))} /></Field>
                <Field label="Expiry"><Input type="month" value={l.expiry} onChange={(e) => setLines((x) => x.map((y, j) => j === i ? { ...y, expiry: e.target.value } : y))} /></Field>
              </div>
            </div>
          ))}
          <p className="text-[12.5px] text-muted">Tip for the demo: change a strength or reduce a quantity to see the hospital’s AI catch it.</p>
        </div>
      )}
      {(busy || done) && (
        <div>
          <div className="flex items-center gap-2 mb-4"><AIBadge>Hospital AI</AIBadge><span className="text-[13px] text-muted">{done ? 'Checked' : 'Checking against the prescription'}</span></div>
          {!done ? <div className="flex items-center gap-2 text-[13.5px]"><Loader2 className="size-4 animate-spin text-ai" />{['Reading dispensed items', 'Matching to prescription', 'Re-checking interactions and allergies', 'Predicting delivery time'][Math.max(0, stage)]}…</div> : (
            <div className="space-y-2">
              {live.lines.map((l) => <div key={l.drug} className="flex items-center justify-between gap-3 text-[13px] rounded-lg border border-line px-3 py-2"><span className="min-w-0">{l.dispensed?.drug} {l.dispensed?.strength} ×{l.dispensed?.qty}{l.note && <span className="block text-[12px] text-muted">{l.note}</span>}</span><Badge tone={MATCH_META[l.match].tone}>{MATCH_META[l.match].label}</Badge></div>)}
              <p className={cn('mt-3 text-[13px] rounded-xl border p-3', live.ai === 'verified' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900')}>{live.aiNote}</p>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

function RiderModal({ o, onClose }: { o: PharmacyOrder; onClose: () => void }) {
  const toast = useToast()
  const [name, setName] = useState('Suraj Magar')
  const [phone, setPhone] = useState('+977 98010 66231')
  const [busy, setBusy] = useState(false)
  return (
    <Modal open onClose={onClose} size="sm" title="Hand to rider" subtitle={`${o.id} · ${o.delivery.address}`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={async () => { setBusy(true); await setRxStatus(o.id, 'dispatched', { rider: name, phone }); setBusy(false); toast.success('Dispatched · patient notified with live tracking'); onClose() }}>Dispatch</Button></>}>
      <div className="space-y-3">
        <Field label="Rider name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Rider phone"><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      </div>
    </Modal>
  )
}

