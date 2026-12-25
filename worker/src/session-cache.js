// Short isolate-level session cache (Workers runtime only).
// Strictly checks expires_at > now on every hit and supports targeted eviction
// on logout, family switch, session revoke, and member role/status changes.
const SESSION_CACHE_TTL_MS = 30000;
const SESSION_CACHE_MAX = 1000;
const sessionCache = new Map();
const inWorkersRuntime = () => typeof globalThis.caches?.default === "object";

export function getCachedSession(tokenHash, nowIso, nowMs = Date.now()) {
  if (!inWorkersRuntime() || !tokenHash) return null;
  const hit = sessionCache.get(tokenHash);
  if (!hit) return null;
  if (hit.until <= nowMs || typeof hit.expiresAt !== "string" || hit.expiresAt <= nowIso) {
    sessionCache.delete(tokenHash);
    return null;
  }
  return { ...hit.row };
}

export function setCachedSession(tokenHash, row, expiresAt, nowMs = Date.now()) {
  if (!inWorkersRuntime() || !tokenHash || !row || typeof expiresAt !== "string") return;
  if (expiresAt <= new Date(nowMs).toISOString()) return;
  if (sessionCache.size >= SESSION_CACHE_MAX) {
    for (const [k, v] of sessionCache) {
      if (v.until <= nowMs) sessionCache.delete(k);
    }
    if (sessionCache.size >= SESSION_CACHE_MAX) {
      sessionCache.delete(sessionCache.keys().next().value);
    }
  }
  sessionCache.set(tokenHash, {
    row: { ...row },
    expiresAt,
    until: nowMs + SESSION_CACHE_TTL_MS
  });
}

export function evictSessionCache({ tokenHash = null, userId = null, familyId = null, sessionId = null } = {}) {
  if (tokenHash) sessionCache.delete(tokenHash);
  if (!userId && !familyId && !sessionId) return;
  for (const [k, v] of sessionCache) {
    const r = v.row;
    const matchSession = sessionId && r.session_id === sessionId;
    const matchUserFamily = userId && familyId && r.user_id === userId && r.family_id === familyId;
    const matchUserOnly = userId && !familyId && !sessionId && r.user_id === userId;
    const matchFamilyOnly = familyId && !userId && !sessionId && r.family_id === familyId;
    if (matchSession || matchUserFamily || matchUserOnly || matchFamilyOnly) {
      sessionCache.delete(k);
    }
  }
}

export function _clearSessionCacheForTest() {
  sessionCache.clear();
}
