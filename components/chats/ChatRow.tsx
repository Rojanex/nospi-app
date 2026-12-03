import { Colors } from '@/assets/constants/Colors'
import { stateSwapEnter, ROW_SNAP_SPRING } from '@/constants/motion'
import { ACTIVITY_META } from '@/constants/activityMeta'
import { isChatArchived, isPlanActive, isPlanExpired } from '@/constants/planStatus'
import { strings } from '@/constants/strings'
import { FontSize } from '@/constants/typography'
import { ChatListItem } from '@/types'
import { Ionicons } from '@expo/vector-icons'
import React, { useEffect, useRef } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

const ACTION_WIDTH = 78
const OPEN_X = -ACTION_WIDTH

type SwipeAction = {
  label: string
  backgroundColor: string
  onPress: () => void
}

type ChatRowProps = {
  item: ChatListItem
  isSwipeOpen: boolean
  onSwipeOpenChange: (open: boolean) => void
  onPress: () => void
  onLeave: () => void
  onArchive: () => void
  onUnarchive: () => void
  /** Swipe action while the request is pending. */
  onCancelRequest?: () => void
}

export function ChatRow({
  item,
  isSwipeOpen,
  onSwipeOpenChange,
  onPress,
  onLeave,
  onArchive,
  onUnarchive,
  onCancelRequest,
}: ChatRowProps) {
  const meta = ACTIVITY_META[item.activityType]
  const expired = isPlanExpired(item.status)
  const pending = item.membership === 'requested'
  const declined = item.membership === 'declined'
  // Pending and declined rows are locked: same muted look as a finished plan.
  const locked = expired || pending || declined
  const reducedMotion = useReducedMotion()
  const mountedRef = useRef(false)
  useEffect(() => {
    mountedRef.current = true
  }, [])
  // When a request is answered, the subtitle crossfades instead of jumping (not on first render).
  const subtitleEntering = mountedRef.current && !reducedMotion ? stateSwapEnter : undefined
  const previewText = pending
    ? strings.chatsTab.requestPendingPreview
    : declined
      ? strings.chatsTab.requestDeclinedPreview
      : item.previewText
  const cardBg = locked ? Colors.neutral.gray : meta.surface
  const circleBg = locked ? Colors.neutral.tinted : meta.surfaceStrong

  const swipeAction: SwipeAction = pending
    ? {
        label: strings.chatsTab.cancelRequestAction,
        backgroundColor: Colors.buttons.brown,
        onPress: onCancelRequest ?? (() => {}),
      }
    : declined
      ? isChatArchived(item)
        ? {
            label: strings.chatsTab.unarchiveAction,
            backgroundColor: Colors.neutral.body,
            onPress: onUnarchive,
          }
        : {
            label: strings.chatsTab.archiveAction,
            backgroundColor: Colors.tone.orangeDark,
            onPress: onArchive,
          }
      : isPlanActive(item.status)
    ? {
        label: strings.chatsTab.leaveAction,
        backgroundColor: Colors.buttons.brown,
        onPress: onLeave,
      }
    : isChatArchived(item)
      ? {
          label: strings.chatsTab.unarchiveAction,
          backgroundColor: Colors.neutral.body,
          onPress: onUnarchive,
        }
      : {
          label: strings.chatsTab.archiveAction,
          backgroundColor: Colors.tone.orangeDark,
          onPress: onArchive,
        }

  return (
    <SwipeableRow
      action={swipeAction}
      isOpen={isSwipeOpen}
      onOpenChange={onSwipeOpenChange}
      onPress={onPress}
    >
      <View
        className="overflow-hidden rounded-2xl px-4 py-3"
        style={{ backgroundColor: cardBg }}
      >
        <View className="flex-row items-start gap-3">
          <View
            className="h-11 w-11 items-center justify-center rounded-full"
            style={{ backgroundColor: circleBg, opacity: locked ? 0.55 : 1 }}
          >
            <Text className="text-[22px]" style={{ opacity: locked ? 0.7 : 1 }}>
              {meta.emoji}
            </Text>
          </View>

          <View className="min-w-0 flex-1">
            <View className="flex-row items-start justify-between gap-2">
              <Text className="flex-1 text-lead font-bold text-ink" numberOfLines={1}>
                {item.title}
              </Text>
              <View className="flex-row items-center gap-1 pt-0.5">
                {locked ? (
                  <Ionicons name="lock-closed" size={10} color={Colors.ink[40]} />
                ) : null}
                {pending || declined ? null : (
                  <Text className="text-caption text-ink-40">{item.timeLabel}</Text>
                )}
              </View>
            </View>
            <View className="mt-0.5 flex-row items-center gap-2">
              <Animated.Text
                key={item.membership}
                entering={subtitleEntering}
                className={`min-w-0 flex-1 text-body ${declined ? 'text-ink-40' : 'text-ink-60'}`}
                numberOfLines={1}
              >
                {previewText}
              </Animated.Text>
              {item.isHost && item.pendingRequests > 0 && isPlanActive(item.status) ? (
                <View
                  className="h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-buttons-orange px-1.5"
                  accessibilityLabel={strings.chatsTab.requestsTabA11y(item.pendingRequests)}
                >
                  <Text className="text-label font-bold text-black-100">{item.pendingRequests}</Text>
                </View>
              ) : null}
              {item.isHost ? (
                <View className="shrink-0 rounded-full bg-tone-orangeDark px-2.5 py-1">
                  <Text className="text-label font-bold text-white">
                    {strings.chatsTab.hostBadge}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </View>
    </SwipeableRow>
  )
}

type SwipeableRowProps = {
  action: SwipeAction
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  onPress: () => void
  children: React.ReactNode
}

function SwipeableRow({ action, isOpen, onOpenChange, onPress, children }: SwipeableRowProps) {
  const translateX = useSharedValue(0)
  const dragStartX = useSharedValue(0)
  const isOpenRef = useRef(isOpen)

  useEffect(() => {
    isOpenRef.current = isOpen
    if (!isOpen) {
      translateX.value = withSpring(0, ROW_SNAP_SPRING)
    }
  }, [isOpen, translateX])

  const setOpen = (open: boolean) => {
    isOpenRef.current = open
    onOpenChange(open)
  }

  const closeRow = () => {
    if (!isOpenRef.current) return
    setOpen(false)
  }

  const handleTap = () => {
    if (isOpenRef.current) {
      closeRow()
      return
    }
    onPress()
  }

  const handleActionPress = () => {
    closeRow()
    action.onPress()
  }

  const pan = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    .onBegin(() => {
      dragStartX.value = translateX.value
    })
    .onUpdate(e => {
      const next = dragStartX.value + e.translationX
      translateX.value = Math.min(0, Math.max(OPEN_X, next))
    })
    .onEnd(e => {
      const shouldOpen = translateX.value < OPEN_X / 2
      translateX.value = withSpring(shouldOpen ? OPEN_X : 0, {
        ...ROW_SNAP_SPRING,
        velocity: e.velocityX,
      })
      scheduleOnRN(setOpen, shouldOpen)
    })

  const tap = Gesture.Tap().onEnd(() => {
    scheduleOnRN(handleTap)
  })

  const gesture = Gesture.Exclusive(pan, tap)

  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }))

  return (
    <View style={styles.swipeContainer}>
      <View style={styles.actionTrack} pointerEvents="box-none">
        <Pressable
          pointerEvents={isOpen ? 'auto' : 'none'}
          onPress={handleActionPress}
          style={[styles.actionButton, { backgroundColor: action.backgroundColor }]}
        >
          <Text style={styles.actionText}>{action.label}</Text>
        </Pressable>
      </View>

      <GestureDetector gesture={gesture}>
        <Animated.View style={rowStyle} collapsable={false}>
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

const styles = StyleSheet.create({
  swipeContainer: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 16,
  },
  actionTrack: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  actionButton: {
    width: ACTION_WIDTH,
    height: '100%',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionText: {
    color: Colors.white,
    fontSize: FontSize.caption,
    fontWeight: '700',
  },
})
