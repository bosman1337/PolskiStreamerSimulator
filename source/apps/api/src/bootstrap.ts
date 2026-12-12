import type { INestApplication, NestApplicationOptions } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { loadConfig } from './config/app-config.js';
import { configureApp } from './configure-app.js';
import { JsonLogger } from './logging/json-logger.js';

/**
 * Creates the API and starts listening. Port 0 picks a free port. Throws a ConfigError,
 * before anything is created, when the environment is not valid.
 */
export async function bootstrap(
  port: number,
  options: NestApplicationOptions = {},
  env: Record<string, string | undefined> = process.env,
): Promise<INestApplication> {
  const config = loadConfig(env);
  const logger = new JsonLogger();
  const app = configureApp(
    await NestFactory.create(AppModule, { logger, ...options }),
    {
      trustProxy: config.trustProxy,
      allowedOrigins: config.allowedOrigins,
      accessLog:
        options.logger === false ? undefined : (entry) => logger.request(entry),
    },
  );
  await app.listen(port);
  return app;
}
