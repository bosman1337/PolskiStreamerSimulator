import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import {
  loadSettings,
  main,
  parseOptions,
  simulate,
  USAGE,
  type SimulationOptions,
} from './cli.js';

describe('parseOptions', () => {
  it('has a default for every option', () => {
    expect(parseOptions([])).toEqual({
      careers: 2000,
      seed: 1,
      settingsFile: null,
      player: { choice: 'bestAverage', reserve: 0 },
    });
  });

  it('reads every option, after the -- that pnpm passes on too', () => {
    expect(
      parseOptions([
        '--',
        '--careers',
        '50',
        '--seed',
        '7',
        '--settings',
        'settings.json',
        '--player',
        'random',
        '--reserve',
        '1000',
      ]),
    ).toEqual({
      careers: 50,
      seed: 7,
      settingsFile: 'settings.json',
      player: { choice: 'random', reserve: 1000 },
    });
  });

  it.each([
    [['--careers', '0'], '--careers is a whole number from 1, not 0'],
    [['--careers', '2.5'], '--careers is a whole number from 1, not 2.5'],
    [['--seed', 'x'], '--seed is a whole number, not x'],
    [['--player', 'smart'], '--player is bestAverage or random, not smart'],
    [['--reserve=-1'], '--reserve is a whole number from 0, not -1'],
    [['--unknown'], '--unknown'],
    [['careers'], 'careers'],
  ])('rejects %j', (argv, message) => {
    expect(() => parseOptions(argv)).toThrow(message);
  });
});

describe('loadSettings', () => {
  it('reads the newest version of the settings migrations without a file', async () => {
    expect(await loadSettings(null)).toEqual({
      ...DEFAULT_SETTINGS,
      livingCosts: 130,
    });
  });

  it('reads a settings file', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'pss-simulation-'));
    try {
      const file = join(directory, 'settings.json');
      const settings = { ...DEFAULT_SETTINGS, livingCosts: 150 };
      await writeFile(file, JSON.stringify(settings));
      expect(await loadSettings(file)).toEqual(settings);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});

describe('simulate', () => {
  const options: SimulationOptions = {
    careers: 3,
    seed: 1,
    settingsFile: null,
    player: { choice: 'bestAverage', reserve: 0 },
  };

  it('reports both kinds of content on every starting point', () => {
    const report = simulate(DEFAULT_SETTINGS, options);
    expect(report).toContain('- Settings: version 2 (the settings migrations)');
    expect(report).toContain('- Careers: 3 per starting point and content');
    expect(report).toContain(
      '## Typical effects: bankruptcy only through living costs',
    );
    expect(report).toContain(
      '## Typical effects with money penalties in risky choices (threshold 19 or more): −100 zł on a failure, −300 zł on a critical failure',
    );
    expect(report).toContain(
      '| Result | Laptop w pokoju u rodziców (hard, ×2) | Odłożone z magazynu (normal, ×1.4) | Bogaci starzy (easy, ×1) |',
    );
  });

  it('plays the same careers for the same seed', () => {
    expect(simulate(DEFAULT_SETTINGS, options)).toBe(
      simulate(DEFAULT_SETTINGS, options),
    );
  });

  it('names the settings file it simulated', () => {
    expect(
      simulate(DEFAULT_SETTINGS, { ...options, settingsFile: 'other.json' }),
    ).toContain('- Settings: other.json');
  });
});

describe('main', () => {
  it('writes the report', async () => {
    let output = '';
    const code = await main(['--careers', '2'], (text) => {
      output += text;
    });
    expect(code).toBe(0);
    expect(output).toContain('# Balance simulation');
  });

  it('writes the error and the usage for a wrong option', async () => {
    let output = '';
    const code = await main(['--careers', '0'], (text) => {
      output += text;
    });
    expect(code).toBe(1);
    expect(output).toBe(
      `--careers is a whole number from 1, not 0\n\n${USAGE}`,
    );
  });
});
