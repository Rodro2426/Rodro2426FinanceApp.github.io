# Waiting on the owner's computer

Things only the owner can do, from a computer (Cloudflare, Firebase console, Apple). When the owner asks
"¿qué falta desde mi pc?", read this list back in plain Spanish, newest first, with the click-by-click steps.
Remove an item once the owner confirms it's done (and note it in `progress.md`).

## Tu lista corta (2026-12-22)

En este orden. Los pasos completos están más abajo, en la sección que dice cada línea.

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

`app/public/site/privacidad.html` is a draft. Fill the yellow parts (your name or company, ID, address, support email,
phone) — tell Claude the values — and have a lawyer read it once (Ley 1581 de 2012). Also register the database with
the SIC (RNBD) only if you become a company with more than 100,000 UVT in assets; a person doesn't need to.

## 2. App Store (needs a Mac)

- Apple Developer account (about 99 USD a year).
  - **Decide first: in your name or a company's.** Apple's rule 5.1.1(ix) says apps in regulated fields, banking and financial services included, should be sent by the company that gives the service, not a person. POCKETS doesn't hold or move money, so a person's account may be fine, but ask Apple before paying (developer.apple.com/contact).
- Sign in with Apple: set up in Apple Developer and in Firebase Auth (AS-2).
- Building the native app (Capacitor) needs Xcode on a Mac (AS-3, `docs/native-app.md`).
