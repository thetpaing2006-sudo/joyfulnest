import {
  photoV2SchemaManifest
} from './photo-v2-schema-manifest.mjs';

import {
  photoV2DependencyManifest
} from './photo-v2-dependency-manifest.mjs';

import {photoV2HistoryManifest} from "./photo-v2-history-manifest.mjs";

const baselineManifest = Object.freeze({
  ...photoV2DependencyManifest,
  ...photoV2SchemaManifest
});

const historyManifest = Object.freeze({...baselineManifest,...photoV2HistoryManifest});
const encode = new TextEncoder();
const SCHEMA_CACHE_TTL_MS = 300000;
const schemaCache = new WeakMap();
const inWorkersRuntime = () => typeof globalThis.caches?.default === 'object';

const hex = bytes =>
  Array.from(
    new Uint8Array(bytes),
    n => n.toString(16).padStart(2, '0')
  ).join('');

async function verify(db, manifest) {
  const names = Object.keys(manifest).sort();
  const queryNames = Object.keys(historyManifest).sort();
  try {
    if (!db || typeof db.prepare !== 'function') {
      return false;
    }

    const useCache = inWorkersRuntime();
    if (useCache) {
      const byManifest = schemaCache.get(db);
      const hit = byManifest?.get(manifest);
      if (hit && hit.until > Date.now()) return true;
    }

    const response = await db.prepare(`
      SELECT type, name, tbl_name, sql
      FROM sqlite_schema
      WHERE name IN (
        SELECT value FROM json_each(?)
      )
      ORDER BY name
    `).bind(JSON.stringify(queryNames)).all();

    if (response?.success === false) return false;

    const results = response?.results;

    if (!Array.isArray(results)) return false;
    if (results.length !== names.length) return false;

    const seen = new Set();

    for (const row of results) {
      if (!row || typeof row.name !== 'string') return false;
      if (!Object.hasOwn(manifest, row.name)) return false;
      if (seen.has(row.name)) return false;
      if (typeof row.sql !== 'string') return false;

      seen.add(row.name);

      const digest = hex(
        await crypto.subtle.digest(
          'SHA-256',
          encode.encode(row.sql)
        )
      );

      if (digest !== manifest[row.name]) return false;
    }

    const ok = seen.size === names.length;
    if (ok && useCache) {
      let byManifest = schemaCache.get(db);
      if (!byManifest) {
        byManifest = new Map();
        schemaCache.set(db, byManifest);
      }
      byManifest.set(manifest, { until: Date.now() + SCHEMA_CACHE_TTL_MS });
    }
    return ok;

  } catch {
    return false;
  }
}

export const verifyPhotoV2Schema = db => verify(db, historyManifest);
export const verifyPhotoV2CleanupBaseline = db => verify(db, baselineManifest);
