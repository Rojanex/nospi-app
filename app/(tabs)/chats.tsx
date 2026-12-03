import { Colors } from '@/assets/constants/Colors'
import { ArchivedFooter } from '@/components/chats/ArchivedFooter'
import { ChatRow } from '@/components/chats/ChatRow'
import { ChatSection } from '@/components/chats/ChatSection'
import { TabScreen } from '@/components/layout/TabScreen'
import { PlanDetailModal } from '@/components/plans/PlanDetailModal'
import { strings } from '@/constants/strings'
import {
  archiveChat,
  fetchChatList,
  formatTimestampLabel,
  getCachedUserId,
  getChatListCache,
  prefetchMessages,
  resolveMessagePreview,
  subscribeToChatPreviews,
  subscribeToMembershipChanges,
} from '@/lib/chats/api'
import {
  getActiveChats,
  getArchivedChats,
  getExpiredChats,
} from '@/lib/chats/filters'
import { fetchPlanById } from '@/lib/plans/api'
import { noticeCancelFailed } from '@/lib/plans/joinFeedback'
import { cancelJoinRequest, leavePlan } from '@/lib/plans/lifecycle'
import {
  subscribePlanDeleted,
  subscribePlansChanged,
} from '@/lib/plans/plansEvents'
import { supabase } from '@/lib/supabase'
import { ChatListItem, Plan } from '@/types'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native'

