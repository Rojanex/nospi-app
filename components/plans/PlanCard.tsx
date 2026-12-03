import { Colors } from '@/assets/constants/Colors'
import { PlanChatPanel } from '@/components/plans/PlanChatPreview'
import {
  JoinButtonLabel,
  joinStateColors,
  joinStateLabel,
} from '@/components/plans/JoinButtonLabel'
import { PlanDetailModal, PlanWindowView } from '@/components/plans/PlanDetailModal'
import { getActivityMeta } from '@/constants/activityMeta'
import { EASE_OUT, PRESS_IN_MS, PRESS_OUT_MS, PRESS_SCALE, STATE_SWAP_MS, EASE_OUT_CSS } from '@/constants/motion'
import { strings } from '@/constants/strings'
import { FounderMark } from '@/components/profile/FounderMark'
import { PLAN_PEEK_HOLD_MS } from '@/lib/env_reader'
import { getPlanGradientTokens } from '@/lib/plans/gradientTokens'
import { getJoinState, isJoinStateDisabled } from '@/lib/plans/joinState'
import { usePlanCardMessagePreview } from '@/lib/plans/usePlanMessagePreview'
import { usePlanLike } from '@/lib/plans/usePlanLike'
import { avatarColorsForId } from '@/lib/utils/avatar'
import { Plan } from '@/types'
import { Ionicons } from '@expo/vector-icons'
import * as Haptics from 'expo-haptics'
import { Image } from 'expo-image'
import React, { useCallback, useMemo, useState } from 'react'
import { Text, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

/** Lets a button inside the card claim the touch before the card starts sinking. */
const CARD_PRESS_DELAY_MS = 40
/** How far the heart grows when liking, before settling. */
const HEART_POP_SCALE = 1.18

interface Props {
  plan: Plan
  /** "voy" sends a request; "chat" opens the chat. The parent decides from the plan's state. */
  onJoin: (id: string) => void
  onCancelRequest?: (id: string) => void
  onPeekStart?: (plan: Plan, view: PlanWindowView) => void
  onPeekEnd?: () => void
}

export function PlanCard({ plan, onJoin, onCancelRequest, onPeekStart, onPeekEnd }: Props) {
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailView, setDetailView] = useState<PlanWindowView>('detail')
  const reducedMotion = useReducedMotion()
  const pressScale = useSharedValue(1)
  const likeScale = useSharedValue(1)
  const joinScale = useSharedValue(1)
  const heartScale = useSharedValue(1)
  /** True while the finger is on the heart or the join button, so the card itself doesn't sink. */
  const childPressed = useSharedValue(false)

  const primaryType = plan.activity_type.split('|')[0].trim().toLowerCase()
  const meta = getActivityMeta(primaryType)
  const gradientTokens = getPlanGradientTokens(plan.activity_type)
  const typeMetas = plan.activity_type.split('|').map(t => getActivityMeta(t.trim().toLowerCase()))
  const typeEmojis = typeMetas.map(m => m.emoji).join(' ')
  const typeLabels = typeMetas.map(m => m.label).join(', ')

  const like = usePlanLike(plan)
  const chatPreview = usePlanCardMessagePreview(plan.id)
  const showChatPanel =
    !chatPreview.failed && (chatPreview.messages === null || chatPreview.messages.length > 0)

  const statusLine =
    plan.spots_left <= 0
      ? strings.plansFeed.spotsFull
      : plan.spots_left <= 2
        ? strings.plansFeed.soloSpots(plan.spots_left)
        : plan.extra_attendees > 0
          ? strings.plansFeed.spotsInfo(plan.extra_attendees, plan.spots_left)
          : strings.plansFeed.spotsLeft(plan.spots_left)

  const statusColor = plan.spots_left <= 2 ? Colors.tone.orangeInk : Colors.black[400]

  const joinState = getJoinState(plan)
  const joinDisabled = isJoinStateDisabled(joinState)
  const joinColors = joinStateColors(joinState)

  const avatarPeople =
    plan.attendees.length > 0
      ? plan.attendees.slice(0, 3)
      : [
          {
            user_id: plan.host_id,
            initials: plan.host_initials,
            avatar_url: plan.host_avatar_url,
            name: plan.host_name,
          },
        ]
  const overflowCount = Math.max(0, plan.extra_attendees - avatarPeople.length)

  const cardPressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }))
  const likePressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: likeScale.value }],
  }))
  const heartStyle = useAnimatedStyle(() => ({
    transform: [{ scale: heartScale.value }],
  }))
  const joinPressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: joinScale.value }],
  }))

  // The card sinks while the finger is down, slowly enough over the hold that a long press shows
  // the peek coming, and comes back fast. A quick tap still sees most of it thanks to the curve.
  const cardPressIn = useCallback(() => {
    'worklet'
    if (reducedMotion || childPressed.value) return
    pressScale.value = withDelay(
      CARD_PRESS_DELAY_MS,
      withTiming(PRESS_SCALE, { duration: PLAN_PEEK_HOLD_MS, easing: EASE_OUT }),
    )
  }, [childPressed, pressScale, reducedMotion])

  const cardPressOut = useCallback(() => {
    'worklet'
    pressScale.value = withTiming(1, { duration: PRESS_OUT_MS, easing: EASE_OUT })
  }, [pressScale])

  const openSticky = useCallback((view: PlanWindowView) => {
    setDetailView(view)
    setDetailOpen(true)
  }, [])

  const openDetailSticky = useCallback(() => openSticky('detail'), [openSticky])

  const startPeek = useCallback(
    (view: PlanWindowView) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      onPeekStart?.(plan, view)
    },
    [onPeekStart, plan],
  )

  const openDetailPeek = useCallback(() => startPeek('detail'), [startPeek])
  const openChatPeek = useCallback(() => startPeek('chat'), [startPeek])

  const endPeek = useCallback(() => {
    onPeekEnd?.()
  }, [onPeekEnd])

  const handleJoinPress = useCallback(() => {
    if (joinDisabled) return
    // pendiente: the request is out; the button lets you look at the chat while you wait.
    if (joinState === 'pending') {
      openSticky('chat')
      return
    }
    onJoin(plan.id)
  }, [joinDisabled, joinState, onJoin, openSticky, plan.id])


  const joinGesture = useMemo(
    () =>
      Gesture.Tap()
        .hitSlop(8)
        .onBegin(() => {
          childPressed.value = true
          cancelAnimation(pressScale)
          pressScale.value = 1
          if (reducedMotion || joinDisabled) return
          joinScale.value = withTiming(PRESS_SCALE, { duration: PRESS_IN_MS, easing: EASE_OUT })
        })
        .onEnd(() => {
          scheduleOnRN(handleJoinPress)
        })
        .onFinalize(() => {
          childPressed.value = false
          joinScale.value = withTiming(1, { duration: PRESS_OUT_MS, easing: EASE_OUT })
        }),
    [childPressed, handleJoinPress, joinDisabled, joinScale, pressScale, reducedMotion],
  )

  const { toggle: toggleLike } = like
  const likeUnknown = like.liked === null
  const likedNow = like.liked === true
  const handleLikePress = useCallback(() => {
    if (likeUnknown) return
    void Haptics.selectionAsync()
    // Liking pops the heart once; unliking just switches back.
    if (!likedNow && !reducedMotion) {
      heartScale.value = withSequence(
        withTiming(HEART_POP_SCALE, { duration: 90, easing: EASE_OUT }),
        withTiming(1, { duration: 160, easing: EASE_OUT }),
      )
    }
    toggleLike()
  }, [heartScale, likeUnknown, likedNow, reducedMotion, toggleLike])

  const likeGesture = useMemo(
    () =>
      Gesture.Tap()
        .hitSlop(8)
        .onBegin(() => {
          childPressed.value = true
          cancelAnimation(pressScale)
          pressScale.value = 1
          if (reducedMotion || likeUnknown) return
          likeScale.value = withTiming(PRESS_SCALE, { duration: PRESS_IN_MS, easing: EASE_OUT })
        })
        .onEnd(() => {
          scheduleOnRN(handleLikePress)
        })
        .onFinalize(() => {
          childPressed.value = false
          likeScale.value = withTiming(1, { duration: PRESS_OUT_MS, easing: EASE_OUT })
        }),
    [childPressed, handleLikePress, likeScale, likeUnknown, pressScale, reducedMotion],
  )

  // Holding the chat panel peeks at the chat; the card waits for it. A tap on the panel is a tap on the card.
  const chatLongPress = useMemo(
    () =>
      Gesture.LongPress()
        .minDuration(PLAN_PEEK_HOLD_MS)
        .maxDistance(9999)
        .shouldCancelWhenOutside(false)
        .onBegin(() => {
          cardPressIn()
        })
        .onStart(() => {
          cardPressOut()
          scheduleOnRN(openChatPeek)
        })
        .onFinalize((_e, success) => {
          cardPressOut()
          if (success) scheduleOnRN(endPeek)
        }),
    [cardPressIn, cardPressOut, endPeek, openChatPeek],
  )

  const gesture = useMemo(() => {
    const longPress = Gesture.LongPress()
      .minDuration(PLAN_PEEK_HOLD_MS)
      .maxDistance(9999)
      .shouldCancelWhenOutside(false)
      .requireExternalGestureToFail(joinGesture, likeGesture, chatLongPress)
      .onBegin(() => {
        cardPressIn()
      })
      .onStart(() => {
        cardPressOut()
        scheduleOnRN(openDetailPeek)
      })
      .onFinalize((_e, success) => {
        cardPressOut()
        if (success) scheduleOnRN(endPeek)
      })

    const tap = Gesture.Tap()
      .requireExternalGestureToFail(joinGesture, likeGesture, chatLongPress)
      .onEnd(() => {
        scheduleOnRN(openDetailSticky)
      })

    return Gesture.Exclusive(longPress, tap)
  }, [
    cardPressIn,
    cardPressOut,
    chatLongPress,
    endPeek,
    joinGesture,
    likeGesture,
    openDetailPeek,
    openDetailSticky,
  ])

  return (
    <View>
      <GestureDetector gesture={gesture}>
        <Animated.View
          className="mx-4 mb-2.5 gap-[9px] overflow-hidden rounded-2xl p-3"
          style={[cardPressStyle, { backgroundColor: meta.surface }]}
          collapsable={false}
          accessible
          accessibilityRole="button"
          accessibilityLabel={strings.plansFeed.planDetailMore}
          accessibilityActions={
            likeUnknown ? [] : [{ name: 'like', label: strings.plansFeed.likeA11y(like.count) }]
          }
          onAccessibilityAction={e => {
            if (e.nativeEvent.actionName === 'like') handleLikePress()
          }}
        >
          <View className="gap-[3px]">
            <View className="flex-row items-center justify-between gap-2">
              <Text
                className="shrink text-label font-semibold"
                style={{ color: meta.accent }}
                numberOfLines={1}
              >
                {plan.date_time}
              </Text>
              <Text className="text-[15px] leading-[18px]" accessibilityLabel={typeLabels}>
                {typeEmojis}
              </Text>
            </View>
            <Text className="text-[20px] font-black leading-[23px] text-black-100">
              {plan.title}
            </Text>
            <View className="flex-row items-center gap-1">
              <Ionicons name="location-sharp" size={12} color={Colors.black[300]} />
              <Text className="shrink text-label text-black-500" numberOfLines={1}>
                {plan.location_name}
              </Text>
            </View>
          </View>

          <View className="flex-row items-center gap-2">
            <View className="flex-row items-center">
              {avatarPeople.map((attendee, i) => {
                const colors = avatarColorsForId(attendee.user_id)
                return attendee.avatar_url ? (
                  <Image
                    key={attendee.user_id}
                    source={{ uri: attendee.avatar_url }}
                    className={`h-6 w-6 rounded-full border-2 ${i > 0 ? '-ml-2' : ''}`}
                    style={{ borderColor: meta.surface }}
                    cachePolicy="memory-disk"
                    contentFit="cover"
                  />
                ) : (
                  <View
                    key={attendee.user_id}
                    className={`h-6 w-6 items-center justify-center rounded-full border-2 ${i > 0 ? '-ml-2' : ''}`}
                    style={{ backgroundColor: colors.bg, borderColor: meta.surface }}
                  >
                    <Text className="text-[9px] font-bold" style={{ color: colors.text }}>
                      {attendee.initials}
                    </Text>
                  </View>
                )
              })}
              {overflowCount > 0 && (
                <View
                  className="-ml-2 h-6 w-6 items-center justify-center rounded-full border-2"
                  style={{ backgroundColor: meta.surfaceStrong, borderColor: meta.surface }}
                >
                  <Text className="text-[9px] font-bold" style={{ color: meta.accent }}>
                    +{overflowCount}
                  </Text>
                </View>
              )}
            </View>
            <View className="flex-1 flex-row items-center gap-1">
              <Text className="shrink text-label text-black-500" numberOfLines={1}>
                {strings.plansFeed.hostPrefix} {plan.host_name}
              </Text>
              {plan.host_is_founder ? <FounderMark size="sm" /> : null}
            </View>
            <Text className="text-micro text-black-400">{plan.posted_ago}</Text>
          </View>

          {showChatPanel ? (
            <GestureDetector gesture={chatLongPress}>
              <View
                collapsable={false}
                accessible
                accessibilityRole="button"
                accessibilityLabel={strings.plansFeed.chatPeekOpenA11y}
              >
                <PlanChatPanel
                  tokens={gradientTokens}
                  hostId={plan.host_id}
                  messages={chatPreview.messages}
                  moreCount={chatPreview.moreCount}
                />
              </View>
            </GestureDetector>
          ) : null}

          <View className="flex-row items-center gap-1.5">
            <Text
              className="flex-1 text-label font-semibold"
              style={{ color: statusColor }}
              numberOfLines={1}
            >
              {statusLine}
            </Text>

            <GestureDetector gesture={likeGesture}>
              <Animated.View
                className="h-[34px] flex-row items-center gap-1 rounded-full px-[11px]"
                style={[
                  likePressStyle,
                  {
                    backgroundColor: Colors.overlay.glowSoft,
                    opacity: likeUnknown ? 0.5 : 1,
                  },
                ]}
                accessible
                accessibilityRole="button"
                accessibilityLabel={strings.plansFeed.likeA11y(like.count)}
                accessibilityState={{ selected: like.liked === true, disabled: likeUnknown }}
              >
                <Animated.View style={heartStyle}>
                  <Ionicons
                    name={like.liked ? 'heart' : 'heart-outline'}
                    size={15}
                    color={Colors.tone.orangeInk}
                  />
                </Animated.View>
                {like.count > 0 ? (
                  <Text className="text-caption font-bold" style={{ color: Colors.tone.orangeInk }}>
                    {like.count}
                  </Text>
                ) : null}
              </Animated.View>
            </GestureDetector>

            <GestureDetector gesture={joinGesture}>
              <Animated.View
                className="h-[34px] items-center justify-center rounded-full border px-[18px]"
                accessible
                accessibilityRole="button"
                accessibilityLabel={joinStateLabel(joinState)}
                accessibilityState={{ disabled: joinDisabled }}
                style={[
                  joinPressStyle,
                  {
                    // Background and border ease between states on the UI thread (Reanimated CSS transition).
                    transitionProperty: ['backgroundColor', 'borderColor'],
                    transitionDuration: `${STATE_SWAP_MS}ms`,
                    transitionTimingFunction: EASE_OUT_CSS,
                    backgroundColor: joinColors.background,
                    borderColor: joinColors.border,
                  },
                ]}
              >
                <JoinButtonLabel state={joinState} className="text-[14px] font-bold" />
              </Animated.View>
            </GestureDetector>
          </View>
        </Animated.View>
      </GestureDetector>
      <PlanDetailModal
        visible={detailOpen}
        plan={plan}
        initialView={detailView}
        onClose={() => setDetailOpen(false)}
        onJoin={onJoin}
        onCancelRequest={onCancelRequest}
      />
    </View>
  )
}
