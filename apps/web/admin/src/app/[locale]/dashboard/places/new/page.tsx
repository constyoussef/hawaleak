'use client'

import { use, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { PlaceType } from '@hawaleak/types'
import { PlaceTypeSelector } from '@/components/forms/PlaceTypeSelector'
import { RestaurantForm } from '@/components/forms/RestaurantForm'
import { CafeForm } from '@/components/forms/CafeForm'
import { PharmacyForm } from '@/components/forms/PharmacyForm'
import { ClinicForm } from '@/components/forms/ClinicForm'
import { BarbershopForm } from '@/components/forms/BarbershopForm'
import { GymForm } from '@/components/forms/GymForm'
import { createPlace } from '@/lib/actions/places'
import { ArrowRight } from 'lucide-react'

const formMap: Record<string, React.ComponentType<any>> = {
  [PlaceType.RESTAURANT]: RestaurantForm,
  [PlaceType.CAFE]: CafeForm,
  [PlaceType.PHARMACY]: PharmacyForm,
  [PlaceType.CLINIC]: ClinicForm,
  [PlaceType.BARBERSHOP]: BarbershopForm,
  [PlaceType.GYM]: GymForm,
}

export default function NewPlacePage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>
}) {
  const resolvedSearchParams = use(searchParams)
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)

  const selectedType = resolvedSearchParams.type as PlaceType | undefined

  if (!selectedType || !formMap[selectedType]) {
    return <PlaceTypeSelector />
  }

  const FormComponent = formMap[selectedType]

  const handleSubmit = async (data: any) => {
    setIsLoading(true)
    try {
      await createPlace(data)
      router.push('/dashboard/places')
    } catch (err: any) {
      alert(err.message || 'حدث خطأ أثناء حفظ المكان')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="space-y-6 dir-rtl" dir="rtl">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div>
          <h2 className="text-xl font-bold text-foreground">إضافة مكان جديد</h2>
          <p className="text-sm text-muted-foreground">
            قم بملء البيانات المطلوبة لإدخال المكان في النظام
          </p>
        </div>
        <Link
          href="/dashboard/places/new"
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-card text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowRight size={14} />
          <span>تغيير نوع المكان</span>
        </Link>
      </div>

      <FormComponent onSubmit={handleSubmit} isLoading={isLoading} />
    </div>
  )
}
