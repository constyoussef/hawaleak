import React from "react"
import { UseFormReturn } from "react-hook-form"
import { FormSection } from "../../ui/FormSection"
import { PlaceType, EntryStatus, CrowdStatus } from "@hawaleak/types"

interface SharedPlaceFieldsProps {
  form: UseFormReturn<any>
  isEditing?: boolean
}

export const SharedPlaceFields: React.FC<SharedPlaceFieldsProps> = ({
  form,
  isEditing = false,
}) => {
  const { register, watch, formState: { errors } } = form

  const lat = watch("lat")
  const lng = watch("lng")
  const coverImage = watch("coverImage")
  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || ""

  return (
    <div className="space-y-6 dir-rtl" dir="rtl">
      {/* Section 1: Basic Info */}
      <FormSection title="البيانات الأساسية" icon="📌">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              اسم المكان (إنجليزي/عام) <span className="text-destructive">*</span>
            </label>
            <input
              {...register("name")}
              type="text"
              placeholder="e.g. Sukoon Cafe"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            {errors.name && (
              <p className="text-xs text-destructive mt-1">{String(errors.name.message)}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              اسم المكان (بالعربي)
            </label>
            <input
              {...register("nameAr")}
              type="text"
              dir="rtl"
              placeholder="مثال: كافيه سكون"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              نوع المكان
            </label>
            <select
              {...register("type")}
              disabled={isEditing}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
            >
              <option value={PlaceType.RESTAURANT}>مطعم</option>
              <option value={PlaceType.CAFE}>كافيه</option>
              <option value={PlaceType.PHARMACY}>صيدلية</option>
              <option value={PlaceType.CLINIC}>عيادة</option>
              <option value={PlaceType.BARBERSHOP}>صالون حلاقة</option>
              <option value={PlaceType.GYM}>جيم</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              حالة الإدخال
            </label>
            <select
              {...register("entryStatus")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value={EntryStatus.NOT_STARTED}>لم يبدأ (Gray)</option>
              <option value={EntryStatus.IN_PROGRESS}>قيد العمل (Yellow)</option>
              <option value={EntryStatus.COMPLETE}>مكتمل (Green)</option>
              <option value={EntryStatus.NEEDS_REVIEW}>يحتاج مراجعة (Red)</option>
            </select>
          </div>
        </div>
      </FormSection>

      {/* Section 2: Location */}
      <FormSection title="الموقع الجغرافي" icon="📍">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              العنوان (إنجليزي)
            </label>
            <input
              {...register("address")}
              type="text"
              placeholder="e.g. 15 Road 9, Maadi"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              العنوان (بالعربي)
            </label>
            <input
              {...register("addressAr")}
              type="text"
              dir="rtl"
              placeholder="مثال: ١٥ شارع ٩، المعادي"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              المنطقة / الحي
            </label>
            <input
              {...register("district")}
              type="text"
              placeholder="مثال: المعادي"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Latitude</label>
              <input
                {...register("lat", { valueAsNumber: true })}
                type="number"
                step="any"
                className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Longitude</label>
              <input
                {...register("lng", { valueAsNumber: true })}
                type="number"
                step="any"
                className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>
        </div>

        {/* Map Preview */}
        {lat && lng && mapboxToken && (
          <div className="mt-4 rounded-xl overflow-hidden border border-border h-48 bg-muted">
            <img
              src={`https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/pin-s-location+ff0000(${lng},${lat})/${lng},${lat},14,0/600x250?access_token=${mapboxToken}`}
              alt="Map Location Preview"
              className="w-full h-full object-cover"
            />
          </div>
        )}
      </FormSection>

      {/* Section 3: Contact */}
      <FormSection title="بيانات التواصل" icon="📞">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">رقم الهاتف</label>
            <input
              {...register("phone")}
              type="tel"
              placeholder="01012345678"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">واتساب</label>
            <input
              {...register("whatsapp")}
              type="tel"
              placeholder="01012345678"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">إنستغرام URL</label>
            <input
              {...register("instagram")}
              type="url"
              placeholder="https://instagram.com/..."
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">فيسبوك URL</label>
            <input
              {...register("facebook")}
              type="url"
              placeholder="https://facebook.com/..."
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>
      </FormSection>

      {/* Section 4: Operations */}
      <FormSection title="التشغيل والخدمات" icon="⚙️">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">أوقات العمل</label>
            <textarea
              {...register("openHours")}
              rows={2}
              placeholder="مثال: من السبت للخميس من ١٢ ظهراً حتى ١٢ منتصف الليل"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">يوم الإغلاق</label>
            <select
              {...register("closingDay")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">لا يوجد إغلاق</option>
              <option value="الجمعة">الجمعة</option>
              <option value="السبت">السبت</option>
              <option value="الجمعة والسبت">الجمعة والسبت</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">اسم شبكة الواي فاي (WiFi SSID)</label>
            <input
              {...register("wifiSsid")}
              type="text"
              placeholder="e.g. Sukoon_Guest_WiFi"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <span className="text-xs text-muted-foreground mt-1 block">
              يُستخدم للتحقق من وجود المستخدم داخل المكان تلقائياً
            </span>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">حالة الزحمة الحالية</label>
            <select
              {...register("crowdStatus")}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value={CrowdStatus.LOW}>هادئ (LOW)</option>
              <option value={CrowdStatus.MODERATE}>متوسط (MODERATE)</option>
              <option value={CrowdStatus.HIGH}>مزدحم (HIGH)</option>
            </select>
          </div>

          <div className="flex items-center gap-2 pt-4">
            <input
              {...register("acceptsCards")}
              type="checkbox"
              id="acceptsCards"
              className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
            />
            <label htmlFor="acceptsCards" className="text-sm font-medium text-foreground cursor-pointer">
              يقبل الدفع بالفيزا / الكروت البنكية 💳
            </label>
          </div>
        </div>
      </FormSection>

      {/* Section 5: Media & Notes */}
      <FormSection title="الوسائط والملاحظات" icon="🖼️">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">رابط صورة الغلاف</label>
            <input
              {...register("coverImage")}
              type="url"
              placeholder="https://images.unsplash.com/..."
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {coverImage && (
            <div className="h-40 w-full max-w-sm rounded-xl overflow-hidden border border-border">
              <img src={coverImage} alt="Cover Preview" className="w-full h-full object-cover" />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">ملاحظات الداخلي / الفريق</label>
            <textarea
              {...register("notes")}
              rows={3}
              placeholder="أي ملاحظات خاصة بعملية الإدخال أو المراجعة..."
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>
      </FormSection>
    </div>
  )
}
