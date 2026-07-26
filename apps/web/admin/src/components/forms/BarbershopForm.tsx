"use client"

import React from "react"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { barbershopSchema, BarbershopFormData } from "@/lib/validations/barbershop.schema"
import { SharedPlaceFields } from "./shared/SharedPlaceFields"
import { FormSection } from "../ui/FormSection"
import { PlaceType } from "@hawaleak/types"

const availableServices = [
  "حلاقة",
  "تشكيل اللحية",
  "قص شعر سيدات",
  "صبغة شعر",
  "كيراتين",
  "مانيكير",
  "بيديكير",
  "عناية بالبشرة",
] as const

interface BarbershopFormProps {
  defaultValues?: Partial<BarbershopFormData>
  onSubmit: (data: BarbershopFormData) => Promise<void>
  isLoading?: boolean
  isEditing?: boolean
}

export const BarbershopForm: React.FC<BarbershopFormProps> = ({
  defaultValues,
  onSubmit,
  isLoading = false,
  isEditing = false,
}) => {
  const form = useForm<BarbershopFormData>({
    resolver: zodResolver(barbershopSchema) as any,
    defaultValues: {
      type: PlaceType.BARBERSHOP,
      services: [],
      hasBooking: false,
      acceptsWalkIn: true,
      ...defaultValues,
    },
  })

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 dir-rtl" dir="rtl">
      <SharedPlaceFields form={form} isEditing={isEditing} />

      <FormSection title="تفاصيل الصالون والخدمات" icon="✂️">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">نوع الصالون</label>
            <select
              {...form.register("barbershopType")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">اختر النوع...</option>
              <option value="رجالي">رجالي</option>
              <option value="سيدات">سيدات</option>
              <option value="رجالي وسيدات">رجالي وسيدات</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">عدد الكراسي</label>
            <input
              {...form.register("chairCount")}
              type="text"
              placeholder="مثال: ٥ كراسي"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">متوسط وقت الانتظار</label>
            <select
              {...form.register("avgWaitTime")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">اختر الوقت...</option>
              <option value="لا يوجد انتظار">لا يوجد انتظار⚡</option>
              <option value="أقل من 15 دقيقة">أقل من 15 دقيقة</option>
              <option value="15-30 دقيقة">15-30 دقيقة</option>
              <option value="أكثر من 30 دقيقة">أكثر من 30 دقيقة</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">فئة الأسعار</label>
            <select
              {...form.register("priceRange")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">اختر الفئة...</option>
              <option value="اقتصادي (أقل من 100ج)">اقتصادي (أقل من 100ج)</option>
              <option value="متوسط (100-250ج)">متوسط (100-250ج)</option>
              <option value="مرتفع (250ج+)">مرتفع (250ج+)</option>
            </select>
          </div>

          <div className="space-y-3 pt-2 col-span-1 md:col-span-2">
            <div className="flex items-center gap-2">
              <input
                {...form.register("hasBooking")}
                type="checkbox"
                id="hasBooking"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasBooking" className="text-sm font-medium text-foreground cursor-pointer">
                يتطلب حجز مسبق 📲
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register("acceptsWalkIn")}
                type="checkbox"
                id="acceptsWalkIn"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="acceptsWalkIn" className="text-sm font-medium text-foreground cursor-pointer">
                يقبل الدخول المباشر بدون حجز (Walk-in) 🚪
              </label>
            </div>
          </div>

          {/* Services Checkbox Grid */}
          <div className="col-span-1 md:col-span-2 pt-2">
            <label className="block text-sm font-medium text-foreground mb-2">
              الخدمات المتاحة بالصالون
            </label>
            <Controller
              control={form.control}
              name="services"
              render={({ field }) => (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 p-4 rounded-xl border border-border bg-muted/30">
                  {availableServices.map((service) => {
                    const isChecked = field.value?.includes(service as any)
                    return (
                      <label
                        key={service}
                        className="flex items-center gap-2 text-sm text-foreground cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const updated = e.target.checked
                              ? [...(field.value || []), service]
                              : (field.value || []).filter((s: string) => s !== service)
                            field.onChange(updated)
                          }}
                          className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
                        />
                        <span>{service}</span>
                      </label>
                    )
                  })}
                </div>
              )}
            />
          </div>
        </div>
      </FormSection>

      <div className="sticky bottom-4 bg-background/95 backdrop-blur p-4 rounded-xl border border-border flex justify-end gap-3 shadow-lg">
        <button
          type="submit"
          disabled={isLoading}
          className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-medium text-sm hover:opacity-90 disabled:opacity-50 transition-opacity"
        >
          {isLoading ? "جاري الحفظ..." : "حفظ بيانات الصالون"}
        </button>
      </div>
    </form>
  )
}
