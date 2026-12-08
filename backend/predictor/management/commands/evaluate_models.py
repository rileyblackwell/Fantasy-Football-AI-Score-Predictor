import json
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from predictor.evaluation import backtest, champion_drift, compare, save_baseline, season_mae, summary_markdown
from predictor.modeling import CHALLENGER, CHAMPION, NUM_ROUNDS
from predictor.pipeline import feature_frame, stats_frame, target_week

TEST_SEASONS = 5


class Command(BaseCommand):
    help = (
        "Eval gate: backtest the champion (and the challenger, if one is set) on recent seasons and fail "
        "unless the challenger is better. Needs data loaded first (manage.py ingest --full)."
    )

    def add_arguments(self, parser):
        parser.add_argument("--seasons", nargs="+", type=int, help=f"Test seasons (default: the last {TEST_SEASONS})")
        parser.add_argument("--num-rounds", type=int, default=NUM_ROUNDS)
        parser.add_argument("--summary", help="Write a Markdown report to this file (e.g. $GITHUB_STEP_SUMMARY)")
        parser.add_argument("--json", help="Write the full result as JSON to this file")
        parser.add_argument(
            "--update-baseline", action="store_true",
            help="Record the champion's error on complete seasons as the new baseline (after a promotion)",
        )

    def handle(self, *args, seasons=None, num_rounds=NUM_ROUNDS, summary=None, json=None, update_baseline=False, **options):
        stats = stats_frame()
        if stats.empty:
            raise CommandError("No stats in the database; run `manage.py ingest --full` first")
        frame = feature_frame(stats)
        played = sorted(int(s) for s in frame["season"].unique())
        seasons = seasons or played[-TEST_SEASONS:]
        tw = target_week()
        current = tw[0] if tw else None
        complete = [s for s in seasons if s != current]

        self.stdout.write(f"Backtesting {CHAMPION.name} on {seasons}...")
        champ_rows = backtest(frame, CHAMPION, seasons, num_rounds)
        champ_maes = season_mae(champ_rows)
        if update_baseline:
            save_baseline({s: champ_maes[s] for s in complete if s in champ_maes}, CHAMPION.name)
            self.stdout.write(self.style.SUCCESS(f"Baseline updated: {champ_maes}"))
        drift = champion_drift(champ_maes, complete)

        result = None
        if CHALLENGER is not None:
            self.stdout.write(f"Backtesting {CHALLENGER.name} on {seasons}...")
            result = compare(champ_rows, backtest(frame, CHALLENGER, seasons, num_rounds))

        report = summary_markdown(CHAMPION.name, champ_maes, drift, result, CHALLENGER.name if CHALLENGER else None)
        self.stdout.write(report)
        if summary:
            with open(summary, "a") as fh:
                fh.write(report)
        if json:
            Path(json).write_text(
                _dumps({"champion": CHAMPION.name, "champion_mae": champ_maes, "drift": drift, "challenger": result})
            )
        failures = []
        if not drift["passed"]:
            failures.append("the champion got worse than its recorded baseline")
        if result is not None and not result["passed"]:
            failures.append(f"challenger {CHALLENGER.name} did not pass the gate")
        if failures:
            raise CommandError("Eval gate failed: " + "; ".join(failures))
        self.stdout.write(self.style.SUCCESS("Eval gate passed."))


def _dumps(obj) -> str:
    return json.dumps(obj, indent=2, default=lambda o: o.item() if hasattr(o, "item") else str(o))
