import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { AuthProvider } from '../auth/AuthProvider';

/** Renders one screen inside a session, with the session call stubbed by the test. */
export function renderScreen(screen: ReactElement) {
  return render(
    <MemoryRouter>
      <AuthProvider>{screen}</AuthProvider>
    </MemoryRouter>,
  );
}

/** Fills a field in one step: typing key by key is slow, and slower still on a busy CI. */
export async function enter(
  user: ReturnType<typeof userEvent.setup>,
  field: HTMLElement,
  text: string,
) {
  await user.click(field);
  await user.paste(text);
}

export const ME = () =>
  Response.json({
    login: 'ala',
    role: 'admin',
    mustChangePassword: false,
  });
