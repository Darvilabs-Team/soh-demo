import { useEffect, useState } from 'react'
import { CheckCircle2, CloudCheck, CloudOff, Loader2, AlertTriangle, ArrowRightLeft } from './icons'
import { Badge, Button, Drawer, Modal, Toggle } from './ui'
import { useToast } from '../lib/hooks'
import { KIND_LABEL, clearSynced, goOffline, goOnline, resolveConflict, useOffline, type QueueItem } from '../lib/mock/offline'
import { PATIENTS } from '../lib/data'
import { ago, cn, fmtTime } from '../lib/utils'

const syncToast = (toast: ReturnType<typeof useToast>) => ({ synced, conflicts }: { synced: number; conflicts: number }) => {
  const done = synced ? `${synced} change${synced !== 1 ? 's' : ''} synced` : ''
  if (conflicts) toast.error(`Back online${done ? ` · ${done}` : ''} · ${conflicts} conflict${conflicts !== 1 ? 's need' : ' needs'} your decision`)
  else toast.success(`Back online${done ? ` · ${done}` : ''}`)
}

const pname = (id?: string) => PATIENTS.find((p) => p.id === id)?.name

/** Header pill. Quiet when online with nothing to report; amber when offline; opens the sync panel. */
export function ConnectivityPill() {
  const s = useOffline()
  const [open, setOpen] = useState(false)
  const pending = s.queue.filter((q) => q.state === 'queued' || q.state === 'syncing').length
  const conflicts = s.queue.filter((q) => q.state === 'conflict').length
  if (s.online && !s.syncing && !conflicts && !s.queue.length) return null
  return (
    <>
      <button onClick={() => setOpen(true)} className={cn('inline-flex items-center gap-2 h-8 px-3 rounded-full border text-[12.5px] font-medium mr-1 cursor-pointer',
        !s.online ? 'bg-amber-50 border-amber-200 text-amber-900' : conflicts ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-surface border-line text-ink/80')}>
        {!s.online ? <CloudOff className="size-4" /> : s.syncing ? <Loader2 className="size-4 animate-spin" /> : conflicts ? <AlertTriangle className="size-4" /> : <CloudCheck className="size-4 text-emerald-600" />}
        <span className="hidden sm:inline">{!s.online ? `Offline${pending ? ` · ${pending} to sync` : ''}` : s.syncing ? 'Syncing…' : conflicts ? `${conflicts} conflict${conflicts > 1 ? 's' : ''} to resolve` : 'All changes synced'}</span>
      </button>
      <SyncPanel open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** Thin strip under the header while offline. */
export function OfflineBanner() {
  const s = useOffline()
  if (s.online) return null
  const n = s.queue.filter((q) => q.state === 'queued').length
  return (
    <div className="px-4 md:px-8 py-2 bg-amber-50 border-b border-amber-200 text-[12.5px] text-amber-900 flex flex-wrap items-center gap-x-3 gap-y-1">
      <CloudOff className="size-4 shrink-0" />
      <span><b className="font-semibold">Working offline.</b> Showing records cached at {fmtTime(s.cachedAt)}. Notes, prescriptions and list changes are saved on this device{n ? ` (${n} waiting)` : ''} and sync when you reconnect.</span>
      <span className="text-amber-800/80">AI drafting and video are paused.</span>
    </div>
  )
}

export function OfflineToggle() {
  const s = useOffline()
  const toast = useToast()
  return (
    <div className="px-3 py-2">
      <Toggle checked={!s.online} onChange={(v) => {
        if (v) { goOffline(); toast.info('Offline mode · changes will be queued on this device') }
        else goOnline(syncToast(toast))
      }} label={<span className="text-[13px]">Simulate offline</span>} description={<span className="text-[11.5px]">Low-connectivity demo</span>} />
    </div>
  )
}

function SyncPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useOffline()
  const toast = useToast()
  const [conflict, setConflict] = useState<QueueItem | null>(null)
  useEffect(() => { if (!open) setConflict(null) }, [open])
  const order = [...s.queue].sort((a, b) => (a.priority === b.priority ? a.at.localeCompare(b.at) : a.priority === 'clinical' ? -1 : 1))
  return (
    <Drawer open={open} onClose={onClose} width={480} title="Sync status" subtitle={s.online ? (s.lastSync ? `Last synced ${ago(s.lastSync)}` : 'Online') : `Offline since ${s.since ? fmtTime(s.since) : '—'}`}
      footer={<>
        {s.online && s.queue.some((q) => q.state === 'synced') && <Button variant="ghost" onClick={clearSynced}>Clear synced</Button>}
        {!s.online && <Button onClick={() => goOnline(syncToast(toast))}>Reconnect and sync</Button>}
      </>}>
      <p className="text-[13px] text-muted mb-4">Clinical documentation syncs first, then everything else. If someone changed the same record while you were offline, you decide which version to keep.</p>
      {!order.length ? <div className="text-center py-10 text-[13px] text-muted">Nothing waiting to sync.</div> : (
        <ul className="rounded-xl border border-line divide-y divide-line">
          {order.map((q) => (
            <li key={q.id} className="flex items-center gap-3 px-4 py-3">
              <span className="size-5 grid place-items-center shrink-0">
                {q.state === 'synced' ? <CheckCircle2 className="size-5 text-emerald-600" /> : q.state === 'syncing' ? <Loader2 className="size-4 animate-spin text-brand" /> : q.state === 'conflict' ? <AlertTriangle className="size-5 text-rose-600" /> : <span className="size-2 rounded-full bg-amber-500" />}
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] font-medium truncate">{q.label}</div>
                <div className="text-[12px] text-muted truncate">{KIND_LABEL[q.kind]}{pname(q.patientId) && ` · ${pname(q.patientId)}`} · {fmtTime(q.at)}{q.resolution && ` · ${q.resolution === 'mine' ? 'kept your version' : q.resolution === 'theirs' ? 'kept server version' : 'merged'}`}</div>
              </div>
              {q.priority === 'clinical' && q.state === 'queued' && <Badge tone="brand">Priority</Badge>}
              {q.state === 'conflict' && <Button size="sm" variant="secondary" onClick={() => setConflict(q)}>Resolve</Button>}
            </li>
          ))}
        </ul>
      )}
      {conflict?.conflict && (
        <Modal open onClose={() => setConflict(null)} title="Resolve sync conflict" subtitle={`${conflict.conflict.field}${pname(conflict.patientId) ? ` · ${pname(conflict.patientId)}` : ''}`}>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-brand-200 bg-brand-50/50 p-4"><div className="text-[12px] font-semibold text-brand-700 uppercase tracking-wide">Your offline edit</div><div className="mt-2 text-[13.5px]">{conflict.conflict.mine}</div><div className="mt-2 text-[12px] text-muted">This device · {fmtTime(conflict.at)}</div></div>
            <div className="rounded-xl border border-line p-4"><div className="text-[12px] font-semibold text-muted uppercase tracking-wide">Changed on the server</div><div className="mt-2 text-[13.5px]">{conflict.conflict.theirs}</div><div className="mt-2 text-[12px] text-muted">{conflict.conflict.theirsBy} · {fmtTime(conflict.conflict.theirsAt)}</div></div>
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            {(['theirs', 'both', 'mine'] as const).map((r) => (
              <Button key={r} variant={r === 'both' ? 'primary' : 'secondary'} icon={r === 'both' ? <ArrowRightLeft className="size-4" /> : undefined} onClick={async () => { await resolveConflict(conflict.id, r); setConflict(null); toast.success('Conflict resolved · both versions kept in the audit trail') }}>
                {r === 'theirs' ? 'Keep server version' : r === 'mine' ? 'Keep mine' : 'Keep both'}
              </Button>
            ))}
          </div>
        </Modal>
      )}
    </Drawer>
  )
}
