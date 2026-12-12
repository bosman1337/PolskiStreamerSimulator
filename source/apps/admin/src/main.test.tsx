import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  vi.resetModules();
  vi.unstubAllGlobals();
});

describe('main', () => {
  it('renders the app into #root', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          Response.json({ error: 'unauthorized' }, { status: 401 }),
        ),
      ),
    );
    document.body.innerHTML = '<div id="root"></div>';

    await import('./main');

    expect(
      await screen.findByRole('heading', { name: 'Panel administratora' }),
    ).toBeTruthy();
  });

  it('fails loudly when the page has no #root', async () => {
    await expect(import('./main')).rejects.toThrow('Missing #root element');
  });
});
