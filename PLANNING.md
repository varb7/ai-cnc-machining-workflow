# ShopPlan: build plan

The central record of what we are building, in what order, and what "done" means at each step.
Keep it current: tick boxes as work lands, add decisions to the log, move answered questions out of the open list.

- **Source document:** "ShopPlan: AI-assisted CNC planning system — planning document" (5 Dec 2026)
- **Last updated:** 5 Dec 2026
- **Current phase:** Phase 0 (shop data and project skeleton)

---

## 1. What we are building

ShopPlan turns a client order (drawings, STEP files, quantity, due date) into a manufacturing plan for our shop: which machines, operators and tools, in what order, finishing when. G-code is one output of an approved plan, not the whole product.

**First users:** our own shop (CNC lathes, VMCs, one HMC, all Fanuc). Every shop-specific fact lives in data so other shops can use it later.

**Order of delivery:**
1. A web app that schedules real orders against real capacity and logs actual times on the floor.
2. An assistant that writes Fanuc lathe programs from STEP and PDF drawings, checked by backplot and approved by an owner.

## 2. Rules every piece of code must follow

These are not up for debate per feature. If a change breaks one, it does not merge.

| # | Rule | In practice |
|---|------|-------------|
| R1 | The plan is the product | Routing, capacity, cost and date come before G-code. |
| R2 | The LLM orchestrates, never calculates | Geometry, speeds and feeds, cycle times and schedules come from code and solvers. The agent picks a tool and explains the result. No coordinates or arithmetic in LLM output. |
| R3 | Nothing shop-specific is hard-coded | Machines, tools, people, shifts and controller dialects are rows in the database or the shop profile. |
| R4 | Controller-neutral core | Toolpaths live in an internal format; one post-processor per controller writes code. Fanuc first. |
| R5 | Copy the house style | Generated programs follow conventions learned from our engineers' existing programs. |
| R6 | Every extracted value carries a confidence | Green / yellow / red. People review yellow and red only. |
| R7 | Humans approve, always | Engineer prepares, owner approves. No program reaches a machine without a backplot check and owner approval. Auto-approval only for proven repeat parts (same revision, unchanged program, several successful runs). |
| R8 | Learn from the floor | Actual setup times, cycle times and scrap feed back into estimates. |
| R9 | Use the forms people already use | Screens mirror job cards, process sheets and travelers. Chat or voice is a helper, not the front door. |

## 3. Architecture in one page

```
Order (STEP + PDF + qty + due date)
        │
        ▼
  AI agent  ── calls narrow tools, explains results, never computes
        │
        ├─ read_drawing ───────► Drawing reader (vision LLM, fixed schema)
        ├─ extract_profile ────► CAD engine (Open CASCADE)
        ├─ merge_part ─────────► one part record + mismatches flagged
        ├─ find_similar_parts ─► past parts, programs, actual times
        ├─ list_capable_machines / pick_tools ─► shop profile rules
        ├─ generate_program ───► Turning generator (rules + templates) ─► Fanuc post
        ├─ backplot ───────────► Backplot simulator (path, cycle time, limits)
        └─ schedule ───────────► Scheduler (list scheduling → OR-Tools CP-SAT)
        │
        ▼
  Engineer review  ──►  Owner approval (audit trail)  ──►  Machine
                                                             │
        Floor time log / machine link  ◄─────────────────────┘
        (actual setup, cycle, good parts, scrap → back into shop data)
```

**Stack:** React + TypeScript (Vite) front end; Python + FastAPI back end; SQLite first, PostgreSQL when several users write at once; files on disk by part and revision; Open CASCADE (pythonOCC or CadQuery) for geometry; Google OR-Tools later for scheduling.

**Deployment:** one office PC on the shop network runs the back end. Tablets and phones use a browser. The core app works offline; only AI features call the cloud.

### Repository layout (target)

