import { Injectable } from '@nestjs/common';
import {
  RESULT_TIERS,
  type ChatMessage,
  type Choice,
  type MaskedWord,
  type NicknamePhrase,
  type NumberRange,
  type Outcome,
  type ResultTier,
  type Situation,
  type Sponsor,
  type Status,
  type StatusId,
} from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  outcomeEffectsSchema,
  sponsorEffectsSchema,
  statusEffectsSchema,
} from './effects-schema.js';

/** A situation with its choices and their outcomes: what `situationOf` reads (also the admin API). */
export const situationWithChoices = {
  include: {
    choices: { orderBy: { position: 'asc' }, include: { outcomes: true } },
  },
} satisfies Prisma.SituationDefaultArgs;

export type SituationRow = Prisma.SituationGetPayload<typeof situationWithChoices>;

/** The end of a range that has no upper (or lower) limit. */
const OPEN_END = Number.MAX_SAFE_INTEGER;

/**
 * Reads the game's content and gives it to the rules in the shapes of `@pss/shared`. Content is
 * never removed, only hidden (`deletedAt`), and a career keeps referring to what it saw, so the
 * lookups by id also return hidden entries; the lists the draws use leave them out.
 */
@Injectable()
export class ContentService {
  constructor(private readonly database: DatabaseService) {}

  /** The situations that can be drawn, in creation order (then id) so a drawn number always means the same one. */
  async drawableSituations(): Promise<Situation[]> {
    const rows = await this.database.client.situation.findMany({
      where: { deletedAt: null, enabled: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      ...situationWithChoices,
    });
    return rows.map(situationOf);
  }

  /** The sponsors that can be offered, in creation order (then id). */
  async offerableSponsors(): Promise<Sponsor[]> {
    const rows = await this.database.client.sponsor.findMany({
      where: { deletedAt: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      odklejka: { from: row.odklejkaMin, to: row.odklejkaMax },
      effects: sponsorEffectsSchema.parse(row.effects),
    }));
  }

  /** The named statuses, hidden ones too, by id. */
  async statuses(
    ids: readonly StatusId[],
  ): Promise<ReadonlyMap<StatusId, Status>> {
    const rows = await this.database.client.status.findMany({
      where: { id: { in: [...ids] } },
    });
    return statusMap(rows);
  }

  /** Every status, hidden ones too: an outcome may grant a status the rules then look up. */
  async allStatuses(): Promise<ReadonlyMap<StatusId, Status>> {
    return statusMap(await this.database.client.status.findMany());
  }

  /** The nickname phrases in text order, so a draw of index n always means the same phrase. */
  phrases(): Promise<NicknamePhrase[]> {
    return this.database.client.nicknamePhrase.findMany({
      orderBy: [{ text: 'asc' }, { id: 'asc' }],
      select: { id: true, text: true, kind: true },
    });
  }

  /**
   * The pool of the chat in creation order (then id), so a drawn number always means the same
   * message. Messages are removed for good, so the pool is just the rows.
   */
  async chatMessages(): Promise<ChatMessage[]> {
    const rows = await this.database.client.chatMessage.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      text: row.text,
      odklejka: { from: row.odklejkaMin, to: row.odklejkaMax },
      moment: row.moment,
    }));
  }

  async maskedWords(): Promise<MaskedWord[]> {
    const rows = await this.database.client.maskedWord.findMany({
      orderBy: { id: 'asc' },
      select: { id: true, word: true, isStem: true },
    });
    return rows.map((row) => ({
      id: row.id,
      word: row.word,
      stem: row.isStem,
    }));
  }
}

function range(
  min: number | null,
  max: number | null,
  fallback: NumberRange,
): NumberRange | null {
  return min === null && max === null
    ? null
    : { from: min ?? fallback.from, to: max ?? fallback.to };
}

export function situationOf(row: SituationRow): Situation {
  return {
    id: row.id,
    title: row.internalTitle,
    text: row.text,
    enabled: row.enabled,
    odklejka: { from: row.odklejkaMin, to: row.odklejkaMax },
    weeks: range(row.weekMin, row.weekMax, { from: 1, to: OPEN_END }),
    requiredStatusId: row.requiredStatusId,
    priority: row.priority,
    sourceNote: row.sourceNote,
    choices: row.choices.map((choice) => choiceOf(row.id, choice)),
  };
}

function choiceOf(
  situationId: string,
  choice: SituationRow['choices'][number],
): Choice {
  const base = {
    id: choice.id,
    label: choice.label,
    cost: choice.cost,
    requirements: {
      odklejka: range(choice.odklejkaMin, choice.odklejkaMax, {
        from: 0,
        to: 100,
      }),
      statusId: choice.requiredStatusId,
    },
  };
  const outcomeOf = (row: { text: string; effects: unknown }): Outcome => ({
    text: row.text,
    effects: outcomeEffectsSchema.parse(row.effects),
  });

  if (choice.noRoll) {
    const only = choice.outcomes[0];
    if (choice.outcomes.length !== 1 || only === undefined) {
      throw new Error(
        `the choice ${choice.id} of situation ${situationId} has no single outcome`,
      );
    }
    return { ...base, kind: 'noRoll', outcome: outcomeOf(only) };
  }
  if (choice.situationType === null || choice.threshold === null) {
    throw new Error(
      `the rolled choice ${choice.id} of situation ${situationId} has no type or threshold`,
    );
  }
  const outcomes = {} as Record<ResultTier, Outcome>;
  for (const tier of RESULT_TIERS) {
    const row = choice.outcomes.find((candidate) => candidate.tier === tier);
    if (row === undefined) {
      throw new Error(
        `the choice ${choice.id} of situation ${situationId} has no ${tier} outcome`,
      );
    }
    outcomes[tier] = outcomeOf(row);
  }
  return {
    ...base,
    kind: 'rolled',
    situationType: choice.situationType,
    threshold: choice.threshold,
    outcomes,
  };
}

function statusMap(
  rows: readonly {
    id: string;
    name: string;
    description: string;
    effects: unknown;
  }[],
): ReadonlyMap<StatusId, Status> {
  return new Map(
    rows.map((row) => [
      row.id,
      {
        id: row.id,
        name: row.name,
        description: row.description,
        effects: statusEffectsSchema.parse(row.effects),
      },
    ]),
  );
}
