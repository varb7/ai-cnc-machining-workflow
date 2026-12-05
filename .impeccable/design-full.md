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
- **Breakpoints:** 1100px (side panel stacks); 720px (the top bar wraps and tabs drop to their own 44px row, scrolling horizontally; plate-foot and strip columns stack with hairlines between them; top padding tightens to 32px; the seal shrinks to 96px and tucks closer to the plate).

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

### Placeholder sketches (not system components)
Each unbuilt page (Schedule, Jobs, Floor log) currently shows an unlabelled, `aria-hidden` sketch of its future screen inside the plate (a Gantt, a table, floor keys). They are temporary and are deleted as each page is built. Their grids, sizes and dashed border are not part of the system.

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

### Don't:
- **Don't** use box shadows, rounded cards or KPI tiles.
- **Don't** use pure black; ink is #16181a.
- **Don't** use periwinkle outside the seal and text selection.
- **Don't** show status by colour alone.
- **Don't** bold headings to build hierarchy.
- **Don't** colour a destructive button red; the confirm sentence carries the warning.
- **Don't** load fonts or assets from the network; the app runs offline.
- **Don't** add a dark theme; the world is light only.
