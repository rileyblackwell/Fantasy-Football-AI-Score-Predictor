import type { Scoring } from '../lib/api'
import { SCORING_NAMES } from '../lib/format'
import { setScoring, useScoring } from '../lib/store'

/** The scoring format, for the controls of any page whose points depend on it. */
export default function ScoringSelect({ id }: { id: string }) {
  return (
    <select
      className="control control-select shrink-0"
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
