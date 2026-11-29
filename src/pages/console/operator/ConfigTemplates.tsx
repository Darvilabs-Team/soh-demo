import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle, ArrowRight, Bell, CalendarClock, CheckCircle2, ChevronDown, Copy, GitBranch, GitCompare, History, Layers, Loader2, Minus, Plus, RefreshCw, RotateCcw, Send, Undo2, XCircle,
} from '../../../components/icons'
import { Badge, Button, Card, CardHeader, Checkbox, EmptyState, Field, Input, Modal, PageHeader, Progress, Select, Skeleton, Stat, Table, Tabs, Td, Textarea, Toggle } from '../../../components/ui'
import { useAsync, useToast } from '../../../lib/hooks'
import { cn, onTone } from '../../../lib/utils'
import { DIFF_32_31, H, SECTIONS, TPL_TYPES, op, type Rollout, type Section, type Template, type TplAssignment, type TplChange } from '../../../lib/mock/operator'
import { ConfirmTyped, HospitalCell, MiniStat, fmtD, fmtDY } from './kit'

type Tab = 'contents' | 'versions' | 'hospitals' | 'rollouts'
const verNum = (v: string) => Number(v.split('.')[0]) * 100 + Number(v.split('.')[1])
const latestPublished = (t: Template) => t.versions.filter((v) => v.status === 'published').sort((a, b) => verNum(b.version) - verNum(a.version))[0]

