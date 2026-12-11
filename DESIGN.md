---
name: ESX 500 Programs
description: The ESX 500 console's P1–P12 program panel, rebuilt for a phone or iPad on the bike's tablet holder.
colors:
  console-red: "#e1251b"
  canvas: "light-dark(#e9ecef, #121417)"
  panel: "light-dark(#fff, #1d2125)"
  ink: "light-dark(#111, #eef1f3)"
  muted-ink: "light-dark(#5a6168, #98a1a9)"
  key-edge: "light-dark(#80878e, #6b737b)"
  warning-amber: "light-dark(#9a5b00, #f0b429)"
  track: "light-dark(#cfd4d9, #30363c)"
  connected-green: "light-dark(#0a7a3d, #4fd48a)"
  console-black: "#0b0c0d"
  led-white: "#f2f4f5"
  spent-segment: "#5d646b"
  screen-grid: "#2a2f34"
  screen-axis: "#6d757c"
  screen-label: "#98a1a9"
typography:
  display:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(30px, 4.6vw, 60px)"
    fontWeight: 700
    lineHeight: 1.15
    fontFeature: "tnum"
  headline:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.1
  title:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.5
  readout:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(22px, 2.8vw, 38px)"
    fontWeight: 700
    lineHeight: 1.15
    fontFeature: "tnum"
  body:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tnum"
  control:
    fontFamily: "system-ui, -apple-system, sans-serif"
    fontSize: "16px"
    fontWeight: 600
  label:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 400
  screen-label:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "11px"
    fontWeight: 400
  cue:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(18px, 2.2vw, 30px)"
    fontWeight: 700
  cue-phone:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "20px"
    fontWeight: 700
  status:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
  status-phone:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 400
  hint:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
  screen-title:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "20px"
    fontWeight: 700
  headline-phone:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "23px"
    fontWeight: 700
  headline-sideways:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "19px"
    fontWeight: 700
  display-tablet:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(48px, 8vw, 80px)"
    fontWeight: 700
  display-phone:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "34px"
    fontWeight: 700
  readout-tablet:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(34px, 5.4vw, 56px)"
    fontWeight: 700
  readout-phone:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "24px"
    fontWeight: 700
  readout-phone-level:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "30px"
    fontWeight: 700
  readout-sideways:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "22px"
    fontWeight: 700
  label-tablet:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
  label-phone:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 400
  log:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 400
rounded:
  segment: "1.5px"
  key: "8px"
  screen: "10px"
  card: "12px"
spacing:
  tight: "6px"
  sm: "8px"
  md: "10px"
  lg: "14px"
  card: "16px"
components:
  button-primary:
    backgroundColor: "{colors.console-red}"
    textColor: "#fff"
    typography: "{typography.control}"
    rounded: "{rounded.key}"
    padding: "0 18px"
    height: "44px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.key}"
    padding: "0 18px"
    height: "44px"
  button-ride-control:
    typography: "{typography.control}"
    rounded: "{rounded.key}"
    height: "52px"
  input:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.key}"
    padding: "0 10px"
    height: "44px"
  card:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.card}"
    padding: "{spacing.card}"
  console-screen:
    backgroundColor: "{colors.console-black}"
    textColor: "{colors.led-white}"
    rounded: "{rounded.screen}"
    padding: "14px"
  readout-tile:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.readout}"
    rounded: "{rounded.key}"
    padding: "8px 10px"
  program-key:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    rounded: "{rounded.key}"
    padding: "8px 10px"
---

# Design System: ESX 500 Programs

## Overview

**Creative North Star: "The Console, Brought Back"**

The app is the ESX 500's own program panel, rebuilt on a phone or iPad. Its centre is a black console screen where each program is a stack of lit white segments, one per resistance level. Red marks the current segment and the moving cursor. Everything around the screen is quiet framing: grey panels, outlined keys, small labels. Nothing should appear that a gym console wouldn't show.

The device sits in the bike's tablet holder, an arm's length away, and is mostly glanced at mid-ride. So the system is dense but never small. Numbers are big, bold and fixed-width so they don't jitter as they change. Controls are large, flat keys, easy to hit with sweaty fingers. The look follows the device's light or dark mode, but the console screen stays black in both, as the real console's screen does.

