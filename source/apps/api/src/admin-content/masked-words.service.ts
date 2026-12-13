import { Injectable } from '@nestjs/common';
import type {
  AdminContentList,
  AdminMaskedWord,
  AdminMaskedWordInput,
} from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import {
  conflict,
  isMissingRow,
  isUniqueViolation,
  notFound,
  sortedByText,
} from './content-http.js';

interface WordRow {
  id: string;
  word: string;
  isStem: boolean;
}

const SELECT = { id: true, word: true, isStem: true } as const;

function view(row: WordRow): AdminMaskedWord {
  return { id: row.id, word: row.word, stem: row.isStem };
}

function columns(input: AdminMaskedWordInput) {
  return { word: input.word, isStem: input.stem };
}

function duplicate(error: unknown): never {
  if (isUniqueViolation(error)) {
    throw conflict('The word is on the list already.');
  }
  if (isMissingRow(error)) throw notFound();
  throw error;
}

/** Masked words of the content API (docs/16-admin-content.md). */
@Injectable()
export class MaskedWordsService {
  constructor(private readonly database: DatabaseService) {}

  async list(): Promise<AdminContentList<AdminMaskedWord>> {
    const rows = await this.database.client.maskedWord.findMany({
      select: SELECT,
    });
    return { items: sortedByText(rows, (row) => row.word).map(view) };
  }

  async get(id: string): Promise<AdminMaskedWord> {
    const row = await this.database.client.maskedWord.findUnique({
      where: { id },
      select: SELECT,
    });
    if (row === null) throw notFound();
    return view(row);
  }

  async create(input: AdminMaskedWordInput): Promise<AdminMaskedWord> {
    try {
      return view(
        await this.database.client.maskedWord.create({
          data: columns(input),
          select: SELECT,
        }),
      );
    } catch (error) {
      return duplicate(error);
    }
  }

  async update(
    id: string,
    input: AdminMaskedWordInput,
  ): Promise<AdminMaskedWord> {
    try {
      return view(
        await this.database.client.maskedWord.update({
          where: { id },
          data: columns(input),
          select: SELECT,
        }),
      );
    } catch (error) {
      return duplicate(error);
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await this.database.client.maskedWord.delete({ where: { id } });
    } catch (error) {
      if (isMissingRow(error)) throw notFound();
      throw error;
    }
  }
}
