# Progress

Last updated: 2026-11-08. Everything in "Done" is deployed to GitHub Pages.

## Done

- **Week check in Insights; bills in Calendar (2026-12-03).** "How this week is going" (`ui/DaySummary.tsx`) left Calendar's day and is an Insights block (id `weekcheck`, after Categories and reports) with its own date box: any day up to today shows its week (a future day snaps back to today). Insights' Bills and subscriptions block is gone; Calendar's "Every month" list now gives each bill and subscription you pay this month's status from `billRows` (Paid, Overdue, Today, Tomorrow, coloured) and the paid tick (`applyOccurrence` / `undoOccurrence`). `SectionHead` keeps its right-hand text on one line.
- **Amount keypad (2026-12-03, option C of `mocks/editar-numeros/`).** The pocket amount, the monthly income and the vacation budget open their own keypad when tapped (`ui/AmountPad.tsx`, like sending money with Apple Cash): the number large, what it was struck through with the difference, +500/+1.000/+5.000 (or +1/+5/+10 with cents), "As it was", 000 key (a decimal key with cents), Cancel changes nothing, Done saves; a computer keyboard works too, and on a computer it opens as a centred dialog. In Budget, a pocket tile's amount is no longer typed in place: tapping it opens the pocket window.
- **Vacation pause; pocket tiles (2026-12-03).** A running vacation can be paused (`vacation.paused`: Home and Budget go back to pockets) and resumed; the paused days are kept in `vacation.pauses` so what you spent then isn't taken from the vacation budget (a same-day pause keeps nothing aside). Pocket tiles on Home and in Budget keep the pocket's color in light mode; in dark mode they're the plain card with the color only on the icon and the ring in the action blue (`.pk-tile` in styles.css). In Budget, tapping anywhere on a pocket tile opens its settings; the on/off switch and the amount keep their own taps. Editing a pocket, "Fills up" offers only every 15 days or every month (older weekly pockets stay weekly until one is picked; Day · Week · Month below is only how it's typed). Every money slider moves 500 at a time in pesos and 0.50 in dollars or euros (`sliderStep`); rearranging pockets steps in the unit shown (a day, a week…).
- **Pocket window in two money steps; vacation polish (2026-12-03, `mocks/bolsillo-dos-pasos/`).** Step 3 "Normally, each month" works from the typed monthly income (`monthSummary.base`): the slider stops at what your income leaves free, the box shows the other pockets' normal month (`monthPlanOf` without a partial first period), this one and "You'd save each month", and "Rearrange my pockets" changes the others from now on (`withMonthPlan`). Step 4 "This {month}" works from today minus what you owe (`monthRoom` on the data with those changes): a new pocket started partway gets the days left, the full amount or $0 until the next period (`start.amt` 0); "The rest of {month}" says what's left to save this month or "This month you're short" (then "Create anyway"); rearranging there changes only this month (`applyRestOfMonth`, after the regular change). An unpaid bill tied to the pocket counts it at least at the bill (`tiedBills`). Editing shows both parts stacked. Vacation mode starts at what's left for the month after debts, the slider shows "You'd save", and a trip can be planned in another currency (rate from TRM/er-api, editable; `vacation.cur`/`rate`, `amt` stays in pesos); Home shows "≈ €X" under the number (`fmtIn`).
- **Pocket window counts your debts; pay rhythm; one carry-over switch (2026-12-03).** Step 3 opens with "Available until {date}" (what you have minus what you owe: `monthRoom` in `lib/free.ts`, the lines of "{Month} with your pockets" that are on), then the amount (Day · Week · Month, or Day · Week · Quincena for a quincena pocket; `perWeek` like `perDay` only reopens the form), and "The rest of {month}": what other pockets still have, this one (`pocketToSpend` on a draft) and what's left to save. Rearranging other pockets shows each one in the unit you're on and changes only the rest of this month (`applyRestOfMonth`, like the month plan); a pocket counted at a tied bill can't be lowered. Step 2 asks how often you get paid (quincena or month; defaults from the salary). Colours sit under "More icons, emoji, photo or color". Carry over is one switch for all pockets (`settings.carryAll`; until first used it starts as the pocket is), and with it a period's leftover stays in the pocket, so the month's leftover counts it. Month plan: the debt slider snaps onto the total debt. "Where it went" moved from Budget to Insights.
- **Pocket window keeps you within your money (2026-12-03, option A of `mocks/limite-bolsillo/`, savings line as in C).** In step 3 (and when editing), the amount slider stops at the money your other pockets leave free ("Up to $X a day with your free money"); a box shows your month's income as a bar (other pockets, this one, savings) with $ and %, "Rearrange my pockets" opens the other pockets' sliders (they can only use what's free) and saving applies them as their regular budget (`withMonthPlan` in `lib/derive.ts`: amount and any partial first period scale by the same factor), and "Left for you to save" sits at the bottom (red when typed over). Income splits and this month's changes count as taken (`monthSummary.plan` minus the pockets' `monthPlanOf`).
- **New/edit pocket redesigned (2026-12-03, option A of `mocks/ventana-bolsillo/`).** A new pocket is 4 steps with Back on each: name and icon (12 icons, "More icons, emoji or photo" opens the rest), how often it fills up (three cards), how much (per day × its days, per week/quincena or per month, big number plus slider, the spending days and the sum), then a preview with "Change anything?" rows that jump back and "Create pocket". Editing shows the same parts on one screen under a live preview; carry over and colour sit in More options. Typed per day sets `perDay` (the form reopens that way); `weeklyStr` is still per period, and reopening without changes keeps it exactly. Per day for a quincena or month counts the days of the period it's saved in (a noted shortcut, like per month).
- **New month plan: new pocket, slider limit, blue top (2026-12-02).** The last step has "+ New pocket" (opens Edit pocket above the plan: sheets sit at z 95 while `ui.monthChange` is set); the new pocket joins with what it has for the rest of the month, so leaving its slider alone changes nothing. Sliders stop where the money runs out ("Unlock limit" lets you go over; shrinking always works). Only pockets that are on are listed; one switched off or deleted mid-plan leaves it with its money. Every slide starts from the cobalt of the iPhone status bar and fades into its own colour (option B of `mocks/plan-cabecera/`), since iOS keeps that bar cobalt.
- **Budget's pockets block redesigned (2026-12-02, option B of `mocks/bloque-bolsillos/`).** "Your pockets" with the All pockets switch; a summary card ("{Month} in pockets: $X of $income", a bar in each pocket's colour plus the grey not-in-a-pocket part, "Not in a pocket" or a red "Over your income by", and the big "New month plan" button, which left the income box); each pocket as a tile (icon and name open Edit pocket, switch, the amount typed in place, how often it refills, dim and "Off" when off); a dashed "Add pocket" tile (keeps `data-tour="add-pocket"`); "Manage" and "Vacation" (with "Until …"/"Starts …" under it). Sums come from `monthSummary` (`plan`, `income`, `planGap`).
- **New month plan counts what people owe you (2026-12-02).** In the plan opened from Budget (any day), when you have debts and someone owes you, a slide after "Your debts" ("To collect · People owe you $X", each person with their pay-back date) lets you tick which ones to count (none ticked at first; the button reads "Count $X" or "Don't count any"). What you tick is added to the money you have for "Shall we fit your pockets to your debts?" (pockets shrink less) and for the sliders ("You have $X, counting what people owe you"); nothing about those debts is saved (`owedToYou` in `lib/monthChange.ts`, `MonthChange.tsx`). The last slide now has the cobalt fade like the first.
- **Debts in the Excel "For AI" sheet (2026-12-02).** A "Debts with people (current)" section after the accounts: each open debt from Friends & trips → Debts (person, owes you / you owe, amount, paid back, still owed, date, pay back by, note) and the two totals, so an AI reading the file can redo the free-money math (`lib/aiSheet.ts`). Shared-trip balances are not in it.
- **Home's P button; one switch for all pockets (2026-12-02).** A small P (the logo's p with its gold coin) in the corner of Home's safe-to-spend card, left of Today / Week / Month (on desktop next to them): on, all three pages count the pockets; off (it dims), all three count all your money (`freeView`, `settings.homeAll`, `homeMode` in `lib/free.ts`), so the summary switches move them. It changes only Home (pockets keep working in Budget), "Your month in numbers" follows it, and it hides when no pocket is on or a vacation runs. (Earlier that day the Month page showed the cover result instead; the owner found Today/Week vs Month mixed two ideas, so the P replaced it.) Settings → How you budget is gone: Budget's pockets list starts with an "All pockets" switch that turns every pocket off (the app then counts the whole month) or back on, and each pocket keeps its own switch. Old data with `settings.noPockets` is turned into every pocket off when it loads (`normalize` in `store.ts`).
- **Pockets summary, income and card statements (2026-12-02).** Budget with pockets: under the pockets, "{Month} with your pockets" (`CoverBreakdown`, `coverView` in `lib/free.ts`) replaces the old Month plan block: what you have − what still goes out − what each pocket still spends this month = left over (or short, with Cover the shortfall); a bill tied to a pocket counts once (the bigger of the bill and the pocket's remainder). Both summaries now list income still to come this month (counted) and the next pay once it arrived (not counted until ticked), and split each card with a cutoff into this statement and the next one with their dates. The result is a solid cobalt block (red when short), and "Your month in numbers" is also a Home catalog box (`SummaryBox` in `ui/HomeBoxes.tsx`). Groups open by animating their measured height (WAAPI, 320/220 ms); their lines stay built and memoized so a tap never rebuilds them (that first-frame rebuild was the stutter).

- **"Just the month" counts real money (2026-12-02).** Free = your accounts + what people owe you − your cards − this month's bills still to pay − what you owe (`freeView` in `lib/free.ts`), instead of the month's income. Budget's summary (`ui/FreeCard.tsx`) reads like a sum: "What you have" and "What still goes out" with their totals, a heavy rule, then the free amount; both groups start folded (title, big total, what's inside in words, an arrow); open, every account, person who owes you, card (with its pay-by day), bill still to pay (with its due day) and debt is its own line with a round tick to leave it out and try a scenario (`settings.freeOff` by `acct:`/`bill:`/`debt:` key, also changes Home), with "Count everything again".

