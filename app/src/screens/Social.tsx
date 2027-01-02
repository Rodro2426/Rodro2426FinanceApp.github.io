import { ask, askText } from '../ui/Ask';
import { ScreenBand } from '../ui/ScreenBand';
import { BandSeg, BandTop } from '../ui/BandTop';
import { RollingMoney } from '../ui/RollingMoney';
import { useDesk } from '../ui/Desk';
import { useEffect, useState } from 'react';
import { useApp, setUI, openSheet, closeSheet, flash } from '../lib/store';
import { LINE, RED, TEXT, ink, tint, vivid } from '../lib/constants';
import { fmt, tripScale } from '../lib/derive';
import { shortDate } from '../lib/dates';
import { auth, checkVerified, resendVerification } from '../lib/cloud';
import { useSync } from '../sheets/CloudSheet';
import {
  acceptFriend, addFriendByEmail, blockUser, deleteTrip, ensureProfile, isBlocked, leaveTrip, reportUser, unblockUser, myUid, refreshSocial, removeFriend, saveItem, tripMembers
} from '../lib/social';
import { balances, personTotals, settleUp, sharesOf } from '../lib/settle';
import { SectionHead, Skeleton, textInput } from '../ui/bits';
import { Fit } from '../ui/Fit';
import { Blocks, type Block } from '../ui/Blocks';
import * as I from '../ui/icons';
import { BandNumber, BandStats, OnBand, PageBand } from '../ui/PageBand';
import { debtTotals, isOpen } from '../lib/debts';
import { DebtNotes, DebtRequests, MoneyBetween, tripTotals } from './Debts';
import { SheetFrame } from '../sheets/Sheet';
import { DebtCard, DebtHistory } from '../ui/DebtCard';
import { Avatar, hueOf, myBalance, useSocial } from '../ui/Friend';
import { isEven, peopleOf, type Person } from '../lib/people';
import { todayISO } from '../lib/dates';

