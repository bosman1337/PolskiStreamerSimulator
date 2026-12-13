import type { Page, Request } from '@playwright/test';

type Body = unknown;
type Answer = Body | { status: number; body: Body };

/** The answer of a route: a body (200), or a status with a body. May depend on the request. */
export type Route = Answer | ((request: Request) => Answer);

/** "METHOD /path", the path without the query. */
export type Routes = Record<string, Route>;

function isStatus(answer: Answer): answer is { status: number; body: Body } {
  return (
    typeof answer === 'object' &&
    answer !== null &&
    'status' in answer &&
    'body' in answer
  );
}

/**
 * Answers every `/api` call of the page from `routes`; there is no API behind the browser
 * in these tests. A call nobody listed is answered with 501 and noted, so `unlisted()` lets
 * the test fail on a screen that asked for something the fixtures do not cover (the screen
 * would otherwise show an error and pass the accessibility check without being what it
 * should be).
 */
export async function mockApi(page: Page, routes: Routes) {
  const missed: string[] = [];
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const key = `${request.method()} ${new URL(request.url()).pathname}`;
    const found = routes[key];
    if (found === undefined) {
      missed.push(key);
      await route.fulfill({
        status: 501,
        json: { statusCode: 501, error: 'not_implemented', message: key },
      });
      return;
    }
    const answer = typeof found === 'function' ? found(request) : found;
    await (isStatus(answer)
      ? route.fulfill({ status: answer.status, json: answer.body })
      : route.fulfill({ json: answer }));
  });
  return { unlisted: () => [...new Set(missed)] };
}
