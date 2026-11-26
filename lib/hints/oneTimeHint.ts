import * as SecureStore from 'expo-secure-store'

/**
 * Hints shown once ever on this phone (self-dismissing bubbles).
 * The flag lives in SecureStore, so it resets only when the app is reinstalled.
 */
export type OneTimeHintKey = 'chat_peek'

const STORAGE_PREFIX = 'nospi_hint_seen_'

/** Hints already claimed in this app session, so only one screen element shows each hint. */
const claimedThisSession = new Set<OneTimeHintKey>()

function storageKey(key: OneTimeHintKey) {
  return `${STORAGE_PREFIX}${key}`
}

/**
 * Returns true exactly once per phone: the first caller gets it and the hint is marked as seen.
 * Every other caller (in this session or later ones) gets false.
 */
export async function claimOneTimeHint(key: OneTimeHintKey): Promise<boolean> {
  if (claimedThisSession.has(key)) return false
  claimedThisSession.add(key)

  try {
    const seen = await SecureStore.getItemAsync(storageKey(key))
    if (seen === '1') return false
    await SecureStore.setItemAsync(storageKey(key), '1')
    return true
  } catch (err) {
    console.error('[claimOneTimeHint]', err)
    return false
  }
}
