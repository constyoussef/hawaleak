"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { PlaceType } from "@hawaleak/types"
import { pharmacySchema, type PharmacyFormData } from "@/lib/validations/pharmacy.schema"
import { PlaceFormShell } from "./PlaceFormShell"
import { CheckboxField, TextField } from "./fields"
import type { PlaceFormProps } from "./formMap"

export function PharmacyForm({ defaultValues, onSubmit, isLoading }: PlaceFormProps) {
  const form = useForm<PharmacyFormData>({
    // zod's input/output types differ (defaults); the resolver yields output.
    resolver: zodResolver(pharmacySchema) as never,
    defaultValues: {
      type: PlaceType.PHARMACY,
      isOpen24Hours: false,
      hasBloodPressure: false,
      hasBloodSugar: false,
      hasLabTests: false,
      hasCosmeticsSection: false,
      acceptsInsurance: false,
      ...(defaultValues as Partial<PharmacyFormData>),
    },
  })

  return (
    <PlaceFormShell form={form} type={PlaceType.PHARMACY} onSubmit={onSubmit} isLoading={isLoading}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <TextField name="pharmacistName" placeholder />
        <TextField name="insuranceTypes" placeholder />
        <div className="space-y-3 pt-2">
          <CheckboxField name="isOpen24Hours" />
          <CheckboxField name="hasBloodPressure" />
          <CheckboxField name="hasBloodSugar" />
          <CheckboxField name="hasLabTests" />
        </div>
        <div className="space-y-3 pt-2">
          <CheckboxField name="hasCosmeticsSection" />
          <CheckboxField name="acceptsInsurance" />
        </div>
      </div>
    </PlaceFormShell>
  )
}
