import {
  countPendingRequests,
  fetchChatList,
  getCachedUserId,
  getChatListCache,
  subscribeChatList,
  subscribeToMembershipChanges,
} from '@/lib/chats/api'
import { subscribePlansChanged } from '@/lib/plans/plansEvents'
import { supabase } from '@/lib/supabase'
import { useEffect, useState } from 'react'
import { AppState } from 'react-native'

/** Chats tab badge for hosts; stands in for push until NOS-15. */
export function usePendingRequestsBadge(): number {
  const [count, setCount] = useState(() => countPendingRequests(getChatListCache() ?? []))
  const [hostedPlanIdsKey, setHostedPlanIdsKey] = useState('')

  useEffect(() => {
    const unsubscribe = subscribeChatList(chats => {
      setCount(countPendingRequests(chats))
      setHostedPlanIdsKey(
        chats
          .filter(chat => chat.isHost)
          .map(chat => chat.id)
          .sort()
          .join(','),
      )
    })

    const refresh = () => void fetchChatList().catch(() => {})
    refresh()
    const unsubscribeChanged = subscribePlansChanged(refresh)
    const appState = AppState.addEventListener('change', state => {
      if (state === 'active') refresh()
    })

    return () => {
      unsubscribe()
      unsubscribeChanged()
      appState.remove()
    }
  }, [])

  useEffect(() => {
    const userId = getCachedUserId()
    if (!userId) return
    const hostedPlanIds = hostedPlanIdsKey.length === 0 ? [] : hostedPlanIdsKey.split(',')
    const channel = subscribeToMembershipChanges('badge', userId, hostedPlanIds, () => {
      void fetchChatList().catch(() => {})
    })
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [hostedPlanIdsKey])

  return count
}
