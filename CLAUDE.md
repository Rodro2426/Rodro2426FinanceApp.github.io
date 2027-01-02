# Pockets

Personal-finance web app for one person in Colombia (COP) and their friends. It runs as an **iPhone home-screen app (PWA)** and as a **desktop website** from the same code.

- **Live:** https://rodro2426.github.io/Rodro2426FinanceApp.github.io/
- **Website:** https://rodro2426.github.io/Rodro2426FinanceApp.github.io/site/ (static files in `app/public/site/`, Spanish first with an English switch). It is the front door: the main address sends browsers with no Pockets data there, and its sign-in panel hands over to the app (see `docs/gotchas.md`). `PRODUCT.md` and `DESIGN.md` at the root describe the product and its look.
- **Repo:** Rodro2426/Rodro2426FinanceApp.github.io. Pushing to `main` deploys automatically (`.github/workflows/pages.yml` builds `app/` and publishes `app/dist`).
- **Owner:** a non-developer who wants to learn. After each change, explain in plain words what was built and how it works.

More context lives in `docs/`:
- `docs/progress.md`: what's done, what's waiting on the owner, ideas for next.
- `docs/decisions.md`: key choices and why.
- `docs/gotchas.md`: bugs already hit, fragile areas, things that look wrong but aren't.
- `docs/native-app.md`: what the iPhone doesn't let a web app do, and what to change when Pockets becomes a real App Store app. Add to it whenever a new limit shows up.
- `docs/plus.md`: **POCKETS Plus, the paid version with AI: built and being tried in the iPhone app, switched off on the web, nothing charged yet.** What the owner wants, which AI, the rules and the order of work. Read it before anything about AI.
- `ios/`: the iPhone app, started 2026-12-28: the web app inside, with Apple's glass bar in Swift; how it works is in `docs/native-app.md`. `ios/HomeWidgets/`: twelve Home Screen widgets, compiled but not in the app yet (`docs/pc-todo.md` 3).
- `docs/firestore.rules`: a copy of the Firestore security rules published in the Firebase console.
- `docs/pc-todo.md`: what's waiting on the owner's computer (Cloudflare, Firebase console, Apple). When the owner asks what's left to do from their PC, read it back with the steps. Add to it whenever a change needs a console step.

The root `README.md` is the original Claude Design handoff note (`chats/` and `project/` hold that prototype). It does not document the app.

## What the app does

