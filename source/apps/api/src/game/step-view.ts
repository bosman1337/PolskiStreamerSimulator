import {
  EQUIPMENT_ITEMS,
  RESULT_TIERS,
  type ActiveEffect,
  type CareerState,
  type CareerView,
  type ChatLine,
  type Choice,
  type ChoiceLock,
  type ChoiceView,
  type EffectSource,
  type EffectView,
  type GameplaySettings,
  type Gender,
  type MaskedWord,
  type OutcomeEffect,
  type OutcomeStep,
  type PendingStep,
  type RankingSubmitted,
  type ResultTier,
  type ShopItem,
  type SponsorEffect,
  type StartingPoint,
  type Status,
  type StatusEffect,
  type StatusId,
  type StatusView,
  type WeeklySettlement,
} from '@pss/shared';
import {
  calculateScore,
  ContentError,
  checkFacts,
  fillText,
  maskNickname,
  maskText,
  rollModifier,
  weeksSurvived,
  type Cast,
  type ChatLineRecord,
} from '../rules/index.js';
import { blockersOf } from './choice-policy.js';
import { effectViewOf } from './effect-view.js';
import { upgradeAt } from './shop.js';
import type { StoredOutcome, StoredStep } from './step-record.js';

// Turns a career row and its stored step into the CareerView the game draws
// (docs/08-tech.md, "API"). Nothing here reads the database or draws: the same row, step and
// request always give the same view. The stored step keeps only templates and names, so the
// texts are filled here, and with streamer-friendly mode on every text of the view is masked in
// this one place: the step texts through `fillText`, and the nickname, the names of statuses,
// sponsors and the starting point through the same two rules of the texts module.

/** The career as the view needs it, in the shapes of the rules. */
export interface CareerFacts {
  revision: number;
  nickname: string;
  gender: Gender;
  startingPointId: string;
  settingsVersion: number;
  state: CareerState;
}

export interface ViewInput {
  career: CareerFacts;
  settings: GameplaySettings;
  step: StoredStep;
  /** Every status of the content, hidden ones too: names of held, required and granted ones. */
  statuses: ReadonlyMap<StatusId, Status>;
  /**
   * The names a held status's description is filled with (the viewer completes the cast stored at
   * the grant with the names an edited description added). A status without an entry has none,
   * so a description with a placeholder is a content bug.
   */
  statusCasts: ReadonlyMap<StatusId, Cast>;
  /** The career's ranking entry as it is shown; null while it was not submitted. */
  ranking: Omit<RankingSubmitted, 'submitted'> | null;
  /** The masked words when streamer-friendly mode is on, otherwise null. */
  maskedWords: readonly MaskedWord[] | null;
}

export function renderCareer(input: ViewInput): CareerView {
  const { career, settings } = input;
  const { state } = career;
  const point = startingPointOf(input);
  const text = texts(input);
  return {
    revision: career.revision,
    nickname: text.nick(career.nickname),
    gender: career.gender,
    startingPoint: { id: point.id, name: text.name(point.name) },
    settingsVersion: career.settingsVersion,
    careerLengthWeeks: settings.careerLengthWeeks,
    week: state.week,
    maxEquipmentLevel: settings.equipment.maxLevel,
    stats: state.stats,
    activeEffects: state.activeEffects.map((active) =>
      maskActive(active, text.name),
    ),
    statuses: state.statusIds.map((id) => statusView(id, input)),
    activeSponsor:
      state.activeSponsor === null
        ? null
        : { ...state.activeSponsor, name: text.name(state.activeSponsor.name) },
    step: renderStep(input, point),
  };
}

function startingPointOf(input: ViewInput): StartingPoint {
  const id = input.career.startingPointId;
  const point = input.settings.startingPoints.find((p) => p.id === id);
  if (point === undefined) {
    throw new Error(
      `the settings version ${input.career.settingsVersion} has no starting point ${id}`,
    );
  }
  return point;
}

