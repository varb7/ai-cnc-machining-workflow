# Build log

What was built, step by step, and why. Newest at the bottom. Decisions that change the plan also go in the decision log in [PLANNING.md](../PLANNING.md).

## Build order (MVP)

| Step | What | Status |
|------|------|--------|
| 1 | Backend skeleton | Done |
| 2 | Frontend skeleton | Done |
| 2b | Visual polish of the shell (taste-skill guidance) | Done |
| 2c | Redesign with impeccable: "Registered Plate" look | Done |
| 3 | Shop data: Machine, Operator, Calendar models, migrations, sample shop | Done |
| 4 | Shop screen | Done |
| 5 | Jobs: model, API, screen | Next |
| 6 | Scheduler logic + tests (needs the round 3 answers on scheduling rules first) | |
| 7 | Schedule screen (machine-by-day chart) | |
| 8 | Floor log | |
| 9 | CI (GitHub Actions) and daily database backup | |

---

## Step 1: Backend skeleton (2026-12-05)

**What:** a FastAPI app in `backend/` with one endpoint, `GET /api/health`, which answers `{"status": "ok"}`.

**Files:**
- `backend/pyproject.toml`: dependencies (FastAPI, Uvicorn; dev: pytest, ruff, httpx) managed with uv; ruff and pytest settings.
- `backend/app/main.py`: the app and the health endpoint.
- `backend/tests/test_health.py`: one test that calls the endpoint.
- `.gitignore`: Python, Node and local data files (`*.db`, `backups/`).

**Why:** every later backend step adds routes to this app. The health endpoint lets the frontend show whether the backend is reachable.

**Notes:** SQLAlchemy and Alembic are not added yet; they arrive in step 3 with the first tables. The two warnings in the test run come from inside FastAPI/Starlette, not our code.

## Step 2: Frontend skeleton (2026-12-05)

**What:** a React + TypeScript app in `frontend/` (Vite) with the app shell: a top bar with the four MVP tabs (Schedule, Jobs, Floor log, Shop) and a connection status.

**Files:**
- `frontend/vite.config.ts`: forwards every `/api/...` call to the backend on port 8000, so the browser only talks to one address.
- `frontend/src/api.ts`: `api(path)`, the one helper every screen uses to call the backend; throws on an error response.
- `frontend/src/App.tsx`: top bar, tabs (switched by the `#schedule`, `#jobs`, `#floor`, `#shop` part of the URL, so the browser back button works), "Connected" / "Backend offline" status, and a placeholder per tab.
- `frontend/src/index.css`: colours from the prototype (steel ink, safety-yellow, red for late; light and dark mode) and the top-bar styles.
- `README.md`: how to run both halves on Windows and how to run the checks.

**Why:** gives every later step a place to show its screen, and proves the frontend and backend talk to each other.

