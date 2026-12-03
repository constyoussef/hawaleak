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
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  scheme: 'hawaleak',
  platforms: ['android', 'ios'],
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.hawaleak.app',
    infoPlist: {
      // Arabic-only: iOS then lays out the whole app (text alignment, inputs,
      // system UI) right-to-left even on an English device.
      CFBundleDevelopmentRegion: 'ar',
      CFBundleLocalizations: ['ar'],
      // Only HTTPS and the Keychain (Apple's own encryption, exempt): skips
      // App Store Connect's export-compliance question on every build.
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: 'com.hawaleak.app',
    adaptiveIcon: {
      foregroundImage: './assets/icon.png',
      backgroundColor: '#181A2C',
    },
  },
  extra: {
    supportsRTL: true,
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
        image: './assets/splash.png',
        resizeMode: 'contain',
        backgroundColor: '#181A2C',
      },
    ],
  ],
})
