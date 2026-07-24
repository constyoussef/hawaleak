import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Hawaleak — Place Discovery Platform",
  description: "Real-time crowd status and place discovery",
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const dir = locale === "ar" ? "rtl" : "ltr"

  return (
    <html lang={locale} dir={dir}>
      <body>{children}</body>
    </html>
  )
}