export default function ConfigTemplates() {
  const toast = useToast()
  const { data, loading, setData } = useAsync(() => op.templates())
  const [sel, setSel] = useState('tpl-ms')
  const [tab, setTab] = useState<Tab>('contents')
  const [wizard, setWizard] = useState(false)
  const [newVer, setNewVer] = useState(false)
  const tpl = data?.templates.find((t) => t.id === sel)
  const assign = data?.assign ?? []
  const rollouts = data?.rollouts ?? []
  const running = rollouts.find((r) => r.status === 'running')

  // Poll the running rollout until done.
  const ticking = useRef(false)
  useEffect(() => {
    if (!running || ticking.current) return
    ticking.current = true
    let stop = false
    ;(async () => {
      let r: Rollout = running
      while (!stop && r.status === 'running') {
        r = await op.tickRollout(r.id)
        const snap = r
        setData((d) => d && { ...d, rollouts: d.rollouts.map((x) => (x.id === snap.id ? snap : x)) })
      }
      if (!stop) {
        const fresh = await op.templates()
        setData(fresh)
        const failed = r.targets.filter((t) => t.status === 'failed').length
        if (failed) toast.error(`Rollout ${r.id} finished with ${failed} failure — review and retry`)
        else toast.success(`Rollout ${r.id} completed on ${r.targets.length} hospitals`)
      }
      ticking.current = false
    })()
    return () => { stop = true; ticking.current = false }
  }, [running?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const onLatest = assign.filter((a) => { const t = data?.templates.find((x) => x.id === a.templateId); return t && a.version === latestPublished(t).version }).length
  const drift = assign.filter((a) => a.overrides.length > 0).length

  return (
    <>
      <PageHeader eyebrow="Configuration baselines" title="Configuration templates"
        subtitle="Versioned baselines SOH maintains per hospital type and pushes to tenants: services & prices, appointment types, note templates, consents, notifications, AI defaults, roles and RPM programmes."
        actions={<>
          <Button variant="secondary" icon={<GitBranch className="size-4" />} onClick={() => setNewVer(true)}>New version</Button>
          <Button icon={<Send className="size-4" />} onClick={() => { setSel('tpl-ms'); setWizard(true) }}>Roll out v3.2</Button>
        </>} />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {loading || !data ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[124px] rounded-2xl" />) : <>
          <Stat label="Template families" value={data.templates.length} icon={<Layers />} hint={`${data.templates.reduce((a, t) => a + t.versions.length, 0)} versions tracked`} />
          <Stat label="Hospitals on latest version" value={`${onLatest} / ${assign.length}`} icon={<CheckCircle2 />} tone="success" hint={`${assign.length - onLatest} behind`} />
          <Stat label="Hospitals with local overrides" value={drift} icon={<GitCompare />} tone="warning" hint={`${assign.reduce((a, x) => a + x.overrides.length, 0)} overridden items`} />
          <Stat label="Last rollout" value={rollouts[0]?.id ?? '—'} icon={<History />} tone="ai" hint={rollouts[0] ? `${rollouts[0].status.replace(/-/g, ' ')} · ${fmtD(rollouts[0].scheduled)}` : ''} />
        </>}
      </div>

      <div className="grid xl:grid-cols-[320px_1fr] gap-6">
        <div className="space-y-3">
          {loading || !data ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[92px] rounded-2xl" />) : data.templates.map((t) => {
            const lv = latestPublished(t); const users = assign.filter((a) => a.templateId === t.id)
            const behind = users.filter((a) => a.version !== lv.version).length
            return (
              <button key={t.id} onClick={() => { setSel(t.id); setTab('contents') }} className={cn('w-full text-left rounded-2xl border p-4 transition cursor-pointer bg-surface', sel === t.id ? 'border-brand ring-2 ring-brand/15 shadow-card' : 'border-line hover:border-stone-300')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><div className="font-semibold text-[14px]">{TPL_TYPES.find((x) => x.id === t.type)!.name}</div><div className="text-[12px] text-muted mt-0.5">{t.name}</div></div>
                  <Badge tone="brand">v{lv.version}</Badge>
                </div>
                <div className="mt-3 flex items-center justify-between text-[12px]">
                  <div className="flex -space-x-1.5">{users.slice(0, 6).map((u) => <span key={u.hospitalId} title={H(u.hospitalId).name} className="size-6 rounded-md ring-2 ring-surface grid place-items-center text-[9px] font-semibold" style={onTone(H(u.hospitalId).brand)}>{H(u.hospitalId).short.slice(0, 2)}</span>)}</div>
                  <span className={cn(behind ? 'text-amber-700' : 'text-muted')}>{users.length} hospital{users.length !== 1 && 's'}{behind ? ` · ${behind} behind` : ''}</span>
                </div>
              </button>
            )
          })}
        </div>

        <div className="min-w-0">
          {!tpl ? <Skeleton className="h-[520px] rounded-2xl" /> : <>
            <Card className="p-5 mb-5 animate-fade-up">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0"><div className="text-[12px] font-semibold uppercase tracking-wider text-brand">{TPL_TYPES.find((x) => x.id === tpl.type)!.name}</div><div className="text-lg font-semibold mt-1">{tpl.name} · v{latestPublished(tpl).version}</div><p className="text-[13.5px] text-muted mt-1 max-w-2xl">{TPL_TYPES.find((x) => x.id === tpl.type)!.desc}</p></div>
                <div className="text-[12.5px] text-muted sm:text-right"><div>Released {fmtDY(latestPublished(tpl).released)}</div><div>by {latestPublished(tpl).author}</div></div>
              </div>
            </Card>
            <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[
              { id: 'contents', label: 'Contents' }, { id: 'versions', label: 'Versions & diff', count: tpl.versions.length },
              { id: 'hospitals', label: 'Hospitals & drift', count: assign.filter((a) => a.templateId === tpl.id).length },
              { id: 'rollouts', label: 'Rollouts', count: rollouts.filter((r) => r.templateId === tpl.id).length },
            ]} />
            {tab === 'contents' && <Contents tpl={tpl} />}
            {tab === 'versions' && <Versions tpl={tpl} />}
            {tab === 'hospitals' && <Hospitals tpl={tpl} assign={assign.filter((a) => a.templateId === tpl.id)} onChange={(a) => setData((d) => d && { ...d, assign: d.assign.map((x) => (x.hospitalId === a.hospitalId ? a : x)) })} onRollout={() => setWizard(true)} />}
            {tab === 'rollouts' && <Rollouts rollouts={rollouts.filter((r) => r.templateId === tpl.id)} onChange={(r) => setData((d) => d && { ...d, rollouts: d.rollouts.map((x) => (x.id === r.id ? r : x)) })} onRefresh={async () => setData(await op.templates())} />}
          </>}
        </div>
      </div>

      {data && <RolloutWizard open={wizard} onClose={() => setWizard(false)} tpl={data.templates.find((t) => t.id === 'tpl-ms')!} assign={assign.filter((a) => a.templateId === 'tpl-ms')}
        onCreated={(r) => { setData((d) => d && { ...d, rollouts: [r, ...d.rollouts] }); setWizard(false); setSel('tpl-ms'); setTab('rollouts') }} />}

      <NewVersion open={newVer} onClose={() => setNewVer(false)} tpl={tpl} />
    </>
  )
}

