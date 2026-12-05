---
name: ShopPlan
description: A machine-by-day production plan for one CNC job shop, printed as a registered plate on an uncoated sheet.
colors:
  sheet: "#f5f4f6"
  sheet-edge: "#eef3ef"
  plate: "#ffffff"
  ink: "#16181a"
  ink-2: "#4b4e53"
  mute: "#6b6e73"
  hair: "#c9c7c4"
  hair-2: "#e4e2df"
  dot: "#cfcdd2"
  seal: "#dcddf3"
  seal-rim: "#b9bce6"
  seal-ink: "#2c2f6b"
  late: "#b42a17"
  risk: "#8a5a00"
  risk-line: "#c98500"
typography:
  display:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "clamp(34px, 3.2vw, 46px)"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  headline-sm:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: 1.55
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.55
    fontFeature: "tnum"
  control:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    fontFeature: "tnum"
  button:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
  label:
    fontFamily: "Geist Mono Variable, ui-monospace, monospace"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.12em"
  tab:
    fontFamily: "Geist Mono Variable, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 500
    letterSpacing: "0.1em"
  unit:
    fontFamily: "Geist Mono Variable, ui-monospace, monospace"
    fontSize: "11px"
    fontWeight: 500
    letterSpacing: "0.08em"
rounded:
  none: "0px"
  round: "50%"
spacing:
  s-1: "4px"
  s-2: "8px"
  s-3: "12px"
  s-4: "16px"
  s-5: "24px"
  s-6: "32px"
  s-7: "48px"
  s-8: "64px"
  gutter: "clamp(16px, 2.8vw, 40px)"
components:
  top-bar:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    height: "56px"
    padding: "0 clamp(16px, 2.8vw, 40px)"
  tab:
    textColor: "{colors.mute}"
    typography: "{typography.tab}"
    padding: "0 {spacing.s-3}"
  tab-active:
    textColor: "{colors.ink}"
  status-online:
    textColor: "{colors.mute}"
    typography: "{typography.label}"
  status-offline:
    textColor: "{colors.late}"
    typography: "{typography.label}"
  plate:
    backgroundColor: "{colors.plate}"
    rounded: "{rounded.none}"
  seal:
    backgroundColor: "{colors.seal}"
    textColor: "{colors.seal-ink}"
    rounded: "{rounded.round}"
    size: "120px"
  plate-foot-cell:
    textColor: "{colors.ink-2}"
    padding: "12px 24px 0 0"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.plate}"
    typography: "{typography.button}"
    rounded: "{rounded.none}"
    height: "36px"
    padding: "0 14px"
  button-primary-hover:
    backgroundColor: "#2e3135"
  button-secondary:
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.none}"
    height: "36px"
    padding: "0 14px"
  button-quiet:
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    height: "36px"
    padding: "0 14px"
  input:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.none}"
    height: "40px"
    padding: "0 10px"
  input-disabled:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.mute}"
  form-error:
    textColor: "{colors.late}"
    padding: "{spacing.s-3}"
  record-head:
    textColor: "{colors.mute}"
    typography: "{typography.label}"
    height: "40px"
    padding: "0 {spacing.s-4}"
  record-row:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.ink}"
    height: "48px"
    padding: "0 {spacing.s-4}"
  record-row-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.plate}"
  record-row-inactive:
    textColor: "{colors.mute}"
  side-panel:
    backgroundColor: "{colors.plate}"
    padding: "{spacing.s-5}"
    width: "minmax(340px, 400px)"
  route-chip:
    textColor: "{colors.ink-2}"
    typography: "{typography.unit}"
    padding: "1px 6px"
  route-chip-running:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.plate}"
  route-chip-done:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.mute}"
  segmented-on:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.plate}"
    height: "36px"
  chart-lane:
    backgroundColor: "{colors.plate}"
    height: "56px"
  schedule-bar:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "0 7px"
  schedule-bar-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.plate}"
  floor-station:
    backgroundColor: "{colors.plate}"
    height: "104px"
  state-tag:
    textColor: "{colors.mute}"
    typography: "{typography.label}"
    padding: "3px 8px"
  state-tag-running:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.plate}"
  floor-key:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.plate}"
    height: "52px"
    padding: "0 22px"
  overrun:
    textColor: "{colors.risk}"
  part-head:
    typography: "{typography.headline-sm}"
    padding: "{spacing.s-5} {spacing.s-5} {spacing.s-3}"
