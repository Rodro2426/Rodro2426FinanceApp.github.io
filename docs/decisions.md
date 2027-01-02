# Decisions

Key choices, with the reason behind each one. Newest topics are near the end of each section.

## Platform and hosting

- **A PWA on GitHub Pages, not a native app.** It's free, installs from Safari to the home screen, and the same code serves the desktop website. `useDesk()` switches to the sidebar layout at `(min-width:1024px) and (min-height:560px)`.
- **Vite `base: './'`**, because the site lives under a sub-path on Pages.
- **New versions load automatically.** iPhone home-screen apps can keep old builds, so every build writes `version.json` (`vite.config.ts`). `update.ts` checks it on open and on returning to the foreground, then reloads with `?v=<id>`.
- **The service worker (`public/sw.js`) keeps a copy of the app's own files** (since 2026-12-22; before, it cached nothing). The app opens faster and works with no signal. Updates still can't get stuck: the page is always asked for first (the copy is only for no signal, or 4 seconds without an answer), `version.json` and the website are never copied, and files in `assets/` change name when they change. It never stores data, photos or messages.
- **Only the first screen loads first** (2026-12-22). Other tabs, sheets, pages and setup come in their own files 0.3 s later (`ui/later.tsx`); Firebase and React have files of their own, so an update doesn't download them again. Measured on a simulated mid-range phone: first open after an update 796 → 654 ms on 4G and 3.7 → 2.7 s on slow 3G; a normal open 249 → 135 ms.

## Data and sync

- **The phone is the source of truth.** All data is one `Data` object in IndexedDB, and the app works offline.
- **The cloud copy is a second copy.** It is stored in `users/{uid}`, split into chunks of 700k characters because Firestore has a 1 MiB document limit.
- **Conflicts are chosen by the user.** When both sides changed, the user picks which copy to keep (`CloudSheet`); nothing is merged automatically.
- **`firebase/firestore/lite`, with no realtime listeners.** It keeps the bundle small and stays within the free Spark plan. Social screens poll or refresh instead. The owner asked about battery: polling only runs while the app is open.
- **Nothing is saved during the welcome screen or the practice tour** (`persistOn` in `store.ts`). The tour runs on a practice copy, and the real data is restored afterwards.

## Money logic

- **Weeks are cut on the 1st (2026-11-27).** A weekly pocket's week is Monday to Sunday, but a week that crosses into a new month is split into two weeks, one in each month (`weekPart`/`weekParts` in `dates.ts`). Mon Nov 30 2026 is November's week 6 (1 day); Tue Dec 1–Sun Dec 6 is December's week 1. Before, the whole week belonged to the month of its Monday, so a month had 4 or 5 weeks and November paid 6 days that the December salary covers.
  - Each piece gets its share of the weekly amount by the pocket's spending days (`weekFraction`); the Monday piece is rounded and the other gets the rest, so the two always add up to exactly the weekly amount (`weekBase` in `derive.ts`).
  - A month's plan is the sum of its weeks: about weekly × days ÷ 7 (November 4.29 weeks, December 4.43, February 4). The Budget screen shows that number. Quincena and monthly pockets didn't change.
  - Labels say the days instead of "of N": "Week 5 (23–29)", "Week 6 (30)".
  - Moves count in the month of the day they were made (`m.day`; old moves fall back to `m.week`). Income spread over the weeks left, and "this month came in different" adjustments, are shared by days, so a 1-day week gets a day's worth.
- **Pocket budgets are amounts per period.** The field is still called `weeklyStr` for backward compatibility. With `period: 'half'`, the amount is per quincena.
- **Quincenas are calendar halves (1–15, 16–end), not rolling 15 days.** That matches how Colombians are paid. A pocket can be weekly or every 15 days, and the owner chose per pocket rather than app-wide.
- **A 15-day pocket's share of a week:** this week counts only the days in the current quincena (today's amount plus each remaining spending day's share, up to Sunday or the quincena end). The next quincena's money isn't counted until it starts, because the owner hasn't been paid yet. A quincena overspend shows fully. Past weeks in Reports split each quincena's budget by spending days, and the current week's row is the same number as Home.
- **Carry over is a running balance.** With the switch on, each period starts with its budget plus whatever the previous period ended with. Overspends carry too (the owner chose this), and it continues across month ends. It never changes the month income or the month plan; `monthStats` adds the carry that enters the month's first period. A one-time "next week" move is a move from the pocket to itself with `next: true`: −amt in the period it was made, +amt in the following one.
- **"Left to spend in pockets" only counts what is still ahead** (`pocketToSpend` in `plan.ts`): this period's leftover plus the periods still to come. A finished period's leftover is not promised any more (it is already in the accounts, so counting it again inflated the shortfall), and its overspend does not shrink later periods. With carry over on, past results already rolled into this period, so nothing is taken out. The Home "this month" card still uses `monthStats` (the whole month).
- **Moves (money between pockets and goals) never change account balances.**
  - Pocket → pocket only affects the current period; next period every pocket starts again from its own budget.
  - Moves match their period by `day`, the date the move was made. Old moves without it fall back to `week` (weekly pockets) or the Sunday of their week (15-day pockets).
