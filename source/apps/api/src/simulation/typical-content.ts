import {
  SITUATION_TYPES,
  type Outcome,
  type OutcomeEffect,
  type RolledChoice,
  type Situation,
  type SituationType,
} from '@pss/shared';

/** A change of subscriptions by a percentage, at least `minimum` subscriptions. */
interface PercentGain {
  percent: number;
  minimum: number;
}

/** One difficulty of the guide for authors: its threshold and what a success brings. */
export interface TypicalDifficulty {
  id: string;
  threshold: number;
  criticalSuccess: PercentGain;
  success: PercentGain;
}

/**
 * The typical subscription effects of one choice, the guide for authors in
 * docs/03-stats-and-dice.md ("Typical subscription effects of one choice"). The reward grows
 * with the difficulty; the penalty does not.
 */
export const TYPICAL_DIFFICULTIES: readonly TypicalDifficulty[] = [
  {
    id: 'easy',
    threshold: 8,
    criticalSuccess: { percent: 10, minimum: 12 },
    success: { percent: 4, minimum: 5 },
  },
  {
    id: 'medium',
    threshold: 12,
    criticalSuccess: { percent: 20, minimum: 25 },
    success: { percent: 8, minimum: 10 },
  },
  {
    id: 'hard',
    threshold: 16,
    criticalSuccess: { percent: 30, minimum: 40 },
    success: { percent: 14, minimum: 18 },
  },
  {
    id: 'veryHard',
    threshold: 19,
    criticalSuccess: { percent: 50, minimum: 60 },
    success: { percent: 25, minimum: 30 },
  },
];

/** Every difficulty loses the same share of subscriptions. */
const FAILURE_PERCENT = -5;
const CRITICAL_FAILURE_PERCENT = -15;

/**
 * The typical money penalties of the writing guide in docs/04-events.md: −100 zł on a failure
 * and −300 zł on a critical failure, in risky choices only.
 */
export const TYPICAL_MONEY_PENALTIES = {
  failure: -100,
  criticalFailure: -300,
} as const;

/**
 * A choice is risky from this threshold up: the very hard preset, as the owner decided on
 * 2026-12-12 (docs/15-balance-simulation.md, "Which choices are risky").
 */
export const RISKY_THRESHOLD = 19;

export interface TypicalContentOptions {
  /** Adds TYPICAL_MONEY_PENALTIES to the failures of the risky choices. */
  moneyPenalties: boolean;
}

/** One rolled choice of a situation type and a difficulty, with the typical effects. */
export function typicalChoice(
  id: string,
  situationType: SituationType,
  difficulty: TypicalDifficulty,
  options: TypicalContentOptions,
): RolledChoice {
  const penalised =
    options.moneyPenalties && difficulty.threshold >= RISKY_THRESHOLD;
  const penalty = (amount: number): OutcomeEffect[] =>
    penalised ? [{ kind: 'money', amount }] : [];
  return {
    id,
    label: `${difficulty.id} ${situationType}`,
    cost: 0,
    requirements: { odklejka: null, statusId: null },
    kind: 'rolled',
    situationType,
    threshold: difficulty.threshold,
    outcomes: {
      criticalFailure: outcome([
        percentChange(CRITICAL_FAILURE_PERCENT, null),
        ...penalty(TYPICAL_MONEY_PENALTIES.criticalFailure),
      ]),
      failure: outcome([
        percentChange(FAILURE_PERCENT, null),
        ...penalty(TYPICAL_MONEY_PENALTIES.failure),
      ]),
      success: outcome([
        percentChange(difficulty.success.percent, difficulty.success.minimum),
      ]),
      criticalSuccess: outcome([
        percentChange(
          difficulty.criticalSuccess.percent,
          difficulty.criticalSuccess.minimum,
        ),
      ]),
    },
  };
}

/**
 * The typical content: one situation for every pair of choices, each choice of any situation
 * type and any difficulty (16 × 16 = 256 situations). Drawing an unused one is then drawing two
 * choices of random type and difficulty, as the simulation of docs/03-stats-and-dice.md
 * assumed. Every situation can be drawn in any week and at any odklejka, and offers no status.
 */
export function typicalSituations(options: TypicalContentOptions): Situation[] {
  const kinds = SITUATION_TYPES.flatMap((situationType) =>
    TYPICAL_DIFFICULTIES.map((difficulty) => ({ situationType, difficulty })),
  );
  return kinds.flatMap((first) =>
    kinds.map((second): Situation => {
      const id = `${first.difficulty.id}-${first.situationType}+${second.difficulty.id}-${second.situationType}`;
      return {
        id,
        title: id,
        text: '',
        enabled: true,
        odklejka: { from: 0, to: 100 },
        weeks: null,
        requiredStatusId: null,
        priority: false,
        sourceNote: null,
        choices: [
          typicalChoice(
            `${id}/1`,
            first.situationType,
            first.difficulty,
            options,
          ),
          typicalChoice(
            `${id}/2`,
            second.situationType,
            second.difficulty,
            options,
          ),
        ],
      };
    }),
  );
}

function outcome(effects: OutcomeEffect[]): Outcome {
  return { text: '', effects };
}

function percentChange(percent: number, minimum: number | null): OutcomeEffect {
  return { kind: 'subscriptionsPercent', percent, minimum };
}
