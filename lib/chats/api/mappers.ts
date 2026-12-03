import { strings } from '@/constants/strings'
import { avatarColorsForId, DELETED_USER_AVATAR_COLORS, initialsFromName } from '@/lib/utils/avatar'
import { resolveSystemContent, systemPayloadFromName } from '@/lib/chats/systemMessage'
import { supabase } from '@/lib/supabase'
import { ChatMessage, Participant } from '@/types'
import { unwrapProfile, type MessageRow } from './shared'

/**
 * NOS-13: when an account is deleted, the FK sets messages.user_id to null.
 * System messages are the ones with type 'system'; a null user_id on any
 * other type means "the author deleted their account".
 * No senderId, so the long-press report/block menu doesn't open for it.
 */
function deletedUserMessage(row: { id: string; content: string; created_at: string }): ChatMessage {
  const name = strings.common.deletedUser
  return {
    id: row.id,
    type: 'user',
    content: row.content,
    createdAt: row.created_at,
    timeLabel: formatTimestampLabel(row.created_at),
    isOwn: false,
    sender: {
      name,
      initials: initialsFromName(name),
      bg: DELETED_USER_AVATAR_COLORS.bg,
      text: DELETED_USER_AVATAR_COLORS.text,
    },
  }
}

export function previewTextFromMessage(
  content: string,
  displayName?: string | null,
): string {
  return resolveSystemContent(content, systemPayloadFromName(displayName))
}

export async function resolveMessagePreview(message: {
  content: string
  user_id: string | null
}): Promise<string> {
  if (!message.user_id) return previewTextFromMessage(message.content)

  const { data } = await supabase
    .from('profiles')
    .select('display_name')
    .eq('id', message.user_id)
    .maybeSingle()

  return previewTextFromMessage(message.content, data?.display_name)
}

export function formatTimestampLabel(iso: string): string {
  const date = new Date(iso)
  return date.toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

export type ThreadMessageInsert = {
  id: string
  plan_id: string
  user_id: string | null
content: string
  type: string
  created_at: string
}

export function mapRealtimeMessageToChatMessage(
  row: ThreadMessageInsert,
  currentUserId: string | null,
  participants: Participant[],
): ChatMessage {
  if (row.type === 'system') {
    const name = participants.find(p => p.id === row.user_id)?.name
    return {
      id: row.id,
      type: 'system',
      content: resolveSystemContent(row.content, systemPayloadFromName(name)),
      createdAt: row.created_at,
      timeLabel: formatTimestampLabel(row.created_at),
    }
  }

  if (row.user_id === null) return deletedUserMessage(row)

  const isOwn = currentUserId != null && row.user_id === currentUserId
  if (isOwn) {
    return {
      id: row.id,
      type: 'user',
      content: row.content,
      createdAt: row.created_at,
      timeLabel: formatTimestampLabel(row.created_at),
      isOwn: true,
      senderId: row.user_id!,
    }
  }

  const participant = participants.find(p => p.id === row.user_id)
  const name = participant?.name ?? strings.common.userFallback
  const colors = participant
    ? { bg: participant.avatarBg, text: participant.avatarText }
    : avatarColorsForId(row.user_id!)

  return {
    id: row.id,
    type: 'user',
    content: row.content,
    createdAt: row.created_at,
    timeLabel: formatTimestampLabel(row.created_at),
    isOwn: false,
    senderId: row.user_id!,
    sender: {
      name,
      initials: participant?.initials ?? initialsFromName(name),
      bg: colors.bg,
      text: colors.text,
    },
  }
}

export function mapMessageRow(row: MessageRow, userId: string): ChatMessage {
  if (row.type === 'system') {
    const name = unwrapProfile(row.profiles)?.display_name
    return {
      id: row.id,
      type: 'system',
      content: resolveSystemContent(row.content, systemPayloadFromName(name)),
      createdAt: row.created_at,
      timeLabel: formatTimestampLabel(row.created_at),
    }
  }

  if (row.user_id === null) return deletedUserMessage(row)

  const profile = unwrapProfile(row.profiles)
  const name = profile?.display_name?.trim() || strings.common.userFallback
  const colors = avatarColorsForId(row.user_id)

  return {
    id: row.id,
    type: 'user',
    content: row.content,
    createdAt: row.created_at,
    timeLabel: formatTimestampLabel(row.created_at),
    isOwn: row.user_id === userId,
    senderId: row.user_id!,
    sender:
      row.user_id === userId
        ? undefined
        : {
            name,
            initials: initialsFromName(name),
            bg: colors.bg,
            text: colors.text,
          },
  }
}
