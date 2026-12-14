import { GAME_API_PATHS, type CareerView, type ShopItem } from '@pss/shared';
import { useEffect, useRef, useState } from 'react';
import { Button, Panel } from '../ui';
import { ITEM_NAMES, ITEM_USES, itemAccusative } from './effects';
import { formatMoney, signed } from './format';
import type { useStepAction } from './useStepAction';

type Action = ReturnType<typeof useStepAction>;

/** What an upgrade does to the roll: "Gadanie: +2 do rzutu zamiast +1". */
function upgradeText(shopItem: ShopItem): string | null {
  if (shopItem.upgrade === null) return null;
  return `${ITEM_USES[shopItem.item]}: ${signed(shopItem.upgrade.rollModifier)} do rzutu zamiast ${signed(shopItem.rollModifier)}`;
}

function ShopRow({
  shopItem,
  money,
  pending,
  onBuy,
}: {
  shopItem: ShopItem;
  money: number;
  pending: boolean;
  onBuy: () => void;
}) {
  const { upgrade } = shopItem;
  const name = ITEM_NAMES[shopItem.item];

  return (
    <li>
      <div>
        <b>{name}</b>{' '}
        {upgrade === null
          ? `poziom ${shopItem.level}`
          : `poziom ${shopItem.level} → ${upgrade.level}`}
        <small>
          {upgradeText(shopItem) ?? 'Najwyższy poziom, nie ma już co ulepszać.'}
        </small>
      </div>
      {upgrade !== null && upgrade.affordable && (
        <Button disabled={pending} onClick={onBuy}>
          Kup{' '}
          <span className="pss-sr-only">
            {`${itemAccusative(shopItem.item)}, poziom ${upgrade.level},`}
          </span>{' '}
          za {formatMoney(upgrade.price)}
        </Button>
      )}
      {upgrade !== null && !upgrade.affordable && (
        <p className="pss-lock">
          <strong>Za drogo.</strong> Kosztuje {formatMoney(upgrade.price)},
          brakuje ci {formatMoney(Math.max(1, upgrade.price - money))}.
        </p>
      )}
    </li>
  );
}

/**
 * The equipment shop of the break between streams: the next level of each item with
 * its price. A purchase keeps the step, so the player may buy again; the answer is
 * said aloud (a status), and the focus stays in the shop even when the button that
 * had it is gone (the item reached its top level).
 */
export function ShopPanel({
  career,
  shop,
  action,
}: {
  career: CareerView;
  shop: readonly ShopItem[];
  action: Action;
}) {
  const { run, pending } = action;
  const [bought, setBought] = useState<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const { revision } = career;

  // A button that bought the last level is gone, and the focus with it.
  useEffect(() => {
    if (document.activeElement === document.body) title.current?.focus();
  }, [revision]);

  const buy = async (shopItem: ShopItem) => {
    setBought(null);
    const { upgrade } = shopItem;
    const done = await run(GAME_API_PATHS.purchase, { item: shopItem.item });
    if (done && upgrade) {
      setBought(
        `Kupione: ${ITEM_NAMES[shopItem.item]}, poziom ${upgrade.level}.`,
      );
    }
  };

  return (
    <Panel>
      <h3 ref={title} tabIndex={-1} className="pss-panel-title">
        Sklep ze sprzętem
      </h3>
      <p className="pss-hint">Masz {formatMoney(career.stats.money)}.</p>
      <p role="status" className="pss-hint">
        {bought}
      </p>
      <ul className="pss-shop">
        {shop.map((shopItem) => (
          <ShopRow
            key={shopItem.item}
            shopItem={shopItem}
            money={career.stats.money}
            pending={pending}
            onBuy={() => void buy(shopItem)}
          />
        ))}
      </ul>
    </Panel>
  );
}
