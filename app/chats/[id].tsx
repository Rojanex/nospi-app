import { Colors } from '@/assets/constants/Colors'
import { ChatComposer } from '@/components/chats/ChatComposer'
import {
  MessageActionMenu,
  type MessageAnchor,
} from '@/components/chats/MessageActionMenu'
import { ChatThreadHeader } from '@/components/chats/ChatThreadHeader'
import { MessageBubble, isSameMessageGroup } from '@/components/chats/MessageBubble'
import { ParticipantsSheet } from '@/components/chats/ParticipantsSheet'
import { RequestsSheet } from '@/components/chats/RequestsSheet'
import { BlockSheet, type BlockSheetTarget } from '@/components/moderation/BlockSheet'
import { ReportSheet } from '@/components/moderation/ReportSheet'
import { TabScreen } from '@/components/layout/TabScreen'
import { EASE_OUT, STATE_SWAP_MS, stateSwapEnter } from '@/constants/motion'
import { isPlanActive, isPlanExpired } from '@/constants/planStatus'
import { strings } from '@/constants/strings'
import {
  asActivityType,
  fetchMessagesPage,
  fetchParticipants,
  fetchPlanMeta,
  getMessagesCacheMeta,
  type JoinRequest,
  mapPlanStatusToUi,
} from '@/lib/chats/api'
import type { ReportTarget } from '@/lib/moderation/api'
import { useChatHeadsUp } from '@/lib/chats/useChatHeadsUp'
import { useJoinRequests } from '@/lib/chats/useJoinRequests'
import { useThreadMessages } from '@/lib/chats/useThreadMessages'
import { useThreadParticipants } from '@/lib/chats/useThreadParticipants'
import { useKeyboardHeight } from '@/lib/ui/useKeyboardHeight'
import { answerJoinRequest, deletePlan, leavePlan, PlanFullError } from '@/lib/plans/lifecycle'
import { showNotice } from '@/lib/ui/notice'
import * as Haptics from 'expo-haptics'
import Animated, { FadeOut, useReducedMotion } from 'react-native-reanimated'
import { notifyPlanDeleted } from '@/lib/plans/plansEvents'
import { ChatListItem, ChatMessage } from '@/types'
import { useLocalSearchParams, useRouter } from 'expo-router'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

function parseChatParam(raw: string | string[] | undefined): ChatListItem | null {
  if (!raw) return null
  const value = Array.isArray(raw) ? raw[0] : raw
  try {
    return JSON.parse(value) as ChatListItem
  } catch {
    return null
  }
}

