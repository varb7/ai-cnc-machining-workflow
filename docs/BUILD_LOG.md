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
| 5 | Jobs: model, API, screen | Done (finish review pending) |
| 6 | Scheduler logic + tests | Done |
| 7 | Schedule screen (machine-by-day chart) | Done |
| 8 | Floor log | Done |
| 9 | CI (GitHub Actions) and daily database backup | Done |
| 10 | Part history and search | Done |
| 11 | Templates for simple parts | Done |
| 12 | Files on a job + 3D viewer (STEP/IGES) | Next |
| 13 | Fanuc backplot + cycle time into the scheduler (lathe, then VMC) | |
| 14 | G-code editor with live redraw, then part-change preview | |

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

## Step 5: Jobs (2026-12-05)

**What:** the Jobs tab lists customer orders in the order they should run and edits them, replacing its placeholder sketch. Each job is split into operations, each on one machine, with setup and cycle-time estimates.

**The records:**
- **Job:** job no. (unique, no spaces), customer, part, revision, quantity, due date, material, priority (`rank`, 0 runs first), closed (shipped or cancelled), and a `sample` flag for the made-up ones.
- **Operation:** step in the route (shown as OP10, OP20 ...), what is done, machine, setup (min), cycle per part (min), status (waiting, running or done). Editing a job keeps each operation's id, so later floor-log entries stay attached.

**API** (`backend/app/routers/jobs.py`): `jobs` list (open jobs by priority, then closed), read one, add (goes to the bottom), change, delete; `PUT /api/jobs/order` saves a new priority order; `DELETE /api/jobs/sample` removes only the made-up jobs. An unknown machine or a job number already in use is refused with the field named. A machine used by any job can no longer be deleted (it says which job, and to mark it inactive instead).

**Sample jobs:** `app.seed` adds 7 invented jobs (6 open, one 2 days late, 1 closed) on the sample machines, with due dates relative to today. They are added only while the sample shop is loaded and there are no jobs yet. Migration `7b2bb8543aa3` adds the two tables.

**The screen:**
- Open / Late / Closed filter with counts; a total of open machine hours.
- Priority is set by dragging a job by its grip, or with the arrow keys, Home and End on the grip (the new position is read out to screen readers). The order saves at once; if the save fails the list reloads and says so.
- Each row: order, job, customer, part and revision, quantity, due date ("2 days late" in red, always as words), route as machine chips (outlined = waiting, solid = running, faint = done), machine hours (setup + quantity x cycle).
- Side panel form, same pattern as the Shop records: job fields, then the operations with Earlier / Later / Remove, a machine picker grouped by type (inactive machines only if already used), hours per operation and in total. "Close job" / "Reopen job" sends only the stored record; delete is two-step.
- "Made-up sample jobs" note with a two-step "Delete sample jobs".

**Shared code:** `frontend/src/panel.ts` (save/delete with field-level errors, panel scroll and focus) and `components/Section.tsx` now serve Shop and Jobs; `FormActions` takes the switch wording ("Mark inactive" or "Close job").

**Checked:** 13 backend tests pass (round trip keeping operation ids, bad input, reorder, closed last, machine in use cannot be deleted, sample jobs added once and deleted alone); ruff, `alembic check`, frontend build and oxlint clean. Screenshots of every state (desktop, 1024, phone, panel, new job, drag, late, closed, empty, error, backend down) are in `.impeccable/review/jobs-*.png`.

**Left for later:**
- The impeccable finish review (fresh-context reviewer) has not run on this step yet.
- Machine hours count every operation, including ones marked done; once the floor log records good parts, remaining hours will use the parts left (round 3, question 4).
- Deleting a job is still a hard delete (`shortcut:` in `routers/jobs.py`); it will be refused once time logs exist.

## Step 6: Scheduler (2026-12-05)

**Rules first:** the open scheduling questions were answered and written into PLANNING.md's decision log before any code (scheduler rules, machine time only, one shop calendar, progress from good parts, CI and daily backup).

**What:** `backend/app/services/scheduler.py` turns the open jobs into a plan: when each operation starts and ends on its machine, and when each job finishes. `GET /api/schedule` works it out fresh on every request, so the plan always reflects the latest jobs and calendar (nothing is stored).

