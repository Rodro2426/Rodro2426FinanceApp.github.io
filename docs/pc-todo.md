# Waiting on the owner's computer

Things only the owner can do, from a computer (Cloudflare, Firebase console, Apple). When the owner asks
"¿qué falta desde mi pc?", read this list back in plain Spanish, newest first, with the click-by-click steps.
Remove an item once the owner confirms it's done (and note it in `progress.md`).

## Tu lista corta (2026-12-22)

En este orden. Los pasos completos están más abajo, en la sección que dice cada línea.

- [ ] **Los doce widgets nuevos:** ponerlos en la app desde Xcode, en tu Mac (3).
- [ ] **App del iPhone:** el ajuste de Cloudflare y el nombre en la ventana de Google (1e).
- [x] **Worker, dos títulos nuevos y mensaje para todos:** puesto en Cloudflare el 2027-01-01 (1f, 1g).
- [ ] **Política de privacidad:** en pausa (2026-12-28). Falta tu nombre completo, lo que diga el abogado y una frase por corregir (1d).

## 1. Security update: Worker, then rules, then console checks — added 2026-12-19

The app already shipped its half (it works with the old and the new Worker and rules). Do the steps **in this order**.

### 1a. New Worker: done 2026-12-28
Published, with the `LIMIT` rate limiter and logs off; the test notification arrived on the owner's iPhone.

### 1b. New Firestore rules: done 2026-12-28
Published by the owner, who then tested sync, a message, a GIF, a photo and a trip expense on the iPhone: all worked.
Reports arrive in Firestore Database → Data → `reports`. Look at them at least weekly (Apple asks for 24 h).

### 1c. Firebase console checks (AU-2): done 2026-12-28
The owner then signed in with Google and with email: both work.
Checked from outside: password minimum 8 and required, `localhost` off the authorized domains, only Email/Password and
Google sign-in on, and the Browser key only answers `rodro2426.github.io` and `pockets-rodar.firebaseapp.com`.
- Sign-in no longer works from the dev server (`localhost`). To test it there, add `localhost` to both lists for a while.
- A new web address, or the native app, must be added to the Browser key's websites and the authorized domains first.
- Google showed someone trying the key on its maps service (geocoding). POCKETS never uses it and Google already refused it.
- **App Check (AU-1)**, optional for now: App Check → Register the web app with reCAPTCHA Enterprise, give Claude
  the site key, and Claude turns it on in the app. Don't press *Enforce* until Claude says the app sends the tokens.

