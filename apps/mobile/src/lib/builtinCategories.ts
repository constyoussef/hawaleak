import { PlaceType, type Category } from '@hawaleak/types'

/**
 * GENERATED from apps/api/prisma/migrations/20261209120000_categories_as_data
 * (the six built-in categories and their active fields, as first created).
 * The offline fallback until the first GET /categories; after that the
 * cached response wins. A test checks this still matches the migration.
 */
export const BUILTIN_CATEGORIES: Category[] = [
  {
    "id": "cat_pharmacy",
    "slug": "pharmacy",
    "nameAr": "صيدلية",
    "nameEn": "Pharmacy",
    "pluralAr": "صيدليات",
    "pluralEn": "Pharmacies",
    "icon": "medkit",
    "colorKey": "teal",
    "sort": 1,
    "supportsDoctors": false,
    "keywords": [
      "صيدلية",
      "صيدليات",
      "اجزخانة",
      "اجزاخانة",
      "دوا",
      "دواء",
      "pharmacy",
      "drugstore']::TEXT"
    ],
    "legacyType": PlaceType.PHARMACY,
    "attributes": [
      {
        "key": "pharmacistName",
        "type": "TEXT",
        "labelAr": "اسم الصيدلي المسؤول",
        "labelEn": "Pharmacist in charge",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 1
      },
      {
        "key": "bloodPressure",
        "type": "BOOL",
        "labelAr": "قياس ضغط الدم",
        "labelEn": "Blood pressure check",
        "options": [],
        "unit": null,
        "filterable": true,
        "showOnCard": false,
        "sort": 2
      },
      {
        "key": "bloodSugar",
        "type": "BOOL",
        "labelAr": "قياس السكر",
        "labelEn": "Blood sugar check",
        "options": [],
        "unit": null,
        "filterable": true,
        "showOnCard": false,
        "sort": 3
      },
      {
        "key": "labTests",
        "type": "BOOL",
        "labelAr": "تحاليل طبية",
        "labelEn": "Lab tests",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 4
      },
      {
        "key": "cosmetics",
        "type": "BOOL",
        "labelAr": "قسم مستحضرات تجميل والعناية",
        "labelEn": "Cosmetics & personal care section",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 5
      },
      {
        "key": "insurance",
        "type": "BOOL",
        "labelAr": "تعاقدات تأمين صحي",
        "labelEn": "Health insurance contracts",
        "options": [],
        "unit": null,
        "filterable": true,
        "showOnCard": false,
        "sort": 6
      },
      {
        "key": "insuranceTypes",
        "type": "TEXT",
        "labelAr": "أنواع التأمين المقبولة",
        "labelEn": "Accepted insurance",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 7
      }
    ]
  },
  {
    "id": "cat_restaurant",
    "slug": "restaurant",
    "nameAr": "مطعم",
    "nameEn": "Restaurant",
    "pluralAr": "مطاعم",
    "pluralEn": "Restaurants",
    "icon": "restaurant",
    "colorKey": "orange",
    "sort": 2,
    "supportsDoctors": false,
    "keywords": [
      "مطعم",
      "مطاعم",
      "اكل",
      "أكل",
      "restaurant",
      "food']::TEXT"
    ],
    "legacyType": PlaceType.RESTAURANT,
    "attributes": [
      {
        "key": "cuisine",
        "type": "CHOICE",
        "labelAr": "نوع المطبخ",
        "labelEn": "Cuisine",
        "options": [
          {
            "value": "egyptian",
            "labelAr": "مصري",
            "labelEn": "Egyptian",
            "keywords": [
              "كشري",
              "فول",
              "طعمية",
              "فلافل",
              "محشي",
              "egyptian",
              "koshary"
            ]
          },
          {
            "value": "italian",
            "labelAr": "إيطالي",
            "labelEn": "Italian",
            "keywords": [
              "بيتزا",
              "باستا",
              "مكرونة",
              "italian",
              "pizza",
              "pasta"
            ]
          },
          {
            "value": "american",
            "labelAr": "أمريكي",
            "labelEn": "American",
            "keywords": [
              "برجر",
              "بيرجر",
              "فرايز",
              "american",
              "burger"
            ]
          },
          {
            "value": "asian",
            "labelAr": "آسيوي",
            "labelEn": "Asian",
            "keywords": [
              "سوشي",
              "نودلز",
              "صيني",
              "asian",
              "sushi",
              "chinese"
            ]
          },
          {
            "value": "seafood",
            "labelAr": "بحري",
            "labelEn": "Seafood",
            "keywords": [
              "سمك",
              "جمبري",
              "سي فود",
              "seafood",
              "fish"
            ]
          },
          {
            "value": "grills",
            "labelAr": "مشويات",
            "labelEn": "Grills",
            "keywords": [
              "كباب",
              "كفتة",
              "فراخ مشوية",
              "مشوي",
              "grill",
              "grills",
              "kebab"
            ]
          },
          {
            "value": "mixed",
            "labelAr": "مشكل",
            "labelEn": "Mixed",
            "keywords": []
          }
        ],
        "unit": null,
        "filterable": true,
        "showOnCard": true,
        "sort": 1
      },
      {
        "key": "mealPrice",
        "type": "CHOICE",
        "labelAr": "متوسط سعر الوجبة",
        "labelEn": "Average meal price",
        "options": [
          {
            "value": "under100",
            "labelAr": "أقل من 100ج",
            "labelEn": "Under 100 EGP",
            "keywords": []
          },
          {
            "value": "from100to200",
            "labelAr": "100-200ج",
            "labelEn": "100–200 EGP",
            "keywords": []
          },
          {
            "value": "from200to400",
            "labelAr": "200-400ج",
            "labelEn": "200–400 EGP",
            "keywords": []
          },
          {
            "value": "over400",
            "labelAr": "أكثر من 400ج",
            "labelEn": "Over 400 EGP",
            "keywords": []
          }
        ],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 2
      },
      {
        "key": "tableReservation",
        "type": "BOOL",
        "labelAr": "حجز طاولات مسبق",
        "labelEn": "Table reservations",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 3
      },
      {
        "key": "outdoorSeating",
        "type": "BOOL",
        "labelAr": "جلسات خارجية",
        "labelEn": "Outdoor seating",
        "options": [],
        "unit": null,
        "filterable": true,
        "showOnCard": false,
        "sort": 4
      }
    ]
  },
  {
    "id": "cat_clinic",
    "slug": "clinic",
    "nameAr": "عيادة",
    "nameEn": "Clinic",
    "pluralAr": "عيادات",
    "pluralEn": "Clinics",
    "icon": "medical",
    "colorKey": "indigo",
    "sort": 3,
    "supportsDoctors": true,
    "keywords": [
      "عيادة",
      "عيادات",
      "دكتور",
      "دكاترة",
      "طبيب",
      "مركز طبي",
      "clinic",
      "doctor']::TEXT"
    ],
    "legacyType": PlaceType.CLINIC,
    "attributes": [
      {
        "key": "onlineBooking",
        "type": "BOOL",
        "labelAr": "إمكانية الحجز أونلاين",
        "labelEn": "Online booking",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 1
      },
      {
        "key": "insurance",
        "type": "BOOL",
        "labelAr": "تقبل التأمين الطبي",
        "labelEn": "Accepts medical insurance",
        "options": [],
        "unit": null,
        "filterable": true,
        "showOnCard": false,
        "sort": 2
      },
      {
        "key": "insuranceTypes",
        "type": "TEXT",
        "labelAr": "تأمين العيادة",
        "labelEn": "Clinic insurance",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 3
      }
    ]
  },
  {
    "id": "cat_cafe",
    "slug": "cafe",
    "nameAr": "كافيه",
    "nameEn": "Cafe",
    "pluralAr": "كافيهات",
    "pluralEn": "Cafes",
    "icon": "cafe",
    "colorKey": "brown",
    "sort": 4,
    "supportsDoctors": false,
    "keywords": [
      "كافيه",
      "كافيهات",
      "قهوة",
      "قهوه",
      "مقهى",
      "cafe",
      "coffee']::TEXT"
    ],
    "legacyType": PlaceType.CAFE,
    "attributes": [
      {
        "key": "cafeType",
        "type": "CHOICE",
        "labelAr": "تصنيف الكافيه",
        "labelEn": "Cafe category",
        "options": [
          {
            "value": "specialty",
            "labelAr": "Specialty Coffee",
            "labelEn": "Specialty coffee",
            "keywords": []
          },
          {
            "value": "regular",
            "labelAr": "كافيه عادي",
            "labelEn": "Regular cafe",
            "keywords": []
          },
          {
            "value": "chain",
            "labelAr": "سلسلة (Chain)",
            "labelEn": "Chain",
            "keywords": []
          },
          {
            "value": "italian",
            "labelAr": "إيطالي",
            "labelEn": "Italian",
            "keywords": []
          }
        ],
        "unit": null,
        "filterable": false,
        "showOnCard": true,
        "sort": 1
      },
      {
        "key": "orderPrice",
        "type": "CHOICE",
        "labelAr": "متوسط سعر المشروب",
        "labelEn": "Average drink price",
        "options": [
          {
            "value": "under100",
            "labelAr": "أقل من 100ج",
            "labelEn": "Under 100 EGP",
            "keywords": []
          },
          {
            "value": "from100to200",
            "labelAr": "100-200ج",
            "labelEn": "100–200 EGP",
            "keywords": []
          },
          {
            "value": "from200to350",
            "labelAr": "200-350ج",
            "labelEn": "200–350 EGP",
            "keywords": []
          },
          {
            "value": "over350",
            "labelAr": "أكثر من 350ج",
            "labelEn": "Over 350 EGP",
            "keywords": []
          }
        ],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 2
      },
      {
        "key": "freeWifi",
        "type": "BOOL",
        "labelAr": "واي فاي مجاني",
        "labelEn": "Free Wi-Fi",
        "options": [],
        "unit": null,
        "filterable": true,
        "showOnCard": false,
        "sort": 3
      },
      {
        "key": "goodForWork",
        "type": "BOOL",
        "labelAr": "مناسب للعمل والدراسة",
        "labelEn": "Good for work & study",
        "options": [],
        "unit": null,
        "filterable": true,
        "showOnCard": false,
        "sort": 4
      },
      {
        "key": "chargingSpots",
        "type": "BOOL",
        "labelAr": "مقابس كهرباء وشواحن متوفرة",
        "labelEn": "Power outlets / charging",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 5
      },
      {
        "key": "noiseLevel",
        "type": "CHOICE",
        "labelAr": "مستوى الضوضاء والهدوء",
        "labelEn": "Noise level",
        "options": [
          {
            "value": "veryQuiet",
            "labelAr": "هادي جداً",
            "labelEn": "Very quiet",
            "keywords": []
          },
          {
            "value": "quiet",
            "labelAr": "هادي",
            "labelEn": "Quiet",
            "keywords": []
          },
          {
            "value": "moderate",
            "labelAr": "متوسط",
            "labelEn": "Moderate",
            "keywords": []
          },
          {
            "value": "loud",
            "labelAr": "صاخب",
            "labelEn": "Loud",
            "keywords": []
          }
        ],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 6
      }
    ]
  },
  {
    "id": "cat_barbershop",
    "slug": "barbershop",
    "nameAr": "صالون حلاقة",
    "nameEn": "Barbershop",
    "pluralAr": "حلاقين",
    "pluralEn": "Barbershops",
    "icon": "cut",
    "colorKey": "violet",
    "sort": 5,
    "supportsDoctors": false,
    "keywords": [
      "حلاق",
      "حلاقة",
      "كوافير",
      "barber",
      "barbershop']::TEXT"
    ],
    "legacyType": PlaceType.BARBERSHOP,
    "attributes": [
      {
        "key": "barbershopType",
        "type": "CHOICE",
        "labelAr": "نوع الصالون",
        "labelEn": "Salon type",
        "options": [
          {
            "value": "men",
            "labelAr": "رجالي",
            "labelEn": "Men",
            "keywords": []
          },
          {
            "value": "women",
            "labelAr": "سيدات",
            "labelEn": "Women",
            "keywords": []
          },
          {
            "value": "unisex",
            "labelAr": "رجالي وسيدات",
            "labelEn": "Men & women",
            "keywords": []
          }
        ],
        "unit": null,
        "filterable": true,
        "showOnCard": true,
        "sort": 1
      },
      {
        "key": "chairCount",
        "type": "TEXT",
        "labelAr": "عدد الكراسي",
        "labelEn": "Number of chairs",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 2
      },
      {
        "key": "services",
        "type": "MULTI_CHOICE",
        "labelAr": "الخدمات المتاحة بالصالون",
        "labelEn": "Services offered",
        "options": [
          {
            "value": "haircut",
            "labelAr": "حلاقة",
            "labelEn": "Haircut",
            "keywords": []
          },
          {
            "value": "beardStyling",
            "labelAr": "تشكيل اللحية",
            "labelEn": "Beard styling",
            "keywords": []
          },
          {
            "value": "womensHaircut",
            "labelAr": "قص شعر سيدات",
            "labelEn": "Women's haircut",
            "keywords": []
          },
          {
            "value": "hairDye",
            "labelAr": "صبغة شعر",
            "labelEn": "Hair dye",
            "keywords": []
          },
          {
            "value": "keratin",
            "labelAr": "كيراتين",
            "labelEn": "Keratin",
            "keywords": []
          },
          {
            "value": "manicure",
            "labelAr": "مانيكير",
            "labelEn": "Manicure",
            "keywords": []
          },
          {
            "value": "pedicure",
            "labelAr": "بيديكير",
            "labelEn": "Pedicure",
            "keywords": []
          },
          {
            "value": "skincare",
            "labelAr": "عناية بالبشرة",
            "labelEn": "Skincare",
            "keywords": []
          }
        ],
        "unit": null,
        "filterable": true,
        "showOnCard": false,
        "sort": 3
      },
      {
        "key": "booking",
        "type": "BOOL",
        "labelAr": "يتطلب حجز مسبق",
        "labelEn": "Requires booking",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 4
      },
      {
        "key": "walkIn",
        "type": "BOOL",
        "labelAr": "يقبل الدخول المباشر بدون حجز",
        "labelEn": "Accepts walk-ins",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 5
      },
      {
        "key": "waitTime",
        "type": "CHOICE",
        "labelAr": "متوسط وقت الانتظار",
        "labelEn": "Average wait time",
        "options": [
          {
            "value": "none",
            "labelAr": "لا يوجد انتظار",
            "labelEn": "No wait",
            "keywords": []
          },
          {
            "value": "under15",
            "labelAr": "أقل من 15 دقيقة",
            "labelEn": "Under 15 min",
            "keywords": []
          },
          {
            "value": "from15to30",
            "labelAr": "15-30 دقيقة",
            "labelEn": "15–30 min",
            "keywords": []
          },
          {
            "value": "over30",
            "labelAr": "أكثر من 30 دقيقة",
            "labelEn": "Over 30 min",
            "keywords": []
          }
        ],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 6
      },
      {
        "key": "priceRange",
        "type": "CHOICE",
        "labelAr": "فئة الأسعار",
        "labelEn": "Price range",
        "options": [
          {
            "value": "budget",
            "labelAr": "اقتصادي (أقل من 100ج)",
            "labelEn": "Budget (under 100 EGP)",
            "keywords": []
          },
          {
            "value": "mid",
            "labelAr": "متوسط (100-250ج)",
            "labelEn": "Mid-range (100–250 EGP)",
            "keywords": []
          },
          {
            "value": "premium",
            "labelAr": "مرتفع (250ج+)",
            "labelEn": "Premium (250+ EGP)",
            "keywords": []
          }
        ],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 7
      }
    ]
  },
  {
    "id": "cat_gym",
    "slug": "gym",
    "nameAr": "جيم",
    "nameEn": "Gym",
    "pluralAr": "جيم",
    "pluralEn": "Gyms",
    "icon": "barbell",
    "colorKey": "olive",
    "sort": 6,
    "supportsDoctors": false,
    "keywords": [
      "جيم",
      "نادي رياضي",
      "جمانزيوم",
      "gym",
      "fitness']::TEXT"
    ],
    "legacyType": PlaceType.GYM,
    "attributes": [
      {
        "key": "gymType",
        "type": "CHOICE",
        "labelAr": "نوع الجيم",
        "labelEn": "Gym type",
        "options": [
          {
            "value": "general",
            "labelAr": "جيم عام",
            "labelEn": "General gym",
            "keywords": []
          },
          {
            "value": "ladies",
            "labelAr": "لادي جيم (Ladies Only)",
            "labelEn": "Ladies only",
            "keywords": []
          },
          {
            "value": "mixed",
            "labelAr": "جيم عام ولادي (مختلط/أوقات منفصلة)",
            "labelEn": "General + ladies (separate times)",
            "keywords": []
          },
          {
            "value": "crossfit",
            "labelAr": "CrossFit",
            "labelEn": "CrossFit",
            "keywords": []
          },
          {
            "value": "yogaPilates",
            "labelAr": "يوغا وبيلاتيس",
            "labelEn": "Yoga & Pilates",
            "keywords": []
          },
          {
            "value": "martialArts",
            "labelAr": "فنون قتالية",
            "labelEn": "Martial arts",
            "keywords": []
          }
        ],
        "unit": null,
        "filterable": true,
        "showOnCard": true,
        "sort": 1
      },
      {
        "key": "activities",
        "type": "MULTI_CHOICE",
        "labelAr": "الأنشطة والتمارين المتاحة",
        "labelEn": "Activities & training",
        "options": [
          {
            "value": "cardio",
            "labelAr": "كارديو",
            "labelEn": "Cardio",
            "keywords": []
          },
          {
            "value": "weightlifting",
            "labelAr": "رفع أثقال",
            "labelEn": "Weightlifting",
            "keywords": []
          },
          {
            "value": "crossfit",
            "labelAr": "CrossFit",
            "labelEn": "CrossFit",
            "keywords": []
          },
          {
            "value": "yoga",
            "labelAr": "يوغا",
            "labelEn": "Yoga",
            "keywords": []
          },
          {
            "value": "pilates",
            "labelAr": "بيلاتيس",
            "labelEn": "Pilates",
            "keywords": []
          },
          {
            "value": "zumba",
            "labelAr": "زومبا",
            "labelEn": "Zumba",
            "keywords": []
          },
          {
            "value": "swimming",
            "labelAr": "سباحة",
            "labelEn": "Swimming",
            "keywords": []
          },
          {
            "value": "martialArts",
            "labelAr": "فنون قتالية",
            "labelEn": "Martial arts",
            "keywords": []
          },
          {
            "value": "boxing",
            "labelAr": "بوكسينج",
            "labelEn": "Boxing",
            "keywords": []
          },
          {
            "value": "spinning",
            "labelAr": "سبينينج",
            "labelEn": "Spinning",
            "keywords": []
          }
        ],
        "unit": null,
        "filterable": true,
        "showOnCard": false,
        "sort": 2
      },
      {
        "key": "personalTrainer",
        "type": "BOOL",
        "labelAr": "مدرب شخصي",
        "labelEn": "Personal trainer",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 3
      },
      {
        "key": "pool",
        "type": "BOOL",
        "labelAr": "حمام سباحة",
        "labelEn": "Swimming pool",
        "options": [],
        "unit": null,
        "filterable": true,
        "showOnCard": false,
        "sort": 4
      },
      {
        "key": "sauna",
        "type": "BOOL",
        "labelAr": "ساونا وجاكوزي",
        "labelEn": "Sauna / spa",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 5
      },
      {
        "key": "lockers",
        "type": "BOOL",
        "labelAr": "خزائن للأمانات",
        "labelEn": "Lockers",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 6
      },
      {
        "key": "cafeteria",
        "type": "BOOL",
        "labelAr": "كافيتريا / بار بروتين",
        "labelEn": "Cafeteria / protein bar",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 7
      },
      {
        "key": "parking",
        "type": "BOOL",
        "labelAr": "موقف سيارات",
        "labelEn": "Parking",
        "options": [],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 8
      },
      {
        "key": "subscriptions",
        "type": "MULTI_CHOICE",
        "labelAr": "أنظمة الاشتراك",
        "labelEn": "Membership plans",
        "options": [
          {
            "value": "monthly",
            "labelAr": "شهري",
            "labelEn": "Monthly",
            "keywords": []
          },
          {
            "value": "quarterly",
            "labelAr": "ربع سنوي",
            "labelEn": "Quarterly",
            "keywords": []
          },
          {
            "value": "semiAnnual",
            "labelAr": "نصف سنوي",
            "labelEn": "Semi-annual",
            "keywords": []
          },
          {
            "value": "annual",
            "labelAr": "سنوي",
            "labelEn": "Annual",
            "keywords": []
          },
          {
            "value": "daily",
            "labelAr": "يومي",
            "labelEn": "Daily",
            "keywords": []
          }
        ],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 9
      },
      {
        "key": "monthlyPrice",
        "type": "CHOICE",
        "labelAr": "فئة الاشتراك الشهري",
        "labelEn": "Monthly membership price",
        "options": [
          {
            "value": "under500",
            "labelAr": "أقل من 500ج",
            "labelEn": "Under 500 EGP",
            "keywords": []
          },
          {
            "value": "from500to1000",
            "labelAr": "500-1000ج",
            "labelEn": "500–1,000 EGP",
            "keywords": []
          },
          {
            "value": "from1000to2000",
            "labelAr": "1000-2000ج",
            "labelEn": "1,000–2,000 EGP",
            "keywords": []
          },
          {
            "value": "over2000",
            "labelAr": "أكثر من 2000ج",
            "labelEn": "Over 2,000 EGP",
            "keywords": []
          }
        ],
        "unit": null,
        "filterable": false,
        "showOnCard": false,
        "sort": 10
      }
    ]
  }
]
