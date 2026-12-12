import { afterAll, describe, expect, it } from 'vitest';
import { DatabaseService } from './database.service.js';
import { loadConfig } from '../config/app-config.js';

const services: DatabaseService[] = [];

function serviceFor(url: string): DatabaseService {
  const service = new DatabaseService(url);
  services.push(service);
  return service;
}

afterAll(async () => {
  await Promise.all(services.map((service) => service.onModuleDestroy()));
});

describe('DatabaseService with the test database', () => {
  it('reports the database as up', async () => {
    expect(await serviceFor(loadConfig().databaseUrl).isUp()).toBe(true);
  });

  it('has applied the baseline migration to a clean database', async () => {
    const rows = await serviceFor(loadConfig().databaseUrl).client.$queryRaw<
      { migration_name: string; finished: boolean }[]
    >`SELECT migration_name, finished_at IS NOT NULL AS finished
        FROM _prisma_migrations ORDER BY migration_name`;

    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.finished)).toBe(true);
    expect(rows[0]?.migration_name).toMatch(/_baseline$/);
  });

  it('reports the database as down when nothing listens there', async () => {
    const service = serviceFor('postgresql://pss:pss@127.0.0.1:1/pss_test');

    expect(await service.isUp()).toBe(false);
  });

  it('reports the database as down when it does not answer in time', async () => {
    const service = serviceFor(loadConfig().databaseUrl);

    expect(await service.isUp(0)).toBe(false);
  });
});
