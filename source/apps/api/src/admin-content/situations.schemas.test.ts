import { describe, expect, it } from 'vitest';
import { ValidationException } from '../errors/api-error.js';
import { isNegativeEffect } from './effects.schemas.js';
import { situationEnabledPipe, situationPipe } from './situations.schemas.js';

// The body of a situation (docs/21-admin-situations.md): each rule of the page, with the path of
// the field it names. The checks that need the database are in admin-situations.db.test.ts.

const STATUS = '8f14e45f-ceea-467a-9d2f-4b6d5c9a1e10';

type Body = Record<string, unknown>;

/** A copy of an object without some of its fields. */
function omit(value: object, ...keys: string[]): Body {
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => !keys.includes(key)),
  );
}

const outcome = (text: string, effects: unknown[] = []) => ({ text, effects });

const rolled = (over: Body = {}): Body => ({
  kind: 'rolled',
  label: 'Spróbuj',
  cost: 0,
  requirements: { odklejka: null, statusId: null },
  situationType: 'talking',
  threshold: 12,
  outcomes: {
    criticalFailure: outcome('Katastrofa.'),
    failure: outcome('Nie wyszło.'),
    success: outcome('Wyszło.'),
    criticalSuccess: outcome('Hit.'),
  },
  ...over,
});

const noRoll = (over: Body = {}): Body => ({
  kind: 'noRoll',
  label: 'Odpuść',
  cost: 0,
  requirements: { odklejka: null, statusId: null },
  outcome: outcome('Tracisz widzów.', [{ kind: 'subscriptions', amount: -5 }]),
  ...over,
});

const body = (over: Body = {}): Body => ({
  title: 'Awaria streamu',
  text: 'Stream pada w najgorszym momencie.',
  enabled: true,
  odklejka: { from: 0, to: 100 },
  weeks: null,
  requiredStatusId: null,
  priority: false,
  sourceNote: null,
  choices: [noRoll(), rolled()],
  ...over,
});

/** The paths the pipe refuses the body with, or null when it takes it. */
function refusedAt(value: unknown): string[] | null {
  try {
    situationPipe.transform(value);
    return null;
  } catch (error) {
    if (!(error instanceof ValidationException)) throw error;
    return error.details.map((detail) => detail.path);
  }
}

const accepted = (value: unknown): Body =>
  situationPipe.transform(value) as unknown as Body;

describe('a valid situation', () => {
  it('is taken, with the two kinds of choice', () => {
    expect(refusedAt(body())).toBeNull();
    expect(
      refusedAt(body({ choices: [noRoll(), rolled(), rolled()] })),
    ).toBeNull();
  });

  it('trims and normalizes the texts, and keeps the status ids in lower case', () => {
    const stored = accepted(
      body({
        title: '  Awaria  ',
        text: 'Zaz\u0307ycie',
        requiredStatusId: STATUS.toUpperCase(),
      }),
    );
    expect(stored.title).toBe('Awaria');
    expect(stored.text).toBe('Za\u017cycie');
    expect(stored.requiredStatusId).toBe(STATUS);
  });

  it('stores an empty source note as null, and a requirement of 0–100 as none', () => {
    const stored = accepted(
      body({
        sourceNote: '   ',
        choices: [
          noRoll({
            requirements: { odklejka: { from: 0, to: 100 }, statusId: null },
          }),
          rolled({
            requirements: { odklejka: { from: 10, to: 100 }, statusId: null },
          }),
        ],
      }),
    ) as {
      sourceNote: unknown;
      choices: { requirements: { odklejka: unknown } }[];
    };
    expect(stored.sourceNote).toBeNull();
    expect(stored.choices[0]?.requirements.odklejka).toBeNull();
    expect(stored.choices[1]?.requirements.odklejka).toEqual({
      from: 10,
      to: 100,
    });
  });

  it('takes the placeholders where the game fills them', () => {
    expect(
      refusedAt(
        body({
          text: 'Widz {{nazwa}} pisze, że {{gracz}} jest {{gracz:gotowy|gotowa}}.',
          choices: [
            noRoll({ label: 'Odpowiedz {{nazwa2}}' }),
            rolled({
              outcomes: {
                ...(rolled().outcomes as Body),
                success: outcome('{{nazwa3}} klaszcze.'),
              },
            }),
          ],
        }),
      ),
    ).toBeNull();
  });
});

