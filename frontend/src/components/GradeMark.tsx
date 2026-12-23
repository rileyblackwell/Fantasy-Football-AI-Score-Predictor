import clsx from 'clsx'
import { CLOSE_CALL_POINTS, grade } from '../lib/grade'

/** A small check (within 5 points of the projection) or cross (further off) shown beside an actual score. */
export default function GradeMark({
  projected,
  actual,
  className,
}: {
  projected: number | null
  actual: number | null
  className?: string
}) {
  const result = grade(projected, actual)
  const label =
    result === 'hit'
      ? `Within ${CLOSE_CALL_POINTS} points of the projection`
      : `More than ${CLOSE_CALL_POINTS} points off the projection`

  return (
    <>
      {result ? (
        <span
          className={clsx(
            className,
            'inline-grid size-[18px] shrink-0 place-items-center rounded-full',
            result === 'hit'
              ? 'bg-[color-mix(in_oklab,var(--good)_14%,transparent)] text-good'
              : 'bg-[color-mix(in_oklab,var(--bad)_12%,transparent)] text-bad',
          )}
          role="img"
          aria-label={label}
          title={label}
        >
          <svg
            className="size-[10px]"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {result === 'hit' ? <path d="M2.5 6.3 5 8.7 9.5 3.6" /> : <path d="M3.5 3.5l5 5M8.5 3.5l-5 5" />}
          </svg>
        </span>
      ) : null}
    </>
  )
}
