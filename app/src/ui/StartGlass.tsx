// The start-up's floating buttons (welcome and first-time setup). On the web they're ours; in the iPhone app Apple's own
// glass is drawn over them (lib/native.ts nativeStart, ios/Pockets/StartGlass.swift) and its taps come back as clicks here.
import { useEffect, type ReactNode, type RefObject } from 'react';
import { nativeStart } from '../lib/native';
import * as I from './icons';

/** back and small: at the top, on the blue. main: what to do next. soft: the other way on. One of each at a time. */
export function GlassBtn({ kind, children, onClick, disabled, label }: { kind: 'back' | 'small' | 'main' | 'soft'; children?: ReactNode; onClick: () => void; disabled?: boolean; label?: string }) {
  return <button data-g={kind} data-back={kind === 'back' ? '' : undefined} onClick={onClick} disabled={disabled} aria-label={label ?? (kind === 'back' ? 'Back' : undefined)} className={`pr97 g-btn g-${kind}`}>{kind === 'back' ? <I.ChevronLeft size={20} sw={2.4} /> : children}</button>;
}

export function useAppleGlass(root: RefObject<HTMLElement | null>) {
  useEffect(() => (root.current ? nativeStart(root.current) : undefined), []);
}
