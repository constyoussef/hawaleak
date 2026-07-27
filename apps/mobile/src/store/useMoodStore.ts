import { create } from "zustand"

export interface MoodOption {
  id: string
  title: string
  iconName: string
  bgImage: string
  badge?: string
}

export const MOOD_OPTIONS: MoodOption[] = [
  {
    id: "quiet",
    title: "مكان هادي",
    iconName: "cafe-outline",
    bgImage:
      "https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=600&q=80",
  },
  {
    id: "food",
    title: "عايز آكل",
    iconName: "restaurant-outline",
    bgImage:
      "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80",
    badge: "مقترح",
  },
  {
    id: "nightout",
    title: "خروجة ليلية",
    iconName: "moon-outline",
    bgImage:
      "https://images.unsplash.com/photo-1517457373958-b7bdd4587205?auto=format&fit=crop&w=600&q=80",
  },
  {
    id: "work",
    title: "قعدة شغل",
    iconName: "laptop-outline",
    bgImage:
      "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=600&q=80",
  },
  {
    id: "shopping",
    title: "أماكن تسوق",
    iconName: "bag-handle-outline",
    bgImage:
      "https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=600&q=80",
  },
  {
    id: "gym",
    title: "جيم قريب",
    iconName: "fitness-outline",
    bgImage:
      "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=600&q=80",
  },
]

interface MoodState {
  selectedMoodId: string | null
  setSelectedMood: (id: string) => void
}

export const useMoodStore = create<MoodState>((set) => ({
  selectedMoodId: "food", // Default selected to match mockup
  setSelectedMood: (id) =>
    set((state) => ({
      selectedMoodId: state.selectedMoodId === id ? null : id,
    })),
}))