- **Home catalog and Recent by day (2026-12-02).** Edit layout on Home opens "Your Home" (`screens/HomeCatalog.tsx`, page `homeCatalog`): what's on Home (move up/down, remove) and a catalog in three groups with a live preview of each box and Add. 13 optional boxes in `ui/HomeBoxes.tsx` (At this pace, Spending by category as a donut, Last 7 days, Compared with before, By tag, Net worth, Your accounts, Credit cards, Investments, In and out, Savings goals, Bills and subscriptions, Streak), numbers in `lib/homeBoxes.ts`. They start hidden (`arrange(…, extras)` in `ui/Blocks.tsx`) and live in `settings.layouts.home` like the other blocks; on the computer they show two by two under Home. Icons are ours (new UI icons in `ui/PocketIcons.tsx`), the donut is `Donut` in `ui/charts.tsx`. Recent groups by day (Today, Yesterday, date) with "Load another day".

- **Without pockets, pockets on/off, vacation mode (2026-12-01).** Each pocket has an on/off switch in Budget (`Pocket.off`); an off pocket keeps its history but is left out of Home, safe to spend, the month plan, income splits, the month change and budget alerts (`livePockets` / `liveStats` in `derive.ts`). The old instant ✕ on that row is gone (Delete pocket is in Edit pocket). With no pocket on (since 2026-12-02 there is an "All pockets" switch instead of the old Settings → How you budget), Home shows what's free this month: income − this month's bills − spending (`freeView` in `lib/free.ts`), with Today / Week / Month: Today = what's left ÷ days left, Week = what was left on Monday × the week's days ÷ days left from Monday (spend less and later weeks grow); Budget shows the breakdown and spending by category. Budget → Vacation mode (`settings.vacation`: budget, from, until) does the same for those dates; pockets come back on their own the day after. Mock: `mocks/modo-mes/`.