---

# Design System: ShopPlan

## Overview

**Creative North Star: "The Registered Plate"**

The screen is a printed sheet and each page's main view is a plate laid on it. The sheet is a near-white uncoated stock that cools toward its bottom-right edge; the plate is pure white, bounded by a single hairline, and pinned at all four corners by registration crosshairs. Everything is drawn in one dark ink, never pure black, with hairlines in two weights for structure. The only colour with a voice of its own is the periwinkle seal, a round stamp that sits half off the plate's bottom-right corner and says whether the plan has been calculated.

Density is that of a working print: one grotesque at regular weight for titles and text, a mono in small tracked capitals for labels, tabs, codes and units, square corners everywhere, no shadows, no tinted cards. Idle time and empty regions are a dot matrix printed on the plate, not grey fill. Controls are drawn in the same ink as the print: a filled ink button, an ink outline, an underlined word, and white boxes with a hairline that turn to ink on focus. The system rejects the category default of a grey dashboard of KPI tiles and rounded cards.

The world is light only, built for a daylight office and harsh shop light. Fonts are bundled locally (`@fontsource-variable/geist`, `@fontsource-variable/geist-mono`) because the app runs offline on the shop network.

**Key Characteristics:**
- Two surfaces only: the sheet (page) and the plate (the main view), separated by a 1px hairline.
- Registration crosshairs on all four plate corners.
- One ink for text, rules, filled marks, the active-tab underline, the primary button, the selected row and focus.
- Mono uppercase labels for every field name, column head, tab and status; mono for every unit.
- One periwinkle seal as the signature mark; state colours reserved for late, at-risk and failure, always with a word.
- Square corners; round only for dots, the status pip and the seal.

## Colors

A cool paper-and-ink palette with one periwinkle stamp and two state colours held in reserve.

### Primary
- **Press Ink** (`ink`): all primary text; the 1px rule that closes a table header, opens the plate foot, the calendar strip and the sample notice; filled marks (inked bars and keys); the active-tab underline; the online status pip; the primary button fill and every button outline; the focused control's border and outline; the selected record row, which inverts to solid ink; the confirm box border; checkbox fill (`accent-color`); the select chevron; the focus outline. Its pressed and hovered shades are one-offs: the primary button hovers to a lifted ink (#2e3135), the secondary button and record rows hover to a faint tint (ink at 7% over the plate for buttons; sheet at 70% over the plate for rows).

### Secondary
- **Periwinkle Seal** (`seal`, with `seal-rim` for its outline and `seal-ink` for its lettering): used only by the plan seal and by text selection. It never fills a control, a selected row or a container.

### Tertiary (state)
- **Late Red** (`late`): late work, the backend-offline status, the "Not loaded" label when a page's data could not be fetched, and form errors (a 1px red box around a red sentence). Always paired with a word.
- **At-Risk Amber** (`risk` for text, `risk-line` for strokes): defined for at-risk work; not yet applied anywhere in the build.

### Neutral
- **Uncoated Sheet** (`sheet`): the page background, the solid top bar, the disabled input fill, the inline `code` fill and the scrollbar track. It drifts toward **Cool Sheet Edge** (`sheet-edge`) through a radial gradient anchored at the bottom-right of the viewport.
- **Plate White** (`plate`): the plate surface, input boxes, record rows, the side panel and unfilled bars; also the text colour on ink (primary button, selected row).
- **Second Ink** (`ink-2`): secondary prose, page intros, plate-foot and calendar-strip values, notices.
- **Muted Ink** (`mute`): labels, column heads, inactive tabs, the idle status pip, placeholders, unit suffixes, inactive record rows, disabled input text, the input's hover border.
- **Hairline** (`hair`): the plate border, top-bar rule, input borders at rest, strip and foot column dividers, the sample notice's closing rule, the quiet button's underline at rest, outline marks, scrollbar thumb.
- **Light Hairline** (`hair-2`): row rules and column rules inside the plate, the rule above a form's actions, the `code` border.
- **Dot Grey** (`dot`): the 8px dot matrix printed in idle and empty regions, including the space below the last record row.

