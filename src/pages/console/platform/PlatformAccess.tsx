import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Ban, CheckCircle2, Clock, Download, Eye, Fingerprint, KeyRound, MonitorPlay, Plus, Search, Send, ShieldAlert, ShieldCheck, Timer, UserPlus, Users, Video, XCircle } from '../../../components/icons'
import { Avatar, Badge, Button, Card, CardHeader, Checkbox, EmptyState, Field, Input, Modal, PageHeader, Segmented, Select, Skeleton, Stat, Table, Tabs, Td, Textarea } from '../../../components/ui'
import { OPERATOR, ROLE_USER, VENDOR, useAsync, useSession, useToast } from '../../../lib/hooks'
import { ago, cn, fmtDate, fmtTime } from '../../../lib/utils'
import * as P from '../../../lib/mock/platform'
import { NoPhiNote, TenantCell, TypedConfirm, downloadCsv, mmss, useNow } from './kit'
import { useExitValue } from '../../../components/motion'

type Tab = 'requests' | 'audit' | 'staff'
const SCOPE: Record<P.Scope, { label: string; desc: string; tone: 'neutral' | 'warning' | 'danger' }> = {
  config: { label: 'Configuration only', desc: 'Settings, templates, integrations, users. No patient records are visible.', tone: 'neutral' },
  'phi-read': { label: 'Read patient data', desc: 'Read-only view of specific records named in the ticket. Second approver required; max 2 h.', tone: 'warning' },
  full: { label: 'Full (read + write)', desc: 'Can change records. Only for data-repair tickets with hospital CMIO sign-off; max 1 h.', tone: 'danger' },
}
const statusTone = (s: P.Grant['status']) => ({ pending: 'warning', approved: 'info', active: 'success', expired: 'neutral', denied: 'danger', revoked: 'danger' } as const)[s]
const orgBadge = (o: P.Org) => <Badge tone={o === 'Arclight' ? 'dark' : 'brand'}>{o === 'Arclight' ? VENDOR.short : OPERATOR.short}</Badge>

