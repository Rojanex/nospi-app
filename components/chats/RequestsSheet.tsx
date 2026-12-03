import { Colors } from '@/assets/constants/Colors'
import { FounderMark } from '@/components/profile/FounderMark'
import { PublicProfileSheet } from '@/components/profile/PublicProfileSheet'
import { joinStateColors } from '@/components/plans/JoinButtonLabel'
import {
  EASE_OUT,
  PRESS_SCALE,
  ROW_LEAVE_MS,
  SHEET_SPRING,
  stateSwapEnter,
} from '@/constants/motion'
import { strings } from '@/constants/strings'
import { JoinRequest } from '@/lib/chats/api'
import { DECLINE_UNDO_MS } from '@/lib/env_reader'
import { Image } from 'expo-image'
import React, { useEffect, useRef, useState } from 'react'
import { Dimensions, Modal, Pressable, ScrollView, Text, View } from 'react-native'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, {
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

const SCREEN_HEIGHT = Dimensions.get('window').height
const DISMISS_DISTANCE = 120
const DISMISS_VELOCITY = 800

type RequestsSheetProps = {
  visible: boolean
  onClose: () => void
  title: string
  requests: JoinRequest[]
  /** Spots still free (max_spots minus approved). null = unknown, "Aprobar" stays enabled. */
  spotsLeft: number | null
  /** Resolves when the database accepted it; rejects to put the row back. */
  onApprove: (request: JoinRequest) => Promise<void>
  onDecline: (request: JoinRequest) => Promise<void>
  onUndoDecline: (request: JoinRequest) => Promise<void>
}

/**
 * Host's list of pending requests (NOS-64). Answers are optimistic: the row leaves at once
 * (opacity, then the rows below close the gap). "Ahora no" is the only answer that can't be
 * taken back later, so its row turns into "deshacer" for a few seconds before leaving.
 */
export function RequestsSheet({
  visible,
  onClose,
  title,
  requests,
  spotsLeft,
  onApprove,
  onDecline,
  onUndoDecline,
}: RequestsSheetProps) {
  const reducedMotion = useReducedMotion()
  const translateY = useSharedValue(SCREEN_HEIGHT)
  const overlayOpacity = useSharedValue(0)
  /** Rows answered here and hidden until the parent's list catches up. */
  const [answeredIds, setAnsweredIds] = useState<Set<string>>(new Set())
  /** Declined rows still offering "deshacer". */
  const [undoIds, setUndoIds] = useState<Set<string>>(new Set())
  /** Approved here but maybe not yet counted in spotsLeft (the parent refetches after realtime). */
  const [approvedIds, setApprovedIds] = useState<Set<string>>(new Set())
  const undoTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  /** Profile opened from a request, drawn inside this sheet's Modal so iOS stacks it on top. */
  const [profileUserId, setProfileUserId] = useState<string | null>(null)

  useEffect(() => {
    if (!visible) return
    setAnsweredIds(new Set())
    setUndoIds(new Set())
    setApprovedIds(new Set())
    translateY.value = SCREEN_HEIGHT
    overlayOpacity.value = 0
    translateY.value = reducedMotion ? 0 : withSpring(0, SHEET_SPRING)
    overlayOpacity.value = withTiming(1, { duration: 240, easing: EASE_OUT })
  }, [visible, translateY, overlayOpacity, reducedMotion])

  useEffect(() => {
    const timers = undoTimers.current
    return () => timers.forEach(clearTimeout)
  }, [])

  function closeSheet() {
    translateY.value = withTiming(
      SCREEN_HEIGHT,
      { duration: 260, easing: EASE_OUT },
      finished => {
        if (finished) scheduleOnRN(onClose)
      },
    )
    overlayOpacity.value = withTiming(0, { duration: 260, easing: EASE_OUT })
  }

  const swipeDown = Gesture.Pan()
    .activeOffsetY(8)
    .onUpdate(e => {
      translateY.value = Math.max(0, e.translationY)
    })
    .onEnd(e => {
      if (e.translationY > DISMISS_DISTANCE || e.velocityY > DISMISS_VELOCITY) {
        scheduleOnRN(closeSheet)
      } else {
        translateY.value = withSpring(0, { ...SHEET_SPRING, velocity: e.velocityY })
      }
    })

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }))
  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlayOpacity.value }))

  function setHas(setter: typeof setAnsweredIds, id: string, has: boolean) {
    setter(current => {
      const next = new Set(current)
      if (has) next.add(id)
      else next.delete(id)
      return next
    })
  }

  async function handleApprove(request: JoinRequest) {
    setHas(setAnsweredIds, request.userId, true)
    setHas(setApprovedIds, request.userId, true)
    try {
      await onApprove(request)
    } catch {
      setHas(setAnsweredIds, request.userId, false)
      setHas(setApprovedIds, request.userId, false)
    }
  }

  async function handleDecline(request: JoinRequest) {
    setHas(setUndoIds, request.userId, true)
    const timer = setTimeout(() => {
      undoTimers.current.delete(request.userId)
      setHas(setUndoIds, request.userId, false)
      setHas(setAnsweredIds, request.userId, true)
    }, DECLINE_UNDO_MS)
    undoTimers.current.set(request.userId, timer)
    try {
      await onDecline(request)
    } catch {
      clearTimeout(timer)
      undoTimers.current.delete(request.userId)
      setHas(setUndoIds, request.userId, false)
    }
  }

  async function handleUndo(request: JoinRequest) {
    const timer = undoTimers.current.get(request.userId)
    if (timer) clearTimeout(timer)
    undoTimers.current.delete(request.userId)
    setHas(setUndoIds, request.userId, false)
    try {
      await onUndoDecline(request)
    } catch {
      setHas(setAnsweredIds, request.userId, true)
    }
  }

  const visibleRequests = requests.filter(r => !answeredIds.has(r.userId))
  // Approvals still listed in `requests` aren't in spotsLeft yet; once the parent refetches they
  // leave `requests` and show up as members, so they're never counted twice.
  const notYetCounted = requests.filter(r => approvedIds.has(r.userId)).length
  const full = spotsLeft !== null && spotsLeft - notYetCounted <= 0
  const rowLayout = reducedMotion ? undefined : LinearTransition.duration(ROW_LEAVE_MS).easing(EASE_OUT)
  const rowExit = reducedMotion ? undefined : FadeOut.duration(ROW_LEAVE_MS).easing(EASE_OUT)
  const swapIn = reducedMotion ? undefined : stateSwapEnter

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={closeSheet}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View className="flex-1 justify-end bg-black/40" style={overlayStyle}>
          <Pressable className="absolute inset-0" onPress={closeSheet} />
          <Animated.View className="max-h-[80%] w-full rounded-t-3xl bg-primary-200 pb-8 pt-3" style={sheetStyle}>
            <GestureDetector gesture={swipeDown}>
              <View>
                <View className="mb-1 w-full items-center py-3">
                  <View className="h-1 w-9 rounded-sm bg-neutral-hint" />
                </View>
                <View className="px-5 pb-3">
                  <Text className="text-xl font-extrabold text-ink" numberOfLines={1}>
                    {strings.losMios.requestsSheetTitle}
                  </Text>
                  <Text className="mt-0.5 text-body text-ink-50" numberOfLines={1}>
                    {title}
                  </Text>
                  {full ? (
                    <Text className="mt-2 text-body font-semibold text-ink-50">
                      {strings.losMios.approveBlockedFull}
                    </Text>
                  ) : null}
                </View>
              </View>
            </GestureDetector>

            <ScrollView
              className="flex-grow-0"
              contentContainerClassName="gap-1 px-5 pb-2"
              showsVerticalScrollIndicator={false}
            >
              {visibleRequests.length === 0 ? (
                <Text className="py-6 text-center text-body text-ink-40">
                  {strings.losMios.requestsEmpty}
                </Text>
              ) : null}

              {visibleRequests.map(request => (
                <Animated.View key={request.userId} layout={rowLayout} exiting={rowExit}>
                  {undoIds.has(request.userId) ? (
                    <Animated.View
                      entering={swapIn}
                      className="min-h-[60px] flex-row items-center gap-3 rounded-2xl bg-neutral-softTint px-3 py-2.5"
                    >
                      <Text className="min-w-0 flex-1 text-body text-ink-60" numberOfLines={2}>
                        {strings.losMios.declinedUndoRow(request.name)}
                      </Text>
                      <Pressable onPress={() => void handleUndo(request)} hitSlop={10}>
                        <Text className="text-body font-bold text-buttons-orange">
                          {strings.losMios.undo}
                        </Text>
                      </Pressable>
                    </Animated.View>
                  ) : (
                    <RequestRow
                      request={request}
                      approveDisabled={full}
                      onOpenProfile={() => setProfileUserId(request.userId)}
                      onApprove={() => void handleApprove(request)}
                      onDecline={() => void handleDecline(request)}
                    />
                  )}
                </Animated.View>
              ))}
            </ScrollView>
          </Animated.View>
        </Animated.View>
        <PublicProfileSheet userId={profileUserId} onClose={() => setProfileUserId(null)} />
      </GestureHandlerRootView>
    </Modal>
  )
}

