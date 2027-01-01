import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';

// Every style sheet reaches the whole app: the assistant's `.chat` once landed on the shortcut's questions.
test('no two style sheets give the same class its own look', () => {
  const src = new URL('../', import.meta.url), owner = new Map<string, string>(), twice: string[] = [];
  for (const file of readdirSync(src).filter(f => f.endsWith('.css'))) {
    const css = readFileSync(new URL(file, src), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, name] of css.matchAll(/(?<=^|[{}])\s*\.([\w-]+)\s*\{/g)) {
      const first = owner.get(name) ?? file; owner.set(name, first);
      if (first !== file) twice.push(`.${name}: ${first} and ${file}`);
    }
  }
  expect(twice).toEqual([]);
});
