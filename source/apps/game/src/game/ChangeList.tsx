export type Change = {
  label: string;
  value: string;
  /** The sum under a line, as the last row. */
  total?: boolean;
};

/** Rows of "what" and "how much", as a description list: changes, terms, a settlement. */
export function ChangeList({ changes }: { changes: readonly Change[] }) {
  return (
    <dl className="pss-changes">
      {changes.map(({ label, value, total }, index) => (
        <div key={`${index}-${label}`}>
          <dt className={total ? 'pss-total' : undefined}>{label}</dt>
          <dd className={total ? 'pss-total' : undefined}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