- **Income split for the month** is spread over the remaining weeks. A 15-day pocket gets the weekly shares whose Sunday falls in its quincena, except the first share, which is anchored to the split day so "this week" money lands in the current quincena. This keeps month totals exact.
- **Mid-period start** is stored on the pocket as `start: { from, amt }`. It is a one-off override for that first period. `monthPlanOf` subtracts the difference only in that month.
- **Splitting one purchase across categories creates one expense per category**, sharing a `split` group id. Category reports then stay simple, and the account is charged once for the total.
- **"This isn't mine" (`Account.notMine`)** filters accounts out of net worth and the shortfall check. `myExpenses(d)` drops expenses paid with those accounts. Use `myExpenses` / `weekExpenses` / `monthExpenses`, not `d.expenses`, for anything that counts spending. The card itself still shows its full history and balance.
- **Custom colors are encoded in the hue number:** a hue ≥ 1,000,000 means the color `0xRRGGBB`. `tint`/`mid` return the hex, and `ink` picks readable text color by contrast. This kept the `hue: number` field without a data migration.

## Notifications

- **Cloudflare Worker for Web Push.** Sending pushes and running a schedule needs a server, and Firebase Cloud Functions need the paid Blaze plan; Cloudflare Workers (with cron and KV) are free at this size.
  - The Worker verifies the Firebase ID token itself, using Google's public keys.
  - It encrypts per RFC 8291 (aes128gcm) and signs VAPID with ES256 (RFC 8292).
  - Firebase and Cloudflare coexist: Firebase is for data and auth, Cloudflare only for push.
- **Subscriptions are stored in `profiles/{uid}.push`** as a map `deviceId → subscription`, so friends' apps can notify all of a person's devices.
- **Reminders are computed on the phone** (`reminders.ts`, the next 35 days) and uploaded to KV as `s:{uid}:{device}`, with metadata `{ next }`. The cron (every 5 minutes) only opens keys whose `next` is due, which keeps it within the KV free tier.
- **Default reminder times:** 09:00 the day before and 08:00 on the day, adjustable per scheduled item. Reminders are skipped for items whose time has already passed.

## Security and privacy

- **The Face ID lock is a WebAuthn platform passkey** (`lib/lock.ts`), because a web app can't call Face ID directly. It checks the "user verified" flag. It is a privacy lock and does not encrypt data. The config is stored in localStorage `pockets-lock` as `{ id, after }`.
- **Hiding amounts** uses localStorage `pockets-hide`. `fmt()` returns `$*****`, and MoneyInput shows stars until it's focused.
- **Only the Firebase config is bundled.** The Finnhub and GIPHY keys were taken out on 2026-12-31: their free plans aren't for a paid app. Whoever wants live prices adds their own Finnhub key in Investments → Prices.
- **No chat and no GIFs (2026-12-31).** The owner removed trip chat and direct messages to avoid costs that add nothing to the budget. Old messages stay in Firestore, and links to a chat from old notifications open the person or the trip.

## Spanish

- **A DOM translator instead of `t()` everywhere** (`lib/i18n.ts` + `lib/es.ts`). The app has about 1,800 English strings across 60 dense files, and wrapping each one was too invasive.
  - A MutationObserver swaps exact text, plus `placeholder`, `aria-label`, `title` and `alt`, using a dictionary.
  - `{0}` patterns handle dynamic sentences, and parts joined with `" · "` are translated one by one.
  - `confirm`/`alert` are wrapped.
  - Changing the language reloads the page.
