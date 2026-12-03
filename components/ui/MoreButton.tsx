import { Colors } from '@/assets/constants/Colors'
import { PRESS_SCALE } from '@/constants/motion'
import { Ionicons } from '@expo/vector-icons'
import React from 'react'
import { Pressable, StyleProp, View, ViewStyle } from 'react-native'

const SIZES = {
  /** Inside a plan card's top row */
  sm: { box: 'h-6 w-6', icon: 16 },
  /** Sheet and window headers */
  md: { box: 'h-8 w-8', icon: 20 },
} as const

type MoreIconProps = {
  size?: keyof typeof SIZES
  color?: string
}

/** The app's "more options" dots: horizontal, the iOS pattern, so they pair with an X. */
export function MoreIcon({ size = 'md', color = Colors.black[400] }: MoreIconProps) {
  const { box, icon } = SIZES[size]
  return (
    <View className={`${box} items-center justify-center rounded-full`}>
      <Ionicons name="ellipsis-horizontal" size={icon} color={color} />
    </View>
  )
}

type MoreButtonProps = MoreIconProps & {
  onPress: () => void
  accessibilityLabel: string
  disabled?: boolean
  className?: string
  style?: StyleProp<ViewStyle>
}

export function MoreButton({
  onPress,
  accessibilityLabel,
  disabled = false,
  className = '',
  style,
  size,
  color,
}: MoreButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className={className}
      style={({ pressed }) => [
        { transform: [{ scale: pressed ? PRESS_SCALE : 1 }], opacity: disabled ? 0.4 : 1 },
        style,
      ]}
    >
      <MoreIcon size={size} color={color} />
    </Pressable>
  )
}
