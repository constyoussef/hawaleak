import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  transpilePackages: ["@hawaleak/types", "@hawaleak/ui", "@hawaleak/utils"],
  turbopack: {
    resolveAlias: {
      "next-intl/config": "./src/i18n/request.ts",
    },
  },
}

export default nextConfig
