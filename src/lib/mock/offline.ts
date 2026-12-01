// Offline and low-connectivity support (SRS 3.29).
//
// "Simulate offline" in the account menu flips this store. While offline the
// console keeps working from its cached copy: clinical edits, notes and
// prescriptions are queued with clinical documentation first, and when the
// connection returns the queue syncs in priority order. An edit to a clinical
// list that someone else changed in the meantime comes back as a conflict for
// the clinician to resolve.

import { PATIENTS } from '../data'
import { sleep } from '../utils'
import { pushAudit } from './auditx'
import { createStore } from './store'

export type QueueKind = 'note' | 'prescription' | 'problem' | 'allergy' | 'medication' | 'immunization' | 'vitals' | 'message'
export interface QueueItem {
  id: string; kind: QueueKind; label: string; patientId?: string; at: string
  priority: 'clinical' | 'normal'
  state: 'queued' | 'syncing' | 'synced' | 'conflict'
  conflict?: { field: string; mine: string; theirs: string; theirsBy: string; theirsAt: string }
  resolution?: 'mine' | 'theirs' | 'both'
}
interface OfflineState { online: boolean; since?: string; cachedAt: string; queue: QueueItem[]; syncing: boolean; lastSync?: string }

const store = createStore<OfflineState>({ online: true, cachedAt: new Date().toISOString(), queue: [], syncing: false })
export const useOffline = () => store.use()
export const isOffline = () => !store.get().online

export function enqueue(i: Omit<QueueItem, 'id' | 'at' | 'state'>) {
  store.update((s) => { s.queue.push({ ...i, id: `q${Math.random().toString(36).slice(2, 8)}`, at: new Date().toISOString(), state: 'queued' }) })
}

export function goOffline() {
  store.update((s) => { s.online = false; s.since = new Date().toISOString(); s.cachedAt = new Date(Date.now() - 4 * 60e3).toISOString() })
}

/** Reconnect and sync: clinical documentation first, then everything else. */
export async function goOnline(onDone?: (r: { synced: number; conflicts: number }) => void) {
  store.update((s) => { s.online = true; s.syncing = true })
  const order = [...store.get().queue].filter((q) => q.state === 'queued').sort((a, b) => (a.priority === b.priority ? a.at.localeCompare(b.at) : a.priority === 'clinical' ? -1 : 1))
  let conflictUsed = false
  for (const q of order) {
    store.update((s) => { s.queue.find((x) => x.id === q.id)!.state = 'syncing' })
    await sleep(700 + Math.random() * 400)
    const conflicting = !conflictUsed && (q.kind === 'allergy' || q.kind === 'problem' || q.kind === 'medication')
    store.update((s) => {
      const x = s.queue.find((y) => y.id === q.id)!
      if (conflicting) {
        conflictUsed = true
        x.state = 'conflict'
        // The server-side change happened while this device was offline.
        const since = Date.parse(store.get().since ?? q.at)
        const theirsAt = new Date((since + Date.now()) / 2).toISOString()
        x.conflict = q.kind === 'allergy'
          ? { field: 'Allergy list', mine: q.label, theirs: 'Penicillin reaction updated to “moderate · rash only” after the ward re-checked the 2019 admission notes', theirsBy: 'Grace Thomas, RN · OPD tablet', theirsAt }
          : q.kind === 'problem'
            ? { field: 'Problem list', mine: q.label, theirs: 'Postural dizziness (R42) marked resolved and “Anaemia of chronic disease” (D63.8) added after the renal review', theirsBy: 'Dr. Rohan Mehta · web', theirsAt }
            : { field: 'Medication list', mine: q.label, theirs: 'Furosemide reduced to 20 mg once daily after this morning’s renal panel', theirsBy: 'Dr. Rohan Mehta · web', theirsAt }
      } else x.state = 'synced'
    })
  }
  const conflicts = store.get().queue.filter((q) => q.state === 'conflict').length
  store.update((s) => { s.syncing = false; s.lastSync = new Date().toISOString() })
  pushAudit({ cat: 'system', action: 'Offline changes synchronised', resource: `${order.length} item${order.length !== 1 ? 's' : ''} · ${conflicts} conflict${conflicts !== 1 ? 's' : ''}`, outcome: 'success' })
  onDone?.({ synced: order.length - conflicts, conflicts })
}

export async function resolveConflict(id: string, resolution: QueueItem['resolution']) {
  await sleep(500)
  store.update((s) => { const q = s.queue.find((x) => x.id === id)!; q.state = 'synced'; q.resolution = resolution })
  const q = store.get().queue.find((x) => x.id === id)!
  pushAudit({ cat: 'phi', action: `Sync conflict resolved · ${resolution === 'mine' ? 'kept offline edit' : resolution === 'theirs' ? 'kept server version' : 'merged both'}`, resource: q.conflict?.field ?? q.label, outcome: 'modified', patientMrn: PATIENTS.find((p) => p.id === q.patientId)?.mrn })
}
export function clearSynced() { store.update((s) => { s.queue = s.queue.filter((q) => q.state !== 'synced') }) }
export const KIND_LABEL: Record<QueueKind, string> = { note: 'Consultation note', prescription: 'Prescription', problem: 'Problem list', allergy: 'Allergy list', medication: 'Medication list', immunization: 'Immunisation', vitals: 'Vital signs', message: 'Message' }
