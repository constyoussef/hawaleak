import type { ExpoConfig, ConfigContext } from 'expo/config'

const APP_VERSION = '1.0.0'

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Hawaleak',
  slug: 'youssef-el-sayed',
  owner: 'constyoussef_dev',
  version: APP_VERSION,
  runtimeVersion: APP_VERSION,
  updates: {
    url: 'https://u.expo.dev/55b0af6c-3913-46bd-979e-bb22ee6cf528',
  },
  orientation: 'portrait',
  icon: './src/assets/icon.png',
  userInterfaceStyle: 'automatic',
  scheme: 'hawaleak',
  platforms: ['android', 'ios'],
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.hawaleak.app',
    infoPlist: {
      // Arabic is the default; English is opt-in (ADR-061). Declaring both
      // lets iOS switch keyboards, share sheets and system dialogs per locale.
      CFBundleDevelopmentRegion: 'ar',
      CFBundleLocalizations: ['ar', 'en'],
      // Only HTTPS and the Keychain (Apple's own encryption, exempt): skips
      // App Store Connect's export-compliance question on every build.
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: 'com.hawaleak.app',
    adaptiveIcon: {
      foregroundImage: './src/assets/adaptive-icon.png',
      backgroundColor: '#0E0816',
    },
  },
  extra: {
    supportsRTL: true,
    // Store buttons on the update-required screen (M1.1). Ships over OTA.
    // Closed beta: TestFlight on iOS; switch to the App Store URL at launch.
    updateUrls: {
      ios: 'itms-beta://',
      android: 'https://play.google.com/store/apps/details?id=com.hawaleak.app',
    },
    eas: {
      projectId: '55b0af6c-3913-46bd-979e-bb22ee6cf528',
    },
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    [
      'expo-image-picker',
      {
        cameraPermission: 'حواليك بيستخدم الكاميرا لتصوير واجهة المكان وأنت بتضيفه.',
        photosPermission: 'حواليك بيستخدم صورك لاختيار صورة واجهة المكان.',
      },
    ],
    [
      'expo-splash-screen',
      {
        image: './src/assets/splash.png',
        resizeMode: 'contain',
        // The logo sits on a padded square canvas, so 320 shows it about 160
        // wide and keeps it inside Android 12's round splash mask.
        imageWidth: 320,
        backgroundColor: '#0E0816',
        dark: {
          image: './src/assets/splash.png',
          backgroundColor: '#0E0816',
        },
      },
    ],
  ],
})
