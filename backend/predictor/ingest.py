"""Download weekly stats, schedules, rosters and injury reports from nflverse and store them.

The cleaning helpers (``clean_*``) are pure pandas functions so they can be unit tested without
network access. ``load_*`` functions download from nflverse; ``store_*`` functions write to the DB.
"""

from __future__ import annotations

import io
import logging
import urllib.request
from datetime import date

import numpy as np

import pandas as pd
from django.db import transaction

from .models import DST_PREFIX, POSITIONS, DepthChart, ExpertRank, Game, InjuryReport, Player, Team, WeeklyStat

logger = logging.getLogger(__name__)

# nflverse uses current abbreviations in stats, but older schedules still use relocated names.
TEAM_FIXES = {"OAK": "LV", "SD": "LAC", "STL": "LA", "LAR": "LA", "JAC": "JAX", "WSH": "WAS"}

STAT_COLUMNS = {
    "completions": "completions",
    "attempts": "attempts",
    "passing_yards": "passing_yards",
    "passing_tds": "passing_tds",
    "passing_interceptions": "interceptions",
    "carries": "carries",
    "rushing_yards": "rushing_yards",
    "rushing_tds": "rushing_tds",
    "targets": "targets",
    "receptions": "receptions",
    "receiving_yards": "receiving_yards",
    "receiving_tds": "receiving_tds",
}

DST_COLUMNS = [
    "def_sacks", "def_interceptions", "def_fumble_recoveries", "def_tds", "def_safeties", "def_blocked_kicks",
    "points_allowed",
]

# Ordered from most to least severe, used to keep the worst designation in a week.
INJURY_SEVERITY = {"Out": 0, "Doubtful": 1, "Questionable": 2}


def fix_team(series: pd.Series) -> pd.Series:
    return series.replace(TEAM_FIXES)


def current_season(today: date | None = None) -> int:
    """NFL seasons start in September; January to August belongs to the previous season."""
    today = today or date.today()
    return today.year if today.month >= 9 else today.year - 1


# --------------------------------------------------------------------------------------------
# Cleaning (pure functions)
# --------------------------------------------------------------------------------------------


def clean_weekly_stats(raw: pd.DataFrame) -> pd.DataFrame:
    """Keep regular-season games for QB/RB/WR/TE and normalize the columns we use."""
    df = raw.copy()
    df = df[df["season_type"] == "REG"]
    df = df[df["player_id"].notna() & df["position"].isin(POSITIONS)]
    df = df[df["team"].notna() & df["opponent_team"].notna()]
    df["team"] = fix_team(df["team"])
    df["opponent"] = fix_team(df["opponent_team"])
    df["name"] = df["player_display_name"].fillna(df.get("player_name")).fillna("Unknown")
    for src, dst in STAT_COLUMNS.items():
        df[dst] = pd.to_numeric(df[src], errors="coerce").fillna(0).round().astype(int)
    df["target_share"] = pd.to_numeric(df["target_share"], errors="coerce")
    df["fantasy_points_ppr"] = pd.to_numeric(df["fantasy_points_ppr"], errors="coerce").fillna(0.0)
    df["fantasy_points_std"] = pd.to_numeric(df["fantasy_points"], errors="coerce").fillna(0.0)
    df["headshot_url"] = df.get("headshot_url", pd.Series(index=df.index, dtype=object)).fillna("")
    # A player can only play once per week; if nflverse ever duplicates a row keep the bigger line.
    df = df.sort_values("fantasy_points_ppr", ascending=False).drop_duplicates(["player_id", "season", "week"])
    for col in DST_COLUMNS:
        df[col] = None if col == "points_allowed" else 0
    return df[STAT_FRAME_COLUMNS].sort_values(["season", "week", "player_id"]).reset_index(drop=True)


STAT_FRAME_COLUMNS = (
    ["player_id", "name", "position", "headshot_url", "season", "week", "team", "opponent"]
    + list(STAT_COLUMNS.values())
    + ["target_share"]
    + DST_COLUMNS
    + ["fantasy_points_std", "fantasy_points_ppr"]
)


def points_allowed_score(points_allowed: float) -> int:
    """Common (ESPN-style) D/ST points-allowed tiers."""
    if points_allowed == 0:
        return 10
    if points_allowed <= 6:
        return 7
    if points_allowed <= 13:
        return 4
    if points_allowed <= 20:
        return 1
    if points_allowed <= 27:
        return 0
    if points_allowed <= 34:
        return -1
    return -4


