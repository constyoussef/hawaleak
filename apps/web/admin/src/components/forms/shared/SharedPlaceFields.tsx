"use client"

import { useFormContext } from "react-hook-form"
import { useTranslations } from "next-intl"
import { CrowdStatus, EntryStatus, type PlaceType } from "@hawaleak/types"
import { OPTIONS } from "@/lib/validations/options"
import { FormSection } from "../../ui/FormSection"
import { PlaceTypeBadge } from "../../places/PlaceTypeBadge"
import {
  CheckboxField,
  SelectField,
  TextField,
  TextareaField,
} from "../fields"

/** Fields every place type shares. Must render inside a <FormProvider>. */
export function SharedPlaceFields({ type }: { type: PlaceType }) {
  const t = useTranslations("forms")
  const tStatus = useTranslations("status")
  const { watch } = useFormContext()

  const lat = watch("lat")
  const lng = watch("lng")
  const coverImage = watch("coverImage")
  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || ""

  return (
    <div className="space-y-6">
      <FormSection title={t("sections.basic")} icon="📌">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TextField name="name" required placeholder dir="ltr" />
          <TextField name="nameAr" placeholder dir="rtl" />
          <div>
            {/* Type is chosen before the form opens and can't change here. */}
            <span className="block text-sm font-medium text-foreground mb-1">{t("fields.type")}</span>
            <div className="py-2">
              <PlaceTypeBadge type={type} />
            </div>
          </div>
          <SelectField
            name="entryStatus"
            options={Object.values(EntryStatus).map((s) => ({ value: s, label: tStatus(s) }))}
          />
        </div>
      </FormSection>

      <FormSection title={t("sections.location")} icon="📍">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TextField name="address" placeholder dir="ltr" />
          <TextField name="addressAr" placeholder dir="rtl" />
          <TextField name="district" placeholder />
          <div className="grid grid-cols-2 gap-2">
            <TextField name="lat" type="number" required />
            <TextField name="lng" type="number" required />
          </div>
        </div>

        {Number.isFinite(lat) && Number.isFinite(lng) && mapboxToken && (
          <div className="mt-4 rounded-xl overflow-hidden border border-border h-48 bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element -- static Mapbox preview */}
            <img
              src={`https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/pin-s-location+ff0000(${lng},${lat})/${lng},${lat},14,0/600x250?access_token=${mapboxToken}`}
              alt={t("alt.map")}
              className="w-full h-full object-cover"
            />
          </div>
        )}
      </FormSection>

      <FormSection title={t("sections.contact")} icon="📞">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TextField name="phone" type="tel" placeholder />
          <TextField name="whatsapp" type="tel" placeholder />
          <TextField name="instagram" type="url" placeholder />
          <TextField name="facebook" type="url" placeholder />
        </div>
      </FormSection>

      <FormSection title={t("sections.operations")} icon="⚙️">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TextareaField name="offerings" rows={2} placeholder hint />
          <TextareaField name="openHours" placeholder />
          <SelectField
            name="closingDay"
            emptyLabel={t("noClosingDay")}
            options={Object.entries(OPTIONS.closingDay).map(([key, value]) => ({
              value,
              label: t(`options.closingDay.${key}`),
            }))}
          />
          <TextField name="wifiSsid" placeholder dir="ltr" hint />
          <SelectField
            name="crowdStatus"
            options={Object.values(CrowdStatus).map((s) => ({ value: s, label: t(`options.crowdStatus.${s}`) }))}
          />
          <div className="pt-4">
            <CheckboxField name="acceptsCards" />
          </div>
        </div>
      </FormSection>

      <FormSection title={t("sections.media")} icon="🖼️">
        <div className="space-y-4">
          <TextField name="coverImage" type="url" placeholder />
          {coverImage && (
            <div className="h-40 w-full max-w-sm rounded-xl overflow-hidden border border-border">
              {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary external URL preview */}
              <img src={coverImage} alt={t("alt.cover")} className="w-full h-full object-cover" />
            </div>
          )}
          <TextareaField name="notes" rows={3} placeholder />
        </div>
      </FormSection>
    </div>
  )
}
