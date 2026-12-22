# Pockets security review

Full review written 2026-12-11, re-audited 2026-12-18 (section 2b), for the App Store release to strangers. It covers the Firestore rules, Firebase Auth,
the push Worker, the web app, device data, privacy law, App Store rules and dependencies. The older focused reviews,
**Shared debts** (2026-11-12) and **Quick add** (2026-11-09), are kept at the end of the file without changes.

How to read the status column:
- **Confirmed** means it was seen in the code or in `docs/firestore.rules`.
- **Needs owner check** means it depends on a console setting that can't be seen from here.

All rules findings assume `docs/firestore.rules` matches what is published. **First owner check:** in the Firebase
console, open Firestore Database, then Rules. Compare the text with `docs/firestore.rules` (saved 2026-11-12). If they
differ, paste the file's text and tell Claude.

## 1. Summary for the owner

For you and a few friends who trust each other, Pockets is in fairly good shape:
- Your own money data (`users/{uid}`) can only be read or changed by you.
- Shared debts and friendships are tied to the two people in them.
- No chat text, name or note can run code: React always shows them as plain text.
- The git history holds no private keys.

**Before strangers can download it, the "with friends" side has real holes.** Anyone who makes an account can put any
other user into a trip they made up. Any member of a trip can make themselves its owner, throw others out or delete it.
Anyone signed in can make other people's phones show a lock-screen notification with any text they like, because
notification addresses are public and the Worker doesn't check where they came from. Together, that's a ready-made
phishing tool ("Bancolombia: your account is blocked, call…").

Nothing limits the size or shape of chat messages, trips or profiles. One person can crash a chat for everyone in it,
or use up the free Firebase and Cloudflare quotas and take the app down for every user for the rest of the day.

Apple also has hard requirements that aren't met yet:
- Block and report for chats (rule 1.2).
- Sign in with Apple, because Google sign-in is offered (rule 4.8).
- A privacy policy, and account deletion that also removes your shared content (rule 5.1.1).

Colombian law (Ley 1581) also requires a privacy policy, recorded consent at sign-up, and a way to see, correct and
delete your data.

**None of this is a quick switch.** It is about four coding sessions (new rules, Worker limits, block and report, Sign in
with Apple, full deletion) plus about an hour of console clicks for you, and a lawyer's look at the privacy policy.

## 2. Findings

Ordered by real-world impact. **Blocker** means it must be fixed before strangers can sign up.

| ID | Severity | Area | Status (re-audit 2026-12-18) | Title |
|---|---|---|---|---|
| FR-1 | High (blocker) | Firestore rules | Fixed in code (rules file); waiting on owner: publish rules | Anyone can put any user in a trip; any member can make themselves owner, remove people or delete the trip |
| WK-1 | High (blocker) | Worker + rules | Fixed in code (Worker); waiting on owner: deploy Worker. Residual: RA-2, RA-4 | Anyone signed in can send lock-screen notifications with any text to any user |
| FR-2 | High (blocker) | Firestore rules | Fixed in code (rules file); waiting on owner: publish rules | No size or shape checks on messages, photos, trips, expenses, profiles or your own cloud copy |
| AU-1 | High (blocker) | Quotas | Open: Worker rate limits added (RA-3 weakens them); App Check and budget alerts waiting on owner | One account can use up the free Firestore or KV quota and stop the app for everyone (no App Check, no rate limits) |
| AS-1 | High (blocker) | App Store 1.2 | Fixed in code (block, report); residual RA-2; owner must read `reports` daily | Chats with strangers have no block, report or filter |
| AS-2 | High (blocker) | App Store 4.8 | Open | Google sign-in without Sign in with Apple |
| PR-1 | High (blocker) | Law / App Store 5.1.1 | Fixed in code (policy draft, consent checkbox); waiting on owner + lawyer to fill and review the policy | No privacy policy, no recorded consent, no "see my data" |
| PR-2 | High (blocker) | Deletion | Fixed in code (`wipeCloud`), works only once the new rules are published; residual RA-6, RA-7 | Delete account leaves messages, photos, trip membership, DMs, debts, a profile stub and Worker data behind |
| FR-3 | Medium | Privacy | Partly fixed: email leaves profiles on next open; push addresses moving to KV (RA-4); email lookup still by design | Any signed-in user can read any profile's email and notification addresses by id; the email lookup reveals who uses Pockets |
| AP-1 | Medium | Web app | Fixed in code (`safeImg`, `cleanMsg`) | Photos and GIFs from other people aren't checked: a friend can plant a tracking image that records your IP |
| FR-4 | Medium | Rules / app | Fixed in code (rules: DMs need an accepted friendship, names ≤ 60; block stops re-requests) | Unfriending doesn't stop DMs; declined requests can be resent forever; request names are unlimited |
| FR-5 | Medium | Rules | Fixed in code (rules: `verified()` on emails, requests, DMs, new trips; Worker /notify) | Accounts with an unconfirmed email can use every social feature |
| AS-3 | Medium (blocker for native) | Native shell | Open | Push, Google sign-in, Face ID lock, CORS and API key limits all change inside Capacitor |
| AU-2 | Medium | Firebase Auth | Waiting on owner (docs/pc-todo.md 1c); app asks for 8 characters | Email enumeration protection, 6-character passwords, authorized domains, API key restrictions |
| DV-1 | Medium | Backup | Fixed in code (optional AES-GCM password, quick-add key left out); small bug RA-8 | The backup file is plain JSON with everything, including the quick-add key |
| SC-1 | Medium | Bundled keys | Open | The shared Finnhub and GIPHY keys won't hold up at App Store scale (rate limits, terms of use) |
| FR-6 | Low | Rules | Partly fixed: friendship existence hidden; debt squat ignored but still blocks the real debt (RA-9); any member edits any expense (by design) | Others can learn whether two users are friends; any trip member can edit anyone's expense; debt ids can be squatted |
| WK-2 | Low | Worker | Fixed in code (auth_time, ALLOW_LOCALHOST gate, no error echo, push-host allowlist); waiting on deploy | Token check details, CORS allows any localhost, error text echoed, no push-host allowlist |
| AP-2 | Low | Web app | Fixed in code (CSP meta with hashes; framing hidden by script since 2026-12-22, see 2c) | No Content Security Policy; framing can't be blocked on GitHub Pages |
| DV-2 | Low | Device | Open by design (lock only hides the screen); logout clearing verified | Data on the phone isn't encrypted (the lock only hides the screen); small logout leftovers |
| AP-3 | Low | Photos | Partly fixed: GIF header checked, still sent as the original file (GIF carries no GPS) | A GIF picked from the phone is sent as the original file (not re-encoded) |
| SC-2 | Low | Supply chain | Fixed in code (`.github/dependabot.yml`); `npm audit` not re-run in this pass | No High or Critical advisory reaches the shipped app; dev-only Critical in vitest; no Dependabot |

## 2b. Re-audit of the security change (2026-12-18, uncommitted work)

**Summary for the owner.** The big holes from the 2026-12-11 review are closed in the code: new rules for trips,
sizes, friends and blocks; a Worker that writes notifications itself and keeps phone addresses private; full account
deletion; safe images; a password for backups; a privacy policy draft. Almost all of it only takes effect after you
publish the new Worker and the new rules (docs/pc-todo.md item 1). I checked every write the app makes against the new
rules and they pass, apart from the cases below. Nine new problems came from the change. Two would show up right away:
friends would stop seeing your new profile photo (RA-1), and bill reminders would stop updating if the app goes live
before the Worker (RA-5). One weakens the new block button: a blocked person can still make your phone ring (RA-2).

| ID | Severity | Area | Status | Title |
|---|---|---|---|---|
| RA-1 | Medium | CSP | Confirmed | The new security policy blocks publishing your profile photo |
| RA-2 | Medium | Worker | Confirmed | Blocking or unfriending someone doesn't stop their lock-screen notifications |
| RA-3 | Medium | Worker / quota | Confirmed + Needs owner check | One account can still use up the free KV writes, and the suggested `LIMIT` binding makes it easier |
| RA-4 | Medium | Privacy | Confirmed | Addresses of old phones stay in public profiles forever |
| RA-5 | Medium | Push | Confirmed | With the old Worker, the new app stops updating reminders (and the other way round) |
| RA-6 | Low | Rules / legacy data | Confirmed | Old trips or expenses with long text get frozen by the new size checks |
| RA-7 | Low | Deletion | Confirmed | Account deletion orphans the friend's own DM messages and leaves `blocks` behind |
| RA-8 | Low | Backup | Confirmed | Restoring a backup shows Apple Pay purchases "on" with an empty key |
| RA-9 | Low | Debts | Confirmed | A squatted debt id is now ignored, but the real debt can never be shared and shows an error at every sync |
| RA-10 | Low | Rules | Confirmed | Blocking someone twice fails (no `update` rule on `blocks`) |

### RA-1: The CSP blocks your profile photo (Medium, Confirmed)
- **Risk.** `publishPhoto` turns the photo into a blob with `fetch(photo)`, and the photo is a `data:` URL. The new
  policy's `connect-src` doesn't list `data:`, so in the live app the fetch is refused. The error is swallowed, so your
  friends never see a new or changed profile photo, and the app retries at every open. (The dev server has no CSP, so
  it only shows on the live site.)
- **Where.** `app/src/lib/social.ts:103`, `app/index.html:13`.
- **Fix (Claude).** Add `data:` to `connect-src` in `app/index.html`. It lets the page read data it already holds and
  can't send anything out. The other option is to decode the data URL without `fetch`.

