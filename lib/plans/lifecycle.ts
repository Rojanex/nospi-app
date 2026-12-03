import { strings } from '@/constants/strings'
import { insertSystemMessage } from '@/lib/chats/api'
import { notifyPlanDeleted, notifyPlansChanged } from '@/lib/plans/plansEvents'
import { supabase } from '@/lib/supabase'
import { Plan } from '@/types'

async function requireUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session?.user) {
    throw new Error('Not authenticated')
  }
  return data.session.user.id
}

async function getCurrentDisplayName(userId: string): Promise<string> {
  const { data } = await supabase
    .from('profiles')
    .select('display_name')
    .eq('id', userId)
    .maybeSingle()

  return data?.display_name?.trim() || strings.common.someoneFallback
}

export async function deletePlan(planId: string): Promise<void> {
  const { error } = await supabase
    .from('plans')
    .delete()
    .eq('id', planId)

  if (error) {
    console.error('[deletePlan]', error)
    throw error
  }
}

/** Optimistic local copy after asking to join: the request doesn't take a spot. */
export function markPlanRequested(plan: Plan): Plan {
  if (plan.user_status) return plan
  return { ...plan, user_status: 'requested' }
}

/** Optimistic local copy after cancelling a request. */
export function markPlanRequestCancelled(plan: Plan): Plan {
  if (plan.user_status !== 'requested') return plan
  return { ...plan, user_status: null }
}

/** The plan filled up (or was full already); the database rejected the request or approval. */
export class PlanFullError extends Error {
  constructor() {
    super('plan_full')
    this.name = 'PlanFullError'
  }
}

function isPlanFullError(error: { message?: string } | null): boolean {
  return !!error?.message?.includes('plan_full')
}

/** Asks to join (NOS-64). The row starts as 'requested'; the host answers it. */
export async function requestToJoin(planId: string): Promise<void> {
  const userId = await requireUserId()

  const { error } = await supabase.from('plan_members').insert({
    plan_id: planId,
    user_id: userId,
    role: 'member',
  })

  // 23505: the row already exists (double tap, or already asked).
  if (error && error.code !== '23505') {
    if (isPlanFullError(error)) throw new PlanFullError()
    console.error('[requestToJoin]', error)
    throw error
  }

  notifyPlansChanged()
}

/** Withdraws a pending request (deletes your own 'requested' row). */
export async function cancelJoinRequest(planId: string): Promise<void> {
  const userId = await requireUserId()

  const { error } = await supabase
    .from('plan_members')
    .delete()
    .eq('plan_id', planId)
    .eq('user_id', userId)
    .eq('status', 'requested')

  if (error) {
    console.error('[cancelJoinRequest]', error)
    throw error
  }

  notifyPlansChanged()
}

export type JoinRequestAnswer = 'approved' | 'declined' | 'requested'

/**
 * Host only. 'approved' and 'declined' answer a request; 'requested' undoes a decline.
 * On approval the host's app writes the "se unió al plan" message (text lives in strings.ts).
 */
export async function answerJoinRequest(
  planId: string,
  userId: string,
  answer: JoinRequestAnswer,
  displayName: string,
): Promise<void> {
  const { error } = await supabase.rpc('set_join_request_status', {
    p_plan_id: planId,
    p_user_id: userId,
    p_status: answer,
  })

  if (error) {
    if (isPlanFullError(error)) throw new PlanFullError()
    console.error('[answerJoinRequest]', error)
    throw error
  }

  if (answer === 'approved') {
    try {
      await insertSystemMessage(planId, strings.systemMessages.joinedPlanSystem({ name: displayName }))
    } catch (err) {
      console.error('[answerJoinRequest] system message', err)
    }
  }

  notifyPlansChanged()
}

export async function leavePlan(planId: string, isHost: boolean): Promise<void> {
  const userId = await requireUserId()

  if (isHost) {
    const { error } = await supabase.rpc('leave_plan_as_host', {
      target_plan_id: planId,
    })
    if (error) {
      console.error('[leavePlan] host rpc', error)
      throw error
    }
    notifyPlanDeleted(planId)
    return
  }

  const displayName = await getCurrentDisplayName(userId)
  await insertSystemMessage(planId, strings.systemMessages.leftPlanSystem({ name: displayName }))

  const { error } = await supabase
    .from('plan_members')
    .delete()
    .eq('plan_id', planId)
    .eq('user_id', userId)

  if (error) {
    console.error('[leavePlan] delete member', error)
    throw error
  }

  notifyPlanDeleted(planId)
}