describe('the rules of the fields', () => {
  const cases: [string, Body, string][] = [
    ['an unknown field', { extra: 1 }, ''],
    ['an empty title', { title: ' ' }, 'title'],
    ['a title of 101 characters', { title: 'a'.repeat(101) }, 'title'],
    ['a placeholder in the title', { title: 'Hej {{nazwa}}' }, 'title'],
    ['an empty text', { text: '' }, 'text'],
    ['a text of 501 characters', { text: 'a'.repeat(501) }, 'text'],
    ['an unknown placeholder', { text: 'Hej {{ktos}}' }, 'text'],
    ['a text that is not closed', { text: 'Hej {{nazwa' }, 'text'],
    ['a text of two lines', { text: 'a\nb' }, 'text'],
    ['enabled that is not a boolean', { enabled: 'yes' }, 'enabled'],
    [
      'odklejka from over to',
      { odklejka: { from: 60, to: 40 } },
      'odklejka.to',
    ],
    ['odklejka over 100', { odklejka: { from: 0, to: 101 } }, 'odklejka.to'],
    [
      'odklejka that is not whole',
      { odklejka: { from: 0.5, to: 9 } },
      'odklejka.from',
    ],
    ['weeks from 0', { weeks: { from: 0, to: 4 } }, 'weeks.from'],
    ['weeks over 520', { weeks: { from: 1, to: 521 } }, 'weeks.to'],
    ['weeks from over to', { weeks: { from: 5, to: 4 } }, 'weeks.to'],
    [
      'a status id that is not an id',
      { requiredStatusId: 'abc' },
      'requiredStatusId',
    ],
    ['a priority that is not a boolean', { priority: 1 }, 'priority'],
    [
      'a source note of 501 characters',
      { sourceNote: 'a'.repeat(501) },
      'sourceNote',
    ],
    [
      'a placeholder in the source note',
      { sourceNote: '{{nazwa}}' },
      'sourceNote',
    ],
    ['one choice', { choices: [noRoll()] }, 'choices'],
    [
      'four choices',
      { choices: [noRoll(), rolled(), rolled(), rolled()] },
      'choices',
    ],
    [
      'no choice that is free',
      {
        choices: [
          noRoll({ cost: 5 }),
          rolled({
            requirements: { odklejka: { from: 1, to: 50 }, statusId: null },
          }),
        ],
      },
      'choices',
    ],
    [
      'no choice that is free: all ask for a status',
      {
        choices: [
          noRoll({ requirements: { odklejka: null, statusId: STATUS } }),
          rolled({ cost: 1 }),
        ],
      },
      'choices',
    ],
  ];

  for (const [name, over, path] of cases) {
    it(`refuses ${name}`, () => {
      expect(refusedAt(body(over))).toEqual([path]);
    });
  }

  it('refuses a body that is not an object, and a field that is missing', () => {
    expect(refusedAt('text')).not.toBeNull();
    expect(refusedAt(null)).not.toBeNull();
    expect(refusedAt(omit(body(), 'title'))).toEqual(['title']);
  });
});

