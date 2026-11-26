import { Colors } from '@/assets/constants/Colors'
import { ReportSheet } from '@/components/moderation/ReportSheet'
import { FounderMark } from '@/components/profile/FounderMark'
import { PublicProfileSheet } from '@/components/profile/PublicProfileSheet'
import { DropdownMenu } from '@/components/ui/DropdownMenu'
import { ChatPeekEntryRow, ChatPeekInlinePanel } from '@/components/plans/PlanChatPreview'
import { ChatWindowAction, PlanChatWindowBody } from '@/components/plans/PlanChatWindow'
import { getActivityMeta } from '@/constants/activityMeta'
import { strings } from '@/constants/strings'
import { HELD_DETAIL_CHAT_MESSAGES, PLAN_PEEK_HOLD_MS } from '@/lib/env_reader'
import { refreshAfterBlockChange, type ReportTarget } from '@/lib/moderation/api'
import { getPlanGradientTokens } from '@/lib/plans/gradientTokens'
import { usePlanModalMessagePreview } from '@/lib/plans/usePlanMessagePreview'
import { avatarColorsForId } from '@/lib/utils/avatar'
import { Plan } from '@/types'
import { Ionicons } from '@expo/vector-icons'
import * as Haptics from 'expo-haptics'
import { Image } from 'expo-image'
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

const ENTER_MS = 200
const EXIT_MS = 160
const BACKDROP = Colors.overlay.backdrop

export type PlanDetailModalHandle = {
  dismiss: () => void
}

/** The floating window shows either the plan detail or the plan's chat peek. */
export type PlanWindowView = 'detail' | 'chat'

type PlanDetailModalProps = {
  visible: boolean
  plan: Plan
  onClose: () => void
  onJoin: (id: string) => void
  presentation?: 'modal' | 'hosted'
  interactive?: boolean
  /** Which view the window opens on. Tapping the card's chat panel opens straight on 'chat'. */
  initialView?: PlanWindowView
}

