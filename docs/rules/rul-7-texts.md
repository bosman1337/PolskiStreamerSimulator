# RUL-7 — Texts

Part of [13-rules.md](../13-rules.md). This is task RUL-7 of `11-backlog.md`. It
covers:
- filling placeholders, with the same nickname across one situation and the gender
  forms;
- the nickname generator, which never gives the player's own nickname to a side
  character;
- masking for streamer-friendly mode: whole words in running text, anywhere inside
  nicknames, and stems.

Sources:
- `04-events.md`: placeholders, Polish grammar, the nickname generator;
- `10-admin-panel.md`: placeholders in the panel, chat messages, streamer-friendly
  mode;
- `08-tech.md`: streamer-friendly mode in the API;
- `05-career.md`: the player's nickname;
- the mockups: nicknames such as `Szalony_Kabanos` and `Wąsaty_Dzik77`;
- `@pss/shared`: `NicknamePhrase`, `MaskedWord`, `Gender`, `OtherSettings`,
  `STREAMER_MODE_HEADER`.

## Rules (decided)

Placeholders (`04`, `10`):

1. The placeholders are these:

   | Placeholder | Filled with |
   |-------------|-------------|
   | `{{nazwa}}` | A generated nickname |
   | `{{nazwa2}}`, `{{nazwa3}}` | Further nicknames, different from the others |
   | `{{gracz}}` | The player's nickname |
   | `{{gracz:male form\|female form}}` | One of the two forms, by the player's gender |

2. Placeholders work in situation texts, choice labels, outcome texts, and sponsor
   and status descriptions. Chat messages accept only the player's nickname.
3. A placeholder keeps the same nickname across the situation text, its choices and
   its outcomes.

The nickname generator (`04`, `05`):

4. A nickname is one beginning plus one ending from the phrase list. One nickname in
   four ends with a number from 1 to 99. The owner decided on 2026-12-12 that this is
   a fixed rule, not a setting.
5. One generator serves three uses:
   - the player's nickname field;
   - side characters;
   - viewer names in chat.
6. A side character never gets the player's own nickname.
7. Nicknames have a shortest and a longest length (`OtherSettings`: 3 and 20).

Streamer-friendly mode (`10`, `08`):

8. Each request says whether the mode is on, with the header `x-streamer-mode: 1`.
   When it is on, every text the API returns is masked.
9. A masked word keeps its first letter, and the rest becomes asterisks (`k****`).
10. In running text, matching ignores case and takes whole words. An entry marked
    as a stem also covers the inflected forms.
11. In nicknames, a listed word is matched anywhere inside, and the whole nickname
    is masked. This covers generated nicknames, nicknames typed for a career or the
    ranking, and viewer names.

## Architect's calls

These fill gaps in the documents.
- The owner raised no objection to call 7, the masking details, on 2026-12-12.
- The other calls were reported to the owner through chief-of-staff with this
  specification.

1. The generator joins the beginning and the ending with an underscore, and puts
   the number right after them, as the mockups do: `Szalony_Kabanos`,
   `Wąsaty_Dzik77`.
2. "One in four" is a chance of 25%. It takes one draw,
   `random.int(1, 100) <= 25`, and then `random.int(1, 99)` for the number.
3. Every generated nickname must:
   - fit the length limits;
   - not be the player's nickname;
   - differ from the other names of the same cast.

   Comparisons ignore case. A candidate that breaks a condition is drawn again, up
   to 20 times. After that the phrase list is too small, and the function throws a
   `ContentError` (call 9).
4. When the mode is on, the suggestion for the player's own nickname field avoids
   listed words: a candidate that holds one is drawn again. Otherwise a streamer
   would be offered a masked nickname.

   Side characters are masked when they are shown instead. Their names are kept
   with the step, and the mode may change between requests.
5. Every `{{…}}` in a text must be one of the placeholders; anything else is a
   `ContentError`. The editors insert placeholders as blocks that cannot be misspelled
   (`10`), so this would be a content bug. A gender form may be empty:
   `Był{{gracz:eś|aś}}`.
6. A situation's names (its cast) are drawn once, when the situation is drawn:
   - only for the placeholders its texts use;
   - in the order `nazwa`, `nazwa2`, `nazwa3`.

   The caller keeps the cast with the pending step, so the outcome uses the same
   names (CAR-2). A sponsor offer gets its own cast in the same way.
