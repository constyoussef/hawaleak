"use client"

import React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { restaurantSchema, RestaurantFormData } from "@/lib/validations/restaurant.schema"
import { SharedPlaceFields } from "./shared/SharedPlaceFields"
import { FormSection } from "../ui/FormSection"
import { PlaceType } from "@hawaleak/types"

interface RestaurantFormProps {
  defaultValues?: Partial<RestaurantFormData>
  onSubmit: (data: RestaurantFormData) => Promise<void>
  isLoading?: boolean
  isEditing?: boolean
}

export const RestaurantForm: React.FC<RestaurantFormProps> = ({
  defaultValues,
  onSubmit,
  isLoading = false,
  isEditing = false,
}) => {
  const form = useForm<RestaurantFormData>({
    resolver: zodResolver(restaurantSchema) as any,
    defaultValues: {
      type: PlaceType.RESTAURANT,
      hasDelivery: false,
      hasTableReservation: false,
      hasOutdoorSeating: false,
      ...defaultValues,
    },
  })

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 dir-rtl" dir="rtl">
      <SharedPlaceFields form={form} isEditing={isEditing} />

      <FormSection title="تفاصيل المطعم" icon="🍽️">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">نوع المطبخ</label>
            <select
              {...form.register("cuisineType")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">اختر المطبخ...</option>
              <option value="مصري">مصري</option>
              <option value="إيطالي">إيطالي</option>
              <option value="أمريكي">أمريكي</option>
              <option value="آسيوي">آسيوي</option>
              <option value="بحري">بحري</option>
              <option value="مشويات">مشويات</option>
              <option value="مشكل">مشكل</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">متوسط سعر الوجبة</label>
            <select
              {...form.register("avgMealPrice")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">اختر متوسط السعر...</option>
              <option value="أقل من 100ج">أقل من 100ج</option>
              <option value="100-200ج">100-200ج</option>
              <option value="200-400ج">200-400ج</option>
              <option value="أكثر من 400ج">أكثر من 400ج</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">رابط المنيو أونلاين</label>
            <input
              {...form.register("menuUrl")}
              type="url"
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-2">
              <input
                {...form.register("hasDelivery")}
                type="checkbox"
                id="hasDelivery"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasDelivery" className="text-sm font-medium text-foreground cursor-pointer">
                توصيل طلبات (Delivery) 🛵
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register("hasTableReservation")}
                type="checkbox"
                id="hasTableReservation"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasTableReservation" className="text-sm font-medium text-foreground cursor-pointer">
                حجز طاولات مسبق 🍷
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register("hasOutdoorSeating")}
                type="checkbox"
                id="hasOutdoorSeating"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasOutdoorSeating" className="text-sm font-medium text-foreground cursor-pointer">
                جلسات خارجية (Outdoor) 🌿
              </label>
            </div>
          </div>
        </div>
      </FormSection>

      <div className="sticky bottom-4 bg-background/95 backdrop-blur p-4 rounded-xl border border-border flex justify-end gap-3 shadow-lg">
        <button
          type="submit"
          disabled={isLoading}
          className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-medium text-sm hover:opacity-90 disabled:opacity-50 transition-opacity"
        >
          {isLoading ? "جاري الحفظ..." : "حفظ بيانات المطعم"}
        </button>
      </div>
    </form>
  )
}