```
backend/
  app/
    main.py            FastAPI app, router registration
    db.py              engine, session
    models.py          SQLAlchemy models
    schemas.py         Pydantic request/response models
    routers/           machines, operators, tools, jobs, timelogs, calendar, schedule, backplot, approvals
    services/
      scheduler.py     finite-capacity list scheduler
      backplot.py      Fanuc lathe parser + simulator
      estimates.py     actual-vs-estimate learning
    seed/              sample shop profile (made-up data)
  tests/
frontend/
  src/
    api.ts
    pages/             Board.tsx, Floor.tsx, Backplot.tsx, Shop.tsx, Approvals.tsx
    components/
docs/
  machine-audit.md     audit template and results
  decisions.md         (optional) longer decision write-ups
PLANNING.md            this file
```

## 4. Modules

| # | Module | Input → Output | Phase | Needs sample parts? |
|---|--------|----------------|-------|---------------------|
| 1 | Shop profile | Audit, tool list, operators, shifts → machine, tool, operator, calendar records | 1 | No |
| 2 | Job board | Orders → jobs with status per operation | 1 | No |
| 3 | Floor time logger | Operator taps → actual setup and per-part minutes | 1 | No |
| 4 | Scheduler | Open jobs + capacity → machine-by-day schedule, late alerts, what-ifs, staffing warnings | 1 (list), 4 (CP-SAT) | No |
| 5 | G-code backplot | Fanuc lathe program → drawn path, cycle time, rpm/travel warnings | 1 | No (test on existing programs) |
| 6 | CAD engine | STEP → 3D view, turned profile, features | 2 | Yes |
| 7 | Drawing reader | PDF/scan → part JSON with confidence per field | 2 | Yes |
| 8 | Turning generator | Merged part + tools + machine → Fanuc program in house style | 3 | Yes + old programs |
| 9 | Owner approval | Plan, program, backplot, schedule impact → approve / reject / comment, audited | 1 (plans), 3 (programs) | No |
| 10 | Machine link | Controller data → automatic cycle times, part counts, alarms | 5 | After networking |

## 5. Data model

Six records run the first version. Parts, revisions and programs join in Phase 2–3.

| Record | Key fields | Phase |
|--------|-----------|-------|
| Machine | id, type (lathe/vmc/hmc), controller {make, model, dialect}, envelope, spindle {max_rpm, power_kw}, turret or magazine stations, options (live tools, bar feeder, 4th axis), active | 1 |
| Operator | id, name, shift, machine types they can set up | 1 |
| Tool | id, description, used on, quantity, location | 1 |
| Job | job no., customer, part, revision, quantity, due date, priority, material, operations[] (type, preferred machine, setup min, cycle min/part) | 1 |
| Time log | job, operation, machine, operator, kind (setup/run), start, end, good parts, note | 1 |
| Shop calendar | shifts/day, first shift start, hours/shift, efficiency %, working days, machines per operator | 1 |
| Part + revision | drawing file, STEP file, merged part JSON, features | 2 |
| Program | part revision, machine, code, status, approvals, run count | 3 |
| Approval | subject (plan or program), approver, decision, comment, timestamp | 1 |

Example machine record:

```json
{
  "id": "L-2", "type": "lathe",
  "controller": { "make": "fanuc", "model": "0i-TF", "dialect": "fanuc_t" },
  "envelope": { "max_turn_dia": 300, "max_turn_len": 500, "bar_capacity": 52 },
  "spindle": { "max_rpm": 4500, "power_kw": 11 },
  "turret": { "stations": 12, "live_tools": false },
  "options": ["bar_feeder"], "active": true
}
```

---

## 6. Build steps

Five phases over about eight months for one developer working with one of our engineers. Each phase opens only when the previous gate is met. Phases 1 and 2 overlap in weeks 8–10. Week numbers are first estimates.

### Phase 0: Shop data and project skeleton (weeks 0–2)

Goal: real data in hand and an empty project that builds.

