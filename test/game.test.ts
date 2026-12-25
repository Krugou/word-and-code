import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CODE_RULES, makeCode, score } from '../src/code.ts';
import { MESSAGES } from '../src/i18n.ts';
import { buildDictionary, checkMove, differences, makeLadder, route } from '../src/ladder.ts';
import { currentDailyStreak, dayBefore, emptyStats, record } from '../src/stats.ts';
import * as en from '../src/words/en.ts';
import * as fi from '../src/words/fi.ts';

const dicts = { en: buildDictionary(en.COMMON, en.EXTRA), fi: buildDictionary(fi.COMMON, fi.EXTRA) };

test('word lists hold unique four-letter words in the right alphabet', () => {
  for (const [list, shape] of [[en, /^[a-z]{4}$/], [fi, /^[a-zäö]{4}$/]] as const) {
    const words = `${list.COMMON} ${list.EXTRA}`.trim().split(/\s+/);
    assert.equal(new Set(words).size, words.length);
    assert.deepEqual(words.filter((w) => !shape.test(w)), []);
  }
});

for (const lang of ['en', 'fi'] as const) {
  test(`${lang}: 500 seeded ladders are repeatable and solvable at par`, () => {
    const dict = dicts[lang];
    const distinct = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const puzzle = makeLadder(dict, `seed-${i}`);
      assert.deepEqual(makeLadder(dict, `seed-${i}`), puzzle);
      assert.ok(puzzle.par >= 3 && puzzle.par <= 6);
      const path = route(dict, [puzzle.start], puzzle.target)!;
      assert.equal(path.length - 1, puzzle.par);
      for (let k = 1; k < path.length; k++) assert.equal(checkMove(dict, path.slice(0, k), path[k]!), 'ok');
      distinct.add(`${puzzle.start}-${puzzle.target}`);
    }
    assert.ok(distinct.size > 480);
  });
}

test('ladder moves are checked', () => {
  const d = dicts.en;
  assert.equal(checkMove(d, ['cold'], 'cord'), 'ok');
  assert.equal(checkMove(d, ['cold'], 'cold'), 'same');
  assert.equal(checkMove(d, ['cold'], 'card'), 'oneLetter');
  assert.equal(checkMove(d, ['cold'], 'cqld'), 'unknown');
  assert.equal(checkMove(d, ['cold', 'cord'], 'cold'), 'repeat');
  assert.equal(checkMove(dicts.fi, ['talo'], 'tali'), 'ok');
  assert.equal(checkMove(dicts.fi, ['käsi'], 'kasi'), 'ok');
  assert.deepEqual(differences('cold', 'card'), [1, 2]);
});

test('route avoids words already used and reports dead ends', () => {
  const tiny = buildDictionary('aaaa aaab aabb abbb', 'zaaa');
  assert.deepEqual(route(tiny, ['zaaa'], 'aabb'), ['zaaa', 'aaaa', 'aaab', 'aabb']);
  assert.equal(route(tiny, ['aaab', 'aaaa'], 'aabb'), null);
});

test('code feedback counts each symbol once', () => {
  const cases: [string, string, number, number][] = [
    ['1234', '1234', 4, 0], ['1234', '4321', 0, 4], ['1122', '1112', 3, 0],
    ['1123', '2211', 0, 3], ['1234', '5566', 0, 0], ['12345', '11111', 1, 0], ['11223', '21142', 1, 3],
  ];
  for (const [secret, guess, hits, partials] of cases) {
    assert.deepEqual(score(secret, guess), { hits, partials }, `${secret} / ${guess}`);
  }
});

test('codes are repeatable and use every symbol', () => {
  for (const length of [4, 5] as const) {
    const used = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const code = makeCode(length, `s${i}`);
      assert.equal(code, makeCode(length, `s${i}`));
      assert.equal(code.length, length);
      for (const c of code) used.add(c);
    }
    assert.equal([...used].sort().join(''), '12345678'.slice(0, CODE_RULES[length].symbols));
  }
});

test('statistics track streaks, daily streaks and records', () => {
  assert.equal(dayBefore('2027-01-01'), '2026-12-31');
  assert.equal(dayBefore('2028-03-01'), '2028-02-29');
  let s = record(emptyStats(), { won: true, daily: '2026-12-31', guesses: 6 });
  s = record(s, { won: true, daily: '2026-12-31', guesses: 4 });
  assert.equal(s.dailyStreak, 1);
  s = record(s, { won: true, daily: '2027-01-01', guesses: 5 });
  assert.deepEqual([s.dailyStreak, s.streak, s.fewest], [2, 3, 4]);
  s = record(s, { won: false, daily: null });
  assert.deepEqual([s.played, s.wins, s.streak, s.bestStreak, s.dailyStreak], [4, 3, 0, 3, 2]);
  assert.equal(currentDailyStreak(s, '2027-01-02'), 2);
  assert.equal(currentDailyStreak(s, '2027-01-03'), 0);
  assert.equal(record(s, { won: true, daily: '2027-01-05' }).dailyStreak, 1);
});

test('translations use the same placeholders', () => {
  const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const key of Object.keys(MESSAGES.en) as (keyof typeof MESSAGES.en)[]) {
    assert.deepEqual(holes(MESSAGES.fi[key]), holes(MESSAGES.en[key]), key);
  }
});
