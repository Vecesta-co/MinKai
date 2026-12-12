import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { AppError } from './errors.js';

export type LookupFn = (hostname: string) => Promise<{ address: string; family: number }[]>;
export type SafeUrlPolicy = 'local' | 'remote';

const defaultLookup: LookupFn = async (hostname) => {
  const results = await dnsLookup(hostname, { all: true, verbatim: true });
  return results.map((entry) => ({ address: entry.address, family: entry.family }));
};

function stripBrackets(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, '');
}

function ipv4Octets(address: string): number[] | null {
  const parts = address.split('.');
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const value = Number(part);
    if (value > 255) return null;
    octets.push(value);
  }
  return octets;
}

function isPrivateIPv4(a: number, b: number): boolean {
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function isBlockedIPv4(octets: number[], policy: SafeUrlPolicy): boolean {
  const a = octets[0] ?? 0;
  const b = octets[1] ?? 0;
  if (a === 0) return true; // 0.0.0.0/8 "this network"
  if (a === 169 && b === 254) return true; // 169.254/16 link-local + metadata
  if (a >= 224) return true; // multicast, reserved and broadcast
  if (policy === 'remote') {
    if (isPrivateIPv4(a, b)) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64/10 shared address space
    if (a === 192 && b === 0) return true; // 192.0.0/24 IETF protocol assignments
    if (a === 192 && b === 2) return true; // documentation
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
    if (a === 198 && b === 51) return true; // documentation
    if (a === 203 && b === 0) return true; // documentation
  }
  return false;
}

// Expands any IPv6 text form (including :: and embedded IPv4) to 8 hextets.
function expandIPv6(address: string): number[] | null {
  let addr = address;
  const zone = addr.indexOf('%');
  if (zone !== -1) addr = addr.slice(0, zone);
  if (addr.includes('.')) {
    const lastColon = addr.lastIndexOf(':');
    const octets = ipv4Octets(addr.slice(lastColon + 1));
    if (octets === null) return null;
    const high = (((octets[0] ?? 0) << 8) | (octets[1] ?? 0)).toString(16);
    const low = (((octets[2] ?? 0) << 8) | (octets[3] ?? 0)).toString(16);
    addr = `${addr.slice(0, lastColon + 1)}${high}:${low}`;
  }
  const doubleColon = addr.indexOf('::');
  let groups: string[];
  if (doubleColon === -1) {
    groups = addr.split(':');
    if (groups.length !== 8) return null;
  } else {
    if (addr.indexOf('::', doubleColon + 2) !== -1) return null;
    const headStr = addr.slice(0, doubleColon);
    const tailStr = addr.slice(doubleColon + 2);
    const head = headStr === '' ? [] : headStr.split(':');
    const tail = tailStr === '' ? [] : tailStr.split(':');
    const fill = 8 - head.length - tail.length;
    if (fill < 1) return null;
    groups = [...head, ...Array<string>(fill).fill('0'), ...tail];
  }
  const hextets: number[] = [];
  for (const group of groups) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return null;
    hextets.push(Number.parseInt(group, 16));
  }
  return hextets.length === 8 ? hextets : null;
}

function isBlockedIPv6(hextets: number[], policy: SafeUrlPolicy): boolean {
  const first = hextets[0] ?? 0;
  const second = hextets[1] ?? 0;
  const h6 = hextets[6] ?? 0;
  const h7 = hextets[7] ?? 0;
  if (hextets.every((h) => h === 0)) return true; // :: unspecified
  if (hextets.slice(0, 7).every((h) => h === 0) && h7 === 1) return policy === 'remote'; // ::1 loopback
  const mapped = hextets.slice(0, 5).every((h) => h === 0) && hextets[5] === 0xffff;
  const compatible = hextets.slice(0, 6).every((h) => h === 0);
  if (mapped || compatible) {
    return isBlockedIPv4([(h6 >> 8) & 0xff, h6 & 0xff, (h7 >> 8) & 0xff, h7 & 0xff], policy);
  }
  if (policy === 'remote') {
    if ((first & 0xe000) !== 0x2000) return true; // outside global unicast 2000::/3
    if (first === 0x2001 && second === 0x0db8) return true; // documentation
    if (first === 0x2001 && second === 0) return true; // Teredo and special assignments
    if (first === 0x2002) return true; // 6to4 can embed a private IPv4 target
    return false;
  }
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((first & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  // fd00:ec2::254 — AWS IPv6 instance metadata.
  if (
    first === 0xfd00 &&
    second === 0x0ec2 &&
    hextets.slice(2, 7).every((h) => h === 0) &&
    h7 === 0x0254
  ) {
    return true;
  }
  return false;
}

export function isBlockedAddress(address: string, policy: SafeUrlPolicy = 'remote'): boolean {
  const family = isIP(address);
  if (family === 4) {
    const octets = ipv4Octets(address);
    return octets === null ? true : isBlockedIPv4(octets, policy);
  }
  if (family === 6) {
    const hextets = expandIPv6(address);
    return hextets === null ? true : isBlockedIPv6(hextets, policy);
  }
  return true;
}

// Synchronous structural guard: protocol, credentials, query/fragment and any
// IP literal. Hostnames are not resolved here; assertSafeUrl adds the DNS check.
export function parseSafeUrl(raw: string, policy: SafeUrlPolicy = 'remote'): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AppError(400, 'INVALID_URL', 'Enter a valid http:// or https:// URL.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new AppError(400, 'UNSUPPORTED_PROTOCOL', 'Only http:// and https:// URLs are allowed.');
  }
  if (url.username !== '' || url.password !== '') {
    throw new AppError(400, 'URL_USERINFO', 'URLs with embedded credentials are not allowed.');
  }
  if (url.search !== '' || url.hash !== '') {
    throw new AppError(
      400,
      'URL_QUERY',
      'The base URL must not include a query string or fragment.',
    );
  }
  const host = stripBrackets(url.hostname);
  if (isIP(host) !== 0 && isBlockedAddress(host, policy)) {
    throw new AppError(400, 'BLOCKED_ADDRESS', 'That address is not allowed for a provider URL.');
  }
  return url;
}

export interface SafeUrlOptions {
  lookup?: LookupFn;
  policy?: SafeUrlPolicy;
}

// Full guard for user-supplied URLs: structural checks plus DNS resolution, so
// a hostname that points at a blocked address is rejected too. Clients also set
// redirect:'error', so a validated host cannot bounce the request elsewhere.
export async function assertSafeUrl(raw: string, options: SafeUrlOptions = {}): Promise<URL> {
  const policy = options.policy ?? 'remote';
  const url = parseSafeUrl(raw, policy);
  const host = stripBrackets(url.hostname);
  if (isIP(host) !== 0) return url;
  const lookup = options.lookup ?? defaultLookup;
  let addresses: { address: string; family: number }[];
  try {
    addresses = await lookup(host);
  } catch {
    throw new AppError(400, 'UNRESOLVABLE_HOST', `Could not resolve ${host}. Check the address.`);
  }
  if (addresses.length === 0) {
    throw new AppError(400, 'UNRESOLVABLE_HOST', `Could not resolve ${host}. Check the address.`);
  }
  for (const { address } of addresses) {
    if (isBlockedAddress(address, policy)) {
      throw new AppError(
        400,
        'BLOCKED_ADDRESS',
        'That host resolves to an address that is not allowed.',
      );
    }
  }
  return url;
}
