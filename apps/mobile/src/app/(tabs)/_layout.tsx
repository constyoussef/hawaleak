import { Platform } from 'react-native'
import { NativeTabs } from 'expo-router/unstable-native-tabs'
import { useTheme } from '@/theme'

/**
 * System tab bar: native Liquid Glass on iOS 26 (shrinks while scrolling),
 * the system material bar on older iOS, Material 3 on Android.
 */
export default function TabLayout() {
  const { colors } = useTheme()
  // Android's Material bar follows the system theme, not the in-app choice,
  // so colour it from tokens. iOS keeps the native glass (a backgroundColor
  // there would replace the material with a flat fill).
  const android = Platform.OS === 'android'

  return (
    <NativeTabs
      minimizeBehavior="onScrollDown"
      tintColor={colors.accent}
      iconColor={colors.ink3}
      labelStyle={{ fontFamily: 'Cairo', fontSize: 11, fontWeight: '600' }}
      backgroundColor={android ? colors.surface : undefined}
      indicatorColor={android ? colors.brandSoft : undefined}
      rippleColor={android ? colors.brandSoft : undefined}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={{ default: 'safari', selected: 'safari.fill' }} md="explore" />
        <NativeTabs.Trigger.Label>اكتشف</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="map">
        <NativeTabs.Trigger.Icon sf={{ default: 'map', selected: 'map.fill' }} md="map" />
        <NativeTabs.Trigger.Label>الخريطة</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="reels">
        <NativeTabs.Trigger.Icon sf={{ default: 'play.rectangle', selected: 'play.rectangle.fill' }} md="movie" />
        <NativeTabs.Trigger.Label>ريلز</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="saved">
        <NativeTabs.Trigger.Icon sf={{ default: 'bookmark', selected: 'bookmark.fill' }} md="bookmark" />
        <NativeTabs.Trigger.Label>المحفوظات</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} md="person" />
        <NativeTabs.Trigger.Label>حسابي</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  )
}