describe('the rules of a choice', () => {
  const at = (index: number, choice: Body, others: Body[] = [noRoll()]) =>
    body({ choices: index === 0 ? [choice, rolled()] : [...others, choice] });

  it('refuses a label that is empty, long or with an unknown placeholder', () => {
    expect(refusedAt(at(1, rolled({ label: '' })))).toEqual([
      'choices.1.label',
    ]);
    expect(refusedAt(at(1, rolled({ label: 'a'.repeat(101) })))).toEqual([
      'choices.1.label',
    ]);
    expect(refusedAt(at(1, rolled({ label: '{{x}}' })))).toEqual([
      'choices.1.label',
    ]);
  });

  it('refuses a cost below 0, over 1 000 000 or not whole', () => {
    for (const cost of [-1, 1_000_001, 2.5]) {
      expect(refusedAt(at(1, rolled({ cost })))).toEqual(['choices.1.cost']);
    }
    expect(refusedAt(at(1, rolled({ cost: 1_000_000 })))).toBeNull();
  });

  it('refuses a threshold outside 1–30, and a type that is not known', () => {
    for (const threshold of [0, 31]) {
      expect(refusedAt(at(1, rolled({ threshold })))).toEqual([
        'choices.1.threshold',
      ]);
    }
    expect(refusedAt(at(1, rolled({ threshold: 30 })))).toBeNull();
    expect(refusedAt(at(1, rolled({ situationType: 'cooking' })))).toEqual([
      'choices.1.situationType',
    ]);
  });

  it('refuses a field of the other kind, and a kind that is not known', () => {
    expect(refusedAt(at(1, noRoll({ threshold: 10 })))).toEqual(['choices.1']);
    expect(refusedAt(at(1, rolled({ outcome: outcome('x') })))).toEqual([
      'choices.1',
    ]);
    expect(refusedAt(at(1, { ...rolled(), kind: 'magic' }))).toEqual([
      'choices.1.kind',
    ]);
  });

  it('refuses a requirement that is not valid', () => {
    expect(
      refusedAt(
        at(
          1,
          rolled({
            requirements: { odklejka: { from: 9, to: 3 }, statusId: null },
          }),
        ),
      ),
    ).toEqual(['choices.1.requirements.odklejka.to']);
    expect(
      refusedAt(
        at(1, rolled({ requirements: { odklejka: null, statusId: 'x' } })),
      ),
    ).toEqual(['choices.1.requirements.statusId']);
  });

  it('refuses a rolled choice that lacks a tier', () => {
    const three = omit(rolled().outcomes as Body, 'success');
    expect(refusedAt(at(1, rolled({ outcomes: three })))).toEqual([
      'choices.1.outcomes.success',
    ]);
  });

  it('refuses a choice id that is not an id, and one that a choice before has', () => {
    expect(refusedAt(at(1, rolled({ id: 'abc' })))).toEqual(['choices.1.id']);
    expect(
      refusedAt(
        body({
          choices: [
            noRoll({ id: STATUS }),
            rolled({ id: STATUS.toUpperCase() }),
          ],
        }),
      ),
    ).toEqual(['choices.1.id']);
  });
});

describe('an outcome', () => {
  const rolledWith = (success: Body) =>
    body({
      choices: [
        noRoll(),
        rolled({ outcomes: { ...(rolled().outcomes as Body), success } }),
      ],
    });

  it('refuses an empty text, one of 301 characters, and an unknown placeholder', () => {
    for (const text of ['', 'a'.repeat(301), '{{x}}']) {
      expect(refusedAt(rolledWith(outcome(text)))).toEqual([
        'choices.1.outcomes.success.text',
      ]);
    }
  });

  it('takes 10 effects and refuses 11', () => {
    const effects = (count: number) =>
      Array.from({ length: count }, () => ({ kind: 'money', amount: 5 }));
    expect(refusedAt(rolledWith(outcome('Tak.', effects(10))))).toBeNull();
    expect(refusedAt(rolledWith(outcome('Tak.', effects(11))))).toEqual([
      'choices.1.outcomes.success.effects',
    ]);
  });

  it('gives the weekly effects a duration of 1–520 weeks, and refuses it on the others', () => {
    const weekly = { kind: 'growth', percent: 20 };
    expect(
      refusedAt(rolledWith(outcome('x', [{ ...weekly, weeks: 4 }]))),
    ).toBeNull();
    expect(
      refusedAt(
        rolledWith(
          outcome('x', [{ kind: 'weeklyPayment', amount: -50, weeks: 520 }]),
        ),
      ),
    ).toBeNull();
    for (const effect of [
      weekly,
      { ...weekly, weeks: 0 },
      { ...weekly, weeks: 521 },
      { ...weekly, weeks: 1.5 },
    ]) {
      expect(refusedAt(rolledWith(outcome('x', [effect])))).toEqual([
        'choices.1.outcomes.success.effects.0.weeks',
      ]);
    }
    expect(
      refusedAt(
        rolledWith(outcome('x', [{ kind: 'money', amount: 5, weeks: 4 }])),
      ),
    ).toEqual(['choices.1.outcomes.success.effects.0']);
  });

  it('refuses an effect that moves nothing', () => {
    expect(
      refusedAt(rolledWith(outcome('x', [{ kind: 'money', amount: 0 }]))),
    ).toEqual(['choices.1.outcomes.success.effects.0.amount']);
  });
});