**Decisions and notes:**
- Linter is **oxlint** (the current Vite template's default) instead of ESLint as written in the plan: same job, faster, no setup.
- Tabs use the URL hash instead of a router library: four fixed tabs do not need one. Revisit if screens need their own sub-pages (e.g. one job's detail page).
- Fonts: none loaded in this step (system font); fixed in step 2b.
- The prototype's look is a starting point only; it gets reworked with the taste-skill polish later.

## Step 2b: Visual polish of the shell (2026-12-05)

**What:** the shell looked bare, so it was restyled using the design guidance from the taste-skill (`design-taste-frontend`). Only its general rules were borrowed (spacing scale, type sizes, one accent colour, one radius scale, hover timings). Its website rules (one section per screen, photographs, hero animations) and its automatic checker were not used, because this is a working app, not a marketing page.

**Changes:**
- **Fonts:** IBM Plex Sans (variable, with a narrower width used for headings) and IBM Plex Mono for machine names and codes. Installed as npm packages (`@fontsource-variable/ibm-plex-sans`, `@fontsource/ibm-plex-mono`), so the files ship with the app and work offline. Chosen from the skill's list for technical software ("engineered and sober"); replaces Inter and Barlow from the prototype.
- **Top bar:** logo mark redrawn as a spindle, nav words draw an underline on hover (150ms in, 120ms out), the current page keeps a 2px safety-yellow bar, and the connection status is a pill with a green or red dot. On phones the logo name and status text hide to make room for the tabs.
- **Page header:** each page has a "Step N" badge, a title and one line saying what the page is for.
- **Empty states** (`frontend/src/components/EmptyState.tsx`): each unbuilt page shows a sketch of the screen it will become (machine lanes with bars and a "now" line for Schedule, rows with status chips for Jobs, big buttons and a part counter for Floor log, record cards for Shop) and which step builds it. These are temporary and are deleted as each page is built.
- **Styles** (`frontend/src/index.css`): spacing tokens `--s-1`..`--s-7` (4 to 48px), radius tokens, motion tokens, light and dark mode following the computer's setting.

**Checked:** screenshots at 1440px and 390px in dark mode (taken with the skill's headless-Chrome script). Light mode was not screenshotted.

## Step 2c: Redesign with the impeccable skill (2026-12-05)

**Why:** after step 2b the shell still read as generic AI-generated. The `impeccable` design skill was installed (`.claude/skills/impeccable`) and used for a full redesign.

**Process (impeccable's flow):**
1. **Product record:** a short interview, saved as `PRODUCT.md` (users, purpose, operating context, constraints). Answers: the main user is the planner at the office PC; the floor tablet is used with gloves or oily hands under harsh light; the shop has 10 to 25 machines.
2. **Direction round:** visual worlds were drawn from the machine shop's own culture, a seeded roll picked one, and catalogue "challengers" were weighed against it. Three hands were shown on impeccable's decision page (the first, a bolder one, a safer one). The user chose **Registered Plate** from the bolder hand.
3. **Direction contract:** written to `.impeccable/surfaces/frontend-src-app-tsx.md` (thesis, palette and materials, first viewport, seed reference). Later design work reloads it.
4. **Build, check, review:** built in code, checked with impeccable's first-viewport check at 1440 and 390 wide and its design detector (no findings), then a fresh-context finish review.

**The look ("Registered Plate"):**
- The screen is a near-white printed sheet (#f5f4f6, warmer at the top left, cooler at the bottom right); the main content sits on a white "plate" with registration crosshairs on its corners.
- Ink #16181a, 1px hairlines, square corners. One typeface family: **Geist** for text and headings at regular weight, **Geist Mono** in small uppercase for tabs, labels and codes. Both bundled as npm packages (`@fontsource-variable/geist`, `@fontsource-variable/geist-mono`), so the app works offline. IBM Plex was removed.
- Idle machine time will show as a dot pattern; the selected job turns solid ink; late is red and at risk amber, always with a word.
- **Signature:** a round seal (periwinkle #dcddf3) stamped half off the schedule plate's corner, saying when the plan was last calculated. Until the scheduler exists it says "No plan yet". It stamps in once on load (520ms), the page's only authored motion.
- Light mode only: the planner works in a daylight office. Dark mode from the prototype was dropped.

**Removed:** the "Step N" badge above page titles (impeccable bans labels above headings); it moved to the plate's footer ("Built in").

**Files:** `frontend/src/index.css` (rewritten), `frontend/src/App.tsx` (plate, crosshairs, seal, footer), `frontend/src/components/EmptyState.tsx` (unlabelled sketches: no data exists yet, so no fake job numbers), `frontend/src/main.tsx` (font imports), `PRODUCT.md`, `.impeccable/` (surface brief, decision sketches, review screenshots).

**Review and documentation:** a fresh-context finish review asked for 8 fixes (cool-only paper ground, day columns in the schedule sketch, the seal straddling the plate corner, no state colour without a word, a status word on phones, plain shop wording instead of build-step jargon, an accessible label on the seal, and recording the deferred controls). All were applied; one follow-up kept the seal inside the margin at 1280 and 1366 px wide. Final verdict: ship. The design system as built is recorded in `DESIGN.md` (with `.impeccable/design.json`); later design work follows it.


## Step 3: Shop data (2026-12-05)

**What:** the backend now stores the shop the scheduler will plan with: machines, operators and the shop calendar, in a SQLite database (`backend/shopplan.db`, not committed), with an API to read and change them and a made-up sample shop to start from.

**The records:**
- **Machine:** the shop's own code as its id (`L-2`), name, type (lathe, vmc or hmc), controller (make, model, and the dialect that later picks the post-processor), envelope (mm), spindle (max rpm, kW), tooling (stations, live tools), options (bar feeder, C-axis, 4th axis) and active. Same shape as the example record in PLANNING.md; "turret" became `tooling` so it also fits a mill's magazine.
- **Operator:** name, shift, the machine types they can set up, active.
- **Shop calendar:** one for the whole shop: shifts per day, first shift start, hours per shift, efficiency %, working days, machines per operator.

**Rules checked on every save:** machine type and spindle values must make sense; shifts x hours cannot pass 24; the start time must be a real time; working days are unique days of the week. Bad input gets a clear error (HTTP 422), not a broken record.

**API** (all under `/api`, browsable at http://localhost:8000/docs): `machines` and `operators` (list, read one, add, change, delete) and `calendar` (read, save).

**Sample shop** (`uv run python -m app.seed`): 6 Fanuc machines (4 lathes, 2 VMCs), 5 operators over 2 shifts, and a 2 x 8 h, Monday to Saturday calendar at 80% efficiency. All names are invented. It only fills an empty database, so it can never overwrite real data.

**Migrations:** Alembic (`backend/migrations/`). Each change to the database layout becomes a numbered script, so a database holding real data is upgraded, not rebuilt. The first script creates the three tables. `uv run alembic check` confirms the code and the migrations agree.

**Files:** `backend/app/db.py` (connection), `models.py` (tables), `schemas.py` (what the API accepts, with the rules above), `routers/shop.py` (endpoints), `seed.py` (sample shop), `migrations/` + `alembic.ini`, `tests/conftest.py` (each test gets its own in-memory database), `tests/test_shop.py`. Dependencies added: SQLAlchemy, Alembic.

**Checked:** 7 tests pass (seed runs once only; add/change/delete machines and operators; bad specs and impossible calendars rejected); ruff lint and format clean; `alembic check` clean; the running app serves the sample shop through the Vite proxy.

**Left for later (the two delete shortcuts are marked `shortcut:` in `routers/shop.py`):**
- Deleting a machine or operator removes it outright. Once jobs and time logs point at them, delete will be refused or switched to marking them inactive.
- Tools (also in PLANNING.md's data model) are not in this step; the scheduler does not need them.
- Holidays and one-off closed days are not in the calendar yet.
- An operator's shift is not checked against the calendar's number of shifts.
- Setup note: PowerShell 5.1 writes files with a hidden byte-order mark that Alembic cannot read; `alembic.ini` is saved without one.

## Step 4: Shop screen (2026-12-05)

**What:** the Shop tab now shows and edits the real shop data from step 3, replacing its placeholder sketch. Built with the impeccable skill inside the existing Registered Plate design (no new look).

**Decisions (asked before building):** one stacked page (calendar, then machines, then operators); clicking a row opens a side panel form beside the table; "Mark inactive" is the normal way to take a machine or operator out, and a real delete sits behind a two-step confirmation, meant only for typos.

**The screen:**
- **Shift calendar:** a summary strip: shift times (worked out from the start time and hours), working days ("Mon–Sat"), efficiency, machines per operator, and the **plannable hours per machine per week** (shifts x hours x days x efficiency; 76.8 h for the sample shop). "Edit calendar" turns the strip into a form.
- **Machines:** a table on a plate (code, name, type, controller, max speed, power, tool stations, options, status). Click a row or tab to its code and press Enter: the row turns solid ink and the panel opens with every field, grouped as controller, spindle and tools, working envelope, options. Envelope fields follow the type: turning diameter, length and bar capacity for a lathe; X, Y, Z travel for a mill.
- **Operators:** same pattern: name, shift (with its times), the machine types they can set up.
- **States:** loading, backend not reachable (says how to start it), empty lists (says how to load the sample shop), inactive rows (muted, labelled "Inactive"), saving, and errors from the backend shown in words in the panel.

**Files:** `frontend/src/pages/shop/` (`ShopPage.tsx`, `CalendarStrip.tsx`, `forms.tsx`, `fields.tsx`, `data.ts`), `frontend/src/components/Plate.tsx` (the crosshair plate, now shared), `frontend/src/types.ts` (record types matching the backend), `frontend/src/api.ts` (readable errors, empty replies from delete), `frontend/src/index.css` (buttons, inputs, tables, panel), `frontend/src/App.tsx` (Shop tab shows the page). The Shop placeholder sketch was deleted.

**Checked:** build and lint clean; impeccable's design check ran on every UI edit and its full detector on the live page found nothing. The page was driven in headless Edge at 1440 and 390 wide: opening a record, an empty required field (blocked before sending), the delete confirmation, the calendar editor, and a real Mark inactive / Mark active round trip.

**Fixed during checks:** the panel kept showing "Mark inactive" after a save (it now shows what the backend stored); grey text on the selected (black) row was too faint; "C-axis" broke at its hyphen; the calendar editor squeezed the working days; the calendar strip did not stack on phones; a stray scrollbar beside the tabs (the active-tab underline overflowed by 1px).
**Finish review (impeccable's own reviewer, fresh context).** It first refused stale screenshots and asked for a full set after the last edit, including loading, backend-down and empty states. Those were simulated by intercepting the page's requests in a headless browser, so no real data was touched. The set lives in `.impeccable/review/shop-*.png`. Verdict: **fix**. Applied:
1. "Mark inactive / Mark active" saved the whole form, including half-made edits. It now sends only the stored record with the status flipped; unsaved edits stay in the form.
2. The panel was taller than the screen. It now scrolls inside the window with Save/Cancel pinned at its bottom.
3. Beside the panel the table cut off its Status column at office widths (1280–1366). While the panel is open it now hides Controller, Power and Options, which the panel shows anyway.
4. Opening a record below 1100px gave no feedback (the panel appears under the table). It now scrolls to the panel and focuses its heading; Cancel returns focus to the row; the delete confirmation focuses "Keep it".
5. Backend errors read like code ("spindle max rpm: Input should be greater than 0"). They now use the screen's labels and plain words ("Max speed must be more than 0").
6. The panel showed internal values ("fanuc", "fanuc_t"). Make and "Program format" are now choices: "Fanuc", "Fanuc lathe (T)" / "Fanuc mill (M)".
7. The made-up sample shop looked real. The seed now sets a flag (new `app_flags` table, migration `ee8bb06c10f3`, `GET/DELETE /api/sample`). While it is set the Shop page says "Made-up sample shop", with a "This is my real shop" button that removes only the label.
8. Also: the Status column now prints only "Inactive" (blank means active); empty space in a record plate prints as the dot matrix; the top bar is solid (content showed through on phones).

DESIGN.md (map) and `.impeccable/design-full.md` were brought up to date with the controls by impeccable's documenter.
**Second review round.** Three of the fixes above were only partly done, and the reviewer sent them back:
- Opening a record now brings the whole panel, Save included, into view at every width, landing just below the top bar.
- A field the backend rejects is outlined in red next to the error sentence, marked as invalid for screen readers, and given focus.
- Table units keep their proper case (kW, rpm).

**Verdict:** all eight fixes resolved, with no open items after a final one-word fix (scroll to the panel's top, not its nearest edge).