**Key Characteristics:**
- A black console screen with lit white level segments sits at the centre of every layout.
- Red is rare and means "now" or "go".
- Flat surfaces and no shadows. Depth comes from layering canvas, panel and screen.
- Large bold readouts with fixed-width numbers, sized to the screen they run on.
- System fonts only, for an instant, offline, native-feeling app.

## Colors

The palette is mostly greys. Two lit colours, LED white and Console Red, do all the signalling.

### Primary
- **Console Red** (`console-red`): the "now and go" colour. It marks the current program segment and its level number, the progress cursor, the time-left readout and "● Rec" while riding, the next-change Cue in its last 10 seconds, the one main action per area (Connect bike, Start, Resume, Resume ride, Save / share FIT), an armed two-tap key, error rules and keyboard focus rings. Nothing else.
- **Warning Amber** (`warning-amber`): problems that are not errors, such as the bike level not following the target. A 3px ring on the tile and an amber label. At least 4.5:1 in both modes.

### Neutral
- **Canvas** (`canvas`): the page background. Readout tiles, program keys and form fields use it too, so they read as inset into their panel.
- **Panel** (`panel`): the card surface that groups each area: ride panel, program grid, settings, log.
- **Ink** (`ink`): main text and readout values.
- **Muted Ink** (`muted-ink`): labels, help text, connection status and the summary lines on cards.
- **Key Edge** (`key-edge`): the 2px outline of secondary buttons and inputs. At least 3:1 against Panel in both modes.
- **Track** (`track`): the fill of a disabled main key.
- **Connected Green** (`connected-green`): only for the bike and heart status icons while connected (Key Edge otherwise; the heart also fills in).

### Console screen (always dark, in both modes)
- **Console Black** (`console-black`): the program screen's background.
- **LED White** (`led-white`): unlit-but-upcoming level segments and the screen's text.
- **Spent Segment** (`spent-segment`): segments already ridden, dimmed like a used-up LED row.
- **Screen Grid** (`screen-grid`): horizontal level lines every 4 levels.
- **Screen Axis** (`screen-axis`) and **Screen Label** (`screen-label`): the axis numbers, level numbers above bars, segment info and the tap hint.

### Named Rules
**The Now-and-Go Rule.** Console Red only marks what is happening now (current segment, cursor, time left) or the one main action. The selected program and the level-change ring use Ink; warnings use Warning Amber. Never use red for decoration, section headings, selection or secondary actions.

**The Always-Black Screen Rule.** The console screen is Console Black in light mode too. It is the bike's screen, not a themed card.

**The Demote-the-Dangerous Rule.** When an action could end a ride or a connection (Disconnect, Stop), it uses the secondary key style, never Console Red.

## Typography

**Display Font:** system-ui (with -apple-system, Segoe UI, sans-serif)
**Body Font:** the same system stack

**Character:** the device's own sans: instant, offline and familiar on Android and iPad. Every number uses fixed-width figures, so readouts don't jump as they change.

### Hierarchy
- **Display** (700, clamp(30px, 4.6vw, 60px), 1.15): time left (or time ridden after a ride), in Console Red while riding. iPad portrait raises it to clamp(48px, 8vw, 80px); phones fix it at 34px.
- **Cue** (700, clamp(18px, 2.2vw, 30px), 1.2): the next level change ("Next L12 in 0:23") under time left. 20px on phones.
- **Headline** (700, 28px, 1.1): the app title. 23px on phones, 19px on a phone held sideways (deliberately compact there; headings are set apart by weight).
- **Title** (700, 18px): card headings such as "Choose a program" and "Settings".
- **Readout** (700, clamp(22px, 2.8vw, 38px), 1.15): live values (levels, cadence, power, speed, heart rate). 24px on phones (Target level 30px), 22px on a phone held sideways, clamp(34px, 5.4vw, 56px) on iPad portrait.
- **Body** (400, 16px, 1.5): help text, status lines, ride summary.
- **Control** (600, 16px): text on buttons, selects and inputs.
- **Label** (400, 13px): readout labels with their unit ("Cadence rpm", "Power W"). 12px on phones, 15px on iPad portrait.
- **Status** (400, 15px): the connection status, the screen's program meta and segment info. 13px on phones. The program name on the screen is 20px bold.
- **Hint** (400, 14px): the graph tap hint and footnotes. 13px on phones.
- **Screen Label** (400, 11px): axis and level numbers inside the console screen, in Screen Label grey (7.4:1).

