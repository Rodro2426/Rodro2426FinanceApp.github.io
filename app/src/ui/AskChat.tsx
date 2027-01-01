// The assistant's chat (POCKETS Plus): it grows out of the bubble, understands with lib/ask.ts and Apple's AI (lib/brain.ts),
// and shows every number the app worked out by itself. An expense is only saved when you tap Save.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { answer, answerFacts, aboutIn, amountsIn, bareReply, monthsIn, periodIn, planAnswer, goesOnWith, needsThought, route, startPlan, STARTERS, type Answer, type Ask, type Go, type Plan, type Route } from '../lib/ask';
import { AGENT, foreign, inMine, listen, listenEnd, purchases, talk, understand, warmUp, whatToDraw } from '../lib/brain';
import { agentOk, setAgentOk, think as reason } from '../lib/agent';
import { pieces, settled } from '../lib/show';
import { deskCard, newDesk } from '../lib/tools';
import { change, chatList, dropChat, lastChat, loadChats, newChat, openChat, putChatBack, say, told, type Chat, type Said } from '../lib/chats';
import { want, type Drawing } from '../lib/draw';
import { readSim } from '../lib/sim';
import { canScan } from '../lib/scan';
import { PickPapers } from './PickPapers';
import { brief, cardFor, goalPlan } from '../lib/think';
import { ctxAt, relDay, todayISO } from '../lib/dates';
import { allStats, fmt, fmtRound, uid } from '../lib/derive';
import { HUES } from '../lib/constants';
import { tr } from '../lib/i18n';
import { flash, getData, openSheet, setData, setUI, useApp } from '../lib/store';
import { usePeople } from '../screens/Social';
import { Alive } from './AskBubble';
import { ExpRow, expView } from './bits';
import { Columns, Lines, Pie, VIZ } from './charts';
import { Drafts } from './Drafts';
import { Shown } from './Shown';
import { haptic } from './haptic';
import * as I from './icons';
import { askPeople } from './shortcutFeed';
import { showCoin } from './coin';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const SPRING = 'cubic-bezier(.32,.72,0,1)';
const move = (el: Element | null | undefined, from: Keyframe, to: Keyframe, ms: number, easing = SPRING) => (el && !calm() ? el.animate([from, to], { duration: ms, easing, fill: 'backwards' }) : undefined);

