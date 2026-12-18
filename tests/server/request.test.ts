import { expect, test } from 'vitest';
import { addressKey } from '../../src/server/request';

test('an IPv4 address is its own key', () => {
  expect(addressKey('203.0.113.7')).toBe('203.0.113.7');
});
test('IPv6 addresses in one /64 share a key', () => {
  expect(addressKey('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2::/64');
  expect(addressKey('2001:db8:1:2:ffff:ffff:ffff:ffff')).toBe('2001:db8:1:2::/64');
});
test('shortened IPv6 addresses are expanded first', () => {
  expect(addressKey('2001:db8::1')).toBe('2001:db8:0:0::/64');
  expect(addressKey('::1')).toBe('0:0:0:0::/64');
});