**Shop data (engineer + owners)**
- [ ] Machine audit for every machine: model, controller version, envelope, max rpm, kW, turret/magazine stations, live tooling, C/Y-axis, bar feeder, Ethernet port. Template in `docs/machine-audit.md`.
- [ ] Tool inventory exported (spreadsheet is fine).
- [ ] Operator list: shifts, which machine types each can set up, machines per operator.
- [ ] Shop calendar: shifts per day, hours, working days, realistic efficiency %.
- [ ] Start logging setup and run times on every job now (floor log in the prototype, or paper).
- [ ] Enter this week's real orders in the prototype; note where its schedule differs from what happened.
- [ ] Collect 3 sample parts, each with STEP, PDF and the engineer's G-code.
- [ ] Paste 5 existing lathe programs into the prototype backplot; compare cycle time with the controller timer.
- [ ] Owners review this plan and set targets for programming hours and on-time delivery.

**Project (developer)**
- [ ] Decide who builds the codebase (in-house or contractor).
- [ ] Repo structure as in section 3; `backend/` and `frontend/` both run locally with one command each.
- [ ] Back end: FastAPI, SQLAlchemy, SQLite, Alembic migrations, pytest, ruff.
- [ ] Front end: Vite + React + TypeScript, ESLint, a typed API client.
- [ ] README with setup steps on Windows.
- [ ] CI (GitHub Actions): lint + tests on every push.

**Gate 0 → 1:** machine audit complete for all machines; skeleton builds and tests pass in CI.

### Phase 1: Core planning app (weeks 2–10)

Goal: real orders scheduled against real capacity, and actual times logged on the floor. Replaces the prototype.

**Step 1.1: Shop profile (module 1)**
- [ ] Models + CRUD API for Machine, Operator, Tool, Shop calendar.
- [ ] Shop screen: forms for each record.
- [ ] Import from Excel/CSV for machines, tools and operators.
- [ ] Seed script with the made-up sample shop (6 machines, 5 operators, 9 tools) for dev and tests.
- Done when: the real audit data is entered and editable in the app.

**Step 1.2: Job board (module 2)**
- [ ] Job and Operation models; create, edit, prioritise, close.
- [ ] Board screen: job list with status per operation, filters for late / at risk.
- Done when: a planner can enter a week of real orders in under 30 minutes.

**Step 1.3: Floor time logger (module 3)**
- [ ] Time log model + API.
- [ ] Tablet screen: pick operator and machine, big buttons for setup start/end and run start/end, good parts, note.
- [ ] Remaining quantity per job computed from good parts.
- [ ] Actual vs estimate per operation shown on the job.
- Done when: an operator can log a full job with no help, and the supervisor sees it the same shift.

**Step 1.4: Scheduler (module 4, list-scheduling version)**
- [ ] `services/scheduler.py`: finite-capacity list scheduling over machines × shifts × efficiency.
- [ ] Operations in sequence per job; allow overlap between operations (transfer batches), which the prototype lacks.
- [ ] Late and at-risk status against due dates.
- [ ] What-ifs: work Sundays, add a shift, move a job to the front. Show the date impact before saving.
- [ ] Staffing check: operators needed vs available per shift.
- [ ] Machine-by-day schedule view and machine load view.
- [ ] Unit tests with fixed inputs and expected schedules.
- Done when: every new order gets a planned finish date, and the schedule for a real week matches what the shop actually did within a tolerance the owners accept.

**Step 1.5: Lathe backplot (module 5)**
- [ ] `services/backplot.py`: parser and simulator for G00–G03, G04, G50, G96/G97, G71/G70 (OD and ID), G72, G75, G76.
- [ ] Rapid, feed and spindle limits from the machine record; rpm, diameter and travel warnings.
- [ ] Cycle time estimate; optional simple acceleration model.
- [ ] Backplot screen: path drawn per tool, warnings list, "write cycle time into job" button.
- [ ] Regression tests on the 5 real programs from Phase 0.
- Done when: cycle times on the 5 programs are within an agreed % of the controller timer.

**Step 1.6: Owner approval for plans (module 9, part 1)**
- [ ] Approval model with audit trail.
- [ ] Mobile page: approval queue, plan summary, schedule impact, approve / reject / comment.
- Done when: owners approve real job plans from their phones.

**Step 1.7: Go live in the shop**
- [ ] Install on the office PC; tablets and phones reach it on the shop network.
- [ ] Nightly backup of the database and file store.
- [ ] One week of parallel running with the prototype, then switch off the prototype.

