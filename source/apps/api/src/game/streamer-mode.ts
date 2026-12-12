import { STREAMER_MODE_HEADER } from '@pss/shared';
import type { Request } from 'express';

/**
 * Whether the request asks for streamer-friendly mode: the header `x-streamer-mode: 1`. Without
 * it, or with any other value, the mode is off (packages/shared, `STREAMER_MODE_HEADER`).
 */
export function streamerModeRequested(request: Request): boolean {
  return request.headers[STREAMER_MODE_HEADER] === '1';
}
