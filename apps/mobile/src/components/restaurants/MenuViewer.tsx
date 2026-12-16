import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, Text } from '@/components/ui'
import { EMBER, ThemeProvider, space, radius, useMotion, useTheme, useThemedStyles, type Theme } from '@/theme'
import { Glass } from '@/components/worlds/shared/Glass'
import { useRestaurantsStrings } from '@/i18n/restaurants'
import { FILL } from '@/theme/gradients'

export interface MenuViewerProps {
  visible: boolean
  /** The menu photo. */
  uri: string
  onClose: () => void
}

/** The zoom button toggles between fit and this. */
export const MENU_ZOOM = 2.5

/**
 * The menu photo, full screen and always dark: the whole image contained,
 * pinch-zoom on iOS (ScrollView `maximumZoomScale`), and a zoom button that
 * toggles 1x / 2.5x. At 2.5x the page scrolls both ways, so Android (where a
 * ScrollView does not pinch) can read the prices too. Android back closes.
 */
export function MenuViewer({ visible, uri, onClose }: MenuViewerProps) {
  const { reduced } = useMotion()
  return (
    <Modal
      visible={visible}
      animationType={reduced ? 'none' : 'fade'}
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <ThemeProvider theme={EMBER}>
        <Viewer uri={uri} onClose={onClose} />
      </ThemeProvider>
    </Modal>
  )
}

type Load = 'loading' | 'ready' | 'error'

function Viewer({ uri, onClose }: { uri: string; onClose: () => void }) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const t = useRestaurantsStrings()
  const [load, setLoad] = useState<Load>('loading')
  const [zoomed, setZoomed] = useState(false)
  // Changing the key reloads the image (retry).
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    setLoad('loading')
    setZoomed(false)
  }, [uri])

  const scale = zoomed ? MENU_ZOOM : 1
  const retry = () => {
    setLoad('loading')
    setAttempt((n) => n + 1)
  }

  return (
    <View testID="menu-viewer" style={styles.root}>
      {load !== 'error' ? (
        <ScrollView
          maximumZoomScale={4}
          minimumZoomScale={1}
          bouncesZoom
          showsVerticalScrollIndicator={zoomed}
          style={styles.fill}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={zoomed}>
            <Image
              key={attempt}
              testID="menu-image"
              source={{ uri }}
              resizeMode="contain"
              onLoad={() => setLoad('ready')}
              onError={() => setLoad('error')}
              accessibilityLabel={t.menuImageA11y}
              style={{ width: width * scale, height: height * scale }}
            />
          </ScrollView>
        </ScrollView>
      ) : null}

      {load === 'loading' ? (
        <View pointerEvents="none" style={styles.center}>
          <ActivityIndicator testID="menu-spinner" size="large" color={colors.brandText} />
        </View>
      ) : null}

      {load === 'error' ? (
        <View accessibilityRole="alert" style={styles.center}>
          <Ionicons name="image-outline" size={40} color={colors.ink3} />
          <Text variant="heading" style={styles.centerText}>
            {t.menuLoadError}
          </Text>
          <Text variant="body" color="ink2" style={styles.centerText}>
            {t.menuLoadErrorHint}
          </Text>
          <Button label={t.retry} variant="secondary" icon="refresh" onPress={retry} />
        </View>
      ) : null}

      <View
        pointerEvents="box-none"
        style={[styles.top, { paddingTop: insets.top + space.sm }]}
      >
        <Glass
          bar
          radius={radius.pill}
          accessibilityLabel={t.close}
          onPress={onClose}
          style={styles.close}
        >
          <Ionicons name="close" size={24} color={colors.ink} />
        </Glass>
      </View>

      {load === 'ready' ? (
        <View
          pointerEvents="box-none"
          style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, space.lg) }]}
        >
          <Glass
            bar
            radius={radius.pill}
            accessibilityLabel={zoomed ? t.zoomOutMenuA11y : t.zoomInMenuA11y}
            accessibilityState={{ selected: zoomed }}
            onPress={() => setZoomed((z) => !z)}
            style={styles.zoom}
          >
            <Ionicons
              name={zoomed ? 'remove-circle-outline' : 'add-circle-outline'}
              size={22}
              color={colors.brandText}
            />
            <Text variant="label" dense>
              {zoomed ? t.zoomOut : t.zoomIn}
            </Text>
          </Glass>
        </View>
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: t.colors.canvas },
    fill: { flex: 1 },
    center: {
      ...FILL,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.md,
      padding: space.xxl,
    },
    centerText: { textAlign: 'center' },
    top: {
      position: 'absolute',
      top: 0,
      start: 0,
      end: 0,
      paddingHorizontal: space.lg,
      alignItems: 'flex-start',
    },
    close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    bottom: {
      position: 'absolute',
      bottom: 0,
      start: 0,
      end: 0,
      alignItems: 'center',
    },
    zoom: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      minHeight: 48,
      paddingHorizontal: space.xl,
    },
  })
