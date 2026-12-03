import { Colors } from '@/assets/constants/Colors'
import {
  JoinButtonLabel,
  joinStateColors,
  joinStateLabel,
} from '@/components/plans/JoinButtonLabel'
import { ChatPreviewBubble } from '@/components/plans/PlanChatPreview'
import { STATE_SWAP_MS, EASE_OUT_CSS } from '@/constants/motion'
import { strings } from '@/constants/strings'
import { PlanGradientTokens } from '@/lib/plans/gradientTokens'
import { JoinState } from '@/lib/plans/joinState'
import { PlanMessagePreview } from '@/types'
import { Ionicons } from '@expo/vector-icons'
import React, { useRef } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'

/** Opacity of the oldest bubbles for non-members, oldest first: the chat "fades out" upwards. */
const OLDER_FADE = [0.35, 0.65]
/** Only fade when there are more messages than the faded ones. */
const FADE_MIN_MESSAGES = OLDER_FADE.length + 1

/**
 * Bottom button of the floating chat, same states as the plan's main button. Members get none.
 * Only "voy" does something here; pendiente / lleno / no se pudo just say where things stand.
 */
export type ChatWindowAction = Exclude<JoinState, 'chat'>

type Props = {
  title: string
  emoji: string
  tokens: PlanGradientTokens
  hostId: string
  /** null while loading */
  messages: PlanMessagePreview[] | null
  failed: boolean
  isMember: boolean
  action: ChatWindowAction | null
  interactive: boolean
  /** Shown when the chat was opened from the plan detail. */
  onBack?: () => void
  onAction: () => void
  /** Leaves room for the close button drawn by the window. */
  reserveCloseSpace: boolean
}

/** Content of the floating chat window. The window chrome (backdrop, X, animation) lives in PlanDetailModal. */
export function PlanChatWindowBody({
  title,
  emoji,
  tokens,
  hostId,
  messages,
  failed,
  isMember,
  action,
  interactive,
  onBack,
  onAction,
  reserveCloseSpace,
}: Props) {
  const scrollRef = useRef<ScrollView>(null)
  const fadeOlder = !isMember && (messages?.length ?? 0) >= FADE_MIN_MESSAGES

  const actionDisabled = action !== 'join'
  const actionColors = action ? joinStateColors(action) : null

  return (
    <>
      <View className={`flex-row items-center gap-2 px-5 pt-5 ${reserveCloseSpace ? 'pr-12' : ''}`}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={strings.plansFeed.chatPeekBack}
            className="-ml-1 h-8 w-8 items-center justify-center rounded-full"
          >
            <Ionicons name="chevron-back" size={20} color={Colors.black[400]} />
          </Pressable>
        ) : null}
        <Text className="text-[18px]">{emoji}</Text>
        <Text className="flex-1 text-lead font-bold text-black-100" numberOfLines={1}>
          {title}
        </Text>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        scrollEnabled={interactive}
        showsVerticalScrollIndicator={false}
        contentContainerClassName="gap-1.5 px-5 pb-4 pt-3"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
      >
        {fadeOlder ? (
          <View className="mb-1 self-center rounded-full bg-white/80 px-3 py-0.5">
            <Text className="text-label font-bold tracking-wide" style={{ color: tokens.accentColor }}>
              {strings.plansFeed.chatPeekOlder.toUpperCase()}
            </Text>
          </View>
        ) : null}

        {messages === null || failed ? (
          <View className="mx-2 h-9 rounded-[14px] bg-white/70" />
        ) : messages.length === 0 ? (
          <Text className="text-caption text-black-400">{strings.plansFeed.chatPreviewEmpty}</Text>
        ) : (
          messages.map((message, i) => (
            <View key={message.id} style={{ opacity: fadeOlder ? (OLDER_FADE[i] ?? 1) : 1 }}>
              <ChatPreviewBubble
                message={message}
                isHost={message.userId === hostId}
                tokens={tokens}
              />
            </View>
          ))
        )}
      </ScrollView>

      {interactive && action && actionColors ? (
        <View className="px-5 pb-5">
          <Pressable
            onPress={onAction}
            disabled={actionDisabled}
            accessibilityRole="button"
            accessibilityLabel={joinStateLabel(action)}
            accessibilityState={{ disabled: actionDisabled }}
            style={({ pressed }) => ({ transform: [{ scale: pressed && !actionDisabled ? 0.97 : 1 }] })}
          >
            <Animated.View
              className="items-center rounded-full border py-3"
              style={{
                // Background and border ease between states on the UI thread (Reanimated CSS transition).
                transitionProperty: ['backgroundColor', 'borderColor'],
                transitionDuration: `${STATE_SWAP_MS}ms`,
                transitionTimingFunction: EASE_OUT_CSS,
                backgroundColor: actionColors.background,
                borderColor: actionColors.border,
              }}
            >
              <JoinButtonLabel state={action} className="text-body font-bold" />
            </Animated.View>
          </Pressable>
        </View>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  // Lets the message list shrink inside the window's 80% max height, keeping header and button visible.
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
})
