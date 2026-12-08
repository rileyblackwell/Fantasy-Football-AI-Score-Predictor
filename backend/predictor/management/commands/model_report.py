import json

from django.core.management.base import BaseCommand, CommandError

from predictor.pipeline import target_week
from predictor.report import build_report


class Command(BaseCommand):
    help = "Build the weekly weakness report (also runs after every refresh) and print its flagged groups."

    def add_arguments(self, parser):
        parser.add_argument("--season", type=int, help="Season to report on (default: the current one)")

    def handle(self, *args, season=None, **options):
        if season is None:
            tw = target_week()
            if tw is None:
                raise CommandError("No current season; pass --season")
            season = tw[0]
        report = build_report(season)
        if report is None:
            self.stdout.write("No graded games yet.")
            return
        data = report.report
        self.stdout.write(f"Season {season} through week {report.through_week}: {data['games']} games, MAE {data['mae']}")
        self.stdout.write(json.dumps({"weaknesses": data["weaknesses"], "shadow": data["shadow"]}, indent=2))
