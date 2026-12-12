import type {
  EffectView,
  OutcomeEffect,
  SponsorEffect,
  StatusEffect,
  StatusId,
} from '@pss/shared';

/**
 * An effect as the player sees it: a weekly one with its duration (the effect's own `weeks`, or
 * `weeks` given when it has none), a granted status with its name. `statusName` names a status;
 * the view of a career masks it, the stored outcome keeps it raw (the mask is put on when the
 * step is read, because the mode is a property of each request).
 */
export function effectViewOf(
  effect: OutcomeEffect | SponsorEffect | StatusEffect,
  weeks: number | null,
  statusName: (id: StatusId) => string,
): EffectView {
  switch (effect.kind) {
    case 'grantStatus':
      return { ...effect, statusName: statusName(effect.statusId) };
    case 'growth':
    case 'weeklyPayment':
      return { ...effect, weeks: 'weeks' in effect ? effect.weeks : weeks };
    default:
      return effect;
  }
}
