import { Plan } from '@/types'

/**
 * What the plan's main button does for the current user (NOS-64):
 * - join: "voy", sends a request
 * - pending: "pendiente", opens the floating chat peek (cancel lives in the … menu)
 * - chat: "chat", opens the real chat (approved members and the host)
 * - full: "lleno", disabled
 * - declined: disabled; declined plans are hidden from the feed but can still show elsewhere
 */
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
