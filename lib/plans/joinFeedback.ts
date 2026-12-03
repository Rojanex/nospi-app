import { strings } from '@/constants/strings'
import { claimOneTimeHint } from '@/lib/hints/oneTimeHint'
import { PlanFullError } from '@/lib/plans/lifecycle'
import { showNotice } from '@/lib/ui/notice'

/**
 * After a request goes out. The button already says "pendiente"; the first time ever we also
 * explain what happens next. Repeating it every time would be noise.
 */
export function noticeRequestSent(hostName: string): void {
  void claimOneTimeHint('first_join_request').then(first => {
    if (first) showNotice(strings.plansFeed.firstRequestNotice(hostName))
  })
}

/** A request failed; the button already went back to "voy" (or "lleno"). */
export function noticeRequestFailed(err: unknown): void {
  showNotice(err instanceof PlanFullError ? strings.plansFeed.planFullNow : strings.plansFeed.requestError)
}

export function noticeCancelFailed(): void {
  showNotice(strings.plansFeed.cancelRequestError)
}
