import { describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../database/database.service.js';
import {
  ContentService,
  situationOf,
  type SituationRow,
} from './content.service.js';

const findMany = vi.fn();
const database = {
  client: { status: { findMany } },
} as unknown as DatabaseService;

describe('ContentService', () => {
  it('reads the named statuses, hidden ones included', async () => {
    findMany.mockResolvedValue([
      { id: 's1', name: 'Partner', description: '', effects: [] },
    ]);

    const statuses = await new ContentService(database).statuses(['s1']);

    expect(statuses.get('s1')).toEqual({
      id: 's1',
      name: 'Partner',
      description: '',
      effects: [],
    });
    expect(findMany).toHaveBeenCalledWith({ where: { id: { in: ['s1'] } } });
  });
});

describe('situationOf', () => {
  const base = {
    id: 'sit-1',
    internalTitle: 'Title',
    text: 'Text',
    enabled: true,
    odklejkaMin: 0,
    odklejkaMax: 100,
    weekMin: null,
    weekMax: null,
    requiredStatusId: null,
    priority: false,
    sourceNote: null,
  };

  it('refuses a choice without a roll that has no single outcome', () => {
    const row = {
      ...base,
      choices: [
        {
          id: 'c1',
          label: 'Go',
          cost: 0,
          odklejkaMin: null,
          odklejkaMax: null,
          requiredStatusId: null,
          noRoll: true,
          situationType: null,
          threshold: null,
          outcomes: [],
        },
      ],
    } as unknown as SituationRow;

    expect(() => situationOf(row)).toThrow('has no single outcome');
  });

  it('refuses a rolled choice without a type or a threshold', () => {
    const row = {
      ...base,
      choices: [
        {
          id: 'c1',
          label: 'Go',
          cost: 0,
          odklejkaMin: null,
          odklejkaMax: null,
          requiredStatusId: null,
          noRoll: false,
          situationType: null,
          threshold: null,
          outcomes: [],
        },
      ],
    } as unknown as SituationRow;

    expect(() => situationOf(row)).toThrow('has no type or threshold');
  });
});