### Named Rules
**The One Ink Rule.** Text, rules, filled marks, controls and focus all use the same ink. There is no blue link colour and no brand-coloured button fill; the primary button is ink, and a selected row is ink.

**The Seal Is the Only Voice Rule.** Periwinkle belongs to the seal (and selection). Using it for a button, a chip, a selected row or a highlight dilutes the one mark that tells the planner the plan's state.

**The Word Beside the Colour Rule.** Late red and at-risk amber appear only where they mean something, and never without a word: "Backend offline", "Not loaded", the sentence of a form error, "Late", "At risk". A red box with no sentence in it is not allowed.

## Typography

**Display Font:** Geist Variable (with system-ui, sans-serif)
**Body Font:** Geist Variable (with system-ui, sans-serif)
**Label/Mono Font:** Geist Mono Variable (with ui-monospace, monospace)

**Character:** One neutral grotesque carries everything readable at regular weight, tightened slightly at size; the mono in small tracked capitals plays the part of the printer's annotations around the plate. All figures are tabular (`font-variant-numeric: tabular-nums` on body and on inputs).

### Hierarchy
- **Display** (400, clamp(34px, 3.2vw, 46px), line-height 1, -0.03em): the page title, one per page, set on a baseline with the page intro beside it.
- **Headline** (400, 26px, line-height 1.1, -0.02em): a section title on a page with several sections (Shift calendar, Machines, Operators).
- **Headline small** (400, 22px, line-height 1.15, -0.02em): the record's name at the top of the side panel.
- **Title** (500, 18px, -0.02em): the ShopPlan wordmark in the top bar.
- **Body** (400, 16px, line-height 1.55): intros (max 62ch), notices (max 72ch), plate-foot and strip values (max 46ch in the foot), record cells. Emphasis inside a value is weight 500 in ink (the plannable-hours figure).
- **Control** (400, 15px, tabular): text in inputs and selects, and checkbox labels.
- **Button** (500, 14px): button labels, sentence case.
- **Label** (Mono 500, 11px, line-height 1.4, 0.12em, uppercase): field names, column heads, fieldset legends, section counts, the connection status, "Inactive", "Not loaded".
- **Tab** (Mono 500, 12px, 0.1em, uppercase): section tabs.
- **Unit** (Mono 500, 11px, 0.08em): the unit inside an input box (rpm, kW, mm, h, %), as written. In table cells the unit suffix is smaller (10px, uppercase, muted) and sits after the figure; record codes in the machine table are mono 500 13px at 0.06em.
- **Seal lettering** (Mono 500, 9.5px ring text at 0.14em; 11px centre text at 0.06em, uppercase): inside the seal only.
- **Inline code** (Mono 13px on the sheet with a light hairline): commands in a notice.

### Named Rules
**The Regular Weight Rule.** Headings are set at 400. Size and tight tracking make the hierarchy; bold does not.

**The Mono Annotates Rule.** Mono uppercase is for names of things (fields, columns, tabs, statuses, codes, units), never for sentences.

**The Unit Rule.** A number that has a unit carries it in mono beside the figure, muted, in tables and inputs alike; numbers are right-aligned in tabular figures so columns of them line up.

## Layout

The page is a single column capped at 1600px, centred, with a fluid gutter (`gutter`, clamp(16px, 2.8vw, 40px)) shared by the top bar and the page. Vertical rhythm follows an 8-step scale from 4px to 64px (`s-1` to `s-8`); the page opens 48px below the top bar, the page head sits 48px above the plate, and the plate foot sits 64px below it.

