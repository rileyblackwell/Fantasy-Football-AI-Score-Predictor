import { type PointerEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react'
import clsx from 'clsx'
import { canRefract, rimImage } from '../lib/glass'

/** Whether a night banner is behind the element, so its glass should stay dark in the light theme. */
function useOverNight(ref: React.RefObject<HTMLElement | null>): boolean {
  const [night, setNight] = useState(true)
  useEffect(() => {
    function update() {
      const box = ref.current?.getBoundingClientRect()
      const banner = document.querySelector('.full-bleed')?.getBoundingClientRect()
      if (box) setNight(!!banner && banner.top < box.bottom && banner.bottom > box.top + box.height / 2)
    }
    // The page's height changes when a view loads, which can move a banner under the glass.
    const observer = new ResizeObserver(update)
    observer.observe(document.body)
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [ref])
  return night
}

/** The pane itself. It is a layer behind the content, because a filter on the content would blur the labels too. */
function Pane({ blur }: { blur: number }) {
  const pane = useRef<HTMLSpanElement>(null)
  const id = `glass-${useId().replace(/\W/g, '')}`
  const [rim, setRim] = useState<{ width: number; height: number; src: string } | null>(null)

  useEffect(() => {
    if (!canRefract || !pane.current) return
    const el = pane.current
    let timer = 0
    const draw = () => {
      const { offsetWidth: width, offsetHeight: height } = el
      if (width && height) setRim({ width, height, src: rimImage(width, height, height / 2, 20) })
    }
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer)
      timer = window.setTimeout(draw, 60)
    })
    observer.observe(el)
    return () => {
      window.clearTimeout(timer)
      observer.disconnect()
    }
  }, [])

  return (
    <span
      className="glass-pane"
      ref={pane}
      aria-hidden="true"
      style={rim ? { backdropFilter: `url(#${id}) saturate(1.5)` } : undefined}
    >
      {rim ? (
        <svg className="absolute" width="0" height="0">
          <filter id={id} x="0" y="0" width="100%" height="100%" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feFlood floodColor="rgb(128,128,128)" result="flat" />
            <feImage href={rim.src} x="0" y="0" width={rim.width} height={rim.height} preserveAspectRatio="none" result="rim" />
            <feMerge result="map">
              <feMergeNode in="flat" />
              <feMergeNode in="rim" />
            </feMerge>
            <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="soft" />
            <feDisplacementMap in="soft" in2="map" scale="54" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      ) : null}
    </span>
  )
}

/** The highlight in the glass follows the pointer. */
function moveShine(e: PointerEvent<HTMLElement>) {
  const box = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--shine-x', `${e.clientX - box.left}px`)
  e.currentTarget.style.setProperty('--shine-y', `${e.clientY - box.top}px`)
}

/** A floating piece of glass that bends the page behind it. */
export default function GlassIsland({ className, children }: { className?: string; children: ReactNode }) {
  const island = useRef<HTMLDivElement>(null)
  const night = useOverNight(island)
  return (
    <div className={clsx('glass-island', night && 'over-night', className)} ref={island} onPointerMove={moveShine}>
      <Pane blur={night ? 3 : 8} />
      {children}
    </div>
  )
}
