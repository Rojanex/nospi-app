import { fetchJoinRequests, fetchPlanMaxSpots, type JoinRequest } from '@/lib/chats/api'
import { useCallback, useEffect, useState } from 'react'

/**
 * Host only: pending requests of a plan and its max_spots (NOS-64). Empty when the current user
 * isn't the host of an active plan. Call `reload` when a request changes (realtime).
 */
export function useJoinRequests(planId: string | undefined, enabled: boolean) {
  const [requests, setRequests] = useState<JoinRequest[]>([])
  const [maxSpots, setMaxSpots] = useState<number | null>(null)

  const reload = useCallback(async () => {
    if (!planId || !enabled) {
      setRequests([])
      return
    }
    try {
      const [rows, spots] = await Promise.all([fetchJoinRequests(planId), fetchPlanMaxSpots(planId)])
      setRequests(rows)
      setMaxSpots(spots)
    } catch (err) {
      console.error('[useJoinRequests]', err)
    }
  }, [planId, enabled])

  useEffect(() => {
    void reload()
  }, [reload])

  return { requests, maxSpots, setMaxSpots, reload }
}
