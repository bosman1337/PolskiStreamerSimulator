import 'reflect-metadata';
import { bootstrap } from './bootstrap.js';
import { loadConfig } from './config/app-config.js';
import { describeStartFailure } from './start-failure.js';

try {
  await bootstrap(loadConfig().port);
} catch (error) {
  process.stderr.write(`${describeStartFailure(error)}\n`);
  process.exitCode = 1;
}
