import { Colors } from '@/assets/constants/Colors'
import { PlanChatPanel } from '@/components/plans/PlanChatPreview'
import { PlanDetailModal, PlanWindowView } from '@/components/plans/PlanDetailModal'
import { getActivityMeta } from '@/constants/activityMeta'
import { strings } from '@/constants/strings'
import { FounderMark } from '@/components/profile/FounderMark'
import { PLAN_PEEK_HOLD_MS } from '@/lib/env_reader'
import { getPlanGradientTokens } from '@/lib/plans/gradientTokens'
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
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

interface Props {
  plan: Plan
  onJoin: (id: string) => void
  onPeekStart?: (plan: Plan, view: PlanWindowView) => void
  onPeekEnd?: () => void
}

export function PlanCard({ plan, onJoin, onPeekStart, onPeekEnd }: Props) {
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailView, setDetailView] = useState<PlanWindowView>('detail')
  const pressScale = useSharedValue(1)
  const pressY = useSharedValue(0)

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

  const joined = plan.user_joined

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
    transform: [{ translateY: pressY.value }, { scale: pressScale.value }],
  }))

  const playPeekMotion = useCallback(() => {
    pressScale.value = withSequence(
      withTiming(0.97, { duration: 90 }),
      withSpring(1, { damping: 18, stiffness: 260 }),
    )
    pressY.value = withSequence(
      withTiming(5, { duration: 90 }),
      withSpring(0, { damping: 18, stiffness: 260 }),
    )
  }, [pressScale, pressY])

  const openSticky = useCallback((view: PlanWindowView) => {
    setDetailView(view)
    setDetailOpen(true)
  }, [])

  const openDetailSticky = useCallback(() => openSticky('detail'), [openSticky])

  const startPeek = useCallback(
    (view: PlanWindowView) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      playPeekMotion()
      onPeekStart?.(plan, view)
    },
    [onPeekStart, plan, playPeekMotion],
  )

  const openDetailPeek = useCallback(() => startPeek('detail'), [startPeek])
  const openChatPeek = useCallback(() => startPeek('chat'), [startPeek])

  const endPeek = useCallback(() => {
    onPeekEnd?.()
  }, [onPeekEnd])

  const handleJoinPress = useCallback(() => {
    if (joined) return
    onJoin(plan.id)
  }, [joined, onJoin, plan.id])

  const joinGesture = useMemo(
    () =>
      Gesture.Tap()
        .hitSlop(8)
        .onEnd(() => {
          scheduleOnRN(handleJoinPress)
        }),
    [handleJoinPress],
  )

  const { toggle: toggleLike } = like
  const likeUnknown = like.liked === null
  const handleLikePress = useCallback(() => {
    if (likeUnknown) return
    void Haptics.selectionAsync()
    toggleLike()
  }, [likeUnknown, toggleLike])

  const likeGesture = useMemo(
    () =>
      Gesture.Tap()
        .hitSlop(8)
        .onEnd(() => {
          scheduleOnRN(handleLikePress)
        }),
    [handleLikePress],
  )

  // Holding the chat panel peeks at the chat; the card waits for it. A tap on the panel is a tap on the card.
  const chatLongPress = useMemo(
    () =>
      Gesture.LongPress()
        .minDuration(PLAN_PEEK_HOLD_MS)
        .maxDistance(9999)
        .shouldCancelWhenOutside(false)
        .onStart(() => {
          scheduleOnRN(openChatPeek)
        })
        .onFinalize((_e, success) => {
          if (success) scheduleOnRN(endPeek)
        }),
    [endPeek, openChatPeek],
  )

  const gesture = useMemo(() => {
    const longPress = Gesture.LongPress()
      .minDuration(PLAN_PEEK_HOLD_MS)
      .maxDistance(9999)
      .shouldCancelWhenOutside(false)
      .requireExternalGestureToFail(joinGesture, likeGesture, chatLongPress)
      .onStart(() => {
        scheduleOnRN(openDetailPeek)
      })
      .onFinalize((_e, success) => {
        if (success) scheduleOnRN(endPeek)
      })

    const tap = Gesture.Tap()
      .requireExternalGestureToFail(joinGesture, likeGesture, chatLongPress)
      .onEnd(() => {
        scheduleOnRN(openDetailSticky)
      })

    return Gesture.Exclusive(longPress, tap)
  }, [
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
              <View
                className="h-[34px] flex-row items-center gap-1 rounded-full px-[11px]"
                style={{
                  backgroundColor: Colors.overlay.glowSoft,
                  opacity: likeUnknown ? 0.5 : 1,
                }}
                accessible
                accessibilityRole="button"
                accessibilityLabel={strings.plansFeed.likeA11y(like.count)}
                accessibilityState={{ selected: like.liked === true, disabled: likeUnknown }}
              >
                <Ionicons
                  name={like.liked ? 'heart' : 'heart-outline'}
                  size={15}
                  color={Colors.tone.orangeInk}
                />
                {like.count > 0 ? (
                  <Text className="text-caption font-bold" style={{ color: Colors.tone.orangeInk }}>
                    {like.count}
                  </Text>
                ) : null}
              </View>
            </GestureDetector>

            <GestureDetector gesture={joinGesture}>
              <View
                className="h-[34px] items-center justify-center rounded-full border px-[18px]"
                accessibilityRole="button"
                accessibilityLabel={strings.plansFeed.joinCta}
                accessibilityState={{ disabled: joined }}
                style={{
                  backgroundColor: joined ? Colors.white : Colors.buttons.orange,
                  borderColor: joined ? Colors.neutral.border : Colors.buttons.orange,
                }}
              >
                <Text
                  className="text-[14px] font-bold"
                  style={{ color: joined ? Colors.neutral.hint : Colors.black[100] }}
                >
                  {strings.plansFeed.joinCta}
                </Text>
              </View>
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
      />
    </View>
  )
}
