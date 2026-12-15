import type {
  AdminChatMessage,
  AdminSituationSummary,
  AdminSponsor,
} from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { chatRanges, situationRanges, sponsorRanges } from './ranges';

const STAMP = {
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};
const situation = (
  odklejka: number,
  over: Partial<AdminSituationSummary> = {},
): AdminSituationSummary => ({
  id: `s${odklejka}`,
  title: 'Sytuacja',
  enabled: true,
  odklejka: { from: odklejka, to: odklejka + 5 },
  weeks: null,
  requiredStatusId: null,
  priority: false,
  hidden: false,
  updatedByLogin: null,
  ...STAMP,
  ...over,
});

describe('situationRanges', () => {
  it('takes the situations that are on, shown and without a status, and ignores the weeks', () => {
    expect(
      situationRanges([
        situation(0),
        situation(10, { weeks: { from: 53, to: 60 } }),
        situation(20, { enabled: false }),
        situation(30, { hidden: true }),
        situation(40, { requiredStatusId: 'x' }),
      ]),
    ).toEqual([
      { from: 0, to: 5 },
      { from: 10, to: 15 },
    ]);
  });
});

describe('sponsorRanges', () => {
  it('leaves out the hidden sponsors', () => {
    const sponsor = (hidden: boolean, from: number) =>
      ({ hidden, odklejka: { from, to: from + 1 } }) as AdminSponsor;
    expect(
      sponsorRanges([sponsor(false, 1), sponsor(true, 2), sponsor(false, 3)]),
    ).toEqual([
      { from: 1, to: 2 },
      { from: 3, to: 4 },
    ]);
  });
});

describe('chatRanges', () => {
  it('takes every message, whatever its moment', () => {
    const message = (moment: AdminChatMessage['moment'], from: number) =>
      ({ moment, odklejka: { from, to: 100 } }) as AdminChatMessage;
    expect(chatRanges([message('any', 5), message('critical', 6)])).toEqual([
      { from: 5, to: 100 },
      { from: 6, to: 100 },
    ]);
  });
});