### Named Rules
**The Arm's-Length Rule.** A value read mid-ride is a Readout or Display, never body size. If it can't be read from the saddle, it is too small.

**The Unit-in-the-Label Rule.** Units belong in the label ("Speed km/h"), not after the number, so the number stays as large as possible.

## Layout

The page is one centred column, at most 1000px wide, with 16px padding that also respects the device's safe areas. Its order never changes: the header (title, connection status, Connect HR strap, Connect bike), the ride panel, the Unfinished ride card above the ride panel when there is one (so it is the first thing seen after a crash), the ride panel, the Last ride card (hidden during a ride), the program grid with length and levels directly under it, then the collapsed Bike check (Test a level and the Bluetooth log).

The ride panel is the one part that changes shape per device, so the graph, the three ride controls and every readout fit on one screen without scrolling:

- **Desktop and iPad landscape:** the graph takes two thirds of the width, with the controls under it. The readouts sit to the right in two columns, with time left spanning the top.
- **iPad portrait (721–1100px wide, upright):** one column. The graph is followed by the three ride controls, then time left on its own row, then a 3×2 grid of large readouts.
- **Phone portrait (720px wide or less):** one column. Same order as iPad portrait, with a shorter graph (clamp(150px, 24vh, 220px)), tighter spacing and smaller readouts.
- **Phone held sideways (landscape, height 520px or less):** the readouts sit in a narrow column on the right (clamp(210px, 28%, 260px)): time left spans the top (value 28px, the Cue on its own line under it), with the other six in two columns of tiles under it (values 24px). The column runs from the top of the graph to the bottom of the ride keys, the same in the normal and the full-screen view. The graph and controls take the rest of the width. The graph's height fills the remaining screen, and the tap hint is hidden.
- **Narrow phones (460px or less):** header button labels drop their last word ("Connect HR", "Next") so nothing wraps. At 500px or less, armed keys read as a short question ("Stop?", "Skip?", "Finish?", "Start?", "Disconnect?").

