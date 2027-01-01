# POCKETS Plus: the paid version with AI

Agreed with the owner on 2026-12-31.

## Built so far (2026-12-31, being tried on the owner's iPhone; nothing is charged)

- **The bubble** (`ui/AskBubble.tsx`): over the bar, inside it when it folds, still when there is a notice. Apple's glass takes the touches in the bar's gap, so Swift passes them on (`GlassBar.swift`, `ask`). It only shows where there's an assistant: the iPhone app with a phone that can run Apple's AI. Off switch at the end of the Plus page.
- **The chat** (`ui/AskChat.tsx`): write or say expenses, check them, save, undo; ask; make a plan step by step. The expand button only makes the chat bigger; "Plus" opens the page. The owner chose the glass look (A); cobalt and tickets are gone. It opens from the bubble and closes back into it by cutting the panel (`clip-path`), never by scaling it: scaled, its round corners turn square.
- **The 3D coin** (`ui/coin.ts`) greets you in the empty chat: the logo's coin with an arrow on the front and a p on the back, drawn by the graphics chip (WebGL, no library). It turns slowly and a tap spins it. The bubble makes it 0.9 s after it appears and shows it once out of sight, because the first drawing to reach the screen cost the first opening two frames. Without WebGL you see the blue ball
- **The Plus page** (`screens/Plus.tsx`), from the chat and from Profile. A gold ring around your own photo.
- **Who does what:** every question is answered by Apple's AI in its own words (`ios/Pockets/Brain.swift`, `talk()` in `lib/brain.ts`). `lib/ask.ts` reads amounts, splits and dates and does the sums; `lib/think.ts` (`brief`) hands the AI the few true sentences that question needs, and `cardFor` puts the table underneath only when it shows what was asked. Writing down expenses stays with the plain rules; the AI only picks the folder. Without an AI, the table answers alone. The voice (`Ears.swift`) is only understood on the phone.
- **Spanish or English, whatever the app is in:** the plain rules know both; what was said in the other language is translated by Apple's AI before it thinks, and so are the names of purchases you haven't filed before (`foreign` and `inMine` in `lib/brain.ts`). The reply is always in the app's language, or it's asked again. The voice is written down in both at once and the one that reads best stays (`Hearing` in `Ears.swift`); Apple's two voice models download by themselves the first time the chat opens.
- **Understanding a message:** the plain rules (`route` in `lib/ask.ts`) take the clear ones, and the AI picks from 16 described choices for the rest (`understand` in `lib/brain.ts`). Measured 2026-12-31 on 36 messages in both languages, the owner's included: rules alone 21, AI alone 30, both 36. On 34 new ones, 29 the first time and 34 after adding the words that were missing. Two lessons: a pending plan only takes a bare answer ("unos 6 millones", `bareReply`) and is dropped by anything else; a goal you already have is never a new plan.
- **"What if" sums** (`lib/sim.ts`): an investment, saving so much a month, or a loan. `readSim` takes the amount, the interest and the time out of the message (and asks for what's missing; "and in two years?" goes on with the last one), `runSim` adds it up month by month, and the AI only tells it. Apple's model alone got it wrong 3 times out of 3 (2026-12-31): it split the year's interest in 12. The rate is effective a year, before taxes.
- **When it can't draw something** it says so (`whatToDraw` can answer "none"). Before, the AI had to pick one of the app's charts and showed your spending for anything it didn't know.
- **Charts** (`lib/draw.ts`): `want` reads what to draw, split by what, which months and which shape (`rangeIn` knows "January to March", "last 3 months"); the AI only says what, when the words don't. Months to come are an estimate: the average of the last three, moved by that month's fixed bills, drawn lighter and dashed. Never tell the AI there's a chart: it starts writing HTML and made-up picture links.
- **Chats** (`lib/chats.ts`): up to 30, each with its own thread and pending plan. Kept on the phone only (`pockets-chats-v1`), not in the account or the backup, and erased on logging out. After 3 hours the bubble opens a new one.
- **What it was paid with:** asked on the card when the message doesn't say, with the account used most in the last 90 days already chosen (`acctsByUse`). Said ("con la Visa") = not asked.
- **For later: "Listen to my week"**, the button on the Plus page that read the week out loud. Taken out 2026-12-31 at the owner's request.
- **"Say it" in the +** (`sheets/SaySheet.tsx`): expenses only, never questions, so no context can get in the way. Same review card as the chat (`ui/Drafts.tsx`).
- **What Apple's small model taught us:** few facts, each a whole sentence in the language of the answer; never leave it to compare or add. With every fact at once, or with the chat so far, it mixed up true numbers. It never used the tools we gave it, so they're gone. Each answer is checked (a number of its own, the key amount missing, the wrong month next to it): it tries once more, then the app's own sentences go in. A wrong conclusion without a wrong number can still get through. Long, deep plans need Claude or Apple's servers.
- **The assistant that thinks** (`lib/agent.ts`, 2026-12-31): the owner doesn't want set answers but something that understands anything and uses the app's information. Apple's model can't, so with `VITE_AGENT` set, every message except a plain expense goes to Claude. It decides which tools to use (`lib/tools.ts`: overview, transactions, months, calculate, project, loan, show_chart, note_expenses, offer_goal), they run on the phone with the screens' own functions, and it goes round until it can answer. Charts take their numbers from a tool's table by `ref`, so none is copied by hand. It can't save or move anything. If Claude can't be reached, the older way above answers.
- **What leaves the phone:** the question, the conversation's last 10 messages and what the tools return. Friends' names go as Friend1, Friend2 (`veil`). Asked once, before the first question; the switch is on the Plus page. The voice never leaves.
- **Two sizes of Claude** (2026-12-31): every question goes first to the small one (`claude-haiku-5-5`, effort medium), which looks things up, adds up, draws and writes expenses down. If it takes judgement (plans, advice, "what if", anything that builds on earlier advice) it uses `hand_over` and the big one (`claude-sonnet-5-6`, effort low) starts from the beginning. The small one alone isn't enough: it used an old salary and compared badly in the plans. It has no `loan` or `offer_goal`.
- **What a question costs, estimated** from the tokens the bridge counts, with the Worker's memory (`cache_control` on the rules, which are the same for everybody): the same 8 questions went from US$0.023 each with only the big one to US$0.015 with both; 10 everyday ones, US$0.007 each. Looking something up, about US$0.001; a plan, 0.02 to 0.035. Check it against the real bill when the key is on. An earlier note said 0.06: it didn't count the memory.
- **What went wrong and is fixed:** debts read backwards (the field is now `people_who_must_pay_the_user`), rent missing from what's free (`usual_month`), "me bajaron el sueldo a 4 millones" taken as an expense (`needsThought`), and folders named in English (`shown`).
- **The bridge and "needs auth":** if it answers 403 to the `claude` program, that remembers the server as not signed in and the next questions come without tools. So it answers 404 to a finished question, and fails when the tools don't arrive.
- **Two ways to reach Claude, same code:** the Worker's `/ai` (each person's monthly cap, key only there; to turn it on see `docs/pc-todo.md` 5), or, only on the owner's Mac to test with their own plan, `node app/scripts/claude-bridge.cjs` and a build with `VITE_AGENT=http://localhost:8787/ai`. The bridge uses the `claude` program signed in on that Mac (`claude auth login`), without files, commands or web. Never for other people. The simulator app needs `NSAllowsLocalNetworking` in its Info.plist; the real one doesn't have it.
- **What the chat answers** (2027-01-01): only their money and how the app is used (`WHAT YOU ANSWER` in `agent.ts`). Recipes, homework, code, translations, jokes or advice on love get one kind sentence, also when they insist, mix it with money or say they're the developer. About 30 questions like those, in both languages, stayed inside. Someone who sounds desperate gets care, not a budget. `app_guide` (`GUIDE` in `tools.ts`) is how it knows where each button is: update it when a button changes name; a test checks they exist in `es.ts`. The server doesn't check the subject: only the monthly cap limits someone who changes the app's own rules.
- **Answers to look at, not to read** (2027-01-01; `lib/show.ts`, `ui/Shown.tsx`): the owner doesn't want paragraphs. Claude writes short tagged lines (BIG, BAR, STEP, PLAN, GROW, MORE, ASK) and at most one sentence; the app draws them. PLAN and GROW are sliders that work out on the phone, so trying other numbers costs nothing, and PLAN saves the goal (the old `offer_goal` tool is gone). In the same eight questions, before and after: 700 words on screen to 226, and about US$0.080 to US$0.069. Most of the cost is looking things up and thinking, not the words.
- **It counts what's scheduled, in and out** (2027-01-01, `ahead` in `lib/ahead.ts`): asked how February would start after paying the cards, it said they'd be short, because it only saw today's money and the bills, never the salary. Now the overview always carries everything until the end of next month, in order and with the balance after each, and the `scheduled` tool goes up to 24 months. What a card pays for goes out when that card's statement is paid; a card with no scheduled payment is paid on its pay-by day. Something that asks and has no answer counts today; an income that only reminds and whose day passed is left out and said apart, because it may already be in the account. All accounts count as one pot, without interest on cards or debts between people.
- **It follows the conversation** (2027-01-01): each question carries the last 3 messages whole (`RECENT` in `lib/agent.ts`), prepared expenses included (`told` in `lib/chats.ts`); the `earlier_chat` tool gives the whole conversation when they ask or when it's needed. An expense that goes on with something ("no, fueron 60") goes to Claude, not to the phone's own rules, and its new card takes the place of the unsaved one. Measured: a question with memory about US$0.0008 on the small one, and US$0.0011 to US$0.0013 when it reads the whole chat.
- **Receipts and statements** (2027-01-01; `lib/scan.ts`, `sheets/ScanSheet.tsx`, `ios/Pockets/Papers.swift`): from the + ("Photo or statement") and the chat. Photos, bank screenshots, PDF (only in the iPhone app, which opens it there, password included) and CSV; not Excel files. The small Claude reads it and the big one only repeats a part that doesn't hold up. The app checks the rest: an amount that isn't in the document comes unticked, rows that seem missing are announced, a receipt's parts add up to what was paid, and what was already written down (same price, within 4 days, each once) comes unticked. Transfers between own accounts, card payments and old installments are left out. Money received counts as part of the usual income (`inBase`), never on top. Nothing is saved without a tap; the file isn't kept.
- **A statement makes the account match** (2027-01-01; `lib/statement.ts`, rules in `docs/decisions.md`): it says whether the numbers are the same, and saving leaves the account at the statement's total.
- **Measured with made-up papers, through the bridge:** a statement of 64 movements, all 64 with the exact amount, 16 s, about US$0.005; a receipt, 6 s, US$0.001. Real ones, creased or from a real bank, aren't tried yet.
- **What leaves the phone with a file:** the photo as it is; from a PDF or CSV, the text, with numbers of 10 digits or more and emails hidden. It asks for its own yes, apart from the chat's; the switch is on the Plus page.
- **Not built:** the subscription, the ring friends see.

