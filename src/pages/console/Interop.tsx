import { useEffect, useState, type ReactNode } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  ArrowDownLeft, ArrowUpRight, BadgeCheck, Check, CheckCircle2, Clock, Download, FileLock2, FileText, Globe2, KeyRound, Link2, Loader2, Lock, Network,
  RefreshCw, Search, Send, ShieldCheck, Upload, X,
} from '../../components/icons'
import {
  Avatar, Badge, Button, Card, CardHeader, Checkbox, EmptyState, Field, Input, Modal, PageHeader, Select, Skeleton, SkeletonRows, Stat,
  StatusBadge, Table, Tabs, Td,
} from '../../components/ui'
import { useConsents } from '../../lib/mock/access'
import { api } from '../../lib/api'
import { DOCUMENTS, PATIENTS } from '../../lib/data'
import { useCareScope } from '../../lib/careScope'
import { useAction, useAsync, useSession, useToast } from '../../lib/hooks'
import { ago, cn, fmtDate, sleep } from '../../lib/utils'
import { DATA_TYPES, EXTERNAL_FACILITIES, PURPOSES, decideConsent, interopOverview, recordExchange, type Consent, type ExchangeLog } from '../../lib/mock/care'

const patientOf = (id: string) => PATIENTS.find((p) => p.id === id) ?? PATIENTS[0]
const linked = PATIENTS.filter((p) => p.nhid)

