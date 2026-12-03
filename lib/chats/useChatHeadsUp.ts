import { strings } from '@/constants/strings'
import { CHAT_HEADS_UP_MS } from '@/lib/env_reader'
import { claimOneTimeHint } from '@/lib/hints/oneTimeHint'
import { showNotice } from '@/lib/ui/notice'
import { useEffect } from 'react'

/** The first time a user is inside a real chat, say once that it can be peeked at. */
export function useChatHeadsUp(inChat: boolean): void {
  useEffect(() => {
    if (!inChat) return
    void claimOneTimeHint('chat_heads_up').then(first => {
      if (first) showNotice(strings.chatsTab.chatHeadsUp, CHAT_HEADS_UP_MS)
    })
  }, [inChat])
}