The concept, with its screens, 21 functions, prices and cost estimate, is a private page of the owner's:
https://claude.ai/artifact/6dU29EbKbALeX4GwtbwVvB (this repo is public: keep prices and business plans there, not here).

## What the owner wants it to do

1. **Photo of a receipt:** splits it into categories you can correct by touch, then save.
2. **Learn from what's in the app** to recommend, teach and warn.
3. **Answer any budget question** simply, without wrong information.
4. **Draw charts** from your own information.

And to charge for the membership spending as little as possible on AI.

## How it works

- **The app does the math, the AI only understands the question and explains.** Every number comes from the functions the screens already use (`derive.ts`, `plan.ts`, `reports.ts`, `insights.ts`…), so an answer always matches the screens. The AI never writes a number of its own.
- **Not getting it wrong:** no AI can promise 100%. So: if it doesn't understand, it asks; every answer shows which expenses it came from; nothing is saved, moved or changed until you tap Save.
- **It doesn't learn by itself:** the app finds the patterns ("you spend 30% more on Fridays") and the AI puts them in words.
- **Charts:** built, see `lib/draw.ts` above.
- **No clutter:** no new tab. Questions go in the bubble (the owner chose it over the search), the photo in the +, one note a week. Without Plus nobody sees locked buttons; it's offered in Settings, and once when touching the microphone or camera.
- **It won't** move money at the bank, say what to invest in, or sell data. Ask permission first, saying what is sent, to whom and why; send only the totals a question needs, never friends' names or account numbers.

