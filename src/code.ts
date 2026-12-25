import { seeded } from './rng.ts';

export type CodeLength = 4 | 5;

export const CODE_RULES: Record<CodeLength, { symbols: number; attempts: number }> = {
  4: { symbols: 6, attempts: 8 },
  5: { symbols: 8, attempts: 10 },
};
export const MAX_CODE_HINTS = 2;

/** Codes are strings of digits, "1" to "8". Symbols may repeat. */
export function makeCode(length: CodeLength, seed: string): string {
  const rng = seeded(seed);
  return Array.from({ length }, () => 1 + Math.floor(rng() * CODE_RULES[length].symbols)).join('');
}

/** hits: right symbol, right place. partials: right symbol, wrong place. Each symbol counts once. */
export function score(secret: string, guess: string): { hits: number; partials: number } {
  let hits = 0;
  let shared = 0;
  for (let i = 0; i < secret.length; i++) if (secret[i] === guess[i]) hits++;
  for (const symbol of new Set(guess)) {
    const count = (text: string) => text.split(symbol).length - 1;
    shared += Math.min(count(secret), count(guess));
  }
  return { hits, partials: shared - hits };
}
