export type EquipmentEntry = {
  name: string;
  /** From 1 up to `max`. */
  level: number;
};

export type EquipmentProps = {
  items: readonly EquipmentEntry[];
  /** The highest level of an item (a game setting). */
  max: number;
};

/** The levels of the equipment, as a list with one pip per level. */
export function Equipment({ items, max }: EquipmentProps) {
  return (
    <ul className="pss-gear" aria-label="Sprzęt">
      {items.map(({ name, level }) => (
        <li key={name}>
          {name}{' '}
          <b>
            <span className="pss-sr-only">poziom </span>
            {level}
            <span className="pss-sr-only"> z {max}</span>
          </b>
          <span className="pss-pips" aria-hidden="true">
            {Array.from({ length: max }, (_, index) => (
              <i key={index} className={index < level ? 'on' : undefined} />
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}
