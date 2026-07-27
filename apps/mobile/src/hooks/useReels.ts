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

async function fetchReelsPage({ pageParam = 1 }: { pageParam?: number }): Promise<ReelsResponse> {
  try {
    const res = await fetch(`${API_BASE}/places/reels?page=${pageParam}&pageSize=10`)
    if (!res.ok) {
      throw new Error(`Failed to fetch reels: ${res.status}`)
    }
    return await res.json()
  } catch (error) {
    console.warn('API fetchReels failed, returning fallback reels:', error)
    return {
      items: [
        {
          id: 'reel-1',
          name: 'كافيه سكون',
          nameAr: 'كافيه سكون',
          type: 'CAFE',
          lat: 30.0444,
          lng: 31.2357,
          crowdStatus: 'LOW',
          coverImage: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80',
          videoUrl: 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4',
          likeCount: 342,
          saveCount: 128,
          rating: 4.9,
          distanceText: 'على بعد 1.2 كم',
          tags: ['هدوء تام', 'كافيه', 'جلسات خارجية'],
        },
        {
          id: 'reel-2',
          name: 'مطعم السرايا',
          nameAr: 'مطعم السرايا',
          type: 'RESTAURANT',
          lat: 30.0500,
          lng: 31.2400,
          crowdStatus: 'MODERATE',
          coverImage: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80',
          videoUrl: 'https://test-videos.co.uk/vids/jellyfish/mp4/h264/360/Jellyfish_360_10s_1MB.mp4',
          likeCount: 512,
          saveCount: 230,
          rating: 4.8,
          distanceText: 'على بعد 2.5 كم',
          tags: ['معتدل', 'مطعم', 'عائلات'],
        },
        {
          id: 'reel-3',
          name: 'نادي الطاقة Fitness Hub',
          nameAr: 'نادي الطاقة',
          type: 'GYM',
          lat: 30.0600,
          lng: 31.2500,
          crowdStatus: 'HIGH',
          coverImage: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1200&q=80',
          videoUrl: 'https://test-videos.co.uk/vids/sintel/mp4/h264/360/Sintel_360_10s_1MB.mp4',
          likeCount: 890,
          saveCount: 410,
          rating: 4.7,
          distanceText: 'على بعد 3.8 كم',
          tags: ['مزدحم', 'جيم', 'لياقة'],
        },
      ],
      page: pageParam,
      pageSize: 10,
      hasMore: false,
    }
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
