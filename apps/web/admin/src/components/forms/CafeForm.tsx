"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { PlaceType } from "@hawaleak/types"
import { cafeSchema, type CafeFormData } from "@/lib/validations/cafe.schema"
import { PlaceFormShell } from "./PlaceFormShell"
import { CheckboxField, ChoiceField } from "./fields"
import type { PlaceFormProps } from "./formMap"

export function CafeForm({ defaultValues, onSubmit, isLoading }: PlaceFormProps) {
  const form = useForm<CafeFormData>({
    // zod's input/output types differ (defaults); the resolver yields output.
    resolver: zodResolver(cafeSchema) as never,
    defaultValues: {
      type: PlaceType.CAFE,
      hasFreeWifi: false,
      suitableForWork: false,
      hasChargingSpots: false,
      hasOutdoorSeating: false,
      ...(defaultValues as Partial<CafeFormData>),
    },
  })

  return (
    <PlaceFormShell form={form} type={PlaceType.CAFE} onSubmit={onSubmit} isLoading={isLoading}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ChoiceField name="cafeType" group="cafeType" />
        <ChoiceField name="avgOrderPrice" group="avgOrderPrice" />
        <ChoiceField name="noiseLevel" group="noiseLevel" />
        <div className="space-y-3 pt-2">
          <CheckboxField name="hasFreeWifi" />
          <CheckboxField name="suitableForWork" />
          <CheckboxField name="hasChargingSpots" />
          <CheckboxField name="hasOutdoorSeating" />
        </div>
      </div>
    </PlaceFormShell>
  )
}
