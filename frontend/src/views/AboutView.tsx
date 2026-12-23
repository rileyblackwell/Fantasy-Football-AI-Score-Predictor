import { Fragment, type CSSProperties } from 'react'
import { featureLabel, POSITION_NAMES, relativeTime } from '../lib/format'
import { useSummary } from '../lib/summary'
import GradeMark from '../components/GradeMark'
import PageHero from '../components/PageHero'
import PosChip from '../components/PosChip'
import StateMessage from '../components/StateMessage'
import StatTile from '../components/StatTile'

const section = 'card mt-[18px] px-6 py-[22px] max-tab:px-4 max-tab:py-[18px]'

export default function AboutView() {
  const { summary, summaryError: error } = useSummary()
  const model = summary?.model ?? null
  const metrics = model?.metrics ?? {}
  const improvement =
    metrics.model_mae && metrics.baseline_mae ? ((1 - metrics.model_mae / metrics.baseline_mae) * 100).toFixed(1) : null
  const maxShare = Math.max(0.01, ...(model?.feature_importance ?? []).map((f) => f.share))

  return (
    <section>
      <PageHero
        eyebrow="Under the hood"
        title={
          <>
            How the <span>AI</span> works
          </>
        }
      >
        <p>
          A gradient-boosted machine-learning model trained on every regular-season game since 2016, retrained every
          morning.
        </p>
      </PageHero>
      {error ? (
        <div className="card mt-[18px]">
          <StateMessage kind="error" title="Couldn't load model details">
            <span>{error}</span>
          </StateMessage>
        </div>
      ) : model ? (
        <Fragment>
          <div className="mt-[18px] grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
            <StatTile label="Average miss (PPR points)" value={`±${metrics.model_mae?.toFixed(2) ?? '–'}`}>
              Tested on the full {metrics.holdout_season} season
            </StatTile>
            <StatTile label="Better than season average" value={improvement !== null ? `${improvement}%` : '–'}>
              Baseline misses by ±{metrics.baseline_mae?.toFixed(2)}
            </StatTile>
            <StatTile label="Training games" value={model.training_rows.toLocaleString()}>
              Trained in {model.training_seconds}
              s, {relativeTime(model.trained_at)}
            </StatTile>
          </div>
          <div className="card mt-[18px] pt-[22px] pb-1.5 max-tab:pt-[18px] max-tab:pb-1">
            <h2 className="section-title px-6 max-tab:px-4">Accuracy by position</h2>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Position</th>
                    <th className="text-right">Games tested</th>
                    <th className="text-right">Model miss</th>
                    <th className="text-right">Season-average miss</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(metrics.by_position ?? {}).map(([pos, m]) => (
                    <tr key={pos}>
                      <td>
                        <PosChip pos={String(pos)} />
                        <span className="ml-2 text-muted max-tab:hidden">{POSITION_NAMES[pos]}</span>
                      </td>
                      <td className="text-right">{m.rows.toLocaleString()}</td>
                      <td className="text-right font-semibold">±{m.model_mae.toFixed(2)}</td>
                      <td className="text-right text-muted">±{m.baseline_mae.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className={section}>
            <h2 className="section-title">What the model leans on</h2>
            {model.feature_importance.map((f) => (
              <div
                className="grid grid-cols-[minmax(120px,240px)_1fr_52px] items-center gap-3 py-1.5 text-[14px] max-tab:grid-cols-[minmax(100px,40%)_1fr_46px] max-tab:gap-2.5 max-tab:text-[13px]"
                key={f.feature}
              >
                <span className="truncate">{featureLabel(f.feature)}</span>
                <span className="h-2 overflow-hidden rounded-sm bg-surface-2">
                  <span
                    className="block h-full rounded-sm bg-bar"
                    style={{ width: `${(f.share / maxShare) * 100}%` } as CSSProperties}
                  />
                </span>
                <span className="text-right text-muted tabular-nums">{(f.share * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
          <div className={section}>
            <h2 className="section-title">The pipeline</h2>
            <ol className="m-0 grid max-w-[780px] list-decimal gap-3 pl-[22px] leading-[1.6] marker:font-bold marker:text-accent">
              <li>
                <strong>Data.</strong> Weekly box scores, schedules, Vegas lines, rosters and injury reports come from
                nflverse's free public datasets.
              </li>
              <li>
                <strong>Features.</strong> For each player and week, the model only sees what was known before kickoff:
                recent scoring, usage (targets, carries, attempts), the team's Vegas-implied points, and how many points
                the opponent has allowed to that position.
              </li>
              <li>
                <strong>Training.</strong> LightGBM models for PPR and standard scoring retrain each day on a small CPU
                job; half-PPR is the average of the two. Team defenses are scored on sacks, turnovers, touchdowns,
                safeties, blocked kicks and points allowed.
              </li>
              <li>
                <strong>Honesty check.</strong> Accuracy above comes from a model that never saw the season it was
                tested on. Past weeks of this season are also projected by a model trained only on earlier seasons.
              </li>
            </ol>
          </div>
          <div className={section}>
            <h2 className="section-title">The Accurate column</h2>
            <ul className="m-0 grid max-w-[780px] list-none gap-3 p-0 leading-[1.6]">
              <li className="flex items-start gap-2.5">
                <GradeMark className="mt-[3px]" projected={10} actual={10} />
                <span>
                  <strong>Check:</strong> the player's real score landed within 5 points of the projection, over or
                  under. Projected 14.2 and scored 17.0 or 9.5? That's a check. Exactly 5 points off still counts.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <GradeMark className="mt-[3px]" projected={10} actual={20} />
                <span>
                  <strong>Cross:</strong> the real score was more than 5 points away from the projection.
                </span>
              </li>
            </ul>
            <p className="mt-3 mb-0 max-w-[780px] leading-[1.6] text-muted">
              You'll find it on past weeks of the Projections page and in each player's game log. Grades use the numbers
              on screen, in the scoring format you've picked. Players who didn't play aren't graded. From the week the
              site went live, we grade the projection that was published before kickoff, which is locked and never
              changed afterwards. Earlier weeks are graded against a backtest from a model trained only on earlier
              seasons, so it never saw the games it's graded on. The Scorecard adds up how often we've been within 5
              points.
            </p>
          </div>
        </Fragment>
      ) : (
        <div className="mt-[18px] space-y-[18px]" aria-busy="true" aria-label="Loading model details">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
            {Array.from({ length: 3 }, (_, k) => k + 1).map((n) => (
              <div className="card grid gap-2.5 px-5 py-4" key={n}>
                <span className="skeleton h-3 w-32" />
                <span className="skeleton h-9 w-24" />
                <span className="skeleton h-3 w-36" />
              </div>
            ))}
          </div>
          <div className="card px-6 py-[22px] max-tab:px-4 max-tab:py-[18px]">
            <span className="skeleton mb-5 h-5 w-44" />
            <div className="grid gap-3">
              {Array.from({ length: 6 }, (_, k) => k + 1).map((n) => (
                <div className="flex items-center gap-3" key={n}>
                  <span className="skeleton h-3.5 w-36 shrink-0" />
                  <span className="skeleton h-2.5 flex-1" style={{ maxWidth: `${90 - n * 10}%` } as CSSProperties} />
                  <span className="skeleton ml-auto h-3.5 w-10" />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
