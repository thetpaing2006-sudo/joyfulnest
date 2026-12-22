// Deploy separately in the Geo Cloudflare account. Do not bind Central D1 to
// the Joyfulnest main Worker or expose an unauthenticated resolver.
import { resolveGeoLocation, GeoLookupError } from './lib/geo/worker-geo.js';
import { geoCoordinate, validGeoToken } from './geo-client.mjs';

const reply = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

async function authorized(request, secret) {
  if (!validGeoToken(secret)) return false;
  const header = request.headers.get('Authorization') || '';
  const supplied = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!validGeoToken(supplied)) return false;
  const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  const [a, b] = await Promise.all([digest(secret), digest(supplied)]);
  let different = 0;
  for (let i = 0; i < a.length; i++) different |= a[i] ^ b[i];
  return different === 0;
}

async function readSmallJson(request) {
  if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) throw Error();
  const reader = request.body?.getReader();
  if (!reader) throw Error();
  let total = 0, text = '';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 256) { await reader.cancel(); throw Error(); }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally { reader.releaseLock(); }
}

export async function handleGeoRequest(request, env, ctx, fetcher = (...args) => globalThis.fetch(...args)) {
  const url = new URL(request.url);
  if (url.pathname !== '/resolve' || url.search) return reply({ status: 'not_found' }, 404);
  if (request.method !== 'POST') return reply({ status: 'method_not_allowed' }, 405);
  if (!await authorized(request, env.JN_GEO_SERVICE_TOKEN)) return reply({ status: 'unauthorized' }, 401);
  if (!env.GEO_DB) return reply({ status: 'unavailable', diagnostic: { stage: 'cache_binding' } }, 503);
  let input;
  try { input = await readSmallJson(request); } catch { return reply({ status: 'bad_request' }, 400); }
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).length !== 2 || !Object.hasOwn(input, 'latitude') ||
      !Object.hasOwn(input, 'longitude')) return reply({ status: 'bad_request' }, 400);
  const point = geoCoordinate(input.latitude, input.longitude);
  if (!point || input.latitude !== point.latitude || input.longitude !== point.longitude)
    return reply({ status: 'bad_request' }, 400);
  try {
    const result = await resolveGeoLocation(point.latitude, point.longitude, env.GEO_DB, ctx, fetcher);
    return result ? reply({ status: 'resolved', location: result }) : reply({ status: 'no_match' });
  } catch (error) {
    // Only reached after authentication; never include raw errors, coordinates,
    // headers, tokens, database contents or user data.
    const diagnostic = error instanceof GeoLookupError ? error.diagnostic : { stage: 'internal' };
    return reply({ status: 'unavailable', diagnostic }, 503);
  }
}

export default { fetch: (request, env, ctx) => handleGeoRequest(request, env, ctx) };
