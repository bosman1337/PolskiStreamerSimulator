import { describe, expect, it } from 'vitest';
import {
  formsProblem,
  formsToken,
  insertText,
  PLACEHOLDERS,
  placeholderProblem,
  placeholdersFor,
  previewText,
} from './placeholders';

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

describe('previewText by gender', () => {
  it('picks the form of the given gender', () => {
    expect(previewText('Był{{gracz:eś|aś}}', 'male')).toBe('Byłeś');
    expect(previewText('Był{{gracz:eś|aś}}', 'female')).toBe('Byłaś');
    expect(previewText('Zrobił{{gracz:|a}}', 'male')).toBe('Zrobił');
  });
});

describe('placeholdersFor', () => {
  it('offers nothing to a name, the player to a chat message, all to a description', () => {
    expect(placeholdersFor('none')).toEqual([]);
    expect(placeholdersFor('player').map((info) => info.token)).toEqual([
      '{{gracz}}',
    ]);
    expect(placeholdersFor('full')).toHaveLength(5);
  });

  it('lists only variables that the check lets through', () => {
    for (const info of PLACEHOLDERS) {
      const token = info.forms ? formsToken('a', 'b') : info.token;
      expect(placeholderProblem(token, 'full')).toBeNull();
      expect(placeholderProblem(info.example, 'full')).toBeNull();
    }
  });
});

describe('formsToken and formsProblem', () => {
  it('builds the token the check and the API read', () => {
    expect(formsToken('eś', 'aś')).toBe('{{gracz:eś|aś}}');
    expect(placeholderProblem(formsToken('', 'a'), 'full')).toBeNull();
  });

  it('wants one form at least and refuses the separators', () => {
    expect(formsProblem('eś', 'aś')).toBeNull();
    expect(formsProblem('', 'a')).toBeNull();
    expect(formsProblem('', '')).toBe('Wpisz co najmniej jedną z form.');
    expect(formsProblem('a|b', 'c')).toBe(
      'Forma nie może zawierać znaków | { }.',
    );
    expect(formsProblem('a', '{')).toBe(
      'Forma nie może zawierać znaków | { }.',
    );
  });
});

describe('insertText', () => {
  it('puts the text at the cursor and moves the cursor behind it', () => {
    expect(insertText('Cześć !', 6, 6, '{{gracz}}')).toEqual({
      text: 'Cześć {{gracz}}!',
      caret: 15,
    });
  });

  it('replaces what is selected', () => {
    expect(insertText('Cześć NICK!', 6, 10, '{{gracz}}').text).toBe(
      'Cześć {{gracz}}!',
    );
  });

  it('keeps the cursor inside the text', () => {
    expect(insertText('ab', 50, 90, 'X')).toEqual({ text: 'abX', caret: 3 });
    expect(insertText('ab', -5, 0, 'X').text).toBe('Xab');
  });
});
