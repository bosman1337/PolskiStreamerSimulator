/**
 * What the browser keeps (docs/08-tech.md, Privacy): the career token and the
 * player's preferences, nothing else. A blocked or full storage is not an error:
 * reading then finds nothing and writing is skipped, so the game still runs for
 * the visit.
 */

/** The career token; sent as `Authorization: Bearer`, never put in a URL or a log. */
export const CAREER_TOKEN_KEY = 'pss.careerToken';

/** Streamer-friendly mode: "1" when on, absent when off. */
export const STREAMER_MODE_KEY = 'pss.streamerMode';

/** The 18+ warning was answered: "1" once the player went past it. */
export const ENTRY_ACCEPTED_KEY = 'pss.entryAccepted';

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage is blocked (private mode, full quota); keep going without it.
  }
}

export function readCareerToken(): string | null {
  const token = read(CAREER_TOKEN_KEY);
  return token === null || token === '' ? null : token;
}

/** `null` forgets the token. */
export function storeCareerToken(token: string | null): void {
  write(CAREER_TOKEN_KEY, token);
}

export function readStreamerMode(): boolean {
  return read(STREAMER_MODE_KEY) === '1';
}

export function storeStreamerMode(on: boolean): void {
  write(STREAMER_MODE_KEY, on ? '1' : null);
}

export function readEntryAccepted(): boolean {
  return read(ENTRY_ACCEPTED_KEY) === '1';
}

export function storeEntryAccepted(): void {
  write(ENTRY_ACCEPTED_KEY, '1');
}
