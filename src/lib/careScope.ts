import { api } from './api'
import { useSession } from './hooks'

/** The clinician signed in under the provider role in this demo (Dr. Ananya Sharma). */
export const SIGNED_IN_PROVIDER = 'p1'

/**
 * Doctors see only patients under their own care. Other hospital roles (nurse,
 * front desk, admin) keep the whole-hospital view their work needs.
 */
export function useCareScope() {
  const { role } = useSession()
  const scoped = role === 'provider'
  const ids = scoped ? api.careTeamIds(SIGNED_IN_PROVIDER) : null
  return { scoped, ids, canSee: (patientId: string) => !ids || ids.has(patientId) }
}
