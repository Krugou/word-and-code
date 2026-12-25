import { pick, seeded } from './rng.ts';

const MIN_PAR = 3;
const MAX_PAR = 6;

export interface Dictionary {
  /** Every accepted guess. */
  valid: ReadonlySet<string>;
  /** Familiar words, grouped by "one letter blanked" patterns such as "c_ld". */
  buckets: ReadonlyMap<string, readonly string[]>;
  /** The largest connected group of familiar words, sorted. Puzzles come from here. */
  pool: readonly string[];
}

export interface Ladder {
  start: string;
  target: string;
  par: number;
}

export type MoveCheck = 'ok' | 'same' | 'oneLetter' | 'repeat' | 'unknown';

const patterns = (word: string) => [...word].map((_, i) => `${word.slice(0, i)}_${word.slice(i + 1)}`);

export function differences(a: string, b: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) out.push(i);
  return out;
}

/** Familiar words one letter away. `word` itself may be a rare word. */
export function neighbours(dict: Pick<Dictionary, 'buckets'>, word: string): string[] {
  return patterns(word).flatMap((p) => dict.buckets.get(p) ?? []).filter((w) => w !== word);
}

/** Breadth-first search. The map records each reached word's predecessor and distance. */
function explore(dict: Pick<Dictionary, 'buckets'>, from: string, blocked: ReadonlySet<string> = new Set()) {
  const seen = new Map<string, { prev: string | null; dist: number }>([[from, { prev: null, dist: 0 }]]);
  const queue = [from];
  for (const word of queue) {
    const dist = seen.get(word)!.dist + 1;
    for (const next of neighbours(dict, word)) {
      if (seen.has(next) || blocked.has(next)) continue;
      seen.set(next, { prev: word, dist });
      queue.push(next);
    }
  }
  return seen;
}

export function buildDictionary(common: string, extra: string): Dictionary {
  const split = (text: string) => text.trim().split(/\s+/);
  const familiar = split(common);
  const buckets = new Map<string, string[]>();
  for (const word of familiar) {
    for (const p of patterns(word)) {
      const bucket = buckets.get(p);
      if (bucket) bucket.push(word);
      else buckets.set(p, [word]);
    }
  }
  let pool: string[] = [];
  const visited = new Set<string>();
  for (const word of familiar) {
    if (visited.has(word)) continue;
    const group = [...explore({ buckets }, word).keys()];
    for (const w of group) visited.add(w);
    if (group.length > pool.length) pool = group;
  }
  return { valid: new Set([...familiar, ...split(extra)]), buckets, pool: pool.sort() };
}

/** Same seed and dictionary always give the same puzzle. */
export function makeLadder(dict: Dictionary, seed: string): Ladder {
  const rng = seeded(seed);
  const par = MIN_PAR + Math.floor(rng() * (MAX_PAR - MIN_PAR + 1));
  for (;;) {
    const start = pick(rng, dict.pool);
    const reach = explore(dict, start);
    const targets = [...reach.keys()].filter((w) => reach.get(w)!.dist === par).sort();
    if (targets.length) return { start, target: pick(rng, targets), par };
  }
}

export function checkMove(dict: Dictionary, path: readonly string[], word: string): MoveCheck {
  const changed = differences(path.at(-1)!, word).length;
  if (changed === 0) return 'same';
  if (changed > 1) return 'oneLetter';
  if (!dict.valid.has(word)) return 'unknown';
  if (path.includes(word)) return 'repeat';
  return 'ok';
}

/** Shortest familiar route from the end of `path` to `target` that revisits nothing, or null. */
export function route(dict: Dictionary, path: readonly string[], target: string): string[] | null {
  const from = path.at(-1)!;
  const seen = explore(dict, from, new Set(path));
  if (!seen.has(target)) return null;
  const out: string[] = [];
  for (let word: string | null = target; word !== null; word = seen.get(word)!.prev) out.unshift(word);
  return out;
}
