import type { ComponentType } from 'react'
import { PlaceType } from '@hawaleak/types'
import { BarbershopForm } from './BarbershopForm'
import { CafeForm } from './CafeForm'
import { ClinicForm } from './ClinicForm'
import { GymForm } from './GymForm'
import { PharmacyForm } from './PharmacyForm'
import { RestaurantForm } from './RestaurantForm'

export interface PlaceFormProps {
  defaultValues?: Record<string, unknown>
  onSubmit: (data: Record<string, unknown>) => Promise<void>
  isLoading?: boolean
  isEditing?: boolean
}

export const PLACE_FORMS = {
  [PlaceType.RESTAURANT]: RestaurantForm,
  [PlaceType.CAFE]: CafeForm,
  [PlaceType.PHARMACY]: PharmacyForm,
  [PlaceType.CLINIC]: ClinicForm,
  [PlaceType.BARBERSHOP]: BarbershopForm,
  [PlaceType.GYM]: GymForm,
} as unknown as Record<PlaceType, ComponentType<PlaceFormProps>>

export function isPlaceType(value: unknown): value is PlaceType {
  return typeof value === 'string' && value in PLACE_FORMS
}