export default function Chats() {
  const router = useRouter()
  const [chats, setChats] = useState<ChatListItem[]>(() => getChatListCache() ?? [])
  const [loading, setLoading] = useState(() => !getChatListCache())
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null)
  /** A pending request opens the plan's floating chat peek (NOS-64). */
  const [peekPlan, setPeekPlan] = useState<Plan | null>(null)
  const [peekVisible, setPeekVisible] = useState(false)
  /** Last known membership per plan, to notice a request being approved. */
  const membershipsRef = useRef(new Map<string, ChatListItem['membership']>())

  const loadChats = useCallback(async (background = false) => {
    if (!background) setError(null)
    try {
      const data = await fetchChatList()
      // One success haptic when a request of yours was approved since the last load.
      const approvedNow = data.some(
        item => item.membership === 'approved' && membershipsRef.current.get(item.id) === 'requested',
      )
      membershipsRef.current = new Map(data.map(item => [item.id, item.membership]))
      if (approvedNow) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      }
      setChats(data)
    } catch (err) {
      if (!background) {
        console.error('[chats] load', err)
        setError(strings.chatsTab.loadError)
      }
    }
  }, [])

  useEffect(() => {
    if (getChatListCache()) {
      setLoading(false)
      loadChats(true)
    } else {
      loadChats().finally(() => setLoading(false))
    }
  }, [loadChats])

  useEffect(() => {
    return subscribePlanDeleted(planId => {
      setChats(current => current.filter(chat => chat.id !== planId))
      setOpenSwipeId(current => (current === planId ? null : current))
    })
  }, [])

  useEffect(() => {
    return subscribePlansChanged(() => {
      void loadChats(true)
    })
  }, [loadChats])

  // Requests answered (yours) or created/cancelled (on plans you host) refresh the list live.
  const hostedPlanIdsKey = chats
    .filter(chat => chat.isHost)
    .map(chat => chat.id)
    .sort()
    .join(',')

  useEffect(() => {
    const userId = getCachedUserId()
    if (!userId) return
    const hostedPlanIds = hostedPlanIdsKey.length === 0 ? [] : hostedPlanIdsKey.split(',')
    const channel = subscribeToMembershipChanges('chats', userId, hostedPlanIds, () => {
      void loadChats(true)
    })
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [hostedPlanIdsKey, loadChats])

  // Sorted so reordering on new messages does not change the key / re-subscribe.
  const planIdsKey = [...chats.map(chat => chat.id)].sort().join(',')

  useEffect(() => {
    const planIds = planIdsKey.length === 0 ? [] : planIdsKey.split(',')

    const channel = subscribeToChatPreviews(planIds, message => {
      void (async () => {
        const previewText = await resolveMessagePreview(message)
        setChats(current => {
          const index = current.findIndex(chat => chat.id === message.plan_id)
          if (index === -1) return current

          const existing = current[index]
          if (existing.lastMessageAt && existing.lastMessageAt > message.created_at) {
            return current
          }

          const updated: ChatListItem = {
            ...existing,
            previewText,
            timeLabel: formatTimestampLabel(message.created_at),
            lastMessageAt: message.created_at,
          }

          const next = [...current]
          next.splice(index, 1)
          next.unshift(updated)
          return next
        })
      })()
    })

    return () => {
      if (channel) {
        supabase.removeChannel(channel)
      }
    }
  }, [planIdsKey])

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    const minDelay = new Promise(resolve => setTimeout(resolve, 600))
    await Promise.all([loadChats(), minDelay])
    setRefreshing(false)
  }, [loadChats])

  const activeChats = getActiveChats(chats)
  const expiredChats = getExpiredChats(chats)
  const archivedCount = getArchivedChats(chats).length

  function getSwipeProps(id: string) {
    return {
      isSwipeOpen: openSwipeId === id,
      onSwipeOpenChange: (open: boolean) => {
        setOpenSwipeId(current => (open ? id : current === id ? null : current))
      },
    }
  }

  async function openRequestPeek(planId: string) {
    try {
      const plan = await fetchPlanById(planId)
      if (!plan) return
      setPeekPlan(plan)
      setPeekVisible(true)
    } catch (err) {
      console.error('[chats] open request peek', err)
    }
  }

  function handleChatPress(item: ChatListItem) {
    if (item.membership === 'requested') {
      void openRequestPeek(item.id)
      return
    }
    // A declined request has no chat; the row is there until it's swiped away.
    if (item.membership === 'declined') return
    prefetchMessages(item.id)
    router.push({
      pathname: '/chats/[id]',
      params: { id: item.id, chat: JSON.stringify(item) },
    } as never)
  }

  async function handleLeave(id: string) {
    const chat = chats.find(item => item.id === id)
    if (!chat) return

    try {
      await leavePlan(id, chat.isHost)
      setChats(current => current.filter(item => item.id !== id))
      setOpenSwipeId(current => (current === id ? null : current))
    } catch (err) {
      console.error('[chats] leave', err)
      setError(strings.chatsTab.loadError)
    }
  }

  async function handleCancelRequest(id: string) {
    const previous = chats
    setChats(current => current.filter(item => item.id !== id))
    setOpenSwipeId(current => (current === id ? null : current))
    try {
      await cancelJoinRequest(id)
    } catch (err) {
      console.error('[chats] cancel request', err)
      setChats(previous)
      noticeCancelFailed()
    }
  }

  async function handleArchive(id: string) {
    try {
      await archiveChat(id)
      setChats(current =>
        current.map(item =>
          item.id === id ? { ...item, archivedAt: new Date().toISOString() } : item,
        ),
      )
      setOpenSwipeId(current => (current === id ? null : current))
    } catch (err) {
      console.error('[chats] archive', err)
      setError(strings.chatsTab.loadError)
    }
  }

  function handleArchivedPress() {
    router.push('/chats/archived' as never)
  }

  if (loading) {
    return (
      <TabScreen>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={Colors.buttons.orange} />
        </View>
      </TabScreen>
    )
  }

  if (error && chats.length === 0) {
    return (
      <TabScreen>
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-center text-body text-ink-50">{error}</Text>
        </View>
      </TabScreen>
    )
  }

  return (
    <TabScreen>
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pt-6 pb-8"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View className="mb-6 flex-row items-end justify-between gap-3">
          <Text className="text-3xl font-extrabold text-ink">
            {strings.chatsTab.title}
          </Text>
          <Text className="pb-1 text-body font-semibold text-buttons-orange">
            {strings.chatsTab.activeCount(activeChats.length)}
          </Text>
        </View>

        {error ? (
          <Text className="mb-4 text-body text-ink-50">{error}</Text>
        ) : null}

        <View className="gap-7">
          <ChatSection label={strings.chatsTab.activeSection}>
            {activeChats.map(item => (
              <ChatRow
                key={item.id}
                item={item}
                {...getSwipeProps(item.id)}
                onPress={() => handleChatPress(item)}
                onLeave={() => handleLeave(item.id)}
                onArchive={() => handleArchive(item.id)}
                onUnarchive={() =>{}}
                onCancelRequest={() => handleCancelRequest(item.id)}
              />
            ))}
          </ChatSection>

          <ChatSection label={strings.chatsTab.completedSection} locked>
            {expiredChats.map(item => (
              <ChatRow
                key={item.id}
                item={item}
                {...getSwipeProps(item.id)}
                onPress={() => handleChatPress(item)}
                onLeave={() => handleLeave(item.id)}
                onArchive={() => handleArchive(item.id)}
                onUnarchive={() => {}}
              />
            ))}
          </ChatSection>
        </View>

        <ArchivedFooter count={archivedCount} onPress={handleArchivedPress} />
      </ScrollView>

      {peekPlan ? (
        <PlanDetailModal
          visible={peekVisible}
          plan={peekPlan}
          initialView="chat"
          onClose={() => setPeekVisible(false)}
          onJoin={() => {}}
          onCancelRequest={id => void handleCancelRequest(id)}
        />
      ) : null}
    </TabScreen>
  )
}
