import { afterAll, describe, expect, it } from 'vitest';
import { testDatabaseUrl } from '../../test/test-database.js';
import { DatabaseService } from './database.service.js';

const service = new DatabaseService(testDatabaseUrl());

afterAll(async () => {
  await service.onModuleDestroy();
});

// The contract in @pss/shared names a few values in camelCase (`chatHandling`,
// `criticalFailure`, `criticalSuccess`, `endedByOutcome`); the database keeps snake_case.
// The client maps between them, so the code sees the shared values and no SQL changes.
describe('the values of the enums in the Prisma client', () => {
  it('are the camelCase values of the shared contract in TypeScript and snake_case in the database', async () => {
    const created = await service.client
      .$transaction(async (tx) => {
        const situation = await tx.situation.create({
          data: { internalTitle: 'Test', text: 'Test' },
        });
        const choice = await tx.choice.create({
          data: {
            situationId: situation.id,
            position: 1,
            label: 'a',
            situationType: 'chatHandling',
            threshold: 12,
          },
        });
        const outcome = await tx.outcome.create({
          data: {
            choiceId: choice.id,
            tier: 'criticalFailure',
            text: 'x',
          },
        });
        const stored = await tx.$queryRaw<
          { situation_type: string; tier: string }[]
        >`SELECT c.situation_type::text AS situation_type, o.tier::text AS tier
          FROM choices c JOIN outcomes o ON o.choice_id = c.id WHERE c.id = ${choice.id}::uuid`;
        const read = await tx.choice.findUniqueOrThrow({
          where: { id: choice.id },
        });
        // Nothing of this stays: the transaction is rolled back below.
        throw Object.assign(new Error('rollback'), {
          stored,
          read,
          tier: outcome.tier,
        });
      })
      .catch((error: unknown) => error as Error & Record<string, unknown>);

    expect(created.message).toBe('rollback');
    expect(created.read).toMatchObject({ situationType: 'chatHandling' });
    expect(created.tier).toBe('criticalFailure');
    expect(created.stored).toEqual([
      { situation_type: 'chat_handling', tier: 'critical_failure' },
    ]);
  });
});
