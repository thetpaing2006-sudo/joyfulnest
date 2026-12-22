import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { geoCoordinate, geoConfigured, requestGeoLocation } from './geo-client.mjs';
import { handleGeoRequest } from './geo-service.mjs';
import { resolveGeoLocation } from './lib/geo/worker-geo.js';
import { resolvePhotoPlace, publicMemoryLocation, extractDriveMetadata, placeLookupEnabled } from './memory-metadata.js';

const token = 'test-secret-' + 'a'.repeat(40);
const endpoint = 'https://geo-api.example.test/resolve';
const conf = { JN_GEO_SERVICE_URL: endpoint, JN_GEO_SERVICE_TOKEN: token };
const point = { latitude: 16.800123, longitude: 96.150432 };
const rounded = { latitude: 16.8, longitude: 96.15 };
const coordKey = '16.800,96.150';
const rectangle = (a,b,c,d) => ({ type: 'Polygon', coordinates: [[[a,b],[c,b],[c,d],[a,d],[a,b]]] });
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
function database(schema) {
  const raw = new DatabaseSync(':memory:');
  raw.exec(schema);
  const calls = [];
  const db = { prepare(sql) {
    calls.push(sql);
    const stmt = raw.prepare(sql);
    const bound = (...args) => ({
      first: async () => stmt.get(...args),
      all: async () => ({ results: stmt.all(...args) }),
      run: async () => ({ meta: { changes: stmt.run(...args).changes } }),
    });
    return { ...bound(), bind: bound };
  }};
  return { raw, db, calls };
}
function central() {
  return database(`CREATE TABLE geo_cache (coord_key TEXT PRIMARY KEY, country_code TEXT,
    city TEXT, region TEXT, country TEXT, display_name TEXT NOT NULL, dataset_version TEXT DEFAULT '1.0.0', updated_at INTEGER NOT NULL)`);
}
function main() {
  const out = database(`CREATE TABLE app_settings(key TEXT PRIMARY KEY,value_json,scope,family_id,updated_at);
    CREATE TABLE audit_logs(id,family_id,actor_user_id,action,target_type,target_id,metadata_json,created_at);
    INSERT INTO app_settings VALUES ('feature:memory_intelligence:f1','true','family','f1','now'),
    ('feature:memory_place_lookup:f1','true','family','f1','now'),
    ('feature:memory_intelligence:f2','true','family','f2','now'),
    ('feature:memory_place_lookup:f2','false','family','f2','now'),
    ('platform.geoapify.daily:historical','500','platform',NULL,'now');`);
  return { ...out, env: { ...conf, DB: out.db, GEOAPIFY_API_KEY: 'obsolete-must-not-be-used' } };
}
function fixtureFetch() {
  const calls = [];
  let fail = false;
  const fetcher = async (input, options) => {
    const url = new URL(input);
    calls.push(url.pathname);
    assert.equal(url.origin, 'https://divine-brook-b946.thetpaingsoe-biz.workers.dev');
    assert.equal(url.search, '');
    assert.equal(options.redirect, 'manual');
    if (fail) return json({}, 503);
    if (url.pathname === '/countries-50m-plus-small-10m.json') return json({ countries: [
      { code:'MM', name:'Myanmar', bbox:[90,10,100,30], geometry:rectangle(90,10,100,30) },
      { code:'DE', name:'Germany', bbox:[5,47,15,55], geometry:rectangle(5,47,15,55) },
    ] });
    if (url.pathname === '/myanmar/adm1.json') return json({ features: [{ name: 'Yangon', geometry: rectangle(95,16,97,18) }] });
    if (url.pathname === '/myanmar/adm2.json') return json({ features: [{ name: 'Yangon East', geometry: rectangle(96,16,97,17) }] });
    if (url.pathname === '/myanmar/adm3.json') return json({ features: [{ name: 'Botahtaung', geometry: rectangle(96.1,16.7,96.2,16.9) }] });
    if (url.pathname === '/places/MM.json') return json({ places: [{ name:'Yangon', latitude:16.8, longitude:96.15, population:100000, region:'Other' }] });
    if (url.pathname === '/places/DE.json') return json({ places: [{ name:'Dusseldorf', latitude:51.217, longitude:6.778, population:100000, region:'North Rhine-Westphalia' }] });
    throw Error('Unexpected static dataset request');
  };
  return { calls, fetcher, fail: value => { fail = value; } };
}
function integration() {
  const cache = central(), fixture = fixtureFetch(), pending = [];
  const ctx = { waitUntil: p => pending.push(p) };
  const requests = [];
  const gateway = async (url, options) => {
    assert.equal(url, endpoint);
    assert.equal(options.redirect, 'manual');
    const body = JSON.parse(options.body);
    requests.push(body);
    assert.deepEqual(Object.keys(body).sort(), ['latitude','longitude']);
    const response = await handleGeoRequest(new Request(url, options), {
      JN_GEO_SERVICE_TOKEN: token, GEO_DB: cache.db,
    }, ctx, fixture.fetcher);
    return response;
  };
  return { cache, fixture, pending, requests, gateway, flush: () => Promise.all(pending) };
}
const call = (body, options = {}) => new Request(endpoint, {
  method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
  body: JSON.stringify(body), ...options,
});