7. Masking:
   - In running text, a word is a run of letters and digits; anything else
     separates words.
   - Comparisons ignore case, Polish letters included.
   - A stem matches a word that starts with it, and the whole word is masked.
   - In a nickname, any entry, a stem or not, is matched anywhere.
   - The mask keeps the first character and puts one asterisk for each other
     character.
   - A character is a Unicode code point (`[...text]`), not a UTF-16 unit or a
     byte. This holds for every length in this specification. Polish letters are
     one code point each, but an emoji may be two UTF-16 units.
   - Text from outside (a typed nickname, a ranking nick, content saved in the
     panel) is normalized to NFC when the API receives it. A Polish letter typed
     as a letter and a combining mark then becomes one code point, so lengths and
     masking treat it like any other.
8. Nicknames are masked before they are put into a text. Then the whole text is
   masked word by word. A name masked as a whole leaves nothing for the second
   pass. A name that passed the nickname rule has no listed word in any of its
   parts.
9. Content that cannot give what a function needs is a fault of the content, not
   of the code. The function throws a `ContentError`, a subclass of `Error`
   (`content-error.ts`). The cases are:
   - an unknown placeholder (call 5);
   - a placeholder with no name in the cast;
   - no beginnings or no endings, or 20 rejected candidates (call 3).

   An admin fixes such content in the panel, without a release, so the API answers
   503 `service_unavailable`. It also logs a warning that names the content, such as
   `situation <id>: unknown placeholder {{nazwa4}}`. The message may quote the
   content, never data of a player. Any other error is a bug and stays a 500.
   Decided in the review of CAR-2 on 2026-12-12.
10. A held status keeps its own cast, so its description names the same people on
    every view (rule 2). When a step grants a status (CAR-3), the status's cast is:
    - the cast of that step, the situation's or the sponsor offer's;
    - plus a name for each placeholder of the status description that this cast
      lacks, drawn by `drawCast` with the step's cast as its start.

    A status granted in the duel therefore calls the rival by the name the duel
    used. The API keeps the cast in `career_statuses.cast_names`. Decided in the
    review of CAR-2 on 2026-12-12.

    The description is read as it is now, so it may name someone the kept cast
    lacks: an admin may add `{{nazwa2}}` to it after the status was granted (ADM-3).
    That is valid content, not a fault of call 9. When the description is shown, the
    missing names are drawn:
    - by `drawCast`, with the kept cast as its start, so the kept names never change;
    - with a random source seeded from the career and the status (the API uses a hash
      of the two ids), and with the phrases in a fixed order: by text, then by id, the
      order in which the API reads them. Every view then draws the same names, as long
      as the phrases stay the same;
    - without the mode: masking comes after the draw, as for every side character
      (call 4), so the mode never changes who is named.

    The drawn names are not stored. After a change of the phrases they may differ.
    Decided in the review of QA-1 on 2026-12-13.

    The phrases may be unable to give a missing name: after 20 candidates, each the
    player's nickname, a name of the cast or out of the lengths (call 3). The view of a
    held status does not fail then:
    - the status is shown with its name and its effects, and an empty description
      (`StatusView.description` is `''`);
    - the log has one warning that names the status, never a name or a nickname;
    - nothing is stored, so the description comes back by itself once the phrases, the
      lengths or the description change.

    Only this view is spared. A draw for a grant, a situation or a sponsor offer is still
    a `ContentError` (call 9): those calls move the career and keep the names they draw,
    while the view only reads, and a read that fails would lock the player out of the
    career, an ended one included. Only the failed draw is spared, not any other fault
    of the description. Decided in the review of QA-5 on 2026-12-13.

## Functions

```ts
import type {
  Gender,
  MaskedWord,
  NicknamePhrase,
  OtherSettings,
} from '@pss/shared';
import type { Random } from './random.js';

/** The names a text can hold, in this order. */
export const CAST_NAMES = ['nazwa', 'nazwa2', 'nazwa3'] as const;
export type CastName = (typeof CAST_NAMES)[number];
/** The generated names of one situation, one sponsor offer or one held status. */
export type Cast = Partial<Record<CastName, string>>;

/** A fault of the content: the API answers 503 and logs it (call 9). */
export class ContentError extends Error {}

export interface TextContext {
  player: { nickname: string; gender: Gender };
  cast: Cast;
}

export type NicknameLimits = Pick<
  OtherSettings,
  'nicknameMinLength' | 'nicknameMaxLength'
>;

/** One nickname in four ends with a number from 1 to 99 (rule 4, call 2). */
export const NICKNAME_NUMBER_CHANCE_PERCENT = 25;
export const NICKNAME_NUMBER_MAX = 99;
/** Candidates drawn before the generator gives up (call 3). */
export const NICKNAME_ATTEMPTS = 20;

export function generateNickname(
  phrases: readonly NicknamePhrase[],
  exclude: readonly string[],
  limits: NicknameLimits,
  random: Random,
  avoidWords?: readonly MaskedWord[],
): string;

/** The cast names the texts use, in the order of CAST_NAMES. */
export function castNamesUsed(texts: readonly string[]): CastName[];

export function drawCast(
  texts: readonly string[],
  phrases: readonly NicknamePhrase[],
  playerNickname: string,
  limits: NicknameLimits,
  random: Random,
  start?: Cast,
): Cast;

/** Fills the placeholders; masks too when the list is given (the mode is on). */
export function fillText(
  template: string,
  context: TextContext,
  maskedWords: readonly MaskedWord[] | null,
): string;

export function maskText(text: string, words: readonly MaskedWord[]): string;

export function maskNickname(
  nickname: string,
  words: readonly MaskedWord[],
): string;
```

