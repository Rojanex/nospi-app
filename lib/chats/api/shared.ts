import { ACTIVITY_META } from '@/constants/activityMeta'
import { PlanStatus } from '@/constants/planStatus'
import { MembershipStatus, PlanActivityType } from '@/types'

export type DbPlanStatus = 'active' | 'expired' | 'completed'

export type ProfileEmbed = { display_name: string | null; avatar_url: string | null }

type MessagePreviewEmbed = {
  content: string
  created_at: string
  user_id: string | null
  profiles?: ProfileEmbed | ProfileEmbed[] | null
}

type PlanEmbed = {
  id: string
  title: string
  activity_type: string
  status: DbPlanStatus
  date_time: string
  messages?: MessagePreviewEmbed[] | null
}

export type MembershipRow = {
  plan_id: string
  role: 'host' | 'member'
  status: MembershipStatus
  archived_at: string | null
  plans: PlanEmbed | PlanEmbed[] | null
}

export type MessageRow = {
  id: string
  content: string
  type: string
  user_id: string | null
  created_at: string
  profiles: ProfileEmbed | ProfileEmbed[] | null
}

export type MemberRow = {
  user_id: string
  role: 'host' | 'member'
  profiles: ProfileEmbed | ProfileEmbed[] | null
}

export function mapPlanStatusToUi(status: DbPlanStatus): PlanStatus {
  if (status === 'active') return PlanStatus.ACTIVE
  return PlanStatus.EXPIRED
}

export function unwrapPlan(plans: MembershipRow['plans']): PlanEmbed | null {
  if (!plans) return null
  return Array.isArray(plans) ? plans[0] ?? null : plans
}

export function unwrapProfile(
  profiles: ProfileEmbed | ProfileEmbed[] | null | undefined,
): ProfileEmbed | null {
  if (!profiles) return null
  return Array.isArray(profiles) ? profiles[0] ?? null : profiles
}

export function asActivityType(value: string): PlanActivityType {
  return (value in ACTIVITY_META ? value : 'otro') as PlanActivityType
}
