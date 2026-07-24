import { create } from 'zustand'
import { User } from '@hawaleak/types'

interface AuthState {
  user: User | null
  token: string | null
  setUser: (user: User | null, token?: string | null) => void
  logout: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  setUser: (user, token = null) => set({ user, token }),
  logout: () => set({ user: null, token: null }),
}))
