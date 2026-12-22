import { ScreenBand } from '../ui/ScreenBand';
import { BandSeg, BandTop } from '../ui/BandTop';
import { RollingMoney } from '../ui/RollingMoney';
import { useDesk } from '../ui/Desk';
import { useEffect, useState } from 'react';
import { glyph } from '../ui/PocketIcons';
import { useApp, setUI, openSheet, closeSheet, flash } from '../lib/store';
import { LINE, RED, TEXT, ink, tint } from '../lib/constants';
import { fmt, moneyScale } from '../lib/derive';
import { shortDate } from '../lib/dates';
import { auth, checkVerified, resendVerification } from '../lib/cloud';
import { useSync } from '../sheets/CloudSheet';
import {
  acceptFriend, addFriendByEmail, blockUser, deleteTrip, ensureProfile, isBlocked, leaveTrip, reportUser, unblockUser, hasUnread, myUid, refreshSocial, removeFriend, saveItem, tripMembers
} from '../lib/social';
import { balances, personTotals, settleUp, sharesOf } from '../lib/settle';
import { Skeleton, Wait, textInput } from '../ui/bits';
import { Blocks, type Block } from '../ui/Blocks';
import * as I from '../ui/icons';
import { debtTotals, isOpen } from '../lib/debts';
import { DebtNotes, DebtRequests, DebtRow, MoneyBetween, tripTotals } from './Debts';
import { SheetFrame } from '../sheets/Sheet';
import { Avatar, hueOf, myBalance, useSocial } from '../ui/Friend';
import { isEven, peopleOf, type Person } from '../lib/people';
import { todayISO } from '../lib/dates';

