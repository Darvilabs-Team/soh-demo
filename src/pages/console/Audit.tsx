import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, ClipboardCheck, Download, FileClock, FolderSearch, Gauge, Lock, ShieldCheck } from '../../components/icons'
import { Badge, Button, Card, PageHeader, SkeletonRows, Stat, Tabs } from '../../components/ui'
import { api } from '../../lib/api'
import { useAsync, useSession } from '../../lib/hooks'
import { accessReviews, ANOMALIES, auditHistory, chainOf, FRAMEWORKS, fromLive, investigations, subscribeAudit, type AuditX } from '../../lib/mock/auditx'
import { ago } from '../../lib/utils'
import { FrameworkCards, fwScore, IntegrityTab, InvestigationsTab, ReviewsTab } from './admin/audit/Governance'
import { AuditDrawer } from './admin/audit/shared'
import { AccessTab, AdminTab, AiTab, EventsTab, ExportModal, ExportsTab, LoginsTab, PhiTab } from './admin/audit/Tabs'
import { Mounted } from '../../components/motion'

type TabId = 'all' | 'phi' | 'logins' | 'admin' | 'exports' | 'access' | 'ai' | 'reviews' | 'investigations' | 'integrity'
const TAB_LABEL: Record<TabId, string> = {
  all: 'All events', phi: 'PHI access', logins: 'Logins & sessions', admin: 'Admin & config changes', exports: 'Data exports & sharing', access: 'Break-glass & support',
  ai: 'AI decisions', reviews: 'Access reviews', investigations: 'Investigations', integrity: 'Retention & integrity',
}
const ADMIN_TABS: TabId[] = ['all', 'phi', 'logins', 'admin', 'exports', 'access', 'ai', 'reviews', 'investigations', 'integrity']
const MGMT_TABS: TabId[] = ['all', 'ai', 'reviews', 'investigations', 'integrity']