export const PlanDetailModal = forwardRef<PlanDetailModalHandle, PlanDetailModalProps>(
  function PlanDetailModal(
    {
      visible,
      plan,
      onClose,
      onJoin,
      presentation = 'modal',
      interactive = true,
      initialView = 'detail',
    },
    ref,
  ) {
    const primaryType = plan.activity_type.split('|')[0].trim().toLowerCase()
    const meta = getActivityMeta(primaryType)
    const gradientTokens = getPlanGradientTokens(plan.activity_type)
    const chatPreview = usePlanModalMessagePreview(plan.id, visible)
    const typeMetas = plan.activity_type
      .split('|')
      .map(t => getActivityMeta(t.trim().toLowerCase()))
    const typeEmojis = typeMetas.map(m => m.emoji).join(' ')
    const typeLabels = typeMetas.map(m => m.label).join(', ')

    const statusLine =
      plan.spots_left <= 0
        ? strings.plansFeed.spotsFull
        : plan.spots_left <= 2
          ? strings.plansFeed.soloSpots(plan.spots_left)
          : strings.plansFeed.spotsLeft(plan.spots_left)
    const statusColor = plan.spots_left <= 2 ? Colors.tone.orangeInk : Colors.black[400]

    const description = plan.description?.trim()
    const people =
      plan.attendees.length > 0
        ? plan.attendees
        : [
            {
              user_id: plan.host_id,
              initials: plan.host_initials,
              avatar_url: plan.host_avatar_url,
              name: plan.host_name,
            },
          ]

    const [joined, setJoined] = useState(plan.user_joined)
    const [menuOpen, setMenuOpen] = useState(false)
    const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null)
    const [profileUserId, setProfileUserId] = useState<string | null>(null)
    const [view, setView] = useState<PlanWindowView>(initialView)
    /** True when the chat was opened from the detail, so it gets a back arrow. */
    const [chatFromDetail, setChatFromDetail] = useState(false)
    /** True while the finger holds the detail's entry row (chat drawn over the detail). */
    const [holdingChat, setHoldingChat] = useState(false)
    const showMoreMenu = interactive && !plan.user_is_host && view === 'detail'

    const isMember = joined || plan.user_is_host
    const chatAction: ChatWindowAction | null = isMember
      ? null
      : plan.spots_left <= 0
        ? 'full'
        : 'join'
    const chatMessages = chatPreview.failed ? null : chatPreview.messages
    const showChatEntry = !!chatMessages && chatMessages.length > 0
    const closingRef = useRef(false)

    const backdropOpacity = useSharedValue(0)
    const cardOpacity = useSharedValue(0)
    const cardScale = useSharedValue(0.94)

    useEffect(() => {
      setJoined(plan.user_joined)
    }, [plan.user_joined])

    useEffect(() => {
      if (!visible) return
      setView(initialView)
      setChatFromDetail(false)
      setHoldingChat(false)
    }, [visible, initialView])

    useEffect(() => {
      if (!visible) return
      closingRef.current = false
      backdropOpacity.value = 0
      cardOpacity.value = 0
      cardScale.value = 0.94
      backdropOpacity.value = withTiming(1, { duration: ENTER_MS })
      cardOpacity.value = withTiming(1, { duration: ENTER_MS })
      cardScale.value = withTiming(1, {
        duration: ENTER_MS,
        easing: Easing.out(Easing.cubic),
      })
    }, [visible, backdropOpacity, cardOpacity, cardScale])

    const backdropStyle = useAnimatedStyle(() => ({
      opacity: backdropOpacity.value,
    }))

    const cardStyle = useAnimatedStyle(() => ({
      opacity: cardOpacity.value,
      transform: [{ scale: cardScale.value }],
    }))

    function dismiss() {
      if (closingRef.current) return
      closingRef.current = true
      setMenuOpen(false)
      backdropOpacity.value = withTiming(0, { duration: EXIT_MS })
      cardOpacity.value = withTiming(0, { duration: EXIT_MS })
      cardScale.value = withTiming(
        0.94,
        { duration: EXIT_MS, easing: Easing.in(Easing.cubic) },
        finished => {
          if (finished) scheduleOnRN(handleClosed)
        },
      )
    }

    useImperativeHandle(ref, () => ({ dismiss }))

    /**
     * Blocking the host removes this plan's card from the feed, and the card owns these
     * Modals. iOS freezes if they all close while the card unmounts, so close them in
     * order: block sheet (closes itself) → host profile (user closes it) → this modal →
     * only then refresh the feed.
     */
    const hostBlockChangedRef = useRef(false)

    function handleHostBlockChange(_userId: string, _blocked: boolean) {
      hostBlockChangedRef.current = true
    }

    function handleProfileDismissed() {
      if (hostBlockChangedRef.current) dismiss()
    }

    function handleClosed() {
      onClose()
      if (!hostBlockChangedRef.current) return
      hostBlockChangedRef.current = false
      // Give the native Modal time to finish closing before the card unmounts.
      setTimeout(refreshAfterBlockChange, 400)
    }

    function handleJoinPress() {
      if (joined) return
      setJoined(true)
      onJoin(plan.id)
      dismiss()
    }

    function handleChatAction() {
      if (chatAction !== 'join') return
      handleJoinPress()
    }

    function openChatFromDetail() {
      setChatFromDetail(true)
      setView('chat')
    }

    function backToDetail() {
      setChatFromDetail(false)
      setView('detail')
    }

    function startChatHold() {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      setHoldingChat(true)
    }

    function endChatHold() {
      setHoldingChat(false)
    }

    const chatBody = (bodyInteractive: boolean, onBack?: () => void) => (
      <PlanChatWindowBody
        title={plan.title}
        emoji={meta.emoji}
        tokens={gradientTokens}
        hostId={plan.host_id}
        messages={chatPreview.messages}
        failed={chatPreview.failed}
        isMember={isMember}
        action={chatAction}
        interactive={bodyInteractive}
        onBack={onBack}
        onAction={handleChatAction}
        reserveCloseSpace={interactive}
      />
    )

    const body = (
      <View
        className="flex-1 items-center justify-center px-6"
        pointerEvents={interactive ? 'box-none' : 'none'}
      >
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFillObject, { backgroundColor: BACKDROP }, backdropStyle]}
        />
        {interactive ? (
          <Pressable style={StyleSheet.absoluteFillObject} onPress={dismiss} />
        ) : (
          <View style={StyleSheet.absoluteFillObject} pointerEvents="none" />
        )}

        <Animated.View
          className="max-h-[80%] w-full overflow-hidden rounded-[22px] bg-white"
          style={[
            styles.card,
            // A strip of the plan type's color on top, like the feed card it opened from.
            { borderTopWidth: 6, borderTopColor: meta.surface },
            view === 'chat' ? { experimental_backgroundImage: gradientTokens.panelGradient } : null,
            cardStyle,
          ]}
          pointerEvents={interactive ? 'auto' : 'none'}
        >
          {interactive ? (
            <Pressable
              onPress={dismiss}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={strings.plansFeed.planDetailClose}
              className="absolute right-3.5 top-3.5 z-10 h-8 w-8 items-center justify-center rounded-full"
            >
              <Ionicons name="close" size={20} color={Colors.black[400]} />
            </Pressable>
          ) : null}

          {showMoreMenu ? (
            <Pressable
              onPress={() => setMenuOpen(open => !open)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={strings.moderation.moreActions}
              className="absolute right-12 top-3.5 z-10 h-8 w-8 items-center justify-center rounded-full"
            >
              <Ionicons name="ellipsis-horizontal" size={20} color={Colors.black[400]} />
            </Pressable>
          ) : null}

          {view === 'chat' ? (
            chatBody(interactive, chatFromDetail && interactive ? backToDetail : undefined)
          ) : (
            <ScrollView
              bounces={false}
              scrollEnabled={interactive}
              showsVerticalScrollIndicator={false}
              contentContainerClassName="px-5 pb-5 pt-5"
            >
              <View className="gap-1">
                <View
                  className={`flex-row items-center gap-2 ${showMoreMenu ? 'pr-16' : interactive ? 'pr-8' : ''}`}
                >
                  <Text
                    className="shrink text-caption font-semibold"
                    style={{ color: meta.accent }}
                    numberOfLines={1}
                  >
                    {plan.date_time}
                  </Text>
                  <Text className="text-[16px] leading-[20px]" accessibilityLabel={typeLabels}>
                    {typeEmojis}
                  </Text>
                </View>
                <Text className="text-[23px] font-black leading-[27px] text-black-100">
                  {plan.title}
                </Text>
                <View className="flex-row items-center gap-1">
                  <Ionicons name="location-sharp" size={14} color={Colors.black[300]} />
                  <Text className="shrink text-caption text-black-500">{plan.location_name}</Text>
                </View>
                <Text className="mt-0.5 text-caption font-semibold" style={{ color: statusColor }}>
                  {statusLine}
                </Text>
              </View>

              <View className="mt-4 rounded-[14px] bg-neutral-softTint px-3.5 py-3">
                <Text className="mb-1 text-label font-bold tracking-wide text-neutral-label">
                  {strings.plansFeed.descriptionTitle}
                </Text>
                <Text
                  className={`text-body ${description ? 'text-black-100' : 'text-black-400'}`}
                >
                  {description || strings.plansFeed.descriptionEmpty}
                </Text>
              </View>

              {showChatEntry && !interactive ? (
                <View className="mt-4">
                  <ChatPeekInlinePanel
                    tokens={gradientTokens}
                    hostId={plan.host_id}
                    messages={(chatMessages ?? []).slice(-HELD_DETAIL_CHAT_MESSAGES)}
                  />
                </View>
              ) : showChatEntry ? (
                <Pressable
                  className="mt-4"
                  onPress={openChatFromDetail}
                  onLongPress={startChatHold}
                  onPressOut={endChatHold}
                  delayLongPress={PLAN_PEEK_HOLD_MS}
                  accessibilityRole="button"
                  accessibilityLabel={strings.plansFeed.chatPeekOpenA11y}
                >
                  <ChatPeekEntryRow tokens={gradientTokens} messages={chatMessages ?? []} />
                </Pressable>
              ) : null}

              <View className="mt-4 gap-2.5">
                {people.map(person => {
                  const colors = avatarColorsForId(person.user_id)
                  return (
                    <View key={person.user_id} className="flex-row items-center gap-2.5">
                      {person.avatar_url ? (
                        <Image
                          source={{ uri: person.avatar_url }}
                          className="h-7 w-7 rounded-full"
                          cachePolicy="memory-disk"
                          contentFit="cover"
                        />
                      ) : (
                        <View
                          className="h-7 w-7 items-center justify-center rounded-full"
                          style={{ backgroundColor: colors.bg }}
                        >
                          <Text className="text-micro font-bold" style={{ color: colors.text }}>
                            {person.initials}
                          </Text>
                        </View>
                      )}
                      <Text className="flex-1 text-body font-medium text-black-100" numberOfLines={1}>
                        {person.name}
                      </Text>
                    </View>
                  )
                })}
              </View>

              <View className="mt-3 flex-row items-center gap-1.5">
                <Text className="shrink text-caption text-black-400" numberOfLines={1}>
                  {strings.plansFeed.hostCreatedByPrefix} {plan.host_name}
                </Text>
                {plan.host_is_founder ? <FounderMark size="sm" /> : null}
              </View>

              {interactive ? (
                <Pressable
                  className="mt-5 items-center rounded-full border py-3"
                  style={{
                    backgroundColor: joined ? Colors.white : Colors.buttons.orange,
                    borderColor: joined ? Colors.neutral.border : Colors.buttons.orange,
                  }}
                  onPress={handleJoinPress}
                  disabled={joined}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: joined }}
                >
                  <Text
                    className="text-body font-bold"
                    style={{ color: joined ? Colors.neutral.hint : Colors.black[100] }}
                  >
                    {strings.plansFeed.joinCta}
                  </Text>
                </Pressable>
              ) : null}
            </ScrollView>
          )}

          {holdingChat && view === 'detail' ? (
            <View
              pointerEvents="none"
              className="absolute inset-0 z-20"
              style={{ experimental_backgroundImage: gradientTokens.panelGradient }}
            >
              {chatBody(false)}
            </View>
          ) : null}

          <DropdownMenu
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            positionClassName="right-3.5 top-12"
            items={[
              {
                key: 'host',
                label: strings.moderation.viewHostProfile,
                icon: 'person-circle-outline',
                onPress: () => setProfileUserId(plan.host_id),
              },
              {
                key: 'report',
                label: strings.moderation.reportPlan,
                icon: 'flag-outline',
                destructive: true,
                onPress: () => setReportTarget({ type: 'plan', id: plan.id }),
              },
            ]}
          />
        </Animated.View>

        {interactive ? (
          <>
            <ReportSheet target={reportTarget} onClose={() => setReportTarget(null)} />
            <PublicProfileSheet
              userId={profileUserId}
              onClose={() => setProfileUserId(null)}
              onBlockChange={handleHostBlockChange}
              onDismissed={handleProfileDismissed}
              deferRefresh
            />
          </>
        ) : null}
      </View>
    )

    if (presentation === 'hosted') {
      if (!visible) return null
      return (
        <View
          style={[StyleSheet.absoluteFillObject, styles.host]}
          pointerEvents={interactive ? 'box-none' : 'none'}
        >
          {body}
        </View>
      )
    }

    return (
      <Modal
        visible={visible}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={dismiss}
      >
        {body}
      </Modal>
    )
  },
)

const styles = StyleSheet.create({
  host: {
    zIndex: 100,
    elevation: 100,
  },
  card: {
    elevation: 12,
    shadowColor: Colors.black.DEFAULT,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
  },
})
