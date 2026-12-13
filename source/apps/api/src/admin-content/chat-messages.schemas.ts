import {
  ADMIN_CONTENT_LIMITS,
  type AdminChatMessageInput,
  CHAT_MOMENTS,
} from '@pss/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';
import { contentText } from './content-text.js';

/** `{ from, to }` of the odklejka scale: whole numbers, 0 ≤ from ≤ to ≤ 100. */
export const odklejkaRange = z
  .object({
    from: z.number().int().min(0).max(100),
    to: z.number().int().min(0).max(100),
  })
  .strict()
  .refine((range) => range.from <= range.to, {
    message: 'The range must not end before it starts.',
    path: ['to'],
  });

const chatBody = z
  .object({
    text: contentText({
      min: 1,
      max: ADMIN_CONTENT_LIMITS.chatTextMaxLength,
      placeholders: 'player',
    }),
    odklejka: odklejkaRange,
    moment: z.enum(CHAT_MOMENTS),
  })
  .strict() satisfies z.ZodType<AdminChatMessageInput>;

/** For `@Body(...)` of `POST` and `PUT` of a chat message. */
export const chatMessagePipe = new ZodValidationPipe(chatBody);