const GREEN = 'var(--money-in)';
const page = (children: React.ReactNode, title: string, back: () => void, right?: React.ReactNode, icon?: React.ReactNode, sub?: string) => (
  <div className="page noscroll scroller" style={{ position: 'absolute', inset: 0, zIndex: 25, background: 'var(--page)' }}>
    <div className="scroll-body" style={{ padding: 'var(--top) 18px calc(var(--tb) + 30px)', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <PageBand title={title} back={back} backLabel="Back" right={right} icon={icon} sub={sub} raw />
      {children}
    </div>
  </div>
);
const card = { background: 'var(--surface)', borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column' as const, gap: 10 };

/* ---------------- Friends & trips ---------------- */
/** Everyone you have money or a trip with, one entry each (lib/people.ts). */
export function usePeople() {
  const so = useSocial();
  const { data: d } = useApp();
  return peopleOf(d, so, myUid(), tripScale());
}

export default function SocialPage({ only }: { only?: string }) {
  const { data: d, ui } = useApp(), desk = useDesk();
  const [view, setView] = useState<'all' | 'owed' | 'owe'>('all');
  const sync = useSync();
  const so = useSocial();
  useEffect(() => { if (sync.uid) refreshSocial(); }, [sync.uid]);
  const blocks: Block[] = [
      { id: 'totals', name: 'Who owes whom', desc: 'People owe you and you owe', node: <MoneyBetween /> },
      { id: 'lists', name: 'Trips and people', desc: 'Requests, your trips, and everyone you share money with', node: <>
        <FriendRequests />
        <DebtRequests />
        {sync.uid && (so.loading && !so.loadedAt ? <Skeleton rows={3} /> : <TripRow />)}
        <PeopleList />
        <DebtNotes />
      </> }
    ];
  // Another screen shows just this one block (added from the block store).
  if (only) return <>{blocks.find(b => b.id === only)?.node}</>;

  const dt = debtTotals(d), tt = tripTotals(), owed = dt.owedToMe + tt.owedToMe, owe = dt.iOwe + tt.iOwe, net = owed - owe;
  const v = desk || ui.editLayout === 'social' ? 'all' : view;
  const top = v === 'owed' ? { l: 'People owe you', a: owed, s: 'from debts and trips', w: 'owed to you' } : v === 'owe' ? { l: 'You owe', a: owe, s: 'in debts and trips', w: 'you owe' }
    : { l: net < -0.004 ? 'You owe overall' : 'In your favor', a: Math.abs(net), s: 'what they owe you minus what you owe', w: net < -0.004 ? 'you owe overall' : 'in your favor' };

  return <div className="has-band" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
    <ScreenBand tab="social" pill={{ value: fmt(top.a), word: top.w }} />
    <div style={{ padding: '4px 4px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
      <span className="band-title" style={{ flex: 1 }}><small>Everyone pays their share</small>Friends & trips</span>
      {sync.uid && <button onClick={() => refreshSocial()} aria-label="Refresh" disabled={so.loading} className="hv-n200" style={{ width: 44, height: 44, padding: 0, flex: 'none', borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', opacity: so.loading ? 0.5 : 1 }}><I.Refresh size={18} /></button>}
      <button onClick={() => openSheet({ name: 'friendNew' })} aria-label="Add a debt, trip or friend" className="pr97" style={{ width: 44, height: 44, borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, flex: 'none' }}><I.Plus size={20} sw={2.5} /></button>
    </div>
    {!desk && <BandTop label={top.l} amount={<RollingMoney value={top.a} chip={false} />} sub={top.s}
      nav={<BandSeg label="What to show" value={v} onChange={setView} options={[['all', 'All'], ['owed', 'Owed to you'], ['owe', 'You owe']]} />}
      tiles={[{ label: 'People owe you', value: fmt(owed), onClick: () => setView('owed') }, { label: 'You owe', value: fmt(owe), onClick: () => setView('owe') }]} />}
    {sync.uid && <VerifyBanner />}
    {so.error && sync.uid && <div role="alert" style={{ background: 'var(--color-accent-100)', color: 'var(--color-accent-900)', borderRadius: 14, padding: '10px 12px', fontSize: 13 }}>{so.error}</div>}
    {v === 'all' ? <Blocks page="social" title="Friends & trips" gap={12} blocks={desk ? blocks : blocks.filter(b => b.id !== 'totals')} /> : <PeopleList only={v} />}
  </div>;
}

/** Friend requests for you, as a strip you can answer in place. */
function FriendRequests() {
  const so = useSocial();
  const incoming = so.friends.filter(f => f.status === 'pending' && f.incoming);
  return <>{incoming.map(f => (
    <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--brand-tint)', color: 'var(--brand)', borderRadius: 14, padding: '10px 12px' }}>
      <Avatar name={f.name} uid={f.uid} size={30} />
      <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 700, lineHeight: 1.3 }}>{`${f.name} wants to be your friend`}</span>
      <button onClick={async () => { if (!await ask(`Block ${f.name}? They can't send you requests again.`, 'Block')) return; const e = await blockUser(f.uid); flash(e ?? `${f.name} is blocked`); }} style={{ height: 32, padding: '0 10px', borderRadius: 999, border: 0, background: 'transparent', color: RED, fontSize: 13, fontWeight: 700, cursor: 'pointer', flex: 'none' }}>Block</button>
      <button onClick={async () => { await removeFriend(f.id); }} style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', flex: 'none' }}>Decline</button>
      <button onClick={async () => { const e = await acceptFriend(f.id); flash(e ?? `${f.name} is now your friend`); }} style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 13, fontWeight: 700, cursor: 'pointer', flex: 'none' }}>Accept</button>
    </div>
  ))}</>;
}

/** Your trips as a row of coloured cards, with a New trip card at the end. */
function TripRow() {
  const so = useSocial();
  const tile = (key: string, onClick: () => void, children: React.ReactNode, style: React.CSSProperties) => (
    <button key={key} onClick={onClick} className={style.backgroundColor ? 'pr97 glow' : 'pr97'} style={{ flex: 'none', width: 168, minHeight: 140, borderRadius: 24, border: 0, padding: 13, display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left', cursor: 'pointer', ...style }}>{children}</button>
  );
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
    <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '0 4px' }}>
      <span style={{ fontSize: 15, fontWeight: 700 }}>Trips</span>
      {so.trips.length > 0 && <span style={{ fontSize: 12, color: 'var(--color-neutral-600)', fontWeight: 600 }}>{so.trips.length}</span>}
    </span>
    <div className="noscroll" style={{ display: 'flex', gap: 10, overflowX: 'auto', margin: '0 -18px', padding: '0 18px 2px', scrollPaddingLeft: 18, scrollSnapType: 'x proximity' }}>
      {so.trips.map(t => {
        const h = hueOf(t.name), mb = myBalance(t, so.items[t.id]), people = tripMembers(t);
        return tile(t.id, () => setUI({ page: `trip:${t.id}` }), <>
          <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'auto' }}>
            <span aria-hidden="true" style={{ width: 38, height: 38, borderRadius: 13, background: 'color-mix(in oklab, var(--surface) 60%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>{t.emoji}</span>
            <span style={{ display: 'flex' }}>{people.slice(0, people.length > 3 ? 2 : 3).map((m, i) => <span key={m.id} style={{ marginLeft: i ? -8 : 0, borderRadius: 999, boxShadow: `0 0 0 2px ${vivid(h)}`, display: 'flex' }}><Avatar name={m.name} uid={m.id.startsWith('g:') ? undefined : m.id} size={26} /></span>)}{people.length > 3 && <span style={{ marginLeft: 4, fontSize: 12, fontWeight: 700, color: ink(h), alignSelf: 'center' }}>{`+${people.length - 2}`}</span>}</span>
          </span>
          <span translate="no" style={{ fontSize: 15, fontWeight: 700, color: TEXT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.name}</span>
          <span style={{ display: 'flex', flexDirection: 'column', width: '100%', color: mb.value < -0.004 ? RED : ink(h) }}>
            <span style={{ fontSize: 12, fontWeight: 600 }}>{isEven(mb.value) ? 'Your balance' : mb.value > 0 ? "You're owed" : 'You owe'}</span>
            <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-.02em' }}>{isEven(mb.value) ? 'Even' : <Fit t={fmt(Math.abs(mb.value))} />}</span>
          </span>
        </>, { backgroundColor: vivid(h), color: ink(h), scrollSnapAlign: 'start' });
      })}
      {tile('new', () => openSheet({ name: 'tripNew' }), <>
        <span style={{ margin: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}><I.Plus size={20} />New trip</span>
      </>, { background: 'transparent', boxShadow: `inset 0 0 0 1.5px ${LINE}`, color: 'var(--color-neutral-700)', fontSize: 13, fontWeight: 700 })}
    </div>
  </div>;
}

/** What a person row says under their name. */
function personLine(p: Person) {
  const bits = [...p.debts.filter(isOpen).map(x => x.note || (x.dir === 'owed' ? 'Lent' : 'Borrowed')), ...p.trips.map(x => x.trip.name)];
  if (bits.length) return { text: bits.join(' · '), user: true };
  if (p.friend?.status === 'pending') return { text: 'Request sent', user: false };
  return { text: 'Nothing between you', user: false };
}
/** The money between you and someone, in two lines: the amount and who owes. */
function NetAmount({ v, words = ['owes you', 'you owe'] }: { v: number; words?: [plus: string, minus: string] }) {
  if (isEven(v)) return <span style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--color-neutral-600)' }}>Even</span>;
  return <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
    <span style={{ fontSize: 15, fontWeight: 800, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: v > 0 ? GREEN : RED }}>{fmt(Math.abs(v))}</span>
    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-neutral-600)' }}>{v > 0 ? words[0] : words[1]}</span>
  </span>;
}

function PeopleList({ only }: { only?: 'owed' | 'owe' }) {
  const everyone = usePeople(), people = only ? everyone.filter(p => (only === 'owed' ? p.net > 0.004 : p.net < -0.004)) : everyone;
  const so = useSocial();
  if (only && !people.length) return <div style={{ ...card, fontSize: 15, color: 'var(--color-neutral-700)' }}>{only === 'owed' ? 'Nobody owes you right now.' : 'You owe nobody right now.'}</div>;
  if (!people.length) return (
    <div style={{ ...card, alignItems: 'flex-start' }}>
      <span style={{ fontSize: 17, fontWeight: 700 }}>Money between you and other people</span>
      <span style={{ fontSize: 15, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>Lent someone money, borrowed, or split a trip or a bill? Add it here and Pockets keeps the count, without counting it as spending.</span>
      <button onClick={() => openSheet({ name: 'friendNew' })} className="pr97" style={{ marginTop: 4, height: 44, padding: '0 18px', borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}><I.Plus size={16} sw={2.5} />Add the first one</button>
    </div>
  );
  return (
    <div style={{ ...card, gap: 0, padding: '4px 16px' }}>
      {people.map((p, i) => {
        const line = personLine(p);
        return (
          <button key={p.key} onClick={() => setUI({ page: `person:${p.key}` })} className="hv-n100" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 8px', margin: '0 -8px', border: 0, borderTop: i ? `1px solid ${LINE}` : 0, borderRadius: 14, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left', opacity: so.loading && !p.debts.length ? 0.6 : 1 }}>
            <Avatar name={p.name} uid={p.uid} size={38} />
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span translate="no" style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
              <span translate={line.user ? 'no' : undefined} style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{line.text}</span>
            </span>
            <NetAmount v={p.net} />
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- One person ---------------- */
/** Report someone (or what they wrote) to the app's owner, and block or unblock them. The App Store asks for it when people can see each other. */
export function SafetyButtons({ uid, name, where, blockable = true }: { uid: string; name: string; where: string; blockable?: boolean }) {
  useApp();
  const blocked = isBlocked(uid);
  const link: React.CSSProperties = { border: 0, background: 'transparent', color: 'var(--color-neutral-700)', fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 8 };
  const report = async () => {
    const why = await askText(`What's wrong? Your report goes to the Pockets team, not to ${name}.`, 'Send');
    if (why === null) return;
    const e = await reportUser(uid, where, why || 'No reason given');
    flash(e ?? 'Thanks. We review reports within 24 hours.');
  };
  const block = async () => {
    if (blocked) { const e = await unblockUser(uid); flash(e ?? `${name} is unblocked`); return; }
    if (!await ask(`Block ${name}? You stop being friends, and they can't send you requests again.`, 'Block')) return;
    const e = await blockUser(uid); flash(e ?? `${name} is blocked`);
  };
  return (
    <div style={{ display: 'flex', justifyContent: 'center', gap: 4 }}>
      <button onClick={report} style={link}>Report this person</button>
      {blockable && <button onClick={block} style={{ ...link, color: blocked ? TEXT : RED }}>{blocked ? 'Unblock' : 'Block'}</button>}
    </div>
  );
}

export function PersonPage({ k }: { k: string }) {
  const people = usePeople();
  const p = people.find(x => x.key === k);
  const [all, setAll] = useState(false);
  const back = () => setUI({ tab: 'social', page: null });
  if (!p) return page(<div style={card}><span style={{ fontSize: 15, color: 'var(--color-neutral-700)' }}>There's nothing with this person anymore.</span></div>, '', back);
  const today = todayISO();
  const open = p.debts.filter(isOpen);
  const friend = p.friend?.status === 'accepted' ? p.friend : undefined;
  const btn: React.CSSProperties = { height: 48, borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 };
  const addDebt = () => openSheet(friend ? { name: 'debt', id: null, friend: { uid: friend.uid, name: friend.name } } : { name: 'debt', id: null, person: p.name, dir: p.net < 0 ? 'owe' : 'owed' });
  return page(<>
    <OnBand>{isEven(p.net) ? <BandNumber label="Between you two" value="Even" /> : <BandNumber label={p.net > 0 ? 'Owes you' : 'You owe'} value={fmt(Math.abs(p.net))} />}</OnBand>
    <div className="person-cols">
      <div>
        {open.map(x => <DebtCard key={x.id} x={x} today={today} only={open.length === 1 && !p.trips.length} onEdit={() => openSheet({ name: 'debt', id: x.id, edit: true })} />)}
        {p.trips.length > 0 && <div style={{ ...card, gap: 0, padding: '4px 16px' }}>
          {p.trips.map((x, i) => (
            <button key={x.trip.id} onClick={() => setUI({ page: `trip:${x.trip.id}` })} className="hv-n100" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 6px', margin: '0 -6px', border: 0, borderTop: i ? `1px solid ${LINE}` : 0, borderRadius: 14, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left' }}>
              <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 10, background: tint(hueOf(x.trip.name)), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, flex: 'none' }}>{x.trip.emoji}</span>
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span translate="no" style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.trip.name}</span>
                <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{x.amount > 0 ? 'Trip · pays you to settle up' : 'Trip · you pay to settle up'}</span>
              </span>
              <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', color: x.amount > 0 ? GREEN : RED }}>{fmt(Math.abs(x.amount))}</span>
            </button>
          ))}
        </div>}
        {!open.length && !p.trips.length && <div style={card}><span style={{ fontSize: 15, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>{`Nothing open with ${p.name}. Add a debt when one of you pays for the other.`}</span></div>}
        <button onClick={addDebt} className="pr97" style={open.length ? { ...btn, background: 'var(--surface)', color: TEXT } : btn}><I.Plus size={17} sw={2.5} />Add a debt</button>
      </div>
      {p.debts.length > 0 && <div><DebtHistory debts={p.debts} all={all} onAll={() => setAll(true)} /></div>}
    </div>

    {p.friend && <button onClick={async () => { const f = p.friend!; if (f.status === 'pending' || await ask(`Remove ${f.name} from your friends? Shared trips and debts stay.`, 'Remove')) { await removeFriend(f.id); if (!p.debts.length && !p.trips.length) back(); } }} style={{ border: 0, background: 'transparent', color: RED, fontSize: 15, fontWeight: 700, cursor: 'pointer', padding: 10 }}>{p.friend.status === 'pending' ? 'Cancel the friend request' : 'Remove friend'}</button>}
    {p.uid && <SafetyButtons uid={p.uid} name={p.name} where={`profiles/${p.uid}`} />}
  </>, p.name, back, undefined, <Avatar name={p.name} uid={p.uid} size={40} />, p.friend?.status === 'pending' ? 'Friend request sent' : undefined);
}

/* ---------------- The + sheet ---------------- */
export function WhatHappenedSheet() {
  const on = !!useSync().uid;
  const choice = (icon: React.ReactNode, bg: string, fg: string, title: string, text: string, go: () => void) => (
    <button onClick={go} className="hv-n100" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, margin: '0 -12px', border: 0, borderRadius: 14, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left' }}>
      <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 14, background: bg, color: fg, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{icon}</span>
      <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{title}</span>
        <span style={{ fontSize: 13, lineHeight: 1.35, color: 'var(--color-neutral-700)' }}>{text}</span>
      </span>
    </button>
  );
  const svg = (d: React.ReactNode) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{d}</svg>;
  return (
    <SheetFrame title="What happened?">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {choice(svg(<path d="M7 17 17 7M9 7h8v8" />), 'oklch(0.94 0.05 150)', 'oklch(0.42 0.11 150)', 'I lent money or paid for someone', 'They owe you. It doesn’t count as your spending.', () => openSheet({ name: 'debt', id: null, dir: 'owed' }))}
        {choice(svg(<path d="M17 7 7 17M7 9v8h8" />), 'var(--color-accent-100)', 'var(--color-accent-700)', 'Someone lent me money', 'You owe them, with a pay-back date if you want.', () => openSheet({ name: 'debt', id: null, dir: 'owe' }))}
        {choice(svg(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5" /><circle cx="17" cy="9" r="2.6" /><path d="M17 14.5c2.4 0 4 1.6 4.5 4" /></>), tint(200), ink(200), 'Split a trip or a bill', on ? 'A group adds what they paid. Pockets says who pays whom.' : 'A group adds what they paid. Needs a Pockets account.', () => openSheet({ name: on ? 'tripNew' : 'cloud' }))}
        {choice(svg(<><circle cx="12" cy="8" r="4" /><path d="M4 21c.8-4 4-6.5 8-6.5s7.2 2.5 8 6.5" /></>), 'var(--color-neutral-100)', TEXT, 'Add a friend', on ? 'By email, if they use Pockets.' : 'By email, if they use Pockets. Needs a Pockets account.', () => openSheet({ name: on ? 'friendAdd' : 'cloud' }))}
      </div>
    </SheetFrame>
  );
}

export function FriendAddSheet() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const ok = email.includes('@') && !busy;
  const add = async () => { if (!ok) return; setBusy(true); setMsg(null); const e = await addFriendByEmail(email); setBusy(false); if (e) setMsg(e); else { flash('Friend request sent'); closeSheet(); } };
  return (
    <SheetFrame title="Add a friend" topOnFocus action={{ label: busy ? '…' : 'Send', onClick: add, disabled: !ok }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input type="email" inputMode="email" autoCapitalize="off" autoFocus value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); }} placeholder="friend@email.com" aria-label="Friend's email" style={textInput} />
        {msg && <span role="alert" style={{ fontSize: 13, lineHeight: 1.4, color: RED }}>{msg}</span>}
        <span style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--color-neutral-700)' }}>They need a Pockets account with a confirmed email. They'll see your request at the top of Friends & trips.</span>
      </div>
    </SheetFrame>
  );
}

function VerifyBanner() {
  const u = auth.currentUser;
  const [sent, setSent] = useState(false);
  const [, force] = useState(0);
  if (!u || u.emailVerified) return null;
  return (
    <div style={{ background: 'oklch(0.96 0.055 92)', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 8, color: 'oklch(0.33 0.07 70)' }}>
      <span style={{ fontSize: 15, fontWeight: 700 }}>Confirm your email so friends can find you</span>
      <span style={{ fontSize: 13, lineHeight: 1.4 }}>We sent a link to <b>{u.email}</b>. Tap it, then come back and tap "I confirmed it". Check spam if you don't see it.</span>
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={async () => { const ok = await checkVerified(); if (ok) { await ensureProfile(); flash('Email confirmed · friends can find you now'); force(x => x + 1); } else flash('Not confirmed yet. Tap the link in the email first.'); }} style={{ flex: 1, height: 40, borderRadius: 999, border: 0, background: 'oklch(0.33 0.07 70)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>I confirmed it</button>
        <button onClick={async () => { const e = await resendVerification(); setSent(!e); flash(e ?? 'Email sent again'); }} disabled={sent} style={{ flex: 1, height: 40, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', opacity: sent ? 0.5 : 1 }}>{sent ? 'Sent' : 'Send it again'}</button>
      </div>
    </div>
  );
}

/* ---------------- One trip ---------------- */
export function TripPage({ id }: { id: string }) {
  const so = useSocial();
  const { data: d } = useApp();
  const t = so.trips.find(x => x.id === id);
  if (!t) return page(so.loading ? <Skeleton rows={4} /> : <div style={card}>This trip was deleted or you are no longer in it.</div>, 'Trip', () => setUI({ tab: 'social', page: null }));
  const items = so.items[t.id] ?? [], members = tripMembers(t), uid = myUid();
  const nameOf = (x: string) => (x === uid ? 'You' : members.find(m => m.id === x)?.name ?? 'Someone');
  // For the round pictures: your own initial, not the one of "You".
  const nameFor = (x: string) => members.find(m => m.id === x)?.name ?? '?';
  const bal = balances(members, items, tripScale()), plan = settleUp(bal, tripScale()), mb = myBalance(t, items);
  const mine = personTotals(uid, items, tripScale()), total = items.filter(i => i.kind === 'expense').reduce((a, i) => a + i.amount, 0);
  const logged = new Set(d.tripLogged ?? []);
  const stats = () => setUI({ page: `tripstats:${t.id}` });
  // What was added, one block per day, the newest first.
  const days = [...new Set(items.map(x => x.date))].sort().reverse();
  const dayName = (x: string) => (x === todayISO() ? 'Today' : shortDate(x));
  const line: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 12, padding: '11px 0' };
  const cut: React.CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };

  return page(<>
    <OnBand>
      <BandNumber label={isEven(mb.value) ? 'Your balance' : mb.value > 0 ? "You're owed" : 'You owe'} value={isEven(mb.value) ? 'Even' : fmt(Math.abs(mb.value))} sub={`You paid ${fmt(mine.paid)}`} />
      <BandStats items={[['Group spending', fmt(total), stats], ['Your share', fmt(mine.share), stats]]} />
    </OnBand>

    <button onClick={() => openSheet({ name: 'tripItem', trip: t.id, id: null })} className="hv-acc600" style={{ height: 54, flex: 'none', borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}><I.Plus size={18} sw={2.5} />Add an expense</button>

    {items.length > 0 && <>
      <SectionHead title="Settle up" />
      <div style={{ ...card, gap: 0, padding: '4px 16px' }}>
        {plan.length ? plan.map((p, i) => (
          <div key={i} style={{ ...line, flexWrap: 'wrap', rowGap: 8, borderTop: i ? `1px solid ${LINE}` : 0 }}>
            <span aria-hidden="true" style={{ display: 'flex', flex: 'none' }}><Avatar name={nameFor(p.from)} uid={p.from} size={36} /><span style={{ marginLeft: -10, borderRadius: 999, boxShadow: '0 0 0 2px var(--surface-solid)', display: 'flex' }}><Avatar name={nameFor(p.to)} uid={p.to} size={36} /></span></span>
            <span style={{ flex: '1 1 108px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>{p.from === uid ? `You pay ${nameOf(p.to)}` : p.to === uid ? `${nameOf(p.from)} pays you` : `${nameOf(p.from)} pays ${nameOf(p.to)}`}</span>
              <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: '-.01em', color: p.to === uid ? GREEN : p.from === uid ? RED : TEXT }}><Fit t={fmt(p.amount)} /></span>
            </span>
            <button onClick={() => openSheet({ name: 'tripItem', trip: t.id, id: null, payment: p })} className="hit" style={{ height: 36, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', flex: 'none', marginLeft: 'auto' }}>Mark paid</button>
          </div>
        )) : <span style={{ padding: '14px 0', fontSize: 15, color: GREEN, fontWeight: 600 }}>Everyone is even 🎉</span>}
      </div>
    </>}

    <SectionHead title="Group" right="Add people" onRight={() => openSheet({ name: 'tripPeople', trip: t.id })} />
    <div style={{ ...card, gap: 0, padding: '4px 16px' }}>
      {members.map((m, i) => (
        <div key={m.id} style={{ ...line, borderTop: i ? `1px solid ${LINE}` : 0 }}>
          <Avatar name={m.name} size={36} uid={m.id} />
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <span translate={m.id === uid ? undefined : 'no'} style={{ fontSize: 15, fontWeight: 700, ...cut }}>{m.id === uid ? 'You' : m.name}</span>
            {m.id.startsWith('g:') && <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>Guest</span>}
          </span>
          <NetAmount v={bal[m.id] ?? 0} words={['gets back', 'owes']} />
        </div>
      ))}
    </div>

    <SectionHead title="Expenses" />
    {days.map(day => (
      <div key={day} style={{ ...card, gap: 0, padding: '12px 16px 4px' }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-neutral-700)' }}>{dayName(day)}</span>
        {items.filter(x => x.date === day).map((it, i) => {
          const share = sharesOf(it, tripScale())[uid] ?? 0, pay = it.kind === 'payment', to = it.to ?? '';
          return (
            <button key={it.id} onClick={() => openSheet({ name: 'tripItem', trip: t.id, id: it.id })} style={{ ...line, width: '100%', border: 0, borderTop: i ? `1px solid ${LINE}` : 0, background: 'transparent', color: TEXT, font: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
              <Avatar name={nameFor(it.paidBy)} uid={it.paidBy} size={36} />
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
                <span translate={pay ? undefined : 'no'} style={{ fontSize: 15, fontWeight: 600, ...cut }}>{!pay ? it.desc : it.paidBy === uid ? `You paid ${nameOf(to)} back` : to === uid ? `${nameOf(it.paidBy)} paid you back` : `${nameOf(it.paidBy)} paid ${nameOf(to)} back`}</span>
                {!pay && <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', ...cut }}>{it.paidBy === uid ? 'You paid' : `Paid by ${nameOf(it.paidBy)}`}</span>}
                {share > 0 && logged.has(`${t.id}:${it.id}`) && <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--brand)' }}>In your budget</span>}
              </span>
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 1 }}>
                <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', color: pay ? GREEN : TEXT }}>{fmt(it.amount)}</span>
                {share > 0 && <span style={{ fontSize: 12, color: 'var(--color-neutral-700)', whiteSpace: 'nowrap' }}>{`yours ${fmt(share)}`}</span>}
              </span>
            </button>
          );
        })}
      </div>
    ))}
    {!items.length && <div style={{ ...card, fontSize: 15, color: 'var(--color-neutral-700)' }}>Nothing yet. Add the first expense.</div>}
    {t.owner === uid && <button onClick={async () => { if (!await ask(`Delete "${t.name}" for everyone? This can't be undone.`, 'Delete')) return; const e = await deleteTrip(t.id); flash(e ?? 'Trip deleted'); if (!e) setUI({ tab: 'social', page: null }); }} style={{ border: 0, background: 'transparent', color: RED, fontSize: 15, fontWeight: 700, cursor: 'pointer', padding: 10 }}>Delete trip</button>}
    {t.owner !== uid && <button onClick={async () => { if (!await ask(`Leave "${t.name}"? Your expenses stay so the balances stay right.`, 'Leave')) return; const e = await leaveTrip(t); if (!e) { flash('You left the trip'); setUI({ tab: 'social', page: null }); await refreshSocial(); } }} style={{ border: 0, background: 'transparent', color: RED, fontSize: 15, fontWeight: 700, cursor: 'pointer', padding: 10 }}>Leave trip</button>}
    {<SafetyButtons uid={t.owner} name={t.name} where={`trips/${t.id}`} blockable={false} />}
  </>, t.name, () => setUI({ tab: 'social', page: null }), <button onClick={() => refreshSocial()} aria-label="Refresh" disabled={so.loading} className="pb-btn" style={{ opacity: so.loading ? 0.5 : 1 }}><I.Refresh size={18} /></button>, <span aria-hidden="true" style={{ width: 40, height: 40, flex: 'none', borderRadius: 13, background: 'rgba(255,255,255,.16)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 21 }}>{t.emoji}</span>);
}

export { saveItem };
