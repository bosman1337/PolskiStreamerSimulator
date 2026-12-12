import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { MaskedWord, NicknamePhrase } from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import { ApiException } from '../errors/api-error.js';
import { generateNickname, type Random } from '../rules/index.js';
import { GameSettingsService } from './game-settings.service.js';
import { RANDOM } from './secure-random.js';

@Injectable()
export class NicknameService {
  constructor(
    private readonly database: DatabaseService,
    private readonly settings: GameSettingsService,
    @Inject(RANDOM) private readonly random: Random,
  ) {}

  /**
   * A nickname for the nickname field, from the phrase list within the length limits. With
   * streamer-friendly mode on, it is never one that the mode would mask. A phrase list that is
   * empty or too small to make a nickname is a gap in the content, not a mistake of the
   * caller, so it is answered with 503 (`service_unavailable`): the player can still type one.
   */
  async generate(streamerMode: boolean): Promise<string> {
    const [other, phrases, maskedWords] = await Promise.all([
      this.settings.other(),
      this.phrases(),
      streamerMode ? this.maskedWords() : Promise.resolve(undefined),
    ]);
    try {
      return generateNickname(phrases, [], other, this.random, maskedWords);
    } catch {
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'service_unavailable',
        'No nickname can be generated now.',
      );
    }
  }

  private async phrases(): Promise<NicknamePhrase[]> {
    const rows = await this.database.client.nicknamePhrase.findMany({
      // In text order, so the order does not depend on the random ids and a draw of index n
      // always means the same phrase.
      orderBy: [{ text: 'asc' }, { id: 'asc' }],
      select: { id: true, text: true, kind: true },
    });
    return rows;
  }

  private async maskedWords(): Promise<MaskedWord[]> {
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
