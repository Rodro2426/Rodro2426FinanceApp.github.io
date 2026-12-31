# When Pockets becomes a real app

Pockets is a home-screen web app (PWA) today. This is the list of things to change if it becomes a real App Store app.
Add to it whenever the iPhone stops a web app from doing something.

## The native app has started (`ios/`, 2026-12-28)

- **The same POCKETS, inside an app.** The owner wants it to look and work exactly like the web app, so the app carries the web app itself (`ios/Pockets/Page.swift`) and opens it without a connection. A first version with screens redrawn in SwiftUI was dropped the same day because it looked different.
- **Apple's own Liquid Glass** draws the bar at the bottom (`ios/Pockets/GlassBar.swift`). The page says which tabs there are, which one is open and where the bar goes (`app/src/lib/native.ts`); a tap on Apple's bar is a click on ours, which stays hidden under it. It isn't Apple's `TabView`, which shows five tabs at most on an iPhone. Next pieces to move to real glass: the pill at the top, the notice, sheets.
- **Also Apple's glass (2026-12-28):** today's notice and the number on top. All of it is `Glass` in `GlassBar.swift`; ours stay hidden and get the clicks. The bar's mark follows your finger, also while you swipe the page between tabs (`nativeSlide`, called from `ui/swipe.ts`). Vibration goes through `nativeHaptic`. With a sheet or a page on top it slides away; with a dialog that dims the screen, the web ones come back under the dimming. Sheets and cards are still drawn by the page.
- **Opening screen:** `Launch` (page colour) and `Coin` in the assets match the page's own loading screen (`ui/ArrivalVeil.tsx`), so opening shows one still coin. Change them together.
- **`npm run native`** (in `app/`) packs the web app into `ios/web` (not in git). Run it before building the app; the website, the install guide and the videos stay out.
- **Backups and Excel files** go through Apple's share sheet. Links open in Safari.
- **What only the iPhone can do is in `ios/Pockets/Phone.swift`** (2026-12-28). The page asks with `phone(...)` in `lib/native.ts`; `phoneFacts` is undefined on the web.
  - **Face ID lock:** Apple's own, with the phone's passcode as the way in if it fails, so it needs no account. With the lock on, the opening screen covers the app in the app switcher.
  - **Reminders:** the same list as `upcomingReminders`, kept by the phone (no server, no account). iOS keeps 64 per app and the page sends 60, 35 days ahead at most. Tapping one opens its screen.
  - **Google sign-in:** opens in Apple's secure window (PKCE). Hidden without `ios/Pockets/GoogleService-Info.plist`.
  - **The app's own Firebase key** comes from that same file (out of git): the web's key only answers the website. `lib/cloud.ts` picks it. It also starts Firebase with `initializeAuth`, not `getAuth`: that one first loads Google's web pop-up, which never answers inside the app, and every sign-in waits for it (up to 60 s).
- **Widgets (2026-12-29, `ios/Widget`):** "Anotar rápido" (today's number and a "+ Gasto" button) and "Tus bolsillos" (four squares with what's left), small and medium.
  - The app does the counting, never the widget: `lib/widget.ts` works out today and the six days after, `ui/widgetFeed.ts` adds words, colours and icons, and `ios/Shared/Feed.swift` keeps it in the App Group `group.com.pocketsbyrodar.app`. So it changes at midnight without opening the app; after a week without opening it, it asks you to. Friends' or another phone's changes only show once the app is opened.
  - It's sent 1.2 s after a change and right away when you leave the app. The eye hides the amounts there too, signing out empties it, and without pockets (or in simple mode) the squares are folders with what was spent this month.
  - The free Apple account allows the App Group (checked on 2026-12-29), but `xcodebuild` alone doesn't register it: with a new account or group, open Signing & Capabilities in Xcode once, with the team chosen. Until then it fails with "doesn't match the entitlements file's value".
  - A widget can't have a keyboard: a tap opens the app (`OpenPockets`, `#add:<pocket>`). In a clear or tinted Home Screen the squares become glass.
