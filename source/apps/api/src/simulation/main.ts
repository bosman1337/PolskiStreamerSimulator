// Entry point of `pnpm --filter @pss/api simulate:balance`; see cli.ts.
import { main } from './cli.js';

process.exitCode = await main(process.argv.slice(2), (text) => {
  process.stdout.write(text);
});