**Full-screen ride view:** the header (title, bike and strap status, both connect keys) stays at the top and the ride panel fills the rest of the screen; the other cards and the tagline hide, error lines still show. The graph is never taller than it is wide: on iPad and desktop held sideways it spans the full width with the controls under it and all seven readouts in one row below (time left wider, values clamp(28px, 3.4vw, 52px), time left clamp(44px, 5.4vw, 80px)). Upright, the graph is capped at min(50vw, 40dvh) and the readouts stretch into the spare height, larger (iPad values clamp(40px, 7vw, 72px), time left clamp(56px, 10vw, 110px); phone 32px, Target level 38px, time left 46px). A phone held sideways keeps its two columns. It opens on its own when a ride starts or resumes and closes on its own when the ride ends, so the result and Save / share FIT are in view. A 44px outlined key at the screen's top right (expand / collapse icon, F on a keyboard) opens or closes it at any time. In a browser it also takes the device's real full screen (hiding Android's bars), and leaving that full screen (back gesture, Esc) closes the view; the iPad app hides its status bar instead. It fades in over 0.18s.

Spacing is tight inside groups (6–10px) and wider between them (14px between cards, 16px inside cards). The program grid fills the width with keys at least 130px wide.

## Elevation & Depth

The system is flat: no shadows anywhere. Depth comes from three layers of tone: the canvas behind, panels on top, and things inset into panels (readout tiles, program keys and fields), which drop back to the canvas colour. The console screen is the deepest layer, always black. State shows through outline and colour, never through raised surfaces.

### Named Rules
**The Flat Keys Rule.** Surfaces never lift. A pressed, selected or focused state changes the outline or colour, never adds a shadow.

## Shapes

Corners are gently rounded and get rounder as the element gets bigger: level segments at 1.5px, keys, fields and tiles at 8px, the console screen at 10px, and cards at 12px. Outlines are always a full 2px border, in Key Edge or Console Red. The bike and heart status icons are 20px, 2px-stroke line icons.

## Components

### Buttons
Flat, solid keys, like the console's own buttons.
- **Shape:** 8px corners, at least 44px tall. Ride controls are 52px tall on touch screens.
- **Primary:** Console Red with white text, 18px side padding. Used for the main action in each area only.
- **Secondary:** transparent, with Ink text and a 2px Key Edge outline. Used for Pause, Next segment, Stop, Connect HR strap, Keep what was recorded, Discard, Ride again, Share again, and Disconnect bike once connected.
- **Focus:** a 3px Console Red outline, 2px outside the key.
- **Disabled:** secondary keys at 40% opacity. A disabled main key turns Track with Muted Ink text, never faded red, and the screen says why ("Connect the bike to start").
- **Ride controls:** three keys in one grid row (1.2fr 1fr 1fr) at every size. The first is Start (red), then Pause (secondary) while riding, then Resume (red) when paused. Next segment becomes Finish on the last segment; Next also works while paused. Stop sits 12px further away from Next. After a kept ride that isn't saved as FIT yet, Next and Stop give way to a red Save / share FIT key spanning two columns, and Start turns secondary. On mouse-and-keyboard devices a muted line under the keys lists the shortcuts.
- **Armed:** every action that ends, skips or replaces something needs two taps: Stop, Next/Finish, Disconnect bike or HR strap during a ride, Start over an unsaved ride, Discard, and resuming over an unsaved last ride. The first tap turns the key into "Confirm …" (a short question at 500px or less) filled Console Red with white text for 3 seconds, and its accessible name says to tap again. There are no browser confirm() dialogs. What the second tap will do, when it isn't obvious ("Under a minute: this ride won't be kept.", "The unsaved last ride will be replaced."), shows in the Cue line.
- **Keyboard / remote:** Space starts, pauses and resumes; N is Next; Esc is Stop; F opens or closes the full-screen ride view. Each still needs its confirming second press.

### Readout tiles
- **Style:** a Canvas tile with 8px corners inset into the ride panel. The small label sits above a bold, fixed-width value.
- **Time left:** spans the full row. Its value is Display size in Console Red. On single-column layouts the label sits left and the value right.

### Program keys
- **Style:** Canvas keys with 8px corners and at least 74px tall. The program name sits above a mini step graph drawn in the text colour.
- **Selected:** a 2px Ink outline, with no fill change. During a ride the grid is replaced by "Programs are locked during a ride."
- **Program picker:** the program name and its length / levels line at the console screen's top left are one key with a ▾ (44px tall, LED White on the screen). It opens the Choose a program card, unchanged, as a panel over the page (also in full screen) with a Done key and a dimmed backdrop. Tapping a program picks it and closes the panel; changing length or levels keeps it open; Done, Esc or a tap on the backdrop close it. During a ride the ▾ disappears and the name does nothing, as programs are locked. While the on-screen keyboard is up, the panel shrinks to the visible area above it and the box being typed in is scrolled into view; on the page, a box is lifted clear of the keyboard.

### Cards / Containers
- **Corner Style:** 12px.
- **Background:** Panel.
- **Shadow Strategy:** none; see Elevation & Depth.
- **Internal Padding:** 16px, reduced to 8–10px on phones for the ride panel.
- **Collapsible cards** (Bike check): the same card, with a bold title as a 44px summary line.
- **Error lines:** Ink text with a 3px Console Red rule on the left, announced to screen readers. Used for bike, strap, settings and save problems only; working states live in the readouts. Progress messages ("Connecting to the strap…") use plain Muted Ink, without the rule. Hints during a ride (such as the 30-second dropout hint) go on the console screen's hint line, so the ride keys never move.

### Inputs / Fields
- **Style:** a Canvas fill, Ink text, a 2px Key Edge outline, 8px corners and 44px tall.
- **Focus:** the shared 3px Console Red focus ring.
- **Steppers (length and levels):** Length, Easiest level and Hardest level are each one framed control: − key, value, + key, inside one 2px Key Edge outline on Canvas with 2px dividers, 44px tall, under a 13px Muted Ink label. The value is 22px bold and can be typed (Length shows "min" after it, which also focuses the value). The tap that focuses a value selects all of it, so typing replaces it; the fields take digits only and bring up the number keypad. − / + step by 5 minutes or 1 level, snapping to the next multiple (37 → 40), and grey out at the ends of the range (5–180 min, levels 0–23). Typed values preview while valid and are corrected on commit ("Length is 5 to 180 minutes.", "Hardest raised to match Easiest.").

### Ride states
- **Before a ride:** the big tile reads "Length" with the planned length in Ink, not red, and Target level shows the first segment's level in Muted Ink. The screen header shows the program, its length and level range (e.g. "P4 20 min · levels 1–10"). With an unfinished ride waiting, the screen previews it instead (ridden segments spent, cursor where it stopped, "Unfinished ride", the time left), the Unfinished ride card above holds the main action, and Start turns secondary.
- **Riding:** time left turns Console Red, its label adds "● Rec" (red dot) or "no bike data". The Cue line under it shows "Next L12 in 0:23" when the next segment changes level, turning red for the last 10 seconds. The screen's top right shows "Seg 6/16". When the level changes, the Target level tile gets a 2px Ink inner ring for 3 seconds and the phone vibrates briefly. If the bike level differs from the target for 5 seconds, the Bike level tile gets a 3px Warning Amber ring and its label reads "Not following" in amber. The tap hint is hidden. The Heart rate label says where the value comes from ("· strap" or "· grips").
- **Paused:** "Paused" (or "Bike lost") in bold LED White at the screen's top right, and the Cue line says "Paused · tap Resume" (or "Reconnecting 0:42"). The current column and cursor turn Screen Label grey, time left turns Muted Ink, and Resume becomes the red key.
- **Bike lost:** live readouts show "–" instead of their last values. After 30 seconds the screen's hint line says "Ride saved. Pedal to wake the console, or Stop."
- **Finished:** the screen keeps the ridden program, with the segments ridden shown spent, and "P4 complete" or "Stopped" in bold. The big tile reads "Ridden" with the time ridden, and the Cue line gives the totals (distance, average power and heart rate, kcal) or "Under a minute · not kept". Live tiles turn Muted Ink. This stays until a new Start or a program or setting change. "Kept" means stored on this device; "saved" is used only for the FIT file.
- **Last ride card:** says "Kept on this device, not on Garmin yet" or "FIT saved ✓", with tappable links to Garmin Connect's import page and Strava's upload page. Once saved, the main key becomes the secondary "Share again". "Ride P4 again" selects that program. The page never scrolls on its own.
- **During a ride** the program keys, the length stepper and Test a level are disabled, the level fields apply only when committed, and the Last ride card is hidden.

### Console Screen with Program Graph (signature component)
The heart of the app. On the Console Black screen, the program name sits top left and the segment status top right. Below is a stepped bar graph: 16 columns, each a stack of rounded segments, one per real resistance level. Horizontal grid lines mark every 4 levels, and the level number sits above each bar. Ridden columns turn Spent Segment grey, the current column and its number turn Console Red, and a 2px red cursor moves across the current column as time passes. Tapping a column shows its level and time range.

## Do's and Don'ts

### Do:
- **Do** keep Console Red for the current segment, the cursor, time left, focus and the one main action per area.
- **Do** keep the console screen Console Black in both light and dark mode.
- **Do** use fixed-width figures for every number on screen.
- **Do** keep the graph, the three ride controls and all readouts on one screen during a ride, at every size listed under Layout.
- **Do** make ride controls at least 52px tall on touch screens, and every other control at least 44px.
- **Do** use the secondary key style for Disconnect and Stop.

### Don't:
- **Don't** add shadows, raised cards or glows. The system is flat.
- **Don't** use Console Red for decoration, headings or secondary actions.
- **Don't** add web fonts. The app must run offline with system fonts.
- **Don't** show readout values at body size, or put units after the number.
- **Don't** use Sportstech or e-Health logos or branding. The look echoes the console, never the company's identity.
