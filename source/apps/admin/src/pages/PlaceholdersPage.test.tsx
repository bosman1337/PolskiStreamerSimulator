import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PLACEHOLDERS } from '../content/placeholders';
import { expectNoA11yViolations } from '../test/axe';
import { PlaceholdersPage } from './PlaceholdersPage';

afterEach(cleanup);

describe('PlaceholdersPage', () => {
  it('lists every variable with what it is replaced with and an example', async () => {
    const { container } = render(<PlaceholdersPage />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Zmienne w tekstach' }),
    ).toBeTruthy();

    const rows = within(
      screen.getByRole('table', { name: 'Zmienne w tekstach' }),
    ).getAllByRole('row');
    expect(rows).toHaveLength(PLACEHOLDERS.length + 1);

    const player = rows.find((row) => row.textContent?.startsWith('{{gracz}}'));
    expect(player?.textContent).toContain(
      'Gracz zobaczy: Cześć, Szalony_Kabanos!',
    );
    expect(player?.textContent).toContain('także w wiadomościach czatu');

    const forms = rows.find((row) =>
      row.textContent?.includes('Był{{gracz:eś|aś}}'),
    );
    expect(forms?.textContent).toContain(
      'Gracz: Byłeś tam., graczka: Byłaś tam.',
    );

    const side = rows.find((row) => row.textContent?.startsWith('{{nazwa}}'));
    expect(side?.textContent).toContain('Nie w czacie');
    await expectNoA11yViolations(container);
  });
});
