import type { ExpoConfig, ConfigContext } from 'expo/config'

const APP_VERSION = '0.1.0'

// P4.0 inert shell: no updates.url, no EAS projectId and no permission
// strings yet (camera / photos arrive with the feature that needs them).
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Hawaleak Business',
  slug: 'hawaleak-business',
  version: APP_VERSION,
  runtimeVersion: APP_VERSION,
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  scheme: 'hawaleak-business',
  platforms: ['android', 'ios'],
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.hawaleak.business',
    infoPlist: {
      // Arabic-only: iOS lays the whole app out right-to-left.
      CFBundleDevelopmentRegion: 'ar',
      CFBundleLocalizations: ['ar'],
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: 'com.hawaleak.business',
    adaptiveIcon: {
      foregroundImage: './assets/icon.png',
      backgroundColor: '#181A2C',
    },
  },
  extra: {
    supportsRTL: true,
  },
  plugins: [
    'expo-router',
    'expo-font',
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
