import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it, vi } from 'vitest';

// Guards the per-app blocks of the one ESLint file (source/eslint.config.mjs).
// Each case lints a snippet as if it lived in an app and checks which rules fire.
const eslint = new ESLint({
  cwd: fileURLToPath(new URL('..', import.meta.url)),
});

// The first lint of a process loads the whole config and every plugin. On a busy
// or CPU-limited machine that took up to 22 s, against vitest's default of 5 s.
// Warm ESLint up once in a hook with a generous timeout and give the cases of
// this file more room too. Local to this file, not a global setting.
const COLD_START_TIMEOUT_MS = 60_000;
vi.setConfig({ testTimeout: 30_000, hookTimeout: COLD_START_TIMEOUT_MS });

beforeAll(async () => {
  await eslint.lintText('export {};\n', { filePath: 'apps/api/src/warm.ts' });
}, COLD_START_TIMEOUT_MS);

async function ruleIds(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((message) => message.ruleId);
}

const reactApps = ['apps/game/src/Broken.tsx', 'apps/admin/src/Broken.tsx'];

describe.each(reactApps)('JSX accessibility rules in %s', (filePath) => {
  it('catches an image without alt text', async () => {
    const code = 'export const A = () => <img src="logo.png" />;\n';
    expect(await ruleIds(code, filePath)).toContain('jsx-a11y/alt-text');
  });

  it('catches a click handler on a div', async () => {
    const code = 'export const A = () => <div onClick={() => {}}>x</div>;\n';
    expect(await ruleIds(code, filePath)).toContain(
      'jsx-a11y/click-events-have-key-events',
    );
  });

  it('accepts an accessible button and an image with alt text', async () => {
    const code = [
      'export const A = () => (',
      '  <main>',
      '    <img src="logo.png" alt="Logo" />',
      '    <button type="button" onClick={() => {}}>OK</button>',
      '  </main>',
      ');',
      '',
    ].join('\n');
    expect(await ruleIds(code, filePath)).toEqual([]);
  });

  it('catches a hook called conditionally', async () => {
    const code = [
      "import { useState } from 'react';",
      'export function A({ on }: { on: boolean }) {',
      '  if (on) useState(0);',
      '  return null;',
      '}',
      '',
    ].join('\n');
    expect(await ruleIds(code, filePath)).toContain(
      'react-hooks/rules-of-hooks',
    );
  });
});

describe('per-app scoping', () => {
  it('does not apply the JSX accessibility rules to the API', async () => {
    const code = 'export const a = <img src="logo.png" />;\n';
    expect(await ruleIds(code, 'apps/api/src/broken.tsx')).not.toContain(
      'jsx-a11y/alt-text',
    );
  });

  // `new Buffer()` is deprecated: n/no-deprecated-api flags it. Valid imports
  // would lint clean even with the n/* rules switched off, so a real violation
  // is the only way to prove that the Node block is active.
  const deprecatedBuffer = 'export const b = new Buffer(16);\n';

  it('applies the Node rules to the API', async () => {
    expect(await ruleIds(deprecatedBuffer, 'apps/api/src/broken.ts')).toContain(
      'n/no-deprecated-api',
    );
  });

  it.each(['apps/game/src/ok.ts', 'apps/admin/src/ok.ts'])(
    'does not apply the Node rules to %s',
    async (filePath) => {
      const ids = await ruleIds(deprecatedBuffer, filePath);
      expect(ids.filter((id) => id?.startsWith('n/'))).toEqual([]);
    },
  );
});