### `generateNickname`

1. The beginnings and the endings are the phrases of each kind, in the order given
   (the API sorts them by text, unique within a kind). When either list is empty,
   it throws a `ContentError` without a draw.
2. It draws at most `NICKNAME_ATTEMPTS` candidates. A candidate takes these draws:
   1. the beginning: `random.int(0, beginnings − 1)`;
   2. the ending: `random.int(0, endings − 1)`;
   3. the number: `random.int(1, 100) <= 25`;
   4. only if that hits, the number itself: `random.int(1, 99)`.

   The candidate is the beginning, `_`, the ending, then the number if there is
   one.
3. A candidate is rejected when any of these holds:
   - its length in code points (`[...candidate].length`) is outside the limits;
   - it equals one of `exclude`, ignoring case;
   - `avoidWords` is given, and `maskNickname` would mask the candidate.
4. It returns the first candidate that is not rejected. After 20 rejected
   candidates it throws a `ContentError`.

| Use | `exclude` | `avoidWords` |
|-----|-----------|--------------|
| The player's nickname field (`GET /api/nickname`, CAR-1) | None | The masked-word list when the mode is on (call 4) |
| Side characters (`drawCast`) | The player's nickname and the names drawn before | None |
| Viewer names in chat (CAR-6) | The player's nickname, and what [19-chat.md](../19-chat.md) adds | None |

### `castNamesUsed`

It returns the cast names that appear in any of the texts, in the order of
`CAST_NAMES`. On an unknown placeholder it throws a `ContentError`, as `fillText`
does.

### `drawCast`

1. It starts from `start`, by default `{}`, and keeps every name in it.
2. For each name returned by `castNamesUsed(texts)` that the cast does not have
   yet, in order, it calls `generateNickname(phrases, [playerNickname, …every name
   of the cast so far], limits, random)`.
3. It returns the cast: the names of `start`, including those the texts do not use,
   plus the drawn ones.

| Item | Its texts | `start` |
|------|-----------|---------|
| A situation | Its text, every choice label and every outcome text | None |
| A sponsor offer | The sponsor's description | None |
| A status, when a step grants it (call 10) | The status's description | The cast of the step that grants it |
| A held status, when its description is shown and names someone the kept cast lacks (call 10) | The status's description as it is now | The kept cast, with the random source seeded from the career and the status |

### `fillText`

1. Each `{{…}}` is replaced as follows. Text outside `{{…}}`, single braces
   included, stays as it is.

   | Placeholder | Replaced with |
   |-------------|---------------|
   | `{{nazwa}}`, `{{nazwa2}}`, `{{nazwa3}}` | The cast's name. It throws a `ContentError` when the cast has none |
   | `{{gracz}}` | The player's nickname |
   | `{{gracz:A\|B}}` | A for `male`, B for `female`. Either may be empty, and neither may hold `\|`, `{` or `}` |
   | Anything else | It throws a `ContentError` |

2. When `maskedWords` is not null, the mode is on:
   - the nicknames are masked with `maskNickname` before they are put in;
   - then the result is masked with `maskText`.

### `maskText`

- Each word is compared with each entry, ignoring case. A word is a run of letters
  and digits, `\p{L}` and `\p{N}`.
  - An entry that is not a stem matches a word equal to it.
  - A stem matches a word that starts with it.
- A matched word becomes its first character followed by one asterisk for each
  other character.
- Everything else stays as it is. An empty list changes nothing.

### `maskNickname`

When the nickname holds any entry anywhere, ignoring case, it becomes its first
character followed by one asterisk for each other character. Otherwise it stays as
it is.

### What the API masks, for orientation (CAR-6)

| Text | Function |
|------|----------|
| Situation texts, choice labels, outcome texts, sponsor and status descriptions | `fillText` with the list |
| Chat messages | `fillText` with an empty cast and the list |
| Sponsor and status names | `maskText` |
| The player's nickname, viewer names, generated nicknames, ranking nicks | `maskNickname` |

