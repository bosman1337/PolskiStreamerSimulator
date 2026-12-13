import {
  EQUIPMENT_FOR_SITUATION_TYPE,
  SITUATION_TYPES,
  type ResultTier,
  type SituationType,
} from '@pss/shared';
import { ITEM_LABELS } from '../content/effects';

export const TYPE_NAMES: Record<SituationType, string> = {
  talking: 'Rozmowa',
  appearance: 'Występ',
  gaming: 'Granie',
  chatHandling: 'Obsługa czatu',
};

/** A situation type with the equipment that modifies the roll: "Rozmowa (mikrofon)". */
export const SITUATION_TYPE_OPTIONS = SITUATION_TYPES.map((type) => ({
  value: type,
  label: `${TYPE_NAMES[type]} (${ITEM_LABELS[EQUIPMENT_FOR_SITUATION_TYPE[type]].toLowerCase()})`,
}));

export const TIER_LABELS: Record<ResultTier, string> = {
  criticalFailure: 'krytyczna porażka',
  failure: 'porażka',
  success: 'sukces',
  criticalSuccess: 'krytyczny sukces',
};
