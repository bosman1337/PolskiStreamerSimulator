import { Injectable } from '@nestjs/common';
import type {
  AdminContentList,
  AdminNicknamePhrase,
  AdminNicknamePhraseInput,
} from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import { ValidationException } from '../errors/api-error.js';
import { GameSettingsService } from '../game/game-settings.service.js';
import {
  conflict,
  isMissingRow,
  isUniqueViolation,
  notFound,
  sortedByText,
} from './content-http.js';

/**
 * One lock for the writes of phrases: the checks below read the whole list, then write. A change
 * of the nickname limits takes it too (docs/17-admin-settings.md), so the length checks of a
 * phrase run after it.
 */
export const PHRASES_LOCK =
  'SELECT 1 FROM (SELECT pg_advisory_xact_lock(7301)) AS locked';

/** The phrase longest than this cannot be a part of a nickname: beginning, `_`, ending. */
const NICKNAME_JOINT = 2;

/** The kind a phrase is joined with in a nickname. */
const OTHER_KIND = { beginning: 'ending', ending: 'beginning' } as const;

/** A text that does not fit the nickname limits: a 400 on `text`, giving the bound only. */
function textLength(message: string): ValidationException {
  return new ValidationException([{ path: 'text', message }]);
}

interface PhraseRow {
  id: string;
  text: string;
  kind: 'beginning' | 'ending';
  updatedByLogin: string | null;
}

/** The listed masked words the text holds anywhere inside, whatever the case. */
export function maskedWordsIn(
  text: string,
  words: readonly string[],
): string[] {
  const lower = text.toLowerCase();
  return words.filter((word) => word.length > 0 && lower.includes(word));
}

