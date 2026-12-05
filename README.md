# ShopPlan

Plans CNC shop work: which machine, in what order, finishing when. See [PLANNING.md](PLANNING.md) for the full plan and [docs/BUILD_LOG.md](docs/BUILD_LOG.md) for what has been built.

## Run it locally (Windows)

Needs [uv](https://docs.astral.sh/uv/) (Python) and Node 22+.

First time only, create the database (`backend/shopplan.db`) and load the made-up sample shop and its sample jobs:

```
cd backend
uv run alembic upgrade head
uv run python -m app.seed
```

After pulling changes that add a migration, run `uv run alembic upgrade head` again. The seed never overwrites real data: it fills the shop only when the database is empty, and adds sample jobs only while the sample shop is loaded and there are no jobs yet. Both are labelled as made up in the app, and the Jobs tab can delete the sample jobs in one go.

Then open two terminals:

```
cd backend
uv run uvicorn app.main:app --reload --port 8000
```

```
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173. The top bar says "Backend online" when both halves are running. The backend's API documentation is at http://localhost:8000/docs.

## Checks

```
cd backend && uv run pytest && uv run ruff check . && uv run ruff format --check . && uv run alembic check
cd frontend && npm run lint && npm run build
```

The same checks run on GitHub Actions on every push and pull request (`.github/workflows/ci.yml`).

## Backups

While the backend runs, it copies the database to `backend/backups/shopplan-YYYY-MM-DD.db` once a day and keeps the last 14. To make a copy now: `cd backend && uv run python -m app.backup`. To restore one: stop the backend, copy the backup over `backend/shopplan.db`, then start it again. The backups sit on the same disk as the database, so copy the folder somewhere else now and then (a USB stick or a cloud folder).