def dst_fantasy_points(row) -> float:
    return float(
        row["def_sacks"]
        + 2 * row["def_interceptions"]
        + 2 * row["def_fumble_recoveries"]
        + 6 * row["def_tds"]
        + 2 * row["def_safeties"]
        + 2 * row["def_blocked_kicks"]
        + points_allowed_score(row["points_allowed"])
    )


def clean_dst_stats(team_stats: pd.DataFrame, schedule: pd.DataFrame, teams: pd.DataFrame | None = None) -> pd.DataFrame:
    """Turn nflverse team-level weekly stats into one D/ST "player" row per team-game.

    ``schedule`` must already be cleaned; points allowed come from the final score.
    """
    df = team_stats[team_stats["season_type"] == "REG"].copy()
    df["team"] = fix_team(df["team"])
    df["opponent"] = fix_team(df["opponent_team"])

    def num(col):
        return pd.to_numeric(df[col], errors="coerce").fillna(0) if col in df else 0

    df["def_sacks"] = num("def_sacks")
    df["def_interceptions"] = num("def_interceptions").astype(int)
    df["def_fumble_recoveries"] = num("fumble_recovery_opp").astype(int)
    df["def_tds"] = (num("def_tds") + num("special_teams_tds")).astype(int)
    df["def_safeties"] = num("def_safeties").astype(int)
    df["def_blocked_kicks"] = (num("def_punt_blocks") + num("def_fg_blocks")).astype(int)

    scores = pd.concat(
        [
            schedule.rename(columns={"home_team": "team", "away_score": "points_allowed"})[
                ["season", "week", "team", "points_allowed"]
            ],
            schedule.rename(columns={"away_team": "team", "home_score": "points_allowed"})[
                ["season", "week", "team", "points_allowed"]
            ],
        ]
    )
    df = df.merge(scores, on=["season", "week", "team"], how="inner")
    df = df[df["points_allowed"].notna()]
    df["points_allowed"] = df["points_allowed"].astype(int)
    df["fantasy_points_std"] = df.apply(dst_fantasy_points, axis=1)
    df["fantasy_points_ppr"] = df["fantasy_points_std"]

    names = {}
    logos = {}
    if teams is not None and len(teams):
        names = dict(zip(teams["abbr"], teams["name"]))
        logos = dict(zip(teams["abbr"], teams["logo_url"]))
    df["player_id"] = DST_PREFIX + df["team"]
    df["name"] = df["team"].map(lambda t: f"{names.get(t, t)} D/ST")
    df["position"] = "DST"
    df["headshot_url"] = df["team"].map(lambda t: logos.get(t, ""))
    for col in STAT_COLUMNS.values():
        df[col] = 0
    df["target_share"] = None
    df = df.drop_duplicates(["player_id", "season", "week"])
    return df[STAT_FRAME_COLUMNS].sort_values(["season", "week", "player_id"]).reset_index(drop=True)


def clean_teams(raw: pd.DataFrame) -> pd.DataFrame:
    df = raw.copy()
    df["abbr"] = fix_team(df["team_abbr"])
    # nflverse also lists relocated franchises (STL, SD, OAK); keep the current team's row.
    df["_current"] = df["abbr"] == df["team_abbr"]
    df = df.sort_values("_current").drop_duplicates("abbr", keep="last")
    df = df.rename(
        columns={"team_name": "name", "team_nick": "nickname", "team_color": "color", "team_color2": "color2",
                 "team_logo_espn": "logo_url"}
    )
    return df[["abbr", "name", "nickname", "color", "color2", "logo_url"]].fillna("").reset_index(drop=True)


def kickoff_times(schedule: pd.DataFrame) -> pd.Series:
    """Kickoff as a UTC timestamp. nflverse gives the date and an Eastern-time clock ("13:00")."""
    if "gametime" not in schedule:
        return pd.Series(pd.NaT, index=schedule.index, dtype="datetime64[ns, UTC]")
    local = pd.to_datetime(
        schedule["gameday"].astype(str) + " " + schedule["gametime"].astype(str), format="%Y-%m-%d %H:%M", errors="coerce"
    )
    return local.dt.tz_localize("America/New_York", ambiguous="NaT", nonexistent="NaT").dt.tz_convert("UTC")


