"use client"

import { useState } from "react"
import { Search } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, useToast } from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import { createTask, searchPlaces, type DeliveryErrorCode } from "@/lib/actions/delivery"
import { InlineAlert } from "../ui/InlineAlert"

type PlaceHit = { id: string; name: string; nameAr: string | null }

/**
 * Test task: pickup = a place (the staff place search), drop-off = a label
 * and a point. There is no map component in the admin yet, so the point is
 * typed as latitude/longitude. No recipient name or phone is collected.
 */
export function CreateTaskForm() {
  const t = useTranslations("delivery.create")
  const locale = useLocale()
  const toast = useToast()
  const router = useRouter()
  const [term, setTerm] = useState("")
  const [hits, setHits] = useState<PlaceHit[] | null>(null)
  const [place, setPlace] = useState<PlaceHit | null>(null)
  const [label, setLabel] = useState("")
  const [lat, setLat] = useState("")
  const [lng, setLng] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<DeliveryErrorCode | null>(null)

  const name = (p: PlaceHit) => (locale === "ar" && p.nameAr ? p.nameAr : p.name)
  const latN = Number(lat)
  const lngN = Number(lng)
  const pointOk = lat.trim() !== "" && lng.trim() !== "" && latN >= -90 && latN <= 90 && lngN >= -180 && lngN <= 180

  const search = async () => setHits(await searchPlaces(term))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!place || !pointOk) return
    setBusy(true)
    setError(null)
    const res = await createTask({ pickupPlaceId: place.id, dropoffLabel: label.trim(), dropoffLat: latN, dropoffLng: lngN })
    setBusy(false)
    if (!res.ok) return setError(res.code)
    toast({ title: t("created"), tone: "success" })
    setPlace(null); setHits(null); setTerm(""); setLabel(""); setLat(""); setLng("")
    router.push(`/delivery/${res.data.id}`)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("title")}</CardTitle>
        <CardDescription>{t("noRecipient")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <Field label={t("pickup")} required>
            {place ? (
              <p className="flex items-center gap-3 text-sm">
                <span className="font-medium text-ink">{name(place)}</span>
                <Button type="button" size="sm" variant="plain" onClick={() => setPlace(null)}>{t("changePlace")}</Button>
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <Input
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void search() } }}
                    placeholder={t("searchPlaceholder")}
                  />
                  <Button type="button" variant="secondary" onClick={search}>
                    <Search aria-hidden />
                    {t("search")}
                  </Button>
                </div>
                {hits && hits.length === 0 && <p className="text-sm text-ink-2">{t("noPlaces")}</p>}
                {hits && hits.length > 0 && (
                  <ul className="divide-y divide-separator rounded-md border border-separator">
                    {hits.map((h) => (
                      <li key={h.id}>
                        <button type="button" className="w-full px-3 py-2 text-start text-sm hover:bg-surface-2" onClick={() => setPlace(h)}>{name(h)}</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Field>
          <Field label={t("label")} helper={t("labelHelp")} required>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} required minLength={2} maxLength={120} />
          </Field>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label={t("lat")} required>
              <Input value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" required ltr />
            </Field>
            <Field label={t("lng")} required>
              <Input value={lng} onChange={(e) => setLng(e.target.value)} inputMode="decimal" required ltr />
            </Field>
          </div>
          <p className="text-sm text-ink-2">{t("mapNote")}</p>
          {error && <InlineAlert>{t(`errors.${error}`)}</InlineAlert>}
          <Button type="submit" loading={busy} disabled={!place || !pointOk || label.trim().length < 2}>{t("submit")}</Button>
        </form>
      </CardContent>
    </Card>
  )
}
