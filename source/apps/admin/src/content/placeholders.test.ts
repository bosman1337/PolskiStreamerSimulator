import { describe, expect, it } from 'vitest';
import { placeholderProblem, previewText } from './placeholders';

describe('placeholderProblem', () => {
  it('lets through a text without placeholders, whatever the rule', () => {
    expect(placeholderProblem('Zwykły tekst', 'none')).toBeNull();
    expect(placeholderProblem('Zwykły tekst', 'player')).toBeNull();
    expect(placeholderProblem('Zwykły tekst', 'full')).toBeNull();
  });

  it('allows only the player in a chat message', () => {
    expect(placeholderProblem('GG {{gracz}}', 'player')).toBeNull();
    expect(placeholderProblem('GG {{nazwa}}', 'player')).toContain(
      'Można tylko {{gracz}}',
    );
  });

  it('allows the full set in a description', () => {
    expect(
      placeholderProblem(
        '{{nazwa}}, {{nazwa2}}, {{nazwa3}}, {{gracz}} jest {{gracz:gotowy|gotowa}}',
        'full',
      ),
    ).toBeNull();
    expect(placeholderProblem('{{cokolwiek}}', 'full')).toContain(
      'Nieznana zmienna {{cokolwiek}}',
    );
  });

  it('allows none in a name', () => {
    expect(placeholderProblem('{{gracz}}', 'none')).toBe(
      'W tym polu nie ma zmiennych w nawiasach {{…}}.',
    );
  });

  it('finds a bracket without a pair', () => {
    expect(placeholderProblem('GG {{gracz', 'player')).toBe(
      'Nawias {{ albo }} jest bez pary.',
    );
    expect(placeholderProblem('GG gracz}}', 'player')).toBe(
      'Nawias {{ albo }} jest bez pary.',
    );
  });
});

describe('previewText', () => {
  it('fills the player, the side characters and the forms of the player', () => {
    expect(previewText('{{gracz}} jest {{gracz:gotowy|gotowa}}')).toBe(
      'Szalony_Kabanos jest gotowy/gotowa',
    );
    expect(previewText('{{nazwa}}, {{nazwa2}}, {{nazwa3}}')).toBe(
      'Wąsaty_Dzik77, KrolowaLodu, xXDarkPierogXx',
    );
  });

  it('leaves an unknown placeholder as it is', () => {
    expect(previewText('{{cokolwiek}}')).toBe('{{cokolwiek}}');
    expect(previewText('{{nazwa9}}')).toBe('Wąsaty_Dzik77');
  });
});