def clean_schedule(raw: pd.DataFrame) -> pd.DataFrame:
    df = raw[raw["game_type"] == "REG"].copy()
    df["home_team"] = fix_team(df["home_team"])
    df["away_team"] = fix_team(df["away_team"])
    df["kickoff"] = kickoff_times(df)
    df["gameday"] = pd.to_datetime(df["gameday"], errors="coerce").dt.date
    cols = [
        "game_id", "season", "week", "gameday", "kickoff", "home_team", "away_team",
        "home_score", "away_score", "spread_line", "total_line",
    ]
    return df[cols].reset_index(drop=True)


def clean_injuries(raw: pd.DataFrame) -> pd.DataFrame:
    """One row per player-week with the most severe official game status."""
    # nflverse only fills season_type from 2025 on; game_type covers every season.
    kind = raw["game_type"] if "game_type" in raw else raw["season_type"]
    df = raw[(kind == "REG") & raw["gsis_id"].notna()].copy()
    df = df[df["report_status"].isin(INJURY_SEVERITY)]
    df["severity"] = df["report_status"].map(INJURY_SEVERITY)
    df = df.sort_values("severity").drop_duplicates(["gsis_id", "season", "week"])
    df["injury"] = df["report_primary_injury"].fillna("").astype(str).str.slice(0, 60)
    return df.rename(columns={"gsis_id": "player_id", "report_status": "status"})[
        ["player_id", "season", "week", "status", "injury"]
    ].reset_index(drop=True)


def clean_players(raw: pd.DataFrame) -> pd.DataFrame:
    """Bio details from the nflverse players table: birth date, rookie season, draft slot, the
    Pro Football Reference id (used to match snap counts) and the ESPN id (used to match ESPN's
    game-day injury feed)."""
    df = raw[raw["gsis_id"].notna()].drop_duplicates("gsis_id").copy()
    df["birth_date"] = pd.to_datetime(df["birth_date"], errors="coerce").dt.date
    for col in ["rookie_season", "draft_pick"]:
        df[col] = pd.to_numeric(df[col], errors="coerce").astype("Int64")
    if "espn_id" not in df:
        df["espn_id"] = None
    df["espn_id"] = df["espn_id"].map(lambda v: "" if pd.isna(v) else str(v).split(".")[0])
    return df.rename(columns={"gsis_id": "player_id", "pfr_id": "pfr_player_id"})[
        ["player_id", "pfr_player_id", "birth_date", "rookie_season", "draft_pick", "espn_id"]
    ].reset_index(drop=True)


def clean_snap_counts(raw: pd.DataFrame, players: pd.DataFrame) -> pd.DataFrame:
    """Regular-season offensive snap share per player-week, keyed by GSIS id."""
    df = raw[raw["game_type"] == "REG"]
    ids = players[["player_id", "pfr_player_id"]].dropna().drop_duplicates("pfr_player_id")
    df = df.merge(ids, on="pfr_player_id")
    df = df.assign(offense_snap_pct=pd.to_numeric(df["offense_pct"], errors="coerce"))
    df = df.sort_values("offense_snap_pct").drop_duplicates(["player_id", "season", "week"], keep="last")
    return df[["player_id", "season", "week", "offense_snap_pct"]].astype({"season": int, "week": int}).reset_index(drop=True)


def clean_ff_opportunity(raw: pd.DataFrame) -> pd.DataFrame:
    """Expected PPR points and receiving air yards per player-week from nflverse's ffopportunity model."""
    df = raw[raw["player_id"].notna()].copy()
    df["season"] = pd.to_numeric(df["season"], errors="coerce")
    df["week"] = pd.to_numeric(df["week"], errors="coerce")
    df = df.dropna(subset=["season", "week"]).astype({"season": int, "week": int})
    df["expected_ppr"] = pd.to_numeric(df["total_fantasy_points_exp"], errors="coerce")
    df["air_yards"] = pd.to_numeric(df["rec_air_yards"], errors="coerce")
    df = df.drop_duplicates(["player_id", "season", "week"], keep="last")
    return df[["player_id", "season", "week", "expected_ppr", "air_yards"]].reset_index(drop=True)


def add_usage(stats: pd.DataFrame, snaps: pd.DataFrame, opportunity: pd.DataFrame) -> pd.DataFrame:
    """Attach snap share and expected points to the weekly stat rows (missing stays NaN)."""
    keys = ["player_id", "season", "week"]
    out = stats.drop(columns=[c for c in USAGE_EXTRA if c in stats]).merge(snaps, on=keys, how="left")
    return out.merge(opportunity, on=keys, how="left")


USAGE_EXTRA = ["offense_snap_pct", "expected_ppr", "air_yards"]


