import { useShareLink } from '../lib/hooks'

/** Copies a link to the page as it is now. Phones show only the icon. */
export default function ShareButton({ id }: { id: string }) {
  const { copied, share } = useShareLink()
  return (
    <button className="control control-action" id={id} type="button" aria-label="Copy link" onClick={share}>
      <svg
        className="size-4"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {copied ? (
          <path d="M5 13l4 4L19 7" />
        ) : (
          <>
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </>
        )}
      </svg>
      <span className="max-tab:sr-only" aria-live="polite">
        {copied ? 'Copied!' : 'Copy link'}
      </span>
    </button>
  )
}
