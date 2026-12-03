import { Easing, FadeInDown, FadeOut, withTiming } from 'react-native-reanimated'

/**
 * Shared motion values (from the emil-design-eng / animate-expo skills).
 * Strong ease-out for UI: it starts fast, so the change shows the moment it begins.
 * Never use an ease-in curve on UI; it delays the exact moment the user is watching.
 */
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1)

/** Anything pressable sinks a little while the finger is down. */
export const PRESS_SCALE = 0.97
export const PRESS_IN_MS = 120
export const PRESS_OUT_MS = 150

/** Swapping content inside the same window (detail ↔ chat). */
export const SWAP_FADE_MS = 150

/** A button or row changing state in place (voy → pendiente → chat). */
export const STATE_SWAP_MS = 180

/** Floating notices: enter, exit, and how far they rise while entering. */
export const NOTICE_ENTER_MS = 200
export const NOTICE_EXIT_MS = 160
export const NOTICE_RISE_PX = 8

/** A request row leaving the host's list (opacity, then the gap closes). */
export const ROW_LEAVE_MS = 200

/** Sheets that follow a finger use a spring (animate-expo table). */
export const SHEET_SPRING = { duration: 300, dampingRatio: 0.8 } as const

/** Reanimated CSS transitions only take predefined names here; at 180ms on a color it's indistinguishable. */
export const EASE_OUT_CSS = 'ease-out'

/**
 * Entering animation for content that replaces other content in place (button label, row
 * subtitle, the request banner): opacity plus a small scale, never a bare fade or scale(0).
 */
export function stateSwapEnter() {
  'worklet'
  return {
    initialValues: { opacity: 0, transform: [{ scale: PRESS_SCALE }] },
    animations: {
      opacity: withTiming(1, { duration: STATE_SWAP_MS, easing: EASE_OUT }),
      transform: [{ scale: withTiming(1, { duration: STATE_SWAP_MS, easing: EASE_OUT }) }],
    },
  }
}

/** Floating notices: drop in a little from the top, fade out. Used as entering/exiting. */
export const NOTICE_ENTER = FadeInDown.duration(NOTICE_ENTER_MS)
  .easing(EASE_OUT)
  .withInitialValues({ opacity: 0, transform: [{ translateY: -NOTICE_RISE_PX }] })
export const NOTICE_EXIT = FadeOut.duration(NOTICE_EXIT_MS).easing(EASE_OUT)
