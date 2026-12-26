// MEM-002: Canonical photo read model merging Legacy (family_media) and
// Photo V2 (photo_v2_photos / photo_v2_batches / photo_v2_album_refs) behind
// one authorized DTO without deleting or mutating any stored records.
import { verifyPhotoV2Schema } from "./photo-v2-schema-readiness.mjs";
import { isAssumeSchemaReady, readFamilyV2Gate, invalidateFamilyV2Gate } from "./schema-ready-flag.mjs";
import { readMemoryMetadataMap, publicMemoryLocation } from "./memory-metadata.js";

const PRIMARY_ROLES = new Set(["owner", "family_admin", "parent", "child"]);
const ROLE_SQL = "('owner','family_admin','parent','child')";
const validId = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);

const IDENTITY_CTE = `WITH q(f,u,sid,role) AS (VALUES (?,?,?,?)), actor AS (
 SELECT q.*,m.role AS member_role FROM q JOIN family_members m ON m.family_id=q.f AND m.user_id=q.u AND m.role=q.role
 JOIN users u ON u.id=q.u AND u.status='active'
 JOIN sessions s ON s.id=q.sid AND s.family_id=q.f AND s.user_id=q.u
 WHERE m.status='active' AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
 AND (m.role='guest' OR (m.role IN ${ROLE_SQL} AND
 (SELECT count(*) FROM family_members x WHERE x.user_id=q.u AND x.role<>'guest' AND x.status IN ('active','suspended'))=1))
 AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_locks j WHERE j.family_id=q.f)
 AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_archives x WHERE x.family_id=q.f)
)`;

const CONNECTION_SQL = (f, a) => `((${a} IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=${f} AND c.refresh_token_encrypted<>'')) OR
 (${a} IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.family_id=${f} AND c.id=${a} AND c.refresh_token_encrypted<>'')))`;

const ROUTE_SQL = `EXISTS(SELECT 1 FROM photo_v2_private_folders r WHERE r.family_id=b.family_id AND r.drive_account_id IS b.drive_account_id AND r.folder_id=b.private_folder_id AND r.state='ready'
 AND ((r.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=r.family_id AND c.root_folder_id=r.root_folder_id AND c.refresh_token_encrypted<>''))
 OR (r.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.family_id=r.family_id AND c.id=r.drive_account_id AND c.root_folder_id=r.root_folder_id AND c.refresh_token_encrypted<>'')))
 AND (b.destination='memory' OR EXISTS(SELECT 1 FROM hub_device_folders h WHERE h.family_id=b.family_id AND h.drive_account_id IS b.drive_account_id AND h.root_folder_id=r.root_folder_id AND h.folder_id=b.archive_folder_id AND h.state='ready')))`;

const BATCH_COUNTS_CTE = `batch_counts AS (
 SELECT x.batch_id, COUNT(*) AS actual_count
 FROM photo_v2_photos x
 WHERE x.family_id = ?
 GROUP BY x.batch_id
)`;

// Drive connection check is already satisfied by ROUTE_SQL + al.drive_account_id IS b.drive_account_id.
// Album reference / destination folder check is enforced once in the JOIN family_memory_albums clause.
const ALBUM_SCOPE_SQL = `a.role IN ${ROLE_SQL} AND al.family_id=a.f AND al.deletion_state='active'
 AND al.drive_account_id IS b.drive_account_id`;

function parseCapturedAt(value) {
  if (typeof value !== "string") return { photoDate: null, photoTime: null };
  const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2})?))?/);
  if (!match) return { photoDate: null, photoTime: null };
  const d = new Date(match[1] + "T00:00:00Z");
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== match[1]) {
    return { photoDate: null, photoTime: null };
  }
  return { photoDate: match[1], photoTime: match[2] || null };
}

function v2MediaUrl(albumId, photoId, kind) {
  return "/api/family/photo-v2/media?scope=album&scopeId=" +
    encodeURIComponent(albumId) + "&photoId=" + encodeURIComponent(photoId) +
    "&kind=" + encodeURIComponent(kind);
}