- **Shortcut to add expenses (2026-12-29, `ios/Pockets/AddExpense.swift`):** asks the questions one by one without opening the app. Settings → "Shortcut to add expenses" shows the questions as a chat, and takes each one out or puts it back.
  - The page decides everything (`lib/shortcut.ts`): it leaves the questions written in `shortcut.json` (`ui/shortcutFeed.ts`), Swift only asks them and keeps the answers in `answered/`, and the page saves them, also with the app closed. If the page doesn't answer in 6 seconds, the expense is saved on opening the app.
  - Out from the start: who paid (you) and which day (today). They're added in the settings.
  - A name used before (`learnedNames`), picked or typed, fills in the rest and only asks what you paid with: each answer carries what it no longer needs to ask (`skip`). One filed in several categories asks only which of them; when only the tags change it takes the ones they share.
  - The options go through `requestValue` with `suggestedEntities`: `requestDisambiguation` draws the same list with much taller rows, and `requestChoice` has no pictures.
  - A page that opens late takes the expense on its own before the shortcut asks: that's why `takeShortcuts` remembers what it said last.
  - An app can't put a shortcut in Apple's app by itself. "Update the shortcut" opens a page (`ShortcutAddSheet`) with a picture of each step, and its button opens a new shortcut in Apple's app (`shortcuts://create-shortcut`): Edit, search POCKETS, tap "Add expense", and Apple names it and gives it our icon. The pictures (`app/public/shortcut`) are from iOS 27 in both languages: take them again if Apple changes that screen. Changing the questions never needs a new shortcut.
- **Apple Pay purchases (2026-12-29, `ios/Pockets/AddPurchase.swift`):** no server, key or dictionary. Settings → "Apple Pay purchases" (`sheets/WalletSheet.tsx`; the web keeps `QuickAddSheet`) hands over `ApplePay.shortcut`, which since iOS 27 carries Wallet's automation inside. It arrives turned off and only the person can turn it on (`shortcuts://automations`).
  - The file: `WFWorkflowTriggers` with `WFWalletTransactionTrigger`, and our action with Amount, Merchant and Card or Pass as text. The action needs its own `UUID`.
  - Shortcuts skips, without a word, the question of a parameter that isn't in `parameterSummary`: that's why the answers are listed there.
  - The purchase is written down before asking (`draft`), so closing the questions doesn't lose it. Unanswered ones are saved uncategorized with a notice, and never count as learned.
  - A store answered in full once fills itself in from the second visit (`storesBefore`), and with two the same the autofill lists it. Filed without a pocket it takes two, since the questions may have been closed halfway.
  - The simulator has no Wallet: test with a copy of the shortcut that passes fixed values. Only a real payment proves the automation.
  - Not in it: a friend you haven't used before, more than one friend, dollars and splitting into categories.
- **The shortcut's amount (2026-12-30):** Apple's own number box, with the iPhone's keyboard at the bottom. It doesn't write the thousands while you type; the next question shows the amount written out ("$16.000. ¿En qué lo gastaste?"). With a region that uses the decimal comma, Shortcuts itself drops the cents (16000,5 arrives as 16000, iOS 27, checked in Spanish and English): try again on newer versions. Asking as text keeps them, but opens the small full keyboard. Our own keypad was tried and taken out: iOS always draws what an app shows inside a shortcut at the top of the screen, and it can't be moved.
- **First open (2026-12-29):** one blue from Apple's launch screen (`Launch` colour, `Splash` image) to Home. The welcome's logo starts exactly where the launch screen had it, and the setup's band is that same blue slid up.
  - Its buttons are Apple's glass: `ui/StartGlass.tsx` marks them with `data-g`, `nativeStart` in `lib/native.ts` says where they are, `ios/Pockets/StartGlass.swift` draws them. One covered by a sheet or the keypad isn't drawn.
  - The simulator keeps showing a white launch screen when a copy is reinstalled under the same bundle id: check it with a new id.
