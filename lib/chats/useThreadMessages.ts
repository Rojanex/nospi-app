import {
  fetchMessagesPage,
  getMessagesCacheMeta,
  mapRealtimeMessageToChatMessage,
  sendMessage,
  setMessagesCache,
  subscribeToThreadMessages,
  type MessagesPage,
} from '@/lib/chats/api'
import { strings } from '@/constants/strings'
import { supabase } from '@/lib/supabase'
import { ChatMessage, Participant } from '@/types'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { type MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { NativeScrollEvent, NativeSyntheticEvent } from 'react-native'

/** Scroll offset (inverted list) at or below this counts as "pinned to latest". */
const NEAR_BOTTOM_PX = 80

type PendingOptimistic = {
  localId: string
  content: string
}

function mergeByCreatedAt(current: ChatMessage[], page: ChatMessage[]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>()
  for (const message of current) byId.set(message.id, message)
  for (const message of page) byId.set(message.id, message)
  return Array.from(byId.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

/**
 * Messages of one chat: cache, older pages, live updates, optimistic sends and scroll state.
 * The screen loads the first page (with the plan) and hands it over with applyFirstPage.
 */
export function useThreadMessages(
  planId: string | undefined,
  currentUserIdRef: MutableRefObject<string | null>,
  participantsRef: MutableRefObject<Participant[]>,
) {
  const initialCache = useMemo(() => (planId ? getMessagesCacheMeta(planId) : null), [planId])

  const [messages, setMessages] = useState<ChatMessage[]>(() => initialCache?.messages ?? [])
  const [hasMoreOlder, setHasMoreOlder] = useState(() => initialCache?.hasMore ?? false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [listEpoch, setListEpoch] = useState(0)

  const pendingRef = useRef<PendingOptimistic[]>([])
  const messagesRef = useRef(messages)
  messagesRef.current = messages
  const hasMoreOlderRef = useRef(hasMoreOlder)
  hasMoreOlderRef.current = hasMoreOlder
  const isNearBottomRef = useRef(true)
  const loadedOlderRef = useRef(false)
  const loadingOlderRef = useRef(false)

  const listMessages = useMemo(() => [...messages].reverse(), [messages])

  /** Updates the list and the shared cache together. Omitting hasMore keeps the cached flag. */
  const updateMessages = useCallback(
    (update: (current: ChatMessage[]) => ChatMessage[], hasMore?: boolean) => {
      if (!planId) return
      setMessages(current => {
        const updated = update(current)
        setMessagesCache(planId, updated, hasMore)
        return updated
      })
    },
    [planId],
  )

  const requestScrollToLatest = useCallback((reason: string) => {
    setUnreadCount(0)
    if (reason === 'realtime-near-bottom' && isNearBottomRef.current) return
    isNearBottomRef.current = true
    setListEpoch(value => value + 1)
  }, [])

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const nearBottom = event.nativeEvent.contentOffset.y <= NEAR_BOTTOM_PX
    isNearBottomRef.current = nearBottom
    if (nearBottom && unreadCount > 0) setUnreadCount(0)
  }

  const applyFirstPage = useCallback(
    (page: MessagesPage) => {
      updateMessages(
        current => (current.length === 0 ? page.messages : mergeByCreatedAt(current, page.messages)),
        loadedOlderRef.current ? undefined : page.hasMore,
      )
      if (!loadedOlderRef.current) setHasMoreOlder(page.hasMore)
    },
    [updateMessages],
  )

  useEffect(() => {
    loadedOlderRef.current = false
    isNearBottomRef.current = true
    setUnreadCount(0)
  }, [planId])

  const loadOlderMessages = useCallback(async () => {
    if (!planId || loadingOlderRef.current || !hasMoreOlderRef.current) return

    const oldest = messagesRef.current[0]
    if (!oldest?.createdAt) return

    loadingOlderRef.current = true
    setLoadingOlder(true)
    try {
      const page = await fetchMessagesPage(planId, { beforeCreatedAt: oldest.createdAt })
      loadedOlderRef.current = true
      updateMessages(current => mergeByCreatedAt(current, page.messages), page.hasMore)
      setHasMoreOlder(page.hasMore)
    } catch (err) {
      console.error('[useThreadMessages] load older', err)
    } finally {
      loadingOlderRef.current = false
      setLoadingOlder(false)
    }
  }, [planId, updateMessages])

  // Live messages. Our own sends come back here too: they replace their optimistic copy.
  useEffect(() => {
    if (!planId) return

    pendingRef.current = []
    let cancelled = false
    let channel: RealtimeChannel | undefined

    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return

      const sessionUserId = data.session?.user?.id ?? null
      if (sessionUserId) currentUserIdRef.current = sessionUserId

      channel = subscribeToThreadMessages(planId, row => {
        const currentUserId = currentUserIdRef.current
        const isOwn = currentUserId != null && row.user_id != null && row.user_id === currentUserId

        if (isOwn) {
          const pendingIndex = pendingRef.current.findIndex(pending => pending.content === row.content)
          if (pendingIndex !== -1) {
            const [matched] = pendingRef.current.splice(pendingIndex, 1)
            const confirmed = mapRealtimeMessageToChatMessage(row, currentUserId, participantsRef.current)
            updateMessages(current =>
              current.map(message => (message.id === matched.localId ? confirmed : message)),
            )
            return
          }
        }

        const next = mapRealtimeMessageToChatMessage(row, currentUserId, participantsRef.current)
        updateMessages(current =>
          current.some(message => message.id === next.id) ? current : [...current, next],
        )

        if (isNearBottomRef.current) {
          requestScrollToLatest('realtime-near-bottom')
        } else if (!isOwn && next.type === 'user') {
          setUnreadCount(count => count + 1)
        }
      })

      if (cancelled) void supabase.removeChannel(channel)
    })

    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [planId, currentUserIdRef, participantsRef, requestScrollToLatest, updateMessages])

  /** Shows the message at once and sends it; returns false (and removes it) if sending failed. */
  async function sendOptimistic(content: string): Promise<boolean> {
    if (!planId) return false

    const newMessage: ChatMessage = {
      id: `local-${Date.now()}`,
      type: 'user',
      content,
      createdAt: new Date().toISOString(),
      timeLabel: strings.chatsTab.sendingTimeLabel,
      isOwn: true,
    }

    updateMessages(current => [...current, newMessage])
    pendingRef.current.push({ localId: newMessage.id, content })
    requestScrollToLatest('own-send')

    try {
      await sendMessage(planId, content)
      return true
    } catch (err) {
      console.error('[useThreadMessages] send', err)
      pendingRef.current = pendingRef.current.filter(pending => pending.localId !== newMessage.id)
      updateMessages(current => current.filter(message => message.id !== newMessage.id))
      return false
    }
  }

  function hideMessagesFrom(userId: string) {
    updateMessages(current => current.filter(message => message.senderId !== userId))
  }

  return {
    messages,
    listMessages,
    loadingOlder,
    unreadCount,
    listEpoch,
    hadCache: !!initialCache,
    applyFirstPage,
    loadOlderMessages,
    handleScroll,
    requestScrollToLatest,
    sendOptimistic,
    hideMessagesFrom,
  }
}
