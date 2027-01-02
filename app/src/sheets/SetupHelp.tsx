// "How does this work?" on each screen of the first-time setup: the idea in a picture, and what that screen creates.
import { closeSheet } from '../lib/store';
import { ink, tint } from '../lib/constants';
import { PrimaryBtn } from '../ui/bits';
import { glyph } from '../ui/PocketIcons';
import { SheetFrame } from './Sheet';

type Tile = [icon: string, name: string, hue: number];
interface Help { title: string; /** Three tiles, and the sign between them. */ art: [Tile, string, Tile, string, Tile]; is: string; /** A second idea of the same screen. */ also?: string; make: string; tip: string }
const HELP: Record<string, Help> = {
  name: { title: 'How POCKETS works', art: [['pk:bank', 'What you have', 205], '→', ['pk:pocket', 'Your pockets', 300], '→', ['pk:cart', 'You spend', 150]],
    is: 'POCKETS tells you how much you can spend without worrying.', make: 'Your profile. Then we set up your money step by step.', tip: 'Everything can be changed later.' },
  mode: { title: 'Simple or detailed', art: [['pk:plate', 'Simple', 40], '·', ['pk:swap', 'You can switch', 235], '·', ['pk:bank', 'Detailed', 205]],
    is: 'Simple only writes down expenses. Detailed manages all your money.', make: 'What your app shows and what it asks you.', tip: 'Switch any day in your profile. Nothing gets lost.' },
  currency: { title: 'Your currency', art: [['pk:bank', 'Accounts', 205], '+', ['pk:card', 'Cards', 20], '=', ['pk:chart', 'Your total', 150]],
    is: 'It’s the currency your totals add up in.', make: 'How your amounts look and which banks you see next.', tip: 'If an account is in another currency, you change it later in that account.' },
  account: { title: 'Accounts and boxes', art: [['pk:bank', 'Account', 205], '+', ['pk:beach', 'Box', 300], '=', ['pk:money', 'Your money', 150]],
    is: 'An account is where your money is: a bank, a wallet or cash.', also: 'A box is money set apart inside an account, like for a trip.', make: 'Your accounts and boxes, with what each one has today. In the account, type only what’s outside its boxes.', tip: 'Credit cards don’t go here. You add them later, in their own step.' },
  income: { title: 'Your income', art: [['pk:calendar', 'Payday', 235], '→', ['pk:money', 'Your pay', 150], '→', ['pk:bank', 'Your account', 205]],
    is: 'What reaches you each month, after deductions.', make: 'A scheduled income that arrives on your payday.', tip: 'If a month is different, you change only that month.' },
  card: { title: 'Credit cards', art: [['pk:cart', 'You buy', 150], '→', ['pk:card', 'You owe', 20], '→', ['pk:calendar', 'You pay', 235]],
    is: 'The card’s limit isn’t your money. What you spend is a debt.', also: 'On the cutoff day the statement closes. The pay-by day is the last day to pay it.', make: 'Your card, with what you owe and its dates.', tip: 'Paying the card isn’t a new expense: each purchase already counted.' },
  bills: { title: 'Fixed bills', art: [['pk:home', 'Rent', 85], '+', ['pk:phone', 'Internet', 235], '=', ['pk:calendar', 'Your calendar', 300]],
    is: 'What you pay every month, like rent or internet.', make: 'Your payment calendar, with reminders.', tip: 'They come off your income first, so you know what’s really free.' },
  pockets: { title: 'What is a pocket?', art: [['pk:money', 'Your income', 150], '→', ['pk:cart', 'Groceries', 85], '+', ['pk:bus', 'Transport', 235]],
    is: 'A pocket is how much you can spend on one thing, like groceries.', make: 'Your pockets, each with its amount.', tip: 'Your money doesn’t move: it stays in your bank.' },
  limit: { title: 'Your limit', art: [['pk:target', 'Limit', 300], '−', ['pk:cart', 'You spend', 150], '=', ['pk:money', 'You have left', 205]],
    is: 'The most you want to spend in a month.', make: 'A count of how much you have left.', tip: 'It only guides you. It never blocks a purchase.' },
  done: { title: 'All set', art: [['pk:cart', 'You spend', 150], '→', ['pk:receipt', 'You write it down', 85], '→', ['pk:chart', 'You see it all', 235]],
    is: 'Your POCKETS is ready to use.', make: 'Nothing else. What you see here is optional.', tip: 'Write down your first expense with the + button.' },
  split: { title: 'Your split', art: [['pk:money', 'Your income', 150], '−', ['pk:pocket', 'Your pockets', 300], '=', ['pk:sprout', 'To save', 205]],
    is: 'How much of your income goes to each pocket.', make: 'Your plan for the month.', tip: 'What you don’t share out is left to save.' },
  cats: { title: 'Categories and tags', art: [['pk:cart', 'Expense', 150], '→', ['pk:folder', 'Category', 85], '+', ['pk:tag', 'Tag', 300]],
    is: 'A category is the folder an expense goes in, like Food.', also: 'A tag is a mark you choose, like #trip.', make: 'The folders and tags you’ll use.', tip: 'A pocket says how much. A category says on what.' },
  invest: { title: 'Your investments', art: [['pk:chart', 'Stocks', 235], '+', ['pk:bank', 'Deposits', 300], '+', ['pk:bars', 'Funds', 150]],
    is: 'Money you put to work so it grows.', also: 'A savings box that earns interest is already in your accounts. Don’t add it again.', make: 'Your investments page, with what each one is worth and what it has earned.', tip: 'Adding them here doesn’t take money out of your accounts.' },
  touches: { title: 'Reminders and lock', art: [['pk:bell', 'Reminds you', 85], '+', ['pk:lock', 'Locks', 235], '=', ['pk:sparkle', 'More peace', 300]],
    is: 'Reminders of your payments, and a lock for your app.', make: 'Only what you turn on here.', tip: 'You can turn them off any day in Settings.' }
};

export function SetupHelpSheet({ step }: { step: string }) {
  const h = HELP[step];
  if (!h) return null;
  const row = (icon: string, hue: number, label: string, text: string, more?: string) => (
    <div className="sh-row"><span aria-hidden="true" className="ic" style={{ background: tint(hue), color: ink(hue) }}>{glyph(icon)}</span>
      <span><b>{label}</b><span>{text}</span>{more && <span>{more}</span>}</span></div>
  );
  return (
    <SheetFrame title={h.title}>
      <div className="sh-art">
        {h.art.map((t, i) => (typeof t === 'string' ? <i key={i} aria-hidden="true">{t}</i>
          : <span key={i} style={{ background: tint(t[2]), color: ink(t[2]) }}><span aria-hidden="true">{glyph(t[0])}</span><b>{t[1]}</b></span>))}
      </div>
      <div className="sh-rows">
        {row('pk:book', 235, 'What it is', h.is, h.also)}
        {row('pk:sparkle', 300, 'What we’re creating', h.make)}
        {row('pk:flame', 60, 'Good to know', h.tip)}
      </div>
      <PrimaryBtn onClick={closeSheet}>Got it</PrimaryBtn>
    </SheetFrame>
  );
}
