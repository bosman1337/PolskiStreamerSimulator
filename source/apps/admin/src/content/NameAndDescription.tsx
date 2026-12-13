import { ADMIN_CONTENT_LIMITS } from '@pss/shared';
import TextField from '@mui/material/TextField';
import { PlaceholderInput } from './PlaceholderInput';
import { placeholderProblem, previewText } from './placeholders';
import { oneLineProblem, textLength } from './validation';

const { nameMaxLength, descriptionMaxLength } = ADMIN_CONTENT_LIMITS;

export function nameProblem(name: string): string | null {
  const length = textLength(name);
  if (length === 0) return 'Wpisz nazwę.';
  if (length > nameMaxLength) {
    return `Za długa: najwyżej ${nameMaxLength} znaków.`;
  }
  return oneLineProblem(name) ?? placeholderProblem(name, 'none');
}

export function descriptionProblem(description: string): string | null {
  if (textLength(description) > descriptionMaxLength) {
    return `Za długi: najwyżej ${descriptionMaxLength} znaków.`;
  }
  return oneLineProblem(description) ?? placeholderProblem(description, 'full');
}

interface NameAndDescriptionProps {
  name: string;
  description: string;
  onName: (name: string) => void;
  onDescription: (description: string) => void;
  nameProblem: string | null;
  descriptionProblem: string | null;
  /** What the name is, for the help text: "status", "sponsor". */
  what: string;
}

/**
 * The two texts of a status or a sponsor. The description may hold placeholders, and
 * under the field it is shown the way a player would read it.
 */
export function NameAndDescription({
  name,
  description,
  onName,
  onDescription,
  nameProblem: shownName,
  descriptionProblem: shownDescription,
  what,
}: NameAndDescriptionProps) {
  const preview =
    description.trim() === '' ? null : previewText(description.trim());
  return (
    <>
      <TextField
        label="Nazwa"
        value={name}
        onChange={(event) => onName(event.target.value)}
        error={shownName !== null}
        helperText={
          shownName ??
          `Nazwa ${what}, do ${nameMaxLength} znaków, niepowtarzalna wśród widocznych.`
        }
        required
      />
      <PlaceholderInput
        label="Opis"
        value={description}
        onChange={onDescription}
        rule="full"
        error={shownDescription !== null}
        helperText={
          shownDescription ??
          (preview
            ? `Tak zobaczy go gracz: ${preview}`
            : 'Może zawierać {{nazwa}}, {{nazwa2}}, {{nazwa3}}, {{gracz}} i {{gracz:a|b}}. Można zostawić pusty.')
        }
      />
    </>
  );
}
