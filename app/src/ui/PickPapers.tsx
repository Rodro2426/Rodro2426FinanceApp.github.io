// The button that asks for a receipt or a statement. Apart from its sheet, which isn't needed on the first screen.
import type { ReactNode } from 'react';
import { openSheet } from '../lib/store';
import { haptic } from './haptic';

/** The files chosen, on their way to the sheet: they don't fit in the app's state. */
let chosen: File[] = [];
export const takeChosen = () => { const f = chosen; chosen = []; return f; };
/** The phone's own menu: take a photo, the photo library or a file. */
export function PickPapers({ className, label, children, onPick }: { className?: string; label: string; children: ReactNode; onPick?: (f: File[]) => void }) {
  return <label className={className}>{children}
    <input type="file" aria-label={label} multiple accept="image/*,application/pdf,.pdf,text/csv,.csv" onClick={() => haptic()} onChange={e => { const f = [...e.target.files ?? []]; e.target.value = ''; if (!f.length) return; if (onPick) onPick(f); else { chosen = f; openSheet({ name: 'scan' }); } }} />
  </label>;
}
