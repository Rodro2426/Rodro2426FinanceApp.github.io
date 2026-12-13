# Waiting on the owner's computer

Things only the owner can do, from a computer (Cloudflare, Firebase console, Apple). When the owner asks
"¿qué falta desde mi pc?", read this list back in plain Spanish, newest first, with the click-by-click steps.
Remove an item once the owner confirms it's done (and note it in `progress.md`).

## 1. Publish the Worker again (Cloudflare) — added 2026-12-09, updated 2026-12-13

**Why:** lock-screen notifications for **friend requests** (and when one is accepted) and for **debts** (a new one,
a payment, and when it's accepted). The app already asks for them (`notifyThread` with `fr:` and `debt:` threads in
`lib/social.ts`); the Worker that's live doesn't know those threads yet, so nothing arrives on the lock screen.
In-app, everything already shows when the app opens.

**Steps:**
1. dash.cloudflare.com → Workers & Pages → `pockets-push` → **Edit code**.
2. Select all in `worker.js`, delete, and paste the whole `cloudflare/pockets-push.js` from the repo (Claude gives
   the file to copy).
3. **Deploy**. Nothing else changes: the secret `VAPID_JWK`, the KV binding `SCHED` and the cron stay as they are.
4. Test with two phones: send a friend request, a debt, and a payment on that debt. Each should ring on the other phone.

No Firebase change is needed for this: the Worker reads `friendships/{id}` and `debts/{id}` as the sender, and the
current rules already let the two people read them.

## 2. Security before strangers and the App Store (Firebase + Cloudflare)

From `docs/security-review.md` (full review, 2026-12-11). Claude writes the code and rules; the owner pastes and publishes.
- **New Firestore rules** (section 4 of the review): test them in the Rules Playground with the cases in that section,
  then publish. Fixes FR-1 (fake or hijacked trips), FR-2 (size limits), and part of FR-3 to FR-6.
  Keep `docs/firestore.rules` in sync after publishing.
- **Worker fixes** WK-1 and WK-2 (anyone can push text to anyone; rate limits): Claude changes the Worker code first,
  then it's published the same way as item 1.
- **Firebase console checks** (AU-2): Auth settings, the API key's allowed websites, and App Check (AU-1).

## 3. App Store (needs a Mac)

- Apple Developer account (about 99 USD a year).
- Sign in with Apple: set up in Apple Developer and in Firebase Auth (AS-2).
- Building the native app (Capacitor) needs Xcode on a Mac (AS-3, `docs/native-app.md`).
