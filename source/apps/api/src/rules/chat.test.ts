import {
  CHAT_LINES_PER_STEP,
  type ChatMessage,
  type ResultTier,
} from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { scriptedRandom } from '../../test/scripted-random.js';
import { LIMITS, PHRASES } from '../../test/text-fixtures.js';
import {
  chatCandidates,
  chatMoments,
  drawChat,
  type ChatOccasion,
} from './chat.js';

// docs/19-chat.md.

function message(
  id: string,
  options: Partial<Omit<ChatMessage, 'id'>> & {
    from?: number;
    to?: number;
  } = {},
): ChatMessage {
  return {
    id,
    text: options.text ?? `tekst ${id}`,
    odklejka: { from: options.from ?? 0, to: options.to ?? 100 },
    moment: options.moment ?? 'any',
  };
}

const SITUATION: ChatOccasion = { kind: 'situation' };
const outcome = (tier: ResultTier | null): ChatOccasion => ({
  kind: 'outcome',
  tier,
});

describe('chatMoments', () => {
  it.each([
    [SITUATION, ['any']],
    [outcome(null), ['any']],
    [outcome('success'), ['any', 'success']],
    [outcome('failure'), ['any', 'failure']],
    [outcome('criticalSuccess'), ['any', 'success', 'critical']],
    [outcome('criticalFailure'), ['any', 'failure', 'critical']],
  ] as const)('%j gives %j', (occasion, moments) => {
    expect(chatMoments(occasion)).toEqual(moments);
  });
});

describe('chatCandidates', () => {
  const pool = [
    message('any'),
    message('ok', { moment: 'success' }),
    message('bad', { moment: 'failure' }),
    message('crit', { moment: 'critical' }),
    message('low', { from: 0, to: 20 }),
    message('high', { from: 60, to: 100 }),
    message('exact', { from: 40, to: 40 }),
  ];
  const ids = (list: ChatMessage[]) => list.map((item) => item.id);

  it('takes the messages whose range holds the odklejka, both ends included', () => {
    expect(ids(chatCandidates(pool, 20, SITUATION))).toEqual(['any', 'low']);
    expect(ids(chatCandidates(pool, 21, SITUATION))).toEqual(['any']);
    expect(ids(chatCandidates(pool, 60, SITUATION))).toEqual(['any', 'high']);
    expect(ids(chatCandidates(pool, 40, SITUATION))).toEqual(['any', 'exact']);
    expect(ids(chatCandidates(pool, 0, SITUATION))).toEqual(['any', 'low']);
    expect(ids(chatCandidates(pool, 100, SITUATION))).toEqual(['any', 'high']);
  });

  it('shows a situation only the messages of any moment', () => {
    expect(ids(chatCandidates(pool, 50, SITUATION))).toEqual(['any']);
  });

  it.each([
    ['success', ['any', 'ok']],
    ['failure', ['any', 'bad']],
    ['criticalSuccess', ['any', 'ok', 'crit']],
    ['criticalFailure', ['any', 'bad', 'crit']],
  ] as const)('shows a %s result its own moments and any', (tier, expected) => {
    expect(ids(chatCandidates(pool, 50, outcome(tier)))).toEqual(expected);
  });

  it('shows a choice without a roll the messages of any moment', () => {
    expect(ids(chatCandidates(pool, 50, outcome(null)))).toEqual(['any']);
  });
});

