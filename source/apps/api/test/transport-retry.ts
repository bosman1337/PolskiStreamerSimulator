/**
 * Codes of errors that mean "the connection broke", not "the answer is wrong".
 * A refused connection (ECONNREFUSED) is not among them: nothing listens there,
 * trying again would only hide a real problem.
 */
const TRANSPORT_ERROR_CODES = new Set([
  'ECONNRESET',
  'EPIPE',
  'UND_ERR_SOCKET',
]);

function isTransportError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  const causeCode = (error.cause as { code?: unknown } | undefined)?.code;
  return [code, causeCode].some(
    (value) => typeof value === 'string' && TRANSPORT_ERROR_CODES.has(value),
  );
}

export interface RequestJsonOptions {
  /** How many times to try in all. Default 3. */
  attempts?: number;
  fetchImpl?: typeof fetch;
}

/**
 * GETs `url` and parses the JSON body, trying again ONLY when the connection
 * breaks while the request is sent or the body is read (about 1 request in 100
 * on a loaded Windows machine gets ECONNRESET on loopback). Any answer, even an
 * error status, is returned as it is; checking it is left to the test, so a
 * failing assertion is never run twice.
 */
export async function requestJson(
  url: string,
  { attempts = 3, fetchImpl = fetch }: RequestJsonOptions = {},
): Promise<{ status: number; body: unknown }> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetchImpl(url);
      return { status: response.status, body: await response.json() };
    } catch (error) {
      if (attempt >= attempts || !isTransportError(error)) throw error;
    }
  }
}
