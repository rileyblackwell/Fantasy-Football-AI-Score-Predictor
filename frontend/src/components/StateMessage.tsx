import { Fragment, type ReactNode } from 'react'
import clsx from 'clsx'

interface Props {
  kind?: 'loading' | 'empty' | 'error'
  title?: string
  icon?: string
  children?: ReactNode
}

/** The loading, empty and error message shown in place of a page's content. */
export default function StateMessage({ kind = 'empty', title = '', icon = '', children }: Props) {
  return (
    <div
      className="flex flex-col items-center gap-1.5 px-5 py-14 text-center text-balance text-muted"
      role={kind === 'error' ? 'alert' : undefined}
      aria-busy={kind === 'loading' ? 'true' : undefined}
    >
      {kind === 'loading' ? (
        <span
          className="mb-1.5 size-[26px] animate-[spin_0.8s_linear_infinite] rounded-full border-3 border-surface-3 border-t-accent"
          aria-hidden="true"
        />
      ) : kind === 'error' || icon ? (
        <span
          className={clsx(
            'mb-1.5 grid size-11 place-items-center rounded-full border text-[18px] shadow-xs',
            kind === 'error' ? 'border-bad/25 bg-bad/10 text-bad' : 'border-line bg-surface-2 text-muted',
          )}
          aria-hidden="true"
        >
          {kind === 'error' ? (
            <Fragment>!</Fragment>
          ) : icon === 'search' ? (
            <svg
              className="size-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          ) : icon === 'trend' ? (
            <svg
              className="size-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 17l6-6 4 4 8-8" />
              <path d="M17 7h4v4" />
            </svg>
          ) : icon === 'calendar' ? (
            <svg
              className="size-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
          ) : icon === 'football' ? (
            <svg
              className="size-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <ellipse cx="12" cy="12" rx="9" ry="5.5" transform="rotate(-35 12 12)" />
              <path d="M9.5 14.5l5-5M10.5 11.5l2 2M12.5 9.5l2 2" />
            </svg>
          ) : (
            <Fragment>{icon}</Fragment>
          )}
        </span>
      ) : null}
      {title ? <span className="text-[16px] font-bold text-fg">{title}</span> : null}
      {children}
    </div>
  )
}