/** The three ways a text reaches the player: filled from a template, a name, a nickname. */
function texts({ career, maskedWords }: ViewInput) {
  return {
    /** A template of a step or of a status: placeholders filled, then masked as a whole text. */
    fill: (template: string, cast: Cast): string =>
      fillText(
        template,
        { player: { nickname: career.nickname, gender: career.gender }, cast },
        maskedWords,
      ),
    /** The name of a status, a sponsor or a starting point: masked word by word. */
    name: (name: string): string =>
      maskedWords === null ? name : maskText(name, maskedWords),
    /** A nickname: masked as a whole when it holds a listed word anywhere. */
    nick: (nickname: string): string =>
      maskedWords === null ? nickname : maskNickname(nickname, maskedWords),
  };
}

type Name = (name: string) => string;

function maskSource(source: EffectSource, name: Name): EffectSource {
  return source.kind === 'outcome'
    ? source
    : { ...source, name: name(source.name) };
}

function maskActive(active: ActiveEffect, name: Name): ActiveEffect {
  return { ...active, source: maskSource(active.source, name) };
}

function maskSettlement(
  settlement: WeeklySettlement,
  name: Name,
): WeeklySettlement {
  return {
    ...settlement,
    payments: settlement.payments.map((line) => ({
      ...line,
      source: maskSource(line.source, name),
    })),
    expiredEffects: settlement.expiredEffects.map((active) =>
      maskActive(active, name),
    ),
  };
}

function lookup(statuses: ViewInput['statuses'], id: StatusId): Status {
  const status = statuses.get(id);
  if (status === undefined) throw new Error(`the status ${id} does not exist`);
  return status;
}

/** An effect as the player sees it: weekly ones with their duration, grants with the name. */
function effectView(
  effect: OutcomeEffect | SponsorEffect | StatusEffect,
  weeks: number | null,
  input: ViewInput,
): EffectView {
  return effectViewOf(effect, weeks, (id) =>
    texts(input).name(lookup(input.statuses, id).name),
  );
}

/** An effect that was stored as the player saw it: only the status name can be masked. */
function storedEffectView(effect: EffectView, name: Name): EffectView {
  return effect.kind === 'grantStatus'
    ? { ...effect, statusName: name(effect.statusName) }
    : effect;
}

function statusView(id: StatusId, input: ViewInput): StatusView {
  const status = lookup(input.statuses, id);
  const text = texts(input);
  return {
    id,
    name: text.name(status.name),
    description: describe(
      id,
      status.description,
      input.statusCasts.get(id) ?? {},
      text.fill,
    ),
    effects: status.effects.map((effect) => effectView(effect, null, input)),
  };
}

/** Why the choice cannot be taken now; empty when it can. */
function locksOf(choice: Choice, input: ViewInput): ChoiceLock[] {
  return blockersOf(choice, input.career.state).map((blocker) =>
    blocker.reason === 'status'
      ? {
          reason: 'status',
          statusId: blocker.statusId,
          statusName: texts(input).name(
            lookup(input.statuses, blocker.statusId).name,
          ),
        }
      : blocker,
  );
}

function choiceView(choice: Choice, cast: Cast, input: ViewInput): ChoiceView {
  const base = {
    id: choice.id,
    label: texts(input).fill(choice.label, cast),
    cost: choice.cost,
    locks: locksOf(choice, input),
  };
  const effects = (list: OutcomeEffect[]) =>
    list.map((effect) => effectView(effect, null, input));
  if (choice.kind === 'noRoll') {
    return {
      ...base,
      kind: 'noRoll',
      effects: effects(choice.outcome.effects),
    };
  }
  return {
    ...base,
    kind: 'rolled',
    check: checkFacts(
      choice,
      input.career.state.stats.equipment,
      input.settings.equipment,
    ),
    effects: Object.fromEntries(
      RESULT_TIERS.map((tier) => [
        tier,
        effects(choice.outcomes[tier].effects),
      ]),
    ) as Record<ResultTier, EffectView[]>,
  };
}

