import { Plan } from '@/types'

/** Button states: voy → pendiente → chat. lleno and no se pudo are disabled. */
export type JoinState = 'join' | 'pending' | 'chat' | 'full' | 'declined'

export function getJoinState(plan: Plan): JoinState {
  if (plan.user_joined || plan.user_is_host) return 'chat'
  if (plan.user_status === 'requested') return 'pending'
  if (plan.user_status === 'declined') return 'declined'
  if (plan.spots_left <= 0) return 'full'
  return 'join'
}

export function isJoinStateDisabled(state: JoinState): boolean {
  return state === 'full' || state === 'declined'
}
