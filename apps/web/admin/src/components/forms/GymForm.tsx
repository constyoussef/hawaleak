"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { PlaceType } from "@hawaleak/types"
import { gymSchema, type GymFormData } from "@/lib/validations/gym.schema"
import { PlaceFormShell } from "./PlaceFormShell"
import { CheckboxField, CheckboxGroupField, ChoiceField } from "./fields"
import type { PlaceFormProps } from "./formMap"

export function GymForm({ defaultValues, onSubmit, isLoading }: PlaceFormProps) {
  const form = useForm<GymFormData>({
    // zod's input/output types differ (defaults); the resolver yields output.
    resolver: zodResolver(gymSchema) as never,
    defaultValues: {
      type: PlaceType.GYM,
      activities: [],
      subscriptionSystems: [],
      hasPersonalTrainer: false,
      hasPool: false,
      hasSauna: false,
      hasLockers: false,
      hasCafeteria: false,
      hasParking: false,
      ...(defaultValues as Partial<GymFormData>),
    },
  })

  return (
    <PlaceFormShell form={form} type={PlaceType.GYM} onSubmit={onSubmit} isLoading={isLoading}>
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ChoiceField name="gymType" group="gymType" />
          <ChoiceField name="monthlyPriceRange" group="monthlyPriceRange" />
        </div>
        <CheckboxGroupField name="activities" group="activities" />
        <CheckboxGroupField name="subscriptionSystems" group="subscriptionSystems" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <CheckboxField name="hasPersonalTrainer" />
          <CheckboxField name="hasPool" />
          <CheckboxField name="hasSauna" />
          <CheckboxField name="hasLockers" />
          <CheckboxField name="hasCafeteria" />
          <CheckboxField name="hasParking" />
        </div>
      </div>
    </PlaceFormShell>
  )
}