export default function Interop() {
  const { role } = useSession()
  const toast = useToast()
  const ov = useAsync(() => interopOverview(), [])
  const [tab, setTab] = useState<'incoming' | 'outgoing' | 'all'>('incoming')
  const [deciding, setDeciding] = useState<string | null>(null)
  const [reqOpen, setReqOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [testing, setTesting] = useState(false)
  const [verifying, setVerifying] = useState(false)

  const d = ov.data
  // A doctor sees Health ID exchanges only for patients under their care.
  const care = useCareScope()
  const scopedConsents = (d?.consents ?? []).filter((c) => care.canSee(c.patientId))
  const consents = scopedConsents.filter((c) => tab === 'all' || c.direction === tab)
  const pending = scopedConsents.filter((c) => c.status === 'requested').length
  const addLog = (log: ExchangeLog, consent?: Consent) => ov.setData((x) => (x ? { ...x, log: [log, ...x.log], consents: consent ? [consent, ...x.consents] : x.consents, recordsMonth: x.recordsMonth + log.records } : x))

  const decide = async (c: Consent, decision: 'granted' | 'denied') => {
    setDeciding(c.id + decision)
    const r = await decideConsent(c.id, decision)
    ov.setData((x) => (x ? { ...x, consents: x.consents.map((y) => (y.id === c.id ? r.consent : y)), log: [r.log, ...x.log] } : x))
    setDeciding(null)
    toast.success(decision === 'granted' ? `Consent ${c.id} approved · ${c.dataTypes.length} data types shared with ${c.facility}` : `Consent ${c.id} denied · ${c.facility} notified`)
  }

  return (
    <div>
      <PageHeader
        eyebrow="Interoperability"
        title="National Health ID exchange"
        subtitle="Consent-driven record exchange with hospitals, labs and clinics across the national network — FHIR R4, end-to-end encrypted, fully audited."
        actions={
          <>
            <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => setShareOpen(true)}>Share records</Button>
            <Button icon={<Download className="size-4" />} onClick={() => setReqOpen(true)}>Request records</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6 animate-fade-up">
        {!d ? Array.from({ length: 4 }).map((_, i) => <Card key={i} className="p-5"><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-16 mt-3" /><Skeleton className="h-3 w-28 mt-3" /></Card>) : (
          <>
            <Stat label="Patients linked to Health ID" value={`${Math.round(d.linkedPct * 100)}%`} icon={<Link2 />} delta={{ value: '2.4 pts', up: true }} hint={`${d.linked.toLocaleString('en-IN')} patients`} />
            <Stat label="Records exchanged · month" value={d.recordsMonth.toLocaleString('en-IN')} icon={<Network />} tone="success" delta={{ value: '18%', up: true }} hint="in & out" />
            <Stat label="Consent requests pending" value={pending} icon={<Clock />} tone="warning" hint={pending ? 'incoming awaiting review' : 'all reviewed'} />
            <Stat label="Avg exchange time" value={d.avgExchange} icon={<RefreshCw />} tone="ai" hint="consent → records delivered" />
          </>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3 mb-6">
        {/* Gateway */}
        <div className="rounded-2xl bg-panel text-white p-6 relative overflow-hidden grain animate-fade-up shadow-card">
          <div className="absolute -right-20 -top-20 size-64 rounded-full bg-brand/30 blur-3xl pointer-events-none" />
          <div className="relative">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-white/50">Gateway</span>
              <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-emerald-300">
                <span className="relative flex size-2"><span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 animate-ping" /><span className="relative inline-flex size-2 rounded-full bg-emerald-400" /></span>
                Connected
              </span>
            </div>
            <div className="mt-4 font-display text-[24px] leading-tight font-semibold">NHID / ABDM gateway</div>
            <div className="text-[13px] text-white/60 mt-1">{d?.gateway.env ?? 'Production'}</div>
            <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-4 text-[13px]">
              <div><dt className="text-white/60 text-[12px]">Last sync</dt><dd className="font-medium mt-0.5">{d ? ago(d.gateway.lastSync) : '—'}</dd></div>
              <div><dt className="text-white/60 text-[12px]">Uptime · 30d</dt><dd className="font-medium mt-0.5 tabular-nums">{d?.gateway.uptime ?? '—'}</dd></div>
              <div><dt className="text-white/60 text-[12px]">HIP ID</dt><dd className="font-mono text-[12px] mt-0.5">{d?.gateway.hipId ?? '—'}</dd></div>
              <div><dt className="text-white/60 text-[12px]">HIU ID</dt><dd className="font-mono text-[12px] mt-0.5">{d?.gateway.hiuId ?? '—'}</dd></div>
            </dl>
            <div className="mt-5 rounded-xl bg-white/[0.06] ring-1 ring-white/10 p-3 flex items-center gap-3">
              <KeyRound className="size-4 text-emerald-300 shrink-0" />
              <div className="text-[12.5px] min-w-0">
                <div className="font-medium">Certificate valid</div>
                <div className="text-white/55 truncate">X.509 · RSA-4096 · expires {d ? fmtDate(d.gateway.certExpires) : '—'}</div>
              </div>
            </div>
            <Button variant="secondary" size="sm" className="mt-5 bg-white/10 text-white border-white/15 hover:bg-white/15 hover:border-white/25" loading={testing} icon={<RefreshCw className="size-3.5" />} onClick={async () => { setTesting(true); await sleep(1400); setTesting(false); toast.success('Gateway handshake OK · 182 ms round-trip · certificate chain verified') }}>Test connection</Button>
          </div>
        </div>

        {/* Volume */}
        <Card className="lg:col-span-2 animate-fade-up">
          <CardHeader title="Exchange volume" subtitle="Records pulled in vs. shared out · last 12 weeks" action={<div className="flex items-center gap-4 text-[12px] text-muted"><span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-brand" />Inbound</span><span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#6d5dfc]" />Outbound</span></div>} />
          <div className="h-[260px] px-2 pb-4">
            {!d ? <Skeleton className="h-full mx-3 rounded-xl" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={d.trend} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="inb" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--brand)" stopOpacity={0.2} /><stop offset="100%" stopColor="var(--brand)" stopOpacity={0} /></linearGradient>
                    <linearGradient id="outb" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6d5dfc" stopOpacity={0.16} /><stop offset="100%" stopColor="#6d5dfc" stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
                  <XAxis dataKey="w" tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} width={44} />
                  <Tooltip content={<VolTip />} cursor={{ stroke: 'var(--chart-ref)', strokeDasharray: '3 3' }} />
                  <Area type="monotone" dataKey="inbound" stroke="var(--brand)" strokeWidth={2} fill="url(#inb)" />
                  <Area type="monotone" dataKey="outbound" stroke="#6d5dfc" strokeWidth={2} fill="url(#outb)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      {/* Consents */}
      <Card className="mb-6 animate-fade-up">
        <CardHeader icon={<FileLock2 />} title="Consent requests" subtitle="Patient-approved, purpose-bound and time-limited access to health records" action={pending > 0 && <Badge tone="warning" dot>{pending} pending</Badge>} />
        <Tabs className="px-3" value={tab} onChange={setTab} tabs={[
          { id: 'incoming', label: 'Incoming', count: scopedConsents.filter((c) => c.direction === 'incoming').length },
          { id: 'outgoing', label: 'Outgoing', count: scopedConsents.filter((c) => c.direction === 'outgoing').length },
          { id: 'all', label: 'All' },
        ]} />
        {!d ? <SkeletonRows rows={4} /> : consents.length === 0 ? <EmptyState icon={<FileLock2 />} title="No consent requests" /> : (
          <Table head={['Consent', 'Patient', 'Facility · purpose', 'Data types', 'Validity', 'Status', '']}>
            {consents.map((c) => {
              const p = patientOf(c.patientId)
              return (
                <tr key={c.id} className="hover:bg-stone-50/60">
                  <Td>
                    <div className="flex items-center gap-2 whitespace-nowrap">
                      <span className={cn('size-7 rounded-lg grid place-items-center', c.direction === 'incoming' ? 'bg-sky-50 text-sky-600' : 'bg-ai-50 text-ai')}>{c.direction === 'incoming' ? <ArrowDownLeft className="size-3.5" /> : <ArrowUpRight className="size-3.5" />}</span>
                      <div><div className="font-mono text-[12.5px] font-medium">{c.id}</div><div className="text-[11.5px] text-muted">{ago(c.created)}</div></div>
                    </div>
                  </Td>
                  <Td><div className="flex items-center gap-2.5 min-w-[170px]"><Avatar name={p.name} size={28} /><div><div className="font-medium text-[13.5px]">{p.name}</div><div className="text-[11.5px] text-muted font-mono">{p.nhid ?? '—'}</div></div></div></Td>
                  <Td><div className="min-w-[180px]"><div className="text-[13.5px]">{c.facility}</div><div className="text-[12px] text-muted">{c.purpose}</div></div></Td>
                  <Td><div className="flex flex-wrap gap-1 min-w-[180px] max-w-[260px]">{c.dataTypes.map((t) => <span key={t} className="px-1.5 py-0.5 rounded-md bg-stone-100 text-[11.5px] whitespace-nowrap">{t}</span>)}</div></Td>
                  <Td className="whitespace-nowrap text-[12.5px]"><div>{fmtDate(c.from, { month: 'short', year: 'numeric' })} – {fmtDate(c.to, { month: 'short', year: 'numeric' })}</div><div className="text-muted text-[11.5px]">{new Date(c.expires) < new Date() ? 'Access expired' : `Access until ${fmtDate(c.expires, { day: 'numeric', month: 'short' })}`}</div></Td>
                  <Td><StatusBadge status={c.status === 'granted' ? 'accepted' : c.status === 'denied' ? 'rejected' : c.status} /></Td>
                  <Td>
                    {c.direction === 'incoming' && c.status === 'requested' ? (
                      <div className="flex gap-1.5 justify-end">
                        <Button size="sm" variant="ghost" loading={deciding === c.id + 'denied'} disabled={!!deciding} icon={<X className="size-3.5" />} onClick={() => decide(c, 'denied')}>Deny</Button>
                        <Button size="sm" loading={deciding === c.id + 'granted'} disabled={!!deciding} icon={<Check className="size-3.5" />} onClick={() => decide(c, 'granted')}>Approve</Button>
                      </div>
                    ) : c.direction === 'outgoing' && c.status === 'requested' ? <span className="text-[12px] text-muted whitespace-nowrap">Awaiting patient</span> : null}
                  </Td>
                </tr>
              )
            })}
          </Table>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Audit */}
        <Card className="lg:col-span-2 animate-fade-up">
          <CardHeader icon={<Lock />} title="Exchange audit trail" subtitle="Append-only, hash-chained log of every consent and record movement" action={<Button size="sm" variant="secondary" loading={verifying} icon={<ShieldCheck className="size-3.5" />} onClick={async () => { setVerifying(true); await sleep(1500); setVerifying(false); toast.success(`Chain verified · ${d?.log.length ?? 0} blocks intact · no tampering detected`) }}>Verify chain</Button>} />
          {!d ? <SkeletonRows rows={5} /> : (
            <ol className="px-5 pb-5">
              {d.log.map((l, i) => (
                <li key={l.id} className="relative pl-10 pb-4 last:pb-0">
                  {i < d.log.length - 1 && <span className="absolute left-[15px] top-8 bottom-0 w-px bg-line" />}
                  <span className={cn('absolute left-0 top-0 size-8 rounded-full grid place-items-center ring-4 ring-surface', l.direction === 'in' ? 'bg-sky-50 text-sky-600' : l.direction === 'out' ? 'bg-ai-50 text-ai' : 'bg-stone-100 text-stone-600')}>
                    {l.direction === 'in' ? <ArrowDownLeft className="size-3.5" /> : l.direction === 'out' ? <ArrowUpRight className="size-3.5" /> : <FileLock2 className="size-3.5" />}
                  </span>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1 sm:gap-4">
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium">{l.event}</div>
                      <div className="text-[12px] text-muted">{l.actor} · {l.facility}</div>
                    </div>
                    <span className="text-[12px] text-muted whitespace-nowrap tabular-nums">{fmtDate(l.at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
                  </div>
                  <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-stone-50 ring-1 ring-inset ring-line px-2 py-0.5 font-mono text-[11px] text-ink/70" title={l.hash}>
                    <Link2 className="size-3" /> sha256:{l.hash.slice(0, 10)}…{l.hash.slice(-6)}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>

        {/* Compliance */}
        <Card className="animate-fade-up self-start">
          <CardHeader icon={<BadgeCheck />} title="Compliance" subtitle="Certifications & standards in force" />
          <ul className="px-5 pb-5 space-y-2.5">
            {([
              ['NHID / ABDM M1–M3 certified', 'Milestones: Health ID, HIP, HIU', <Network />],
              ['HL7 FHIR R4', 'NRCeS profiles · bundles signed', <FileText />],
              ['Consent manager', 'Purpose-bound, time-limited, revocable', <FileLock2 />],
              ['End-to-end encryption', 'ECDH Curve25519 · AES-256-GCM', <Lock />],
              ['ISO 27001 · SOC 2 Type II', 'Audited annually', <ShieldCheck />],
              ['Data localisation', 'Records stored in-region (NP / IN)', <Globe2 />],
            ] as [string, string, ReactNode][]).map(([t, s, i]) => (
              <li key={t} className="flex items-start gap-3 rounded-xl border border-line p-3">
                <span className="size-8 rounded-lg bg-emerald-50 text-emerald-600 grid place-items-center shrink-0 [&>svg]:size-4">{i}</span>
                <div className="min-w-0 flex-1"><div className="text-[13.5px] font-medium">{t}</div><div className="text-[12px] text-muted">{s}</div></div>
                <CheckCircle2 className="size-4 text-emerald-500 shrink-0 mt-0.5" />
              </li>
            ))}
          </ul>
          {role === 'admin' && <div className="px-5 py-3 border-t border-line text-[12px] text-muted">Next external audit scheduled {fmtDate(new Date(Date.now() + 64 * 864e5).toISOString())}</div>}
        </Card>
      </div>

      <RequestModal open={reqOpen} onClose={() => setReqOpen(false)} onDone={addLog} />
      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} onDone={addLog} />
    </div>
  )
}

function VolTip({ active, payload, label }: { active?: boolean; payload?: { dataKey: string; value: number }[]; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl bg-surface border border-line shadow-pop px-3 py-2 text-[12.5px] space-y-0.5">
      <div className="text-muted">Week {label?.slice(1)}</div>
      {payload.map((p) => <div key={p.dataKey} className="flex items-center justify-between gap-4"><span className="capitalize">{p.dataKey}</span><b className="tabular-nums">{p.value.toLocaleString('en-IN')}</b></div>)}
    </div>
  )
}

// ---------------------------------------------------------------- request records
const STEPS = ['Discovering facilities', 'Requesting consent', 'Patient approved', 'Fetching 11 records']
const RECEIVED = [
  ['Discharge summary', 'Grande International Hospital', '12 Mar 2025'], ['OP consult note — Cardiology', 'Grande International Hospital', '02 Feb 2025'],
  ['Lipid profile', 'Precision Labs', '18 Jan 2025'], ['HbA1c', 'Precision Labs', '18 Jan 2025'], ['Echocardiogram report', 'Grande International Hospital', '11 Jan 2025'],
  ['Prescription', 'Grande International Hospital', '11 Jan 2025'], ['Chest X-ray report', 'City Imaging Centre', '28 Dec 2024'], ['Renal function panel', 'Precision Labs', '20 Dec 2024'],
  ['Immunization record', 'Ward 6 Health Post', '04 Nov 2024'], ['ECG report', 'Grande International Hospital', '30 Oct 2024'], ['OP consult note — Endocrinology', 'Tribhuvan University Teaching Hospital', '14 Sep 2024'],
]

function RequestModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (l: ExchangeLog, c?: Consent) => void }) {
  const toast = useToast()
  const care = useCareScope()
  const [pid, setPid] = useState('u1')
  const [nhid, setNhid] = useState(patientOf('u1').nhid ?? '')
  const [facility, setFacility] = useState('All linked facilities')
  const [types, setTypes] = useState<string[]>(['OP consult notes', 'Prescriptions', 'Lab reports', 'Discharge summary'])
  const [purpose, setPurpose] = useState(PURPOSES[0])
  const [from, setFrom] = useState(new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10))
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10))
  const [step, setStep] = useState(-1)
  const [facilities, setFacilities] = useState(0)
  useEffect(() => { if (!open) setStep(-1) }, [open])
  const running = step >= 0 && step < STEPS.length
  const done = step >= STEPS.length
  const p = patientOf(pid)

  const start = async () => {
    setStep(0)
    const r = await api.linkNhid(pid, nhid)
    setFacilities(r.facilitiesFound)
    setStep(1); await sleep(1300)
    setStep(2); await sleep(1000)
    setStep(3)
    await api.nhidShare(pid, types, facility)
    await sleep(500)
    const res = await recordExchange(
      { event: `Pulled ${r.records} records after patient approval`, actor: 'You', facility: facility === 'All linked facilities' ? `${r.facilitiesFound} facilities` : facility, records: r.records, direction: 'in' },
      { direction: 'outgoing', patientId: pid, facility: facility === 'All linked facilities' ? 'Grande International Hospital' : facility, purpose, dataTypes: types, from: new Date(from).toISOString(), to: new Date(to).toISOString(), expires: new Date(Date.now() + 30 * 864e5).toISOString(), status: 'granted' },
    )
    onDone(res.log, res.consent)
    setStep(STEPS.length)
    toast.success(`${r.records} records received for ${p.name} · added to chart`)
  }

  return (
    <Modal
      open={open}
      onClose={() => !running && onClose()}
      size="lg"
      title="Request records"
      subtitle="Pull a patient's records from other facilities via their National Health ID. The patient approves on their phone."
      footer={done ? <Button onClick={onClose}>Done</Button> : <><Button variant="ghost" disabled={running} onClick={onClose}>Cancel</Button><Button loading={running} disabled={!nhid || !types.length} icon={<Send className="size-4" />} onClick={start}>{running ? 'Requesting…' : 'Send request'}</Button></>}
    >
      {step < 0 ? (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Patient"><Select value={pid} onChange={(e) => { setPid(e.target.value); setNhid(patientOf(e.target.value).nhid ?? '') }}>{PATIENTS.filter((x) => care.canSee(x.id)).map((x) => <option key={x.id} value={x.id}>{x.name} · {x.mrn}</option>)}</Select></Field>
            <Field label="Health ID" hint={p.nhid ? 'Linked & verified' : 'Enter the patient\'s 14-digit Health ID'}><Input icon={<Search />} value={nhid} onChange={(e) => setNhid(e.target.value)} placeholder="91-XXXX-XXXX-XXXX" className="font-mono" /></Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Facility"><Select value={facility} onChange={(e) => setFacility(e.target.value)}><option>All linked facilities</option>{EXTERNAL_FACILITIES.map((f) => <option key={f}>{f}</option>)}</Select></Field>
            <Field label="Purpose"><Select value={purpose} onChange={(e) => setPurpose(e.target.value)}>{PURPOSES.map((x) => <option key={x}>{x}</option>)}</Select></Field>
          </div>
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-2">Data types</div>
            <div className="grid sm:grid-cols-2 gap-2 rounded-2xl border border-line p-3">
              {DATA_TYPES.map((t) => <Checkbox key={t} label={t} checked={types.includes(t)} onChange={(v) => setTypes((x) => (v ? [...x, t] : x.filter((y) => y !== t)))} />)}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Records from"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="Records to"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
        </div>
      ) : (
        <div>
          <div className="rounded-2xl border border-line p-4 flex items-center gap-3 mb-5">
            <Avatar name={p.name} size={40} />
            <div className="min-w-0"><div className="font-medium">{p.name}</div><div className="text-[12.5px] text-muted font-mono">{nhid}</div></div>
            <Badge tone="brand" className="ml-auto">{purpose}</Badge>
          </div>
          <ol className="space-y-0">
            {STEPS.map((s, i) => {
              const state = i < step ? 'done' : i === step ? 'active' : 'todo'
              return (
                <li key={s} className="relative pl-11 pb-5 last:pb-0">
                  {i < STEPS.length - 1 && <span className={cn('absolute left-[15px] top-8 bottom-0 w-0.5 transition-colors duration-500', i < step ? 'bg-brand' : 'bg-stone-200')} />}
                  <span className={cn('absolute left-0 top-0 size-8 rounded-full grid place-items-center transition-all duration-300', state === 'done' ? 'bg-brand text-white' : state === 'active' ? 'bg-brand-50 text-brand ring-2 ring-brand' : 'bg-stone-100 text-stone-400')}>
                    {state === 'done' ? <Check className="size-4" /> : state === 'active' ? <Loader2 className="size-4 animate-spin" /> : <span className="text-[12px] font-semibold">{i + 1}</span>}
                  </span>
                  <div className={cn('pt-1 text-[14px]', state === 'todo' ? 'text-muted' : 'font-medium')}>{s}{state === 'active' && '…'}</div>
                  <div className="text-[12.5px] text-muted mt-0.5">
                    {i === 0 && (state === 'todo' ? 'Querying the national registry' : state === 'active' ? 'Querying the national registry for linked care contexts' : `${facilities} facilities with linked records found`)}
                    {i === 1 && (state === 'done' || state === 'active' ? `Consent artefact sent to ${p.name.split(' ')[0]}'s Health ID app` : 'Patient receives a push notification')}
                    {i === 2 && (state === 'done' ? `Approved for ${types.length} data types · valid 30 days` : 'Waiting for the patient to approve')}
                    {i === 3 && (state === 'done' ? 'Decrypted, verified and filed to the chart' : 'Encrypted FHIR bundles over the gateway')}
                  </div>
                </li>
              )
            })}
          </ol>
          {done && (
            <div className="mt-6 animate-fade-up">
              <div className="flex items-center gap-2 mb-2"><CheckCircle2 className="size-4 text-emerald-600" /><span className="text-[14px] font-semibold">11 records received</span></div>
              <ul className="rounded-2xl border border-line divide-y divide-line max-h-64 overflow-y-auto scroll-thin">
                {RECEIVED.map(([n, f, dt]) => (
                  <li key={n} className="flex items-center gap-3 px-4 py-2.5">
                    <FileText className="size-4 text-brand shrink-0" />
                    <div className="min-w-0 flex-1"><div className="text-[13px] font-medium truncate">{n}</div><div className="text-[11.5px] text-muted truncate">{f}</div></div>
                    <span className="text-[11.5px] text-muted tabular-nums whitespace-nowrap">{dt}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------- share records
function ShareModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (l: ExchangeLog, c?: Consent) => void }) {
  const care = useCareScope()
  const [pid, setPid] = useState(linked[0].id)
  const [facility, setFacility] = useState(EXTERNAL_FACILITIES[0])
  const [purpose, setPurpose] = useState(PURPOSES[1])
  const [days, setDays] = useState('30')
  const docs = [...DOCUMENTS.map((x) => x.name), 'Latest prescription (FHIR)', 'Lab results — last 90 days', 'Problem list & allergies']
  const [items, setItems] = useState<string[]>(docs.slice(0, 3))
  const [result, setResult] = useState<string | null>(null)
  useEffect(() => { if (!open) setResult(null) }, [open])
  const [run, pending] = useAction((p: string, i: string[], f: string) => api.nhidShare(p, i, f), { success: (r) => `Records shared · consent ${r.consentId}` })
  const p = patientOf(pid)
  const nhidConsent = useConsents(pid).state.nhid
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Share records"
      subtitle="Push records to another facility under the patient's consent. Access expires automatically."
      footer={result ? <Button onClick={onClose}>Done</Button> : <><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} disabled={!items.length || !nhidConsent.granted} icon={<Upload className="size-4" />} onClick={async () => {
        const r = await run(pid, items, facility)
        const res = await recordExchange(
          { event: `Pushed ${items.length} records (FHIR R4 bundle)`, actor: 'You', facility, records: items.length, direction: 'out' },
          { direction: 'outgoing', patientId: pid, facility, purpose, dataTypes: items.slice(0, 4), from: new Date(Date.now() - 365 * 864e5).toISOString(), to: new Date().toISOString(), expires: new Date(Date.now() + Number(days) * 864e5).toISOString(), status: 'granted' },
        )
        onDone(res.log, res.consent ? { ...res.consent, id: r.consentId } : undefined)
        setResult(r.consentId)
      }}>Share {items.length} record{items.length === 1 ? '' : 's'}</Button></>}
    >
      {result ? (
        <div className="text-center py-6 animate-fade-up">
          <div className="mx-auto size-14 rounded-2xl bg-emerald-50 text-emerald-600 grid place-items-center"><CheckCircle2 className="size-7" /></div>
          <h3 className="mt-4 text-lg font-semibold">Records shared securely</h3>
          <p className="text-sm text-muted mt-1">{items.length} records sent to {facility} for {p.name}. Access expires in {days} days.</p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-stone-50 ring-1 ring-line px-3 py-2 font-mono text-[13px]"><FileLock2 className="size-4 text-brand" /> {result}</div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Patient" hint={p.nhid ? `Health ID ${p.nhid}` : undefined}><Select value={pid} onChange={(e) => setPid(e.target.value)}>{linked.filter((x) => care.canSee(x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
            <Field label="Recipient facility"><Select value={facility} onChange={(e) => setFacility(e.target.value)}>{EXTERNAL_FACILITIES.map((f) => <option key={f}>{f}</option>)}</Select></Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Purpose"><Select value={purpose} onChange={(e) => setPurpose(e.target.value)}>{PURPOSES.map((x) => <option key={x}>{x}</option>)}</Select></Field>
            <Field label="Access valid for"><Select value={days} onChange={(e) => setDays(e.target.value)}>{['7', '14', '30', '90'].map((x) => <option key={x} value={x}>{x} days</option>)}</Select></Field>
          </div>
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-2">Records</div>
            <div className="rounded-2xl border border-line divide-y divide-line">
              {docs.map((x) => (
                <div key={x} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <Checkbox label={x} checked={items.includes(x)} onChange={(v) => setItems((s) => (v ? [...s, x] : s.filter((y) => y !== x)))} />
                  <FileText className="size-4 text-stone-400" />
                </div>
              ))}
            </div>
          </div>
          {!nhidConsent.granted && <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-[12.5px] text-amber-900 flex gap-2"><Lock className="size-4 shrink-0 mt-px" /><span>{p.name.split(' ')[0]} has not agreed to sharing through the National Health ID ({nhidConsent.by}, {new Date(nhidConsent.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}). Records can’t be pushed until they give consent in the patient app or at the desk.</span></div>}
          <div className="flex items-center gap-2 text-[12.5px] text-muted"><Lock className="size-3.5" /> Encrypted end-to-end · {p.name.split(' ')[0]} is notified and can revoke access at any time.</div>
        </div>
      )}
    </Modal>
  )
}
