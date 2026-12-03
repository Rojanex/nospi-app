import { Colors } from '@/assets/constants/Colors'
import {
  EASE_OUT,
  NOTICE_ENTER_MS,
  NOTICE_EXIT_MS,
  NOTICE_RISE_PX,
} from '@/constants/motion'
import { dismissNotice, Notice, subscribeNotice } from '@/lib/ui/notice'
import React, { useEffect, useRef, useState } from 'react'
import { AppState, Pressable, StyleSheet, Text } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'

/**
 * Top of the screen, like iOS banners: it never covers the chat input, the keyboard or a card's
 * buttons, and every notice appears from the same edge (it slides down a little as it enters).
 */
const TOP_OFFSET = 8

/**
 * Draws the current floating notice. Tap to close. The timer only runs while the app is in
 * the foreground, so a notice that arrives just before the user leaves is still there when
 * they come back.
 */
export function NoticeHost() {
  const insets = useSafeAreaInsets()
  const reducedMotion = useReducedMotion()
  const [notice, setNotice] = useState<Notice | null>(null)
  const opacity = useSharedValue(0)
  const rise = useSharedValue(-NOTICE_RISE_PX)
  const remainingRef = useRef(0)
  const startedAtRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => subscribeNotice(setNotice), [])

  useEffect(() => {
    if (!notice) return
    const id = notice.id

    opacity.value = 0
    rise.value = reducedMotion ? 0 : -NOTICE_RISE_PX
    opacity.value = withTiming(1, { duration: NOTICE_ENTER_MS, easing: EASE_OUT })
    rise.value = withTiming(0, { duration: NOTICE_ENTER_MS, easing: EASE_OUT })

    function clearTimer() {
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = null
    }

    function startTimer() {
      clearTimer()
      startedAtRef.current = Date.now()
      timerRef.current = setTimeout(() => hide(id), remainingRef.current)
    }

    remainingRef.current = notice.durationMs
    if (AppState.currentState === 'active') startTimer()

    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        startTimer()
      } else if (timerRef.current) {
        remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current))
        clearTimer()
      }
    })

    return () => {
      sub.remove()
      clearTimer()
    }
  }, [notice, opacity, reducedMotion, rise])

  function hide(id: number) {
    opacity.value = withTiming(0, { duration: NOTICE_EXIT_MS, easing: EASE_OUT }, finished => {
      if (finished) scheduleOnRN(dismissNotice, id)
    })
  }

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: rise.value }],
  }))

  if (!notice) return null

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.host, { top: insets.top + TOP_OFFSET }, style]}
    >
      <Pressable
        onPress={() => hide(notice.id)}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        className="mx-6 rounded-2xl px-4 py-3"
        style={styles.bubble}
      >
        <Text className="text-center text-body font-semibold text-white">{notice.message}</Text>
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 1000,
    elevation: 1000,
  },
  bubble: {
    backgroundColor: Colors.black.DEFAULT,
    opacity: 0.92,
    elevation: 8,
    shadowColor: Colors.black.DEFAULT,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
  },
})