export default function PlatformAccess() {
  const { role } = useSession()
  const operator = role === 'operator'
  const me = ROLE_USER[role ?? 'superadmin']
  const myOrg: P.Org = operator ? 'SOH' : 'Arclight'
  const toast = useToast()
  const [sp] = useSearchParams()
  const g = useAsync(() => P.grants())
  const [tab, setTab] = useState<Tab>('requests')
  const [req, setReq] = useState(!!sp.get('tenant'))
  const [rec, setRec] = useState<P.Grant | null>(null)
  const [endG, setEndG] = useState<P.Grant | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const now = useNow(1000)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), [])

  const grants = useMemo(() => (g.data ?? []).filter((x) => !operator || x.org === 'SOH'), [g.data, operator])
  const patch = (n: P.Grant) => g.setData((x) => x?.map((y) => (y.id === n.id ? n : y)))
  // Expire active grants when their window closes.
  useEffect(() => {
    grants.filter((x) => x.status === 'active' && x.expiresAt && new Date(x.expiresAt).getTime() <= now).forEach((x) => { patch({ ...x, status: 'expired' }); toast.info(`${x.id} expired — session closed and recording sealed`) })
  }, [now]) // eslint-disable-line react-hooks/exhaustive-deps

  const simulateApproval = (n: P.Grant) => {
    const t = P.tenantById(n.tenantId)
    const approver = P.adminOf(t)
    timers.current.push(window.setTimeout(async () => {
      const u = await P.updateGrant(n.id, { status: 'approved', approver: `${approver.name} (${approver.title})`, decidedAt: new Date().toISOString() })
      patch(u)
      toast.success(`${approver.name} at ${t.short} approved ${n.id}`)
    }, 7000))
  }
  const start = async (x: P.Grant) => {
    setBusy(x.id)
    const n = await P.updateGrant(x.id, { status: 'active', startedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + x.durationMin * 60000).toISOString() })
    patch(n); setBusy(null)
    toast.success(`Session started in ${P.tenantName(x.tenantId)} — recording on, hospital admin notified`)
  }

  const active = grants.filter((x) => x.status === 'active')
  const pending = grants.filter((x) => x.status === 'pending')

  return (
    <>
      <PageHeader eyebrow={operator ? `${OPERATOR.name} · Support access` : `${VENDOR.name} · Support access`} title="Support access"
        subtitle={`Break-glass access to a hospital is never standing. Every request names a ticket and a scope, is approved by that hospital's admin, expires automatically and is recorded end to end.`}
        actions={<Button icon={<KeyRound className="size-4" />} onClick={() => setReq(true)}>Request access</Button>} />

      <div className="grid sm:grid-cols-3 gap-3 mb-6 animate-fade-up">
        {[[<ShieldCheck key="a" />, 'No standing access', `${VENDOR.short} and ${OPERATOR.short} staff have zero access to hospital data by default.`], [<Users key="b" />, 'Hospital approves', 'Only that hospital’s designated admin can approve; patient-data scope needs a second approver.'], [<Video key="c" />, 'Recorded & expiring', 'Screen and API calls are recorded; sessions end on expiry and the hospital can revoke at any time.']].map(([i, t, s]) => (
          <div key={t as string} className="flex gap-3 rounded-2xl bg-surface border border-line p-4"><span className="size-9 shrink-0 rounded-xl bg-emerald-50 text-emerald-600 grid place-items-center [&>svg]:size-4">{i}</span><div><div className="text-sm font-semibold">{t}</div><div className="text-[12.5px] text-muted mt-0.5">{s}</div></div></div>
        ))}
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {!g.data ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[124px] rounded-2xl" />) : <>
          <Stat label="Active sessions" value={active.length} icon={<MonitorPlay />} tone="success" hint={active[0] ? `${active[0].id} · ${P.tenantName(active[0].tenantId)}` : 'None'} />
          <Stat label="Awaiting hospital approval" value={pending.length} icon={<Clock />} tone="warning" hint="Median approval 6 min" />
          <Stat label="Patient-data grants (30 d)" value={grants.filter((x) => x.scope !== 'config').length} icon={<ShieldAlert />} tone="danger" hint={`${grants.filter((x) => x.scope !== 'config' && x.status === 'denied').length} denied by hospital`} />
          <Stat label="Actions recorded (30 d)" value={grants.reduce((s, x) => s + x.actions, 0)} icon={<Fingerprint />} tone="brand" hint="All linked to a ticket" />
        </>}
      </div>

      <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[{ id: 'requests', label: 'Access requests', count: pending.length + active.length }, { id: 'audit', label: 'Staff audit log' }, ...(!operator ? [{ id: 'staff' as Tab, label: 'Staff accounts' }] : [])]} />

      {tab === 'requests' && (!g.data ? <Card className="p-5"><Skeleton className="h-60" /></Card> : (
        <div className="space-y-3 animate-fade-up">
          {grants.length === 0 && <Card><EmptyState icon={<KeyRound />} title="No access requests yet" body="Request access when a ticket needs you inside a hospital." /></Card>}
          {grants.map((x) => {
            const t = P.tenantsSync().find((y) => y.id === x.tenantId)
            const left = x.expiresAt ? new Date(x.expiresAt).getTime() - now : 0
            return (
              <Card key={x.id} className={cn('p-4 md:p-5', x.status === 'active' && 'ring-2 ring-emerald-400/50')}>
                <div className="flex flex-col lg:flex-row lg:items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[12.5px] font-semibold">{x.id}</span>
                      <Badge tone={statusTone(x.status)} dot>{x.status === 'pending' ? 'Pending hospital approval' : x.status[0].toUpperCase() + x.status.slice(1)}</Badge>
                      <Badge tone={SCOPE[x.scope].tone}>{SCOPE[x.scope].label}</Badge>
                      {orgBadge(x.org)}
                      <span className="text-[12px] text-muted">{x.ticket}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                      <TenantCell id={x.tenantId} />
                      <span className="flex items-center gap-2 text-[13px]"><Avatar name={x.requester} size={24} />{x.requester} <span className="text-muted">· {x.requesterRole}</span></span>
                    </div>
                    <p className="text-[13px] mt-2">{x.reason}</p>
                    <div className="text-[12px] text-muted mt-1.5">
                      Requested {ago(x.requestedAt)} · {x.durationMin} min window
                      {x.approver ? ` · ${x.status === 'denied' ? 'Denied' : 'Approved'} by ${x.approver}` : t ? ` · approver: ${P.adminOf(t).name} (${P.adminOf(t).title})` : ''}
                      {x.denyReason && <> · <span className="text-rose-700">{x.denyReason}</span></>}
                    </div>
                  </div>
                  <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
                    {x.status === 'active' && <div className="text-right"><div className="flex items-center gap-1.5 text-[12px] text-emerald-700 font-medium"><span className="size-2 rounded-full bg-rose-500 animate-pulse" />Recording · ends in</div><div className="font-display text-3xl font-semibold tabular-nums">{mmss(left)}</div></div>}
                    <div className="flex flex-wrap gap-2">
                      {x.status === 'pending' && <>
                        <Button size="sm" variant="secondary" icon={<Send className="size-3.5" />} onClick={() => toast.info(`Reminder sent to ${t ? P.adminOf(t).name : 'hospital admin'} by email and SMS`)}>Remind approver</Button>
                        <Button size="sm" variant="ghost" loading={busy === x.id} onClick={async () => { setBusy(x.id); patch(await P.updateGrant(x.id, { status: 'revoked', denyReason: 'Withdrawn by requester.' })); setBusy(null); toast.info(`${x.id} withdrawn`) }}>Withdraw</Button>
                      </>}
                      {x.status === 'approved' && <Button size="sm" icon={<MonitorPlay className="size-3.5" />} loading={busy === x.id} onClick={() => start(x)}>Start session</Button>}
                      {x.status === 'active' && <>
                        <Button size="sm" variant="secondary" icon={<Eye className="size-3.5" />} onClick={() => setRec(x)}>Live log</Button>
                        <Button size="sm" variant="danger" icon={<Ban className="size-3.5" />} onClick={() => setEndG(x)}>End session</Button>
                      </>}
                      {['expired', 'revoked'].includes(x.status) && x.actions > 0 && <Button size="sm" variant="secondary" icon={<Video className="size-3.5" />} onClick={() => setRec(x)}>Recording</Button>}
                    </div>
                  </div>
                </div>
              </Card>
            )
          })}
          <NoPhiNote>This list shows ticket metadata only. Anything viewed inside a hospital during a session stays in that hospital's own audit trail.</NoPhiNote>
        </div>
      ))}

      {tab === 'audit' && <AuditLog operator={operator} />}
      {tab === 'staff' && !operator && <StaffAccounts />}

      <RequestModal open={req} onClose={() => setReq(false)} operator={operator} defaultTenant={sp.get('tenant') ?? ''} me={me.name} myOrg={myOrg}
        onCreated={(n) => { g.setData((x) => [n, ...(x ?? [])]); setReq(false); setTab('requests'); simulateApproval(n); toast.success(`${n.id} sent to ${P.adminOf(P.tenantById(n.tenantId)).name} for approval`) }} />
      <RecordingModal grant={rec} onClose={() => setRec(null)} />
      <TypedConfirm open={!!endG} onClose={() => setEndG(null)} title={`End ${endG?.id} now?`} phrase="end session" confirmLabel="End session" requireReason={false}
        body={<>Your access to {endG && P.tenantName(endG.tenantId)} closes immediately and the recording is sealed. The hospital admin receives the session summary.</>}
        onConfirm={async () => { if (!endG) return; patch(await P.updateGrant(endG.id, { status: 'expired', expiresAt: new Date().toISOString() })); toast.success(`${endG.id} ended — summary sent to the hospital admin`) }} />
    </>
  )
}