function shopOf(input: ViewInput): ShopItem[] {
  const { stats } = input.career.state;
  const { equipment } = input.settings;
  return EQUIPMENT_ITEMS.map((item) => {
    const level = stats.equipment[item];
    return {
      item,
      level,
      rollModifier: rollModifier(level, equipment),
      upgrade: upgradeAt(level, stats.money, equipment),
    };
  });
}

/** The lines of the chat: the message with the player's nickname filled in, both masked. */
function chatView(
  lines: readonly ChatLineRecord[],
  input: ViewInput,
): ChatLine[] {
  const text = texts(input);
  return lines.map((line) => ({
    author: text.nick(line.author),
    text: text.fill(line.text, {}),
  }));
}

/**
 * The outcome of a choice as the player saw it: the texts filled with the nickname and the cast
 * the step was made with. The moderation API shows the outcomes of a career's log with it
 * (docs/23-admin-ranking.md), with no masked words.
 */
export function renderOutcome(
  step: StoredOutcome,
  input: ViewInput,
): OutcomeStep {
  const text = texts(input);
  return {
    kind: 'outcome',
    choice: {
      id: step.choice.id,
      label: text.fill(step.choice.label, step.cast),
    },
    check: step.check,
    text: text.fill(step.text, step.cast),
    cost: step.cost,
    effects: step.effects.map((effect) => storedEffectView(effect, text.name)),
    before: step.before,
    after: step.after,
    ending: step.ending,
    chat: chatView(step.chat, input),
  };
}

function renderStep(input: ViewInput, point: StartingPoint): PendingStep {
  const { step, settings } = input;
  const text = texts(input);
  const { state } = input.career;
  switch (step.kind) {
    case 'sponsorOffer':
      return {
        kind: 'sponsorOffer',
        sponsor: {
          id: step.sponsor.id,
          name: text.name(step.sponsor.name),
          description: text.fill(step.sponsor.description, step.cast),
        },
        effects: step.sponsor.effects.map((effect) =>
          effectView(effect, settings.sponsorDurationWeeks, input),
        ),
        durationWeeks: settings.sponsorDurationWeeks,
      };
    case 'situation':
      return {
        kind: 'situation',
        extra: step.extra,
        text: text.fill(step.situation.text, step.cast),
        choices: step.situation.choices.map((choice) =>
          choiceView(choice, step.cast, input),
        ),
        chat: chatView(step.chat, input),
      };
    case 'outcome':
      return renderOutcome(step, input);
    case 'betweenStreams':
      return {
        kind: 'betweenStreams',
        settlement: maskSettlement(step.settlement, text.name),
        shop: shopOf(input),
      };
    case 'summary': {
      if (state.endReason === null) {
        throw new Error('a summary step belongs to a career that has ended');
      }
      const survived = weeksSurvived(state.week, step.lastSettlement !== null);
      return {
        kind: 'summary',
        endReason: state.endReason,
        endingText:
          step.endingText === null
            ? null
            : text.fill(step.endingText, step.cast),
        lastSettlement:
          step.lastSettlement === null
            ? null
            : maskSettlement(step.lastSettlement, text.name),
        weeksSurvived: survived,
        score: calculateScore(
          state.stats,
          survived,
          settings.scoreWeights,
          point.scoreMultiplierPercent,
        ),
        ranking:
          input.ranking === null
            ? {
                submitted: false,
                suggestedNick: text.nick(input.career.nickname),
              }
            : {
                submitted: true,
                ...input.ranking,
                nick: text.nick(input.ranking.nick),
              },
      };
    }
  }
}

/**
 * The description of a held status. A text the content cannot fill is re-thrown naming the status
 * (`status <id>`), so the log says which one to fix; the message never holds data of a player.
 */
function describe(
  id: StatusId,
  template: string,
  cast: Cast,
  fill: (template: string, cast: Cast) => string,
): string {
  try {
    return fill(template, cast);
  } catch (error) {
    if (error instanceof ContentError) {
      throw new ContentError(`status ${id}: ${error.message}`, {
        cause: error,
      });
    }
    throw error;
  }
}