**Gate 1 → 2/3:** the app is used daily for scheduling; 100% of jobs have actual times logged for two consecutive weeks.

### Phase 2: Read parts (weeks 8–16, overlaps Phase 1)

Goal: from STEP + PDF to one checked part record with confidence on every field.

**Step 2.1: CAD engine (module 6)**
- [ ] Load STEP with Open CASCADE; detect turned parts (axis of revolution).
- [ ] Extract the turned profile as segments (lines, arcs) plus features: grooves, threads, chamfers, cross-holes, flats.
- [ ] 3D view in the browser (occt-import-js).
- [ ] Tests on the 3 sample parts.

**Step 2.2: Drawing reader (module 7)**
- [ ] Render PDF pages to images; handle scans.
- [ ] Vision LLM call with a fixed JSON schema: dimensions, tolerances, GD&T, threads, finish, material, heat treatment, notes. Each field has a confidence.
- [ ] Send only the pages needed; confirm customer rules on cloud AI first.
- [ ] Tests: field-level accuracy on the sample drawings, tracked over time.

**Step 2.3: Merge and review**
- [ ] `merge_part`: STEP gives geometry, drawing gives intent. Where they disagree, flag; never pick silently.
- [ ] Engineer review queue: only yellow and red fields, fix by dropdown or number entry.
- [ ] Draft questions to the client for unresolved mismatches.
- [ ] Part and Revision records; file store by part and revision.

**Gate 2 → 3:** on the sample parts, the merged record matches the engineer's reading with all mismatches flagged; no green field is wrong.

### Phase 3: Lathe programming assistant (weeks 14–24)

Goal: a Fanuc lathe program in house style, backplotted and owner-approved, from an approved part record.

**Step 3.1: House style**
- [ ] Collect old programs; record conventions (header, tool call format, safe positions, canned cycles used, coolant, end of program). Answer: do engineers use G71/G70 or write every move?
- [ ] Encode them as a style config, not code.

**Step 3.2: Planning tools**
- [ ] `list_capable_machines`: machines that can make the part and why others can't (envelope, rpm, live tooling, bar capacity).
- [ ] `pick_tools`: tools from inventory with speeds and feeds from a material table.
- [ ] `find_similar_parts`: past parts with their programs and actual times.

**Step 3.3: Turning generator (module 8)**
- [ ] Internal controller-neutral operation/toolpath format.
- [ ] Rules + templates for facing, roughing (G71), finishing (G70), grooving (G75), threading (G76), parting.
- [ ] Fanuc post-processor (`fanuc_t` dialect) producing house style.
- [ ] LLM chooses only among valid options the rules produce, and explains the choice.

**Step 3.4: Program approval (module 9, part 2)**
- [ ] Program record with status: draft → engineer reviewed → owner approved → proven.
- [ ] Every program runs through backplot automatically; any limit warning blocks approval.
- [ ] Side-by-side view: program, backplot, schedule impact.
- [ ] First-part prove-out at reduced feed and rapid, recorded in the program history.
- [ ] Auto-approval rule for proven repeat parts only.

**Step 3.5: The agent**
- [ ] One orchestrating agent wired to the tools in section 3, with tool calls and fixed schemas.
- [ ] Every agent answer shows which tool produced each number.

**Gate 3 → 4:** on the sample parts, generated programs pass backplot, the engineer accepts them with minor edits, and owners approve. Programming hours per new lathe program measured against the baseline.

### Phase 4: Better plans (weeks 22–30)

- [ ] Estimates learned from actuals (setup and cycle per part family and machine).
- [ ] Scheduler on Google OR-Tools CP-SAT; compare against the list scheduler on real weeks.
- [ ] Plan options as cards: fastest, cheapest, uses idle machines, each with cost, date and a small schedule.
- [ ] Quantity-driven planning: fixtures, bar feeders, HMC tombstones, inspection; break-even quantity for dedicated fixtures.
- [ ] Outputs in shop formats: PDF process sheet, setup sheet, quote.
- [ ] Choose a milling CAM kernel for VMC/HMC work (decision only; build later).