test('three decimal canonical key, preserves valid zero and rejects coercion/range errors', () => {
  assert.deepEqual(geoCoordinate(point.latitude, point.longitude), { ...rounded, coordKey });
  assert.equal(geoCoordinate(-0.0001, 0).coordKey, '0.000,0.000');
  assert.equal(geoCoordinate(90, -180).coordKey, '90.000,-180.000');
  for (const invalid of [[null,0],['16.8',0],[NaN,0],[Infinity,0],[91,0],[0,-181]]) assert.equal(geoCoordinate(...invalid), null);
  assert.equal(extractDriveMetadata({location:point}).gps.latitude, point.latitude);
});
test('configuration fail-closed and legacy Geoapify key never enables service', async () => {
  assert.equal(geoConfigured(conf),true);
  for (const env of [{ GEOAPIFY_API_KEY:'old' }, {...conf, JN_GEO_SERVICE_URL:'http://geo-api.example.test/resolve'}, {...conf, JN_GEO_SERVICE_URL:endpoint+'?token=leak'}, {...conf, JN_GEO_SERVICE_URL:'https://a:b@geo-api.example.test/resolve'}, {...conf, JN_GEO_SERVICE_TOKEN:'short'}]) {
    assert.equal(geoConfigured(env), false);
    const result = await requestGeoLocation(env,point.latitude,point.longitude,()=>{throw Error('must not fetch')});
    assert.ok(['key_missing','key_invalid_format'].includes(result.status));
  }
});
test('real service rejects unauthorized, wrong path or method before touching D1', async () => {
  const {db,calls} = central();
  const env = {GEO_DB:db, JN_GEO_SERVICE_TOKEN:token};
  const fetcher = () => {throw Error('must not fetch');};
  for (const req of [
    call(rounded,{headers:{'Content-Type':'application/json'}}),
    call(rounded,{headers:{'Content-Type':'application/json', Authorization:'Bearer '+'x'.repeat(40)}})
  ]) assert.equal((await handleGeoRequest(req,env,{},fetcher)).status,401);
  assert.equal((await handleGeoRequest(new Request(endpoint),env,{},fetcher)).status,405);
  assert.equal((await handleGeoRequest(new Request(endpoint+'?x=1'),env,{},fetcher)).status,404);
  assert.equal((await handleGeoRequest(call(rounded),{GEO_DB:db},{},fetcher)).status,401);
  assert.equal(calls.length,0);
});
test('service validates rounded coordinates, exact fields and bounded JSON', async () => {
  const {db,calls}=central(), env={GEO_DB:db, JN_GEO_SERVICE_TOKEN:token};
  for (const body of [point,{latitude:null,longitude:0},{latitude:'16.8',longitude:96.15},
    {...rounded,familyId:'private'}, {latitude:0,longitude:181}, {latitude:'a'.repeat(300),longitude:0}]) {
    assert.equal((await handleGeoRequest(call(body),env,{},()=>{throw Error()})).status,400);
  }
  assert.equal((await handleGeoRequest(call(rounded),{JN_GEO_SERVICE_TOKEN:token},{},()=>{throw Error()})).status,503);
  assert.equal(calls.length,0);
});
test('actual engine resolves Myanmar polygons; Central SQLite cache shared and durable', async () => {
  const i=integration();
  const first=await requestGeoLocation(conf,point.latitude,point.longitude,i.gateway);
  assert.equal(first.status,'resolved');
  assert.equal(first.place.name,'Botahtaung, Yangon');
  assert.deepEqual(i.requests,[rounded]);
  await i.flush();
  assert.equal(i.pending.length,1);
  const row=i.cache.raw.prepare('SELECT * FROM geo_cache').get();
  assert.equal(row.coord_key,coordKey);
  assert.equal(row.city,'Botahtaung');
  assert.equal(row.dataset_version,'1.0.0');
  assert.equal(i.fixture.calls.length,5);
  const cached=await resolveGeoLocation(16.8002,96.1501,i.cache.db,{},()=>{throw Error('cache should avoid dataset')});
  assert.equal(cached.source,'d1_cache');
  assert.equal(cached.displayName,first.place.name);
  assert.equal(i.cache.raw.prepare('SELECT COUNT(*) AS n FROM geo_cache').get().n,1);
  assert.equal(i.fixture.calls.length,5);
});
test('global city label from GeoNames, ocean not cached', async () => {
  const i=integration();
  assert.equal((await requestGeoLocation(conf,51.2171,6.77829,i.gateway)).place.name,'Dusseldorf, Germany');
  assert.equal((await requestGeoLocation(conf,0,0,i.gateway)).status,'no_match');
  await i.flush();
  assert.equal(i.cache.raw.prepare('SELECT COUNT(*) AS n FROM geo_cache').get().n,1);
});
test('stale dataset version refreshes existing key without schema change; 2-decimal keys isolated', async () => {
  const i=integration();
  const insert=i.cache.raw.prepare('INSERT INTO geo_cache VALUES (?,?,?,?,?,?,?,?)');
  insert.run(coordKey,'MM','old',null,'Myanmar','old label','0.9.0',1);
  insert.run('16.80,96.15','MM','old',null,'Myanmar','old grid','1.0.0',1);
  assert.equal((await requestGeoLocation(conf,point.latitude,point.longitude,i.gateway)).place.name,'Botahtaung, Yangon');
  await i.flush();
  assert.equal(i.cache.raw.prepare('SELECT dataset_version FROM geo_cache WHERE coord_key=?').get(coordKey).dataset_version,'1.0.0');
  assert.equal(i.cache.raw.prepare('SELECT display_name FROM geo_cache WHERE coord_key=?').get('16.80,96.15').display_name,'old grid');
});
test('dataset failure returns retryable error; no poison cache, retry works', async () => {
  const i=integration();
  i.fixture.fail(true);
  assert.equal((await requestGeoLocation(conf,point.latitude,point.longitude,i.gateway)).status,'provider_error');
  assert.equal(i.cache.raw.prepare('SELECT COUNT(*) AS n FROM geo_cache').get().n,0);
  i.fixture.fail(false);
  assert.equal((await requestGeoLocation(conf,point.latitude,point.longitude,i.gateway)).status,'resolved');
  await i.flush();
  assert.equal(i.cache.raw.prepare('SELECT COUNT(*) AS n FROM geo_cache').get().n,1);
});
test('D1 failure fails closed before dataset access', async () => {
  const env={GEO_DB:{prepare(){throw Error('broken')}},JN_GEO_SERVICE_TOKEN:token};
  let fetched=0;
  const response=await handleGeoRequest(call(rounded),env,{},()=>{fetched++;throw Error()});
  assert.equal(response.status,503);
  assert.equal(fetched,0);
});
test('main metadata only sends rounded GPS; no main D1 cache or old quota operations', async () => {
  const m=main(), i=integration();
  const original={...point,caption:'private',family_id:'f1',photoTime:'12:00'};
  const a={...original}, b={...original};
  assert.equal(await resolvePhotoPlace(m.env,'f1',a,i.gateway),true);
  await i.flush();
  assert.equal(await resolvePhotoPlace(m.env,'f1',b,i.gateway),true);
  assert.equal(a.photoLocation,'Botahtaung, Yangon');
  assert.equal(a.locationSource,'joyfulnest_geo');
  assert.equal(a.latitude,original.latitude);
  assert.equal(a.longitude,original.longitude);
  assert.equal(a.caption,original.caption);
  assert.deepEqual(i.requests,[rounded,rounded]);
  assert.equal(i.fixture.calls.length,5);
  assert.ok(m.calls.every(s=>!s.includes('INSERT')&&!s.includes('UPDATE')&&!s.includes('geo_cache')&&!s.includes('geoapify')));
  assert.equal(m.raw.prepare('SELECT COUNT(*) AS n FROM app_settings').get().n,5);
});
test('main gates disabled/foreign/hidden/manual/already named and global policy', async () => {
  const m=main(), i=integration();
  assert.equal(await placeLookupEnabled(m.env,'f1'),true);
  assert.equal(await placeLookupEnabled(m.env,'f2'),false);
  for (const [family,data] of [['f2',point],['foreign',point],['f1',{...point,locationHidden:true}],['f1',{...point,manualLocation:true}],['f1',{...point,photoLocation:'Already named'}],['f1',{latitude:99,longitude:0}]]) {
    assert.equal(await resolvePhotoPlace(m.env,family,{...data},i.gateway),false);
  }
  m.raw.prepare('INSERT INTO app_settings VALUES (?,?,?,?,?)').run('platform.storage.policy.v1','{"geoEnabled":0}','platform',null,'now');
  assert.equal(await resolvePhotoPlace(m.env,'f1',{...point},i.gateway),false);
  assert.equal(i.requests.length,0);
});
test('client rejects mismatched response/version and does not fall back to Geoapify', async () => {
  for (const result of [
    {coordKey:'wrong',datasetVersion:'1.0.0',displayName:'Wrong',source:'joyfulnest_geo'},
    {coordKey,datasetVersion:'0.9.0',displayName:'Wrong',source:'joyfulnest_geo'},
    {coordKey,datasetVersion:'1.0.0',displayName:'',source:'joyfulnest_geo'},
    {coordKey,datasetVersion:'1.0.0',displayName:'Wrong',source:'geoapify'},
  ]) {
    assert.equal((await requestGeoLocation(conf,point.latitude,point.longitude,async()=>json({status:'resolved',location:result}))).status,'invalid_response');
  }
  const m=main(), data={...point};
  let count=0;
  assert.equal(await resolvePhotoPlace(m.env,'f1',data,async url=>{count++;assert.equal(url,endpoint);return json({},403)}),false);
  assert.equal(count,1);
  assert.deepEqual(data,point);
});
test('legacy label compatibility and hidden location remain unchanged', () => {
  assert.equal(publicMemoryLocation({photoLocation:'Random shop',locationArea:'Yangon City, Yangon, Myanmar',locationSource:'geoapify'}).photoLocation,'Yangon, Myanmar');
  assert.deepEqual(publicMemoryLocation({...point,photoLocation:'Yangon',locationHidden:true}),{
    photoLocation:'',locationArea:'',locationSource:null,locationHidden:true,latitude:null,longitude:null,
  });
});