### RA-2: Block doesn't stop lock-screen notifications (Medium, Confirmed)
- **Attack story.** You block someone who was bothering you. Their friendship is deleted, but `dms/{pair}` still lists
  you both. They post `/notify` with `thread: dm:<pair>` and any 140-character text, up to 20 times a minute. The
  Worker reads `dms/{pair}` (the rules allow it, because they're in `users`) and your phone rings. In a trip you both
  belong to, the same works with `#trip` notifications. The app's "hide their messages" filter can't help, because
  `sw.js` shows whatever the Worker sends. Apple's rule 1.2 expects blocking to stop this.
- **Where.** `cloudflare/pockets-push.js:133-153` (`notify`); `app/public/sw.js:6-9`.
- **Fix (Claude).**
  1. For `dm` threads, the Worker also reads `friendships/<pair>` with the sender's token and stops unless
     `status == 'accepted'` (one more read).
  2. For trips, `/subscribe` sends the person's `blocked` list (from `settings.blocked`) and the Worker stores it in
     `p:{uid}`. In `notify`, skip any recipient whose list includes the sender. `blockUser` and `unblockUser` call
     `/subscribe` again.

### RA-3: KV writes can still run out (Medium, Confirmed + Needs owner check)
- **Risk.** On the free plan you get 1,000 KV writes a day. `/subscribe` and `/schedule` write every time they're
  called, even when nothing changed, at 6 a minute each. One account looping both uses up the day's writes in about
  80 minutes. After that, reminders and quick add stop for everyone until the next day.
- **The suggested binding makes it worse.** `pc-todo.md` 1a step 3 sets `LIMIT` to 60 a minute. When the binding
  exists, `limited()` uses only that binding and ignores `PER_MIN`, so `/subscribe`, `/schedule`, `/test` and
  `/forget` each get 60 a minute.
- **Second cost.** For each recipient with no KV entry, `/notify` also reads their profile in Firestore. At 20 calls a
  minute to a 30-person trip, that is about 600 reads a minute.
- **Where.** `cloudflare/pockets-push.js:64-73`, `:191-207`, `:228-241`, `:160-168`.
- **Fix (Claude).**
  1. Always apply `PER_MIN` in memory, and use `LIMIT` only as an extra check:
     `if (env.LIMIT && !(await env.LIMIT.limit({key:\`${uid}:${path}\`})).success) return true;` and then the local
     counter.
  2. In `subscribe` and `schedule`, compare with the stored value and skip `put` when it's the same.
  3. Remove the profile fallback once RA-4 is done.
- **Owner check.** Cloudflare dashboard > Workers & Pages > Plans: confirm it says Free, so running out stops the
  service instead of adding to a bill.

### RA-4: Old phones' addresses stay public (Medium, Confirmed)
- **Risk.** `register()` removes only this device's entry from `profiles/{uid}.push`. Entries from phones that never
  open the new version (an old phone, a deleted home-screen icon) stay there forever. The rules still allow `push`,
  and any signed-in user can `get` a profile. So those addresses stay readable, and anyone who reads them can send
  notifications straight to those phones, without going through the Worker.
- **Where.** `app/src/lib/push.ts:51-56`, `app/src/lib/social.ts:89-92`, `docs/firestore.rules:55-58`.
- **Fix (Claude).**
  1. After a successful `/subscribe`, remove the whole map, not just this device:
     `updateDoc(profile, { push: deleteField() })`. Other updated phones move themselves on their next open, because
     `movePushAddress` reads the phone's own subscription, not the profile.
  2. A few weeks later, remove `'push'` from the profiles `hasOnly` rule, and remove `subsOf`'s profile fallback from
     the Worker.

### RA-5: The app and the Worker must go live together (Medium, Confirmed)
- **Risk.**
  - **New app, old Worker.** `/subscribe` returns 404, so `SAVED` is never set. `syncReminders` returns early when
    `SAVED !== '1'`, so bill and backup reminders stop updating. The old KV entries go on sending old reminders for
    up to 45 days.
  - **Old app (still cached on a phone), new Worker.** `/schedule` no longer accepts the `sub` sent with it, so
    reminders fail until that phone updates.
  - `pc-todo.md` says the app works with both Workers, and for reminders it doesn't.
- **Where.** `app/src/lib/push.ts:105-106`, `:120-123`.
- **Fix (Claude).** Until the Worker is updated everywhere, send `sub: sub.toJSON()` with `/schedule`, and drop the
  `SAVED` gate in `syncReminders` and `syncRemindersNow`. The new Worker ignores `sub`, so this is safe. Or the owner
  deploys the Worker within minutes of the app going live.

### RA-6: Old data that fails the new checks gets frozen (Low, Confirmed)
- **Risk.** Before this change, `createTrip` didn't cut names to 60 characters, and `saveItem` didn't cut
  descriptions to 120. `tripOk` and `itemOk` check the **whole** document on every update. So in a trip with a long
  name, these are all refused:
  - stamping `updatedAt` after an expense (the expense saves, but the user sees an error);
  - leaving the trip;
  - adding people;
  - account deletion's owner hand-over and leave.

  `addPeople` and the item step in `wipeCloud` are single batches, so one old long description blocks the whole batch.
- **Where.** `docs/firestore.rules:175-181`, `:216-222`; `app/src/lib/social.ts:300-306`;
  `app/src/lib/session.ts:75-87`.
- **Fix (Claude).**
  - When rewriting items in `addPeople` and `wipeCloud`, cut `desc` to 120.
  - In `loadTrips`, if a raw trip name is over 60 characters, rewrite it cut to 60. One write fixes it, because the
    rule checks the new value.
- **Owner check.** Firestore > Data > `trips`: look for any name longer than 60 characters.

### RA-7: Deletion leftovers (Low, Confirmed)
- **What's left.**
  - Deleting `dms/{pair}` (`session.ts:60`) makes the friend's own messages unreadable to them (`dmMember()` reads the
    deleted parent) and leaves them stored forever.
  - `blocks/{uid}_*` written by the deleted user stay.
  - `deleteTrip` deletes items but not messages and media, so they're orphaned. The owner can't delete others'
    messages under the rules.
- **Fix (Claude).**
  - Instead of deleting the DM parent, overwrite it: set `names[uid]` to "Deleted user", and drop `last` if
    `last.uid == uid`.
  - Delete the user's `blocks` documents (`get` by known ids from `settings.blocked`).
  - Let the trip owner delete `messages` and `media` (`|| get(trip).data.owner == me()`), and have `deleteTrip`
    remove them.

### RA-8: Restored backup and Apple Pay (Low, Confirmed)
- **Bug.** `forBackup` keeps the `quickAdd` object but with `key: ''`. After a restore, the sheet shows Apple Pay
  purchases as on (it checks `qa`), but the Shortcut links become `/q//…`, which return 404. The phone's real key is
  also replaced, and its inbox is never turned off.
- **Where.** `app/src/lib/backup.ts:29`, `:90`; `app/src/sheets/QuickAddSheet.tsx:110`.
- **Fix (Claude).** `restoreBackup`: `replaceData({ ...data, settings: { ...data.settings, quickAdd: getData().settings.quickAdd } })`.

### RA-9: Debt id squatting (Low, Confirmed)
- **Bug.** The fix in `planDebtSync` ignores a document whose people don't match. But the debt then lands in
  `creates`, `setDoc` turns into an update, and the rules refuse it. This repeats at every sync and sets the "Firebase
  refused this" error.
- **Where.** `app/src/lib/debtShare.ts:118-125`, `app/src/lib/social.ts:559`.
- **Fix (Claude).** When a create is refused and the id already belongs to someone else, give the local debt a new id
  and try again.

### RA-10: Block twice (Low, Confirmed)
- **Bug.** `blockUser` uses `setDoc`. If `blocks/{me}_{them}` already exists (because a sync from another phone was
  late, or an unblock failed), the write counts as an update. There is no `update` rule, so the whole block fails,
  and the friendship isn't removed either.
- **Where.** `docs/firestore.rules:241-247`, `app/src/lib/social.ts:176`.
- **Fix (Claude).** `allow create, update:` with the same conditions.

### Checked in this pass and fine
- **Every app write passes the new rules:**
  - profile writes (`email: deleteField()` keeps `hasOnly`);
  - `emails`, friend requests and accepting them;
  - DMs (the parent, messages, media);
  - trip creation (8 friends or fewer), `addPeople` (appended at the end, 5 or fewer), `leaveTrip` (fresh member
    list, not the owner), `updateTrip` (name, emoji, guests, names), `chatAt`;
  - item create and update (`createdBy` kept);
  - the `users/{uid}` chunks (`CHUNK` = 700,000; the ids match `[0-9]|[1-4][0-9]`);
  - `reports` and `blocks`.
- **The `wipeCloud` order works under the new rules:**
  1. Messages and media are deleted with `where uid ==` queries.
  2. Items are relinked while you're still a member.
  3. The owner hands the trip over (`owner in members`).
  4. You leave as a non-owner.
  5. Debts, friendships, `emails` (`resource.data.uid == me`), chunks, meta, then the profile are deleted.
  6. `/forget` and `quickAddOff` run before `deleteUser`.
- **Worker:**
  - The token check covers the RS256 signature, `kid` with a refetch, `iss`, `aud`, `exp`, `iat` and `auth_time`.
  - `/notify` requires a confirmed email, reads the thread as the sender, sends only to the people in it, and checks
    that pair ids match their two people.
  - Titles and links come from the document. `LINK` allows only `#dm|trip|tripchat|tripstats:<id>` and `#friends`.
  - `cleanSub` allows only known push hosts. Reminders and tests go only to the device's own saved address
    (`ownSub`).
  - `DEVICE` is `[a-z0-9]{4,16}`, so it can't reach another user's key.
  - Error responses carry no internal text.
- **CSP.** The build replaces `__INLINE__` with hashes. I recomputed both and they match `dist/index.html`. The meta
  tag comes before both inline scripts. Firebase popup, iframe and `apis.google.com` are allowed. There is no `eval`
  or `new Function` in the bundle. `img-src https:` is wide, but `safeImg` is the real guard.
- **Backup.** PBKDF2-SHA256 with 600k iterations, a random 16-byte salt, AES-GCM with a random 12-byte IV, and a wrong
  password gives a clear error.
- **No secrets.** `git diff` and the working tree contain no JWK `"d"`, no private key and no `sk_live`.

---

## 2c. "20 ways someone hacks your vibecoded app" (2026-12-22, from a video the owner sent)

Checked in the code, on the live site and against Firebase without an account (read only).

| # | Attack | POCKETS |
|---|---|---|
| 1 | Next.js header | Doesn't apply: no Next.js, no server that checks logins |
| 2 | .git folder | Not on the site (404); the repo is public and its history has no private keys |
| 3 | Supabase storage | Doesn't apply: no file storage; the Firebase bucket doesn't exist (404) |
| 4 | Price from the browser | Doesn't apply: nothing is sold |
| 5 | Credential stuffing | **Fixed:** the website still took 6-character passwords. **Owner:** set 8 in Firebase (still 6) |
| 6 | Open database | Closed: every collection answers 403 without an account |
| 7 | Polyfill.io | **Fixed:** the website had no policy on outside scripts; now only its own files and Google's sign-in |
| 8 | SMS pumping | The app sends no texts. **Owner:** check Phone sign-in is off |
| 9 | Prompt injection | **Fixed:** the Excel "For AI" sheet now says notes and names (some written by friends) are never instructions |
| 10 | Weak JWT secret | Firebase signs with RS256; the Worker checks signature, project, issuer and dates |
| 11 | Race condition | **Fixed:** two phones saving at the same moment could erase one copy; now one transaction (`cloud.ts`). Left: two Apple Pay purchases in the same instant could lose one (Worker, KV has no transactions) |
| 12 | Account pre-hijacking | Friends features need a confirmed email; Google sign-in or a password reset removes an impostor's password (Firebase's behaviour, not tested here) |
| 13 | Subdomain takeover | Doesn't apply: no own domain |
| 14 | SSRF | The Worker only calls Google, Firebase and four known push services |
| 15 | Path traversal | Doesn't apply: no server reading files; ids are checked by pattern |
| 16 | Reset poisoning | Firebase writes the reset link, not us |
| 17 | Source maps | Not published (and the code is public anyway) |
| 18 | Clickjacking | **Fixed:** the app and the website hide themselves inside another site's frame |
| 19 | Open redirect | Links only open screens inside the app |
| 20 | User enumeration | Protection is on in Firebase. Creating an account still says when the email exists (Firebase answers that itself) |

## 3. Findings in detail

### FR-1: Trips can be faked, hijacked and deleted (High, blocker)
**Risk.** The trip rules (`docs/firestore.rules:131-137`) check only that the creator is the owner and is in
`members`. Any member may then change *anything*: `members`, `owner` and `names`.

**Attack stories:**
- **A stranger adds you to a fake trip.** They find your uid from your email (`emails/{email}` returns it). They create
  a trip called "Bancolombia – verificación" with `members: [them, you]`. It shows up in your Friends & trips list, with
  a "you were added" notification, chat messages and photos. No friendship is needed.
- **A trip member takes over a trip.** They set `owner` to themselves, remove everyone else from `members` (so you lose
  the trip and its balances), then delete it.
- **A member adds a stranger.** They add someone who isn't anybody's friend, and that person reads the whole trip
  history, chat and photos. The app only offers the adder's own friends (`TripPeopleSheet`), but the rules don't check
  that.

**Where.**
- `docs/firestore.rules:131-137`.
- The app side: `createTrip` (`app/src/lib/social.ts:176-186`), `addPeople` (`social.ts:194-220`) and "Leave trip"
  (`app/src/screens/Social.tsx:380`).

**What the app really needs:**
- **Create:** you, plus friends you picked.
- **Update:** rename and other edits, the stamps `updatedAt`/`chatAt`, adding your own friends at the end of
  `members`, and leaving (removing only yourself).
- **Delete:** the owner only.

**Fix.** Use the rules in section 4. Members can only be added at the end, five at a time, and each new one must be an
accepted friend of the person adding them. A member can only remove themselves. Only the owner can hand ownership to
another member (needed for PR-2). The trip is limited to 30 members, 30 guests, a 60-character name and a 16-character
emoji.
- **Claude, app side:** cap a new trip at 8 friends (add more afterwards), and slice names to 60 characters.
- **Owner:** paste the rules.

### WK-1: Anyone can push any text to anyone's lock screen (High, blocker)
**Risk.** There are four ways in, and each works on its own:
1. **Fake trips.** `/notify` (`cloudflare/pockets-push.js:56-82`) sends to the `members` of whatever trip the caller
   names. With FR-1, anyone can make a trip containing up to 49 victims and send any title and body to all of them,
   over and over. Nothing limits the rate.
2. **Any document with a `members` field.** `thread` isn't validated, so the Worker reads `trips/${thread}`. A thread
   such as `<tripId>/items/<itemId>` makes it read a trip *expense* that the attacker wrote with their own
   `members: [anyone…]` field (expenses accept any fields). Paths with `..` are also accepted. This keeps working even
   after FR-1 is fixed.
3. **`/schedule` and `/test` accept any subscription** (`pockets-push.js:94-105` and `128-132`). Every user's push
   subscriptions can be read from `profiles/{uid}.push` (FR-3). So anyone signed in can copy yours and post it to
   `/schedule` with 60 reminders of their own text. The cron then delivers them to your phone, signed with Pockets' key.
   Using a new `device` value each time gives unlimited entries.
