/**
 * The only source of chance in the rules (docs/13-rules.md). It is always passed in, so a test
 * can script every roll and the server can use a cryptographically secure source
 * (`crypto.randomInt(min, max + 1)`, an adapter that lives outside the module).
 */
export interface Random {
  /** A whole number from `min` to `max`, both included, each equally likely. */
  int(min: number, max: number): number;
}
