import { describe, expect, it } from 'vitest';
import { outcomeStep } from '../test/career';
import { changesOf, rollMath } from './outcome';

describe('rollMath', () => {
  const check = outcomeStep().check!;

  it('adds the modifier of the item to the roll', () => {
    expect(rollMath(check)).toBe('15 na kości + 3 za komputer = 18, próg 16');
  });

  it('subtracts a negative modifier, and leaves out a zero one', () => {
    expect(rollMath({ ...check, modifier: -2, total: 13 })).toBe(
      '15 na kości \u2212 2 za komputer = 13, próg 16',
    );
    expect(rollMath({ ...check, modifier: 0, total: 15 })).toBe(
      '15 na kości, próg 16',
    );
  });

  it('puts the item in the accusative', () => {
    expect(rollMath({ ...check, item: 'camera' })).toBe(
      '15 na kości + 3 za kamerę = 18, próg 16',
    );
  });
});

describe('changesOf', () => {
  it('shows what moved and says what stayed', () => {
    expect(changesOf(outcomeStep())).toEqual([
      { label: 'Subskrypcje', value: '320 → 364' },
      { label: 'Kasa', value: 'bez zmian' },
      { label: 'Odklejka', value: 'bez zmian' },
    ]);
  });

  it('shows the cost of the choice and an equipment item that moved', () => {
    const step = outcomeStep();
    const changes = changesOf({
      ...step,
      cost: 200,
      after: {
        ...step.after,
        money: 1650,
        equipment: { ...step.after.equipment, microphone: 3 },
      },
    });

    expect(changes).toEqual([
      { label: 'Subskrypcje', value: '320 → 364' },
      { label: 'Kasa', value: '1\u00a0850 zł → 1\u00a0650 zł' },
      { label: 'Koszt wyboru', value: '\u2212200 zł' },
      { label: 'Odklejka', value: 'bez zmian' },
      { label: 'Mikrofon', value: '2 → 3 (+1)' },
    ]);
  });
});
