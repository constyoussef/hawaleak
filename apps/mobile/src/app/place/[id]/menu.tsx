import { useLocalSearchParams } from 'expo-router'
import { MenuScreen } from '@/components/restaurants/MenuScreen'

/** `/place/<id>/menu`: a restaurant's menu, a sub-screen of its place page. */
export default function PlaceMenuRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <MenuScreen id={id} />
}