- **New month plan (2026-11-30).** A story-style flow (`screens/MonthChange.tsx`, logic in `lib/monthChange.ts`): last month's recap → this month's income (keypad, optional "new normal") → change pockets? → what's due this month (card statements + money owed) → pockets with sliders showing per day and per week. Opens on its own once in the first 10 days of a month, with the calendar flip, for people who used the app last month; any day from Budget → "New month plan": no calendar, money to date instead of income, all debts, a "fit my pockets" question, and what's left of the month. Each slider has an arrow to type the amount per month, week or day. Mock videos in `mocks/videos/6-8*`.

- **Weeks cut on the 1st (2026-11-27):** a week that crosses into a new month is split in two, each month pays only its own days, and month plans are exact (≈ weekly × days ÷ 7). Labels read "Week 5 (23–29)". See decisions.md.

- **Rebrand "Cien mil" (Nov 2026):** colours from the $100.000 bill (teal brand, lime action button, lavender second colour, red kept for warnings), Plus Jakarta Sans everywhere, the rosette logo and new app icons, and the wordmark in capitals (POCKETS). Applied to the app, the website, its textures and its app pictures. Spec in `DESIGN.md` (Overview note).

- **Custom reminders and notification center (2026-11-12):** Calendar → Reminders lets you create your own reminders (title, message, time, weekdays; one tap for "Add today's expenses" every night at 9:00). They go to the lock screen with the other reminders (two weeks ahead, re-sent when the app opens) and into the in-app notification center when their time comes; tapping opens New expense (`lib/customReminders.ts`, `sheets/ReminderSheet.tsx`, link `#add`). Calendar → Notification center shows the latest four with a See all.
- **Shared debts with friends (2026-11-12):** a debt with a Pockets friend is sent as a request (`debts/{id}` in Firestore); they accept or decline, and then changes and payments sync both ways (`lib/debtShare.ts`, `syncDebts` in `lib/social.ts`). Accounts stay private and a friend's change never moves your balances. The updated `docs/firestore.rules` (also tying friend requests and DMs to their two people) was published by the owner on 2026-11-12. Confirmed working between two real phones on 2026-11-12.
**Core budget**
- Monthly income split into pockets, with Home showing what's safe to spend today, this week and this month.
- Spending days per pocket, with a daily allowance.
- Moving leftovers (pocket → pocket, pocket → goal, or "cover the shortfall"). Moves can be edited or undone.
- Extra income can be split into pockets for this week or for the rest of the month. These splits are linked to the income they came from, and a review sheet catches mismatches.
- **Per-pocket period:** every week, or every 15 days (1–15 / 16–end).
- **Week view of 15-day pockets:** "Safe to spend this week" on Home and the weekly rows in Reports count only a 15-day pocket's share of the Mon–Sun week (`weekShare` in `derive.ts`, `budgetWeeks` in `reports.ts`). Move leftover: tap a pocket or goal's name to send it the whole leftover.
- **Guided tour (2026-11-16):** Profile → App tutorial opens `screens/GuidedTour.tsx` (`ui.guide`): a look-only tour over the real screen, no practice copy. A spotlight (a big box-shadow, no blur, smooth on the iPhone) glides between `data-tour` targets with a turning mint/lavender edge (`.guided-ring`), and a small glass card opens out of a pill beside it (full width on the phone, 340px next to the target on a computer). Stops whose target isn't on screen are skipped. The old practice-copy tour (`Tour.tsx`) stays only for Welcome's "Quick tour". Mocks: `mocks/tour-motion`, `mocks/tour-desk`.
- **Apple Pay tutorial video (2026-11-16):** `app/public/tutorial/applepay-en.mp4` (+ `.jpg` still), English only for now; opened full screen by `ui/TutorialVideo.tsx` from the setup's Apple Pay step and Profile → Apple Pay purchases. It is built from the owner's screen recordings with HyperFrames in `mocks/applepay-tutorial/` (not shipped; `python3 build.py`, then `npx hyperframes render`, then shrink to 720×1280 with ffmpeg). It shows the owner's real balances by the owner's choice. **To do:** a Spanish version.
- **First-time setup (2026-11-16):** new accounts and "Start from scratch" open `screens/Setup.tsx` (`ui.setup`) instead of the practice tour: one question at a time (accounts with bank logos or your own bank, credit card, income monthly or quincena, pockets suggested from income or your own, fixed bills or your own, Apple Pay on a signed-in iPhone, done). Each step saves as you go; Skip on every step; no Back (a step adds data, so going back would add it twice). Motion follows the approved mock in `mocks/welcome-motion/` (not shipped): pill ↔ card with `clip-path` on the outline and the glass using the same shapes (WAAPI, both ends explicit), 1.2 s / 1.15 s. Logic and tests: `lib/setup.ts`. The automatic salary starts the day after setup, so it isn't added on top of a balance typed on payday. The current step is saved in `settings.setupStep`, so closing the app mid-setup reopens it there. Profile → "Start over with the setup" erases the data (after a warning) and runs it again. Bank logos sit whole in rounded tiles; a bank typed by hand can get a photo or its website's logo. Motion was sped up (0.85 s / 0.8 s) and text fades no longer blur (blur stuttered on the iPhone). The Apple Pay step asks "Did the Shortcut get added?" after opening it, and says to tap Done if a blank page shows on return.
- **Apple Pay: categories and a shared Shortcut (2026-11-16):** the Apple Pay screen pins up to 8 categories (`settings.quickAdd.pins`, else the last 6 used) that the Shortcut offers after the pocket; names go out as the person sees them (Spanish built-ins) and are matched back on import. The Worker's menu now also returns `askPocket` / `askCat` list titles in the person's language, so one shared Shortcut works for everyone. The shared "Pockets Apple Pay" shortcut is live (`SHORTCUT_LINK`, checked: no key inside, one import question). A shortcut can't receive Apple Pay's Transaction type, so each person's automation packs amount, merchant and card into a Dictionary and runs the shortcut with it. **Waiting on the owner:** a real payment through the shared shortcut; its Receive list lacks Dictionaries, so if the amount arrives empty, turn Dictionaries on and share a new link.
- **Apple Pay purchases (Shortcut inbox):** Profile → Apple Pay purchases creates a private key (`settings.quickAdd`). An iPhone "Transaction" automation reads the pocket list (`GET /q/<key>/menu` on the Worker), asks for the pocket and posts amount, store and card (`POST /q/<key>/add`). Pockets collects them on open (`lib/quickadd.ts`, `lib/quickaddSync.ts`): the card picks the account (linked in the screen, or by name), the store gets its last category, and other currencies are refused by the Worker. **Waiting on the owner:** a real payment. Worker redeployed and the automation built and tested with ▶ on 2026-11-16 (English iPhone: the variable is "Selected Item", and Shortcut Input needs Type → Transaction to show Merchant). The Spanish names of the Shortcuts actions are unverified.
- **Phone swipes:** the screen follows your finger. Swipe from the left edge to slide the page or sheet away and go back; swipe left or right on a main tab and the next tab slides in; drag along the tab bar and a highlight follows your finger, letting go opens that tab.
- **Insights redesign:** the tab shows Spent this month, two cards (Categories, Reports), Bills and Tags with the first 3 and "See all", This week vs last week, and the savings tip. **Categories hub** (`screens/Categories.tsx`, page `categories`): the filterable category table plus "Your categories" to create categories, add or remove subcategories, and delete categories (deleting only removes it from the list; old expenses keep it). Open a category to rename it (a name that already exists merges the two), rename subcategories, and tick its transactions to move them to another category or subcategory (`lib/categories.ts`). Income categories are editable there too (`Data.incCats`, missing = `INCOME_CATS`); charts still show a deleted one while incomes use it. **Reports page** (page `reports`) lists the 13 charts; back from a chart returns there.
- **Carry over:** a per-pocket switch (Edit pocket) carries what's left, or overspent, into the next week or quincena, across month ends too (`Pocket.carry`, `carryInto` in `derive.ts`). Move leftover also has a one-time "Next week" / "Next quincena" destination (`Move.next`, `NEXT` in `plan.ts`). Move leftover and New income have tap-to-send-all and percent sliders.
- **Starting partway through a period:** a new pocket created mid-week or mid-quincena gets a first-period amount, suggested from the days left. The owner can edit it or pick the full amount. The next period gets the real budget.
- **Covering an over-budget pocket:** when a pocket is over, its "Move leftover" button becomes "Cover it": take money from other pockets that still have some left (a suggestion fills in the biggest first). It's a transfer for this period only, shown under Moves and undoable there.
- Savings goals.

