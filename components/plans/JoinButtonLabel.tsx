import { Colors } from '@/assets/constants/Colors'
import { stateSwapEnter } from '@/constants/motion'
import { strings } from '@/constants/strings'
import { JoinState } from '@/lib/plans/joinState'
import React, { useEffect, useRef } from 'react'
import { StyleProp, TextStyle } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'

export function joinStateLabel(state: JoinState): string {
  switch (state) {
    case 'pending':
      return strings.plansFeed.joinPending
    case 'chat':
      return strings.plansFeed.joinChat
    case 'full':
      return strings.plansFeed.joinFull
    case 'declined':
      return strings.plansFeed.joinDeclined
    default:
      return strings.plansFeed.joinCta
  }
}

/**
 * Colors per state. voy: filled (the one action that asks for something). pendiente: quiet,
 * it's waiting. chat: outlined in orange, there's something to open. lleno / no se pudo: muted.
 */
export function joinStateColors(state: JoinState): {
  background: string
  border: string
  text: string
} {
  switch (state) {
    case 'join':
      return { background: Colors.buttons.orange, border: Colors.buttons.orange, text: Colors.black[100] }
    case 'chat':
      return { background: Colors.white, border: Colors.buttons.orange, text: Colors.tone.orangeInk }
    case 'pending':
      return { background: Colors.white, border: Colors.neutral.border, text: Colors.neutral.hint }
    default:
      return { background: 'transparent', border: Colors.neutral.border, text: Colors.neutral.hint }
  }
}

type Props = {
  state: JoinState
  className?: string
  style?: StyleProp<TextStyle>
}


/**
 * The label crossfades in when the state changes (voy → pendiente → chat), so the change reads
 * as the same button answering, not a new one. Keyed by state; nothing animates on first mount,
 * so cards scrolling into the feed don't fade in.
 */
export function JoinButtonLabel({ state, className = '', style }: Props) {
  const reducedMotion = useReducedMotion()
  const mountedRef = useRef(false)
  useEffect(() => {
    mountedRef.current = true
  }, [])
  const colors = joinStateColors(state)
  const animate = mountedRef.current && !reducedMotion
  return (
    <Animated.Text
      key={state}
      entering={animate ? stateSwapEnter : undefined}
      className={className}
      style={[{ color: colors.text }, style]}
    >
      {joinStateLabel(state)}
    </Animated.Text>
  )
}
