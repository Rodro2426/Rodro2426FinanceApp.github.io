---
name: Pockets
description: A budget app for the Colombian quincena under a cobalt band, with a gold coin in its p, and the website that tells its story tab by tab.
colors:
  band: "#2f4fe0"
  band-deep: "#2440c4"
  band-night: "#0b1230"
  navy-deep: "#1a2a6e"
  coin-gold: "#FCD116"
  meter-ok: "#5a9cff"
  meter-warn: "#FCD116"
  meter-bad: "#ff5a5f"
  on-band: "#ffffff"
  on-band-2: "rgba(255, 255, 255, 0.86)"
  glass: "rgba(255, 255, 255, 0.16)"
  glass-2: "rgba(255, 255, 255, 0.24)"
  brand-tint: "#e3e8fd"
  page: "#ffffff"
  surface: "#f2f4f8"
  sunk: "#e8ebf3"
  ink: "#141a33"
  ink-2: "#454c66"
  ink-3: "#5b6380"
  line: "#e1e5ef"
  red: "#d4301a"
  red-wash: "#fde4df"
  lavender: "#7a68b8"
  night-page: "#070b1a"
  night-surface: "#131a30"
  night-sunk: "#1c2440"
  night-ink: "#eef0f7"
  night-ink-2: "#b3b9cd"
  night-ink-3: "#9199b3"
  night-line: "#252e4d"
  night-brand: "#8ea6ff"
  night-tint: "#1a2550"
typography:
  display:
    fontFamily: "\"Plus Jakarta Sans\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", system-ui, sans-serif"
    fontSize: "clamp(3.1rem, 6.4vw, 5.6rem)"
    fontWeight: 800
    lineHeight: 0.95
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "\"Plus Jakarta Sans\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", system-ui, sans-serif"
    fontSize: "clamp(2.4rem, 4.4vw, 4rem)"
    fontWeight: 800
    lineHeight: 1.04
    letterSpacing: "-0.035em"
  amount:
    fontFamily: "\"Plus Jakarta Sans\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", system-ui, sans-serif"
    fontSize: "52px"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.04em"
    fontFeature: "\"tnum\""
  title:
    fontFamily: "\"Plus Jakarta Sans\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", system-ui, sans-serif"
    fontSize: "1.3rem"
    fontWeight: 800
    lineHeight: 1.04
    letterSpacing: "-0.02em"
  lede:
    fontFamily: "\"Plus Jakarta Sans\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", system-ui, sans-serif"
    fontSize: "clamp(1.08rem, 1.4vw, 1.25rem)"
    fontWeight: 600
    lineHeight: 1.55
  body:
    fontFamily: "\"Plus Jakarta Sans\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.55
  label:
    fontFamily: "\"Plus Jakarta Sans\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 800
    lineHeight: 1.3
rounded:
  field: "16px"
  window: "22px"
  glass-tile: "22px"
  band-app: "28px"
  panel: "28px"
  section: "48px"
  section-mobile: "36px"
  band: "56px"
  band-mobile: "40px"
  device: "54px"
  pill: "999px"
spacing:
  gutter: "20px"
  container: "1240px"
  column-gap: "48px"
  chapter-top: "96px"
  section-sm: "72px"
  section-md: "100px"
  section-lg: "120px"
