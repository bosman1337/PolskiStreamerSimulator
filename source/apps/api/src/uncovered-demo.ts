// Throwaway file for the OPS-8 quality gate proof: deliberately not covered by tests.
export function classify(value: number): string {
  if (value < 0) {
    return 'negative';
  }
  if (value === 0) {
    return 'zero';
  }
  return 'positive';
}
