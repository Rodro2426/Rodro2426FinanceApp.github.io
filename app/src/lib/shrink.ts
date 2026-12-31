// Makes a photo small enough to share (the profile picture friends see).
export interface Shrunk { data: string; w: number; h: number }

async function bitmapOf(file: Blob): Promise<{ img: CanvasImageSource; w: number; h: number }> {
  try {
    const b = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    return { img: b, w: b.width, h: b.height };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
      return { img, w: img.naturalWidth, h: img.naturalHeight };
    } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
}

/** Longest side at most `side` px, JPEG, quality lowered until it fits in `maxChars` characters. */
export async function shrink(file: Blob, side: number, maxChars: number): Promise<Shrunk> {
  const { img, w, h } = await bitmapOf(file);
  let k = Math.min(1, side / Math.max(w, h));
  for (let round = 0; round < 6; round++) {
    const cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); g.drawImage(img, 0, 0, cw, ch);
    for (const q of [0.82, 0.72, 0.62, 0.5]) {
      const data = c.toDataURL('image/jpeg', q);
      if (data.length <= maxChars) return { data, w: cw, h: ch };
    }
    k *= 0.75;
  }
  throw new Error("That photo couldn't be made small enough to send.");
}
