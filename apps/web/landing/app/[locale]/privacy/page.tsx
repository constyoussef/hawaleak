import type { Metadata } from "next"
import { notFound } from "next/navigation"
import ar from "../../../messages/ar.json"
import en from "../../../messages/en.json"

const SECTIONS = ["location", "consumers", "owners", "staff", "public", "photos", "hosting", "contact"] as const

// Messages are read directly (not via next-intl's getTranslations) because the
// next-intl plugin is not picked up under Turbopack in dev.
const MESSAGES = { en: en.privacy, ar: ar.privacy } as const

function messagesFor(locale: string) {
  return locale === "ar" || locale === "en" ? MESSAGES[locale] : null
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = messagesFor(locale)
  if (!t) return {}
  return { title: t.metaTitle, description: t.metaDescription }
}

export default async function PrivacyPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = messagesFor(locale)
  if (!t) notFound()

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "32px 16px", lineHeight: 1.7 }}>
      <h1>{t.title}</h1>
      <p>{t.updated}</p>
      <p>{t.intro}</p>
      {SECTIONS.map((key) => (
        <section key={key}>
          <h2>{t.sections[key].title}</h2>
          <p>{t.sections[key].body}</p>
        </section>
      ))}
    </main>
  )
}
