# POCKETS Plus: the paid version with AI

Agreed with the owner on 2026-12-31. **Nothing is built yet.** Start here when the owner says "empecemos con la IA".

The concept, with its screens, 21 functions, prices and cost estimate, is a private page of the owner's:
https://claude.ai/artifact/6dU29EbKbALeX4GwtbwVvB (this repo is public: keep prices and business plans there, not here).

## What the owner wants it to do

1. **Photo of a receipt:** splits it into categories you can correct by touch, then save.
2. **Learn from what's in the app** to recommend, teach and warn.
3. **Answer any budget question** simply, without wrong information.
4. **Draw charts** from your own information.

And to charge for the membership without paying for AI tokens, if possible.

## How it works

- **The app does the math, the AI only understands the question and explains.** Every number comes from the functions the screens already use (`derive.ts`, `plan.ts`, `reports.ts`, `insights.ts`…), so an answer always matches the screens. The AI never writes a number of its own.
- **Not getting it wrong:** no AI can promise 100%. So: if it doesn't understand, it asks; every answer shows which expenses it came from; nothing is saved, moved or changed until you tap Save.
- **It doesn't learn by itself:** the app finds the patterns ("you spend 30% more on Fridays") and the AI puts them in words.
- **Charts:** the AI picks which one, the app draws it (`ui/charts.tsx`).
- **No clutter:** no new tab or button. Questions go in the search that exists, the photo in the +, one note a week. Without Plus nobody sees locked buttons; it's offered in Settings, and once when touching the microphone or camera.
- **It won't** move money at the bank, say what to invest in, or sell data. Ask permission first, saying what is sent, to whom and why; send only the totals a question needs, never friends' names or account numbers.

## Which AI

**Plan: start with Apple's only**, and offer Plus only on iPhones that have it. The owner's iPhone 16 Pro does. Build it so the AI can be swapped without redoing the app.

| | On the iPhone | On Apple's servers (Private Cloud Compute) |
|---|---|---|
| Cost | Free for us and for the user | Free while in the App Store Small Business Program and under 2 million first downloads; Apple says wider access will cost later |
| Good for | Understanding a question, sorting an expense | Longer reasoning, reading more (32K tokens against 4K, 8K on newer ones) |
| Needs | iPhone 15 Pro or newer with Apple Intelligence on, works offline | iOS 27, internet, and a permission asked from Apple (`developer.apple.com/contact/request/private-cloud-compute/`) |
| Limit | None per use | Daily per person, number not published; more with iCloud+ |

- Both only work **inside the iPhone app** (Swift, `FoundationModels`), not on the website or the computer.
- It takes pictures and has a tool to read small text (WWDC26 session 237). Receipts aren't mentioned: try real Colombian ones, creased and faded.
- **Paying for another AI comes later,** if people without those iPhones want Plus or Apple's falls short. The key would live in a Worker, never in the app.
- To try answers with no Mac: Cloudflare Workers AI gives 10,000 "neurons" a day free, and on the free plan it stops instead of charging. **Not Gemini's free plan** with real money data: Google uses what's sent to improve its products.

## Charging

- No rule found against charging for functions made with Apple's AI. But App Review guideline 4.10 doesn't allow charging for what the iPhone already has, so Plus is sold as "your budget assistant", never as "access to Apple's AI". Read 4.10 on Apple's page before submitting: its exact words weren't confirmed.
- Apple's terms for its AI forbid inaccurate answers, and decisions without a person, in finance: another reason for the rules above.
- Buying, renewing and cancelling can be simulated in Xcode (StoreKit configuration file) without paying. TestFlight and real sales need the Apple Developer account (99 USD a year).

## Order of work

1. **The part that calculates and draws, with no AI (can start now, no Mac needed).** One place with the questions the app can answer (how much on X in this period, against other months, can I afford it, what's next to pay, how a goal is going), each giving the number, one sentence, the expenses behind it and a chart if it helps. In English and Spanish, any currency, with tests that compare each answer with its screen. Proposed to the owner, who hasn't seen a design for it: show one before drawing it in the search.
2. **Connect Apple's AI** in `ios/`, on the Mac with Xcode: it picks one of those questions and fills in the details. Try it in Colombian Spanish on the owner's iPhone, hidden from everyone else.
3. **Photo of the receipt.** 4. **Patterns, warnings and the weekly note.** 5. **The subscription.**

## Still open

- How well Apple's AI answers in Colombian Spanish and reads receipts from here.
- Which functions are free for everyone and which are Plus.
