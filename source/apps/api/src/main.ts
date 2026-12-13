import 'reflect-metadata';
import { bootstrap } from './bootstrap.js';
import { loadConfig } from './config/app-config.js';
import { CareerHousekeepingScheduler } from './game/career-housekeeping.scheduler.js';
import { describeStartFailure } from './start-failure.js';

try {
  const app = await bootstrap(loadConfig().port);
  // Abandoned careers are swept in the API process; tests build the app without starting this.
  app.get(CareerHousekeepingScheduler).start();
} catch (error) {
  process.stderr.write(`${describeStartFailure(error)}\n`);
  process.exitCode = 1;
}
