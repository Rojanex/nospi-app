import { useEffect, useState } from 'react'
import { Keyboard, Platform } from 'react-native'

/** Current keyboard height (0 when hidden). iOS reports it before the animation, Android after. */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0)

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const onShow = Keyboard.addListener(showEvent, event => setHeight(event.endCoordinates.height))
    const onHide = Keyboard.addListener(hideEvent, () => setHeight(0))
    return () => {
      onShow.remove()
      onHide.remove()
    }
  }, [])

  return height
}
