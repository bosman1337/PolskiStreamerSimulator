import type { INestApplication, NestApplicationOptions } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';

/** Creates the API and starts listening. Port 0 picks a free port. */
export async function bootstrap(
  port: number,
  options: NestApplicationOptions = {},
): Promise<INestApplication> {
  const app = configureApp(await NestFactory.create(AppModule, options));
  await app.listen(port);
  return app;
}
