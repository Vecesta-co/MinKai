import { describe, expect, it } from 'vitest';
import { AppError } from '../src/errors.js';
import { assertSafeUrl, isBlockedAddress, parseSafeUrl, type LookupFn } from '../src/ssrf.js';

function syncCode(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    return (error as AppError).code;
  }
  throw new Error('expected the call to throw');
}

const lookupReturning = (addresses: string[]): LookupFn => async () =>
  addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));

describe('isBlockedAddress', () => {
  it('allows loopback, private LAN and public addresses', () => {
    for (const address of [
      '127.0.0.1',
      '127.5.5.5',
      '::1',
      '10.0.0.5',
      '172.16.0.1',
      '192.168.1.1',
      '8.8.8.8',
      '1.1.1.1',
      '2001:4860:4860::8888',
      'fd00::1',
      '::ffff:127.0.0.1',
      '::ffff:8.8.8.8',
    ]) {
      expect(isBlockedAddress(address), address).toBe(false);
    }
  });

  it('blocks metadata, link-local, multicast, reserved and unspecified addresses', () => {
    for (const address of [
      '0.0.0.0',
      '0.1.2.3',
      '169.254.169.254',
      '169.254.1.1',
      '224.0.0.1',
      '239.255.255.255',
      '240.0.0.1',
      '255.255.255.255',
      '::',
      'fe80::1',
      'ff02::1',
      'fd00:ec2::254',
      '::ffff:169.254.169.254',
      '::169.254.169.254',
    ]) {
      expect(isBlockedAddress(address), address).toBe(true);
    }
  });

  it('treats a non-IP string as blocked', () => {
    expect(isBlockedAddress('not-an-ip')).toBe(true);
    expect(isBlockedAddress('999.1.1.1')).toBe(true);
  });
});

describe('parseSafeUrl', () => {
  it('accepts http/https base URLs with a path', () => {
    expect(parseSafeUrl('http://127.0.0.1:8188').href).toBe('http://127.0.0.1:8188/');
    expect(parseSafeUrl('https://example.com/v1').pathname).toBe('/v1');
    expect(parseSafeUrl('http://localhost:11434/v1').hostname).toBe('localhost');
    expect(parseSafeUrl('http://[::1]:8188').hostname).toBe('[::1]');
  });

  it('rejects non-http protocols, credentials, query and fragment', () => {
    expect(syncCode(() => parseSafeUrl('file:///etc/passwd'))).toBe('UNSUPPORTED_PROTOCOL');
    expect(syncCode(() => parseSafeUrl('ftp://example.com'))).toBe('UNSUPPORTED_PROTOCOL');
    expect(syncCode(() => parseSafeUrl('http://user:pass@127.0.0.1'))).toBe('URL_USERINFO');
    expect(syncCode(() => parseSafeUrl('http://127.0.0.1/?x=1'))).toBe('URL_QUERY');
    expect(syncCode(() => parseSafeUrl('http://127.0.0.1/#frag'))).toBe('URL_QUERY');
    expect(syncCode(() => parseSafeUrl('not a url'))).toBe('INVALID_URL');
  });

  it('rejects blocked IP literals including bracketed IPv6', () => {
    expect(syncCode(() => parseSafeUrl('http://169.254.169.254/'))).toBe('BLOCKED_ADDRESS');
    expect(syncCode(() => parseSafeUrl('http://[fe80::1]:8188/'))).toBe('BLOCKED_ADDRESS');
    expect(syncCode(() => parseSafeUrl('http://[::]/'))).toBe('BLOCKED_ADDRESS');
  });
});

describe('assertSafeUrl', () => {
  it('passes an IP literal without resolving DNS', async () => {
    const lookup: LookupFn = () => {
      throw new Error('lookup must not be called for an IP literal');
    };
    await expect(assertSafeUrl('http://127.0.0.1:8188', { lookup })).resolves.toBeInstanceOf(URL);
  });

  it('allows a hostname that resolves only to permitted addresses', async () => {
    const lookup = lookupReturning(['8.8.8.8', '127.0.0.1']);
    await expect(assertSafeUrl('http://my-server.local:8188', { lookup })).resolves.toBeInstanceOf(URL);
  });

  it('rejects a hostname that resolves to any blocked address', async () => {
    await expect(assertSafeUrl('http://metadata.local', { lookup: lookupReturning(['169.254.169.254']) })).rejects.toMatchObject({
      code: 'BLOCKED_ADDRESS',
    });
    await expect(
      assertSafeUrl('http://mixed.local', { lookup: lookupReturning(['8.8.8.8', '169.254.169.254']) }),
    ).rejects.toMatchObject({ code: 'BLOCKED_ADDRESS' });
  });

  it('rejects an unresolvable or empty hostname', async () => {
    const failing: LookupFn = () => Promise.reject(new Error('ENOTFOUND'));
    await expect(assertSafeUrl('http://nope.invalid', { lookup: failing })).rejects.toMatchObject({
      code: 'UNRESOLVABLE_HOST',
    });
    await expect(assertSafeUrl('http://empty.invalid', { lookup: lookupReturning([]) })).rejects.toMatchObject({
      code: 'UNRESOLVABLE_HOST',
    });
  });
});