- **Top bar:** sticky, 56px tall, wordmark left, tabs 48px after it, status pushed to the right end.
- **Page head:** a wrapping baseline row: display title, then the intro paragraph beside it.
- **Plate:** full content width.
- **Plate foot:** an auto-fit grid of columns (min 220px), opened by a 1px ink rule, each column after the first divided by a hairline on its left.
- **Sectioned page (Shop):** sections stacked 64px apart. Each opens with a section head on a shared baseline: headline, a mono count ("6 machines · 1 inactive"), and its one action pushed to the right end. The head sits 16px above its plate. Sections land 16px below the top bar when linked to.
- **Calendar strip:** the plate-foot pattern used as a definition list: ink rule, auto-fit columns (min 190px), hairline dividers, mono label over body value. In edit mode it becomes a single column (max 980px) holding a five-column fieldset (two columns on phones) and an actions row.
- **Record plate with side panel:** when a record is open, the plate splits into the table and a 340–400px panel on its right, divided by a hairline. Above 1100px the panel stays in view (sticky below the top bar), scrolls within the viewport height with its actions row sticky at its foot, and the table drops the columns the panel shows in full (Controller, Power, Options). At 1100px and below the panel stacks under the table, opened by a 1px ink rule.
- **Forms:** fields sit in a two-column grid (12px row gap, 16px column gap); wide fields and checkbox sets span both columns; fieldsets open with a mono legend.
- **Tables on narrow screens:** a record table keeps its columns and scrolls sideways inside the plate.
- **Machine-by-day chart (Schedule):** one 56px lane per machine under a 44px day header, a sticky 148px name column on the left, day columns of equal width; the chart scrolls sideways inside the plate while the names stay put. The chart's foot (a hairline, then one muted sentence on what the axis is) sits at the bottom of the plate, clear of the seal.
- **Floor stations (Floor log):** one shared grid for every machine, `148px | 1fr | auto` (name, what it is doing, its keys), carried into each row by `subgrid` so the keys line up down the plate. At 1100px and below the keys drop under the state; at 720px each station is one column and every key goes full width.
- **Part history (Parts):** a list of parts on one plate, each opened by a part head and followed by a ruled table of its past jobs. Every part's table uses the same fixed column widths (Job 16%, Customer 13%, Material 13%, Made 14%, Scrap 6%, Times 38%), so columns line up from part to part. At 720px each job row stacks as a small grid: job and made count on top, customer, material, then the times full width.
- **Breakpoints:** 1100px (side panel stacks; floor keys drop under the state); 720px (the top bar wraps and tabs drop to their own 44px row, scrolling horizontally; plate-foot and strip columns stack with hairlines between them; top padding tightens to 32px; the seal shrinks to 96px and tucks closer to the plate; Floor log controls and keys grow to 52px; record tables on Schedule, Floor log and Parts stack row by row).

## Elevation & Depth

The system is flat. There are no box shadows anywhere. Depth is printed, not lifted: the white plate sits on the slightly darker, edge-cooled sheet, held by a 1px hairline and its corner crosshairs. The top bar is a solid strip of the sheet with a hairline under it, so content scrolls cleanly beneath it. The seal is the only element that overlaps another, lying across the plate's corner as a stamp would. A pressed button moves down 1px, a press into the paper, not a lift off it.

### Named Rules
**The Printed, Not Lifted Rule.** Separation comes from surface tone and hairlines. A shadow on a plate, card, panel or control breaks the print.

## Shapes

Corners are square throughout: the plate, rows, bars, keys, buttons, inputs, selects, notices and the confirm box have no radius. Round forms are reserved for three printed marks: the 7px status pip, the crosshair's centre ring (a 5–6px ring inside a 19px mark), and the seal. Borders are always 1px. The 2px lines are the active-tab underline, the global focus outline, and the focused input, whose ink border plus 1px ink outline reads as a 2px ink frame. The select's chevron is a 10×6 open ink stroke. Checkboxes are the browser's own, inked through `accent-color`. The one dashed line belongs to a placeholder sketch and is not a system shape.

## Components

### Navigation (top bar and tabs)
A strip of the sheet itself, not a coloured bar.
- **Top bar:** sticky, 56px, solid sheet, 1px hairline below.
- **Tabs:** mono uppercase, muted ink, 12px horizontal padding, full bar height. Hover turns them to ink in 120ms.
- **Active tab:** ink text plus a 2px ink underline sitting on the bar's hairline, drawn left to right with `scaleX` over 240ms on the house ease (`cubic-bezier(.19, 1, .22, 1)`). Marked with `aria-current="page"`.
- **Focus:** global 2px ink outline, 2px offset.
- **Mobile:** tabs move to a full-width second row of 44px and scroll horizontally.

