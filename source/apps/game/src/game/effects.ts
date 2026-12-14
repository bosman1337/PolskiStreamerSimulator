import type {
  ActiveEffect,
  EffectSource,
  EffectView,
  EquipmentItem,
  SituationType,
  WeeklyEffect,
} from '@pss/shared';
import type { Direction } from '../ui';
import { plural, signed, signedMoney, weeksText } from './format';

/** The equipment items as the player names them, with a capital letter. */
export const ITEM_NAMES: Record<EquipmentItem, string> = {
  microphone: 'Mikrofon',
  camera: 'Kamera',
  computer: 'Komputer',
  monitor: 'Monitor',
};

/** The same names inside a sentence. */
export function itemInSentence(item: EquipmentItem): string {
  return ITEM_NAMES[item].toLowerCase();
}

/** The same names after a verb or "za": "Kup kamerę", "+ 3 za kamerę". */
export function itemAccusative(item: EquipmentItem): string {
  return item === 'camera' ? 'kamerę' : itemInSentence(item);
}

export const SITUATION_TYPE_NAMES: Record<SituationType, string> = {
  talking: 'Rozmowa',
  appearance: 'Występ',
  gaming: 'Granie',
  chatHandling: 'Obsługa czatu',
};

function levelsText(levels: number): string {
  const count = Math.abs(levels);
  return `${signed(levels)} ${plural(count, 'poziom', 'poziomy', 'poziomów')}`;
}

/** How long a weekly effect lasts: "4 tyg." for a deal, "do końca kariery" for a status. */
function durationText(weeks: number | null): string {
  return weeks === null ? 'do końca kariery' : weeksText(weeks);
}

/** A weekly effect in words: "+300 zł co tydzień", "wzrost subów +50%". */
export function weeklyText(effect: WeeklyEffect): string {
  return effect.kind === 'growth'
    ? `wzrost subów ${signed(effect.percent)}%`
    : `${signedMoney(effect.amount)} co tydzień`;
}

/** One effect in words, as a choice or an outcome shows it ("+14% subów, co najmniej +18"). */
export function describeEffect(effect: EffectView): string {
  switch (effect.kind) {
    case 'money':
      return `kasa ${signedMoney(effect.amount)}`;
    case 'subscriptions':
      return `${signed(effect.amount)} subów`;
    case 'subscriptionsPercent': {
      const base = `${signed(effect.percent)}% subów`;
      if (effect.minimum === null) return base;
      const sign = effect.percent < 0 ? -1 : 1;
      return `${base}, co najmniej ${signed(sign * effect.minimum)}`;
    }
    case 'odklejka':
      return `odklejka ${signed(effect.amount)}`;
    case 'equipment':
      return `${itemInSentence(effect.item)} ${levelsText(effect.levels)}`;
    case 'grantStatus':
      return `status „${effect.statusName}”`;
    case 'endCareer':
      return 'koniec kariery';
    case 'growth':
    case 'weeklyPayment':
      return `${weeklyText(effect)} (${durationText(effect.weeks)})`;
  }
}

/** The effects of one result, joined; nothing happening is said out loud. */
export function describeEffects(effects: readonly EffectView[]): string {
  return effects.length === 0
    ? 'bez zmian'
    : effects.map(describeEffect).join(', ');
}

/**
 * A running weekly effect with the weeks it has left: "+300 zł co tydzień, jeszcze
 * 2 tygodnie". A status's effect has no end.
 */
export function describeActiveEffect({
  effect,
  weeksLeft,
}: ActiveEffect): string {
  return weeksLeft === null
    ? `${weeklyText(effect)}, do końca kariery`
    : `${weeklyText(effect)}, jeszcze ${weeksText(weeksLeft)}`;
}

/**
 * Whether a sure effect is good, bad or neither for the player, for the mark in front
 * of it. Money, subscribers, growth and equipment count by their sign; more odklejka
 * and the end of the career are bad.
 */
export function effectsDirection(effects: readonly EffectView[]): Direction {
  // The end of the career is bad whatever else the choice gives.
  if (effects.some(({ kind }) => kind === 'endCareer')) return 'down';
  let score = 0;
  for (const effect of effects) {
    switch (effect.kind) {
      case 'money':
      case 'subscriptions':
      case 'weeklyPayment':
        score += Math.sign(effect.amount);
        break;
      case 'subscriptionsPercent':
      case 'growth':
        score += Math.sign(effect.percent);
        break;
      case 'equipment':
        score += Math.sign(effect.levels);
        break;
      case 'odklejka':
        score -= Math.sign(effect.amount);
        break;
      case 'endCareer':
      case 'grantStatus':
        break;
    }
  }
  if (score === 0) return 'neutral';
  return score > 0 ? 'up' : 'down';
}

/** Where a weekly payment or a running effect comes from. */
export function describeSource(source: EffectSource): string {
  switch (source.kind) {
    case 'sponsor':
      return `Sponsor: ${source.name}`;
    case 'status':
      return `Status: ${source.name}`;
    case 'outcome':
      return `Skutek z tygodnia ${source.week}`;
  }
}

/** The items of the equipment as the shop describes them: what they are used for. */
export const ITEM_USES: Record<EquipmentItem, string> = {
  microphone: 'Gadanie',
  camera: 'Wygląd i IRL',
  computer: 'Granie i technika',
  monitor: 'Obsługa czatu',
};
