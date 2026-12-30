// Keeps the iPhone's Home Screen widgets up to date, and saves what was touched on them (lib/widgets.ts does the thinking).
// Only loaded inside an iPhone app that has them (App.tsx): the web version never asks for this file.
import { phone, phoneFacts } from './native';
import { getData, isPersisting, setData, flash } from './store';
import { todayISO, shortDate } from './dates';
import { tripScale } from './derive';
import { peopleOf } from './people';
import { getSocial, myUid } from './social';
import { isOpen } from './debts';
import { lockOn } from './lock';
import { moneyHidden } from './privacy';
import { applyLeft, buildSnaps, type Left, type Owes } from './widgets';

/** Who owes whom, with what it's for: the newest open debt, or the trip. */
export const owes = (): Owes[] => peopleOf(getData(), getSocial(), myUid(), tripScale()).map(p => {
  const debt = p.debts.filter(isOpen).sort((a, b) => b.ts - a.ts)[0];
  return { key: p.key, name: p.name, net: p.net, note: debt?.note || p.trips[0]?.trip.name || (debt ? shortDate(debt.date) : '') };
});

let last = '', busy = false;
/** Hands the phone the next seven days, and takes back what was touched. Amounts go as dots with the eye off or the lock on. */
export async function syncWidgets() {
  if (busy || !phoneFacts?.widgets || !isPersisting()) return;
  busy = true;
  try {
    // First what was touched, so the numbers that go out already count it. An item is only let go once it's saved.
    const left = JSON.parse((await phone<string>('widgetsLeft')) || '[]') as Left[];
    if (left.length) {
      const { patch, added } = applyLeft(getData(), left);
      if (patch) setData(patch);
      await phone('widgetsTook', { ids: left.map(x => x.id) });
      if (added) flash(added === 1 ? 'Saved 1 from your widgets' : `Saved ${added} from your widgets`);
    }
    const json = JSON.stringify(buildSnaps(getData(), todayISO(), owes(), moneyHidden() || lockOn()));
    if (json !== last && await phone<boolean>('widgets', { json })) last = json;
  } catch { /* An app from before the widgets: nothing to do. */ } finally { busy = false; }
}
