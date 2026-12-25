import test from 'node:test';
import assert from 'node:assert/strict';
import { handleFamilyWeather } from './family-weather.mjs';

const sampleOpenMeteo = () => ({
  timezone: 'Asia/Yangon',
  current: {
    time: '2026-12-25T10:00',
    temperature_2m: 28.44,
    apparent_temperature: 31.16,
    relative_humidity_2m: 68.2,
    precipitation_probability: 20,
    weather_code: 2,
    wind_speed_10m: 11.44,
    is_day: 1
  },
  hourly: {
    time: [
      '2026-12-25T09:00',
      '2026-12-25T10:00',
      '2026-12-25T11:00',
      '2026-12-25T12:00'
    ],
    temperature_2m: [27.0, 28.4, 29.8, 31.1],
    precipitation_probability: [10, 20, 25, 30],
    weather_code: [1, 2, 2, 3],
    is_day: [1, 1, 1, 1]
  },
  daily: {
    time: ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29'],
    weather_code: [2, 61, 3, 1, 0],
    temperature_2m_max: [32.4, 30.2, 31.0, 32.1, 33.0],
    temperature_2m_min: [21.3, 20.8, 21.1, 20.9, 21.2],
    precipitation_probability_max: [25, 70, 30, 10, 5]
  }
});

function memoryCache() {
  const store = new Map();
  return {
    async match(req) {
      const hit = store.get(req.url);
      return hit ? hit.clone() : undefined;
    },
    async put(req, res) {
      store.set(req.url, res.clone());
    },
    size: () => store.size
  };
}

const session = { user_id: 'u1', family_id: 'f1', role: 'owner' };

test('rejects unauthenticated and non-GET requests', async () => {
  const unauth = await handleFamilyWeather(
    new Request('https://joyfulnest.life/api/family/weather?lat=16.87&lon=96.20'),
    {},
    null
  );
  assert.equal(unauth.status, 401);

  const post = await handleFamilyWeather(
    new Request('https://joyfulnest.life/api/family/weather?lat=16.87&lon=96.20', { method: 'POST' }),
    {},
    session
  );
  assert.equal(post.status, 405);
});

test('validates and rejects malformed or out-of-range coordinates', async () => {
  for (const query of ['', '?lat=abc&lon=96', '?lat=95&lon=96', '?lat=16&lon=200', '?lat=16']) {
    const res = await handleFamilyWeather(
      new Request('https://joyfulnest.life/api/family/weather' + query),
      {},
      session,
      { cache: memoryCache(), fetcher: async () => { throw new Error('must not fetch'); } }
    );
    assert.equal(res.status, 400, query);
  }
});

test('fetches Open-Meteo with rounded city coordinates, caches 30 min, and includes CC BY 4.0 attribution', async () => {
  const cache = memoryCache();
  let calls = 0;
  let seenUrl = '';
  let seenOpts = null;
  let clock = Date.parse('2026-12-25T03:30:00.000Z');

  const fetcher = async (url, opts) => {
    calls++;
    seenUrl = url;
    seenOpts = opts;
    return Response.json(sampleOpenMeteo());
  };

  const first = await handleFamilyWeather(
    new Request('https://joyfulnest.life/api/family/weather?lat=16.86614&lon=96.19518&tz=Asia/Yangon'),
    {},
    session,
    { fetcher, cache, now: () => clock }
  );
  assert.equal(first.status, 200);
  const body = await first.json();
  assert.equal(body.ok, true);
  assert.equal(body.cached, false);
  assert.equal(body.stale, false);
  assert.equal(body.units.temperature, 'celsius');
  assert.equal(body.current.temperatureC, 28.4);
  assert.equal(body.current.apparentTemperatureC, 31.2);
  assert.equal(body.current.humidityPercent, 68);
  assert.equal(body.current.rainProbability, 20);
  assert.equal(body.current.windSpeedKmh, 11.4);
  assert.equal(body.current.weatherCode, 2);
  assert.equal(body.hourly.length, 3);
  assert.equal(body.hourly[0].time, '2026-12-25T10:00');
  assert.equal(body.daily.length, 5);
  assert.match(body.attribution, /Open-Meteo\.com/);
  assert.match(body.attribution, /CC BY 4\.0/);
  assert.equal(body.licenseUrl, 'https://creativecommons.org/licenses/by/4.0/');

  const upstream = new URL(seenUrl);
  assert.equal(upstream.origin + upstream.pathname, 'https://api.open-meteo.com/v1/forecast');
  assert.equal(upstream.searchParams.get('latitude'), '16.87');
  assert.equal(upstream.searchParams.get('longitude'), '96.20');
  assert.equal(upstream.searchParams.get('temperature_unit'), 'celsius');
  assert.equal(seenOpts.redirect, 'error');
  assert.equal(seenOpts.signal instanceof AbortSignal, true);
  assert.equal(calls, 1);

  // Within 30 minutes: served from cache without calling upstream again.
  clock += 20 * 60 * 1000;
  const second = await handleFamilyWeather(
    new Request('https://joyfulnest.life/api/family/weather?lat=16.8699&lon=96.2011&tz=Asia/Yangon'),
    {},
    session,
    { fetcher, cache, now: () => clock }
  );
  const body2 = await second.json();
  assert.equal(body2.cached, true);
  assert.equal(body2.stale, false);
  assert.equal(calls, 1);

  // After 30 minutes when upstream fails: returns honest stale cache.
  clock += 20 * 60 * 1000;
  const staleRes = await handleFamilyWeather(
    new Request('https://joyfulnest.life/api/family/weather?lat=16.87&lon=96.20&tz=Asia/Yangon'),
    {},
    session,
    { fetcher: async () => { throw new Error('network down'); }, cache, now: () => clock }
  );
  assert.equal(staleRes.status, 200);
  const staleBody = await staleRes.json();
  assert.equal(staleBody.ok, true);
  assert.equal(staleBody.cached, true);
  assert.equal(staleBody.stale, true);
  assert.equal(staleBody.current.temperatureC, 28.4);
});

test('returns honest 503 unavailable on upstream error or invalid schema with no cache', async () => {
  const errRes = await handleFamilyWeather(
    new Request('https://joyfulnest.life/api/family/weather?lat=16.87&lon=96.20&tz=Asia/Yangon'),
    {},
    session,
    { fetcher: async () => new Response('down', { status: 502 }), cache: memoryCache() }
  );
  assert.equal(errRes.status, 503);
  const errBody = await errRes.json();
  assert.equal(errBody.ok, false);
  assert.equal(errBody.unavailable, true);
  assert.equal(errBody.current, undefined);

  const badSchema = await handleFamilyWeather(
    new Request('https://joyfulnest.life/api/family/weather?lat=16.87&lon=96.20&tz=Asia/Yangon'),
    {},
    session,
    { fetcher: async () => Response.json({ current: { temperature_2m: 'hot' } }), cache: memoryCache() }
  );
  assert.equal(badSchema.status, 503);
});