let metadataTableVerified = false;
let metadataTableInFlight = null;
const inWorkersRuntime = () =>
  typeof globalThis.caches?.default === "object" ||
  typeof globalThis.WebSocketPair === "function";

async function checkMetadataTable(db) {
  if (isAssumeSchemaReady()) return true;
  if (!db || typeof db.prepare !== "function") return false;
  const useCache = inWorkersRuntime();
  if (useCache && metadataTableVerified) return true;
  if (useCache && metadataTableInFlight) return metadataTableInFlight;
  const work = (async () => {
    let exists = false;
    try {
      const stmt = db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='photo_v2_metadata'");
      const target = typeof stmt.bind === "function" ? stmt.bind() : stmt;
      if (typeof target.first === "function") {
        const metaCheck = await target.first();
        exists = metaCheck?.ok === 1;
      } else if (typeof target.all === "function") {
        const metaRes = await target.all();
        exists = metaRes?.results?.[0]?.ok === 1;
      }
    } catch {
      exists = false;
    }
    if (useCache && exists) metadataTableVerified = true;
    return exists;
  })().finally(() => {
    if (useCache) metadataTableInFlight = null;
  });
  if (useCache) metadataTableInFlight = work;
  return work;
}

const V2_ROWS_CACHE_TTL_MS = 60000;
const v2RowsCache = new Map();