### Phase 5: Machine link (week 30 on, after networking)

- [ ] Confirm Ethernet on each controller; choose FOCAS or MTConnect.
- [ ] Automatic cycle times, part counts and alarms into time logs.
- [ ] Floor log becomes confirm-only where machine data exists.

---

## 7. Goals and how we measure them

| Goal | Measure | Target |
|------|---------|--------|
| Cut programming time for turned parts | Engineer hours per new lathe program, before vs after | Set after first month of logging |
| Hit delivery dates | Share of jobs shipped on or before due date | Baseline unknown; set by owners |
| Know capacity before saying yes | Promised date comes from the schedule | Every new order gets a planned finish date |
| Learn from real times | Jobs with actual setup and cycle logged | 100% from floor-log launch |
| Keep machines safe | Programs reaching a machine without backplot and owner approval | Zero |

Context: at about 1,000 pieces per batch, 30 s saved per part frees about 8.3 machine-hours per job. Cycle time matters as much as programming time.

## 8. Open questions

| Question | Owner | Blocks |
|----------|-------|--------|
| Exact machine models and controller versions; any lathe with live tooling, C-axis or Y-axis? | Engineer | Step 1.1, 3.2 |
| Do engineers use G71/G70 canned cycles, or write every move? | Engineer | Step 3.1 |
| Do controllers have Ethernet ports? | Engineer | Phase 5 |
| Operators per shift; machines per operator? | Owners | Step 1.4 |
| Real batch-size range and share of repeat parts? | Owners | Phase 4 |
| Targets for programming hours and on-time delivery? | Owners | Section 7 |
| Customer rules on sending drawings to cloud AI? | Owners | Step 2.2 |
| Who builds the codebase: in-house or contractor? | Owners | Phase 0 |

## 9. Risks

| Risk | Effect | Mitigation |
|------|--------|------------|
| Wrong G-code (bad coordinate, wrong tool, rpm over limit) | Crash, scrap, injury | Backplot and limit checks; engineer review; owner approval; first-part prove-out at reduced feed and rapid |
| Drawing misread (tolerance, thread pitch) | Parts out of spec | Confidence flags; STEP vs drawing cross-check; drafted client questions |
| Estimates wrong at first | Unreliable dates | Floor log from day one; estimates corrected from actuals |
| Operators skip logging | No learning, wrong remaining quantity | Few taps, large buttons; supervisor checks daily at first |
| Machine data unknown | Infeasible plans | Machine audit before scheduling real orders |
| Client drawings leave the premises | Confidentiality breach | Core app runs locally; check customer rules; send only pages needed |
| Over-scoping | Nothing ships | Phase gates; lathe-only programming first |
| Developer leaves | Project stalls | Code in Git, documented modules, this file kept current |

## 10. Decision log

Add a row whenever we settle something. Newest at the bottom.

| Date | Decision | Why |
|------|----------|-----|
| 2026-12-05 | Python/FastAPI back end, React/TS front end | CAD, solver and AI libraries are Python; one web app for PC, phone and tablet |
| 2026-12-05 | SQLite first, PostgreSQL later | No setup; switch when several users write at once |
| 2026-12-05 | Fanuc lathe programming first; milling CAM later | All machines are Fanuc; turning is the most programming hours; no CAM licence |
| 2026-12-05 | Own list scheduler first, OR-Tools CP-SAT later | Ship a working scheduler quickly; swap solver behind the same interface |
| 2026-12-05 | Production runs on one office PC on the shop network | Core works offline; only AI features call the cloud |

## 11. Prototype

A clickable prototype covering modules 1–5 is live with made-up data. It is the reference for Phase 1 screens, not the codebase.

| Screen | Known limits to fix in Phase 1 |
|--------|-------------------------------|
| Job board | Operations run as whole batches in sequence; no overlap |
| Floor log | No barcode or QR scanning |
| Lathe backplot | OD G71 only; G72–G75 not simulated; no acceleration model |
| Shop profile | No Excel import |
