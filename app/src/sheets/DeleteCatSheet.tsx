// Deleting a folder or a category: if there's anything in it, asks where that goes first; nothing is deleted until the button is tapped.
import { useState } from 'react';
import { RED, TEXT } from '../lib/constants';
import { catItems, removeCat } from '../lib/categories';
import { UNCAT, catLabel } from '../lib/folders';
import { plural } from '../lib/derive';
import { closeSheet, flash, setData, useApp } from '../lib/store';
import { tr } from '../lib/i18n';
import { CategoryPicker, type CatPick } from '../ui/CategoryPicker';
import { SheetFrame } from './Sheet';

export function DeleteCatSheet({ folder, sub }: { folder: string; sub?: string }) {
  const { data: d } = useApp();
  const [to, setTo] = useState<CatPick>(['', '']);
  const name = tr(sub ?? folder), { expenses, bills } = catItems(d, folder, sub), full = expenses.length + bills.length > 0;
  const inside = sub === undefined ? d.cats.find(k => k.name === folder)?.subs.length ?? 0 : 0;
  // Typing the name of the one being deleted would pick itself.
  const self = to[0] === folder && (sub === undefined || to[1] === sub), ready = !full || (!!to[0] && !self);
  const has = [expenses.length ? plural(expenses.length, 'expense') : '', bills.length ? plural(bills.length, 'scheduled item') : ''].filter(Boolean).map(tr).join(' · ');
  const go = () => {
    setData(x => removeCat(x, folder, sub, to));
    closeSheet(); flash(full ? `${name} deleted. What it had is now in ${tr(catLabel(to))}.` : `${name} deleted`);
  };
  const note = { margin: '0 4px', fontSize: 14, lineHeight: 1.45, color: 'var(--color-neutral-700)' } as const;
  const btn = { width: '100%', height: 52, borderRadius: 999, border: 0, fontSize: 16, fontWeight: 700, cursor: 'pointer' } as const;
  return (
    <SheetFrame title={`Delete ${name}?`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {full ? <>
          <span style={{ ...note, color: TEXT, fontWeight: 700 }}>{has}</span>
          <span style={note}>Choose where to move what it has. Amounts, dates and pockets don't change.</span>
          {to[0] === UNCAT ? null : <CategoryPicker needSub without={[folder, sub]} value={to} onChange={setTo} />}
          <button onClick={() => setTo(to[0] === UNCAT ? ['', ''] : [UNCAT, ''])} aria-pressed={to[0] === UNCAT} style={{ ...btn, height: 46, fontSize: 14, background: to[0] === UNCAT ? 'var(--action)' : 'var(--surface)', color: to[0] === UNCAT ? 'var(--action-ink)' : TEXT }}>{to[0] === UNCAT ? 'Without a category, to sort later ✓' : 'Leave it without a category for now'}</button>
          {self && <span style={{ ...note, color: RED }}>That's the one you're deleting. Choose another.</span>}
        </> : <span style={note}>There's nothing in it, so no expense changes.</span>}
        {inside > 0 && <span style={note}>The categories inside the folder are deleted too.</span>}
        <button onClick={go} disabled={!ready} style={{ ...btn, marginTop: 4, background: 'var(--color-accent)', color: '#fff', opacity: ready ? 1 : 0.4 }}>{full ? 'Move and delete' : 'Yes, delete'}</button>
        <button onClick={closeSheet} style={{ ...btn, background: 'transparent', color: TEXT }}>Cancel</button>
      </div>
    </SheetFrame>
  );
}
