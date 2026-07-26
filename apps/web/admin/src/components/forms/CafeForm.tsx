"use client"

import React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { cafeSchema, CafeFormData } from "@/lib/validations/cafe.schema"
import { SharedPlaceFields } from "./shared/SharedPlaceFields"
import { FormSection } from "../ui/FormSection"
import { PlaceType } from "@hawaleak/types"

interface CafeFormProps {
  defaultValues?: Partial<CafeFormData>
  onSubmit: (data: CafeFormData) => Promise<void>
  isLoading?: boolean
  isEditing?: boolean
}

export const CafeForm: React.FC<CafeFormProps> = ({
  defaultValues,
  onSubmit,
  isLoading = false,
  isEditing = false,
}) => {
  const form = useForm<CafeFormData>({
    resolver: zodResolver(cafeSchema) as any,
    defaultValues: {
      type: PlaceType.CAFE,
      hasFreeWifi: false,
      suitableForWork: false,
      hasChargingSpots: false,
      hasOutdoorSeating: false,
      ...defaultValues,
    },
  })

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 dir-rtl" dir="rtl">
      <SharedPlaceFields form={form} isEditing={isEditing} />

      <FormSection title="تفاصيل الكافيه" icon="☕">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">تصنيف الكافيه</label>
            <select
              {...form.register("cafeType")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">اختر التصنيف...</option>
              <option value="Specialty Coffee">Specialty Coffee</option>
              <option value="كافيه عادي">كافيه عادي</option>
              <option value="سلسلة">سلسلة (Chain)</option>
              <option value="إيطالي">إيطالي</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">متوسط سعر المشروب</label>
            <select
              {...form.register("avgOrderPrice")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">اختر متوسط السعر...</option>
              <option value="أقل من 100ج">أقل من 100ج</option>
              <option value="100-200ج">100-200ج</option>
              <option value="200-350ج">200-350ج</option>
              <option value="أكثر من 350ج">أكثر من 350ج</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">مستوى الضوضاء والهدوء</label>
            <select
              {...form.register("noiseLevel")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">اختر مستوى الضوضاء...</option>
              <option value="هادي جداً">هادي جداً 🤫</option>
              <option value="هادي">هادي 🙂</option>
              <option value="متوسط">متوسط 💬</option>
              <option value="صاخب">صاخب 🔊</option>
            </select>
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-2">
              <input
                {...form.register("hasFreeWifi")}
                type="checkbox"
                id="hasFreeWifi"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasFreeWifi" className="text-sm font-medium text-foreground cursor-pointer">
                واي فاي مجاني (Free Wi-Fi) 📶
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register("suitableForWork")}
                type="checkbox"
                id="suitableForWork"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="suitableForWork" className="text-sm font-medium text-foreground cursor-pointer">
                مناسب للعمل والدراسة (Work Friendly) 💻
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register("hasChargingSpots")}
                type="checkbox"
                id="hasChargingSpots"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasChargingSpots" className="text-sm font-medium text-foreground cursor-pointer">
                مقابس كهرباء وشواحن متوفرة 🔌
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
          {isLoading ? "جاري الحفظ..." : "حفظ بيانات الكافيه"}
        </button>
      </div>
    </form>
  )
}
