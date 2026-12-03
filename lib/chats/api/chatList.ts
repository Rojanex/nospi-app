import { PlanStatus } from '@/constants/planStatus'
import { notifyPlansChanged } from '@/lib/plans/plansEvents'
import { supabase } from '@/lib/supabase'
import { ChatListItem, MembershipStatus, PlanMetaRow } from '@/types'
import { mapPlanStatusToUi, unwrapPlan, unwrapProfile, asActivityType, type DbPlanStatus, type ProfileEmbed, type MembershipRow } from './shared'
import { requireUserId, setChatListCache, patchChatListArchivedAt } from './cache'
import { previewTextFromMessage, formatTimestampLabel } from './mappers'

/** Pending requests on the host's active plans (Chats tab badge). */
export function countPendingRequests(chats: ChatListItem[]): number {
  return chats.reduce(
    (sum, chat) => (chat.isHost && chat.status === PlanStatus.ACTIVE ? sum + chat.pendingRequests : sum),
    0,
  )
}

export async function fetchPlanMeta(planId: string): Promise<PlanMetaRow | null> {
  const [{ data: plan, error: planError }, { data: lastMsg, error: messageError }] =
    await Promise.all([
      supabase
        .from('plans')
        .select('id, title, activity_type, status')
        .eq('id', planId)
        .maybeSingle(),
      supabase
        .from('messages')
        .select('content, created_at, user_id, profiles(display_name)')
        .eq('plan_id', planId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])

  if (planError) {
    console.error('[fetchPlanMeta]', planError)
    throw planError
  }
  if (messageError) {
    console.error('[fetchPlanMeta]', messageError)
    throw messageError
  }

  if (!plan) return null

  return {
    id: plan.id,
    title: plan.title,
    activity_type: plan.activity_type,
    status: plan.status as DbPlanStatus,
    previewText: lastMsg
      ? previewTextFromMessage(
          lastMsg.content,
          unwrapProfile(lastMsg.profiles as ProfileEmbed | ProfileEmbed[] | null)?.display_name,
        )
      : '',
    timeLabel: lastMsg ? formatTimestampLabel(lastMsg.created_at) : '',
  }
}

export async function fetchChatList(): Promise<ChatListItem[]> {
  const userId = await requireUserId()

  const { data: memberships, error } = await supabase
    .from('plan_members')
    .select(
      `
      plan_id,
      role,
      status,
      archived_at,
      plans(
        id,
        title,
        activity_type,
        status,
        date_time,
        messages(content, created_at, user_id, profiles(display_name))
      )
      `,
    )
    .eq('user_id', userId)
    .order('created_at', { referencedTable: 'plans.messages', ascending: false })
    .limit(1, { referencedTable: 'plans.messages' })

  if (error) {
    console.error('[fetchChatList] memberships', error)
    throw error
  }

  const rows = (memberships as MembershipRow[] | null) ?? []
  if (rows.length === 0) return []

  const planIds = rows.map(row => row.plan_id)

  // Approved rows of every plan, plus pending requests of the plans you host (RLS hides the rest).
  const { data: allMembers, error: membersError } = await supabase
    .from('plan_members')
    .select('plan_id, status')
    .in('plan_id', planIds)

  if (membersError) {
    console.error('[fetchChatList] member counts', membersError)
    throw membersError
  }

  const memberCounts = new Map<string, number>()
  const requestCounts = new Map<string, number>()
  for (const row of (allMembers ?? []) as { plan_id: string; status: MembershipStatus }[]) {
    if (row.status === 'approved') {
      memberCounts.set(row.plan_id, (memberCounts.get(row.plan_id) ?? 0) + 1)
    } else if (row.status === 'requested') {
      requestCounts.set(row.plan_id, (requestCounts.get(row.plan_id) ?? 0) + 1)
    }
  }

  const result = rows
    .map(row => {
      const plan = unwrapPlan(row.plans)
      if (!plan) return null

      const last = plan.messages?.[0] ?? null

      const item: ChatListItem = {
        id: plan.id,
        activityType: asActivityType(plan.activity_type),
        title: plan.title,
        previewText: last
          ? previewTextFromMessage(
              last.content,
              unwrapProfile(last.profiles)?.display_name,
            )
          : '',
        timeLabel: last ? formatTimestampLabel(last.created_at) : '',
        lastMessageAt: last?.created_at ?? null,
        memberCount: memberCounts.get(row.plan_id) ?? 0,
        isHost: row.role === 'host',
        status: mapPlanStatusToUi(plan.status),
        archivedAt: row.archived_at,
        membership: row.status,
        pendingRequests: row.role === 'host' ? requestCounts.get(row.plan_id) ?? 0 : 0,
      }
      return item
    })
    .filter((item): item is ChatListItem => item !== null)
    .sort((a, b) => {
      const aTime = a.lastMessageAt ?? ''
      const bTime = b.lastMessageAt ?? ''
      if (aTime === bTime) return 0
      if (!aTime) return 1
      if (!bTime) return -1
      return bTime.localeCompare(aTime)
    })

  setChatListCache(result)
  return result
}

export async function archiveChat(planId: string): Promise<void> {
  const userId = await requireUserId()
  const archivedAt = new Date().toISOString()

  const { error } = await supabase
    .from('plan_members')
    .update({ archived_at: archivedAt })
    .eq('plan_id', planId)
    .eq('user_id', userId)

  if (error) {
    console.error('[archiveChat]', error)
    throw error
  }

  patchChatListArchivedAt(planId, archivedAt)
  notifyPlansChanged()
}

export async function unarchiveChat(planId: string): Promise<void> {
  const userId = await requireUserId()

  const { error } = await supabase
    .from('plan_members')
    .update({ archived_at: null })
    .eq('plan_id', planId)
    .eq('user_id', userId)

  if (error) {
    console.error('[unarchiveChat]', error)
    throw error
  }

  patchChatListArchivedAt(planId, null)
  notifyPlansChanged()
}
