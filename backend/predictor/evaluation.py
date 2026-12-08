"""The eval gate: a model change ships only when a season-by-season backtest shows it is better.

Each test season is projected by a model trained only on earlier seasons, exactly like the live
backtest. A challenger passes the gate when, against the champion on the same games, it:

1. has a lower average error (MAE, PPR points) across the test seasons,
2. wins at least ``MIN_SEASON_WINS`` of them,
3. is no worse than ``MAX_POSITION_SLIP`` points at any position,
4. ranks players at least as well (``MAX_RANK_SLIP``): week-by-week rank correlation within each position,
5. and the gain is not luck: resampling whole weeks, the 95% upper bound of the error change stays
   below zero.

It also guards the champion itself: on complete seasons its error must stay within
``MAX_CHAMPION_DRIFT`` of the recorded baseline (``eval_baseline.json``), so a change to shared feature
code can't quietly make the live model worse.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

from .modeling import NUM_ROUNDS, ModelSpec, train, training_rows

MIN_SEASON_WINS_SHARE = 0.8  # 4 of 5 seasons
MAX_POSITION_SLIP = 0.03
MAX_RANK_SLIP = 0.002
MAX_CHAMPION_DRIFT = 0.01
BOOTSTRAP_ROUNDS = 2000
BASELINE_PATH = Path(__file__).with_name("eval_baseline.json")
RANKED_MIN_POINTS = 5.0  # rank correlation covers players either model projects for 5+ points


def backtest(frame: pd.DataFrame, spec: ModelSpec, seasons: list[int], num_rounds: int = NUM_ROUNDS) -> pd.DataFrame:
    """PPR projections for every played game in ``seasons``, each season from a model trained on earlier ones."""
    parts = []
    for season in seasons:
        test = training_rows(frame[frame["season"] == season])
        history = frame[frame["season"] < season]
        if test.empty or training_rows(history).empty:
            continue
        models = train(history, num_rounds=num_rounds, spec=spec)
        parts.append(
            pd.DataFrame(
                {
                    "season": test["season"].astype(int).values,
                    "week": test["week"].astype(int).values,
                    "player_id": test["player_id"].values,
                    "position": test["position"].values,
                    "actual": test["fantasy_points_ppr"].astype(float).values,
                    "pred": models.predict(test)["ppr"].values,
                }
            )
        )
    return pd.concat(parts, ignore_index=True) if parts else pd.DataFrame(
        columns=["season", "week", "player_id", "position", "actual", "pred"]
    )


def _mae(err: pd.Series) -> float:
    return round(float(err.abs().mean()), 4)


def season_mae(rows: pd.DataFrame) -> dict[int, float]:
    return {int(s): _mae(g["pred"] - g["actual"]) for s, g in rows.groupby("season")}


def rank_correlation(rows: pd.DataFrame, pred_col: str, include: pd.Series) -> float:
    """Average Spearman correlation between projection and result, per week and position (not D/ST)."""
    scores = []
    sub = rows[include & (rows["position"] != "DST")]
    for _, g in sub.groupby(["season", "week", "position"]):
        if len(g) >= 5:
            corr = g[pred_col].rank().corr(g["actual"].rank())
            if not np.isnan(corr):
                scores.append(corr)
    return round(float(np.mean(scores)), 4) if scores else float("nan")


def compare(champion: pd.DataFrame, challenger: pd.DataFrame, seed: int = 7) -> dict:
    """Score a challenger against the champion on the games both projected, and apply the gate."""
    keys = ["season", "week", "player_id"]
    both = champion.merge(challenger[keys + ["pred"]], on=keys, suffixes=("_a", "_b"))
    both["err_a"] = (both["pred_a"] - both["actual"]).abs()
    both["err_b"] = (both["pred_b"] - both["actual"]).abs()

    seasons = {}
    for s, g in both.groupby("season"):
        seasons[int(s)] = {"rows": int(len(g)), "champion": _mae(g["pred_a"] - g["actual"]),
                           "challenger": _mae(g["pred_b"] - g["actual"])}
    positions = {}
    for pos, g in both.groupby("position"):
        positions[str(pos)] = {"rows": int(len(g)), "champion": _mae(g["pred_a"] - g["actual"]),
                               "challenger": _mae(g["pred_b"] - g["actual"])}
    avg_a = round(float(np.mean([v["champion"] for v in seasons.values()])), 4)
    avg_b = round(float(np.mean([v["challenger"] for v in seasons.values()])), 4)
    wins = sum(v["challenger"] < v["champion"] for v in seasons.values())

    ranked = both[["pred_a", "pred_b"]].max(axis=1) >= RANKED_MIN_POINTS
    rank_a = rank_correlation(both, "pred_a", ranked)
    rank_b = rank_correlation(both, "pred_b", ranked)

    # Resample whole weeks to see whether the gain would survive a different draw of games.
    weekly = both.assign(diff=both["err_b"] - both["err_a"]).groupby(["season", "week"])["diff"].agg(["sum", "count"])
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, len(weekly), size=(BOOTSTRAP_ROUNDS, len(weekly)))
    sums, counts = weekly["sum"].to_numpy()[idx].sum(axis=1), weekly["count"].to_numpy()[idx].sum(axis=1)
    boot = sums / counts
    upper = round(float(np.quantile(boot, 0.95)), 4)
    mean_change = round(float(weekly["sum"].sum() / weekly["count"].sum()), 4)

    checks = {
        "lower_average_error": avg_b < avg_a,
        "wins_most_seasons": wins >= np.ceil(MIN_SEASON_WINS_SHARE * len(seasons)),
        "no_position_slips": all(v["challenger"] - v["champion"] <= MAX_POSITION_SLIP for v in positions.values()),
        "ranks_as_well": not (rank_b < rank_a - MAX_RANK_SLIP),
        "gain_is_not_luck": upper < 0,
    }
    return {
        "seasons": seasons,
        "positions": positions,
        "average": {"champion": avg_a, "challenger": avg_b},
        "season_wins": f"{wins} of {len(seasons)}",
        "rank_correlation": {"champion": rank_a, "challenger": rank_b},
        "error_change": {"mean": mean_change, "upper_95": upper},
        "checks": checks,
        "passed": all(checks.values()),
    }


def load_baseline() -> dict[int, float]:
    if not BASELINE_PATH.exists():
        return {}
    return {int(k): float(v) for k, v in json.loads(BASELINE_PATH.read_text())["champion_mae"].items()}


def save_baseline(maes: dict[int, float], name: str) -> None:
    BASELINE_PATH.write_text(
        json.dumps({"champion": name, "champion_mae": {str(k): v for k, v in sorted(maes.items())}}, indent=2) + "\n"
    )


def champion_drift(maes: dict[int, float], complete: list[int]) -> dict:
    """How the champion's error on complete seasons compares with the recorded baseline."""
    base = load_baseline()
    drift = {s: round(maes[s] - base[s], 4) for s in complete if s in maes and s in base}
    worst = max(drift.values()) if drift else 0.0
    return {"by_season": drift, "passed": worst <= MAX_CHAMPION_DRIFT}