describe('drawChat', () => {
  const pool = ['m0', 'm1', 'm2', 'm3', 'm4'].map((id) => message(id));

  function draw(
    messages: readonly ChatMessage[],
    script: number[],
    options: { taken?: string[]; phrases?: typeof PHRASES } = {},
    odklejka = 50,
    occasion: ChatOccasion = SITUATION,
  ) {
    const random = scriptedRandom(...script);
    const drawn = drawChat(
      messages,
      odklejka,
      occasion,
      options.phrases ?? PHRASES,
      options.taken ?? ['Gracz'],
      LIMITS,
      random,
    );
    random.assertDone();
    return { ...drawn, random };
  }

  it('draws at most as many lines as a step shows, each message once, in the order drawn', () => {
    expect(CHAT_LINES_PER_STEP).toBe(3);
    // The message among 5, its name (beginning, ending, no number); then among 4, among 3.
    const { lines, fault, random } = draw(pool, [
      1, 0, 0, 26, 0, 1, 1, 26, 1, 2, 2, 26,
    ]);

    expect(fault).toBeNull();
    expect(lines).toEqual([
      { author: 'Szalony_Kabanos', text: 'tekst m1' },
      { author: 'Wąsaty_Dzik', text: 'tekst m0' },
      { author: 'Zgryźliwy_Bóbr', text: 'tekst m3' },
    ]);
    expect(random.calls.map(([min, max]) => [min, max])).toEqual([
      [0, 4],
      [0, 2],
      [0, 2],
      [1, 100],
      [0, 3],
      [0, 2],
      [0, 2],
      [1, 100],
      [0, 2],
      [0, 2],
      [0, 2],
      [1, 100],
    ]);
  });

  it('draws as many lines as fit when there are fewer than a step shows', () => {
    const { lines, fault } = draw(
      [message('a'), message('b')],
      [1, 0, 0, 26, 0, 1, 1, 26],
    );

    expect(fault).toBeNull();
    expect(lines.map((line) => line.text)).toEqual(['tekst b', 'tekst a']);
  });

  it('draws nothing, and makes no draw, when no message fits', () => {
    // A message of the moment success does not fit a failure, and one far from the odklejka does
    // not fit a situation.
    const failure = draw(
      [message('s', { moment: 'success' })],
      [],
      {},
      50,
      outcome('failure'),
    );
    expect(failure.lines).toEqual([]);
    expect(failure.fault).toBeNull();
    expect(failure.random.calls).toEqual([]);

    expect(draw([message('far', { from: 80, to: 90 })], []).lines).toEqual([]);
    expect(draw([], []).lines).toEqual([]);
  });

  it('never gives a viewer a name that is taken: the player, the cast or an earlier line', () => {
    // Szalony_Kabanos is the player and Wąsaty_Dzik a side character, both ignoring case: the
    // first name is drawn again until Zgryźliwy_Bóbr. The second line's candidates are the name
    // of the first line (drawn again) and then Szalony_Dzik.
    const { lines } = draw(
      [message('a'), message('b')],
      [0, 0, 0, 26, 1, 1, 26, 2, 2, 26, 0, 2, 2, 26, 0, 1, 26],
      { taken: ['szalony_kabanos', 'WĄSATY_DZIK'] },
    );

    expect(lines.map((line) => line.author)).toEqual([
      'Zgryźliwy_Bóbr',
      'Szalony_Dzik',
    ]);
  });

  it('leaves the text a template, for the nickname to be filled in when it is read', () => {
    const { lines } = draw(
      [message('a', { text: 'Dasz radę, {{gracz}}!' })],
      [0, 0, 0, 26],
    );

    expect(lines[0]!.text).toBe('Dasz radę, {{gracz}}!');
  });

  it('accepts the forms of the nickname of the player', () => {
    const { lines, fault } = draw(
      [message('a', { text: '{{gracz}} {{gracz:poszedł|poszła}}' })],
      [0, 0, 0, 26],
    );

    expect(fault).toBeNull();
    expect(lines).toHaveLength(1);
  });

  it.each([
    ['a name of a side character', 'Patrz na {{nazwa}}'],
    ['a third name', '{{nazwa3}}'],
  ])('ends the chat, naming the message, when it holds %s', (_label, text) => {
    // The message is drawn and checked, and no name is drawn for it.
    const { lines, fault } = draw([message('m7', { text })], [0]);

    expect(lines).toEqual([]);
    expect(fault).toBe(
      'chat message m7: it may hold only the nickname of the player',
    );
  });

  it('ends the chat, naming the message, when it holds a placeholder that does not exist', () => {
    const { lines, fault } = draw(
      [message('m7', { text: '{{nazwa4}}' })],
      [0],
    );

    expect(lines).toEqual([]);
    expect(fault).toBe('chat message m7: unknown placeholder {{nazwa4}}');
  });

  it('keeps the lines drawn before a fault and draws nothing after it', () => {
    // The second message drawn is bad: the first line stays, the third is never drawn.
    const { lines, fault, random } = draw(
      [message('a'), message('bad', { text: '{{nazwa}}' }), message('c')],
      [0, 0, 0, 26, 0],
    );

    expect(lines).toEqual([{ author: 'Szalony_Kabanos', text: 'tekst a' }]);
    expect(fault).toMatch(/^chat message bad: /);
    expect(random.calls).toHaveLength(5);
  });

  it('does not look at a message that was not drawn', () => {
    const bad = message('bad', { text: '{{nazwa4}}' });
    // Four fit and three are drawn: the last of the pool is left, whatever it holds.
    const { lines, fault } = draw(
      [message('a'), message('b'), message('c'), bad],
      [0, 0, 0, 26, 0, 1, 1, 26, 0, 2, 2, 26],
    );

    expect(fault).toBeNull();
    expect(lines.map((line) => line.text)).toEqual([
      'tekst a',
      'tekst b',
      'tekst c',
    ]);
  });

  it('ends the chat when the phrase list is too small for a name, keeping the lines before', () => {
    const only = [
      { id: 'p1', kind: 'beginning' as const, text: 'A' },
      { id: 'p2', kind: 'ending' as const, text: 'B' },
    ];
    // The first line gets A_B (3 characters, the shortest the limits ask for is 3), the second
    // cannot be given a name: A_B is taken, 20 candidates are all A_B.
    const { lines, fault } = draw(
      [message('a'), message('b')],
      [
        0,
        0,
        0,
        26,
        0,
        ...(Array(20).fill([0, 0, 26]) as number[][]).flat(),
      ],
      { phrases: only },
    );

    expect(lines).toEqual([{ author: 'A_B', text: 'tekst a' }]);
    expect(fault).toMatch(/^chat viewer names: no nickname fits after 20/);
  });

  it('never holds the nickname of the player in the fault', () => {
    const { fault } = draw([message('m7', { text: '{{nazwa}}' })], [0], {
      taken: ['Tajny_Nick'],
    });

    expect(fault).not.toContain('Tajny_Nick');
  });
});
