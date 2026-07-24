import type { ExpoConfig, ConfigContext } from "expo/config"

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "Hawaleak",
  slug: "youssef-el-sayed",
  owner: "constyoussef_dev",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "dark",
  scheme: "hawaleak",
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.hawaleak.app",
  },
  android: {
    package: "com.hawaleak.app",
    adaptiveIcon: {
      foregroundImage: "./assets/icon.png",
      backgroundColor: "#181A2C",
    },
  },
  extra: {
    eas: {
      projectId: "55b0af6c-3913-46bd-979e-bb22ee6cf528",
    },
  },
  plugins: [
    "expo-router",
    [
      "expo-splash-screen",
      {
        image: "./assets/splash.png",
        resizeMode: "contain",
        backgroundColor: "#181A2C",
      },
    ],
    [
      "@rnmapbox/maps",
      {
        RNMapboxMapsDownloadToken: process.env.EXPO_PUBLIC_MAPBOX_TOKEN,
      },
    ],
  ],
})
