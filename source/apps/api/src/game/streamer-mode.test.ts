import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { streamerModeRequested } from './streamer-mode.js';

const request = (headers: Record<string, string | string[]>): Request =>
  ({ headers }) as unknown as Request;

describe('streamerModeRequested', () => {
  it('is on for the header x-streamer-mode: 1', () => {
    expect(streamerModeRequested(request({ 'x-streamer-mode': '1' }))).toBe(
      true,
    );
  });

  it('is off without the header and for any other value', () => {
    expect(streamerModeRequested(request({}))).toBe(false);
    for (const value of ['0', 'true', 'yes', '', '11', ' 1']) {
      expect(
        streamerModeRequested(request({ 'x-streamer-mode': value })),
        value,
      ).toBe(false);
    }
    expect(
      streamerModeRequested(request({ 'x-streamer-mode': ['1', '1'] })),
    ).toBe(false);
  });
});
