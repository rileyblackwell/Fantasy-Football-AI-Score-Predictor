import { Link, useLocation } from 'react-router'
import { shortName } from '../lib/format'
import { clearCompare, removeCompare, useCompareList } from '../lib/store'
import PlayerAvatar from './PlayerAvatar'

/** The floating tray of players picked for comparison, shown on every page but Start/Sit. */
export default function CompareTray() {
  const compareList = useCompareList()
  const visible = useLocation().pathname !== '/start-sit' && compareList.length > 0
  const compareTo = `/start-sit?p=${compareList.map((p) => p.player_id).join(',')}`

  return (
    <>
      {visible ? (
        <div className="animate-tray pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 max-nav:bottom-[88px] max-tab:px-3">
          <div
            className="card pointer-events-auto flex w-full max-w-[740px] flex-wrap items-center gap-2 bg-surface/95 px-4 py-2.5 shadow-card-hover backdrop-blur-md max-tab:px-3"
            role="region"
            aria-label="Quick compare tray"
          >
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {compareList.map((p) => (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 py-0.5 pr-1.5 pl-1 text-[12.5px] font-semibold"
                  key={p.player_id}
                >
                  <PlayerAvatar src={p.headshot_url} name={p.name} teamAbbr={p.team} size={22} />
                  <span className="max-w-[125px] truncate">{shortName(p.name)}</span>
                  <button
                    className="grid size-5 place-items-center rounded-full text-[14px] text-muted transition-colors hover:bg-surface-3 hover:text-fg"
                    type="button"
                    aria-label={`Remove ${p.name} from compare`}
                    onClick={() => removeCompare(p.player_id)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2">
              <button
                className="rounded-full px-2.5 py-1 text-[12.5px] font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-fg"
                id="compare-tray-clear"
                type="button"
                onClick={clearCompare}
              >
                Clear
              </button>
              <Link
                className="inline-flex items-center gap-1 rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-bold text-on-accent no-underline shadow-[0_1px_4px_color-mix(in_srgb,var(--accent)_40%,transparent)] transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.98]"
                id="compare-tray-open"
                to={compareTo}
              >
                {compareList.length === 1 ? 'Open Start/Sit →' : `Compare ${compareList.length} players →`}
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