**Budget**
- A monthly income is split into **pockets**. Each pocket starts over every week (Mon–Sun) or every 15 days (1st–15th, 16th–end), chosen per pocket.
- Home shows what's safe to spend today, this week and this month.
- **Accounts:** bank, savings, cash and credit cards, with photos, card designs, interest (% E.A.), and a "this isn't mine" switch.
- **Scheduled items:** income, bills, subscriptions and card payments that repeat monthly. They can move money automatically and send reminders.
- **Insights and reports:** categories, budgets, net worth over time, and an Excel export that includes a "For AI" sheet.
- **Investments:** stocks (live prices with each person's own Finnhub key, or typed in), CDTs, investment funds (FICs, pension, cesantías), and custom asset/debt groups.

**With friends** (needs an account)
- Friends by email, shared trips with settle-up, and shared debts. (The chat and GIFs were taken out; see `docs/decisions.md`.)

**Account, sync and app-level features**
- Firebase account with cloud sync, plus backup to a file.
- Real lock-screen notifications through a Cloudflare Worker.
- Face ID lock, hide-amounts eye, dark mode, background color, editable layout blocks, and a practice tour.
- English or Spanish.

## Tech stack

- **App:** React 19, TypeScript, Vite 6, all in `app/`. No router and no CSS framework; styles are inline objects plus `src/styles.css`.
- **Data:** a single `Data` object (`src/lib/types.ts`) held in a small custom store (`src/lib/store.ts`). It is saved to IndexedDB with idb-keyval under the key `pockets-data-v1`, and the phone is the source of truth.
- **Firebase project `pockets-rodar`** (Spark, the free plan): Auth (email/password and Google) and Firestore. It uses **`firebase/firestore/lite` only**, so there are no realtime listeners; social features poll.
  - `users/{uid}`: the cloud copy of `Data`, in chunks (`cloud.ts`).
  - `profiles`, `emails`, `friendships` and `trips/{id}/items` (`social.ts`). Old chats stay in `trips/{id}/messages|media` and `dms/{pair}`; only deleting an account touches them (`session.ts`).
- **Push:** a Cloudflare Worker, `cloudflare/pockets-push.js`, at https://pockets-push.santi-health.workers.dev. Web Push with VAPID, KV binding `SCHED`, cron `*/5 * * * *`. The app side is `src/lib/push.ts`, `src/lib/reminders.ts` and `public/sw.js`.
- **Outside services:**
  - Finnhub for stock prices, only with the person's own key.
  - datos.gov.co for the official TRM (dollar rate), in `lib/trm.ts`.
  - open.er-api.com for the dollar rate used with investments, in `lib/invest.ts`.
  - xlsx-js-style for Excel files.

## How to work here

- **Say the plan first**, in a sentence or two, then keep going until it's done. Stop to ask only when the choice is the owner's (a look, money, publishing, anything that can't be undone), not for small side effects: report those at the end.
- **Do it yourself by default.** Hand work to an agent only for the jobs in the Agents table. A task of one or two files never needs `/pockets-flow`.
- **Run what doesn't depend on each other at the same time**: typecheck, tests, build and the sweep in one go. A check should take about a minute.
- **A design rule in the docs may be the reason something looks wrong.** Before "fixing" money logic, run its tests and search `docs/decisions.md`: some odd-looking numbers are the owner's choice.
- **Fix the cause once.** The same bug usually sits in several screens: search for the pattern and fix all of them.
- **Look at a picture** of what changed before saying it's done. Scripts don't notice wrong Spanish or an ugly screen.
- **Say numbers you measured**, before and after, never "x times faster" from memory.
- Answer in the language of the owner's last message, short, in plain words.

## Layout of `app/src`

- `lib/`: logic with no UI. The most important files:
  - `derive.ts`: pocket, period, day and month numbers, and `fmt`.
  - `plan.ts`: month plan, income splits, moving leftovers, covering the shortfall.
  - `store.ts`, `cloud.ts`, `social.ts`, `schedule.ts`, `reminders.ts`, `push.ts`.
  - `i18n.ts` and `es.ts`: Spanish.
- `App.tsx` draws the first screen. Everything else comes in separate files right after (`ui/later.tsx`): the other tabs, `Sheets.tsx` (sheet `name → component`), `Pages.tsx` (full pages), setup and tour. Don't import a screen or a sheet from `lib/`, `ui/` or `Home.tsx`: it drags the whole file back into the first load.
- `lib/simple.ts` and `screens/Simple.tsx`: Simple mode (only expenses, optional monthly limit).
- `screens/`: the tabs and full pages (Home, Budget, Accounts, Calendar, Insights, Investments, Social, Welcome, Tour…).
- `sheets/`: bottom sheets, opened with `openSheet({ name, ... })`. The `name → component` switch is in `Sheets.tsx`.
- `ui/`: shared pieces such as `bits.tsx` (PocketDot, BillBadge, Fill, Toggle…), `Desk.tsx` (desktop sidebar plus `useDesk`), Cropper, CategoryPicker, LockScreen and `charts.tsx`.

## Run and test

```bash
cd app
npm ci
npm run dev -- --port 5199        # dev server
npx tsc --noEmit -p .              # typecheck (also part of npm run build)
npx vitest run                     # unit tests (lib/*.test.ts, ui/*.test.ts), currently 1108
npm run build                      # what CI runs
npm run native                     # packs the app into ios/web for the iPhone app; run before building or previewing it
```

**Whole-app check:** `node scripts/sweep.cjs` (dev server running, 1 to 2.5 minutes). It opens every screen and sheet in 15 setups (phone, desktop, dark, Spanish, a small phone with huge numbers, an empty app, month end and start, euros, dollars, accounts in another currency), plus Home and Budget in a month that went over, then taps at random. It reports crashes, NaN, text out of its box, too close to a pill's edge or hard to read, big amounts with no room, English left in Spanish, and buttons with no name. It must say `0 problem(s)` before shipping. GitHub also runs it with the tests after every push and every Monday (`.github/workflows/check.yml`) and emails the owner if it fails. New sheet or page: add it to the lists at the top of the script.

**Browser checks:** for one screen, use Playwright against the dev server with a throwaway script in the scratchpad.
- Start from the welcome screen: dismiss the install dialog, tap "More ways to start", then "Try it with sample data".
- Block outside hosts with `page.route(...)`: github.io, finnhub, er-api, datos.gov, googleapis, firebaseapp, workers.dev.
- DEV-only hooks:
  - `window.__setUI({ tab, page, sheet })` and `window.__setData(patch)`.
  - `window.__sync(partial)`, which fakes the sync state.
  - `window.__social.set(partial, uid)`.
- Saved data can be read straight from IndexedDB: database `keyval-store`, store `keyval`, key `pockets-data-v1`.
- To test in Spanish, run `localStorage.setItem('pockets-lang','es')` in an init script.
- Reusable scripts in `app/scripts/` (dev server must be running):
  - `node scripts/shots.cjs --places=tab:home,sheet:editPocket --themes=light,dark --sizes=phone,desktop --lang=en --out=<dir>` takes screenshots.
  - `node scripts/es-gaps.cjs [--places=…]` lists text still in English when the app runs in Spanish.
  - Place names are documented in `scripts/lib.cjs`.

## Agents (`.claude/agents/`)

Use them to save tokens on repeated work. Each one returns a short report.

| Agent | When | What it does |
|---|---|---|
| `money-logic-reviewer` | Before shipping any change to money math: `lib/derive.ts`, `plan.ts`, `reports.ts`, `networth.ts`, `schedule.ts`, `reminders.ts`, `funds.ts`, `cdt.ts`, or screens that compute totals. Skip for design or text-only changes. | Checks the diff against the money rules in `docs/` and writes the missing vitest cases. |
| `spanish-gaps` | After a change adds or changes user-facing text. | Runs `es-gaps.cjs` and adds lines to `lib/es.ts`. Lists sentences that need a code change. |
| `ship-check` | When the code is done. Pass `places`, `sizes`, the `files` to commit and the full commit message with its footer. | Typecheck, tests, build, the whole-app sweep, screenshots, commit, push, watch the deploy. Never fixes code. |
| `security-auditor` | Before inviting people beyond friends, or after changes to auth, sync, social, push, the service worker, backup, lock or logout. | Writes `docs/security-review.md`, covering Firestore rules, Auth settings, the Worker, XSS, device data, privacy law and dependencies. |
| `pockets-quick` / `pockets-builder` / `pockets-heavy` | Only inside `/pockets-flow`. | Worker agents on Haiku / Sonnet / Opus that implement one planned task and report without committing. |

**`/pockets-flow <task>`** (`.claude/skills/pockets-flow/`): for bigger features. The main session plans, decides design, delegates to the workers above, reviews each result, then runs the checks below and ships. Small fixes skip it.

Usual order for a feature: build it → `money-logic-reviewer` (if money changed) → `spanish-gaps` → `ship-check`. Small fixes go straight to `ship-check`.

## Rules

- **Every change:** build, test (typecheck, vitest, `scripts/sweep.cjs`, and a Playwright look at the screen in light/dark and phone/desktop as relevant), commit, push to `main`, then watch the Pages deploy (`gh run list -L 1`, `gh run watch`).
- **Commit message footer** (no model names anywhere in commits or code):
  ```
  Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
  Claude-Session: <session link>
  ```
- **Commit only the files of this change**, by name. Never `git add -A`: the folder holds the owner's own drafts (`marketing/`, `mocks/`, `excel-draft/`), and the repo is public.
- **Never commit the VAPID private key.** It exists only as the Cloudflare secret `VAPID_JWK`. The public key in `push.ts` is fine.
- The Firebase web config is meant to be public in the app; the owner chose this. No other key is built in.
- **User-facing text:**
  - Write it in English in the code, then add the Spanish line to `src/lib/es.ts`: `English|Spanish` in `ES_WORDS`, or a `{0}` pattern in `ES_PATTERNS`.
  - Keep each sentence one whole string. Text split across JSX expressions gets translated piece by piece.
- **Photos:** render them with `<Fill src=…>` (an `<img>`), never CSS `background-image`. See gotchas.
- Write simple, warm UI copy, Colombian context first: COP, TRM, CDT, quincena, Nequi-like "bolsillos".
- Do the Cloudflare and Firebase console steps with the owner. You can't reach workers.dev or the Firebase console from the sandbox, so give exact click-by-click steps and full code or rules to paste.