async function queryAuthorizedV2Rows(env, session, { albumId = null, mediaId = null, anniversary = null, maxRows = null, fresh = false, verifySchema = verifyPhotoV2Schema } = {}) {
  if (!PRIMARY_ROLES.has(session?.role) || !validId(session?.family_id) || !validId(session?.user_id) || !validId(session?.session_id)) {
    return [];
  }
  const useCache = inWorkersRuntime() && !mediaId && !fresh;
  const cacheKey = useCache ? `${session.family_id}:${session.role}:${albumId || "all"}:${anniversary || "none"}:${maxRows || "all"}` : "";
  if (useCache) {
    const hit = v2RowsCache.get(cacheKey);
    if (hit && hit.until > Date.now()) return hit.value;
  }
  let schemaOk = false;
  try { schemaOk = await verifySchema(env.DB); } catch { schemaOk = false; }
  if (!schemaOk) return [];

  const hasMetadataTable = await checkMetadataTable(env.DB);

  const extraFilters = [];
  const extraBinds = [];
  if (albumId) {
    extraFilters.push("al.id=?");
    extraBinds.push(albumId);
  }
  if (mediaId) {
    extraFilters.push("p.id=?");
    extraBinds.push(mediaId);
  }
  if (anniversary) {
    if (!hasMetadataTable) return [];
    extraFilters.push("substr(m.captured_at,6,5)=?", "substr(m.captured_at,1,4)<?");
    extraBinds.push(anniversary.slice(5), anniversary.slice(0, 4));
  }

  const metaSelect = hasMetadataTable
    ? `m.captured_at AS capturedAt, m.camera_make AS cameraMake, m.camera_model AS cameraModel,
       m.iso AS iso, m.place_name AS placeName, m.place_source AS placeSource, m.location_hidden AS locationHidden`
    : `NULL AS capturedAt, NULL AS cameraMake, NULL AS cameraModel,
       NULL AS iso, NULL AS placeName, NULL AS placeSource, 0 AS locationHidden`;

  const metaJoin = hasMetadataTable
    ? `LEFT JOIN photo_v2_metadata m ON m.photo_id=p.id AND m.family_id=p.family_id AND m.archive_sha256=p.archive_sha256 AND m.metadata_status='extracted'`
    : "";

  const v2Limit = mediaId ? 1 : anniversary ? 12 : (Number.isSafeInteger(maxRows) && maxRows >= 1 ? maxRows : null);
  const fastRead = isAssumeSchemaReady() && inWorkersRuntime();
  let sql, binds;
  if (fastRead) {
    if (!await readFamilyV2Gate(env.DB, session.family_id)) return [];
    sql = `SELECT p.id, al.id AS albumId, p.caption, p.position, p.viewer_mime AS mimeType,
             b.created_at AS createdAt, b.user_id AS contributorId,
             COALESCE(uu.display_name, '') AS contributorName,
             ${metaSelect}
      FROM photo_v2_batches b
      JOIN photo_v2_photos p ON p.batch_id=b.id AND p.family_id=b.family_id
      JOIN family_memory_albums al ON al.family_id=b.family_id AND al.deletion_state='active'
        AND ((b.destination='memory' AND b.album_id=al.id)
             OR EXISTS(SELECT 1 FROM photo_v2_album_refs ar WHERE ar.family_id=b.family_id AND ar.album_id=al.id AND ar.photo_id=p.id))
      LEFT JOIN users uu ON uu.id=b.user_id
      ${metaJoin}
      WHERE b.family_id=?
      ${extraFilters.length ? "AND " + extraFilters.join(" AND ") : ""}
      ORDER BY b.created_at DESC, b.id ASC, p.position ASC, p.id ASC${v2Limit !== null ? "\n      LIMIT ?" : ""}`;
    binds = [session.family_id, ...extraBinds];
    if (v2Limit !== null) binds.push(v2Limit);
  } else {
    sql = `${IDENTITY_CTE}, ${BATCH_COUNTS_CTE}
      SELECT p.id, al.id AS albumId, p.caption, p.position, p.viewer_mime AS mimeType,
             b.created_at AS createdAt, b.user_id AS contributorId,
             COALESCE(uu.display_name, '') AS contributorName,
             ${metaSelect}
      FROM actor a
      JOIN photo_v2_batches b ON b.family_id=a.f
      JOIN batch_counts bc ON bc.batch_id=b.id AND bc.actual_count=b.photo_count
      JOIN photo_v2_photos p ON p.batch_id=b.id AND p.family_id=b.family_id
      JOIN family_memory_albums al ON al.family_id=a.f
        AND ((b.destination='memory' AND b.album_id=al.id AND b.archive_folder_id=al.drive_folder_id)
             OR EXISTS(SELECT 1 FROM photo_v2_album_refs ar WHERE ar.family_id=a.f AND ar.album_id=al.id AND ar.photo_id=p.id AND ar.album_folder_id=al.drive_folder_id))
      LEFT JOIN users uu ON uu.id=b.user_id
      ${metaJoin}
      WHERE ${ROUTE_SQL} AND ${ALBUM_SCOPE_SQL}
      ${extraFilters.length ? "AND " + extraFilters.join(" AND ") : ""}
      ORDER BY b.created_at DESC, b.id ASC, p.position ASC, p.id ASC${v2Limit !== null ? "\n      LIMIT ?" : ""}`;
    binds = [session.family_id, session.user_id, session.session_id, session.role, session.family_id, ...extraBinds];
    if (v2Limit !== null) binds.push(v2Limit);
  }
  const res = await env.DB.prepare(sql)
    .bind(...binds)
    .all();

  if (res?.success === false || !Array.isArray(res?.results)) return [];
  let totalCount = null;
  if (v2Limit !== null && res.results.length === v2Limit && !mediaId) {
    try {
      const cntSql = fastRead
        ? `SELECT COUNT(*) AS n
           FROM photo_v2_batches b
           JOIN photo_v2_photos p ON p.batch_id=b.id AND p.family_id=b.family_id
           JOIN family_memory_albums al ON al.family_id=b.family_id AND al.deletion_state='active'
             AND ((b.destination='memory' AND b.album_id=al.id)
                  OR EXISTS(SELECT 1 FROM photo_v2_album_refs ar WHERE ar.family_id=b.family_id AND ar.album_id=al.id AND ar.photo_id=p.id))
           WHERE b.family_id=? ${extraFilters.length ? "AND " + extraFilters.join(" AND ") : ""}`
        : `${IDENTITY_CTE}, ${BATCH_COUNTS_CTE}
           SELECT COUNT(*) AS n
           FROM actor a
           JOIN photo_v2_batches b ON b.family_id=a.f
           JOIN batch_counts bc ON bc.batch_id=b.id AND bc.actual_count=b.photo_count
           JOIN photo_v2_photos p ON p.batch_id=b.id AND p.family_id=b.family_id
           JOIN family_memory_albums al ON al.family_id=a.f
             AND ((b.destination='memory' AND b.album_id=al.id AND b.archive_folder_id=al.drive_folder_id)
                  OR EXISTS(SELECT 1 FROM photo_v2_album_refs ar WHERE ar.family_id=a.f AND ar.album_id=al.id AND ar.photo_id=p.id AND ar.album_folder_id=al.drive_folder_id))
           WHERE ${ROUTE_SQL} AND ${ALBUM_SCOPE_SQL}
           ${extraFilters.length ? "AND " + extraFilters.join(" AND ") : ""}`;
      const cntBinds = fastRead
        ? [session.family_id, ...extraBinds]
        : [session.family_id, session.user_id, session.session_id, session.role, session.family_id, ...extraBinds];
      const cnt = await env.DB.prepare(cntSql).bind(...cntBinds).first();
      if (Number.isSafeInteger(cnt?.n) && cnt.n > res.results.length) totalCount = cnt.n;
    } catch {}
  }

  const storyMap = new Map();
  if (res.results.length > 0 && res.results.length <= 200) {
    try {
      const uniqueIds = [...new Set(res.results.map(r => r.id).filter(validId))];
      if (uniqueIds.length) {
        const storyKeys = uniqueIds.map(pid => "memory_v2_story:" + session.family_id + ":" + pid);
        const placeholders = storyKeys.map(() => "?").join(",");
        const sRes = await env.DB.prepare(
          `SELECT key, value_json FROM app_settings WHERE family_id = ? AND scope = 'family' AND key IN (${placeholders})`
        ).bind(session.family_id, ...storyKeys).all();
        const pfx = "memory_v2_story:" + session.family_id + ":";
        for (const sr of sRes?.results || []) {
          if (typeof sr.key === "string" && sr.key.startsWith(pfx)) {
            try {
              const parsed = JSON.parse(sr.value_json || "{}");
              if (typeof parsed?.story === "string" && parsed.story) storyMap.set(sr.key.slice(pfx.length), parsed.story);
            } catch {}
          }
        }
      }
    } catch {}
  }

  const seen = new Set();
  const canEditV2 = ["owner", "family_admin"].includes(session.role) && env.PHOTO_V2_METADATA_EDIT_ENABLED === "true";
  const mapped = [];
  for (const row of res.results) {
    if (!validId(row.id) || !validId(row.albumId)) continue;
    const dedupeKey = row.id + ":" + row.albumId;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    const { photoDate, photoTime } = parseCapturedAt(row.capturedAt);
    const hidden = row.locationHidden === 1;
    const thumbnailUrl = v2MediaUrl(row.albumId, row.id, "thumbnail");
    const viewerUrl = v2MediaUrl(row.albumId, row.id, "viewer");
    mapped.push({
      id: row.id,
      albumId: row.albumId,
      fileName: row.caption || row.id,
      caption: row.caption || "",
      story: storyMap.get(row.id) || "",
      photoDate,
      photoTime,
      mimeType: row.mimeType || "image/webp",
      mediaType: "image",
      createdAt: row.createdAt || null,
      contributorId: row.contributorId || null,
      contributorName: row.contributorName || "",
      photoLocation: hidden ? "" : (typeof row.placeName === "string" ? row.placeName : ""),
      locationArea: "",
      locationSource: hidden ? null : (row.placeSource || null),
      locationHidden: hidden,
      latitude: null,
      longitude: null,
      cameraMake: typeof row.cameraMake === "string" ? row.cameraMake : null,
      cameraModel: typeof row.cameraModel === "string" ? row.cameraModel : null,
      iso: Number.isInteger(row.iso) ? row.iso : null,
      contentUrl: viewerUrl,
      viewerUrl,
      thumbnailUrl,
      legacyContentUrl: null,
      legacyThumbnailUrl: null,
      storageAdapter: "v2",
      canEdit: canEditV2,
      canDelete: false
    });
  }
  if (totalCount !== null) Object.defineProperty(mapped, "totalCount", { value: totalCount, enumerable: false });
  if (useCache) {
    const nowMs = Date.now();
    if (v2RowsCache.size >= 400) {
      for (const [k, v] of v2RowsCache) { if (v.until <= nowMs) v2RowsCache.delete(k); }
    }
    v2RowsCache.set(cacheKey, { value: mapped, until: nowMs + V2_ROWS_CACHE_TTL_MS });
  }
  return mapped;
}

