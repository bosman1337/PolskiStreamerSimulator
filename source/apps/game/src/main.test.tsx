import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
  vi.resetModules();
  vi.unstubAllGlobals();
});

describe('main', () => {
  it('renders the app into #root', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );
    document.body.innerHTML = '<div id="root"></div>';

    await import('./main');

    expect(await screen.findByRole('heading')).toBeTruthy();
  });

  it('puts the saved theme on the page before rendering', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );
    window.localStorage.setItem('pss.theme', 'jasny');
    document.body.innerHTML = '<div id="root"></div>';

    await import('./main');

    expect(document.documentElement.dataset.theme).toBe('jasny');
  });

  it('fails loudly when the page has no #root', async () => {
    await expect(import('./main')).rejects.toThrow('Missing #root element');
  });
});
