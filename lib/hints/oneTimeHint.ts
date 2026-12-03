import { supabase } from '@/lib/supabase'
import * as SecureStore from 'expo-secure-store'

/**
 * Hints shown once per user on this phone (self-dismissing bubbles). Stored in SecureStore:
 * on iOS that's the Keychain, which survives uninstalling.
 */
export type OneTimeHintKey = 'first_join_request' | 'chat_heads_up'

const STORAGE_PREFIX = 'nospi_hint_seen_'

const claimedThisSession = new Set<string>()

/**
 * Returns true exactly once per user on this phone: the first caller gets it and the hint is
 * marked as seen. Every other caller (in this session or later ones) gets false.
 */
export async function claimOneTimeHint(key: OneTimeHintKey): Promise<boolean> {
  const { data } = await supabase.auth.getSession()
  const userId = data.session?.user.id
  if (!userId) return false

  const storageKey = `${STORAGE_PREFIX}${key}_${userId}`
  if (claimedThisSession.has(storageKey)) return false
  claimedThisSession.add(storageKey)

  try {
    const seen = await SecureStore.getItemAsync(storageKey)
    if (seen === '1') return false
    await SecureStore.setItemAsync(storageKey, '1')
    return true
  } catch (err) {
    console.error('[claimOneTimeHint]', err)
    return false
  }
}