components:
  button-primary:
    backgroundColor: "{colors.band}"
    textColor: "{colors.on-band}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 28px"
    height: "56px"
  button-primary-hover:
    backgroundColor: "{colors.band-deep}"
  button-white:
    backgroundColor: "{colors.on-band}"
    textColor: "{colors.band}"
    rounded: "{rounded.pill}"
    padding: "0 28px"
    height: "56px"
  button-white-hover:
    backgroundColor: "#eef1fd"
  button-glass:
    backgroundColor: "{colors.glass}"
    textColor: "{colors.on-band}"
    rounded: "{rounded.pill}"
    padding: "0 28px"
    height: "56px"
  button-glass-hover:
    backgroundColor: "{colors.glass-2}"
  button-ghost:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 28px"
    height: "56px"
  chip-glass:
    backgroundColor: "{colors.glass}"
    textColor: "{colors.on-band}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "8px 15px"
  band-glass-tile:
    backgroundColor: "rgba(255, 255, 255, 0.13)"
    textColor: "{colors.on-band}"
    rounded: "{rounded.glass-tile}"
    padding: "12px 14px"
  segment-on-band:
    backgroundColor: "rgba(0, 0, 0, 0.18)"
    textColor: "{colors.on-band}"
    rounded: "{rounded.pill}"
    padding: "3px"
  segment-on-band-selected:
    backgroundColor: "{colors.on-band}"
    textColor: "{colors.band}"
    rounded: "{rounded.pill}"
    padding: "7px 14px"
  tab-bar:
    backgroundColor: "rgba(255, 255, 255, 0.92)"
    textColor: "{colors.ink-3}"
    rounded: "{rounded.pill}"
    padding: "6px"
  tab-bar-active:
    backgroundColor: "{colors.brand-tint}"
    textColor: "{colors.band}"
    rounded: "{rounded.pill}"
    height: "48px"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "0 16px"
    height: "52px"
---

# Design System: Pockets

## Overview

**Creative North Star: "La banda que baja"**

Pockets wears one colour like a uniform: a cobalt band (`band`) that crowns the top of every tab, runs up under the iPhone status bar, and ends in a softly rounded bottom edge. Everything that matters right now sits on the band in white: the greeting, today's safe-to-spend number, a Hoy / Semana / Mes switch, translucent glass tiles. Below the band the page is plain white in light mode and "Medianoche" (`night-page`) in dark mode, and the real work (pockets, accounts, lists) lives there. The band's bottom edge is a meter in Colombia's colours: blue while you're fine, yellow when you're tight, red when you're over.

The logo is a cobalt lowercase p with a gold coin (`coin-gold`) in its hole. That gold is the brand's one warm note: on the website it sets the second line of the big headlines, and in the app it shows up only as the coin and the warn colour of the meter. The website (`app/public/site/`) is the app turned into a story: each chapter wears the app's band, reshaped to that tab's first block, and the app's own floating tab bar is the page menu.

Density is calm and friendly. Headlines are short and heavy, numbers are big and tabular, and every claim is shown on a real app screen with sample data in a plain dark phone frame.

**Key Characteristics:**
- One cobalt band per screen or chapter, rounded at the bottom, white type on it.
- White page below (Medianoche in dark), the band itself the same cobalt in both themes.
- On Home, and only there in the app, the band's bottom edge is a meter: blue, yellow, red.
- Gold appears as the coin, the second headline line on the website, and the meter's warning; nowhere else.
- Plus Jakarta Sans at 800 for headings, 600 for body.
- Pills for everything you tap; large soft corners for everything you look at.
- Real app screenshots as the only illustration.

## Colors

A single saturated cobalt carries the brand; a cool white or navy-black page carries the work; gold and the meter colours carry meaning.

### Primary
- **Cobalt Band** (`band`): the band on every tab and website chapter, the iPhone status bar, the primary action ("+", Save, Start free, the desktop "+ Agregar"), the selected segment's text, the logo p. The same value in light and dark. Pressed or hovered it deepens to **Cobalt Deep** (`band-deep`), which also fills the state cards that sit on the band.
- **Brand Tint** (`brand-tint`, dark `night-tint`): the sliding pill under the active tab in the tab bar, and pale tiles that carry cobalt ink.
- **Night Brand** (`night-brand`): cobalt text, links, focus rings and the active tab label on Medianoche, where full cobalt would be too dark to read.

