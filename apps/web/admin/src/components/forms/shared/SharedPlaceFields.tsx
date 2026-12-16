"use client"

import { useFormContext } from "react-hook-form"
import { useTranslations } from "next-intl"
import { Camera, MapPin, Phone, Settings2, Tag } from "lucide-react"
import { CrowdStatus, EntryStatus } from "@hawaleak/types"
import { PinPicker } from "../../map/PinPicker"
import { OPTIONS } from "@/lib/validations/options"
import { FormSection } from "../../ui/FormSection"
import {
  CheckboxField,
  SelectField,
  TextField,
  TextareaField,
} from "../fields"

/** Fields every place shares. Must render inside a <FormProvider>. */
export function SharedPlaceFields({
  categoryField,
  locationState,
  savedPoint,
  onPinBlockedChange,
}: {
  categoryField: React.ReactNode
  /** Edit only: read-only pin source and trust (set by the server). */
  locationState?: React.ReactNode
  /** Edit only: the saved point; a pin moved more than 200 m from it needs a confirm. */
  savedPoint?: { lat: number; lng: number } | null
  /** True while a big move is waiting for its confirm (the form disables save). */
  onPinBlockedChange?: (blocked: boolean) => void
}) {
  const t = useTranslations("forms")
  const tStatus = useTranslations("status")
  const { watch, setValue } = useFormContext()

  const lat = watch("lat")
  const lng = watch("lng")
  const coverImage = watch("coverImage")

  return (
    <div className="space-y-4">
      <FormSection title={t("sections.basic")} icon={<Tag />}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TextField name="name" required placeholder dir="ltr" />
          <TextField name="nameAr" placeholder dir="rtl" />
          {categoryField}
          <SelectField
            name="entryStatus"
            options={Object.values(EntryStatus).map((s) => ({ value: s, label: tStatus(s) }))}
          />
        </div>
      </FormSection>

      <FormSection title={t("sections.location")} icon={<MapPin />}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TextField name="address" placeholder dir="ltr" />
          <TextField name="addressAr" placeholder dir="rtl" />
          <TextField name="streetAr" placeholder dir="rtl" />
          <TextField name="street" placeholder dir="ltr" />
          <TextField name="buildingNumber" placeholder />
          <TextField name="landmarkAr" placeholder dir="rtl" />
          <TextField name="landmark" placeholder dir="ltr" />
          <TextareaField name="accessNotesAr" rows={2} placeholder />
          <TextareaField name="accessNotes" rows={2} placeholder />
          <TextField name="district" placeholder />
          <div className="grid grid-cols-2 gap-3">
            <TextField name="lat" type="number" required />
            <TextField name="lng" type="number" required />
          </div>
        </div>

        {locationState}

        <div className="mt-4">
          <PinPicker
            hideFields
            lat={Number.isFinite(lat) ? String(lat) : ""}
            lng={Number.isFinite(lng) ? String(lng) : ""}
            onChange={(p) => {
              // The number fields above are the form's own; the map writes to them.
              setValue("lat", Number(p.lat), { shouldDirty: true, shouldValidate: true })
              setValue("lng", Number(p.lng), { shouldDirty: true, shouldValidate: true })
            }}
            savedPoint={savedPoint}
            onBlockedChange={onPinBlockedChange}
          />
        </div>
      </FormSection>

      <FormSection title={t("sections.contact")} icon={<Phone />}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TextField name="phone" type="tel" placeholder />
          <TextField name="whatsapp" type="tel" placeholder />
          <TextField name="instagram" type="url" placeholder />
          <TextField name="facebook" type="url" placeholder />
        </div>
      </FormSection>

      <FormSection title={t("sections.operations")} icon={<Settings2 />}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TextareaField name="offerings" rows={2} placeholder hint />
          <TextareaField name="openHours" placeholder />
          <SelectField
            name="closingDay"
            emptyLabel={t("noClosingDay")}
            options={Object.entries(OPTIONS.closingDay).map(([key, value]) => ({
              value,
              label: t(`options.closingDay.${key}` as Parameters<typeof t>[0]),
            }))}
          />
          <TextField name="wifiSsid" placeholder dir="ltr" hint />
          <SelectField
            name="crowdStatus"
            options={Object.values(CrowdStatus).map((s) => ({ value: s, label: t(`options.crowdStatus.${s}`) }))}
          />
          <TextField name="menuUrl" type="url" placeholder />
          <div className="space-y-0.5 self-end">
            <CheckboxField name="acceptsCards" />
            <CheckboxField name="hasDelivery" />
          </div>
        </div>
      </FormSection>

      <FormSection title={t("sections.media")} icon={<Camera />}>
        <div className="space-y-4">
          <TextField name="coverImage" type="url" placeholder />
          {coverImage && (
            <div className="h-40 w-full max-w-sm overflow-hidden rounded-md border border-separator bg-surface-2">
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