describe('a choice without a roll', () => {
  const only = (effects: unknown[]) =>
    body({
      choices: [noRoll({ outcome: outcome('Koniec.', effects) }), rolled()],
    });

  it('needs an effect that is a loss', () => {
    expect(refusedAt(only([]))).toEqual(['choices.0.outcome.effects']);
    expect(refusedAt(only([{ kind: 'money', amount: 50 }]))).toEqual([
      'choices.0.outcome.effects',
    ]);
    expect(
      refusedAt(
        only([
          { kind: 'odklejka', amount: -10 },
          { kind: 'grantStatus', statusId: STATUS },
        ]),
      ),
    ).toEqual(['choices.0.outcome.effects']);
  });

  it('takes any one loss of the catalog, among other effects', () => {
    const losses = [
      { kind: 'money', amount: -1 },
      { kind: 'subscriptions', amount: -1 },
      { kind: 'subscriptionsPercent', percent: -1, minimum: null },
      { kind: 'equipment', item: 'camera', levels: -1 },
      { kind: 'endCareer' },
      { kind: 'growth', percent: -10, weeks: 2 },
      { kind: 'weeklyPayment', amount: -10, weeks: 2 },
    ];
    for (const loss of losses) {
      expect(
        refusedAt(only([{ kind: 'money', amount: 9 }, loss])),
        loss.kind,
      ).toBeNull();
    }
  });
});

describe('a loss', () => {
  it('is what the rule of the page says', () => {
    expect(isNegativeEffect({ kind: 'money', amount: -1 })).toBe(true);
    expect(isNegativeEffect({ kind: 'money', amount: 1 })).toBe(false);
    expect(isNegativeEffect({ kind: 'odklejka', amount: -50 })).toBe(false);
    expect(isNegativeEffect({ kind: 'grantStatus', statusId: STATUS })).toBe(
      false,
    );
    expect(isNegativeEffect({ kind: 'endCareer' })).toBe(true);
    expect(isNegativeEffect({ kind: 'growth', percent: -5, weeks: 1 })).toBe(
      true,
    );
    expect(
      isNegativeEffect({ kind: 'weeklyPayment', amount: 5, weeks: 1 }),
    ).toBe(false);
    expect(
      isNegativeEffect({ kind: 'equipment', item: 'monitor', levels: -1 }),
    ).toBe(true);
    expect(
      isNegativeEffect({
        kind: 'subscriptionsPercent',
        percent: 5,
        minimum: null,
      }),
    ).toBe(false);
  });
});

describe('the body of the switch', () => {
  it('takes enabled and nothing else', () => {
    expect(situationEnabledPipe.transform({ enabled: false })).toEqual({
      enabled: false,
    });
    expect(() => situationEnabledPipe.transform({})).toThrow(
      ValidationException,
    );
    expect(() => situationEnabledPipe.transform({ enabled: 1 })).toThrow(
      ValidationException,
    );
    expect(() =>
      situationEnabledPipe.transform({ enabled: true, title: 'x' }),
    ).toThrow(ValidationException);
  });
});
