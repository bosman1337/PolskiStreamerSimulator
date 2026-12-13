import 'reflect-metadata';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CurrentAdmin } from './admin-route.js';

// The factory Nest stores for the parameter decorator; applied to a dummy method so the
// metadata can be read back the way the router does it.

class Host {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  method(@CurrentAdmin() _admin: unknown): void {}
}

function currentAdminFactory(): (
  data: unknown,
  context: ExecutionContext,
) => unknown {
  const metadata = Reflect.getMetadata(
    ROUTE_ARGS_METADATA,
    Host,
    'method',
  ) as Record<
    string,
    { factory: (data: unknown, context: ExecutionContext) => unknown }
  >;
  return Object.values(metadata)[0]!.factory;
}

describe('CurrentAdmin', () => {
  it('fails when the route is not behind @AdminRoute()', () => {
    const context = {
      switchToHttp: () => ({ getRequest: () => ({}) }),
    } as unknown as ExecutionContext;

    expect(() => currentAdminFactory()(undefined, context)).toThrow(
      'CurrentAdmin used on a route without @AdminRoute()',
    );
  });
});
