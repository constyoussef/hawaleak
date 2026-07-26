"use client"

import React from "react"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { gymSchema, GymFormData } from "@/lib/validations/gym.schema"
import { SharedPlaceFields } from "./shared/SharedPlaceFields"
import { FormSection } from "../ui/FormSection"
import { PlaceType } from "@hawaleak/types"

const availableActivities = [
  "كارديو",
  "رفع أثقال",
  "CrossFit",
  "يوغا",
  "بيلاتيس",
  "زومبا",
  "سباحة",
  "فنون قتالية",
  "بوكسينج",
  "سبينينج",
] as const

const availableSubscriptions = ["شهري", "ربع سنوي", "نصف سنوي", "سنوي", "يومي"] as const

interface GymFormProps {
  defaultValues?: Partial<GymFormData>
  onSubmit: (data: GymFormData) => Promise<void>
  isLoading?: boolean
  isEditing?: boolean
}

export const GymForm: React.FC<GymFormProps> = ({
  defaultValues,
  onSubmit,
  isLoading = false,
  isEditing = false,
}) => {
  const form = useForm<GymFormData>({
    resolver: zodResolver(gymSchema) as any,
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
      ...defaultValues,
    },
  })

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 dir-rtl" dir="rtl">
      <SharedPlaceFields form={form} isEditing={isEditing} />

      <FormSection title="تفاصيل الجيم والأنشطة" icon="💪">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">نوع الجيم</label>
            <select
              {...form.register("gymType")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">اختر النوع...</option>
              <option value="جيم عام">جيم عام</option>
              <option value="لادي جيم">لادي جيم (Ladies Only)</option>
              <option value="جيم عام ولادي">جيم عام ولادي (مختلط/أوقات منفصلة)</option>
              <option value="CrossFit">CrossFit</option>
              <option value="يوغا وبيلاتيس">يوغا وبيلاتيس</option>
              <option value="فنون قتالية">فنون قتالية</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">فئة الاشتراك الشهري</label>
            <select
              {...form.register("monthlyPriceRange")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">اختر الفئة السعرية...</option>
              <option value="أقل من 500ج">أقل من 500ج</option>
              <option value="500-1000ج">500-1000ج</option>
              <option value="1000-2000ج">1000-2000ج</option>
              <option value="أكثر من 2000ج">أكثر من 2000ج</option>
            </select>
          </div>

          {/* Activities Checkbox Grid */}
          <div className="col-span-1 md:col-span-2 pt-2">
            <label className="block text-sm font-medium text-foreground mb-2">
              الأنشطة والتمارين المتاحة
            </label>
            <Controller
              control={form.control}
              name="activities"
              render={({ field }) => (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 p-4 rounded-xl border border-border bg-muted/30">
                  {availableActivities.map((act) => {
                    const isChecked = field.value?.includes(act as any)
                    return (
                      <label
                        key={act}
                        className="flex items-center gap-2 text-sm text-foreground cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const updated = e.target.checked
                              ? [...(field.value || []), act]
                              : (field.value || []).filter((a: string) => a !== act)
                            field.onChange(updated)
                          }}
                          className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
                        />
                        <span>{act}</span>
                      </label>
                    )
                  })}
                </div>
              )}
            />
          </div>

          {/* Subscription Systems Checkbox Grid */}
          <div className="col-span-1 md:col-span-2 pt-2">
            <label className="block text-sm font-medium text-foreground mb-2">أنظمة الاشتراك</label>
            <Controller
              control={form.control}
              name="subscriptionSystems"
              render={({ field }) => (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 p-4 rounded-xl border border-border bg-muted/30">
                  {availableSubscriptions.map((sub) => {
                    const isChecked = field.value?.includes(sub as any)
                    return (
                      <label
                        key={sub}
                        className="flex items-center gap-2 text-sm text-foreground cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const updated = e.target.checked
                              ? [...(field.value || []), sub]
                              : (field.value || []).filter((s: string) => s !== sub)
                            field.onChange(updated)
                          }}
                          className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
                        />
                        <span>{sub}</span>
                      </label>
                    )
                  })}
                </div>
              )}
            />
          </div>

          {/* Facilities Checkboxes */}
          <div className="col-span-1 md:col-span-2 space-y-3 pt-2 grid grid-cols-2 md:grid-cols-3 gap-2">
            <div className="flex items-center gap-2">
              <input
                {...form.register("hasPersonalTrainer")}
                type="checkbox"
                id="hasPersonalTrainer"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasPersonalTrainer" className="text-sm font-medium text-foreground cursor-pointer">
                مدرب شخصي (Personal Trainer) 🏋️‍♂️
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register("hasPool")}
                type="checkbox"
                id="hasPool"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasPool" className="text-sm font-medium text-foreground cursor-pointer">
                حمام سباحة (Pool) 🏊‍♂️
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register("hasSauna")}
                type="checkbox"
                id="hasSauna"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasSauna" className="text-sm font-medium text-foreground cursor-pointer">
                ساونا وجاكوزي (Sauna/Spa) 🧖‍♀️
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register("hasLockers")}
                type="checkbox"
                id="hasLockers"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasLockers" className="text-sm font-medium text-foreground cursor-pointer">
                خزائن للأمانات (Lockers) 🔐
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register("hasCafeteria")}
                type="checkbox"
                id="hasCafeteria"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasCafeteria" className="text-sm font-medium text-foreground cursor-pointer">
                كافيتريا / بار بروتين 🥤
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register("hasParking")}
                type="checkbox"
                id="hasParking"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label htmlFor="hasParking" className="text-sm font-medium text-foreground cursor-pointer">
                موقف سيارات (Parking) 🚗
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
          {isLoading ? "جاري الحفظ..." : "حفظ بيانات الجيم"}
        </button>
      </div>
    </form>
  )
}