**Transactions**
- Add expense or income, then edit or delete it.
- Category picker: search, the last 3 used, and create. Subcategories can be added.
- Split one purchase across several categories. Each part is its own expense sharing a `split` id, and the account is charged once.
- Tags, and search.

**Accounts**
- Bank, savings and cash accounts, plus credit cards.
- Photos and colors: 12 hues, any color code, or a full palette.
- Card design photos, with a card-shaped cropper that snaps to center.
- Interest (% E.A.) added daily.
- Card payments.
- **Adjust balance:** on any account, type the real balance and the difference is saved as a transaction dated today: missing money is an expense (in a pocket you pick, or none), extra money is an income (optionally shared into pockets). Cards go the other way. "Only fix the number" still exists in Edit.
- **Card billing cycle:** each card has a cutoff day (fecha de corte) and a pay-by day. The **minimum payment is worked out from the dates of the logged purchases**: what was bought up to the last cutoff, minus payments since. Purchases after the cutoff wait for the next cycle. The card screen shows it; Pay card offers Minimum payment / Everything; scheduled card payments pay the minimum (so nothing is charged when nothing was bought last cycle) or a fixed amount. Due reminders are skipped when nothing is due.
- **"This isn't mine"** switch: the account is left out of net worth, and what's paid with it doesn't count as the owner's spending.

