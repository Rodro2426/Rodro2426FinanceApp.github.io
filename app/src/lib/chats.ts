// The assistant's conversations (POCKETS Plus). Each one has its own thread: what was asked before, and the plan being made.
// They stay on this phone only: not in the account, the backup or the Excel. Logging out erases them (lib/session.ts).
import { get, set } from 'idb-keyval';
import { answerFacts, type Answer, type Draft, type Plan, type Route } from './ask';
import { uid } from './derive';

export type Said = { id: string; q: string; wait?: boolean; /** What it's doing while you wait. */ doing?: string; /** Written by the assistant that thinks: **bold** and lists. */ rich?: boolean; /** Waiting for a yes before the question leaves the phone. */ may?: boolean; a?: Answer; drafts?: Draft[]; saved?: string[]; text?: string };
export interface Chat { id: string; at: number; turns: Said[]; was?: Route; plan?: Plan }

export const CHATS = 'pockets-chats-v1';
const KEEP = 30, LONG = 60, REST = 3 * 3600e3;
let open: Chat | undefined, all: Chat[] = [], read: Promise<void> | undefined;

const fresh = (now: number): Chat => ({ id: uid('chat'), at: now, turns: [] });
/** Newest first, without the empty ones and the ones past the limit. One that was still waiting when the app closed isn't any more. */
export const tidyChats = (list: Chat[]): Chat[] => list.filter(c => c.turns.length).sort((a, b) => b.at - a.at).slice(0, KEEP).map(c => ({ ...c, turns: c.turns.slice(-LONG).filter(t => !t.wait) })).filter(c => c.turns.length);
export const loadChats = () => (read ??= get<Chat[]>(CHATS).then(l => { const have = new Set(all.map(c => c.id)); all = [...all, ...tidyChats(Array.isArray(l) ? l : []).filter(c => !have.has(c.id))]; }).catch(() => {}));
let later: ReturnType<typeof setTimeout> | undefined;
/** A moment later: while the AI writes, it changes many times a second. */
const save = () => { clearTimeout(later); later = setTimeout(() => void (read ?? Promise.resolve()).then(() => set(CHATS, tidyChats(all))).catch(() => {}), 400); };

export const chatList = () => all.filter(c => c.turns.length).sort((a, b) => b.at - a.at);
export const newChat = (now = Date.now()): Chat => { const c = fresh(now); all = [c, ...all.filter(x => x.turns.length)]; open = c; return c; };
export const openChat = (c: Chat) => { open = c; };
/** The one to open: the one that was open, unless it's been a while. Coming back hours later is usually about something else. */
export const lastChat = (now = Date.now()): Chat => { const c = open && all.includes(open) ? open : chatList()[0]; return c && now - c.at < REST ? c : newChat(now); };
export const say = (c: Chat, t: Said) => { c.turns = [...c.turns, t]; c.at = Date.now(); if (!all.includes(c)) all = [c, ...all]; save(); };
/** The answer goes where it was asked, even if another conversation is open by then. */
export const change = (c: Chat, id: string, p: Partial<Said>) => { c.turns = c.turns.map(t => (t.id === id ? { ...t, ...p } : t)); save(); };
/** One answer, as the AI reads it back: its words, and the expenses it prepared with everything they say, or "no, it was 60" has nothing to hold on to. */
export const told = (t: Said): string => [t.text || (t.a ? answerFacts(t.a) : ''), t.drafts?.length ? `(${t.saved ? 'Saved' : 'Prepared, NOT saved yet'}: ${t.drafts.map(x => `${x.name} ${x.amt}, ${x.date}${x.cat ? `, in ${x.cat}${x.sub ? ` > ${x.sub}` : ''}` : ''}${x.who ? `, with ${x.who.name}, ${x.theirs ? 'they' : 'the user'} paid, ${x.share}` : ''}`).join('; ')})` : ''].filter(Boolean).join('\n') || '(no answer)';
export const dropChat = (c: Chat) => { all = all.filter(x => x !== c); save(); };
export const putChatBack = (c: Chat) => { all = [...all, c]; save(); };
