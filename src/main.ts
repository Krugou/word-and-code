import './style.css';
import { play } from './audio.ts';
import { CODE_RULES, MAX_CODE_HINTS, makeCode, score, type CodeLength } from './code.ts';
import { MESSAGES, translate, type Key, type Lang, type Params } from './i18n.ts';
import { buildDictionary, checkMove, differences, makeLadder, route, type Dictionary, type Ladder } from './ladder.ts';
import { currentDailyStreak, dateKey, emptyStats, record, type ModeStats } from './stats.ts';
import { load, save } from './storage.ts';
import * as en from './words/en.ts';
import * as fi from './words/fi.ts';

type Mode = 'ladder' | 'code';
type Source = 'daily' | 'random';

/** One puzzle in progress. Everything else is derived from its seed. */
interface Slot {
  /** The local date for a daily puzzle, random text otherwise. */
  seed: string;
  status: 'playing' | 'won' | 'lost';
  /** Ladder: words climbed after the start. Code: guesses made. */
  moves: string[];
  hints: number;
  /** Code only: positions revealed by hints. */
  revealed: number[];
  /** Set by the first move or hint. From then on, leaving the puzzle counts as a loss. */
  started: boolean;
}

interface Settings {
  lang: Lang;
  mode: Mode;
  source: Source;
  length: CodeLength;
  muted: boolean;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const app = $('app');
const board = $('board');
const message = $('message');
const resultBox = $('result');
const pad = $('pad');
const dialog = $<HTMLDialogElement>('dialog');
const nextButton = $<HTMLButtonElement>('next');
const undoButton = $<HTMLButtonElement>('undo');
const hintButton = $<HTMLButtonElement>('hint');

const saved = load<Partial<Settings>>('settings') ?? {};
const settings: Settings = {
  lang: saved.lang === 'en' || saved.lang === 'fi' ? saved.lang : navigator.language.toLowerCase().startsWith('fi') ? 'fi' : 'en',
  mode: saved.mode === 'code' ? 'code' : 'ladder',
  source: saved.source === 'random' ? 'random' : 'daily',
  length: saved.length === 5 ? 5 : 4,
  muted: saved.muted === true,
};

const t = (key: Key, params?: Params) => translate(settings.lang, key, params);
const upper = (word: string) => word.toLocaleUpperCase(settings.lang);
const today = () => dateKey(new Date());
const sound = (name: Parameters<typeof play>[0]) => {
  if (!settings.muted) play(name);
};

const dictionaries: Partial<Record<Lang, Dictionary>> = {};
const dictionary = () => {
  const words = settings.lang === 'fi' ? fi : en;
  return (dictionaries[settings.lang] ??= buildDictionary(words.COMMON, words.EXTRA));
};

// ---------------------------------------------------------------- state

let slot: Slot;
let ladder: Ladder;
let secret = '';
let draft: string[] = [];
let cursor = 0;
let hintedWord: { word: string; shown: boolean } | null = null;
let note: { key: Key; params?: Params; tone: '' | 'error' | 'hint' } = { key: 'tipLadder', tone: '' };
let confirming = 0;
let finishedAt = 0;

const isLadder = () => settings.mode === 'ladder';
const variant = () => (isLadder() ? settings.lang : String(settings.length));
const slotKey = () => `slot:${settings.mode}:${variant()}:${settings.source}`;
const path = () => [ladder.start, ...slot.moves];
const say = (key: Key, tone: typeof note.tone = '', params?: Params) => {
  note = { key, tone, ...(params && { params }) };
};

const newSlot = (): Slot => ({
  seed: settings.source === 'daily' ? today() : crypto.getRandomValues(new Uint32Array(2)).join('-'),
  status: 'playing', moves: [], hints: 0, revealed: [], started: false,
});

function buildPuzzle(): void {
  const seed = `${settings.mode}:${variant()}:${slot.seed}`;
  if (isLadder()) ladder = makeLadder(dictionary(), seed);
  else secret = makeCode(settings.length, seed);
}

/** Saved progress is only trusted if it could have been played. */
function plausible(s: Slot): boolean {
  if (!['playing', 'won', 'lost'].includes(s.status) || !Array.isArray(s.moves) || !Array.isArray(s.revealed)) return false;
  if (isLadder()) {
    const walked = [ladder.start];
    for (const word of s.moves) {
      if (checkMove(dictionary(), walked, word) !== 'ok') return false;
      walked.push(word);
    }
    return (walked.at(-1) === ladder.target) === (s.status === 'won');
  }
  const { attempts, symbols } = CODE_RULES[settings.length];
  const shape = new RegExp(`^[1-${symbols}]{${settings.length}}$`);
  return s.moves.length <= attempts && s.moves.every((g) => shape.test(g)) && (s.moves.at(-1) === secret) === (s.status === 'won');
}

function openSlot(fresh = false): void {
  const stored = fresh ? null : load<Slot>(slotKey());
  const usable = stored && typeof stored.seed === 'string' && (settings.source === 'random' || stored.seed === today());
  slot = usable ? stored : newSlot();
  buildPuzzle();
  if (usable && !plausible(slot)) {
    slot = newSlot();
    buildPuzzle();
  }
  save(slotKey(), slot);
  say(isLadder() ? 'tipLadder' : 'tipCode');
  resetDraft();
  stopConfirming();
  render();
}

function resetDraft(): void {
  hintedWord = null;
  if (isLadder()) {
    draft = [...path().at(-1)!];
    cursor = 0;
  } else {
    draft = [...secret].map((symbol, i) => (slot.revealed.includes(i) ? symbol : ''));
    cursor = Math.max(0, draft.indexOf(''));
  }
}

function changeSettings(change: Partial<Settings>): void {
  Object.assign(settings, change);
  save('settings', settings);
}

const readStats = (mode: Mode): ModeStats => ({ ...emptyStats(), ...load<ModeStats>(`stats:${mode}`) });

function finish(won: boolean): void {
  slot.status = won ? 'won' : 'lost';
  slot.started = true;
  finishedAt = Date.now();
  const result = { won, daily: settings.source === 'daily' ? slot.seed : null };
  save(`stats:${settings.mode}`, record(readStats(settings.mode), isLadder()
    ? { ...result, atPar: slot.moves.length <= ladder.par }
    : { ...result, guesses: slot.moves.length }));
  sound(won ? 'win' : 'lose');
}

// ---------------------------------------------------------------- actions

function submit(): void {
  const word = draft.join('');
  if (isLadder()) {
    const check = checkMove(dictionary(), path(), word);
    if (check !== 'ok') {
      const errors = { same: 'errSame', oneLetter: 'errOneLetter', repeat: 'errRepeat', unknown: 'errUnknown' } as const;
      return reject(errors[check], { word: upper(word) });
    }
  } else if (draft.includes('')) {
    return reject('errIncomplete');
  }

  slot.moves.push(word);
  slot.started = true;
  if (isLadder()) {
    say('tipLadder');
    if (word === ladder.target) finish(true);
    else sound('step');
  } else {
    say('feedback', '', score(secret, word));
    if (word === secret) finish(true);
    else if (slot.moves.length >= CODE_RULES[settings.length].attempts) finish(false);
    else sound('step');
  }
  save(slotKey(), slot);
  resetDraft();
  render(true);
}

function reject(key: Key, params?: Params): void {
  say(key, 'error', params);
  sound('error');
  render();
  const row = board.querySelector('.draft');
  row?.classList.add('shake');
}

function undo(): void {
  if (!isLadder() || slot.status !== 'playing') return;
  if (!slot.moves.length) return reject('errNoUndo');
  slot.moves.pop();
  save(slotKey(), slot);
  say('tipLadder');
  resetDraft();
  sound('key');
  render();
}

function hint(): void {
  if (slot.status !== 'playing') return;
  if (isLadder()) {
    const current = path().at(-1)!;
    if (!hintedWord) {
      const way = route(dictionary(), path(), ladder.target);
      if (!way) return reject('hintDeadEnd');
      hintedWord = { word: way[1]!, shown: false };
      slot.hints++;
      draft = [...current];
      cursor = differences(current, hintedWord.word)[0]!;
      say('hintPlace', 'hint', { n: cursor + 1 });
    } else {
      if (!hintedWord.shown) slot.hints++;
      hintedWord.shown = true;
      draft = [...hintedWord.word];
      cursor = differences(current, hintedWord.word)[0]!;
      say('hintWord', 'hint', { word: upper(hintedWord.word) });
    }
  } else {
    if (slot.revealed.length >= MAX_CODE_HINTS) return reject('hintNone');
    const lastGuess = slot.moves.at(-1);
    const hidden = [...secret].map((_, i) => i).filter((i) => !slot.revealed.includes(i));
    // Prefer a place the latest guess got wrong: that tells the player more.
    const place = hidden.find((i) => lastGuess?.[i] !== secret[i]) ?? hidden[0]!;
    slot.revealed.push(place);
    slot.hints++;
    draft[place] = secret[place]!;
    if (draft.includes('')) cursor = draft.indexOf('');
    say('hintSymbol', 'hint', { n: place + 1, symbol: secret[place]! });
  }
  slot.started = true;
  save(slotKey(), slot);
  sound('hint');
  render();
}

function stopConfirming(): void {
  clearTimeout(confirming);
  confirming = 0;
}

/** New puzzle while nothing is at stake; otherwise give up, after a second press. */
function next(): void {
  if (slot.status !== 'playing') return playRandom();
  if (!slot.started && settings.source === 'random') return openSlot(true);
  if (!confirming) {
    confirming = window.setTimeout(() => {
      stopConfirming();
      render();
    }, 4000);
    return render();
  }
  stopConfirming();
  finish(false);
  save(slotKey(), slot);
  render();
}

function playRandom(): void {
  const wasRandom = settings.source === 'random';
  changeSettings({ source: 'random' });
  // Coming from the daily puzzle, resume a random one already under way.
  openSlot(wasRandom || load<Slot>(slotKey())?.status !== 'playing');
}

function press(key: string): void {
  if (key === 'Enter') {
    if (slot.status === 'playing') submit();
    else if (Date.now() - finishedAt > 700) playRandom();
    return;
  }
  if (slot.status !== 'playing') return;
  const size = draft.length;
  const original = isLadder() ? path().at(-1)! : '';
  const blank = (i: number) => original[i] ?? '';

  if (key === 'ArrowLeft') cursor = (cursor + size - 1) % size;
  else if (key === 'ArrowRight') cursor = (cursor + 1) % size;
  else if (key === 'Backspace' || key === 'Delete') {
    if (key === 'Backspace' && draft[cursor] === blank(cursor)) cursor = (cursor + size - 1) % size;
    draft[cursor] = blank(cursor);
  } else {
    const value = key.toLowerCase();
    const allowed = isLadder() ? /^[a-zåäö]$/ : new RegExp(`^[1-${CODE_RULES[settings.length].symbols}]$`);
    if (!allowed.test(value)) return;
    draft[cursor] = value;
    if (isLadder()) cursor = (cursor + 1) % size;
    else {
      const empty = [...draft.keys()].map((i) => (cursor + 1 + i) % size).find((i) => draft[i] === '');
      if (empty !== undefined) cursor = empty;
    }
    sound('key');
  }
  if (note.tone === 'error') say(isLadder() ? 'tipLadder' : 'tipCode');
  render();
}

// ---------------------------------------------------------------- rendering

const SHAPES = [
  '<circle cx="12" cy="12" r="9"/>',
  '<rect x="4" y="4" width="16" height="16" rx="1.5"/>',
  '<path d="M12 3l10 18H2z"/>',
  '<path d="M12 1.5L21 12l-9 10.5L3 12z"/>',
  '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  '<path d="M12 1.5l3.1 6.9 7.4.8-5.5 5 1.5 7.4L12 17.9l-6.5 3.7L7 14.2l-5.5-5 7.4-.8z"/>',
  '<path d="M16 2.8A9.6 9.6 0 1 0 16 21.2 11 11 0 0 1 16 2.8z"/>',
  '<path d="M3 4h18v4.5H3zM3 15.5h18V20H3z"/>',
];
const symbolSvg = (digit: string) =>
  `<svg class="symbol s${digit}" viewBox="0 0 24 24" aria-hidden="true">${SHAPES[Number(digit) - 1]}</svg>`;

const row = (className: string, label: string, cells: string) =>
  `<li class="${className}" aria-label="${label}">${cells}</li>`;

function ladderHtml(fresh: boolean): string {
  const words = path();
  const won = slot.status === 'won';
  const cells = (word: string, before?: string) =>
    [...word].map((c, i) => `<span class="cell${before && before[i] !== c ? ' changed' : ''}" aria-hidden="true">${c}</span>`).join('');
  const rows: string[] = [];

  // The climb stands on the ground: free space stays above it.
  if (won) rows.push('<li class="gap" aria-hidden="true"></li>');
  rows.push(row(`rung target${won ? ` reached${fresh ? ' fresh' : ''}` : ''}`, t('rowTarget', { word: ladder.target }), cells(ladder.target)));
  if (slot.status === 'playing') {
    rows.push('<li class="gap" aria-hidden="true"></li>');
    const current = words.at(-1)!;
    rows.push(row('rung draft', t('rowDraft', { word: draft.join('') }), draft.map((c, i) =>
      `<button tabindex="-1" aria-hidden="true" data-place="${i}" class="cell${c !== current[i] ? ' changed' : ''}${i === cursor ? ' cursor' : ''}">${c}</button>`).join('')));
  } else if (slot.status === 'lost') {
    rows.push('<li class="gap" aria-hidden="true"></li>');
  }
  const climbed = won ? words.slice(0, -1) : words;
  for (let i = climbed.length - 1; i >= 0; i--) {
    const word = climbed[i]!;
    const latest = fresh && !won && i === climbed.length - 1;
    rows.push(row(`rung step${latest ? ' fresh' : ''}`, i ? t('rowStep', { n: i, word }) : t('rowStart', { word }), cells(word, words[i - 1])));
  }
  return `<div class="ladder"><ol class="rungs">${rows.join('')}</ol></div>`;
}

function codeHtml(fresh: boolean): string {
  const { attempts } = CODE_RULES[settings.length];
  const rows: string[] = [];
  for (let n = 1; n <= attempts; n++) {
    const guess = slot.moves[n - 1];
    const active = slot.status === 'playing' && n === slot.moves.length + 1;
    const number = `<span class="number" aria-hidden="true">${n}</span>`;
    let cells = '<span class="cell"></span>'.repeat(settings.length);
    let label = t('rowEmpty', { n });
    let pegs = '';
    let state = '';
    if (guess) {
      const { hits, partials } = score(secret, guess);
      state = ` done${fresh && n === slot.moves.length ? ' fresh' : ''}`;
      label = t('rowGuess', { n, code: [...guess].join(' '), feedback: t('feedback', { hits, partials }) });
      cells = [...guess].map((d) => `<span class="cell">${symbolSvg(d)}</span>`).join('');
      pegs = Array.from({ length: settings.length }, (_, i) =>
        `<i class="peg${i < hits ? ' hit' : i < hits + partials ? ' partial' : ''}"></i>`).join('');
    } else if (active) {
      state = ' draft';
      label = t('rowDraftCode', { n, code: draft.map((d) => d || '–').join(' ') });
      cells = draft.map((d, i) =>
        `<button tabindex="-1" aria-hidden="true" data-place="${i}" class="cell${i === cursor ? ' cursor' : ''}${slot.revealed.includes(i) ? ' known' : ''}">${d && symbolSvg(d)}</button>`).join('');
    }
    rows.push(row(`code${state}`, label, `${number}${cells}<span class="pegs" aria-hidden="true">${pegs}</span>`));
  }
  return `<ol class="codes" style="--rows:${attempts};--length:${settings.length}">${rows.join('')}</ol>`;
}

function resultHtml(): string {
  const won = slot.status === 'won';
  const n = slot.moves.length;
  let title: string;
  let details: string;
  if (isLadder()) {
    title = t(!won ? 'loseLadder' : n < ladder.par ? 'winUnder' : n === ladder.par ? 'winPar' : 'win');
    details = `<p>${t('resultLadder', { n, par: ladder.par, hints: slot.hints })}</p>`;
    if (!won) {
      const way = route(dictionary(), [ladder.start], ladder.target)!;
      details += `<p>${t('resultRoute', { route: way.map(upper).join(' → ') })}</p>`;
    }
  } else {
    title = t(won ? 'winCode' : 'loseCode');
    details = `<p>${t('resultCode', { n, hints: slot.hints })}</p>`;
    if (!won) details += `<p>${t('resultSecret', { code: [...secret].join(' ') })}</p><div class="answer">${[...secret].map(symbolSvg).join('')}</div>`;
  }
  const daily = settings.source === 'daily';
  return `<h3>${title}</h3>${details}${daily ? `<p>${t('nextDaily')}</p>` : ''}
    <button id="again" class="primary">${t(daily ? 'playRandom' : 'newPuzzle')}</button>`;
}

let padShown = '';
function renderPad(): void {
  const wanted = `${settings.lang}:${isLadder() ? 'letters' : settings.length}`;
  if (wanted === padShown) return;
  padShown = wanted;
  pad.className = isLadder() ? 'pad letters' : 'pad';
  pad.setAttribute('aria-label', t(isLadder() ? 'keyboard' : 'palette'));
  const erase = `<button class="wide" data-key="Backspace">${t('erase')}</button>`;
  const enter = `<button class="wide" data-key="Enter">${t('enter')}</button>`;
  if (isLadder()) {
    const extra = settings.lang === 'fi' ? 'öä' : '';
    const keys = (letters: string) => [...letters].map((c) => `<button data-key="${c}">${c}</button>`).join('');
    pad.innerHTML = `<div class="row">${keys('qwertyuiop')}</div><div class="row">${keys(`asdfghjkl${extra}`)}</div>
      <div class="row">${enter}${keys('zxcvbnm')}${erase}</div>`;
  } else {
    const swatches = Array.from({ length: CODE_RULES[settings.length].symbols }, (_, i) => String(i + 1))
      .map((d) => `<button class="swatch" data-key="${d}" aria-label="${t('symbol', { n: d })}">${symbolSvg(d)}<small>${d}</small></button>`).join('');
    pad.innerHTML = `<div class="row">${swatches}</div><div class="row">${erase}${enter}</div>`;
  }
}

function render(fresh = false): void {
  const playing = slot.status === 'playing';
  app.dataset.mode = settings.mode;

  for (const name of ['mode', 'source', 'length'] as const) {
    for (const button of document.querySelectorAll<HTMLElement>(`[data-${name}]`)) {
      if (button !== app) button.setAttribute('aria-pressed', String(button.dataset[name] === String(settings[name])));
    }
  }
  document.querySelector<HTMLElement>('.lengths')!.hidden = isLadder();
  $('legend').hidden = isLadder();

  const bold = (word: string) => `<b>${upper(word)}</b>`;
  $('goal').innerHTML = isLadder()
    ? t('goal', { start: bold(ladder.start), target: bold(ladder.target) })
    : t('goalCode', { n: settings.length });
  const fact = (key: Key, value: string | number) => `<div><dt>${t(key)}</dt><dd>${value}</dd></div>`;
  const { attempts } = CODE_RULES[settings.length];
  $('facts').innerHTML = isLadder()
    ? fact('steps', slot.moves.length) + fact('par', ladder.par) + fact('hints', slot.hints)
    : fact('attempt', `${Math.min(slot.moves.length + (playing ? 1 : 0), attempts)}/${attempts}`) + fact('hints', `${slot.hints}/${MAX_CODE_HINTS}`);

  const scroll = board.querySelector('.ladder')?.scrollTop ?? 0;
  board.innerHTML = isLadder() ? ladderHtml(fresh) : codeHtml(fresh);
  const scroller = board.querySelector('.ladder');
  if (scroller && !fresh) scroller.scrollTop = scroll;
  // Start at the latest attempt on short screens, where the code board scrolls.
  board.querySelector('.code.draft')?.scrollIntoView({ block: 'nearest' });

  message.textContent = playing ? t(note.key, note.params) : '';
  message.className = note.tone;
  message.hidden = !playing;
  resultBox.hidden = playing;
  resultBox.innerHTML = playing ? '' : resultHtml();
  renderPad();
  pad.hidden = !playing;
  undoButton.parentElement!.hidden = !playing;
  undoButton.hidden = !isLadder();
  undoButton.disabled = !slot.moves.length;
  hintButton.disabled = !isLadder() && slot.revealed.length >= MAX_CODE_HINTS;
  nextButton.textContent = t(confirming ? 'giveUpConfirm' : slot.started || settings.source === 'daily' ? 'giveUp' : 'newPuzzle');
  nextButton.classList.toggle('confirm', confirming !== 0);
}

/** Text that only changes with the language or the mute state. */
function renderChrome(): void {
  document.documentElement.lang = settings.lang;
  document.title = t('title');
  document.querySelector<HTMLMetaElement>('meta[name=description]')!.content = t('description');
  for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = t(el.dataset.t as Key);
  const label = (el: HTMLElement, text: string) => {
    el.setAttribute('aria-label', text);
    if (el.tagName === 'BUTTON') el.title = text;
  };
  for (const el of document.querySelectorAll<HTMLElement>('[data-label]')) label(el, t(el.dataset.label as Key));
  for (const button of document.querySelectorAll<HTMLElement>('button[data-length]')) label(button, t(button.dataset.length === '4' ? 'length4' : 'length5'));
  for (const el of document.querySelectorAll<HTMLElement>('[data-lang]')) el.classList.toggle('current', el.dataset.lang === settings.lang);
  label($('lang'), t('switchLang'));
  label($('mute'), t(settings.muted ? 'unmute' : 'mute'));
  $('mute').classList.toggle('muted', settings.muted);
}

// ---------------------------------------------------------------- dialogs

function showDialog(title: Key, html: string): void {
  $('dialog-title').textContent = t(title);
  $('dialog-body').innerHTML = html;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function showRules(): void {
  const p = (...keys: Key[]) => keys.map((k) => `<p>${t(k)}</p>`).join('');
  const ladderPart = `<h3>${t('modeLadder')}</h3>${p('rulesLadder1', 'rulesLadder2', 'rulesLadder3')}`;
  const codePart = `<h3>${t('modeCode')}</h3>${p('rulesCode1', 'rulesCode2', 'rulesCode3')}`;
  const names = ['keyType', 'keyArrows', 'keyEnter', 'keyBack', 'keyUndo', 'keyHint', 'keyRules'] as const;
  const keys = names.map((k) => `<tr><th scope="row">${t(k)}</th><td>${t(`${k}Do`)}</td></tr>`).join('');
  const source = MESSAGES[settings.lang].wordSource;
  showDialog('rules', `${isLadder() ? ladderPart + codePart : codePart + ladderPart}<h3>${t('daily')}</h3>${p('rulesDaily')}
    <h3>${t('keys')}</h3><table class="keys"><tbody>${keys}</tbody></table>${source && `<p class="note">${source}</p>`}`);
}

function showStats(): void {
  const l = readStats('ladder');
  const c = readStats('code');
  const rate = (s: ModeStats) => (s.played ? `${Math.round((100 * s.wins) / s.played)} %` : '–');
  const line = (key: Key, a: string | number, b: string | number) => `<tr><th scope="row">${t(key)}</th><td>${a}</td><td>${b}</td></tr>`;
  showDialog('stats', `<table class="numbers"><thead><tr><th></th><th scope="col">${t('modeLadder')}</th><th scope="col">${t('modeCode')}</th></tr></thead><tbody>
    ${line('statPlayed', l.played, c.played)}${line('statWins', l.wins, c.wins)}${line('statRate', rate(l), rate(c))}
    ${line('statStreak', l.streak, c.streak)}${line('statBest', l.bestStreak, c.bestStreak)}
    ${line('statDaily', currentDailyStreak(l, today()), currentDailyStreak(c, today()))}
    ${line('statPar', l.parWins, '–')}${line('statFewest', '–', c.fewest || '–')}
    </tbody></table><p class="note">${t('statNote')}</p>
    <button type="button" id="reset-scores" class="reset-scores">${t('resetScores')}</button>`);
}

// ---------------------------------------------------------------- input

document.addEventListener('click', (event) => {
  const button = (event.target as Element).closest('button');
  if (event.target === dialog) dialog.close();
  if (!button) return;
  // After a mouse or touch click, let go of focus so that Enter plays instead of re-clicking.
  if (event.detail > 0) button.blur();
  if (button.id === 'reset-scores') {
    if (!confirm(t('resetConfirm'))) return;
    for (const m of ['ladder', 'code']) save(`stats:${m}`, emptyStats());
    showStats();
    return;
  }
  const { mode, source, length, key, place } = button.dataset;
  if (mode) {
    changeSettings({ mode: mode as Mode });
    openSlot();
  } else if (source) {
    changeSettings({ source: source as Source });
    openSlot();
  } else if (length) {
    changeSettings({ length: Number(length) as CodeLength });
    openSlot();
  } else if (key) press(key);
  else if (place) {
    cursor = Number(place);
    render();
  }
});
$('lang').addEventListener('click', () => {
  changeSettings({ lang: settings.lang === 'fi' ? 'en' : 'fi' });
  renderChrome();
  // Ladders belong to a language; a code carries over as it is, unfinished row included.
  if (isLadder()) openSlot();
  else render();
});
$('mute').addEventListener('click', () => {
  changeSettings({ muted: !settings.muted });
  renderChrome();
  sound('key');
});
$('rules').addEventListener('click', showRules);
$('stats').addEventListener('click', showStats);
$('dialog-close').addEventListener('click', () => dialog.close());
undoButton.addEventListener('click', undo);
hintButton.addEventListener('click', hint);
nextButton.addEventListener('click', next);
resultBox.addEventListener('click', (event) => {
  if ((event.target as Element).id === 'again') playRandom();
});

document.addEventListener('keydown', (event) => {
  if (dialog.open) return;
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    return undo();
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === '?') return showRules();
  if (event.key === '!') return hint();
  // A button reached with Tab keeps its own Enter key.
  if (event.key === 'Enter' && (event.repeat || (event.target as Element).closest('button'))) return;
  if (event.key === 'Backspace' || event.key.startsWith('Arrow')) event.preventDefault();
  press(event.key);
});

// A tab left open overnight moves on to the new daily puzzle.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && settings.source === 'daily' && slot.seed !== today()) openSlot();
});

renderChrome();
openSlot();