function RequestModal({ open, onClose, operator, defaultTenant, me, myOrg, onCreated }: { open: boolean; onClose: () => void; operator: boolean; defaultTenant: string; me: string; myOrg: P.Org; onCreated: (g: P.Grant) => void }) {
  const [f, setF] = useState({ tenantId: defaultTenant, scope: 'config' as P.Scope, durationMin: 60, reason: '', ticket: '', ack: false })
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) setF({ tenantId: defaultTenant, scope: 'config', durationMin: 60, reason: '', ticket: '', ack: false }) }, [open, defaultTenant])
  const t = f.tenantId ? P.tenantsSync().find((x) => x.id === f.tenantId) : undefined
  const maxDur = f.scope === 'full' ? 60 : f.scope === 'phi-read' ? 120 : 240
  const ok = t && f.reason.trim().length >= 15 && /^[A-Z]+-[A-Z0-9-]+$/i.test(f.ticket.trim()) && f.ack && t.status !== 'suspended'
  return (
    <Modal open={open} onClose={onClose} size="lg" title="Request support access" subtitle={`As ${me} (${myOrg === 'SOH' ? OPERATOR.name : VENDOR.name})`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!ok} loading={busy} icon={<Send className="size-4" />} onClick={async () => { setBusy(true); const n = await P.requestGrant({ tenantId: f.tenantId, scope: f.scope, durationMin: Math.min(f.durationMin, maxDur), reason: f.reason, ticket: f.ticket.toUpperCase(), requester: me, requesterRole: myOrg === 'SOH' ? 'Hospital Onboarding' : 'Platform Operations', org: myOrg }); setBusy(false); onCreated(n) }}>Send for hospital approval</Button></>}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Hospital"><Select value={f.tenantId} onChange={(e) => setF({ ...f, tenantId: e.target.value })}><option value="">Choose hospital…</option>{P.tenantsSync().map((x) => <option key={x.id} value={x.id} disabled={x.status === 'suspended'}>{x.short}{x.status === 'suspended' ? ' (suspended)' : ''}</option>)}</Select></Field>
          <Field label="Ticket ID" hint="Zendesk / Jira key, e.g. ARC-48231 or SOH-ONB-2291"><Input value={f.ticket} onChange={(e) => setF({ ...f, ticket: e.target.value })} placeholder={operator ? 'SOH-ONB-2301' : 'ARC-48231'} className="font-mono" /></Field>
        </div>
        <Field label="Scope">
          <div className="grid sm:grid-cols-3 gap-2">
            {(Object.keys(SCOPE) as P.Scope[]).map((s) => {
              const disabled = operator && s !== 'config'
              return (
                <button key={s} type="button" disabled={disabled} onClick={() => setF({ ...f, scope: s, durationMin: Math.min(f.durationMin, s === 'full' ? 60 : s === 'phi-read' ? 120 : 240) })} className={cn('text-left rounded-xl border p-3 transition', f.scope === s ? 'border-brand bg-brand-50/50' : 'border-line', disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer hover:border-stone-300')}>
                  <div className="text-[13px] font-semibold">{SCOPE[s].label}</div><div className="text-[11.5px] text-muted mt-0.5">{SCOPE[s].desc}</div>
                </button>
              )
            })}
          </div>
          {operator && <span className="block text-[12px] text-muted mt-1.5">{OPERATOR.short} staff can request configuration access only.</span>}
        </Field>
        <div className="grid sm:grid-cols-[180px_1fr] gap-4">
          <Field label="Duration"><Select value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: Number(e.target.value) })}>{[30, 60, 120, 240].filter((m) => m <= maxDur).map((m) => <option key={m} value={m}>{m >= 60 ? `${m / 60} h` : `${m} min`}</option>)}</Select></Field>
          <Field label="Reason (shown to the approver)"><Textarea value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="What you need to do and why it can't be done from aggregate data" className="min-h-[72px]" /></Field>
        </div>
        {t && <div className="rounded-xl bg-stone-50 p-3.5 text-[12.5px] space-y-1">
          <div><b>Approver:</b> {P.adminOf(t).name}, {P.adminOf(t).title} ({t.short}){f.scope !== 'config' && t.contacts.filter((c) => c.approver)[1] ? <> + second approver {t.contacts.filter((c) => c.approver)[1].name}</> : null}</div>
          <div className="text-muted">The approver gets email, SMS and an in-app prompt. Requests not approved within 4 h expire.</div>
        </div>}
        {f.scope !== 'config' && <div className="flex gap-2 rounded-xl bg-amber-50 ring-1 ring-inset ring-amber-200 p-3 text-[12.5px] text-amber-900"><ShieldAlert className="size-4 shrink-0 mt-0.5" />Patient-data scope: every record opened is logged against this ticket and visible to the hospital's DPO. Copy, export and screenshots are disabled in the session.</div>}
        <Checkbox checked={f.ack} onChange={(v) => setF({ ...f, ack: v })} label={<span className="text-[13px]">I understand this session is recorded and will only do what the ticket requires.</span>} />
      </div>
    </Modal>
  )
}

