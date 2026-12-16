import { useEffect } from 'react'
import { trackEvent } from '@/lib/usage'

/** One PLACE_VIEW per visit: call it from the page component, which mounts only once the place has loaded. */
export function usePlaceView(placeId: string) {
  useEffect(() => {
    trackEvent('PLACE_VIEW', { placeId })
  }, [placeId])
}
