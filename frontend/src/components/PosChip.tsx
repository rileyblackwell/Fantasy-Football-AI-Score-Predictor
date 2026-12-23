import clsx from 'clsx'

// Full class names are spelled out so Tailwind can find them.
const COLORS: Record<string, string> = {
  QB: 'text-pos-qb bg-pos-qb/15',
  RB: 'text-pos-rb bg-pos-rb/15',
  WR: 'text-pos-wr bg-pos-wr/15',
  TE: 'text-pos-te bg-pos-te/15',
  DST: 'text-pos-dst bg-pos-dst/15',
}

/** A position in its color, with the player's rank at it when given: "RB" or "RB1". */
export default function PosChip({
  pos,
  rank,
  onDark = false,
}: {
  pos: string
  rank?: number | null
  onDark?: boolean
}) {
  const colors = onDark ? 'text-white bg-white/16' : (COLORS[pos] ?? 'text-muted bg-surface-2')

  return (
    <span
      className={clsx(
        colors,
        'inline-block min-w-[34px] rounded-full px-2 py-px text-center text-[12px] leading-[1.45] font-bold whitespace-nowrap',
      )}
    >
      {pos === 'DST' ? 'D/ST' : pos}
      {rank}
    </span>
  )
}
