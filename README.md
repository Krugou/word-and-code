# Word & Code · Sanatikkaat & Koodi

Two short deduction games in English and Finnish.

**Play: https://krugou.github.io/word-and-code/**

- **Word Ladder (Sanatikkaat):** change one letter at a time to turn the start word into the target. Each language has its own four-letter dictionary.
- **Codebreaker (Koodi):** deduce a hidden sequence of 4 symbols (6 kinds, 8 attempts) or 5 symbols (8 kinds, 10 attempts).

Both have a daily puzzle shared by everyone, unlimited random puzzles, hints, statistics and full keyboard play. Progress and statistics stay in the browser.

## Development

Needs Node 22.18 or newer.

```sh
npm install
npm run dev
npm test
npm run build
```

Pushes to `main` deploy to GitHub Pages.

## Word lists

- **Finnish** (`src/words/fi.ts`): derived from *Nykysuomen sanalista*, version 1, © Kotimaisten kielten tutkimuskeskus (Kotus) 2006, under the [GNU LGPL](https://www.gnu.org/licenses/lgpl.html). Reduced to four-letter base forms and split by hand into familiar and rare words.
- **English** (`src/words/en.ts`): familiar words curated by hand. The rarer accepted words come from [an-array-of-english-words](https://github.com/words/an-array-of-english-words) (MIT).
