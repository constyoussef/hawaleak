"use client"

import { useEffect, useRef } from "react"
import mapboxgl from "mapbox-gl"
import { adminMap } from "@hawaleak/tokens"
import "mapbox-gl/dist/mapbox-gl.css"
import type { Point } from "@/lib/buildings/point"
import { boundsOf, circleRing, initialView, roundCoord } from "@/lib/map/pin"

export type MapStyle = "streets" | "satellite"

export const STYLE_URL: Record<MapStyle, string> = {
  streets: "mapbox://styles/mapbox/streets-v12",
  satellite: "mapbox://styles/mapbox/satellite-streets-v12",
}

/** A coloured marker that is only drawn (never dragged). */
export interface PinMarker extends Point {
  /** A key that is stable between renders. */
  id: string
  color: string
  /** Shown as a tooltip. */
  label?: string
}

export interface PinMapProps {
  token: string
  style: MapStyle
  /** The pin: dragged / clicked into place unless `readOnly`. */
  point: Point | null
  onMove?: (point: Point) => void
  readOnly?: boolean
  /** Drawn only; the map fits to them when there is no pin. */
  markers?: PinMarker[]
  areaCircle?: { center: Point; radiusM: number }
  areaCenter?: Point | null
  ariaLabel: string
  onError?: () => void
  className?: string
}

const PIN_COLOR = adminMap.pin
const CIRCLE_SOURCE = "area-circle"

/**
 * The raw Mapbox GL map behind PinPicker. Client-only (it is loaded with
 * `next/dynamic`, ssr: false). One map per mount; props are applied by
 * effects so the map is never rebuilt while staff type or drag.
 */
export default function PinMap({ token, style, point, onMove, readOnly = false, markers = [], areaCircle, areaCenter, ariaLabel, onError, className }: PinMapProps) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<mapboxgl.Map | null>(null)
  const pin = useRef<mapboxgl.Marker | null>(null)
  const extra = useRef<mapboxgl.Marker[]>([])
  // Latest props for handlers registered once.
  const live = useRef({ onMove, readOnly, areaCircle, onError })
  useEffect(() => {
    live.current = { onMove, readOnly, areaCircle, onError }
  })
  const first = useRef({ point, markers, areaCenter, style })

  const drawCircle = () => {
    const m = map.current
    if (!m || !m.isStyleLoaded()) return
    const circle = live.current.areaCircle
    const src = m.getSource(CIRCLE_SOURCE) as mapboxgl.GeoJSONSource | undefined
    if (!circle) {
      if (m.getLayer(`${CIRCLE_SOURCE}-line`)) m.removeLayer(`${CIRCLE_SOURCE}-line`)
      if (m.getLayer(`${CIRCLE_SOURCE}-fill`)) m.removeLayer(`${CIRCLE_SOURCE}-fill`)
      if (src) m.removeSource(CIRCLE_SOURCE)
      return
    }
    // No `GeoJSON.*` annotation: that global comes from a transitive @types package the Docker install doesn't hoist.
    const data = {
      type: "Feature" as const,
      properties: {},
      geometry: { type: "Polygon" as const, coordinates: [circleRing(circle.center, circle.radiusM)] },
    }
    if (src) return void src.setData(data)
    m.addSource(CIRCLE_SOURCE, { type: "geojson", data })
    m.addLayer({ id: `${CIRCLE_SOURCE}-fill`, type: "fill", source: CIRCLE_SOURCE, paint: { "fill-color": PIN_COLOR, "fill-opacity": 0.12 } })
    m.addLayer({ id: `${CIRCLE_SOURCE}-line`, type: "line", source: CIRCLE_SOURCE, paint: { "line-color": PIN_COLOR, "line-width": 2 } })
  }

  // Create the map once.
  useEffect(() => {
    if (!box.current) return
    const init = first.current
    const { center, zoom } = initialView(init.point, init.areaCenter ?? init.markers[0] ?? null)
    let m: mapboxgl.Map
    try {
      mapboxgl.accessToken = token
      m = new mapboxgl.Map({
        container: box.current,
        style: STYLE_URL[init.style],
        center: [center.lng, center.lat],
        zoom,
        attributionControl: true,
        cooperativeGestures: false,
      })
    } catch {
      live.current.onError?.()
      return
    }
    map.current = m
    m.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-left")
    m.on("style.load", drawCircle)
    m.on("error", (e) => {
      // A bad token or a blocked style stops the map from ever drawing.
      const status = (e.error as { status?: number } | undefined)?.status
      if (status === 401 || status === 403) live.current.onError?.()
    })
    m.on("click", (e) => {
      if (live.current.readOnly) return
      live.current.onMove?.({ lat: roundCoord(e.lngLat.lat), lng: roundCoord(e.lngLat.lng) })
    })
    return () => {
      m.remove()
      map.current = null
      pin.current = null
      extra.current = []
    }
  }, [token])

  // Style toggle.
  useEffect(() => {
    map.current?.setStyle(STYLE_URL[style])
  }, [style])

  // The area circle.
  const circleKey = areaCircle ? `${areaCircle.center.lat},${areaCircle.center.lng},${areaCircle.radiusM}` : ""
  useEffect(() => {
    drawCircle()
  }, [circleKey, style])

  // The pin.
  const lat = point?.lat
  const lng = point?.lng
  useEffect(() => {
    const m = map.current
    if (!m) return
    if (lat === undefined || lng === undefined) {
      pin.current?.remove()
      pin.current = null
      return
    }
    if (!pin.current) {
      const marker = new mapboxgl.Marker({ color: PIN_COLOR, draggable: !readOnly }).setLngLat([lng, lat]).addTo(m)
      marker.on("dragend", () => {
        const at = marker.getLngLat()
        live.current.onMove?.({ lat: roundCoord(at.lat), lng: roundCoord(at.lng) })
      })
      pin.current = marker
    } else {
      pin.current.setLngLat([lng, lat])
      pin.current.setDraggable(!readOnly)
    }
    // Typing a point that is off screen brings the map to it.
    if (!m.getBounds()?.contains([lng, lat])) m.easeTo({ center: [lng, lat], duration: 400 })
  }, [lat, lng, readOnly])

  // Other markers (reference points, evidence).
  const markersKey = markers.map((p) => `${p.id}:${p.lat},${p.lng},${p.color}`).join("|")
  useEffect(() => {
    const m = map.current
    if (!m) return
    extra.current.forEach((x) => x.remove())
    extra.current = markers.map((p) => {
      const marker = new mapboxgl.Marker({ color: p.color, scale: 0.75 }).setLngLat([p.lng, p.lat]).addTo(m)
      if (p.label) marker.getElement().title = p.label
      return marker
    })
    // With no pin yet, show everything there is.
    const bounds = boundsOf(markers)
    if (lat === undefined && bounds) m.fitBounds([[bounds[0], bounds[1]], [bounds[2], bounds[3]]], { padding: 60, maxZoom: 18, duration: 0 })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- markersKey stands for markers
  }, [markersKey])

  return <div ref={box} role="application" aria-label={ariaLabel} dir="ltr" className={className} />
}
