"""The weekly weakness report: the feedback loop that learns from graded projections.

After each week's games are graded, the report slices this season's projections by position, projected
tier, hot or cold streak, career stage, injury status, home or away and team, and looks for groups the
model keeps missing in the same direction. One week is only ~350 games, so a group is flagged only
when the miss persists: off by ``FLAG_BIAS`` points or more over the last ``FLAG_WEEKS`` graded weeks,
on the same side every one of those weeks, across at least ``FLAG_MIN_GAMES`` games.

Flagged groups are leads for the next model change, which then has to pass the eval gate
(``manage.py evaluate_models``). The report also grades the shadow challenger against the live model
on the same real games, which is the last step before a promotion.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from .models import InjuryReport, ModelReport, Player, Prediction, ShadowPrediction, WeeklyStat

FLAG_WEEKS = 4
FLAG_BIAS = 1.0
FLAG_MIN_GAMES = 40
TIER_EDGES = [0, 5, 10, 15, 20, 100]
TIER_LABELS = ["under 5", "5 to 10", "10 to 15", "15 to 20", "20 plus"]
STREAK_EDGES = [-100, -5, -2, 2, 5, 100]
STREAK_LABELS = ["cold (5+ below)", "cooling (2 to 5 below)", "steady", "warming (2 to 5 above)", "hot (5+ above)"]
CAREER_EDGES = [-1, 0, 1, 4, 8, 40]
CAREER_LABELS = ["rookie", "year 2", "years 3 to 5", "years 6 to 9", "year 10 plus"]


def graded_frame(season: int) -> pd.DataFrame:
    """This season's projections that have a final score, with the attributes the report slices by."""
    preds = pd.DataFrame.from_records(
        Prediction.objects.filter(season=season).values(
            "player_id", "week", "team", "is_home", "is_backtest", "points_ppr", "recent_avg_ppr"
        )
    )
    stats = pd.DataFrame.from_records(
        WeeklyStat.objects.filter(season=season).values("player_id", "week", "position", "fantasy_points_ppr")
    )
    if preds.empty or stats.empty:
        return pd.DataFrame()
    df = preds.merge(stats, on=["player_id", "week"])
    df = df.rename(columns={"points_ppr": "projected", "fantasy_points_ppr": "actual"})
    df["miss"] = df["actual"] - df["projected"]

    # Season average before each week, to tell hot and cold streaks apart from a player's normal level.
    s = stats.sort_values(["player_id", "week"])
    grp = s.groupby("player_id")["fantasy_points_ppr"]
    s["season_avg_before"] = (grp.cumsum() - s["fantasy_points_ppr"]) / grp.cumcount().replace(0, np.nan)
    df = df.merge(s[["player_id", "week", "season_avg_before"]], on=["player_id", "week"], how="left")
    streak = df["recent_avg_ppr"] - df["season_avg_before"]

    rookie = dict(Player.objects.filter(player_id__in=df["player_id"].unique()).values_list("player_id", "rookie_season"))
    nfl_year = season - pd.to_numeric(df["player_id"].map(rookie), errors="coerce")
    injuries = dict(
        ((p, w), st) for p, w, st in InjuryReport.objects.filter(season=season).values_list("player_id", "week", "status")
    )

    df["position"] = df["position"].astype(str)
    df["tier"] = pd.cut(df["projected"], TIER_EDGES, labels=TIER_LABELS, right=False).astype(str)
    df["streak"] = pd.cut(streak, STREAK_EDGES, labels=STREAK_LABELS).astype(str).replace("nan", "too few games")
    df["career"] = pd.cut(nfl_year, CAREER_EDGES, labels=CAREER_LABELS).astype(str).replace("nan", "unknown")
    df["injury"] = [injuries.get((p, w), "none") for p, w in zip(df["player_id"], df["week"])]
    df["venue"] = np.where(df["is_home"], "home", "away")
    return df


SLICES = ["position", "tier", "streak", "career", "injury", "venue", "team"]


def _round(x) -> float | None:
    return None if pd.isna(x) else round(float(x), 2)


