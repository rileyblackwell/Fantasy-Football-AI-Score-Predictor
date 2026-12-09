"""Depth charts, expert ranks, the eval gate, shadow projections and the weekly weakness report."""

from unittest import mock

import numpy as np
import pandas as pd
from django.test import TestCase

from predictor.evaluation import compare, rank_correlation
from predictor.features import DEPTH_FEATURES, EXPERT_FEATURES, build_features
from predictor.ingest import (
    clean_depth_charts_snapshots,
    clean_depth_charts_weekly,
    clean_expert_ranks,
    store_depth_charts,
    store_expert_ranks,
)
from predictor.features import FEATURES
from predictor.modeling import CHAMPION, ModelSpec
from predictor.models import DepthChart, ExpertRank, ModelReport, Prediction, ShadowPrediction, WeeklyStat
from predictor.pipeline import run_pipeline
from predictor.report import build_report, find_weaknesses
from predictor.tests.factories import populate_db, schedule, weekly_stats


def kickoff_schedule():
    """Two weeks: BBB at AAA on a Thursday then a Sunday, DDD at CCC on Sundays."""
    return pd.DataFrame(
        [
            {"season": 2025, "week": 1, "home_team": "AAA", "away_team": "BBB", "kickoff": pd.Timestamp("2025-09-04 00:20", tz="UTC")},
            {"season": 2025, "week": 1, "home_team": "CCC", "away_team": "DDD", "kickoff": pd.Timestamp("2025-09-07 17:00", tz="UTC")},
            {"season": 2025, "week": 2, "home_team": "AAA", "away_team": "BBB", "kickoff": pd.Timestamp("2025-09-14 17:00", tz="UTC")},
            {"season": 2025, "week": 2, "home_team": "CCC", "away_team": "DDD", "kickoff": pd.Timestamp("2025-09-14 17:00", tz="UTC")},
        ]
    )


class DepthChartTests(TestCase):
    def test_weekly_charts_keep_offense_and_best_tier(self):
        raw = pd.DataFrame(
            [
                {"season": 2024, "week": 3.0, "game_type": "REG", "formation": "Offense", "position": "WR", "gsis_id": "00-1", "depth_team": "2"},
                {"season": 2024, "week": 3.0, "game_type": "REG", "formation": "Offense", "position": "WR", "gsis_id": "00-1", "depth_team": "1"},
                {"season": 2024, "week": 3.0, "game_type": "REG", "formation": "Defense", "position": "CB", "gsis_id": "00-2", "depth_team": "1"},
                {"season": 2024, "week": 20.0, "game_type": "POST", "formation": "Offense", "position": "RB", "gsis_id": "00-3", "depth_team": "1"},
            ]
        )
        out = clean_depth_charts_weekly(raw)
        self.assertEqual(out.to_dict("records"), [{"player_id": "00-1", "season": 2024, "week": 3, "tier": 1}])

    def test_snapshots_use_last_chart_before_kickoff_and_group_receivers(self):
        def snap(dt, rows):
            return [{"dt": dt, "team": "AAA", "gsis_id": g, "pos_abb": p, "pos_rank": r} for g, p, r in rows]

        raw = pd.DataFrame(
            snap("2025-09-01T07:00:00Z", [("wr1", "WR", 1), ("wr4", "WR", 4), ("rb2", "RB", 2)])
            # Taken after the Thursday kickoff: must not be used for week 1, only for week 2.
            + snap("2025-09-05T07:00:00Z", [("wr1", "WR", 1), ("wr4", "WR", 2), ("rb2", "RB", 1)])
        )
        out = clean_depth_charts_snapshots(raw, kickoff_schedule()).set_index(["player_id", "week"])["tier"]
        self.assertEqual(out[("wr1", 1)], 1)
        self.assertEqual(out[("wr4", 1)], 2)  # 4th receiver = second tier
        self.assertEqual(out[("rb2", 1)], 2)
        self.assertEqual(out[("wr4", 2)], 1)  # promoted
        self.assertEqual(out[("rb2", 2)], 1)

    def test_store_replaces_seasons(self):
        store_depth_charts(pd.DataFrame([{"player_id": "a", "season": 2025, "week": 1, "tier": 1}]), [2025])
        store_depth_charts(pd.DataFrame([{"player_id": "b", "season": 2025, "week": 1, "tier": 2}]), [2025])
        self.assertEqual(list(DepthChart.objects.values_list("player_id", flat=True)), ["b"])


