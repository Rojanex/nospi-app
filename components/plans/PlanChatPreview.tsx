import { Colors } from '@/assets/constants/Colors'
import { strings } from '@/constants/strings'
import { PlanGradientTokens } from '@/lib/plans/gradientTokens'
import {
  avatarColorsForId,
  DELETED_USER_AVATAR_COLORS,
  initialsFromName,
} from '@/lib/utils/avatar'
import { PlanMessagePreview } from '@/types'
import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import React from 'react'
import { StyleSheet, Text, View } from 'react-native'

const MASK_MIN_DOTS = 3
const MASK_MAX_DOTS = 14
const MASK_CHARS_PER_DOT = 4
const ENTRY_ROW_MAX_AVATARS = 3

/** Dots roughly as long as the real message, so the feed shows activity but not content. */
function maskContent(content: string) {
  const dots = Math.min(
    MASK_MAX_DOTS,
    Math.max(MASK_MIN_DOTS, Math.round(content.length / MASK_CHARS_PER_DOT)),
  )
  return '•'.repeat(dots)
}

export function SenderAvatar({
  message,
  className = '',
  small = false,
}: {
  message: PlanMessagePreview
  className?: string
  small?: boolean
}) {
  const colors = message.userId ? avatarColorsForId(message.userId) : DELETED_USER_AVATAR_COLORS
  return (
    <View
      className={`z-10 ${small ? 'h-5 w-5' : 'h-6 w-6'} items-center justify-center overflow-hidden rounded-full border-2 border-white ${className}`}
      style={{ backgroundColor: colors.bg }}
      accessible
      accessibilityLabel={message.senderName}
    >
      {message.avatarUrl ? (
        <Image
          source={{ uri: message.avatarUrl }}
          style={StyleSheet.absoluteFill}
          cachePolicy="memory-disk"
          contentFit="cover"
        />
      ) : (
        <Text
          className={`${small ? 'text-[8px]' : 'text-micro'} font-bold`}
          style={{ color: colors.text }}
        >
          {initialsFromName(message.senderName)}
        </Text>
      )}
    </View>
  )
}

type BubbleProps = {
  message: PlanMessagePreview
  isHost: boolean
  tokens: PlanGradientTokens
  /** Feed card: hide the text behind dots. The floating chat shows it in full. */
  masked?: boolean
  /** Smaller bubble and avatar (feed card, held detail). */
  small?: boolean
}

export function ChatPreviewBubble({
  message,
  isHost,
  tokens,
  masked = false,
  small = false,
}: BubbleProps) {
  return (
    <View className={`flex-row items-end ${isHost ? 'justify-end' : 'justify-start'}`}>
      {isHost ? null : <SenderAvatar message={message} className="-mb-1" small={small} />}
      <View
        className={`max-w-[80%] border ${small ? 'rounded-[11px] px-2.5 py-0.5' : 'rounded-[14px] px-3 py-1.5'} ${isHost ? '-mr-2' : '-ml-2'}`}
        style={{
          backgroundColor: isHost ? tokens.hostBubbleBg : Colors.white,
          borderColor: isHost ? tokens.hostBubbleBorder : Colors.neutral.border,
        }}
      >
        {masked ? (
          <Text
            className="text-caption leading-[16px] tracking-[2px] text-black-400"
            numberOfLines={1}
            accessibilityLabel={strings.plansFeed.chatPreviewHiddenA11y}
          >
            {maskContent(message.content)}
          </Text>
        ) : (
          <Text
            className={`${small ? 'text-caption leading-[16px]' : 'text-body leading-[19px]'} text-black-100`}
            numberOfLines={small ? 2 : undefined}
          >
            {message.content}
          </Text>
        )}
      </View>
      {isHost ? <SenderAvatar message={message} className="-mb-1" small={small} /> : null}
    </View>
  )
}