function effectiveDateKey(item) {
  return (typeof item.photoDate === "string" && item.photoDate) ||
    (typeof item.createdAt === "string" && item.createdAt.slice(0, 10)) ||
    "";
}

function compareCanonicalItems(a, b, sort = "created") {
  if (sort === "date") {
    const da = effectiveDateKey(a);
    const db = effectiveDateKey(b);
    if (da !== db) return db.localeCompare(da);
  }
  const ca = String(a.createdAt || "");
  const cb = String(b.createdAt || "");
  if (ca !== cb) return cb.localeCompare(ca);
  return String(b.id || "").localeCompare(String(a.id || ""));
}

async function queryAuthorizedV2AlbumStats(env, session, { verifySchema = verifyPhotoV2Schema } = {}) {
  const stats = new Map();
  if (!PRIMARY_ROLES.has(session?.role) || !validId(session?.family_id) || !validId(session?.user_id) || !validId(session?.session_id)) {
    return stats;
  }
  let schemaOk = false;
  try { schemaOk = await verifySchema(env.DB); } catch { schemaOk = false; }
  if (!schemaOk) return stats;

  const hasMetadataTable = await checkMetadataTable(env.DB);
  const dateExpr = hasMetadataTable
    ? "COALESCE(CASE WHEN length(m.captured_at)>=10 THEN substr(m.captured_at,1,10) ELSE NULL END, substr(b.created_at,1,10))"
    : "substr(b.created_at,1,10)";
  const metaJoin = hasMetadataTable
    ? "LEFT JOIN photo_v2_metadata m ON m.photo_id=p.id AND m.family_id=p.family_id AND m.archive_sha256=p.archive_sha256 AND m.metadata_status='extracted'"
    : "";

  const fastRead = isAssumeSchemaReady() && inWorkersRuntime();
  let res;
  if (fastRead) {
    if (!await readFamilyV2Gate(env.DB, session.family_id)) return stats;
    const sql = `SELECT al.id AS albumId,
             COUNT(DISTINCT p.id) AS photoCount,
             MIN(${dateExpr}) AS earliestDate,
             MAX(${dateExpr}) AS latestDate,
             MAX(COALESCE(b.created_at,'') || '|' || p.id) AS coverKey
      FROM photo_v2_batches b
      JOIN photo_v2_photos p ON p.batch_id=b.id AND p.family_id=b.family_id
      JOIN family_memory_albums al ON al.family_id=b.family_id AND al.deletion_state='active'
        AND ((b.destination='memory' AND b.album_id=al.id)
             OR EXISTS(SELECT 1 FROM photo_v2_album_refs ar WHERE ar.family_id=b.family_id AND ar.album_id=al.id AND ar.photo_id=p.id))
      ${metaJoin}
      WHERE b.family_id=?
      GROUP BY al.id
      LIMIT 200`;
    res = await env.DB.prepare(sql).bind(session.family_id).all();
  } else {
    const sql = `${IDENTITY_CTE}, ${BATCH_COUNTS_CTE}
      SELECT al.id AS albumId,
             COUNT(DISTINCT p.id) AS photoCount,
             MIN(${dateExpr}) AS earliestDate,
             MAX(${dateExpr}) AS latestDate,
             MAX(COALESCE(b.created_at,'') || '|' || p.id) AS coverKey
      FROM actor a
      JOIN photo_v2_batches b ON b.family_id=a.f
      JOIN batch_counts bc ON bc.batch_id=b.id AND bc.actual_count=b.photo_count
      JOIN photo_v2_photos p ON p.batch_id=b.id AND p.family_id=b.family_id
      JOIN family_memory_albums al ON al.family_id=a.f
        AND ((b.destination='memory' AND b.album_id=al.id AND b.archive_folder_id=al.drive_folder_id)
             OR EXISTS(SELECT 1 FROM photo_v2_album_refs ar WHERE ar.family_id=a.f AND ar.album_id=al.id AND ar.photo_id=p.id AND ar.album_folder_id=al.drive_folder_id))
      ${metaJoin}
      WHERE ${ROUTE_SQL} AND ${ALBUM_SCOPE_SQL}
      GROUP BY al.id
      LIMIT 200`;
    res = await env.DB.prepare(sql)
      .bind(session.family_id, session.user_id, session.session_id, session.role, session.family_id)
      .all();
  }
  if (res?.success === false || !Array.isArray(res?.results)) return stats;
  for (const row of res.results) {
    if (!validId(row.albumId)) continue;
    const ck = typeof row.coverKey === "string" ? row.coverKey : "";
    const sep = ck.lastIndexOf("|");
    const coverId = sep >= 0 ? ck.slice(sep + 1) : "";
    stats.set(row.albumId, {
      photoCount: Number(row.photoCount || 0),
      earliestDate: row.earliestDate || null,
      latestDate: row.latestDate || null,
      thumbnailUrl: validId(coverId) ? v2MediaUrl(row.albumId, coverId, "thumbnail") : null
    });
  }
  return stats;
}

