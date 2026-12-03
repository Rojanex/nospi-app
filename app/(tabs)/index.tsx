import { TabScreen } from '@/components/layout/TabScreen'
import { PlanCard } from '@/components/plans/PlanCard'
import { PlanCardSkeleton } from '@/components/plans/PlanCardSkeleton'
import {
  PlanDetailModal,
  PlanDetailModalHandle,
  PlanWindowView,
} from '@/components/plans/PlanDetailModal'
import { FeedFilter, PlansHeader } from '@/components/plans/PlansHeader'
import { PlansHeaderSkeleton } from '@/components/plans/PlansHeaderSkeleton'
import { strings } from '@/constants/strings'
import { fetchChatList, getChatListCache, prefetchMessages } from '@/lib/chats/api'
import { fetchNextJoinedPlan, fetchPlansPage, NearMeParams } from '@/lib/plans/api'
import { getFreshDeviceCoords } from '@/lib/plans/deviceLocation'
import { noticeCancelFailed, noticeRequestFailed, noticeRequestSent } from '@/lib/plans/joinFeedback'
import { getJoinState } from '@/lib/plans/joinState'
import {
  cancelJoinRequest,
  markPlanRequestCancelled,
  markPlanRequested,
  PlanFullError,
  requestToJoin,
} from '@/lib/plans/lifecycle'
import { subscribePlansChanged } from '@/lib/plans/plansEvents'
import { Plan } from '@/types'
import { useRouter } from 'expo-router'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ListRenderItemInfo,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import Animated, {
  runOnUI,
  scrollTo,
  useAnimatedRef,
} from 'react-native-reanimated'

