import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Plug, Plus, Search, Settings2, Trash2, Wifi } from '../../../../components/icons'
import { Badge, Button, Drawer, EmptyState, Input, Modal, Select, Tabs, Textarea, Toggle } from '../../../../components/ui'
import { useToast } from '../../../../lib/hooks'
import { ago, cn } from '../../../../lib/utils'
import { testConnector, type Connector, type StepResult } from '../../../../lib/mock/settings'
import { FieldError, ManagedElsewhere, SecretValue, SectionShell, StepList, TemplateNote, useSettingsForm } from './kit'

const STATUS: Record<Connector['status'], { tone: 'success' | 'warning' | 'danger' | 'neutral'; label: string }> = {
  connected: { tone: 'success', label: 'Connected' }, degraded: { tone: 'warning', label: 'Degraded' }, error: { tone: 'danger', label: 'Error' }, disabled: { tone: 'neutral', label: 'Disabled' },
}
const CATS: Connector['category'][] = ['Clinical systems', 'Diagnostics', 'Finance & ERP', 'National health ID', 'Payments', 'Messaging', 'Wearables & devices', 'Calendar']

export default function IntegrationsSection() {
  const form = useSettingsForm('integrations')
  const [cat, setCat] = useState<'all' | Connector['category']>('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [toggle, setToggle] = useState<Connector | null>(null)
  const list = form.base?.connectors ?? []
  const shown = useMemo(() => list.filter((c) => (cat === 'all' || c.category === cat) && `${c.name} ${c.vendor} ${c.protocol}`.toLowerCase().includes(q.toLowerCase().trim())), [list, cat, q])
  const issues = list.filter((c) => c.status === 'error' || c.status === 'degraded')
  const conn = list.find((c) => c.id === open)
  return (
    <SectionShell form={form} noSave icon={<Plug />} title="Integrations" subtitle="Connections to hospital systems, national health ID networks, payments, messaging, wearables and calendars. Each change is versioned; credentials are revealed only after re-authentication.">
      {() => (
        <>
          {issues.length > 0 && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 space-y-2">
              {issues.map((c) => (
                <div key={c.id} className="flex flex-col sm:flex-row sm:items-center gap-2 text-[13px]">
                  <AlertTriangle className={cn('size-4 shrink-0', c.status === 'error' ? 'text-rose-600' : 'text-amber-600')} />
                  <span className="flex-1 min-w-0"><b>{c.name}</b> — {c.lastError}</span>
                  <Button size="sm" variant="secondary" onClick={() => setOpen(c.id)}>Fix</Button>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-col md:flex-row gap-3 md:items-center">
            <Input icon={<Search />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search connectors" className="md:w-72" />
            <Select value={cat} onChange={(e) => setCat(e.target.value as typeof cat)} className="md:w-60" aria-label="Category"><option value="all">All categories ({list.length})</option>{CATS.map((c) => <option key={c} value={c}>{c} ({list.filter((x) => x.category === c).length})</option>)}</Select>
            <span className="text-[12.5px] text-muted md:ml-auto">{list.filter((c) => c.status === 'connected').length} connected · {issues.length} need attention · {list.filter((c) => !c.enabled).length} disabled</span>
          </div>
          {shown.length === 0 ? <EmptyState icon={<Plug />} title="No connectors match" body="Try another category or search term." /> : (
            <div id="catalogue" className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
              {shown.map((c) => (
                <div key={c.id} className="bg-surface rounded-2xl border border-line shadow-card p-5 flex flex-col min-w-0">
                  <div className="flex items-start gap-3">
                    <span className={cn('size-10 rounded-xl grid place-items-center font-semibold text-[13px] shrink-0', c.enabled ? 'bg-brand-50 text-brand' : 'bg-stone-100 text-stone-500')}>{c.name.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase()}</span>
                    <div className="min-w-0 flex-1"><div className="font-semibold text-[14px] leading-tight">{c.name}</div><div className="text-[12px] text-muted mt-0.5 truncate">{c.vendor}</div></div>
                    <Badge tone={STATUS[c.status].tone} dot>{STATUS[c.status].label}</Badge>
                  </div>
                  <div className="mt-3 text-[12.5px] text-ink/70 space-y-1 flex-1">
                    <div className="truncate"><span className="text-muted">Protocol</span> · {c.protocol}</div>
                    <div><span className="text-muted">{c.direction}</span> · {c.schedule}</div>
                    <div className="tabular-nums"><span className="text-muted">Last sync</span> {ago(c.lastSync)} · {c.volume24h.toLocaleString('en-IN')} msgs / 24h</div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-line flex items-center gap-2">
                    <Toggle checked={c.enabled} onChange={() => setToggle(c)} />
                    <Link to={`/app/logs?source=${c.id}`} className="text-[12.5px] text-brand font-medium hover:underline inline-flex items-center gap-1 ml-auto whitespace-nowrap">View logs <ArrowRight className="size-3" /></Link>
                    <Button size="sm" variant="secondary" icon={<Settings2 className="size-3.5" />} onClick={() => setOpen(c.id)}>Configure</Button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <ManagedElsewhere to="/app/interop" title="National Health ID record exchange" detail="Consent-driven sharing and inbound records — Interoperability" />
            <ManagedElsewhere to="/app/branding" title="Your own API keys & webhooks" detail="For your developers — Branding → API access" />
          </div>

          <ConfigureDrawer conn={conn} onClose={() => setOpen(null)} onSave={(mut, reason) => form.commit((x) => { const c = x.connectors.find((y) => y.id === open); if (c) mut(c) }, reason, 'Connector saved')} />
          <ToggleModal conn={toggle} onClose={() => setToggle(null)} onConfirm={(reason) => toggle ? form.commit((x) => { const c = x.connectors.find((y) => y.id === toggle.id)!; c.enabled = !c.enabled; c.status = c.enabled ? (c.lastError ? 'error' : 'connected') : 'disabled' }, reason, `${toggle.name} ${toggle.enabled ? 'disabled' : 'enabled'}`) : undefined} />
        </>
      )}
    </SectionShell>
  )
}

function ToggleModal({ conn, onClose, onConfirm }: { conn: Connector | null; onClose: () => void; onConfirm: (reason: string) => Promise<unknown> | undefined }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const disabling = conn?.enabled
  return (
    <Modal open={!!conn} onClose={() => { setReason(''); onClose() }} size="sm" title={conn ? `${disabling ? 'Disable' : 'Enable'} ${conn.name}?` : ''}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={disabling ? 'danger' : 'primary'} loading={busy} disabled={reason.trim().length < 8} onClick={async () => { setBusy(true); try { await onConfirm(reason.trim()); setReason(''); onClose() } finally { setBusy(false) } }}>{disabling ? 'Disable connector' : 'Enable connector'}</Button></>}>
      {conn && <p className="text-[13.5px] text-ink/80 leading-relaxed">{disabling ? <>Messages stop flowing immediately. {conn.direction !== 'Outbound' ? 'Inbound data is queued at the sender for up to 72 hours. ' : ''}{conn.volume24h > 0 && <>About <b>{conn.volume24h.toLocaleString('en-IN')}</b> messages a day are affected.</>}</> : <>The connector resumes with its saved configuration and runs a connection test first.</>}</p>}
      <label className="block mt-4"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Reason (audit trail)</span><Textarea value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[64px]" placeholder="e.g. Vendor maintenance window CR-4410" /></label>
    </Modal>
  )
}

function ConfigureDrawer({ conn, onClose, onSave }: { conn?: Connector; onClose: () => void; onSave: (mut: (c: Connector) => void, reason: string) => Promise<unknown> }) {
  return (
    <Drawer open={!!conn} onClose={onClose} width={680} title={conn?.name ?? ''} subtitle={conn ? `${conn.vendor} · ${conn.protocol}` : ''}>
      {conn && <ConfigureBody key={conn.id} conn={conn} onSave={onSave} />}
    </Drawer>
  )
}

function ConfigureBody({ conn, onSave }: { conn: Connector; onSave: (mut: (c: Connector) => void, reason: string) => Promise<unknown> }) {
  const toast = useToast()
  const [tab, setTab] = useState<'connection' | 'mapping' | 'test'>(conn.lastError ? 'test' : 'connection')
  const [v, setV] = useState({ endpoint: conn.endpoint, auth: conn.auth, schedule: conn.schedule, mapping: conn.mapping })
  const [replace, setReplace] = useState<Record<string, string>>({})
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [steps, setSteps] = useState<StepResult[] | null>(null)
  const [testing, setTesting] = useState(false)
  const dirty = JSON.stringify(v) !== JSON.stringify({ endpoint: conn.endpoint, auth: conn.auth, schedule: conn.schedule, mapping: conn.mapping }) || Object.values(replace).some((x) => x.trim())
  const endpointErr = !/^(https?|mllp|sftp):\/\/\S+$/.test(v.endpoint) && !v.endpoint.startsWith('Patient app') ? 'Use https://, mllp:// or sftp://' : v.endpoint.startsWith('http://') && !/^http:\/\/10\./.test(v.endpoint) ? 'Plain http is only allowed on the internal 10.x network' : ''
  const mapErr = v.mapping.some((m) => !m.source.trim() || !m.target.trim()) ? 'Every mapping row needs a source and a target' : ''
  const run = async () => { setTesting(true); setSteps(null); try { const r = await testConnector(conn.id); setSteps(r); r.every((s) => s.ok) ? toast.success('Connection test passed') : toast.error('Connection test failed — see the failing step') } finally { setTesting(false) } }
  return (
    <div className="space-y-5">
      <TemplateNote />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'connection', label: 'Connection' }, { id: 'mapping', label: 'Field mapping', count: v.mapping.length }, { id: 'test', label: 'Test & errors' }]} />
      {tab === 'connection' && (
        <div className="space-y-4">
          <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Endpoint</span><Input value={v.endpoint} onChange={(e) => setV({ ...v, endpoint: e.target.value })} className="font-mono text-[12.5px]" />{endpointErr && <FieldError>{endpointErr}</FieldError>}</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Authentication</span><Select value={v.auth} onChange={(e) => setV({ ...v, auth: e.target.value as Connector['auth'] })}>{(['OAuth 2.0 client credentials', 'OAuth 2.0 (user consent)', 'Mutual TLS', 'API key', 'Basic over TLS', 'SFTP key pair'] as const).map((a) => <option key={a}>{a}</option>)}</Select></label>
            <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Sync schedule</span><Select value={v.schedule} onChange={(e) => setV({ ...v, schedule: e.target.value as Connector['schedule'] })}>{(['Real-time', 'Every 5 minutes', 'Every 15 minutes', 'Hourly', 'Nightly 02:00'] as const).map((a) => <option key={a}>{a}</option>)}</Select></label>
          </div>
          <div>
            <div className="text-[13px] font-medium text-ink/80 mb-1.5">Credentials</div>
            <div className="rounded-2xl border border-line divide-y divide-line">
              {conn.credentials.map((c) => (
                <div key={c.label} className="px-4 py-3 grid sm:grid-cols-[150px_1fr] gap-2 items-center">
                  <span className="text-[12.5px] text-muted">{c.label}</span>
                  <div className="min-w-0 space-y-2">
                    <SecretValue label={c.label} value={c.value} />
                    <Input value={replace[c.label] ?? ''} onChange={(e) => setReplace({ ...replace, [c.label]: e.target.value })} placeholder="Paste a new value to replace" className="h-8 text-[12.5px] font-mono" type="password" autoComplete="new-password" />
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[12px] text-muted mt-1.5">Stored in a hardware-backed vault. Replaced values cannot be read back by anyone at the platform.</p>
          </div>
        </div>
      )}
      {tab === 'mapping' && (
        <div>
          <div className="rounded-2xl border border-line overflow-x-auto scroll-thin">
            <table className="w-full text-[13px] min-w-[520px]">
              <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted border-b border-line"><th className="font-medium px-3 py-2.5">Source</th><th className="font-medium px-3 py-2.5">Target</th><th className="font-medium px-3 py-2.5">Transform</th><th /></tr></thead>
              <tbody className="divide-y divide-line">
                {v.mapping.map((m) => (
                  <tr key={m.id}>
                    {(['source', 'target', 'transform'] as const).map((k) => <td key={k} className="px-2 py-2"><Input value={m[k]} onChange={(e) => setV({ ...v, mapping: v.mapping.map((x) => (x.id === m.id ? { ...x, [k]: e.target.value } : x)) })} className="h-8 text-[12px] font-mono" /></td>)}
                    <td className="px-1"><Button size="sm" variant="ghost" aria-label="Remove mapping" onClick={() => setV({ ...v, mapping: v.mapping.filter((x) => x.id !== m.id) })}><Trash2 className="size-3.5" /></Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {mapErr && <FieldError>{mapErr}</FieldError>}
          <Button size="sm" variant="secondary" className="mt-3" icon={<Plus className="size-3.5" />} onClick={() => setV({ ...v, mapping: [...v.mapping, { id: 'm' + Date.now(), source: '', target: '', transform: 'None' }] })}>Add mapping</Button>
        </div>
      )}
      {tab === 'test' && (
        <div className="space-y-4">
          {conn.lastError ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-[13px]"><div className="font-medium text-rose-800 flex items-center gap-1.5"><AlertTriangle className="size-4" /> Last error</div><p className="text-rose-800/90 mt-1">{conn.lastError}</p></div>
          ) : <div className="rounded-2xl border border-line p-4 text-[13px] text-muted">No errors in the last 7 days. Last successful sync {ago(conn.lastSync)}.</div>}
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" loading={testing} icon={<Wifi className="size-4" />} onClick={run}>Test connection</Button>
            <Link to={`/app/logs?source=${conn.id}`} className="text-[13px] text-brand font-medium hover:underline inline-flex items-center gap-1">View logs <ArrowRight className="size-3.5" /></Link>
          </div>
          <StepList steps={steps} running={testing} />
        </div>
      )}
      <div className="rounded-2xl bg-stone-50 border border-line p-4">
        <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Reason for change</span><Textarea value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[60px] bg-surface" placeholder="e.g. Replaced ABDM client secret rotated by NHA on 22 Nov" /></label>
        <div className="flex justify-end mt-3">
          <Button loading={saving} disabled={!dirty || !!endpointErr || !!mapErr || reason.trim().length < 8} onClick={async () => {
            setSaving(true)
            try {
              await onSave((c) => {
                c.endpoint = v.endpoint; c.auth = v.auth; c.schedule = v.schedule; c.mapping = v.mapping
                const replaced = Object.entries(replace).filter(([, x]) => x.trim())
                replaced.forEach(([label, val]) => { const cr = c.credentials.find((y) => y.label === label); if (cr) cr.value = val.trim() })
                if (replaced.length && c.enabled) { c.lastError = ''; c.status = 'connected' }
              }, reason.trim())
              setReplace({}); setReason('')
            } finally { setSaving(false) }
          }}>Save connector</Button>
        </div>
      </div>
    </div>
  )
}
