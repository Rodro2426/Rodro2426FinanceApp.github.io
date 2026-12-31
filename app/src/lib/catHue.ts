import { getData } from './store';

const FOLDER_HUES: Record<string, number> = { Groceries: 150, 'Food & dining': 40, Transport: 235, Entertainment: 300, 'Personal care': 345, Health: 185, Home: 265, Shopping: 320, Education: 85, Pets: 60, Travel: 205, Financial: 120, Other: 255 };
/** Simple mode has eight folders side by side, so Home isn't another blue next to Transport. */
const SIMPLE_HUES: Record<string, number> = { Home: 85, Other: 270 };
/** A steady color per category name, so the same category always looks the same (a folder's picked color first, then built-in folders' own). */
export const catHue = (name: string) => { const own = getData()?.cats?.find(k => k.name === name)?.hue; if (own !== undefined) return own; if (getData()?.settings?.simple && SIMPLE_HUES[name] !== undefined) return SIMPLE_HUES[name]; if (FOLDER_HUES[name] !== undefined) return FOLDER_HUES[name]; let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
