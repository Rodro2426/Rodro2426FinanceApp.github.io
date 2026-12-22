# Waiting on the owner's computer

Things only the owner can do, from a computer (Cloudflare, Firebase console, Apple). When the owner asks
"¿qué falta desde mi pc?", read this list back in plain Spanish, newest first, with the click-by-click steps.
Remove an item once the owner confirms it's done (and note it in `progress.md`).

## Tu lista corta (2026-12-22)

En este orden. Los pasos completos están más abajo, en la sección que dice cada línea.

- [ ] **Cloudflare:** publicar el servidor de avisos nuevo (1a). Unos 10 minutos.
- [ ] **Firebase:** publicar las reglas nuevas de la base de datos (1b), después del paso anterior.
- [ ] **Firebase → Authentication → Settings → Password policy:** mínimo 8 (hoy está en 6) (1c, punto 3).
- [ ] **Firebase → Authentication → Settings → Authorized domains:** quitar `localhost` (1c, punto 1).
- [ ] **Firebase → Authentication → Sign-in method:** revisar que **Phone** esté apagado (1c, punto 4).
- [ ] **Google Cloud → Credentials → Browser key:** que solo funcione desde tu página (1c, punto 4). Después, probar que
      puedes entrar con correo y con Google.
- [ ] **Política de privacidad:** llenar lo amarillo y que la lea un abogado (1d).

## 1. Security update: Worker, then rules, then console checks — added 2026-12-19

The app already shipped its half (it works with the old and the new Worker and rules). Do the steps **in this order**.

### 1a. Publish the new Worker (Cloudflare)
**Why:** today anyone with an account can send a notification with any text to anyone, and notification addresses
sit in public profiles. The new Worker builds every notification itself, checks the sender is really in that chat,
keeps device addresses private, limits how often each account can call it, and deletes everything on account deletion.
It also brings friend-request and debt notifications (the old item 1).
1. dash.cloudflare.com → Workers & Pages → `pockets-push` → **Edit code**.
2. Select all in `worker.js`, delete, paste the whole `cloudflare/pockets-push.js` from the repo → **Deploy**.
3. **Rate limit:** `pockets-push` → Settings → Bindings → **Add** → *Rate limiting* → name `LIMIT`, limit `60`,
   period `60` seconds → Save. (Without it the Worker still limits, but less exactly.)
4. **Variables:** Settings → Variables and secrets → check `ALLOWED_ORIGIN` is
   `https://rodro2426.github.io` (or delete it: that's the default). Don't add `ALLOW_LOCALHOST`.
5. **Logs:** Settings → Observability → Workers Logs → set sampling to 10% or off (logs can hold account ids).
6. Test: in POCKETS on the phone, Profile → Notifications → *Send a test*. Then a message between two phones.

### 1b. Publish the new Firestore rules (Firebase console)
**Why:** fake or hijacked trips, unlimited sizes, emails in public profiles, strangers' requests, block and report.
1. console.firebase.google.com → `pockets-rodar` → Firestore Database → **Rules**.
2. Select all, delete, paste the whole `docs/firestore.rules` (from `rules_version` to the end).
3. Before publishing: **Rules Playground** (button above the editor). Run the cases in
   `docs/security-review.md` → "Rules Playground tests" (Authenticated, add `email_verified: true` to the token).
   Plus: A → create `blocks/A_C` `{by:A, who:C, at:<now ms>}` → allow; then C → create `friendships/<sorted A,C>`
   → deny; A → create `reports/x` `{by:A, about:C, path:"profiles/C", reason:"spam", at:<now ms>}` → allow;
   A → get `reports/x` → deny.
   If a photo case errors on `matches` (very long text), tell Claude: it swaps the photo check for a size-only check.
4. **Publish**. Then open POCKETS: send a message, a GIF, a photo, add an expense to a trip, and sync. Tell Claude if
   anything says it couldn't save.
5. Reports arrive in Firestore Database → Data → `reports`. Look at them at least weekly (Apple asks for 24 h).

### 1c. Firebase console checks (AU-2)
(Seen from outside on 2026-12-22: item 2 is already on; items 1, 3 and 4 are still to do.)
1. Authentication → Settings → **Authorized domains**: keep only `rodro2426.github.io`, `pockets-rodar.firebaseapp.com`,
   `pockets-rodar.web.app`. Remove `localhost` once you're not testing.
2. Authentication → Settings → **User account management → Email enumeration protection**: On.
3. Authentication → Settings → **Password policy**: Require, minimum length 8 (the app now asks for 8).
4. console.cloud.google.com → project `pockets-rodar` → APIs & Services → Credentials → the "Browser key" →
   **Application restrictions: Websites** → add `https://rodro2426.github.io/*` and
   `https://pockets-rodar.firebaseapp.com/*` → Save.
   - Authentication → **Sign-in method**: only Email/Password and Google on. **Phone must be off** (someone could make
     Firebase send paid text messages).
5. **App Check (AU-1)**, optional for now: App Check → Register the web app with reCAPTCHA Enterprise, give Claude
   the site key, and Claude turns it on in the app. Don't press *Enforce* until Claude says the app sends the tokens.

### 1d. Privacy policy (lawyer)
`app/public/site/privacidad.html` is a draft. Fill the yellow parts (your name or company, ID, address, support email,
phone) — tell Claude the values — and have a lawyer read it once (Ley 1581 de 2012). Also register the database with
the SIC (RNBD) only if you become a company with more than 100,000 UVT in assets; a person doesn't need to.

## 2. App Store (needs a Mac)

- Apple Developer account (about 99 USD a year).
  - **Decide first: in your name or a company's.** Apple's rule 5.1.1(ix) says apps in regulated fields, banking and financial services included, should be sent by the company that gives the service, not a person. POCKETS doesn't hold or move money, so a person's account may be fine, but ask Apple before paying (developer.apple.com/contact).
- Sign in with Apple: set up in Apple Developer and in Firebase Auth (AS-2).
- Building the native app (Capacitor) needs Xcode on a Mac (AS-3, `docs/native-app.md`).
