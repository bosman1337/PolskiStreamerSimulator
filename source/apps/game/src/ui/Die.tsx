export type DieProps = {
  /** The natural roll, 1–20. */
  value: number;
};

/** The twenty-sided die with the roll on it; the picture says the number in words too. */
export function Die({ value }: DieProps) {
  return (
    <svg
      className="pss-die"
      viewBox="0 0 120 120"
      role="img"
      aria-label={`Kość dwudziestościenna, wypadło ${value}`}
    >
      <polygon
        className="pss-die-body"
        points="60,6 108,33 108,87 60,114 12,87 12,33"
      />
      <polygon className="pss-die-face" points="60,30 92,84 28,84" />
      <path
        className="pss-die-lines"
        d="M60 6V30M108 33 92 84M12 33 28 84M60 114 92 84M60 114 28 84M108 33 60 30M12 33 60 30M108 87 92 84M12 87 28 84"
      />
      <text x="60" y="74" textAnchor="middle">
        {value}
      </text>
    </svg>
  );
}
