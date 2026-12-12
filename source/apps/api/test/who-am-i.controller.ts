import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';

/** Reports the address the API believes the caller has. Test only: not a route of the API. */
@Controller('whoami')
export class WhoAmIController {
  @Get()
  whoAmI(@Req() request: Request): { ip: string | undefined } {
    return { ip: request.ip };
  }
}
