# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary: the planner at the office PC.** Today that is the developer himself, later a planner or owner. At a desk with a mouse and a full-size screen, through the working day: enters customer orders as jobs, reads the machine-by-day schedule, decides what runs next and which date to promise a customer.
- **Secondary: machine operators on tablets at the machines.** Log setup start/end, run start/end and good parts. Wearing gloves or with oily hands, under bright or harsh shop lighting.
- **Later: owners on phones.** Approve job plans and, later, programs (not in the MVP).

## Product Purpose

ShopPlan turns a client order (drawings, STEP files, quantity, due date) into a manufacturing plan for one CNC job shop: which machines and operators, in what order, finishing when. Success for the MVP: every new order gets a planned finish date from real capacity, and actual setup and run times are logged on the floor so estimates improve. G-code generation is a later output of an approved plan, not the product.

## Positioning

Built for and from one real job shop's own data (its machines, controllers, shifts, operators and actual times), not a generic ERP or MES. The plan comes first; dates are computed by code from capacity and logged actuals, never guessed. AI features (later) only orchestrate and explain; humans approve.

## Operating Context

- Shop: CNC lathes, VMCs and one HMC, all Fanuc controllers. 10–25 machines, roughly 30–100 open jobs at a time.
- The schedule must show all machines at once on the office PC.
- Floor tablets: large targets that work with gloves or dirty fingers; must stay readable under harsh light.
- Runs on one office PC on the shop network; the core app works offline (no external font or asset requests).
- Shop vocabulary: job, operation, setup, cycle time (minutes per part), good parts, scrap, machine (e.g. L-2, VMC-1, HMC-1), shift, efficiency %, due date, late / at risk.
- Screens should mirror the forms the shop already uses: job cards, process sheets, travelers (PLANNING.md rule R9).

## Capabilities and Constraints

- MVP (in build): Shop profile (machines, operators, calendar), Jobs, Schedule (machine-by-day), Floor log. Single user, local, no login.
- Later: G-code backplot, owner approvals, CAD/drawing reading, lathe program generation, machine data link.
- Stack: React + TypeScript (Vite) front end, Python FastAPI back end, SQLite.
- Rules from PLANNING.md: nothing shop-specific hard-coded; every computed number comes from code, not the LLM; humans approve.
- Open: UI language (English assumed; not confirmed).

## Brand Commitments

- Name: ShopPlan. No logo, palette or typeface has been made binding.

## Evidence on Hand

- No real shop data in the app yet; development uses a made-up sample shop (6 machines, 5 operators, 9 tools). Do not present sample data as real.
- No customers, testimonials or metrics exist. Do not fabricate any.

## Product Principles

1. The plan is the product: capacity, order and finish dates come before everything else.
2. Dates are computed, traceable and honest: show late and at-risk plainly, never hide bad news.
3. Fast to read at a desk, easy to tap on the floor: each screen designed for its own user and place.
4. Use the shop's own words and forms, not software jargon.

## Accessibility & Inclusion

- Floor screens: tap targets sized for gloved hands; high contrast for harsh light; status never shown by colour alone.