4. **The text comes from the sender.** Title and body are taken from the request (`pockets-push.js:74`), so a
   notification can claim to be from Pockets, a bank or the DIAN.

**Attack story.** Someone signs up, reads your profile and sends "Pockets: your card was blocked, call 601…" to your lock
screen every 5 minutes.

**Fix (Claude, in the Worker):**
- **Check the `thread` format** before reading anything:
  ```js
  const ID = /^[A-Za-z0-9]{15,40}$/, PAIR = /^[A-Za-z0-9]{15,40}_[A-Za-z0-9]{15,40}$/;
  const kind = thread.startsWith('dm:') ? 'dm' : thread.startsWith('fr:') ? 'fr' : 'trip';
  const id = kind === 'trip' ? thread : thread.slice(3);
  if (!(kind === 'trip' ? ID : PAIR).test(id)) return { sent: 0, error: 'bad thread' };
  ```
  For `dm` and `fr`, also require `id === [...people].sort().join('_')`. Send to at most 30 people.
- **Build the title on the Worker.** Use the trip's `name` field that it just read for trips, and the sender's profile
  `name` for DMs and requests. Cap the body at 140 characters. Accept `url` only if it matches
  `/^#(dm|trip|tripchat|tripstats):[A-Za-z0-9_]{1,90}$|^#friends$/`, otherwise send an empty url.
- **Fix `/schedule` and `/test`:**
  - Accept a subscription only if its endpoint is already in the caller's own profile `push` map. Read
    `profiles/${uid}` with the caller's token and compare the endpoints.
  - Accept only push-service hosts: `web.push.apple.com`, `fcm.googleapis.com`, `updates.push.services.mozilla.com`
    and `*.notify.windows.com`.
  - Require `device` to match `^[a-z0-9]{6,16}$`.
- **Rate limits.** Add a Workers rate-limiting binding, keyed by uid, for example `/notify` 20 a minute, `/schedule`
  6 a minute, `/test` 3 a minute:
  ```js
  if (env.LIMIT && !(await env.LIMIT.limit({ key: `${uid}:${url.pathname}` })).success) return json({ error: 'slow down' }, 429, cors);
  ```
- **Better, together with FR-3:** move push subscriptions out of Firestore into KV (`p:{uid}`, written by a new signed
  `/subscribe` call). `/notify` then reads them from KV, and nobody else can see them.

**Owner (Cloudflare):**
1. Workers & Pages → `pockets-push` → Settings → Bindings → Add → **Rate limiting**, named `LIMIT`.
2. If the dashboard doesn't offer it, Claude will prepare a `wrangler.toml` with a `[[ratelimits]]` block and walk you
   through one `npx wrangler deploy`.

### FR-2: No size or shape checks (High, blocker)
**Risk.** The rules check `text` size on messages and `data` size on media, and nothing else. In particular:
- `name`, `img`, `gif` and any extra field on messages.
- Anything on trips, trip expenses, profiles or `dms/{pair}`.
- How many documents you write under `users/{uid}/**`.

**Attack stories:**
- **A friend crashes a chat.** They send a message whose `name` is a map instead of text. React can't draw an object
  (`{m.name}`, `app/src/screens/TripExtras.tsx:199`). Only sheets have an error boundary (`app/src/App.tsx:99`), not
  pages, so every member's app goes white whenever the chat opens.
- **A friend fills a chat with huge data.** They send 1 MB `img.thumb` strings that every member downloads on every
  poll.
- **A brand-new account uses up the storage.** It writes thousands of 1 MB documents under its own
  `users/{uid}/anything` and fills the Spark plan's 1 GiB (AU-1).

**Fix:**
- **Owner:** paste the rules in section 4. They add `msgOk`, `mediaOk`, `tripOk`, `itemOk`, profile, DM and friendship
  checks, and limit `users/{uid}` to `meta/state` plus at most 20 chunks.
  - Before pasting, check your own size: Firestore → Data → `users` → your uid → `meta` → `state` → `size` should be
    under 14,000,000. If it's bigger, tell Claude to raise the chunk limit.
- **Claude, app side:**
  - When reading, coerce message and trip fields to strings and numbers (`String(x.name ?? '').slice(0, 60)`), as
    `cleanDoc` already does for debts.
  - Wrap each page in the same error boundary sheets use.
  - Slice `myName()` to 60 characters and trip expense `desc` to 120.

### AU-1: One account can take the app down for everyone (High, blocker)
**Risk.** On the free Spark plan, each quota is shared by every user of the project:
- **Firestore:** 50,000 reads, 20,000 writes and 20,000 deletes a day, and 1 GiB stored.
- **Cloudflare KV:** 1,000 writes and 1,000 lists a day.

When a quota runs out, the service refuses requests until it resets. Sign-up is open to anyone, and the Firebase config
is public by design. So a script with one account can loop reads or writes, or loop `/schedule` on the Worker, and
sync, chats and reminders stop for everyone until the next day. Rules can check shapes, but they can't count requests.
App Check is the standard defence.

**Where.** Rules in general, plus `/schedule` in `cloudflare/pockets-push.js:94-105`, which writes to KV on every call
with no per-user limit.

**Fix:**
1. **App Check (Claude + owner):**
   - **Owner:** Firebase console → Build → **App Check** → Apps → your web app → **reCAPTCHA Enterprise**. Follow the
     link to create a site key for `rodro2426.github.io`. For the iPhone app later, register the iOS app with
     **App Attest**.
   - **Claude:** adds `initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(key), isTokenAutoRefreshEnabled: true })`
     in `cloud.ts`.
   - **Owner:** watch App Check → APIs → Cloud Firestore for a week, then press **Enforce** (do the same for
     Authentication).
   - The Worker should also require an `X-Firebase-AppCheck` header and verify it against
     `https://firebaseappcheck.googleapis.com/v1/jwks`, using the same JWT code as `verifyFirebaseToken`.
2. **Worker rate limits:** see WK-1.
3. **Watch usage.** **Owner:** Firestore Database → **Usage**; and Cloudflare → Workers & Pages → KV → `SCHED` →
   Metrics. Look once a week after launch.
