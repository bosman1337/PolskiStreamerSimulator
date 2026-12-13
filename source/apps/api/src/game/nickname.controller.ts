import { Controller, Get, Req } from '@nestjs/common';
import type { NicknameResponse } from '@pss/shared';
import type { Request } from 'express';
import { NicknameService } from './nickname.service.js';
import { streamerModeRequested } from './streamer-mode.js';

/** `GET /api/nickname`: a generated nickname for the character creation form. */
@Controller('nickname')
export class NicknameController {
  constructor(private readonly nicknames: NicknameService) {}

  @Get()
  async nickname(@Req() request: Request): Promise<NicknameResponse> {
    return {
      nickname: await this.nicknames.generate(streamerModeRequested(request)),
    };
  }
}