class ExpertRankTests(TestCase):
    ids = pd.DataFrame({"fantasypros_id": ["11", "22", "33"], "gsis_id": ["00-A", "00-B", "00-C"]})

    def test_archive_maps_publish_date_to_week_and_drops_played_games(self):
        raw = pd.DataFrame(
            [
                # Friday of week 1: the Thursday game (AAA/BBB) is over, so its player is dropped.
                {"page": "weekly-wr", "fantasypros_id": 11, "team": "AAA", "ecr": 5.0, "sd": 1.0, "best": 3, "worst": 8, "scrape_date": "2025-09-05"},
                {"page": "weekly-wr", "fantasypros_id": 22, "team": "CCC", "ecr": 12.0, "sd": 2.0, "best": 9, "worst": 15, "scrape_date": "2025-09-05"},
                # Friday of week 2.
                {"page": "weekly-wr", "fantasypros_id": 11, "team": "AAA", "ecr": 4.0, "sd": 1.0, "best": 2, "worst": 6, "scrape_date": "2025-09-12"},
                {"page": "weekly-lb", "fantasypros_id": 33, "team": "CCC", "ecr": 1.0, "sd": 0, "best": 1, "worst": 1, "scrape_date": "2025-09-12"},
            ]
        )
        out = clean_expert_ranks(raw, self.ids, kickoff_schedule())
        got = {(r.player_id, r.week): r.ecr for r in out.itertuples()}
        self.assertEqual(got, {("00-B", 1): 12.0, ("00-A", 2): 4.0})

    def test_latest_keeps_only_games_not_yet_started(self):
        raw = pd.DataFrame(
            [
                {"page": "ppr-wr", "fantasypros_id": "11", "team": "AAA", "ecr": 3.0, "sd": 1, "best": 1, "worst": 5,
                 "scrape_date": "2025-09-12", "kickoff": pd.Timestamp("2025-09-14 17:00", tz="UTC")},
                {"page": "ppr-wr", "fantasypros_id": "22", "team": "CCC", "ecr": 9.0, "sd": 1, "best": 1, "worst": 5,
                 "scrape_date": "2025-09-12", "kickoff": pd.Timestamp("2025-09-07 17:00", tz="UTC")},
            ]
        )
        out = clean_expert_ranks(raw, self.ids, kickoff_schedule(), now=pd.Timestamp("2025-09-13", tz="UTC"))
        self.assertEqual(out[["player_id", "season", "week", "ecr"]].values.tolist(), [["00-A", 2025, 2, 3.0]])

    def test_store_upserts(self):
        row = {"player_id": "00-A", "season": 2025, "week": 2, "ecr": 3.0, "sd": 1.0, "best": 1.0, "worst": 5.0}
        store_expert_ranks(pd.DataFrame([row]))
        store_expert_ranks(pd.DataFrame([{**row, "ecr": 2.0}]))
        self.assertEqual(ExpertRank.objects.get().ecr, 2.0)


class NewFeatureTests(TestCase):
    def test_depth_and_rank_features_line_up_with_the_week(self):
        games = schedule([2025], 4)
        stats = weekly_stats(games)
        depth = pd.DataFrame(
            [{"player_id": "00-AAA-WR", "season": 2025, "week": w, "tier": t} for w, t in [(1, 2), (2, 2), (3, 1), (4, 1)]]
        )
        ranks = pd.DataFrame([{"player_id": "00-AAA-WR", "season": 2025, "week": 3, "ecr": 7.0, "sd": 1.5, "best": 4.0, "worst": 10.0}])
        f = build_features(stats, games, depth=depth, ranks=ranks)
        wr = f[f["player_id"] == "00-AAA-WR"].set_index("week")
        self.assertEqual(wr.loc[3, "depth_tier"], 1)
        self.assertEqual(wr.loc[3, "depth_tier_prev"], 2)
        self.assertEqual(wr.loc[3, "depth_change"], -1)
        self.assertEqual(wr.loc[3, "ecr"], 7.0)
        self.assertTrue(np.isnan(wr.loc[2, "ecr"]))
        for col in DEPTH_FEATURES + EXPERT_FEATURES:
            self.assertIn(col, f.columns)

    def test_features_are_empty_without_the_data(self):
        games = schedule([2025], 2)
        f = build_features(weekly_stats(games), games)
        self.assertTrue(f[DEPTH_FEATURES + EXPERT_FEATURES].isna().all().all())


def rows(preds, actual, seasons=(2022, 2023, 2024, 2025, 2026), weeks=6, players=20, positions=("WR", "RB")):
    out = []
    for s in seasons:
        for w in range(1, weeks + 1):
            for i in range(players):
                pos = positions[i % len(positions)]
                out.append({"season": s, "week": w, "player_id": f"p{i}", "position": pos})
    df = pd.DataFrame(out)
    df["actual"] = actual(df)
    df["pred"] = preds(df)
    return df