type RequestRowProps = {
  request: JoinRequest
  approveDisabled: boolean
  onOpenProfile: () => void
  onApprove: () => void
  onDecline: () => void
}

function RequestRow({ request, approveDisabled, onOpenProfile, onApprove, onDecline }: RequestRowProps) {
  // Same look as the card's "chat" button: outlined orange, the step that lets someone in.
  const acceptColors = joinStateColors('chat')
  return (
    <View className="min-h-[60px] flex-row items-center gap-2 rounded-2xl px-2 py-2.5">
      <Pressable
        onPress={onOpenProfile}
        accessibilityRole="button"
        accessibilityLabel={strings.losMios.requestProfileA11y(request.name)}
        className="min-w-0 flex-1 flex-row items-center gap-3"
        style={({ pressed }) => ({ transform: [{ scale: pressed ? PRESS_SCALE : 1 }] })}
      >
        {request.avatarUrl ? (
          <Image
            source={{ uri: request.avatarUrl }}
            className="h-10 w-10 rounded-full"
            cachePolicy="memory-disk"
            contentFit="cover"
          />
        ) : (
          <View
            className="h-10 w-10 items-center justify-center rounded-full"
            style={{ backgroundColor: request.avatarBg }}
          >
            <Text className="text-body font-bold" style={{ color: request.avatarText }}>
              {request.initials}
            </Text>
          </View>
        )}

        <View className="min-w-0 flex-1">
          <View className="flex-row items-center gap-1.5">
            <Text className="shrink text-lead font-semibold text-ink" numberOfLines={1}>
              {request.name}
            </Text>
            {request.isFounder ? <FounderMark size="sm" /> : null}
          </View>
          {request.instagramHandle ? (
            <Text className="text-caption text-ink-50" numberOfLines={1}>
              @{request.instagramHandle}
            </Text>
          ) : null}
        </View>
      </Pressable>

      {/* Quiet text vs filled button: the eye goes to "Aceptar" first. */}
      <Pressable
        onPress={onDecline}
        hitSlop={8}
        accessibilityRole="button"
        style={({ pressed }) => ({ transform: [{ scale: pressed ? PRESS_SCALE : 1 }] })}
        className="px-2 py-2"
      >
        <Text className="text-caption font-semibold text-ink-50">{strings.losMios.declineRequest}</Text>
      </Pressable>
      <Pressable
        onPress={onApprove}
        disabled={approveDisabled}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityState={{ disabled: approveDisabled }}
        style={({ pressed }) => ({ transform: [{ scale: pressed && !approveDisabled ? PRESS_SCALE : 1 }] })}
      >
        {/* Colors on an inner view: NativeWind drops a style function's colors when className is set. */}
        <View
          className="rounded-full border px-3 py-2"
          style={{
            backgroundColor: approveDisabled ? Colors.neutral.tinted : acceptColors.background,
            borderColor: approveDisabled ? Colors.neutral.tinted : acceptColors.border,
          }}
        >
          <Text
            className="text-caption font-bold"
            style={{ color: approveDisabled ? Colors.neutral.hint : acceptColors.text }}
          >
            {strings.losMios.approveRequest}
          </Text>
        </View>
      </Pressable>
    </View>
  )
}