**Scheduled items**
- Income, bills, subscriptions and card payments that repeat monthly.
- They can run automatically or just be reminders, and can be in USD (converted with the TRM).
- "Not paid by me" option.
- Logos for each item.
- A per-item time for the day-before and on-the-day reminders.

**Notifications**
- In-app bell.
- **Lock-screen push** through the Cloudflare Worker: friends' messages and expenses (worded like a messaging app), and scheduled reminders. The owner confirmed on the phone (Nov 2026) that the cron runs every 5 minutes and reminders arrive.
- A check panel in Profile: status, "Send a test", "Send reminders now".

**Insights**
- Category table, by pocket, by tag, and bills.
- Categories page has an Expenses / Income switch: each side has its own "By category" table (period, filters, totals, %, transactions) and its own list to add, rename, merge, move and delete. Incomes have no subcategories.
- Reports: compare categories, net worth over time, balances, cashflow, budgets, pie charts.
- Excel export, including a "For AI" sheet.

**Investments**
- Stocks with live Finnhub prices (built-in key).
- CDTs, with popular Colombian bank presets.
- Investment funds.
- Returns simulator.
- Custom asset and debt groups that can count in net worth.

**Debts with one person** (Friends & trips → Debts; works without an account)
- "Someone owes me" (lent, or paid for them) and "I owe someone", with a person (optionally a friend), amount, account, date and pay-back date.
- Partial or full paybacks into any account; edit and delete undo the account changes.
- Never counted as spending or income. Shows in the account's history.
- Net worth: what you owe always counts; the "Include what people owe you" switch sits in Accounts → Net worth, next to Include investments.
- Pockets: money owed to you counts if it comes back before you need it (the card's due date when lent with a card, else the end of the month); what you owe counts if due this month. "Adjust my pockets" opens Cover the shortfall.
- Friends & trips page redesigned: money summary on top, then Debts / Trips / Friends tabs, each with a one-line purpose. Friends show what they owe you and have a "Debt" button. Home has a "Friends & trips" block.
- Friends & trips, people first (2026-11-17): no tabs. Totals, friend and debt requests, a row of trip cards, then one list of people where each person shows one number (open debts plus their part of each trip's settle-up, `lib/people.ts`). Tapping a person opens `person:<key>` with their debts, trips, Message and Add a debt. The + button opens "What happened?" (lent, borrowed, split a trip, add a friend). Not built from the mock: a "Remind" button.

**Social** (needs a Firebase account)
- Friends by email (verified emails only).
- Shared trips with settle-up in the fewest payments.
- People can be added to existing trips, guests can be linked to accounts, and past expenses can be split again.
- Trip chat and direct messages, with photos (thumbnail plus full size) and GIFs (built-in GIPHY key).
- Friends' profile pictures.

**Account and safety**
- Firebase sign-in (email or Google) with cloud sync, including a conflict chooser.
- Log out, which clears the device.
- Backup and restore to a file, with a monthly backup reminder.
- Face ID lock: a passkey, with the Pockets password or Google as fallback, and a lock delay. All three were checked by the owner on the real phone (Nov 2026).
- Eye toggle to hide amounts, including in input boxes.

**Look and feel**
- Dark mode, custom background color, and a status bar that follows the theme.
- Edit layout: blocks can be reordered or hidden on each main page.
- Foldable sections in Accounts.
- Desktop website: sidebar layout at ≥1024px wide, plus a landing page and sign-in.
- iPhone install guide, practice tour, and automatic reload when a new version is deployed.
- **Spanish** (Profile → Language, or the switch on the welcome screen).
- Photos are drawn as `<img>` (fixes logos that didn't refresh until a restart).

**The website is the main page** (Nov 2026)
- New visitors to the main address see the marketing website; people already using Pockets in that browser, and the Home Screen app, open straight into the app.
- The website has a sign-in panel in its own design (sign in, create account, Google, forgot password, try sample data, more ways to start). After signing in it hands over to the app, which brings back the data.

**Desktop redesign, "Tu semana"** (Nov 2026)
- On a computer the app has a top bar instead of the sidebar, one 1000px reading column for every tab, a Home that reads like the week's report (verdict sentence, engraved safe panel with Hoy/Semana/Mes, figures line, pocket lines, Próximamente | Recientes, Amigos y viajes), and sheets that open as a panel on the right. ⌘K opens search. The phone layout is unchanged.
- Sample data is created with Spanish pocket names when the app is in Spanish; transaction details no longer repeat category and pocket, and recent weekdays show the day number.

**Bill texture and motion in the app** (Nov 2026)
- The website's "Billete Pockets" ground is behind the app's main screens and full pages, in light and dark; the safe-to-spend card is engraved like a banknote in its green, yellow or red ink.
- Motion pass with Emil Kowalski's rules: sheets open and close on the iOS drawer curve (close is now immediate), presses are firm (160ms, no bounce), tab switches are shorter, chips no longer animate every property, bars use clip-path instead of width.
- Swipe a transaction left (Recent, pocket, account, search, calendar, category) for Edit / Delete; delete asks once.
- The roll waits until the add/edit sheet has closed, so it's visible; income shows a + amount.
- "La plata se mueve": the safe-to-spend number rolls to its new value and the spent amount lifts off the card (`ui/RollingMoney.tsx`). The eye blurs amounts instead of swapping them.

**Marketing website** (`app/public/site/`, live at `/site/`)
- A static page (HTML, CSS, JS, no build step) that Vite copies into `dist/site/`. Spanish by default, with an ES/EN switch saved in localStorage `pockets-site-lang`.
- Built from the Pockets Launch Film: a 3D iPhone running the real app turns around between eight features while you scroll. Then: on your computer too, the little things, three install steps with a copy-link box, FAQ, and a navy close.
- Screens in `site/screens/{es,en}/` are real app screenshots with sample data (Sofía, plus demo investments and a Cartagena trip). `og.jpg` is the WhatsApp link preview. To retake them, see `docs/gotchas.md`.
- Design record: `PRODUCT.md`, `DESIGN.md`, and `.impeccable/` (the site's direction contract and detector settings).

## Waiting on the owner (not confirmed yet)

Nothing right now. Scheduled reminders and the Face ID lock were confirmed on the phone, and the Firestore rules are saved in `docs/firestore.rules` (Nov 2026).

## Next / ideas (not started)

- Known limits left by recent features:
  - The Excel "For AI" weekly table computes pocket budgets by hand: it ignores carry over and 15-day periods (it does count one-time next-week moves).
  - The Excel/"For AI" export is English only.
  - Friends' notifications are worded in the sender's language.
  - Sample-data pocket names show in Spanish on Home but in English in the Budget edit boxes (they're stored data).
- Add Spanish lines for any new text (the translator leaves unknown text in English).
- Possibly add a "not mine" note on the Home recent list for expenses paid with someone else's card.
