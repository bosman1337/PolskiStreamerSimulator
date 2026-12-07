import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

// Guards the per-app blocks of the one ESLint file (source/eslint.config.mjs).
// Each case lints a snippet as if it lived in an app and checks which rules fire.
const eslint = new ESLint({
  cwd: fileURLToPath(new URL('..', import.meta.url)),
});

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

  it('applies the Node rules to the API only', async () => {
    const code = "import fs from 'node:fs'; export const f = fs;\n";
    expect(await ruleIds(code, 'apps/api/src/ok.ts')).toEqual([]);
  });
});
