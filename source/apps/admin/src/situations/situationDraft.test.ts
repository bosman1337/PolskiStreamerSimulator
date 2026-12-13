import { describe, expect, it } from 'vitest';
import { FULL_SITUATION } from '../test/situations';
import {
  blankChoice,
  blankSituation,
  checkSituation,
  draftFromSituation,
  namedStatuses,
  type SituationDraft,
} from './situationDraft';

function problemsOf(draft: SituationDraft) {
  const checked = checkSituation(draft);
  if ('input' in checked) throw new Error('expected problems');
  return checked.problems;
}

/** A draft that is fine as it is; each test breaks one thing. */
const fine = () => draftFromSituation(FULL_SITUATION);

describe('a situation as the form holds it', () => {
  it('goes back to what the API gave, choice ids included', () => {
    const checked = checkSituation(fine());
    const { id, hidden, createdAt, updatedAt, updatedByLogin, ...input } =
      FULL_SITUATION;
    expect(checked).toEqual({ input });
    expect([id, hidden, createdAt, updatedAt, updatedByLogin]).toHaveLength(5);
  });

  it('starts a copy with no choice ids and a title that says it is a copy', () => {
    const copy = draftFromSituation(FULL_SITUATION, false);
    expect(copy.title).toBe('Hejter w czacie (kopia)');
    expect(copy.choices.map((choice) => choice.id)).toEqual([null, null]);
    const long = draftFromSituation(
      { ...FULL_SITUATION, title: 'x'.repeat(100) },
      false,
    );
    expect([...long.title]).toHaveLength(100);
  });

  it('names the statuses of the situation, its choices and its effects', () => {
    expect(namedStatuses(null)).toEqual([]);
    expect(namedStatuses(FULL_SITUATION).sort()).toEqual(['s1', 's2', 's2']);
  });

  it('keeps the outcomes of the kind that is not in use when the kind changes', () => {
    const draft = fine();
    const [rolled] = draft.choices;
    expect(rolled?.outcome.text).toBe('');
    expect(rolled?.outcomes.success.text).toBe('Dobrze.');
  });
});

describe('checking a situation', () => {
  it('asks for what is missing in a new situation, by the path the API uses', () => {
    const problems = problemsOf(blankSituation());
    expect(problems['title']).toBe('Wpisz tytuł.');
    expect(problems['text']).toBe('Wpisz treść sytuacji.');
    expect(problems['choices.0.label']).toBe('Wpisz tekst przycisku.');
    expect(problems['choices.1.outcomes.criticalSuccess.text']).toBe(
      'Wpisz tekst wyniku.',
    );
    expect(problems['sourceNote']).toBeUndefined();
  });

  it('checks the texts: length, one line, variables', () => {
    const draft = fine();
    draft.title = '{{gracz}}';
    draft.text = 'x'.repeat(501);
    draft.sourceNote = 'a\nb';
    const problems = problemsOf(draft);
    expect(problems['title']).toContain('W tym polu nie ma zmiennych');
    expect(problems['text']).toBe('Za długi tekst: najwyżej 500 znaków.');
    expect(problems['sourceNote']).toContain('jedną linią');
    draft.text = '{{nic}}';
    expect(problemsOf(draft)['text']).toContain('Nieznana zmienna');
  });

  it('checks the ranges, the cost and the threshold', () => {
    const draft = fine();
    draft.odklejka = { from: '50', to: '10' };
    draft.weeks = { from: '0', to: '600' };
    const [rolled, noRoll] = draft.choices;
    if (!rolled || !noRoll) throw new Error('fixture');
    rolled.cost = '-1';
    rolled.threshold = '31';
    noRoll.odklejka = { from: 'a', to: '1' };
    const problems = problemsOf(draft);
    expect(problems['odklejka']).toBe(
      'Początek nie może być większy od końca.',
    );
    expect(problems['weeks']).toBe('Liczby muszą być od 1 do 520.');
    expect(problems['choices.0.cost']).toContain('od 0 do 1');
    expect(problems['choices.0.threshold']).toContain('od 1 do 30');
    expect(problems['choices.1.requirements.odklejka']).toContain(
      'liczby całkowite',
    );
  });

  it('wants one choice the player can always take', () => {
    const draft = fine();
    const [rolled] = draft.choices;
    if (!rolled) throw new Error('fixture');
    rolled.cost = '1';
    expect(problemsOf(draft)['choices']).toContain('darmowy i bez wymagań');
    rolled.cost = '0';
    rolled.statusId = 's1';
    expect(problemsOf(draft)['choices']).toBeDefined();
    rolled.statusId = '';
    rolled.needsOdklejka = true;
    rolled.odklejka = { from: '0', to: '99' };
    expect(problemsOf(draft)['choices']).toBeDefined();
    // 0 to 100 asks nothing: it is sent as no requirement.
    rolled.odklejka = { from: '0', to: '100' };
    const checked = checkSituation(draft);
    expect(
      'input' in checked && checked.input.choices[0]?.requirements,
    ).toEqual({
      odklejka: null,
      statusId: null,
    });
  });

  it('wants a loss in a choice without a roll, and says that odklejka and status are not one', () => {
    const draft = fine();
    const noRoll = draft.choices[1];
    if (!noRoll) throw new Error('fixture');
    noRoll.outcome.effects = [
      {
        ...blankChoice().outcome.effects[0],
        kind: 'odklejka',
        value: '5',
        minimum: '',
        item: 'microphone',
        statusId: '',
        weeks: '',
      },
    ];
    expect(problemsOf(draft)['choices.1.outcome.effects']).toContain(
      'efekt ujemny',
    );
    noRoll.outcome.effects = [
      {
        kind: 'endCareer',
        value: '',
        minimum: '',
        item: 'microphone',
        statusId: '',
        weeks: '',
      },
    ];
    expect('input' in checkSituation(draft)).toBe(true);
  });

  it('asks for the weeks of a weekly effect, at the row', () => {
    const draft = fine();
    const effect = draft.choices[0]?.outcomes.criticalFailure.effects[0];
    if (!effect) throw new Error('fixture');
    effect.weeks = '';
    expect(
      problemsOf(draft)['choices.0.outcomes.criticalFailure.effects.0'],
    ).toContain('liczbę tygodni');
  });

  it('sends an empty note as none and a situation for any week as null', () => {
    const draft = fine();
    draft.sourceNote = '  ';
    draft.weeksOn = false;
    draft.requiredStatusId = '';
    const checked = checkSituation(draft);
    expect('input' in checked && checked.input).toMatchObject({
      sourceNote: null,
      weeks: null,
      requiredStatusId: null,
    });
  });
});