4. **If you move to the Blaze plan** (which you'll need for more users): Google Cloud console → Billing → **Budgets &
   alerts** → Create budget, e.g. US$5, with alerts at 50%, 90% and 100% sent to your email. A budget only warns; it
   doesn't stop spending. On Spark there is no bill, only outages.

### AS-1: No block, report or filter in chats (High, blocker for the App Store)
**Risk.** Apple's guideline 1.2 (user-generated content) requires all of the following for any app where users can
send each other text or photos:
- A way to filter objectionable material.
- A way to report offensive content, with action within 24 hours.
- A way to block abusive users.
- Published contact information.

Pockets has chats, DMs, photos, GIFs, trip names and friend requests, and none of these.

**Fix (Claude):**
- **Block.** A "Block" button on a friend, a request and a DM. It deletes the friendship and writes
  `blocks/{me}_{them}`. The rules then deny new requests from them (add
  `!exists(/databases/$(database)/documents/blocks/$(other + '_' + me()))` to friendship create), and the app hides
  their messages.
- **Report.** Press-and-hold on a message or photo, then "Report". It writes `reports/{id}`
  `{ by, about, path, reason, at }`, with rule `allow create: if verified() && request.resource.data.by == me()` and no
  read. Also email the owner: the Worker can forward it.
- **Owner:** answer reports within 24 hours, and put a support email in the app and in App Store Connect.
- **GIFs** already use GIPHY `rating=pg-13` (`app/src/lib/chatMedia.ts:61`). Keep it, or use `pg`.

### AS-2: Sign in with Apple is required (High, blocker for the App Store)
**Risk.** Guideline 4.8 says that an app offering a third-party login (Google, `app/src/lib/cloud.ts:163`) must also
offer an equivalent privacy-focused login. In practice that means Sign in with Apple, including "Hide my email".
Email and password alone don't count.

**Fix:**
- **Owner:**
  1. Apple Developer → Certificates, IDs & Profiles → your App ID → enable **Sign in with Apple**.
  2. Keys → create a key with Sign in with Apple and download the `.p8`. Never commit it.
  3. Firebase console → Authentication → Sign-in method → **Apple** → enable, then fill in the Services ID, Team ID,
     Key ID and the `.p8`.
- **Claude:** native Apple sign-in through `@capacitor-firebase/authentication` (popups don't work inside the app, see
  AS-3).
- **Hide-my-email addresses:** a `privaterelay.appleid.com` address works for the friend lookup but isn't the person's
  real address. Add a hint: "Friends find you by this email: share it with them".

### PR-1: Privacy policy, consent and access (High, blocker)
**Risk.** Ley 1581 de 2012 and Decreto 1377 de 2013 (now in Decreto 1074 de 2015) require:
- A written *política de tratamiento de datos*.
- Prior, express and informed consent that you can prove.
- Ways for people to see (consulta), correct, update and delete (reclamo) their data.

Apple requires a privacy policy link in App Store Connect and inside the app (5.1.1(i)), and an accurate privacy
"nutrition label".

What exists today:
- **Missing:**
  - The website only has a marketing "Privacidad" tile (`app/public/site/index.html:125`), not a policy.
  - Sign-up (`signUp`, `app/src/lib/cloud.ts:149`) records no consent.
- **Partly there:**
  - "See my data": the Excel export covers your own data, but not what others can see about you.
  - Correct: you can edit everything.
  - Delete: see PR-2.

**Fix:**
- **Owner, with a lawyer:** write the policy (Spanish first, plus English) and host it at `site/privacidad.html`. It
  must include:
  - **Who is responsible:** your full name or company, NIT/CC, city, address, email and phone.
  - **What is collected:** the inventory in section 6.
  - **Purposes:** running the budget, cloud sync, friends and trips, notifications.
  - **Rights:** knowing, updating, correcting, proof of consent, being told how the data is used, complaining to the
    SIC, revoking consent and deleting.
  - **How to exercise them:** an email address. Queries are answered within 10 business days, complaints within 15.
  - **International transfers:** Google (USA) and Cloudflare (global).
  - **Minors:** no accounts under 18, or with a guardian's consent.
  - **Validity date.**
- **Claude:**
  - Add a required checkbox at sign-up: "I accept the privacy policy and the processing of my data" (*Acepto la
    política de tratamiento de datos personales*), with a link.
  - Save `consent: { at, version }` in `users/{uid}/meta/state`. That's allowed once `meta/state`'s `hasOnly` in
    section 4 includes `consent`.
  - Put links to the policy in Profile and on the welcome screen.
- **SIC national database registry (RNBD):** under Decreto 090 de 2018, registration is required only for companies and
  non-profits with total assets over 100,000 UVT, and for public entities. A natural person with a small app is
  normally not required to register. Ask the lawyer to confirm, especially if you create a SAS.
- **Breaches:** if data ever leaks, Ley 1581 requires reporting it to the SIC (through the RNBD's incident report) as
  soon as you know. Write down who you would call.
- **Special data:** money data isn't "sensitive" under Ley 1581 (art. 5). Face ID never leaves the phone; Apple keeps
  it and Pockets never gets biometrics. Say that in the policy.
- This is not legal advice. Have a Colombian data-protection lawyer review the policy and the consent text.

### PR-2: Account deletion is incomplete (High, blocker)
**Risk.** `deleteAccountAndClear` (`app/src/lib/session.ts:32-52`) deletes the cloud copy, friendships and the email
lookup, replaces the profile with a "Deleted account" stub (the rules don't allow deleting it), and deletes the Auth
user. That's good. It leaves behind:
- Your chat messages and photos in trips and DMs, including your name.
- Your uid and name in every trip's `members`/`names`.
- `dms/{pair}` documents, which hold your name and last message preview.
- Shared `debts` documents.
- The profile stub.
- Worker KV reminders for your **other** devices, which keep sending your bill names to those phones for up to 45
  days. Only this phone's entry is removed, and only if notifications are still allowed.
- The quick-add inbox: `qm:` keeps pocket and account names for 400 days. `quickAddOff` isn't called.

Apple 5.1.1(v) requires deleting the account *and its associated data*, and Ley 1581 gives the right to deletion.
Content that other people need, such as the trip ledger, may stay if it is anonymised, and the app must say so.

**Fix:**
- **Claude, in `wipeCloud`:**
  1. Delete your own messages and media in every DM and trip (`where('uid','==',uid)`).
  2. In each trip:
     - If you're the owner and others remain, hand `owner` to another member.
     - Then replace yourself with a guest `{ id: 'g:gone-<n>', name: 'Deleted user' }` using `relinkPerson`, so
       balances still add up, and leave.
     - Delete trips where you're alone.
  3. Delete `debts` and `dms` documents you're in.
  4. Delete the profile.
  5. Call `quickAddOff(key)`.
  6. Call a new Worker `/forget` (signed) that deletes every `s:{uid}:*` key (one KV list) and `p:{uid}`.
  7. Finally call `deleteUser`.
- **Rules:** the section 4 rules allow `profiles` delete, `dms` delete by either person, and an owner transfer.
- **Text:** "Your messages and photos are deleted. In shared trips, your expenses stay as 'Deleted user' so your
  friends' balances still add up." (*Tus mensajes y fotos se borran. En los viajes compartidos tus gastos quedan como
  "Usuario eliminado" para que las cuentas de tus amigos sigan cuadrando.*)
- **Data not touched by the user for a long time:** state a retention period in the policy (e.g. accounts inactive for
  3 years are deleted).

### FR-3: Profiles show email and notification addresses; email lookup reveals users (Medium)
**Risk.** `profiles/{uid}` can be read by **any** signed-in user who knows the uid (`docs/firestore.rules:18-21`). It
holds `email` and the `push` map (`social.ts:55` and `63`). Uids leak easily: through shared trips (a friend's friend
sees yours), friendships, and `emails/{email}`.

`emails/{email}` (`rules:24-31`) tells anyone signed in whether that email has a Pockets account, plus its uid and name.
That reveals someone uses a finance app, and it's the first step of FR-1 and WK-1.

**Fix (smallest change):**
1. **Stop writing `email` to the profile** (`ensureProfile`). Friends already get the email in the friendship document.
2. **Move `push` to the Worker's KV** (WK-1). If Firestore must stay, use `profiles/{uid}/private/push`, readable only
   by the owner; the Worker would then need a service account.
3. **Keep the email lookup** (it's the feature), but:
   - only for verified accounts (`verified()` in section 4);
   - with App Check;
   - with a Worker or app rate limit of 20 lookups a day;
   - with the name dropped from `emails/` (the friendship document carries it).

### AP-1: Images from other people aren't checked (Medium)
**Risk.** These are put straight into `<img src>` with no check:
- `m.gif.url`, `m.gif.big` and `m.img.thumb` (`app/src/screens/ChatMedia.tsx:11`, `25`, `47`).
- Profile photos (`social.ts:91` → `Fill`, `app/src/ui/bits.tsx:119-123`).

**Attack story.** A friend writes a message (or sets their profile photo) with `gif.url = "https://their-server/p.gif"`.
Every time you open the chat, or any screen showing their avatar, your phone loads it, and their server logs your IP
address (roughly where you are), the time and the phone model. `javascript:` URLs don't run in `<img>`, and SVG in
`<img>` can't run scripts, so it's a privacy leak, not code execution.

**Fix (Claude):** one helper, applied when reading in `social.ts` (`loadMessages`, `loadPhotos`, `checkDmActivity`,
`checkTripActivity`):
```ts
export const safeImg = (s: unknown): string | null =>
  typeof s === 'string' && (/^data:image\/(jpeg|png|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(s)
    || /^https:\/\/(media\d?|i)\.giphy\.com\/[\w\-./?=&%]+$/.test(s)) ? s : null;
```
Profile photos should accept `data:image/` only. The section 4 rules enforce the same thing on write.

### FR-4: Blocking doesn't exist; unfriending doesn't stop DMs (Medium)
**Risk:**
- **Unfriending doesn't stop DMs.** DM message create (`rules:64-68`) checks only that you're in `dms/{pair}.users`.
  After you unfriend someone, they can keep messaging you in the old thread, with lock-screen pushes.
- **Declining doesn't stop requests.** Declining deletes the request (`removeFriend`), so a stranger can send it again
  every minute, each time with a push.
- **Request names are unlimited.** A friend request's `names` map has no size limit, so the request (and its push) can
  say anything.

**Fix:**
- The section 4 rules check that the friendship is still accepted for every new DM message and photo, and limit names
  to 60 characters.
- Block (AS-1) stops requests from coming back.

### FR-5: Unconfirmed emails can use social features (Medium)
**Risk.** Only `emails/` requires `email_verified`. A throwaway account with a fake email can create trips, send
requests, chat and call the Worker.

**Fix:** use `verified()` on social creates (section 4). Google and Apple accounts are already verified. Also require it
in the Worker's `/notify`: `claims.email_verified === true`.

### AS-3: What changes inside a native shell (Capacitor) (Medium, blocker for the native build)
Plan these before building the iPhone app, or features will silently stop working:
- **Push.** Web Push doesn't work inside an App Store app's web view. You need APNs through
  `@capacitor/push-notifications`.
  - The Worker then signs APNs requests with a `.p8` key. That's a new secret: Cloudflare secret `APNS_KEY`, never in
    git.
  - Device tokens should live in KV (`p:{uid}`), not in profiles.
- **Google and Apple sign-in.** `signInWithPopup` doesn't work in WKWebView. Use `@capacitor-firebase/authentication`,
  which needs `GoogleService-Info.plist` (public config, like the web config).
- **Origin.** The app's origin becomes `capacitor://localhost`.
  - Add it to the Worker's `ALLOWED_ORIGIN`.
  - Add `localhost` to Firebase authorized domains (already there for development).
  - Make sure `handoff.ts` and `update.ts` don't assume `github.io`.
- **API key restriction.** A key limited by website (HTTP referrer) won't work from the app. Create a second key for iOS
  restricted to your **bundle ID**, or move App Check (App Attest) to the front.
- **Face ID lock.** WebAuthn inside WKWebView needs an Associated Domains entitlement. Use a native biometrics plugin
  (LocalAuthentication) instead. Native also lets you store the data in a file with iOS Data Protection
  ("complete until first unlock" or "complete"), which gives real encryption at rest.
- **Updates.** The self-reload from `version.json` (`update.ts`) can't be used to change the app's purpose after review.
  Keep new features to App Store updates (guideline 2.5.2).
- **Encryption export question.** Answer that the app uses only standard encryption (HTTPS and the OS), and set
  `ITSAppUsesNonExemptEncryption = NO`.

### AU-2: Firebase Auth and Google Cloud settings (Medium, Needs owner check)
Steps for you, about 20 minutes:
1. **Authorized domains.** Firebase console → **Authentication** → **Settings** → **Authorized domains**. Keep only:
   - `rodro2426.github.io`
   - `localhost`
   - `pockets-rodar.firebaseapp.com`, needed for sign-in. Remove anything else, such as `pockets-rodar.web.app` if you
     don't use it.
2. **Email enumeration protection.** Same Settings page → **User actions** → turn on **Email enumeration protection**.
   After that, "Wrong email or password" is the only answer, which matches `friendly()` in `cloud.ts:138`.
3. **Password policy.**
   - Today the only rule is Firebase's minimum of 6 characters (`cloud.ts:142`).
   - If Settings shows **Password policy**, require at least 10 characters with a letter and a number, and enforce it.
   - If it isn't offered on your plan, tell Claude, who will check length (≥ 10) in the sign-up form.
4. **Sign-in methods.** Authentication → **Sign-in method**: only Email/Password, Google and, later, Apple are on;
   Anonymous and Phone are off.
5. **Email templates.** Authentication → **Templates**: the sender name says Pockets, and the reply-to is your support
   email.
6. **Restrict the API key.** Google Cloud console (console.cloud.google.com), project **pockets-rodar** → **APIs &
   Services** → **Credentials**:
   1. Open "Browser key (auto created by Firebase)" (the one starting `AIzaSyBSxM`).
   2. **Application restrictions:** Websites. Add `https://rodro2426.github.io/*` and `http://localhost:5199/*`.
   3. **API restrictions:** Restrict key. Pick **Identity Toolkit API**, **Token Service API**, **Cloud Firestore
      API** and (once App Check is used) **Firebase App Check API**.
   4. Save, then wait 5 minutes and test sign-in and sync on the live site.
7. **Usage alerts.** Firebase console → project settings → **Usage and billing** → Details & settings. On Spark,
   just look at it. On Blaze, set a budget (AU-1).

### DV-1: The backup file is plain text (Medium)
**Risk.** `makeBackup` (`app/src/lib/backup.ts:15-19`) writes the whole `Data` as readable JSON: every balance,
expense, debt, photo and note, plus `settings.quickAdd.key`. A backup emailed to yourself, saved in a shared iCloud
folder or left on a work computer can be read by anyone who gets the file.

**Fix (Claude):** add an optional passphrase. Without one the file stays as today; with one it uses WebCrypto:
```ts
async function lockBackup(json: string, pass: string) {
  const te = new TextEncoder(), salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600_000, hash: 'SHA-256' }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(json)));
  return { app: 'pockets', format: 2, kdf: 'PBKDF2-SHA256', iter: 600_000, salt: b64(salt), iv: b64(iv), data: b64(ct) };
}
```
`readBackup` asks for the passphrase when `format === 2`.

Also:
- Leave `settings.quickAdd.key` out of every backup, and make a new key after a restore (QA-5 and QA-6).

Wording:
- **Button:** "Protect with a password" / *Proteger con contraseña*.
- **Hint:** "Anyone with the file and this password can see all your money data. Pockets can't recover a forgotten
  password." / *Quien tenga el archivo y esta contraseña puede ver todos tus datos de dinero. Pockets no puede
  recuperar una contraseña olvidada.*

### SC-1: Shared keys at App Store scale (Medium)
These keys are public by your choice, and that stays fine for Firebase and VAPID public. What changes with strangers:
- **Finnhub** (`app/src/lib/invest.ts:64`):
  - Everyone shares one free key, which allows 60 calls a minute. With many users, prices fail for everyone, and anyone
    can copy the key and use up its quota.
  - Finnhub's free plan is for personal, non-commercial use.
  - **Fix:** get a commercial plan, or route prices through the Worker with a 15-minute cache, the key as a Worker
    secret, and a per-uid limit. Keep "use your own key".
- **GIPHY** (`chatMedia.ts:56`):
  - A beta key is limited to about 100 calls an hour. Apps must apply for a **production key** and show "Powered by
    GIPHY" (already there).
  - Search terms and IPs go to GIPHY; put that in the privacy policy.
- **Firebase config and the API key:** public is normal. Protect them with the key restriction (AU-2) and App Check
  (AU-1).
- **Inside an app (IPA)**, keys are as easy to extract as on the web. Nothing becomes more secret by going native.

### FR-6: Smaller rules issues (Low)
- **Others can learn who is friends with whom.** The friendship read rule allows `resource == null` for anyone
  (`rules:36`). By trying `friendships/{a_b}` for two other people, someone learns whether they are friends ("denied"
  means the document exists). Fix in section 4: a missing document is readable only if your uid is in the id.
- **Any trip member can edit or delete any expense** (`rules:140-143`), and `createdBy` can be faked. That's probably
  intended for a shared ledger. The section 4 rules keep `createdBy` fixed. Consider "only the creator or the trip
  owner can delete".
- **Debt id squatting.** `planDebtSync` matches shared documents to your debts by id only (`debtShare.ts:117`). A
  friend who learns one of your debt ids can create a document with that id. Its amount would then replace your local
  debt with someone else; your balances still don't move. Fix (Claude): also require `o.users.includes(x.friend)`.

### WK-2: Worker details (Low)
- **Token checks** (`verifyFirebaseToken`, `pockets-push.js:173-186`):
  - It checks the signature against Google's keys with `kid`, plus `alg`, `aud`, `iss`, `exp`, `iat` and `sub`. Good.
  - Add `claims.auth_time <= now`.
  - When `kid` isn't in the cached keys, fetch the keys again (once a minute at most). Today a Google key rotation
    can refuse valid users for up to an hour.
- **CORS** (`pockets-push.js:342-347`) accepts any `http://localhost:*` in production. CORS isn't the lock (the token
  is), but limit localhost to development, and add `capacitor://localhost` later.
- **Error text.** Errors return `String(e.message)` (`pockets-push.js:45`). Return `{ error: 'server error' }` instead.
- **Logs.** No `console.log` of tokens, subscriptions or message text. Good. **Owner check:** Workers & Pages →
  `pockets-push` → Settings → **Observability**. If Workers Logs is on, request URLs (including quick-add keys in
  `/q/<key>/`) are kept. Set head sampling low or turn it off.
- **Message text passes through Cloudflare.** Push payloads are end-to-end encrypted to the phone (RFC 8291), but the
  Worker sees the plain text of message previews, and KV stores reminder text (bill names and amounts) for up to 45
  days. Say so in the privacy policy.

### AP-2: Content Security Policy and framing (Low)
**Risk.** No unsafe HTML sink was found (see "Already good"), so a CSP is a second wall in case one appears.
GitHub Pages can't send headers, so use a meta tag in `app/index.html` `<head>`:
```html
<meta http-equiv="Content-Security-Policy" content="
  default-src 'self';
  script-src 'self' 'sha256-57YvPJdNnoytuQ8kC9Zf/zjCYZmXwnYz3AD9giyO83s=' 'sha256-sLthR5ZGBim1I6zUe8lQoDG4GDo/o6MsTejcBWV0S6A=' https://apis.google.com https://www.gstatic.com;
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob: https://*.giphy.com https://www.google.com https://*.gstatic.com;
  font-src 'self' data:;
  connect-src 'self' data: blob: https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://www.googleapis.com https://firebaseappcheck.googleapis.com https://finnhub.io https://api.giphy.com https://www.datos.gov.co https://open.er-api.com https://pockets-push.santi-health.workers.dev;
  frame-src https://pockets-rodar.firebaseapp.com https://accounts.google.com https://www.google.com https://recaptcha.google.com;
  worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'">
```
What could break, so test each with the dev server and the live site before shipping:
- **The two hashes** are for the two inline `<script>` blocks in `app/index.html` as they are today. Any edit to those
  scripts needs new hashes. Claude should check `dist/index.html` after the build.
- **Google sign-in** needs `apis.google.com` and the `firebaseapp.com` frame.
- **`connect-src data:`** is needed because `publishPhoto` does `fetch(dataURL)`.
- **Bank logos** load from `www.google.com/s2/favicons`, which redirects to `*.gstatic.com`.
- **`style-src 'unsafe-inline'`** stays: React's inline styles don't need it, but it's safer for the restart splash and
  third-party widgets.
- **The website** (`site/`) is a separate page that loads Firebase from gstatic. Give it its own CSP later.

**Clickjacking.** A meta tag can't set `frame-ancestors`, so another site can frame Pockets. Safari gives a framed page
its own empty storage, so the risk is small. If it matters, Cloudflare Pages can serve the same files with
`Content-Security-Policy: frame-ancestors 'none'` in a `_headers` file. The native app isn't affected.

### DV-2: Data on the phone, lock and logout (Low)
**What's on the phone:**
- **In plain form:**
  - IndexedDB `pockets-data-v1`: everything.
  - IndexedDB `pockets-sync-v1`: uid and sync times.
  - localStorage `pockets-*`: trip expenses cache (`pockets-trip-items`), read markers, device id, lock config, theme.
- **What the Face ID lock does:** hides the screen until Face ID or the passcode passes (`app/src/lib/lock.ts`).
- **What it doesn't do:** encrypt anything. Someone with your *unlocked* phone can't open Pockets without Face ID, but
  a computer browser profile, a Mac's Safari data or a desktop backup can be read without it.
- Say this plainly in Profile, under the lock switch: "The lock hides Pockets on this device. It doesn't encrypt your
  data." (*El bloqueo oculta Pockets en este dispositivo. No cifra tus datos.*)
- The native app can add real encryption (AS-3).

**Logout** (`app/src/lib/session.ts:11-28`). Verified:
- It uploads pending changes first (or asks).
- It stops push: deletes the KV schedule (`/schedule` with no items), unsubscribes and removes this device's `push`
  entry.
- It signs out of Firebase, which clears Firebase's own IndexedDB.
- It deletes `pockets-data-v1` and every `pockets-*` localStorage key except "install skipped".
- Friend photos and full-size media live only in memory and go with the reload.

Small leftovers:
- **Push cleanup is skipped** if notification permission was turned off in iOS Settings first (`pushOn()` is false).
  The profile entry and KV schedule then stay until the push service answers "gone". Fix: run the cleanup whenever
  `pockets-push` was `1`, whatever the permission.
- **`pockets-sync-v1` stays** in IndexedDB. It holds only a null uid after sign-out. Delete it too.
- **sessionStorage isn't cleared.** It only holds restart and update flags, so this is harmless.

### AP-3: GIFs from the phone aren't re-encoded (Low)
**What's fine.** Profile, account and card photos go through the Cropper canvas (`app/src/ui/Cropper.tsx:132`), and
chat photos through `shrink` (`chatMedia.ts:22-36`). Both re-encode, which drops EXIF data such as GPS location.
`pickPhoto` passes the original file to the Cropper only when it's small, and the Cropper re-encodes it anyway.

**The exception.** `prepGifFile` (`chatMedia.ts:47-52`) sends the original GIF bytes so the animation keeps moving.
GIFs rarely carry location, but they can carry comments.

**Fix.** Accept only files whose first bytes are `GIF8`, so nothing else can be sent under a GIF label.

### SC-2: Dependencies and the repository (Low)
- **`npm audit --omit=dev` in `app/`** reports High findings for `firebase` 11.10.0 through `@firebase/firestore`, which
  depends on `@grpc/grpc-js` 1.9.16 (GHSA-m9gg-hp2v-232j). The app uses `firebase/firestore/lite`, which talks REST over
  `fetch` and never ships gRPC to the browser. `websocket-driver` (Critical) comes in through `@firebase/database`, which
  the app doesn't import. **Neither reaches the shipped app.** Update `firebase` to the latest 11.x or 12.x when
  convenient, and keep `site/site.js`'s gstatic version in step (see gotchas).
- **`npm audit` (dev)** reports Critical for `vitest` 3.2.4 (UI server and mocker issues) and `tinypool`. These are only
  reachable while running tests or the vitest UI on your machine. Update vitest to a fixed 3.2.x.
- **GitHub Actions** (`.github/workflows/pages.yml`):
  - They use major version tags (`@v4`, `@v5`, `@v3`), with workflow permissions `contents: read`, `pages: write` and
    `id-token: write`. Fine.
  - Optional hardening: pin to commit SHAs, and move `pages`/`id-token` to the `deploy` job only.
  - Add `.github/dependabot.yml` for `npm` (directory `/app`) and `github-actions`, weekly.
- **Secret scan of the whole git history** (126 commits): `git log -p --all` grepped for JWK `"d"` values, `PRIVATE
  KEY`, `VAPID_JWK`, `sk_live` and `AIza`.
  - The only API key is the public Firebase web key.
  - No JWK private value and no PEM key was ever committed. `VAPID_JWK` appears only as a name in comments and docs.
  - No `.env`, `.pem` or `credentials` files are tracked.

---

## 4. Proposed Firestore rules (whole file)

The owner pastes this whole file in Firebase console → Firestore Database → **Rules** → Publish. Claude copies it into
`docs/firestore.rules` in the same commit as the app changes it needs:
- Names sliced to 60 characters.
- Trip creation capped at 8 friends.
- `consent` added to `meta/state` only after this file is updated to allow it.

Test it in the **Rules Playground** (the button on the Rules tab) with the cases below **before** publishing. The
`debts` block is unchanged.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() { return request.auth != null; }
    function verified() { return signedIn() && request.auth.token.email_verified == true; }
    function me() { return request.auth.uid; }
    // The friendship id for two people: their account ids, sorted, joined with _.
    function pairOf(u) { return u[0] < u[1] ? u[0] + '_' + u[1] : u[1] + '_' + u[0]; }
    function friendPath(a, b) { return /databases/$(database)/documents/friendships/$(pairOf([a, b])); }
    function friends(a, b) { return exists(friendPath(a, b)) && get(friendPath(a, b)).data.status == 'accepted'; }
    function str(v, n) { return v is string && v.size() <= n; }
    function optStr(d, k, n) { return !(k in d) || d[k] == null || str(d[k], n); }
    function recent(t) { return t is int && t <= request.time.toMillis() + 300000; }
    function dataImg(v, n) { return v is string && v.size() <= n && v.matches('data:image/(jpeg|png|gif|webp);base64,[A-Za-z0-9+/=]+'); }
    function giphyUrl(v) { return v is string && v.size() <= 400 && v.matches('https://(media[0-9]?|i)[.]giphy[.]com/[A-Za-z0-9/._?=&%-]+'); }
    // A chat message: text, an optional photo preview (data:image only) or a GIPHY GIF.
    function msgOk(d) {
      return d.keys().hasOnly(['uid', 'name', 'text', 'createdAt', 'img', 'gif'])
        && d.uid == me() && str(d.name, 60) && str(d.text, 2000) && recent(d.createdAt)
        && (!('img' in d) || (d.img is map && d.img.keys().hasOnly(['thumb', 'w', 'h', 'media', 'gif'])
            && dataImg(d.img.thumb, 450000) && d.img.w is number && d.img.h is number && optStr(d.img, 'media', 40)))
        && (!('gif' in d) || (d.gif is map && d.gif.keys().hasOnly(['url', 'w', 'h', 'big'])
            && giphyUrl(d.gif.url) && (!('big' in d.gif) || giphyUrl(d.gif.big)) && d.gif.w is number && d.gif.h is number));
    }
    function mediaOk(d) {
      return d.keys().hasOnly(['uid', 'data', 'createdAt']) && d.uid == me() && dataImg(d.data, 950000) && recent(d.createdAt);
    }

    // Your own synced data: only you, only the two kinds of document the app writes.
    match /users/{uid}/meta/state {
      allow read, delete: if signedIn() && me() == uid;
      allow create, update: if signedIn() && me() == uid
        && request.resource.data.keys().hasOnly(['updatedAt', 'chunks', 'size', 'summary', 'version'])
        && request.resource.data.chunks is int && request.resource.data.chunks <= 20
        && optStr(request.resource.data, 'summary', 200);
    }
    match /users/{uid}/chunks/{i} {
      allow read, delete: if signedIn() && me() == uid;
      allow create, update: if signedIn() && me() == uid
        && i.matches('[0-9]|1[0-9]')
        && request.resource.data.keys().hasOnly(['i', 'data'])
        && str(request.resource.data.data, 700000);
    }

    // Public profile, one at a time by id. (Step 2: drop email and push from here, see FR-3 and WK-1.)
    match /profiles/{uid} {
      allow get: if signedIn();
      allow create, update: if signedIn() && me() == uid
        && request.resource.data.keys().hasOnly(['name', 'email', 'photo', 'push', 'updatedAt', 'deleted'])
        && optStr(request.resource.data, 'name', 60)
        && optStr(request.resource.data, 'email', 254)
        && (!('photo' in request.resource.data) || request.resource.data.photo == null || dataImg(request.resource.data.photo, 40000))
        && (!('push' in request.resource.data) || (request.resource.data.push is map && request.resource.data.push.size() <= 10));
      allow delete: if signedIn() && me() == uid;
    }

    // Find a friend by exact email. Only confirmed emails, only your own.
    match /emails/{email} {
      allow get: if verified();
      allow create, update: if verified()
        && request.resource.data.keys().hasOnly(['uid', 'name'])
        && request.resource.data.uid == me()
        && str(request.resource.data.name, 60)
        && email == request.auth.token.email.lower();
      allow delete: if signedIn() && resource.data.uid == me();
    }

    // Friend requests: only the two people; id = their sorted ids; only the receiver accepts.
    match /friendships/{id} {
      allow get: if signedIn() && (resource == null ? me() in id.split('_') : me() in resource.data.users);
      allow list: if signedIn() && me() in resource.data.users;
      allow create: if verified()
        && request.resource.data.keys().hasOnly(['users', 'from', 'status', 'names', 'emails', 'createdAt'])
        && request.resource.data.from == me()
        && request.resource.data.users is list && request.resource.data.users.size() == 2
        && me() in request.resource.data.users
        && request.resource.data.users[0] != request.resource.data.users[1]
        && id == pairOf(request.resource.data.users)
        && request.resource.data.status == 'pending'
        && request.resource.data.names is map && request.resource.data.names.keys().hasOnly(request.resource.data.users)
        && optStr(request.resource.data.names, request.resource.data.users[0], 60)
        && optStr(request.resource.data.names, request.resource.data.users[1], 60)
        && (!('emails' in request.resource.data) || (request.resource.data.emails is map && request.resource.data.emails.keys().hasOnly(request.resource.data.users)));
      allow update: if signedIn()
        && me() in resource.data.users
        && me() != resource.data.from
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status'])
        && request.resource.data.status == 'accepted';
      allow delete: if signedIn() && me() in resource.data.users;
    }

    // Direct messages: only the two people, only while they are friends.
    match /dms/{pairId} {
      function dmMember() { return me() in get(/databases/$(database)/documents/dms/$(pairId)).data.users; }
      function stillFriends() { return get(/databases/$(database)/documents/friendships/$(pairId)).data.status == 'accepted'; }
      function dmOk(d) {
        return d.keys().hasOnly(['users', 'names', 'updatedAt', 'last'])
          && d.users is list && d.users.size() == 2 && me() in d.users && pairId == pairOf(d.users)
          && (!('names' in d) || (d.names is map && d.names.keys().hasOnly(d.users)
              && optStr(d.names, d.users[0], 60) && optStr(d.names, d.users[1], 60)))
          && (!('last' in d) || (d.last is map && optStr(d.last, 'text', 120) && optStr(d.last, 'name', 60)));
      }
      allow read: if signedIn() && me() in resource.data.users;
      allow create, update: if verified() && dmOk(request.resource.data) && stillFriends();
      allow delete: if signedIn() && me() in resource.data.users;

      match /messages/{msgId} {
        allow read: if signedIn() && dmMember();
        allow create: if verified() && dmMember() && stillFriends() && msgOk(request.resource.data);
        allow delete: if signedIn() && resource.data.uid == me();
      }
      match /media/{mediaId} {
        allow read: if signedIn() && dmMember();
        allow create: if verified() && dmMember() && stillFriends() && mediaOk(request.resource.data);
        allow delete: if signedIn() && resource.data.uid == me();
      }
    }

    // Shared debts: UNCHANGED, keep the whole `match /debts/{debtId} { ... }` block from docs/firestore.rules here.

    // Shared trips: only members. New members must be friends of whoever adds them. Members can leave;
    // only the owner deletes, and only the owner can hand ownership to another member.
    match /trips/{tripId} {
      function tripOk(d) {
        return d.keys().hasOnly(['name', 'emoji', 'owner', 'members', 'guests', 'names', 'createdAt', 'updatedAt', 'chatAt'])
          && str(d.name, 60) && str(d.emoji, 16) && d.owner is string
          && d.members is list && d.members.size() >= 1 && d.members.size() <= 30
          && d.guests is list && d.guests.size() <= 30
          && d.names is map && d.names.size() <= 60;
      }
      function friendAt(l, i) { return l.size() <= i || friends(me(), l[i]); }
      // Up to 5 new members, added at the end of the list, each a friend of the person adding them.
      function addsFriends(before, after) {
        return after.size() > before.size() && after.size() <= before.size() + 5
          && after[0:before.size()] == before
          && friendAt(after, before.size()) && friendAt(after, before.size() + 1) && friendAt(after, before.size() + 2)
          && friendAt(after, before.size() + 3) && friendAt(after, before.size() + 4);
      }
      function leaves(before, after) {
        return me() != resource.data.owner && after.size() == before.size() - 1
          && after.toSet() == before.toSet().difference([me()].toSet());
      }
      function tripMember() { return me() in get(/databases/$(database)/documents/trips/$(tripId)).data.members; }

      allow read: if signedIn() && me() in resource.data.members;
      allow create: if verified() && tripOk(request.resource.data)
        && request.resource.data.owner == me()
        && request.resource.data.members[0] == me()
        && request.resource.data.members.size() <= 9
        && friendAt(request.resource.data.members, 1) && friendAt(request.resource.data.members, 2)
        && friendAt(request.resource.data.members, 3) && friendAt(request.resource.data.members, 4)
        && friendAt(request.resource.data.members, 5) && friendAt(request.resource.data.members, 6)
        && friendAt(request.resource.data.members, 7) && friendAt(request.resource.data.members, 8);
      allow update: if signedIn() && me() in resource.data.members && tripOk(request.resource.data)
        && request.resource.data.createdAt == resource.data.createdAt
        && (request.resource.data.owner == resource.data.owner
            || (me() == resource.data.owner && request.resource.data.owner in resource.data.members))
        && (request.resource.data.members == resource.data.members
            || addsFriends(resource.data.members, request.resource.data.members)
            || leaves(resource.data.members, request.resource.data.members));
      allow delete: if signedIn() && resource.data.owner == me();

      // Expenses and payments: members; the creator stays the creator.
      match /items/{itemId} {
        function itemOk(d) {
          return d.keys().hasOnly(['kind', 'desc', 'amount', 'date', 'createdBy', 'createdAt', 'paidBy', 'to', 'split', 'cat'])
            && d.kind in ['expense', 'payment'] && str(d.desc, 120)
            && d.amount is number && d.amount > 0 && d.amount <= 100000000000
            && str(d.date, 10) && d.createdBy is string && d.createdAt is int && d.paidBy is string
            && optStr(d, 'to', 40) && optStr(d, 'cat', 60)
            && (!('split' in d) || (d.split is map && d.split.among is list && d.split.among.size() <= 60));
        }
        allow read, delete: if signedIn() && tripMember();
        allow create: if signedIn() && tripMember() && itemOk(request.resource.data) && request.resource.data.createdBy == me();
        allow update: if signedIn() && tripMember() && itemOk(request.resource.data)
          && request.resource.data.createdBy == resource.data.createdBy;
      }
      match /messages/{msgId} {
        allow read: if signedIn() && tripMember();
        allow create: if signedIn() && tripMember() && msgOk(request.resource.data);
        allow delete: if signedIn() && resource.data.uid == me();
      }
      match /media/{mediaId} {
        allow read: if signedIn() && tripMember();
        allow create: if signedIn() && tripMember() && mediaOk(request.resource.data);
        allow delete: if signedIn() && resource.data.uid == me();
      }
    }
    // Anything not listed above is denied.
  }
}
```
Notes for Claude when shipping this:
- **Regex on large strings.** If the Playground errors on `matches` for a 900 KB photo, keep the size check and replace
  `dataImg` in `mediaOk` with `v is string && v.size() <= n`. The app check (AP-1) still covers display.
- **Stale member lists.** `addPeople` must send `members` as the server's current list plus the new ones. If the local
  list is stale the write is refused; reload the trip and try again.
- **Leaving** must send only `members` and `updatedAt`.
- **Accounts with unconfirmed email** (email/password accounts that never tapped the link) can no longer create trips,
  DMs or requests. Show "Confirm your email to use friends" in Friends & trips.

### Rules Playground tests (who → path → action → expected)
In the Playground, set "Authenticated", the uid, and add `email_verified: true` to the token. Friends A and B have an
accepted `friendships/A_B`. C is a stranger with no friendship.

**Your own data**
- A → `users/A/chunks/0` set `{i:0, data:"x"}` → allow
- A → `users/A/chunks/25` set → deny
- A → `users/A/other/x` set → deny
- A → `users/B/meta/state` get → deny

**Profiles and email lookup**
- C → `profiles/A` get → allow (step 1; after FR-3 step 2 it no longer contains email or push)
- C → list `profiles` → deny
- A → `profiles/A` update `{photo: "https://evil/p.gif"}` → deny
- A → `profiles/A` update `{name: <61 chars>}` → deny
- A → `profiles/A` delete → allow
- C (email_verified false) → `emails/a@x.com` get → deny
- C → list `emails` → deny
- A (token email a@x.com, verified) → create `emails/a@x.com` `{uid:A, name:"Ana"}` → allow
- A → create `emails/b@x.com` → deny

**Friendships**
- C → get `friendships/A_B` → deny
- C → get `friendships/A_Z` (doesn't exist) → deny
- A → get `friendships/A_Z` (doesn't exist) → allow
- C → create `friendships/<sorted A,C>` from C, pending, names with a 61-character name → deny
- C → create the same with a 20-character name → allow
- C (sender) → update its status to accepted → deny
- A → update it to accepted → allow

**Trips**
- C → create `trips/t1` `{owner:C, members:[C, A]}` → deny (not friends)
- A → create `trips/t1` `{owner:A, members:[A, B], …}` → allow
- B → update `trips/t1` `owner: B` → deny
- B → update `members: [B]` (removes A) → deny
- B → update `members: [A]` (B leaves) → allow
- A → update `members: [A, B, C]` → deny (C isn't A's friend)
- B (a member) → delete `trips/t1` → deny
- A → delete `trips/t1` → allow
- A → update `owner: B` (B a member) → allow
- B → create `trips/t1/items/i1` with `createdBy: A` → deny
- B → create the same with `createdBy: B`, amount 1000 → allow

**Chat messages and photos**
- B → create `trips/t1/messages/m1` `{uid:B, name:{x:1}, text:"hi", createdAt:<now>}` → deny
- B → the same with `gif.url: "https://evil.com/a.gif"` → deny
- B → the same with `img.thumb: "data:image/jpeg;base64,AAAA"`, w 10, h 10 → allow
- B → create `trips/t1/media/x` `{uid:B, data:"https://evil"}` → deny

**Direct messages**
- C → create `dms/<A_C>` `{users:[A, C]}` → deny
- A → create `dms/A_B` `{users:[A, B]}` → allow
- Delete `friendships/A_B`, then B → create `dms/A_B/messages/m` → deny

**Everything else**
- C → get or list `anything/else` → deny

---

## 5. Release checklist (all before inviting strangers)

**Firestore rules**
- [ ] Owner: confirm the console rules match `docs/firestore.rules`.
- [ ] Rules from section 4 tested in the Playground and published, with the app changes they need (FR-1, FR-2, FR-4,
      FR-5).

**Worker**
- [ ] Thread check, server-built titles, URL allowlist, own-subscription check, push-host allowlist and rate limits
      (WK-1).
- [ ] Push subscriptions moved to KV; email removed from profiles (FR-3).

**App**
- [ ] `safeImg` on every image from others; error boundary on pages (AP-1, FR-2).
- [ ] App Check registered, coded, monitored a week, then enforced (AU-1).

**Auth and console**
- [ ] Auth settings: authorized domains, enumeration protection, password ≥ 10, API key restricted (AU-2).

**Apple**
- [ ] Block, report and support email in the app; someone answers reports within 24 hours (AS-1).
- [ ] Sign in with Apple, if Google sign-in stays (AS-2).
- [ ] Native plan for push (APNs), sign-in, Face ID and origins (AS-3).
- [ ] App Store Connect: privacy policy URL and the nutrition label from section 6.

**Privacy and deletion**
- [ ] Privacy policy reviewed by a lawyer, linked in the app and on the website; consent checkbox recorded (PR-1).
- [ ] Delete account removes or anonymises everything listed in PR-2, including the Worker's KV.

**Before handing out keys**
- [ ] Production GIPHY key; a Finnhub plan or a Worker price proxy (SC-1).
- [ ] Backup passphrase option; quick-add key left out of backups (DV-1).

## 6. Privacy inventory and App Store label

| Data | Where | Who can see it | How long |
|---|---|---|---|
| Budget, accounts, balances, expenses, debts, investments, photos, notes | Phone (IndexedDB); with an account also `users/{uid}` | You only | Until you delete it or the account |
| Name, email, small photo | `profiles/{uid}` | Any signed-in user with your uid (FR-3) | Until account deletion |
| Email → uid, name | `emails/{email}` | Any signed-in user who types your exact email | Until account deletion |
| Friend list, friends' emails | `friendships/*` | You and that friend | Until unfriended or deleted |
| Trip expenses, chat, photos, GIFs | `trips/*` | Trip members | Until the owner deletes the trip (PR-2) |
| DMs and photos | `dms/*` | The two people | Forever today (PR-2) |
| Shared debts | `debts/*` | The two people | Until either deletes |
| Push addresses | `profiles/{uid}.push` (KV after the fix) | Any signed-in user today (FR-3) | Until notifications are turned off |
| Reminder texts (bill names, amounts) | Cloudflare KV `s:{uid}:{device}` | The Worker (you, as operator) | 45 days |
| Apple Pay purchases (amount, store, card name) and pocket/account names | Cloudflare KV `qi:`/`qm:` | Anyone with your quick-add key | 30 / 400 days |
| Search terms, IP | GIPHY (GIF search, and every viewer loading a GIF) | GIPHY | GIPHY's policy |
| Stock tickers, IP | Finnhub | Finnhub | Finnhub's policy |
| Bank website domains, IP | Google favicon service (`logo.ts`) | Google | Google's policy |
| IP only | datos.gov.co (TRM), open.er-api.com (dollar rate) | Those services | Their policy |
| Sign-in data | Firebase Auth (Google, USA) | Google as processor | Until account deletion |

**App Store privacy label.** Data is "linked to the user" whenever there is an account, it is used only for "App
Functionality", and there is **no tracking**:
- **Contact Info:** Name, Email Address.
- **Financial Info:** Other Financial Info (balances, transactions, debts, investments).
- **Purchases:** Purchase History (Apple Pay quick add).
- **User Content:** Photos or Videos; Emails or Text Messages (chats); Other User Content (trip names, notes).
- **Identifiers:** User ID.
- **Not collected:** Location, Contacts, Health, Browsing, Search History, Diagnostics and Usage Data. There is no
  analytics SDK. GIF search terms go to GIPHY but aren't stored by Pockets; mention GIPHY in the policy.
- **Without an account**, only third-party requests leave the phone (tickers, GIF searches, TRM).

## 7. Already good (keep it this way)

**Firestore rules**
- `users/{uid}/**` can be read and written only by that user, and the sync code reads and writes only
  `users/{uid}/meta/state` and `users/{uid}/chunks/*`.
- There's no catch-all rule, so unknown collections are denied.
- Friendships are bound to their two people (`pairOf`), with the receiver-only accept and `hasOnly(['status'])`.
- DMs are bound to the pair id and require an accepted friendship to open.
- The shared `debts` rules (`debtOk`, status transitions, the time cap) and the app's `cleanDoc` and "a friend's change
  never moves your balances" logic are in place.

**Web app**
- No `innerHTML`, `eval` or `new Function` touches user data:
  - The only `dangerouslySetInnerHTML` is `PkIcon` (`app/src/ui/PocketIcons.tsx:66`), which looks up constant SVG by
    key.
  - `site/site.js` `innerHTML` uses only its own translation table.
  - Chat bubbles, names, trip names and notes are React text, marked `translate="no"`.
- External links use `rel="noreferrer"`, which implies `noopener`.
- The service worker caches nothing.
- `notificationclick` builds `new URL('./' + link, scope)`, which always stays on the site's origin: `//evil.com`,
  `https:…` and `..` become paths. The app's `open()` (`app/src/App.tsx:208-219`) accepts only known hash routes.

**Worker**
- Firebase ID tokens are verified with Google's keys (RS256, `kid`, `aud`, `iss`, `exp`, `iat`, `sub`), and the uid
  comes only from the token.
- `/notify` reads Firestore *with the caller's token*, so Firestore's rules decide what it can see.
- KV keys are `s:{uid}:{device}` with the device cleaned to `[\w-]`, so one user can't reach another's schedule.
- Item counts and text lengths on `/schedule` are capped.
- Quick-add fixes QA-1 to QA-6 hold (see below).
- The VAPID private key is read only from the `VAPID_JWK` secret, and has never been in git.

**Account and device**
- Delete account asks for the password or Google again, stops sync before wiping, and frees the email.
- Logout uploads first, stops this device's push, clears the device's data and signs out.
- Photos are re-encoded through a canvas, which strips EXIF data such as GPS (the Cropper and `shrink`).

**Supply chain**
- The CI workflow has minimal permissions, and no secrets are in the repository or its history.

---

## Shared debts (review of the uncommitted feature, 2026-11-12)

**What it is.** When you save a debt with a friend, `syncDebts` (`app/src/lib/social.ts`) writes `debts/{id}` with
`users` (2 uids, sorted), `from`, `owedBy`, `owedTo`, `names`, `amt`, `date`, `due`, `note`, `pays`, `status`,
`createdAt` and `updatedAt`. The friend accepts or declines. After that, the newest edit by either person wins
(`planDebtSync` in `app/src/lib/debtShare.ts`). Account ids are never shared.

**Summary for the owner.** The new debts rule keeps the doc between the two people, and the sender can't accept a
request for the other person. Three real problems remain, though. First, a stranger who knows your email can fake a
"friendship" and send you debts. They can also open a DM with you. This is an old hole in the friendships and DMs
rules, and the new rule depends on it. Second, after you accept, your friend can change the amount or a payment, and
Pockets then changes **your own account balance** to match. Third, signing in on a new phone (or again after logging
out) can delete every shared debt from the cloud before your data has downloaded. Fix SD-1 to SD-3 before shipping to
friends.

**Status (2026-11-19):** all eight are fixed. The rules below are in `docs/firestore.rules` (published 2026-11-12); the
app checks every shared doc (`cleanDoc` in `lib/debtShare.ts`), never lets a friend's change move your balances (`pull`),
never deletes shared debts when something is missing locally, waits for your cloud data before syncing debts
(`syncDebts`), uses the friend's own name, locks who-owes-whom once shared, and ignores friendship docs whose id isn't
the two ids in order (`loadFriends`).

| ID | Severity | Status | Title |
|---|---|---|---|
| SD-1 | Critical (blocker) | Fixed | Fake friendships: a stranger can send you debts (and DMs) |
| SD-2 | High (blocker) | Fixed | A friend's edit to the amount or a payment changes your own account balance |
| SD-3 | High (blocker) | Fixed | Signing in on an empty phone deletes all shared debts from the cloud |
| SD-4 | Medium (blocker) | Fixed | No type or size checks: huge notes, thousands of payments, or bad values can crash the other person's app |
| SD-5 | Medium | Fixed | Sender can flip a declined debt to accepted; status isn't limited; `updatedAt` can be set in the future |
| SD-6 | Medium | Fixed | Changing "They owe me / I owe them" on a shared debt starts a write war that never settles |
| SD-7 | Low | Fixed | Your private nickname for the friend is stored in the shared doc; the note is shared without saying so |
| SD-8 | Low | Fixed | Either person can delete, and editing doesn't re-check the friendship |

### SD-1: Fake friendships (Critical)
**Risk.** The debts rule checks `friendships/{users[0]_users[1]}`, which is right as far as it goes. The problem is
the friendships rule (`docs/firestore.rules`, `match /friendships/{id}`). It doesn't tie the doc id to the people in
it, doesn't limit `users` to 2, and lets the "other" person in `users` set any field. **Attack story:** a stranger
looks up your email (`emails/{email}` gives your uid). They create `friendships/{yourUid_theirUid}` with
`users: [theirUid, theirSecondAccount]`, then accept it from the second account. That doc now says `accepted`, so the
debts rule lets them send you a debt named "DIAN" or "Bancolombia" with a note like "call this number". The DM rule
has a similar gap: `dms/{pairId}` checks the friendship at `pairId` but never checks that `pairId` belongs to the
people in `users`. Anyone with one real friend can open a DM with anyone.
**Unsorted `users` on a debt:** if you send `[b, a]`, the rule looks up `b_a`. That doc doesn't exist, so `get()`
fails and the write is denied. Unsorted ids are only dangerous because of the fake-friendship hole above. The fix
binds both.
**Fix (owner pastes in console; Claude updates `docs/firestore.rules`):** use the full block below.

### SD-2: A friend can move your account balance (High)
**Risk.** If you lent 50,000 from Nequi, the debt holds `acct`. `pull()` (`debtShare.ts`, function `pull`) takes the
friend's `amt` and `pays[].amt`, and `syncDebts` saves it with `saveDebt` (`lib/debts.ts:46`). That re-applies
`applyDebt` with your `acct`. **Attack story:** a friend edits the amount to 5,000,000, and your Nequi balance drops by
5,000,000 on your next open. A pay `amt` of `"abc"` makes your balance `NaN`.
**Fix (Claude):** when pulling, never let the friend's numbers move your accounts. Keep the account effect of the
original amount and of your own payments (the ones with `acct`). Show the friend's change as "Juan changed this debt
from X to Y" with Accept/Undo. Clamp pulled values (`amt` a finite number from 1 to 1e11, pays at most 200, each pay
`amt > 0`, total pays no more than `amt`). Rules can't check each payment, so the app must.

### SD-3: Empty phone deletes everything (High)
**Risk.** `useSync` sets `uid` (`cloud.ts:191`) before the cloud copy is downloaded, and while a conflict choice is on
screen. 1.2 s later `syncDebts` runs with no local debts. `planDebtSync` then puts **every** doc you sent, and every one
you accepted, into `deletes` (the last loop in `planDebtSync`). Your friends' copies turn to "no longer shared".
**Fix (Claude):** run `syncDebts` only after a successful first cloud pull (`syncedAt > 0`, no `conflict`, status not
`syncing`). Never delete on "missing locally". Delete only for debts you deleted on purpose (keep a short list of
deleted shared ids in `Data`).

### SD-4: No limits (Medium)
**Risk.** Nothing limits `note`, `names`, `pays`, `date` or extra fields, and nothing checks their types. A friend can
store a doc of about 1 MB, or 20,000 payments. It is read on every open and every return to the app, and it slows or
freezes your phone. A non-string in `names[from]` (for example a map) is rendered as a React child in the request card
(`screens/Debts.tsx`), and the app has no error boundary, so the screen goes white. Text is rendered as React text
only (no `innerHTML`), so there's no script injection.
**Fix:** `debtOk()` in the block below, plus clamping in the client (SD-2).

### SD-5: Status and clock (Medium)
**Risk.** The update rule only protects `pending`. Once a debt is `declined`, the sender can set it to `accepted`, or
to any made-up string. `updatedAt` is a client number, so setting it to the year 2100 means "my version always wins"
and your edits are overwritten forever. A phone whose clock runs fast causes the same thing by accident. **Fix:** the
block below allows only pending to accepted/declined, by the receiver only, and caps `updatedAt` at server time +5 min.

### SD-6: Direction write war (Medium, Firestore quota)
**Risk.** `DebtSheet` lets you change direction on an existing shared debt. `pull()` doesn't copy `owedBy` or `owedTo`
back to `dir`, so the two phones never agree. Each side then rewrites the doc on alternate syncs, which wastes writes
and keeps flipping the other person's view. It isn't an endless tight loop, because the `debtKey` effect only fires
when local shared fields change. **Fix:** after creation, `owedBy` and `owedTo` can't change (rule below). Hide the
direction switch for shared debts (Claude).

### SD-7 / SD-8: Privacy and delete (Low)
- `newDebtDoc` puts `x.name` (whatever you call your friend, for example "Juan el tacaño") into `names[other]`, and the
  friend can read it. Use their profile name instead. Add one line under the note field: "Juan will see this note."
- Either person can delete the doc. That's acceptable: the other side keeps a local copy marked "gone". The update
  rule doesn't re-check the friendship, so after an unfriend both people can still edit. Low risk, and the block
  below re-checks it.
- Reads: each sync reads every debt doc you're in. That's fine at friend scale. A stranger can't add docs once SD-1 is
  fixed.

### Rules to paste (replaces `match /friendships/{id}`, the top of `match /dms/{pairId}`, and `match /debts/{debtId}`)
Put the two helper functions next to `signedIn()`. Test them in the Rules Playground before you publish. Ternaries
are supported in `rules_version = '2'`.
```
    function pairOf(u) { return u[0] < u[1] ? u[0] + '_' + u[1] : u[1] + '_' + u[0]; }
    function friends(u) { return get(/databases/$(database)/documents/friendships/$(pairOf(u))).data.status == 'accepted'; }

    match /friendships/{id} {
      allow read: if signedIn() && (resource == null || request.auth.uid in resource.data.users);
      allow create: if signedIn()
        && request.resource.data.from == request.auth.uid
        && request.resource.data.users is list && request.resource.data.users.size() == 2
        && request.auth.uid in request.resource.data.users
        && request.resource.data.users[0] != request.resource.data.users[1]
        && id == pairOf(request.resource.data.users)
        && request.resource.data.status == 'pending';
      allow update: if signedIn()
        && request.auth.uid in resource.data.users
        && request.auth.uid != resource.data.from
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status'])
        && request.resource.data.status == 'accepted';
      allow delete: if signedIn() && request.auth.uid in resource.data.users;
    }

    match /dms/{pairId} {
      allow read: if signedIn() && request.auth.uid in resource.data.users;
      allow create, update: if signedIn()
        && request.auth.uid in request.resource.data.users
        && request.resource.data.users.size() == 2
        && pairId == pairOf(request.resource.data.users)
        && get(/databases/$(database)/documents/friendships/$(pairId)).data.status == 'accepted';
      // ... keep the messages and media blocks as they are
    }

    match /debts/{debtId} {
      function debtOk(d) {
        return d.keys().hasOnly(['users','from','owedBy','owedTo','names','amt','date','due','note','pays','status','createdAt','updatedAt'])
          && d.users is list && d.users.size() == 2 && d.users[0] < d.users[1]
          && d.from in d.users
          && d.owedBy in d.users && d.owedTo in d.users && d.owedBy != d.owedTo
          && d.names is map && d.names.keys().hasOnly(d.users)
          && d.names.get(d.users[0], '') is string && d.names.get(d.users[0], '').size() <= 60
          && d.names.get(d.users[1], '') is string && d.names.get(d.users[1], '').size() <= 60
          && d.amt is number && d.amt > 0 && d.amt <= 100000000000
          && d.date is string && d.date.size() <= 10
          && (d.due == null || (d.due is string && d.due.size() <= 10))
          && (d.note == null || (d.note is string && d.note.size() <= 300))
          && d.pays is list && d.pays.size() <= 200
          && d.status in ['pending', 'accepted', 'declined']
          && d.createdAt is int && d.updatedAt is int
          && d.updatedAt <= request.time.toMillis() + 300000;
      }
      allow read: if signedIn() && request.auth.uid in resource.data.users;
      allow create: if signedIn()
        && debtOk(request.resource.data)
        && request.resource.data.from == request.auth.uid
        && request.resource.data.status == 'pending'
        && friends(request.resource.data.users);
      allow update: if signedIn()
        && request.auth.uid in resource.data.users
        && debtOk(request.resource.data)
        && request.resource.data.users == resource.data.users
        && request.resource.data.from == resource.data.from
        && request.resource.data.owedBy == resource.data.owedBy
        && request.resource.data.owedTo == resource.data.owedTo
        && request.resource.data.createdAt == resource.data.createdAt
        && friends(resource.data.users)
        && (request.resource.data.status == resource.data.status
            || (resource.data.status == 'pending'
                && request.auth.uid != resource.data.from
                && request.resource.data.status in ['accepted', 'declined']));
      allow delete: if signedIn() && request.auth.uid in resource.data.users;
    }
```
Note: the friendship `update` now only allows `status` to become `accepted`. That matches `acceptFriend` and
`addFriendByEmail` today. Fake friendship docs that already exist, if any, aren't removed by the new rule. Ask Claude
to add a check that ignores friendships whose id isn't `pairOf(users)`.

### Playground tests (who → path → action → expected)
- A (friend of B) → `debts/x`, create with sorted users [A,B], status pending → allow
- A → create with users [B,A] (unsorted) → deny
- A (not a friend of C) → create with users [A,C] → deny
- A → create with status `accepted` → deny
- A (sender) → update pending→accepted → deny; B → pending→accepted → allow
- A → update declined→accepted → deny
- B → update `owedBy` swap, or change `users`/`from` → deny
- A → create with note of 301 chars, or 201 pays, or an extra field → deny
- A → update with `updatedAt` = year 2100 → deny
- C → get `debts/x` (users [A,B]) → deny; C → list with `array-contains C` → only C's docs
- A → create `friendships/A_C` with users [A,X] → deny; X → update status on a doc where X is `from` → deny
- A → create `dms/A_B` with users [A,C] → deny

### Already good
- Read is only for the two uids, and the client query (`array-contains` uid) matches the rule.
- `from` and `users` can't change after creation. The sender can't accept while the debt is pending.
- No account ids leave the phone (`sharedFields`).
- All debt text is rendered as React text (template strings and `{...}`), with no `innerHTML`.
- `syncDebts` has a re-entry guard (`debtSyncing`), and `debtKey` excludes `share`/`sync`, so saving the sync result
  doesn't trigger another sync.
- Failed writes aren't marked as shared, so they're retried.

## Quick add (Shortcut inbox)

**What it is.** An iPhone Shortcut adds expenses without signing in. It calls the push Worker at
`/q/<32-hex key>/(menu|add|items|ack|off)` (`cloudflare/pockets-push.js`, `quick()`). KV holds `qm:<key>` (pocket,
account and category names plus language, kept 400 days) and `qi:<key>:<id>` (waiting expenses, kept 30 days, max 50).
The key is the only lock. The app keeps the key in `Data.settings.quickAdd`.

**Summary for the owner.** The key is strong: 128 random bits from `crypto.getRandomValues`, so nobody can guess it.
One user's inbox can't be reached from another's. Chat-style injection isn't possible either, because React shows
inbox text as plain text. The real problem is cost and availability. The Worker's code is in a public repo, and
**anyone, with no key at all**, can make up random keys and use up the Cloudflare free plan's daily KV limits. Those
limits are 1,000 writes and 1,000 lists a day, shared with reminders. Once they run out, lock-screen reminders stop for
everyone until the next day. A second, smaller risk comes from someone who does get the key, for example because you
shared the Shortcut with a friend. That person can add fake expenses, and Pockets imports them automatically and
charges your account balance.

| ID | Severity | Status | Title |
|---|---|---|---|
| QA-1 | High (blocker) | Confirmed | Anyone without a key can use up the free KV write/list limits, which stops reminders |
| QA-2 | Medium (blocker) | Confirmed | The app's own polling uses one KV list per open/return, which competes with the cron's lists |
| QA-3 | Medium | Confirmed | A leaked key lets someone add up to 50 fake expenses at a time, up to 99,999,999,999 each, which are auto-imported and charge your account |
| QA-4 | Medium | Confirmed | Text amounts lose their decimal point ("25.50" becomes 2550) |
| QA-5 | Low | Confirmed | Places the key can leak: a shared Shortcut, the backup file, iCloud Shortcuts sync, the clipboard, Cloudflare request logs |
| QA-6 | Low | Confirmed | `off` works with GET and with any method; restoring an old backup brings back an old key |
| QA-7 | Info | Confirmed | CORS doesn't protect `/q` (and doesn't need to) |

### QA-1: Anyone can use up KV limits with made-up keys (High, blocker before shipping to friends)
- **Risk.** The route regex accepts *any* 32-hex string. Someone reads the public repo and runs a loop of
  `POST /q/<random>/add {"amount":1}`. Each request costs 1 KV list and 1 write, and `POST /menu` costs 1 write with
  a 400-day TTL. About 1,000 requests a day use up the free daily writes and lists. After that, `/schedule` can't save,
  and the cron's `list({prefix:'s:'})` fails, so nobody gets reminders. On a paid Workers plan this would cost money
  instead (Needs owner check: Cloudflare dashboard > Workers & Pages > Plans). Unauthenticated routes have no rate limit.
- **Where.** `cloudflare/pockets-push.js`, the `q` match in `fetch` and the `add`/`menu`/`items` branches of `quick()`.
- **Fix (Claude, in a coding session):**
  1. For `add`, `items`, `ack` and `off`, read `qm:<key>` first (a read costs little: 100k a day are free). If it's
     missing, return `{ ok:false }` before doing any list or write. A made-up key then costs one read and nothing else.
  2. Only the app should be able to create or overwrite the menu, so `POST menu` should require the Firebase ID token
     (`verifyFirebaseToken`). Also store the owner's `uid` in `qm:` and refuse a menu write from a different uid. If
     quick add has to work without an account, use an IP rate limit instead (step 3).
  3. Add a Cloudflare Rate Limiting binding to the `/q` routes, keyed by IP plus key, for example 20 requests a
     minute. This is free on Workers. Owner steps: Worker > Settings > Bindings > Add > Rate limiting.
  4. Cap `add` per key per day, for example 100, with the counter stored inside `qm:` or kept in memory.

### QA-2: Polling uses the list quota (Medium, fix together with QA-1)
- **Risk.** `App.tsx` calls `pullQuickInbox()` every time the app becomes visible, and each call is 1 KV `list`. The
  cron already uses at least 288 lists a day. A few friends switching apps 50 times a day can reach the 1,000-list limit
  by themselves.
- **Fix.** Avoid `list` in normal use. Keep the inbox as one value `qi:<key>` (an array of items), where `add` reads it,
  appends and writes, and `ack` reads it, filters and writes. Or keep a `pending` count inside `qm:` and have `items`
  run a list only when that count is above 0. Also limit `pullQuickInbox` in the app to once every 2 minutes, using
  a `pockets-qlast` localStorage time.

### QA-3: Someone with the key can corrupt balances (Medium)
- **Attack story.** A friend copies your shared Shortcut and posts 50 expenses of 99,999,999,999 COP. The next time
  you open Pockets they are imported as real expenses and your bank balance is charged. After the app acks them, the
  friend can do it again.
- **Where.** The `amt < 1e11` check in `quick()`; `importInbox` in `app/src/lib/quickadd.ts`.
- **Fix.** Lower the Worker's limit to something reasonable, for example below 1e9 for COP. In the app, import
  amounts over 5,000,000 as *pending* items that need a tap to confirm, rather than charging the account silently.
  Show a "From Shortcut" tag on imported expenses so fakes are easy to find. Explain in the sheet that turning quick
  add off and on again makes new links.

### QA-4: Decimal amounts in text (Medium, money correctness)
- `String(raw).replace(/[^\d]/g,'')` turns `"25.50"` into 2550 and `"1,5"` into 15. The current Shortcut steps send a
  JSON Number, so most people are fine, but anyone who picks Text gets a 100x expense. Fix: if the string has a single
  `.` or `,` followed by exactly 1–2 digits at the end, treat it as a decimal point. Otherwise strip the separators
  (COP style "50.000"). Add a vitest case.

### QA-5: Where the key can leak (Low)
- **Confirmed: it is in** the `users/{uid}` cloud copy (protected by the owner-only rules), the backup JSON file
  (`lib/backup.ts` saves the whole `Data`), the URLs saved inside the Shortcut (shared through iCloud when you use
  "Share Shortcut"), the clipboard after "Copy", and Cloudflare's request logs if Workers Logs is on (only you can see
  those).
- **Confirmed: it is not in** the Excel export or its "For AI" sheet (`aiSheet.ts` and `exportData.ts` don't read
  `settings.quickAdd`), and the Worker doesn't log it.
- **Fix.** Add a line to the sheet: "Don't share this Shortcut. If you want to share it, delete the two links first."
  You could leave `settings.quickAdd.key` out of backup files and make a new key after restoring.

### QA-6: Small things (Low)
- `off` deletes everything for any HTTP method, including GET. Make `off`, `ack`, `add` and `POST menu` accept POST
  only.
- Restoring an old backup brings back an old key that may have leaked, and the app's next `pushQuickMenu` makes it
  active again. After a restore, rotate the key.
- Account deletion and the logout plan should call `quickAddOff(key)` when the user deletes their account.

### QA-7: CORS (Info)
- `corsHeaders` only reflects the allowed origin, so other sites can't *read* the replies. A site could still send a
  `text/plain` POST without a preflight, because the Worker parses JSON whatever the content type is. That site would
  still need the key, and anyone who has the key can use curl anyway. The key is the real lock, and that's fine.
  Shortcuts sends no `Origin` header.

### Already good (keep it this way)
- The key has 128 bits from `crypto.getRandomValues` (`newQuickKey`), and the route only accepts 32 lowercase hex
  characters.
- KV prefixes are made from the full key followed by `:`, so one key can't list or delete another key's items.
- The cron only lists `s:`, so it never touches `qm:` or `qi:`.
- The key can't read balances or history: only names, plus the expenses that are still waiting.
- The Worker cuts pocket, note, account and category to 60–80 characters and sets item ids itself. `ack` only accepts
  `[a-z0-9]{1,30}`.
- Inbox text is shown through React as plain text. There is no `dangerouslySetInnerHTML` or `innerHTML` anywhere in
  `app/src`.
- Imports are idempotent: the expense id is `eq-<id>`, so collecting twice never doubles an expense.
- The GET body is never parsed (`body` is only read for POST).

### Status after fixes (2026-11-09)
- **QA-1 fixed:** every `/q` call first reads `qm:<key>`; an unknown key gets one read and nothing else (no list, no write). Creating or updating `qm:` (POST menu) needs a valid Firebase ID token, and the stored `uid` must match, so only the signed-in owner's phone can create an inbox.
- **QA-2 fixed:** the inbox is one KV value (`qi:<key>`), so the app's check is a single read; no KV `list` calls in `/q` at all. The app checks at most every 10 seconds.
- **QA-3 partly fixed:** at most 30 waiting expenses and 60 adds per key per day; amounts must be under 10,000 million. No tap-to-confirm for large amounts yet.
- **QA-4 fixed:** text amounts keep their decimals ("25.000" → 25000, "25.50" → 25.5, "25.000,50" → 25000.5, "1.234.567" → 1234567).
- **QA-6 fixed:** add, ack and off only accept POST. "Erase all data" turns quick add off. Restoring an old backup can still bring back an old key (low).
- Known trade-off: `add` and `ack` each read-modify-write the same KV value, so a Shortcut add landing in the same instant as the app's collect could be lost. Rare; KV has no atomic append on the free plan.
