import { Colors } from '@/assets/constants/Colors'
import { strings } from '@/constants/strings'
import React from 'react'
import { View } from 'react-native'
import Svg, { Path } from 'react-native-svg'

const SIZES = {
  /** Next to the host name on plan cards and the plan detail */
  sm: { box: 16, icon: 9 },
  /** Avatar corner on profiles */
  md: { box: 28, icon: 15 },
} as const

type FounderMarkProps = {
  size?: keyof typeof SIZES
  className?: string
}

/** Abstract rocket (nose and body, fin, exhaust): stays readable at 9px, where a detailed icon blurs. */
const ROCKET_PATH = 'M14 3c4 0 7 3 7 7l-6 6-7-7zM8 11l5 5-3 3-5-5zM5 17l2 2-3 2z'

/**
 * Rocket seal shown for founders (profiles.is_founder): they were here from the launch.
 */
export function FounderMark({ size = 'sm', className = '' }: FounderMarkProps) {
  const { box, icon } = SIZES[size]

  return (
    <View
      accessible
      accessibilityLabel={strings.profile.founderPill}
      className={`items-center justify-center rounded-full ${className}`}
      style={{ width: box, height: box, backgroundColor: Colors.buttons.orange }}
    >
      <Svg width={icon} height={icon} viewBox="0 0 24 24">
        <Path d={ROCKET_PATH} fill={Colors.white} />
      </Svg>
    </View>
  )
}
