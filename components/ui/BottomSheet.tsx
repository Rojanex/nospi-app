import {
  EASE_OUT,
  SHEET_CLOSE_MS,
  SHEET_DISMISS_DISTANCE,
  SHEET_DISMISS_VELOCITY,
  SHEET_OVERLAY_MS,
  SHEET_SPRING,
} from '@/constants/motion'
import React, { useCallback, useEffect, useMemo, useRef } from 'react'
import { Dimensions, Keyboard, Modal, Pressable, View } from 'react-native'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

const SCREEN_HEIGHT = Dimensions.get('window').height

/**
 * Motion shared by every bottom sheet: spring in, fade the background, follow a drag down,
 * close or snap back on release. Sheets with their own gesture (new plan) use only this.
 */
export function useSheetMotion(onClosed: () => void) {
  const reducedMotion = useReducedMotion()
  const translateY = useSharedValue(SCREEN_HEIGHT)
  const overlayOpacity = useSharedValue(0)
  const onClosedRef = useRef(onClosed)
  onClosedRef.current = onClosed

  const notifyClosed = useCallback(() => onClosedRef.current(), [])

  const open = useCallback(() => {
    translateY.value = SCREEN_HEIGHT
    overlayOpacity.value = 0
    translateY.value = reducedMotion ? 0 : withSpring(0, SHEET_SPRING)
    overlayOpacity.value = withTiming(1, { duration: SHEET_OVERLAY_MS, easing: EASE_OUT })
  }, [overlayOpacity, reducedMotion, translateY])

  const close = useCallback(() => {
    translateY.value = withTiming(
      SCREEN_HEIGHT,
      { duration: SHEET_CLOSE_MS, easing: EASE_OUT },
      finished => {
        if (finished) scheduleOnRN(notifyClosed)
      },
    )
    overlayOpacity.value = withTiming(0, { duration: SHEET_CLOSE_MS, easing: EASE_OUT })
  }, [notifyClosed, overlayOpacity, translateY])

  /** Worklet: follow the finger down (never above the open position). */
  function dragTo(translationY: number) {
    'worklet'
    translateY.value = Math.max(0, translationY)
  }

  /** Worklet: a long or fast enough drag closes; otherwise spring back with the finger's speed. */
  function release(translationY: number, velocityY: number) {
    'worklet'
    if (translationY > SHEET_DISMISS_DISTANCE || velocityY > SHEET_DISMISS_VELOCITY) {
      scheduleOnRN(close)
    } else {
      translateY.value = withSpring(0, { ...SHEET_SPRING, velocity: velocityY })
    }
  }

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }))
  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlayOpacity.value }))

  return { open, close, dragTo, release, sheetStyle, overlayStyle }
}

/** The grabber at the top of a sheet. */
export function SheetHandle({ className = 'mb-1 py-3' }: { className?: string }) {
  return (
    <View className={`w-full items-center ${className}`}>
      <View className="h-1 w-9 rounded-sm bg-neutral-hint" />
    </View>
  )
}

type BottomSheetProps = {
  visible: boolean
  /** Called once the close animation finished (tap outside, drag down, back button). */
  onClose: () => void
  /** Drawn under the handle; dragging it also drags the sheet. */
  header?: React.ReactNode
  /** Extra classes for the sheet container (e.g. bottom padding). */
  className?: string
  /** Receives `close` so content can animate the sheet away (e.g. after an action). */
  children: React.ReactNode | ((close: () => void) => React.ReactNode)
}

/** Modal bottom sheet: handle and header drag it down, tapping outside closes it. */
export function BottomSheet({ visible, onClose, header, className = '', children }: BottomSheetProps) {
  const { open, close, dragTo, release, sheetStyle, overlayStyle } = useSheetMotion(onClose)

  useEffect(() => {
    if (!visible) return
    Keyboard.dismiss()
    open()
  }, [visible, open])

  const dismiss = useCallback(() => {
    Keyboard.dismiss()
    close()
  }, [close])

  const swipeDown = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY(8)
        .onUpdate(e => {
          dragTo(e.translationY)
        })
        .onEnd(e => {
          release(e.translationY, e.velocityY)
        }),
    // dragTo / release only touch shared values; they don't need to rebuild the gesture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={dismiss}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View className="flex-1 justify-end bg-black/40" style={overlayStyle}>
          <Pressable className="absolute inset-0" onPress={dismiss} />
          <Animated.View
            className={`max-h-[80%] w-full rounded-t-3xl bg-primary-200 pt-3 ${className}`}
            style={sheetStyle}
          >
            <GestureDetector gesture={swipeDown}>
              <View>
                <SheetHandle />
                {header}
              </View>
            </GestureDetector>
            {typeof children === 'function' ? children(dismiss) : children}
          </Animated.View>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  )
}