def find_weaknesses(df: pd.DataFrame) -> list[dict]:
    """Groups the model missed on the same side, by ``FLAG_BIAS`` or more, in each of the last weeks."""
    weeks = sorted(df["week"].unique())[-FLAG_WEEKS:]
    if len(weeks) < FLAG_WEEKS:
        return []
    recent = df[df["week"].isin(weeks)]
    flags = []
    for dim in SLICES:
        for value, g in recent.groupby(dim):
            weekly = g.groupby("week")["miss"].mean().reindex(weeks)
            bias = g["miss"].mean()
            same_side = weekly.notna().all() and (np.sign(weekly) == np.sign(bias)).all()
            if len(g) >= FLAG_MIN_GAMES and abs(bias) >= FLAG_BIAS and same_side:
                flags.append(
                    {
                        "group": dim,
                        "value": str(value),
                        "games": int(len(g)),
                        "average_miss": _round(bias),
                        "direction": "projected too low" if bias > 0 else "projected too high",
                        "weekly_miss": {int(w): _round(m) for w, m in weekly.items()},
                    }
                )
    return sorted(flags, key=lambda f: -abs(f["average_miss"]))


def slice_table(df: pd.DataFrame) -> dict:
    """Season-to-date games, error and average miss for every group (for browsing, not flagging)."""
    out = {}
    for dim in SLICES:
        rows = []
        for value, g in df.groupby(dim):
            rows.append({"value": str(value), "games": int(len(g)), "mae": _round(g["miss"].abs().mean()),
                         "average_miss": _round(g["miss"].mean())})
        out[dim] = sorted(rows, key=lambda r: -r["games"])
    return out


def shadow_comparison(season: int) -> list[dict]:
    """Each shadow challenger against the live projections on the same graded games."""
    shadow = pd.DataFrame.from_records(
        ShadowPrediction.objects.filter(season=season).values("player_id", "model_name", "week", "points_ppr")
    )
    if shadow.empty:
        return []
    live = pd.DataFrame.from_records(
        Prediction.objects.filter(season=season, is_backtest=False).values("player_id", "week", "points_ppr")
    )
    stats = pd.DataFrame.from_records(
        WeeklyStat.objects.filter(season=season).values("player_id", "week", "fantasy_points_ppr")
    )
    if live.empty or stats.empty:
        return []
    both = shadow.merge(live, on=["player_id", "week"], suffixes=("_shadow", "_live")).merge(stats, on=["player_id", "week"])
    out = []
    for name, g in both.groupby("model_name"):
        err_s = (g["points_ppr_shadow"] - g["fantasy_points_ppr"]).abs()
        err_l = (g["points_ppr_live"] - g["fantasy_points_ppr"]).abs()
        weekly = []
        for week, w in g.assign(err_s=err_s, err_l=err_l).groupby("week"):
            weekly.append({"week": int(week), "games": int(len(w)), "live_mae": _round(w["err_l"].mean()),
                           "challenger_mae": _round(w["err_s"].mean())})
        out.append(
            {
                "model": str(name),
                "games": int(len(g)),
                "weeks": len(weekly),
                "live_mae": _round(err_l.mean()),
                "challenger_mae": _round(err_s.mean()),
                "challenger_ahead": bool(err_s.mean() < err_l.mean()),
                "by_week": weekly,
            }
        )
    return out


def build_report(season: int) -> ModelReport | None:
    """Build and store the report for ``season``; None when nothing has been graded yet."""
    df = graded_frame(season)
    if df.empty:
        return None
    by_week = [
        {"week": int(w), "games": int(len(g)), "mae": _round(g["miss"].abs().mean()), "average_miss": _round(g["miss"].mean())}
        for w, g in df.groupby("week")
    ]
    report = {
        "season": season,
        "games": int(len(df)),
        "mae": _round(df["miss"].abs().mean()),
        "average_miss": _round(df["miss"].mean()),
        "by_week": by_week,
        "rules": {"weeks": FLAG_WEEKS, "min_average_miss": FLAG_BIAS, "min_games": FLAG_MIN_GAMES},
        "weaknesses": find_weaknesses(df),
        "groups": slice_table(df),
        "shadow": shadow_comparison(season),
    }
    return ModelReport.objects.create(season=season, through_week=int(df["week"].max()), report=report)
