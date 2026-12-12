import { Injectable } from '@nestjs/common';
import type { CareerView } from '@pss/shared';
import { CareerAccess } from './career-access.js';
import { CareerViewer } from './career-viewer.js';

/**
 * Reads the career a token belongs to and shows it (`GET /api/careers/current`). It writes
 * nothing: the pending step was stored by the call that made it, so reading is the same answer
 * as many times as it is asked.
 */
@Injectable()
export class CurrentCareerService {
  constructor(
    private readonly access: CareerAccess,
    private readonly viewer: CareerViewer,
  ) {}

  /**
   * The state and the pending step of the career of this `Authorization` header. A header that
   * is missing, is not a career token or names no career is 401, all with one answer. A career
   * that has ended is shown too: its pending step is the summary.
   */
  async view(
    authorization: string | undefined,
    streamerMode: boolean,
  ): Promise<CareerView> {
    return this.viewer.render(
      await this.access.find(authorization),
      streamerMode,
    );
  }
}
