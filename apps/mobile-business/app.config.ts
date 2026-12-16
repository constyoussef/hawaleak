import type { ExpoConfig, ConfigContext } from 'expo/config'

const APP_VERSION = '0.1.0'

// P4.0 shell: no permission strings yet (camera / photos arrive with the
// feature that needs them). The EAS project and EAS Update exist for internal
// TestFlight builds only (founder, 2026-12-11).
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  owner: 'constyoussef_dev',
  name: 'Hawaleak Business',
  slug: 'hawaleak-business',
  version: APP_VERSION,
  runtimeVersion: APP_VERSION,
  updates: {
    url: 'https://u.expo.dev/84aa7059-168c-418c-b833-744c7df155bc',
  },
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  scheme: 'hawaleak-business',
  platforms: ['android', 'ios'],
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.hawaleak.business',
    infoPlist: {
      // Arabic is the default; English is opt-in (ADR-061).
      CFBundleDevelopmentRegion: 'ar',
      CFBundleLocalizations: ['ar', 'en'],
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: 'com.hawaleak.business',
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#020517',
    },
  },
  extra: {
    supportsRTL: true,
    eas: {
      projectId: '84aa7059-168c-418c-b833-744c7df155bc',
    },
  },
  plugins: [
    'expo-router',
    'expo-font',
    '@hawaleak/i18n/expo-rtl-plugin',
    [
      'expo-image-picker',
      {
        cameraPermission: 'حواليك بيزنس بيستخدم الكاميرا لتصوير صور فرعك.',
        photosPermission: 'حواليك بيزنس بيستخدم صورك لاختيار صور فرعك.',
      },
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/splash.png',
        resizeMode: 'contain',
        // The logo sits on a padded square canvas, so 320 shows it about 160
        // wide and keeps it inside Android 12's round splash mask.
        imageWidth: 320,
        backgroundColor: '#020517',
        dark: {
          image: './assets/splash.png',
          backgroundColor: '#020517',
        },
      },
    ],
  ],
})
