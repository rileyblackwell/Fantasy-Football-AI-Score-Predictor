import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react'

interface Edge {
  at: number
  speed: number
}

/** What marks a link or a choice as the current one. Only one of them can be visible at a time. */
const CURRENT = '[aria-current="page"], [aria-checked="true"], [data-on]'

function findCurrent(row: HTMLElement | null): HTMLElement | undefined {
  return [...(row?.querySelectorAll<HTMLElement>(CURRENT) ?? [])].find((el) => el.offsetWidth > 0)
}

const calm = window.matchMedia('(prefers-reduced-motion: reduce)')

/**
 * Slides a marker under the current item in a row of links or buttons. Its two sides are separate springs and the one in
 * front is quicker, so the marker stretches as it travels and then settles into shape.
 */
export function useMarker(nav: RefObject<HTMLElement | null>, marker: RefObject<HTMLElement | null>, page: string) {
  const sides = useRef<{ left: Edge; right: Edge } | null>(null)

  useLayoutEffect(() => {
    const link = findCurrent(nav.current)
    const el = marker.current
    if (!el) return
    el.style.opacity = link ? '1' : '0'
    if (!link) {
      sides.current = null
      return
    }
    const goal = { left: link.offsetLeft, right: link.offsetLeft + link.offsetWidth }
    const draw = ({ left, right }: { left: Edge; right: Edge }) => {
      el.style.transform = `translateX(${left.at}px)`
      el.style.width = `${right.at - left.at}px`
    }
    if (!sides.current || calm.matches) {
      sides.current = { left: { at: goal.left, speed: 0 }, right: { at: goal.right, speed: 0 } }
      draw(sides.current)
      return
    }

    const { left, right } = sides.current
    const goingRight = goal.left > left.at
    const pull = (side: Edge, to: number, stiffness: number, dt: number) => {
      side.speed += (stiffness * (to - side.at) - 27 * side.speed) * dt
      side.at += side.speed * dt
    }
    let last = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const dt = Math.min(0.032, Math.max(0, now - last) / 1000) / 4
      last = now
      for (let i = 0; i < 4; i++) {
        pull(left, goal.left, goingRight ? 190 : 420, dt)
        pull(right, goal.right, goingRight ? 420 : 190, dt)
      }
      const distance = Math.abs(goal.left - left.at) + Math.abs(goal.right - right.at)
      if (distance + Math.abs(left.speed) + Math.abs(right.speed) < 0.6) {
        sides.current = { left: { at: goal.left, speed: 0 }, right: { at: goal.right, speed: 0 } }
        draw(sides.current)
        return
      }
      draw({ left, right })
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [nav, marker, page])

  // A new window size or a late font moves the links, and the marker goes with them at once.
  useEffect(() => {
    if (!nav.current) return
    const observer = new ResizeObserver(() => {
      const link = findCurrent(nav.current)
      if (!link || !marker.current) return
      const left = { at: link.offsetLeft, speed: 0 }
      const right = { at: link.offsetLeft + link.offsetWidth, speed: 0 }
      sides.current = { left, right }
      marker.current.style.transform = `translateX(${left.at}px)`
      marker.current.style.width = `${right.at - left.at}px`
    })
    observer.observe(nav.current)
    for (const link of nav.current.querySelectorAll('a, button')) observer.observe(link)
    return () => observer.disconnect()
  }, [nav, marker])
}
