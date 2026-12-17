import type { ExpoConfig, ConfigContext } from 'expo/config'

const APP_VERSION = '0.2.0'

// P4.0 scaffold: no permissions. Location, camera and notifications arrive
// with P8 so no store review question is triggered early. The EAS project
// and EAS Update exist for internal TestFlight builds only
// (founder, 2026-12-11). The icon is the Delivery app's own (founder,
// 2026-12-12); its splash is the same logo on the night canvas.
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  owner: 'constyoussef_dev',
  name: 'Hawaleak Delivery',
  slug: 'hawaleak-delivery',
  version: APP_VERSION,
  runtimeVersion: APP_VERSION,
  updates: {
    url: 'https://u.expo.dev/60cb2f8f-1b6a-4629-aef4-cb01a6523938',
  },
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  scheme: 'hawaleak-delivery',
  platforms: ['android', 'ios'],
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.hawaleak.rider',
    infoPlist: {
      // Arabic is the default; English is opt-in (ADR-061).
      CFBundleDevelopmentRegion: 'ar',
      CFBundleLocalizations: ['ar', 'en'],
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: 'com.hawaleak.rider',
    permissions: [],
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#060E1F',
    },
  },
  extra: {
    supportsRTL: true,
    eas: {
      projectId: '60cb2f8f-1b6a-4629-aef4-cb01a6523938',
    },
  },
  plugins: [
    'expo-router',
    '@hawaleak/i18n/expo-rtl-plugin',
    [
      'expo-splash-screen',
      {
        image: './assets/splash.png',
        resizeMode: 'contain',
        // The logo sits on a padded square canvas, so 320 shows it about 160
        // wide and keeps it inside Android 12's round splash mask.
        imageWidth: 320,
        backgroundColor: '#060E1F',
        dark: {
          image: './assets/splash.png',
          backgroundColor: '#060E1F',
        },
      },
    ],
  ],
})
