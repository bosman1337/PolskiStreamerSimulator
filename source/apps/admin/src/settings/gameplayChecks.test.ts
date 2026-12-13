import { describe, expect, it } from 'vitest';
import { SETTINGS } from '../test/settings';
import {
  blankStartingPoint,
  checkGameplay,
  levelCount,
  toForm,
  type GameplayForm,
} from './gameplayChecks';

function problemsOf(form: GameplayForm) {
  const checked = checkGameplay(form);
  if ('settings' in checked) throw new Error('expected problems');
  return checked.problems;
}

describe('checkGameplay', () => {
  it('hands the settings back as they were, for the defaults', () => {
    expect(checkGameplay(toForm(SETTINGS))).toEqual({ settings: SETTINGS });
  });

  it('reads numbers typed with spaces and trims a name', () => {
    const form = toForm(SETTINGS);
    form.numbers.livingCosts = ' 1 500 ';
    form.startingPoints[0]!.name = '  Garaż  ';
    const checked = checkGameplay(form);

    expect('settings' in checked && checked.settings.livingCosts).toBe(1500);
    expect(
      'settings' in checked && checked.settings.startingPoints[0]?.name,
    ).toBe('Garaż');
  });

  it('names every wrong field at once, by the path the API uses', () => {
    const form = toForm(SETTINGS);
    form.numbers.careerLengthWeeks = '0';
    form.numbers.sponsorChancePercent = '101';
    form.upgradePrices[1] = '-5';
    form.rollModifiers[4] = '21';
    form.startingPoints[1]!.subscriptions = 'dużo';
    form.scoreWeights.week = '-1';

    expect(Object.keys(problemsOf(form)).sort()).toEqual(
      [
        'careerLengthWeeks',
        'equipment.rollModifiers.4',
        'equipment.upgradePrices.1',
        'scoreWeights.week',
        'sponsorChancePercent',
        'startingPoints.1.subscriptions',
      ].sort(),
    );
  });

  it('follows the maximum level: the lists and the levels of the starting points', () => {
    const form = toForm(SETTINGS);
    form.maxLevel = '3';
    form.upgradePrices = ['500', '1500'];
    form.rollModifiers = ['0', '1', '2'];
    form.startingPoints[0]!.equipment.camera = '4';

    expect(levelCount('3')).toBe(3);
    expect(problemsOf(form)).toEqual({
      'startingPoints.0.equipment.camera': expect.stringMatching(/od 1 do 3/),
    });
  });

  it('leaves the lists alone while the maximum level is not a valid number', () => {
    const form = toForm(SETTINGS);
    form.maxLevel = '';

    expect(levelCount('')).toBeNull();
    expect(Object.keys(problemsOf(form))).toEqual(['equipment.maxLevel']);
  });

  it('refuses level 6: the database keeps the levels 1 to 5', () => {
    const form = toForm(SETTINGS);
    form.maxLevel = '6';

    expect(levelCount('6')).toBeNull();
    expect(problemsOf(form)['equipment.maxLevel']).toMatch(/od 1 do 5/);
  });

  it('refuses a bankruptcy limit above the money of a starting point', () => {
    const form = toForm(SETTINGS);
    form.numbers.bankruptcyLimit = '600';

    expect(problemsOf(form)['bankruptcyLimit']).toMatch(/punktu startu 2/);
  });

  it('refuses a bankruptcy limit that is not above the lowest money in the game', () => {
    const form = toForm(SETTINGS);
    form.numbers.bankruptcyLimit = '-100000000';

    expect(problemsOf(form)['bankruptcyLimit']).toMatch(/od -?99/);
  });

  it('refuses a repeated id or name, ignoring case, and a bad id', () => {
    const form = toForm(SETTINGS);
    form.startingPoints[1]!.id = 'easy';
    form.startingPoints[1]!.name = 'ODŁOŻONE Z MAGAZYNU';
    expect(problemsOf(form)).toEqual({
      'startingPoints.1.id': expect.stringMatching(/już jest/),
      'startingPoints.1.name': expect.stringMatching(/już jest/),
    });

    form.startingPoints[1]!.id = 'Trudny';
    expect(problemsOf(form)['startingPoints.1.id']).toMatch(/Małe litery/);
  });

  it('refuses a name with a placeholder, a line break or too many characters', () => {
    const form = toForm(SETTINGS);
    form.startingPoints[0]!.name = '{{gracz}}';
    expect(problemsOf(form)['startingPoints.0.name']).toBeTruthy();
    form.startingPoints[0]!.name = 'a\nb';
    expect(problemsOf(form)['startingPoints.0.name']).toMatch(/linią/);
    form.startingPoints[0]!.name = 'a'.repeat(61);
    expect(problemsOf(form)['startingPoints.0.name']).toMatch(/60/);
  });

  it('needs at least one starting point and a filled-in new one', () => {
    const form = toForm(SETTINGS);
    form.startingPoints = [];
    expect(problemsOf(form)['startingPoints']).toMatch(/od 1 do 10/);

    const added = toForm(SETTINGS);
    added.startingPoints.push(blankStartingPoint(added.nextKey));
    expect(Object.keys(problemsOf(added)).sort()).toEqual([
      'startingPoints.2.id',
      'startingPoints.2.name',
    ]);
  });

  it('refuses more than ten starting points', () => {
    const form = toForm(SETTINGS);
    for (let index = 0; index < 9; index += 1) {
      form.startingPoints.push({
        ...blankStartingPoint(form.nextKey + index),
        id: `p${index}`,
        name: `Punkt ${index}`,
      });
    }

    expect(problemsOf(form)['startingPoints']).toMatch(/od 1 do 10/);
  });
});
