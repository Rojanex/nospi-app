import { MESSAGES_PAGE_SIZE } from '@/lib/env_reader'
import { supabase } from '@/lib/supabase'
import { ChatMessage } from '@/types'
import { type MessageRow } from './shared'
import { requireUserId, setMessagesCache } from './cache'
import { mapMessageRow } from './mappers'

export function prefetchMessages(planId: string): void {
  fetchMessagesPage(planId)
    .then(page => setMessagesCache(planId, page.messages, page.hasMore))
    .catch(() => {})
}

export type MessagesPage = {
  messages: ChatMessage[]
  hasMore: boolean
}

/** Newest-first query returned oldest-first. `beforeCreatedAt` loads older history. */
export async function fetchMessagesPage(
  planId: string,
  opts: { beforeCreatedAt?: string; limit?: number } = {},
): Promise<MessagesPage> {
  const userId = await requireUserId()
  const limit = opts.limit ?? MESSAGES_PAGE_SIZE

  let query = supabase
    .from('messages')
    .select('id, content, type, user_id, created_at, profiles(display_name, avatar_url)')
    .eq('plan_id', planId)
    .order('created_at', { ascending: false })
    .limit(limit + 1)

  if (opts.beforeCreatedAt) {
    query = query.lt('created_at', opts.beforeCreatedAt)
  }

  const { data, error } = await query

  if (error) {
    console.error('[fetchMessagesPage]', error)
    throw error
  }

  const rows = (data as unknown as MessageRow[] | null) ?? []
  const hasMore = rows.length > limit
  const pageRows = rows.slice(0, limit).reverse()
  const messages = pageRows.map(row => mapMessageRow(row, userId))

  if (!opts.beforeCreatedAt) {
    setMessagesCache(planId, messages, hasMore)
  }

  return { messages, hasMore }
}

export async function sendMessage(planId: string, content: string): Promise<void> {
  const userId = await requireUserId()

  const { error } = await supabase.from('messages').insert({
    plan_id: planId,
    user_id: userId,
    content,
    type: 'text',
  })

  if (error) {
    console.error('[sendMessage]', error)
    throw error
  }
}

export async function insertSystemMessage(planId: string, content: string): Promise<void> {
  const { error } = await supabase.from('messages').insert({
    plan_id: planId,
    user_id: null,
    content,
    type: 'system',
  })

  if (error) {
    console.error('[insertSystemMessage]', error)
    throw error
  }
}
