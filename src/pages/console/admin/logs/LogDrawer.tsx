import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, CheckCircle2, Clock, Eye, EyeOff, GitBranch, Link2, Lock, RotateCcw, ShieldAlert, Siren, XCircle } from '../../../../components/icons'
import { Badge, Button, Drawer, Field, Input, Modal, Segmented, Select, SkeletonRows, Textarea } from '../../../../components/ui'
import { useAsync, useToast } from '../../../../lib/hooks'
import { createIncident, redeliver, relatedLogs, revealPhi, sourceLabel, stripPhi, type LogEvent, type Payload } from '../../../../lib/mock/logs'
import { cn } from '../../../../lib/utils'
import { amount, CopyBtn, fmtMs, fmtStamp, JsonView, LogStatusBadge, Phi, SourceGlyph, SubStatus, unwrapPhi } from './shared'
import { Mounted } from '../../../../components/motion'

const STAGE_LABEL = { received: 'Received', validated: 'Validated', transformed: 'Transformed', delivered: 'Delivered', ack: 'Acknowledged' } as const

export type ActMode = 'retry' | 'redeliver' | 'replay'
export const actionFor = (e: LogEvent): { mode: ActMode; label: string } | null =>
  e.source === 'webhooks' ? { mode: 'redeliver', label: 'Redeliver' }
    : e.source === 'hl7' ? { mode: 'replay', label: 'Replay message' }
      : e.source === 'payments' && e.status !== 'success' ? { mode: 'retry', label: 'Re-verify via lookup API' }
        : e.source === 'telephony' ? (e.d.direction === 'outbound' && e.status !== 'success' ? { mode: 'retry', label: 'Dial again now' } : null)
          : e.status === 'failed' || e.status === 'retrying' ? { mode: 'retry', label: 'Retry now' } : null

