import { ODKLEJKA_MAX, ODKLEJKA_MIN } from '@pss/shared';

export type OdklejkaMeterProps = {
  /** The player's odklejka; kept inside 0–100 for the drawing. */
  value: number;
};

/**
 * The odklejka scale. The number is written in the label, so the marker is only
 * a picture and is hidden from assistive technology. It belongs inside a
 * `StatList`, like a `Stat`.
 */
export function OdklejkaMeter({ value }: OdklejkaMeterProps) {
  const shown = Math.min(
    ODKLEJKA_MAX,
    Math.max(ODKLEJKA_MIN, Math.round(value)),
  );
  const percent =
    ((shown - ODKLEJKA_MIN) / (ODKLEJKA_MAX - ODKLEJKA_MIN)) * 100;

  return (
    <div className="pss-stat pss-stat--wide">
      <dt>{`Odklejka: ${shown} na ${ODKLEJKA_MAX}`}</dt>
      <dd>
        <div className="pss-meter" aria-hidden="true">
          <span style={{ left: `${percent}%` }} />
        </div>
        <div className="pss-meter-ends" aria-hidden="true">
          <span>spokojny</span>
          <span>odklejony</span>
        </div>
      </dd>
    </div>
  );
}
