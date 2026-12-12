import { Global, Module } from '@nestjs/common';
import { loadConfig } from './app-config.js';

/** Injection token for the checked configuration (an `AppConfig`). */
export const APP_CONFIG = Symbol('APP_CONFIG');

/** The configuration, read from the environment once; invalid configuration stops the start. */
@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: () => loadConfig() }],
  exports: [APP_CONFIG],
})
export class ConfigModule {}
