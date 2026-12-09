import { notFound, permanentRedirect } from "next/navigation"
import { isLocale } from "@/lib/landing"

// "About" is a section of the home page; keep the URL working.
export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  permanentRedirect(`/${locale}#about`)
}