These functions make no draws. Only `generateNickname` draws, 3 or 4 times per
candidate, and through it `drawCast`.

## Edge cases

| Case | Result |
|------|--------|
| A text without placeholders | Unchanged |
| An unknown placeholder, such as `{{nazwa4}}` or `{{ gracz }}` | `ContentError` |
| `{{nazwa}}` with no name in the cast | `ContentError` |
| `{{nazwa:a\|b}}` | `ContentError`: only `{{gracz}}` has gender forms |
| An empty gender form | Allowed |
| A nickname exactly at a length limit | Allowed |
| A candidate equal to the player's nickname in a different letter case | Rejected |
| No beginnings or no endings | `ContentError`, with no draw |
| 20 rejected candidates | `ContentError` |
| A start cast that already has every name the texts use | Returned unchanged, with no draw |
| A listed word inside a longer word of running text, not a stem | Not masked: whole words only |
| A stem inside a word of running text, such as `odzik` for the stem `dzik` | Not masked |
| The same stem inside a nickname | The nickname is masked |
| An empty masked-word list | Nothing is masked |

## Test cases

### The phrases

The phrases are passed sorted by id:

| Id | Kind | Text |
|----|------|------|
| `b1` | beginning | Szalony |
| `b2` | beginning | Wąsaty |
| `b3` | beginning | Zgryźliwy |
| `e1` | ending | Kabanos |
| `e2` | ending | Dzik |
| `e3` | ending | Bóbr |

The limits are 3–20 unless a case says otherwise.

### `generateNickname`

| # | Other | Script | Result |
|---|-------|--------|--------|
| 1 | — | [0, 0, 26] | `Szalony_Kabanos`: 26 misses the number |
| 2 | — | [1, 1, 25, 77] | `Wąsaty_Dzik77` |
| 3 | — | [2, 2, 100] | `Zgryźliwy_Bóbr` |
| 4 | `exclude` `szalony_kabanos` | [0, 0, 26, 1, 1, 26] | `Wąsaty_Dzik`: the first candidate is the player's nickname |
| 5 | Longest 14 | [2, 0, 26, 0, 1, 26] | `Szalony_Dzik`: `Zgryźliwy_Kabanos` has 17 characters |
| 6 | Longest 14 | [2, 2, 26] | `Zgryźliwy_Bóbr`: exactly 14 |
| 7 | Longest 15 | [1, 0, 1, 99, 1, 0, 26] | `Wąsaty_Kabanos`: `Wąsaty_Kabanos99` has 16 |
| 8 | `avoidWords`: `dzik`, a stem | [1, 1, 26, 1, 0, 26] | `Wąsaty_Kabanos` |
| 9 | Only the phrases `A` and `B`; `exclude` `A_B` | [0, 0, 26] 20 times | `ContentError` |
| 10 | Only the phrases `A` and `B`; shortest 4 | [0, 0, 26] 20 times | `ContentError`: `A_B` has 3 characters |
| 11 | No beginnings | None | `ContentError` |

### `drawCast`

The texts of the duel, `T`:
- the text: `Streamer {{nazwa}} wyzywa cię na pojedynek.`
- a choice label: `Przyjmuję pojedynek`
- an outcome text: `{{nazwa}} przegrywa z {{gracz}}. {{nazwa2}} się śmieje.`

The player is `Szalony_Kabanos`. `castNamesUsed(T)` is `['nazwa', 'nazwa2']`.

| # | Texts | Script | Cast |
|---|-------|--------|------|
| 1 | `T` | [1, 1, 25, 77, 2, 2, 100] | `{ nazwa: 'Wąsaty_Dzik77', nazwa2: 'Zgryźliwy_Bóbr' }` |
| 2 | `T` | [1, 1, 25, 77, 1, 1, 25, 77, 0, 1, 26] | `{ nazwa: 'Wąsaty_Dzik77', nazwa2: 'Szalony_Dzik' }`: the repeated name is drawn again |
| 3 | `Bez imion.` | None | `{}` |
| 4 | `{{nazwa3}} dzwoni.` | [2, 2, 26] | `{ nazwa3: 'Zgryźliwy_Bóbr' }` |

With a start, as for a status (call 10). The start `S` is `{ nazwa: 'Wąsaty_Dzik77' }`:

