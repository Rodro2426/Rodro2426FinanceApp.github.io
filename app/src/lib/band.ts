// The safe-to-spend state: blue (doing fine), yellow (careful) or red (over), shown on the meter at the edge of Home's band.
import { safeLevel } from './derive';

export type Band = 'green' | 'yellow' | 'red';
/** A card's state: by the share still left, but always red once what's left is below $0. */
export const bandOf = (ratio: number, left: number): Band => (left < -0.004 ? 'red' : safeLevel(ratio));
