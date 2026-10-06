"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { PlaceType } from "@hawaleak/types"
import { barbershopSchema, type BarbershopFormData } from "@/lib/validations/barbershop.schema"
import { PlaceFormShell } from "./PlaceFormShell"
import { CheckboxField, CheckboxGroupField, ChoiceField, TextField } from "./fields"
import type { PlaceFormProps } from "./formMap"

export function BarbershopForm({ defaultValues, onSubmit, isLoading }: PlaceFormProps) {
  const form = useForm<BarbershopFormData>({
    // zod's input/output types differ (defaults); the resolver yields output.
    resolver: zodResolver(barbershopSchema) as never,
    defaultValues: {
      type: PlaceType.BARBERSHOP,
      services: [],
      hasBooking: false,
      acceptsWalkIn: true,
      ...(defaultValues as Partial<BarbershopFormData>),
    },
  })

  return (
    <PlaceFormShell form={form} type={PlaceType.BARBERSHOP} onSubmit={onSubmit} isLoading={isLoading}>
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ChoiceField name="barbershopType" group="barbershopType" />
          <TextField name="chairCount" placeholder />
          <ChoiceField name="avgWaitTime" group="avgWaitTime" />
          <ChoiceField name="priceRange" group="priceRange" />
          <div className="space-y-3 pt-2">
            <CheckboxField name="hasBooking" />
            <CheckboxField name="acceptsWalkIn" />
          </div>
        </div>
        <CheckboxGroupField name="services" group="services" />
      </div>
    </PlaceFormShell>
  )
}