def clean_rosters(raw: pd.DataFrame) -> pd.DataFrame:
    """Latest roster entry per player: current team, status (ACT, RES, ...) and headshot."""
    df = raw[raw["gsis_id"].notna() & raw["position"].isin(POSITIONS)].copy()
    df["team"] = fix_team(df["team"])
    df = df.sort_values("week").drop_duplicates("gsis_id", keep="last")
    return df.rename(columns={"gsis_id": "player_id", "full_name": "name", "status": "roster_status"})[
        ["player_id", "name", "position", "team", "roster_status", "headshot_url", "week"]
    ].reset_index(drop=True)


DEPTH_POSITIONS = ["QB", "RB", "WR", "TE"]
# Teams line up three wide receivers, so three WRs share each depth tier.
WRS_PER_TIER = 3
DEPTH_COLUMNS = ["player_id", "season", "week", "tier"]


def _team_kickoffs(schedule: pd.DataFrame) -> pd.DataFrame:
    """One row per team-game: season, week, team and kickoff (UTC)."""
    cols = ["season", "week", "kickoff"]
    home = schedule[cols + ["home_team"]].rename(columns={"home_team": "team"})
    away = schedule[cols + ["away_team"]].rename(columns={"away_team": "team"})
    out = pd.concat([home, away], ignore_index=True)
    out["kickoff"] = pd.to_datetime(out["kickoff"], utc=True, errors="coerce")
    return out


def clean_depth_charts_weekly(raw: pd.DataFrame) -> pd.DataFrame:
    """Depth charts before 2025: one chart per team-week, where depth_team is the tier (1 = starter)."""
    df = raw[(raw["formation"] == "Offense") & raw["position"].isin(DEPTH_POSITIONS) & raw["gsis_id"].notna()]
    if "game_type" in df:
        df = df[df["game_type"] == "REG"]
    df = df.assign(
        tier=pd.to_numeric(df["depth_team"], errors="coerce"),
        week=pd.to_numeric(df["week"], errors="coerce"),
    ).dropna(subset=["tier", "week"])
    df = df.rename(columns={"gsis_id": "player_id"})
    out = df.groupby(["player_id", "season", "week"], as_index=False)["tier"].min()
    return out.astype({"season": int, "week": int, "tier": int})[DEPTH_COLUMNS]


def clean_depth_charts_snapshots(raw: pd.DataFrame, schedule: pd.DataFrame) -> pd.DataFrame:
    """Depth charts from 2025 on come as timestamped snapshots. Each team-week uses the latest snapshot
    taken before that team's kickoff, so a projection never sees a chart from after the game started.

    Running backs, quarterbacks and tight ends rank 1, 2, 3...; wide receivers are grouped three per tier.
    """
    df = raw[raw["pos_abb"].isin(DEPTH_POSITIONS) & raw["gsis_id"].notna()].copy()
    if df.empty:
        return pd.DataFrame(columns=DEPTH_COLUMNS)
    df["dt"] = pd.to_datetime(df["dt"], utc=True, errors="coerce")
    df["team"] = fix_team(df["team"])
    rank = pd.to_numeric(df["pos_rank"], errors="coerce")
    df["tier"] = np.where(df["pos_abb"] == "WR", np.ceil(rank / WRS_PER_TIER), rank)
    snaps = df[["team", "dt"]].drop_duplicates().dropna().sort_values("dt")
    games = _team_kickoffs(schedule).dropna(subset=["kickoff"]).sort_values("kickoff")
    picks = pd.merge_asof(
        games, snaps.rename(columns={"dt": "snap"}), left_on="kickoff", right_on="snap", by="team",
        direction="backward", allow_exact_matches=False,
    ).dropna(subset=["snap"])
    out = df.merge(picks[["season", "week", "team", "snap"]], left_on=["team", "dt"], right_on=["team", "snap"])
    out = out.rename(columns={"gsis_id": "player_id"}).dropna(subset=["tier"])
    out = out.groupby(["player_id", "season", "week"], as_index=False)["tier"].min()
    return out.astype({"season": int, "week": int, "tier": int})[DEPTH_COLUMNS]


EXPERT_COLUMNS = ["player_id", "season", "week", "ecr", "sd", "best", "worst"]
# FantasyPros position pages: the archive's weekly pages and the latest file's PPR pages.
EXPERT_PAGES = {"weekly-qb", "weekly-rb", "weekly-wr", "weekly-te", "qb", "ppr-rb", "ppr-wr", "ppr-te"}


