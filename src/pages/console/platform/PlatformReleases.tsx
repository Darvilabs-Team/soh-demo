import { useState } from 'react'
import { AlertTriangle, ArrowRight, Bug, CalendarClock, CheckCircle2, Circle, Clock, Flag, Lock, Pause, Plus, Power, Rocket, ShieldCheck, Sparkles, Undo2, Unlock, Users, Wrench } from '../../../components/icons'
import { Avatar, Badge, Button, Card, CardHeader, Field, Input, Modal, PageHeader, Progress, Select, Skeleton, Table, Td, Textarea, Toggle } from '../../../components/ui'
import { OPERATOR, VENDOR, useAsync, useToast } from '../../../lib/hooks'
import { cn, fmtDate } from '../../../lib/utils'
import * as P from '../../../lib/mock/platform'
import { TenantCell, TypedConfirm } from './kit'

const TYPE_ICON = { feature: <Sparkles className="size-3.5 text-brand" />, fix: <Wrench className="size-3.5 text-stone-500" />, security: <ShieldCheck className="size-3.5 text-emerald-600" />, ai: <Sparkles className="size-3.5 text-ai" /> }
const statusBadge = (s: P.Release['status']) => ({ scheduled: <Badge tone="info" dot>Scheduled</Badge>, 'cab-review': <Badge tone="warning" dot>CAB review</Badge>, 'rolling-out': <Badge tone="brand" dot>Rolling out</Badge>, general: <Badge tone="success" dot>General availability</Badge>, superseded: <Badge>Superseded</Badge>, 'rolled-back': <Badge tone="danger" dot>Rolled back</Badge> }[s])
const RING_IDX = { internal: 0, pilot: 1, general: 2 } as const

