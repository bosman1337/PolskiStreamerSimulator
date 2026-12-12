import { describe, expect, it } from 'vitest';
import { clientKey } from './client-key.js';

describe('clientKey', () => {
  it('counts an IPv4 address as itself', () => {
    expect(clientKey('203.0.113.9')).toBe('203.0.113.9');
  });

  it('counts an IPv4 address in the IPv6 form as the IPv4 address', () => {
    expect(clientKey('::ffff:203.0.113.9')).toBe('203.0.113.9');
    expect(clientKey('::FFFF:203.0.113.9')).toBe('203.0.113.9');
  });

  it('counts the long form of an IPv4-mapped address as the IPv4 address too', () => {
    expect(clientKey('0:0:0:0:0:ffff:cb00:7109')).toBe('203.0.113.9');
    expect(clientKey('::ffff:cb00:7109')).toBe('203.0.113.9');
  });

  it('counts the addresses of one /64 as one caller', () => {
    const key = clientKey('2001:db8:1:2:aaaa:bbbb:cccc:dddd');

    expect(key).toBe('2001:db8:1:2::/64');
    expect(clientKey('2001:db8:1:2::1')).toBe(key);
    expect(clientKey('2001:0DB8:0001:0002:ffff:ffff:ffff:ffff')).toBe(key);
  });

  it('tells two /64 apart', () => {
    expect(clientKey('2001:db8:1:2::1')).not.toBe(clientKey('2001:db8:1:3::1'));
  });

  it('reads the compressed forms', () => {
    expect(clientKey('::1')).toBe('0:0:0:0::/64');
    expect(clientKey('2001:db8::')).toBe('2001:db8:0:0::/64');
    expect(clientKey('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
  });

  it('has a key for a connection without an address', () => {
    expect(clientKey(undefined)).toBe('unknown');
    expect(clientKey('')).toBe('unknown');
  });

  it('passes on something that is not an address, instead of failing', () => {
    expect(clientKey('not-an-address')).toBe('not-an-address');
  });
});
