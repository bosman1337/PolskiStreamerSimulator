import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { careerAt, DUEL } from '../../test/situation-fixtures.js';
import { settleWeek } from '../rules/index.js';
import { readEnvelope, type StoredStep } from './step-record.js';

const SETTLEMENT = settleWeek(careerAt(5), DEFAULT_SETTINGS).settlement;
const STATS = careerAt(5).stats;

const STEPS: Record<string, StoredStep> = {
  situation: {
    kind: 'situation',
    extra: true,
    situation: { id: 'duel', text: DUEL.text, choices: DUEL.choices },
    cast: { nazwa: 'Szalony_Dzik', nazwa3: 'Wąsaty_Bóbr' },
    chat: [{ author: 'Zgryźliwy_Bóbr', text: 'Dasz radę, {{gracz}}!' }],
  },
  sponsorOffer: {
    kind: 'sponsorOffer',
    sponsor: {
      id: 'byk',
      name: 'Energetyk Byk',
      description: 'Napój dla {{nazwa}}.',
      effects: [
        { kind: 'weeklyPayment', amount: 300 },
        { kind: 'money', amount: 500 },
        { kind: 'grantStatus', statusId: 'partner-network' },
      ],
    },
    cast: { nazwa: 'Szalony_Dzik' },
  },
  outcome: {
    kind: 'outcome',
    extra: false,
    cast: {},
    choice: { id: 'go', label: 'Odbierasz' },
    check: {
      situationType: 'talking',
      item: 'microphone',
      threshold: 12,
      modifier: 1,
      roll: 15,
      total: 16,
      tier: 'success',
    },
    text: 'Udało się.',
    cost: 100,
    effects: [
      { kind: 'subscriptions', amount: 10 },
      { kind: 'growth', percent: 50, weeks: 4 },
      { kind: 'grantStatus', statusId: 's', statusName: 'Sieć' },
    ],
    before: STATS,
    after: STATS,
    ending: null,
    chat: [],
  },
  betweenStreams: { kind: 'betweenStreams', settlement: SETTLEMENT },
  summary: {
    kind: 'summary',
    endingText: '{{nazwa}} zgłosza kanał.',
    cast: { nazwa: 'Szalony_Dzik' },
    lastSettlement: SETTLEMENT,
  },
};

describe('readEnvelope', () => {
  it.each(Object.entries(STEPS))(
    'reads a %s step as it was stored',
    (_name, step) => {
      const stored = JSON.parse(JSON.stringify({ step, madeBy: null }));
      expect(readEnvelope(stored)).toEqual({ step, madeBy: null });
    },
  );

  it.each(['situation', 'outcome'])(
    'reads a %s stored before the chat existed as having no lines',
    (name) => {
      const before: Record<string, unknown> = { ...STEPS[name] };
      delete before.chat;
      expect(readEnvelope({ step: before }).step).toEqual({
        ...before,
        chat: [],
      });
    },
  );

  it.each([
    ['a line that is not an object', ['x']],
    ['a line without an author', [{ text: 't' }]],
    ['a line without a text', [{ author: 'a' }]],
    ['a chat that is not a list', { author: 'a', text: 't' }],
  ])('refuses %s in the chat', (_label, chat) => {
    const step = { ...STEPS.situation!, chat };
    expect(() => readEnvelope({ step })).toThrow(/cannot be read/);
  });

  it('reads a step stored without the call that made it as having none', () => {
    const step = STEPS.betweenStreams!;
    expect(readEnvelope({ step })).toEqual({ step, madeBy: null });
  });

  it('keeps the call that made the step', () => {
    const madeBy = {
      name: 'purchase',
      revision: 3,
      args: { item: 'camera', level: 2, again: false },
    };
    const step = STEPS.betweenStreams!;
    expect(readEnvelope({ step, madeBy })).toEqual({ step, madeBy });
  });

  it('reads a step that gained a field later: unknown fields of an older reader are dropped', () => {
    const step = { ...STEPS.betweenStreams!, chat: [] };
    expect(readEnvelope({ step })).toEqual({
      step: STEPS.betweenStreams,
      madeBy: null,
    });
  });

  it.each([
    ['null', null],
    ['a string', 'x'],
    ['a list', []],
    ['an object without a step', {}],
    ['a step that is not an object', { step: 'situation' }],
    ['a step without a kind', { step: {} }],
    ['a step of an unknown kind', { step: { kind: 'dance' } }],
    [
      'a situation without choices',
      {
        step: {
          kind: 'situation',
          extra: false,
          cast: {},
          situation: { id: 'x', text: 'y' },
        },
      },
    ],
    [
      'a situation with a damaged choice',
      {
        step: {
          kind: 'situation',
          extra: false,
          cast: {},
          situation: { id: 'x', text: 'y', choices: [{ kind: 'rolled' }] },
        },
      },
    ],
    [
      'a summary with a damaged settlement',
      {
        step: {
          kind: 'summary',
          endingText: null,
          cast: {},
          lastSettlement: { week: 'x' },
        },
      },
    ],
    [
      'a call of an unknown name',
      {
        step: STEPS.betweenStreams,
        madeBy: { name: 'dance', revision: 1, args: {} },
      },
    ],
  ])('refuses %s, never guessing', (_name, value) => {
    expect(() => readEnvelope(value)).toThrow(
      'the pending step of the career cannot be read',
    );
  });

  it('says where the damage is, without repeating any value', () => {
    expect(() =>
      readEnvelope({
        step: {
          kind: 'situation',
          extra: 'yes',
          cast: {},
          situation: { id: 'x', text: 'secret text', choices: [] },
        },
      }),
    ).toThrow(/extra/);
    try {
      readEnvelope({
        step: { kind: 'betweenStreams', settlement: 'secret value' },
      });
    } catch (error) {
      expect((error as Error).message).not.toContain('secret value');
    }
  });
});
