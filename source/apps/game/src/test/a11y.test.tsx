import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { expectAccessibleInEveryTheme } from './a11y';

afterEach(cleanup);

describe('expectAccessibleInEveryTheme', () => {
  it('passes for markup without violations', async () => {
    await expectAccessibleInEveryTheme(<button type="button">Dalej</button>);
  });

  it('fails, naming the theme and the rule, for a button without a name', async () => {
    await expect(
      expectAccessibleInEveryTheme(<button type="button" />),
    ).rejects.toMatchObject({
      actual: [expect.stringContaining('ciemny: button-name')],
    });
  });
});
