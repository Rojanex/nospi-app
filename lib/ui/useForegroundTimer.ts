import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'

/**
 * Calls onDone after durationMs of the app being in the foreground. The countdown pauses while
 * the app is in the background, so something shown right before leaving is still there on return.
 * Restarts whenever `key` changes; pass null to stop.
 */
export function useForegroundTimer(key: number | null, durationMs: number, onDone: () => void): void {
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  useEffect(() => {
    if (key === null) return

    let remaining = durationMs
    let startedAt = 0
    let timer: ReturnType<typeof setTimeout> | null = null

    function stop() {
      if (timer) clearTimeout(timer)
      timer = null
    }

    function start() {
      stop()
      startedAt = Date.now()
      timer = setTimeout(() => onDoneRef.current(), remaining)
    }

    if (AppState.currentState === 'active') start()

    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        start()
      } else if (timer) {
        remaining = Math.max(0, remaining - (Date.now() - startedAt))
        stop()
      }
    })

    return () => {
      sub.remove()
      stop()
    }
  }, [key, durationMs])
}