// ------------------------------------------------------------------ contents
function Contents({ tpl }: { tpl: Template }) {
  const [open, setOpen] = useState<Section | null>('Services & prices')
  const lv = latestPublished(tpl)
  return (
    <Card className="animate-fade-up divide-y divide-line">
      {SECTIONS.map((s) => (
        <div key={s}>
          <button onClick={() => setOpen(open === s ? null : s)} className="w-full flex items-center gap-3 px-5 py-3.5 text-left hover:bg-stone-50/60 cursor-pointer">
            <ChevronDown className={cn('size-4 text-stone-400 transition', open !== s && '-rotate-90')} />
            <span className="font-medium text-[14px] flex-1">{s}</span>
            <span className="text-[12.5px] text-muted tabular-nums">{lv.counts[s]} items</span>
          </button>
          {open === s && (
            <div className="px-5 pb-4 grid sm:grid-cols-2 gap-2">
              {tpl.sample[s].map((it) => (
                <div key={it.name} className="rounded-xl border border-line p-3">
                  <div className="text-[13.5px] font-medium">{it.name}</div>
                  <div className="text-[12.5px] text-muted mt-0.5">{it.detail}</div>
                  {it.tags && <div className="flex flex-wrap gap-1 mt-2">{it.tags.map((t) => <Badge key={t} tone={['EN', 'NE', 'HI'].includes(t) ? 'info' : t === 'Human review' ? 'ai' : 'neutral'} className="h-5 text-[11px]">{t}</Badge>)}</div>}
                </div>
              ))}
              {lv.counts[s] > tpl.sample[s].length && <div className="rounded-xl border border-dashed border-line p-3 text-[12.5px] text-muted grid place-items-center">+ {lv.counts[s] - tpl.sample[s].length} more in the template export</div>}
            </div>
          )}
        </div>
      ))}
    </Card>
  )
}

