import { isIP } from 'node:net';

/** What Express gets as `trust proxy`: no proxy at all, or the addresses it may trust. */
export type TrustProxy = string[] | false;

/** Names that Express (proxy-addr) knows for the private address ranges. */
const RANGE_NAMES = new Set(['loopback', 'linklocal', 'uniquelocal']);

const WHAT_IS_ALLOWED =
  'Allowed: empty or "false" (trust nobody), or a comma-separated list of ' +
  'loopback, linklocal, uniquelocal, an IP address or an address range ' +
  '(for example 172.18.0.0/16). "true", a number of hops and /0 are refused ' +
  'on purpose: they trust X-Forwarded-For from anybody.';

function isAllowedAddress(item: string): boolean {
  const [address, prefix, ...rest] = item.split('/');
  const version = isIP(address ?? '');
  if (version === 0 || rest.length > 0) return false;
  if (prefix === undefined) return true;
  // /0 would trust every address; only a real range is accepted.
  if (!/^[1-9][0-9]{0,2}$/.test(prefix)) return false;
  return Number(prefix) <= (version === 4 ? 32 : 128);
}

/**
 * Reads the TRUST_PROXY variable. The API runs behind the reverse proxy, which puts the
 * address of the real visitor in X-Forwarded-For. That header is believed only when the
 * connection comes from one of the listed addresses; from anybody else it is ignored, so
 * a caller that reaches the API directly cannot choose the address that is logged or
 * rate limited. Not set means trust nobody. Anything else that is not clearly an
 * address stops the start with a message, instead of silently trusting too much.
 */
export function parseTrustProxy(value: string | undefined): TrustProxy {
  const text = (value ?? '').trim();
  if (text === '' || text.toLowerCase() === 'false') return false;

  const items = text.split(',').map((item) => item.trim());
  const bad = items.find(
    (item) => !RANGE_NAMES.has(item) && !isAllowedAddress(item),
  );
  if (bad !== undefined) {
    throw new Error(
      `TRUST_PROXY: "${bad}" is not accepted. ${WHAT_IS_ALLOWED}`,
    );
  }
  return items;
}
