import type { Metadata, Viewport } from "next"
import { notFound } from "next/navigation"
import { IBM_Plex_Sans_Arabic } from "next/font/google"
import { LOCALES, SITE_URL, isLocale, landingMessages } from "@/lib/landing"
import "../globals.css"

const plex = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-plex",
})

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }))
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF8F5" },
    { media: "(prefers-color-scheme: dark)", color: "#0F0E0D" },
  ],
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const t = landingMessages(locale).meta
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t.title, template: `%s — ${locale === "ar" ? "حواليك" : "Hawaleak"}` },
    description: t.description,
    alternates: { canonical: `/${locale}`, languages: { ar: "/ar", en: "/en" } },
    openGraph: {
      type: "website",
      siteName: locale === "ar" ? "حواليك" : "Hawaleak",
      title: t.title,
      description: t.description,
      locale: locale === "ar" ? "ar_EG" : "en_US",
      url: `/${locale}`,
    },
    twitter: { card: "summary", title: t.title, description: t.description },
  }
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const dir = locale === "ar" ? "rtl" : "ltr"

  return (
    <html lang={locale} dir={dir} className={plex.variable}>
      <body className="font-sans">{children}</body>
    </html>
  )
}
