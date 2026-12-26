import {
  photoV2SchemaManifest
} from './photo-v2-schema-manifest.mjs';

import {
  photoV2DependencyManifest
} from './photo-v2-dependency-manifest.mjs';

import {photoV2HistoryManifest} from "./photo-v2-history-manifest.mjs";
import {isAssumeSchemaReady} from "./schema-ready-flag.mjs";

const baselineManifest = Object.freeze({
  ...photoV2DependencyManifest,
  ...photoV2SchemaManifest
});

const historyManifest = Object.freeze({...baselineManifest,...photoV2HistoryManifest});
const encode = new TextEncoder();
const verifiedManifests = new Set();
const failedManifests = new Map();
const NEGATIVE_CACHE_MS = 300000;
const inFlightManifests = new Map();
const inWorkersRuntime = () =>
  typeof globalThis.caches?.default === 'object' ||
  typeof globalThis.WebSocketPair === 'function';

const hex = bytes =>
  Array.from(
    new Uint8Array(bytes),
    n => n.toString(16).padStart(2, '0')
  ).join('');

async function runVerify(db, manifest) {
  const names = Object.keys(manifest).sort();
  const queryNames = Object.keys(historyManifest).sort();
  try {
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

    return seen.size === names.length;
  } catch {
    return false;
  }
}

async function verify(db, manifest) {
  if (isAssumeSchemaReady()) return true;
  if (!db || typeof db.prepare !== 'function') return false;
  const useCache = inWorkersRuntime();
  if (useCache && verifiedManifests.has(manifest)) return true;
  if (useCache && (failedManifests.get(manifest) || 0) > Date.now()) return false;
  if (useCache && inFlightManifests.has(manifest)) return inFlightManifests.get(manifest);

  const pending = runVerify(db, manifest).then(ok => {
    if (useCache) {
      if (ok) {
        failedManifests.delete(manifest);
        verifiedManifests.add(manifest);
        if (manifest === historyManifest) verifiedManifests.add(baselineManifest);
      } else {
        failedManifests.set(manifest, Date.now() + NEGATIVE_CACHE_MS);
      }
    }
    return ok;
  }).finally(() => {
    if (useCache) inFlightManifests.delete(manifest);
  });

  if (useCache) inFlightManifests.set(manifest, pending);
  return pending;
}

export const verifyPhotoV2Schema = db => verify(db, historyManifest);
export const verifyPhotoV2CleanupBaseline = db => verify(db, baselineManifest);