### Secondary
- **Coin Gold** (`coin-gold`): the coin in the logo's hole and the second line of the website's hero and closing headlines, on cobalt. Never as text on white, never as a fill for buttons.
- **Meter** (`meter-ok`, `meter-warn`, `meter-bad`): only on the band's bottom edge (8px in the app, 8 to 12px on the website) and on the state bars that explain it. Blue = fine, yellow (the same gold) = careful, red = over; over the limit the meter is full and red even when the budget is $0.

### Tertiary
- **Band Night** (`band-night`, dark `#131a30`): the website's privacy chapter, the one band that is not cobalt.
- **Navy Deep** (`navy-deep`): the website footer under the cobalt close.
- **Lavender** (`lavender`): a minor app accent kept for the streak stamp and the setup glow; not a brand colour.
- **Pocket tints:** computed per pocket as `oklch(0.94 0.04 <hue>)` with ink `oklch(0.39 0.1 <hue>)` (dark: L 0.31 C 0.055 / ink L 0.87 C 0.09). The website reuses the same formula for the details list's icon tiles. In the app these tints are only for small things (icon circles, chips).
- **Pocket brights** (`.glow` + `vivid(hue)`): `oklch(0.86 0.095 <hue>)`, flat (no gradient, shine, shadow or big icon behind), with dark ink of the same hue, for the blocks that are a pocket, a goal, a trip or a plain card, and the top block of their sheets. In dark mode L 0.79 C 0.1.

### Neutral
- **Page** (`page`; dark **Medianoche** `night-page`): the ground under the band in app and site. Medianoche is black with a touch of cobalt, so dark mode belongs to the band.
- **Surface** (`surface`; dark `night-surface`): website panels, the install and FAQ bands, fields. In the app `--surface` is a near-white glass (`#f2f4f3`) that lets the page show through with a thin light edge.
- **Sunk** (`sunk`; dark `night-sunk`): hover fills, toggle tracks, the browser window bar.
- **Ink** (`ink`; dark `night-ink`): primary text. **Ink 2** for paragraphs and ledes, **Ink 3** for captions and inactive tab labels. All three are cool navy-greys, never pure grey or black.
- **Line** (`line`; dark `night-line`): hairlines between list rows and FAQ items, inset strokes on ghost buttons and fields.
- **Red** (`red`, wash `red-wash`): warnings only: overspent amounts, delete and log out, unread dots, errors.

### Named Rules
**The One Band Rule.** Each tab or chapter has exactly one cobalt band, at the top, and everything on it is white or glass. Cobalt below the band is reserved for the primary action.

**The Coin Rule.** Gold is the coin: the logo, one headline line on cobalt, and the meter's "careful". If gold appears anywhere else, it's wrong.

**The Red Means Trouble Rule.** Red is never the action colour. It marks money that's over, things that delete, and unread counts. One exception, chosen by the owner (2026-12-22): in the month's breakdown (Budget, "{Month} with your pockets") the total of what still goes out is red and what you have is green.

## Typography

**Display Font:** Plus Jakarta Sans 200 to 800, self-hosted (`fonts/jakarta-latin.woff2`), with the Apple system stack as fallback
**Body Font:** the same
**Label Font:** the same

**Character:** one geometric-humanist family at heavy weights; confident and plain, kept friendly by short headlines, tight negative tracking and balanced wrapping.

### Hierarchy
- **Display** (800, `clamp(3.1rem, 6.4vw, 5.6rem)`, 0.95): the website's hero and closing headlines only, white on cobalt with the second line in Coin Gold.
- **Headline** (800, `clamp(2.4rem, 4.4vw, 4rem)`, 1.04): chapter and section headings.
- **Amount** (700, 52px, -0.04em, tabular): the safe-to-spend number centred on Home's band; it rolls digit by digit when it changes. The desktop Home sets it at 72px.
- **Title** (800, 1.3rem): list item and step headings. In the app, screen titles and the greeting are 700 at 28px.
- **Lede** (600, `clamp(1.08rem, 1.4vw, 1.25rem)`, max 34 to 36ch): the one sentence under a headline; `on-band-2` on the band, Ink 2 on the page.
- **Body** (600, 17px on the site / 15px in the app, 1.55): paragraphs, max 32 to 60ch.
- **Label** (700 to 800, 13 to 15px): buttons, chips, tabs, segments. Sentence case; the only uppercase is the wordmark.