export default function AskChat() {
  const { ui } = useApp();
  const people = usePeople();
  const chat = useRef<Chat>(null!); chat.current ??= lastChat();
  const [turns, setTurns] = useState(chat.current.turns), [big, setBig] = useState(false), [listing, setListing] = useState(false);
  const [mic, setMic] = useState<string | null>(null), [text, setText] = useState('');
  const root = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null), eq = useRef<HTMLSpanElement>(null);
  const alive = useRef(true), shut = useRef(false);
  const put = (c: Chat, id: string, p: Partial<Said>) => { change(c, id, p); if (alive.current && c === chat.current) setTurns(c.turns); };
  const open = (c: Chat) => { haptic(); listenEnd(true); setMic(null); openChat(c); chat.current = c; height.current = 0; setTurns(c.turns); setListing(false); };
  // What was asked before the app closed comes in a moment later.
  useEffect(() => { void loadChats().then(() => { if (!alive.current || chat.current.turns.length || ui.ask) return; const c = lastChat(); if (c !== chat.current) { chat.current = c; setTurns(c.turns); } }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- Opening and closing: the panel comes out of the bubble and goes back into it. ---- */
  // The panel is cut to the bubble's shape and never squeezed: squeezed, its round corners turn square.
  const WHOLE = 'inset(0px 0px 0px 0px round 34px 34px 0px 0px)';
  const bubble = () => {
    // What you see of the bubble is where its two boxes overlap.
    const [a, b] = ['.a1', '.a2'].map(x => document.querySelector('.ask ' + x)?.getBoundingClientRect()), p = panel.current!.getBoundingClientRect();
    if (!a || !b || !a.width) return 'inset(60% 20% 10% 20% round 34px 34px 34px 34px)';
    const r = '110px'; // More than fits: on the way it's as round as it can be, a drop and not a block.
    return `inset(${a.top - p.top}px ${p.right - b.right}px ${p.bottom - a.bottom}px ${a.left - p.left}px round ${r} ${r} ${r} ${r})`;
  };
  useLayoutEffect(() => {
    alive.current = true; warmUp();
    const tint = root.current!.querySelector('.ch-tint');
    move(panel.current, { clipPath: bubble() }, { clipPath: WHOLE }, 460);
    move(tint, { opacity: 1 }, { opacity: 0 }, 320, 'ease-out');
    move(root.current!.querySelector('.ch-scrim'), { opacity: 0 }, { opacity: 1 }, 300, 'ease-out');
    [root.current!.querySelector('.ch-in'), root.current!.querySelector('.ch-bar')].forEach((el, i) => move(el, { opacity: 0, transform: 'translateY(34px)' }, { opacity: 1, transform: 'none' }, 420 + i * 60));
    if (list.current && chat.current.turns.length) list.current.scrollTop = 1e6;
    return () => { alive.current = false; listenEnd(true); };
  }, []);
  const close = (then?: () => void) => {
    if (shut.current) return; shut.current = true;
    field.current?.blur(); listenEnd(true); root.current!.dataset.going = '';
    const done = () => setUI({ ask: undefined }); then?.();
    if (calm()) return done();
    const out = (el: Element | null, to: Keyframe, ms: number) => el?.animate([to], { duration: ms, easing: SPRING, fill: 'forwards' });
    out(root.current!.querySelector('.ch-in'), { opacity: 0, transform: 'translateY(30px)' }, 160); out(root.current!.querySelector('.ch-bar'), { opacity: 0, transform: 'translateY(20px)' }, 140);
    out(root.current!.querySelector('.ch-scrim'), { opacity: 0 }, 300); out(root.current!.querySelector('.ch-tint'), { opacity: 1 }, 180);
    const p = panel.current!;
    p.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 200, duration: 170, fill: 'forwards' });
    p.animate([{ clipPath: WHOLE }, { clipPath: bubble() }], { duration: 380, easing: SPRING, fill: 'forwards' }).onfinish = done;
  };

  /** Bigger or back: only the panel moves. The messages glide by whatever they'd have jumped. */
  const grow = (to: boolean) => {
    if (to === big) return;
    const first = inner.current?.firstElementChild, p = panel.current!, y0 = p.getBoundingClientRect().top, m0 = first?.getBoundingClientRect().top ?? 0;
    haptic(); root.current!.toggleAttribute('data-big', to);
    if (to && list.current && chat.current.turns.length) list.current.scrollTop = 1e6;
    const y1 = p.getBoundingClientRect().top, m1 = first?.getBoundingClientRect().top ?? 0;
    move(p, { transform: `translateY(calc(var(--T) + ${y0 - y1}px))` }, { transform: 'translateY(var(--T))' }, 480);
    const jump = (m0 - m1) - (y0 - y1);
    if (Math.abs(jump) > 1) move(inner.current, { transform: `translateY(${jump}px)` }, { transform: 'none' }, 480);
    setBig(to);
  };
  /* The header follows the finger: up makes it bigger, down smaller, and down again closes. */
  const drag = useRef<{ y: number; t: number; d: number } | null>(null);
  const onDrag = {
    onPointerDown: (e: React.PointerEvent) => { if (!(e.target as Element).closest('button')) { drag.current = { y: e.clientY, t: e.timeStamp, d: 0 }; e.currentTarget.setPointerCapture(e.pointerId); } },
    onPointerMove: (e: React.PointerEvent) => { const g = drag.current; if (!g) return; const d = e.clientY - g.y; g.d = big && d < 0 ? d / 6 : d; panel.current!.style.transform = `translateY(max(-6px, calc(var(--T) + ${g.d}px)))`; },
    onPointerUp: (e: React.PointerEvent) => {
      const g = drag.current; drag.current = null; if (!g) return;
      const v = g.d / Math.max(1, e.timeStamp - g.t), p = panel.current!, far = Math.abs(g.d) > 90 || (Math.abs(v) > 0.5 && Math.abs(g.d) > 16);
      const y = p.getBoundingClientRect().top; p.style.transform = '';
      if (far && g.d < 0 && !big) return grow(true);
      if (far && g.d > 0 && !big) return close();
      if (far && g.d > 0) { root.current!.removeAttribute('data-big'); setBig(false); }
      move(p, { transform: `translateY(calc(var(--T) + ${y - p.getBoundingClientRect().top}px))` }, { transform: 'translateY(var(--T))' }, 380);
    },
    onPointerCancel: () => { drag.current = null; panel.current!.style.transform = ''; }
  };

  /** New messages: to the end, or to the top of the last question when its answer is longer than the screen; what was there glides up to its place. */
  const height = useRef(0);
  useLayoutEffect(() => {
    const l = list.current; if (!l || !turns.length) return;
    const before = l.scrollTop, qs = l.querySelectorAll<HTMLElement>('.ch-turn'), q = qs[qs.length - 1];
    l.scrollTop = Math.min(l.scrollHeight - l.clientHeight, q.offsetTop - qs[0].offsetTop); // offsetTop: not moved by a glide still going
    const went = l.scrollTop - before; if (height.current && went > 1) move(inner.current, { transform: `translateY(${Math.min(went, 260)}px)` }, { transform: 'none' }, 460);
    height.current = l.scrollHeight;
  }, [turns]);

  /* ---- Asking ---- */
  const send = async (said: string) => {
    const q = said.trim(); if (!q) return;
    setText(''); setMic(null);
    const c = chat.current, id = uid('q');
    say(c, { id, q, wait: true }); setTurns(c.turns); setListing(false);
    await reply(c, id, q);
  };
  /** The one that thinks. False when it couldn't be reached: the phone answers what it can. */
  const thought = async (c: Chat, id: string, q: string): Promise<boolean> => {
    const desk = newDesk(getData(), todayISO(), people.map(p => ({ name: p.name, net: p.net })), askPeople());
    const past = c.turns.slice(0, c.turns.findIndex(t => t.id === id)), before = past.map(t => ({ q: t.q, a: told(t) }));
    const waiting = past.slice(-3).filter(t => t.drafts && !t.saved);
    desk.pending = waiting.flatMap(t => t.drafts!); desk.past = before.map(t => `Them: ${t.q}\nYou: ${t.a}`).join('\n');
    try {
      const text = await reason(q, before, desk, x => { const text = settled(x.text ?? ''); put(c, id, { wait: !text, text, rich: true, doing: x.doing }); });
      const card = deskCard(desk);
      // The card with the correction is the only one left to save, or it would be saved twice.
      if (desk.drafts) for (const t of waiting) put(c, t.id, { drafts: undefined, text: t.text || tr('Corrected below.') });
      put(c, id, { wait: false, doing: undefined, text, rich: true, a: card, drafts: desk.drafts });
      if ((card?.chart || text.length > 320 || pieces(text).list.some(p => p.k !== 'text' && p.k !== 'big')) && c === chat.current && alive.current && !shut.current && !root.current?.hasAttribute('data-big')) setTimeout(() => { if (alive.current && !shut.current) grow(true); }, 60);
      return true;
    } catch (e) {
      if (import.meta.env.DEV || AGENT.startsWith('http://localhost')) console.warn('assistant:', (e as Error).message);
      put(c, id, { wait: true, doing: undefined, text: undefined, rich: undefined });
      flash((e as Error).message === 'month used up' ? "You've used this month's Claude. Until next month, your iPhone answers." : "I couldn't reach Claude. Your iPhone is answering with what it knows.");
      return false;
    }
  };
  const reply = async (c: Chat, id: string, q: string) => {
    const d = getData(), today = todayISO(), nets = people.map(p => ({ name: p.name, net: p.net })), prior = c.turns[c.turns.findIndex(t => t.id === id) - 1];
    // A plain expense that starts a matter is written down here, free and without internet. Everything else, and what goes on with the conversation, is for the one that thinks.
    if (AGENT && (needsThought(q) || (prior && !(prior.saved && !goesOnWith(q))) || route(d, q, undefined, today)?.ask !== 'add')) {
      const may = agentOk(); if (!may) return put(c, id, { wait: false, may: true });
      if (may === 'yes' && await thought(c, id, q)) return;
    }
    // Only when it goes on with what came before: otherwise a small model answers the last question again.
    const goesOn = /^[\s¿¡]*(y|pero|entonces|ok|eso|esa|ese|and|but|so|then|that)\b/i.test(q);
    const before = goesOn && prior ? `${prior.q} → ${prior.text ?? (prior.a ? answerFacts(prior.a) : '')}` : '';
    /** The AI thinks and writes; the table goes under it once it's done, and alone only if there's no AI. */
    const think = async (r: Route | undefined, card: Answer | undefined, spare: () => Answer, plan?: Plan, chatty = false) => {
      c.was = r && card?.want ? { ...r, want: card.want } : r;
      // So "With twice the time" works on a goal too.
      if (!plan && card?.ask === 'plan') c.plan = goalPlan(d, q, r, today);
      const own = await talk(mine, brief(d, q, today, r, nets, plan), r?.sim ? '' : before, chatty, s => put(c, id, { wait: false, text: s }));
      put(c, id, own ? { wait: false, text: own, a: card } : { wait: false, text: undefined, a: card ?? spare() });
      // A chart needs the room.
      if (card?.chart && c === chat.current && alive.current && !shut.current && !root.current?.hasAttribute('data-big')) setTimeout(() => { if (alive.current && !shut.current) grow(true); }, 60);
    };
    const planned = (p: Plan, r?: Route) => { c.plan = p; const a = planAnswer(d, p, today); return think(r, a.big ? a : undefined, () => a, p); };
    const bought = async () => put(c, id, { wait: false, drafts: await purchases(d, askPeople(), q, today) });
    const plan = c.plan, money = amountsIn(q)[0]?.value, when = monthsIn(q, today), sim = plan ? undefined : readSim(q, c.was?.sim), heard: Route | undefined = sim ? { ask: 'sim', sim } : route(d, q, c.was, today);
    // Said in the other language: the app's own rules know both, the AI gets it in the app's, and so do names of folders and plans.
    const mine = heard?.ask !== 'add' && foreign(q) ? await inMine(q) : q;
    let r = mine === q ? heard : heard ? { ...heard, about: heard.about ?? aboutIn(d, mine) } : route(d, mine, c.was, today);
    // The plan only takes what it asked for; anything else is another matter, and leaves it behind.
    if (plan) {
      const twice = plan.cost && plan.months && /\b(doble (de|del) tiempo|(twice|double) the time)\b/i.test(q);
      if (twice || (bareReply(q, plan.name) && ((!plan.cost && money) || (plan.cost && !plan.months && when)))) return planned(twice ? { ...plan, months: plan.months! * 2 } : { ...plan, cost: plan.cost ?? money, months: plan.months ?? when });
      c.plan = undefined;
    }
    if (r?.ask === 'add') return bought();
    let chatty = false;
    if (!r) {
      const k = await understand(mine, d.goals.map(g => g.name)), about = aboutIn(d, mine);
      if (k === 'add' && money) return bought();
      chatty = !money && !before && (k === 'hello' || k === 'other');
      if (k && !['add', 'advice', 'hello', 'other'].includes(k) && !(k === 'goal' && !d.goals.length)) r = { ask: k as Ask, about, period: periodIn(q), amount: money };
    }
    if (r?.ask === 'plan') return planned({ ...startPlan(q, today), name: startPlan(mine, today).name }, r);
    if (r?.ask === 'chart') {
      const w = want(d, mine, today, r.want), what = w.what ?? await whatToDraw(mine);
      if (what === 'none') return put(c, id, { wait: false, a: { ask: 'chat', line: tr("I can't draw that one yet. I can draw your own money, or work out an investment, savings or a loan if you give me the amount, the interest and the time."), tips: [tr('Draw what I spend each month'), tr('If I invest 10 million at 10% for a year')] } });
      r = { ...r, want: { ...w, what } };
    }
    // Something it still needs to know: the app asks, the AI has nothing to tell yet.
    if (r?.sim) { const a = cardFor(d, q, r, nets, today)!; if (!a.big) { c.was = r; return put(c, id, { wait: false, a }); } }
    return think(r, cardFor(d, q, r, nets, today), () => answer(d, r ?? { ask: 'chat' }, nets, today), undefined, chatty);
  };
  const allow = (t: Said, v: 'yes' | 'no') => { haptic(v === 'yes' ? 'success' : undefined); setAgentOk(v); const c = chat.current; put(c, t.id, { may: undefined, wait: true }); reply(c, t.id, t.q); };
  // Opened from the Plus page with something already asked.
  const first = useRef(false);
  useEffect(() => { if (ui.ask && !first.current) { first.current = true; if (ui.ask === 'mic') talkNow(); else send(ui.ask); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const talkNow = async () => {
    haptic(); field.current?.blur(); setMic('');
    const why = await listen((t, loud, over) => {
      if (!alive.current) return;
      if (over) { if (t.trim()) { haptic('success'); send(t); } else setMic(null); return; }
      setMic(t); eq.current?.style.setProperty('--loud', String(0.18 + loud * 0.82));
    });
    if (why) { setMic(null); flash(why === 'denied' ? 'Turn on the microphone for POCKETS in your iPhone Settings' : "This iPhone can't take dictation in your language yet. Type it instead."); }
  };
  const go = (g: Go) => {
    if (g.goal) { const { name, target, months } = g.goal; haptic('success'); setData(x => ({ goals: [...x.goals, { id: uid('g'), name, saved: 0, target, months, hue: HUES[(x.goals.length + 3) % HUES.length] }] })); flash(`${name} is now one of your goals`); return; }
    if (g.sheet) return openSheet(g.sheet as Parameters<typeof openSheet>[0]);
    if (g.tab) close(() => setUI({ page: null, tab: g.tab }));
  };
  const last = turns[turns.length - 1], tips = last?.saved ? [tr('How much do I have left today?')] : last?.a?.tips ?? (last?.rich && last.text ? pieces(last.text).asks : []);

  return (
    <div ref={root} className="chat" data-modal role="dialog" aria-label="POCKETS assistant" onKeyDown={e => { if (e.key === 'Escape') close(); }}>
      <div className="ch-scrim" onClick={() => close()} />
      <div ref={panel} className="ch-p">
        <div className="ch-bg"><span className="ch-live"><i className="g1" /><i className="g2" /></span><span className="ch-tint" /></div>
        <div className="ch-in">
          <header {...onDrag}>
            <i className="grab" />
            <button className="ch-plus" onClick={() => close(() => setUI({ page: 'plus' }))} aria-label="Open POCKETS Plus"><Alive /><span>Plus</span></button>
            <button className="ch-ib" onClick={() => { haptic(); field.current?.blur(); setListing(!listing); }} aria-label={listing ? 'Back to the chat' : 'Your chats'} aria-expanded={listing}>{listing ? <I.Chevron size={19} style={{ transform: 'rotate(180deg)' }} /> : <I.Chats size={19} />}</button>
            <span className="sp" />
            {!!turns.length && !listing && <button className="ch-ib" onClick={() => open(newChat())} aria-label="New chat"><I.Pencil size={17} /></button>}
            <button className="ch-ib" onClick={() => grow(!big)} aria-label={big ? 'Make the chat smaller' : 'Make the chat bigger'}><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" data-big={big || undefined}><path d="M14 4h6v6M10 20H4v-6" /></svg></button>
            <button className="ch-ib" onClick={() => close()} aria-label="Close"><I.X size={18} /></button>
          </header>
          {listing && <Chats now={chat.current} onOpen={open} />}
          <div ref={list} className="ch-list noscroll" data-noswipe hidden={listing}>
            <div ref={inner} className="ch-inner">
              {!turns.length && <Empty onAsk={send} />}
              {turns.map(t => <Turn key={t.id} t={t} onEdit={() => grow(true)} onMay={v => allow(t, v)} onGo={go} put={p => put(chat.current, t.id, p)} />)}
              {!!tips.length && !last?.wait && <div className="ch-tips" key={last.id + 't'}>{tips.map((x, i) => <button key={x} style={{ '--i': i } as CSSProperties} onClick={() => send(x)}>{x}</button>)}</div>}
            </div>
          </div>
        </div>
      </div>
      <form className="ch-bar" hidden={listing} data-mic={mic !== null || undefined} onSubmit={e => { e.preventDefault(); send(text); }}>
        <div className="ch-box" data-scan={canScan() || undefined}>
          {canScan() && <PickPapers className="ch-clip" label="Photo or statement"><I.Receipt size={21} sw={2} /></PickPapers>}
          <input ref={field} value={text} onChange={e => setText(e.target.value)} aria-label="Write or say it" placeholder="Write or say it" enterKeyHint="send" autoComplete="off" onFocus={() => { if (turns.length) requestAnimationFrame(() => { if (list.current) list.current.scrollTop = 1e6; }); }} />
          {mic !== null && <div className="ch-hear" role="status"><span ref={eq} className="ch-eq" aria-hidden="true">{[0, 1, 2, 3, 4].map(i => <i key={i} style={{ '--i': i } as CSSProperties} />)}</span><span className="said">{mic || 'I’m listening…'}</span></div>}
        </div>
        {text.trim() ? <button key="up" className="ch-send" aria-label="Send"><I.ArrowUp size={22} sw={2.6} /></button>
          : <button key="mic" type="button" className="ch-send mic" onClick={() => (mic === null ? talkNow() : listenEnd())} aria-label={mic === null ? 'Talk' : 'Done talking'}><Alive /><span className="ic">{mic === null ? <I.Mic size={23} sw={2.1} /> : <I.Check size={23} sw={2.8} />}</span></button>}
      </form>
    </div>
  );
}

/** The 3D coin; a tap spins it. Where it can't be drawn, the blue ball. */
function CoinHello() {
  const box = useRef<HTMLSpanElement>(null), shown = useRef<ReturnType<typeof showCoin>>(null), [ball, setBall] = useState(false);
  useLayoutEffect(() => { shown.current = showCoin(box.current!); if (!shown.current) setBall(true); return () => shown.current?.out(); }, []);
  return <span ref={box} className="ch-orb" data-ball={ball || undefined} aria-hidden="true" onClick={() => { haptic(); shown.current?.spin(); }}>{ball && <Alive />}</span>;
}

function Empty({ onAsk }: { onAsk: (q: string) => void }) {
  return (
    <div className="ch-empty">
      <CoinHello />
      <h2>Tell me what you spent, or ask about your money</h2>
      <p>“30 thousand on lunch with Mateo, half each, and 12 thousand on a taxi”</p>
      <div className="ch-tips">{(AGENT && agentOk() !== 'no' ? ['Could I move out on my own next year?', 'Where is my money going?', 'If I invest 10 million at 10% for a year'] : STARTERS.slice(0, 3)).map((q, i) => <button key={q} style={{ '--i': i + 3 } as CSSProperties} onClick={() => onAsk(tr(q))}>{q}</button>)}</div>
    </div>
  );
}

/** Your conversations: open one, start another or delete it. */
function Chats({ now, onOpen }: { now: Chat; onOpen: (c: Chat) => void }) {
  const [list, setList] = useState(chatList), today = todayISO();
  const day = (at: number) => { const x = new Date(at); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const drop = (c: Chat) => { haptic(); dropChat(c); setList(chatList()); flash('Chat deleted', () => { putChatBack(c); setList(chatList()); }); };
  return (
    <div className="ch-chats noscroll" data-noswipe>
      <button className="new" onClick={() => onOpen(newChat())}><I.Plus size={20} /><span>New chat</span></button>
      {list.map((c, i) => <div key={c.id} className="it" data-on={c === now || undefined} style={{ '--i': Math.min(i, 8) } as CSSProperties}>
        <button className="op" onClick={() => onOpen(c)}><b translate="no">{c.turns[0].q}</b><small>{relDay(day(c.at), today)}</small></button>
        <button className="rm" onClick={() => (c === now ? (drop(c), onOpen(newChat())) : drop(c))} aria-label="Delete this chat"><I.Trash size={18} /></button>
      </div>)}
      <p>{list.length ? 'Your chats stay on this phone only.' : 'Your chats will be here.'}</p>
    </div>
  );
}

/** A chart of the app's own numbers. What hasn't happened is lighter. */
function Draw({ c, fmt }: { c: Drawing; fmt: (n: number) => string }) {
  const colors = VIZ.series, series = c.series.map((s, i) => ({ ...s, color: colors[i % colors.length] }));
  return <div className="draw">{c.title && <p className="cap" translate="no">{c.title}</p>}{c.shape === 'pie' ? <Pie slices={c.labels.map((label, i) => ({ label, value: c.series[0].values[i], color: i === 6 ? VIZ.axis : colors[i] }))} fmt={fmt} />
    : c.shape === 'line' ? <Lines labels={c.labels} series={series} fmt={fmt} guess={c.guess} /> : <Columns labels={c.labels} series={series} fmt={fmt} guess={c.guess} />}</div>;
}

/** Before the first question leaves the phone: what goes, where, and what doesn't. */
function May({ on }: { on: (v: 'yes' | 'no') => void }) {
  return (
    <div className="ch-ans ch-may">
      <b>Can Claude help me answer?</b>
      <p>To think it through, your question and the numbers it needs are sent to Claude, by Anthropic. Your friends' names stay here.</p>
      <button className="save" onClick={() => on('yes')}>Yes, go ahead</button>
      <button className="no" onClick={() => on('no')}>No, only my iPhone</button>
    </div>
  );
}

function Turn({ t, onGo, put, onEdit, onMay }: { onMay: (v: 'yes' | 'no') => void; onEdit: () => void; t: Said; onGo: (g: Go) => void; put: (p: Partial<Said>) => void }) {
  return (
    <section className="ch-turn">
      <p className="me" translate="no">{t.q}</p>
      {t.wait && <span className="ch-wait" role="status" aria-label="Thinking"><i /><i /><i />{t.doing && <small key={t.doing}>{t.doing}</small>}</span>}
      {t.may && <May on={onMay} />}
      {t.text && <div className="ch-ans">{t.rich ? <Shown list={pieces(t.text).list} onGo={onGo} /> : <p className="free" translate="no">{t.text}</p>}</div>}
      {t.a && <Answered a={t.a} onGo={onGo} told={!!t.text} />}
      {t.drafts && <Drafts t={t} put={put} onEdit={onEdit} />}
    </section>
  );
}

const Row = ({ i, children }: { i: number; children: ReactNode }) => <div style={{ '--i': i } as CSSProperties}>{children}</div>;

/** `told`: the AI already said it in words, so its own sentence isn't needed. */
export function Answered({ a, onGo, told }: { a: Answer; onGo?: (g: Go) => void; told?: boolean }) {
  const { data: d } = useApp();
  const [open, setOpen] = useState(false), [every, setEvery] = useState(false);
  const top = Math.max(1, ...(a.bars ?? []).map(b => Math.abs(b.value))), week = Math.max(1, ...(a.days ?? []).map(b => b.value));
  const list = open ? d.expenses.filter(e => a.ids?.includes(e.id)).sort((x, y) => y.date.localeCompare(x.date) || y.ts - x.ts) : [], c = ctxAt(todayISO());
  const stats = useMemo(() => new Map(open ? allStats(d, c).map(p => [p.id, p] as const) : []), [open, d]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="ch-ans" data-bad={a.bad || undefined}>
      {a.over && <Row i={0}><span className="over" translate="no">{a.over}</span></Row>}
      {a.big && <Row i={1}><strong translate="no" style={a.big.length > 13 ? { fontSize: 27 } : undefined}>{a.big}</strong></Row>}
      {!told && <Row i={2}><p translate="no">{a.line}</p></Row>}
      {a.chart && <Row i={3}><Draw c={a.chart} fmt={a.ask === 'sim' ? fmtRound : fmt} /></Row>}
      {a.days && <Row i={3}><Days days={a.days} top={week} /></Row>}
      {a.bars && <div className="bars" style={{ '--i': 3 } as CSSProperties}>{a.bars.map((b, i) => <div key={b.name + i}><span><em translate="no">{b.name}</em><b translate="no">{fmt(b.value)}</b></span><i><u data-lit={b.lit || undefined} style={{ width: `${Math.max(2, (Math.abs(b.value) / top) * 100)}%`, '--i': i } as CSSProperties} /></i></div>)}</div>}
      {a.steps && <ol className="steps">{a.steps.map((s, i) => <li key={s.at + i} style={{ '--i': i + 3 } as CSSProperties}><i /><span translate="no"><small>{s.at}</small>{s.name}</span><b translate="no">{s.value}</b></li>)}</ol>}
      {a.rows && <div className="rows" style={{ '--i': 4 } as CSSProperties}>{a.rows.map((r, i) => <div key={r.name + i}><span translate="no">{r.name}{r.sub && <small>{r.sub}</small>}</span><b translate="no">{r.value}</b></div>)}</div>}
      {every && <div className="rows">{a.every!.map(r => <div key={r.name}><span translate="no">{r.name}{r.sub && <small>{r.sub}</small>}</span><b translate="no">{r.value}</b></div>)}</div>}
      {onGo && (!!a.ids?.length || !!a.go?.length || !!a.every) && <div className="acts" style={{ '--i': 5 } as CSSProperties}>
        {!!a.ids?.length && <button onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Hide the purchases' : a.ids.length === 1 ? 'See the purchase' : `See the ${a.ids.length} purchases`}</button>}
        {a.every && <button onClick={() => setEvery(!every)} aria-expanded={every}>{every ? 'Hide the months' : 'See month by month'}</button>}
        {a.go?.map(g => <button key={g.label} className={g.goal ? 'go' : undefined} onClick={() => onGo(g)} translate="no">{g.label}</button>)}
      </div>}
      {open && <div className="proof">{list.slice(0, 30).map((e, i, all) => <ExpRow key={e.id} v={expView(d, e, c, stats)} last={i === all.length - 1} onClick={() => openSheet({ name: 'txn', kind: 'expense', id: e.id })} />)}</div>}
    </div>
  );
}
export const Days = ({ days, top = Math.max(1, ...days.map(x => x.value)) }: { days: NonNullable<Answer['days']>; top?: number }) => (
  <div className="days" aria-hidden="true">{days.map((x, i) => <div key={i} data-lit={x.lit || undefined}><i style={{ height: `${Math.max(5, (x.value / top) * 100)}%`, '--i': i } as CSSProperties} /><span>{x.name}</span></div>)}</div>
);