def _week_of_date(dates: pd.Series, schedule: pd.DataFrame) -> pd.DataFrame:
    """The (season, week) a ranking published on each date is for: the first week whose last game
    is on or after that date."""
    games = _team_kickoffs(schedule).dropna(subset=["kickoff"])
    ends = games.groupby(["season", "week"], as_index=False)["kickoff"].max()
    ends["week_end"] = ends["kickoff"].dt.tz_convert(None).dt.normalize()
    ends = ends.sort_values("week_end")
    left = pd.DataFrame({"date": pd.to_datetime(dates).values, "row": range(len(dates))})
    out = pd.merge_asof(
        left.sort_values("date"), ends[["season", "week", "week_end"]], left_on="date", right_on="week_end",
        direction="forward",
    )
    return out.sort_values("row")[["season", "week"]].reset_index(drop=True)


def clean_expert_ranks(
    raw: pd.DataFrame, ids: pd.DataFrame, schedule: pd.DataFrame, now: pd.Timestamp | None = None
) -> pd.DataFrame:
    """Weekly positional expert consensus ranks keyed by GSIS id and the week they are for.

    ``raw`` has fantasypros_id, page, team, ecr, sd, best, worst and scrape_date, and optionally the
    player's kickoff (UTC). ``ids`` maps fantasypros_id to gsis_id.

    Without kickoffs (the history archive) a ranking belongs to the first week ending on or after its
    publish date, and is dropped when the player's game that week was already played by then (Thursday
    games in a Friday snapshot). With kickoffs (the latest rankings) only games that kick off after
    ``now`` are kept, so a stored rank is always from before the game.
    """
    df = raw[raw["page"].isin(EXPERT_PAGES)].copy()
    df["fantasypros_id"] = df["fantasypros_id"].astype(str).str.split(".").str[0]
    idmap = ids[["fantasypros_id", "gsis_id"]].dropna().astype(str)
    idmap["fantasypros_id"] = idmap["fantasypros_id"].str.split(".").str[0]
    df = df.merge(idmap.drop_duplicates("fantasypros_id"), on="fantasypros_id")
    if df.empty:
        return pd.DataFrame(columns=EXPERT_COLUMNS)
    df["team"] = fix_team(df["team"].astype(str))
    df["scrape_date"] = pd.to_datetime(df["scrape_date"]).dt.normalize()
    kick = _team_kickoffs(schedule).dropna(subset=["kickoff"])
    if "kickoff" in df and df["kickoff"].notna().any():
        now = now if now is not None else pd.Timestamp.now(tz="UTC")
        df["kickoff"] = pd.to_datetime(df["kickoff"], utc=True, errors="coerce")
        df = df[df["kickoff"] > now]
        df["game_day"] = df["kickoff"].dt.tz_convert(None).dt.normalize()
        kick = kick.assign(game_day=kick["kickoff"].dt.tz_convert(None).dt.normalize()).drop(columns="kickoff")
        df = df.merge(kick, on=["team", "game_day"])
    else:
        weeks = _week_of_date(df["scrape_date"], schedule)
        df["season"], df["week"] = weeks["season"].values, weeks["week"].values
        df = df.dropna(subset=["season", "week"]).astype({"season": int, "week": int})
        df = df.merge(kick, on=["season", "week", "team"], how="left")
        played = df["kickoff"].dt.tz_convert(None).dt.normalize() < df["scrape_date"]
        df = df[~played.fillna(False)]
    if df.empty:
        return pd.DataFrame(columns=EXPERT_COLUMNS)
    df = df.rename(columns={"gsis_id": "player_id"}).astype({"season": int, "week": int})
    df = df.sort_values("scrape_date").drop_duplicates(["player_id", "season", "week"], keep="last")
    for col in ["ecr", "sd", "best", "worst"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    return df.dropna(subset=["ecr"])[EXPERT_COLUMNS].reset_index(drop=True)


# --------------------------------------------------------------------------------------------
# Downloading
# --------------------------------------------------------------------------------------------


def _nfl():
    import nflreadpy

    return nflreadpy


def load_weekly_stats(seasons: list[int]) -> pd.DataFrame:
    return clean_weekly_stats(_nfl().load_player_stats(seasons, summary_level="week").to_pandas())


def load_teams() -> pd.DataFrame:
    return clean_teams(_nfl().load_teams().to_pandas())


def load_dst_stats(seasons: list[int], schedule: pd.DataFrame, teams: pd.DataFrame) -> pd.DataFrame:
    raw = _nfl().load_team_stats(seasons, summary_level="week").to_pandas()
    return clean_dst_stats(raw, schedule, teams)


def load_schedule(seasons: list[int]) -> pd.DataFrame:
    return clean_schedule(_nfl().load_schedules(seasons).to_pandas())


def load_injuries(seasons: list[int]) -> pd.DataFrame:
    """Injury reports for the given seasons. The model learns from past reports, so history is kept."""
    frames = []
    for season in seasons:
        try:
            frames.append(clean_injuries(_nfl().load_injuries([season]).to_pandas()))
        except Exception:  # injury data for a new season can lag behind; predictions still work without it
            logger.warning("Injury data unavailable for %s", season, exc_info=True)
    if not frames:
        return pd.DataFrame(columns=["player_id", "season", "week", "status", "injury"])
    return pd.concat(frames, ignore_index=True)


def load_players() -> pd.DataFrame:
    try:
        return clean_players(_nfl().load_players().to_pandas())
    except Exception:
        logger.warning("Player bios unavailable", exc_info=True)
        return pd.DataFrame(columns=["player_id", "pfr_player_id", "birth_date", "rookie_season", "draft_pick", "espn_id"])


def load_snap_counts(seasons: list[int], players: pd.DataFrame) -> pd.DataFrame:
    try:
        return clean_snap_counts(_nfl().load_snap_counts(seasons).to_pandas(), players)
    except Exception:  # the model treats missing snap shares as unknown
        logger.warning("Snap counts unavailable for %s", seasons, exc_info=True)
        return pd.DataFrame(columns=["player_id", "season", "week", "offense_snap_pct"])


def load_ff_opportunity(seasons: list[int]) -> pd.DataFrame:
    try:
        return clean_ff_opportunity(_nfl().load_ff_opportunity(seasons).to_pandas())
    except Exception:  # the current season's file can lag a day or two behind the box scores
        logger.warning("Expected points unavailable for %s", seasons, exc_info=True)
        return pd.DataFrame(columns=["player_id", "season", "week", "expected_ppr", "air_yards"])


def load_rosters(season: int) -> pd.DataFrame:
    try:
        return clean_rosters(_nfl().load_rosters_weekly([season]).to_pandas())
    except Exception:
        logger.warning("Weekly rosters unavailable for %s", season, exc_info=True)
        return pd.DataFrame(columns=["player_id", "name", "position", "team", "roster_status", "headshot_url", "week"])


# Depth charts switched from weekly charts to timestamped snapshots in 2025.
SNAPSHOT_DEPTH_FROM = 2025


def load_depth_charts(seasons: list[int], schedule: pd.DataFrame) -> pd.DataFrame:
    frames = []
    for season in seasons:
        try:
            raw = _nfl().load_depth_charts([season]).to_pandas()
            if season >= SNAPSHOT_DEPTH_FROM:
                frames.append(clean_depth_charts_snapshots(raw, schedule[schedule["season"] == season]))
            else:
                frames.append(clean_depth_charts_weekly(raw))
        except Exception:  # the model treats a missing depth chart as unknown
            logger.warning("Depth charts unavailable for %s", season, exc_info=True)
    if not frames:
        return pd.DataFrame(columns=DEPTH_COLUMNS)
    return pd.concat(frames, ignore_index=True)


# FantasyPros expert consensus rankings, archived weekly by DynastyProcess (2020 on), plus the latest set.
DYNASTYPROCESS = "https://raw.githubusercontent.com/dynastyprocess/data/master/files/"


def _download(name: str) -> bytes:
    request = urllib.request.Request(DYNASTYPROCESS + name, headers={"User-Agent": "fantasy-score-predictor"})
    with urllib.request.urlopen(request, timeout=120) as response:
        return response.read()


def load_expert_ranks(schedule: pd.DataFrame, history: bool) -> pd.DataFrame:
    """Expert ranks for the weeks in ``schedule``: the latest published set, plus the weekly archive
    when ``history`` is set (it is about 40 MB, so the daily refresh skips it)."""
    try:
        ids = pd.read_csv(io.BytesIO(_download("db_playerids.csv")), usecols=["fantasypros_id", "gsis_id"], dtype=str)
        frames = []
        if history:
            arc = pd.read_parquet(
                io.BytesIO(_download("db_fpecr.parquet")),
                columns=["page_type", "id", "team", "ecr", "sd", "best", "worst", "ecr_type", "scrape_date"],
                filters=[("ecr_type", "==", "wp")],  # weekly positional ranks only; keeps memory low
            )
            arc = arc[arc["ecr_type"] == "wp"].rename(columns={"page_type": "page", "id": "fantasypros_id"})
            frames.append(clean_expert_ranks(arc, ids, schedule))
        latest = pd.read_csv(io.BytesIO(_download("fp_latest_weekly.csv")))
        latest["kickoff"] = pd.to_datetime(latest["player_game_kickoff_ts"], unit="s", utc=True, errors="coerce")
        frames.append(clean_expert_ranks(latest, ids, schedule))
        out = pd.concat(frames, ignore_index=True)
        return out.drop_duplicates(["player_id", "season", "week"], keep="last")
    except Exception:  # rankings are an extra signal; the model works without them
        logger.warning("Expert rankings unavailable", exc_info=True)
        return pd.DataFrame(columns=EXPERT_COLUMNS)


# --------------------------------------------------------------------------------------------
# Storing
# --------------------------------------------------------------------------------------------


def _none_if_nan(value):
    return None if pd.isna(value) else value


@transaction.atomic
def store_weekly_stats(stats: pd.DataFrame, seasons: list[int]) -> int:
    latest = stats.sort_values(["season", "week"]).drop_duplicates("player_id", keep="last")
    players = [
        Player(
            player_id=r.player_id, name=r.name, position=r.position, team=r.team, headshot_url=r.headshot_url or ""
        )
        for r in latest.itertuples()
    ]
    Player.objects.bulk_create(
        players,
        update_conflicts=True,
        unique_fields=["player_id"],
        update_fields=["name", "position", "team", "headshot_url"],
        batch_size=1000,
    )
    WeeklyStat.objects.filter(season__in=seasons).delete()
    rows = [
        WeeklyStat(
            player_id=r.player_id,
            season=r.season,
            week=r.week,
            team=r.team,
            opponent=r.opponent,
            position=r.position,
            target_share=_none_if_nan(r.target_share),
            offense_snap_pct=_none_if_nan(getattr(r, "offense_snap_pct", None)),
            expected_ppr=_none_if_nan(getattr(r, "expected_ppr", None)),
            air_yards=_none_if_nan(getattr(r, "air_yards", None)),
            def_sacks=r.def_sacks,
            def_interceptions=r.def_interceptions,
            def_fumble_recoveries=r.def_fumble_recoveries,
            def_tds=r.def_tds,
            def_safeties=r.def_safeties,
            def_blocked_kicks=r.def_blocked_kicks,
            points_allowed=_none_if_nan(r.points_allowed),
            fantasy_points_std=r.fantasy_points_std,
            fantasy_points_ppr=r.fantasy_points_ppr,
            **{col: getattr(r, col) for col in STAT_COLUMNS.values()},
        )
        for r in stats.itertuples()
    ]
    WeeklyStat.objects.bulk_create(rows, batch_size=2000)
    # Team defenses are always "active".
    Player.objects.filter(position="DST").update(roster_status="ACT")
    return len(rows)


@transaction.atomic
def store_teams(teams: pd.DataFrame) -> int:
    objs = [Team(**row) for row in teams.to_dict("records")]
    Team.objects.bulk_create(
        objs,
        update_conflicts=True,
        unique_fields=["abbr"],
        update_fields=["name", "nickname", "color", "color2", "logo_url"],
    )
    return len(objs)


@transaction.atomic
def store_schedule(schedule: pd.DataFrame) -> int:
    games = [
        Game(
            game_id=r.game_id,
            season=r.season,
            week=r.week,
            gameday=_none_if_nan(r.gameday),
            kickoff=_none_if_nan(getattr(r, "kickoff", None)),
            home_team=r.home_team,
            away_team=r.away_team,
            home_score=_none_if_nan(r.home_score),
            away_score=_none_if_nan(r.away_score),
            spread_line=_none_if_nan(r.spread_line),
            total_line=_none_if_nan(r.total_line),
        )
        for r in schedule.itertuples()
    ]
    Game.objects.bulk_create(
        games,
        update_conflicts=True,
        unique_fields=["game_id"],
        update_fields=["gameday", "kickoff", "home_score", "away_score", "spread_line", "total_line", "home_team", "away_team"],
        batch_size=1000,
    )
    return len(games)


@transaction.atomic
def store_rosters(rosters: pd.DataFrame) -> int:
    """Update team and status for known players, and add rostered players with no stats yet (e.g. rookies)."""
    players = [
        Player(
            player_id=r.player_id,
            name=r.name or "Unknown",
            position=r.position,
            team=r.team or "",
            roster_status=r.roster_status or "",
            headshot_url=r.headshot_url if isinstance(r.headshot_url, str) else "",
        )
        for r in rosters.itertuples()
    ]
    Player.objects.bulk_create(
        players,
        update_conflicts=True,
        unique_fields=["player_id"],
        update_fields=["team", "roster_status", "headshot_url"],
        batch_size=1000,
    )
    return len(players)


@transaction.atomic
def store_injuries(injuries: pd.DataFrame, seasons: int | list[int]) -> int:
    seasons = [seasons] if isinstance(seasons, int) else list(seasons)
    known = set(Player.objects.values_list("player_id", flat=True))
    InjuryReport.objects.filter(season__in=seasons).delete()
    rows = [
        InjuryReport(player_id=r.player_id, season=r.season, week=r.week, status=r.status, injury=r.injury)
        for r in injuries.itertuples()
        if r.player_id in known
    ]
    InjuryReport.objects.bulk_create(rows, batch_size=2000)
    return len(rows)


@transaction.atomic
def store_player_bios(players: pd.DataFrame) -> int:
    """Fill birth date, rookie season and draft pick on players we already track."""
    bios = players.dropna(subset=["player_id"]).drop_duplicates("player_id").set_index("player_id")
    objs = []
    for player in Player.objects.exclude(position="DST").filter(player_id__in=list(bios.index)):
        bio = bios.loc[player.player_id]
        player.birth_date = _none_if_nan(bio["birth_date"])
        player.rookie_season = None if pd.isna(bio["rookie_season"]) else int(bio["rookie_season"])
        player.draft_pick = None if pd.isna(bio["draft_pick"]) else int(bio["draft_pick"])
        espn_id = bio.get("espn_id")
        player.espn_id = espn_id if isinstance(espn_id, str) else ""
        objs.append(player)
    Player.objects.bulk_update(objs, ["birth_date", "rookie_season", "draft_pick", "espn_id"], batch_size=1000)
    return len(objs)


@transaction.atomic
def store_depth_charts(depth: pd.DataFrame, seasons: list[int]) -> int:
    DepthChart.objects.filter(season__in=seasons).delete()
    rows = [DepthChart(player_id=r.player_id, season=r.season, week=r.week, tier=r.tier) for r in depth.itertuples()]
    DepthChart.objects.bulk_create(rows, batch_size=5000)
    return len(rows)


@transaction.atomic
def store_expert_ranks(ranks: pd.DataFrame) -> int:
    """Upsert ranks. Past weeks are only ever written from pre-game rankings, so nothing is deleted."""
    rows = [
        ExpertRank(
            player_id=r.player_id, season=r.season, week=r.week, ecr=r.ecr,
            sd=_none_if_nan(r.sd), best=_none_if_nan(r.best), worst=_none_if_nan(r.worst),
        )
        for r in ranks.itertuples()
    ]
    ExpertRank.objects.bulk_create(
        rows,
        update_conflicts=True,
        unique_fields=["player_id", "season", "week"],
        update_fields=["ecr", "sd", "best", "worst"],
        batch_size=5000,
    )
    return len(rows)


def ingest(seasons: list[int]) -> dict:
    """Download and store everything for the given seasons. Rosters only matter for the latest."""
    latest = max(seasons)
    teams = load_teams()
    store_teams(teams)
    schedule = load_schedule(seasons)
    players = load_players()
    stats = pd.concat([load_weekly_stats(seasons), load_dst_stats(seasons, schedule, teams)], ignore_index=True)
    stats = add_usage(stats, load_snap_counts(seasons, players), load_ff_opportunity(seasons))
    n_stats = store_weekly_stats(stats, seasons)
    store_player_bios(players)
    n_games = store_schedule(schedule)
    n_roster = store_rosters(load_rosters(latest))
    n_inj = store_injuries(load_injuries(seasons), seasons)
    n_depth = store_depth_charts(load_depth_charts(seasons, schedule), seasons)
    history = len(seasons) > 1 or not ExpertRank.objects.exists()
    n_ranks = store_expert_ranks(load_expert_ranks(schedule, history=history))
    summary = {
        "stats": n_stats, "games": n_games, "roster_players": n_roster, "injuries": n_inj,
        "depth_charts": n_depth, "expert_ranks": n_ranks,
    }
    logger.info("Ingested seasons %s: %s", seasons, summary)
    return summary