export default function ChatThread() {
  const { id, chat: chatParam } = useLocalSearchParams<{ id: string; chat?: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()

  const seededChat = useMemo(() => parseChatParam(chatParam), [chatParam])

  const [chat, setChat] = useState<ChatListItem | null>(seededChat)
  const [draft, setDraft] = useState('')
  const [participantsVisible, setParticipantsVisible] = useState(false)
  const [requestsVisible, setRequestsVisible] = useState(false)
  const [headerLoading, setHeaderLoading] = useState(!seededChat)
  const [error, setError] = useState<string | null>(null)
  const keyboardHeight = useKeyboardHeight()
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null)
  const [blockTarget, setBlockTarget] = useState<BlockSheetTarget | null>(null)
  /** Composer bottom padding held in place while a message is selected (keyboard was open). */
  const [frozenBottomInset, setFrozenBottomInset] = useState<number | null>(null)
  const [messageMenu, setMessageMenu] = useState<{
    message: ChatMessage
    anchor: MessageAnchor
  } | null>(null)
  const reducedMotion = useReducedMotion()

  const currentUserIdRef = useRef<string | null>(null)
  /** Host: refetch the pending requests when a request is created, cancelled or answered. */
  const requestsChangedRef = useRef<() => void>(() => {})

  const { participants, participantsRef, setParticipants, remove: removeParticipant } =
    useThreadParticipants(id, currentUserIdRef, () => requestsChangedRef.current())

  const {
    messages,
    listMessages,
    loadingOlder,
    unreadCount,
    listEpoch,
    hadCache,
    applyFirstPage,
    loadOlderMessages,
    handleScroll,
    requestScrollToLatest,
    sendOptimistic,
    hideMessagesFrom,
  } = useThreadMessages(id, currentUserIdRef, participantsRef)

  const [messagesLoading, setMessagesLoading] = useState(() => !hadCache)

  const loadThread = useCallback(async () => {
    if (!id) return

    setError(null)
    if (!seededChat) setHeaderLoading(true)

    const hasCachedMessages = !!getMessagesCacheMeta(id)
    if (!hasCachedMessages) setMessagesLoading(true)

    try {
      if (seededChat) {
        const [page, fetchedParticipants] = await Promise.all([
          fetchMessagesPage(id),
          fetchParticipants(id),
        ])

        const self = fetchedParticipants.find(participant => participant.isSelf)
        setChat(current =>
          current
            ? {
                ...current,
                isHost: self ? self.role === 'host' : current.isHost,
                // The list may be stale (e.g. still 'requested' right after approval).
                membership: self ? 'approved' : current.membership,
              }
            : current,
        )
        applyFirstPage(page)
        setParticipants(fetchedParticipants)
        if (self) currentUserIdRef.current = self.id
      } else {
        const [planMeta, page, fetchedParticipants] = await Promise.all([
          fetchPlanMeta(id),
          fetchMessagesPage(id),
          fetchParticipants(id),
        ])

        if (!planMeta) {
          setChat(null)
          return
        }

        const self = fetchedParticipants.find(participant => participant.isSelf)
        setChat({
          id: planMeta.id,
          activityType: asActivityType(planMeta.activity_type),
          title: planMeta.title,
          previewText: planMeta.previewText,
          timeLabel: planMeta.timeLabel,
          memberCount: fetchedParticipants.length,
          isHost: self?.role === 'host',
          status: mapPlanStatusToUi(planMeta.status),
          archivedAt: null,
          membership: self ? 'approved' : 'requested',
          pendingRequests: 0,
        })
        applyFirstPage(page)
        setParticipants(fetchedParticipants)
        if (self) currentUserIdRef.current = self.id
      }
    } catch (err) {
      console.error('[chat-thread] load', err)
      setError(strings.chatsTab.loadError)
    } finally {
      setHeaderLoading(false)
      setMessagesLoading(false)
    }
  }, [id, seededChat, applyFirstPage, setParticipants])

  useEffect(() => {
    loadThread()
  }, [loadThread])

  const isHostOfActivePlan = !!chat?.isHost && !!chat && isPlanActive(chat.status)

  const {
    requests: joinRequests,
    maxSpots,
    setMaxSpots,
    reload: reloadRequests,
  } = useJoinRequests(id, isHostOfActivePlan)

  useEffect(() => {
    requestsChangedRef.current = () => void reloadRequests()
  }, [reloadRequests])

  useChatHeadsUp(!!chat && chat.membership === 'approved' && isPlanActive(chat.status))

  if (headerLoading && !chat) {
    return (
      <TabScreen>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={Colors.buttons.orange} />
        </View>
      </TabScreen>
    )
  }

  if (error && !chat) {
    return (
      <TabScreen>
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-center text-body text-ink-50">{error}</Text>
        </View>
      </TabScreen>
    )
  }

  if (!chat) {
    return (
      <TabScreen>
        <View className="flex-1 items-center justify-center">
          <Text className="text-body text-ink-50">{strings.chatsTab.notFoundChat}</Text>
        </View>
      </TabScreen>
    )
  }

  const chatItem = {
    ...chat,
    memberCount:
      !messagesLoading || participants.length > 0
        ? participants.length
        : chat.memberCount,
  }

  async function handleSend() {
    const content = draft.trim()
    if (!content || !id || isPlanExpired(chatItem.status)) return

    setDraft('')
    const sent = await sendOptimistic(content)
    if (!sent) {
      setDraft(content)
      setError(strings.chatsTab.loadError)
    }
  }

  function handlePressMembers() {
    Keyboard.dismiss()
    setParticipantsVisible(true)
  }

  async function answerRequest(request: JoinRequest, answer: 'approved' | 'declined' | 'requested') {
    if (!id) return
    try {
      await answerJoinRequest(id, request.userId, answer, request.name)
      if (answer === 'approved') {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      }
    } catch (err) {
      if (err instanceof PlanFullError) {
        // Someone else took the last spot: the sheet turns "Aprobar" off.
        setMaxSpots(participants.length)
      } else {
        console.error('[chat-thread] answer request', err)
        showNotice(strings.chatsTab.answerError)
      }
      throw err
    }
  }

  async function handleRemoveMember(memberId: string) {
    try {
      await removeParticipant(memberId)
    } catch (err) {
      console.error('[chat-thread] remove member', err)
      setError(strings.chatsTab.loadError)
    }
  }

  async function handleLeave() {
    if (!id) return

    try {
      await leavePlan(id, chatItem.isHost)
      setParticipantsVisible(false)
      router.back()
    } catch (err) {
      console.error('[chat-thread] leave', err)
      setError(strings.chatsTab.loadError)
    }
  }

  async function handleDeletePlan() {
    if (!id) return

    try {
      await deletePlan(id)
      notifyPlanDeleted(id)
      setParticipantsVisible(false)
      router.back()
    } catch (err) {
      console.error('[chat-thread] delete plan', err)
      setError(strings.chatsTab.loadError)
    }
  }

  function handleBlockChange(userId: string, blocked: boolean) {
    if (blocked) {
      hideMessagesFrom(userId)
    } else {
      void loadThread()
    }
  }

  function handleMessageLongPress(message: ChatMessage, anchor: MessageAnchor) {
    if (!message.senderId || message.isOwn || message.type !== 'user') return

  
    if (keyboardHeight > 0) setFrozenBottomInset(keyboardHeight)
    setMessageMenu({ message, anchor })
    Keyboard.dismiss()
  }

  function closeMessageMenu() {
    setMessageMenu(null)
    setFrozenBottomInset(null)
  }

  const menuMessage = messageMenu?.message ?? null
  const menuSenderId = menuMessage?.senderId
  const menuSenderName = menuMessage?.sender?.name ?? strings.common.userFallback
  const messageMenuItems =
    menuMessage && menuSenderId
      ? [
          {
            key: 'report',
            label: strings.moderation.reportMessage,
            icon: 'flag-outline' as const,
            onPress: () => setReportTarget({ type: 'message', id: menuMessage.id }),
          },
          {
            key: 'block',
            label: strings.moderation.blockUserAction(menuSenderName),
            icon: 'ban-outline' as const,
            onPress: () =>
              setBlockTarget({ userId: menuSenderId, name: menuSenderName, block: true }),
          },
        ]
      : []

  return (
    <TabScreen
      header={
        <ChatThreadHeader
          item={chatItem}
          onBack={() => router.back()}
          onPressMembers={handlePressMembers}
        />
      }
    >
      <View style={{ flex: 1 }}>
        {error ? (
          <Text className="px-4 pt-2 text-body text-ink-50">{error}</Text>
        ) : null}

        {isHostOfActivePlan && joinRequests.length > 0 ? (
          <Animated.View
            entering={reducedMotion ? undefined : stateSwapEnter}
            exiting={reducedMotion ? undefined : FadeOut.duration(STATE_SWAP_MS).easing(EASE_OUT)}
            className="px-4 pt-2"
          >
            <Pressable
              onPress={() => {
                Keyboard.dismiss()
                setRequestsVisible(true)
              }}
              accessibilityRole="button"
              className="flex-row items-center justify-between rounded-2xl px-4 py-3"
              style={({ pressed }) => ({
                backgroundColor: Colors.surface.orangeLight,
                transform: [{ scale: pressed ? 0.98 : 1 }],
              })}
            >
              <Text className="text-body font-semibold text-ink">
                {strings.chatsTab.requestsBanner(joinRequests.length)}
              </Text>
              <Text className="text-body font-bold" style={{ color: Colors.tone.orangeInk }}>
                {strings.chatsTab.requestsBannerCta}
              </Text>
            </Pressable>
          </Animated.View>
        ) : null}

        {messagesLoading ? (
          <View className="flex-1 items-center justify-center py-12">
            <ActivityIndicator size="small" color={Colors.buttons.orange} />
          </View>
        ) : messages.length === 0 ? (
          <View className="flex-1 items-center justify-center py-12">
            <Text className="text-body text-ink-40">{strings.chatsTab.emptyMessages}</Text>
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <FlatList
              key={`thread-${id}-${listEpoch}`}
              style={{ flex: 1 }}
              contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 16 }}
              data={listMessages}
              keyExtractor={item => item.id}
              renderItem={({ item, index }) => {
                // listMessages is newest-first (inverted). Older = index+1, newer = index-1.
                const older = listMessages[index + 1]
                const newer = listMessages[index - 1]
                const isFirstInGroup = !isSameMessageGroup(item, older)
                const isLastInGroup = !isSameMessageGroup(item, newer)
                return (
                  <MessageBubble
                    message={item}
                    isFirstInGroup={isFirstInGroup}
                    isLastInGroup={isLastInGroup}
                    onLongPress={
                      item.isOwn || item.type !== 'user' ? undefined : handleMessageLongPress
                    }
                  />
                )
              }}
              inverted
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
              onScroll={handleScroll}
              scrollEventThrottle={16}
              onEndReached={loadOlderMessages}
              onEndReachedThreshold={0.3}
              maintainVisibleContentPosition={
                loadingOlder ? { minIndexForVisible: 1 } : undefined
              }
              ListFooterComponent={
                loadingOlder ? (
                  <View className="items-center py-3">
                    <ActivityIndicator size="small" color={Colors.buttons.orange} />
                  </View>
                ) : null
              }
            />

            {unreadCount > 0 ? (
              <View
                pointerEvents="box-none"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 12,
                  alignItems: 'center',
                  zIndex: 10,
                }}
              >
                <Pressable
                  onPress={() => requestScrollToLatest('pill-tap')}
                  className="rounded-full px-4 py-2.5"
                  style={{
                    backgroundColor: Colors.surface.orangeLight,
                    borderWidth: 1,
                    borderColor: Colors.primary[100],
                    shadowColor: Colors.buttons.orange,
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.2,
                    shadowRadius: 10,
                    elevation: 5,
                  }}
                >
                  <Text
                    className="text-body font-semibold"
                    style={{ color: Colors.buttons.orange }}
                  >
                    {strings.chatsTab.newMessagesBadge(unreadCount)}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        )}

        <View
          style={{
            paddingBottom:
              frozenBottomInset ?? (keyboardHeight > 0 ? keyboardHeight : insets.bottom),
          }}
        >
          <ChatComposer
            status={chatItem.status}
            value={draft}
            onChangeValue={setDraft}
            onSend={handleSend}
          />
        </View>
      </View>

      <ParticipantsSheet
        visible={participantsVisible}
        onClose={() => setParticipantsVisible(false)}
        chat={chatItem}
        participants={participants}
        onRemoveMember={handleRemoveMember}
        onLeave={handleLeave}
        onDeletePlan={handleDeletePlan}
        onBlockChange={handleBlockChange}
      />

      <RequestsSheet
        visible={requestsVisible}
        onClose={() => setRequestsVisible(false)}
        title={chatItem.title}
        requests={joinRequests}
        spotsLeft={maxSpots === null ? null : maxSpots - participants.length}
        onApprove={request => answerRequest(request, 'approved')}
        onDecline={request => answerRequest(request, 'declined')}
        onUndoDecline={request => answerRequest(request, 'requested')}
      />

      <MessageActionMenu
        message={messageMenu?.message ?? null}
        anchor={messageMenu?.anchor ?? null}
        items={messageMenuItems}
        onClose={closeMessageMenu}
      />

      <ReportSheet target={reportTarget} onClose={() => setReportTarget(null)} />

      <BlockSheet
        target={blockTarget}
        onClose={() => setBlockTarget(null)}
        onDone={handleBlockChange}
      />
    </TabScreen>
  )
}
