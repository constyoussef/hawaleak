import type { ExpoConfig, ConfigContext } from 'expo/config'

const APP_VERSION = '0.1.0'

// P4.0 inert scaffold: no EAS project, no OTA url, no permissions. Location,
// camera and notifications arrive with P8 so no store review question is
// triggered early. Icon and splash are copies of the Consumer app's, to be
// replaced before any store build.
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Hawaleak Delivery',
  slug: 'hawaleak-delivery',
  version: APP_VERSION,
  runtimeVersion: APP_VERSION,
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  scheme: 'hawaleak-delivery',
  platforms: ['android', 'ios'],
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.hawaleak.rider',
    infoPlist: {
      // Arabic-only: iOS lays the whole app out right-to-left.
      CFBundleDevelopmentRegion: 'ar',
      CFBundleLocalizations: ['ar'],
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: 'com.hawaleak.rider',
    permissions: [],
    adaptiveIcon: {
      foregroundImage: './assets/icon.png',
      backgroundColor: '#171725',
    },
  },
  extra: {
    supportsRTL: true,
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        image: './assets/splash.png',
        resizeMode: 'contain',
        backgroundColor: '#171725',
      },
    ],
  ],
})