export function LogDrawer({ open, ev, onClose, onOpen, onNewEvent, canAct, isPlatform, tenantName }: { open: boolean;
  ev: LogEvent; onClose: () => void; onOpen: (e: LogEvent) => void; onNewEvent: (e: LogEvent) => void; canAct: boolean; isPlatform: boolean; tenantName: string
}) {
  const toast = useToast()
  const related = useAsync(() => relatedLogs(ev), [ev.id])
  const [side, setSide] = useState<'request' | 'response'>('request')
  const [hl7View, setHl7View] = useState<'parsed' | 'raw'>('parsed')
  const [reveal, setReveal] = useState<{ ref: string; until: number } | null>(null)
  const [revealOpen, setRevealOpen] = useState(false)
  const [confirm, setConfirm] = useState<ActMode | null>(null)
  const [incident, setIncident] = useState(false)
  const [now, setNow] = useState(Date.now())
  useEffect(() => { setSide('request'); setReveal(null) }, [ev.id])
  useEffect(() => { if (!reveal) return; const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t) }, [reveal])
  useEffect(() => { if (reveal && now > reveal.until) { setReveal(null); toast.info('PHI re-masked automatically after 5 minutes') } }, [now, reveal, toast])
  const revealed = !!reveal
  const pl = side === 'request' ? ev.request : ev.response
  const act = actionFor(ev)
  const hasPhi = (ev.request.body + ev.response.body + ev.request.headers.join()).includes('«')

  return (
    <Drawer open={open} onClose={onClose} width={760}
      title={<span className="flex items-center gap-2.5"><SourceGlyph s={ev.source} />{stripPhi(ev.summary)}</span>}
      subtitle={`${sourceLabel(ev.source)} · ${fmtStamp(ev.at)} · ${tenantName}`}
      footer={<div className="flex flex-wrap items-center justify-end gap-2 w-full">
        <CopyBtn text={`${location.origin}/app/logs?source=${ev.source}&q=${ev.id}`} label="Copy link" what="Link to this event copied" className="mr-auto" />
        <Button variant="secondary" icon={<Siren className="size-4" />} onClick={() => setIncident(true)}>Create incident</Button>
        {act && canAct && <Button icon={<RotateCcw className="size-4" />} onClick={() => setConfirm(act.mode)}>{act.label}</Button>}
      </div>}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <LogStatusBadge s={ev.status} />
          {ev.errorCode && <Badge tone="danger"><AlertTriangle className="size-3" />{ev.errorCode}</Badge>}
          <Badge><Clock className="size-3" />{fmtMs(ev.latency)}</Badge>
          {ev.phi ? <Badge tone="warning"><Lock className="size-3" />Contains PHI · masked at rest</Badge> : <Badge tone="success"><Lock className="size-3" />No PHI stored</Badge>}
          {ev.fresh && <Badge tone="brand">Manual re-run</Badge>}
        </div>

        {ev.errorText && (
          <div className="rounded-xl bg-rose-50 ring-1 ring-inset ring-rose-200 px-4 py-3 text-[13px] text-rose-900 flex gap-2.5">
            <XCircle className="size-4 mt-0.5 shrink-0" /><div><b>{ev.errorText}.</b> {ev.hops.find((h) => !h.ok)?.note.split(' — ')[1]}</div>
          </div>
        )}

        <Facts ev={ev} />

        {/* Hops */}
        <section>
          <h4 className="text-[13px] font-semibold mb-3 flex items-center gap-1.5"><GitBranch className="size-4 text-brand" />Processing timeline</h4>
          <ol className="relative">
            {(['received', 'validated', 'transformed', 'delivered', 'ack'] as const).map((s, i, arr) => {
              const h = ev.hops.find((x) => x.stage === s)
              const t0 = Date.parse(ev.hops[0].at)
              return (
                <li key={s} className="flex gap-3 pb-4 last:pb-0 relative">
                  {i < arr.length - 1 && <span className={cn('absolute left-[11px] top-6 bottom-0 w-px', h?.ok ? 'bg-emerald-200' : 'bg-line')} />}
                  <span className={cn('size-6 rounded-full grid place-items-center shrink-0 z-[1]', !h ? 'bg-stone-100 text-stone-400' : h.ok ? 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200' : 'bg-rose-50 text-rose-600 ring-1 ring-rose-200')}>
                    {!h ? <span className="size-1.5 rounded-full bg-current" /> : h.ok ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 flex-wrap"><span className={cn('text-[13px] font-medium', !h && 'text-muted')}>{STAGE_LABEL[s]}</span>{h && <span className="text-[11.5px] text-muted tabular-nums">+{Date.parse(h.at) - t0} ms</span>}</div>
                    <p className={cn('text-[12.5px] mt-0.5 break-words', h && !h.ok ? 'text-rose-700' : 'text-muted')}>{h ? h.note : 'Not reached'}</p>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>

        {/* Payload */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <Segmented value={side} onChange={setSide} options={[{ id: 'request', label: <><ArrowUpRight className="size-3.5" />Request</> }, { id: 'response', label: <><ArrowDownLeft className="size-3.5" />Response</> }]} />
            <div className="flex items-center gap-1.5">
              {hasPhi && (revealed
                ? <Button size="sm" variant="secondary" icon={<EyeOff className="size-3.5" />} onClick={() => setReveal(null)}>Mask PHI</Button>
                : <Button size="sm" variant="outline" icon={<Eye className="size-3.5" />} disabled={isPlatform} title={isPlatform ? 'Network staff cannot reveal hospital PHI' : undefined} onClick={() => setRevealOpen(true)}>Reveal PHI</Button>)}
            </div>
          </div>
          {revealed && (
            <div className="mb-3 rounded-xl bg-amber-50 ring-1 ring-inset ring-amber-200 px-3.5 py-2.5 text-[12.5px] text-amber-900 flex items-center gap-2">
              <ShieldAlert className="size-4 shrink-0" />PHI revealed · audit ref <code className="font-mono">{reveal!.ref}</code> · re-masks in {Math.max(0, Math.ceil((reveal!.until - now) / 1000 / 60))}:{String(Math.max(0, Math.ceil((reveal!.until - now) / 1000)) % 60).padStart(2, '0')}
            </div>
          )}
          {isPlatform && hasPhi && <p className="text-[12px] text-muted mb-3 flex items-center gap-1.5"><Lock className="size-3.5" />You are signed in as network staff (vendor or operator). PHI stays masked; the hospital can grant a support session if needed.</p>}
          <PayloadView p={pl} revealed={revealed} hl7View={hl7View} setHl7View={setHl7View} />
        </section>

        {/* Correlation */}
        <section>
          <div className="flex items-center justify-between gap-2 mb-2">
            <h4 className="text-[13px] font-semibold flex items-center gap-1.5"><Link2 className="size-4 text-brand" />Related events</h4>
            <CopyBtn text={ev.correlationId} label={ev.correlationId} what="Correlation ID copied" className="font-mono max-w-[60%] truncate" />
          </div>
          <p className="text-[12px] text-muted mb-3">Every hop across sources that shares this correlation ID or W3C trace ID <code className="font-mono">{ev.traceId.slice(0, 12)}…</code></p>
          {related.loading ? <SkeletonRows rows={2} /> : (
            <ol className="rounded-xl border border-line divide-y divide-line overflow-hidden">
              {(related.data ?? []).map((x, i, arr) => (
                <li key={x.id}>
                  <button type="button" onClick={() => x.id !== ev.id && onOpen(x)} className={cn('w-full flex items-center gap-3 px-3.5 py-2.5 text-left transition', x.id === ev.id ? 'bg-brand-50/60' : 'hover:bg-stone-50 cursor-pointer')}>
                    <span className="text-[11px] tabular-nums text-muted w-6 text-right">{i + 1}</span>
                    <SourceGlyph s={x.source} />
                    <div className="min-w-0 flex-1"><div className="text-[13px] font-medium truncate">{stripPhi(x.summary)}</div><div className="text-[11.5px] text-muted">{sourceLabel(x.source)} · {i === 0 ? fmtStamp(x.at) : `+${((Date.parse(x.at) - Date.parse(arr[0].at)) / 1000).toFixed(1)} s`}</div></div>
                    <LogStatusBadge s={x.status} />
                  </button>
                </li>
              ))}
              {related.data?.length === 1 && <li className="px-4 py-3 text-[12.5px] text-muted">No other hops — this event started and finished in one system.</li>}
            </ol>
          )}
        </section>
      </div>

      <RevealModal open={revealOpen} onClose={() => setRevealOpen(false)} ev={ev} onDone={(ref) => { setReveal({ ref, until: Date.now() + 5 * 60e3 }); setNow(Date.now()) }} />
      <Mounted value={confirm}>{(confirm, isOpen) => <ConfirmAction open={isOpen} ev={ev} mode={confirm} onClose={() => setConfirm(null)} onDone={(ne) => { onNewEvent(ne); setConfirm(null); related.reload() }} />}</Mounted>
      <IncidentModal open={incident} onClose={() => setIncident(false)} ev={ev} />
    </Drawer>
  )
}

function Facts({ ev }: { ev: LogEvent }) {
  const rows: [string, React.ReactNode][] = [['Event ID', <code className="font-mono">{ev.id}</code>], ['Trace ID', <code className="font-mono break-all">{ev.traceId}</code>]]
  const add = (k: string, v: React.ReactNode) => rows.push([k, v])
  switch (ev.source) {
    case 'api': add('Endpoint', <code className="font-mono break-all">{ev.d.method} {stripPhi(ev.d.path)}</code>); add('Status', <SubStatus v={String(ev.d.code)} />); add('Client app', ev.d.client); add('API key', <code className="font-mono">{ev.d.keyName}</code>); add('Source IP', <code className="font-mono">{ev.d.ip}</code>); break
    case 'webhooks': add('Event type', <code className="font-mono">{ev.d.eventType}</code>); add('Endpoint', <code className="font-mono break-all">{ev.d.endpoint}</code>); add('Attempt', `${ev.d.attempt} of 5 (backoff 1m · 5m · 30m · 2h · 6h)`); add('Response', ev.d.code ?? 'timeout'); if (ev.d.nextRetry) add('Next retry', fmtStamp(ev.d.nextRetry)); break
    case 'hl7': add('Standard', ev.d.standard); add('Message type', <code className="font-mono">{ev.d.messageType}</code>); add('System', `${ev.d.direction === 'inbound' ? 'From' : 'To'} ${ev.d.system}`); add('Control ID', <code className="font-mono">{ev.d.controlId}</code>); add('ACK', ev.d.ack === '—' ? 'HTTP (FHIR)' : <SubStatus v={ev.d.ack} />); break
    case 'payments': add('Gateway', ev.d.gateway); add('Transaction ID', <code className="font-mono break-all">{ev.d.txnId}</code>); add('Merchant ref', <code className="font-mono">{ev.d.merchantRef}</code>); add('Amount', amount(ev.d.amount, ev.d.currency)); add('Payment status', <SubStatus v={ev.d.payStatus} />); add('Callback', ev.d.callback ? 'Received' : 'Not yet received'); add('Signature', <SubStatus v={ev.d.signature} />); add('Reconciliation', <SubStatus v={ev.d.recon} />); break
    case 'messaging': add('Channel', `${ev.d.channel} via ${ev.d.provider}`); add('Template', <code className="font-mono">{ev.d.template}</code>); add('Recipient', <code className="font-mono">{ev.d.recipient}</code>); add('Status', <SubStatus v={ev.d.msgStatus} />); add('DLR code', <code className="font-mono">{ev.d.dlr}</code>); add('Segments · cost', `${ev.d.segments} · Rs. ${ev.d.cost.toFixed(2)}`); break
    case 'nhid': add('Network', ev.d.network); add('Operation', <code className="font-mono">{ev.d.operation}</code>); add('Consent artefact', <code className="font-mono break-all">{ev.d.artefactId}</code>); add('HIP', ev.d.hip); add('HIU', ev.d.hiu); add('Purpose', ev.d.purpose); add('Consent status', <SubStatus v={ev.d.consentStatus.toLowerCase()} />); break
    case 'devices': add('Vendor', ev.d.vendor); add('Data type', ev.d.dataType); add('Records received', ev.d.received); add('Rejected', ev.d.rejected ? `${ev.d.rejected} — ${ev.d.rejectReason}` : ev.d.rejectReason ?? '0'); add('Sync lag', ev.d.syncLag); break
    case 'telephony': add('Hospital (DID)', `${ev.d.hospital} · ${ev.d.did}`); add('Direction · caller', `${ev.d.direction} · ${ev.d.caller}`); add('IVR path', ev.d.ivrPath); add('Queue · wait', `${ev.d.queue} · ${ev.d.wait}s`); add('Agent · talk time', ev.d.agent ? `${ev.d.agent} · ${Math.floor(ev.d.talk / 60)}m ${ev.d.talk % 60}s` : '—'); add('Disposition', ev.d.disposition); add('SIP final response', <SubStatus v={`${ev.d.sip} ${ev.d.sipText}`} />); add('Carrier', ev.d.carrier); add('MOS (call quality)', ev.d.mos ? `${ev.d.mos.toFixed(1)} / 4.5` : '—'); add('Recording', ev.d.recordingId ? <code className="font-mono">{ev.d.recordingId}</code> : 'Not recorded'); break
    case 'ai': add('Feature', ev.d.feature); add('Model version', <code className="font-mono">{ev.d.version}</code>); add('Tokens in / out', ev.d.tokensIn ? `${ev.d.tokensIn.toLocaleString()} / ${ev.d.tokensOut.toLocaleString()}` : 'n/a (tabular model)'); add('Confidence', `${Math.round(ev.d.confidence * 100)}%`); add('Clinician outcome', <SubStatus v={ev.d.outcome} />); add('Prompt & output', 'Redacted — clinical content is never written to integration logs'); break
  }
  return (
    <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 rounded-xl border border-line p-4">
      {rows.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[11px] uppercase tracking-wider text-muted font-semibold">{k}</dt><dd className="text-[13px] mt-0.5 break-words">{v}</dd></div>)}
    </dl>
  )
}

// ---------------------------------------------------------------------------
const HL7_FIELDS: Record<string, string> = {
  'MSH-3': 'Sending application', 'MSH-4': 'Sending facility', 'MSH-5': 'Receiving application', 'MSH-6': 'Receiving facility', 'MSH-7': 'Message date/time', 'MSH-9': 'Message type', 'MSH-10': 'Message control ID', 'MSH-11': 'Processing ID', 'MSH-12': 'Version',
  'EVN-1': 'Event type code', 'EVN-2': 'Recorded date/time', 'PID-1': 'Set ID', 'PID-3': 'Patient identifier list', 'PID-5': 'Patient name', 'PID-7': 'Date of birth', 'PID-8': 'Administrative sex', 'PID-11': 'Address', 'PID-13': 'Phone (home)',
  'PV1-2': 'Patient class', 'PV1-3': 'Assigned location', 'PV1-7': 'Attending doctor', 'PV1-10': 'Hospital service', 'PV1-18': 'Patient type', 'PV1-19': 'Visit number',
  'ORC-1': 'Order control', 'ORC-2': 'Placer order number', 'ORC-3': 'Filler order number', 'ORC-7': 'Quantity/timing',
  'OBR-1': 'Set ID', 'OBR-2': 'Placer order number', 'OBR-3': 'Filler order number', 'OBR-4': 'Universal service ID', 'OBR-7': 'Observation date/time', 'OBR-16': 'Ordering provider', 'OBR-22': 'Results reported', 'OBR-24': 'Diagnostic service', 'OBR-25': 'Result status',
  'OBX-1': 'Set ID', 'OBX-2': 'Value type', 'OBX-3': 'Observation identifier', 'OBX-5': 'Observation value', 'OBX-6': 'Units', 'OBX-7': 'Reference range', 'OBX-8': 'Abnormal flags', 'OBX-11': 'Result status',
  'MSA-1': 'Acknowledgment code', 'MSA-2': 'Message control ID', 'MSA-3': 'Text message', 'ERR-2': 'Error location', 'ERR-3': 'HL7 error code', 'ERR-4': 'Severity', 'ERR-8': 'User message',
}
const SEG_NAME: Record<string, string> = { MSH: 'Message header', EVN: 'Event type', PID: 'Patient identification', PV1: 'Patient visit', ORC: 'Common order', OBR: 'Observation request', OBX: 'Observation result', MSA: 'Message acknowledgment', ERR: 'Error' }

function PayloadView({ p, revealed, hl7View, setHl7View }: { p: Payload; revealed: boolean; hl7View: 'parsed' | 'raw'; setHl7View: (v: 'parsed' | 'raw') => void }) {
  const isHl7 = p.kind === 'hl7'
  const copyText = isHl7 ? unwrapPhi(p.body, revealed).replace(/\r/g, '\n') : unwrapPhi(p.body, revealed)
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-line overflow-hidden">
        <div className="flex items-center justify-between px-3.5 py-2 bg-stone-50/70 border-b border-line">
          <span className="text-[11.5px] uppercase tracking-wider text-muted font-semibold">Headers</span>
          <CopyBtn text={p.headers.map(([k, v]) => `${k}: ${unwrapPhi(v, revealed)}`).join('\n')} what="Headers copied" />
        </div>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full text-[12px] font-mono">
            <tbody className="divide-y divide-line">
              {p.headers.map(([k, v]) => <tr key={k}><td className="px-3.5 py-1.5 text-muted whitespace-nowrap align-top">{k}</td><td className="px-3.5 py-1.5 break-all"><PhiLight text={v} revealed={revealed} /></td></tr>)}
            </tbody>
          </table>
        </div>
      </div>
      <div className="rounded-xl overflow-hidden bg-panel">
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-white/10">
          <span className="text-[11.5px] uppercase tracking-wider text-white/50 font-semibold">{isHl7 ? 'HL7 v2 message' : p.kind === 'json' ? 'Body · JSON' : 'Body'}</span>
          <div className="flex items-center gap-1">
            {isHl7 && <div className="inline-flex p-0.5 rounded-lg bg-white/10">{(['parsed', 'raw'] as const).map((v) => <button key={v} type="button" onClick={() => setHl7View(v)} className={cn('h-6 px-2.5 rounded-md text-[11.5px] font-medium cursor-pointer capitalize', hl7View === v ? 'bg-white text-panel' : 'text-white/60 hover:text-white')}>{v === 'parsed' ? 'Segments' : 'Raw'}</button>)}</div>}
            <CopyBtn text={copyText} what={revealed ? 'Body copied (PHI included — handle per policy)' : 'Body copied with PHI masked'} className="text-white/60 hover:text-white hover:bg-white/10" />
          </div>
        </div>
        {isHl7 && hl7View === 'parsed' ? <Hl7Segments raw={p.body} revealed={revealed} /> : (
          <pre className="text-[12px] leading-relaxed text-white/85 p-4 overflow-x-auto scroll-thin font-mono max-h-[420px]">
            {isHl7 ? p.body.split('\r').map((line, i) => <div key={i} className="whitespace-pre"><span className="text-sky-300 font-semibold">{line.slice(0, 3)}</span>{line.slice(3).split('|').map((f, j) => <span key={j}>{j > 0 && <span className="text-white/60">|</span>}<Phi text={f} revealed={revealed} /></span>)}</div>)
              : p.kind === 'json' ? <JsonView text={p.body} revealed={revealed} /> : <Phi text={p.body || '(empty body)'} revealed={revealed} />}
          </pre>
        )}
      </div>
    </div>
  )
}
function PhiLight({ text, revealed }: { text: string; revealed: boolean }) {
  return <span className="[&_span]:bg-amber-50 [&_span]:text-amber-800"><Phi text={text} revealed={revealed} /></span>
}

function Hl7Segments({ raw, revealed }: { raw: string; revealed: boolean }) {
  const segs = useMemo(() => raw.split('\r').filter(Boolean).map((line) => { const parts = line.split('|'); return { name: parts[0], fields: parts.slice(1) } }), [raw])
  return (
    <div className="p-3 space-y-2 max-h-[460px] overflow-y-auto scroll-thin">
      {segs.map((s, i) => (
        <div key={i} className="rounded-lg bg-white/[0.04] ring-1 ring-white/10">
          <div className="flex items-center gap-2 px-3 py-1.5 border-b border-white/10"><span className="font-mono text-[12px] font-semibold text-sky-300">{s.name}</span><span className="text-[11.5px] text-white/50">{SEG_NAME[s.name] ?? 'Segment'}</span></div>
          <dl className="divide-y divide-white/5">
            {s.fields.map((f, j) => {
              const idx = s.name === 'MSH' ? j + 2 : j + 1
              if (!f) return null
              const key = `${s.name}-${idx}`
              return (
                <div key={j} className="grid grid-cols-[64px_1fr] sm:grid-cols-[64px_170px_1fr] gap-x-3 px-3 py-1 text-[12px]">
                  <dt className="font-mono text-white/60">{key}</dt>
                  <dd className="hidden sm:block text-white/55 truncate">{HL7_FIELDS[key] ?? ''}</dd>
                  <dd className="font-mono text-white/90 break-all col-span-1"><Phi text={f.replace(/\^/g, ' ^ ').replace(/~/g, '  ~  ')} revealed={revealed} /></dd>
                </div>
              )
            })}
          </dl>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
const REVEAL_REASONS = ['Troubleshooting a failed integration', 'Patient complaint or query', 'Data correction request from the source system', 'Legal or regulatory request']
function RevealModal({ open, onClose, ev, onDone }: { open: boolean; onClose: () => void; ev: LogEvent; onDone: (ref: string) => void }) {
  const toast = useToast()
  const [reason, setReason] = useState(REVEAL_REASONS[0])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const ok = note.trim().length >= 12
  const go = async () => {
    setBusy(true)
    const r = await revealPhi(ev, `${reason}: ${note.trim()}`)
    setBusy(false); onClose(); setNote('')
    onDone(r.ref)
    toast.info(`PHI revealed — recorded in the audit trail as ${r.ref}`)
  }
  return (
    <Modal open={open} onClose={onClose} title="Reveal protected health information" subtitle="Minimum-necessary access. Your name, reason and this event ID are written to the immutable audit trail."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={<Eye className="size-4" />} disabled={!ok} loading={busy} onClick={go}>Reveal for 5 minutes</Button></>}>
      <div className="space-y-4">
        <Field label="Reason"><Select value={reason} onChange={(e) => setReason(e.target.value)}>{REVEAL_REASONS.map((r) => <option key={r}>{r}</option>)}</Select></Field>
        <Field label="Justification" hint={ok ? 'Recorded verbatim' : `At least 12 characters (${note.trim().length}/12)`}>
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. INC-20417: LIS says the potassium result was sent with the wrong MRN; confirming PID-3" />
        </Field>
        <div className="rounded-xl bg-stone-50 px-4 py-3 text-[12.5px] text-muted space-y-1">
          <div>Event <code className="font-mono text-ink">{ev.id}</code> · {sourceLabel(ev.source)}</div>
          <div>PHI re-masks automatically after 5 minutes or when you close this event. Copies made while revealed are your responsibility under the hospital privacy policy.</div>
        </div>
      </div>
    </Modal>
  )
}

function ConfirmAction({ open, ev, mode, onClose, onDone }: { open: boolean; ev: LogEvent; mode: ActMode; onClose: () => void; onDone: (e: LogEvent) => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const title = mode === 'redeliver' ? 'Redeliver webhook' : mode === 'replay' ? 'Replay message' : 'Retry now'
  const body = ev.source === 'webhooks' ? <>The same payload is re-sent to <code className="font-mono break-all">{ev.d.endpoint}</code> with the original <code className="font-mono">soh-event-id</code>, so idempotent receivers de-duplicate it. Automatic retries for this event are cancelled.</>
    : ev.source === 'hl7' ? <>Message <code className="font-mono">{ev.d.controlId}</code> is re-processed through validation and mapping{ev.d.ack !== 'AA' ? ' using the current mapping rules' : ''}. Results already filed to the chart are not duplicated (matched on control ID + OBX set ID).</>
      : ev.source === 'payments' ? <>We query {ev.d.gateway}’s transaction lookup API for <code className="font-mono">{ev.d.merchantRef}</code> and re-verify the signature with the current secret. No charge is made.</>
        : <>The original request is re-sent with its idempotency key. If the provider already processed it, it returns the earlier result.</>
  const go = async () => {
    setBusy(true)
    const ne = await redeliver(ev, mode)
    setBusy(false)
    toast.success(`${title} succeeded — new event ${ne.id} (${fmtMs(ne.latency)}). Action recorded in the audit trail.`)
    onDone(ne)
  }
  return (
    <Modal open={open} onClose={onClose} size="sm" title={`${title}?`} subtitle={`${sourceLabel(ev.source)} · ${ev.id}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={<RotateCcw className="size-4" />} loading={busy} onClick={go}>{title}</Button></>}>
      <p className="text-[13.5px] text-ink/80 leading-relaxed">{body}</p>
    </Modal>
  )
}

export function IncidentModal({ open, onClose, ev, preset }: { open: boolean; onClose: () => void; ev: LogEvent | null; preset?: { title: string; detail: string } }) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [severity, setSeverity] = useState('SEV-3 — degraded, workaround exists')
  const [assignee, setAssignee] = useState('Hospital IT — integration on-call')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    setTitle(preset?.title ?? (ev?.errorText ? `${ev.errorText}` : ev ? `${sourceLabel(ev.source)}: ${stripPhi(ev.summary)}` : ''))
    setNotes(preset?.detail ?? (ev ? `Event ${ev.id}\nCorrelation ${ev.correlationId}\nTrace ${ev.traceId}` : ''))
  }, [open, ev, preset])
  const go = async () => {
    setBusy(true)
    const r = await createIncident(ev, { title, severity: severity.slice(0, 5), assignee, notes })
    setBusy(false); onClose()
    toast.success(`${r.id} created and assigned to ${assignee.split(' — ')[0]}. Linked events are attached.`)
  }
  return (
    <Modal open={open} onClose={onClose} title="Create incident ticket" subtitle="Opens a ticket in the hospital ITSM queue with the event, correlation chain and masked payloads attached."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={<Siren className="size-4" />} disabled={title.trim().length < 6} loading={busy} onClick={go}>Create ticket</Button></>}>
      <div className="space-y-4">
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Severity"><Select value={severity} onChange={(e) => setSeverity(e.target.value)}>{['SEV-1 — patient care impacted', 'SEV-2 — major degradation', 'SEV-3 — degraded, workaround exists', 'SEV-4 — minor / cosmetic'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
          <Field label="Assign to"><Select value={assignee} onChange={(e) => setAssignee(e.target.value)}>{['Hospital IT — integration on-call', 'Finance — payments desk', 'Second Option Health support', 'LIS vendor (LabTrak) support'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
        </div>
        <Field label="Notes" hint="PHI is never copied into tickets — payloads are attached masked."><Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} className="font-mono text-[12.5px]" /></Field>
      </div>
    </Modal>
  )
}