**How it plans:**
- Operations already **running** stay on their machine from now, ahead of everything else.
- Then jobs in the planner's priority order (due date breaks ties). Each operation goes on its machine as soon as both the machine is free and the job's previous operation has finished its whole batch. **Done** operations are skipped.
- Time = (setup + quantity x cycle) / efficiency, laid into the working windows of the shop calendar (first shift start, for all shifts, on working days). Windows may run past midnight (night shifts).
- **Job status:** late if it ends after its due date; at risk if less than one working day to spare; blocked if an operation sits on an inactive machine (with the reason in words); finished if every operation is done.

**Checked:** 9 new tests with fixed inputs and hand-worked answers (sequence and machine sharing, tie-break by due date, efficiency, weekends and time outside shifts, a night shift past midnight, running and done operations, each job status, the endpoint on the sample shop); 22 tests pass, ruff and `alembic check` clean. On the live sample shop: J-2401 (due 3 Dec) is late, J-2402 late, J-2404 at risk, the rest on time.

**Left for later:**
- A running operation books its whole quantity from now (`shortcut:` in the scheduler); the floor log (step 8) will reduce it to the parts left.
- The working day is one block from the first shift start; breaks between shifts are not modelled (efficiency covers them).
- Holidays, overlapping operations (transfer batches), operators and what-ifs, as in PLANNING.md step 1.4.

## Step 7: Schedule screen (2026-12-05)

