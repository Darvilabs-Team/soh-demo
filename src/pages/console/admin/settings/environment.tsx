import { useRef, useState } from 'react'
import { AlertTriangle, ArrowRightLeft, Download, FileJson, FlaskConical, Info, Megaphone, RefreshCw, Upload, X } from '../../../../components/icons'
import { Badge, Button, Input, Progress, Segmented, Select, Skeleton, Textarea, Toggle } from '../../../../components/ui'
import { brandSlug, useAsync, useToast } from '../../../../lib/hooks'
import { ago, cn } from '../../../../lib/utils'
import {
  FORM_SECTIONS, approvalReason, currentSnapshot, diffValues, exportConfig, getEnv, refreshSandbox, saveSection,
  type Change, type Environment, type FormSection, type SectionState,
} from '../../../../lib/mock/settings'
import { ChangeRow, FieldError, Panel, Row, SectionShell, TypedConfirm, useActor, useSettingsForm, type Errors } from './kit'
import { sectionOf } from './meta'

function validate(d: Environment): Errors {
  const e: Errors = {}
  if (d.banner.enabled && d.banner.message.trim().length < 10) e.message = 'Write a message of at least 10 characters'
  if (d.banner.message.length > 240) e.message = 'Keep it under 240 characters'
  if (d.banner.start && d.banner.end && d.banner.end <= d.banner.start) e.window = 'End must be after start'
  return e
}

type Plan = { section: FormSection; next: SectionState[FormSection]; changes: Change[] }[]

