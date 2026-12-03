import { NOTICE_DURATION_MS } from '@/lib/env_reader'

/**
 * Floating notices (fading message at the bottom). Call showNotice() from anywhere;
 * <NoticeHost /> is mounted once in the root layout and draws the current one.
 * One notice at a time: a new one replaces the previous.
 */
export type Notice = {
  id: number
  message: string
  durationMs: number
}

type Listener = (notice: Notice | null) => void

let current: Notice | null = null
let nextId = 1
const listeners = new Set<Listener>()

export function showNotice(message: string, durationMs = NOTICE_DURATION_MS): void {
  current = { id: nextId++, message, durationMs }
  listeners.forEach(listener => listener(current))
}

export function dismissNotice(id?: number): void {
  if (!current || (id !== undefined && current.id !== id)) return
  current = null
  listeners.forEach(listener => listener(null))
}

export function subscribeNotice(listener: Listener): () => void {
  listeners.add(listener)
  listener(current)
  return () => {
    listeners.delete(listener)
  }
}