const GREEN = 'var(--money-in)';
const page = (children: React.ReactNode, title: string, back: () => void, right?: React.ReactNode) => (
  <div className="page noscroll scroller" style={{ position: 'absolute', inset: 0, zIndex: 25, background: 'var(--page)' }}>
    <div className="scroll-body" style={{ padding: 'var(--top) 18px calc(var(--tb) + 30px)', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 0 0' }}>
        <button onClick={back} aria-label="Back" data-back className="hv-n200" style={{ width: 40, height: 40, borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, flex: 'none' }}><I.ChevronLeft size={20} /></button>
        <span style={{ flex: 1, fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.15 }}>{title}</span>
        {right}
      </div>
      {children}
    </div>
  </div>
);
const card = { background: 'var(--surface)', borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column' as const, gap: 10 };

/* ---------------- Friends & trips ---------------- */
/** Everyone you have money, a trip or a chat with, one entry each (lib/people.ts). */
export function usePeople() {
  const so = useSocial();
  const { data: d } = useApp();
  return peopleOf(d, so, myUid(), moneyScale());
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
    <ScreenBand tab="social" meter={{ f: owed + owe > 0.004 ? owed / (owed + owe) : 0 }} pill={{ value: fmt(top.a), word: top.w }} />
    <div style={{ padding: '4px 4px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
      <span className="band-title" style={{ flex: 1 }}><small>Everyone pays their share</small>Friends & trips</span>
      {sync.uid && <button onClick={() => refreshSocial()} className="hv-n200" style={{ height: 44, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', opacity: so.loading ? 0.5 : 1 }}>{so.loading ? <Wait>Loading…</Wait> : 'Refresh'}</button>}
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
      <button onClick={async () => { if (!confirm(`Block ${f.name}? They can't send you requests or messages again.`)) return; const e = await blockUser(f.uid); flash(e ?? `${f.name} is blocked`); }} style={{ height: 32, padding: '0 10px', borderRadius: 999, border: 0, background: 'transparent', color: RED, fontSize: 13, fontWeight: 700, cursor: 'pointer', flex: 'none' }}>Block</button>
      <button onClick={async () => { await removeFriend(f.id); }} style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', flex: 'none' }}>Decline</button>
      <button onClick={async () => { const e = await acceptFriend(f.id); flash(e ?? `${f.name} is now your friend`); }} style={{ height: 32, padding: '0 12px', borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 13, fontWeight: 700, cursor: 'pointer', flex: 'none' }}>Accept</button>
    </div>
  ))}</>;
}

/** Your trips as a row of coloured cards, with a New trip card at the end. */
function TripRow() {
  const so = useSocial();
  const tile = (key: string, onClick: () => void, children: React.ReactNode, style: React.CSSProperties) => (
    <button key={key} onClick={onClick} className="pr97" style={{ flex: 'none', width: 158, minHeight: 132, borderRadius: 24, border: 0, padding: 13, display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left', cursor: 'pointer', ...style }}>{children}</button>
  );
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
    <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '0 4px' }}>
      <span style={{ fontSize: 15, fontWeight: 700 }}>Trips</span>
      {so.trips.length > 0 && <span style={{ fontSize: 12, color: 'var(--color-neutral-600)', fontWeight: 600 }}>{so.trips.length}</span>}
    </span>
    <div className="noscroll" style={{ display: 'flex', gap: 10, overflowX: 'auto', margin: '0 -18px', padding: '0 18px 2px', scrollSnapType: 'x proximity' }}>
      {so.trips.map(t => {
        const h = hueOf(t.name), mb = myBalance(t, so.items[t.id]), people = tripMembers(t);
        return tile(t.id, () => setUI({ page: `trip:${t.id}` }), <>
          <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 10, background: 'color-mix(in oklab, var(--surface) 60%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17 }}>{t.emoji}</span>
            {hasUnread(t.id) && <span aria-label="New messages" style={{ width: 9, height: 9, borderRadius: 99, background: 'var(--color-accent)' }} />}
          </span>
          <span translate="no" style={{ fontSize: 15, fontWeight: 800, color: TEXT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.name}</span>
          <span style={{ fontSize: 12, fontWeight: 700, color: mb.value < -0.004 ? RED : ink(h) }}>{mb.text}</span>
          <span style={{ display: 'flex', marginTop: 'auto' }}>{people.slice(0, 4).map((m, i) => <span key={m.id} style={{ marginLeft: i ? -8 : 0, borderRadius: 999, boxShadow: `0 0 0 2px ${tint(h)}`, display: 'flex' }}><Avatar name={m.name} uid={m.id.startsWith('g:') ? undefined : m.id} size={24} /></span>)}{people.length > 4 && <span style={{ marginLeft: 4, fontSize: 11, fontWeight: 700, color: ink(h), alignSelf: 'center' }}>{`+${people.length - 4}`}</span>}</span>
        </>, { background: tint(h), color: ink(h), scrollSnapAlign: 'start' });
      })}
      {tile('new', () => openSheet({ name: 'tripNew' }), <>
        <span style={{ margin: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}><I.Plus size={20} />New trip</span>
      </>, { background: 'transparent', boxShadow: `inset 0 0 0 1.5px ${LINE}`, color: 'var(--color-neutral-700)', fontSize: 13, fontWeight: 700 })}
    </div>
  </div>;
}

/** What a person row says under their name. */
function personLine(p: Person) {
  const unread = p.dm && hasUnread(p.dm.key) && p.dm.last;
  if (unread) return { text: `“${p.dm!.last!.text || 'Message'}”`, strong: true, user: true };
  const bits = [...p.debts.filter(isOpen).map(x => x.note || (x.dir === 'owed' ? 'Lent' : 'Borrowed')), ...p.trips.map(x => x.trip.name)];
  if (bits.length) return { text: bits.join(' · '), strong: false, user: true };
  if (p.friend?.status === 'pending') return { text: 'Request sent', strong: false, user: false };
  return { text: 'Nothing between you', strong: false, user: false };
}
/** The money between you and someone, in two lines: the amount and who owes. */
function NetAmount({ v, big }: { v: number; big?: boolean }) {
  if (isEven(v)) return <span style={{ fontSize: big ? 26 : 14.5, fontWeight: 700, color: 'var(--color-neutral-600)' }}>Even</span>;
  return <span style={{ display: 'flex', flexDirection: 'column', alignItems: big ? 'center' : 'flex-end' }}>
    <span style={{ fontSize: big ? 30 : 15, fontWeight: 800, letterSpacing: big ? '-0.03em' : undefined, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: v > 0 ? GREEN : RED }}>{big ? (v > 0 ? `Owes you ${fmt(v)}` : `You owe ${fmt(-v)}`) : fmt(Math.abs(v))}</span>
    {!big && <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-neutral-600)' }}>{v > 0 ? 'owes you' : 'you owe'}</span>}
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
        const line = personLine(p), unread = !!(p.dm && hasUnread(p.dm.key));
        return (
          <button key={p.key} onClick={() => setUI({ page: `person:${p.key}` })} className="hv-n100" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 8px', margin: '0 -8px', border: 0, borderTop: i ? `1px solid ${LINE}` : 0, borderRadius: 14, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left', opacity: so.loading && !p.debts.length ? 0.6 : 1 }}>
            <span style={{ position: 'relative', display: 'flex' }}>
              <Avatar name={p.name} uid={p.uid} size={38} />
              {unread && <span aria-label="Unread" style={{ position: 'absolute', top: -1, right: -1, width: 10, height: 10, borderRadius: 99, background: 'var(--color-accent)', boxShadow: '0 0 0 2px var(--surface-solid, #fff)' }} />}
            </span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span translate="no" style={{ fontSize: 15, fontWeight: unread ? 800 : 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
              <span translate={line.user ? 'no' : undefined} style={{ fontSize: 12, color: line.strong ? TEXT : 'var(--color-neutral-700)', fontWeight: line.strong ? 600 : 400, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{line.text}</span>
            </span>
            <NetAmount v={p.net} />
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- One person ---------------- */
/** Report someone (or what they wrote) to the app's owner, and block or unblock them. Required for chats with other people. */
export function SafetyButtons({ uid, name, where, blockable = true }: { uid: string; name: string; where: string; blockable?: boolean }) {
  useApp();
  const blocked = isBlocked(uid);
  const link: React.CSSProperties = { border: 0, background: 'transparent', color: 'var(--color-neutral-700)', fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 8 };
  const report = async () => {
    const why = prompt(`What's wrong? Your report goes to the Pockets team, not to ${name}.`);
    if (why === null) return;
    const e = await reportUser(uid, where, why || 'No reason given');
    flash(e ?? 'Thanks. We review reports within 24 hours.');
  };
  const block = async () => {
    if (blocked) { const e = await unblockUser(uid); flash(e ?? `${name} is unblocked`); return; }
    if (!confirm(`Block ${name}? You stop being friends, and they can't send you requests or messages again.`)) return;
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
  const { data: d } = useApp();
  const people = usePeople();
  const p = people.find(x => x.key === k);
  const [showDone, setShowDone] = useState(false);
  const back = () => setUI({ tab: 'social', page: null });
  if (!p) return page(<div style={card}><span style={{ fontSize: 15, color: 'var(--color-neutral-700)' }}>There's nothing with this person anymore.</span></div>, '', back);
  const today = todayISO();
  const open = p.debts.filter(isOpen), done = p.debts.filter(x => !isOpen(x));
  const friend = p.friend?.status === 'accepted' ? p.friend : undefined;
  const canChat = !!p.uid && (!!friend || !!p.dm);
  const btn = (main: boolean): React.CSSProperties => ({ height: 48, borderRadius: 999, border: 0, background: main ? 'var(--action)' : 'var(--surface)', color: main ? 'var(--action-ink)' : TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 });
  const addDebt = () => openSheet(friend ? { name: 'debt', id: null, friend: { uid: friend.uid, name: friend.name } } : { name: 'debt', id: null, person: p.name, dir: p.net < 0 ? 'owe' : 'owed' });
  return page(<>
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '0 0 6px' }}>
      <Avatar name={p.name} uid={p.uid} size={68} />
      <span translate="no" style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>{p.name}</span>
      <NetAmount v={p.net} big />
      {p.friend?.status === 'pending' && <span style={{ fontSize: 13, color: 'var(--color-neutral-700)' }}>Friend request sent</span>}
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: canChat ? '1fr 1fr' : '1fr', gap: 8 }}>
      <button onClick={addDebt} className="pr97" style={btn(true)}><I.Plus size={17} sw={2.5} />Add a debt</button>
      {canChat && <button onClick={() => setUI({ page: `dm:${p.uid}` })} className="hv-n200" style={btn(false)}>Message</button>}
    </div>

    {(open.length > 0 || p.trips.length > 0) && <div style={{ ...card, gap: 0, padding: '4px 16px' }}>
      {open.map((x, i) => <DebtRow key={x.id} x={x} d={d} today={today} last={i === open.length - 1 && !p.trips.length} />)}
      {p.trips.map((x, i) => (
        <button key={x.trip.id} onClick={() => setUI({ page: `trip:${x.trip.id}` })} className="hv-n100" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 6px', margin: '0 -6px', border: 0, borderTop: i || open.length ? `1px solid ${LINE}` : 0, borderRadius: 14, background: 'transparent', color: TEXT, cursor: 'pointer', textAlign: 'left' }}>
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

    {done.length > 0 && (
      <div style={card}>
        <button onClick={() => setShowDone(s => !s)} aria-expanded={showDone} style={{ display: 'flex', alignItems: 'center', gap: 8, border: 0, background: 'transparent', color: TEXT, padding: 0, cursor: 'pointer', fontSize: 15, fontWeight: 700 }}>
          <span style={{ flex: 1, textAlign: 'left' }}>{`Paid back · ${done.length}`}</span>
          <span style={{ transform: showDone ? 'rotate(90deg)' : 'none', transition: 'transform .2s', display: 'flex' }}><I.Chevron size={16} color="var(--color-neutral-500)" /></span>
        </button>
        {showDone && <div style={{ display: 'flex', flexDirection: 'column' }}>{done.map((x, i) => <DebtRow key={x.id} x={x} d={d} today={today} last={i === done.length - 1} />)}</div>}
      </div>
    )}

    {p.friend && <button onClick={async () => { const f = p.friend!; if (f.status === 'pending' || confirm(`Remove ${f.name} from your friends? Shared trips and debts stay.`)) { await removeFriend(f.id); if (!p.debts.length && !p.trips.length) back(); } }} style={{ border: 0, background: 'transparent', color: RED, fontSize: 15, fontWeight: 700, cursor: 'pointer', padding: 10 }}>{p.friend.status === 'pending' ? 'Cancel the friend request' : 'Remove friend'}</button>}
    {p.uid && <SafetyButtons uid={p.uid} name={p.name} where={`profiles/${p.uid}`} />}
  </>, '', back);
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
  const bal = balances(members, items, moneyScale()), plan = settleUp(bal, moneyScale()), mb = myBalance(t, items);
  const mine = personTotals(uid, items, moneyScale()), total = items.filter(i => i.kind === 'expense').reduce((a, i) => a + i.amount, 0);
  const logged = new Set(d.tripLogged ?? []);

  return page(<>
    <div style={{ ...card, background: tint(hueOf(t.name)), gap: 4 }}>
      <span style={{ fontSize: 13, color: ink(hueOf(t.name)) }}>{t.emoji} {members.length} people · {fmt(total)} spent</span>
      <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', color: mb.value < -0.004 ? RED : ink(hueOf(t.name)) }}>{mb.text}</span>
      <span style={{ fontSize: 13, color: ink(hueOf(t.name)) }}>Your share {fmt(mine.share)} · you paid {fmt(mine.paid)}</span>
    </div>

    <div style={card}>
      <span style={{ fontSize: 15, fontWeight: 700 }}>Settle up</span>
      {plan.length ? plan.map((p, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderTop: i ? `1px solid ${LINE}` : 0 }}>
          <span style={{ flex: 1, fontSize: 15 }}><b>{nameOf(p.from)}</b> {p.from === uid ? 'pay' : 'pays'} <b>{nameOf(p.to)}</b></span>
          <span style={{ fontSize: 15, fontWeight: 800 }}>{fmt(p.amount)}</span>
          <button onClick={() => openSheet({ name: 'tripItem', trip: t.id, id: null, payment: p })} style={{ height: 32, padding: '0 11px', borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Mark paid</button>
        </div>
      )) : <span style={{ fontSize: 15, color: GREEN, fontWeight: 600 }}>Everyone is even 🎉</span>}
      {plan.length > 0 && <span style={{ fontSize: 12, color: 'var(--color-neutral-600)' }}>The fewest payments that make everyone even.</span>}
    </div>

    <div style={card}>
      <span style={{ fontSize: 15, fontWeight: 700 }}>Balances</span>
      {members.map(m => {
        const v = bal[m.id] ?? 0;
        return <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Avatar name={m.name} size={30} uid={m.id} />
          <span style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>{m.id === uid ? 'You' : m.name}{m.id.startsWith('g:') && <span style={{ fontWeight: 500, color: 'var(--color-neutral-600)' }}> · guest</span>}</span>
          <span style={{ fontSize: 15, fontWeight: 700, color: v > 0.004 ? GREEN : v < -0.004 ? RED : 'var(--color-neutral-600)' }}>{v > 0.004 ? `gets ${fmt(v)}` : v < -0.004 ? `owes ${fmt(-v)}` : 'even'}</span>
        </div>;
      })}
      <button onClick={() => openSheet({ name: 'tripPeople', trip: t.id })} className="hv-n200" style={{ marginTop: 4, height: 42, borderRadius: 999, border: 0, background: 'var(--color-neutral-100)', color: TEXT, fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        <I.Plus size={16} /> Add people{t.guests.length ? ' or link a guest' : ''}
      </button>
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
      <button onClick={() => setUI({ page: `tripchat:${t.id}` })} className="pr98" style={{ ...card, border: 0, cursor: 'pointer', color: TEXT, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, position: 'relative' }}>
        <span style={{ fontSize: 20, color: 'var(--brand)', display: 'inline-flex' }}>{glyph('pk:chat')}</span><span style={{ fontSize: 15, fontWeight: 700 }}>Chat</span>
        {hasUnread(t.id) && <span aria-label="New messages" style={{ position: 'absolute', top: 12, right: 12, width: 10, height: 10, borderRadius: 99, background: 'var(--color-accent)' }} />}
      </button>
      <button onClick={() => setUI({ page: `tripstats:${t.id}` })} className="pr98" style={{ ...card, border: 0, cursor: 'pointer', color: TEXT, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 }}>
        <span style={{ fontSize: 20, color: 'var(--brand)', display: 'inline-flex' }}>{glyph('pk:bars')}</span><span style={{ fontSize: 15, fontWeight: 700 }}>Spending</span>
      </button>
    </div>

    <button onClick={() => openSheet({ name: 'tripItem', trip: t.id, id: null })} className="hv-acc600" style={{ height: 54, borderRadius: 999, border: 0, background: 'var(--action)', color: 'var(--action-ink)', fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}><I.Plus size={18} sw={2.5} />Add an expense</button>

    <div style={card}>
      <span style={{ fontSize: 15, fontWeight: 700 }}>Activity</span>
      {items.map((it, i) => {
        const share = sharesOf(it, moneyScale())[uid] ?? 0, key = `${t.id}:${it.id}`;
        return (
          <div key={it.id} onClick={() => openSheet({ name: 'tripItem', trip: t.id, id: it.id })} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: i ? `1px solid ${LINE}` : 0, cursor: 'pointer' }}>
            <span style={{ width: 38, height: 38, borderRadius: 14, background: it.kind === 'payment' ? 'oklch(0.95 0.045 155)' : 'var(--color-neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, flex: 'none', color: 'var(--brand)' }}>{glyph(it.kind === 'payment' ? 'pk:people' : 'pk:receipt')}</span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.kind === 'payment' ? `${nameOf(it.paidBy)} paid ${nameOf(it.to ?? '')}` : it.desc}</span>
              <span style={{ fontSize: 12, color: 'var(--color-neutral-700)' }}>{it.kind === 'payment' ? shortDate(it.date) : `${nameOf(it.paidBy)} paid · ${shortDate(it.date)}`}{share > 0 ? ` · your share ${fmt(share)}` : ''}{share > 0 && logged.has(key) ? ' · in your budget' : ''}</span>
            </span>
            <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(it.amount)}</span>
          </div>
        );
      })}
      {!items.length && <span style={{ fontSize: 15, color: 'var(--color-neutral-700)' }}>Nothing yet. Add the first expense.</span>}
    </div>
    <span style={{ margin: '0 4px', fontSize: 12, lineHeight: 1.4, color: 'var(--color-neutral-600)' }}>Tap Refresh to see what others added. Tap an expense to edit it or add your share to your budget.</span>
    {t.owner === uid && <button onClick={async () => { if (!confirm(`Delete "${t.name}" for everyone? This can't be undone.`)) return; const e = await deleteTrip(t.id); flash(e ?? 'Trip deleted'); if (!e) setUI({ tab: 'social', page: null }); }} style={{ border: 0, background: 'transparent', color: RED, fontSize: 15, fontWeight: 700, cursor: 'pointer', padding: 10 }}>Delete trip</button>}
    {t.owner !== uid && <button onClick={async () => { if (!confirm(`Leave "${t.name}"? Your expenses stay so the balances stay right.`)) return; const e = await leaveTrip(t); if (!e) { flash('You left the trip'); setUI({ tab: 'social', page: null }); await refreshSocial(); } }} style={{ border: 0, background: 'transparent', color: RED, fontSize: 15, fontWeight: 700, cursor: 'pointer', padding: 10 }}>Leave trip</button>}
    {<SafetyButtons uid={t.owner} name={t.name} where={`trips/${t.id}`} blockable={false} />}
  </>, t.name, () => setUI({ tab: 'social', page: null }), <button onClick={() => refreshSocial()} className="hv-n200" style={{ height: 40, padding: '0 14px', borderRadius: 999, border: 0, background: 'var(--surface)', color: TEXT, fontSize: 13, fontWeight: 700, cursor: 'pointer', opacity: so.loading ? 0.5 : 1 }}>{so.loading ? '…' : 'Refresh'}</button>);
}

export { saveItem };
