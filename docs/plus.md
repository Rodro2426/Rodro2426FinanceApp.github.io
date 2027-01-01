# POCKETS Plus: the paid version with AI

Agreed with the owner on 2026-12-31. **Nothing is built yet.** Start here when the owner says "empecemos con la IA".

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
- **Charts:** the AI picks which one, the app draws it (`ui/charts.tsx`).
- **No clutter:** no new tab or button. Questions go in the search that exists, the photo in the +, one note a week. Without Plus nobody sees locked buttons; it's offered in Settings, and once when touching the microphone or camera.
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
