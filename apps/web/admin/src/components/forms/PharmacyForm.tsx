"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { pharmacySchema, PharmacyFormData } from "@/lib/validations/pharmacy.schema"
import { SharedPlaceFields } from "./shared/SharedPlaceFields"
import { FormSection } from "../ui/FormSection"
import { PlaceType } from "@hawaleak/types"

interface PharmacyFormProps {
  defaultValues?: Partial<PharmacyFormData>
  onSubmit: (data: PharmacyFormData) => Promise<void>
  isLoading?: boolean
  isEditing?: boolean
}

export const PharmacyForm: React.FC<PharmacyFormProps> = ({
  defaultValues,
  onSubmit,
  isLoading = false,
  isEditing = false,
}) => {
  const form = useForm<PharmacyFormData>({
    resolver: zodResolver(pharmacySchema) as any,
    defaultValues: {
      type: PlaceType.PHARMACY,
      isOpen24Hours: false,
      hasBloodPressure: false,
      hasBloodSugar: false,
      hasLabTests: false,
      hasCosmeticsSection: false,
      acceptsInsurance: false,
      ...defaultValues,
    },
  })

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 dir-rtl" dir="rtl">
      <SharedPlaceFields form={form} isEditing={isEditing} />

      <FormSection title="تفاصيل الصيدلية والخدمات الطبية" icon="💊">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">اسم الصيدلي المسؤول</label>
            <input
              {...form.register("pharmacistName")}
              type="text"
              placeholder="د. أحمد محمود"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">أنواع التأمين المقبولة</label>
            <input
              {...form.register("insuranceTypes")}
              type="text"
              placeholder="مثال: الأهلي، ميتلايف، بوبا"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="space-y-3 col-span-1 md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-2">
            <div className="flex items-center gap-2">
              <input
                {...form.register("isOpen24Hours")}
                type="checkbox"
                id="isOpen24Hours"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="isOpen24Hours" className="text-sm font-medium text-foreground cursor-pointer">
                شغال ٢٤ ساعة 🌙
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register("hasBloodPressure")}
                type="checkbox"
                id="hasBloodPressure"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasBloodPressure" className="text-sm font-medium text-foreground cursor-pointer">
                قياس ضغط الدم 🩸
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register("hasBloodSugar")}
                type="checkbox"
                id="hasBloodSugar"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasBloodSugar" className="text-sm font-medium text-foreground cursor-pointer">
                قياس السكر 🧪
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register("hasCosmeticsSection")}
                type="checkbox"
                id="hasCosmeticsSection"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasCosmeticsSection" className="text-sm font-medium text-foreground cursor-pointer">
                قسم مستحضرات تجميل والعناية 💄
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register("acceptsInsurance")}
                type="checkbox"
                id="acceptsInsurance"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="acceptsInsurance" className="text-sm font-medium text-foreground cursor-pointer">
                تعاقدات تأمين صحي 📋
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
          {isLoading ? "جاري الحفظ..." : "حفظ بيانات الصيدلية"}
        </button>
      </div>
    </form>
  )
}
