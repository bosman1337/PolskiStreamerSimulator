import { Global, type INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { type AppConfig, loadConfig } from '../src/config/app-config.js';
import { APP_CONFIG } from '../src/config/config.module.js';
import { configureApp, type ConfigureOptions } from '../src/configure-app.js';
import { HttpModule } from '../src/http/http.module.js';
import { ProbeController } from './probe.controller.js';

/** A configuration as the tests want it: the defaults of loadConfig plus the given changes. */
export function testConfig(
  env: Record<string, string | undefined> = {},
): AppConfig {
  return loadConfig({
    DATABASE_URL: 'postgresql://u:p@localhost:5432/x',
    ...env,
  });
}

/**
 * An app with the foundations (error format, rate limit, body limit, CORS) and the routes of
 * `ProbeController`, without a database.
 */
export async function createProbeApp(
  config: AppConfig = testConfig(),
  options: ConfigureOptions = {},
): Promise<INestApplication> {
  @Global()
  @Module({
    providers: [{ provide: APP_CONFIG, useValue: config }],
    exports: [APP_CONFIG],
  })
  class TestConfigModule {}

  const moduleRef = await Test.createTestingModule({
    imports: [TestConfigModule, HttpModule],
    controllers: [ProbeController],
  }).compile();
  const app = configureApp(moduleRef.createNestApplication(), {
    trustProxy: config.trustProxy,
    allowedOrigins: config.allowedOrigins,
    ...options,
  });
  await app.init();
  return app;
}
