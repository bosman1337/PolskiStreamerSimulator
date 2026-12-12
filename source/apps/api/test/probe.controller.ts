import {
  Body,
  Controller,
  Get,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { ApiException } from '../src/errors/api-error.js';
import { RateLimit } from '../src/rate-limit/rate-limit.decorators.js';
import { ZodValidationPipe } from '../src/validation/zod-validation.pipe.js';

const nicknameBody = z
  .object({
    nickname: z.string().min(3).max(20),
    gender: z.enum(['male', 'female']),
    note: z.string().optional(),
  })
  .strict();

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
});

/** Routes that exist only in the tests, to see what the foundations do to a real route. */
@Controller('probe')
export class ProbeController {
  @Get('ok')
  ok(): { ok: true } {
    return { ok: true };
  }

  @Get('items/:id')
  item(@Param('id') id: string): { id: string } {
    return { id };
  }

  @Get('not-found')
  notFound(): never {
    throw new NotFoundException(
      'Career 42 of nick "Secret Nick" was not found',
    );
  }

  @Get('conflict')
  conflict(): never {
    throw new ApiException(
      HttpStatus.CONFLICT,
      'step_out_of_order',
      'That step is not the current one.',
    );
  }

  @Get('boom')
  boom(): never {
    throw new Error(
      'insert failed for postgresql://pss:SECRETPASSWORD@db:5432/pss, nickname "Private Person"',
    );
  }

  @Get('limited')
  @RateLimit({ max: 2, windowSeconds: 60 })
  limited(): { ok: true } {
    return { ok: true };
  }

  @Post('echo')
  echo(@Body(new ZodValidationPipe(nicknameBody)) body: unknown): unknown {
    return body;
  }

  @Get('page')
  page(@Query(new ZodValidationPipe(pageQuery)) query: { page: number }): {
    page: number;
  } {
    return query;
  }
}
