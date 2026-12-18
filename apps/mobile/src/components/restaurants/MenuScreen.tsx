import { useState, type ReactNode } from 'react'
import { Image, Linking, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useRouter } from 'expo-router'
import { useLocale } from '@hawaleak/i18n'
import type { PublicPlace } from '@hawaleak/types'
import { Button, EmptyState, ErrorState, IconButton, Skeleton, Text } from '@/components/ui'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { usePlace } from '@/hooks/usePlaces'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { displayName, statusHeadline } from '@/lib/format'
import { isImageUrl } from '@/lib/media'
import { useRestaurantsStrings } from '@/i18n/restaurants'
import { radius, space, useThemedStyles, type Theme } from '@/theme'
import { MenuViewer } from './MenuViewer'

/** Photo shape until the image reports its own (menus are usually portrait). */
const DEFAULT_ASPECT = 0.75

/** Loads the place, then draws its menu; loading, error and "no menu" keep the screen's top bar. */
export function MenuScreen({ id }: { id: string }) {
  const { data: place, isLoading, isError, refetch } = usePlace(id)
  if (!place) return <Frame subtitle={null}>{isLoading ? <MenuSkeleton /> : isError ? <ErrorState onRetry={refetch} /> : <Unavailable />}</Frame>
  return <Menu place={place} />
}

function Menu({ place }: { place: PublicPlace }) {
  const styles = useThemedStyles(makeStyles)
  const t = useRestaurantsStrings()
  const { width } = useWindowDimensions()
  const { headline } = statusHeadline(place.openStatus)
  const name = displayName(place)
  const subtitle = [name, place.openStatus ? headline : null].filter(Boolean).join(' · ')
  const menuUrl = place.menuUrl
  const image = isImageUrl(menuUrl)
  const [viewing, setViewing] = useState(false)
  const [aspect, setAspect] = useState(DEFAULT_ASPECT)
  const whatsappNumber = place.whatsapp || place.phone

  return (
    <Frame
      subtitle={subtitle}
      bottom={
        place.phone || whatsappNumber ? (
          <View testID="menu-bottom-bar" style={styles.bar}>
            {place.phone ? (
              <Button
                label={t.callAndOrder}
                icon="call"
                size="lg"
                style={styles.flex}
                accessibilityLabel={t.callPlaceA11y({ name })}
                onPress={() => callPlace(place.phone!, place.id)}
              />
            ) : null}
            {whatsappNumber ? (
              <Button
                label={t.whatsapp}
                icon="logo-whatsapp"
                size="lg"
                variant="secondary"
                style={place.phone ? undefined : styles.flex}
                onPress={() => whatsappPlace(whatsappNumber, place.id)}
              />
            ) : null}
          </View>
        ) : null
      }
    >
      {/*
        Extension point (ADR-059 menu catalogue, not built yet): when a place
        has itemised sections and items, render them HERE, above or instead of
        the photo below. Today the menu is only `menuUrl`: a photo or a link.
      */}
      {menuUrl && image ? (
        <ScrollView contentContainerStyle={styles.photoPad} showsVerticalScrollIndicator={false}>
          <Pressable
            testID="menu-photo"
            accessibilityRole="button"
            accessibilityLabel={t.menuImageA11y}
            accessibilityHint={t.tapToZoom}
            onPress={() => setViewing(true)}
          >
            <Image
              source={{ uri: menuUrl }}
              resizeMode="contain"
              onLoad={(e) => {
                const { width: w, height: h } = e.nativeEvent.source
                if (w > 0 && h > 0) setAspect(w / h)
              }}
              style={{ width: width - space.lg * 2, aspectRatio: aspect, borderRadius: radius.md }}
            />
          </Pressable>
          <Text variant="caption" color="ink2" style={styles.hint}>
            {t.tapToZoom}
          </Text>
          <MenuViewer visible={viewing} uri={menuUrl} onClose={() => setViewing(false)} />
        </ScrollView>
      ) : menuUrl ? (
        <View testID="menu-link" style={styles.linkPad}>
          <Text variant="body" color="ink2" style={styles.center}>
            {t.menuLinkNote}
          </Text>
          <Button
            label={t.openMenu}
            icon="open-outline"
            size="lg"
            onPress={() => Linking.openURL(menuUrl)}
          />
        </View>
      ) : (
        <Unavailable />
      )}
    </Frame>
  )
}

function Unavailable() {
  const t = useRestaurantsStrings()
  return <EmptyState title={t.menuUnavailable} icon="restaurant-outline" />
}

function MenuSkeleton() {
  const styles = useThemedStyles(makeStyles)
  return (
    <View testID="menu-skeleton" style={styles.photoPad}>
      <Skeleton height={420} radius={radius.md} />
    </View>
  )
}

/** Top bar (back, «المنيو», subtitle), the body, and an optional fixed bottom bar. */
function Frame({
  children,
  subtitle,
  bottom,
}: {
  subtitle: string | null
  children: ReactNode
  bottom?: ReactNode
}) {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { isRTL } = useLocale()
  const t = useRestaurantsStrings()
  return (
    <View style={styles.screen}>
      <ScreenSafeArea>
        <View testID="menu-top-bar" style={styles.top}>
          <IconButton
            icon={isRTL ? 'chevron-forward' : 'chevron-back'}
            iconSize={24}
            accessibilityLabel={t.back}
            onPress={() => router.back()}
          />
          <View style={styles.titleBlock}>
            <Text variant="largeHeading" accessibilityRole="header">
              {t.menu}
            </Text>
            {subtitle ? (
              <Text variant="caption" color="ink2" numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={styles.flex}>{children}</View>
        {bottom}
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    flex: { flex: 1 },
    top: {
      alignItems: 'flex-start',
      gap: space.xs,
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
    },
    titleBlock: { alignSelf: 'stretch' },
    photoPad: { padding: space.lg, gap: space.sm },
    hint: { textAlign: 'center' },
    linkPad: { padding: space.lg, gap: space.lg, justifyContent: 'center', flex: 1 },
    center: { textAlign: 'center' },
    bar: {
      flexDirection: 'row',
      gap: space.sm,
      padding: space.lg,
      backgroundColor: t.colors.surface,
      borderTopWidth: 1,
      borderTopColor: t.colors.separator,
    },
  })
