import clsx from 'clsx'

/** The gold football that stands for the site. */
export default function Football({ className }: { className?: string }) {
  return (
    <svg className={clsx('football', className)} viewBox="0 0 40 40" aria-hidden="true">
      <path fill="#ffd21f" d="M5 35C2 18 18 2 35 5C38 22 22 38 5 35Z" />
      <path fill="none" stroke="#06131f" strokeWidth="2.6" strokeLinecap="round" d="M13 27 27 13M15 20l5 5M20 15l5 5" />
    </svg>
  )
}