// ------------------------------------------------------------------ versions & diff
function Versions({ tpl }: { tpl: Template }) {
  const sorted = [...tpl.versions].sort((a, b) => verNum(b.version) - verNum(a.version))
  const pub = sorted.filter((v) => v.status !== 'draft')
  const [a, setA] = useState(pub[0]?.version ?? '')
  const [b, setB] = useState(pub[1]?.version ?? pub[0]?.version ?? '')
  const va = tpl.versions.find((v) => v.version === a)!; const vb = tpl.versions.find((v) => v.version === b)!
  const detailed: TplChange[] = tpl.id === 'tpl-ms' && ((a === '3.2' && b === '3.1') || (a === '3.1' && b === '3.2')) ? DIFF_32_31 : []
  return (
    <div className="space-y-5">
      <Card className="animate-fade-up">
        <CardHeader title="Version history" icon={<History />} />
        <div className="divide-y divide-line">
          {sorted.map((v) => (
            <div key={v.version} className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4 px-5 py-3.5">
              <div className="flex items-center gap-2 sm:w-[150px] shrink-0"><span className="font-mono font-semibold">v{v.version}</span><Badge tone={v.status === 'published' ? 'success' : v.status === 'draft' ? 'ai' : 'neutral'} dot>{v.status}</Badge></div>
              <div className="flex-1 text-[13.5px]">{v.notes}</div>
              <div className="text-[12px] text-muted sm:text-right shrink-0">{v.status === 'draft' ? `Planned ${fmtD(v.released)}` : fmtDY(v.released)}<br />{v.author}</div>
            </div>
          ))}
        </div>
      </Card>
      <Card className="animate-fade-up">
        <CardHeader title="Compare versions" subtitle="What changes for a hospital moving between versions" icon={<GitCompare />}
          action={<div className="flex items-center gap-2"><div className="w-24 shrink-0"><Select className="h-9" value={b} onChange={(e) => setB(e.target.value)}>{sorted.map((v) => <option key={v.version} value={v.version}>v{v.version}</option>)}</Select></div><ArrowRight className="size-4 text-stone-400" /><div className="w-24 shrink-0"><Select className="h-9" value={a} onChange={(e) => setA(e.target.value)}>{sorted.map((v) => <option key={v.version} value={v.version}>v{v.version}</option>)}</Select></div></div>} />
        <div className="px-5 pb-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
            {SECTIONS.map((s) => { const d = va.counts[s] - vb.counts[s]; return (
              <div key={s} className="rounded-xl border border-line p-2.5"><div className="text-[11.5px] text-muted truncate">{s}</div><div className="flex items-baseline gap-2 mt-0.5"><span className="font-semibold tabular-nums">{va.counts[s]}</span><span className={cn('text-[12px] tabular-nums', d > 0 ? 'text-emerald-600' : d < 0 ? 'text-rose-600' : 'text-muted')}>{d > 0 ? `+${d}` : d < 0 ? d : '±0'}</span></div></div>
            ) })}
          </div>
          {a === b ? <div className="text-[13.5px] text-muted">Pick two different versions to compare.</div> : detailed.length ? (
            <div className="rounded-xl border border-line overflow-hidden">
              {SECTIONS.filter((s) => detailed.some((c) => c.section === s)).map((s) => (
                <div key={s} className="border-b border-line last:border-0">
                  <div className="px-4 py-2 bg-stone-50 text-[12px] font-semibold uppercase tracking-wide text-muted">{s}</div>
                  {detailed.filter((c) => c.section === s).map((c, i) => (
                    <div key={i} className="flex gap-3 px-4 py-2.5 text-[13px] border-t border-line/60 first:border-0">
                      <span className={cn('size-5 rounded grid place-items-center shrink-0 mt-0.5', c.kind === 'added' ? 'bg-emerald-100 text-emerald-700' : c.kind === 'removed' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700')}>{c.kind === 'added' ? <Plus className="size-3" /> : c.kind === 'removed' ? <Minus className="size-3" /> : <RefreshCw className="size-3" />}</span>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">{c.item}</div>
                        <div className="flex flex-wrap gap-x-3 gap-y-1 mt-0.5 text-[12.5px]">
                          {c.before && <span className="text-rose-700 line-through decoration-rose-300">{c.before}</span>}
                          {c.after && <span className="text-emerald-700">{c.after}</span>}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : <div className="rounded-xl bg-stone-50 ring-1 ring-line p-4 text-[13.5px]"><b>Release notes v{va.version}:</b> {va.notes}<div className="text-[12.5px] text-muted mt-1">Item-level diff is generated on demand for older versions.</div></div>}
        </div>
      </Card>
    </div>
  )
}

// ------------------------------------------------------------------ hospitals & drift
function Hospitals({ tpl, assign, onChange, onRollout }: { tpl: Template; assign: TplAssignment[]; onChange: (a: TplAssignment) => void; onRollout: () => void }) {
  const toast = useToast()
  const nav = useNavigate()
  const lv = latestPublished(tpl)
  const [openH, setOpenH] = useState<string | null>(assign.find((a) => a.overrides.length)?.hospitalId ?? null)
  const resolve = (a: TplAssignment, idx: number, how: 'keep' | 'reset') => {
    const o = a.overrides[idx]
    onChange({ ...a, overrides: a.overrides.filter((_, i) => i !== idx) })
    toast.success(how === 'keep' ? `“${o.item}” marked as an approved local override for ${H(a.hospitalId).short}` : `“${o.item}” reset to template value at ${H(a.hospitalId).short}`)
  }
  return (
    <Card className="animate-fade-up">
      <CardHeader title="Hospitals using this template" subtitle={`Latest v${lv.version} · overrides kept unless reset`} icon={<Layers />}
        action={tpl.id === 'tpl-ms' && <Button size="sm" onClick={onRollout} icon={<Send className="size-3.5" />}>Roll out v{lv.version}</Button>} />
      <div className="divide-y divide-line">
        {assign.map((a) => {
          const behind = a.version !== lv.version; const h = H(a.hospitalId)
          return (
            <div key={a.hospitalId}>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-3.5">
                <div className="sm:w-[240px] shrink-0"><HospitalCell id={a.hospitalId} sub={`${'status' in h ? h.status : ''} · synced ${fmtD(a.lastSync)}`} link /></div>
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <Badge tone={behind ? 'warning' : 'success'} dot>v{a.version}{behind ? ` · ${Math.round((verNum(lv.version) - verNum(a.version)))} behind` : ' · latest'}</Badge>
                  {a.overrides.length ? <button onClick={() => setOpenH(openH === a.hospitalId ? null : a.hospitalId)} className="cursor-pointer"><Badge tone="ai">{a.overrides.length} local override{a.overrides.length > 1 && 's'} <ChevronDown className={cn('size-3 transition', openH !== a.hospitalId && '-rotate-90')} /></Badge></button> : <Badge tone="neutral">No drift</Badge>}
                </div>
                <Button size="sm" variant="ghost" onClick={() => nav('/app/tenants')}>Tenant <ArrowRight className="size-3.5" /></Button>
              </div>
              {openH === a.hospitalId && a.overrides.length > 0 && (
                <div className="px-5 pb-4">
                  <div className="rounded-xl border border-line overflow-hidden">
                    <Table head={['Section', 'Item', 'Hospital value', 'Template value', '']}>
                      {a.overrides.map((o, i) => (
                        <tr key={o.item}>
                          <Td className="whitespace-nowrap text-[12.5px] text-muted">{o.section}</Td>
                          <Td className="font-medium text-[13px] min-w-[180px]">{o.item}</Td>
                          <Td className="text-[13px] text-violet-700 min-w-[160px]">{o.local}</Td>
                          <Td className="text-[13px] text-muted min-w-[160px]">{o.template}</Td>
                          <Td><div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => resolve(a, i, 'keep')}>Approve local</Button><Button size="sm" variant="ghost" onClick={() => resolve(a, i, 'reset')}>Reset</Button></div></Td>
                        </tr>
                      ))}
                    </Table>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

// ------------------------------------------------------------------ rollouts
function Rollouts({ rollouts, onChange, onRefresh }: { rollouts: Rollout[]; onChange: (r: Rollout) => void; onRefresh: () => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const [rb, setRb] = useState<{ ro: Rollout; hospitalId?: string } | null>(null)
  const [rbBusy, setRbBusy] = useState(false)
  if (!rollouts.length) return <Card><EmptyState icon={<Send />} title="No rollouts yet" body="Rollouts of this template to hospitals will appear here with per-hospital results." /></Card>
  const retry = async (ro: Rollout, hid: string) => { setBusy(hid); const r = await op.retryTarget(ro.id, hid); setBusy(null); onChange(r); onRefresh(); toast.success(`${H(hid).short} now on v${ro.version}`) }
  const doRollback = async () => {
    if (!rb) return
    setRbBusy(true); const r = await op.rollback(rb.ro.id, rb.hospitalId); setRbBusy(false); onChange(r); onRefresh(); setRb(null)
    toast.success(rb.hospitalId ? `${H(rb.hospitalId).short} restored to v${rb.ro.from} from snapshot` : `${rb.ro.id} rolled back on all hospitals to v${rb.ro.from}`)
  }
  return (
    <div className="space-y-5">
      {rollouts.map((ro) => {
        const done = ro.targets.filter((t) => ['success', 'failed', 'rolled-back', 'skipped'].includes(t.status)).length
        return (
          <Card key={ro.id} className="animate-fade-up">
            <CardHeader title={<span className="flex flex-wrap items-center gap-2">{ro.id} · v{ro.from} → v{ro.version} <Badge tone={ro.status === 'completed' ? 'success' : ro.status === 'running' ? 'brand' : ro.status === 'scheduled' ? 'info' : ro.status === 'rolled-back' ? 'neutral' : 'warning'} dot>{ro.status.replace(/-/g, ' ')}</Badge></span>}
              subtitle={`${ro.status === 'scheduled' ? 'Scheduled for' : 'Started'} ${fmtDY(ro.scheduled)} ${new Date(ro.scheduled).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · window ${ro.window} · by ${ro.createdBy}`}
              icon={ro.status === 'running' ? <Loader2 className="animate-spin" /> : <Send />}
              action={ro.status !== 'running' && ro.status !== 'rolled-back' && ro.targets.some((t) => t.status === 'success') && <Button size="sm" variant="ghost" icon={<Undo2 className="size-3.5" />} onClick={() => setRb({ ro })}>Roll back all</Button>} />
            <div className="px-5 pb-2"><Progress value={(done / ro.targets.length) * 100} tone={ro.targets.some((t) => t.status === 'failed') ? 'warning' : 'brand'} className="h-1.5" /><div className="text-[12px] text-muted mt-1.5 tabular-nums">{done} of {ro.targets.length} hospitals processed</div></div>
            <div className="divide-y divide-line">
              {ro.targets.map((t) => (
                <div key={t.hospitalId} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-5 py-3">
                  <div className="sm:w-[220px] shrink-0"><HospitalCell id={t.hospitalId} sub={`${t.changes} changes · ${t.conflicts} conflicts${t.keepLocal ? ' · keep local' : ''}`} size="sm" /></div>
                  <div className="flex-1 min-w-0 text-[13px]">
                    <div className="flex items-center gap-2">
                      {t.status === 'success' && <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />}
                      {t.status === 'failed' && <XCircle className="size-4 text-rose-600 shrink-0" />}
                      {t.status === 'running' && <Loader2 className="size-4 text-brand animate-spin shrink-0" />}
                      {t.status === 'queued' && <CalendarClock className="size-4 text-stone-400 shrink-0" />}
                      {t.status === 'rolled-back' && <RotateCcw className="size-4 text-stone-500 shrink-0" />}
                      <span className="font-medium capitalize">{t.status.replace('-', ' ')}</span><span className="text-muted truncate">· {t.step}</span>
                    </div>
                    {t.error && <div className="text-[12.5px] text-rose-700 mt-1">{t.error}</div>}
                  </div>
                  <div className="flex gap-1 shrink-0">
                    {t.status === 'failed' && <Button size="sm" variant="secondary" loading={busy === t.hospitalId} icon={<RefreshCw className="size-3.5" />} onClick={() => retry(ro, t.hospitalId)}>Import prices & retry</Button>}
                    {t.status === 'success' && ro.status !== 'running' && <Button size="sm" variant="ghost" onClick={() => setRb({ ro, hospitalId: t.hospitalId })}>Roll back</Button>}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )
      })}
      <ConfirmTyped open={!!rb} onClose={() => setRb(null)} loading={rbBusy} onConfirm={doRollback} phrase="ROLLBACK" cta="Roll back"
        title={rb?.hospitalId ? `Roll back ${H(rb.hospitalId).short}` : `Roll back ${rb?.ro.id}`}
        body={<>Restores the pre-rollout snapshot (v{rb?.ro.from}) for {rb?.hospitalId ? H(rb.hospitalId).name : 'every hospital in this rollout'}. Bookings, notes and payments made since are untouched; only configuration is restored. Hospital admins are notified.</>} />
    </div>
  )
}

// ------------------------------------------------------------------ rollout wizard
function RolloutWizard({ open, onClose, tpl, assign, onCreated }: { open: boolean; onClose: () => void; tpl: Template; assign: TplAssignment[]; onCreated: (r: Rollout) => void }) {
  const toast = useToast()
  const target = latestPublished(tpl).version
  const eligible = assign.filter((a) => a.version !== target)
  const [step, setStep] = useState(1)
  const [picked, setPicked] = useState<string[]>([])
  const [keep, setKeep] = useState<Record<string, boolean>>({})
  const [when, setWhen] = useState<'now' | 'tonight' | 'custom'>('tonight')
  const [custom, setCustom] = useState(() => new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 16))
  const [notify, setNotify] = useState(true)
  const [note, setNote] = useState('Multispeciality baseline v3.2: AI Scribe consent v3, HF RPM thresholds, 14 new day-care services. Local price overrides are kept.')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    setStep(1); setConfirm(false)
    setPicked(eligible.filter((a) => H(a.hospitalId).status !== 'suspended').map((a) => a.hospitalId))
    setKeep(Object.fromEntries(eligible.map((a) => [a.hospitalId, true])))
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const changesFor = (a: TplAssignment) => DIFF_32_31.length + (a.version === '3.0' ? 9 : a.version === '2.9' ? 21 : 0)
  const conflictsFor = (a: TplAssignment) => a.overrides.filter((o) => DIFF_32_31.some((c) => c.item === o.item) || o.template.includes('v3.2')).length
  const preview = useMemo(() => eligible.filter((a) => picked.includes(a.hospitalId)), [eligible, picked])
  const tonight = () => { const d = new Date(); d.setHours(23, 0, 0, 0); if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1); return d.toISOString() }
  const create = async () => {
    setBusy(true)
    const scheduled = when === 'now' ? new Date().toISOString() : when === 'tonight' ? tonight() : new Date(custom).toISOString()
    const r = await op.createRollout({ templateId: tpl.id, version: target, from: preview[0]?.version ?? '3.1', scheduled, createdBy: 'Rohan Shrestha', window: when === 'now' ? 'Immediate' : when === 'tonight' ? 'Tonight 23:00 local' : 'Custom',
      targets: preview.map((a) => ({ hospitalId: a.hospitalId, status: 'queued', step: when === 'now' ? 'Waiting' : 'Scheduled', changes: changesFor(a), conflicts: conflictsFor(a), keepLocal: keep[a.hospitalId] ?? true })) })
    setBusy(false); setConfirm(false)
    toast.success(r.status === 'running' ? `${r.id} started on ${preview.length} hospitals` : `${r.id} scheduled for ${fmtDY(scheduled)} 23:00 — ${notify ? 'hospital admins notified' : 'no notification sent'}`)
    onCreated(r)
  }
  return (
    <>
      <Modal open={open && !confirm} onClose={onClose} size="xl" title={`Roll out ${tpl.name} v${target}`} subtitle={`Step ${step} of 3 · ${['Choose hospitals', 'Preview changes per hospital', 'Schedule'][step - 1]}`}
        footer={<>
          {step > 1 && <Button variant="ghost" onClick={() => setStep(step - 1)}>Back</Button>}
          <span className="flex-1" />
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          {step < 3 ? <Button disabled={!picked.length} onClick={() => setStep(step + 1)}>Continue</Button> : <Button icon={<Send className="size-4" />} onClick={() => setConfirm(true)}>{when === 'now' ? `Start rollout to ${picked.length} hospitals` : `Schedule for ${picked.length} hospitals`}</Button>}
        </>}>
        {step === 1 && (
          <div className="space-y-2">
            {eligible.map((a) => {
              const susp = H(a.hospitalId).status === 'suspended'
              return (
                <label key={a.hospitalId} className={cn('flex items-center gap-3 rounded-xl border p-3 cursor-pointer', picked.includes(a.hospitalId) ? 'border-brand bg-brand-50/40' : 'border-line', susp && 'opacity-60 cursor-not-allowed')}>
                  <input type="checkbox" disabled={susp} checked={picked.includes(a.hospitalId)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, a.hospitalId] : p.filter((x) => x !== a.hospitalId)))} className="size-4 accent-[var(--brand)]" />
                  <div className="flex-1 min-w-0"><HospitalCell id={a.hospitalId} sub={susp ? 'Suspended — excluded until reinstated' : `on v${a.version} · ${a.overrides.length} local override${a.overrides.length !== 1 ? 's' : ''}`} /></div>
                  <Badge tone={a.version === '3.1' ? 'info' : 'warning'}>v{a.version} → v{target}</Badge>
                </label>
              )
            })}
            <p className="text-[12.5px] text-muted pt-2">Hospitals already on v{target}: {assign.filter((a) => a.version === target).map((a) => H(a.hospitalId).short).join(', ') || 'none'}.</p>
          </div>
        )}
        {step === 2 && (
          <div className="space-y-3">
            {preview.map((a) => {
              const conf = a.overrides.filter((o) => DIFF_32_31.some((c) => c.item === o.item) || o.template.includes('v3.2'))
              const cur = H(a.hospitalId).currency
              return (
                <div key={a.hospitalId} className="rounded-xl border border-line p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <HospitalCell id={a.hospitalId} sub={`v${a.version} → v${target}`} />
                    <div className="flex flex-wrap gap-1.5"><Badge tone="brand">{changesFor(a)} changes</Badge>{conf.length > 0 && <Badge tone="warning">{conf.length} conflict{conf.length > 1 && 's'}</Badge>}{cur !== 'NPR' && <Badge tone="info">prices converted to {cur}</Badge>}</div>
                  </div>
                  <div className="grid sm:grid-cols-4 gap-2 mt-3 text-[12.5px]">
                    {[['Services', `+14 new · 2 repriced · 1 retired`], ['Consents', 'AI Scribe v3 · day-care'], ['Notifications', 'NE reminder shortened'], ['RPM', 'HF weight alert +2 kg/3 d']].map(([l, v]) => <div key={l} className="rounded-lg bg-stone-50 p-2"><div className="text-muted">{l}</div><div className="font-medium">{v}</div></div>)}
                  </div>
                  {conf.length > 0 && (
                    <div className="mt-3 rounded-lg bg-amber-50 ring-1 ring-amber-200 p-3 text-[12.5px]">
                      <div className="flex items-center gap-1.5 font-medium text-amber-900"><AlertTriangle className="size-3.5" />Local overrides affected</div>
                      <ul className="mt-1.5 space-y-1 text-amber-900/90">{conf.map((o) => <li key={o.item}>{o.item}: hospital <b>{o.local}</b> vs template <b>{o.template}</b></li>)}</ul>
                      <div className="mt-2"><Checkbox checked={keep[a.hospitalId] ?? true} onChange={(v) => setKeep((k) => ({ ...k, [a.hospitalId]: v }))} label={<span className="text-[12.5px]">Keep hospital’s local values (recommended)</span>} /></div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
        {step === 3 && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-3 gap-2">
              {([['now', 'Now', 'Start immediately, one hospital at a time'], ['tonight', 'Tonight 23:00', 'Each hospital’s local maintenance window'], ['custom', 'Pick date & time', 'e.g. after a hospital’s month-end close']] as const).map(([id, l, d]) => (
                <button key={id} onClick={() => setWhen(id)} className={cn('text-left rounded-xl border p-3 cursor-pointer', when === id ? 'border-brand ring-2 ring-brand/15' : 'border-line hover:border-stone-300')}><div className="text-sm font-medium">{l}</div><div className="text-[12px] text-muted mt-0.5">{d}</div></button>
              ))}
            </div>
            {when === 'custom' && <Field label="Start at"><Input type="datetime-local" value={custom} onChange={(e) => setCustom(e.target.value)} /></Field>}
            <Toggle checked={notify} onChange={setNotify} label="Notify hospital admins" description="Email + in-app notice with the change summary 24 h before (or immediately for “Now”)" />
            <Field label="Change note for hospitals"><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            <div className="grid grid-cols-3 gap-2"><MiniStat label="Hospitals" value={picked.length} /><MiniStat label="Total changes" value={preview.reduce((a, x) => a + changesFor(x), 0)} /><MiniStat label="Conflicts" value={preview.reduce((a, x) => a + conflictsFor(x), 0)} tone="warning" /></div>
            <p className="text-[12.5px] text-muted">A configuration snapshot is taken per hospital before changes; any hospital can be rolled back individually.</p>
          </div>
        )}
      </Modal>
      <ConfirmTyped open={confirm} onClose={() => setConfirm(false)} danger={false} loading={busy} onConfirm={create} phrase={`ROLLOUT ${target}`} cta={when === 'now' ? 'Start rollout' : 'Schedule rollout'}
        title={`Confirm rollout of v${target}`} body={<>Pushes {preview.reduce((a, x) => a + changesFor(x), 0)} configuration changes to {picked.length} live hospitals: {preview.map((a) => H(a.hospitalId).short).join(', ')}.</>} />
    </>
  )
}

function NewVersion({ open, onClose, tpl }: { open: boolean; onClose: () => void; tpl?: Template }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [notes, setNotes] = useState('')
  if (!tpl) return null
  const lv = latestPublished(tpl)
  const next = `${lv.version.split('.')[0]}.${Number(lv.version.split('.')[1]) + 1}`
  return (
    <Modal open={open} onClose={onClose} title={`New version of ${tpl.name}`} subtitle={`Creates draft v${tpl.versions.some((v) => v.version === next) ? next + '.1' : next} by cloning v${lv.version}. Drafts are not visible to hospitals.`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} icon={<Copy className="size-4" />} onClick={async () => { setBusy(true); await new Promise((r) => setTimeout(r, 900)); setBusy(false); onClose(); toast.success(`Draft created — editing opens in the template editor for ${tpl.name}`) }}>Create draft</Button></>}>
      <Field label="What will change?" hint="Shown to hospital admins in the rollout notice"><Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. WhatsApp interactive list booking, Phase-2 pharmacy order types" /></Field>
      <div className="mt-4 flex items-center gap-2 text-[12.5px] text-muted"><Bell className="size-3.5" />Pooja Adhikari (template owner) will be asked to review before publishing.</div>
    </Modal>
  )
}
