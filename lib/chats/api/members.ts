import { strings } from '@/constants/strings'
import { avatarColorsForId, initialsFromName } from '@/lib/utils/avatar'
import { supabase } from '@/lib/supabase'
import { Participant } from '@/types'
import { unwrapProfile, type MemberRow } from './shared'
import { requireUserId } from './cache'
import { insertSystemMessage } from './messages'

export async function fetchParticipants(planId: string): Promise<Participant[]> {
  const userId = await requireUserId()

  const { data, error } = await supabase
    .from('plan_members')
    .select('user_id, role, profiles(display_name, avatar_url)')
    .eq('plan_id', planId)
    .eq('status', 'approved')

  if (error) {
    console.error('[fetchParticipants]', error)
    throw error
  }

  return ((data as unknown as MemberRow[] | null) ?? []).map(row => {
    const profile = unwrapProfile(row.profiles)
    const name = profile?.display_name?.trim() || strings.common.userFallback
    const colors = avatarColorsForId(row.user_id)
    return {
      id: row.user_id,
      name,
      initials: initialsFromName(name),
      avatarBg: colors.bg,
      avatarText: colors.text,
      avatarUrl: profile?.avatar_url ?? null,
      role: row.role,
      isSelf: row.user_id === userId,
    }
  })
}

export type JoinRequest = {
  userId: string
  name: string
  initials: string
  avatarUrl: string | null
  avatarBg: string
  avatarText: string
  isFounder: boolean
  instagramHandle: string | null
  requestedAt: string
}

type JoinRequestRow = {
  user_id: string
  joined_at: string
  profiles:
    | {
        display_name: string | null
        avatar_url: string | null
        is_founder: boolean
        instagram_handle: string | null
      }
    | null
}

/** max_spots of a plan, so the host's sheet can disable "Aprobar" when it's full. */
export async function fetchPlanMaxSpots(planId: string): Promise<number | null> {
  const { data, error } = await supabase
    .from('plans')
    .select('max_spots')
    .eq('id', planId)
    .maybeSingle()

  if (error) {
    console.error('[fetchPlanMaxSpots]', error)
    return null
  }
  return (data as { max_spots: number } | null)?.max_spots ?? null
}

/** Pending requests of a plan, oldest first. Only the host can read them (RLS). */
export async function fetchJoinRequests(planId: string): Promise<JoinRequest[]> {
  const { data, error } = await supabase
    .from('plan_members')
    .select('user_id, joined_at, profiles(display_name, avatar_url, is_founder, instagram_handle)')
    .eq('plan_id', planId)
    .eq('status', 'requested')
    .order('joined_at', { ascending: true })

  if (error) {
    console.error('[fetchJoinRequests]', error)
    throw error
  }

  return ((data as unknown as JoinRequestRow[] | null) ?? []).map(row => {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] ?? null : row.profiles
    const name = profile?.display_name?.trim() || strings.common.userFallback
    const colors = avatarColorsForId(row.user_id)
    return {
      userId: row.user_id,
      name,
      initials: initialsFromName(name),
      avatarUrl: profile?.avatar_url ?? null,
      avatarBg: colors.bg,
      avatarText: colors.text,
      isFounder: profile?.is_founder ?? false,
      instagramHandle: profile?.instagram_handle ?? null,
      requestedAt: row.joined_at,
    }
  })
}

/** Single member + profile for a plan. planId is required so .maybeSingle() is safe across multi-plan users. */
export async function fetchParticipantProfile(
  planId: string,
  userId: string,
): Promise<Participant> {
  const currentUserId = await requireUserId()

  const { data, error } = await supabase
    .from('plan_members')
    .select('user_id, role, profiles(display_name, avatar_url)')
    .eq('plan_id', planId)
    .eq('user_id', userId)
    .maybeSingle()

  if (error) {
    console.error('[fetchParticipantProfile]', error)
    throw error
  }
  if (!data) {
    throw new Error('Participant not found')
  }

  const row = data as unknown as MemberRow
  const profile = unwrapProfile(row.profiles)
  const name = profile?.display_name?.trim() || strings.common.userFallback
  const colors = avatarColorsForId(row.user_id)

  return {
    id: row.user_id,
    name,
    initials: initialsFromName(name),
    avatarBg: colors.bg,
    avatarText: colors.text,
    avatarUrl: profile?.avatar_url ?? null,
    role: row.role,
    isSelf: row.user_id === currentUserId,
  }
}

export async function removeMember(
  planId: string,
  targetUserId: string,
  targetName: string,
): Promise<void> {
  const { error } = await supabase
    .from('plan_members')
    .delete()
    .eq('plan_id', planId)
    .eq('user_id', targetUserId)

  if (error) {
    console.error('[removeMember]', error)
    throw error
  }

  await insertSystemMessage(planId, strings.systemMessages.removedMemberSystem({ name: targetName }))
}