export default function Audit() {
  const { role } = useSession()
  const isAdmin = role === 'admin'
  const redact = !isAdmin
  const tabs = isAdmin ? ADMIN_TABS : MGMT_TABS
  const [sp, setSp] = useSearchParams()
  const raw = sp.get('tab') === 'changes' || sp.get('tab') === 'config' ? 'admin' : sp.get('tab')
  const tab = (tabs.includes(raw as TabId) ? raw : 'all') as TabId
  const setTab = (t: TabId) => { const n = new URLSearchParams(sp); if (t === 'all') n.delete('tab'); else n.set('tab', t); setSp(n, { replace: true }) }

  const live = useAsync(() => api.audit())
  const hist = useAsync(() => auditHistory())
  useEffect(() => subscribeAudit(() => { hist.reload(); live.reload() }), []) // eslint-disable-line react-hooks/exhaustive-deps
  const cases = useAsync(() => investigations(), [hist.data?.length])
  const reviews = useAsync(() => accessReviews(), [hist.data?.length])
  const [open, setOpen] = useState<AuditX | null>(null)
  const [exportOpen, setExportOpen] = useState(false)

  const rows = useMemo(() => {
    const l = (live.data ?? []).map(fromLive)
    const all = [...l, ...(hist.data ?? [])].sort((a, b) => (a.at < b.at ? 1 : -1))
    // Leadership sees governance-level events only; sign-in and break-glass detail stays with the privacy office.
    return isAdmin ? all : all.filter((e) => !['login', 'breakglass', 'support'].includes(e.cat))
  }, [live.data, hist.data, isAdmin])
  const chain = useMemo(() => chainOf(rows), [rows])
  const loading = live.loading || hist.loading

  const posture = Math.round(FRAMEWORKS.reduce((s, f) => s + fwScore(f).pct, 0) / FRAMEWORKS.length)
  const findings = FRAMEWORKS.reduce((s, f) => s + f.controls.filter((c) => c.status !== 'met').length, 0)
  const openCases = cases.data?.filter((c) => c.status !== 'closed').length
  const revItems = reviews.data?.flatMap((g) => g.items)
  const revPct = revItems ? Math.round((revItems.filter((i) => i.decision !== 'pending').length / revItems.length) * 100) : null
  const count = (t: TabId) => t === 'all' ? rows.length : t === 'phi' ? rows.filter((e) => e.cat === 'phi').length : t === 'logins' ? rows.filter((e) => e.cat === 'login').length : t === 'admin' ? rows.filter((e) => e.cat === 'admin' && e.diff).length
    : t === 'exports' ? rows.filter((e) => e.cat === 'export').length : t === 'ai' ? rows.filter((e) => e.cat === 'ai').length : undefined

  return (
    <div className="min-w-0">
      <PageHeader
        eyebrow={isAdmin ? 'Administration' : 'Governance'}
        title="Audit & compliance"
        subtitle={isAdmin ? 'Tamper-evident record of every access, change, export and AI decision — with investigations, access reviews and SIEM streaming.' : 'Read-only compliance overview for leadership: posture, open findings, investigations and access-review progress.'}
        actions={<>
          <Badge tone="success" dot>Chain verified · {ago(new Date(Date.now() - 4 * 60000).toISOString())}</Badge>
          <Button icon={<Download className="size-4" />} onClick={() => setExportOpen(true)}>{isAdmin ? 'Export' : 'Request export'}</Button>
        </>}
      />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6 animate-fade-up">
        <Stat label="Compliance posture" value={`${posture}%`} icon={<Gauge />} tone={posture >= 95 ? 'success' : 'warning'} hint={`${FRAMEWORKS.length} frameworks`} />
        <Stat label="Open findings" value={findings} icon={<AlertTriangle />} tone="warning" hint="partial controls" />
        <Stat label="Open investigations" value={openCases ?? '—'} icon={<FolderSearch />} tone="danger" hint={`${ANOMALIES.length} anomalies this week`} />
        <Stat label="Access review" value={revPct == null ? '—' : `${revPct}%`} icon={<ClipboardCheck />} tone={revPct === 100 ? 'success' : 'brand'} hint="Q4 2026 campaign" />
        <div className="col-span-2 lg:col-span-1"><Stat label="Events retained" value="4.81M" icon={<ShieldCheck />} tone="success" hint="7 years · WORM" /></div>
      </div>

      <FrameworkCards />

      {!isAdmin && (
        <div className="mb-4 rounded-xl bg-stone-50 border border-line px-4 py-3 text-[12.5px] text-muted flex gap-2 animate-fade-up"><Lock className="size-4 shrink-0 mt-0.5" />You have a read-only view. Patient names are masked and AI inputs/outputs withheld; sign-in, break-glass and support-session detail is restricted to the privacy office (practice admin and DPO). Exports you request need DPO approval.</div>
      )}

      <Card className="mb-6 animate-fade-up overflow-hidden min-w-0">
        <div className="px-3 pt-2"><Tabs value={tab} onChange={setTab} tabs={tabs.map((t) => ({ id: t, label: TAB_LABEL[t], count: loading ? undefined : count(t) }))} /></div>
        <div className="pt-4">
          {loading ? <SkeletonRows rows={8} /> : <>
            {tab === 'all' && <EventsTab rows={rows} onOpen={setOpen} redact={redact} />}
            {tab === 'phi' && <PhiTab rows={rows} onOpen={setOpen} />}
            {tab === 'logins' && <LoginsTab rows={rows} onOpen={setOpen} />}
            {tab === 'admin' && <AdminTab rows={rows} onOpen={setOpen} />}
            {tab === 'exports' && <ExportsTab rows={rows} onOpen={setOpen} canApprove={isAdmin} onRequest={() => setExportOpen(true)} />}
            {tab === 'access' && <AccessTab rows={rows} onOpen={setOpen} canAct={isAdmin} />}
            {tab === 'ai' && <AiTab rows={rows} onOpen={setOpen} redact={redact} />}
            {tab === 'reviews' && <ReviewsTab canAct={isAdmin} />}
            {tab === 'investigations' && <InvestigationsTab rows={rows} canAct={isAdmin} onOpenEvent={setOpen} redact={redact} />}
            {tab === 'integrity' && <IntegrityTab canEdit={isAdmin} />}
          </>}
        </div>
      </Card>

      <p className="text-[12px] text-muted flex items-center gap-1.5 animate-fade-up"><FileClock className="size-3.5" />Viewing this page is itself recorded. Events from your current session appear with a “This session” tag.</p>

      <Mounted value={open}>{(open, isOpen) => <AuditDrawer open={isOpen} e={open} chain={chain} redact={redact} onClose={() => setOpen(null)} />}</Mounted>
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} defaultScope={tab === 'all' || !['phi', 'logins', 'admin', 'exports', 'access', 'ai'].includes(tab) ? 'All events' : TAB_LABEL[tab].replace('Admin & config changes', 'Admin & configuration changes').replace('Break-glass & support', 'Break-glass & support access')} total={Math.max(1, rows.length)} onDone={() => { if (tab !== 'exports' && isAdmin) setTab('exports') }} />
    </div>
  )
}
