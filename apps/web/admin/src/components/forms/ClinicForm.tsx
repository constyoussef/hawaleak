"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { PlaceType } from "@hawaleak/types"
import { clinicSchema, type ClinicFormData } from "@/lib/validations/clinic.schema"
import { PlaceFormShell } from "./PlaceFormShell"
import { CheckboxField, ChoiceField, TextField } from "./fields"
import type { PlaceFormProps } from "./formMap"

export function ClinicForm({ defaultValues, onSubmit, isLoading }: PlaceFormProps) {
  const form = useForm<ClinicFormData>({
    // zod's input/output types differ (defaults); the resolver yields output.
    resolver: zodResolver(clinicSchema) as never,
    defaultValues: {
      type: PlaceType.CLINIC,
      hasOnlineBooking: false,
      acceptsClinicInsurance: false,
      hasMultipleDoctors: false,
      ...(defaultValues as Partial<ClinicFormData>),
    },
  })

  return (
    <PlaceFormShell form={form} type={PlaceType.CLINIC} onSubmit={onSubmit} isLoading={isLoading}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ChoiceField name="specialty" group="specialty" />
        <TextField name="doctorName" placeholder />
        <ChoiceField name="doctorTitle" group="doctorTitle" />
        <TextField name="consultationFee" placeholder />
        <TextField name="attendanceDays" placeholder />
        <TextField name="clinicInsuranceTypes" placeholder />
        <div className="space-y-3 pt-2">
          <CheckboxField name="hasOnlineBooking" />
          <CheckboxField name="acceptsClinicInsurance" />
          <CheckboxField name="hasMultipleDoctors" />
        </div>
      </div>
    </PlaceFormShell>
  )
}
