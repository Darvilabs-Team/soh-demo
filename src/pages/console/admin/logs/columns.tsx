import type { ReactNode } from 'react'
import { CheckCircle2, CircleDashed, RotateCcw, ShieldAlert, ShieldCheck, XCircle } from '../../../../components/icons'
import { Badge, Confidence } from '../../../../components/ui'
import { sourceLabel, stripPhi, type LogEvent, type LogSource } from '../../../../lib/mock/logs'
import { ago, cn } from '../../../../lib/utils'
import { amount, fmtClock, fmtMs, LogStatusBadge, shortId, SourceGlyph, SubStatus } from './shared'

export interface ColCtx { onRedeliver: (e: LogEvent) => void; canAct: boolean }
type Col = { h: string; c: (e: LogEvent, x: ColCtx) => ReactNode; cls?: string }

const time: Col = { h: 'Time', c: (e) => <div className="whitespace-nowrap"><div className="text-[13px] font-medium tabular-nums">{fmtClock(e.at)}</div><div className="text-[11.5px] text-muted">{ago(e.at)}</div></div> }
const status: Col = { h: 'Status', c: (e) => <div className="flex flex-col items-start gap-1"><LogStatusBadge s={e.status} />{e.errorCode && <code className="text-[11px] text-rose-700 font-mono whitespace-nowrap">{e.errorCode}</code>}</div> }
const latency: Col = { h: 'Latency', c: (e) => <span className={cn('tabular-nums text-[13px] whitespace-nowrap', e.latency > 5000 ? 'text-rose-700 font-medium' : e.latency > 1500 ? 'text-amber-700' : 'text-ink/80')}>{fmtMs(e.latency)}</span> }
const corr: Col = { h: 'Correlation', c: (e) => <code className="font-mono text-[11.5px] text-muted whitespace-nowrap">{shortId(e.correlationId, 13)}</code> }
const mono = (s: string, cls = '') => <code className={cn('font-mono text-[12px] whitespace-nowrap', cls)}>{s}</code>
const tick = (ok: boolean | null, yes = 'Yes', no = 'No') => ok === null ? <span className="inline-flex items-center gap-1 text-[12.5px] text-muted"><CircleDashed className="size-3.5" />{no}</span> : ok ? <span className="inline-flex items-center gap-1 text-[12.5px] text-emerald-700 whitespace-nowrap"><CheckCircle2 className="size-3.5" />{yes}</span> : <span className="inline-flex items-center gap-1 text-[12.5px] text-rose-700 whitespace-nowrap"><XCircle className="size-3.5" />{no}</span>

