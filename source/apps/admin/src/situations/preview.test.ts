import { describe, expect, it } from 'vitest';
import { FULL_SITUATION } from '../test/situations';
import { buildPreview } from './preview';
import {
  blankSituation,
  draftFromSituation,
  type SituationDraft,
} from './situationDraft';

const NAMES: Record<string, string> = { s1: 'Zbanowany', s2: 'Legenda' };
const name = (id: string) => NAMES[id] ?? 'wybrany status';
const FULL = draftFromSituation(FULL_SITUATION, true);

describe('buildPreview', () => {
  it('fills the text and the labels with example values for the gender', () => {
    const draft: SituationDraft = {
      ...FULL,
      text: '{{nazwa}} pisze do {{gracz}}. Jesteś {{gracz:gotowy|gotowa}}?',
    };
    expect(buildPreview(draft, name, 'male').text).toBe(
      'Wąsaty_Dzik77 pisze do Szalony_Kabanos. Jesteś gotowy?',
    );
    expect(buildPreview(draft, name, 'female').text).toBe(
      'Wąsaty_Dzik77 pisze do Szalony_Kabanos. Jesteś gotowa?',
    );
  });

  it('shows a rolled choice with its card facts and the four results, best first', () => {
    const [rolled] = buildPreview(FULL, name, 'male').choices;
    expect(rolled?.label).toBe('Odpowiadam');
    expect(rolled?.facts).toEqual([
      'Rozmowa: mikrofon daje bonus zależny od poziomu',
      'Próg 12',
      'Koszt 0 zł',
    ]);
    expect(rolled?.requirements).toEqual([]);
    expect(rolled?.results.map(({ title }) => title)).toEqual([
      'Krytyczny sukces',
      'Sukces',
      'Porażka',
      'Krytyczna porażka',
    ]);
    expect(rolled?.results[0]).toEqual({
      title: 'Krytyczny sukces',
      text: 'Świetnie.',
      effects: 'status „Legenda”',
    });
    expect(rolled?.results[2]?.effects).toBe('bez zmian');
    expect(rolled?.results[3]?.effects).toBe(
      '\u221250 zł co tydzień przez 4 tygodnie',
    );
  });

  it('shows a choice without a roll with its requirements and the one sure result', () => {
    const noRoll = buildPreview(FULL, name, 'male').choices[1];
    expect(noRoll?.facts).toEqual(['Bez rzutu', 'Koszt 20 zł']);
    expect(noRoll?.requirements).toEqual([
      'odklejka od 5 do 50',
      'status „Zbanowany”',
    ]);
    expect(noRoll?.results).toHaveLength(1);
    expect(noRoll?.results[0]?.title).toBe('Na pewno');
  });

  it('copes with a form that is not finished', () => {
    const [first] = blankSituation().choices;
    const draft: SituationDraft = {
      ...blankSituation(),
      choices: [
        {
          ...first!,
          cost: 'abc',
          threshold: '',
          needsOdklejka: true,
          odklejka: { from: '', to: '' },
          outcomes: {
            ...first!.outcomes,
            success: {
              text: '',
              effects: [
                {
                  kind: 'money',
                  value: '',
                  minimum: '',
                  item: 'microphone',
                  statusId: '',
                  weeks: '',
                },
              ],
            },
          },
        },
      ],
    };
    const [choice] = buildPreview(draft, name, 'male').choices;
    expect(choice?.facts).toContain('Próg: wpisz liczbę');
    expect(choice?.facts).toContain('Koszt: wpisz liczbę');
    expect(choice?.requirements).toEqual(['odklejka: popraw zakres']);
    expect(choice?.results[1]?.effects).toBe('efekt do poprawienia');
    expect(buildPreview(draft, name, 'male').text).toBe('');
  });
});
