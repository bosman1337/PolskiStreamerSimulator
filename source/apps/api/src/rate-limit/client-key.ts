import { isIPv6 } from 'node:net';

/** An IPv4 address that arrives in the IPv6 form, `::ffff:203.0.113.9`. */
const MAPPED_IPV4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;

/** The eight 16-bit groups of an IPv6 address; undefined when it cannot be read. */
function groupsOf(address: string): number[] | undefined {
  const [head = '', tail, ...extra] = address.split('::');
  if (extra.length > 0) return undefined;
  const parse = (part: string): number[] =>
    part === ''
      ? []
      : part.split(':').map((group) => Number.parseInt(group, 16));
  const first = parse(head);
  const last = tail === undefined ? [] : parse(tail);
  const missing = 8 - first.length - last.length;
  if (tail === undefined ? missing !== 0 : missing < 1) return undefined;
  const groups = [
    ...first,
    ...Array<number>(Math.max(missing, 0)).fill(0),
    ...last,
  ];
  return groups.every(
    (group) => Number.isInteger(group) && group >= 0 && group <= 0xffff,
  )
    ? groups
    : undefined;
}

/**
 * The key a caller is counted under. An IPv4 address counts as itself. A home connection
 * gets a whole /64 of IPv6 addresses, and changing the last 64 bits costs nothing, so an
 * IPv6 address counts as its /64: otherwise one visitor would have as many limits as they
 * have addresses.
 */
export function clientKey(ip: string | undefined): string {
  if (ip === undefined || ip === '') return 'unknown';
  const mapped = MAPPED_IPV4.exec(ip);
  if (mapped?.[1] !== undefined) return mapped[1];
  const address = ip.split('%')[0] ?? ip;
  if (!isIPv6(address)) return address;
  const groups = groupsOf(address);
  if (groups === undefined) return address.toLowerCase();
  // The long form of an IPv4-mapped address, 0:0:0:0:0:ffff:cb00:7109.
  if (
    groups.slice(0, 5).every((group) => group === 0) &&
    groups[5] === 0xffff
  ) {
    const [high = 0, low = 0] = groups.slice(6);
    return [high >> 8, high & 0xff, low >> 8, low & 0xff].join('.');
  }
  return `${groups
    .slice(0, 4)
    .map((group) => group.toString(16))
    .join(':')}::/64`;
}
