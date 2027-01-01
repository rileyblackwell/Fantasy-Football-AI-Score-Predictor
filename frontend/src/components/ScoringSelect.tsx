import type { Scoring } from '../lib/api'
import { SCORING_NAMES } from '../lib/format'
import { setScoring, useScoring } from '../lib/store'

/**
 * The scoring format, for the controls of any page whose points depend on it. Wide windows have the same
 * choice in the nav bar, so it hides there.
 */
export default function ScoringSelect({ id }: { id: string }) {
  return (
    <select
      className="control control-select shrink-0 wide:hidden"
      id={id}
      value={useScoring()}
      aria-label="Scoring format"
      onChange={(e) => setScoring(e.target.value as Scoring)}
    >
      {Object.entries(SCORING_NAMES).map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </select>
  )
}
