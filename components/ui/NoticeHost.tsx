import { Colors } from '@/assets/constants/Colors'
import { NOTICE_ENTER, NOTICE_EXIT } from '@/constants/motion'
import { dismissNotice, Notice, subscribeNotice } from '@/lib/ui/notice'
import { useForegroundTimer } from '@/lib/ui/useForegroundTimer'
import React, { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

/** Top of the screen, like iOS banners: never covers the chat input, the keyboard or card buttons. */
const TOP_OFFSET = 8

/** Draws the current floating notice. Tap to close; the timer pauses in the background. */
export function NoticeHost() {
  const insets = useSafeAreaInsets()
  const [notice, setNotice] = useState<Notice | null>(null)

  useEffect(() => subscribeNotice(setNotice), [])

  useForegroundTimer(notice?.id ?? null, notice?.durationMs ?? 0, () => {
    if (notice) dismissNotice(notice.id)
  })

  if (!notice) return null

  return (
    <Animated.View
      key={notice.id}
      entering={NOTICE_ENTER}
      exiting={NOTICE_EXIT}
      pointerEvents="box-none"
      style={[styles.host, { top: insets.top + TOP_OFFSET }]}
    >
      <Pressable
        onPress={() => dismissNotice(notice.id)}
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