| # | Texts | Script | Cast |
|---|-------|--------|------|
| 5 | `{{nazwa}} i {{nazwa2}} płaczą.` | [2, 2, 100] | `{ nazwa: 'Wąsaty_Dzik77', nazwa2: 'Zgryźliwy_Bóbr' }`: only `nazwa2` is drawn |
| 6 | `{{nazwa2}} dzwoni.` | [1, 1, 25, 77, 2, 2, 100] | `{ nazwa: 'Wąsaty_Dzik77', nazwa2: 'Zgryźliwy_Bóbr' }`: the name of the start is not given again, and it stays though the text does not use it |
| 7 | `{{nazwa}} płacze.` | None | `S`, unchanged |

### `fillText`, the mode off

The male player is `Szalony_Kabanos` and the female one is `Zgryźliwa_Wydra`.

The template `tpl` is `Streamer {{nazwa}} wyzywa cię na pojedynek. Jesteś
{{gracz:gotowy|gotowa}}, {{gracz}}?`, with the cast `{ nazwa: 'Wąsaty_Dzik77' }`.

| Template | Player | Result |
|----------|--------|--------|
| `tpl` | Male | `Streamer Wąsaty_Dzik77 wyzywa cię na pojedynek. Jesteś gotowy, Szalony_Kabanos?` |
| `tpl` | Female | `Streamer Wąsaty_Dzik77 wyzywa cię na pojedynek. Jesteś gotowa, Zgryźliwa_Wydra?` |
| `Był{{gracz:eś\|aś}} tam.` | Male | `Byłeś tam.` |
| `Był{{gracz:eś\|aś}} tam.` | Female | `Byłaś tam.` |
| `Zrobił{{gracz:\|a}} to.` | Male | `Zrobił to.` |
| `Zwykły tekst {z klamrą}.` | Male | Unchanged |
| `{{gracz}} gramy dalej`, a chat message | Male | `Szalony_Kabanos gramy dalej` |

Each of these throws a `ContentError` with the cast `{}`:
- `{{nazwa4}}`;
- `{{nazwa}} dzwoni`;
- `{{nazwa:a|b}}`;
- `{{gracz:a}}`;
- `{{ gracz }}`.

### Masking

The list uses harmless words on purpose:

| Word | Stem |
|------|------|
| `kabanos` | No |
| `dzik` | Yes |
| `żubr` | No |

`maskText`:

| Text | Result |
|------|--------|
| `Kabanos leży na stole.` | `K****** leży na stole.` |
| `KABANOS!` | `K******!` |
| `Kabanosy są tańsze.` | Unchanged: whole words only |
| `Dzik, dzika i dzikość, ale nie odzik.` | `D***, d**** i d******, ale nie odzik.` |
| `ŻUBR i żubr.` | `Ż*** i ż***.` |
| `kabanos2 i kabanos` | `kabanos2 i k******` |
| `Kabanos`, with an empty list | Unchanged |

`maskNickname`:

| Nickname | Result |
|----------|--------|
| `Wąsaty_Dzik77` | `W************` |
| `Szalony_Kabanos` | `S**************` |
| `Zgryźliwy_Bóbr` | Unchanged |
| `Superkabanos` | `S***********` |
| `Odzik` | `O****`: a stem counts anywhere inside a nickname |
| `Dzik😀` | `D****`: 5 code points, though it is 6 UTF-16 units |

`fillText` with the list, the mode on:

| Template | Player | Cast | Result |
|----------|--------|------|--------|
| `Streamer {{nazwa}} wyzywa {{gracz}} na pojedynek o kabanos.` | `Zgryźliwy_Bóbr`, male | `{ nazwa: 'Wąsaty_Dzik77' }` | `Streamer W************ wyzywa Zgryźliwy_Bóbr na pojedynek o k******.` |
| `Cześć {{gracz}}!` | `Szalony_Kabanos` | `{}` | `Cześć S**************!` |

With the mode off, the first template gives `Streamer Wąsaty_Dzik77 wyzywa
Zgryźliwy_Bóbr na pojedynek o kabanos.`

## Not in RUL-7

- Chat (CAR-6, decided in [../19-chat.md](../19-chat.md)), which uses `generateNickname` and `fillText`:
  - choosing messages by odklejka and moment;
  - how many messages each step shows;
  - their viewer names.
- Keeping the cast with the pending step: CAR-2.
- Keeping a held status's cast (`career_statuses.cast_names`) and granting the
  status: CAR-3. Call 10 says which names the cast holds.
- Answering a `ContentError` with 503 and logging it: the API (CAR-2).
- Reading the mode from the request and masking every response: CAR-6.
- The checks of a typed nickname, its length and characters: CAR-1. Its length
  should count code points, as the generator does, so that every nickname is
  measured the same way.
- The phrase editor's warning about listed words: ADM-3.