**What:** the Schedule tab shows the plan from step 6, replacing its placeholder sketch. Built with the impeccable skill inside the Registered Plate design (no new look; the surface brief already fixed the schedule plate's composition, so there was no concept round).

**Decisions (asked before building):** working time only on the time axis (nights and closed days left out); range from today to the last planned operation, scrolling sideways when it does not fit; clicking a job highlights its route and opens a side panel; a "Finish dates" list under the chart.

**The screen:**
- **Machines chart:** one lane per active machine, one column per working day (from the calendar; the backend's `GET /api/schedule` now also returns the working days it planned over, so calendar logic stays in one place). Days share the plate's width (96–168 px each), else the chart scrolls with the machine column pinned. Monday columns carry a darker rule; shift changes a dotted one; elapsed time today is blank; a NOW marker sits at the calculation time.
- **Bars:** job no. and operation; outlined = planned, hatched = running now; late and at-risk jobs get a red or amber outline *and* the word. Idle time is the dot matrix.
- **Selecting a job** (click a bar or a Finish dates row; Escape lets go): its bars turn solid ink, the rest fade, a "Due" line marks the end of its due day, and the side panel shows the verdict in a sentence ("At risk. Planned to finish Mon 14 Dec, 15:17, due Mon 14 Dec. On the due day."), part and quantity, and each operation with its planned start and end. "Edit in Jobs" opens that job's panel on the Jobs tab (`#jobs/<id>`).
- **Plate foot:** says what the axis is (working day window, shifts, efficiency).
- **The seal** now shows the real calculation time ("Planned 18:53"), and "No plan yet" with no calendar; no seal while loading.
- **New job** at the right of the page head opens the Jobs new-job form (`#jobs/new`).
- **Finish dates:** order, job, customer, due, planned finish, margin ("3 days early", "On the due day", "4 days late", or why it is blocked), status word.
- **States:** loading, backend not reachable, no calendar (links to Shop), no open jobs, blocked job.

**Also fixed:** below 1100 px the record panel on Jobs did not stack under the table (a more specific rule kept two columns), squeezing the table to nothing on phones; links now use the ink instead of browser blue.

**Files:** `frontend/src/pages/schedule/` (`SchedulePage.tsx`, `Chart.tsx`, `time.ts`), `components/Seal.tsx`, `types.ts`, `index.css`, `App.tsx`, `pages/jobs/JobsPage.tsx`; backend `services/scheduler.py` and `schemas.py` (working days in the reply, one more test).

**Checked:** 22 backend tests, ruff, build and oxlint clean; impeccable's detector (remaining findings are the per-bar OP labels and the running hatch, both intended); first-viewport check at 1440 and 390; every state captured in headless Edge at 1440, 1280, 1024 and 390 (`.impeccable/review/schedule-*.png`), including real Tab-key focus.

**Review:** a fresh-context finish review asked for 7 fixes: running hatch hidden under the text (text now on tight knockouts, hatch in ink-2 like the legend); a clipped "AT RI…" and an amber bar with no word (a flagged bar now shows the whole word, dropping the op code first, and loses the colour if even the word does not fit); idle dots under the last lane when a job is selected (now plain plate, scrollbar right under the lanes); a missing "New job" in the page head; Finish dates on phones hiding due, finish and status (rows now stack); a sentence set in mono caps (now a mono count plus a Geist note); a "No plan yet" seal beside "Calculating the plan…" (no seal while loading). All applied and recaptured; final verdict: ship. First-viewport flags "New job" as a link that goes nowhere (a false positive: it is a hash route, checked by clicking), and the phone shows 37% of the first bar (the chart scrolls sideways).

**Left for later:** the plan is calculated when the page opens (no live refresh, so the seal does not stamp again on demand: a Recalculate action would give it that moment); no holidays on the axis yet; the "Go to job" field in the top bar (from the Jobs build); reviewer ideas: a thin route line joining a selected job's operations across lanes, and a week tick in the header.

## Step 8: Floor log (2026-12-05)

**What:** the Floor log tab records what really happens on the machines: setups and runs with start and end times, who did them, good parts and scrap. Logged parts reduce what is left, and the schedule books only the remainder. Replaces the tab's placeholder sketch (the last one; the `EmptyState` component and its CSS are gone).

**Decisions (asked before building):** no tablets for now, so the board is used from the office PC or a phone, and the operator is picked per machine on each start (the last operator on that machine is offered first); live Start/Stop buttons, with the supervisor correcting or adding entries afterwards; good parts and scrap (plus a note) on stop; when good parts reach the quantity, the screen offers to mark the operation done.

**Backend:**
- `TimeLog` model and migration: operation, machine (copied, so re-routing a job later doesn't rewrite history), operator, setup or run, start, end (empty while in progress), good, scrap, note. A machine has at most one entry in progress.
- `services/progress.py`: per operation, parts made, setup left (the estimate minus setup already under way; none once a setup ended or a run began), parts left, and actual setup and cycle times. The scheduler now books only what is left (this replaces the step 6 shortcut where a running operation booked its full quantity).
- `GET /api/floor`: every active machine with what is on it now and its open operations in planned order, with progress and actual vs estimate. `GET/POST /api/timelogs` (start now, or add a forgotten entry with times), `POST /api/timelogs/{id}/stop`, `PUT` and `DELETE` for corrections, `PUT /api/operations/{id}/status` for one-tap "mark done".
- Records with time logged can no longer be deleted: a job (close it), an operation removed from a job, an operator or a machine (mark inactive). Sample floor history (a setup, a past run and one under way) is added for the sample jobs already running, and is deleted with them.

**The screen:**
- **Machines:** a ruled list, one row per machine, keys aligned down the plate. An idle machine prints as the dot matrix with its next operation, an operation picker, an operator picker, and Start setup / Start run (the likely next one is the filled key). A busy machine shows Running or Setting up, the job and operation, since when and for how long, who, parts made against the order, and actual against estimate. Stop opens good parts, scrap and note inline. When everything is made: "All 1,000 made" with "Mark OP10 done".
- **Entries:** the day's entries (any day via the date box), with a side panel to correct one (operator, kind, times, counts, note), add one that was not logged, or delete one.
- Keys are 52 px high; on phones they go full width and entries stack.

**Files:** backend `models.py`, `schemas.py`, `routers/floor.py`, `services/progress.py`, `services/scheduler.py`, `routers/jobs.py` and `routers/shop.py` (delete guards), `seed.py`, migration `c82b0fe233bc_time_logs.py`, `tests/test_floor.py`; frontend `pages/floor/` (`FloorPage.tsx`, `Station.tsx`, `EntryForm.tsx`), `types.ts`, `index.css`, `App.tsx`, `pages/shop/fields.tsx`.

**Checked:** 28 backend tests (6 new), ruff, `alembic check`, tsc and oxlint clean; the impeccable detector on the running page (no findings); first-viewport at 1440 and 390 (all ok); a real start/stop flow through the page against the backend (test data removed afterwards); every state captured in headless Edge (`.impeccable/review/floor-*.png`).

**Finish review:** a fresh-context reviewer first sent back four captures taken before the page had loaded (the capture script now waits for data). Then it asked for six fixes, all made: on phones the entry list and edit panel now stack instead of the list vanishing; Start and End each take a full row so the time reads whole; the Entries panel and tools use 52 px keys on phones, and Delete… is a key; "Choose who is working first." sits under the picker it names; the surface brief now says office PC and phones, tablets later; the SETTING UP tag was captured. It also suggested showing overruns: times more than 5% over the estimate now read "· 25% over" in amber. A last round kept that phrase from wrapping. Verdict: ship. During the review a test start/stop landed in the dev database (L-1 setup, V-1 run stopped); both were restored.

**Left for later:** tablets (the screen already works at tablet size); the Schedule's side panel and the Jobs tab don't show actual vs estimate yet (the floor board does); no scrap reasons.

## Step 9: CI and daily backup (2026-12-05)

**What:** every push and pull request now runs the checks on GitHub Actions, and the backend backs up its own database once a day.

**CI** (`.github/workflows/ci.yml`), two jobs side by side:
- backend: `uv sync --locked`, ruff check, ruff format check, pytest, then `alembic upgrade head` on a fresh database followed by `alembic check`, so a model change without its migration fails the build;
- frontend: `npm ci`, oxlint, then `npm run build` (type check and bundle).

**Backup** (`backend/app/backup.py`): SQLite's own backup API (safe while the app is writing) copies `shopplan.db` to `backend/backups/shopplan-YYYY-MM-DD.db`. The backend starts it at launch and looks again every hour; a new copy is made only when the date has changed, and the oldest beyond 14 are removed. A failed copy is logged and retried the next hour without stopping the app. `uv run python -m app.backup` makes one by hand. Chosen over a Windows scheduled task: nothing to install on the office PC, and while the app is running there is something to back up. `backups/` is git-ignored.

**Checked:** 31 backend tests (3 new: one copy a day with the data inside, only 14 kept, no database yet), ruff and format clean; the migrations run from empty and match the models (in a scratch copy, so the real database was not touched); oxlint and the frontend build pass. Restarted the backend: today's copy appeared with the real data (7 jobs, 6 floor entries). The workflow itself runs on GitHub on the next push.

**Left for later:** backups live on the same disk as the database; an off-machine copy (USB stick or cloud folder) is a step for go-live (PLANNING.md step 1.7). The file store will need the same once files on a job exist (step 12).

## Step 10: Part history and search (2026-12-05)

**What:** a fifth tab, Parts. It lists every part the shop has had a job for, with each job's real times, and starts a repeat order from them.

**Decisions (asked):** its own Parts tab; jobs get an optional rough size (diameter or width, and length, in mm) and the search finds sizes within ±20%; "New job from this" prefills a new job from the part's history.

**Backend:**
- `jobs.dia_mm` and `jobs.length_mm` (migration `0d95f40c89fe`), optional, both > 0.
- `GET /api/parts?q=&dia=&length=` (`app/routers/parts.py`) groups jobs by part name, ignoring case and surrounding spaces. Every word of `q` must appear in the job no., part, revision, customer or material. Parts last on a machine come first, most recent at the top; parts never run follow, by due date. Each job: made (good parts of its last operation) of quantity, scrap over all operations, when it was last logged, and per operation the estimate beside the actual from the floor log (the same `progress()` the scheduler and floor use).
- Sample data: sizes for the sample parts, and 4 shipped sample jobs with full floor logs (earlier orders of Gear blank, Manifold block and Bonnet bush), added once under an `app_flags` marker, deleted with the other sample jobs.

**Frontend:** `pages/parts/PartsPage.tsx`, a search row (words, diameter or width, length; searches 200 ms after the last key), then one ruled block per part: name, size, jobs, parts made, when it last ran, and "New job from this". Its table of past jobs shows times per operation as "setup 41 min · 1.58 min a part", with the Floor log's worded "· 22% over" when the actual ran more than 5% over the estimate; operations that never ran read "planned, not run yet". "New job from this" takes the newest job that really ran, rounds its actual times (setup to the minute, cycle to 0.01 min), opens the Jobs form with them and says where they came from. Sample jobs are labelled "sample" and a note says not to quote from them. The job form gained the two size boxes.

**Checked:** 36 backend tests (5 new: real times per job, every word must match, rough size, ordering, sample history), ruff, format, `alembic check`; tsc and oxlint clean; impeccable detect on the running page (no findings); first-viewport at 1440 and 390 (thesis and action ok; the figures check flags the header counts, which are real database counts under a sample banner); every state captured (`.impeccable/review/parts-*.png`).

**Finish review:** fix, then ship after two verdict rounds. Fixed:
- "New job from this" now takes each operation's times from the latest job that really ran it, and the note names its sources and any figure that is still an estimate.
- Estimated values next to real ones are marked "(estimate)".
- A shipped job with no log reads "nothing logged".
- The sample J-2398 got its floor log.
- Shared fixed columns across parts.
- Time phrases, made counts and due dates no longer break mid-phrase.
- The surface brief lists five tabs.

Ceiling notes not taken: mark the source row on the page, dot matrix for operations never run, scrap as a rate.

**Left for later:** the program used for each job (once programs exist, Phase 3); averaging times over several past jobs instead of taking the newest; searching by drawing number (no such field yet).


## Step 11: Templates for simple parts (2026-12-05)

**What:** a new job can start from a template for a shaft, bush, spacer, flange or pin. Type in the sizes and get a 3D sketch you can turn, plus the usual route with machines picked by size and times worked out from cutting rules and tuned by the shop's own logged jobs.

**Decisions (asked):** the templates live in the New job form; the sketch is a real 3D one (three.js, loaded only once a template is picked); times come from cutting rules tuned by history; routes are built in, and the shop can edit them.

**Backend:**
- `app/services/templates.py` holds the sizes each shape asks for, the built-in routes, and the material classes, worked out from the material text. Each class has a removal rate and cutting speed; anything unrecognised is taken as carbon steel.
  - The profile is checked for sensible sizes, e.g. a bore smaller than the outside diameter.
  - Stock: the next standard bar at least 2 mm over the largest diameter, and the length plus 5 mm.
  - Rule times: roughing from the volume removed, finishing from the turned area, drilling per hole, plus handling. Each operation gets its share of these.
- `part_templates` (the shop's own routes) and `jobs.template` (the template's kind, its sizes and its rule times, kept for tuning later). Migration `7f3b5fa20d5a`.
- API:
  - `GET /api/templates`.
  - `PUT /api/templates/{kind}` saves the shop's own route; each op's shares of turning and of drilling must add up to 100%, and drilling may be 0%.
  - `DELETE /api/templates/{kind}` goes back to the built-in route.
  - `POST /api/templates/{kind}/estimate` returns the profile, the stock, the volume cut away, and each operation's machine with the reason it was picked, its rule time and its tuned time.
- Machine pick: the smallest active machine of the right type that takes the part. Bar-fed lathes come first while the bar fits. A limit missing from a machine's record counts as no limit. When no machine fits, the operation is left without one and says why.
- Tuning: real setup and cycle against the rule times stored on closed jobs, as a median ratio clamped to 0.5–2.5. It uses jobs from this template when there are any, otherwise jobs from all templates, otherwise none, and the note says which.
- Sample data: the two Bonnet bush jobs carry bush template data, so the tuning has history to show.

**Frontend:**
- `TemplatePicker` in the New job form: pick a shape, then its size boxes.
  - The estimate is asked for 300 ms after the last key.
  - The 3D sketch (`components/Sketch3D.tsx`) is a white revolved part with ink edges and the holes filled in ink. Drag turns it; it redraws only when moved.
  - Caption: size, stock and material, volume cut away. A note says where the times came from.
  - Each answer fills in the part name (if empty), the size, and the operations; each operation shows a line on why its machine was picked.
  - A size error is shown in words and the sketch asks for the size to be fixed.
- Shop tab: a "Part templates" table (sizes asked, usual route as machine-type chips, total setup, "Changed").
  - Its side panel edits the route and shows the share sums with "must make 100%".
  - "Back to the built-in route" appears only on a changed template.

**Checked:**
- Backend: 50 tests (14 new: profiles and size errors, stock, rule times, machine pick and refusal, tuning scope, route save and reset, the stored template), ruff, format, and `alembic check`.
- Frontend: tsc and oxlint clean.
- Every state captured in `.impeccable/review/tpl-*.png` and `shop-template*.png`: none, bush, flange (holes to V-2), shaft, pin at 390 px, size error, 1024 px, the Shop table and its panel.
- Fixed from those looks:
  - the sketch at 1024 px was too tall (now capped at 340 px);
  - the size-error state said "Drawing…";
  - grey sizes text was hard to read on the selected row;
  - the sketch was too small and flat (relit, moved closer).

**Left for later:**
- Tapers, threads, grooves and keyways (the shapes are steps and bores only).
- Parts that are not round (blocks, plates).
- Feeds and speeds per machine rather than per material class.
- Tuning per material.
- Showing the template's sizes again when an existing job is opened.
