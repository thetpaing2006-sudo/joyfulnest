// Bounded Cloudflare Worker proxy for Open-Meteo Forecast API.
// Uses rounded city-level coordinates only (2 decimal places ~1.1 km).
// Never receives private photo GPS or family addresses.
// Attribution: Weather data by Open-Meteo.com (CC BY 4.0).

const OPEN_METEO_HOST = 'https://api.open-meteo.com/v1/forecast';
const WEATHER_TIMEOUT_MS = 6000;
const FRESH_TTL_MS = 30 * 60 * 1000;
const STALE_MAX_MS = 6 * 60 * 60 * 1000;
const ATTRIBUTION = 'Weather data by Open-Meteo.com (CC BY 4.0)';
const PROVIDER_URL = 'https://open-meteo.com/';
const LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/';

const jsonResponse = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
      ...headers
    }
  });

const finite = v => typeof v === 'number' && Number.isFinite(v);
const nullableNumber = v => (v === null || v === undefined ? null : finite(v) ? v : undefined);
const validWeatherCode = v => Number.isInteger(v) && v >= 0 && v <= 99;
const round1 = v => (finite(v) ? Math.round(v * 10) / 10 : null);
const roundInt = v => (finite(v) ? Math.round(v) : null);

function validateTimezone(raw) {
  if (!raw || typeof raw !== 'string') return 'auto';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64 || !/^[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(trimmed)) {
    return 'auto';
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed });
    return trimmed;
  } catch {
    return 'auto';
  }
}