function RecordingModal({ grant: live, onClose }: { grant: P.Grant | null; onClose: () => void }) {
  // Held so the panel still has something to draw while it animates out;
  // `live` is the real prop and is what decides whether it is open.
  const grant = useExitValue(live)
  const toast = useToast()
  if (!grant) return null
  const base = new Date(grant.startedAt ?? grant.requestedAt).getTime()
  const CONFIG = ['Opened Integrations → FHIR bridge', 'Viewed mapping ORU^R01 → DiagnosticReport v12', 'Ran connection test to 10.40.2.18:2575 (failed: RST)', 'Opened message queue fhir.inbound.oru (412 queued)', 'Replayed 38 messages (batch 1)', 'Viewed error log (payloads redacted)', 'Replayed 374 messages (batch 2)', 'Closed integrations page']
  const PHI = ['Opened encounter enc_9f2c…a71 (read-only)', 'Viewed SOAP draft revision 3', 'Viewed audit trail for encounter', 'Closed record']
  const lines = (grant.scope === 'config' ? CONFIG : PHI).slice(0, Math.max(3, Math.min(8, grant.actions)))
  return (
    <Modal open={!!live} onClose={onClose} size="lg" title={`Session recording · ${grant.id}`} subtitle={`${P.tenantName(grant.tenantId)} · ${grant.requester} · ${SCOPE[grant.scope].label}`}
      footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button variant="secondary" icon={<Download className="size-4" />} onClick={() => toast.success(`Signed session log ${grant.id}.jsonl exported — this export is itself logged`)}>Export signed log</Button></>}>
      <div className="space-y-4">
        <div className="rounded-2xl bg-panel text-white p-4 flex items-center gap-4">
          <span className="size-12 rounded-xl bg-white/10 grid place-items-center"><MonitorPlay className="size-6" /></span>
          <div className="flex-1 text-[13px]"><div className="font-semibold">SR-{grant.id.slice(4)} · {grant.actions} actions · screen + API trace</div><div className="text-white/60">Keystrokes in password fields and patient identifiers are masked in the replay. SHA-256 sealed {grant.status === 'active' ? 'on session end' : fmtDate(grant.expiresAt ?? grant.requestedAt)}.</div></div>
          <Button size="sm" variant="secondary" onClick={() => toast.info('Replay opened in the secure viewer (watermarked with your name)')}>Replay</Button>
        </div>
        <ol className="border-l-2 border-line pl-4 space-y-2.5">
          {lines.map((l, i) => <li key={l} className="text-[13px]"><span className="text-[11.5px] text-muted tabular-nums">{fmtTime(new Date(base + (i + 1) * 3.5 * 60000).toISOString())}</span><div>{l}</div></li>)}
        </ol>
        <NoPhiNote>Record references are hashed here. The hospital sees the full record identifiers in its own audit log.</NoPhiNote>
      </div>
    </Modal>
  )
}

