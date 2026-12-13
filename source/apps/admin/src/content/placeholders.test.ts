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

  it('reads a token as it is, like the API: spaces make it unknown', () => {
    expect(placeholderProblem('{{ gracz }}', 'player')).toContain(
      'Nieznana zmienna',
    );
    expect(placeholderProblem('{{ nazwa }}', 'full')).toContain(
      'Nieznana zmienna',
    );
  });

  it('lets either form of the gender be empty, as the API does', () => {
    expect(placeholderProblem('{{gracz:|a}}', 'full')).toBeNull();
    expect(placeholderProblem('{{gracz:a|}}', 'full')).toBeNull();
    expect(placeholderProblem('{{gracz:|}}', 'full')).toBeNull();
    expect(placeholderProblem('{{gracz:a|b|c}}', 'full')).toContain(
      'Nieznana zmienna',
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

  it('shows an empty form as nothing', () => {
    expect(previewText('{{gracz:|a}}')).toBe('/a');
    expect(previewText('{{gracz:a|}}')).toBe('a/');
  });

  it('leaves an unknown placeholder as it is', () => {
    expect(previewText('{{cokolwiek}}')).toBe('{{cokolwiek}}');
    expect(previewText('{{nazwa9}}')).toBe('Wąsaty_Dzik77');
  });
});
