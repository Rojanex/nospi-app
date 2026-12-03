import { strings } from '@/constants/strings'
import {
  formatPlanDateTime,
  formatPostedAgo,
} from '@/lib/plans/formatDateTime'
import { initialsFromName } from '@/lib/utils/avatar'
import { Plan, PlanRow } from '@/types'


export function mapRowToPlan(
  row: PlanRow,
  currentUserId: string,
  hostProfile?: PlanRow['host'],
  likedPlanIds?: ReadonlySet<string> | null,
): Plan {
  const members = row.plan_members ?? []
  const approved = members.filter(m => m.status === 'approved')
  const memberCount = approved.length
  const ownRow = members.find(m => m.user_id === currentUserId) ?? null
  const hostName = hostProfile?.display_name ?? strings.common.hostFallback
  const attendees = approved.map(m => {
    const name = m.profiles?.display_name?.trim() || strings.common.userFallback
    return {
      user_id: m.user_id,
      name,
      initials: initialsFromName(name),
      avatar_url: m.profiles?.avatar_url ?? null,
    }
  })

  return {
    id: row.id,
    title: row.title,
    activity_type: row.activity_type,
    location_name: row.location_name,
    date_time: formatPlanDateTime(row.date_time),
    spots_left: row.max_spots - memberCount,
    extra_attendees: memberCount,
    attendees,
    host_id: row.created_by,
    host_name: hostName,
    host_initials: initialsFromName(hostName),
    host_avatar_url: hostProfile?.avatar_url ?? null,
    host_is_founder: hostProfile?.is_founder ?? false,
    posted_ago: formatPostedAgo(row.created_at),
    user_joined: ownRow?.status === 'approved',
    user_status: ownRow?.status ?? null,
    pending_requests:
      row.created_by === currentUserId ? members.filter(m => m.status === 'requested').length : 0,
    user_is_host: row.created_by === currentUserId,
    like_count: row.like_count ?? 0,
    user_liked: likedPlanIds ? likedPlanIds.has(row.id) : null,
    description: row.description,
  }
}
