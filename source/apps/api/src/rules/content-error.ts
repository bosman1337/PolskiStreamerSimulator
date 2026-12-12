/**
 * The content cannot make what a rule asks for: a text with a placeholder that does not exist,
 * a name the cast does not have, a phrase list too small for a nickname (docs/rules/rul-7-texts.md).
 * An admin fixes it in the panel, without a release, so the API answers 503 and logs which
 * content it was. Any other error of the rules is a bug and stays an error.
 *
 * The message may quote the content, never data of a player.
 */
export class ContentError extends Error {
  override readonly name = 'ContentError';
}
