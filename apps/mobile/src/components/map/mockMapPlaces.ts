import { PlaceType } from "@hawaleak/types"

export interface MapPlace {
  id: string
  name: string
  category: string
  type: PlaceType
  district: string
  distance: string
  crowdStatus: "LOW" | "MODERATE" | "HIGH"
  crowdLabel: string
  rating: number
  reviewCount: number
  image: string
  isSaved: boolean
  latitude: number
  longitude: number
  icon: "cafe" | "restaurant" | "cart" | "barber" | "medical"
}

export const MOCK_MAP_PLACES: MapPlace[] = [
  {
    id: "place-1",
    name: "كافيه سكون",
    category: "كافيه",
    type: PlaceType.CAFE,
    district: "المعادي",
    distance: "250 م",
    crowdStatus: "LOW",
    crowdLabel: "هادئ الآن",
    rating: 4.8,
    reviewCount: 128,
    image: "https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&q=80&w=600",
    isSaved: false,
    latitude: 29.9602,
    longitude: 31.2569,
    icon: "cafe",
  },
  {
    id: "place-2",
    name: "بيت الشامي",
    category: "مطعم",
    type: PlaceType.RESTAURANT,
    district: "المعادي",
    distance: "400 م",
    crowdStatus: "MODERATE",
    crowdLabel: "زحمة متوسطة",
    rating: 4.6,
    reviewCount: 95,
    image: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&q=80&w=600",
    isSaved: true,
    latitude: 29.9578,
    longitude: 31.2541,
    icon: "restaurant",
  },
  {
    id: "place-3",
    name: "صيدلية العزبي",
    category: "صيدلية",
    type: PlaceType.PHARMACY,
    district: "المعادي",
    distance: "600 م",
    crowdStatus: "LOW",
    crowdLabel: "هادئ الآن",
    rating: 4.9,
    reviewCount: 210,
    image: "https://images.unsplash.com/photo-1586015555751-63bb77f4322a?auto=format&fit=crop&q=80&w=600",
    isSaved: false,
    latitude: 29.9625,
    longitude: 31.2612,
    icon: "medical",
  },
  {
    id: "place-4",
    name: "سوبرماركت سعودي",
    category: "سوبرماركت",
    type: PlaceType.SUPERMARKET,
    district: "المعادي",
    distance: "850 م",
    crowdStatus: "HIGH",
    crowdLabel: "مزدحم للغاية",
    rating: 4.5,
    reviewCount: 340,
    image: "https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&q=80&w=600",
    isSaved: false,
    latitude: 29.965,
    longitude: 31.2505,
    icon: "cart",
  },
]
