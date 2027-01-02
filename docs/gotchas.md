# Gotchas

Bugs already hit, approaches that failed, and fragile areas. Read this before touching the area in question.

## Rendering on iPhone / React

- **Safari widens a box with `aspect-ratio` to fit what's inside**, even with a `width`, `height` and `overflow: hidden`. The block store's miniature phones came out at 390px instead of 160px, "zoomed in", only on the iPhone. Put the big content out of the flow (`position: absolute`), as `.bs-phone .in` does. The sweep runs on Chrome and can't see this: for something that only looks wrong on the iPhone, `apt-get install webkit2gtk-driver xvfb` gives Safari's engine in the cloud session (`WebKitWebDriver` opening `MiniBrowser --automation`).
- **Never draw photos with CSS `background-image`.**
  - What happened: `BillBadge` set the `background` shorthand together with `backgroundImage`/`backgroundSize`. When the logo changed, React rewrote the shorthand and wiped the image settings, so a new logo showed only the color, or appeared zoomed, until the app restarted.
  - Fix: every photo is now `<Fill src>` (an absolutely positioned `<img>` with `object-fit: cover`) inside a `position: relative; overflow: hidden` box.
  - Card design photos in `CardFace` still use one `background` shorthand. That's safe because it's a single property; keep it that way.