/** Nickname phrases of the content API (docs/16-admin-content.md). */
@Injectable()
export class NicknamePhrasesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly settings: GameSettingsService,
  ) {}

  private async maskedWordList(): Promise<string[]> {
    const rows = await this.database.client.maskedWord.findMany({
      select: { word: true, id: true },
    });
    return sortedByText(rows, (row) => row.word).map((row) => row.word);
  }

  private view(row: PhraseRow, words: readonly string[]): AdminNicknamePhrase {
    return {
      id: row.id,
      text: row.text,
      kind: row.kind,
      maskedWords: maskedWordsIn(row.text, words),
      updatedByLogin: row.updatedByLogin,
    };
  }

  async list(): Promise<AdminContentList<AdminNicknamePhrase>> {
    const [rows, words] = await Promise.all([
      this.database.client.nicknamePhrase.findMany({
        select: { id: true, text: true, kind: true, updatedByLogin: true },
      }),
      this.maskedWordList(),
    ]);
    return {
      items: sortedByText(rows, (row) => row.text).map((row) =>
        this.view(row, words),
      ),
    };
  }

  async get(id: string): Promise<AdminNicknamePhrase> {
    const row = await this.database.client.nicknamePhrase.findUnique({
      where: { id },
      select: { id: true, text: true, kind: true, updatedByLogin: true },
    });
    if (row === null) throw notFound();
    return this.view(row, await this.maskedWordList());
  }

  /**
   * The text must fit the nickname limits (docs/16-admin-content.md, "Nickname phrases"). With
   * the underscore and one letter of the other part, the nickname is at most the longest one.
   * With the underscore and the shortest phrase of the other kind, it is at least the shortest
   * one, so no nickname the generator draws is too short. Read after the lock: a change of the
   * limits waits for it, so the limits read here are the ones that stay.
   */
  private async checkLength(
    tx: Transaction,
    input: AdminNicknamePhraseInput,
    ownId?: string,
  ): Promise<void> {
    const limits = await this.settings.other(tx);
    const length = [...input.text].length;
    const longest = limits.nicknameMaxLength - NICKNAME_JOINT;
    if (length > longest) {
      throw textLength(`The text can have at most ${longest} characters.`);
    }
    const others = await tx.nicknamePhrase.findMany({
      where: {
        kind: OTHER_KIND[input.kind],
        ...(ownId === undefined ? {} : { id: { not: ownId } }),
      },
      select: { text: true },
    });
    // Without a phrase of the other kind the generator builds nothing to compare.
    if (others.length === 0) return;
    const shortestOther = Math.min(
      ...others.map((row) => [...row.text].length),
    );
    const shortest = limits.nicknameMinLength - 1 - shortestOther;
    if (length < shortest) {
      throw textLength(`The text needs at least ${shortest} characters.`);
    }
  }

  async create(
    input: AdminNicknamePhraseInput,
    author: string,
  ): Promise<AdminNicknamePhrase> {
    const row = await this.database.client
      .$transaction(async (tx) => {
        await tx.$queryRawUnsafe(PHRASES_LOCK);
        await this.checkLength(tx, input);
        await this.requireNew(tx, input);
        return tx.nicknamePhrase.create({
          data: { ...input, updatedByLogin: author },
          select: { id: true, text: true, kind: true, updatedByLogin: true },
        });
      })
      .catch(rethrowDuplicate);
    return this.view(row, await this.maskedWordList());
  }

  async update(
    id: string,
    input: AdminNicknamePhraseInput,
    author: string,
  ): Promise<AdminNicknamePhrase> {
    const row = await this.database.client
      .$transaction(async (tx) => {
        await tx.$queryRawUnsafe(PHRASES_LOCK);
        await this.checkLength(tx, input, id);
        const stored = await tx.nicknamePhrase.findUnique({
          where: { id },
          select: { kind: true },
        });
        if (stored === null) throw notFound();
        if (stored.kind !== input.kind)
          await this.requireAnother(tx, id, stored.kind);
        await this.requireNew(tx, input, id);
        return tx.nicknamePhrase.update({
          where: { id },
          data: { ...input, updatedByLogin: author },
          select: { id: true, text: true, kind: true, updatedByLogin: true },
        });
      })
      .catch(rethrowDuplicate);
    return this.view(row, await this.maskedWordList());
  }

  async remove(id: string): Promise<void> {
    await this.database.client.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(PHRASES_LOCK);
      const stored = await tx.nicknamePhrase.findUnique({
        where: { id },
        select: { kind: true },
      });
      if (stored === null) throw notFound();
      await this.requireAnother(tx, id, stored.kind);
      try {
        await tx.nicknamePhrase.delete({ where: { id } });
      } catch (error) {
        if (isMissingRow(error)) throw notFound();
        throw error;
      }
    });
  }

  /** The same kind and text, whatever the case, is a duplicate (the database has the exact one). */
  private async requireNew(
    tx: Transaction,
    input: AdminNicknamePhraseInput,
    ownId?: string,
  ): Promise<void> {
    const same = await tx.nicknamePhrase.findMany({
      where: { kind: input.kind },
      select: { id: true, text: true },
    });
    const wanted = input.text.toLowerCase();
    if (
      same.some((row) => row.id !== ownId && row.text.toLowerCase() === wanted)
    ) {
      throw conflict('The phrase is on the list already.');
    }
  }

  /** The game needs a beginning and an ending: another phrase of this kind must stay. */
  private async requireAnother(
    tx: Transaction,
    id: string,
    kind: 'beginning' | 'ending',
  ): Promise<void> {
    const others = await tx.nicknamePhrase.count({
      where: { kind, id: { not: id } },
    });
    if (others === 0) {
      throw conflict(
        'At least one beginning and one ending of nicknames must stay.',
      );
    }
  }
}

type Transaction = Parameters<
  Parameters<DatabaseService['client']['$transaction']>[0]
>[0];

/** The unique index may refuse what the check above let by (the same text, a race). */
function rethrowDuplicate(error: unknown): never {
  if (isUniqueViolation(error))
    throw conflict('The phrase is on the list already.');
  throw error;
}
