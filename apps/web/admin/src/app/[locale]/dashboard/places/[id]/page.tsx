'use client'

import { use, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { PlaceType } from '@hawaleak/types'
import { RestaurantForm } from '@/components/forms/RestaurantForm'
import { CafeForm } from '@/components/forms/CafeForm'
import { PharmacyForm } from '@/components/forms/PharmacyForm'
import { ClinicForm } from '@/components/forms/ClinicForm'
import { BarbershopForm } from '@/components/forms/BarbershopForm'
import { GymForm } from '@/components/forms/GymForm'
import { updatePlace, deletePlace } from '@/lib/actions/places'
import { ArrowRight, Trash2 } from 'lucide-react'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'

const formMap: Record<string, React.ComponentType<any>> = {
  [PlaceType.RESTAURANT]: RestaurantForm,
  [PlaceType.CAFE]: CafeForm,
  [PlaceType.PHARMACY]: PharmacyForm,
  [PlaceType.CLINIC]: ClinicForm,
  [PlaceType.BARBERSHOP]: BarbershopForm,
  [PlaceType.GYM]: GymForm,
}

export default function EditPlacePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = use(params)
  const router = useRouter()
  const [place, setPlace] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    fetch(`${API_URL}/places/${id}`)
      .then((res) => res.json())
      .then((data) => {
        // Parse services / activities / subscriptionSystems JSON if strings
        if (typeof data.services === 'string') {
          try {
            data.services = JSON.parse(data.services)
          } catch {}
        }
        if (typeof data.activities === 'string') {
          try {
            data.activities = JSON.parse(data.activities)
          } catch {}
        }
        if (typeof data.subscriptionSystems === 'string') {
          try {
            data.subscriptionSystems = JSON.parse(data.subscriptionSystems)
          } catch {}
        }
        setPlace(data)
      })
      .catch(() => alert('تعذر جلب بيانات المكان'))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return (
      <div className="p-12 text-center text-muted-foreground">
        جاري تحميل بيانات المكان...
      </div>
    )
  }

  if (!place) {
    return (
      <div className="p-12 text-center text-destructive">المكان غير موجود</div>
    )
  }

  const FormComponent = formMap[place.type] || RestaurantForm

  const handleSubmit = async (data: any) => {
    setIsSaving(true)
    try {
      await updatePlace(id, data)
      alert('تم تحديث البيانات بنجاح')
      router.push('/dashboard/places')
    } catch (err: any) {
      alert(err.message || 'حدث خطأ أثناء التحديث')
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async () => {
    if (confirm('هل أنت تأكد من حذف هذا المكان نهائياً؟')) {
      try {
        await deletePlace(id)
        router.push('/dashboard/places')
      } catch (err: any) {
        alert(err.message || 'حدث خطأ أثناء الحذف')
      }
    }
  }

  return (
    <div className="space-y-6 dir-rtl" dir="rtl">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/places"
            className="p-2 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground"
          >
            <ArrowRight size={16} />
          </Link>
          <div>
            <h2 className="text-xl font-bold text-foreground">
              تعديل بيانات: {place.name}
            </h2>
            <p className="text-sm text-muted-foreground">
              تحديث تفاصيل المكان وإدارة حقول الإدخال
            </p>
          </div>
        </div>

        <button
          onClick={handleDelete}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-destructive/10 text-destructive border border-destructive/20 text-sm font-medium hover:bg-destructive hover:text-destructive-foreground transition-colors"
        >
          <Trash2 size={16} />
          <span>حذف المكان</span>
        </button>
      </div>

      <FormComponent
        defaultValues={place}
        onSubmit={handleSubmit}
        isLoading={isSaving}
        isEditing={true}
      />
    </div>
  )
}
