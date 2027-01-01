// "Say it" inside the + (POCKETS Plus): you tell what you bought, out loud or typing, and it comes out ready to save. Only
// expenses: nothing said here is taken as a question or a plan, whatever the chat was about.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { amountsIn, type Draft } from '../lib/ask';
import { hasAssistant, listen, listenEnd, purchases, warmUp } from '../lib/brain';
import { todayISO } from '../lib/dates';
import { flash, getData, openSheet } from '../lib/store';
import { Alive } from '../ui/AskBubble';
import { Drafts } from '../ui/Drafts';
import { haptic } from '../ui/haptic';
import * as I from '../ui/icons';
import { askPeople } from '../ui/shortcutFeed';
import { canScan } from '../lib/scan';
import { PickPapers } from '../ui/PickPapers';
import { SheetFrame } from './Sheet';

/** The buttons on top of the + . Nothing where there's no assistant. */
export const SayButton = () => (hasAssistant() ? <div className="say-row">
  <button className="say-btn" onClick={() => { haptic(); openSheet({ name: 'say' }); }}><Alive /><I.Mic size={20} sw={2.2} /><span>Say it</span></button>
  {canScan() && <PickPapers className="say-btn paper" label="Photo or statement"><I.Receipt size={20} sw={2.1} /><span>Photo or statement</span></PickPapers>}
</div> : null);

export function SaySheet() {
  const [on, setOn] = useState(false), [heard, setHeard] = useState(''), [text, setText] = useState(''), [wait, setWait] = useState(false), [miss, setMiss] = useState(false);
  const [t, setT] = useState<{ drafts?: Draft[]; saved?: string[] }>({});
  const alive = useRef(true), eq = useRef<HTMLSpanElement>(null), before = useRef('');
  const read = async (said: string) => {
    // Without an amount it waits for it: what was said before counts too.
    const q = [before.current, said.trim()].filter(Boolean).join(' '); setOn(false); setText(''); if (!q) return;
    setHeard(q); const none = !amountsIn(q).length; setMiss(none); before.current = none ? q : ''; if (none) return;
    setWait(true); const drafts = await purchases(getData(), askPeople(), q, todayISO()).catch(() => []);
    if (!alive.current) return; setWait(false); haptic('success'); setT({ drafts });
  };
  const start = async () => {
    haptic(); if (!miss) { setHeard(''); before.current = ''; } setT({}); setOn(true);
    const why = await listen((s, loud, over) => {
      if (!alive.current) return;
      if (over) { if (s.trim()) void read(s); else setOn(false); return; }
      setHeard([before.current, s].filter(Boolean).join(' ')); eq.current?.style.setProperty('--loud', String(0.18 + loud * 0.82));
    });
    if (why && alive.current) { setOn(false); flash(why === 'denied' ? 'Turn on the microphone for POCKETS in your iPhone Settings' : "This iPhone can't take dictation in your language yet. Type it instead."); }
  };
  useEffect(() => { alive.current = true; warmUp(); void start(); return () => { alive.current = false; listenEnd(true); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const kept = !!t.saved?.length;
  return (
    <SheetFrame title="Say your expense">
      <div className="say">
        {heard ? <p className="heard" translate="no">{heard}</p> : <p className="hint">{on ? 'I’m listening. For example: “lunch 25 thousand with Mateo, half each”' : 'Tell me what you bought and how much it was.'}</p>}
        {miss && <p className="hint" role="status">How much was it?</p>}
        {wait && <span className="ch-wait" style={{ alignSelf: 'center' }} role="status" aria-label="Thinking"><i /><i /><i /></span>}
        {t.drafts && <Drafts t={t} put={p => setT(x => ({ ...x, ...p }))} />}
        {!wait && (!t.drafts || kept || on) && <button className="big" onClick={() => (on ? listenEnd() : void start())} aria-label={on ? 'Done talking' : kept ? 'Say another one' : 'Talk'}><Alive />
          {on ? <span ref={eq} className="ch-eq" data-on aria-hidden="true">{[0, 1, 2, 3, 4].map(i => <i key={i} style={{ '--i': i } as CSSProperties} />)}</span> : <I.Mic size={32} sw={2} />}</button>}
        {!wait && !t.drafts && <form onSubmit={e => { e.preventDefault(); if (text.trim()) { listenEnd(true); void read(text); } }}>
          <input value={text} onChange={e => setText(e.target.value)} onFocus={() => { listenEnd(true); setOn(false); }} aria-label="Or type it" placeholder="Or type it" enterKeyHint="done" autoComplete="off" />
          {text.trim() && <button aria-label="Done"><I.ArrowUp size={22} sw={2.6} /></button>}
        </form>}
      </div>
    </SheetFrame>
  );
}
