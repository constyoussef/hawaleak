"use client"

import { useEffect } from "react"

/**
 * Opts the page into scroll reveals: content is visible without JS, and with
 * reduced motion the CSS keeps it static. Elements carry `data-reveal`.
 */
export function RevealObserver() {
  useEffect(() => {
    const root = document.documentElement
    const items = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"))
    if (!("IntersectionObserver" in window) || items.length === 0) return
    // Whatever is already on screen stays put; only content below the fold animates in.
    for (const el of items) {
      if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add("is-visible")
    }
    root.classList.add("reveal-ready")
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("is-visible")
            io.unobserve(e.target)
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    )
    items.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])
  return null
}
