import { createHash, randomBytes } from 'node:crypto';

/** 32 random bytes: 256 bits, which nobody can guess or search for. */
const TOKEN_BYTES = 32;

/**
 * A new career token (docs/08-tech.md, "Career state without accounts"). The browser keeps it
 * and sends it as `Authorization: Bearer <token>`; the server keeps only `hashCareerToken`.
 */
export function newCareerToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

/**
 * What the database stores of a token: SHA-256 as 64 hex characters. A token has 256 bits of its
 * own, so a plain hash is enough (no salt, no slow hash, which a 256-bit secret does not need),
 * and it does not depend on a server secret, so changing one never ends the careers.
 */
export function hashCareerToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
