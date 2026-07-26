'use client'

import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { clinicSchema, ClinicFormData } from '@/lib/validations/clinic.schema'
import { SharedPlaceFields } from './shared/SharedPlaceFields'
import { FormSection } from '../ui/FormSection'
import { PlaceType } from '@hawaleak/types'

interface ClinicFormProps {
  defaultValues?: Partial<ClinicFormData>
  onSubmit: (data: ClinicFormData) => Promise<void>
  isLoading?: boolean
  isEditing?: boolean
}

export const ClinicForm: React.FC<ClinicFormProps> = ({
  defaultValues,
  onSubmit,
  isLoading = false,
  isEditing = false,
}) => {
  const form = useForm<ClinicFormData>({
    resolver: zodResolver(clinicSchema) as any,
    defaultValues: {
      type: PlaceType.CLINIC,
      hasOnlineBooking: false,
      acceptsClinicInsurance: false,
      hasMultipleDoctors: false,
      ...defaultValues,
    },
  })

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="space-y-6 dir-rtl"
      dir="rtl"
    >
      <SharedPlaceFields form={form} isEditing={isEditing} />

      <FormSection title="تفاصيل العيادة والطبيب" icon="🏥">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              التخصص الطبي
            </label>
            <select
              {...form.register('specialty')}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">اختر التخصص...</option>
              <option value="عيون">عيون</option>
              <option value="أسنان">أسنان</option>
              <option value="باطنة">باطنة</option>
              <option value="جلدية">جلدية</option>
              <option value="أطفال">أطفال</option>
              <option value="نساء وتوليد">نساء وتوليد</option>
              <option value="عظام">عظام</option>
              <option value="قلب">قلب</option>
              <option value="أنف وأذن وحنجرة">أنف وأذن وحنجرة</option>
              <option value="مخ وأعصاب">مخ وأعصاب</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              اسم الطبيب
            </label>
            <input
              {...form.register('doctorName')}
              type="text"
              placeholder="د. محمد الشراكي"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              اللقب العلمي
            </label>
            <select
              {...form.register('doctorTitle')}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">اختر اللقب...</option>
              <option value="دكتور">دكتور</option>
              <option value="أستاذ دكتور">أستاذ دكتور</option>
              <option value="استشاري">استشاري</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              سعر الكشف (بالجنيه)
            </label>
            <input
              {...form.register('consultationFee')}
              type="text"
              placeholder="٣٥٠ج"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              أيام الحضور والعمل
            </label>
            <input
              {...form.register('attendanceDays')}
              type="text"
              placeholder="السبت والاثنين والاربعاء من ٤ لـ ٨"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              تأمين العيادة
            </label>
            <input
              {...form.register('clinicInsuranceTypes')}
              type="text"
              placeholder="أكسا، ميتلايف..."
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="space-y-3 pt-2 col-span-1 md:col-span-2">
            <div className="flex items-center gap-2">
              <input
                {...form.register('hasOnlineBooking')}
                type="checkbox"
                id="hasOnlineBooking"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label
                htmlFor="hasOnlineBooking"
                className="text-sm font-medium text-foreground cursor-pointer"
              >
                إمكانية الحجز أونلاين 📅
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register('acceptsClinicInsurance')}
                type="checkbox"
                id="acceptsClinicInsurance"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label
                htmlFor="acceptsClinicInsurance"
                className="text-sm font-medium text-foreground cursor-pointer"
              >
                تقبل التأمين الطبي 🏥
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                {...form.register('hasMultipleDoctors')}
                type="checkbox"
                id="hasMultipleDoctors"
                className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
              />
              <label
                htmlFor="hasMultipleDoctors"
                className="text-sm font-medium text-foreground cursor-pointer"
              >
                مركز طبي تخصصي (أكثر من طبيب) 👨‍⚕️👩‍⚕️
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
          {isLoading ? 'جاري الحفظ...' : 'حفظ بيانات العيادة'}
        </button>
      </div>
    </form>
  )
}
