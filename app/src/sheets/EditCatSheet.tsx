// One category in a small sheet: its name, icon, colour and what's inside. Opened from the setup.
import { useState } from 'react';
import { RED, TEXT } from '../lib/constants';
import { addCat, catItems, expenseCatClash, removeCat, renameExpenseCat } from '../lib/categories';
import { closeSheet, flash, openSheet, setData, useApp } from '../lib/store';
import { catHue, catIconOf } from '../ui/CategoryPicker';
import { initialOf } from '../lib/derive';
import { HuePicker } from '../ui/HuePicker';
import { textInput } from '../ui/bits';
import * as I from '../ui/icons';
import { tr } from '../lib/i18n';
import type { Category } from '../lib/types';
import { FolderIconPicker, NameEditor } from '../screens/Categories';
import { SheetFrame } from './Sheet';

export function EditCatSheet({ folder }: { folder: string }) {
  const { data: d } = useApp();
  const [name, setName] = useState(folder), [sub, setSub] = useState('');
  const k = d.cats.find(x => x.name === name), h = catHue(name), icon = catIconOf(name), letter = initialOf(tr(name));
  const edit = (patch: (y: Category) => Partial<Category>) => setData(x => ({ cats: x.cats.map(y => (y.name === name ? { ...y, ...patch(y) } : y)) }));
  const rename = (to: string) => {
    const into = expenseCatClash(d, name, to), target = into ?? to.trim();
    // It keeps its colour and icon (which otherwise come from the name).
    setData(x => { const r = renameExpenseCat(x, name, to); return r && !into ? { ...r, cats: r.cats!.map(y => (y.name === target ? { ...y, hue: y.hue ?? h, icon: icon === letter ? undefined : icon } : y)) } : r ?? {}; });
    setName(target);
  };
  const add = () => { if (sub.trim()) { setData(x => addCat(x, name, sub)); setSub(''); } };
  // With something in it (a fixed bill), it first asks where that goes.
  const remove = () => {
    const it = catItems(d, name);
    if (it.expenses.length || it.bills.length) return openSheet({ name: 'deleteCat', folder: name });
    setData(x => removeCat(x, name, undefined, ['', ''])); closeSheet(); flash(`${tr(name)} removed`);
  };
  const label = (t: string) => <span style={{ fontSize: 13, fontWeight: 700, marginTop: 6 }}>{t}</span>;
  return (
    <SheetFrame title="Edit category" action={{ label: 'Done', onClick: closeSheet }}>
      {k && <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {label('Name')}
        <NameEditor key={name} name={name} clash={to => expenseCatClash(d, name, to)} onSave={rename} />
        {label('Icon')}
        <FolderIconPicker name={name} hue={h} value={icon === letter ? undefined : icon} onChange={i => edit(() => ({ icon: i ?? letter }))} />
        {label('Color')}
        <div style={{ margin: '-4px -12px 0' }}><HuePicker value={h} onChange={hue => edit(() => ({ hue }))} label="Category color" /></div>
        {label('Inside')}
        {k.subs.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {k.subs.map(s => <button key={s} onClick={() => setData(x => removeCat(x, name, s, [name, '']))} aria-label={`Remove ${tr(s)}`} className="pr97" style={{ minHeight: 44, padding: '0 12px 0 16px', borderRadius: 24, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>{s}<span aria-hidden="true" style={{ fontSize: 18, opacity: 0.7 }}>×</span></button>)}
        </div>}
        <div style={{ display: 'flex', gap: 8 }}>
          <input value={sub} onChange={e => setSub(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); }} placeholder="Add one inside" aria-label="Add one inside" enterKeyHint="done" style={{ ...textInput, flex: 1 }} />
          {sub.trim() && <button onClick={add} className="pr97" style={{ padding: '0 18px', borderRadius: 14, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Add</button>}
        </div>
        <button onClick={remove} className="pr97" style={{ marginTop: 10, minHeight: 46, borderRadius: 999, border: 0, background: 'var(--color-accent-100)', color: RED, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}><I.Trash size={15} />Remove category</button>
      </div>}
    </SheetFrame>
  );
}
