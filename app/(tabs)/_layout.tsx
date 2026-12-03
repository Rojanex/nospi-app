import { Colors } from '@/assets/constants/Colors'
import { Icon } from '@/assets/icons'
import { NewPlanSheet } from '@/components/plans/NewPlanSheet'
import { strings } from '@/constants/strings'
import { usePendingRequestsBadge } from '@/lib/chats/usePendingRequestsBadge'
import { Tabs } from 'expo-router'
import { SheetHandle, useSheetMotion } from '@/components/ui/BottomSheet'
import React, { useMemo, useState } from 'react'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useSharedValue } from 'react-native-reanimated'

const SCROLL_TOP_EPSILON = 1
const DISMISS_PULL_THRESHOLD = 8

const _Layout = () => {
  const [showNewPlanSheet, setShowNewPlanSheet] = useState(false)
  const sheet = useSheetMotion(() => setShowNewPlanSheet(false))
  const scrollOffset = useSharedValue(0)
  const pickerOpen = useSharedValue(0)
  const touchStartY = useSharedValue(0)
  // Host: pending join requests on the Chats tab (React Navigation's badge fades and scales in).
  const pendingRequests = usePendingRequestsBadge()

  const openSheet = () => {
    scrollOffset.value = 0
    pickerOpen.value = 0
    setShowNewPlanSheet(true)
    sheet.open()
  }

  const closeSheet = sheet.close

  const nativeScrollGesture = useMemo(() => Gesture.Native(), [])

  // Claim dismiss only when scroll is at top and the user pulls down;
  // otherwise fail so the ScrollView can scroll normally.
  const swipeDown = useMemo(
    () =>
      Gesture.Pan()
        .manualActivation(true)
        .simultaneousWithExternalGesture(nativeScrollGesture)
        .onTouchesDown((e) => {
          touchStartY.value = e.allTouches[0]?.absoluteY ?? 0
        })
        .onTouchesMove((e, state) => {
          if (pickerOpen.value === 1) {
            state.fail()
            return
          }

          if (scrollOffset.value > SCROLL_TOP_EPSILON) {
            state.fail()
            return
          }

          const y = e.allTouches[0]?.absoluteY ?? touchStartY.value
          const dy = y - touchStartY.value

          // Don't fail on a brief upward jitter (normal at the start of a fast
          // downward flick) — just keep waiting instead of permanently failing.
          if (dy > DISMISS_PULL_THRESHOLD) {
            state.activate()
          }
        })
        .onUpdate((e) => {
          sheet.dragTo(e.translationY)
        })
        .onEnd((e) => {
          sheet.release(e.translationY, e.velocityY)
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nativeScrollGesture],
  )

  return (
    <>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: Colors.primary[100],
          tabBarInactiveTintColor: Colors.black[200],
          tabBarShowLabel: false,
          tabBarStyle: {
            paddingBottom: 5,
            paddingTop: 15,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: strings.tabs.plans,
            headerShown: false,
            tabBarIcon: ({ color, size }) => (
              <Icon name="home" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="new-plan"
          listeners={{
            tabPress: (e) => {
              e.preventDefault()
              openSheet()
            },
          }}
          options={{
            title: strings.tabs.newPlan,
            headerShown: false,
            tabBarIcon: ({ color, size, focused }) => (
              <Icon
                name="plusCircle"
                size={size}
                color={focused ? Colors.buttons.orange : color}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="chats"
          options={{
            title: strings.tabs.chats,
            headerShown: false,
            tabBarBadge: pendingRequests > 0 ? pendingRequests : undefined,
            tabBarBadgeStyle: {
              backgroundColor: Colors.buttons.orange,
              color: Colors.black[100],
              fontWeight: '700',
            },
            tabBarAccessibilityLabel:
              pendingRequests > 0
                ? `${strings.tabs.chats}, ${strings.chatsTab.requestsTabA11y(pendingRequests)}`
                : strings.tabs.chats,
            tabBarIcon: ({ color, size }) => (
              <Icon name="planesList" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: strings.tabs.profile,
            headerShown: false,
            tabBarIcon: ({ color, size }) => (
              <Icon name="profile" size={size} color={color} />
            ),
          }}
        />
      </Tabs>
      {showNewPlanSheet && (
        <Animated.View
          className="absolute inset-0 flex-1 bg-black/40 justify-end"
          style={sheet.overlayStyle}
        >
          <GestureDetector gesture={swipeDown}>
            <Animated.View
              className="bg-primary-200 rounded-t-3xl h-[92%] w-full pt-3"
              style={sheet.sheetStyle}
            >
              <SheetHandle className="mb-0 py-2.5" />
              <NewPlanSheet
                onClose={closeSheet}
                scrollOffset={scrollOffset}
                pickerOpen={pickerOpen}
                nativeScrollGesture={nativeScrollGesture}
              />
            </Animated.View>
          </GestureDetector>
        </Animated.View>
      )}
    </>
  )
}
export default _Layout