class EvalGateTests(TestCase):
    def setUp(self):
        rng = np.random.default_rng(0)
        self.truth = rng.normal(10, 5, 5 * 6 * 20).clip(0)
        noise = rng.normal(0, 4, len(self.truth))
        self.champion = rows(lambda d: self.truth + noise, lambda d: self.truth)

    def test_better_challenger_passes(self):
        challenger = self.champion.assign(pred=self.truth + (self.champion["pred"] - self.truth) * 0.7)
        result = compare(self.champion, challenger)
        self.assertTrue(result["passed"], result["checks"])
        self.assertLess(result["average"]["challenger"], result["average"]["champion"])

    def test_identical_challenger_fails(self):
        result = compare(self.champion, self.champion.copy())
        self.assertFalse(result["passed"])
        self.assertFalse(result["checks"]["lower_average_error"])

    def test_better_overall_but_worse_at_a_position_fails(self):
        pred = self.truth + (self.champion["pred"] - self.truth) * 0.7
        rb = self.champion["position"] == "RB"
        pred = np.where(rb, self.champion["pred"] + 1.5, pred)
        result = compare(self.champion, self.champion.assign(pred=pred))
        self.assertFalse(result["checks"]["no_position_slips"])
        self.assertFalse(result["passed"])

    def test_rank_correlation_is_perfect_for_perfect_projections(self):
        perfect = self.champion.assign(pred=self.champion["actual"])
        include = pd.Series(True, index=perfect.index)
        self.assertAlmostEqual(rank_correlation(perfect, "pred", include), 1.0)


CHALLENGER = ModelSpec("test-challenger", tuple(FEATURES))


class ShadowAndReportTests(TestCase):
    def setUp(self):
        populate_db(weeks=8, played_through=(2025, 6))
        patcher = mock.patch("predictor.pipeline.CHALLENGER", CHALLENGER)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_champion_is_v2(self):
        self.assertEqual(CHAMPION.name, "v2-depth-ecr")

    def test_pipeline_stores_shadow_projections_for_the_target_week(self):
        run_pipeline(num_rounds=5)
        shadow = ShadowPrediction.objects.filter(season=2025, week=7)
        self.assertEqual(shadow.count(), Prediction.objects.filter(season=2025, week=7).count())
        self.assertEqual(set(shadow.values_list("model_name", flat=True)), {CHALLENGER.name})

    def test_report_flags_a_group_missed_every_week(self):
        run_pipeline(num_rounds=5)
        # Every QB scores 8 points more than projected in each graded week.
        for p in Prediction.objects.filter(season=2025, player__position="QB"):
            WeeklyStat.objects.filter(player_id=p.player_id, season=2025, week=p.week).update(
                fantasy_points_ppr=p.points_ppr + 8
            )
        with mock.patch("predictor.report.FLAG_MIN_GAMES", 10):  # 4 teams x 4 weeks = 16 QB games
            report = build_report(2025)
        self.assertIsInstance(report, ModelReport)
        flagged = {(f["group"], f["value"]) for f in report.report["weaknesses"]}
        self.assertIn(("position", "QB"), flagged)
        self.assertEqual(report.through_week, 6)

    def test_flags_need_the_same_direction_every_week(self):
        df = pd.DataFrame(
            {
                "week": np.repeat([1, 2, 3, 4], 20),
                "miss": np.repeat([3.0, -3.0, 3.0, 3.0], 20),
                **{dim: "x" for dim in ["position", "tier", "streak", "career", "injury", "venue", "team"]},
            }
        )
        self.assertEqual(find_weaknesses(df), [])
        self.assertEqual(len(find_weaknesses(df.assign(miss=2.0))), 7)

    def test_shadow_is_graded_against_live_projections(self):
        run_pipeline(num_rounds=5)
        # Pretend week 7 was played: grade both models on it.
        Prediction.objects.filter(season=2025, week=7).update(is_backtest=False)
        for p in Prediction.objects.filter(season=2025, week=7).select_related("player"):
            WeeklyStat.objects.create(
                player_id=p.player_id, season=2025, week=7, team=p.team, opponent=p.opponent,
                position=p.player.position, fantasy_points_std=10, fantasy_points_ppr=12,
            )
        shadow = build_report(2025).report["shadow"]
        self.assertEqual(len(shadow), 1)
        self.assertEqual(shadow[0]["model"], CHALLENGER.name)
        self.assertEqual(shadow[0]["weeks"], 1)
        self.assertGreater(shadow[0]["games"], 0)

    def test_model_report_endpoint(self):
        self.assertIsNone(self.client.get("/api/model-report").json()["report"])
        run_pipeline(num_rounds=5)
        build_report(2025)
        data = self.client.get("/api/model-report").json()
        self.assertEqual(data["season"], 2025)
        self.assertIn("weaknesses", data["report"])


class PromotionRetrainTests(TestCase):
    def test_deploy_retrains_once_after_a_promotion(self):
        from io import StringIO

        from django.core.management import call_command

        from predictor.models import ModelRun

        populate_db()
        run_pipeline(num_rounds=5)
        ModelRun.objects.update(features=list(FEATURES))  # as if trained by the previous champion
        with (
            mock.patch("predictor.management.commands.refresh.ingest", return_value={}) as ingest,
            mock.patch("predictor.management.commands.refresh.current_season", return_value=2025),
        ):
            call_command("refresh", "--if-empty", stdout=StringIO())
            ingest.assert_called_once_with([2025])
            self.assertEqual(ModelRun.objects.latest().features, list(CHAMPION.features))
            out = StringIO()
            call_command("refresh", "--if-empty", stdout=out)
        self.assertIn("skipping", out.getvalue())
