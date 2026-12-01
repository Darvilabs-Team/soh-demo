import { useSyncExternalStore } from 'react'

/**
 * A tiny reactive store for demo state that several screens share — a lab
 * report uploaded in the partner portal has to appear on the clinician's
 * review screen and, once released, in the patient's app, without a reload.
 *
 * `update` hands the callback a deep copy to mutate, so every change produces
 * a new snapshot and `useSyncExternalStore` re-renders exactly the readers.
 */
export function createStore<T>(initial: T) {
  let state = initial
  const subs = new Set<() => void>()
  const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
  return {
    get: () => state,
    update(fn: (draft: T) => void) {
      const next = structuredClone(state)
      fn(next)
      state = next
      subs.forEach((f) => f())
    },
    subscribe,
    use: () => useSyncExternalStore(subscribe, () => state),
  }
}

/** Short, stable-looking content hash for immutable timelines. */
export function shortHash(seed: string) {
  let h = 2166136261
  let out = ''
  for (let i = 0; out.length < 12; i++) { h ^= seed.charCodeAt(i % seed.length) + i; h = Math.imul(h, 16777619) >>> 0; out += h.toString(16).padStart(8, '0') }
  return out.slice(0, 12)
}
