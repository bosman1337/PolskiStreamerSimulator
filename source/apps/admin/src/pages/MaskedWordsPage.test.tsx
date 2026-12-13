import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubApi } from '../test/api-stub';
import { expectNoA11yViolations } from '../test/axe';
import { ME, enter, renderScreen } from '../test/render-screen';
import { MaskedWordsPage } from './MaskedWordsPage';

const WORDS = [
  { id: 'w1', word: 'kaban', stem: true },
  { id: 'w2', word: 'pierog', stem: false },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stub(extra: Parameters<typeof stubApi>[0] = {}) {
  return stubApi({
    'GET /api/admin/auth/me': ME,
    'GET /api/admin/masked-words': () => Response.json({ items: WORDS }),
    ...extra,
  });
}

describe('MaskedWordsPage', () => {
  it('lists the words and whether they cover the inflected forms', async () => {
    stub();
    renderScreen(<MaskedWordsPage />);
    const table = await screen.findByRole('table', { name: 'Zakazane słowa' });

    expect(within(table).getByText('kaban')).toBeTruthy();
    expect(within(table).getByText('Tak, z odmianami')).toBeTruthy();
    expect(within(table).getByText('Nie, tylko to słowo')).toBeTruthy();
    await expectNoA11yViolations(document.body);
  });

  it('checks the word, then adds it with the switch for the forms', async () => {
    const calls = stub({
      'POST /api/admin/masked-words': () =>
        Response.json({ id: 'w3', word: 'kebab', stem: true }, { status: 201 }),
    });
    renderScreen(<MaskedWordsPage />);
    await screen.findByRole('table');
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj słowo' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Nowe zakazane słowo',
    });

    await enter(user, within(dialog).getByLabelText(/^Słowo/), 'a-b');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(
      await within(dialog).findByText(/Tylko litery i cyfry, bez spacji/),
    ).toBeTruthy();

    await user.clear(within(dialog).getByLabelText(/^Słowo/));
    await enter(user, within(dialog).getByLabelText(/^Słowo/), 'Kebab');
    await user.click(within(dialog).getByRole('switch'));
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText('Zapisano.')).toBeTruthy();
    expect(calls.find(({ key }) => key.startsWith('POST'))?.body).toEqual({
      word: 'Kebab',
      stem: true,
    });
  });

  it('edits a word and removes another', async () => {
    const calls = stub({
      'PUT /api/admin/masked-words/w2': () =>
        Response.json({ id: 'w2', word: 'pierog', stem: true }),
      'DELETE /api/admin/masked-words/w1': () =>
        new Response(null, { status: 204 }),
    });
    renderScreen(<MaskedWordsPage />);
    await screen.findByRole('table');
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Edytuj słowo „pierog”' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Edycja zakazanego słowa',
    });
    await user.click(within(dialog).getByRole('switch'));
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByText('Zapisano.')).toBeTruthy();

    await user.click(
      screen.getByRole('button', { name: 'Usuń słowo „kaban”' }),
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Usuń',
      }),
    );
    expect(await screen.findByText('Usunięto.')).toBeTruthy();
    expect(calls.find(({ key }) => key.startsWith('PUT'))?.body).toEqual({
      word: 'pierog',
      stem: true,
    });
  });
});
