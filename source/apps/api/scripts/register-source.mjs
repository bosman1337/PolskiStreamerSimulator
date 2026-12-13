// Lets Node run the API's TypeScript source without a build, for development scripts such as
// the balance simulation (`pnpm --filter @pss/api simulate:balance`). Node strips the types
// itself (Node 22.18 and later); this hook adds the two things the TypeScript build and Vitest
// otherwise do: @pss/shared is read from its source (the `@pss/source` condition), and a
// relative import of `x.js` means the `x.ts` next to it.
//
// Use it with `node --import ./scripts/register-source.mjs <file>.ts`.
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    const fromSource = {
      ...context,
      conditions: ['@pss/source', ...context.conditions],
    };
    try {
      return nextResolve(specifier, fromSource);
    } catch (error) {
      const relative = specifier.startsWith('./') || specifier.startsWith('../');
      if (
        error?.code !== 'ERR_MODULE_NOT_FOUND' ||
        !relative ||
        !specifier.endsWith('.js')
      ) {
        throw error;
      }
      return nextResolve(`${specifier.slice(0, -'.js'.length)}.ts`, fromSource);
    }
  },
});
