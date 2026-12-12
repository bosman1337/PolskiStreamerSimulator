import {
  EQUIPMENT_ITEMS,
  type CareerLogEntry,
  type CareerState,
  type CareerStats,
  type EndReason,
  type GameplaySettings,
  type ScoreBreakdown,
  type Situation,
  type Sponsor,
  type StartingPoint,
  type Status,
  type StatusId,
} from '@pss/shared';
import {
  acceptSponsor,
  applyOutcome,
  calculateScore,
  checkFacts,
  drawSituation,
  drawSponsorOffer,
  payChoiceCost,
  rollCheck,
  rollExtraSituation,
  settleWeek,
  weeksSurvived,
  type Random,
} from '../rules/index.js';
import {
  acceptsSponsor,
  buyEquipment,
  pickChoice,
  type SimulatedPlayer,
} from './player.js';

/** The content a simulated career plays, as the admin panel would hold it. */
export interface SimulationContent {
  situations: readonly Situation[];
  sponsors: readonly Sponsor[];
  statuses: ReadonlyMap<StatusId, Status>;
}

/** How one simulated career ended. */
export interface CareerResult {
  endReason: EndReason;
  /** The week the career ended in. */
  endWeek: number;
  stats: CareerStats;
  score: ScoreBreakdown;
  /** Every equipment item is at the maximum level at the end. */
  maxedEquipment: boolean;
}

type History = Pick<CareerLogEntry, 'situationId' | 'week'>[];

/**
 * Plays one career with the rules module, each week in the order of docs/02-core-loop.md: the
 * sponsor check, the week's situation and maybe the extra one, the weekly settlement, then
 * equipment between streams. `player` makes the decisions; every chance comes from `random`.
 */
export function simulateCareer(
  settings: GameplaySettings,
  startingPoint: StartingPoint,
  content: SimulationContent,
  player: SimulatedPlayer,
  random: Random,
): CareerResult {
  const history: History = [];
  let state: CareerState = {
    week: 1,
    stats: {
      money: startingPoint.money,
      subscriptions: startingPoint.subscriptions,
      odklejka: settings.startingOdklejka,
      equipment: { ...startingPoint.equipment },
    },
    activeEffects: [],
    statusIds: [],
    activeSponsor: null,
    endReason: null,
  };
  let endedInSettlement = false;
  let endReason: EndReason | null = null;
  while (endReason === null) {
    state = playStreams(state, content, history, settings, player, random);
    if (state.endReason === null) {
      state = settleWeek(state, settings).state;
      endedInSettlement = state.endReason !== null;
    }
    endReason = state.endReason;
    if (endReason === null) {
      state = {
        ...buyEquipment(state, settings, player.reserve),
        week: state.week + 1,
      };
    }
  }

  const { stats } = state;
  return {
    endReason,
    endWeek: state.week,
    stats,
    score: calculateScore(
      stats,
      weeksSurvived(state.week, endedInSettlement),
      settings.scoreWeights,
      startingPoint.scoreMultiplierPercent,
    ),
    maxedEquipment: EQUIPMENT_ITEMS.every(
      (item) => stats.equipment[item] === settings.equipment.maxLevel,
    ),
  };
}

/** The week before its settlement: the sponsor check, the situation and maybe the extra one. */
function playStreams(
  start: CareerState,
  content: SimulationContent,
  history: History,
  settings: GameplaySettings,
  player: SimulatedPlayer,
  random: Random,
): CareerState {
  let state = start;
  const offer = drawSponsorOffer(content.sponsors, state, settings, random);
  if (offer !== null && acceptsSponsor(offer, state, settings)) {
    state = acceptSponsor(state, offer, content.statuses, settings);
    if (state.endReason !== null) return state;
  }
  state = playSituation(state, content, history, settings, player, random);
  if (state.endReason !== null || !rollExtraSituation(settings, random)) {
    return state;
  }
  return playSituation(state, content, history, settings, player, random);
}

/** Draws a situation, takes a choice, pays its cost and applies the outcome. */
function playSituation(
  state: CareerState,
  content: SimulationContent,
  history: History,
  settings: GameplaySettings,
  player: SimulatedPlayer,
  random: Random,
): CareerState {
  const situation = drawSituation(
    content.situations,
    state,
    history,
    settings,
    random,
  );
  if (situation === null) return state;
  history.push({ situationId: situation.id, week: state.week });
  const choice = pickChoice(situation, state, settings, player.choice, random);
  const paid = payChoiceCost(state, choice.cost);
  const outcome =
    choice.kind === 'rolled'
      ? choice.outcomes[
          rollCheck(
            checkFacts(choice, paid.stats.equipment, settings.equipment),
            random,
          ).tier
        ]
      : choice.outcome;
  return applyOutcome(paid, outcome.effects, content.statuses, settings);
}
