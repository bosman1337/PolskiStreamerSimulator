import type { CareerStats, ChoiceView } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { situationStep } from '../test/career';
import { choiceCardProps, lockedReason } from './choices';

const stats: CareerStats = {
  money: 50,
  subscriptions: 320,
  odklejka: 35,
  equipment: { microphone: 2, camera: 1, computer: 4, monitor: 1 },
};
const [duel, gala, ignore] = situationStep().choices as [
  ChoiceView,
  ChoiceView,
  ChoiceView,
];
const choose = () => undefined;

describe('choiceCardProps', () => {
  it('lists the facts of a rolled choice and its tiers from the best to the worst', () => {
    const props = choiceCardProps(duel, stats, choose);

    expect(props.title).toBe('Przyjmuję pojedynek');
    expect(props.facts).toEqual([
      'Granie: komputer daje +3',
      'Próg 16',
      'Szansa 40%',
      'Koszt 0 zł',
    ]);
    expect(props.tiers?.map(({ kind }) => kind)).toEqual([
      'criticalSuccess',
      'success',
      'failure',
      'criticalFailure',
    ]);
    expect(props.tiers?.[0]?.effect).toBe('+30% subów, co najmniej +40');
    expect(props.tiers?.[3]?.effect).toBe('\u221215% subów, odklejka +10');
    expect(props.actionLabel).toBe('Rzucam kością');
    expect(props.quiet).toBeUndefined();
    expect(props.lockedReason).toBeUndefined();
  });

  it('makes a choice without a roll a quiet, sure outcome', () => {
    const props = choiceCardProps(ignore, stats, choose);

    expect(props.facts).toEqual(['Bez rzutu', 'Koszt 0 zł']);
    expect(props.tiers).toEqual([
      { kind: 'certain', direction: 'down', effect: '\u22122% subów' },
    ]);
    expect(props.actionLabel).toBe('Wybieram bez rzutu');
    expect(props.quiet).toBe(true);
  });

  it('says why a choice is locked', () => {
    expect(choiceCardProps(gala, stats, choose).lockedReason).toBe(
      'Ten wybór wymaga odklejki 70 lub więcej, a masz 35.',
    );
  });

  it('writes a modifier of zero as no bonus', () => {
    if (duel.kind !== 'rolled') throw new Error('rolled');
    const flat = { ...duel, check: { ...duel.check, modifier: 0 } };

    expect(choiceCardProps(flat, stats, choose).facts?.[0]).toBe(
      'Granie: komputer nie daje bonusu',
    );
  });
});

describe('lockedReason', () => {
  it('has no reason for a choice that can be taken', () => {
    expect(lockedReason([], stats)).toBeUndefined();
  });

  it('writes each kind of lock, and every reason of a choice', () => {
    expect(
      lockedReason(
        [{ reason: 'odklejka', required: { from: 0, to: 20 } }],
        stats,
      ),
    ).toBe('Ten wybór wymaga odklejki 20 lub mniej, a masz 35.');
    expect(
      lockedReason(
        [{ reason: 'odklejka', required: { from: 40, to: 60 } }],
        stats,
      ),
    ).toBe('Ten wybór wymaga odklejki od 40 do 60, a masz 35.');
    expect(
      lockedReason(
        [
          { reason: 'status', statusId: 's', statusName: 'Celebryta' },
          { reason: 'money', cost: 1200 },
        ],
        stats,
      ),
    ).toBe(
      'Ten wybór wymaga statusu „Celebryta”. Ten wybór kosztuje 1\u00a0200 zł, a masz 50 zł.',
    );
  });
});
