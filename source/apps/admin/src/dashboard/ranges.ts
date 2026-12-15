import type {
  AdminChatMessage,
  AdminSituationSummary,
  AdminSponsor,
  NumberRange,
} from '@pss/shared';
import { isOpen } from '../situations/coverage';

/**
 * The odklejka ranges that count for the dashboard (docs/21-admin-situations.md). Situations:
 * enabled, not hidden and without a required status, whatever their weeks.
 */
export const situationRanges = (
  situations: readonly AdminSituationSummary[],
): NumberRange[] => situations.filter(isOpen).map(({ odklejka }) => odklejka);

/** Sponsors that are not hidden. */
export const sponsorRanges = (
  sponsors: readonly AdminSponsor[],
): NumberRange[] =>
  sponsors.filter(({ hidden }) => !hidden).map(({ odklejka }) => odklejka);

/** Chat messages: all of them, whatever their moment. */
export const chatRanges = (
  messages: readonly AdminChatMessage[],
): NumberRange[] => messages.map(({ odklejka }) => odklejka);