/** Most recent senders first, one avatar per person. */
export function uniqueRecentSenders(messages: PlanMessagePreview[], max: number) {
  const seen = new Set<string>()
  const senders: PlanMessagePreview[] = []
  for (let i = messages.length - 1; i >= 0 && senders.length < max; i--) {
    const message = messages[i]
    const key = message.userId ?? `deleted-${message.id}`
    if (seen.has(key)) continue
    seen.add(key)
    senders.push(message)
  }
  return senders
}

type PanelProps = {
  tokens: PlanGradientTokens
  hostId: string
  /** null while loading */
  messages: PlanMessagePreview[] | null
  moreCount?: number
}

/** Feed card panel. Renders nothing when nobody has written yet. */
export function PlanChatPanel({ tokens, hostId, messages, moreCount = 0 }: PanelProps) {
  if (messages !== null && messages.length === 0) return null

  return (
    <View
      className="rounded-2xl border px-3 py-2.5"
      style={{
        experimental_backgroundImage: tokens.panelGradient,
        borderColor: tokens.panelBorder,
      }}
    >
      <View className="mb-1.5 flex-row items-center gap-1.5">
        <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tokens.accentColor }} />
        <Text className="flex-1 text-caption font-bold" style={{ color: tokens.accentColor }}>
          {strings.plansFeed.chatPeekHint}
        </Text>
      </View>

      {messages === null ? (
        <View className="mx-2 h-6 rounded-[11px] bg-white/70" />
      ) : (
        <View className="gap-1">
          {messages.map(message => (
            <ChatPreviewBubble
              key={message.id}
              message={message}
              isHost={message.userId === hostId}
              tokens={tokens}
              masked
              small
            />
          ))}
        </View>
      )}

      {moreCount > 0 ? (
        <View
          className="z-10 -mt-1.5 self-center rounded-full bg-white px-3 py-0.5"
          style={styles.morePill}
        >
          <Text className="text-label font-bold tracking-wide" style={{ color: tokens.accentColor }}>
            {strings.plansFeed.chatPreviewMore(moreCount).toUpperCase()}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

type InlineChatProps = {
  tokens: PlanGradientTokens
  hostId: string
  /** Latest messages, oldest first */
  messages: PlanMessagePreview[]
}

/** Held plan detail: the finger is already down, so the latest messages show inline (real text). */
export function ChatPeekInlinePanel({ tokens, hostId, messages }: InlineChatProps) {
  return (
    <View
      className="gap-1 rounded-2xl border px-3 py-2.5"
      style={{
        experimental_backgroundImage: tokens.panelGradient,
        borderColor: tokens.panelBorder,
      }}
    >
      {messages.map(message => (
        <ChatPreviewBubble
          key={message.id}
          message={message}
          isHost={message.userId === hostId}
          tokens={tokens}
          small
        />
      ))}
    </View>
  )
}

type EntryRowProps = {
  tokens: PlanGradientTokens
  messages: PlanMessagePreview[]
}

/** Plan detail's way into the chat: hold to peek, tap to open (the parent owns the press). */
export function ChatPeekEntryRow({ tokens, messages }: EntryRowProps) {
  const senders = uniqueRecentSenders(messages, ENTRY_ROW_MAX_AVATARS)
  return (
    <View
      className="flex-row items-center gap-2.5 rounded-2xl border px-3 py-2.5"
      style={{
        experimental_backgroundImage: tokens.panelGradient,
        borderColor: tokens.panelBorder,
      }}
    >
      <View className="flex-row items-center">
        {senders.map((message, i) => (
          <SenderAvatar key={message.id} message={message} className={i > 0 ? '-ml-2' : ''} />
        ))}
      </View>
      <Text className="flex-1 text-caption font-bold" style={{ color: tokens.accentColor }}>
        {strings.plansFeed.chatPeekHint}
      </Text>
      <Ionicons name="chevron-forward" size={14} color={tokens.accentColor} />
    </View>
  )
}

const styles = StyleSheet.create({
  morePill: {
    elevation: 1,
    shadowColor: Colors.black.DEFAULT,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
  },
})
