import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'

export interface ReelItemData {
  id: string
  name: string
  nameAr?: string
  type: string
  lat: number
  lng: number
  crowdStatus: 'LOW' | 'MODERATE' | 'HIGH'
  coverImage: string
  images?: string[]
  videoUrl?: string
  likeCount: number
  saveCount: number
  rating: number
  distanceText: string
  tags: string[]
}

interface ReelsResponse {
  items: ReelItemData[]
  page: number
  pageSize: number
  hasMore: boolean
}

const API_BASE = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000'

const VIDEO_POOL = [
  'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4',
  'https://test-videos.co.uk/vids/jellyfish/mp4/h264/360/Jellyfish_360_10s_1MB.mp4',
  'https://test-videos.co.uk/vids/sintel/mp4/h264/360/Sintel_360_10s_1MB.mp4',
  'https://test-videos.co.uk/vids/tears-of-steel/mp4/h264/360/Tears_of_Steel_360_10s_1MB.mp4',
]

const IMAGE_POOL = [
  'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&w=1200&q=80',
]

const PLACE_NAMES = [
  'كافيه سكون',
  'مطعم السرايا',
  'نادي الطاقة Fitness Hub',
  'لاونج النيل الرئاسي',
  'مكتبة ومساحة عمل الفكر',
  'روفتوب الأهرامات',
  'كافيه البستان الهادئ',
  'مطعم بيت الشامي',
  'جيم فيت هب التخصصي',
  'حديقة الأزهر الخضراء',
]

const TOWNS = [
  'المعادي',
  'الزمالك',
  'القاهرة الجديدة',
  'مدينة نصر',
  'الشيخ زايد',
  'مصر الجديدة',
  'الدقي',
  '6 أكتوبر',
]

const TYPES = ['CAFE', 'RESTAURANT', 'GYM', 'LOUNGE', 'PARK']
const CROWD_STATUSES: ('LOW' | 'MODERATE' | 'HIGH')[] = ['LOW', 'MODERATE', 'HIGH']

export function generate1000ReelsPage(page: number = 1, pageSize: number = 10): ReelsResponse {
  const TOTAL_REELS = 1000
  const startIndex = (page - 1) * pageSize
  const endIndex = Math.min(startIndex + pageSize, TOTAL_REELS)

  const items: ReelItemData[] = []

  for (let i = startIndex; i < endIndex; i++) {
    const nameBase = PLACE_NAMES[i % PLACE_NAMES.length]
    const town = TOWNS[i % TOWNS.length]
    const type = TYPES[i % TYPES.length]
    const crowdStatus = CROWD_STATUSES[i % CROWD_STATUSES.length]
    const rating = Number((4.0 + (i % 10) * 0.1).toFixed(1))
    const distanceKm = Number(((i % 50) * 0.2 + 0.3).toFixed(1))

    items.push({
      id: `reel-${i + 1}`,
      name: `${nameBase} #${i + 1}`,
      nameAr: `${nameBase} - ${town} (${i + 1})`,
      type,
      lat: 30.0444 + (i % 20) * 0.002,
      lng: 31.2357 + (i % 20) * 0.002,
      crowdStatus,
      coverImage: IMAGE_POOL[i % IMAGE_POOL.length],
      videoUrl: VIDEO_POOL[i % VIDEO_POOL.length],
      likeCount: 150 + ((i * 37) % 4800),
      saveCount: 45 + ((i * 19) % 1900),
      rating,
      distanceText: `على بعد ${distanceKm} كم`,
      tags: [
        type === 'CAFE' ? 'كافيه' : type === 'RESTAURANT' ? 'مطعم' : 'جيم',
        crowdStatus === 'LOW' ? 'هدوء تام' : crowdStatus === 'MODERATE' ? 'معتدل' : 'مزدحم جداً',
        town,
      ],
    })
  }

  return {
    items,
    page,
    pageSize,
    hasMore: endIndex < TOTAL_REELS,
  }
}

async function fetchReelsPage({ pageParam = 1 }: { pageParam?: number }): Promise<ReelsResponse> {
  try {
    const res = await fetch(`${API_BASE}/places/reels?page=${pageParam}&pageSize=10`)
    if (!res.ok) {
      throw new Error(`Failed to fetch reels: ${res.status}`)
    }
    return await res.json()
  } catch (error) {
    console.warn('API fetchReels failed, returning 1000 mock reels feed page:', pageParam, error)
    return generate1000ReelsPage(pageParam, 10)
  }
}

export function useReels() {
  return useInfiniteQuery<ReelsResponse>({
    queryKey: ['reels-feed'],
    queryFn: ({ pageParam }) => fetchReelsPage({ pageParam: pageParam as number }),
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.page + 1 : undefined),
    initialPageParam: 1,
  })
}

export function useLikePlace() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (placeId: string) => {
      const res = await fetch(`${API_BASE}/places/${placeId}/like`, { method: 'POST' })
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reels-feed'] })
    },
  })
}

export function useSavePlace() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (placeId: string) => {
      const res = await fetch(`${API_BASE}/places/${placeId}/save`, { method: 'POST' })
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reels-feed'] })
    },
  })
}
