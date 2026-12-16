import type { ComponentType, ReactNode } from 'react'
import type { Category, PublicPlace } from '@hawaleak/types'
import type { Accent } from './shared/tint'

/** What a world's list screen is given by the category route. */
export interface WorldListProps {
  category: Category
  /** The route's `?openNow=` param: "1" starts with the filter on, "0" off. */
  openNowParam?: string
}

/** What a world's place page is given by the place route. */
export interface WorldProfileProps {
  place: PublicPlace
}

/** A small decorative mark drawn in a world's own language, for its home tile. */
export interface TileMotifProps {
  /** The world's tint (a category foreground colour). */
  tint: string
}

/** One category's whole experience: a list screen, optionally a place page, and the motif on its home tile. */
export interface World {
  List: ComponentType<WorldListProps>
  /** Absent: the place route uses the shared profile. */
  Profile?: ComponentType<WorldProfileProps>
  /** A frame (theme, backdrop) the place route puts around its loading and error states, so the page does not flash another look on the way in. */
  Frame?: ComponentType<{ children: ReactNode }>
  /** The world's own colour, when its category's `colorKey` would clash with another world. */
  accent?: Accent
  tile: ComponentType<TileMotifProps>
}
