import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import type { GameplaySettings } from '@pss/shared';
import { simulateCareer, type SimulationContent } from './career.js';
import { CHOICE_RULES, type SimulatedPlayer } from './player.js';
import { formatReport, grouped, type ContentRuns } from './report.js';
import { seededRandom } from './seeded-random.js';
import { newestSettings, SETTINGS_MIGRATIONS } from './settings-source.js';
import { summarize } from './summary.js';
import {
  RISKY_THRESHOLD,
  TYPICAL_MONEY_PENALTIES,
  typicalSituations,
} from './typical-content.js';

// The balance simulation of docs/15-balance-simulation.md, a development tool: it runs from the
// TypeScript source and is left out of the build.
//   pnpm --filter @pss/api simulate:balance --careers 20000

export const USAGE = `Usage: pnpm --filter @pss/api simulate:balance [options]

  --careers <n>      careers per starting point and content (default 2000)
  --seed <n>         seed of every draw; the same seed plays the same careers (default 1)
  --settings <file>  gameplay settings as JSON, the shape of one settings version
                     (default: the newest version, read from the settings migrations)
  --player <rule>    how the player picks a choice: bestAverage or random
                     (default bestAverage)
  --reserve <zł>     money the player keeps when buying equipment (default 0)
`;

export interface SimulationOptions {
  careers: number;
  seed: number;
  /** null for the newest version of the settings migrations. */
  settingsFile: string | null;
  player: SimulatedPlayer;
}

/** The two kinds of typical content of docs/15-balance-simulation.md ("The model"). */
const CONTENTS = [
  {
    title: 'Typical effects: bankruptcy only through living costs',
    moneyPenalties: false,
  },
  {
    title: `Typical effects with money penalties in risky choices (threshold ${RISKY_THRESHOLD} or more): ${grouped(TYPICAL_MONEY_PENALTIES.failure)} zł on a failure, ${grouped(TYPICAL_MONEY_PENALTIES.criticalFailure)} zł on a critical failure`,
    moneyPenalties: true,
  },
];

export function parseOptions(argv: readonly string[]): SimulationOptions {
  // `pnpm run script -- --careers 10` passes the `--` on as well.
  const args = argv[0] === '--' ? argv.slice(1) : argv;
  const { values } = parseArgs({
    args: [...args],
    options: {
      careers: { type: 'string', default: '2000' },
      seed: { type: 'string', default: '1' },
      settings: { type: 'string' },
      player: { type: 'string', default: 'bestAverage' },
      reserve: { type: 'string', default: '0' },
    },
    strict: true,
    allowPositionals: false,
  });
  const careers = Number(values.careers);
  if (!Number.isInteger(careers) || careers < 1) {
    throw new RangeError(`--careers is a whole number from 1, not ${values.careers}`);
  }
  const seed = Number(values.seed);
  if (!Number.isInteger(seed)) {
    throw new RangeError(`--seed is a whole number, not ${values.seed}`);
  }
  const choice = CHOICE_RULES.find((rule) => rule === values.player);
  if (choice === undefined) {
    throw new RangeError(
      `--player is ${CHOICE_RULES.join(' or ')}, not ${values.player}`,
    );
  }
  const reserve = Number(values.reserve);
  if (!Number.isInteger(reserve) || reserve < 0) {
    throw new RangeError(`--reserve is a whole number from 0, not ${values.reserve}`);
  }
  return {
    careers,
    seed,
    settingsFile: values.settings ?? null,
    player: { choice, reserve },
  };
}

/** The settings to simulate: a JSON file, or the newest version of the settings migrations. */
export async function loadSettings(
  file: string | null,
): Promise<GameplaySettings> {
  if (file === null) {
    return newestSettings(
      await Promise.all(
        SETTINGS_MIGRATIONS.map((migration) => readFile(migration, 'utf8')),
      ),
    );
  }
  return JSON.parse(await readFile(file, 'utf8')) as GameplaySettings;
}

/**
 * Plays `options.careers` careers on every starting point, for each kind of typical content,
 * and returns the report. Each run draws from its own seed, `seed + 1000 × content + starting
 * point`, so a run gives the same careers whatever else is simulated with it.
 */
export function simulate(
  settings: GameplaySettings,
  options: SimulationOptions,
): string {
  const contents: ContentRuns[] = CONTENTS.map((kind, kindIndex) => {
    const content: SimulationContent = {
      situations: typicalSituations({ moneyPenalties: kind.moneyPenalties }),
      sponsors: [],
      statuses: new Map(),
    };
    return {
      title: kind.title,
      runs: settings.startingPoints.map((startingPoint, pointIndex) => {
        const random = seededRandom(
          options.seed + 1000 * kindIndex + pointIndex,
        );
        const results = Array.from({ length: options.careers }, () =>
          simulateCareer(
            settings,
            startingPoint,
            content,
            options.player,
            random,
          ),
        );
        return { startingPoint, summary: summarize(results) };
      }),
    };
  });
  return formatReport(
    {
      settings:
        options.settingsFile ??
        `version ${SETTINGS_MIGRATIONS.length} (the settings migrations)`,
      careers: options.careers,
      player: `${options.player.choice}, keeps ${options.player.reserve} zł when buying equipment`,
      seed: options.seed,
    },
    contents,
  );
}

/** Runs the command line; returns the exit code. */
export async function main(
  argv: readonly string[],
  write: (text: string) => void,
): Promise<number> {
  let options: SimulationOptions;
  try {
    options = parseOptions(argv);
  } catch (error) {
    write(`${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
    return 1;
  }
  write(simulate(await loadSettings(options.settingsFile), options));
  return 0;
}