### 1d. Privacy policy (lawyer)
**On hold by the owner since 2026-12-28.** Decided: in the owner's own name, not a company's. City and support email are filled in.
Still open: full name (ask, don't guess), ID, address and phone (ask the lawyer which must be public), the 3 years for
unused accounts (nothing deletes them automatically yet) and the date.
**Fix before publishing as final:** it says of the cloud copy "Solo tú puedes leerla" / "only you can read it". Other users
can't, but the project owner can open it in the Firebase console. Proposed: "Ningún otro usuario puede leerla. Como
administradores del servicio podríamos acceder a ella técnicamente, y solo lo haríamos para darte soporte si lo pides o si
la ley lo exige." The owner hasn't approved this wording yet.
The same line is inside the app (`Tu privacidad`: "solo tu cuenta puede leerla", "Travels encrypted…" in `es.ts`): change both together.

`app/public/site/privacidad.html` is a draft. Fill the yellow parts (your name or company, ID, address, support email,
phone) — tell Claude the values — and have a lawyer read it once (Ley 1581 de 2012). Also register the database with
the SIC (RNBD) only if you become a company with more than 100,000 UVT in assets; a person doesn't need to.

## 1e. Accounts inside the iPhone app: registered 2026-12-28
The iPhone app is in Firebase (`com.pocketsbyrodar.app`, "POCKETS iPhone") and its key answers; the owner signed in on the iPhone the same day.
`GoogleService-Info.plist` lives in `ios/Pockets/`, out of git; if it's lost, download it again from Project settings → General → Your apps.
Still open:
- Firebase → Project settings → General → Public-facing name: Google's window says "project-223677884702"; it should say POCKETS.
- Cloudflare → Worker `pockets-push` → Settings → Variables: `ALLOWED_ORIGIN` = `https://rodro2426.github.io,capacitor://localhost,pockets://app`.
- Before the App Store: limit the iPhone app's key to its bundle id in Google Cloud (the page must then send the `X-Ios-Bundle-Identifier` header).

### 1f. Worker: the titles for a debt someone took on — added and done 2027-01-01
"Won't pay me back" tells the friend. With the Worker that is published now, the notice arrives with the right text but
the title "Debt payment" (or "New debt" when the debt is opened again). The new code says "Debt closed" and "Debt open again".
1. Open https://dash.cloudflare.com → **Workers & Pages** → **pockets-push** → **Edit code**.
2. Select everything in the editor, delete it, and paste the whole of `cloudflare/pockets-push.js` from this repo.
3. **Deploy**. The secrets, `SCHED` and `LIMIT` stay as they are.
4. In Pockets: Settings → Notifications → send the test. It should arrive.

### 1g. A message to everyone — added 2027-01-01
The Worker can send one notification to everybody with notifications on, in their language.
1. Cloudflare → **Storage & Databases** → **KV** → the namespace bound as `SCHED` → **Add entry**.
2. Key: `news`. Value, with a new `id` each time:
   `{"id":"2027","es":["Feliz año nuevo 🎉","Que este año tu plata te alcance para lo que sueñas. Gracias por usar POCKETS."],"en":["Happy New Year 🎉","May your money go as far as your dreams this year. Thank you for using POCKETS."]}`
3. It goes out within 5 minutes, about 30 devices each time. Nobody gets the same `id` twice. It also reaches phones that haven't opened the app since the registry changed (deployed 2027-01-01; the first version skipped them, 5 of 9 people).

## 2. App Store (needs a Mac)

- Apple Developer account (about 99 USD a year).
  - **Decide first: in your name or a company's.** Apple's rule 5.1.1(ix) says apps in regulated fields, banking and financial services included, should be sent by the company that gives the service, not a person. POCKETS doesn't hold or move money, so a person's account may be fine, but ask Apple before paying (developer.apple.com/contact).
- Sign in with Apple: set up in Apple Developer and in Firebase Auth (AS-2).
- Building the native app (Capacitor) needs Xcode on a Mac (AS-3, `docs/native-app.md`).

## 3. The twelve Home Screen widgets — added 2026-12-30 (needs the Mac)

Everything is in `ios/HomeWidgets/`, apart from the app, because the widgets the owner had already made in Xcode were never pushed to GitHub.
**First:** push that Xcode project (or show it to Claude on the Mac), and decide which widgets stay. Nothing here replaces them by itself.
The easiest way is to open the project with Claude on the Mac and say "sigue el punto 3 de pc-todo". By hand:

1. Xcode → File → New → Target → **Widget Extension**, named `HomeWidgets`, without the configuration intent or Live Activity. Skip this if there is already a widget target: use that one.
2. Delete the Swift file Xcode made there and add these from `ios/HomeWidgets/`: every `.swift` in the folder and in `Views/`, `Fonts/*.ttf`, `Sample.json` and `Localizable.xcstrings`. **Not** `App/` or `check/`.
3. In that target's Info, add **Fonts provided by application** (`UIAppFonts`) with the four `.ttf` names.
4. Signing & Capabilities → **App Groups**, in both targets (Pockets and the widgets): `group.com.pocketsbyrodar.app`.
5. Move `ios/HomeWidgets/App/WidgetBox.swift` into `ios/Pockets/` (Pockets target only).
6. In `ios/Pockets/Phone.swift`, inside `facts`, add `"widgets": true` to the dictionary, and before `default:` in the switch:
   ```swift
   case "widgets": return (WidgetBox.keep(body["json"] as? String ?? ""), nil)
   case "widgetsLeft": return (WidgetBox.left(), nil)
   case "widgetsTook": WidgetBox.took(body["ids"] as? [String] ?? []); return (true, nil)
   ```
7. In the Pockets target's Info → **URL Types**, add the scheme `pocketsapp`. In `PocketsApp.swift`, `.onOpenURL { url in … }` sends the part after `pocketsapp://open/` to the page the way a tapped reminder does (`link` in `Phone.swift`), with a `#` in front.
8. `npm run native` in `app/`, then run it on the iPhone. Open POCKETS once (that fills the widgets), then hold the Home Screen → Edit → Add Widget → POCKETS.

The almost-full-screen size needs iOS 27; the other three work from iOS 26.

## 4. After the version without chat is published
- **Finnhub and GIPHY:** delete or renew the two old keys in each account. They stay visible in the public code history.
- **Firestore rules:** once everyone has the new version, stop allowing new documents in `messages`, `media` and `dms`. Keep read and delete, because deleting an account cleans up old messages.

## 5. Turn on Claude for POCKETS Plus — added 2026-12-31 (only when the API is paid)

1. In the Claude Console, make an API key and set a monthly spending limit for the whole account.
2. Cloudflare > `pockets-push` > Edit code: paste the new `cloudflare/pockets-push.js`, Deploy.
3. Settings > Variables and Secrets: `ANTHROPIC_API_KEY` as a **secret**, and `AI_CAP_USD` (the most one person can spend a month, in dollars).
4. KV `SCHED`: add the key `plus:<account id>` with the value `1` for each person who has Plus.
5. In the code: give `AGENT` in `app/src/lib/brain.ts` the Worker's address, `PUSH_URL + '/ai'`, and show the bubble only to people with Plus (`hasAssistant`). The permission and the text on the Plus page are already there. Publish the Worker's new code first: `/ai` now takes the conversation and the tools, and answers as it's written.