def summary_markdown(champion_name: str, champion_maes: dict, drift: dict, result: dict | None, challenger_name: str | None) -> str:
    """A readable report for the GitHub Actions run summary."""
    lines = ["## Model eval gate", ""]
    lines.append(f"Champion **{champion_name}** error by season (MAE, PPR): "
                 + ", ".join(f"{s}: {v:.3f}" for s, v in sorted(champion_maes.items())))
    if drift["by_season"]:
        status = "OK" if drift["passed"] else f"FAILED (more than {MAX_CHAMPION_DRIFT} worse than baseline)"
        lines.append(f"Champion vs recorded baseline on complete seasons: {status} "
                     + ", ".join(f"{s}: {v:+.3f}" for s, v in sorted(drift["by_season"].items())))
    lines.append("")
    if result is None:
        lines.append("No challenger is set, so there is nothing to promote.")
        return "\n".join(lines) + "\n"
    verdict = "PASSED" if result["passed"] else "FAILED"
    lines += [f"### Challenger **{challenger_name}**: {verdict}", "",
              "| Season | Games | Champion MAE | Challenger MAE |", "| --- | --- | --- | --- |"]
    for s, v in sorted(result["seasons"].items()):
        lines.append(f"| {s} | {v['rows']} | {v['champion']:.3f} | {v['challenger']:.3f} |")
    lines.append(f"| **Average** | | **{result['average']['champion']:.3f}** | **{result['average']['challenger']:.3f}** |")
    lines += ["", "| Position | Champion MAE | Challenger MAE |", "| --- | --- | --- |"]
    for p, v in sorted(result["positions"].items()):
        lines.append(f"| {p} | {v['champion']:.3f} | {v['challenger']:.3f} |")
    rc, ec = result["rank_correlation"], result["error_change"]
    lines += ["", f"Rank correlation: champion {rc['champion']:.4f}, challenger {rc['challenger']:.4f}.",
              f"Error change per game: {ec['mean']:+.4f} (95% upper bound {ec['upper_95']:+.4f}).", "", "Checks:"]
    for name, ok in result["checks"].items():
        lines.append(f"- {'pass' if ok else 'FAIL'}: {name.replace('_', ' ')}")
    return "\n".join(lines) + "\n"
