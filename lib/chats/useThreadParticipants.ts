import { strings } from '@/constants/strings'
import {
  fetchParticipantProfile,
  removeMember,
  subscribeToThreadParticipants,
} from '@/lib/chats/api'
import { supabase } from '@/lib/supabase'
import { avatarColorsForId, initialsFromName } from '@/lib/utils/avatar'
import { Participant } from '@/types'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { type MutableRefObject, useCallback, useEffect, useRef, useState } from 'react'

function fallbackParticipant(userId: string, currentUserId: string | null): Participant {
  const name = strings.chatsTab.newParticipantFallback
  const colors = avatarColorsForId(userId)
  return {
    id: userId,
    name,
    initials: initialsFromName(name),
    avatarBg: colors.bg,
    avatarText: colors.text,
    avatarUrl: null,
    role: 'member',
    isSelf: userId === currentUserId,
  }
}

/**
 * Approved members of a chat, kept live. Request events (NOS-64) only call onRequestsChanged.
 * The screen fills the first list (setParticipants) together with the plan and messages.
 */
export function useThreadParticipants(
  planId: string | undefined,
  currentUserIdRef: MutableRefObject<string | null>,
  onRequestsChanged: () => void,
) {
  const [participants, setParticipants] = useState<Participant[]>([])
  const participantsRef = useRef(participants)
  participantsRef.current = participants
  /** Changes we made ourselves (remove), so their realtime echo is ignored. */
  const ownChangesRef = useRef(new Set<string>())
  const onRequestsChangedRef = useRef(onRequestsChanged)
  onRequestsChangedRef.current = onRequestsChanged

  useEffect(() => {
    if (!planId) return

    ownChangesRef.current.clear()
    let cancelled = false
    let channel: RealtimeChannel | undefined

    channel = subscribeToThreadParticipants(planId, ({ eventType, row }) => {
      if (eventType === 'requests') {
        onRequestsChangedRef.current()
        return
      }

      if (ownChangesRef.current.has(row.user_id)) {
        ownChangesRef.current.delete(row.user_id)
        return
      }

      if (eventType === 'left') {
        setParticipants(current => current.filter(p => p.id !== row.user_id))
        return
      }

      // joined: skip people already listed (archive/unarchive also sends this)
      if (participantsRef.current.some(p => p.id === row.user_id)) return
      void (async () => {
        let participant: Participant
        try {
          participant = await fetchParticipantProfile(planId, row.user_id)
        } catch (err) {
          console.error('[useThreadParticipants] profile', err)
          participant = fallbackParticipant(row.user_id, currentUserIdRef.current)
        }
        if (cancelled) return
        setParticipants(current =>
          current.some(p => p.id === participant.id) ? current : [...current, participant],
        )
      })()
    })

    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [planId, currentUserIdRef])

  /** Host removes a member. Throws so the screen can show its error. */
  const remove = useCallback(
    async (memberId: string) => {
      if (!planId) return
      const participant = participantsRef.current.find(p => p.id === memberId)
      if (!participant) return

      ownChangesRef.current.add(memberId)
      try {
        await removeMember(planId, memberId, participant.name)
        setParticipants(current => current.filter(p => p.id !== memberId))
      } catch (err) {
        ownChangesRef.current.delete(memberId)
        throw err
      }
    },
    [planId],
  )

  return { participants, participantsRef, setParticipants, remove }
}
