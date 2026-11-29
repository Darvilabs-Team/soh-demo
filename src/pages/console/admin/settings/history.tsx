import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bell, Check, ChevronDown, History, RotateCcw, Search, ShieldAlert, Undo2, X } from '../../../../components/icons'
import { Avatar, Badge, Button, Card, EmptyState, Input, Modal, Select, SkeletonRows, Textarea } from '../../../../components/ui'
import { useAsync, useToast } from '../../../../lib/hooks'
import { ago, cn, fmtDate, fmtTime } from '../../../../lib/utils'
import { approvalReason, decideVersion, listVersions, remindApprovers, revertToVersion, type Version } from '../../../../lib/mock/settings'
import { ChangeRow, useActor } from './kit'
import { SECTIONS, sectionOf } from './meta'

const TONE = { applied: 'success', pending: 'warning', rejected: 'danger', withdrawn: 'neutral' } as const
const LABEL = { applied: 'Applied', pending: 'Pending approval', rejected: 'Rejected', withdrawn: 'Withdrawn' }

export default function HistorySection() {
  const [params, setParams] = useSearchParams()
  const actor = useActor()
  const toast = useToast()
  const { data, loading, reload } = useAsync(listVersions, [])
  const status = params.get('status') ?? 'all'
  const section = params.get('filter') ?? 'all'
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [revert, setRevert] = useState<Version | null>(null)
  const [decide, setDecide] = useState<{ v: Version; kind: 'approve' | 'reject' | 'withdraw' } | null>(null)
  const setFilter = (k: string, v: string) => { const n = new URLSearchParams(params); if (v === 'all') n.delete(k); else n.set(k, v); setParams(n, { replace: true }) }
  const list = useMemo(() => (data ?? []).filter((v) => (status === 'all' || v.status === status) && (section === 'all' || v.section === section) && (!q.trim() || `${v.reason} ${v.author} ${v.changes.map((c) => c.label).join(' ')}`.toLowerCase().includes(q.toLowerCase().trim()))), [data, status, section, q])
  const pending = (data ?? []).filter((v) => v.status === 'pending')
  const latestApplied = (data ?? []).find((v) => v.status === 'applied')

  return (
    <div className="min-w-0">
      <div className="flex items-start gap-3.5 mb-5">
        <div className="size-11 shrink-0 rounded-2xl bg-brand-50 text-brand grid place-items-center"><History className="size-5" /></div>
        <div className="min-w-0">
          <h2 className="text-[22px] font-semibold tracking-tight leading-tight">Change history</h2>
          <p className="text-sm text-muted mt-1 max-w-2xl">Every saved change is a numbered configuration version with its author, reason and exact diff. Risky changes wait for a second administrator (four-eyes) before they take effect.</p>
        </div>
      </div>

      {pending.length > 0 && status !== 'pending' && (
        <button type="button" onClick={() => setFilter('status', 'pending')} className="w-full mb-5 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13.5px] text-amber-900 text-left cursor-pointer hover:bg-amber-100/70">
          <ShieldAlert className="size-4 shrink-0" /><span className="flex-1"><b>{pending.length} change{pending.length > 1 ? 's' : ''} awaiting approval</b> — {pending.filter((v) => v.author !== actor).length} need your decision.</span>
        </button>
      )}

      <Card className="p-3 md:p-4 mb-4 flex flex-col md:flex-row gap-2">
        <Input icon={<Search />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reason, author or setting" className="flex-1" />
        <Select value={section} onChange={(e) => setFilter('filter', e.target.value)} className="md:w-56" aria-label="Section"><option value="all">All sections</option>{SECTIONS.filter((s) => s.id !== 'history').map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select>
        <Select value={status} onChange={(e) => setFilter('status', e.target.value)} className="md:w-48" aria-label="Status"><option value="all">All statuses</option><option value="applied">Applied</option><option value="pending">Pending approval</option><option value="rejected">Rejected</option><option value="withdrawn">Withdrawn</option></Select>
      </Card>

      <Card className="overflow-hidden">
        {loading ? <SkeletonRows rows={6} /> : !list.length ? <EmptyState icon={<History />} title="No versions match" body="Clear the filters to see the full history." /> : (
          <ol className="divide-y divide-line">
            {list.map((v) => {
              const isOpen = open === v.id
              const sec = sectionOf(v.section)
              return (
                <li key={v.id}>
                  <button type="button" onClick={() => setOpen(isOpen ? null : v.id)} className="w-full text-left px-4 md:px-5 py-4 flex items-start gap-3 hover:bg-stone-50/60 cursor-pointer">
                    <Avatar name={v.author} size={34} />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-mono text-[11.5px] px-1.5 py-0.5 rounded-md bg-stone-100">v{v.number}</span>
                        <span className="font-medium text-[14px]">{sec?.label}</span>
                        <Badge tone={TONE[v.status]} dot>{LABEL[v.status]}</Badge>
                        {v.revertOf && <Badge tone="info"><Undo2 className="size-3" /> Revert of v{v.revertOf}</Badge>}
                        {v === latestApplied && <Badge tone="brand">Current</Badge>}
                      </div>
                      <p className="text-[13px] text-ink/80 mt-1 line-clamp-2">{v.reason}</p>
                      <div className="text-[12px] text-muted mt-1">{v.author} · {v.authorRole} · {fmtDate(v.at)} {fmtTime(v.at)} ({ago(v.at)}) · {v.changes.length} change{v.changes.length > 1 ? 's' : ''}</div>
                    </div>
                    <ChevronDown className={cn('size-4 text-muted shrink-0 mt-1 transition', isOpen && 'rotate-180')} />
                  </button>
                  {isOpen && (
                    <div className="px-4 md:px-5 pb-5 md:pl-[66px] animate-fade-up">
                      <div className="rounded-2xl border border-line divide-y divide-line">{v.changes.map((c) => <ChangeRow key={c.path} c={c} flag={approvalReason(v.section, c)} />)}</div>
                      {v.approval && (v.approval.approver || v.approval.reasons.length > 0 || v.status === 'withdrawn') && (
                        <div className="mt-3 rounded-2xl bg-stone-50 border border-line px-4 py-3 text-[13px]">
                          {v.status === 'pending' ? <>Needs approval because: <b>{v.approval.reasons.join(', ')}</b>. Any administrator other than {v.author} can decide.</>
                            : v.status === 'withdrawn' ? <>Withdrawn by {v.author} {v.approval.decidedAt && ago(v.approval.decidedAt)}.</>
                            : <>{v.status === 'rejected' ? 'Rejected' : 'Approved'} by <b>{v.approval.approver}</b>{v.approval.decidedAt && <> · {ago(v.approval.decidedAt)}</>}{v.approval.note && <> — “{v.approval.note}”</>}</>}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2 mt-3">
                        {v.status === 'pending' && v.author !== actor && <>
                          <Button size="sm" icon={<Check className="size-3.5" />} onClick={() => setDecide({ v, kind: 'approve' })}>Approve</Button>
                          <Button size="sm" variant="secondary" icon={<X className="size-3.5" />} onClick={() => setDecide({ v, kind: 'reject' })}>Reject</Button>
                        </>}
                        {v.status === 'pending' && v.author === actor && <>
                          <Button size="sm" variant="secondary" icon={<Bell className="size-3.5" />} onClick={async () => { const who = await remindApprovers(v.id); toast.success(`Reminder sent to ${who.join(' and ')}`) }}>Remind approvers</Button>
                          <Button size="sm" variant="ghost" onClick={() => setDecide({ v, kind: 'withdraw' })}>Withdraw</Button>
                        </>}
                        {v.status === 'applied' && v !== latestApplied && <Button size="sm" variant="secondary" icon={<RotateCcw className="size-3.5" />} onClick={() => setRevert(v)}>Revert to this version</Button>}
                        {v.status === 'applied' && v === latestApplied && <span className="text-[12.5px] text-muted self-center">This is the current configuration.</span>}
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
        )}
      </Card>

      <ReasonModal open={!!revert} onClose={() => setRevert(null)} title={revert ? `Revert ${sectionOf(revert.section)?.label} to v${revert.number}?` : ''} confirm="Revert"
        body={revert && <>All settings in <b>{sectionOf(revert.section)?.label}</b> go back to how they were right after v{revert.number} ({fmtDate(revert.at)}). This creates a new version; nothing is deleted. Reverts that touch four-eyes settings go for approval.</>}
        onConfirm={async (reason) => {
          if (!revert) return
          try {
            const r = await revertToVersion(revert.id, reason, actor)
            toast[r.version.status === 'pending' ? 'info' : 'success'](r.version.status === 'pending' ? `v${r.version.number} created — awaiting second-admin approval` : `Reverted — now on v${r.version.number}`)
            reload()
          } catch (e) { toast.error(e instanceof Error ? e.message : 'Revert failed') }
        }} />
      <ReasonModal open={!!decide} onClose={() => setDecide(null)} optional={decide?.kind !== 'reject'}
        title={decide ? `${decide.kind === 'approve' ? 'Approve' : decide.kind === 'reject' ? 'Reject' : 'Withdraw'} v${decide.v.number}?` : ''}
        confirm={decide?.kind === 'approve' ? 'Approve & apply' : decide?.kind === 'reject' ? 'Reject change' : 'Withdraw'}
        body={decide && (decide.kind === 'approve' ? <>The change by <b>{decide.v.author}</b> takes effect immediately for everyone. You are recorded as the second approver.</> : decide.kind === 'reject' ? <>{decide.v.author} is notified with your reason. Nothing changes.</> : <>The pending change is cancelled. Nothing changes.</>)}
        onConfirm={async (note) => {
          if (!decide) return
          try { await decideVersion(decide.v.id, decide.kind, actor, note); toast.success(decide.kind === 'approve' ? `v${decide.v.number} approved and applied` : decide.kind === 'reject' ? `v${decide.v.number} rejected` : `v${decide.v.number} withdrawn`); reload() }
          catch (e) { toast.error(e instanceof Error ? e.message : 'Could not record decision') }
        }} />
    </div>
  )
}

function ReasonModal({ open, onClose, title, body, confirm, onConfirm, optional }: { open: boolean; onClose: () => void; title: string; body: React.ReactNode; confirm: string; onConfirm: (r: string) => Promise<void>; optional?: boolean }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const ok = optional || reason.trim().length >= 8
  return (
    <Modal open={open} onClose={() => { setReason(''); onClose() }} size="sm" title={title}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!ok} onClick={async () => { setBusy(true); try { await onConfirm(reason.trim()); setReason(''); onClose() } finally { setBusy(false) } }}>{confirm}</Button></>}>
      <div className="text-[13.5px] text-ink/80 leading-relaxed">{body}</div>
      <label className="block mt-4"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">{optional ? 'Note (optional)' : 'Reason'}</span><Textarea value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[64px]" /></label>
    </Modal>
  )
}
