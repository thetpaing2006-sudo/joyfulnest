// Pass 3: Shared production schema-readiness flag and 60s family-level V2 read gate.
// Local dev, CI tests, and migration scripts leave assumeReady=false so full
// SHA-256 schema verification and strict per-query authorization guards stay active.
let assumeReady = false;
export function setAssumeSchemaReady(value) {
  assumeReady = value === true;
}
export function isAssumeSchemaReady() {
  return assumeReady;
}

const FAMILY_GATE_TTL_MS = 60000;
const familyGateCache = new Map();
const inWorkersRuntime = () =>
  typeof globalThis.caches?.default === "object" ||
  typeof globalThis.WebSocketPair === "function";

export function invalidateFamilyV2Gate(familyId) {
  if (!familyId) { familyGateCache.clear(); return; }
  familyGateCache.delete(familyId);
}

// One lightweight cached check per family replaces re-JOINing recovery_locks,
// pilot_archives, and drive connections on every single thumbnail and gallery row.
export async function readFamilyV2Gate(db, familyId) {
  if (!db || !familyId) return false;
  const useCache = inWorkersRuntime();
  const now = Date.now();
  if (useCache) {
    const hit = familyGateCache.get(familyId);
    if (hit && hit.until > now) return hit.ok;
  }
  let ok = false;
  try {
    const row = await db.prepare(`
      SELECT
        NOT EXISTS(SELECT 1 FROM photo_v2_recovery_locks WHERE family_id = ?) AS unlocked,
        NOT EXISTS(SELECT 1 FROM photo_r2_pilot_archives WHERE family_id = ?) AS unarchived,
        (EXISTS(SELECT 1 FROM family_drive_connections WHERE family_id = ? AND refresh_token_encrypted <> '')
         OR EXISTS(SELECT 1 FROM family_drive_accounts WHERE family_id = ? AND refresh_token_encrypted <> '')) AS connected
    `).bind(familyId, familyId, familyId, familyId).first();
    ok = Boolean(row && row.unlocked === 1 && row.unarchived === 1 && row.connected === 1);
  } catch {
    ok = false;
  }
  if (useCache) {
    if (familyGateCache.size >= 500) {
      for (const [k, v] of familyGateCache) { if (v.until <= now) familyGateCache.delete(k); }
    }
    familyGateCache.set(familyId, { ok, until: now + (ok ? FAMILY_GATE_TTL_MS : 15000) });
  }
  return ok;
}