function AuditLog({ operator }: { operator: boolean }) {
  const toast = useToast()
  const a = useAsync(() => P.staffAudit())
  const [q, setQ] = useState('')
  const [org, setOrg] = useState<'all' | P.Org>(operator ? 'SOH' : 'all')
  const [tenant, setTenant] = useState('all')
  const [phi, setPhi] = useState(false)
  const rows = useMemo(() => (a.data ?? []).filter((e) => (org === 'all' || e.org === org) && (tenant === 'all' || e.tenantId === tenant) && (!phi || e.phi) && (!q || `${e.actor} ${e.action} ${e.target} ${e.grant ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [a.data, q, org, tenant, phi])
  return (
    <Card className="animate-fade-up">
      <CardHeader icon={<Fingerprint />} title="Platform staff audit log" subtitle={`Who at ${VENDOR.short} or ${OPERATOR.short} did what, in which hospital · hash-chained, retained 7 years`}
        action={<Button size="sm" variant="secondary" icon={<Download className="size-3.5" />} disabled={!a.data} onClick={() => { downloadCsv(`platform-staff-audit-${new Date().toISOString().slice(0, 10)}.csv`, ['id', 'timestamp', 'actor', 'org', 'role', 'hospital', 'action', 'target', 'grant', 'phi', 'ip', 'result'], rows.map((e) => [e.id, e.at, e.actor, e.org, e.role, e.tenantId === 'platform' ? 'platform' : P.tenantName(e.tenantId), e.action, e.target, e.grant, e.phi, e.ip, e.result])); toast.success(`Exported ${rows.length} events — export logged as PA-88413`) }}>Export CSV</Button>} />
      <div className="px-5 pb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_auto_200px_auto] gap-2.5 items-center">
        <Input icon={<Search />} placeholder="Search actor, action, target or grant" value={q} onChange={(e) => setQ(e.target.value)} />
        {!operator ? <Segmented value={org} onChange={setOrg} options={[{ id: 'all', label: 'All' }, { id: 'Arclight', label: VENDOR.short }, { id: 'SOH', label: OPERATOR.short }]} /> : <Badge tone="brand">{OPERATOR.short} staff</Badge>}
        <Select value={tenant} onChange={(e) => setTenant(e.target.value)} aria-label="Hospital"><option value="all">All hospitals</option><option value="platform">Platform-wide</option>{P.tenantsSync().map((t) => <option key={t.id} value={t.id}>{t.short}</option>)}</Select>
        <Checkbox checked={phi} onChange={setPhi} label={<span className="text-[13px] whitespace-nowrap">Patient-data events only</span>} />
      </div>
      {!a.data ? <div className="p-5"><Skeleton className="h-60" /></div> : rows.length === 0 ? <EmptyState icon={<Search />} title="No events match" body="Try another hospital or clear the search." /> : (
        <Table head={['When', 'Who', 'Hospital', 'Action', 'Target', 'Grant', 'Result']}>
          {rows.slice(0, 40).map((e) => (
            <tr key={e.id}>
              <Td className="whitespace-nowrap text-[12.5px]"><div>{fmtDate(e.at, { day: 'numeric', month: 'short' })} {fmtTime(e.at)}</div><div className="text-[11px] text-muted font-mono">{e.id}</div></Td>
              <Td className="min-w-[180px]"><div className="flex items-center gap-2"><Avatar name={e.actor} size={26} /><div><div className="text-[13px] font-medium">{e.actor}</div><div className="text-[11px] text-muted">{e.role} · {e.org === 'Arclight' ? VENDOR.short : OPERATOR.short}</div></div></div></Td>
              <Td className="text-[12.5px] whitespace-nowrap">{e.tenantId === 'platform' ? <span className="text-muted">Platform</span> : P.tenantName(e.tenantId)}</Td>
              <Td className="font-mono text-[12px] whitespace-nowrap">{e.action}{e.phi && <Badge tone="warning" className="ml-1.5">PHI</Badge>}</Td>
              <Td className="text-[12.5px] min-w-[220px]">{e.target}</Td>
              <Td className="font-mono text-[12px]">{e.grant ?? '—'}</Td>
              <Td>{e.result === 'success' ? <CheckCircle2 className="size-4 text-emerald-600" /> : <span className="inline-flex items-center gap-1 text-[12px] text-rose-600"><XCircle className="size-4" />Denied</span>}</Td>
            </tr>
          ))}
        </Table>
      )}
      <div className="px-5 py-3 border-t border-line text-[12px] text-muted">{rows.length} events{rows.length > 40 ? ' · showing latest 40 (export for all)' : ''} · chain verified {ago(new Date(Date.now() - 3 * 60000).toISOString())}</div>
    </Card>
  )
}

function StaffAccounts() {
  const toast = useToast()
  const s = useAsync(() => P.staff())
  const [org, setOrg] = useState<'all' | P.Org>('all')
  const [invite, setInvite] = useState(false)
  const [susp, setSusp] = useState<P.Staff | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [f, setF] = useState({ name: '', email: '', role: 'Support L2' as P.StaffRole, org: 'Arclight' as P.Org })
  const rows = (s.data ?? []).filter((x) => org === 'all' || x.org === org)
  const noMfa = (s.data ?? []).filter((x) => x.mfa === 'Not enrolled' && x.status === 'active')
  const patch = (n: P.Staff) => s.setData((x) => x?.map((y) => (y.id === n.id ? n : y)))
  return (
    <Card className="animate-fade-up">
      <CardHeader icon={<Users />} title="Platform staff accounts" subtitle={`${VENDOR.short} engineering & support, and ${OPERATOR.short} operations staff with console access`}
        action={<div className="flex flex-wrap gap-2"><Segmented value={org} onChange={setOrg} options={[{ id: 'all', label: 'All' }, { id: 'Arclight', label: VENDOR.short }, { id: 'SOH', label: OPERATOR.short }]} /><Button size="sm" icon={<UserPlus className="size-3.5" />} onClick={() => setInvite(true)}>Invite</Button></div>} />
      {noMfa.length > 0 && <div className="mx-5 mb-4 flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl bg-rose-50 ring-1 ring-inset ring-rose-200 p-3 text-[13px] text-rose-800"><ShieldAlert className="size-4 shrink-0" /><span className="flex-1">{noMfa.map((x) => x.name).join(', ')} {noMfa.length > 1 ? 'have' : 'has'} console access without MFA. Access requests are blocked until enrolled.</span><Button size="sm" variant="secondary" onClick={() => toast.success(`MFA enrolment enforced — ${noMfa.length} user(s) must enrol at next sign-in`)}>Enforce now</Button></div>}
      {!s.data ? <div className="p-5"><Skeleton className="h-60" /></div> : (
        <Table head={['Name', 'Organisation', 'Role', 'MFA', 'Hospital scope', 'Patient-data eligible', 'Last sign-in', '']}>
          {rows.map((x) => (
            <tr key={x.id} className={cn(x.status === 'suspended' && 'opacity-60')}>
              <Td className="min-w-[200px]"><div className="flex items-center gap-2.5"><Avatar name={x.name} size={30} /><div><div className="text-[13px] font-medium">{x.name}</div><div className="text-[11.5px] text-muted">{x.email}</div></div></div></Td>
              <Td>{orgBadge(x.org)}</Td>
              <Td className="text-[12.5px] whitespace-nowrap">{x.role}</Td>
              <Td>{x.mfa === 'Not enrolled' ? <Badge tone="danger" dot>Not enrolled</Badge> : <Badge tone={x.mfa === 'FIDO2 key' ? 'success' : 'info'} dot>{x.mfa}</Badge>}</Td>
              <Td className="text-[12.5px] min-w-[150px]">{x.tenants}</Td>
              <Td>{x.canRequestPhi ? <Badge tone="warning">Yes · 2nd approver</Badge> : <span className="text-[12px] text-muted">Config only</span>}</Td>
              <Td className="text-[12.5px] whitespace-nowrap">{x.status === 'invited' ? <Badge tone="warning">Invited</Badge> : ago(x.lastLogin)}<div className="text-[11px] text-muted">{x.location}</div></Td>
              <Td className="whitespace-nowrap">
                <div className="flex gap-1.5">
                  {x.mfa !== 'Not enrolled' && x.status === 'active' && <Button size="sm" variant="ghost" loading={busy === x.id} onClick={async () => { setBusy(x.id); patch(await P.updateStaff(x.id, { mfa: 'Not enrolled' })); setBusy(null); toast.success(`MFA reset for ${x.name} — re-enrolment link sent`) }}>Reset MFA</Button>}
                  {x.status === 'active' && x.name !== 'Priya Nair' && <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => setSusp(x)}>Suspend</Button>}
                  {x.status === 'suspended' && <Button size="sm" variant="ghost" loading={busy === x.id} onClick={async () => { setBusy(x.id); patch(await P.updateStaff(x.id, { status: 'active' })); setBusy(null); toast.success(`${x.name} reactivated`) }}>Reactivate</Button>}
                  {x.status === 'invited' && <Button size="sm" variant="ghost" onClick={() => toast.info(`Invitation re-sent to ${x.email}`)}>Resend</Button>}
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      <div className="px-5 py-3 border-t border-line flex items-center gap-1.5 text-[12px] text-muted"><Timer className="size-3.5" /> Quarterly access review due in 5 days (SOC 2 CC6.1).</div>

      <TypedConfirm open={!!susp} onClose={() => setSusp(null)} title={`Suspend ${susp?.name}?`} phrase={`suspend ${susp?.email.split('@')[0]}`} confirmLabel="Suspend account"
        body={<>Ends all sessions, revokes active support grants and API tokens for {susp?.name}. Their audit history is kept.</>}
        onConfirm={async () => { if (!susp) return; patch(await P.updateStaff(susp.id, { status: 'suspended' })); toast.success(`${susp.name} suspended — sessions and grants revoked`) }} />
      <Modal open={invite} onClose={() => setInvite(false)} title="Invite platform staff" subtitle="FIDO2 key required for patient-data-eligible roles"
        footer={<><Button variant="ghost" onClick={() => setInvite(false)}>Cancel</Button><Button icon={<Plus className="size-4" />} disabled={f.name.length < 3 || !/\S+@\S+\.\S+/.test(f.email)} loading={busy === 'inv'} onClick={async () => { setBusy('inv'); const n = await P.inviteStaff(f); s.setData((x) => [...(x ?? []), n]); setBusy(null); setInvite(false); setF({ ...f, name: '', email: '' }); toast.success(`Invitation sent to ${n.email}`) }}>Send invite</Button></>}>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Full name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Work email"><Input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder={f.org === 'SOH' ? 'name@secondoption.health' : 'name@arclight.health'} /></Field>
          <Field label="Organisation"><Select value={f.org} onChange={(e) => setF({ ...f, org: e.target.value as P.Org })}><option value="Arclight">{VENDOR.name}</option><option value="SOH">{OPERATOR.name}</option></Select></Field>
          <Field label="Role"><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as P.StaffRole })}>{['Support L1', 'Support L2', 'Engineering', 'Clinical AI', 'Security', 'Platform Operations', 'Customer Success', 'Hospital Onboarding'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
        </div>
      </Modal>
    </Card>
  )
}
