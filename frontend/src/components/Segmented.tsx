import { useRef } from 'react'
import clsx from 'clsx'
import { useMarker } from '../lib/marker'

interface Props<T extends string> {
  /** What the choice is about, for screen readers. */
  label: string
  options: (readonly [T, string])[]
  value: T
  onChange: (value: T) => void
  id?: string
  className?: string
}

/** A row of choices in a glass well, with a chip that slides to the one that is on. */
export default function Segmented<T extends string>({ label, options, value, onChange, id, className }: Props<T>) {
  const well = useRef<HTMLDivElement>(null)
  const marker = useRef<HTMLSpanElement>(null)
  useMarker(well, marker, value)

  return (
    <div className={clsx('segmented', className)} id={id} role="radiogroup" aria-label={label} ref={well}>
      <span className="glass-marker" ref={marker} aria-hidden="true" />
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={value === option}
          onClick={() => onChange(option)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
