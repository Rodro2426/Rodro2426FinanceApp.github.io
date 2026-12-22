import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('website security policy', () => {
  it('allows the page\'s own inline script (if this fails, put the expected hash in public/site/index.html)', () => {
    const html = readFileSync('public/site/index.html', 'utf8');
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
    expect(html.match(/'sha256-[^']+'/g)).toEqual(inline);
  });
});
