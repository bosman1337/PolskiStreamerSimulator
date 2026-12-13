import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubApi } from '../test/api-stub';
import { expectNoA11yViolations } from '../test/axe';
import { renderScreen } from '../test/render-screen';
import { SETTINGS } from '../test/settings';
import { GameplayForm } from './GameplayForm';

// How many number-field components were actually drawn again: memo skips the rest.
const drawn = vi.hoisted(() => ({ count: 0 }));

vi.mock('../settings/fields', async (importOriginal) => {
  const { memo } = await import('react');
  const actual = await importOriginal<typeof import('../settings/fields')>();
  return {
    ...actual,
    NumberField: memo((props: Parameters<typeof actual.NumberField>[0]) => {
      drawn.count += 1;
      return <actual.NumberField {...props} />;
    }),
    BoundNumberField: memo(
      (props: Parameters<typeof actual.BoundNumberField>[0]) => {
        drawn.count += 1;
        return <actual.BoundNumberField {...props} />;
      },
    ),
    SpecField: memo((props: Parameters<typeof actual.SpecField>[0]) => {
      drawn.count += 1;
      return <actual.SpecField {...props} />;
    }),
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  drawn.count = 0;
});

function renderForm() {
  stubApi({
    'GET /api/admin/auth/me': () =>
      Response.json({
        login: 'root',
        role: 'superadmin',
        mustChangePassword: false,
      }),
  });
  renderScreen(
    <GameplayForm
      basedOnVersion={2}
      initial={SETTINGS}
      restoredFrom={null}
      onSaved={() => {}}
    />,
  );
}

const field = (label: RegExp) =>
  screen.getByLabelText(label) as HTMLInputElement;

describe('GameplayForm: memoization', () => {
  it('draws only the field that changed, not the whole form', async () => {
    renderForm();
    await screen.findByRole('heading', { name: 'Ustawienia rozgrywki' });
    await expectNoA11yViolations(document.body);

    const before = drawn.count;
    fireEvent.change(field(/^Długość kariery/), { target: { value: '30' } });

    expect(drawn.count).toBe(before + 1);
    expect(field(/^Koszty życia/).value).toBe('200');
  });
});
