---
version: 1
slug: "frontend-src-app-tsx"
primary_target: "frontend/src/App.tsx"
related_targets: ["frontend/src/index.css","frontend/src/pages/floor/Station.tsx","frontend/src/pages/floor/FloorPage.tsx","frontend/src/pages/parts/PartsPage.tsx"]
---

# ShopPlan app shell (Schedule, Jobs, Floor log, Parts, Shop)

Scope: the whole MVP app shell in `frontend/`. Visitor mode: Operate.
Audience and job: the planner at the office PC reads the machine-by-day schedule, enters jobs and decides what runs next; Floor log is used from the office PC and from phones on the floor, with tablets later; keys are sized for gloves and thumbs.
Constraints: offline (fonts bundled), light screen for a daylight office, tap targets for gloves on Floor log, status never by colour alone.
Chosen direction: Registered Plate (catalog world design-annual-s-plate-section), picked by the user from the bolder hand.
Memorable moment: the plan's seal stamped on the schedule plate's corner when the plan is recalculated.
Unresolved: real data replaces the empty states as each page is built; the seal shows the real recalculation time once the scheduler exists. Deferred until data exists, because a control with nothing to act on is dead: the "Go to job" field (arrives with Jobs), the range control and New job (arrive with the scheduler and Jobs). Until then the top bar's right end shows the backend connection status.

## Direction contract

THESIS: The schedule is a registered plate: one printed sheet of capacity, its corners marked with registration crosshairs and its idle time visible as a dot matrix. Refuses the category default of a grey dashboard of KPI tiles and rounded cards.

OWN-WORLD: Near-white uncoated sheet (#f5f4f6, drifting cooler at the edges), ink #16181a never pure black, 1px hairlines #c9c7c4, one periwinkle seal #dcddf3. One grotesque (Geist) at 400 for display and text, Geist Mono 11-12px uppercase tracked for labels, codes and tabs. Square corners, filled ink primary, 1px outline secondary. State colours only where they mean something: late red, at-risk amber, both always with a word.

STORY: The planner sees at once which machines are busy, which are idle (dots), which jobs are late or at risk, and when the plan was last calculated; selects a job to see its route across machines; adds a new job.

FIRST VIEWPORT: 56px top bar on the sheet: ShopPlan wordmark left, five mono tabs, a "Go to job" field right (backend status in its place until jobs exist). Page title at 44px regular with a one-line meta beside it, range control and New job on the right once the scheduler and jobs exist. Below, the plate fills the width: crosshairs on its four corners, machine rows ruled in hairlines, day columns, dot matrix in idle cells, and the round seal half off the plate's bottom-right corner. On unbuilt pages the plate holds the empty state.

FORM: Registered Plate, the lead of the bolder hand (user-requested bolder register, re-roll 1), chosen by the user. seed:35424a30ba6bb899

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
