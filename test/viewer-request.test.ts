/**
 * The CloudFront function, loaded the way the CloudFront runtime loads it: as a script
 * defining `handler`, with no exports.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type Req = { uri: string; headers: Record<string, { value: string }>; querystring?: Record<string, { value: string; multiValue?: { value: string }[] }> };
type Res = { statusCode: number; headers: Record<string, { value: string }> };

const source = readFileSync(resolve(import.meta.dirname, '../infra/functions/viewer-request.js'), 'utf8');
const handler = new Function(`${source}\nreturn handler;`)() as (e: { request: Req }) => Req | Res;
const run = (uri: string, host = 'nityavani.rolledoff.com', querystring: Req['querystring'] = {}) =>
  handler({ request: { uri, headers: { host: { value: host } }, querystring } });
const uriOf = (uri: string) => (run(uri) as Req).uri;

describe('canonical host redirect', () => {
  it('301s the alternate spelling to the same path and query', () => {
    const r = run('/v/gita/2-47', 'nithyavani.rolledoff.com', { utm: { value: 'x' }, a: { value: '', multiValue: [{ value: '1' }, { value: '2' }] } }) as Res;
    expect(r.statusCode).toBe(301);
    expect(r.headers['location']!.value).toBe('https://nityavani.rolledoff.com/v/gita/2-47?utm=x&a=1&a=2');
  });

  it('is case-insensitive on the host', () => {
    expect((run('/', 'NITHYAVANI.rolledoff.com') as Res).statusCode).toBe(301);
  });

  it('does not redirect the canonical host or the CloudFront default name', () => {
    expect('statusCode' in run('/')).toBe(false);
    expect('statusCode' in run('/', 'd1234.cloudfront.net')).toBe(false);
  });
});

describe('routing', () => {
  it.each([
    ['/v/gita/2-47', '/v/gita/2-47.html'],
    ['/v/gita/2-47/', '/v/gita/2-47.html'],
    ['/v/hanuman-chalisa/doha-1', '/v/hanuman-chalisa/doha-1.html'],
    ['/v/upanishads/isha-1', '/v/upanishads/isha-1.html'],
    ['/v/gita/2-47.html', '/v/gita/2-47.html'],
    ['/', '/index.html'],
    ['/tracks', '/index.html'],
    ['/tracks/gita', '/index.html'],
    ['/progress', '/index.html'],
    ['/assets/index-abc.js', '/assets/index-abc.js'],
    ['/data/gita/r/2-47.json', '/data/gita/r/2-47.json'],
    ['/sw.js', '/sw.js'],
    ['/manifest.webmanifest', '/manifest.webmanifest'],
    ['/v/Gita/2-47', '/index.html'],
    ['/v/gita/../../etc', '/index.html'],
    ['/__proto__', '/index.html'],
  ])('%s -> %s', (uri, expected) => {
    expect(uriOf(uri)).toBe(expected);
  });

  it('a dotted directory does not make a route look like a file', () => {
    expect(uriOf('/some.dir/route')).toBe('/index.html');
  });
});
