export default function SettingsPage() {
  return (
    <div className="space-y-6 dir-rtl" dir="rtl">
      <div>
        <h2 className="text-xl font-bold text-foreground">إعدادات النظام</h2>
        <p className="text-sm text-muted-foreground">
          تكوين إعدادات لوحة التحكم وتفضيلات النظام
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-4 max-w-2xl">
        <h3 className="font-bold text-base text-foreground border-b border-border pb-2">
          إعدادات الإدخال والتأكيد
        </h3>

        <div className="flex items-center justify-between py-2">
          <div>
            <p className="font-medium text-sm text-foreground">
              التحقق التلقائي من التواجد (WiFi SSID)
            </p>
            <p className="text-xs text-muted-foreground">
              تفعيل نظام نقاط الولاء عند تطابق شبكة الواي فاي
            </p>
          </div>
          <input
            type="checkbox"
            defaultChecked
            className="w-4 h-4 rounded border-input text-primary"
          />
        </div>

        <div className="flex items-center justify-between py-2">
          <div>
            <p className="font-medium text-sm text-foreground">
              المدى المسموح لـ GPS
            </p>
            <p className="text-xs text-muted-foreground">
              الحد الأقصى للمسافة المسموحة (١٠٠ متر)
            </p>
          </div>
          <input
            type="text"
            defaultValue="100m"
            className="px-3 py-1 rounded-md border border-input bg-background text-xs w-24 text-center"
          />
        </div>
      </div>
    </div>
  )
}