export async function listCanonicalMemories(env, request, session, {
  albumId = null,
  mediaId = null,
  anniversary = null,
  offset = 0,
  limit = 48,
  mediaType = null,
  sort = "created",
  fresh = false,
  signingKey = null,
  signFamilyMediaPath = null,
  verifySchema = verifyPhotoV2Schema
} = {}) {
  const safeOffset = Number.isSafeInteger(offset) && offset >= 0 ? offset : 0;
  const safeLimit = Number.isSafeInteger(limit) && limit >= 1 && limit <= 200 ? limit : 48;

  const legacyFilters = ["m.family_id = ?", "m.moderation_status = 'approved'"];
  const legacyBinds = [session.family_id];
  if (mediaId) {
    legacyFilters.push("m.id = ?");
    legacyBinds.push(mediaId);
  }
  if (albumId) {
    legacyFilters.push("m.album_id = ?");
    legacyBinds.push(albumId);
  }
  if (mediaType === "image" || mediaType === "video") {
    legacyFilters.push("m.media_type = ?");
    legacyBinds.push(mediaType);
  }
  if (anniversary) {
    legacyFilters.push("m.media_type = 'image'", "substr(m.photo_date,6,5) = ?", "substr(m.photo_date,1,4) < ?");
    legacyBinds.push(anniversary.slice(5), anniversary.slice(0, 4));
  }

  const legacyLimit = mediaId ? 1 : anniversary ? 12 : safeOffset + safeLimit + 1;
  const legacyQuery = env.DB.prepare(`
    SELECT m.id, m.drive_file_id AS driveFileId, m.thumbnail_drive_file_id AS thumbnailDriveFileId,
           m.viewer_drive_file_id AS viewerDriveFileId, m.album_id AS albumId, m.file_name AS fileName, m.caption, m.story,
           m.photo_date AS photoDate, m.mime_type AS mimeType,
           m.media_type AS mediaType, m.created_at AS createdAt, m.uploaded_by AS contributorId,
           u.display_name AS contributorName
    FROM family_media m
    LEFT JOIN users u ON u.id = m.uploaded_by
    WHERE ${legacyFilters.join(" AND ")}
    ORDER BY ${anniversary || sort === "date" ? "COALESCE(m.photo_date, substr(m.created_at,1,10)) DESC, m.created_at DESC" : "m.created_at DESC"}, m.id DESC
    LIMIT ?
  `).bind(...legacyBinds, legacyLimit).all();

  const v2Allowed = !mediaType || mediaType === "image";
  const v2MaxRows = anniversary ? 12 : safeOffset + safeLimit + 1;
  const v2Query = v2Allowed
    ? queryAuthorizedV2Rows(env, session, { albumId, mediaId, anniversary, maxRows: v2MaxRows, fresh, verifySchema }).catch(() => [])
    : Promise.resolve([]);

  const [legacyRes, v2Rows] = await Promise.all([legacyQuery, v2Query]);
  const legacyRaw = Array.isArray(legacyRes?.results) ? legacyRes.results : [];
  let legacyTotal = legacyRaw.length;
  if (legacyRaw.length === legacyLimit && !mediaId && !anniversary) {
    try {
      const cnt = await env.DB.prepare(`SELECT COUNT(*) AS n FROM family_media m WHERE ${legacyFilters.join(" AND ")}`).bind(...legacyBinds).first();
      if (Number.isSafeInteger(cnt?.n) && cnt.n > legacyTotal) legacyTotal = cnt.n;
    } catch {}
  }

  const details = legacyRaw.length
    ? await readMemoryMetadataMap(env, session.family_id, "photo", legacyRaw.map(item => item.id))
    : new Map();

  const expiry = Math.floor(Date.now() / 1000) + 15 * 60;
  const legacyItems = await Promise.all(legacyRaw.map(async item => {
    const legacyContentUrl = "/api/memories/" + encodeURIComponent(item.id) + "/content";
    const legacyThumbnailUrl = "/api/memories/" + encodeURIComponent(item.id) + "/thumbnail";
    let contentPath = legacyContentUrl;
    let thumbnailPath = legacyThumbnailUrl;
    let viewerPath = null;
    if (signingKey && typeof signFamilyMediaPath === "function") {
      try {
        const signed = await Promise.all([
          signFamilyMediaPath(signingKey, session.family_id, item.id, item.mediaType === "video" ? "video" : "image", expiry),
          signFamilyMediaPath(signingKey, session.family_id, item.id, "thumbnail", expiry),
          item.mediaType === "image" ? signFamilyMediaPath(signingKey, session.family_id, item.id, "viewer", expiry) : null
        ]);
        [contentPath, thumbnailPath, viewerPath] = signed;
      } catch {}
    }
    const extra = details.get(item.id) || {};
    return {
      ...item,
      photoTime: extra.photoTime || null,
      ...publicMemoryLocation(extra),
      cameraMake: extra.cameraMake || null,
      cameraModel: extra.cameraModel || null,
      iso: Number.isInteger(extra.iso) ? extra.iso : null,
      contentUrl: new URL(contentPath, request.url).toString(),
      viewerUrl: viewerPath
        ? new URL(viewerPath, request.url).toString()
        : item.mediaType === "image" ? "/api/memories/" + encodeURIComponent(item.id) + "/viewer" : null,
      thumbnailUrl: thumbnailPath ? new URL(thumbnailPath, request.url).toString() : legacyThumbnailUrl,
      legacyContentUrl,
      legacyThumbnailUrl,
      storageAdapter: "legacy",
      canEdit: true,
      canDelete: true
    };
  }));

  let filteredV2 = v2Rows;
  if (anniversary) {
    const mmdd = anniversary.slice(5);
    const yyyy = anniversary.slice(0, 4);
    filteredV2 = filteredV2.filter(item =>
      typeof item.photoDate === "string" &&
      item.photoDate.slice(5, 10) === mmdd &&
      item.photoDate.slice(0, 4) < yyyy
    );
  }

  const combined = [...legacyItems, ...filteredV2];
  combined.sort((a, b) => compareCanonicalItems(a, b, anniversary || sort === "date" ? "date" : "created"));

  const v2Total = !anniversary && Number.isSafeInteger(v2Rows.totalCount) ? v2Rows.totalCount : filteredV2.length;
  const total = legacyTotal + v2Total;
  const pageLimit = mediaId ? 1 : anniversary ? 12 : safeLimit;
  const slice = combined.slice(safeOffset, safeOffset + pageLimit);
  const hasMore = safeOffset + slice.length < total;
  return {
    memories: slice,
    total,
    offset: safeOffset,
    limit: pageLimit,
    hasMore,
    nextOffset: hasMore ? safeOffset + slice.length : null
  };
}

