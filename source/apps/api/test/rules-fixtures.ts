import type { CareerState, Sponsor, Status, StatusId } from '@pss/shared';

/**
 * The career of the mockups at week 14, before the duel (docs/rules/rul-2-effects.md,
 * "The career of the mockups"): Energetyk Byk is the active sponsor for 2 more weeks.
 */
export const duelState: CareerState = {
  week: 14,
  stats: {
    money: 1850,
    subscriptions: 320,
    odklejka: 35,
    equipment: { microphone: 2, camera: 1, computer: 4, monitor: 1 },
  },
  activeEffects: [
    {
      effect: { kind: 'weeklyPayment', amount: 300 },
      weeksLeft: 2,
      source: { kind: 'sponsor', sponsorId: 'byk', name: 'Energetyk Byk' },
    },
  ],
  statusIds: [],
  activeSponsor: { sponsorId: 'byk', name: 'Energetyk Byk', weeksLeft: 2 },
  endReason: null,
};

export const PARTNER_NETWORK: Status = {
  id: 'partner-network',
  name: 'Sieć Partnerów Streamu',
  description: 'Jesteś w sieci partnerskiej.',
  effects: [{ kind: 'weeklyPayment', amount: 150 }],
};

/** The statuses the effects of the tests can grant. */
export const STATUSES: ReadonlyMap<StatusId, Status> = new Map([
  [PARTNER_NETWORK.id, PARTNER_NETWORK],
]);

/** The sponsor of the mockups. */
export const BYK: Sponsor = {
  id: 'byk',
  name: 'Energetyk Byk',
  description: 'Napój energetyczny szuka twarzy kampanii.',
  odklejka: { from: 40, to: 100 },
  effects: [
    { kind: 'weeklyPayment', amount: 300 },
    { kind: 'odklejka', amount: 5 },
  ],
};

/** `state` with some stats replaced. */
export function withStats(
  state: CareerState,
  stats: Partial<CareerState['stats']>,
): CareerState {
  return { ...state, stats: { ...state.stats, ...stats } };
}
