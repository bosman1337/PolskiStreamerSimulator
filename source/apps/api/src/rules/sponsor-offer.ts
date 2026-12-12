import type { CareerState, GameplaySettings, Sponsor } from '@pss/shared';
import type { Random } from './random.js';

/**
 * The sponsor check of the current week (docs/rules/rul-5-sponsor-offer.md): the offered
 * sponsor, or null. It comes in the weeks that are a multiple of `sponsorIntervalWeeks`, never
 * while a sponsor is active, with the chance `sponsorChancePercent`, and picks among the sponsors
 * whose odklejka range contains the player's odklejka, both ends included. The caller leaves out
 * removed sponsors; the candidates keep the order of `sponsors`.
 *
 * Draws: none outside a check week or with an active sponsor; one when the chance fails or no
 * sponsor matches; two for an offer (the chance, then `random.int(0, n - 1)`, even for one
 * candidate).
 */
export function drawSponsorOffer(
  sponsors: readonly Sponsor[],
  state: CareerState,
  settings: GameplaySettings,
  random: Random,
): Sponsor | null {
  if (state.endReason !== null) {
    throw new RangeError(`the career has ended (${state.endReason})`);
  }
  const { week } = state;
  if (
    !Number.isInteger(week) ||
    week < 1 ||
    week > settings.careerLengthWeeks
  ) {
    throw new RangeError(
      `week ${week} is outside 1..${settings.careerLengthWeeks}`,
    );
  }
  if (
    week % settings.sponsorIntervalWeeks !== 0 ||
    state.activeSponsor !== null
  ) {
    return null;
  }
  if (random.int(1, 100) > settings.sponsorChancePercent) return null;

  const { odklejka } = state.stats;
  const candidates = sponsors.filter(
    (sponsor) =>
      sponsor.odklejka.from <= odklejka && odklejka <= sponsor.odklejka.to,
  );
  if (candidates.length === 0) return null;
  return candidates[random.int(0, candidates.length - 1)]!;
}