const ALBUM_STATS_CACHE_TTL_MS = 60000;
const legacyStatsCache = new Map();
const v2StatsCache = new Map();
export function invalidateCanonicalAlbumStatsCache(familyId) {
  invalidateFamilyV2Gate(familyId);
  if (!familyId) { legacyStatsCache.clear(); v2StatsCache.clear(); v2RowsCache.clear(); return; }
  legacyStatsCache.delete(familyId);
  const p = familyId + ":";
  for (const k of v2StatsCache.keys()) { if (k.startsWith(p)) v2StatsCache.delete(k); }
  for (const k of v2RowsCache.keys()) { if (k.startsWith(p)) v2RowsCache.delete(k); }
}

export async function enrichCanonicalAlbums(env, request, session, albums, { verifySchema = verifyPhotoV2Schema } = {}) {
  if (!Array.isArray(albums) || !albums.length) return albums;
  const familyId = session.family_id;
  const useCache = inWorkersRuntime();
  const now = Date.now();
  const v2Key = familyId + ":" + session.role;

  const legHit = useCache ? legacyStatsCache.get(familyId) : null;
  const v2Hit = useCache ? v2StatsCache.get(v2Key) : null;

  const [legacyStats, v2Stats] = await Promise.all([
    (legHit && legHit.until > now)
      ? Promise.resolve(legHit.value)
      : env.DB.prepare(`
          SELECT album_id AS albumId,
                 SUM(CASE WHEN media_type='image' THEN 1 ELSE 0 END) AS photoCount,
                 SUM(CASE WHEN media_type='video' THEN 1 ELSE 0 END) AS videoCount,
                 MIN(COALESCE(photo_date, substr(created_at,1,10))) AS earliestDate,
                 MAX(COALESCE(photo_date, substr(created_at,1,10))) AS latestDate
          FROM family_media
          WHERE family_id=? AND moderation_status='approved'
          GROUP BY album_id
        `).bind(familyId).all().then(res => {
          const m = new Map();
          for (const row of res?.results || []) {
            m.set(row.albumId, {
              photoCount: Number(row.photoCount || 0),
              videoCount: Number(row.videoCount || 0),
              earliestDate: row.earliestDate || null,
              latestDate: row.latestDate || null
            });
          }
          if (useCache) {
            if (legacyStatsCache.size >= 300) {
              for (const [k, v] of legacyStatsCache) { if (v.until <= now) legacyStatsCache.delete(k); }
            }
            legacyStatsCache.set(familyId, { value: m, until: now + ALBUM_STATS_CACHE_TTL_MS });
          }
          return m;
        }),
    (v2Hit && v2Hit.until > now)
      ? Promise.resolve(v2Hit.value)
      : queryAuthorizedV2AlbumStats(env, session, { verifySchema }).then(m => {
          if (useCache) {
            if (v2StatsCache.size >= 600) {
              for (const [k, v] of v2StatsCache) { if (v.until <= now) v2StatsCache.delete(k); }
            }
            v2StatsCache.set(v2Key, { value: m, until: now + ALBUM_STATS_CACHE_TTL_MS });
          }
          return m;
        }).catch(() => new Map())
  ]);

  return albums.map(album => {
    const leg = legacyStats.get(album.id) || { photoCount: 0, videoCount: 0, earliestDate: null, latestDate: null };
    const v2 = v2Stats.get(album.id) || { photoCount: 0, earliestDate: null, latestDate: null, thumbnailUrl: null };
    const validDates = [leg.earliestDate, leg.latestDate, v2.earliestDate, v2.latestDate].filter(Boolean).sort();
    const earliestDate = validDates[0] || null;
    const latestDate = validDates[validDates.length - 1] || null;
    const photoCount = leg.photoCount + v2.photoCount;
    const videoCount = leg.videoCount;
    const totalCount = photoCount + videoCount;

    let coverUrl = null;
    if (album.coverMediaId) {
      coverUrl = "/api/memories/" + encodeURIComponent(album.coverMediaId) + "/thumbnail";
    } else if (v2.photoCount > 0 && leg.photoCount === 0) {
      coverUrl = v2.thumbnailUrl;
    }

    return {
      ...album,
      photoCount,
      videoCount,
      totalCount,
      photoV2Count: v2.photoCount,
      earliestDate,
      latestDate,
      coverUrl
    };
  });
}