- **Blue above a page when it's pulled down comes from the page's own background** (`.page:has(.page-band)` in `styles.css`), not from the band's extra 600px: iOS doesn't draw what sits above scrolled content. Only an iPhone or the simulator shows this; a computer browser doesn't.
- **Don't mix the `background` shorthand with `background*` longhands in one React style object.** It's the same bug as above.
- **Avatars made of a `<span>` need `display`** (inline-block or flex), or they collapse to nothing.
- **iPhones in Colombia or Europe show a comma as the decimal key.** In $, € or £ the amount box shows commas between thousands, so `MoneyInput` turns a comma that was *just typed* into the decimal point (`typedComma`). Before this fix, typing 12,50 became 1,250.
- **Trips split with a `scale`.** `sharesOf`, `balances`, `settleUp`, `personTotals` and `tripSpending` default to whole units; app code must pass `moneyScale()` (1 in pesos, 100 in $, € and £). Before Nov 2026 nothing passed it, so €10 split three ways became 4 + 3 + 3.
- **Editing an account balance** uses `editedBalance`: the old exact balance is kept only if the box still shows it unchanged (interest adds tiny fractions). It used to ignore any change smaller than 1, which blocked cent edits in euros.
- **Don't parse `fmt()` output assuming peso style** (dots for thousands). In $, € and £ it's `1,234.56`. Format from the number instead, or check `isCOP()`.
- **Read notifications with `liveNotifs(d)`** (`lib/schedule.ts`), never `d.notifications` directly, when showing or counting them: it leaves out "due tomorrow" and "due today" for bills and cards already paid.
- **Debts touch account balances.** Always go through `saveDebt` / `deleteDebt` / `addDebtPay` in `lib/debts.ts`: they undo the old effect before applying the new one. Never edit `d.debts` and `d.accounts` separately. A payment with `lost` is tied to an expense: take it on with `takeOnDebt`, and after deleting that expense call `reopenLost`. A friend's version goes in with `replaceDebts`, never by swapping `d.debts` alone.
- **`monthSummary().balance` includes debts** (`debtOutlook`). The sample data has two debts, so sample net worth is accounts minus cards minus what Sofía still owes her mom.
- **Dollar stocks and funds are converted for every app currency** (`convert` / `perUsd` in `lib/invest.ts`): TRM for pesos, `investments.fxPerUsd` (from open.er-api.com) for € and £, with a rough built-in rate until the first update. Before Nov 2026 a US$100 stock counted as €100.
- **Don't add up `fx.bal`, and don't change it by hand.** Totals use `bal`; code that moves money changes `bal` and `syncFx` moves `fx.bal`. To set what was typed in the account's currency, use `inCur`. To show an account's money, use `fmtAcct`.
- **`lib/currencies.test.ts` runs the same month in COP, $, € and £.** Add a case there when you add money logic.
- **Card due dates come from `lib/cards.ts`** (`cardCycle`, `cardDueLabel`, `cardDueFor`), never from `Account.due` directly. `due` is the old free-text date ("Nov 15"), kept only for cards with no pay-by day. The statement is worked out from the card's history: balance at the last cutoff minus payments since. A balance typed by hand has no history, so it all counts as the current statement.
- **Cards are glass without a live blur** (`styles.css`, end of file): `--surface` is see-through, and any element whose inline style uses `var(--surface)` gets a light edge and a faint outline. Don't add `backdrop-filter` back to cards: many blurred layers made the iPhone drop frames on every swipe and scroll. Only the outermost one blurs. Floating things (inline `position: absolute/fixed/sticky`) are forced to `--surface-solid`. Swipe rows are see-through at rest; while moved they get the `.slid` class, a solid `--surface-row` backing, and only then are their Edit/Delete buttons visible. For something that must be opaque, use `var(--surface-solid)`.
- **Don't round money with `Math.round` unless the amount is surely in pesos.** Use `roundAmt` (whole pesos, or cents in other currencies). Card payments in euros used to drop the cents.
- **Sheets are locked sideways** (`.sheet-panel` has `overflow-x: hidden; touch-action: pan-x pan-y` in `styles.css`). Before, one element a bit too wide (an iPhone date box) let the whole sheet slide and zoom. Date boxes also need `appearance: none` (set globally for `input[type=date]`), or iOS keeps its own wider size.
- **Inputs need a font size of at least 16px**, or iOS zooms in when they're focused.
- **Rotation can't be locked on iPhone.** iOS ignores the manifest's `"orientation": "portrait"` (Android honours it), so a phone turned sideways (`(orientation: landscape) and (max-height: 500px) and (pointer: coarse)`) shows the `.upright` cover from `index.html` over everything (z-index 5000). It lives outside `#root` so it works before React loads. iPads and computers never see it. See `native-app.md`.
- **Glass looks sharp in headless Chromium.** Half-transparent text under `backdrop-filter` isn't blurred there; it is in real Chrome (`channel: 'chrome'`). Don't "fix" the glass from a headless screenshot.
- **`.on-band` tells `scripts/sweep.cjs` that the text sits on cobalt** (a sibling draws the band, so the script can't see it). Keep that class on anything written on a band.
- **The keyboard resizes the visual viewport.** `main.tsx` sets `--app-h` and the `kb` class, and the tab bar hides while typing. Don't use `100vh`.
- **Desktop CSS** uses `:not(.page)` to keep sheet scroll bodies working; there was a specificity fight with `.page` scroll bodies.

## Weeks (cut on the 1st)

- `c.weekStart` is not always a Monday: in the first week of a month it's the 1st. Use `c.weekEnd`, never `addDays(c.weekStart, 6)`, and `weekPart(day)` instead of `weekStart(day)` for a pocket's week. `weekStart()` is still the calendar Monday (Reports' week bars use calendar weeks and add both pieces).
- `c.weeks` is how many week pieces the month has (4 to 6, Nov 2026 has 6 with two 1-day weeks); `periodsInMonth(p, month)` is the plan's weeks as a fraction (30 days ≈ 4.29). Don't multiply a weekly amount by `c.weeks`.
- `makeCtx(weeks, day)` ignores `weeks`; it's kept so old calls and tests still work. Use `ctxAt(day)`.
- Old pockets created mid-month have `start.until` on the Monday of the last week under the old rule; a 1-day week after it gets the full rate's share. Only affects past months.

## Inside the iPhone app

- **The keyboard shrinks the whole page there** (`innerHeight` too), not only the visible part as in Safari. `.kb` compares with the tallest the page has been (`main.tsx`).
- **Apple's glass takes every touch over the bar's box, gaps included.** Anything the page draws there needs its touches passed on from Swift.

## Store / data

- **Every DEV hook must be guarded** with `import.meta.env.DEV && typeof window !== 'undefined'`. Without the window check, vitest crashed with "window is not defined".
- **Sum spending with `myExpenses(d)`, `weekExpenses` or `monthExpenses`, never `d.expenses`.** Otherwise "this isn't mine" cards leak back into spending.
- **Pocket periods:** use `pocketStats` / `dayStats` / `monthStats` / `monthPlanOf` and `pocketCtx`. Never assume `c.weekStart` is the pocket's period, and never compute `weeklyStr * weeks`. A 15-day pocket's `dayStats().week` has 15–16 entries, not 7. For anything shown "per week", use `weekShare`, not `pocketStats` (that's the whole quincena). `dayStats().futureShare` already has today's overspend taken out, so don't add a negative `dayStats().left` on top.
- **Moves have both `week` and, since Nov 2026, `day`.** Older moves have no `day`; code must fall back (see `moveInPeriod`).
- **Income splits are linked to their income by `Move.income`.** Very old splits were matched by the shared id timestamp (`incomeMoves`). Don't break that fallback.
- **`loadPhotos` failures must keep cached friend photos.** An earlier version wiped them on any error.

## Cents
- Don't use `Math.round` on money: use `roundAmt`, or split with `unitsFor(d.settings)`. `unitsOf` ignores the "Show cents" switch; only trips want that (`tripScale`).
- Adding and subtracting cents leaves dust such as −0.00000003, which used to show as "−$0,00". `noDust` cleans the pocket and month numbers, and `fmt` drops the minus of a zero.
- A big amount in a tight box goes in `<Fit t={fmt(n)} />`. The sweep reports `AMOUNT CUT SHORT WITH "…"` when one is cut.

## Typing a card's balance by hand
Changing `bal` alone made the difference look older than the cutoff, so a paid card showed as overdue. Always go through `fixBalance` (`lib/cards.ts`): it keeps the day in `Account.fixes`, and `cardCycle` counts it from that day.

## Firebase

- **The Firestore rules that Firebase uses live in the Firebase console**, and the owner pastes them in by hand. `docs/firestore.rules` is a copy of the published rules (saved Nov 2026). Nothing deploys it, so whenever the rules change, update it in the same commit and give the owner that whole file to paste.
  - The owner twice nested blocks wrongly (`messages` inside `items`, then `dms` inside `items`), which caused "permission-denied". Each time, give the complete rules file, not a snippet.
  - Collections in use:
    - `users/{uid}` with chunks
    - `profiles/{uid}`, which holds the `push` map
    - `emails/{email}`
    - `friendships/{a_b}`
    - `trips/{id}`, with `items`, `messages` and `media`
    - `dms/{pairId}`, with `messages` and `media`
- **For direct messages, the `dms/{pair}` document must exist before the first media is written.** The rules check that the person is a member of the parent document.
- **firestore/lite has no realtime updates.** Trips only change when a poll or refresh runs.
- `social.ts` shows "Firebase refused this. Check that the new security rules were published." on `permission-denied`. That message almost always means the rules are out of date.

## Push / Cloudflare

- **workers.dev is blocked from the Claude sandbox**, so the Worker can't be tested live from here. Earlier sessions tested it with a throwaway Node script that wasn't saved in the repo: it imported the Worker with a fake KV and fetch, and checked the encryption by decrypting with the `http_ece` npm package. Recreate something similar if you change the Worker. The owner verifies it on the real phone.
- **If reminders don't arrive, it's usually the Cron Trigger.** It's missing, or set to `*/30`; it should be `*/5 * * * *`.
  - Use the Profile check panel. "overdue" means entries are more than 10 minutes late, i.e. the cron isn't running.
  - Then make sure the latest `cloudflare/pockets-push.js` is pasted in (it has `/status` and `/test`).
  - Owner setup steps that were confusing: where the KV binding goes (Settings → Bindings → KV namespace, variable name `SCHED`), and secrets vs plain variables (`VAPID_JWK` must be a secret).
- **iPhone only allows push** from the home-screen app on iOS 16.4 or newer, after the user taps to allow it.
- **The VAPID private key** lives only in the Cloudflare secret `VAPID_JWK`. The copy made when it was generated was in a temporary session folder and is gone, and Cloudflare won't show a secret again. If it's ever lost:
  - Generate a new P-256 key pair.
  - Put the private JWK in the secret.
  - Update `VAPID_PUBLIC` in `app/src/lib/push.ts`.
  - Every phone then has to turn notifications off and on again.
  - Never commit it.

## Spanish translator (`lib/i18n.ts`)

- **It matches whole text nodes.**
  - JSX like `Pays {x} from {y}` becomes separate nodes, and each fragment needs its own dictionary line. Fragments can produce awkward Spanish word order.
  - Prefer one template string, or a ternary between two full sentences (see `BgPicker`, the `DayPlanner` note).
- **Single letters are ignored** (fewer than 2 letters). Language-dependent letters such as weekday initials must use `getLang()` in code.
- **A trailing `" · "` isn't split.** `"Full amount · "` + amount needs a dictionary key `Full amount ·`.
- **Generic patterns** like `{0} of {1}` and `To {0}` also hit user text, so mark user content `translate="no"`.
  - Already marked: chat bubbles and transaction notes.
  - Not marked: pocket and account names. That's intentional, so default category names get translated.
- **When several patterns fit, the most specific wins** (since 2026-12-02): `i18n.ts` sorts `ES_PATTERNS` by how much fixed text each has, so "Pay back by {0}" beats "Pay {0} by {1}" wherever it sits. Before, the first match won and 56 longer lines were never reached (half-English on screen). Lines with as much fixed text keep their order. Don't glue endings onto words in Spanish (`Queda{1}` with `{1}` = "s" gives "Quedas"); write singular and plural as two whole sentences in the code.
- **The tab bar's active pill** needs extra width in Spanish ("Presupuesto"), handled with a `getLang()` flex value in `App.tsx`.
- **The translator never runs in English.** If English text looks wrong, it's the source, not the translator.

## Testing

- **An expense from "Adjust balance" counts as spending on purpose** (the account had less, so something went unlogged), while an adjustment that adds money isn't income. `adjust.test.ts` protects it. It looks like a bug in `cashflow`; it isn't.
- **`new Date().toISOString().slice(0, 10)` is the date in London**: after 7 pm in Colombia it's already tomorrow. Use `todayISO()` or `iso(date)`.
- **`npm audit fix` with `--package-lock-only` on a Mac removes the Linux pieces** the deploy needs from `package-lock.json`. The warnings about `websocket-driver` and `@grpc/grpc-js` are server-only parts of Firebase that never reach the app.

- **To find text still in English**, run the app with `pockets-lang=es`. Walk through the tabs and sheets with `__setUI`, collect every text node that isn't inside `[translate=no]`, and list the ones that still look English. That's how the Spanish gaps were found.
- **Playwright scripts live in the scratchpad**, not the repo.
  - Text selectors change in Spanish; for example the placeholder "Gym" becomes "Gimnasio".
  - Pick inputs carefully: the first input in the pocket editor is the hidden color picker.
- **The dev server dies when the session's worker restarts.** Restart it with `npx vite --port 5199` in the background.
- **Don't leave a stray `cat` reading stdin** in a shell chain. It hangs the command.
- **Reminder tests depend on the date window:** a December date is beyond the default 35 days, so pass `days`.
- **Some GitHub Pages deploys time out.** Re-run the workflow or push again.
- **One English word, one Spanish word:** `es.ts` translates a whole string the same way everywhere. If the same English word means two things ("Clear" the boxes vs. a "Transparent" photo background), use different English words, or one of them shows the wrong Spanish.
- **"Next" moves have `from === to`.** Anything that sums moves by `m.to === id` must skip `m.next` and count the arrival in the following period instead. For 15-day pockets, the month a next-move leaves is the quincena's month, not `moveMonth` (a quincena ending on the 30th can sit in a week whose Sunday is in the next month).
- **Carry is memoized per `Data` object** (`carryMemo` WeakMap). It relies on `Data` being replaced on every change, never mutated.
- **Motion:** closing a sheet goes through `closeSheet()` (adds `.closing`, waits 220 ms); `setUI({ sheet: null })` closes instantly. Pages slide in via `.page` CSS; `data-nav` on `.shell` says push (slide) or swap (fade). Back-button taps on a page are caught in `ui/swipe.ts` (`backTap`), slid away, then clicked again with `data-going`. A tapped tab gets `tab-in-l/r`; a swiped one doesn't (`tookSwipe`). Browser scripts must wait ~300 ms after closing or going back.
- **Phone swipes (`ui/swipe.ts`):** gestures move elements directly while the finger is down (no React render per frame). A left-edge swipe slides the top `.sheet-panel` or `.page` away and then presses the top `[data-back]` button, so every new page's back button needs `data-back`. Tab swipes render the neighbour tab in a "peek" layer in `App.tsx`; the scroller's transform is reset in a `useLayoutEffect` on `ui.tab`, in the same render as the switch, to avoid a flicker. Swipes are ignored when they start on something that scrolls sideways, a slider, a text box, an `svg` chart, `[data-noswipe]` or the tab bar (the tab bar has its own drag with a `.tab-pill`). Overlays that must block swipes carry `data-modal`.
- **Spanish patterns can use each placeholder only once.** A line like `{0} … {0}|…` in `ES_PATTERNS` becomes a regex with a duplicate group name and **crashes the whole app in Spanish at startup**. Reword the English so each `{n}` appears once. After adding patterns, load the app in Spanish (any Playwright script with `lang: 'es'`) before shipping.
- **Quick add inbox (Worker `/q/<key>/…`):** an unknown key must cost nothing (one read, return early), and only a Firebase-signed POST menu creates `qm:<key>`. Never add KV `list` calls there: the free plan allows 1,000 lists a day and the reminders cron already uses about 288.

## Marketing website (`app/public/site/`)

- It is plain static files in `app/public/`, so it ships with every app build and never goes through React. Link to the app with `../`, not `/`, because Pages serves the repo under a sub-path.
- In the dev server, open `http://localhost:5199/site/index.html` (with the file name). `/site/` alone falls back to the app.
- The screenshots are real captures, not drawings. Retake them after a visible change to Home, Budget, Accounts, Calendar, Insights, Investments, a trip, or the lock screen. Capture at 390×838 @2x (phone) and 1280×800 @1.5x (desktop), in both `es` and `en`. Hide bill banners except on Calendar, add demo investments and a demo trip with `window.__social.set`, and stub `navigator.credentials.get` so the lock screen shows "Unlock with Face ID" instead of "Checking…".
- Spanish is the text in the HTML; English lives in the `EN` table at the top of `site.js`. Add both when you add a line.
- There are four screenshot sets: `screens/es`, `screens/en`, `screens/es-dark`, `screens/en-dark`. Retake all four together so light and dark show the same data (set the app's `settings.theme` to `dark` for the dark ones).
- GitHub Pages lets browsers cache files for about 10 minutes. `index.html` loads `site.css?v=…` and `site.js?v=…`: change that `v` value whenever you edit either file, or returning visitors can get the new page with the old styles and script.
- Colours in `site.css` are tokens with a light block on `:root` and a dark block on `:root[data-theme="dark"]`. Don't add a fixed colour; add a token to both blocks.

## App texture and rolling number

- The texture files live in `app/public/tex/` and are referenced as `url("/tex/…")` in `styles.css`. Vite rewrites them to `../tex/…` from `assets/`, which works under the GitHub Pages sub-path (checked by serving `dist/` under `/Rodro2426FinanceApp.github.io/`). Keep the leading `/`.
- `.shell` and `.page` get the textured `--ground` with `!important`, because full pages set `background: var(--page)` inline.
- The safe-to-spend amount is drawn by `RollingMoney`: each digit is a column of 0–9, so `innerText` of the card reads oddly (the real value is in a visually hidden span for screen readers). Scripts that read the amount should read that hidden span, or `fmt()` the number themselves.
- `closeSheet` waits 220ms; the `.closing` sheet animation is also 220ms. Change them together.
- **Full pages slide in and out from `ui/swipe.ts`** (`pageIn`, `popAt`), not from CSS: the screen underneath moves with them, like in Apple's apps (the owner asked for it on 2026-12-28, instead of the page shrinking away). It finds the screen underneath by its place inside `.main`, so a page opened from another page must keep that one drawn below it (see `Pages.tsx`), or the tab shows for a moment. A back button that only goes to the step before passes `step`.
- A sheet on its way out carries `data-going` (set by `closeSheet` and by the drag in `Sheet.tsx`). `lib/native.ts` reads it to bring Apple's bar back while the sheet is still leaving.
- Sheets follow a finger from anywhere when their content is at the top. Something inside a sheet with its own up-and-down drag needs `touch-action: none` or `data-noswipe`, or pulling it closes the sheet.

## Swipe rows and the held number

- Transaction rows in Recent, the pocket card, the account card, search, the calendar day and a category are wrapped in `ui/SwipeRow.tsx` (swipe left for Edit / Delete). Delete goes through `deleteTxn` in `sheets/EditTxn.tsx`, the same function the edit sheet uses, so balances and income splits are undone the same way. Interest rows can't be swiped. Rows carry `data-noswipe`, so the tab swipe in `ui/swipe.ts` ignores them.
- `useSettled` (in `ui/RollingMoney.tsx`) holds the safe-to-spend number and bar while any sheet is open and for 420ms after it closes, so the roll plays where the person can see it. Call it once per number (not with an array: a new array every render loops).
- **No restart after a light/dark change (since 2026-12-02).** The app used to save, show the loading screen and reload ~0.9 s after a colour change in Profile (`restartSoon`, removed) so the iPhone status bar would come back cobalt. The owner didn't want that, and the real cause was the root's colour scheme changing (next points). `restartApp` / `returnAfterRestart` in `lib/restart.ts` are kept but nothing calls `restartApp` now.
- **The iPhone status bar can't follow changes while the app runs.** iOS reads `theme-color` around start-up only, so dimming it behind sheets (tried Nov 2026) did nothing on the phone and was removed; `dimmed()` in `lib/bg.ts` is left unused.
- **Anything fixed that covers the top must have the band as its `background-color` (2026-12-28).** iOS 26 paints the status bar with that colour (not the gradient drawn on it) and may keep it after the layer is gone: the loading screen's page colour stayed over Home on the first open. Use `var(--veil-bg)`, or a gradient over `var(--status)` like the lock screen.
- **Home's top band and the status bar (2026-11-30):** iOS paints the status bar area with the page's own background (`html, body` use `--status`), read when the app starts. `index.html` picks one of 6 colours (green/yellow/red × light/dark, same as `--band-*`) from `localStorage['pockets-band']`. On start-up, before React mounts (and before Face ID), `fixBandOnStart` in `lib/band.ts` works out the pinned safe-to-spend card's colour (`homeBand`); if it differs from the one the page started with, it saves it and reloads once (guarded for 60 s so it never loops). `restartApp` saves it too, so a light/dark or "Top of Home" change comes back right. In a Safari tab the bar follows live (`setTopBand`). A colour change mid-session reaches the bar at the next start. Don't name a global `var` in `index.html` `top`: it's `window.top`.

## Desktop layout ("Tu semana")

- Desktop is `useDesk()` (≥1024px wide and ≥560px tall). Home has its own desktop branch in `screens/Home.tsx` (`if (desk)`); other tabs reuse their phone components inside the 1000px column. Hidden blocks from Edit layout are respected on desktop Home; the order is not.
- Desktop-only restyling of shared components goes through small class hooks with `.desk` rules in `styles.css` (`.sec-link`, `.d-ink`, `.tagline`, `.hubs`, `.inv-stat`, `.inv-add`, `.phone-only`), so the phone keeps its look.
- `scripts/es-gaps.cjs` takes `--size=desktop` to check the desktop layout in Spanish.

## The website is the front door (smart main address)

- `app/src/lib/handoff.ts`: when the app finds no saved data, it sends the browser to `site/` instead of showing its own welcome, except for the installed Home Screen app (standalone), automated browsers (`navigator.webdriver`, so Playwright scripts still start on the app's welcome), links with `?app`, and a fresh hand-off note.
- The website's sign-in panel (`site/site.js`) loads Firebase 11.10.0 from gstatic, the same project and version as the app, so signing in on the site signs the app in too (same origin). It then writes `localStorage["pockets-handoff"] = { kind: 'signedin' | 'sample' | 'welcome', created, name, at }` and opens `../`; the app's Welcome reads it once (10-minute limit) and brings back the cloud data, starts the tour, or loads sample data. Nothing personal goes in the URL. Keep the Firebase version in `site.js` in step with `app/package.json`.
- To install on iPhone the person must be on the app, not the website: the site's install box shows the address with `?app`.
- **iPhone Safari always gets the website** from the main address, even with Pockets data saved in Safari (`iPhoneSafariFrontDoor` in `lib/handoff.ts`). There, the site's Start free and Sign in open the app's install guide (`../?app&install=1`) instead of signing in, because the Home Screen app has its own storage and people had to sign in twice. The account is made in the installed app.
- To see the website's redirect in Playwright, add an init script that makes `navigator.webdriver` false.
- **Logo in dark mode:** the logo is an `<img>` file, so it can't change colour by itself. CSS swaps it with `content: url(pockets-mark-dark.svg)` on dark screens (`styles.css`, `site.css`). Brand screens inside `.force-light` keep the teal one. Places that sit on teal (the site's close, footer and phone back) always use the light file.
- **Red is a warning, not the brand.** After the rebrand `--color-accent` (red) still marks danger: overspent, remove/delete/log out, unread, errors. Main buttons use `--action` (lime) with `--action-ink` text, links use `--brand`. Don't put white text on lime: it fails contrast.
- **The wordmark is written "Pockets" in code** and turned into POCKETS by CSS (`.wordmark`, `.brand`, `.brand-reveal`), so screen readers and the Spanish dictionary still see the normal word.
- **The website's app pictures** (`site/screens/{es,en,es-dark,en-dark}/{home,budget,accounts,calendar,insights,social,desktop}.jpg`, named in `data-shot`) are screenshots of the real app, taken at 393×852 with the tab bar and banners hidden (the page draws its own phone frame and status bar). Retake them after a visible app change, with pop-up banners dismissed. Use an iPhone user agent (or the lock screen says "Touch ID"), and make the stubbed `navigator.credentials.get` reject (a never-ending promise leaves it on "Checking…"). The welcome link is now "More options" / "Más opciones".
- **Logos that rotate:** the setup logo and the tutorial intro used to spin, which only worked for the round flower. The p must never rotate.
- `lib/reminders.test.ts` "on the day, at 8:00" fails depending on today's date (it failed on 15 Nov 2026 before the rebrand too).
- **Arriving from the website:** `Welcome.tsx` reads the website's note once per page load (`pendingHandoff`, outside React) and, while it finishes the sign-in or sample data, shows only a loading screen (logo + "Bringing back your data…"). Never render the welcome page during that wait: it flashes the old welcome before the account opens.
  After the data is in, `ui/ArrivalVeil.tsx` keeps the same loading screen over the app (at least 0.6s, until fonts, photos and the first sync are done, at most 3s) and fades it out, so photos popping in and banners sliding in aren't seen. Welcome calls `holdVeil()` when it starts and `dropVeil()` if it gives up.
  The same veil covers every normal app open with saved data (`holdOnOpen()` in `main.tsx`, logo only): it waits for `firstSync` in `cloud.ts` (signed out, or the first sync after sign-in is done), so the computer doesn't show old data and then swap it for the cloud copy.
  The loading screen is drawn on `document.body` (a portal) with `position: fixed`: inside the app, the computer's toast rule `.desk > [role=status]` squeezed it into the bottom-right corner.

- **Status bar hint:** `<meta name="color-scheme">` in `app/index.html` is always `dark`, never changed by the app. But a CSS `color-scheme` on `:root` wins over that meta, and iOS repaints the status bar (plain white or black) whenever the root's scheme changes, until the app is opened again. So in the home-screen app (`@media (display-mode: standalone)` in `styles.css`) the root is always `dark`, and the app's light/dark for controls lives on `body`. The first fix (2026-12-01) only pinned the meta and still let `:root` switch, so the bar still went white/black. Playwright can't emulate `display-mode: standalone`; to test, switch that media rule to `all` through the CSSOM.

- **Never add a bare `Pockets|…` line to `ES_WORDS`** (2026-12-01). Translation matches whole text nodes, and the wordmark's text is "Pockets" (uppercased by CSS), so it became "BOLSILLOS" on the computer's top bar. Use a longer English label (Settings says "With pockets").

- **An absolutely positioned element whose inline style mentions `var(--surface)` gets a solid white background** (2026-12-02). `styles.css` turns floating surface cards solid with `[style*="var(--surface)"][style*="position: absolute"]`, and that also matches a dot whose *box-shadow* uses `var(--surface)`. Use `var(--surface-solid)` in shadows or rings on floating bits (the net worth end dot in `ui/HomeBoxes.tsx`).

## Setup remembers its answers on the phone (`pockets-setup-kept`)
Each setup step keeps what it had on screen, and which accounts, cards and salary bills it saved, in `localStorage` under `pockets-setup-kept` (`useKept` / `keep` in `screens/Setup.tsx`). Saving a step again updates those same items, removes the ones taken out and adds the new ones. It has to survive a reload: the app reloads itself after an update, and with the memory only in RAM, going back and picking the same banks again created them twice (2026-12-07). It is cleared when the setup opens at the welcome (a new setup), on Start over, and when the setup finishes.
- **The viewport tag changes on iPhones with bigger text.** `lib/textSize.ts` rewrites it with a narrower `width` and a matching scale instead of changing font sizes. If something looks huge on one phone only, check its text size in Settings first.
- **Every style sheet reaches the whole app, also the ones loaded later.** `plus.css` gave `.chat` a full-screen look and the shortcut's and Apple Pay's questions, also `.chat`, floated over their own sheet once it was loaded (2026-12-31). Theirs is `.chat-log` now, and `ui/styles.test.ts` fails when two sheets style the same class on its own. It doesn't see selectors like `.rows > div`.

- **Spinning something drawn in SVG (2027-01-01, the Investments wheel).** Turning a `<g>` inside an `<svg>` redraws the whole picture on every frame, and `requestAnimationFrame` runs at 60 a second in an iPhone web view. So the wheel's `<div>` is turned instead (`will-change: transform`), by `element.animate()` with every frame worked out first (`track` in `ui/wheel.ts`): that one runs at the screen's own speed. Don't move the turn back into the SVG.
- **A CDT added in the setup that already paid interest (2027-01-01).** Its past payments are in the balance the person just typed, so `pastPayouts` marks them as paid; without it `runCdts` added them all again the next time the app opened.
