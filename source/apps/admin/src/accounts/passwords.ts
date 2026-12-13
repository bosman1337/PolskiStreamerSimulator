/**
 * A first password the panel can offer to the superadmin: made in the browser from
 * `crypto.getRandomValues`, kept nowhere, shown once (docs/22-admin-accounts.md, "For the panel").
 * Letters and digits without the ones that look alike (0 O, 1 l I), so it can be read out.
 */
const ALPHABET = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Long enough for ADMIN_PASSWORD_MIN_LENGTH with room to spare. */
export const GENERATED_PASSWORD_LENGTH = 20;

// A byte at or above this would favour the first letters of the alphabet (256 is not a
// multiple of its length), so it is thrown away.
const UNBIASED_BELOW = 256 - (256 % ALPHABET.length);

export function generatePassword(): string {
  let password = '';
  while (password.length < GENERATED_PASSWORD_LENGTH) {
    const bytes = crypto.getRandomValues(
      new Uint8Array(GENERATED_PASSWORD_LENGTH),
    );
    for (const byte of bytes) {
      if (
        byte < UNBIASED_BELOW &&
        password.length < GENERATED_PASSWORD_LENGTH
      ) {
        password += ALPHABET[byte % ALPHABET.length];
      }
    }
  }
  return password;
}