export default function EnvironmentSection() {
  const form = useSettingsForm('environment', validate)
  const toast = useToast()
  const actor = useActor()
  const { data: env, setData: setEnv } = useAsync(getEnv, [])
  const [refresh, setRefresh] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [exporting, setExporting] = useState(false)
  const [paste, setPaste] = useState('')
  const [plan, setPlan] = useState<Plan | null>(null)
  const [parseErr, setParseErr] = useState('')
  const [reason, setReason] = useState('')
  const [applying, setApplying] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const e = form.errors
  const set = form.set

  const buildPlan = (text: string) => {
    setParseErr(''); setPlan(null)
    let json: Record<string, unknown>
    try { json = JSON.parse(text) as Record<string, unknown> } catch (err) { setParseErr(`Not valid JSON — ${err instanceof Error ? err.message : 'parse error'}`); return }
    if (typeof json.$schema !== 'string' || !json.$schema.includes('tenant-config')) { setParseErr('This file is not a tenant configuration export (missing $schema)'); return }
    const cur = currentSnapshot()
    const out: Plan = []
    for (const k of FORM_SECTIONS) {
      if (!(k in json)) continue
      const next = JSON.parse(JSON.stringify(json[k])) as SectionState[FormSection]
      if (k === 'integrations') {
        // Secrets never travel in exports: keep this environment's credentials.
        const n = next as SectionState['integrations']
        n.connectors?.forEach((c) => { const live = cur.integrations.connectors.find((x) => x.id === c.id); c.credentials = live ? live.credentials : c.credentials.filter((x) => x.value !== '<redacted>') })
      }
      const changes = diffValues(cur[k], next)
      if (changes.length) out.push({ section: k, next, changes })
    }
    setPlan(out)
    if (!out.length) toast.info('Imported file matches production — nothing to change')
  }

  const sampleFromSandbox = async () => {
    const cfg = await exportConfig() as Record<string, unknown> & SectionState
    cfg.$schema = 'https://schemas.soh.health/tenant-config/v3.json'
    cfg.tenant = 'tnt_mrd_7741_sbx'
    cfg.scheduling.booking.bufferMin = 10
    cfg.scheduling.reminders = cfg.scheduling.reminders.map((r) => (r.hoursBefore === 2 ? { ...r, whatsapp: true } : r))
    cfg.comms.quiet.start = '20:30'
    cfg.ai.features = cfg.ai.features.map((f) => (f.id === 'reply' ? { ...f, minConfidence: 0.8 } : f))
    cfg.escalation.rules = cfg.escalation.rules.map((r) => (r.id === 'rule-int' ? { ...r, enabled: true } : r))
    const text = JSON.stringify(cfg, null, 2)
    setPaste(text)
    buildPlan(text)
  }

  return (
    <SectionShell form={form} icon={<FlaskConical />} title="Environment & sandbox" subtitle="A safe sandbox for training and testing, configuration transfer between environments with a full diff, and the maintenance banner.">
      {(d) => (
        <>
          <Panel id="sandbox" title="Environments" hint="The sandbox is a separate tenant with synthetic or masked data. Nothing in it reaches real patients or live payment gateways.">
            {!env ? <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><Skeleton className="h-36 rounded-2xl" /><Skeleton className="h-36 rounded-2xl" /></div> : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-line p-4">
                  <div className="flex items-center justify-between gap-2"><div className="font-semibold">Production</div><Badge tone="success" dot>Live</Badge></div>
                  <dl className="mt-3 text-[13px] space-y-1.5">
                    <div className="flex justify-between gap-3"><dt className="text-muted">Tenant</dt><dd className="font-mono text-[12.5px]">{env.production.tenantId}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted">Release</dt><dd className="font-mono text-[12.5px]">{env.production.release}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted">Region</dt><dd className="text-right">ap-south-1 (Mumbai)</dd></div>
                  </dl>
                </div>
                <div className="rounded-2xl border border-line p-4">
                  <div className="flex items-center justify-between gap-2"><div className="font-semibold">Sandbox</div><Badge tone={progress !== null ? 'warning' : 'info'} dot>{progress !== null ? 'Refreshing' : 'Ready'}</Badge></div>
                  <dl className="mt-3 text-[13px] space-y-1.5">
                    <div className="flex justify-between gap-3"><dt className="text-muted">Tenant</dt><dd className="font-mono text-[12.5px]">{env.sandbox.tenantId}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted">Release</dt><dd className="font-mono text-[12.5px]">{env.sandbox.release}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted">Last refreshed</dt><dd>{ago(env.sandbox.lastRefresh)}</dd></div>
                  </dl>
                  {progress !== null ? <div className="mt-3"><Progress value={progress} /><div className="text-[12px] text-muted mt-1.5">{progress < 30 ? 'Snapshotting production configuration…' : progress < 70 ? 'Masking patient data (names, MRNs, phones)…' : 'Re-pointing gateways to test mode…'}</div></div>
                    : <Button size="sm" variant="secondary" className="mt-3" icon={<RefreshCw className="size-3.5" />} onClick={() => setRefresh(true)}>Refresh from production</Button>}
                </div>
              </div>
            )}
            <div className="mt-4">
              <Row label="Automatic refresh"><Select value={d.sandboxAutoRefresh} onChange={(ev) => set((x) => { x.sandboxAutoRefresh = ev.target.value as Environment['sandboxAutoRefresh'] })}><option value="never">Never</option><option value="weekly">Weekly, Sunday 01:00</option><option value="monthly">Monthly, 1st Sunday 01:00</option></Select></Row>
              <Row label="Mask patient data in sandbox" help="Required by your Data Processing Agreement. Uses consistent pseudonyms so test scenarios still make sense."><Toggle checked={d.maskPhiInSandbox} onChange={(v) => set((x) => { x.maskPhiInSandbox = v })} /></Row>
            </div>
          </Panel>

          <Panel id="transfer" title="Configuration transfer" hint="Export this tenant's configuration as JSON, or import a file from the sandbox. You see a full diff before anything changes. Secrets are never exported.">
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" loading={exporting} icon={<Download className="size-4" />} onClick={async () => {
                setExporting(true)
                try {
                  const cfg = await exportConfig()
                  const a = document.createElement('a')
                  a.href = URL.createObjectURL(new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' }))
                  a.download = `${brandSlug()}-config-v${String(cfg.configVersion)}.json`; a.click(); URL.revokeObjectURL(a.href)
                  toast.success(`Exported configuration v${String(cfg.configVersion)} — credentials redacted`)
                } finally { setExporting(false) }
              }}>Export production config</Button>
              <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={async (ev) => { const f = ev.target.files?.[0]; if (!f) return; const t = await f.text(); setPaste(t); buildPlan(t); ev.target.value = '' }} />
              <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => fileRef.current?.click()}>Import JSON file</Button>
              <Button variant="ghost" icon={<ArrowRightLeft className="size-4" />} onClick={sampleFromSandbox}>Compare with sandbox</Button>
            </div>
            <Textarea value={paste} onChange={(ev) => setPaste(ev.target.value)} placeholder='…or paste an export here ({"$schema": "https://schemas.soh.health/tenant-config/v3.json", …})' className="mt-3 font-mono text-[12px] min-h-[90px] max-h-[220px]" spellCheck={false} />
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <Button size="sm" variant="secondary" disabled={!paste.trim()} icon={<FileJson className="size-3.5" />} onClick={() => buildPlan(paste)}>Preview diff</Button>
              {(plan || paste) && <Button size="sm" variant="ghost" icon={<X className="size-3.5" />} onClick={() => { setPlan(null); setPaste(''); setParseErr('') }}>Clear</Button>}
            </div>
            {parseErr && <FieldError>{parseErr}</FieldError>}
            {plan && plan.length > 0 && (
              <div className="mt-4 space-y-3 animate-fade-up">
                <div className="text-[13.5px]"><b>{plan.reduce((n, p) => n + p.changes.length, 0)} changes</b> across {plan.length} section{plan.length > 1 ? 's' : ''} will be applied to <b>production</b>:</div>
                {plan.map((p) => (
                  <div key={p.section} className="rounded-2xl border border-line overflow-hidden">
                    <div className="px-4 py-2.5 bg-stone-50 border-b border-line text-[13px] font-medium flex items-center gap-2">{sectionOf(p.section)?.label}<span className="text-muted font-normal">· {p.changes.length}</span></div>
                    <div className="divide-y divide-line max-h-64 overflow-y-auto scroll-thin">{p.changes.map((c) => <ChangeRow key={c.path} c={c} flag={approvalReason(p.section, c)} />)}</div>
                  </div>
                ))}
                <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Reason</span><Input value={reason} onChange={(ev) => setReason(ev.target.value)} placeholder="e.g. Promote reminder changes tested in sandbox (CR-2083-117)" /></label>
                <div className="flex justify-end">
                  <Button loading={applying} disabled={reason.trim().length < 8} onClick={async () => {
                    setApplying(true)
                    try {
                      const results = []
                      for (const p of plan) results.push(await saveSection(p.section, p.next, `Import: ${reason.trim()}`, actor))
                      const pending = results.filter((r) => r.version.status === 'pending').length
                      toast.success(`Imported into ${results.length} section${results.length > 1 ? 's' : ''}${pending ? ` · ${pending} awaiting second-admin approval` : ''}`)
                      setPlan(null); setPaste(''); setReason('')
                    } catch (err) { toast.error(err instanceof Error ? err.message : 'Import failed') } finally { setApplying(false) }
                  }}>Apply to production</Button>
                </div>
              </div>
            )}
          </Panel>

          <Panel id="banner" title="Maintenance banner" hint="A banner across the top of the console and patient apps. Use for planned downtime or service notices."
            action={<Toggle checked={d.banner.enabled} onChange={(v) => set((x) => { x.banner.enabled = v })} />}>
            <div className="space-y-4">
              <div className={cn('rounded-2xl px-4 py-3 flex items-start gap-3 text-[13.5px]', d.banner.tone === 'info' && 'bg-sky-50 text-sky-900 border border-sky-200', d.banner.tone === 'warning' && 'bg-amber-50 text-amber-900 border border-amber-200', d.banner.tone === 'critical' && 'bg-rose-600 text-white')}>
                {d.banner.tone === 'info' ? <Info className="size-4 mt-0.5 shrink-0" /> : d.banner.tone === 'warning' ? <Megaphone className="size-4 mt-0.5 shrink-0" /> : <AlertTriangle className="size-4 mt-0.5 shrink-0" />}
                <span className="flex-1">{d.banner.message || 'Your message appears here'}</span>
                {!d.banner.enabled && <Badge>Preview</Badge>}
              </div>
              <div><Textarea value={d.banner.message} onChange={(ev) => set((x) => { x.banner.message = ev.target.value })} className="min-h-[70px]" /><div className="flex justify-between text-[12px] text-muted mt-1"><span>{e.message && <FieldError>{e.message}</FieldError>}</span><span className="tabular-nums">{d.banner.message.length}/240</span></div></div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Show from</span><Input type="datetime-local" value={d.banner.start} onChange={(ev) => set((x) => { x.banner.start = ev.target.value })} /></label>
                <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Until</span><Input type="datetime-local" value={d.banner.end} onChange={(ev) => set((x) => { x.banner.end = ev.target.value })} />{e.window && <FieldError>{e.window}</FieldError>}</label>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <div><div className="text-[13px] font-medium text-ink/80 mb-1.5">Tone</div><Segmented value={d.banner.tone} onChange={(v) => set((x) => { x.banner.tone = v })} options={[{ id: 'info', label: 'Info' }, { id: 'warning', label: 'Warning' }, { id: 'critical', label: 'Critical' }]} /></div>
                <div><div className="text-[13px] font-medium text-ink/80 mb-1.5">Audience</div><Segmented value={d.banner.audience} onChange={(v) => set((x) => { x.banner.audience = v })} options={[{ id: 'staff', label: 'Staff' }, { id: 'patients', label: 'Patients' }, { id: 'everyone', label: 'Everyone' }]} /></div>
              </div>
            </div>
          </Panel>

          <TypedConfirm open={refresh} onClose={() => setRefresh(false)} title="Refresh sandbox from production?" phrase="REFRESH SANDBOX" confirmLabel="Refresh sandbox"
            body={<>Sandbox data and configuration are replaced with a masked copy of production. Test accounts, test bookings and training scenarios created since the last refresh are lost. Takes about 20 minutes; sandbox users are signed out.</>}
            onConfirm={async () => {
              setProgress(5)
              const tick = setInterval(() => setProgress((p) => (p === null ? p : Math.min(95, p + 9))), 250)
              try { const r = await refreshSandbox(); setEnv(r); toast.success('Sandbox refreshed — masked copy of production is ready') } finally { clearInterval(tick); setProgress(null) }
            }} />
        </>
      )}
    </SectionShell>
  )
}
