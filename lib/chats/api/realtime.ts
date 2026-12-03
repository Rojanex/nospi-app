import { supabase } from '@/lib/supabase'
import { MembershipStatus } from '@/types'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { type ThreadMessageInsert } from './mappers'

export function subscribeToChatPreviews(
  planIds: string[],
  onNewMessage: (message: ThreadMessageInsert) => void,
): RealtimeChannel | null {
  if (planIds.length === 0) return null

  const channel = supabase
    .channel('chat-list-previews')
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `plan_id=in.(${planIds.join(',')})`,
      },
      payload => {
        onNewMessage(payload.new as ThreadMessageInsert)
      },
    )
    .subscribe()

  return channel
}

export function subscribeToThreadMessages(
  planId: string,
  onNewMessage: (message: ThreadMessageInsert) => void,
): RealtimeChannel {
  const channel = supabase
    .channel(`thread-messages-${planId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `plan_id=eq.${planId}`,
      },
      payload => {
        onNewMessage(payload.new as ThreadMessageInsert)
      },
    )
    .subscribe()

  return channel
}

/** 'joined' and 'left' change the member list; 'requests' makes the host refetch requests. */
export type ThreadParticipantChange = {
  eventType: 'joined' | 'left' | 'requests'
  row: { user_id: string; plan_id: string }
}

type MemberChangeRow = { user_id: string; plan_id: string; status?: MembershipStatus }

export function subscribeToThreadParticipants(
  planId: string,
  onParticipantChange: (event: ThreadParticipantChange) => void,
): RealtimeChannel {
  const channel = supabase
    .channel(`thread-participants-${planId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'plan_members',
        filter: `plan_id=eq.${planId}`,
      },
      payload => {
        if (payload.eventType === 'DELETE') {
          // A cancelled request is also a DELETE: tell both sides; the screen ignores unknown ids.
          const row = payload.old as MemberChangeRow
          onParticipantChange({ eventType: 'left', row })
          onParticipantChange({ eventType: 'requests', row })
          return
        }

        const row = payload.new as MemberChangeRow
        if (row.status === 'approved') {
          // Also fires for archive/unarchive (archived_at); the screen skips people it already has.
          onParticipantChange({ eventType: 'joined', row })
          if (payload.eventType === 'UPDATE') onParticipantChange({ eventType: 'requests', row })
          return
        }

        onParticipantChange({ eventType: 'requests', row })
        if (payload.eventType === 'UPDATE') onParticipantChange({ eventType: 'left', row })
      },
    )
    .subscribe()

  return channel
}

/** Your own rows plus rows of plans you host; callers just refetch the chat list. */
export function subscribeToMembershipChanges(
  /** Unique per caller (the Chats screen and the tab badge each have their own channel). */
  channelKey: string,
  userId: string,
  hostedPlanIds: string[],
  onChange: () => void,
): RealtimeChannel {
  let channel = supabase
    .channel(`memberships-${channelKey}-${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'plan_members', filter: `user_id=eq.${userId}` },
      () => onChange(),
    )

  if (hostedPlanIds.length > 0) {
    channel = channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'plan_members',
        filter: `plan_id=in.(${hostedPlanIds.join(',')})`,
      },
      () => onChange(),
    )
  }

  return channel.subscribe()
}
