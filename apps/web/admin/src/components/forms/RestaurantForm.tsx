"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { PlaceType } from "@hawaleak/types"
import { restaurantSchema, type RestaurantFormData } from "@/lib/validations/restaurant.schema"
import { PlaceFormShell } from "./PlaceFormShell"
import { CheckboxField, ChoiceField, TextField } from "./fields"
import type { PlaceFormProps } from "./formMap"

export function RestaurantForm({ defaultValues, onSubmit, isLoading }: PlaceFormProps) {
  const form = useForm<RestaurantFormData>({
    // zod's input/output types differ (defaults); the resolver yields output.
    resolver: zodResolver(restaurantSchema) as never,
    defaultValues: {
      type: PlaceType.RESTAURANT,
      hasDelivery: false,
      hasTableReservation: false,
      hasOutdoorSeating: false,
      ...(defaultValues as Partial<RestaurantFormData>),
    },
  })

  return (
    <PlaceFormShell form={form} type={PlaceType.RESTAURANT} onSubmit={onSubmit} isLoading={isLoading}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ChoiceField name="cuisineType" group="cuisineType" />
        <ChoiceField name="avgMealPrice" group="avgMealPrice" />
        <TextField name="menuUrl" type="url" placeholder />
        <div className="space-y-3 pt-2">
          <CheckboxField name="hasDelivery" />
          <CheckboxField name="hasTableReservation" />
          <CheckboxField name="hasOutdoorSeating" />
        </div>
      </div>
    </PlaceFormShell>
  )
}
