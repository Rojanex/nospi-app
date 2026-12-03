import { Colors } from '@/assets/constants/Colors'
import { TabScreen } from '@/components/layout/TabScreen'
import { PlanDetailModal } from '@/components/plans/PlanDetailModal'
import { FounderCta } from '@/components/profile/FounderCta'
import { LikedPlansSection } from '@/components/profile/LikedPlansSection'
import { ProfileHeader } from '@/components/profile/ProfileHeader'
import { ProfileScreenHeader } from '@/components/profile/ProfileScreenHeader'
import { RecentPlansSection } from '@/components/profile/RecentPlansSection'
import { strings } from '@/constants/strings'
import { fetchChatList, getChatListCache, prefetchMessages } from '@/lib/chats/api'
import { FOUNDER_TYPEFORM_URL } from '@/lib/env_reader'
import {
  fetchProfile,
  fetchRecentJoinedPlans,
  type ProfileRecentPlan,
  type ProfileWithStats,
} from '@/lib/profiles/api'
import { fetchLikedPlans } from '@/lib/plans/api'
import { noticeCancelFailed, noticeRequestFailed, noticeRequestSent } from '@/lib/plans/joinFeedback'
import { getJoinState } from '@/lib/plans/joinState'
import {
  cancelJoinRequest,
  markPlanRequestCancelled,
  markPlanRequested,
  requestToJoin,
} from '@/lib/plans/lifecycle'
import { subscribePlansChanged } from '@/lib/plans/plansEvents'
import { supabase } from '@/lib/supabase'
import type { Plan } from '@/types'
import { useFocusEffect, useRouter } from 'expo-router'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'

export default function ProfileScreen() {
  const router = useRouter()
  const hasLoadedRef = useRef(false)
  const [profile, setProfile] = useState<ProfileWithStats | null>(null)
  const [recentPlans, setRecentPlans] = useState<ProfileRecentPlan[]>([])
  const [likedPlans, setLikedPlans] = useState<Plan[]>([])
  const [detailPlan, setDetailPlan] = useState<Plan | null>(null)
  const [detailVisible, setDetailVisible] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadProfile = useCallback(async (background = false) => {
    if (!background) setError(null)
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser()

      if (authError || !user) {
        throw authError ?? new Error('Not authenticated')
      }

      const [nextProfile, nextPlans, nextLikedPlans] = await Promise.all([
        fetchProfile(user.id),
        fetchRecentJoinedPlans(user.id),
        // Secondary section: a failure here must not block the profile.
        fetchLikedPlans().catch(() => null),
      ])

      setProfile(nextProfile)
      setRecentPlans(nextPlans)
      if (nextLikedPlans) setLikedPlans(nextLikedPlans)
      hasLoadedRef.current = true
    } catch (err) {
      if (!background) {
        console.error('[profile] load', err)
        setError(strings.profile.loadError)
      }
    }
  }, [])

  useEffect(() => {
    loadProfile().finally(() => setLoading(false))
  }, [loadProfile])

  useFocusEffect(
    useCallback(() => {
      if (!hasLoadedRef.current) return
      void loadProfile(true)
    }, [loadProfile]),
  )

  useEffect(() => {
    return subscribePlansChanged(() => {
      void loadProfile(true)
    })
  }, [loadProfile])

  function handleSettingsPress() {
    router.push('/settings' as never)
  }

  function handleFounderPress() {
    Linking.openURL(FOUNDER_TYPEFORM_URL)
  }

  function handleSeeAllPlans() {
    router.push('/(tabs)/chats' as never)
  }

  function handlePlanPress(planId: string) {
    const cached = getChatListCache()?.find(item => item.id === planId) ?? null
    if (cached) prefetchMessages(planId)
    router.push({
      pathname: '/chats/[id]',
      params: cached ? { id: planId, chat: JSON.stringify(cached) } : { id: planId },
    } as never)
  }

  function handleEmptyCtaPress() {
    router.push('/(tabs)/' as never)
  }

  function handleLikedPlanPress(plan: Plan) {
    setDetailPlan(plan)
    setDetailVisible(true)
  }

  function patchLikedPlan(planId: string, next: Plan) {
    setLikedPlans(prev => prev.map(plan => (plan.id === planId ? next : plan)))
    setDetailPlan(prev => (prev?.id === planId ? next : prev))
  }

  /** Same rules as the feed: "voy" sends a request, "chat" opens the chat (NOS-64). */
  async function handleJoinLikedPlan(planId: string) {
    const current = likedPlans.find(plan => plan.id === planId)
    if (!current) return

    const state = getJoinState(current)
    if (state === 'chat') {
      handlePlanPress(planId)
      return
    }
    if (state !== 'join') return

    patchLikedPlan(planId, markPlanRequested(current))
    try {
      await requestToJoin(planId)
      void fetchChatList().catch(() => {})
      noticeRequestSent(current.host_name)
    } catch (err) {
      console.error('[profile] request liked plan', err)
      patchLikedPlan(planId, current)
      noticeRequestFailed(err)
    }
  }

  async function handleCancelLikedRequest(planId: string) {
    const current = likedPlans.find(plan => plan.id === planId)
    if (!current) return

    patchLikedPlan(planId, markPlanRequestCancelled(current))
    try {
      await cancelJoinRequest(planId)
      void fetchChatList().catch(() => {})
    } catch (err) {
      console.error('[profile] cancel request', err)
      patchLikedPlan(planId, current)
      noticeCancelFailed()
    }
  }

  if (loading) {
    return (
      <TabScreen>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={Colors.buttons.orange} />
        </View>
      </TabScreen>
    )
  }

  if (error && !profile) {
    return (
      <TabScreen>
        <View className="flex-1 items-center justify-center px-6">
          <Text className="mb-4 text-center text-body text-ink-50">{error}</Text>
          <TouchableOpacity onPress={() => loadProfile()} hitSlop={8}>
            <Text className="text-body font-semibold text-buttons-orange">
              {strings.profile.retry}
            </Text>
          </TouchableOpacity>
        </View>
      </TabScreen>
    )
  }

  if (!profile) {
    return null
  }

  return (
    <TabScreen>
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pt-6 pb-10"
        showsVerticalScrollIndicator={false}
      >
        <ProfileScreenHeader onSettingsPress={handleSettingsPress} />

        {error ? (
          <View className="mb-4 items-center">
            <Text className="mb-2 text-center text-body text-ink-50">{error}</Text>
            <TouchableOpacity onPress={() => loadProfile()} hitSlop={8}>
              <Text className="text-body font-semibold text-buttons-orange">
                {strings.profile.retry}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <ProfileHeader
          profile={profile}
          plansCreated={profile.plansCreated}
          plansJoined={profile.plansJoined}
        />

        {!profile.is_founder ? (
          <FounderCta onPress={handleFounderPress} />
        ) : null}

        <RecentPlansSection
          plans={recentPlans}
          onSeeAll={handleSeeAllPlans}
          onPlanPress={handlePlanPress}
          onEmptyCtaPress={handleEmptyCtaPress}
        />

        <LikedPlansSection plans={likedPlans} onPlanPress={handleLikedPlanPress} />
      </ScrollView>

      {detailPlan ? (
        <PlanDetailModal
          visible={detailVisible}
          plan={detailPlan}
          onClose={() => setDetailVisible(false)}
          onJoin={id => void handleJoinLikedPlan(id)}
          onCancelRequest={id => void handleCancelLikedRequest(id)}
        />
      ) : null}
    </TabScreen>
  )
}
