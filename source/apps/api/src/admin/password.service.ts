import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';
import { randomBytes } from 'node:crypto';

/**
 * Argon2id with the first of the parameter sets OWASP recommends (19 MiB, two passes, one
 * lane): about 30 ms on a small server, and 19 MiB of memory per hash at the time of a login.
 * The salt is random and part of the stored string, so the string is all the database needs.
 */
const OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

@Injectable()
export class PasswordService {
  /** Made once, on the first call that needs it: see `spendTime`. */
  private decoy: Promise<string> | undefined;

  /** The Argon2id hash of a password, as a string with its parameters and salt. */
  hash(password: string): Promise<string> {
    return argon2.hash(password, OPTIONS);
  }

  /** True when the password is the one the hash was made from. Never throws. */
  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      // A hash that is not valid is no match; the cause is not worth telling.
      return false;
    }
  }

  /**
   * Checks a password against a hash that matches nothing, so a login that does not exist takes
   * as long as one that does and the time does not tell the two apart.
   */
  async spendTime(password: string): Promise<void> {
    this.decoy ??= this.hash(randomBytes(16).toString('hex'));
    await this.verify(await this.decoy, password);
  }
}
