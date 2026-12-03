import { CHAT_LIST_CACHE_TTL_MS, MESSAGES_CACHE_TTL_MS } from '@/lib/env_reader'
import { supabase } from '@/lib/supabase'
import { ChatListItem, ChatMessage } from '@/types'

let _cachedUserId: string | null = null

export function setCachedUserId(id: string | null): void {
  _cachedUserId = id
}

export function getCachedUserId(): string | null {
  return _cachedUserId
}

export function clearUserIdCache(): void {
  _cachedUserId = null
}

export async function requireUserId(): Promise<string> {
  if (_cachedUserId) return _cachedUserId
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session?.user) {
    throw new Error('Not authenticated')
  }
  _cachedUserId = data.session.user.id
  return _cachedUserId
}

type ChatListCacheEntry = { data: ChatListItem[]; fetchedAt: number }

let _chatListCache: ChatListCacheEntry | null = null

export function getChatListCache(): ChatListItem[] | null {
  if (!_chatListCache || Date.now() - _chatListCache.fetchedAt > CHAT_LIST_CACHE_TTL_MS) return null
  return _chatListCache.data
}

type ChatListListener = (data: ChatListItem[]) => void

const chatListListeners = new Set<ChatListListener>()

/** Called every time the chat list is stored (the Chats tab badge listens to this). */
export function subscribeChatList(listener: ChatListListener): () => void {
  chatListListeners.add(listener)
  return () => {
    chatListListeners.delete(listener)
  }
}

export function setChatListCache(data: ChatListItem[]): void {
  _chatListCache = { data, fetchedAt: Date.now() }
  chatListListeners.forEach(listener => listener(data))
}

export function clearChatListCache(): void {
  _chatListCache = null
}

export function patchChatListArchivedAt(planId: string, archivedAt: string | null): void {
  const cached = getChatListCache()
  if (!cached) return
  setChatListCache(
    cached.map(item => (item.id === planId ? { ...item, archivedAt } : item)),
  )
}

type MessagesCacheEntry = {
  data: ChatMessage[]
  hasMore: boolean
  fetchedAt: number
}

const _messagesCacheByPlan = new Map<string, MessagesCacheEntry>()

export type MessagesCacheMeta = {
  messages: ChatMessage[]
  hasMore: boolean
}

export function getMessagesCacheMeta(planId: string): MessagesCacheMeta | null {
  const entry = _messagesCacheByPlan.get(planId)
  if (!entry || Date.now() - entry.fetchedAt > MESSAGES_CACHE_TTL_MS) return null
  return { messages: entry.data, hasMore: entry.hasMore }
}

export function getMessagesCache(planId: string): ChatMessage[] | null {
  return getMessagesCacheMeta(planId)?.messages ?? null
}

/** When `hasMore` is omitted, keep the previous flag (realtime / merge updates). */
export function setMessagesCache(
  planId: string,
  data: ChatMessage[],
  hasMore?: boolean,
): void {
  const existing = _messagesCacheByPlan.get(planId)
  _messagesCacheByPlan.set(planId, {
    data,
    hasMore: hasMore ?? existing?.hasMore ?? false,
    fetchedAt: Date.now(),
  })
}

export function clearMessagesCache(): void {
  _messagesCacheByPlan.clear()
}