export default function IndexScreen() {
  const router = useRouter()
  const listRef = useAnimatedRef<Animated.FlatList<Plan | string>>()
  const aboveFeedHeightRef = useRef(0)
  const peekRef = useRef<PlanDetailModalHandle>(null)
  const joiningIdsRef = useRef(new Set<string>())
  const [plans, setPlans] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [page, setPage] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [activeDateFilter, setActiveDateFilter] = useState<Exclude<FeedFilter, 'cerca'>>(null)
  const [nearMe, setNearMe] = useState<NearMeParams | null>(null)
  /** "Cerca" is selected but the phone gave no location: the feed shows the empty state asking for it. */
  const [nearbyBlocked, setNearbyBlocked] = useState(false)
  const [nextPlan, setNextPlan] = useState<Plan | null>(null)
  const [peekPlan, setPeekPlan] = useState<Plan | null>(null)
  const [peekView, setPeekView] = useState<PlanWindowView>('detail')
  const feedRequestIdRef = useRef(0)
  const hasLoadedFeedRef = useRef(false)
  const [isFiltering, setIsFiltering] = useState(false)

  useEffect(() => {
    const timeout = setTimeout(() => setSearchQuery(searchInput), 300)
    return () => clearTimeout(timeout)
  }, [searchInput])

  const fetchInitialData = useCallback(async () => {
    const requestId = ++feedRequestIdRef.current
    setPage(0)
    try {
      const [coming, pageResult] = await Promise.all([
        fetchNextJoinedPlan(),
        fetchPlansPage(0, {
          searchQuery: searchQuery || undefined,
          dateFilter: activeDateFilter,
          nearMe,
        }),
      ])
      if (requestId !== feedRequestIdRef.current) return
      setNextPlan(coming)
      setPlans(pageResult.plans)
      setHasMore(pageResult.more)
    } catch (err) {
      console.error('[plans feed] load', err)
    }
  }, [searchQuery, activeDateFilter, nearMe])

  useEffect(() => {
    const isFilterFetch = hasLoadedFeedRef.current
    if (isFilterFetch) setIsFiltering(true)

    let cancelled = false
    fetchInitialData().finally(() => {
      if (cancelled) return
      hasLoadedFeedRef.current = true
      setLoading(false)
      setIsFiltering(false)
    })
    return () => {
      cancelled = true
    }
  }, [fetchInitialData])

  useEffect(() => {
    return subscribePlansChanged(() => {
      void fetchInitialData()
    })
  }, [fetchInitialData])

  useEffect(() => {
    if (!getChatListCache()) void fetchChatList().catch(() => {})
  }, [])

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    const minDelay = new Promise(resolve => setTimeout(resolve, 600))
    await Promise.all([fetchInitialData(), minDelay])
    setRefreshing(false)
  }, [fetchInitialData])

  async function handleLoadMore() {
    if (loadingMore || !hasMore || loading || refreshing || isFiltering || nearbyBlocked) return
    setLoadingMore(true)

    const requestId = feedRequestIdRef.current
    try {
      const nextPage = page + 1
      const { plans: newPlans, more } = await fetchPlansPage(nextPage, {
        searchQuery: searchQuery || undefined,
        dateFilter: activeDateFilter,
        nearMe,
      })
      if (requestId !== feedRequestIdRef.current) return
      setPlans(prev => [...prev, ...newPlans])
      setPage(nextPage)
      setHasMore(more)
    } catch (err) {
      console.error('[plans feed] load more', err)
    } finally {
      if (requestId === feedRequestIdRef.current) setLoadingMore(false)
    }
  }

  const handleOpenChat = useCallback((id: string) => {
    const cached = getChatListCache()?.find(item => item.id === id) ?? null
    if (cached) prefetchMessages(id)
    router.push({
      pathname: '/chats/[id]',
      params: cached ? { id, chat: JSON.stringify(cached) } : { id },
    })
  }, [router])

  /** Applies the same change to the feed list and the open peek. */
  const patchPlan = useCallback((id: string, patch: (plan: Plan) => Plan) => {
    setPlans(prev => prev.map(p => (p.id === id ? patch(p) : p)))
    setPeekPlan(prev => (prev?.id === id ? patch(prev) : prev))
  }, [])

  /** "voy" sends a request (NOS-64); "chat" opens the chat. Other states do nothing here. */
  const handleJoin = useCallback(async (id: string) => {
    if (joiningIdsRef.current.has(id)) return

    const current =
      plans.find(p => p.id === id) ??
      (peekPlan?.id === id ? peekPlan : null) ??
      (nextPlan?.id === id ? nextPlan : null)
    if (!current) return

    const state = getJoinState(current)
    if (state === 'chat') {
      handleOpenChat(id)
      return
    }
    if (state !== 'join') return

    joiningIdsRef.current.add(id)
    patchPlan(id, markPlanRequested)

    try {
      await requestToJoin(id)
      void fetchChatList().catch(() => {})
      noticeRequestSent(current.host_name)
    } catch (err) {
      console.error('[plans feed] request', err)
      // Back to how it was; if it filled up meanwhile, show it as full.
      patchPlan(id, () => (err instanceof PlanFullError ? { ...current, spots_left: 0 } : current))
      noticeRequestFailed(err)
    } finally {
      joiningIdsRef.current.delete(id)
    }
  }, [handleOpenChat, nextPlan, patchPlan, peekPlan, plans])

  const handleCancelRequest = useCallback(async (id: string) => {
    const current = plans.find(p => p.id === id) ?? (peekPlan?.id === id ? peekPlan : null)
    if (!current) return

    patchPlan(id, markPlanRequestCancelled)
    try {
      await cancelJoinRequest(id)
      void fetchChatList().catch(() => {})
    } catch (err) {
      console.error('[plans feed] cancel request', err)
      patchPlan(id, () => current)
      noticeCancelFailed()
    }
  }, [patchPlan, peekPlan, plans])

  const handleAboveFeedHeightChange = useCallback((height: number) => {
    aboveFeedHeightRef.current = height
  }, [])

  const handleScrollToFeed = useCallback(() => {
    const y = aboveFeedHeightRef.current
    if (y <= 0) return

    runOnUI(() => {
      'worklet'
      scrollTo(listRef, 0, y, true)
    })()
  }, [listRef])

  const handlePeekStart = useCallback((plan: Plan, view: PlanWindowView) => {
    setPeekView(view)
    setPeekPlan(plan)
  }, [])

  const handlePeekEnd = useCallback(() => {
    if (peekRef.current) {
      peekRef.current.dismiss()
      return
    }
    // Long-press ended before the overlay mounted — drop it immediately.
    setPeekPlan(null)
  }, [])

  const activeFilter: FeedFilter = nearMe || nearbyBlocked ? 'cerca' : activeDateFilter

  const handleFilterChange = useCallback(async (next: FeedFilter) => {
    if (next === 'cerca') {
      if (nearMe || nearbyBlocked) {
        setNearMe(null)
        setNearbyBlocked(false)
        return
      }
      const coords = await getFreshDeviceCoords()
      setActiveDateFilter(null)
      if (!coords) {
        setNearbyBlocked(true)
        return
      }
      setNearMe({ lat: coords.lat, lng: coords.lng })
      return
    }

    setNearbyBlocked(false)
    setNearMe(null)
    setActiveDateFilter(next)
  }, [nearMe, nearbyBlocked])

  const showCardSkeletons = loading || isFiltering
  const listData: readonly (Plan | string)[] = showCardSkeletons
    ? ['sk-1', 'sk-2', 'sk-3', 'sk-4']
    : nearbyBlocked
      ? []
      : plans

  const handleToggleSearch = useCallback(() => {
    if (searchOpen) {
      setSearchOpen(false)
      setSearchInput('')
      setSearchQuery('')
      return
    }
    setSearchOpen(true)
  }, [searchOpen])

  const listHeader = loading ? (
    <PlansHeaderSkeleton />
  ) : (
    <PlansHeader
      nextPlan={nextPlan}
      activeFilter={activeFilter}
      onFilterChange={next => { void handleFilterChange(next) }}
      searchOpen={searchOpen}
      searchText={searchInput}
      onToggleSearch={handleToggleSearch}
      onSearchTextChange={setSearchInput}
      onOpenChat={handleOpenChat}
      onScrollToFeed={handleScrollToFeed}
      onAboveFeedHeightChange={handleAboveFeedHeightChange}
    />
  )

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<Plan | string>) => {
      if (loading || typeof item === 'string') {
        return <PlanCardSkeleton pulse={isFiltering} />
      }
      return (
        <PlanCard
          plan={item}
          onJoin={handleJoin}
          onCancelRequest={handleCancelRequest}
          onPeekStart={handlePeekStart}
          onPeekEnd={handlePeekEnd}
        />
      )
    },
    [loading, isFiltering, handleJoin, handleCancelRequest, handlePeekStart, handlePeekEnd],
  )

  const keyExtractor = useCallback(
    (item: Plan | string) => (typeof item === 'string' ? item : item.id),
    [],
  )

  const emptyFeedMessage = nearbyBlocked
    ? strings.plansFeed.nearbyLocationRequired
    : activeFilter === 'hoy'
      ? strings.plansFeed.emptyFeedToday
      : activeFilter === 'finde'
        ? strings.plansFeed.emptyFeedWeekend
        : strings.plansFeed.emptyFeed

  const endOfFeedMessage =
    activeFilter === null
      ? strings.plansFeed.endOfFeedAll
      : strings.plansFeed.endOfFeed

  const renderEmptyComponent = useCallback(() => (
    <View className="items-center px-6 py-12">
      <Text className="text-lead font-semibold text-neutral-hint text-center">
        {emptyFeedMessage}
      </Text>
    </View>
  ), [emptyFeedMessage])

  const renderFooter = useCallback(() => {
    if (isFiltering || nearbyBlocked) return null
    if (loadingMore) {
      return <PlanCardSkeleton />
    }
    if (!hasMore && plans.length > 0) {
      return (
        <View className="items-center px-6 py-12">
          <Text className="text-lead font-semibold text-neutral-hint text-center">
            {endOfFeedMessage}
          </Text>
        </View>
      )
    }
    return null
  }, [isFiltering, nearbyBlocked, loadingMore, hasMore, plans.length, endOfFeedMessage])

  return (
    <TabScreen>
      <View style={styles.feedRoot}>
        <Animated.FlatList
          ref={listRef}
          data={listData}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={
            !loading && !isFiltering && (nearbyBlocked || plans.length === 0)
              ? renderEmptyComponent
              : undefined
          }
          ListFooterComponent={renderFooter}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.5}
          refreshControl={
            !loading ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
              />
            ) : undefined
          }
          extraData={
            loading
              ? 'loading'
              : `${searchQuery}-${activeDateFilter}-${nearMe ? `${nearMe.lat},${nearMe.lng}` : ''}-${nearbyBlocked}-${searchOpen}-${refreshing}-${isFiltering}-${plans.map(p => `${p.id}:${p.user_status ?? ''}`).join(',')}`
          }
          showsVerticalScrollIndicator={false}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 100 }}
        />
        {peekPlan ? (
          <PlanDetailModal
            ref={peekRef}
            visible
            plan={peekPlan}
            presentation="hosted"
            interactive={false}
            initialView={peekView}
            onClose={() => setPeekPlan(null)}
            onJoin={handleJoin}
          />
        ) : null}
      </View>
    </TabScreen>
  )
}

const styles = StyleSheet.create({
  feedRoot: {
    flex: 1,
  },
})