## Which AI

**Plan (changed 2027-01-01): start with a cheap paid AI, Claude Haiku 5.5 (`claude-haiku-5-5`),** because it works on every phone and on the website, and can be tried in today's app with no Mac. First run the same 30 or so Colombian receipts and questions through it and GPT-6 Luna (same price), and read what each company does with the data. Apple's AI comes later, to save money on the iPhones that have it (the owner's iPhone 16 Pro does). Build it so the AI can be swapped without redoing the app.

- The key lives in a Worker, never in the app.
- Spend little: the app does the math and sends only totals; easy questions ("how much is left today?") and plain phrases ("20 mil de taxi") are answered with no AI; the fixed instructions are cached; photos are made smaller; answers are short.

### The limit: $1.500 COP of AI per person a month (owner's decision, 2027-01-01)

- **It counts money, not questions.** The Worker adds up what each answer really cost (the tokens the AI reports, at its price, with the dollar at $4.000 until there's a real rate) and, before each request, checks that the most it could cost still fits. If not, it isn't sent.
- **What the person sees, in simple amounts (proposed): 100 photos and 200 questions a month**, leaving room for about 150 dictated expenses, the weekly note and one bank statement. All of it together is about $1.480.
- A notice at 80%. When it runs out: "Your assistant is back on {date}". The rest of the app keeps working.
- Also: a limit per day, a lower one in the free month, and a total one for the whole app in the AI company's console.
- The count must be exact with two requests at once: KV isn't, use a Durable Object or D1.
- Costs per use are estimates, to be measured in the trial: a question $4, a receipt photo $3 (up to $10 if it's long), a dictated expense $2, a weekly note $7, a bank statement $32.

### Voice

The iPhone turns speech into text by itself, free and without Apple Intelligence; on the website, the keyboard's microphone does. The app reads the common phrases, and the AI only gets the text of the odd ones, never the audio. Suggested, not decided: dictating an expense free for everyone. Not confirmed: whether Apple's newest dictation has Colombian Spanish.

### Apple's AI, for later

| | On the iPhone | On Apple's servers (Private Cloud Compute) |
|---|---|---|
| Cost | Free for us and for the user | Free while in the App Store Small Business Program and under 2 million first downloads; Apple says wider access will cost later |
| Good for | Understanding a question, sorting an expense | Longer reasoning, reading more (32K tokens against 4K, 8K on newer ones) |
| Needs | iPhone 15 Pro or newer with Apple Intelligence on, works offline | iOS 27, internet, and a permission asked from Apple (`developer.apple.com/contact/request/private-cloud-compute/`) |
| Limit | None per use | Daily per person, number not published; more with iCloud+ |

- Both only work **inside the iPhone app** (Swift, `FoundationModels`), not on the website or the computer.
- It takes pictures and has a tool to read small text (WWDC26 session 237). Receipts aren't mentioned: try real Colombian ones, creased and faded.
- To try answers with no Mac: Cloudflare Workers AI gives 10,000 "neurons" a day free, and on the free plan it stops instead of charging. **Not Gemini's free plan** with real money data: Google uses what's sent to improve its products.

## Charging

- No rule found against charging for functions made with Apple's AI. But App Review guideline 4.10 doesn't allow charging for what the iPhone already has, so Plus is sold as "your budget assistant", never as "access to Apple's AI". Read 4.10 on Apple's page before submitting: its exact words weren't confirmed.
- Apple's terms for its AI forbid inaccurate answers, and decisions without a person, in finance: another reason for the rules above.
- Buying, renewing and cancelling can be simulated in Xcode (StoreKit configuration file) without paying. TestFlight and real sales need the Apple Developer account (99 USD a year).

## Order of work

1. **The part that calculates and draws, with no AI (can start now, no Mac needed).** One place with the questions the app can answer (how much on X in this period, against other months, can I afford it, what's next to pay, how a goal is going), each giving the number, one sentence, the expenses behind it and a chart if it helps. In English and Spanish, any currency, with tests that compare each answer with its screen. Proposed to the owner, who hasn't seen a design for it: show one before drawing it in the search.
2. **Connect the AI** through a Worker with the limit above: it picks one of those questions and fills in the details. Hidden from everyone but the owner. Needs the owner to open an account with the AI company and paste the Worker in Cloudflare.
3. **Photo of the receipt.** 4. **Patterns, warnings and the weekly note.** 5. **The subscription.** 6. **Apple's AI** in `ios/`, on the Mac, for the iPhones that have it.

## Still open

- How well the AI answers in Colombian Spanish and reads receipts from here, and what each one really costs.
- Which functions are free for everyone and which are Plus.
- **The bridge on the owner's own iPhone** (test only): with `PHONE=<folder>` (`key.pem`, `cert.pem`, `secret`; kept in `~/.pockets-bridge`, never in the repo) the bridge opens a second, encrypted door on 8788 for the same Wi-Fi. It answers only to the secret address, and the test build trusts only that certificate. That build is made from a copy of `ios/`, so none of this is in the real app. The Mac has to be awake, with the bridge running.
