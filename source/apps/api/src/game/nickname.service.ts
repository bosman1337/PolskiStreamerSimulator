import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ApiException } from '../errors/api-error.js';
import { generateNickname, type Random } from '../rules/index.js';
import { ContentService } from './content.service.js';
import { GameSettingsService } from './game-settings.service.js';
import { RANDOM } from './secure-random.js';

@Injectable()
export class NicknameService {
  constructor(
    private readonly content: ContentService,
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
      this.content.phrases(),
      streamerMode ? this.content.maskedWords() : Promise.resolve(undefined),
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
}
