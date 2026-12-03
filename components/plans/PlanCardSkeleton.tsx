import { Skeleton } from '@/components/ui/Skeleton'
import { useEffect } from 'react'
import { View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { SKELETON_PULSE_MS } from '@/constants/motion'

type PlanCardSkeletonProps = {
  pulse?: boolean
}

export function PlanCardSkeleton({ pulse = false }: PlanCardSkeletonProps) {
  const opacity = useSharedValue(1)

  useEffect(() => {
    if (!pulse) {
      opacity.value = 1
      return
    }
    opacity.value = withRepeat(withTiming(0.5, { duration: SKELETON_PULSE_MS }), -1, true)
  }, [opacity, pulse])

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }))

  return (
    <Animated.View
      style={pulse ? pulseStyle : undefined}
      className="mx-4 mb-2.5 gap-3 overflow-hidden rounded-2xl bg-white p-3"
    >
      <View className="gap-2">
        <Skeleton className="h-2.5 w-28" />
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-2.5 w-40" />
      </View>
      <View className="flex-row items-center gap-2">
        <View className="flex-row">
          <Skeleton className="h-6 w-6 rounded-full" />
          <Skeleton className="-ml-2 h-6 w-6 rounded-full" />
          <Skeleton className="-ml-2 h-6 w-6 rounded-full" />
        </View>
        <Skeleton className="h-2.5 w-32" />
      </View>
      <View className="flex-row items-center justify-between">
        <Skeleton className="h-2.5 w-20" />
        <Skeleton className="h-[34px] w-16 rounded-full" />
      </View>
    </Animated.View>
  )
}