test('authenticated diagnostics distinguish D1 binding and read failures without leaking raw errors', async () => {
  const invalid = { JN_GEO_SERVICE_TOKEN: token };
  const noBinding = await handleGeoRequest(call(rounded), invalid, {}, () => { throw Error('never fetch'); });
  assert.deepEqual(await noBinding.json(), {status:'unavailable',diagnostic:{stage:'cache_binding'}});
  const broken = await handleGeoRequest(call(rounded), {...invalid,GEO_DB:{prepare(){throw Error('SECRET raw DB detail')}}}, {}, () => { throw Error('never fetch'); });
  assert.equal(broken.status,503);
  assert.deepEqual(await broken.json(), { status:'unavailable', diagnostic:{stage:'cache_read'} });
  const unauth = await handleGeoRequest(call(rounded,{headers:{'Content-Type':'application/json'}}),invalid,{},()=>{throw Error()});
  assert.equal(unauth.status,401);
  assert.deepEqual(await unauth.json(),{status:'unauthorized'});
});
test('dataset HTTP, invalid JSON, invalid shape and network errors produce safe authenticated diagnostics', async () => {
  for (const [fetcher,diagnostic] of [
    [async()=>json({},404),{stage:'dataset_http',dataset:'countries',upstreamStatus:404}],
    [async()=>new Response('<html>private details</html>'),{stage:'dataset_json',dataset:'countries'}],
    [async()=>json({wrong:'raw data'}),{stage:'dataset_shape',dataset:'countries'}],
    [async()=>{throw Error('secret Illegal invocation raw detail')},{stage:'dataset_fetch',dataset:'countries',reason:'illegal_invocation'}],
    [async()=>{throw Error('secret network details')},{stage:'dataset_fetch',dataset:'countries',reason:'network_or_runtime'}],
  ]) {
    const cache=central();
    const response=await handleGeoRequest(call(rounded),{JN_GEO_SERVICE_TOKEN:token,GEO_DB:cache.db},{},fetcher);
    assert.equal(response.status,503);
    assert.deepEqual(await response.json(),{status:'unavailable',diagnostic});
    assert.equal(cache.raw.prepare('SELECT COUNT(*) AS n FROM geo_cache').get().n,0);
  }
});
test('native dataset fetch receives a string URL, same source contract and no extra request data', async () => {
  const cache=central(), fixture=fixtureFetch();
  const result=await resolveGeoLocation(16.8,96.15,cache.db,{},(url,options)=>{
    assert.equal(typeof url,'string');
    assert.equal(options.redirect,'manual');
    assert.ok(options.signal);
    assert.equal(options.headers,undefined);
    return fixture.fetcher(url,options);
  });
  assert.equal(result.displayName,'Botahtaung, Yangon');
  assert.equal(fixture.calls.length,5);
});