### Connection Status
A mono label at the top bar's right end, led by a 7px round pip: hollow muted while connecting, filled ink when online, red outline and red text when offline. The word always states the condition.

### Page Head
Display title and a one-line intro on a shared baseline.

### Section Head
Headline (26px, 400), a mono count of the records with the inactive ones named ("5 operators · 1 inactive"), and the section's one action as a secondary button at the right end, vertically centred.

### Buttons
Ink on paper, square, 36px tall, 14px side padding, label in 500 14px sentence case.
- **Primary:** filled ink with white text; hovers to a lifted ink (#2e3135). One per actions row: Save changes, Add, Save calendar, and the final Delete inside the confirm box.
- **Secondary:** 1px ink outline on transparent; hovers to a 7% ink tint. Cancel, Mark inactive, Keep it, and the section actions (Add machine, Edit calendar, This is my real shop).
- **Quiet:** a word underlined in hairline grey (3px offset) that darkens to ink on hover; used for the first step of a destructive action ("Delete…"), pushed to the right end of the actions row.
- **Press:** every button moves down 1px while pressed. Background changes run 120ms on the house ease.
- **Disabled:** 45% opacity, default cursor, no press. A busy primary button reads "Saving…".
- **Two-step delete:** the quiet "Delete…" opens a confirm box (1px ink border, 12px padding) spanning the actions row, with a sentence stating what is deleted and the safer alternative, then a primary Delete and a secondary Keep it, which takes focus. Destructive actions are not coloured red; the sentence carries the warning.

### Inputs / Fields
- **Field:** a mono label 6px above a 40px box: white, 1px hairline border, square. Inputs and selects fill it with 10px side padding, 15px tabular text, no own border or outline.
- **Hover:** border to muted ink. **Focus:** border to ink plus a 1px ink outline (the whole box, via `:focus-within`), 120ms.
- **Numbers:** right-aligned, spinners removed, the unit in mono muted ink inside the box at the right.
- **Select:** native appearance removed, a 10×6 ink chevron 11px from the right.
- **Checkboxes:** 16px, inked with `accent-color`, label in 15px body beside them, 32px minimum row; sets wrap with 24px between items.
- **Placeholder:** muted ink. **Disabled:** sheet fill, muted text, not-allowed cursor (a record's code once saved).
- **Error:** one `.form-error` at the top of the form: a 1px late-red box, 12px padding, the error as a red sentence ("Max speed must be more than 0"), announced as an alert.
- **Fieldset legend:** a mono label in ink spanning the grid.

### Record Table
A ruled table on the plate, for lists a planner edits.
- **Column heads:** mono label (11px, 0.12em, uppercase, muted), 40px tall, closed by a 1px ink rule.
- **Rows:** 48px, white, 16px cell padding, 1px light hairline between rows, none under the last. The first cell is a real button (the record's name or code, mono for machine codes), so the keyboard opens the row too. Hover tints the row in 120ms.
- **Numbers:** right-aligned, tabular, with a 10px mono uppercase muted unit suffix ("4,500 RPM", "12 LIVE").
- **Selected:** the whole row inverts to solid ink with white text; its suffixes and labels drop to a light grey on the ink (#a9abb0).
- **Status column:** only the exception is printed. An inactive record shows the mono word "Inactive" and the row turns muted; an active record's status cell is left blank.
- **Empty space:** where the rows end before the plate does, the 8px dot matrix shows through.
- **Empty table:** a notice in body text on white over the dots, saying what is missing and how to add it.

### Side Panel
A form in the plate beside the table, not a modal. 24px padding, 24px between groups, a hairline on its left. It opens with the record's name as a small headline and its code as a mono label (with " · Inactive" when it is), then an optional form error, then fieldsets, then an actions row above a light hairline: primary, secondary, secondary, and the quiet delete at the right end. Above 1100px it stays in view, scrolls inside the viewport, and keeps its actions row stuck to its foot on white. Closing it returns focus to the row it came from.

### Notices
- **Plate notice:** body text in second ink, 32px by 24px padding, max 72ch, inside the plate: loading ("Loading shop data…"), a failed load (the red mono label "Not loaded", the reason, then how to start the backend with inline `code`), or an empty table.
- **Sample notice:** a row between an ink rule and a hairline: a mono label ("Made-up sample shop"), a sentence on what is invented, and a secondary button to mark the shop as real at the right end. It stands above the page's first section whenever the data is the made-up sample.

### The Plate (signature)
White surface, 1px hairline border, square corners, with four registration crosshairs centred on its corners (19px: a 1px cross and a ring, in ink). Every page's main view uses one shared Plate component, which draws the crosshairs and takes a `split` variant for the side panel. Inside, tables and schedules are ruled: a 1px ink rule under the header row, 1px light hairlines between rows and columns, and the 8px dot matrix in idle space.

### The Seal (signature)
A 120px periwinkle disc with a darker periwinkle rim, lying half off the plate's bottom-right corner (offset -40px right, -60px bottom). Ring text runs around it in tracked mono capitals; two short centre lines state the plan's condition. It enters with a stamp: from 112% scale and -8° rotation to rest, over 520ms on the house ease, 200ms after load. It carries an accessible name (`role="img"`, `aria-label`). It belongs to the Schedule plate only.

### Plate Foot and Calendar Strip
A legend strip under or above a plate: a 1px ink rule, then columns each holding a mono label and a short body value in second ink. The Shop page's calendar uses the same strip as its summary.

### Route Chips
A job's route as a row of machine codes in mono (12px, 1px hairline box, 6px side padding, 4px apart), in the order the operations run. The chip says the operation's state by fill, always alongside the job's own status words: waiting is outlined, running is filled ink, done is sheet grey with muted text. On a selected (ink) row the chips invert with it.

### Segmented Filter
Adjoining 36px buttons sharing their hairline borders, each a word with a mono count beside it ("Open 6", "Late 1", "Closed 1"). The pressed one is filled ink (`aria-pressed`). A filter that names a problem (Late) sets its word and count in late red.

### Drag Order
A job list in priority order: a mono order number and a six-dot grip at the left of each row. Dragging lifts the row onto the sheet tone with a 1px ink outline; the grip is also a keyboard control (Up and Down move the job one place, Home and End to the top or bottom). The new order is saved at once and the plan is recomputed.

### Machine-by-Day Chart (signature)
The Schedule's plate. One lane per machine, the lane printed in the 8px dot matrix, so any time with no bar on it reads as idle without a legend.
- **Day header:** mono day labels at the foot of 44px columns, closed by a 1px ink rule; a Monday column opens with an ink line. The current day's label is in ink.
- **Marks layer:** day lines (hairline, week lines darker), dashed shift lines, elapsed time printed over in plain plate (the past is not idle), a 1px ink Now line with a filled ink "NOW" tag in the header, and for a selected job a 1px ink Due line with an outlined "DUE" tag.
- **Bars:** one per operation, 8px inside the lane, square, 1px muted outline on white, holding the job number (mono 12px) and a mono uppercase op line ("OP20"). A running operation is hatched in ink at 135° with its text on white knockouts. A bar of a late job takes a late-red outline and adds the word ("OP20 · LATE", the word in red); at risk takes an amber outline and the word in risk amber. When the bar is too short for both, the op code goes first; when it is too short for the word, the colour goes too, so colour never shows without its word. Bars are buttons with a full spoken label.
- **Selection:** clicking a bar selects its job: every bar of that job turns solid ink, the rest fade to 32% (70% on hover), so the route reads across machines. The job opens in a side panel.
- **Key:** at the right of the section head, small swatches each followed by its word: a white bar "planned", a hatched bar "running", dots "idle".
- **Empty:** with no open jobs, a notice on white floats over the empty lanes.

### Job Panel (Schedule)
The side panel for a selected job: its number as the headline, the customer as a mono label, Close as a quiet button. A verdict sentence opens it with the status word (Late, At risk, On time) then the planned finish against the due date and the margin. Below, a two-column definition list (Part, Quantity) under an ink rule, then the route as an ordered list: op number, machine chip, what is done, and the planned start and end in muted text. One action: "Edit in Jobs".

### Finish Dates Table
A record table under the chart in priority order: order, job, customer, due, planned finish, margin, and a status column where the word does the work (late and blocked in red, at risk in amber, on time in second ink). Selecting a row selects the same job on the chart. On phones it stacks to job and status over a one-line summary.

### Floor Station
One row per machine on the Floor log plate.
- **Name cell:** the machine code in mono 15px over its name in muted 13px, closed by a hairline on its right.
- **State:** a mono uppercase tag (1px box, 3px by 8px) then the job, op and part on an 18px line, with a meta line of who, since when, and counts so far. The tag reads Setting up (ink outline), Running (filled ink) or Idle (muted outline).
- **Idle:** an idle machine prints its state cell in the dot matrix, the words on a white knockout, exactly as idle time looks on the Schedule.
- **Keys:** Start setup, Start run and Stop as 52px buttons (16px label) for gloves and thumbs, with the operation and operator as 52px selects beside them. Stopping opens an inline form under the row: good, scrap, a note, and the stop key.
- **Error:** a failed key shows a form error under the keys it names.

### Overrun Mark
A measured time more than 5% over its estimate is followed by " · 22% over" in risk amber at weight 500, never wrapped. Within 5%, nothing is printed. Used on the Floor log counts and on Parts.

### Part History (Parts)
- **Part head:** the part name at 22px regular, its rough size in mono 14px ("110 × 32 mm", unit muted), a mono summary ("3 jobs · 2,700 made · last on Fri 30 Oct"), and one secondary key at the right end, "New job from this".
- **Job rows:** the job number in mono with its revision, a muted line under it ("shipped · due Tue 3 Nov · SAMPLE"), customer, material, made against quantity ("1,500 of 1,500"), scrap, and the times per operation.
- **Times per operation:** a list, each line an op key in mono ("OP10 L-1") then "setup 41 min · 1.58 min a part", with the overrun mark where it applies. Each phrase is an unbreakable unit; lines break only at the "·". A figure that is still an estimate beside measured ones is followed by "(estimate)" in muted text; an operation that never ran is muted and says "planned, not run yet", or "nothing logged" on a shipped job.
- **Search:** a search box (every word must match) and two mm boxes for a rough size (within 20%), searching as you type.
- **Sample marking:** while sample jobs are shown, the sample notice sits above the search and each sample job carries a mono "SAMPLE" label.

## Do's and Don'ts

### Do:
- **Do** put each page's main view on a white plate with a 1px hairline and four corner crosshairs.
- **Do** use the one ink for text, rules, filled marks, controls and focus.
- **Do** set labels, column heads, tabs and statuses in Geist Mono, 11–12px, uppercase, tracked 0.1–0.12em.
- **Do** set headings at weight 400 with negative tracking.
- **Do** print idle and empty space as the 8px dot matrix in dot grey.
- **Do** pair late red and at-risk amber with a word every time.
- **Do** keep motion on the house ease and switch it off under `prefers-reduced-motion`.
- **Do** give every unit-bearing number a mono unit and right-align it in tabular figures.
- **Do** print only the exception in a status column; leave the normal state blank.
- **Do** edit records in a side panel on the plate, with one primary button and a two-step delete.
- **Do** word every overrun ("22% over") in risk amber, and mark every estimate shown beside measured times as one.
- **Do** size Floor log keys and controls at 52px for gloves and thumbs.

### Don't:
- **Don't** use box shadows, rounded cards or KPI tiles.
- **Don't** use pure black; ink is #16181a.
- **Don't** use periwinkle outside the seal and text selection.
- **Don't** show status by colour alone.
- **Don't** bold headings to build hierarchy.
- **Don't** colour a destructive button red; the confirm sentence carries the warning.
- **Don't** load fonts or assets from the network; the app runs offline.
- **Don't** add a dark theme; the world is light only.