- **What stays as typed:** user content marked `translate="no"` (chat messages, transaction notes).
- **Dates** use `dateLocale()`.
- **Code-level `getLang()` is used only where the DOM approach can't work:** single letters (weekday letters), the tab width, the Home "Bolsillos" heading (because "Pockets" is also the brand), and push reminder text via `tr()`.
- **Vocabulary:** Colombian Spanish with "tú". Pockets are "bolsillos" (as in Nequi), plus "arriendo", "cupo", "mecato". Money is always "plata", never "dinero"; a bill is a "gasto fijo" (it used to be servicio, factura and recibo, and "Servicios" is also a category); "CDT" has no plural s; "celular", not "teléfono". The brand stays "Pockets", masculine ("Pockets está cerrado").
- **The default language is English.** Spanish is opt-in in Profile or on the welcome screen.

## Debts

- **Debts are separate from trips.** Debts are between you and one person and live only in your own data, so they work without an account and the other person doesn't need Pockets. Trips are shared with a group in Firestore. A debt can link a friend (`Debt.friend` = uid) for the avatar and a Message button, but the friend doesn't see it.
- **Lending and borrowing are not spending or income.** They only move account balances (`lib/debts.ts`), so categories, pockets and cashflow stay honest. The spending is recorded when the money is actually used.
- **"Won't pay me back" turns what's left into your expense** (2027-01-01, `takeOnDebt` in `lib/debts.ts`). Deleting a debt undoes it as if it never happened; this closes it and counts it. The expense is on no account (`a: ''`), because the money already left when it was lent, and the debt gets a payment with `lost` = that expense's id. They go together: deleting the expense opens the debt again, lowering it leaves the rest owed, and deleting the debt takes the expense with it. The day is today (can be changed), so a past month's totals don't move by themselves. A friend with Pockets is told (the owner's choice, 2027-01-01): the shared copy gets a payment marked `off`, their debt closes as "Ana took it on", and they get a notification. It waits 7 seconds (`debtHold`), so Undo sends nothing. They never see which expense it became, and only the lender can mark it. Opening the debt again tells them too. If that friend pays after all, or lowers the amount, the expense shrinks by the same or goes away (`capLost`, `replaceDebts`), and it can never be more than what was owed.
- **A person's page shows each open debt whole** (`ui/DebtCard.tsx`), with its buttons, and a history below (beside it on a computer). The debt sheet shows the same card; the pencil edits.
- **"You have" is only the money in your own accounts** (2027-01-01, the owner's choice): never a card's limit or spending, investments, groups, a home, pay still to come or what people owe you. Net worth still counts what it counted (`NetWorth.others`), so it isn't always "have" less "owe"; What counts lists the rest. In the month's sum, pay to come and people who owe you are their own group, What's coming in.
- **What you owe always lowers net worth; what you're owed is a switch** (`settings.owedInNetWorth`, off by default), because the owner wanted to choose whether lent money looks "lost".
- **Pockets follow the owner's rule:** lent money only hurts the pockets if it comes back after you need it. "Need it" = the card's next due date (`parseShortDate(card.due)`) when lent with a card, else the end of this month. Borrowed money due this month (or with no date) isn't spendable. This enters `monthSummary().balance`, so the existing real shortfall and Cover the shortfall do the adjusting.

## Credit cards

- **"Minimum payment" means what the cycle obliges you to pay**, and the app works it out; it is never typed. It is everything bought up to the last cutoff that isn't paid yet (`cardCycle().statement` in `lib/cards.ts`). The owner asked for this so a monthly scheduled payment charges nothing when nothing was bought last cycle. The app has no installments (cuotas), so it's the whole statement, not a bank's partial minimum. `Account.minPay` and `payMode: 'min'` are leftovers from one day when it was typed; both are ignored.

## UI
- **The add button is the bill's flower** (Nov 2026): the rosette from `public/tex/card-green.svg`, cut out as `public/flower.svg`, with a + in the same color, on a frosted glass disc (`.add-flower` in `styles.css`). The flower is a CSS mask, so its color comes from `--flower`, which is `--brand` (the loading logo's teal in light mode, mint in dark). The owner chose it over keeping the green ball. The pull-down logo above the page (`.brand-flower`) is the same flower, lines only, with no + and no background.
- **Clear glass cards everywhere (Nov 2026).** The owner picked see-through boxes (about 32% white, blurred) after comparing solid, frosted and clear mocks. Light mode adds a faint outline so boxes keep their shape on the plain sheet background. iPhones with Reduce Transparency get solid boxes.

- **Photos are drawn with `<img>` (`Fill` in `ui/bits.tsx`), not CSS backgrounds.** See the gotchas.
- **Edit layout uses invisible movable blocks around the existing designs** (`ui/Blocks.tsx`). The owner explicitly didn't want the pockets' look changed.
- **The category picker shows the last 3 used plus search**, not every category as bubbles, as the owner asked.
- **Bank logos come from Google's site-icon service** (`lib/logo.ts`): the account form takes the bank's website and saves `https://www.google.com/s2/favicons?domain=…&sz=128` as the account photo. Only the domain is sent. Google doesn't allow copying the image into the app (no CORS), so the address is saved, not the picture; icon.horse allows copying but often returns only a letter. A site with no logo gets a 16px globe back, which the app rejects.
- **Apple Pay purchases come back through the Shortcut inbox (2026-11-16).** The owner removed the manual quick add on 2026-11-10, then asked for Apple Pay purchases to be added on their own. An iPhone "Transaction" automation asks for the pocket right after paying (the owner chose this over guessing the pocket) and posts amount, store and card to the same Worker inbox. Web apps can't read Wallet; Apple's FinanceKit is native-only and covers only Apple's own US cards.
- **Quick add uses an inbox, not Firestore.** An iPhone Shortcut can't sign in to Firebase safely, so it posts to the Worker with a long random key (the only lock). The key can add expenses and read pocket/account/category names, nothing else. Items wait in KV (max 50, 30 days) until the app collects them; each becomes expense `eq-<id>`, so collecting twice never doubles one.
- **New accounts get a real setup, not the practice tour (2026-11-16).** The tour stays in Profile and as a link on the setup's first card. The setup's look is dark on purpose in both themes (the owner chose "Aura" from three mocks).
- **Glass cards no longer blur live (2026-11-16).** The owner asked for a faster feel. Measured with a 4× slowed browser: one swipe + sheet + scroll dropped 10–11 frames with every card blurring the background, 1 without (the blur's strength made no difference, the number of blurred layers did). Cards keep the see-through look with a more solid fill (light 58% white, dark 72%); only the tab bar, the + button and the banner still blur.

## Apple Pay cards

- **A Wallet card Pockets doesn't recognize is never guessed** (Nov 2026, owner's rule). Its purchase is saved with no account (nothing charged), the card is remembered as not linked (`quickAdd.cards[name] = ""`), and one "New card" notice per card asks which account it is (or creates a new one). The answer applies to its next purchases, and by default also to the ones already waiting (`linkCard` in `lib/quickadd.ts`). A card is recognized when it was linked before or its name contains an account's name. A purchase with no card name at all is also saved with no account. The old "Pay from, for a new card" setting (`quickAdd.acct`) is gone.

## New month plan

- **The income typed in the month change is for that month only** (`monthIncome`), unless "From now on this is my normal income" is ticked. A prima month must not become the normal income, or the salary item would pay it into the account every month.
- **Pocket amounts chosen there are permanent** (from that month on), stored like a pocket typed per month (`perMonth`). A pocket given a new amount drops its "came in different" adjustment for the month, so it isn't counted twice.
- **"Pay it with my pockets" saves nothing for the debt.** The suggestion just shrinks the pockets (in proportion) so income − pockets leaves the amount due in the accounts to pay the card or person.
- **Any day (Budget → New month plan) works on the money you have today, not the income** (2026-11-30). It sums your own bank, savings and cash accounts (editable for the plan only; accounts never change), lists every debt (each card's whole balance, with its next payment, and money owed to people), and the sliders are what's left in each pocket until the month ends. Saving puts the differences in the month's adjustments from today (`applyRestOfMonth`), so only the rest of this month changes. "Fit my pockets" lowers every pocket by the same percentage.
- **Both ways list every debt** (2026-12-01): the start-of-month step used to show only what was due inside the month, so a card whose statement was paid, or a debt due next month, made the debt step disappear. Now it lists all of them with their dates, and "pay it with my pockets" keeps the total out of the pockets.

## Without pockets (2026-12-01)

- **Off, not deleted.** The owner wanted to create many pockets and turn them on as needed, so a pocket is switched off (`Pocket.off`), never removed: history and reports keep it, budgets and splits skip it. It isn't retroactive: past weeks still count it.
- **One "free" number instead of pockets** (`lib/free.ts`, changed 2026-12-02 at the owner's request): what's in your own accounts today − what your own cards owe − this month's bills still to pay − what you owe people + what people owe you. It starts from real balances, not the month's income, so spending is already in them (out of an account, or onto a card) and isn't taken off again; `spent` is shown, and `budget` = free + spent. Income that hasn't arrived yet doesn't count. Every line (each account, cards, bills, what you owe, what you're owed) can be switched off in Budget's summary (`settings.freeOff`), which also changes Home; the owner wanted this to try scenarios, e.g. leaving a savings account out. Today = what's left (plus today's spending) ÷ days left including today. With pockets on, Home's big number follows the P button in its corner (`homeMode`): on, Today / Week / Month all come from the pockets; off, all three come from this free number, so the switches move them. One idea per setting: a short-lived version that put the cover result only on the Month page mixed pockets and real money on one card. "Just the month" is not a setting any more: it is every pocket switched off (owner's request, 2026-12-02), so there is one way to get there.
- **Vacation is dates, not a switch.** It runs from `from` to `to` and Home goes back to pockets by itself the day after. Pocket flags aren't touched, so nothing has to be turned back on. The owner chose this over a "pause pockets this month" option.
- **Income in the summary** (2026-12-02, owner's request): an income item (salary or other) that hasn't arrived this month is a line that counts (`income:<id>`); once it has arrived, its next payment shows instead, **off by default** (`next:<id>`, kept in `settings.freeOn`) so a future month never mixes into this one by accident. Undone/skipped months count as handled; income into an account that isn't yours is left out.
- **Cards by statement** (2026-12-02): a card with both a cutoff and a pay-by day is two lines, this statement (pay by its day; red when overdue) and the next one (what was bought after the cutoff, with its cutoff and pay-by day). Both count by default; together they are always the whole balance.

- **A goal only gets money that's really in your accounts (2026-12-09).** Moving a pocket's leftover to a goal used to raise the goal's "saved" even while the pockets promised more than the accounts held (`monthSummary.real > 0`), so the goal showed savings that didn't exist. Now `goalRoom` caps what can go to goals at leftover − other parts − max(shortfall, what's given to "cover the shortfall"), `transferLeftover` refuses more, and "all to a goal" (`goalParts`) covers the shortfall first and saves the rest. The Insights tip only offers `spareSoFar` (the leftover beyond the share for the spending days still ahead, today included), not the whole week's remaining budget.
- **Home loans live in Investments (2026-12-09).** `lib/mortgage.ts` rebuilds the loan from its terms the way Colombian banks run it: pesos or UVR (UVR grows with an inflation the person types, default 5%), cuota fija or abono constante a capital, monthly insurance (vida deudores, incendio y terremoto), FRECH / Mi Casa Ya rate points for the first 84 payments, extra payments (fewer months or smaller payment) and an optional statement balance that the loan follows from its date. Payments are assumed made on their date (the balance is time-based, not tied to bills). Net worth adds the home value and subtracts the balance for loans with `inNetWorth`. The tax note uses 1.200 UVT a year (UVT 2026 = $52.374).

## Home loans are a switch (2026-12-09)
Home loans are one of the blocks in Investments (2027-01-01); with none yet it only says Add. The old on/off switch (Settings.homeLoans) is gone.

A CDT added during the first-time setup doesn't take its money out of an account by default (`ui.setup` in `CdtSheets.tsx`): it's one they already had, and the balance they just typed doesn't include it.

## An account can have its own currency (2027-01-01)
- Picked in the account's form (`Account.fx`, `lib/acctCur.ts`). `bal` and `limit` stay in the app's currency, so totals, pockets and reports needed no change; `fx.bal` is the real figure and `syncFx` keeps both together on every save.
- When the rate moves, the pesos change and the dollars don't. Each movement keeps how many dollars it was (`own`), so deleting it later gives those same dollars back.
- Debts keep theirs in the account (`fx.own`), because a debt is shared with friends and the account isn't. Changing the account's currency clears the old figures.
- A card in another currency works out its statement in that currency, so a new rate doesn't move purchases to the next one.
- Changing the currency of an account that already has money converts it, so net worth stays the same; a new account keeps the number typed.
- Typed in the account's currency: its balance, expenses, moving money out of it and Adjust balance. Still in the app's currency: paying a card, goals, boxes, scheduled items, the Excel file. A bank statement of an account in another currency isn't compared yet.
- Moving money between currencies uses the market rate; what the bank really gave is corrected with Adjust balance.
- Every amount in another currency uses your separators (US$1.700,00 in a peso app), also in trips.

## Cents in every currency (2026-12-29)
- Amounts show 2 decimals in pesos too, on by default for everyone. "Show cents" in Settings turns it off (`settings.cents`); currencies that already have cents don't show the switch.
- Off only changes how amounts look and how new ones are split or rounded. What is saved stays as it was.
- Trips and shared bills keep splitting in the currency's own units (whole pesos, `tripScale`): each friend has their own switch, and everyone must see the same shares.
- On big numbers the cents are smaller (`ui/Fit.tsx`), and an amount shrinks to fit instead of ending in "…". Folder arrows and the year table in Insights leave the cents out.

## Insights starts with the category folders (2026-12-29)
The categories showed twice (letter buttons on the band and a list under it) and the folders were behind a button. Now the same folder cards of the Categories page (`FolderCard` in `ui/CatFolders.tsx`) come first in Week, Month and Year, and everything else goes below. The owner picked equal folders, two per row, with the look they already had.
- Tapping a folder opens the same folder page as in Categories (tickets and expenses), over the dates you were looking at; going back returns to Insights. Opening it in place and the colour bar on the band lasted a day: the owner didn't like them. "Organize" opens the Categories page.
- On the band, a white column per day (per month in Year), chosen over two tiles or nothing. Tapping one shows that day on the big number.
- The folder page opens with its own motion as it slides in: the front tips forward, the papers rise and the tickets drop out (`fh-*` in `styles.css`). Only the folder does this; pages still slide like any iPhone app.
- Six folders show at first; "See all" shows the rest.

## Insights redesign and an optional account check-up (Dec 2026)
- Insights has Week / Month / Year modes. Each opens with a big number plus a chart in the cobalt band (month: a pace curve vs last month and the plan). The rest are layout blocks.
- The account check-up (`screens/Checkup.tsx`, `lib/checkup.ts`) is optional, not monthly. Entry points: Profile settings, the "doesn't add up" sheet and the Home pill when short. Steps: accounts → checks → back on track → done.
- "Start clean from today" only lowers what's left in pockets (via `applyRestOfMonth`), never deletes expenses or touches balances. If pockets can't cover the shortfall, it says so instead of going negative.
- Not built yet: undo for a whole check-up, and covering a shortfall from savings or the next quincena.

## Categories are folders, apart from pockets (2026-12-19)
Categories inside pockets (below) lasted one day: the owner found it confusing for spending that has no category or no pocket. Categories went back to folders with subcategories, and the pocket is picked on its own again.
- `Expense.cat` is the folder, `sub` the subcategory or '' for the folder itself. `Category.pocket` is no longer read.
- `nestCats` (lib/folders.ts) runs once (`settings.catFolders`): built-in categories go back to their folder, the owner's own ones to Other. Expenses keep their pocket and amount.
- Insights → Categories is a grid of folders (mock A of `mocks/carpetas/`); a folder opens to what's inside, its expenses and the tools to organize it.
- A split purchase can take each part from a different pocket. Inside a folder it shows only that folder's part (a ring with the split, "Also in…"); tapping it opens the whole purchase, which can be joined back into one.

## Categories live inside pockets (2026-12-18, replaced the next day)
The owner found pockets, categories and subcategories confusing. We kept one idea: a pocket holds categories, and picking a category picks the pocket. Subcategories became categories. Why it was done this way:
- The data shape stayed: `Expense.cat` is the category, `sub` is always '' (except the balance-adjustment marker), and `Category.pocket` was added. That way the ~25 files that read categories kept working.
- Each expense keeps its own `p`. A category moved to another pocket only changes new expenses, so past weeks never change. The Categories page groups by the expense's pocket, so one category can show under two pockets for old months.
- "Fixed & other" is not a pocket. It is categories with `pocket: ''`: bills and spending outside the pockets.
- No separate "yearly mode". The Year tab on Categories shows the year against this month's plan × 12. For annual expenses (SOAT, primas), use a goal.
- (2026-12-19) The owner asked for yearly planning after all. It's still not a separate mode: the year is a way to set up bills (items that fall in some months or change every month), with "Save for this" goals and Insights → Year. Pockets keep working by week, quincena or month.
- **Goal money lives in boxes (2026-12-22).** Setting money aside moves it from an account into one of its boxes (`Goal.at`, read it with `goalBoxes` in `lib/boxes.ts`), so the account only shows what can be spent. It still counts in net worth. Money a goal already had, or that came from a pocket's leftover, has no box until you place it; it is still subtracted as a "goal" line. What a box earns in interest on a goal's money is added to the goal (`runInterest`), unrounded because a day can earn less than a peso. A box can also hold money that isn't a goal's, which keeps its own share of the interest: only the goal's part is locked, and it only comes out through the goal. After an income arrives the app asks once (`settings.goalOffer`). A new expense that needs goal money can't be saved until you take it out of the goal; Apple Pay, automatic payments and edits of old expenses aren't stopped.

## Your percentages: 50/30/20 in Insights (Dec 2026)
- "Needs" means what you can't stop paying, not fixed amounts: groceries and transport count even though they change. Scheduled bills are always needs; subscriptions and other expenses go by category.
- The month is shown as it would end: what's used plus what's still ahead (unpaid bills and what the pockets have left, split by what each pocket usually pays for).
- Savings during the month is only money put away on purpose (goals, boxes, CDTs, funds, stocks). Unspent income is "Free" until the month closes; then it counts as saved. Moving money to an ordinary savings account doesn't count, because many salaries land in one.
- On a vacation's days its budget takes the pockets' place in what's still ahead (as a want). Pockets count only for the month's other remaining days, split by day.
- A goal that stops saving for its bill, or is deleted, leaves what it paid noted on the bill (`Bill.goalPaid`), so that bill doesn't count as a need again.
- Known limit: money put in a goal and used for its bill in the same month still counts as saved once that month closes.
- Each goal notes what went in or out this month (`Goal.put`), from 2026-12-22 on. Money set aside earlier that month by hand has no date, so it isn't counted.
- The advice is plain rules over your own numbers: no AI, no server. The 50/30/20 guide can't be changed yet.

## Glass redesign ("Banda", 2026-12-22)

- Glass only on what floats: the tab bar, the notice and the number pill (`.lg` in `styles.css`), three blurred layers at most. Cards stay without blur. Reduce Transparency and more contrast make it solid.
- The band is the same height on every tab and always comes first, so on the phone Net worth, Monthly income and who owes whom can't be moved or hidden from Layout. Computers keep them as blocks.
- A notice takes room only while there is one. On the phone it no longer goes away by itself after 7 seconds: the owner wants to throw it away. Thrown ones stay in the bell.
- The keypad opens by itself from the + on the phone only, and says what comes next, because on its own it looked as if the other questions were gone.
- Blocks with a pocket's colour are bright (`.glow`), not pastel, in light and dark: the owner found the pale ones ugly. White cards stay for lists, so colour always means "this pocket, goal, trip or card".
- Dragging money between pockets never moves it by itself. It opens Move leftover with the amount filled in, and you confirm.
- A card design is a drawing kept as text in `cardImg`, where a photo goes, so no screen needs to know the difference. Changing a drawing in `cardArt.ts` doesn't change the cards that already use it.
- Glass is a hint, not the show (2026-12-23): after seeing it finished, the owner asked to tone it down. Blocks are flat colour, and the bar is lightly frosted, halfway between clear and solid. Don't add shine, gradients or decorative icons back to blocks.
- The meter along the band's bottom edge means "money running out", so only Home has it. On other tabs it measured other things and confused.
- **The iPhone app is the web app inside, with Apple's glass on top (2026-12-28).** The owner asked for Apple's own code and its official Liquid Glass, saw a first version with screens redrawn in SwiftUI, and said it should be the same as what they had. So the app carries the web app and Swift draws only the controls that need Apple's glass, starting with the bottom bar. One code, one look, one set of money rules. The cost: App Review can turn down an app that feels like a website in a frame, so Face ID, notifications and widgets in Swift come before sending it.

## Three moments that move (2026-12-29)
- Saving an expense drops a ticket into its pocket on Home, and the pocket's number only changes once the ticket is in. Paying a bill stamps "PAID" under its amount, and the stamp stays. Deleting by swipe tears the row in two. Chosen from six mocks because they confirm something people do often.
- The ticket is drawn over the screen, not inside the pockets' carousel, which would cut it off. It's skipped while amounts are hidden. All three are off with Reduce Motion.
- Left out on purpose: tab changes, the number pad and lists while scrolling, where motion would only make people wait.

## Simple mode (2026-12-31)
- It's the same data with fewer screens, never a second app: switching modes erases nothing.
- "Every month" on an old expense starts from the next month; it never fills in the ones gone by. Turning it off on a bill made in Detailed mode keeps the bill and only stops it from paying itself.
- The iPhone's shortcut and Apple Pay only exist in the iPhone app (owner's choice), not on the web.

## Widgets at launch (2026-12-31)
- Apple sets no limit on how many widgets an app offers. The only number is ten per `WidgetBundle`, solved by putting one bundle inside another (`Widgets.swift`).
- Suggested to the owner, not decided: launch with six (Safe to spend, New expense, Pockets, Bills to pay, Your streak, Until payday) and bring the rest in updates. Don't take away a widget people already use: it stops working on their screen.

## Other currencies don't get Colombia's rules (2026-12-30)
- With any currency but COP, the app leaves out what only exists here: the 4% withheld from CDT interest, the popular CDT offers, UVR, the FRECH subsidy, housing leasing, cesantías, the tax note of the home loan and "E.A." (it says "a year"). CDTs are called term deposits, and the banks suggested are the country's.
- Something saved before changing the currency keeps its settings (a CDT with withholding, a loan in UVR), so no amount changes by itself.
- Percentages and short chart numbers follow the currency's separators (`plainNum`, `yearRate`). In Spanish a chart says 1.500M, not 1,5B, because "billón" is a million millions.

## A statement sets the balance, it never adds to it (2027-01-01)
The owner's words: the card must end with the same total as the statement, going by the amounts more than the names. `lib/statement.ts`, protected by `statement.test.ts` (400 random histories).
- **The statement's total rules.** The balance on the cutoff day is set to it; today's is that plus what is dated later. Movements are added to the history, never on top of the balance.
- **Matching goes by amount:** the same amount within 10 days on the same account; then the same place with up to 15% difference (its amount is corrected); then the same amount on another account (it is moved here). Each one is used once. Names only break ties.
- **What was missing replaces the balance adjustments** of that period, as much as the numbers allow: an adjustment of 100 with 60 found becomes 40.
- **If the balance was set by hand after the cutoff, today's stays** and that later adjustment shrinks instead. The person can choose the other way.
- **A difference no movement explains is never written as spending or income.** It goes in `Account.fixes` (now also on bank accounts) with the cutoff's date, which also marks the account as right on that day.
- Unmatched purchases from the last 3 days before the cutoff count as the next statement's. What is in the app and not in the statement is shown, and only goes if the person marks it.
- A card payment missing in the app fixes the card's balance but isn't written down: the app can't know which account it came from.

## What's scheduled waits for an answer (2027-01-01)

- An item set to **Ask me** never moves money on its own. From its day on it stays pending (`pendingAsks`), month after month, until the person says yes or "Not this month". "Not yet" only hides it until tomorrow (`Bill.askLater`).
- The yes is written down on the item's own day, or on today when they had said "Not yet": then it really came later. The sheet lets them change the day. The month it belongs to stays the original one (`ruleMonth`), and so does its amount.
- **An earlier month's bill with no answer still comes out of what's free** (the owner's choice, 2027-01-01; `oldBills` in `lib/free.ts`), one line per month, on top of what its pocket has. An income with no answer from an earlier month is not added. Known: an old bill tied to a pocket, answered with today's date, is charged to this month's pocket, so Budget's "left over" goes up by that amount.
- **"Not this month" counts nowhere** (`saidNo` in `lib/schedule.ts`): not in what's free, the year plan, the calendar or the widgets. An automatic item that was undone is still owed.
- Undoing a yes asks again, unlike an automatic item, which must not run twice. A card only asks about its latest payment, because that one covers everything owed, and a card that owes nothing is ticked off without asking.
- Automatic items stay automatic: asking is each item's choice.
- The phone's reminders repeat for a week ahead; opening the app renews them.
