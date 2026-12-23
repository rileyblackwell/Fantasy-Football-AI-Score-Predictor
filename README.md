# Fantasy Football Score Predictor

A web app that projects weekly fantasy points (PPR, half-PPR and standard) for every NFL QB, RB, WR, TE and team defense (D/ST), and grades every published projection against the real result.

Live at https://fantasy-football-score-predictor.up.railway.app

- **Backend:** Django + Django REST Framework, Postgres in production (SQLite locally)
- **Frontend:** React 19 + Vite + TypeScript, built and served by Django (WhiteNoise)
- **Model:** LightGBM gradient boosting, trained on CPU in a few seconds
- **Data:** [nflverse](https://github.com/nflverse) via `nflreadpy` (weekly stats, schedules with Vegas lines, rosters, injury reports, depth charts) and FantasyPros expert consensus rankings archived by [DynastyProcess](https://github.com/dynastyprocess/data)
- **Hosting:** Railway (web service, Postgres, and a daily cron service)

The original scraper and PyTorch notebook live in [`legacy/`](legacy/) for reference.

## How predictions are made

1. `ingest` downloads regular-season box scores since 2016 (players, plus team defense stats scored with standard D/ST rules: sacks, turnovers, TDs, safeties, blocked kicks and points-allowed tiers) plus schedules, injury reports, offensive snap counts, nflverse's expected fantasy points (ffopportunity) and player bios (birth date, draft slot), the current season's rosters, weekly depth charts (from 2025 the last
   snapshot before each kickoff), and FantasyPros weekly expert consensus ranks (2020 on; a ranking is only kept when
   it was published before the player's game).
2. `features.py` builds one row per player-week using only information from *before* that week: recent scoring
   (last 1/3/5/10/20 games, a weighted recent average, season, last season, last two seasons and career averages),
   usage (targets, carries, pass attempts, target share, snap share, air yards, expected points), Vegas implied team
   total and spread, how many points the opponent has allowed to that position, this week's injury report (the
   player's own status and the recent workload of teammates ruled out), and age, years in the league and draft slot.
3. `modeling.py` trains two LightGBM models (PPR and standard; half-PPR is their average) with Huber loss.
4. `pipeline.py`
   - scores a model trained on earlier seasons against the last full season (shown on the "How it works" page),
   - backtests the current season's played weeks with a model that never saw this season,
   - trains the final model on everything and projects the next unplayed week for active rostered players.
5. A **challenger** model (`CHALLENGER` in `modeling.py`) can run in the shadow: it projects the same week, its
   projections are stored in `ShadowPrediction` and never shown, and it is graded against the live model on real
   games. The current champion, `v2-depth-ecr` (promoted Dec 2026), adds depth-chart role and expert consensus ranks
   to the original features; no challenger is running right now.
6. Projections published before kickoff are never overwritten, so the Scorecard page (`/api/accuracy`) grades what the site actually showed.
7. Trained models are stored in Postgres (`ModelRun.boosters`), so nothing depends on the container's disk.
8. The Trade Analyzer (`/api/rest-of-season`, `rest_of_season.py`) turns the upcoming week's projections into
   rest-of-season totals at request time: each remaining game is the player's per-game rate adjusted for how many
   points that opponent has allowed to the position this season, and bye weeks add nothing. No extra training or
   stored data.

## Improving the model safely

A model change ships only when it is proven better:

1. **Eval gate.** `python manage.py evaluate_models` backtests the champion and the challenger on the last five
   seasons (each season projected by a model trained only on earlier ones). The challenger passes only if it has
   a lower average error, wins at least 4 of 5 seasons, slips no more than 0.03 points at any position, ranks
   players at least as well, and the gain holds up when whole weeks are resampled. It also fails if the champion
   gets worse than its recorded baseline (`predictor/eval_baseline.json`). The **Model eval gate** GitHub Actions
   workflow runs it on every pull request that touches the model, at no cost to Railway.
2. **Shadow weeks.** A challenger that passes runs in the shadow for at least two weeks.
3. **Weakness report (paused).** Not run on a schedule while the model is frozen. Run `python manage.py model_report` by hand to rebuild it. `report.py` slices this season's graded projections by
   position, projected tier, hot or cold streak, career stage, injury status, home or away and team, and flags any
   group missed by 1+ point on the same side in each of the last 4 weeks (40+ games). It also compares the shadow
   challenger with the live model. Read it at `/api/model-report` or with `python manage.py model_report`.
4. **Promotion.** Make the challenger the champion in `modeling.py`, set `CHALLENGER = None` (or the next idea),
   and run `python manage.py evaluate_models --update-baseline` to record the new baseline.

## Local development

```bash
# Backend
python -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt
cd backend
export DJANGO_DEBUG=1
python manage.py migrate
python manage.py refresh        # first run loads 2016-today (about 30s), then trains
python manage.py runserver      # http://localhost:8000

# Frontend (in another terminal) with hot reload, proxying /api to Django
cd frontend
npm install
npm run dev                     # http://localhost:5173
```

Useful commands:

| Command | What it does |
| --- | --- |
| `python manage.py refresh` | Daily job: pull current-season data, retrain, write predictions |
| `python manage.py refresh --if-empty` | Same, but only if no model exists yet (used on deploy) |
| `python manage.py injury_refresh` | Game-day job, run hourly: in the hours around kickoffs, update injury statuses from ESPN's public injury feed (nflverse if ESPN can't be read) and re-project players whose games haven't started (no retraining); exits at once otherwise. `--force` runs it anytime |
| `python manage.py ingest --full` | Reload every season from 2016 |
| `python manage.py train` | Retrain and re-predict without downloading |
| `python manage.py evaluate_models` | Eval gate: backtest champion vs challenger on the last 5 seasons |
| `python manage.py model_report` | Rebuild the weekly weakness report and print its flags |

## Tests

```bash
cd backend && python manage.py test predictor
cd frontend && npm test
```

## Deploying on Railway

The root `Dockerfile` builds the React app and the Django image. One project holds three services:

| Service | Start command | Notes |
| --- | --- | --- |
| `web` | Dockerfile default (gunicorn) | Pre-deploy: `python manage.py deploy_setup` (migrate, then load data and train if the DB is empty). Healthcheck `/api/health`. Serverless sleep on. |
| `refresh` | `python manage.py refresh` | Same image, cron `0 11 * * *` (daily, 11:00 UTC). Runs ~20s at ~0.5 GB, then exits. |
| `injuries` | `python manage.py injury_refresh` | Same image, cron `0 * * * *` (hourly). Works only from 5 hours before a game day's first kickoff to 1 hour after its last: Sunday about 8am to 9:20pm ET, Thursday and Monday nights about 3:15pm to 9:15pm ET. A run takes a few seconds; outside those hours it exits in about a second. |
| `Postgres` | Railway template | `DATABASE_URL` is referenced by the app services. |

Environment variables for `web`, `refresh` and `injuries`: `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `DJANGO_SECRET_KEY`.