export default function PlatformReleases() {
  const toast = useToast()
  const r = useAsync(() => P.releases())
  const t = useAsync(() => P.tenants())
  const [rollback, setRollback] = useState<P.Release | null>(null)
  const [kill, setKill] = useState<P.Flag | null>(null)
  const [rule, setRule] = useState<P.Flag | null>(null)
  const [pin, setPin] = useState(false)
  const [newRel, setNewRel] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const d = r.data
  const setRel = (rel: P.Release) => r.setData((x) => x && { ...x, releases: x.releases.map((y) => (y.version === rel.version ? rel : y)) })
  const setFlag = (f: P.Flag) => r.setData((x) => x && { ...x, flags: x.flags.map((y) => (y.key === f.key ? f : y)) })
  const pinned = (t.data ?? []).filter((x) => x.pinned)

  const promote = async (rel: P.Release) => {
    setBusy(rel.version)
    const next: Partial<P.Release> = rel.ring === 'pilot' && rel.pct < 100 ? { pct: rel.pct < 50 ? 50 : 100 } : rel.ring === 'pilot' ? { ring: 'general', pct: 25 } : rel.ring === 'general' && rel.pct < 100 ? { pct: rel.pct < 50 ? 50 : 100, status: rel.pct >= 50 ? 'general' : 'rolling-out' } : { ring: 'pilot', pct: 25 }
    const n = await P.setReleaseStage(rel.version, next)
    setRel(n); setBusy(null)
    toast.success(`${rel.version} → ${n.ring === 'pilot' ? 'Ring 1' : 'Ring 2'} at ${n.pct}% — hospital admins see the release note banner`)
  }

  return (
    <>
      <PageHeader eyebrow={`${VENDOR.name} · Releases & flags`} title="Release train" subtitle={`Versions, staged rollout by ring, CAB approval, pinned versions per hospital, feature flags and kill switches. ${OPERATOR.short} sees release notes 7 days ahead.`}
        actions={<>
          <Button variant="secondary" icon={<Lock className="size-4" />} onClick={() => setPin(true)}>Pin a hospital</Button>
          <Button icon={<CalendarClock className="size-4" />} onClick={() => setNewRel(true)}>Schedule release</Button>
        </>} />

      {!d ? <div className="space-y-4">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-48 rounded-2xl" />)}</div> : <>
        <div className="grid xl:grid-cols-[1.6fr_1fr] gap-6 mb-6">
          <div className="space-y-4">
            {d.releases.filter((x) => x.status !== 'superseded').map((rel) => (
              <Card key={rel.version} className="animate-fade-up">
                <div className="p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Rocket className="size-4 text-brand" /><span className="font-mono font-semibold">{rel.version}</span><span className="text-muted text-sm">“{rel.name}”</span>{statusBadge(rel.status)}
                    <span className="ml-auto text-[12px] text-muted">{rel.status === 'cab-review' || rel.status === 'scheduled' ? `Planned ${fmtDate(rel.date)}` : `Released ${fmtDate(rel.date)}`}</span>
                  </div>
                  {/* Ring stepper */}
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {(['internal', 'pilot', 'general'] as const).map((ring, i) => {
                      const cur = RING_IDX[rel.ring]
                      const state = rel.status === 'general' || i < cur ? 'done' : i === cur && rel.status === 'rolling-out' ? 'active' : i === cur && rel.status !== 'cab-review' ? 'done' : 'todo'
                      return (
                        <div key={ring} className={cn('rounded-xl p-2.5', state === 'done' ? 'bg-emerald-50' : state === 'active' ? 'bg-brand-50' : 'bg-stone-50')}>
                          <div className="flex items-center gap-1.5 text-[12px] font-medium">{state === 'done' ? <CheckCircle2 className="size-3.5 text-emerald-600" /> : state === 'active' ? <Clock className="size-3.5 text-brand" /> : <Circle className="size-3.5 text-stone-300" />}Ring {i} · {ring === 'internal' ? 'Internal' : ring === 'pilot' ? 'Pilot' : 'General'}</div>
                          {state === 'active' && <><Progress value={rel.pct} className="mt-2 h-1.5" /><div className="text-[11px] text-muted mt-1 tabular-nums">{rel.pct}% of ring traffic</div></>}
                        </div>
                      )
                    })}
                  </div>
                  <ul className="mt-4 space-y-1.5">{rel.changes.map((c) => <li key={c.text} className="flex items-start gap-2 text-[13px]"><span className="mt-0.5">{TYPE_ICON[c.type]}</span><span>{c.text}</span></li>)}</ul>
                  <details className="mt-3 text-[12.5px]">
                    <summary className="cursor-pointer text-muted hover:text-ink">Migration notes ({rel.migration.length})</summary>
                    <ul className="mt-2 list-disc pl-5 space-y-1 text-ink/80">{rel.migration.map((m) => <li key={m}>{m}</li>)}</ul>
                  </details>
                  {rel.cab && (
                    <div className="mt-4 rounded-xl border border-line p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[13px] font-semibold">Change Advisory Board</span><span className="text-[12px] text-muted">Risk {rel.cab.risk} · window {rel.cab.window}</span></div>
                      <div className="grid sm:grid-cols-2 gap-2 mt-3">
                        {rel.cab.approvers.map((a) => (
                          <div key={a.name} className="flex items-center gap-2.5">
                            <Avatar name={a.name} size={28} />
                            <div className="flex-1 min-w-0"><div className="text-[12.5px] font-medium truncate">{a.name}</div><div className="text-[11px] text-muted">{a.role}</div></div>
                            {a.decision === 'approved' ? <Badge tone="success" dot>Approved</Badge> : a.name === 'Priya Nair'
                              ? <Button size="sm" loading={busy === `cab-${rel.version}`} onClick={async () => { setBusy(`cab-${rel.version}`); const cab = { ...rel.cab!, approvers: rel.cab!.approvers.map((x) => (x.name === 'Priya Nair' ? { ...x, decision: 'approved' as const } : x)) }; const n = await P.setReleaseStage(rel.version, { cab }); setRel(n); setBusy(null); toast.success(`You approved ${rel.version} — waiting on ${cab.approvers.filter((x) => x.decision !== 'approved').map((x) => x.name).join(', ') || 'nobody'}`) }}>Approve</Button>
                              : <Badge tone="warning" dot>Pending</Badge>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {rel.status === 'rolling-out' && <>
                      <Button size="sm" icon={<ArrowRight className="size-3.5" />} loading={busy === rel.version} onClick={() => promote(rel)}>{rel.ring === 'pilot' && rel.pct >= 100 ? 'Promote to Ring 2' : `Increase to ${rel.pct < 50 ? 50 : 100}%`}</Button>
                      <Button size="sm" variant="secondary" icon={<Pause className="size-3.5" />} onClick={() => toast.info(`${rel.version} rollout paused at ${rel.pct}% — auto-promotion disabled`)}>Pause</Button>
                      <Button size="sm" variant="danger" icon={<Undo2 className="size-3.5" />} onClick={() => setRollback(rel)}>Roll back</Button>
                    </>}
                    {rel.status === 'cab-review' && <Button size="sm" variant="secondary" disabled={rel.cab?.approvers.some((a) => a.decision !== 'approved')} onClick={async () => { const n = await P.setReleaseStage(rel.version, { status: 'scheduled' }); setRel(n); toast.success(`${rel.version} scheduled for ${rel.cab?.window}`) }}>Confirm schedule</Button>}
                    {rel.status === 'general' && <Button size="sm" variant="ghost" onClick={() => toast.info(`Release notes for ${rel.version} re-sent to ${OPERATOR.short} and hospital admins`)}>Resend release notes</Button>}
                  </div>
                </div>
              </Card>
            ))}
            <Card className="p-4 text-[12.5px] text-muted">Older: {d.releases.filter((x) => x.status === 'superseded').map((x) => `${x.version} (${fmtDate(x.date, { day: 'numeric', month: 'short' })})`).join(' · ')}</Card>
          </div>

          <div className="space-y-6">
            <Card className="animate-fade-up">
              <CardHeader icon={<Users />} title="Rollout rings" subtitle="Each ring soaks before promotion" />
              <div className="px-5 pb-5 space-y-3">
                {d.rings.map((ring) => {
                  const members = ring.id === 'general' ? (t.data ?? []).filter((x) => x.ring === 'general' && !x.pinned).map((x) => x.short) : ring.tenants.map((id) => P.tenantsSync().find((x) => x.id === id)?.short ?? id)
                  return (
                    <div key={ring.id} className="rounded-xl border border-line p-3.5">
                      <div className="flex justify-between items-center"><span className="text-sm font-semibold">{ring.name}</span><span className="text-[11.5px] text-muted">soak {ring.soak}</span></div>
                      <p className="text-[12px] text-muted mt-0.5">{ring.desc}</p>
                      <div className="flex flex-wrap gap-1 mt-2">{members.map((m) => <Badge key={m}>{m}</Badge>)}</div>
                    </div>
                  )
                })}
              </div>
            </Card>
            <Card className="animate-fade-up">
              <CardHeader icon={<Lock />} title="Pinned versions" subtitle="Hospitals held back from the train" action={<Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => setPin(true)}>Pin</Button>} />
              <div className="px-5 pb-5 space-y-3">
                {!t.data ? <Skeleton className="h-24" /> : pinned.length === 0 ? <p className="text-sm text-muted">No pinned hospitals.</p> : pinned.map((x) => (
                  <div key={x.id} className="rounded-xl border border-line p-3.5">
                    <div className="flex items-center justify-between gap-2"><TenantCell id={x.id} sub={`${x.pinned!.version} until ${fmtDate(x.pinned!.until, { day: 'numeric', month: 'short' })}`} />
                      {x.status !== 'suspended' && <Button size="sm" variant="ghost" icon={<Unlock className="size-3.5" />} loading={busy === `pin-${x.id}`} onClick={async () => { setBusy(`pin-${x.id}`); await P.setPin(x.id, undefined); t.setData((y) => y?.map((z) => (z.id === x.id ? { ...z, pinned: undefined } : z))); setBusy(null); toast.success(`${x.short} unpinned — joins Ring 2 at next window`) }}>Unpin</Button>}
                    </div>
                    <p className="text-[12px] text-muted mt-2">{x.pinned!.reason}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>

        <Card className="mb-6 animate-fade-up">
          <CardHeader icon={<Power />} title="Kill switches" subtitle="Instant, platform-wide or per hospital. Turning one on pages the owning team and notifies SOH." />
          <div className="px-5 pb-5 grid sm:grid-cols-2 gap-3">
            {d.flags.filter((f) => f.kind === 'kill').map((f) => (
              <div key={f.key} className={cn('rounded-xl border p-3.5 flex items-start gap-3', f.on ? 'border-rose-300 bg-rose-50' : 'border-line')}>
                <div className="flex-1 min-w-0"><div className="font-mono text-[12.5px] font-semibold">{f.key}</div><div className="text-[12.5px] text-muted mt-0.5">{f.desc}</div><div className="text-[11px] text-muted mt-1">Owner {f.owner} · last changed {fmtDate(f.updated, { day: 'numeric', month: 'short' })}</div></div>
                <Toggle checked={f.on} onChange={(v) => { if (v) setKill(f); else P.setFlag(f.key, false).then(() => { setFlag({ ...f, on: false }); toast.success(`${f.key} released — service restored`) }) }} />
              </div>
            ))}
          </div>
        </Card>

        <Card className="animate-fade-up">
          <CardHeader icon={<Flag />} title="Feature flags" subtitle="Targeting by hospital, role, region and percentage. Evaluated at the edge in < 2 ms." />
          <Table head={['Flag', 'State', 'Targeting rules', 'Owner', 'Updated', '']}>
            {d.flags.filter((f) => f.kind !== 'kill').map((f) => (
              <tr key={f.key}>
                <Td className="min-w-[240px]"><div className="font-mono text-[12.5px] font-semibold flex items-center gap-2">{f.key}{f.stale && <Badge tone="warning">Stale 140 d</Badge>}</div><div className="text-[12px] text-muted">{f.desc}</div></Td>
                <Td><Toggle checked={f.on} onChange={async (v) => { await P.setFlag(f.key, v); setFlag({ ...f, on: v }); toast.success(`${f.key} ${v ? 'on' : 'off'}`) }} /></Td>
                <Td className="min-w-[240px]"><div className="flex flex-wrap gap-1">{f.rules.length ? f.rules.map((ru, i) => <Badge key={i} tone={ru.attr === 'percentage' ? 'brand' : 'neutral'}><span className="text-muted">{ru.attr}</span>&nbsp;{ru.op} {ru.value}</Badge>) : <span className="text-[12px] text-muted">No rules — off everywhere</span>}</div></Td>
                <Td className="text-[12.5px]">{f.owner}</Td>
                <Td className="text-[12.5px] whitespace-nowrap">{fmtDate(f.updated, { day: 'numeric', month: 'short' })}</Td>
                <Td><Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => setRule(f)}>Rule</Button></Td>
              </tr>
            ))}
          </Table>
        </Card>
      </>}

      <TypedConfirm open={!!rollback} onClose={() => setRollback(null)} title={`Roll back ${rollback?.version}?`} phrase={`rollback ${rollback?.version}`} confirmLabel="Roll back"
        body={<>Hospitals on {rollback?.version} return to <b>v4.18.2</b> within 10 minutes (blue/green switch). Online migrations are backward-compatible; no data is lost. {OPERATOR.short} and hospital admins receive an automatic notice.</>}
        onConfirm={async () => { if (!rollback) return; const n = await P.setReleaseStage(rollback.version, { status: 'rolled-back', pct: 0 }); setRel(n); toast.success(`${rollback.version} rolled back — pilot hospitals on v4.18.2`) }} />
      <TypedConfirm open={!!kill} onClose={() => setKill(null)} title={`Activate ${kill?.key}?`} phrase={kill?.key ?? ''} confirmLabel="Activate kill switch"
        body={<>{kill?.desc}. Takes effect for every hospital within 30 seconds. The {kill?.owner} on-call is paged and an incident is opened automatically.</>}
        onConfirm={async () => { if (!kill) return; await P.setFlag(kill.key, true); setFlag({ ...kill, on: true }); toast.error(`${kill.key} ACTIVE — INC-2615 opened, ${kill.owner} paged`) }} />
      <RuleModal flag={rule} onClose={() => setRule(null)} onAdded={(f) => { setFlag(f); setRule(null) }} />
      <PinModal open={pin} onClose={() => setPin(false)} tenants={t.data ?? []} onPinned={(id, p) => { t.setData((y) => y?.map((z) => (z.id === id ? { ...z, pinned: p, version: p.version } : z))); setPin(false) }} />
      <NewReleaseModal open={newRel} onClose={() => setNewRel(false)} onDone={(rel) => { r.setData((x) => x && { ...x, releases: [rel, ...x.releases] }); setNewRel(false) }} />
    </>
  )
}

function RuleModal({ flag, onClose, onAdded }: { flag: P.Flag | null; onClose: () => void; onAdded: (f: P.Flag) => void }) {
  const toast = useToast()
  const [attr, setAttr] = useState<P.Flag['rules'][number]['attr']>('tenant')
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const op = attr === 'percentage' ? '=' : attr === 'region' ? '=' : 'in'
  return (
    <Modal open={!!flag} onClose={onClose} title={`Add targeting rule`} subtitle={flag?.key}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!value} loading={busy} onClick={async () => { if (!flag) return; setBusy(true); const ru = { attr, op, value }; await P.addRule(flag.key, ru); setBusy(false); setValue(''); onAdded({ ...flag, rules: [...flag.rules, ru] }); toast.success(`Rule added to ${flag.key}`) }}>Add rule</Button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Attribute"><Select value={attr} onChange={(e) => { setAttr(e.target.value as typeof attr); setValue('') }}>{['tenant', 'role', 'region', 'percentage'].map((a) => <option key={a}>{a}</option>)}</Select></Field>
        <Field label={attr === 'percentage' ? 'Percentage' : 'Value'}>
          {attr === 'tenant' ? <Select value={value} onChange={(e) => setValue(e.target.value)}><option value="">Choose hospital…</option>{P.tenantsSync().map((t) => <option key={t.id}>{t.short}</option>)}</Select>
            : attr === 'role' ? <Select value={value} onChange={(e) => setValue(e.target.value)}><option value="">Choose role…</option>{['provider', 'admin', 'team', 'concierge', 'patient', 'family', 'callcentre'].map((r) => <option key={r}>{r}</option>)}</Select>
            : attr === 'region' ? <Select value={value} onChange={(e) => setValue(e.target.value)}><option value="">Choose region…</option><option>ap-south-1</option><option>me-central-1</option></Select>
            : <Select value={value} onChange={(e) => setValue(e.target.value)}><option value="">Choose…</option>{['5%', '10%', '25%', '50%', '100%'].map((p) => <option key={p}>{p}</option>)}</Select>}
        </Field>
      </div>
    </Modal>
  )
}

function PinModal({ open, onClose, tenants, onPinned }: { open: boolean; onClose: () => void; tenants: P.Tenant[]; onPinned: (id: string, p: NonNullable<P.Tenant['pinned']>) => void }) {
  const toast = useToast()
  const [f, setF] = useState({ id: '', version: 'v4.18.2', until: '', reason: '' })
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} title="Pin a hospital to a version" subtitle="Security patches are still applied to pinned hospitals"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!f.id || !f.until || f.reason.length < 8} loading={busy} onClick={async () => { setBusy(true); const p = { version: f.version, until: new Date(f.until).toISOString(), reason: f.reason }; await P.setPin(f.id, p); setBusy(false); onPinned(f.id, p); toast.success(`${P.tenantName(f.id)} pinned to ${f.version}`) }}>Pin</Button></>}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-4">
          <Field label="Hospital" className="sm:col-span-1"><Select value={f.id} onChange={(e) => setF({ ...f, id: e.target.value })}><option value="">Choose…</option>{tenants.filter((t) => !t.pinned).map((t) => <option key={t.id} value={t.id}>{t.short}</option>)}</Select></Field>
          <Field label="Version"><Select value={f.version} onChange={(e) => setF({ ...f, version: e.target.value })}>{['v4.19.0', 'v4.18.2', 'v4.17.4'].map((v) => <option key={v}>{v}</option>)}</Select></Field>
          <Field label="Until"><Input type="date" value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} /></Field>
        </div>
        <Field label="Reason (shown to SOH and the hospital)"><Textarea value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. NABH audit week — hospital requested no UI changes" /></Field>
        <p className="flex items-center gap-1.5 text-[12px] text-amber-700"><AlertTriangle className="size-3.5" /> Pins longer than 90 days need CISO approval (unpatched-feature risk).</p>
      </div>
    </Modal>
  )
}

function NewReleaseModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (r: P.Release) => void }) {
  const toast = useToast()
  const [f, setF] = useState({ version: 'v4.20.1', name: 'Kanchenjunga (patch 1)', date: '', notes: '', risk: 'Low' as 'Low' | 'Medium' | 'High' })
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} title="Schedule release" subtitle="Creates a CAB request; Ring 0 deploy happens automatically after approval"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!f.date || f.notes.length < 10} loading={busy} onClick={async () => { setBusy(true); await P.fakeCall(900); setBusy(false); onDone({ version: f.version, name: f.name, status: 'cab-review', date: new Date(f.date).toISOString(), ring: 'internal', pct: 0, changes: f.notes.split('\n').filter(Boolean).map((text) => ({ type: 'fix' as const, text })), migration: ['None declared'], cab: { risk: f.risk, window: 'Sat 02:00–04:00 NPT', approvers: [{ name: 'Rahul Verma', role: 'VP Engineering', decision: 'pending' }, { name: 'Anjali Menon', role: 'CISO', decision: 'pending' }, { name: 'Priya Nair', role: 'Platform Operations', decision: 'pending' }] } }); toast.success(`${f.version} submitted to CAB`) }}>Submit to CAB</Button></>}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-4">
          <Field label="Version"><Input value={f.version} onChange={(e) => setF({ ...f, version: e.target.value })} className="font-mono" /></Field>
          <Field label="Target date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Risk"><Select value={f.risk} onChange={(e) => setF({ ...f, risk: e.target.value as typeof f.risk })}><option>Low</option><option>Medium</option><option>High</option></Select></Field>
        </div>
        <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Changelog (one item per line)"><Textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder={'Fix: video reconnect after network switch on Android 15\nFix: Bangla date format on invoices'} /></Field>
        <p className="flex items-center gap-1.5 text-[12px] text-muted"><Bug className="size-3.5" /> Automated gates: 3,412 tests, contract tests for 9 integrations, accessibility scan, SAST.</p>
      </div>
    </Modal>
  )
}
