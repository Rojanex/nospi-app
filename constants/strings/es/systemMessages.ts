import { SystemPayload } from '@/types'
import { common } from './common'

export const systemMessages = {
  planCreated: 'Se armo el parche',
  host_transferred: ({ name }: SystemPayload) =>
    `${name ?? common.someoneFallback} ahora es host`,
  joinedPlanSystem: ({ name }: SystemPayload) => `${name} se unió al plan`,
  leftPlanSystem: ({ name }: SystemPayload) => `${name} salió del plan`,
  removedMemberSystem: ({ name }: SystemPayload) => `${name} fue removido del plan`,
}
