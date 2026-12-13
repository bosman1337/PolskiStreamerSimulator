import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { loadConfig } from '../src/config/app-config.js';
import { APP_CONFIG } from '../src/config/config.module.js';
import { configureApp } from '../src/configure-app.js';
import { RANDOM } from '../src/game/secure-random.js';
import type { Random } from '../src/rules/index.js';
import { send, type Sent } from './send.js';

export const GAME_ORIGIN = 'https://game.example.test';

/**
 * The whole app on the given database for a test of the game API, with the `Random` the test
 * gives it. The superadmin variables are there only because a production-like config asks for
 * them.
 */
export async function startGameApp(
  databaseUrl: string,
  random: Random,
  env: Record<string, string | undefined> = {},
): Promise<INestApplication> {
  const config = loadConfig({
    DATABASE_URL: databaseUrl,
    SESSION_SECRET: 'a-session-secret-of-at-least-32-characters',
    SUPERADMIN_LOGIN: 'owner',
    SUPERADMIN_INITIAL_PASSWORD: 'the first password of the owner',
    GAME_ORIGIN,
    ...env,
  });
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_CONFIG)
    .useValue(config)
    .overrideProvider(RANDOM)
    .useValue(random)
    .compile();
  const app = configureApp(moduleRef.createNestApplication(), {
    allowedOrigins: config.allowedOrigins,
  });
  await app.init();
  return app;
}

// Every call comes from an address of its own, so the limit per address never ends a test;
// the tests of a limit give one address.
let addresses = 0;
export function nextAddress(): string {
  addresses += 1;
  return `10.1.${Math.floor(addresses / 250)}.${(addresses % 250) + 1}`;
}

export function call(
  app: INestApplication,
  method: 'GET' | 'POST' | 'OPTIONS',
  url: string,
  {
    body,
    headers = {},
    address = nextAddress(),
  }: {
    body?: string | object;
    headers?: Record<string, string>;
    address?: string;
  } = {},
): Promise<Sent> {
  return send(app, {
    method,
    url,
    headers,
    payload: body,
    remoteAddress: address,
  });
}
