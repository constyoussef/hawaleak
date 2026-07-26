"use client"

import React from "react"
import { useRouter } from "next/navigation"
import { PlaceType } from "@hawaleak/types"

const placeTypes = [
  {
    type: PlaceType.RESTAURANT,
    label: "مطعم",
    icon: "🍽️",
    description: "منيو، ديليفري، حجز طاولة",
    color: "from-orange-500/10 to-amber-500/10 border-orange-500/30 hover:border-orange-500",
  },
  {
    type: PlaceType.CAFE,
    label: "كافيه",
    icon: "☕",
    description: "واي فاي، مناسب للشغل، مستوى ضوضاء",
    color: "from-amber-500/10 to-yellow-500/10 border-amber-500/30 hover:border-amber-500",
  },
  {
    type: PlaceType.PHARMACY,
    label: "صيدلية",
    icon: "💊",
    description: "خدمات طبية، تأمين، ٢٤ ساعة",
    color: "from-cyan-500/10 to-blue-500/10 border-cyan-500/30 hover:border-cyan-500",
  },
  {
    type: PlaceType.CLINIC,
    label: "عيادة",
    icon: "🏥",
    description: "تخصص، دكتور، حجز أونلاين",
    color: "from-blue-500/10 to-indigo-500/10 border-blue-500/30 hover:border-blue-500",
  },
  {
    type: PlaceType.BARBERSHOP,
    label: "صالون حلاقة",
    icon: "✂️",
    description: "خدمات، حجز، وقت انتظار",
    color: "from-purple-500/10 to-pink-500/10 border-purple-500/30 hover:border-purple-500",
  },
  {
    type: PlaceType.GYM,
    label: "جيم",
    icon: "💪",
    description: "أنشطة، اشتراكات، مرافق",
    color: "from-rose-500/10 to-red-500/10 border-rose-500/30 hover:border-rose-500",
  },
]

export const PlaceTypeSelector: React.FC = () => {
  const router = useRouter()

  const handleSelect = (type: PlaceType) => {
    router.push(`/dashboard/places/new?type=${type}`)
  }

  return (
    <div className="space-y-6 dir-rtl" dir="rtl">
      <div>
        <h2 className="text-xl font-bold text-foreground">اختر نوع المكان لإضافة بياناته</h2>
        <p className="text-sm text-muted-foreground mt-1">
          كل نوع مكان يفتح نموذج إدخال مخصص بالكامل ليطابق الحقول الموجودة في قاعدة البيانات
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {placeTypes.map((item) => (
          <button
            key={item.type}
            onClick={() => handleSelect(item.type)}
            className={`p-6 rounded-2xl border bg-gradient-to-br text-right transition-all transform hover:-translate-y-1 hover:shadow-lg flex flex-col justify-between ${item.color}`}
          >
            <div className="flex items-center justify-between mb-4">
              <span className="text-4xl">{item.icon}</span>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-background/80 text-foreground border border-border">
                {item.label}
              </span>
            </div>
            <div>
              <h3 className="font-bold text-lg text-foreground mb-1">{item.label}</h3>
              <p className="text-xs text-muted-foreground">{item.description}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
