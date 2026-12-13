// The data of the game's own unit tests, so a screen here shows what the tests of the
// component show. Only types and plain data are imported from there.
import type { RankingTable } from '@pss/shared';
import { gameConfig } from '../../apps/game/src/test/config.ts';
import { careerAt } from '../../apps/game/src/test/career.ts';

export { careerAt, gameConfig };

export const RANKING: RankingTable = {
  settingsVersion: 2,
  current: true,
  versions: [2, 1],
  ownEntryId: null,
  rows: [
    {
      entryId: 'e1',
      position: 1,
      nick: 'KrólKebaba',
      score: 18_420,
      startingPoint: { id: 'hard', name: 'Laptop w pokoju u rodziców' },
    },
    {
      entryId: 'e2',
      position: 2,
      nick: 'Szalony_Kabanos',
      score: 12_100,
      startingPoint: { id: 'normal', name: 'Odłożone z magazynu' },
    },
  ],
};
