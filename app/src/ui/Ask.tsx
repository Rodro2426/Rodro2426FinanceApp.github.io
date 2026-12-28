// POCKETS' own question box, instead of the browser's grey pop-up: "Delete this debt?" with Cancel and a red button.
//   if (!await ask('Delete this message for everyone?', 'Delete')) return;
//   const why = await askText('What is wrong?', 'Send');   // null when they cancel
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { tr } from '../lib/i18n';
import { textInput } from './bits';

interface Question { text: string; ok: string; detail?: string; /** Not a delete: the button isn't red. */ calm?: boolean; input?: 'text' | 'password'; done: (v: string | null) => void }
let show: ((q: Question) => void) | null = null;
const open = (q: Omit<Question, 'done'>) => new Promise<string | null>(done => { if (show) show({ ...q, done }); else done(null); });

/** `text`: one question; what comes after its first "?" goes smaller below. */
export const ask = async (text: string, ok: string, more?: { detail?: string; calm?: boolean }) => (await open({ text, ok, ...more })) !== null;
export const askText = (text: string, ok: string, input: 'text' | 'password' = 'text') => open({ text, ok, input, calm: true });

export function AskHost() {
  const [q, setQ] = useState<Question | null>(null);
  const [value, setValue] = useState('');
  const box = useRef<HTMLFormElement>(null), first = useRef<HTMLElement | null>(null), back = useRef<Element | null>(null);
  useEffect(() => {
    show = n => { back.current = document.activeElement; setValue(''); setQ(old => { old?.done(null); return n; }); };
    return () => { show = null; };
  }, []);
  useEffect(() => { if (q) first.current?.focus(); }, [q]);
  if (!q) return null;
  const end = (v: string | null) => { setQ(null); q.done(v); (back.current as HTMLElement | null)?.focus?.({ preventScroll: true }); };
  const all = tr(q.text), cut = all.indexOf('? ') + 1;
  const title = cut ? all.slice(0, cut) : all, detail = q.detail ? tr(q.detail) : cut ? all.slice(cut + 1) : '';
  const onKey = (e: KeyboardEvent) => {
    e.stopPropagation(); // Escape closes this box, not the sheet under it
    if (e.key === 'Escape') end(null);
    if (e.key !== 'Tab') return;
    const f = [...box.current!.querySelectorAll<HTMLElement>('input,button')], i = f.indexOf(document.activeElement as HTMLElement);
    e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
  };
  const btn = { flex: 1, minHeight: 50, padding: '8px 14px', borderRadius: 999, border: 0, fontSize: 16, fontWeight: 700, cursor: 'pointer' } as const;
  return (
    <div data-modal onKeyDown={onKey} style={{ position: 'fixed', inset: 0, zIndex: 110, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--top) 28px var(--tb)' }}>
      <div className="ask-scrim" onClick={() => end(null)} style={{ position: 'absolute', inset: 0, background: 'rgba(20,20,28,.42)' }} />
      <form ref={box} className="ask-box" role="alertdialog" aria-modal="true" aria-labelledby="ask-t" aria-describedby={detail ? 'ask-d' : undefined}
        onSubmit={e => { e.preventDefault(); end(value); }}
        style={{ position: 'relative', width: '100%', maxWidth: 360, maxHeight: '100%', overflowY: 'auto', boxSizing: 'border-box', background: 'var(--surface)', color: 'var(--color-text)', borderRadius: 28, padding: '24px 20px 18px', display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'center' }}>
        <span id="ask-t" translate="no" style={{ fontSize: 19, lineHeight: 1.25, fontWeight: 700, letterSpacing: '-0.02em', overflowWrap: 'anywhere' }}>{title}</span>
        {detail && <span id="ask-d" translate="no" style={{ fontSize: 15, lineHeight: 1.4, color: 'var(--color-neutral-700)', overflowWrap: 'anywhere' }}>{detail}</span>}
        {q.input && <input ref={el => { first.current = el; }} type={q.input} aria-labelledby="ask-t" autoComplete="off" value={value} onChange={e => setValue(e.target.value)} style={{ ...textInput, background: 'var(--color-neutral-100)', marginTop: 6 }} />}
        <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
          <button type="button" ref={q.input ? undefined : el => { first.current = el; }} onClick={() => end(null)} className="pr97" style={{ ...btn, background: 'var(--color-neutral-200)', color: 'var(--color-text)' }}>Cancel</button>
          <button type="submit" className="pr97" style={{ ...btn, background: q.calm ? 'var(--action)' : '#c62f3b', color: q.calm ? 'var(--action-ink)' : '#fff' }}>{q.ok}</button>
        </div>
      </form>
    </div>
  );
}
