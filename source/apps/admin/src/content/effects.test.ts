import type { Effect } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import {
  describeEffect,
  draftFromEffect,
  effectFromDraft,
  effectsFromDrafts,
  emptyDraft,
  isNegativeEffect,
  outcomeEffectFromDraft,
  outcomeEffectsFromDrafts,
} from './effects';

const ALL: Effect[] = [
  { kind: 'money', amount: 500 },
  { kind: 'subscriptions', amount: -20 },
  { kind: 'subscriptionsPercent', percent: 8, minimum: 10 },
  { kind: 'subscriptionsPercent', percent: -5, minimum: null },
  { kind: 'odklejka', amount: 7 },
  { kind: 'equipment', item: 'camera', levels: -1 },
  { kind: 'grantStatus', statusId: 's1' },
  { kind: 'endCareer' },
  { kind: 'growth', percent: 50 },
  { kind: 'weeklyPayment', amount: -300 },
];

describe('effects as a form holds them', () => {
  it.each(ALL)('keeps %j through a draft', (effect) => {
    expect(effectFromDraft(draftFromEffect(effect))).toEqual({ effect });
  });

  it('describes every kind the way the game shows it', () => {
    const name = (id: string) => (id === 's1' ? 'Zbanowany' : '?');
    expect(ALL.map((effect) => describeEffect(effect, name))).toEqual([
      'kasa +500 zł',
      '\u221220 subów',
      '+8% subów, co najmniej +10',
      '\u22125% subów',
      'odklejka +7',
      'kamera \u22121 poziom',
      'status „Zbanowany”',
      'koniec kariery',
      'wzrost subów +50% co tydzień',
      '\u2212300 zł co tydzień',
    ]);
    expect(describeEffect({ kind: 'grantStatus', statusId: 'x' })).toBe(
      'status „wybrany status”',
    );
    expect(
      describeEffect({ kind: 'subscriptionsPercent', percent: -5, minimum: 4 }),
    ).toBe('\u22125% subów, co najmniej \u22124');
    expect(
      describeEffect({ kind: 'equipment', item: 'monitor', levels: 3 }),
    ).toBe('monitor +3 poziomy');
  });

  it.each([
    ['money', '', 'Wpisz liczbę całkowitą inną niż 0'],
    ['money', '0', 'Wpisz liczbę całkowitą inną niż 0'],
    ['money', '1,5', 'Wpisz liczbę całkowitą inną niż 0'],
    ['money', '1000001', 'do 1\u00a0000\u00a0000 w obie strony'],
    ['odklejka', '101', 'od −100 do 100'],
    ['growth', '1001', 'do 1000 w obie strony'],
    ['equipment', '11', 'do 10 w obie strony'],
  ] as const)('refuses %s with "%s"', (kind, value, problem) => {
    const result = effectFromDraft({ ...emptyDraft(kind), value });
    expect(result).toHaveProperty('problem');
    expect('problem' in result && result.problem).toContain(problem);
  });

  it('checks the minimum of a percent of subscriptions', () => {
    const base = { ...emptyDraft('subscriptionsPercent'), value: '8' };
    expect(effectFromDraft({ ...base, minimum: '' })).toEqual({
      effect: { kind: 'subscriptionsPercent', percent: 8, minimum: null },
    });
    expect(effectFromDraft({ ...base, minimum: '-1' })).toEqual({
      problem:
        'Minimum zostaw puste albo wpisz liczbę całkowitą od 0 do 1\u00a0000\u00a0000.',
    });
    expect(effectFromDraft({ ...base, minimum: 'x' })).toHaveProperty(
      'problem',
    );
    expect(effectFromDraft({ ...base, minimum: '1000001' })).toEqual({
      problem:
        'Minimum zostaw puste albo wpisz liczbę całkowitą od 0 do 1\u00a0000\u00a0000.',
    });
    expect(effectFromDraft({ ...base, minimum: '1000000' })).toHaveProperty(
      'effect',
    );
  });

  it('asks for a status and accepts the end of a career as it is', () => {
    expect(effectFromDraft(emptyDraft('grantStatus'))).toEqual({
      problem: 'Wybierz status.',
    });
    expect(effectFromDraft(emptyDraft('endCareer'))).toEqual({
      effect: { kind: 'endCareer' },
    });
  });

  it('gathers the effects, or a problem for each row that is wrong', () => {
    const good = { ...emptyDraft('growth'), value: '20' };
    expect(effectsFromDrafts([good])).toEqual({
      effects: [{ kind: 'growth', percent: 20 }],
    });
    expect(effectsFromDrafts([good, emptyDraft('growth')])).toEqual({
      problems: [null, expect.stringContaining('Wpisz procent')],
    });
  });
});

describe('the effects of an outcome', () => {
  it('carry the weeks of a weekly kind and keep them through a draft', () => {
    const weekly = { kind: 'weeklyPayment', amount: -50, weeks: 4 } as const;
    expect(outcomeEffectFromDraft(draftFromEffect(weekly))).toEqual({
      effect: weekly,
    });
    expect(describeEffect(weekly)).toBe(
      '\u221250 zł co tydzień przez 4 tygodnie',
    );
    expect(describeEffect({ kind: 'growth', percent: 10, weeks: 1 })).toBe(
      'wzrost subów +10% co tydzień przez 1 tydzień',
    );
    expect(
      describeEffect({ kind: 'growth', percent: 10, weeks: 12 }),
    ).toContain('przez 12 tygodni');
  });

  it.each(['', '0', '521', '1,5', 'x'])('refuse %j weeks', (weeks) => {
    const draft = { ...emptyDraft('growth'), value: '10', weeks };
    expect(outcomeEffectFromDraft(draft)).toEqual({
      problem: 'Wpisz liczbę tygodni jako liczbę całkowitą od 1 do 520.',
    });
  });

  it('leave an instant kind without weeks, and report a wrong value first', () => {
    expect(
      outcomeEffectFromDraft({ ...emptyDraft('money'), value: '5' }),
    ).toEqual({ effect: { kind: 'money', amount: 5 } });
    expect(outcomeEffectFromDraft(emptyDraft('growth'))).toEqual({
      problem: expect.stringContaining('Wpisz procent'),
    });
  });

  it('are gathered like the others', () => {
    const good = { ...emptyDraft('growth'), value: '20', weeks: '3' };
    expect(outcomeEffectsFromDrafts([good])).toEqual({
      effects: [{ kind: 'growth', percent: 20, weeks: 3 }],
    });
    expect(outcomeEffectsFromDrafts([good, { ...good, weeks: '' }])).toEqual({
      problems: [null, expect.stringContaining('tygodni')],
    });
  });
});

describe('a negative effect', () => {
  it.each([
    [{ kind: 'money', amount: -1 }, true],
    [{ kind: 'money', amount: 1 }, false],
    [{ kind: 'subscriptions', amount: -1 }, true],
    [{ kind: 'weeklyPayment', amount: -1 }, true],
    [{ kind: 'subscriptionsPercent', percent: -1, minimum: null }, true],
    [{ kind: 'growth', percent: 5 }, false],
    [{ kind: 'equipment', item: 'camera', levels: -1 }, true],
    [{ kind: 'equipment', item: 'camera', levels: 1 }, false],
    [{ kind: 'endCareer' }, true],
    [{ kind: 'odklejka', amount: -5 }, false],
    [{ kind: 'grantStatus', statusId: 's' }, false],
  ] as const)('%j is %s', (effect, negative) => {
    expect(isNegativeEffect(effect)).toBe(negative);
  });
});
