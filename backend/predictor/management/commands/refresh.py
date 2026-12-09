import logging
import time
import traceback

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from predictor.ingest import current_season, ingest
from predictor.modeling import CHAMPION
from predictor.models import DepthChart, ModelRun, RefreshLog, WeeklyStat
from predictor.pipeline import run_pipeline
from predictor.report import build_report

logger = logging.getLogger(__name__)


def needs_full_load() -> bool:
    """True on an empty database, one loaded before team defenses or depth charts were added, or one whose
    latest model predates the snap-share, expected-points and injury features (their history needs a reload)."""
    if not WeeklyStat.objects.exists() or not WeeklyStat.objects.filter(position="DST").exists():
        return True
    if not DepthChart.objects.exists():
        return True
    latest = ModelRun.objects.order_by("-created_at").first()
    return latest is not None and "snap_last1" not in (latest.features or [])


def needs_ranges() -> bool:
    """True when the latest model predates score ranges, so a deploy retrains once to add them."""
    latest = ModelRun.objects.order_by("-created_at").first()
    return latest is not None and "ppr_q90" not in (latest.boosters or {})


def needs_new_champion() -> bool:
    """True when the latest model was trained on other features than the champion's (after a promotion),
    so a deploy retrains once instead of waiting for the next daily run."""
    latest = ModelRun.objects.order_by("-created_at").first()
    return latest is not None and list(latest.features or []) != list(CHAMPION.features)


class Command(BaseCommand):
    help = (
        "Scheduled job: pull the latest nflverse data, retrain and write predictions. "
        "Loads all history the first time it runs on an empty database."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--if-empty", action="store_true", help="Only run when there are no predictions yet (used on deploy)"
        )

    def handle(self, *args, if_empty=False, **options):
        full_load = needs_full_load()
        if if_empty and ModelRun.objects.exists() and not full_load and not needs_ranges() and not needs_new_champion():
            self.stdout.write("Data already loaded; skipping refresh.")
            return
        log = RefreshLog.objects.create()
        start = time.perf_counter()
        try:
            latest = current_season()
            if full_load:
                seasons = list(range(settings.FIRST_SEASON, latest + 1))
            else:
                seasons = [latest]
            summary = ingest(seasons)
            run = run_pipeline()
            report_note = _weekly_report(run.metrics.get("target_season"))
            log.message = (
                f"Seasons {seasons[0]}-{seasons[-1]}: {summary}. Model run {run.pk} trained on "
                f"{run.training_rows} rows in {run.training_seconds}s. {report_note} "
                f"Total {time.perf_counter() - start:.1f}s."
            )
            log.success = True
        except Exception as exc:
            log.message = traceback.format_exc()[-4000:]
            raise CommandError(f"Refresh failed: {exc}") from exc
        finally:
            log.finished_at = timezone.now()
            log.save()
        self.stdout.write(self.style.SUCCESS(log.message))


def _weekly_report(season: int | None) -> str:
    """Rebuild the weakness report. It is a diagnostic, so a failure here never fails the refresh."""
    if season is None:
        return "No report."
    try:
        report = build_report(int(season))
    except Exception:
        logger.exception("Weakness report failed")
        return "Report failed."
    if report is None:
        return "No graded games to report on yet."
    return f"Report through week {report.through_week}: {len(report.report['weaknesses'])} weak spot(s) flagged."
