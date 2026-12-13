import { describe, expect, it } from 'vitest';
import { PasswordService } from './password.service.js';

const PASSWORD = 'a password of the owner';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('hashes with Argon2id, a random salt and the parameters in the string', async () => {
    const first = await service.hash(PASSWORD);
    const second = await service.hash(PASSWORD);

    expect(first).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(first).not.toContain(PASSWORD);
    expect(second).not.toBe(first);
  });

  it('accepts the password the hash was made from, and no other', async () => {
    const hash = await service.hash(PASSWORD);

    expect(await service.verify(hash, PASSWORD)).toBe(true);
    expect(await service.verify(hash, `${PASSWORD} `)).toBe(false);
    expect(await service.verify(hash, '')).toBe(false);
  });

  it('says no, and does not throw, to a hash that is not one', async () => {
    expect(await service.verify('not a hash', PASSWORD)).toBe(false);
    expect(await service.verify('', PASSWORD)).toBe(false);
  });

  it('spends the time of a check on a login that does not exist', async () => {
    const started = performance.now();
    await service.spendTime(PASSWORD);
    await service.spendTime(PASSWORD);

    // The decoy hash is made once; both calls are real Argon2 checks, which take a few ms at least.
    expect(performance.now() - started).toBeGreaterThan(5);
  });
});
