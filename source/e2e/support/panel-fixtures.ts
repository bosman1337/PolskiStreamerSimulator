// Plain data of the panel's own unit tests plus a few rows for the lists, so the tables
// are checked with something in them. Only types and plain data are imported from there.
import type {
  AdminAccount,
  AdminChatMessage,
  AdminMaskedWord,
  AdminNicknamePhrase,
  AdminRankingEntry,
  AdminRankingEntryDetail,
  AdminRankingPage,
  AdminSession,
  AdminSituation,
  AdminSituationSummary,
  AdminSponsor,
  AdminStatus,
} from '@pss/shared';
import { careerAt } from '../../apps/game/src/test/career.ts';
import { FULL_SITUATION } from '../../apps/admin/src/test/situations.ts';
import {
  OTHER,
  SETTINGS,
  versionOf,
} from '../../apps/admin/src/test/settings.ts';

export { OTHER, SETTINGS, versionOf };

export const SUPERADMIN: AdminSession = {
  login: 'wlasciciel',
  role: 'superadmin',
  mustChangePassword: false,
};

export const ADMIN: AdminSession = {
  login: 'ala',
  role: 'admin',
  mustChangePassword: false,
};

const STAMP = {
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  updatedByLogin: 'ala',
};

const listed: Partial<AdminSituation> = { ...FULL_SITUATION };
delete listed.text;
delete listed.sourceNote;
delete listed.choices;
export const SITUATION = listed as AdminSituationSummary;

export const STATUS: AdminStatus = {
  id: 's2',
  name: 'Zbanowany na tydzień',
  description: 'Platforma wstrzymała kanał.',
  effects: [{ kind: 'weeklyPayment', amount: -200 }],
  hidden: false,
  ...STAMP,
};

export const SPONSOR: AdminSponsor = {
  id: 'sp1',
  name: 'Kebab King',
  description: 'Reklama kebaba na streamie.',
  odklejka: { from: 0, to: 60 },
  effects: [{ kind: 'weeklyPayment', amount: 300 }],
  hidden: false,
  ...STAMP,
};

export const PHRASE: AdminNicknamePhrase = {
  id: 'n1',
  text: 'Szalony',
  kind: 'beginning',
  maskedWords: [],
  updatedByLogin: 'ala',
};

export const CHAT_MESSAGE: AdminChatMessage = {
  id: 'm1',
  text: 'Chat, co tu się dzieje?',
  odklejka: { from: 0, to: 100 },
  moment: 'any',
  updatedByLogin: 'ala',
};

export const MASKED_WORD: AdminMaskedWord = {
  id: 'w1',
  word: 'kurczak',
  stem: true,
  updatedByLogin: 'ala',
};

export const ACCOUNTS: AdminAccount[] = [
  {
    id: 'a0',
    login: 'wlasciciel',
    role: 'superadmin',
    mustChangePassword: false,
    lockedUntil: null,
    createdAt: '2026-12-01T10:00:00Z',
  },
  {
    id: 'a1',
    login: 'ala',
    role: 'admin',
    mustChangePassword: true,
    lockedUntil: null,
    createdAt: '2026-12-02T10:00:00Z',
  },
];

const SCORE_LINE = { value: 10, weight: 2, points: 20 };
const ENTRY: AdminRankingEntry = {
  id: 'e1',
  careerId: 'c1',
  nick: 'KrólKebaba',
  settingsVersion: 2,
  startingPointId: 'hard',
  score: {
    subscriptions: SCORE_LINE,
    money: { value: 1500, weight: 1, points: 1500 },
    equipment: SCORE_LINE,
    weeks: SCORE_LINE,
    sum: 1560,
    multiplierPercent: 200,
    total: 3120,
  },
  finalStats: {
    money: 1500,
    subscriptions: 4200,
    odklejka: 35,
    equipment: { microphone: 2, camera: 1, computer: 3, monitor: 1 },
  },
  endReason: 'completed',
  weeksSurvived: 52,
  createdAt: '2026-12-10T10:00:00Z',
  removal: null,
  place: 1,
  startingPoint: { id: 'hard', name: 'Laptop w pokoju u rodziców' },
  nickMasked: false,
};

export const RANKING_PAGE: AdminRankingPage = {
  settingsVersion: 2,
  current: true,
  versions: [2, 1],
  items: [
    ENTRY,
    {
      ...ENTRY,
      id: 'e2',
      nick: 'Szalony_Kabanos',
      place: null,
      removal: { at: '2026-12-11T09:00:00Z', by: 'ala' },
    },
    // A nick with a banned word: the list marks it with a chip, which axe must see too.
    { ...ENTRY, id: 'e3', nick: 'Cwany_Kebab', place: 2, nickMasked: true },
  ],
  total: 3,
  page: 1,
  pageSize: 25,
};

/** The page of an entry: the summary of its career and what the player did in week 1 and 2. */
export const ENTRY_DETAIL: AdminRankingEntryDetail = {
  entry: ENTRY,
  career: careerAt('summary', 52),
  timeline: [
    {
      kind: 'sponsorAnswer',
      week: 1,
      accepted: true,
      sponsor: { id: 'sp1', name: 'Kebab King' },
      createdAt: '2026-12-10T09:00:00Z',
    },
    {
      kind: 'purchase',
      week: 2,
      item: 'computer',
      level: 3,
      cost: 800,
      createdAt: '2026-12-10T09:40:00Z',
    },
  ],
};