### Named Rules
**The Heavy Heading Rule.** Headings are 800 with negative tracking (-0.02em to -0.04em); body text is 600. The font stops at 800, so don't ask for 900.

**The Wordmark Rule.** The wordmark is always POCKETS in capitals: 800, +0.06 to 0.08em tracking, via `text-transform: uppercase` so the text in code stays "Pockets".

## Layout

**Website.** A 1240px container with a 20px safe-area-aware gutter. The page is a run of chapters, one per app tab (Inicio, Bolsillos, Cuentas, Calendario, Análisis, Amigos), then privacy, computer, details, install, FAQ and the close. Each chapter is a band (96px top padding) holding copy in 6/12 and a real phone in 5/12, alternating sides; the band stops about 140px above the chapter's end so the phone stands in it and crosses its bottom edge. The first band is about 78vh, holds the nav inside it, and carries the meter along its edge. The app's floating tab bar sits fixed at the bottom of the viewport as the page menu; its label text drops under 960px. Under 860px every grid becomes one column, the band radius drops to 40px, and the band stops 200px above the chapter's end. Sections breathe at 80 to 120px block padding (72px on phones).

**App, phone.** A single column (max 440px; a 402px rounded phone with a soft shadow on wide screens). Every tab starts with the cobalt band from above the status bar down to just past its first block (`ScreenBand` measures it; Home draws its own). The next block starts 14px below the band's edge. The tab bar floats 14px from the sides at the bottom.

**App, desktop "Tu semana" (≥1024px wide and ≥560px tall).** The logged-in app reads like the week's report in one calm 1000px column (`--col`) under a 68px top bar; sections stack 26 to 30px apart, and pairs are allowed only for two lists of the same kind. No band on desktop. Sheets open as a 480px panel on the right over a light scrim. Direction contract: `.impeccable/surfaces/app-src-ui-desk-tsx.md`.

## Elevation & Depth

Depth comes from colour layers first: the band over the page, glass over the band, panels on the surface. Shadows are soft, blurred, cool (tinted with deep navy, `rgba(20, 26, 60, …)`, or black in dark mode) and used only to lift things that float: the phone, the browser window, the tab bar, buttons on the band.

### Shadow Vocabulary
- **Phone** (`0 50px 80px -40px rgba(8, 14, 60, 0.6), 0 0 0 2px #2b3150 inset`): the dark device frame standing on the band.
- **On-band button** (`0 14px 30px -12px rgba(8, 14, 60, 0.55)`): the white button on cobalt.
- **Tab bar** (`0 18px 40px -16px rgba(20, 26, 60, 0.4), 0 0 0 1px line`): the floating menu, with an 18px backdrop blur. In the app: see `.lg` in `styles.css`.
- **Window** (`0 40px 80px -40px rgba(20, 26, 60, 0.45), 0 0 0 1px line`): the desktop browser window.
- **Glass edge** (`inset 0 0 0 1px rgba(255,255,255,0.55), 0 0 0 1px rgba(32,30,29,0.07)`): every app card drawn with the glass surface. No live blur on cards (it dropped frames on iPhone); only the tab bar, the notice and the number pill blur.
- App scale: `--shadow-sm/md/lg` (`0 1px 2px`, `0 3px 10px`, `0 12px 32px`).

### Named Rules
**The Soft Lift Rule.** Shadows are offset downward, long and blurred. No hard offset shadows and no glows.

## Shapes