const COLS: Record<LogSource | 'all', Col[]> = {
  all: [
    time,
    { h: 'Source', c: (e) => <div className="flex items-center gap-2 whitespace-nowrap"><SourceGlyph s={e.source} /><span className="text-[12.5px] text-muted">{sourceLabel(e.source)}</span></div> },
    { h: 'Event', c: (e) => <div className="text-[13px] font-medium min-w-[220px]">{stripPhi(e.summary)}</div> },
    status, latency, corr,
  ],
  api: [
    time,
    { h: 'Request', c: (e) => e.source === 'api' && <div className="flex items-center gap-2 min-w-[260px]"><Badge tone={e.d.method === 'GET' ? 'info' : e.d.method === 'DELETE' ? 'danger' : 'brand'} className="font-mono text-[11px]">{e.d.method}</Badge>{mono(stripPhi(e.d.path).split('?')[0], 'text-ink/80')}</div> },
    { h: 'Code', c: (e) => e.source === 'api' && <SubStatus v={String(e.d.code)} /> },
    latency,
    { h: 'Client app', c: (e) => e.source === 'api' && <span className="text-[13px] whitespace-nowrap">{e.d.client}</span> },
    { h: 'API key', c: (e) => e.source === 'api' && mono(e.d.keyName, 'text-muted') },
    { h: 'IP', c: (e) => e.source === 'api' && mono(e.d.ip, 'text-muted') },
  ],
  webhooks: [
    time,
    { h: 'Event type', c: (e) => e.source === 'webhooks' && mono(e.d.eventType, 'text-ink font-medium') },
    { h: 'Endpoint', c: (e) => e.source === 'webhooks' && <span className="text-[12.5px] text-muted font-mono whitespace-nowrap">{new URL(e.d.endpoint).host}<span className="text-muted/60">{new URL(e.d.endpoint).pathname.slice(0, 18)}…</span></span> },
    { h: 'Attempt', c: (e) => e.source === 'webhooks' && <div className="flex items-center gap-1.5 whitespace-nowrap"><span className="flex gap-0.5">{Array.from({ length: 5 }, (_, i) => <span key={i} className={cn('h-1.5 w-2.5 rounded-full', i < e.d.attempt ? (e.status === 'success' && i === e.d.attempt - 1 ? 'bg-emerald-500' : e.status === 'success' ? 'bg-amber-400' : 'bg-rose-400') : 'bg-stone-200')} />)}</span><span className="text-[12px] tabular-nums text-muted">{e.d.attempt} of 5</span></div> },
    { h: 'Response', c: (e) => e.source === 'webhooks' && <SubStatus v={e.d.code ? String(e.d.code) : 'timeout'} /> },
    { h: 'Next retry', c: (e) => e.source === 'webhooks' && (e.d.nextRetry ? <span className="text-[12.5px] text-amber-700 whitespace-nowrap">in {Math.max(1, Math.round((Date.parse(e.d.nextRetry) - Date.now()) / 60e3))} min</span> : <span className="text-muted">—</span>) },
    status,
    { h: '', c: (e, x) => x.canAct && e.source === 'webhooks' && <button type="button" onClick={(ev) => { ev.stopPropagation(); x.onRedeliver(e) }} className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[12px] font-medium text-brand hover:bg-brand-50 border border-brand-200 whitespace-nowrap cursor-pointer"><RotateCcw className="size-3.5" />Redeliver</button> },
  ],
  hl7: [
    time,
    { h: 'Message', c: (e) => e.source === 'hl7' && <div className="whitespace-nowrap"><div className="font-mono text-[12.5px] font-semibold">{e.d.messageType}</div><div className="text-[11.5px] text-muted">{e.d.standard}</div></div> },
    { h: 'System', c: (e) => e.source === 'hl7' && <span className="text-[13px] whitespace-nowrap">{e.d.direction === 'inbound' ? '← ' : '→ '}{e.d.system}</span> },
    { h: 'ACK', c: (e) => e.source === 'hl7' && (e.d.ack === '—' ? <span className="text-muted text-[12px]">HTTP</span> : <SubStatus v={e.d.ack} />) },
    { h: 'Control ID', c: (e) => e.source === 'hl7' && mono(e.d.controlId, 'text-muted') },
    latency, status,
  ],
  payments: [
    time,
    { h: 'Gateway', c: (e) => e.source === 'payments' && <span className="text-[13px] font-medium whitespace-nowrap">{e.d.gateway}</span> },
    { h: 'Transaction ID', c: (e) => e.source === 'payments' && mono(shortId(e.d.txnId, 14), 'text-muted') },
    { h: 'Merchant ref', c: (e) => e.source === 'payments' && mono(e.d.merchantRef) },
    { h: 'Amount', c: (e) => e.source === 'payments' && <span className="tabular-nums text-[13px] font-medium whitespace-nowrap">{amount(e.d.amount, e.d.currency)}</span> },
    { h: 'Payment', c: (e) => e.source === 'payments' && <SubStatus v={e.d.payStatus} /> },
    { h: 'Callback', c: (e) => e.source === 'payments' && tick(e.d.callback ? true : null, 'Received', 'Awaiting') },
    { h: 'Signature', c: (e) => e.source === 'payments' && (e.d.signature === 'n/a' ? <span className="text-muted text-[12px]">n/a</span> : e.d.signature === 'verified' ? <span className="inline-flex items-center gap-1 text-[12.5px] text-emerald-700"><ShieldCheck className="size-3.5" />Verified</span> : <span className="inline-flex items-center gap-1 text-[12.5px] text-rose-700"><ShieldAlert className="size-3.5" />Failed</span>) },
    { h: 'Reconciliation', c: (e) => e.source === 'payments' && <SubStatus v={e.d.recon} /> },
    status,
  ],
  messaging: [
    time,
    { h: 'Channel', c: (e) => e.source === 'messaging' && <div className="whitespace-nowrap"><div className="text-[13px] font-medium">{e.d.channel}</div><div className="text-[11.5px] text-muted">{e.d.provider}</div></div> },
    { h: 'Template', c: (e) => e.source === 'messaging' && mono(e.d.template, 'text-ink/80') },
    { h: 'Recipient', c: (e) => e.source === 'messaging' && mono(e.d.recipient, 'text-muted') },
    { h: 'Status', c: (e) => e.source === 'messaging' && <SubStatus v={e.d.msgStatus} /> },
    { h: 'DLR', c: (e) => e.source === 'messaging' && mono(e.d.dlr, e.status === 'failed' ? 'text-rose-700' : 'text-muted') },
    { h: 'Segments', c: (e) => e.source === 'messaging' && <span className="tabular-nums text-[13px]">{e.d.segments}</span> },
    { h: 'Cost', c: (e) => e.source === 'messaging' && <span className="tabular-nums text-[13px] whitespace-nowrap">Rs.&nbsp;{e.d.cost.toFixed(2)}</span> },
  ],
  nhid: [
    time,
    { h: 'Network', c: (e) => e.source === 'nhid' && <span className="text-[13px] whitespace-nowrap">{e.d.network}</span> },
    { h: 'Operation', c: (e) => e.source === 'nhid' && mono(e.d.operation) },
    { h: 'Consent artefact', c: (e) => e.source === 'nhid' && mono(shortId(e.d.artefactId, 13), 'text-muted') },
    { h: 'HIP → HIU', c: (e) => e.source === 'nhid' && <span className="text-[12.5px] whitespace-nowrap">{e.d.hip} <span className="text-muted">→ HIU</span></span> },
    { h: 'Purpose', c: (e) => e.source === 'nhid' && <span className="text-[12.5px] text-muted whitespace-nowrap">{e.d.purpose}</span> },
    { h: 'Consent', c: (e) => e.source === 'nhid' && <SubStatus v={e.d.consentStatus.toLowerCase()} /> },
    latency,
  ],
  devices: [
    time,
    { h: 'Source', c: (e) => e.source === 'devices' && <div className="whitespace-nowrap"><div className="text-[13px] font-medium">{e.d.vendor}</div><div className="text-[11.5px] text-muted">{e.d.dataType}</div></div> },
    { h: 'Received', c: (e) => e.source === 'devices' && <span className="tabular-nums text-[13px]">{e.d.received}</span> },
    { h: 'Rejected', c: (e) => e.source === 'devices' && (e.d.rejected || e.d.rejectReason ? <div className="min-w-[180px]"><span className="tabular-nums text-[13px] text-rose-700 font-medium">{e.d.rejected}</span> <span className="text-[12px] text-muted">{e.d.rejectReason}</span></div> : <span className="text-muted">0</span>) },
    { h: 'Sync lag', c: (e) => e.source === 'devices' && <span className="text-[13px] text-muted whitespace-nowrap">{e.d.syncLag}</span> },
    latency, status,
  ],
  ai: [
    time,
    { h: 'Feature', c: (e) => e.source === 'ai' && <span className="text-[13px] font-medium whitespace-nowrap">{e.d.feature}</span> },
    { h: 'Model', c: (e) => e.source === 'ai' && mono(e.d.version, 'text-muted') },
    latency,
    { h: 'Tokens in / out', c: (e) => e.source === 'ai' && <span className="tabular-nums text-[12.5px] text-muted whitespace-nowrap">{e.d.tokensIn ? `${e.d.tokensIn.toLocaleString()} / ${e.d.tokensOut.toLocaleString()}` : 'tabular model'}</span> },
    { h: 'Confidence', c: (e) => e.source === 'ai' && <Confidence value={e.d.confidence} /> },
    { h: 'Clinician outcome', c: (e) => e.source === 'ai' && <SubStatus v={e.d.outcome} /> },
    { h: 'Content', c: () => <Badge tone="neutral">Redacted</Badge> },
  ],
  telephony: [
    time,
    { h: 'Call', c: (e) => e.source === 'telephony' && <div className="whitespace-nowrap"><div className="text-[13px] font-medium">{e.d.direction === 'inbound' ? '↙ Inbound' : '↗ Outbound'} · {mono(e.d.caller, 'text-muted')}</div><div className="text-[11.5px] text-muted">DID {e.d.did}</div></div> },
    { h: 'IVR path', c: (e) => e.source === 'telephony' && <span className="text-[12.5px] text-muted whitespace-nowrap">{e.d.ivrPath}</span> },
    { h: 'Queue · wait', c: (e) => e.source === 'telephony' && <div className="whitespace-nowrap"><div className="text-[13px]">{e.d.queue}</div><div className={cn('text-[11.5px] tabular-nums', e.d.wait > 90 ? 'text-rose-700' : e.d.wait > 45 ? 'text-amber-700' : 'text-muted')}>{e.d.wait}s wait</div></div> },
    { h: 'Agent · talk', c: (e) => e.source === 'telephony' && (e.d.agent ? <div className="whitespace-nowrap"><div className="text-[13px]">{e.d.agent}</div><div className="text-[11.5px] text-muted tabular-nums">{Math.floor(e.d.talk / 60)}m {String(e.d.talk % 60).padStart(2, '0')}s</div></div> : <span className="text-muted">—</span>) },
    { h: 'Disposition', c: (e) => e.source === 'telephony' && <span className="text-[12.5px] whitespace-nowrap">{e.d.disposition}</span> },
    { h: 'SIP', c: (e) => e.source === 'telephony' && <SubStatus v={`${e.d.sip}`} /> },
    { h: 'MOS', c: (e) => e.source === 'telephony' && (e.d.mos ? <span className={cn('tabular-nums text-[13px] font-medium', e.d.mos < 3 ? 'text-rose-700' : e.d.mos < 3.6 ? 'text-amber-700' : 'text-emerald-700')}>{e.d.mos.toFixed(1)}</span> : <span className="text-muted">—</span>) },
    { h: 'Carrier', c: (e) => e.source === 'telephony' && <span className="text-[12.5px] text-muted whitespace-nowrap">{e.d.carrier}</span> },
    { h: 'Recording', c: (e) => e.source === 'telephony' && (e.d.recordingId ? mono(e.d.recordingId, 'text-muted') : <span className="text-muted">—</span>) },
  ],
}
export const hospitalCol = (name: (id: string) => string): Col => ({ h: 'Hospital', c: (e) => <span className="text-[12.5px] whitespace-nowrap">{name(e.tenant)}</span> })
export const columnsFor = (s: LogSource | 'all', hospital?: Col) => (hospital ? [COLS[s][0], hospital, ...COLS[s].slice(1)] : COLS[s])