- **What doesn't work inside the app yet:**
  - **Friends' notifications** (need Apple's push and the paid developer account), Sign in with Apple (paid account too), and whatever goes through the Worker until its `ALLOWED_ORIGIN` has `pockets://app`.
  - The Apple Pay video (it isn't packed). The app's data is separate from the Home Screen app's: bring it with a backup file or by signing in.
- **To look at it:** `ios/preview.sh` opens it in a Mac window without Xcode. With Xcode, open `ios/Pockets.xcodeproj`. It builds with Xcode 27.3 and was tried on a simulated iPhone 18 Pro on 2026-12-28 (tabs, an expense, the keyboard, backup, Excel, dark); and it opened on the owner's iPhone 16 Pro the same day. The bundle id is `com.pocketsbyrodar.app`.
- **To check the bar:** `node scripts/native-bar.cjs` in `app/` (dev server running).

## Things the iPhone doesn't let a web app do

| Today (web app) | Where it lives | In a real app |
|---|---|---|
| **Rotation can't be locked.** iOS ignores the manifest's `"orientation": "portrait"`, so a sideways phone shows a "Turn your phone upright" cover. Android does lock. (2026-12-05) | `.upright` in `index.html` and `styles.css` | Portrait only, set once in the project. Delete the cover. |
| **The Face ID lock is a passkey**, because a web app can't call Face ID. It only hides the app and doesn't encrypt anything. | `lib/lock.ts`, `ui/LockScreen.tsx` | Real Face ID (LocalAuthentication), and data kept in the encrypted keychain or file storage. |
| **Reminders need a server.** The phone works out the next 35 days, uploads them to the Cloudflare Worker, and its cron sends Web Push every 5 minutes. They only work after installing to the home screen (iOS 16.4+) and allowing them. If the app isn't opened for 35 days, they stop. | `lib/reminders.ts`, `lib/push.ts`, `public/sw.js`, `cloudflare/pockets-push.js` | Local notifications scheduled on the phone, with no server, exactly on time and with buttons ("Paid", "Remind me later"). Server push (APNs) only for friends and trips. |
| **Scheduled money moves and interest only run when the app is opened.** | `lib/schedule.ts`, `lib/interest.ts`, `lib/cdt.ts` (called from `App.tsx`) | Background refresh can apply them even if the app isn't opened. |
| **On the web, Apple Pay purchases go through a Shortcut and the Worker inbox**, because a Shortcut can't sign in to Firebase. The inbox key is the only lock. | `decisions.md` (Apple Pay, quick add), Worker `/q/<key>/…` | An App Intent: the "Transaction" automation calls Pockets directly. No inbox, no key. |
| **Haptics are only a short tick**, using a hidden iOS 18 switch, and only during a tap. | `ui/haptic.ts` | Real haptics of any kind (success, warning, soft, heavy). |
| **The status bar color is read only at start-up**, so it can't follow sheets or light/dark while the app runs. | `index.html`, `gotchas.md` (status bar) | The status bar is controlled per screen. |
| **Holding a pocket and dragging its money is hand-made**: the page has to stop scrolling by itself, and the menu and the drop are drawn by us. | `ui/PocketHold.tsx`, `ui/longPress.ts` | The system's hold menu (context menu) and drag and drop, with its haptics. |
| **Our own number keypad**, because the iPhone web keyboard is hard to control (comma vs. point, zoom under 16px). | `ui/AmountPad.tsx` | Can stay (it's liked), but the system keypad becomes an option. |
| **Friends and trips poll** for news, because Firestore lite has no live updates. | `lib/social.ts`, `decisions.md` | Live listeners or a silent push when something changes. |
| **Installing takes several steps** (Safari, Share, Add to Home Screen) with our own guide, and Safari always gets the website first. | `screens/InstallGuide.tsx`, `lib/handoff.ts` | One tap in the App Store. Delete the install guide and most of `handoff.ts`. |
| **New versions load by checking `version.json`** and reloading, because home-screen apps can keep old builds. | `lib/update.ts`, `vite.config.ts` | App Store updates (and maybe a "new version" notice). |
| **Data lives in IndexedDB**, which iOS can wipe if the phone runs out of space. That's why backup to file and cloud sync matter. | `lib/store.ts` | The app's own storage, which iOS doesn't wipe, plus iCloud backup. |
| **Liquid Glass is imitated: TO REPLACE with Apple's** (owner's request, 2026-12-22). The owner first wanted it clear, then calmer (2026-12-23): use the regular, frosted variant. A web page can blur and tint what's behind it, but on the iPhone it can't bend it like a lens, so ours is only for now. | `.lg` and `.drop` in `styles.css`, `ui/BottomBar.tsx`, `ui/BandPill.tsx` | Delete ours and use the real one, in its clear variant where the text stays readable: Apple's own tab bar, buttons and sheets come with it; the notice and the number pill ask for it (`glassEffect`). In a shell around this code (Capacitor), only the parts made native get it. |
| **Pull to refresh is hand-made.** | `App.tsx` (`ptr`), `styles.css` `.brand-coin` | The system's pull to refresh, or keep the coin. |

## Things only possible in a real app (ideas)

- **Home Screen widgets: twelve, drawn and compiled, not in the app yet (2026-12-30).** The app has its own two in `ios/Widget/` (2026-12-31); these are extra. Code in `ios/HomeWidgets/`; how to add them is in `docs/pc-todo.md` (3).
  - Safe to spend, Pockets, Bills to pay, Quick add, Until payday, Cards, Goals, Who owes whom, Net worth, This week's spending, Your streak. Each has four sizes, and the bigger one adds something instead of stretching. The other one, New expense, comes only small: a big + and what's left today; a touch opens the app on a new expense (owner's request).
  - **The page does the math, Swift only draws.** `lib/widgets.ts` builds seven days ahead (`buildSnaps`), so a widget is right tomorrow even if the app isn't opened. `lib/widgetSync.ts` hands them over and saves what was touched on the widgets (an expense, a paid bill). `Snap.swift` is the same shape: change both together.
  - With the eye off or the Face ID lock on, amounts go out as dots, because a widget is seen without unlocking the app.
  - Your streak counts like the Calendar (`lib/achievements.ts`), and its "I spent nothing" button marks the day the button was touched, even if the app opens days later. A day marked on any widget counts there at once, before the app has saved it.
  - Checked with Apple's compiler for iPhone (Xcode 27.1) and drawn on a Mac: 585 pictures (day, night, see-through, over budget, empty, dollars, English, huge numbers). **Not tried on a real iPhone.** The workflow that does it (`widgets.yml`) lives on the branch `claude/trusting-sagan-424d77`: push there and it compiles and draws. Don't bring it to main. If it says "not acquired by Runner", GitHub had no Mac free: run the failed jobs again. The owner's gallery with every picture: https://claude.ai/artifact/5xHLRtXwFzbyTo92cQMkU3
- Lock Screen widgets: "safe to spend today", the next bill.
- **A Live Activity in the Dynamic Island and on the Lock Screen** (owner's request, 2026-12-05): what's safe to spend today, live, always in view. During a vacation or trip, the trip's budget left (in its currency). A bill due today could show there too.
- Siri and Spotlight: "add an expense of 20 thousand".
- Bill cards in Apple Wallet.

## Choices made for "free and web" to look at again

- **Keys inside the app:** only the Firebase config. If POCKETS Plus includes stock prices, they go through our own server, never with a key in the app.
- **Firebase Spark (free plan)** and the **Cloudflare Worker** stand in for server functions. A real app with more users may need Blaze (paid) or one server for push, quick add and prices.
- **One code for phone and computer.** The website (`site/`) and the desktop version can stay web. Decide whether the app is native (Swift) or this same code inside a native shell (Capacitor), which reuses almost everything.

## App Store requirements to plan for

- Apple Developer account: about 99 USD a year.
- **Sign in with Apple:** since we offer Google sign-in, Apple asks for an equally private option. Sign in with Apple is the usual answer.
- **Deleting the account inside the app:** already done (`DeleteAccountBlock` in `sheets/MoneySheets.tsx`).
- A privacy policy page, and the "nutrition label" of what data we collect (Colombian law: Ley 1581 de 2012; see `security-review.md`).
- App review: it must feel like an app and not a website in a frame. The widgets and Face ID help.