Everything you tap is a pill (999px): buttons, chips, tabs, segments, the language toggle. Bands round only their bottom corners: 56px on the website (40px under 860px), 28px in the app. Things you look at have big soft corners: glass tiles 22px, state cards and panels 28px, the window 22px, the install band and the cobalt close round their top corners at 48px (36px on phones) so they rise like sheets. The phone frame is 54px outside and 44px at the screen (46/38 on phones). Fields are 16px. Hairlines (1px Line) divide lists; ghost buttons and fields use an inset 1.5px stroke instead of a border. The meter fill has a round right end, square when full.

## Components

### Buttons
- **Shape:** pill, 56px tall (52px under 520px), 42px for the small nav size.
- **Primary:** Cobalt Band with white text, 800 at 18px. Hover deepens to Cobalt Deep. Press scales to 0.97 over 160ms ease-out.
- **On the band:** **White** (white with cobalt text and the on-band shadow; hover `#eef1fd`) is the main action on cobalt; **Glass** (`glass`, white text; hover `glass-2`) is its partner.
- **Ghost:** Surface with an inset Line stroke; secondary actions on the page.
- **Focus:** 3px outline in Night Brand / cobalt, offset 3px; white on any band.

### Chips
- **Style:** glass on the band (`glass`, white 800 at 14px, pill); dimmer (`rgba(255,255,255,0.1)`) on the night band. Static facts, not filters.

### Cards / Containers
- **Glass tile (on the band):** `rgba(255,255,255,0.13)`, 22px, white text; pressed `0.2`. Home's Net worth and Spent tiles.
- **State card (website):** Cobalt Deep, 28px, label in `on-band-2`, a large amount, and an 8px meter bar along its bottom.
- **App cards:** the glass surface with the glass edge; things floating over content switch to solid white.
- **Internal padding:** 12 to 14px for tiles, 20 to 30px for panels.

### Inputs / Fields
- **Style:** Surface, 52px tall, 16px radius, inset 1.5px Line stroke, 17px at 600.
- **Focus:** the stroke becomes 2px brand ink. **Error:** a red-wash message box with red ink above the button.

### Navigation
- **Tab bar (app):** clear glass (white 20%, dark navy 34%, 2.5px blur, a lit rim), with a drop under the current tab that stretches to the next one; notices and the number pill are more solid because they carry words. To be replaced by Apple's own glass in the native app (`docs/native-app.md`). It folds to the current tab's circle on scroll down.
- **Notice (app, phone):** a glass pill over the tab bar, only while there is one; thrown away down or sideways.
- **Tab bar (website):** a floating white pill (92% opaque, blurred), icons stroked at 2px, labels in Ink 3; the active tab is cobalt on a sliding Brand Tint pill (420ms drawer curve on the site; it follows the finger in the app). On the website the last item is a cobalt "Instalar" pill, and the active tab follows the chapter on screen.
- **Website nav:** inside the first band: the white p and POCKETS, a theme button and an ES/EN toggle (black 18% track, white selected knob), and a small white "Entrar" button.
- **Desktop app top bar:** text links, the current one in heavier ink with a 2.5px underline; cobalt "+ Agregar"; search pill, eye, bell, avatar.

### Segment on the band (signature)
The switch on every tab's band (Hoy / Semana / Mes on Home): a black 18% pill track with white labels at 80% opacity; the selected one becomes a white pill with cobalt text. The website's language toggle uses the same form.

### Page band (app)
Every full page starts with the band too (`ui/PageBand.tsx`): a see-through back button, the title and, under them, the page's switch or main number. It is lower than a tab's band.