test('main caller uses old-runtime compatible manual redirects and never forwards the token', async () => {
  let calls=0;
  const result=await requestGeoLocation(conf,point.latitude,point.longitude,async(url,options)=>{
    calls++;
    assert.equal(url,endpoint);
    assert.equal(options.redirect,'manual');
    assert.equal(options.headers.Authorization,'Bearer '+token);
    return new Response(null,{status:307,headers:{Location:'https://untrusted.example.test/steal'}});
  });
  assert.deepEqual(result,{status:'provider_error',httpStatus:307});
  assert.equal(calls,1);
});

test('dataset redirects fail closed with exact upstream status and no cache write', async () => {
  const cache=central();
  let calls=0;
  const response=await handleGeoRequest(call(rounded),{JN_GEO_SERVICE_TOKEN:token,GEO_DB:cache.db},{},async(url,options)=>{
    calls++;
    assert.equal(options.redirect,'manual');
    assert.equal(new URL(url).origin,'https://divine-brook-b946.thetpaingsoe-biz.workers.dev');
    return new Response(null,{status:302,headers:{Location:'https://untrusted.example.test/dataset'}});
  });
  assert.equal(response.status,503);
  assert.deepEqual(await response.json(),{status:'unavailable',diagnostic:{stage:'dataset_http',dataset:'countries',upstreamStatus:302}});
  assert.equal(calls,1);
  assert.equal(cache.raw.prepare('SELECT COUNT(*) AS n FROM geo_cache').get().n,0);
});