function parseCoordinates(searchParams) {
  const rawLat = searchParams.get('lat');
  const rawLon = searchParams.get('lon');
  if (rawLat === null || rawLon === null || rawLat.trim() === '' || rawLon.trim() === '') return null;
  const lat = Number(rawLat);
  const lon = Number(rawLon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  // Round to 2 decimal places for city-level cache sharing and privacy.
  return {
    lat: Math.round(lat * 100) / 100,
    lon: Math.round(lon * 100) / 100
  };
}

function normalizeOpenMeteo(data, requestedTz) {
  if (!data || typeof data !== 'object') return null;
  const cur = data.current;
  if (!cur || typeof cur !== 'object') return null;
  if (!finite(cur.temperature_2m) || !finite(cur.apparent_temperature) || !validWeatherCode(cur.weather_code)) {
    return null;
  }
  const humidity = nullableNumber(cur.relative_humidity_2m);
  const wind = nullableNumber(cur.wind_speed_10m);
  const rainProb = nullableNumber(cur.precipitation_probability);
  if (humidity === undefined || wind === undefined || rainProb === undefined) return null;

  const isDay = cur.is_day === 0 ? false : cur.is_day === 1 ? true : null;
  const currentTime = typeof cur.time === 'string' ? cur.time : null;

  const hourly = [];
  const h = data.hourly;
  if (h && Array.isArray(h.time) && Array.isArray(h.temperature_2m) && Array.isArray(h.weather_code)) {
    const startIdx = currentTime ? h.time.findIndex(t => typeof t === 'string' && t >= currentTime) : 0;
    const from = startIdx >= 0 ? startIdx : 0;
    for (let i = from; i < h.time.length && hourly.length < 12; i++) {
      const t = h.time[i];
      const temp = h.temperature_2m[i];
      const code = h.weather_code[i];
      const rain = Array.isArray(h.precipitation_probability) ? h.precipitation_probability[i] : null;
      const hd = Array.isArray(h.is_day) ? h.is_day[i] : null;
      if (typeof t !== 'string' || !finite(temp) || !validWeatherCode(code)) continue;
      hourly.push({
        time: t,
        temperatureC: round1(temp),
        rainProbability: finite(rain) ? Math.max(0, Math.min(100, roundInt(rain))) : null,
        weatherCode: code,
        isDay: hd === 0 ? false : hd === 1 ? true : null
      });
    }
  }

  const daily = [];
  const d = data.daily;
  if (
    d &&
    Array.isArray(d.time) &&
    Array.isArray(d.weather_code) &&
    Array.isArray(d.temperature_2m_max) &&
    Array.isArray(d.temperature_2m_min)
  ) {
    for (let i = 0; i < d.time.length && daily.length < 5; i++) {
      const date = d.time[i];
      const code = d.weather_code[i];
      const maxC = d.temperature_2m_max[i];
      const minC = d.temperature_2m_min[i];
      const rainMax = Array.isArray(d.precipitation_probability_max) ? d.precipitation_probability_max[i] : null;
      if (typeof date !== 'string' || !validWeatherCode(code) || !finite(maxC) || !finite(minC)) continue;
      daily.push({
        date,
        weatherCode: code,
        tempMaxC: round1(maxC),
        tempMinC: round1(minC),
        rainProbabilityMax: finite(rainMax) ? Math.max(0, Math.min(100, roundInt(rainMax))) : null
      });
    }
  }

  const timezone = typeof data.timezone === 'string' && data.timezone.length <= 64 ? data.timezone : requestedTz;
  return {
    timezone,
    units: {
      temperature: 'celsius',
      windSpeed: 'kmh',
      precipitationProbability: 'percent'
    },
    current: {
      time: currentTime,
      temperatureC: round1(cur.temperature_2m),
      apparentTemperatureC: round1(cur.apparent_temperature),
      humidityPercent: humidity === null ? null : Math.max(0, Math.min(100, roundInt(humidity))),
      rainProbability: rainProb === null ? null : Math.max(0, Math.min(100, roundInt(rainProb))),
      weatherCode: cur.weather_code,
      windSpeedKmh: wind === null ? null : Math.max(0, round1(wind)),
      isDay
    },
    hourly,
    daily,
    attribution: ATTRIBUTION,
    providerUrl: PROVIDER_URL,
    licenseUrl: LICENSE_URL
  };
}

export async function handleFamilyWeather(
  request,
  env,
  session,
  { fetcher = fetch, cache = globalThis.caches?.default ?? null, now = Date.now } = {}
) {
  if (request.method !== 'GET') {
    return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405, { Allow: 'GET' });
  }
  if (!session) {
    return jsonResponse({ ok: false, error: 'Unauthorized.' }, 401);
  }
  const url = new URL(request.url);
  const coords = parseCoordinates(url.searchParams);
  if (!coords) {
    return jsonResponse({ ok: false, error: 'Valid city coordinates (lat, lon) are required.' }, 400);
  }
  const tz = validateTimezone(url.searchParams.get('tz'));
  const latStr = coords.lat.toFixed(2);
  const lonStr = coords.lon.toFixed(2);
  const cacheKeyUrl = `https://weather-cache.joyfulnest.internal/v1?lat=${latStr}&lon=${lonStr}&tz=${encodeURIComponent(tz)}`;
  const cacheKey = new Request(cacheKeyUrl, { method: 'GET' });

  let cachedEntry = null;
  if (cache && typeof cache.match === 'function') {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const parsed = await hit.json();
        if (parsed && typeof parsed.fetchedAt === 'string' && parsed.payload?.current) {
          const age = now() - Date.parse(parsed.fetchedAt);
          if (Number.isFinite(age) && age >= 0 && age < STALE_MAX_MS) {
            cachedEntry = { ...parsed, age };
            if (age < FRESH_TTL_MS) {
              return jsonResponse(
                { ok: true, ...parsed.payload, fetchedAt: parsed.fetchedAt, cached: true, stale: false },
                200,
                { 'Cache-Control': 'private, max-age=300' }
              );
            }
          }
        }
      }
    } catch {
      cachedEntry = null;
    }
  }

  const upstream = new URL(OPEN_METEO_HOST);
  upstream.searchParams.set('latitude', latStr);
  upstream.searchParams.set('longitude', lonStr);
  upstream.searchParams.set('timezone', tz);
  upstream.searchParams.set('temperature_unit', 'celsius');
  upstream.searchParams.set('wind_speed_unit', 'kmh');
  upstream.searchParams.set('forecast_days', '5');
  upstream.searchParams.set(
    'current',
    'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,weather_code,wind_speed_10m,is_day'
  );
  upstream.searchParams.set('hourly', 'temperature_2m,precipitation_probability,weather_code,is_day');
  upstream.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
  );

  try {
    const response = await fetcher(upstream.toString(), {
      method: 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
      headers: { Accept: 'application/json' }
    });
    if (!response?.ok) throw new Error('weather-upstream-status');
    const raw = await response.json();
    const payload = normalizeOpenMeteo(raw, tz);
    if (!payload) throw new Error('weather-upstream-invalid');

    const fetchedAt = new Date(now()).toISOString();
    if (cache && typeof cache.put === 'function') {
      try {
        await cache.put(
          cacheKey,
          new Response(JSON.stringify({ fetchedAt, payload }), {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': `public, max-age=${Math.floor(STALE_MAX_MS / 1000)}`
            }
          })
        );
      } catch {
        // Non-fatal: still return validated live weather.
      }
    }
    return jsonResponse(
      { ok: true, ...payload, fetchedAt, cached: false, stale: false },
      200,
      { 'Cache-Control': 'private, max-age=300' }
    );
  } catch {
    if (cachedEntry) {
      return jsonResponse(
        { ok: true, ...cachedEntry.payload, fetchedAt: cachedEntry.fetchedAt, cached: true, stale: true },
        200,
        { 'Cache-Control': 'private, max-age=60' }
      );
    }
    return jsonResponse(
      {
        ok: false,
        unavailable: true,
        error: 'Weather service is temporarily unavailable.',
        attribution: ATTRIBUTION,
        providerUrl: PROVIDER_URL,
        licenseUrl: LICENSE_URL
      },
      503
    );
  }
}
