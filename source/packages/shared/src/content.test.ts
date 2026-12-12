import { assertType, describe, expect, expectTypeOf, it } from 'vitest';
import { CHAT_MOMENTS, NICKNAME_PHRASE_KINDS } from './index.js';
import type {
  ChatMessage,
  Choice,
  NoRollChoice,
  Outcome,
  RolledChoice,
  Situation,
  Sponsor,
  Status,
} from './index.js';

const win: Outcome = {
  text: 'Wygrywasz po dogrywce.',
  effects: [{ kind: 'subscriptionsPercent', percent: 14, minimum: 18 }],
};

const loss: Outcome = {
  text: 'Przegrywasz i przez tydzień streamujesz w stroju kurczaka.',
  effects: [{ kind: 'subscriptionsPercent', percent: -5, minimum: null }],
};

describe('content', () => {
  it('holds the duel situation of the mockups', () => {
    assertType<Situation>({
      id: 'duel',
      title: 'Pojedynek na czacie',
      text: 'Streamer {{nazwa}} wbija na twój czat i wyzywa cię na pojedynek.',
      enabled: true,
      odklejka: { from: 0, to: 100 },
      weeks: null,
      requiredStatusId: null,
      priority: false,
      sourceNote: null,
      choices: [
        {
          kind: 'rolled',
          id: 'accept',
          label: 'Przyjmuję pojedynek',
          cost: 0,
          requirements: { odklejka: null, statusId: null },
          situationType: 'gaming',
          threshold: 16,
          outcomes: {
            criticalSuccess: {
              text: 'Wygrywasz w trzy minuty.',
              effects: [
                { kind: 'subscriptionsPercent', percent: 30, minimum: 40 },
              ],
            },
            success: win,
            failure: loss,
            criticalFailure: {
              text: 'Wychodzisz ze streama w połowie meczu.',
              effects: [
                { kind: 'subscriptionsPercent', percent: -15, minimum: null },
                { kind: 'odklejka', amount: 10 },
              ],
            },
          },
        },
        {
          kind: 'rolled',
          id: 'gala',
          label: 'Proponuję walkę na gali',
          cost: 0,
          requirements: { odklejka: { from: 70, to: 100 }, statusId: null },
          situationType: 'appearance',
          threshold: 12,
          outcomes: {
            criticalSuccess: win,
            success: win,
            failure: loss,
            criticalFailure: loss,
          },
        },
        {
          kind: 'noRoll',
          id: 'ignore',
          label: 'Ignoruję i gram dalej',
          cost: 0,
          requirements: { odklejka: null, statusId: null },
          outcome: {
            text: 'Czat uznaje, że {{gracz:stchórzyłeś|stchórzyłaś}}.',
            effects: [
              { kind: 'subscriptionsPercent', percent: -2, minimum: null },
            ],
          },
        },
      ],
    });
  });

  it('keeps a choice either rolled or without a roll', () => {
    expectTypeOf<Choice['kind']>().toEqualTypeOf<'rolled' | 'noRoll'>();
    // @ts-expect-error -- a rolled choice has an outcome for every tier
    assertType<RolledChoice['outcomes']>({ success: win, failure: loss });
    // @ts-expect-error -- a choice without a roll has a single outcome
    assertType<NoRollChoice['outcome']>([win]);
  });

  it('gives statuses permanent effects and sponsors an odklejka range', () => {
    assertType<Status>({
      id: 'partner-network',
      name: 'Sieć Partnerów Streamu',
      description: 'Jesteś w sieci partnerskiej.',
      effects: [{ kind: 'weeklyPayment', amount: 150 }],
    });
    assertType<Sponsor>({
      id: 'byk',
      name: 'Energetyk Byk',
      description: 'Byk chce, żeby jego napój stał na każdym streamie.',
      odklejka: { from: 40, to: 100 },
      effects: [
        { kind: 'weeklyPayment', amount: 300 },
        { kind: 'odklejka', amount: 5 },
      ],
    });
  });

  it('ties chat messages to odklejka and a moment', () => {
    expect(CHAT_MOMENTS).toEqual(['any', 'success', 'failure', 'critical']);
    expect(NICKNAME_PHRASE_KINDS).toEqual(['beginning', 'ending']);
    assertType<ChatMessage>({
      id: 'gg',
      text: 'GG {{gracz}}',
      odklejka: { from: 0, to: 60 },
      moment: 'success',
    });
  });
});
