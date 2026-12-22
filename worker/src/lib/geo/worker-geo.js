import { JoyfulnestGeoResolver, DATASET_VERSION } from './resolver.js';
import { geoCoordinate } from '../../geo-client.mjs';

const GEO_DATASET_BASE_URL = 'https://divine-brook-b946.thetpaingsoe-biz.workers.dev/';

export class GeoLookupError extends Error {
  constructor(diagnostic) {
    super('Geo lookup unavailable');
    this.diagnostic = diagnostic;
  }
}

function buildDisplayName(result) {
  if (result.township?.en && result.region?.en) return `${result.township.en}, ${result.region.en}`;
  if (result.district?.en && result.region?.en) return `${result.district.en}, ${result.region.en}`;
  if (result.region?.en && !result.locality?.en) return `${result.region.en}, ${result.country?.en || ''}`.replace(/, $/, '');
  return result.displayName?.en || result.country?.en || null;
}

/** Central D1 (Geo account) cache. No family data, no migration. */
export async function resolveGeoLocation(latitude, longitude, db, ctx, fetcher = (...args) => globalThis.fetch(...args)) {
  const point = geoCoordinate(latitude, longitude);
  if (!point) return null;
  if (!db || typeof db.prepare !== 'function') throw new GeoLookupError({ stage: 'cache_binding' });
  const { coordKey } = point;
  let cached;
  try {
    cached = await db.prepare(
      'SELECT coord_key, country_code, city, region, country, display_name, dataset_version FROM geo_cache WHERE coord_key = ?'
    ).bind(coordKey).first();
  } catch { throw new GeoLookupError({ stage: 'cache_read' }); }

  if (cached?.display_name && cached.dataset_version === DATASET_VERSION) {
    return {
      coordKey: cached.coord_key, countryCode: cached.country_code, city: cached.city,
      region: cached.region, country: cached.country, displayName: cached.display_name,
      datasetVersion: cached.dataset_version, source: 'd1_cache',
    };
  }

  // Scope pending dataset requests to this invocation. The static server/CDN and
  // Central D1 provide shared caching without cross-request fetch promises.
  const resolver = new JoyfulnestGeoResolver({
    baseUrl: GEO_DATASET_BASE_URL, persistentCache: false,
    // Use manual for compatibility with older Workers runtimes. fetchJson
    // rejects non-2xx responses; no redirect destination is fetched.
    fetchImpl: url => fetcher(url.href, { redirect: 'manual', signal: AbortSignal.timeout(6000) }),
  });
  let result;
  try {
    result = await resolver.resolve({
      latitude: point.latitude, longitude: point.longitude, language: 'en',
    });
  } catch { throw new GeoLookupError(resolver.lastFailure || { stage: 'dataset_processing' }); }
  if (result?.status === 'dataset_unavailable')
    throw new GeoLookupError(resolver.lastFailure || { stage: 'dataset_unavailable' });
  if (!result || !['resolved', 'approximate'].includes(result.status)) return null;
  const displayName = buildDisplayName(result);
  if (!displayName || displayName.length > 250 || result.datasetVersion !== DATASET_VERSION) return null;
  const payload = {
    coordKey, countryCode: result.countryCode || null,
    city: result.township?.en || result.locality?.en || result.district?.en || null,
    region: result.region?.en || null, country: result.country?.en || null,
    displayName, datasetVersion: DATASET_VERSION, source: 'joyfulnest_geo',
  };
  // Same-version concurrent misses do not overwrite each other. A stale
  // dataset version can be refreshed without changing the existing schema.
  const save = (async () => {
    await db.prepare(`INSERT INTO geo_cache
      (coord_key, country_code, city, region, country, display_name, dataset_version, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(coord_key) DO UPDATE SET country_code=excluded.country_code,
        city=excluded.city, region=excluded.region, country=excluded.country,
        display_name=excluded.display_name, dataset_version=excluded.dataset_version,
        updated_at=excluded.updated_at
      WHERE geo_cache.dataset_version IS NOT excluded.dataset_version`)
      .bind(coordKey, payload.countryCode, payload.city, payload.region, payload.country,
        payload.displayName, payload.datasetVersion, Date.now()).run();
  })().catch(() => { console.error('Geo cache write failed'); });
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(save);
  else await save;
  return payload;
}
