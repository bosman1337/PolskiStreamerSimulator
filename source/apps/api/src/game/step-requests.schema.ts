import {
  EQUIPMENT_ITEMS,
  type ContinueRequest,
  type NextWeekRequest,
  type PurchaseRequest,
  type SponsorAnswerRequest,
} from '@pss/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';

/**
 * The shapes of the calls that move a career on, besides the choice (`choice-request.schema.ts`):
 * the sponsor answer, `continue`, the purchase and `next-week`. Whether a call fits the pending
 * step, and whether the career can afford it, is the service's to judge: it needs the career.
 * Every body is strict, so a field this API does not know is a 400.
 */
const REVISION_MAX = 2_147_483_647;
const revision = z.number().int().min(0).max(REVISION_MAX);

const sponsorBody = z
  .object({ revision, accept: z.boolean() })
  .strict() satisfies z.ZodType<SponsorAnswerRequest>;

const continueBody = z
  .object({ revision })
  .strict() satisfies z.ZodType<ContinueRequest>;

const purchaseBody = z
  .object({ revision, item: z.enum(EQUIPMENT_ITEMS) })
  .strict() satisfies z.ZodType<PurchaseRequest>;

const nextWeekBody = z
  .object({ revision })
  .strict() satisfies z.ZodType<NextWeekRequest>;

/** For `@Body(...)` of `POST /api/careers/current/sponsor`. */
export const sponsorPipe = new ZodValidationPipe(sponsorBody);
/** For `@Body(...)` of `POST /api/careers/current/continue`. */
export const continuePipe = new ZodValidationPipe(continueBody);
/** For `@Body(...)` of `POST /api/careers/current/purchase`. */
export const purchasePipe = new ZodValidationPipe(purchaseBody);
/** For `@Body(...)` of `POST /api/careers/current/next-week`. */
export const nextWeekPipe = new ZodValidationPipe(nextWeekBody);
