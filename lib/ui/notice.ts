import { NOTICE_DURATION_MS } from '@/lib/env_reader'

/** One notice at a time, drawn by <NoticeHost /> (mounted once in the root layout). */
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
