import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { expectNoA11yViolations } from '../test/axe';
import { PlaceholderInput } from './PlaceholderInput';
import type { PlaceholderRule } from './placeholders';

function Harness({
  rule,
  start = '',
  inForm = false,
  onSubmit = () => undefined,
}: {
  rule: PlaceholderRule;
  start?: string;
  inForm?: boolean;
  onSubmit?: () => void;
}) {
  const [value, setValue] = useState(start);
  const field = (
    <PlaceholderInput
      label="Tekst"
      value={value}
      onChange={setValue}
      error={false}
      helperText="Pomoc"
      rule={rule}
    />
  );
  return inForm ? (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {field}
    </form>
  ) : (
    field
  );
}

function field(): HTMLInputElement {
  return screen.getByLabelText('Tekst') as HTMLInputElement;
}

/** Puts the cursor in the field, as a click on a place of the text would. */
function cursorAt(start: number, end = start) {
  field().focus();
  field().setSelectionRange(start, end);
}

afterEach(cleanup);

describe('PlaceholderInput', () => {
  it('has no palette in a field that takes no variables', () => {
    render(<Harness rule="none" />);
    expect(screen.queryByRole('button', { name: /Wstaw zmienną/ })).toBeNull();
  });

  it('offers a chat message only the nickname of the player', async () => {
    const user = userEvent.setup({ delay: null });
    render(<Harness rule="player" start="GG !" />);
    await user.click(screen.getByRole('button', { name: /Wstaw zmienną/ }));
    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual([
      '{{gracz}}Ksywka gracza',
    ]);
  });

  it('puts a variable where the cursor was and goes on from there', async () => {
    const user = userEvent.setup({ delay: null });
    const { container } = render(<Harness rule="full" start="Cześć !" />);
    cursorAt(6);

    await user.click(
      screen.getByRole('button', { name: 'Wstaw zmienną do: Tekst' }),
    );
    const menu = screen.getByRole('menu', {
      name: 'Zmienne do wstawienia: Tekst',
    });
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent?.split('}}')[0]),
    ).toEqual(['{{gracz', '{{gracz:…|…', '{{nazwa', '{{nazwa2', '{{nazwa3']);
    await user.click(screen.getByRole('menuitem', { name: /^\{\{nazwa2\}\}/ }));

    expect(field().value).toBe('Cześć {{nazwa2}}!');
    await waitFor(() => expect(document.activeElement).toBe(field()));
    expect(field().selectionStart).toBe(16);
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await expectNoA11yViolations(container);
  });

  it('replaces the selected text', async () => {
    const user = userEvent.setup({ delay: null });
    render(<Harness rule="full" start="Cześć NICK!" />);
    cursorAt(6, 10);
    await user.click(screen.getByRole('button', { name: /Wstaw zmienną/ }));
    await user.click(screen.getByRole('menuitem', { name: /^\{\{gracz\}\}/ }));
    expect(field().value).toBe('Cześć {{gracz}}!');
  });

  it('closes the palette with Escape and leaves the text alone', async () => {
    const user = userEvent.setup({ delay: null });
    render(<Harness rule="full" start="abc" />);
    await user.click(screen.getByRole('button', { name: /Wstaw zmienną/ }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(field().value).toBe('abc');
  });

  it('asks for the two forms of the gender and inserts them', async () => {
    const user = userEvent.setup({ delay: null });
    render(<Harness rule="full" start="Był tam." />);
    cursorAt(3);
    await user.click(screen.getByRole('button', { name: /Wstaw zmienną/ }));
    await user.click(
      screen.getByRole('menuitem', { name: /^\{\{gracz:…\|…\}\}/ }),
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Forma zależna od płci gracza',
    });
    fireEvent.change(within(dialog).getByLabelText('Forma męska'), {
      target: { value: 'eś' },
    });
    fireEvent.change(within(dialog).getByLabelText('Forma żeńska'), {
      target: { value: 'aś' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Wstaw' }));

    expect(field().value).toBe('Był{{gracz:eś|aś}} tam.');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('does not insert forms that are empty or hold a separator', async () => {
    const user = userEvent.setup({ delay: null });
    render(<Harness rule="full" start="x" />);
    await user.click(screen.getByRole('button', { name: /Wstaw zmienną/ }));
    await user.click(screen.getByRole('menuitem', { name: /^\{\{gracz:/ }));
    const dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: 'Wstaw' }));
    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      'Wpisz co najmniej jedną z form.',
    );
    fireEvent.change(within(dialog).getByLabelText('Forma męska'), {
      target: { value: 'a|b' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Wstaw' }));
    expect(within(dialog).getByRole('alert').textContent).toBe(
      'Forma nie może zawierać znaków | { }.',
    );
    expect(field().value).toBe('x');
  });

  it('takes Enter in the forms for Wstaw, and not for the form around the field', async () => {
    const user = userEvent.setup({ delay: null });
    let submitted = 0;
    render(
      <Harness rule="full" start="" inForm onSubmit={() => (submitted += 1)} />,
    );
    await user.click(screen.getByRole('button', { name: /Wstaw zmienną/ }));
    await user.click(screen.getByRole('menuitem', { name: /^\{\{gracz:/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Forma żeńska'), {
      target: { value: 'a' },
    });
    await user.type(within(dialog).getByLabelText('Forma męska'), '{Enter}');

    expect(field().value).toBe('{{gracz:|a}}');
    expect(submitted).toBe(0);
  });

  it('puts the cursor back when the forms are cancelled', async () => {
    const user = userEvent.setup({ delay: null });
    render(<Harness rule="full" start="abcdef" />);
    cursorAt(2);
    await user.click(screen.getByRole('button', { name: /Wstaw zmienną/ }));
    await user.click(screen.getByRole('menuitem', { name: /^\{\{gracz:/ }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Anuluj' }));

    await waitFor(() => expect(document.activeElement).toBe(field()));
    expect(field().value).toBe('abcdef');
    expect(field().selectionStart).toBe(2);
  });
});