### Band meter (signature)
In the app only Home has it (owner's call, 2026-12-23). An 8px strip along the band's bottom edge (white 18% track) filled from the left in the meter colour for how much of the period is spent, with a round right end; full and red when over. It animates its width over 450ms ease-out. The website gives each chapter's band a meter at its own fill and fills the hero's in once on load.

### Real phone (signature, website)
A real app screenshot in a plain dark frame (`#0b0e1c`) with a drawn status bar and island, standing in the band and crossing its edge. On load it rises 60px with a slight turn (1000ms ease-out); reduced motion shows it still. Screens exist per language and theme (`screens/{es,en}{,-dark}/`).

### Band growth (signature)
Where the browser supports scroll-driven animation, each website chapter's band grows from a short band (24px corners) to its full height as the chapter enters. In the app, swiping between tabs reshapes the band from one tab's height to the next with no seam. Reduced motion: static.

## Do's and Don'ts

### Do:
- **Do** start every tab and website chapter with one cobalt band (#2f4fe0), white type on it, the page plain below.
- **Do** keep the band cobalt in dark mode and put Medianoche (#070b1a) under it.
- **Do** use the bottom edge of Home's band as the meter (no other tab or page of the app): blue #5a9cff fine, yellow #FCD116 careful, red #ff5a5f over.
- **Do** set the second line of a big website headline in Coin Gold, on cobalt only.
- **Do** use white or glass buttons on the band and the cobalt button on the page.
- **Do** use Plus Jakarta Sans at 800 for headings and 600 for body.
- **Do** make tappable things pills at least 44px tall.
- **Do** show real app screens in the plain dark phone frame, labelled as sample data.
- **Do** ease with `cubic-bezier(0.23, 1, 0.32, 1)` for presses and arrivals and `cubic-bezier(0.32, 0.72, 0, 1)` for sheets, panels and the tab pill (open 320ms, close 220ms); honour Reduce Motion.

### Don't:
- **Don't** use red as an action colour; it is for over, delete and unread.
- **Don't** use gold for text on white, for buttons, or for decoration beyond the coin, one headline line and the meter.
- **Don't** stack a second cobalt band or cobalt panel below the first; below the band, cobalt is the primary action only.
- **Don't** put plain ink on a pocket tint; it takes the deep ink of its own hue.
- **Don't** use hard offset shadows or glows.
- **Don't** ask for weights above 800.
- **Don't** draw stock or invented objects when a real app screen can show the point.
- **Don't** blur app cards live; only the floating parts blur.

### In the app
- **Signature, "la plata se mueve":** when the safe-to-spend amount changes, its digits roll to the new value (700ms ease-out, `ui/RollingMoney.tsx`) and, when it goes down, the amount spent lifts off. Quiet on first load, while amounts are hidden, and with Reduce Motion.
- **The faint p:** Home's band carries the logo p large and faint (white at 7%) behind the number; the website hero repeats it.
- **Eye:** hiding or showing amounts blurs the content in for 200ms instead of swapping in one frame.
- **Motion:** presses 160ms with no overshoot; tab switch 8px over 180ms; full pages slide in from the right; bars fill with `clip-path` or width transitions on the meter only.
- **Welcome and sign-in** (`.wl` in `styles.css`): the cobalt band, tall, with the mark on it; signing in folds it up to the size of a tab's header. Follows dark mode.
- **Lock screen** stays light in both themes (`.force-light`).

### Desktop app: "Tu semana"
- **Home:** the verdict sentence as H1 (46px), the safe panel full width (72px number, Hoy / Esta semana / Este mes switch driving the panel and the pocket lines together, tinted by the week's tone), a figures line on hairlines, pocket lines with long bars in each pocket's tint and ink, then Próximamente | Recientes.
- **Figures, not tiles:** summary numbers sit on hairline rules, never in nested tinted boxes.
- **Cobalt on desktop:** only "+ Agregar" and primary buttons. Red only for destructive actions and overdue dates; due dates are amber at two days or less.

### Website dark mode
Follows the system setting, with a sun/moon switch beside ES/EN that overrides it (localStorage `pockets-site-theme`, set before first paint, crossfaded with View Transitions). The bands, buttons on them, the close and the tab bar's cobalt stay the same; the page becomes Medianoche, neutrals become the night tokens, and the phones show the app's real dark screens.
