import {handleFamilyBetaAdmin,familyFeedAllowed,feedDenied,uatModerationSkipped} from "./family-beta-access.mjs";
import {handlePhotoV2RecoveryReview} from "./photo-v2-recovery-review-runtime.mjs";
import { moderatePhotoV2 } from "./photo-v2-moderation-policy.mjs";
import { moderateImageOpenAI } from "./openai-moderation.mjs";
import {processRecoverySessionRetry} from "./recovery-session-cleanup.js";
import {processRecoveryDriveIsolation} from "./recovery-drive-isolation.js";
import {runRecoveryBatch} from "./recovery-runner.js";
import {processRecoveryMetadataPurge} from "./recovery-metadata-purge.js";
import {processRecoveryReadback} from "./recovery-readback.js";
import {processRecoveryExternalCleanup,processRecoveryLiveRetry} from "./recovery-external-cleanup.js";
import {processRecoveryD1Cleanup} from "./recovery-d1-cleanup.js";
import {processRecoveryBackup} from "./recovery-backup.js";
import {processRecoveryJobs} from "./recovery-jobs.js";
import {handleEmailAdmin} from "./email-admin.js";
import {loadEmailSettings} from "./email-settings.js";
import {renderEmail} from "./email-templates.js";
import {processEmailQueue,enqueueEmail} from "./email-queue.js";
import {connectHub,notifyInboxes,notifyRoomAccounts,notifyDeliveredEvents,revokeLiveAccess,notifyHubInteractions} from "./hub-live.js";
export {FamilyHubLive} from "./hub-live.js";
export {PhotoV2DurableJournal} from "./photo-v2-durable-journal.mjs";
import {familyPostEvent,memoryUploadEvent,finishMemoryUploadBatch,uploadBatchId,dispatchEvents} from "./event-engine.js";
import {storageAdmin,storagePolicy} from "./storage-policy.js";
import {budgetedDriveFetch,driveUsage,expireDriveBudget,countKpis} from "./drive-budget.js";
import {serveDriveVideo} from "./video-range.mjs";
import {cachedDriveToken} from "./drive-token.js";
import {enabled as photoPilotEnabled,readPhoto as readPilotPhoto,savePhoto as savePilotPhoto,archivePilot,expireCache,cacheResponse,cacheStatus,purgeDeletedMediaCache,recoverPendingCache} from "./photo-r2-pilot.js";
import {handleFamilyPersons,handleFamilyRelations} from "./family-persons.js";
import {handleMemoryInteractions} from './memory-interactions.js';
import {registrationHandlers} from "./registration.js";
import {validCrop} from "./photo-crop.js";
import { handleFamilyRooms } from "./family-rooms.js";
import { handleFamilyWhiteboard } from "./family-whiteboard.js";
import { handleFamilyWeather } from "./family-weather.mjs";
import { handlePlatformAppearance } from "./platform-appearance.js";
import {storageConsistencyAudit} from "./storage-audit.js";
import {handlePortalCopy,handleSpaceCustomization,memberProfilePhotos,readProfileAsset,saveUploadedProfile} from "./space-customization.js";
import { cleanLocation,validDate,validTime,readMemoryMetadata,writeMemoryMetadata,readMemoryMetadataMap,importDriveMetadata,memoryIntelligenceEnabled,getAdminMemoryAccess,publicMemoryLocation,setManualPhotoLocation,resolvePhotoPlace } from "./memory-metadata.js";
import {pickFamilyFeaturedMemory,invalidateFeaturedMemoryCache} from "./featured-memory.js";
import {pickMemoryFrameV2} from "./memory-election-v2.js";
import {hubPhotosEnabled,prepareHubPhotoLinks,hubPhotoLinksStatement,attachVisibleHubPhotos,hubPhotoMediaId,remapHubPhotoLinksStatement,invalidateHubPhotosCache} from "./hub-photos.js";
import {deviceStageConfigured,deviceFamilyAllowed,handleDeviceStage} from "./hub-device-runtime.mjs";
import {PHOTO_V2_FIXTURE_BASE,handleLocalPhotoV2Fixture} from "./photo-v2-fixture-bridge.mjs";
import {photoV2UiConfigured} from "./photo-v2-ui-readiness.mjs";
import {attachPhotoV2Feed,photoV2AlbumCounts} from "./photo-v2-gallery.mjs";
import {listCanonicalMemories,enrichCanonicalAlbums,invalidateCanonicalAlbumStatsCache} from "./canonical-photos.mjs";
import {setAssumeSchemaReady,isAssumeSchemaReady} from "./schema-ready-flag.mjs";
import {PHOTO_V2_PRODUCTION_ORIGIN,handleProductionPhotoV2} from "./photo-v2-production-bridge.mjs";
import {handleRecoveryHistoryReview} from "./photo-v2-history-review.mjs";
import {handleRecoveryReconciliation} from "./photo-v2-recovery-cleanup.mjs";
import {createOwnerReviewRequest,listOwnerReviewRequests,getOwnerReviewRequest,decideOwnerReview,expireOwnerReviewRequests,cleanupOwnerReviewRequest} from "./secure-owner-review.mjs";
import {createOwnerReviewStaging} from "./owner-review-staging.mjs";
import {photoV2ModerationJpeg as sanitizeOwnerReviewPreview} from "./photo-v2-production-bridge.mjs";
import {attachDevicePosts} from "../pilots/hub-device-photos/hub-device-posts.mjs";
const SESSION_COOKIE = "jn_session";
function mergeClientCaptureMetadata(driveRaw,form){
 const raw=driveRaw&&typeof driveRaw==="object"?{...driveRaw}:{};
 const d=String(form?.get?.("captureDate")||"").trim();
 const t=String(form?.get?.("captureTime")||"").trim();
 if(!raw.time&&validDate(d)){const base=d.replaceAll("-",":");raw.time=validTime(t)?base+" "+t:base;}
 const latRaw=form?.get?.("captureLat"),lonRaw=form?.get?.("captureLon");
 if(!raw.location&&latRaw!==null&&latRaw!==undefined&&lonRaw!==null&&lonRaw!==undefined&&String(latRaw).trim()!==""&&String(lonRaw).trim()!==""){
  const lat=Number(latRaw),lon=Number(lonRaw);
  if(Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180){raw.location={latitude:lat,longitude:lon};}
 }
 return raw;
}
const SESSION_DAYS = 7;
const PBKDF2_ITERATIONS = 100000;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}

function familyMediaCacheKey(request, familyId, mediaId, kind) {
  const origin = new URL(request.url).origin;
  return new Request(origin + "/__joyfulnest_private_media_cache/" +
    encodeURIComponent(familyId) + "/" + encodeURIComponent(mediaId) + "/" + kind);
}
async function readFamilyMediaCache(request, familyId, mediaId, kind) {
  try { return await caches.default.match(familyMediaCacheKey(request, familyId, mediaId, kind)); }
  catch (_) { return null; }
}
const MEDIA_ROW_CACHE_TTL_MS=60000;
const mediaRowCache=new Map();
function invalidateMediaRowCache(familyId,mediaId){
  if(!familyId){mediaRowCache.clear();return;}
  if(mediaId){mediaRowCache.delete(familyId+":"+mediaId);return;}
  const p=familyId+":";
  for(const k of mediaRowCache.keys()){if(k.startsWith(p))mediaRowCache.delete(k);}
}
async function clearFamilyMediaCache(request, familyId, mediaId) {
  invalidateMediaRowCache(familyId, mediaId);
  try {
    await Promise.all([
      caches.default.delete(familyMediaCacheKey(request, familyId, mediaId, "content")),
      caches.default.delete(familyMediaCacheKey(request, familyId, mediaId, "thumbnail")),
      caches.default.delete(familyMediaCacheKey(request, familyId, mediaId, "viewer"))
    ]);
  } catch (_) {}
}
const PRIVATE_CACHE_RUNTIME=()=>typeof globalThis.caches?.default==="object"||typeof globalThis.WebSocketPair==="function";
const MEMORIES_LIST_CACHE_TTL_MS=15000;
const ALBUMS_LIST_CACHE_TTL_MS=60000;
const memoriesListCache=new Map();
const albumsListCache=new Map();
function clearPrivateMemoryCaches(familyId){
  invalidateFeaturedMemoryCache(familyId);
  invalidateCanonicalAlbumStatsCache(familyId);
  invalidateMediaRowCache(familyId,null);
  invalidateHubPhotosCache(familyId,null);
  if(!familyId){memoriesListCache.clear();albumsListCache.clear();return;}
  const p=familyId+":";
  for(const k of memoriesListCache.keys()){if(k.startsWith(p))memoriesListCache.delete(k);}
  for(const k of albumsListCache.keys()){if(k.startsWith(p))albumsListCache.delete(k);}
}
async function clearFamilyMemoryListCaches(request, familyId) {
  clearPrivateMemoryCaches(familyId);
  try {
    await Promise.all([
      caches.default.delete(familyMediaCacheKey(request, familyId, "all", "gallery-list-v2")),
      caches.default.delete(familyMediaCacheKey(request, familyId, "all", "gallery-list-canonical-v1")),
      caches.default.delete(familyMediaCacheKey(request, familyId, "all", "album-list"))
    ]);
  } catch (_) {}
}
async function writeFamilyMediaCache(request, familyId, mediaId, kind, response, ttlSeconds = 86400) {
  try {
    const key = familyMediaCacheKey(request, familyId, mediaId, kind);
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "public, max-age=" + ttlSeconds);
    await caches.default.put(key, new Response(response.clone().body, { status: response.status, headers }));
  } catch (_) {}
}

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}
function toHex(bytes) {
  return [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function fromHex(value) {
  return new Uint8Array((value.match(/.{1,2}/g) || []).map(x => parseInt(x, 16)));
}
async function sha256(value) {
  return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}
async function passwordHash(password, saltHex) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: fromHex(saltHex), iterations: PBKDF2_ITERATIONS },
    material, 256
  );
  return toHex(bits);
}
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}
function cookieValue(request, name) {
  const raw = request.headers.get("Cookie") || "";
  for (const part of raw.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}
function sessionCookie(token, maxAge = SESSION_DAYS * 86400) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}
function validOrigin(request, env) {
  const origin = request.headers.get("Origin");
  // Allow same-origin requests on both the production hostname and Cloudflare Preview hostnames.
  return Boolean(origin && origin === new URL(request.url).origin);
}
async function readJson(request) {
  const length = Number(request.headers.get("Content-Length") || 0);
  if (length > 12000) throw new Error("Request too large");
  return await request.json();
}
function validEmail(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
async function createSession(db, userId, familyId) {
  const token = toHex(randomBytes(32));
  const tokenHash = await sha256(token);
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  await db.prepare("INSERT INTO sessions (id, user_id, family_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), userId, familyId, tokenHash, expires, new Date().toISOString()).run();
  return token;
}
// Daily activity is recorded only for authenticated non-guest family members.
const activityDays=new Map();
async function recordFamilyActivity(env,family){
 const day=new Date().toISOString().slice(0,10);
 if(activityDays.get(family)===day)return;
 if(activityDays.size>=1000)activityDays.delete(activityDays.keys().next().value);
 activityDays.set(family,day);
 try{await env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES(?,?,'platform',NULL,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at WHERE scope='platform' AND family_id IS NULL AND updated_at<excluded.updated_at AND substr(updated_at,1,10)<>substr(excluded.updated_at,1,10)").bind("platform.storage.activity:"+family,JSON.stringify(day),new Date().toISOString()).run();}catch{activityDays.delete(family);}
}
import { getCachedSession, setCachedSession, evictSessionCache } from "./session-cache.js";
// Cache authentication only for the lifetime of the same Request object,
// backed by a 30s isolate cache keyed by token_hash (strict expires_at check).
const requestSessions = new WeakMap();
const lastSeenTouchCache = new Map();
const LAST_SEEN_THROTTLE_MS = 600000;
function getSession(request, env) {
  let pending = requestSessions.get(request);
  if (!pending) {
    pending = loadSession(request, env);
    requestSessions.set(request, pending);
  }
  return pending;
}
async function loadSession(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token || token.length !== 64) return null;
  const tokenHash = await sha256(token);
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const cached = getCachedSession(tokenHash, now, nowMs);
  if (cached) return cached;
  const row = await env.DB.prepare(`
    SELECT u.id AS user_id, u.email, u.display_name, fm.family_id, fm.role, f.name AS family_name,
           s.id AS session_id, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    JOIN family_members fm ON fm.user_id = u.id AND fm.family_id = s.family_id
    JOIN families f ON f.id = fm.family_id
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active' AND fm.status = 'active'
    LIMIT 1
  `).bind(tokenHash, now).first();
  if (!row) return null;
  const { expires_at: expiresAt, ...session } = row;
  setCachedSession(tokenHash, session, expiresAt, nowMs);
  if (session.role !== "guest") await recordFamilyActivity(env, session.family_id);
  return session;
}
async function handleBootstrap(request, env) {
  if (!env.BOOTSTRAP_TOKEN) return json({ error: "Bootstrap is not configured." }, 503);
  const supplied = request.headers.get("X-Bootstrap-Token") || "";
  if (!safeEqual(supplied, env.BOOTSTRAP_TOKEN)) return json({ error: "Unauthorized." }, 401);
  const body = await readJson(request);
  const familyName = String(body.familyName || "").trim();
  const displayName = String(body.displayName || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (familyName.length < 2 || familyName.length > 100 || displayName.length < 2 || displayName.length > 100 ||
      !validEmail(email) || password.length < 12 || password.length > 128) {
    return json({ error: "Please provide valid details. Password must be at least 12 characters." }, 400);
  }
  const existing = await env.DB.prepare("SELECT COUNT(*) AS total FROM users").first();
  if (Number(existing?.total || 0) !== 0) return json({ error: "Initial setup has already been completed." }, 409);

  const familyId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const now = new Date().toISOString();
  const salt = toHex(randomBytes(16));
  const hash = await passwordHash(password, salt);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO families (id, name, created_at) VALUES (?, ?, ?)").bind(familyId, familyName, now),
    env.DB.prepare("INSERT INTO users (id, email, display_name, password_hash, password_salt, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)")
      .bind(userId, email, displayName, hash, salt, now),
    env.DB.prepare("INSERT INTO family_members (id, family_id, user_id, role, status, created_at) VALUES (?, ?, ?, 'owner', 'active', ?)")
      .bind(crypto.randomUUID(), familyId, userId, now),
    env.DB.prepare("INSERT INTO audit_logs (id, family_id, actor_user_id, action, target_type, target_id, created_at) VALUES (?, ?, ?, 'initial_owner_created', 'user', ?, ?)")
      .bind(crypto.randomUUID(), familyId, userId, userId, now)
  ]);
  const token = await createSession(env.DB, userId, familyId);
  return json({ ok: true, user: { id: userId, email, displayName, role: "owner", familyName } }, 201, { "Set-Cookie": sessionCookie(token) });
}
async function handleLogin(request, env) {
  const body = await readJson(request);
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!validEmail(email) || password.length > 128 || !password) return json({ error: "Invalid email or password." }, 400);
  const user = await env.DB.prepare(`
    SELECT u.id, u.email, u.display_name, u.password_hash, u.password_salt,
           fm.family_id, fm.role, f.name AS family_name
    FROM users u JOIN family_members fm ON fm.user_id = u.id
    JOIN families f ON f.id = fm.family_id
    WHERE u.email = ? AND u.status = 'active' AND fm.status = 'active'
    ORDER BY CASE fm.role WHEN 'owner' THEN 0 WHEN 'family_admin' THEN 1 WHEN 'guest' THEN 3 ELSE 2 END
    LIMIT 1
  `).bind(email).first();
  const candidate = user ? await passwordHash(password, user.password_salt) : await passwordHash(password, "00000000000000000000000000000000");
  if (!user || !safeEqual(candidate, user.password_hash)) return json({ error: "Invalid email or password." }, 401);
  const token = await createSession(env.DB, user.id, user.family_id);
  return json({ ok: true, user: { id: user.id, email: user.email, displayName: user.display_name, role: user.role, familyId: user.family_id, familyName: user.family_name } }, 200, { "Set-Cookie": sessionCookie(token) });
}
async function handleMe(request, env) {
  const session = await getSession(request, env);
  if (!session) return json({ authenticated: false }, 401);
  return json({ authenticated: true, user: {
    id: session.user_id, email: session.email, displayName: session.display_name,
    familyId: session.family_id, familyName: session.family_name, role: session.role
  } });
}
async function handleFamilyPresence(request,env,session){
 if(!session)return json({error:"Unauthorized."},401);
 if(session.role==="guest")return json({error:"Presence is private."},403);
 const nowMs=Date.now(),now=new Date(nowMs).toISOString(),threshold=new Date(nowMs-420000).toISOString();
 const body=await readJson(request);
 if(body?.active===true){
  const useThrottle=typeof globalThis.caches?.default==="object";
  const lastTouch=lastSeenTouchCache.get(session.session_id)||0;
  if(!useThrottle||nowMs-lastTouch>=LAST_SEEN_THROTTLE_MS){
   if(lastSeenTouchCache.size>=1000)lastSeenTouchCache.delete(lastSeenTouchCache.keys().next().value);
   lastSeenTouchCache.set(session.session_id,nowMs);
   await env.DB.prepare("UPDATE sessions SET last_seen_at=? WHERE id=? AND user_id=? AND family_id=? AND (last_seen_at IS NULL OR last_seen_at<?)").bind(now,session.session_id,session.user_id,session.family_id,new Date(nowMs-LAST_SEEN_THROTTLE_MS).toISOString()).run();
  }
 }
 const rows=await env.DB.prepare("SELECT DISTINCT s.user_id FROM sessions s JOIN family_members m ON m.family_id=s.family_id AND m.user_id=s.user_id JOIN users u ON u.id=s.user_id WHERE s.family_id=? AND s.last_seen_at>=? AND s.expires_at>? AND m.status='active' AND m.role<>'guest' AND u.status='active'").bind(session.family_id,threshold,now).all();
 return json({activeUserIds:(rows.results||[]).map(r=>r.user_id)});
}
async function handleListFamilyMembers(env, session) {
  const rows = await env.DB.prepare(`
    SELECT u.id, u.display_name AS displayName, fm.role, fm.status, fm.created_at AS joinedAt
    FROM family_members fm
    JOIN users u ON u.id = fm.user_id
    WHERE fm.family_id = ? AND fm.status = 'active' AND u.status = 'active'
    ORDER BY CASE fm.role
      WHEN 'owner' THEN 0
      WHEN 'family_admin' THEN 1
      WHEN 'parent' THEN 2
      WHEN 'child' THEN 3
      ELSE 4
    END, u.display_name COLLATE NOCASE
  `).bind(session.family_id).all();
  return json({ members: await memberProfilePhotos(env,session,rows.results || []) });
}

// Read-only daily overview; all values are drawn from the authenticated family.
async function handleFamilyHome(request, env, session) {
  if (session.role === "guest") return json({ error: "Family directory access only." }, 403);
  const params = new URL(request.url).searchParams;
  const requested = params.get("date") || "";
  const utcToday=new Date().toISOString().slice(0,10);
  const requestedTime=Date.parse(requested+"T00:00:00Z");
  const today=/^\d{4}-\d{2}-\d{2}$/.test(requested)&&Number.isFinite(requestedTime)&&Math.abs(requestedTime-Date.parse(utcToday+"T00:00:00Z"))<=86400000?requested:utcToday;
  const frameEnabled=params.get("frame")==="2";
  if(frameEnabled&&params.get("frameOnly")==="1")return json({memoryFrame:await pickMemoryFrameV2(env.DB,session.family_id,today)});
  const [album, media, posts, memoryFrame] = await Promise.all([
    pickFamilyFeaturedMemory(env.DB,session.family_id,today),
    env.DB.prepare(`
      SELECT m.id, m.album_id AS albumId, m.caption AS text, m.created_at AS createdAt,
        u.id AS contributorId, u.display_name AS contributorName, 'memory' AS kind
      FROM family_media m LEFT JOIN users u ON u.id=m.uploaded_by
      WHERE m.family_id=? AND m.moderation_status='approved'
      ORDER BY m.created_at DESC LIMIT 6
    `).bind(session.family_id).all(),
    env.DB.prepare(`
      SELECT p.id, substr(p.body,1,180) AS text, p.created_at AS createdAt, u.display_name AS contributorName, 'post' AS kind
      FROM family_hub_posts p JOIN users u ON u.id=p.author_user_id
      JOIN family_members fm ON fm.user_id=u.id AND fm.family_id=p.family_id AND fm.status='active'
      WHERE p.family_id=? AND p.deleted_at IS NULL AND p.visibility='family' AND u.status='active'
      ORDER BY p.created_at DESC LIMIT 6
    `).bind(session.family_id).all(),
    frameEnabled?pickMemoryFrameV2(env.DB,session.family_id,today):Promise.resolve(null)
  ]);
  const activity = [...(media.results||[]), ...(posts.results||[])].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,6);
  if(album){const raw=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key=? AND family_id=? AND scope='family'").bind("album_cover:"+session.family_id+":"+album.id,session.family_id).first();try{const chosen=JSON.parse(raw?.value_json||"null"),id=chosen?.id||chosen;if(id){const photo=await env.DB.prepare("SELECT id FROM family_media WHERE id=? AND family_id=? AND album_id=? AND moderation_status='approved' AND media_type='image'").bind(id,session.family_id,album.id).first();if(photo){album.coverId=id;album.coverCrop=validCrop(chosen?.crop)?chosen.crop:null}}}catch{}}
  if(album?.coverId){const samples=await env.DB.prepare("SELECT id FROM family_media WHERE family_id=? AND album_id=? AND moderation_status='approved' AND media_type='image' AND id<>? ORDER BY RANDOM() LIMIT 4").bind(session.family_id,album.id,album.coverId).all();album.coverPhotoIds=[album.coverId,...(samples.results||[]).map(row=>row.id)];}
  return json({ featured:album||null, activity, ...(frameEnabled?{memoryFrame}:{}) });
}

async function guestAllowed(env,session,permission){if(session.role!=="guest"||["living_room_read","living_room_post","memories_read","memories_comment","memories_react"].includes(permission))return true;const row=await env.DB.prepare("SELECT enabled FROM family_guest_permissions WHERE family_id=? AND user_id=? AND permission=?").bind(session.family_id,session.user_id,permission).first();return row?.enabled===1;}
async function hubPostVisibleForInteractions(env, session, postId) {
  const row = await env.DB.prepare(`
    SELECT p.id, CASE WHEN a.key IS NULL THEN 'family' ELSE 'guests' END AS audience
    FROM family_hub_posts p
    JOIN users u ON u.id = p.author_user_id AND u.status = 'active'
    JOIN family_members fm ON fm.user_id = u.id AND fm.family_id = p.family_id AND fm.status = 'active'
    LEFT JOIN app_settings a ON a.key = 'hub.audience.' || p.id AND a.family_id = p.family_id AND a.scope = 'family' AND a.value_json = 'true'
    LEFT JOIN app_settings l ON l.key = 'hub.memory.' || p.id AND l.family_id = p.family_id AND l.scope = 'family'
    LEFT JOIN family_media m ON l.value_json = json_quote(m.id) AND m.family_id = p.family_id AND m.moderation_status = 'approved'
    WHERE p.id = ? AND p.family_id = ? AND p.deleted_at IS NULL AND p.visibility = 'family'
      AND (? = 0 OR (a.key IS NOT NULL AND (l.key IS NULL OR m.id IS NOT NULL)))
    LIMIT 1
  `).bind(postId, session.family_id, session.role === "guest" ? 1 : 0).first();
  return row?.id ? row : null;
}
async function handleListFamilyHubPosts(env, session, postId = null, after = null, device = false, v2Ui = false) {
  if(!await familyFeedAllowed(env,session))return feedDenied();
  const rows = postId
    ? await env.DB.prepare(`
        SELECT p.id, p.body, p.created_at AS createdAt, p.updated_at AS updatedAt,
               u.id AS authorId, u.display_name AS authorName, CASE WHEN a.key IS NULL THEN 'family' ELSE 'guests' END AS audience, m.id AS memoryId, m.media_type AS memoryType
        FROM family_hub_posts p
        LEFT JOIN app_settings a ON a.key='hub.audience.'||p.id AND a.family_id=p.family_id AND a.scope='family' AND a.value_json='true'
        LEFT JOIN app_settings l ON l.key='hub.memory.'||p.id AND l.family_id=p.family_id AND l.scope='family'
        LEFT JOIN family_media m ON l.value_json=json_quote(m.id) AND m.family_id=p.family_id AND m.moderation_status='approved'
        JOIN users u ON u.id = p.author_user_id
        JOIN family_members fm ON fm.user_id = u.id AND fm.family_id = p.family_id AND fm.status = 'active'
        WHERE p.id = ? AND p.family_id = ? AND p.deleted_at IS NULL AND p.visibility = 'family' AND u.status = 'active' AND (?=0 OR (a.key IS NOT NULL AND (l.key IS NULL OR m.id IS NOT NULL)))
        LIMIT 1
      `).bind(postId, session.family_id, session.role === 'guest' ? 1 : 0).all()
    : await env.DB.prepare(`
        SELECT p.id, p.body, p.created_at AS createdAt, p.updated_at AS updatedAt,
               u.id AS authorId, u.display_name AS authorName, CASE WHEN a.key IS NULL THEN 'family' ELSE 'guests' END AS audience, m.id AS memoryId, m.media_type AS memoryType
        FROM family_hub_posts p
        LEFT JOIN app_settings a ON a.key='hub.audience.'||p.id AND a.family_id=p.family_id AND a.scope='family' AND a.value_json='true'
        LEFT JOIN app_settings l ON l.key='hub.memory.'||p.id AND l.family_id=p.family_id AND l.scope='family'
        LEFT JOIN family_media m ON l.value_json=json_quote(m.id) AND m.family_id=p.family_id AND m.moderation_status='approved'
        LEFT JOIN app_settings ma ON ma.key='album.audience.'||m.album_id AND ma.family_id=p.family_id AND ma.scope='family' AND ma.value_json='true'
        JOIN users u ON u.id = p.author_user_id
        JOIN family_members fm ON fm.user_id = u.id AND fm.family_id = p.family_id AND fm.status = 'active'
        WHERE p.family_id = ? AND p.deleted_at IS NULL AND p.visibility = 'family' AND u.status = 'active' AND (?=0 OR (a.key IS NOT NULL AND (l.key IS NULL OR m.id IS NOT NULL)))
        ${after?`AND p.created_at >= COALESCE((SELECT created_at FROM family_hub_posts WHERE id=? AND family_id=?),'') AND p.id<>?`:''}
        ORDER BY p.created_at DESC
        LIMIT 100
      `).bind(session.family_id,session.role==='guest'?1:0,...(after?[after,session.family_id,after]:[])).all();
  const posts=hubPhotosEnabled(env)?await attachVisibleHubPhotos(env.DB,session,rows.results||[]):(rows.results||[]);
  let visible=device?await attachDevicePosts(env.DB,session,posts):posts;
  if(v2Ui){
    visible=await attachPhotoV2Feed(env.DB,session,visible);
    if(!visible)return json({error:"Photo gallery temporarily unavailable."},503);
  }
  return json({ posts:visible, canPost:await guestAllowed(env,session,"living_room_post") });
}

async function handleCreateFamilyHubPost(request, env, session, ctx) {
  if(!await guestAllowed(env,session,'living_room_read')||!await guestAllowed(env,session,'living_room_post'))return json({error:'Guest posting is restricted.'},403);
  if(!await familyFeedAllowed(env,session))return feedDenied();
  const body = await readJson(request);
  const text = String(body.body || "").trim();
  const multi=Object.prototype.hasOwnProperty.call(body,'photos');
  if(multi&&!hubPhotosEnabled(env))return json({error:'Multiple photo posts are not enabled.'},400);
  if(multi&&body.memoryId)return json({error:'Use photos or memoryId, not both.'},400);
  if ((!text&&!multi) || text.length > 5000) {
    return json({ error: "A post must contain 1–5000 characters." }, 400);
  }
  let photos=null;
  if(multi){
    if(!await guestAllowed(env,session,'memories_share')||!await guestAllowed(env,session,'memories_read'))return json({error:'Memory sharing restricted.'},403);
    photos=await prepareHubPhotoLinks(env.DB,session,body.photos);
    if(!photos)return json({error:'Invalid or unavailable post photos.'},400);
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const shared=session.role==='guest'||body.audience==='guests';
  const memoryId=photos?photos[0].memoryId:String(body.memoryId||'');if(memoryId&&!photos){if(!await guestAllowed(env,session,'memories_share')||!await guestAllowed(env,session,'memories_read'))return json({error:'Memory sharing restricted.'},403);const m=await env.DB.prepare("SELECT m.id FROM family_media m WHERE m.id=? AND m.family_id=? AND m.moderation_status='approved' AND (?=0 OR EXISTS(SELECT 1 FROM app_settings a WHERE a.key='album.audience.'||m.album_id AND a.family_id=m.family_id AND a.scope='family' AND a.value_json='true'))").bind(memoryId,session.family_id,session.role==='guest'?1:0).first();if(!m)return json({error:'Memory unavailable or album audience is private.'},400);}
  await env.DB.batch([env.DB.prepare(`
    INSERT INTO family_hub_posts (id, family_id, author_user_id, body, visibility, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'family', ?, ?)
  `).bind(id, session.family_id, session.user_id, text, now, now),...(shared?[env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_by,updated_at) VALUES(?,'true','family',?,?,?)").bind('hub.audience.'+id,session.family_id,session.user_id,now)]:[]),...(memoryId?[env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_by,updated_at) VALUES(?,?,'family',?,?,?)").bind('hub.memory.'+id,JSON.stringify(memoryId),session.family_id,session.user_id,now)]:[]),...(photos?[hubPhotoLinksStatement(env.DB,session,id,photos,now)]:[]),familyPostEvent(env.DB,{familyId:session.family_id,actorId:session.user_id,resourceId:id,now})]);
  ctx.waitUntil(dispatchEvents(env.DB,20,(ids,signals)=>notifyDeliveredEvents(env,ids,signals)).catch(()=>console.warn('Event dispatch deferred to scheduled retry')));
  return json({
    ok: true,
    post: {
      id,
      body: text,
      authorId: session.user_id,
      authorName: session.display_name,
      createdAt: now,
      updatedAt: now,
      ...(photos?{memoryId:photos[0].memoryId,memoryType:'image',photos}: {})
    }
  }, 201);
}

async function handleUpdateFamilyProfile(request, env, session) {
  if (session.role !== "owner") return json({ error: "Only the family owner can change family settings." }, 403);
  const body = await readJson(request);
  const familyName = String(body.familyName || "").trim();
  if (familyName.length < 2 || familyName.length > 80) return json({ error: "Family name must be between 2 and 80 characters." }, 400);
  await env.DB.prepare("UPDATE families SET name = ? WHERE id = ?").bind(familyName, session.family_id).run();
  return json({ ok: true, familyName });
}

async function getFamilyMediaSigningKey(env) {
  const master = await crypto.subtle.importKey("raw", hexBytes(env.TOKEN_ENCRYPTION_KEY), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({
    name: "HKDF",
    hash: "SHA-256",
    salt: new TextEncoder().encode("joyfulnest-family-media-v1"),
    info: new TextEncoder().encode("tiered-cache-url-signing")
  }, master, { name: "HMAC", hash: "SHA-256", length: 256 }, false, ["sign", "verify"]);
}
function encodeBase64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function decodeBase64Url(value) {
  const base64 = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(raw, character => character.charCodeAt(0));
}
async function signFamilyMediaPath(key, familyId, mediaId, kind, expiresAt) {
  const message = new TextEncoder().encode([familyId, mediaId, kind, expiresAt].join("\n"));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, message));
  return "/media/family/" + encodeURIComponent(familyId) + "/" + encodeURIComponent(mediaId) +
    "/" + kind + "/" + expiresAt + "/" + encodeBase64Url(signature);
}
async function verifyFamilyMediaPath(key, familyId, mediaId, kind, expiresAt, signature) {
  try {
    const message = new TextEncoder().encode([familyId, mediaId, kind, expiresAt].join("\n"));
    return await crypto.subtle.verify("HMAC", key, decodeBase64Url(signature), message);
  } catch (_) {
    return false;
  }
}
function familyMediaCacheTag(familyId, mediaId) {
  return "family-media-" + familyId + "-" + mediaId;
}
async function purgeFamilyMediaWorkerCache(ctx, familyId, mediaIds = null) {
  if (!ctx?.cache?.purge) return;
  try {
    const result = mediaIds && mediaIds.length
      ? await ctx.cache.purge({ tags: mediaIds.map(id => familyMediaCacheTag(familyId, id)) })
      : await ctx.cache.purge({ pathPrefixes: ["/media/family/" + encodeURIComponent(familyId) + "/"] });
    if (!result?.success) console.error("Family media cache purge failed", { familyId, errors: result?.errors || [] });
  } catch (error) {
    console.error("Family media cache purge threw", { familyId, errorName: error?.name || "Error" });
  }
}

async function handleServeSignedFamilyMedia(request, env, familyId, mediaId, kind, expiresAt, signature, verifiedMedia = null) {
  if (!verifiedMedia) {
    const now = Math.floor(Date.now() / 1000);
    const expiry = Number(expiresAt);
    if (!Number.isSafeInteger(expiry) || expiry <= now || expiry > now + 15 * 60 + 30) {
      return json({ error: "This private media link has expired." }, 403);
    }
    if (!env.TOKEN_ENCRYPTION_KEY) return json({ error: "Private media is unavailable." }, 503);
    const key = await getFamilyMediaSigningKey(env);
    if (!await verifyFamilyMediaPath(key, familyId, mediaId, kind, expiry, signature)) {
      return json({ error: "Invalid private media link." }, 403);
    }
  }
  const useRowCache = !verifiedMedia && PRIVATE_CACHE_RUNTIME();
  const rowCacheKey = useRowCache ? familyId + ":" + mediaId : "";
  let media = verifiedMedia;
  if (!media && useRowCache) {
    const hit = mediaRowCache.get(rowCacheKey);
    if (hit && hit.until > Date.now()) media = hit.row;
  }
  if (!media) {
    media = await env.DB.prepare(`
      SELECT album_id, drive_file_id, thumbnail_drive_file_id, viewer_drive_file_id, mime_type, file_name, moderation_status, media_type
      FROM family_media WHERE id = ? AND family_id = ?
    `).bind(mediaId, familyId).first();
    if (useRowCache && media?.moderation_status === "approved") {
      if (mediaRowCache.size >= 2000) {
        const nowMs = Date.now();
        for (const [k, v] of mediaRowCache) { if (v.until <= nowMs) mediaRowCache.delete(k); }
      }
      mediaRowCache.set(rowCacheKey, { row: media, until: Date.now() + MEDIA_ROW_CACHE_TTL_MS });
    }
  }
  if (!media || media.moderation_status !== "approved") return json({ error: "Memory not found or not available." }, 404);
  if (kind !== "thumbnail" && kind !== "viewer" && kind !== media.media_type) return json({ error: "Media type does not match this link." }, 404);
  if(kind==="video"){
    const session=await getSession(request,env);
    if(!session||session.family_id!==familyId||session.role==="guest")return json({error:"Video not available."},404);
    return serveApprovedDriveVideo(request,env,session,mediaId,media,true);
  }
  const range = request.headers.get("Range");
  if (!range && ["thumbnail", "viewer"].includes(kind)) {
    const edgeHit = await readFamilyMediaCache(request, familyId, mediaId, kind);
    if (edgeHit) {
      const h = new Headers(edgeHit.headers);
      h.set("Cache-Control", "private, max-age=300");
      return new Response(edgeHit.body, { status: edgeHit.status, headers: h });
    }
  }
  const isDriveGeneratedThumbnail = kind === "thumbnail" && !media.thumbnail_drive_file_id;
  const driveFileId = kind === "thumbnail"
    ? (media.thumbnail_drive_file_id || media.drive_file_id)
    : kind === "viewer" ? (media.viewer_drive_file_id || media.drive_file_id) : media.drive_file_id;
  if (!driveFileId) return json({ error: "Media file not found." }, 404);
  // Legacy variant IDs remain readable; new previews are keyed by the original Drive ID.
  const canonicalVariant=["thumbnail","viewer"].includes(kind)?driveFileId:null;
  if(!range&&canonicalVariant&&photoPilotEnabled(env)){
    const pilot=await readPilotPhoto(env,familyId,mediaId,kind,canonicalVariant).catch(()=>null);
    if(pilot){
      await writeFamilyMediaCache(request, familyId, mediaId, kind, pilot, 3600);
      return pilot;
    }
  }
  await countKpis(env,['media:upstream-path']);
  const token = await getDriveAccessToken(env, familyId,media.album_id);
  const driveHeaders = { Authorization: "Bearer " + token };
  let response;
  let thumbnailMimeType = "image/webp";
  if (isDriveGeneratedThumbnail) {
    // Drive can generate a preview for videos even when the browser cannot decode their codec.
    const metadataResponse = await budgetedDriveFetch(env,familyId,
      "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(driveFileId) + "?fields=thumbnailLink",
      { headers: driveHeaders },'media-thumbnail'
    );
    const metadata = await metadataResponse.json().catch(() => ({}));
    if (!metadataResponse.ok) return json({ error: "Google Drive could not retrieve the video preview." }, 502);
    if (!metadata.thumbnailLink) return json({ error: "Google Drive has not generated a video preview yet." }, 404);
    response = await budgetedDriveFetch(env,familyId,metadata.thumbnailLink, { headers: driveHeaders },'media-thumbnail');
    thumbnailMimeType = String(response.headers.get("Content-Type") || "image/jpeg").split(";")[0];
    if (!thumbnailMimeType.startsWith("image/")) return json({ error: "Google Drive returned an unsupported video preview." }, 502);
  } else {
    if (range) driveHeaders.Range = range;
    response = await budgetedDriveFetch(env,familyId,"https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(driveFileId) + "?alt=media", {
      headers: driveHeaders
    },'media-'+kind);
  }
  if (!response.ok && response.status !== 206) {console.warn("Memory variant upstream failure",{mediaId,kind,status:response.status});return json({error:"The private media file could not be loaded.",upstreamStatus:response.status},response.status===429?429:502,response.status===429?{"Retry-After":response.headers.get("Retry-After")||"60"}:{});}
  if(kind==="thumbnail"&&!isDriveGeneratedThumbnail){thumbnailMimeType=String(response.headers.get("Content-Type")||"").split(";")[0].toLowerCase();if(!thumbnailMimeType.startsWith("image/"))return json({error:"Invalid thumbnail content."},502);}
  const headers = new Headers({
    "Content-Type": kind === "thumbnail" ? thumbnailMimeType : kind === "viewer" && media.viewer_drive_file_id ? "image/jpeg" : media.mime_type,
    "Content-Disposition": "inline; filename*=UTF-8''" + encodeURIComponent(kind === "thumbnail" ? "thumbnail" : kind === "viewer" ? "viewer.jpg" : media.file_name),
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Accept-Ranges": "bytes"
  });
  for (const name of ["Content-Length", "Content-Range", "Accept-Ranges", "ETag", "Last-Modified"]) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set("Cache-Control", ["thumbnail","viewer"].includes(kind) ? "private, max-age=300" : "private, no-store");
  const result=new Response(response.body,{status:response.status,headers});
  if(canonicalVariant&&response.status===200&&!range){
    await writeFamilyMediaCache(request, familyId, mediaId, kind, result, 3600);
    if(photoPilotEnabled(env))await cacheResponse(env,familyId,mediaId,kind,canonicalVariant,result.clone()).catch(()=>{});
  }
  return result;
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}
async function driveAccountForAlbum(env,familyId,albumId){
  if(!albumId)return null;
  const row=await env.DB.prepare("SELECT drive_account_id FROM family_memory_albums WHERE family_id=? AND id=?").bind(familyId,albumId).first();
  if(!row)throw Error("Album storage mapping not found.");
  return row.drive_account_id||null;
}
async function getDriveConnection(env,familyId,accountId=null){
  return accountId
    ? env.DB.prepare("SELECT * FROM family_drive_accounts WHERE family_id=? AND id=? AND refresh_token_encrypted<>''").bind(familyId,accountId).first()
    : env.DB.prepare("SELECT * FROM family_drive_connections WHERE family_id=? AND refresh_token_encrypted<>''").bind(familyId).first();
}
async function getDriveAccessToken(env, familyId, albumId=null, explicitAccountId=null) {
  const accountId=explicitAccountId||await driveAccountForAlbum(env,familyId,albumId);
  const connection=await getDriveConnection(env,familyId,accountId);
  if (!connection) throw Object.assign(new Error("Google Drive is not connected for this family."),{code:"drive_reconnect_required"});
  return cachedDriveToken(env,familyId,accountId,connection,decryptSecret,countKpis);
}

// Read-only bounded verification; never authorizes deletion by itself.
async function verifyRecoveryDrivePage(env,familyId,cursor=""){
 const rows=(await env.DB.prepare("SELECT id,album_id,drive_file_id FROM family_media WHERE family_id=? AND id>? ORDER BY id LIMIT 11").bind(familyId,cursor).all()).results||[];
 let verified=0,failed=0;
 for(const row of rows.slice(0,10)){
  try{
   if(!row.drive_file_id)throw new Error("Missing original");
   const token=await getDriveAccessToken(env,familyId,row.album_id);
   const response=await fetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(row.drive_file_id)+"?fields=id,trashed,mimeType&supportsAllDrives=true",{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(5000)});
   if(!response.ok)throw new Error("Drive verification failed");
   const file=await response.json();
   if(file.id!==row.drive_file_id||file.trashed!==false||file.mimeType==="application/vnd.google-apps.folder")throw new Error("Original unavailable");
   verified++;
  }catch{failed++;}
 }
 return {verified,failed,nextCursor:rows.length>10?rows[9].id:null};
}
async function activeDriveAccount(env,familyId){
  const row=await env.DB.prepare("SELECT id FROM family_drive_accounts WHERE family_id=? AND is_active=1").bind(familyId).first();
  return row?.id||null;
}
async function driveUploadTarget(env,familyId,albumName,bytes){
  const existing=await env.DB.prepare("SELECT id,drive_folder_id,drive_account_id FROM family_memory_albums WHERE family_id=? AND name=?").bind(familyId,albumName).first();
  const accountId=existing?existing.drive_account_id:await activeDriveAccount(env,familyId);
  const connection=await getDriveConnection(env,familyId,accountId);
  if(!connection)return {error:json({
    error:"Connect Google Drive in Family Settings first.",
    code:"drive_reconnect_required"
  },409)};
  const token=await getDriveAccessToken(env,familyId,null,accountId);
  const guard=await uploadStorageGuard(env,familyId,token,bytes);
  if(!guard)return {accountId,connection,token,existing};
  // Never change an existing album's storage or fail over on an unknown quota.
  if(existing||guard.status!==409)return {error:guard};
  const candidates=(await env.DB.prepare("SELECT d.id FROM family_drive_accounts d WHERE d.family_id=? AND d.is_active=0 AND NOT EXISTS (SELECT 1 FROM family_memory_albums a WHERE a.family_id=d.family_id AND a.drive_account_id=d.id) ORDER BY d.connected_at,d.id").bind(familyId).all()).results||[];
  for(const candidate of candidates){
    let next, nextToken;
    try{
      next=await getDriveConnection(env,familyId,candidate.id);
      if(!next)continue;
      nextToken=await getDriveAccessToken(env,familyId,null,candidate.id);
      if(await uploadStorageGuard(env,familyId,nextToken,bytes))continue;
    }catch{continue;}
    // Recheck selection before changing it; update both flags in one D1 batch.
    if(await activeDriveAccount(env,familyId)!==accountId)return {error:json({error:"Active Drive changed. Please retry."},409)};
    await env.DB.batch([
      env.DB.prepare("UPDATE family_drive_accounts SET is_active=0 WHERE family_id=?").bind(familyId),
      env.DB.prepare("UPDATE family_drive_accounts SET is_active=1 WHERE family_id=? AND id=?").bind(familyId,candidate.id)
    ]);
    return {accountId:candidate.id,connection:next,token:nextToken,existing:null};
  }
  return {error:guard};
}
async function findOrCreateAlbumFolder(env, accessToken, familyId, rootFolderId, albumName,accountId=null,creatorId=null) {
  const cleanName = String(albumName || "Everyday moments").trim().slice(0, 80) || "Everyday moments";
  const found = await env.DB.prepare("SELECT id, drive_folder_id FROM family_memory_albums WHERE family_id = ? AND name = ?")
    .bind(familyId, cleanName).first();
  if (found) return { albumId: found.id, folderId: found.drive_folder_id };
  const response = await googleApi(env,familyId,accessToken, "/files", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: cleanName,
      mimeType: "application/vnd.google-apps.folder",
      parents: [rootFolderId]
    })
  });
  const folder = await response.json();
  if (!response.ok || !folder.id) throw new Error("Could not create the album folder in Google Drive.");
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await env.DB.prepare("INSERT INTO family_memory_albums (id, family_id, name, drive_folder_id, created_at, updated_at, drive_account_id, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, familyId, cleanName, folder.id, now, now,accountId,creatorId).run();
    return { albumId: id, folderId: folder.id };
  } catch (error) {
    // Concurrent uploads can race to create the same album. Keep the winning
    // folder and remove this request's unused Drive folder instead of leaving duplicates.
    const winner = await env.DB.prepare("SELECT id, drive_folder_id FROM family_memory_albums WHERE family_id = ? AND name = ?")
      .bind(familyId, cleanName).first();
    if (!winner) throw error;
    await googleApi(env,familyId,accessToken, "/files/" + encodeURIComponent(folder.id), { method: "DELETE" }).catch(() => null);
    return { albumId: winner.id, folderId: winner.drive_folder_id };
  }
}

function normalizedMemoryMimeType(mimeType, fileName) {
  const supplied = String(mimeType || "").trim().toLowerCase();
  const extension = String(fileName || "").toLowerCase().split(".").pop();
  const byExtension = {
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
    gif: "image/gif", avif: "image/avif", heic: "image/heic", heif: "image/heif",
    mp4: "video/mp4", mov: "video/quicktime", m4v: "video/x-m4v",
    webm: "video/webm", ogv: "video/ogg", "3gp": "video/3gpp"
  };
  const videoExtensions = new Set(["mp4", "mov", "m4v", "webm", "ogv", "3gp"]);
  if (videoExtensions.has(extension)) return byExtension[extension];
  if (supplied.startsWith("video/")) return supplied;
  if (byExtension[extension]) return byExtension[extension];
  if (supplied.startsWith("image/")) return supplied;
  return "";
}
async function handleCreateMemoryUploadSession(request, env, session) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.TOKEN_ENCRYPTION_KEY) {
    return json({ error: "Google Drive is not configured. Upload is disabled." }, 503);
  }
  const body = await readJson(request);
  const fileName = String(body.fileName || "").trim().slice(0, 180);
  const mimeType = normalizedMemoryMimeType(body.mimeType, fileName);
  const size = Number(body.size);
  const mediaType = mimeType.startsWith("image/") ? "image" : mimeType.startsWith("video/") ? "video" : "";
  const albumName = String(body.albumName || "Everyday moments").trim().slice(0, 80) || "Everyday moments";
  const caption = String(body.caption || "").trim().slice(0, 500) || null;
  const maxSize = mediaType === "image" ? 25 * 1024 * 1024 : 1024 * 1024 * 1024;
  if (!fileName || !mediaType || !Number.isSafeInteger(size) || size <= 0 || size > maxSize) {
    return json({ error: "Photos may be up to 25 MB and videos up to 1 GB." }, 400);
  }
  const clientHash=String(body.sha256||"").toLowerCase();
  if(/^[a-f0-9]{64}$/.test(clientHash)){
    const existingAlbum=await env.DB.prepare("SELECT id FROM family_memory_albums WHERE family_id=? AND name=?").bind(session.family_id,albumName).first();
    if(existingAlbum){await ensureAlbumHashIndex(env);const existing=await albumHashExisting(env,session.family_id,existingAlbum.id,clientHash);if(existing)return json({error:"This photo already exists in this album.",code:"DUPLICATE_MEDIA",mediaId:existing.id},409);}
  }
  const target=await driveUploadTarget(env,session.family_id,albumName,size);if(target.error)return target.error;
  const {token,connection,accountId}=target;
  const album = await findOrCreateAlbumFolder(env, token, session.family_id, connection.root_folder_id, albumName,accountId,session.user_id);
  if((await driveAccountForAlbum(env,session.family_id,album.albumId))!==accountId)return json({error:"Album storage changed. Please retry the upload."},409);
  const id = crypto.randomUUID();
  const initResponse = await budgetedDriveFetch(env,session.family_id,"https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,parents,videoMediaMetadata", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": mimeType,
      "X-Upload-Content-Length": String(size)
    },
    body: JSON.stringify({
      name: fileName,
      mimeType,
      parents: [album.folderId],
      appProperties: { joyfulnestUploadSession: id }
    })
  });
  const uploadUrl = initResponse.headers.get("Location");
  if (!initResponse.ok || !uploadUrl) {
    console.error("Drive resumable session creation failed", { status: initResponse.status });
    return json({ error: "Google Drive could not start a resumable upload." }, 502);
  }
  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare("DELETE FROM memory_upload_sessions WHERE status = 'complete' AND (expires_at <= ? OR updated_at <= ?)")
    .bind(createdAt, new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString()).run();
  const uploadReservation = await env.DB.prepare(`
    INSERT INTO memory_upload_sessions
      (id, family_id, user_id, album_id, drive_folder_id, upload_url_encrypted, file_name, mime_type,
       file_size, caption, status, expires_at, created_at, updated_at)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ? WHERE EXISTS (SELECT 1 FROM family_memory_albums WHERE id=? AND family_id=? AND deletion_state='active')
  `).bind(id, session.family_id, session.user_id, album.albumId, album.folderId, await encryptSecret(uploadUrl, env),
    fileName, mimeType, size, caption, expiresAt, createdAt, createdAt,album.albumId,session.family_id).run();
  if(!uploadReservation.meta?.changes)return json({error:"Album is being deleted."},409);
  return json({ ok: true, sessionId: id, uploadUrl, chunkSize: 8 * 1024 * 1024, expiresAt }, 201);
}
async function handleMemoryUploadSessionStatus(env, session, sessionId) {
  const row = await env.DB.prepare(`
    SELECT id, upload_url_encrypted, file_size, status, media_id, expires_at
    FROM memory_upload_sessions WHERE id = ? AND family_id = ? AND user_id = ?
  `).bind(sessionId, session.family_id, session.user_id).first();
  if (!row) return json({ error: "Upload session not found." }, 404);
  if (row.status === "complete") {
    const media = await env.DB.prepare("SELECT drive_file_id FROM family_media WHERE id = ? AND family_id = ?")
      .bind(row.media_id, session.family_id).first();
    return json({ complete: true, mediaId: row.media_id, driveFileId: media?.drive_file_id || null });
  }
  if (row.upload_url_encrypted === "legacy-multipart") return json({ error: "This upload is managed by the recovery worker." }, 409);
  if (row.expires_at <= new Date().toISOString()) return json({ error: "Upload session expired. Please start again." }, 410);
  const uploadUrl = await decryptSecret(row.upload_url_encrypted, env);
  const response = await budgetedDriveFetch(env,session.family_id,uploadUrl, {
    method: "PUT",
    headers: { "Content-Range": "bytes */" + row.file_size }
  });
  if (response.status === 308) {
    const range = response.headers.get("Range") || "";
    const match = range.match(/bytes=0-(\d+)/i);
    const nextOffset = match ? Number(match[1]) + 1 : 0;
    return json({ complete: false, nextOffset, totalBytes: row.file_size });
  }
  if (response.ok) {
    const metadata = await response.json().catch(() => ({}));
    return json({ complete: true, driveFileId: metadata.id || null, metadata });
  }
  if (response.status === 404) return json({ error: "Google Drive upload session expired. Please start again." }, 410);
  return json({ error: "Could not check the Google Drive upload status." }, 502);
}
async function handleMemoryUploadSessionChunk(request, env, session, sessionId) {
  const row = await env.DB.prepare(`
    SELECT id, upload_url_encrypted, file_size, status, media_id, expires_at
    FROM memory_upload_sessions
    WHERE id = ? AND family_id = ? AND user_id = ?
  `).bind(sessionId, session.family_id, session.user_id).first();
  if (!row) return json({ error: "Upload session not found." }, 404);
  if (row.status === "complete") {
    const media = await env.DB.prepare("SELECT drive_file_id FROM family_media WHERE id = ? AND family_id = ?")
      .bind(row.media_id, session.family_id).first();
    return json({ complete: true, driveFileId: media?.drive_file_id || null, mediaId: row.media_id });
  }
  if (row.upload_url_encrypted === "legacy-multipart") return json({ error: "This upload is managed by the recovery worker." }, 409);
  if (row.expires_at <= new Date().toISOString()) return json({ error: "Upload session expired. Please start again." }, 410);
  const contentRange = request.headers.get("Content-Range") || "";
  const match = contentRange.match(/^bytes (\d+)-(\d+)\/(\d+)$/);
  if (!match) return json({ error: "A valid Content-Range header is required." }, 400);
  const start = Number(match[1]), end = Number(match[2]), total = Number(match[3]);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || !Number.isSafeInteger(total) ||
      total !== Number(row.file_size) || start < 0 || end < start || end >= total ||
      start % (256 * 1024) !== 0 || end - start + 1 > 8 * 1024 * 1024) {
    return json({ error: "Upload chunk range is invalid." }, 400);
  }
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength !== end - start + 1) return json({ error: "Upload chunk size does not match its range." }, 400);
  const uploadUrl = await decryptSecret(row.upload_url_encrypted, env);
  const response = await budgetedDriveFetch(env,session.family_id,uploadUrl, {
    method: "PUT",
    headers: { "Content-Range": contentRange },
    body: bytes
  });
  if (response.status === 308) {
    const range = response.headers.get("Range") || "";
    const received = range.match(/bytes=0-(\d+)/i);
    return json({ complete: false, nextOffset: received ? Number(received[1]) + 1 : 0, totalBytes: row.file_size });
  }
  if (response.status === 404) return json({ error: "Google Drive upload session expired. Please start again." }, 410);
  if (response.ok) {
    const metadata = await response.json().catch(() => ({}));
    if (!metadata.id) return json({ error: "Google Drive completed the upload without returning a file ID." }, 502);
    return json({ complete: true, driveFileId: metadata.id, totalBytes: row.file_size });
  }
  return json({ error: "Google Drive could not accept this upload chunk (" + response.status + ")." }, 502);
}

async function handleCompleteMemoryUploadSession(request, env, session, sessionId, ctx, recovery=false) {
  const form = await request.formData();
  const batchId=uploadBatchId(form.get("uploadBatchId"));
  const driveFileId = String(form.get("driveFileId") || "").trim();
  const thumbnail = form.get("thumbnail");
  const viewerImage = form.get("viewerImage");
  if (!driveFileId || driveFileId.length > 256) return json({ error: "The completed Drive file ID is missing." }, 400);
  const uploadSession = await env.DB.prepare("SELECT * FROM memory_upload_sessions WHERE id = ? AND family_id = ? AND user_id = ?")
    .bind(sessionId, session.family_id, session.user_id).first();
  if (!uploadSession) return json({ error: "Upload session not found." }, 404);
  if (uploadSession.status === "complete" && uploadSession.media_id) return json({ ok: true, mediaId: uploadSession.media_id, alreadyCompleted: true });
  if(uploadSession.status!=="pending")return json({error:"Upload session inactive."},409);
  if(!await env.DB.prepare("SELECT id FROM family_memory_albums WHERE id=? AND family_id=? AND deletion_state='active'").bind(uploadSession.album_id,session.family_id).first())return json({error:"Album is being deleted."},409);
  if (!recovery && uploadSession.expires_at <= new Date().toISOString()) return json({ error: "Upload session expired." }, 410);
  const token = await getDriveAccessToken(env, session.family_id,uploadSession.album_id);
  const metadataResponse = await googleApi(env,session.family_id,token, "/files/" + encodeURIComponent(driveFileId) + "?fields=id,name,mimeType,size,parents,trashed,appProperties,sha256Checksum,imageMediaMetadata(time,location)");
  const metadata = await metadataResponse.json().catch(() => ({}));
  if (!metadataResponse.ok || metadata.trashed || !Array.isArray(metadata.parents) ||
      !metadata.parents.includes(uploadSession.drive_folder_id) ||
      metadata.appProperties?.joyfulnestUploadSession !== sessionId ||
      String(metadata.mimeType || "").toLowerCase() !== uploadSession.mime_type ||
      Number(metadata.size || 0) !== Number(uploadSession.file_size)) {
    return json({ error: "The uploaded file could not be verified in the selected family Drive folder." }, 403);
  }
  const existing = await env.DB.prepare("SELECT id FROM family_media WHERE family_id = ? AND drive_file_id = ?")
    .bind(session.family_id, driveFileId).first();
  if (existing) {
    await env.DB.prepare("UPDATE memory_upload_sessions SET status = 'complete', media_id = ?, updated_at = ? WHERE id = ? AND family_id = ? AND user_id = ?")
      .bind(existing.id, new Date().toISOString(), sessionId, session.family_id, session.user_id).run();
    return json({ ok: true, mediaId: existing.id, alreadyCompleted: true });
  }
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS memory_upload_finalization_locks (session_id TEXT PRIMARY KEY, claimed_at TEXT NOT NULL)").run();
  const claimedAt = new Date().toISOString();
  const claim = await env.DB.prepare("INSERT INTO memory_upload_finalization_locks(session_id,claimed_at) SELECT id,? FROM memory_upload_sessions WHERE id=? AND family_id=? AND user_id=? AND status='pending' ON CONFLICT(session_id) DO UPDATE SET claimed_at=excluded.claimed_at WHERE memory_upload_finalization_locks.claimed_at < ?").bind(claimedAt,sessionId,session.family_id,session.user_id,new Date(Date.now()-60*60*1000).toISOString()).run();
  if (!claim.meta?.changes) {
    const current = await env.DB.prepare("SELECT status, media_id FROM memory_upload_sessions WHERE id = ? AND family_id = ? AND user_id = ?")
      .bind(sessionId, session.family_id, session.user_id).first();
    if (current?.status === "complete" && current.media_id) return json({ ok: true, mediaId: current.media_id, alreadyCompleted: true });
    return json({ error: "Upload is already being finalized. Please retry shortly.", code: "UPLOAD_FINALIZING" }, 409);
  }
  try {
  const hash = String(metadata.sha256Checksum || "").toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(hash)) {
    return json({error:"Google Drive checksum is not ready. Please retry finalization.",code:"CHECKSUM_PENDING"},503);
  }
  await ensureAlbumHashIndex(env);
  const finishDuplicate = async (winner, extraFiles=[]) => {
    await env.DB.prepare("UPDATE memory_upload_sessions SET status='complete', media_id=?, updated_at=? WHERE id=? AND family_id=? AND user_id=?").bind(winner.id,new Date().toISOString(),sessionId,session.family_id,session.user_id).run();
    const canonical = await env.DB.prepare("SELECT drive_file_id,thumbnail_drive_file_id,viewer_drive_file_id FROM family_media WHERE id=? AND family_id=?").bind(winner.id,session.family_id).first();
    if (canonical) {
      const protectedIds = [canonical.drive_file_id,canonical.thumbnail_drive_file_id,canonical.viewer_drive_file_id];
      await Promise.allSettled([driveFileId,...extraFiles].filter(id=>id&&!protectedIds.includes(id)).map(id=>googleApi(env,session.family_id,token,"/files/"+encodeURIComponent(id),{method:"DELETE"})));
    }
    return json({ok:true,mediaId:winner.id,duplicate:true,alreadyCompleted:true});
  };
  const duplicate = await albumHashExisting(env,session.family_id,uploadSession.album_id,hash);
  if (duplicate) return finishDuplicate(duplicate);
  // Originals are the only new durable Drive media files. Derivatives are disposable R2 copies.
  const thumbnailDriveFileId=null,viewerDriveFileId=null;
  const mediaId = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM album_upload_hashes WHERE family_id=? AND album_id=? AND sha256=? AND NOT EXISTS (SELECT 1 FROM family_media m WHERE m.id=album_upload_hashes.media_id AND m.family_id=album_upload_hashes.family_id AND m.album_id=album_upload_hashes.album_id)").bind(session.family_id,uploadSession.album_id,hash),
    env.DB.prepare("INSERT INTO album_upload_hashes (family_id,album_id,sha256,media_id) VALUES (?,?,?,?)").bind(session.family_id,uploadSession.album_id,hash,mediaId),
    env.DB.prepare(`
      INSERT INTO family_media
        (id, family_id, uploaded_by, drive_file_id, thumbnail_drive_file_id, viewer_drive_file_id, album_id, file_name, caption, story, mime_type, media_type,
         moderation_status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?)
    `).bind(mediaId, session.family_id, session.user_id, driveFileId, thumbnailDriveFileId, viewerDriveFileId, uploadSession.album_id,
      metadata.name || uploadSession.file_name, uploadSession.caption, String(form.get("story") || "").trim().slice(0, 5000) || null, uploadSession.mime_type,
      uploadSession.mime_type.startsWith("video/") ? "video" : "image", now, now),
    env.DB.prepare("UPDATE memory_upload_sessions SET status = 'complete', media_id = ?, updated_at = ? WHERE id = ? AND family_id = ? AND user_id = ?")
      .bind(mediaId, now, sessionId, session.family_id, session.user_id),
    memoryUploadEvent(env.DB,{familyId:session.family_id,actorId:session.user_id,albumId:uploadSession.album_id,mediaId,batchId,now})
  ]);
  } catch (error) {
    const winner = await albumHashExisting(env,session.family_id,uploadSession.album_id,hash);
    if (winner) return finishDuplicate(winner,[thumbnailDriveFileId,viewerDriveFileId]);
    throw error;
  }
  const avoided=[...(thumbnail instanceof File&&thumbnail.size>0&&thumbnail.size<=700*1024&&["image/jpeg","image/webp"].includes(thumbnail.type)?["drive:avoided-thumbnail-upload"]:[]),...(viewerImage instanceof File&&viewerImage.size>0&&viewerImage.size<=1024*1024&&viewerImage.type==="image/jpeg"?["drive:avoided-viewer-upload"]:[])];if(avoided.length)await countKpis(env,avoided);
  if(photoPilotEnabled(env)){await Promise.allSettled([savePilotPhoto(env,session.family_id,mediaId,"thumbnail",thumbnail,driveFileId),savePilotPhoto(env,session.family_id,mediaId,"viewer",viewerImage,driveFileId)]);}
  if(uploadSession.mime_type.startsWith("image/"))try{await importDriveMetadata(env,session,{id:mediaId,photo_date:null},mergeClientCaptureMetadata(metadata.imageMediaMetadata,form),{allowLocation:await memoryIntelligenceEnabled(env,session.family_id)});}catch(error){console.warn("Optional capture metadata unavailable",{name:error?.name});}
  await markMemoryAlbumNeedsBinding(env, session.family_id, uploadSession.album_id, "New photos or videos were added");
  await clearFamilyMemoryListCaches(request, session.family_id);
  if(!batchId)ctx.waitUntil(dispatchEvents(env.DB,20,(ids,signals)=>notifyDeliveredEvents(env,ids,signals)).catch(()=>console.warn("Memory event dispatch deferred")));
  return json({ ok: true, mediaId, fileName: metadata.name || uploadSession.file_name, moderationStatus: "approved" }, 201);
  } finally {
    await env.DB.prepare("DELETE FROM memory_upload_finalization_locks WHERE session_id=? AND claimed_at=?").bind(sessionId,claimedAt).run();
  }
}

// Bounded recovery of completed Drive uploads whose browser never finalized D1.
// Never delete or guess an orphan file; the session marker, folder, size, MIME and hash
// must all match the original upload, and current family permissions are rechecked.
async function recoverCompletedMemoryUploads(env,ctx){
 if(!env.APP_ORIGIN)return;
 const now=Date.now(),stale=new Date(now-6*60*60000).toISOString(),recent=new Date(now-7*86400000).toISOString();
 const rows=await env.DB.prepare("SELECT s.id,s.family_id,s.user_id,s.album_id,s.drive_folder_id,s.updated_at,s.expires_at,fm.role FROM memory_upload_sessions s JOIN family_members fm ON fm.family_id=s.family_id AND fm.user_id=s.user_id AND fm.status='active' AND fm.role<>'guest' JOIN users u ON u.id=s.user_id AND u.status='active' JOIN family_memory_albums a ON a.id=s.album_id AND a.family_id=s.family_id WHERE s.status='pending' AND s.updated_at<=? AND NOT EXISTS(SELECT 1 FROM memory_delete_jobs j WHERE j.family_id=s.family_id AND j.album_id=s.album_id AND j.job_type='album' AND j.status IN ('pending','retry')) ORDER BY s.updated_at LIMIT 3").bind(stale).all();
 for(const row of rows.results||[]){
  try{
   if(!/^[a-f0-9-]{36}$/i.test(row.id)||!row.drive_folder_id)continue;
   const claimedAt=new Date().toISOString();
   const claimed=await env.DB.prepare("UPDATE memory_upload_sessions SET updated_at=? WHERE id=? AND family_id=? AND status='pending' AND updated_at=?").bind(claimedAt,row.id,row.family_id,row.updated_at).run();
   if(!claimed.meta?.changes)continue;
   if(["parent","child"].includes(row.role)){const permissions=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key=? AND scope='platform'").bind("auth.permissions."+row.family_id+"."+row.user_id).first();let denied=[];try{denied=JSON.parse(permissions?.value_json||"{}").denied||[]}catch{continue}if(denied.includes("memoryUpload"))continue;}
   const token=await getDriveAccessToken(env,row.family_id,row.album_id);
   const quote=v=>String(v).replace(/\\/g,"\\\\").replace(/'/g,"\\'");
   const q="trashed = false and '"+quote(row.drive_folder_id)+"' in parents and appProperties has { key='joyfulnestUploadSession' and value='"+quote(row.id)+"' }";
   const params=new URLSearchParams({q,fields:"nextPageToken,files(id)",pageSize:"2"});
   const response=await googleApi(env,row.family_id,token,"/files?"+params.toString(),{},"upload-recovery");
   if(!response.ok)continue;
   const result=await response.json();
   // Only retire long-expired sessions after a successful, unambiguous empty Drive search.
   // Never delete Drive files here; a retained album folder remains recoverable.
   if(!result.nextPageToken&&Array.isArray(result.files)&&result.files.length===0&&row.expires_at<=recent){
    await env.DB.prepare("UPDATE memory_upload_sessions SET status='failed',updated_at=? WHERE id=? AND family_id=? AND status='pending' AND updated_at=? AND expires_at<=?").bind(new Date().toISOString(),row.id,row.family_id,claimedAt,recent).run();
    continue;
   }
   if(result.nextPageToken||result.files?.length!==1||!result.files[0].id)continue;
   const form=new FormData();form.append("driveFileId",result.files[0].id);
   const request=new Request(new URL("/api/memories/upload-sessions/"+row.id+"/complete",env.APP_ORIGIN),{method:"POST",body:form});
   await handleCompleteMemoryUploadSession(request,env,{family_id:row.family_id,user_id:row.user_id,role:row.role},row.id,ctx,true);
  }catch{console.warn("Memory upload recovery deferred");}
 }
}
async function handleProfilePhotoUpload(request,env,session){
  if(!session||session.role==="guest"||!session.family_id)return json({error:"Family member access required."},403);
  if(request.headers.get("Origin")!==new URL(request.url).origin)return json({error:"Invalid request origin."},403);
  const form=await request.formData(), file=form.get("file");
  let crop;try{crop=JSON.parse(String(form.get("crop")||""));}catch{return json({error:"Invalid crop."},400);}
  if(!validCrop(crop))return json({error:"Invalid crop."},400);
  if(!(file instanceof File)||!file.size||file.size>16*1024*1024||!/^image\/(jpeg|png|webp|gif|avif)$/i.test(file.type))return json({error:"Choose a supported image under 16 MB."},400);
  const connection=await env.DB.prepare("SELECT root_folder_id FROM family_drive_connections WHERE family_id=?").bind(session.family_id).first();
  if(!connection)return json({error:"Connect the Family Owner's Google Drive before uploading."},409);
  const token=await getDriveAccessToken(env,session.family_id),id=crypto.randomUUID();
  const upload=new FormData();
  upload.append("metadata",new Blob([JSON.stringify({name:"profile-"+id+"-"+file.name.slice(0,100),mimeType:file.type,parents:[connection.root_folder_id],appProperties:{joyfulnestPurpose:"profile"}})],{type:"application/json"}));
  upload.append("file",file,file.name);
  const response=await budgetedDriveFetch(env,session.family_id,"https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",{method:"POST",headers:{Authorization:"Bearer "+token},body:upload});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.id)return json({error:"Google Drive could not save the profile photo."},502);
  return json(await saveUploadedProfile(env,session,{id,driveFileId:result.id,mimeType:file.type},crop),201);
}
async function handleProfilePhotoContent(request,env,session,id){
  if(!session||session.role==="guest"||!session.family_id)return json({error:"Family member access required."},403);
  const asset=await readProfileAsset(env,session.family_id,id);
  if(!asset.driveFileId||!/^image\/(jpeg|png|webp|gif|avif)$/i.test(asset.mimeType))return json({error:"Photo not found."},404);
  const cacheId="appearance:"+id+":"+asset.driveFileId;
  const cached=await readFamilyMediaCache(request,session.family_id,cacheId,"photo");
  await countKpis(env,[cached?'edge:profile-hit':'edge:profile-miss']);
  if(cached){const headers=new Headers(cached.headers);headers.set("Cache-Control","private, no-store");return new Response(cached.body,{headers});}
  const token=await getDriveAccessToken(env,session.family_id);
  const response=await budgetedDriveFetch(env,session.family_id,"https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(asset.driveFileId)+"?alt=media",{headers:{Authorization:"Bearer "+token}},'profile-photo');
  if(!response.ok)return json({error:"Profile photo could not be loaded.",upstreamStatus:response.status},response.status===429?429:502);
  const result=new Response(response.body,{headers:{"Content-Type":asset.mimeType,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
  await writeFamilyMediaCache(request,session.family_id,cacheId,"photo",result,3600);
  return result;
}

async function ensureAlbumHashIndex(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS album_upload_hashes (family_id TEXT NOT NULL, album_id TEXT NOT NULL, sha256 TEXT NOT NULL, media_id TEXT NOT NULL, PRIMARY KEY(family_id, album_id, sha256))").run();
}
async function handleBackfillAlbumHashes(request,env,session) {
  if (!session.family_id || !["owner","family_admin","admin"].includes(session.role)) return json({error:"Owner or admin access required."},403);
  if (request.headers.get("Origin") !== new URL(request.url).origin) return json({error:"Invalid request origin."},403);
  const body=await readJson(request);
  const albumId=String(body.albumId||"").trim();
  const cursor=String(body.cursor||"");
  const album=await env.DB.prepare("SELECT id FROM family_memory_albums WHERE id=? AND family_id=?").bind(albumId,session.family_id).first();
  if(!album)return json({error:"Album not found."},404);
  await ensureAlbumHashIndex(env);
  const token=await getDriveAccessToken(env,session.family_id,albumId);
  const rows=(await env.DB.prepare("SELECT id,drive_file_id FROM family_media WHERE family_id=? AND album_id=? AND moderation_status='approved' AND drive_file_id IS NOT NULL AND id>? ORDER BY id LIMIT 11").bind(session.family_id,albumId,cursor).all()).results||[];
  let indexed=0,duplicates=0,failed=0,skipped=0,nextCursor=cursor;
  const errors=[],duplicatePairs=[];
  for(const row of rows.slice(0,10)){
    try {
      const response=await googleApi(env,session.family_id,token,"/files/"+encodeURIComponent(row.drive_file_id)+"?fields=id,trashed,sha256Checksum");
      if(!response.ok)throw Error("Drive HTTP "+response.status);
      const metadata=await response.json();
      const hash=String(metadata.sha256Checksum||"").toLowerCase();
      if(metadata.trashed||!/^[a-f0-9]{64}$/.test(hash)){skipped++;errors.push({mediaId:row.id,reason:"Checksum unavailable or file trashed"});}
      else {
        await env.DB.batch([
          env.DB.prepare("DELETE FROM album_upload_hashes WHERE family_id=? AND album_id=? AND sha256=? AND NOT EXISTS (SELECT 1 FROM family_media m WHERE m.id=album_upload_hashes.media_id AND m.family_id=album_upload_hashes.family_id AND m.album_id=album_upload_hashes.album_id)").bind(session.family_id,albumId,hash),
          env.DB.prepare("INSERT OR IGNORE INTO album_upload_hashes(family_id,album_id,sha256,media_id) SELECT family_id,album_id,?,id FROM family_media WHERE id=? AND family_id=? AND album_id=? AND moderation_status='approved'").bind(hash,row.id,session.family_id,albumId)
        ]);
        const winner=await albumHashExisting(env,session.family_id,albumId,hash);
        if(winner?.id===row.id)indexed++;else if(winner){duplicates++;duplicatePairs.push({mediaId:row.id,keepId:winner.id});}else skipped++;
      }
    }catch(error){failed++;errors.push({mediaId:row.id,reason:"Checksum indexing failed"});}
    nextCursor=row.id;
  }
  return json({ok:true,indexed,duplicates,failed,skipped,errors,duplicatePairs,nextCursor:rows.length>10?nextCursor:null,done:rows.length<=10});
}
async function albumHashExisting(env, familyId, albumId, hash) {
  return env.DB.prepare("SELECT m.id FROM album_upload_hashes h JOIN family_media m ON m.id=h.media_id AND m.family_id=h.family_id AND m.album_id=h.album_id WHERE h.family_id=? AND h.album_id=? AND h.sha256=? AND m.moderation_status='approved'").bind(familyId,albumId,hash).first();
}
async function handleMemoryUpload(request, env, session, ctx) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.TOKEN_ENCRYPTION_KEY) {
    return json({ error: "Google Drive is not configured yet. Upload is disabled." }, 503);
  }
  const form = await request.formData();
  const batchId=uploadBatchId(form.get("uploadBatchId"));
  const file = form.get("file");
  const albumName = String(form.get("albumName") || "Everyday moments").trim();
  const caption = String(form.get("caption") || "").trim().slice(0, 500) || null;
  const thumbnail = form.get("thumbnail");
  const viewerImage = form.get("viewerImage");
  if (!(file instanceof File) || !file.size || file.size > 16 * 1024 * 1024) {
    return json({ error: "The fallback uploader accepts files up to 16 MB. Larger files use the direct resumable Drive uploader." }, 400);
  }
  const mimeType = normalizedMemoryMimeType(file.type, file.name);
  const mediaType = mimeType.startsWith("image/") ? "image" : mimeType.startsWith("video/") ? "video" : "";
  if (!mediaType) {
    return json({ error: "Choose a supported photo or video file." }, 400);
  }
  const target=await driveUploadTarget(env,session.family_id,albumName.slice(0,80)||"Everyday moments",file.size);if(target.error)return target.error;
  const {token:accessToken,connection,accountId}=target;
  const album = await findOrCreateAlbumFolder(env, accessToken, session.family_id, connection.root_folder_id, albumName,accountId,session.user_id);
  if(!await env.DB.prepare("SELECT id FROM family_memory_albums WHERE id=? AND family_id=? AND deletion_state='active'").bind(album.albumId,session.family_id).first())return json({error:"Album is being deleted."},409);
  if((await driveAccountForAlbum(env,session.family_id,album.albumId))!==accountId)return json({error:"Album storage changed. Please retry the upload."},409);
  const sourceBytes = new Uint8Array(await file.arrayBuffer());
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", sourceBytes)), b => b.toString(16).padStart(2,"0")).join("");
  await ensureAlbumHashIndex(env);
  const duplicate = await albumHashExisting(env,session.family_id,album.albumId,hash);
  if (duplicate) return json({ok:true,mediaId:duplicate.id,duplicate:true,visibleInGallery:true});
  let moderationStatus = "manual_review";
  let moderationReason = "Automated video moderation is unavailable; Owner review is required.";
  if (mediaType === "image") {
    if (await uatModerationSkipped(env, session.family_id)) {
      moderationStatus = "approved";
      moderationReason = "UAT family moderation skipped (Advanced Sharing enabled).";
    } else {
      if (!env.OPENAI_API_KEY) return json({error:"OpenAI moderation is not configured; the file remains unpublished."},503);
      const decision = await moderateImageOpenAI(env.OPENAI_API_KEY,"data:"+mimeType+";base64,"+bytesToBase64(sourceBytes),fetch,moderationPolicyOptions(env));
      if (decision.status === "unavailable") return json({error:"Automated moderation is unavailable; the file remains unpublished."},503);
      if (decision.status === "blocked") return json({error:"This image cannot be uploaded.",moderationStatus:"rejected"},422);
      moderationStatus = decision.status === "approved" ? "approved" : "manual_review";
      moderationReason = decision.status === "approved" ? "OpenAI moderation passed; family-safe content." : "OpenAI moderation requires Owner review.";
    }
  }
  const originalUpload = async () => {
    const uploadForm = new FormData();
    uploadForm.append("metadata", new Blob([JSON.stringify({
      name: String(file.name || "family-memory").slice(0, 180),
      mimeType,
      parents: [album.folderId],
      appProperties:{joyfulnestUploadSession:reservationId}
    })], { type: "application/json" }));
    uploadForm.append("file", file, String(file.name || "family-memory"));
    const response = await budgetedDriveFetch(env,session.family_id,"https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,videoMediaMetadata,imageMediaMetadata(time,location)", {
      method: "POST",
      headers: { Authorization: "Bearer " + accessToken },
      body: uploadForm
    });
    const data = await response.json();
    if (!response.ok || !data.id) throw new Error("Google Drive could not save this file.");
    return data;
  };
  // Reserve the album before the external Drive write. The same pending-session
  // guard used by resumable uploads prevents a concurrent album deletion.
  const reservationId=crypto.randomUUID(), reservedAt=new Date().toISOString();
  const reservation=await env.DB.prepare("INSERT INTO memory_upload_sessions (id,family_id,user_id,album_id,drive_folder_id,upload_url_encrypted,file_name,mime_type,file_size,caption,status,expires_at,created_at,updated_at) SELECT ?,family_id,?,id,?,?,?,?,?,?,'pending',?,?,? FROM family_memory_albums WHERE id=? AND family_id=? AND deletion_state='active'").bind(reservationId,session.user_id,album.folderId,"legacy-multipart",String(file.name||"family-memory"),mimeType,file.size,caption,new Date(Date.now()+86400000).toISOString(),reservedAt,reservedAt,album.albumId,session.family_id).run();
  if(!reservation.meta?.changes)return json({error:"Album is being deleted."},409);
  try {
  const uploaded=await originalUpload();
  const thumbnailDriveFileId=null,viewerDriveFileId=null;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM album_upload_hashes WHERE family_id=? AND album_id=? AND sha256=? AND NOT EXISTS (SELECT 1 FROM family_media m WHERE m.id=album_upload_hashes.media_id AND m.family_id=album_upload_hashes.family_id AND m.album_id=album_upload_hashes.album_id)").bind(session.family_id,album.albumId,hash),
    env.DB.prepare("INSERT INTO album_upload_hashes (family_id,album_id,sha256,media_id) VALUES (?,?,?,?)").bind(session.family_id,album.albumId,hash,id),
    env.DB.prepare(`
    INSERT INTO family_media
      (id, family_id, uploaded_by, drive_file_id, thumbnail_drive_file_id, viewer_drive_file_id, album_id, file_name, caption, story, mime_type, media_type,
       moderation_status, moderation_reason, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(id, session.family_id, session.user_id, uploaded.id, thumbnailDriveFileId, viewerDriveFileId, album.albumId,
    uploaded.name || file.name || "Family memory", caption, String(form.get("story") || "").trim().slice(0, 5000) || null, mimeType, mediaType, moderationStatus, moderationReason, now, now),
    memoryUploadEvent(env.DB,{familyId:session.family_id,actorId:session.user_id,albumId:album.albumId,mediaId:id,batchId,now})
  ]);
  } catch (error) {
    const winner = await albumHashExisting(env,session.family_id,album.albumId,hash);
    if (!winner) throw error;
    await Promise.allSettled([uploaded.id,thumbnailDriveFileId,viewerDriveFileId].filter(Boolean).map(fileId => googleApi(env,session.family_id,accessToken,"/files/"+encodeURIComponent(fileId),{method:"DELETE"})));
    return json({ok:true,mediaId:winner.id,duplicate:true,visibleInGallery:true});
  }
  const avoided=[...(thumbnail instanceof File&&thumbnail.size>0&&thumbnail.size<=700*1024&&["image/jpeg","image/webp"].includes(thumbnail.type)?["drive:avoided-thumbnail-upload"]:[]),...(viewerImage instanceof File&&viewerImage.size>0&&viewerImage.size<=1024*1024&&viewerImage.type==="image/jpeg"?["drive:avoided-viewer-upload"]:[])];if(avoided.length)await countKpis(env,avoided);
  if(photoPilotEnabled(env)){await Promise.allSettled([savePilotPhoto(env,session.family_id,id,"thumbnail",thumbnail,uploaded.id),savePilotPhoto(env,session.family_id,id,"viewer",viewerImage,uploaded.id)]);}
  if(mediaType==="image")try{await importDriveMetadata(env,session,{id,photo_date:null},mergeClientCaptureMetadata(uploaded.imageMediaMetadata,form),{allowLocation:await memoryIntelligenceEnabled(env,session.family_id)});}catch(error){console.warn("Optional capture metadata unavailable",{name:error?.name});}
  await markMemoryAlbumNeedsBinding(env, session.family_id, album.albumId, "New photos or videos were added");
  await clearFamilyMemoryListCaches(request, session.family_id);
  if(!batchId)ctx.waitUntil(dispatchEvents(env.DB,20,(ids,signals)=>notifyDeliveredEvents(env,ids,signals)).catch(()=>console.warn("Memory event dispatch deferred")));
  return json({
    ok: true,
    mediaId: id,
    fileName: uploaded.name || file.name,
    moderationStatus,
    visibleInGallery: moderationStatus === "approved"
  }, 201);
  } finally {
   // A failed or interrupted external write remains recoverable by its session marker.
   // Completed media can be reconciled by the existing recovery worker.
   await env.DB.prepare("UPDATE memory_upload_sessions SET status='complete',media_id=(SELECT media_id FROM album_upload_hashes WHERE family_id=? AND album_id=? AND sha256=?),updated_at=? WHERE id=? AND status='pending' AND EXISTS (SELECT 1 FROM album_upload_hashes h JOIN family_media m ON m.id=h.media_id AND m.family_id=h.family_id WHERE h.family_id=? AND h.album_id=? AND h.sha256=? AND m.moderation_status='approved')").bind(session.family_id,album.albumId,hash,new Date().toISOString(),reservationId,session.family_id,album.albumId,hash).run();
  }
}

// Stage only: same moderation criteria as the existing Memory workflow.
function moderationPolicyOptions(env){return {policyMode:env.MODERATION_POLICY_MODE,minConfidence:env.UAT_CONFIDENCE_THRESHOLD,minSafeProbability:env.UAT_SAFE_PROBABILITY_THRESHOLD};}
async function approveHubDevicePhoto(env,bytes,mime="image/webp",familyId=null){
 if(familyId&&await uatModerationSkipped(env,familyId))return {approved:true,status:"approved",reason:null};
 if(!env.OPENAI_API_KEY)return {approved:false,status:"unavailable",reason:"moderation-unavailable"};
 try{
  const dataUrl="data:"+mime+";base64,"+bytesToBase64(bytes);
  return await moderateImageOpenAI(env.OPENAI_API_KEY,dataUrl,fetch,moderationPolicyOptions(env));
 }catch{return {approved:false,status:"unavailable",reason:"moderation-unavailable"};}
}

async function handleModerateMemory(request, env, session, mediaId) {
  const media = await env.DB.prepare(`
    SELECT id, album_id, drive_file_id, file_name, mime_type, media_type, moderation_status
    FROM family_media WHERE id = ? AND family_id = ?
  `).bind(mediaId, session.family_id).first();
  if (!media) return json({ error: "Memory not found." }, 404);
  if (media.moderation_status === "approved" || media.moderation_status === "rejected" || media.moderation_status === "blocked") {
    return json({ error: "This memory has already been reviewed.", moderationStatus: media.moderation_status }, 409);
  }
  if (media.media_type === "video") {
    const reason = "OpenAI Moderation does not accept video; Owner review is required.";
    await env.DB.prepare("UPDATE family_media SET moderation_status='manual_review', moderation_reason=?, updated_at=? WHERE id=? AND family_id=? AND moderation_status NOT IN ('approved','rejected','blocked')")
      .bind(reason, new Date().toISOString(), mediaId, session.family_id).run();
    return json({ok:true,mediaId,moderationStatus:"manual_review",visibleInGallery:false,reason},202);
  }
  if (media.media_type === "image" && await uatModerationSkipped(env, session.family_id)) {
    const reason = "UAT family moderation skipped (Advanced Sharing enabled).";
    await env.DB.prepare("UPDATE family_media SET moderation_status='approved', moderation_reason=?, updated_at=? WHERE id=? AND family_id=?")
      .bind(reason, new Date().toISOString(), mediaId, session.family_id).run();
    return json({ ok: true, mediaId, moderationStatus: "approved", visibleInGallery: true });
  }
  if (!env.OPENAI_API_KEY || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.TOKEN_ENCRYPTION_KEY) {
    return json({ error: "OpenAI moderation or Google Drive is not configured. The file remains hidden.", moderationStatus: media.moderation_status }, 503);
  }
  try {
    const accessToken = await getDriveAccessToken(env, session.family_id,media.album_id);
    const metadataResponse = await budgetedDriveFetch(env,session.family_id,"https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(media.drive_file_id) + "?fields=id,name,mimeType,size", {
      headers: { Authorization: "Bearer " + accessToken }
    });
    if (!metadataResponse.ok) throw new Error("Could not read the file from the connected Drive.");
    const metadata = await metadataResponse.json();
    const maxBytes = media.media_type === "image" ? 4 * 1024 * 1024 : 16 * 1024 * 1024;
    if (Number(metadata.size || 0) > maxBytes) {
      await env.DB.prepare("UPDATE family_media SET moderation_status = 'manual_review', moderation_reason = ?, updated_at = ? WHERE id = ? AND family_id = ?")
        .bind("File exceeds the automated moderation size limit.", new Date().toISOString(), mediaId, session.family_id).run();
      return json({ ok: true, moderationStatus: "manual_review", reason: "File exceeds automated moderation size limit." }, 202);
    }
    const downloadResponse = await budgetedDriveFetch(env,session.family_id,"https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(media.drive_file_id) + "?alt=media", {
      headers: { Authorization: "Bearer " + accessToken }
    });
    if (!downloadResponse.ok) throw new Error("Could not download the file for moderation.");
    const buffer = await downloadResponse.arrayBuffer();
    if (buffer.byteLength > maxBytes) throw new Error("File exceeds the moderation size limit.");
    // OpenAI Moderation accepts images, not video; keep videos hidden for owner review.
    let status = "manual_review";
    let reason = "Automated video moderation is unavailable; Owner review is required.";
    if (media.media_type === "image") {
      const dataUrl = "data:" + media.mime_type + ";base64," + bytesToBase64(new Uint8Array(buffer));
      const decision = await moderateImageOpenAI(env.OPENAI_API_KEY, dataUrl, fetch, moderationPolicyOptions(env));
      if (decision.status === "unavailable") throw new Error("OpenAI moderation could not complete.");
      status = decision.status === "approved" ? "approved" : decision.status === "blocked" ? "rejected" : "manual_review";
      reason = decision.status === "approved" ? "OpenAI moderation passed; family-safe content." :
        decision.status === "blocked" ? "OpenAI moderation flagged disallowed content." : "OpenAI moderation requires Owner review.";
    }
    await env.DB.prepare("UPDATE family_media SET moderation_status = ?, moderation_reason = ?, updated_at = ? WHERE id = ? AND family_id = ?")
      .bind(status, reason, new Date().toISOString(), mediaId, session.family_id).run();
    return json({ ok: true, mediaId, moderationStatus: status, visibleInGallery: status === "approved" });
  } catch (error) {
    console.error("Family Safe moderation failed", { errorName: error?.name || "Error", message: error?.message || String(error) });
    await env.DB.prepare("UPDATE family_media SET moderation_status = 'manual_review', moderation_reason = ?, updated_at = ? WHERE id = ? AND family_id = ?")
      .bind("Automated moderation could not complete; Owner review is required.", new Date().toISOString(), mediaId, session.family_id).run();
    return json({ error: "Automated moderation could not complete. The file remains hidden for Owner review.", moderationStatus: "manual_review" }, 202);
  }
}


// Backfill endpoints accept previews only into the disposable cache, never into Drive.
async function handleSaveMemoryThumbnail(request,env,session,mediaId){
  const form=await request.formData(),thumbnail=form.get("thumbnail");
  if(!(thumbnail instanceof File)||!thumbnail.size||thumbnail.size>700*1024||!["image/jpeg","image/webp"].includes(thumbnail.type))return json({error:"A JPEG or WebP thumbnail up to 700 KB is required."},400);
  const media=await env.DB.prepare("SELECT drive_file_id,thumbnail_drive_file_id FROM family_media WHERE id=? AND family_id=? AND moderation_status='approved' AND media_type='video'").bind(mediaId,session.family_id).first();
  if(!media)return json({error:"Video not found."},404);
  if(media.thumbnail_drive_file_id)return json({ok:true,thumbnailDriveFileId:media.thumbnail_drive_file_id,existing:true});
  const cached=await savePilotPhoto(env,session.family_id,mediaId,"thumbnail",thumbnail,media.drive_file_id).catch(()=>false);
  return json({ok:true,cached,cacheOnly:true});
}
async function handleSaveMemoryViewerImage(request,env,session,mediaId){
  const form=await request.formData(),viewer=form.get("viewerImage");
  if(!(viewer instanceof File)||!viewer.size||viewer.size>1024*1024||viewer.type!=="image/jpeg")return json({error:"A JPEG viewer image up to 1 MB is required."},400);
  const media=await env.DB.prepare("SELECT drive_file_id,viewer_drive_file_id FROM family_media WHERE id=? AND family_id=? AND moderation_status='approved' AND media_type='image'").bind(mediaId,session.family_id).first();
  if(!media)return json({error:"Photo not found."},404);
  const url="/api/memories/"+encodeURIComponent(mediaId)+"/viewer";
  if(media.viewer_drive_file_id)return json({ok:true,viewerUrl:url,existing:true});
  const cached=await savePilotPhoto(env,session.family_id,mediaId,"viewer",viewer,media.drive_file_id).catch(()=>false);
  return json({ok:true,cached,cacheOnly:true,viewerUrl:url});
}

const originalStatusCache=new Map();
async function handleOriginalStatus(env,session,mediaId){
  if(session.role==="guest")return json({error:"Unauthorized."},403);
  const media=await env.DB.prepare("SELECT album_id,drive_file_id FROM family_media WHERE id=? AND family_id=? AND moderation_status='approved'").bind(mediaId,session.family_id).first();
  if(!media)return json({error:"Memory not found."},404);
  const key=session.family_id+":"+mediaId;
  const cached=originalStatusCache.get(key);
  if(cached&&Date.now()-cached.at<60000)return json({status:cached.status},200,{"Cache-Control":"no-store"});
  let status="temporarily_unavailable";
  if(!media.drive_file_id)status="original_unavailable";
  else try{
    const token=await getDriveAccessToken(env,session.family_id,media.album_id);
    const response=await googleApi(env,session.family_id,token,"/files/"+encodeURIComponent(media.drive_file_id)+"?fields=id,trashed",{},"original-status");
    if(response.ok){const file=await response.json();if(file.id)status=file.trashed?"trashed":"available";}
    else if(response.status===404||response.status===410)status="original_unavailable";
    else if(response.status===401)status="reconnect_required";
    else if(response.status===403)status="access_unavailable";
  }catch(error){if(error?.code==="drive_reconnect_required")status="reconnect_required";}
  if(originalStatusCache.size>=300)originalStatusCache.delete(originalStatusCache.keys().next().value);
  originalStatusCache.set(key,{at:Date.now(),status});
  return json({status},200,{"Cache-Control":"no-store"});
}
async function handleAlbumAudience(request,env,session,albumId){
 if(!session||!["owner","family_admin"].includes(session.role))return json({error:"Owner or Admin required."},403);
 const f=session.family_id,k="album.audience."+albumId,db=env.DB;
 if(!await db.prepare("SELECT id FROM family_memory_albums WHERE id=? AND family_id=?").bind(albumId,f).first())return json({error:"Album not found."},404);
 if(request.method==="GET"){const row=await db.prepare("SELECT value_json FROM app_settings WHERE key=? AND family_id=? AND scope='family'").bind(k,f).first();return json({audience:row?.value_json==="true"?"guests":"family"})}
 if(request.method!=="PATCH")return json({error:"Method not allowed."},405);const b=await readJson(request);if(!["family","guests"].includes(b?.audience))return json({error:"Invalid audience."},400);
 await db.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_by,updated_at) VALUES(?,?,'family',?,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_by=excluded.updated_by,updated_at=excluded.updated_at WHERE family_id=excluded.family_id AND scope='family'").bind(k,b.audience==="guests"?"true":"false",f,session.user_id,new Date().toISOString()).run();return json({ok:true,audience:b.audience});
}
async function handleGuestMemories(request,env,session,mediaId){
 if(!session||session.role!=="guest")return json({error:"Shared memory access restricted."},403);
 const db=env.DB,f=session.family_id;
 const base=" FROM family_media m JOIN family_memory_albums a ON a.id=m.album_id AND a.family_id=m.family_id JOIN app_settings s ON s.key='album.audience.'||a.id AND s.family_id=a.family_id AND s.scope='family' AND s.value_json='true' WHERE m.family_id=? AND m.moderation_status='approved'";
 if(mediaId){const row=await db.prepare("SELECT m.id"+base+" AND m.id=?").bind(f,mediaId).first();if(!row)return json({error:"Memory not found."},404);const r=await handleServeApprovedMemory(request,env,session,mediaId,false,async fresh=>fresh.role==="guest"&&!!await db.prepare("SELECT m.id"+base+" AND m.id=?").bind(f,mediaId).first());const h=new Headers(r.headers);h.set("Cache-Control","private, no-store");return new Response(r.body,{status:r.status,headers:h})}
 const offset=Number(new URL(request.url).searchParams.get("offset")||0);if(!Number.isSafeInteger(offset)||offset<0)return json({error:"Invalid offset."},400);
 const params=new URL(request.url).searchParams,albumId=params.get("albumId");
 if(albumId){const allowed=await db.prepare("SELECT a.id FROM family_memory_albums a JOIN app_settings s ON s.key='album.audience.'||a.id AND s.family_id=a.family_id AND s.scope='family' AND s.value_json='true' WHERE a.family_id=? AND a.id=?").bind(f,albumId).first();if(!allowed)return json({error:"Album not found."},404);}
 if(params.get("albums")==="1"){
  const rows=await db.prepare("SELECT a.id,a.name,a.moment_date AS momentDate,a.about_notes AS aboutNotes,COUNT(m.id) AS count,MIN(CASE WHEN m.media_type='image' THEN m.id END) AS coverId FROM family_memory_albums a JOIN app_settings s ON s.key='album.audience.'||a.id AND s.family_id=a.family_id AND s.scope='family' AND s.value_json='true' LEFT JOIN family_media m ON m.album_id=a.id AND m.family_id=a.family_id AND m.moderation_status='approved' WHERE a.family_id=? GROUP BY a.id ORDER BY a.created_at DESC,a.id LIMIT 51 OFFSET ?").bind(f,offset).all();
  const items=rows.results||[];return json({albums:items.slice(0,50),hasMore:items.length>50});
 }
 const rows=await db.prepare("SELECT m.id,m.caption,m.media_type AS mediaType,a.name AS albumName"+base+(albumId?" AND a.id=?":"")+" ORDER BY m.created_at DESC,m.id LIMIT 51 OFFSET ?").bind(f,...(albumId?[albumId]:[]),offset).all();const items=rows.results||[];return json({memories:items.slice(0,50),hasMore:items.length>50});
}
async function serveApprovedDriveVideo(request,env,session,mediaId,media,approvedOnly,revalidateScope=null){
  return serveDriveVideo({request,media,fetchDrive:async range=>{
    const token=await getDriveAccessToken(env,session.family_id,media.album_id);
    const headers={Authorization:"Bearer "+token,"Accept-Encoding":"identity"};if(range)headers.Range=range;
    return budgetedDriveFetch(env,session.family_id,"https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(media.drive_file_id)+"?alt=media",{headers,redirect:"error"},'media-video');
  },revalidate:async()=>{
    const fresh=await loadSession(request,env);
    if(!fresh||fresh.family_id!==session.family_id||fresh.user_id!==session.user_id||fresh.role!==session.role||fresh.session_id!==session.session_id)return false;
    if(fresh.role==="guest"&&!revalidateScope||revalidateScope&&await revalidateScope(fresh)!==true)return false;
    const row=await env.DB.prepare("SELECT album_id,drive_file_id,mime_type,moderation_status,media_type FROM family_media WHERE id=? AND family_id=?").bind(mediaId,fresh.family_id).first();
    const allowed=row?.moderation_status==="approved"||!approvedOnly&&fresh.role==="owner"&&["pending_review","manual_review"].includes(row?.moderation_status);
    return !!allowed&&row.media_type==="video"&&row.drive_file_id===media.drive_file_id&&row.album_id===media.album_id&&row.mime_type===media.mime_type;
  }});
}
async function handleServeApprovedMemory(request, env, session, mediaId, approvedOnly=false,revalidateScope=null) {
  const media = await env.DB.prepare("SELECT album_id, drive_file_id, mime_type, file_name, moderation_status, media_type FROM family_media WHERE id = ? AND family_id = ?")
    .bind(mediaId, session.family_id).first();
  const canPreviewPending = !approvedOnly && session.role === "owner" && ["pending_review", "manual_review"].includes(media?.moderation_status);
  if (!media || (media.moderation_status !== "approved" && !canPreviewPending)) {
    return json({ error: "Memory not found or not available." }, 404);
  }
  // Videos use Drive only: no original Edge or R2 cache, no full-file buffer.
  if(media.media_type==="video"||String(media.mime_type).startsWith("video/"))return serveApprovedDriveVideo(request,env,session,mediaId,media,approvedOnly,revalidateScope);
  const cached = await readFamilyMediaCache(request, session.family_id, mediaId, "content");
  await countKpis(env,[cached&&media.moderation_status==='approved'?'edge:original-hit':'edge:original-miss']);
  if (cached && media.moderation_status === "approved") {
    const headers = new Headers(cached.headers); headers.set("Cache-Control", "private, no-store");
    return new Response(cached.body, { status: cached.status, headers });
  }
  const accessToken = await getDriveAccessToken(env, session.family_id,media.album_id);
  const response = await budgetedDriveFetch(env,session.family_id,"https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(media.drive_file_id) + "?alt=media", {
    headers: { Authorization: "Bearer " + accessToken }
  },'media-original');
  if (!response.ok) {console.warn("Memory original upstream failure",{mediaId,status:response.status});return json({error:"The private media file could not be loaded.",upstreamStatus:response.status},response.status===429?429:502,response.status===429?{"Retry-After":response.headers.get("Retry-After")||"60"}:{});}
  const result = new Response(response.body, {
    status: 200,
    headers: {
      "Content-Type": media.mime_type,
      "Content-Disposition": "inline; filename*=UTF-8''" + encodeURIComponent(media.file_name),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin"
    }
  });
  if (media.moderation_status === "approved") await writeFamilyMediaCache(request, session.family_id, mediaId, "content", result);
  return result;
}


async function handleUpdateMemory(request, env, session, mediaId) {
  const body = await readJson(request);
  const media = await env.DB.prepare("SELECT id, drive_file_id, thumbnail_drive_file_id, viewer_drive_file_id, album_id, caption, story, photo_date FROM family_media WHERE id = ? AND family_id = ? AND moderation_status = 'approved'")
    .bind(mediaId, session.family_id).first();
  if (!media) return json({ error: "Memory not found." }, 404);
  if(body.albumId&&body.albumId!==media.album_id){
    const dest=await env.DB.prepare("SELECT id,drive_account_id FROM family_memory_albums WHERE family_id=? AND id=?").bind(session.family_id,String(body.albumId)).first();
    if(!dest)return json({error:"Destination album not found."},404);
    if((dest.drive_account_id||null)!==await driveAccountForAlbum(env,session.family_id,media.album_id))return json({error:"Cross-Drive moves are not supported. Your original photo remains safe."},409);
  }
  if (Object.prototype.hasOwnProperty.call(body,"photoTime")&&body.photoTime&&(!validTime(body.photoTime)||!(Object.prototype.hasOwnProperty.call(body,"photoDate")?body.photoDate:media.photo_date)))return json({error:"Choose a valid capture date and time."},400);
  const now = new Date().toISOString();
  let contentChanged = false;
  let nextAlbumId = media.album_id;
  let locationResult=null;
  if (Object.prototype.hasOwnProperty.call(body, "caption")) {
    const caption = String(body.caption || "").trim().slice(0, 500) || null;
    if (caption !== (media.caption || null)) {
      await env.DB.prepare("UPDATE family_media SET caption = ?, updated_at = ? WHERE id = ? AND family_id = ?")
        .bind(caption, now, mediaId, session.family_id).run();
      contentChanged = true;
    }
  }
  if (Object.prototype.hasOwnProperty.call(body, "story")) {
    const story = String(body.story || "").trim().slice(0, 5000) || null;
    if (story !== (media.story || null)) {
      await env.DB.prepare("UPDATE family_media SET story = ?, updated_at = ? WHERE id = ? AND family_id = ?").bind(story, now, mediaId, session.family_id).run();
      contentChanged = true;
    }
  }
  if (Object.prototype.hasOwnProperty.call(body, "photoDate")) {
    const photoDate = body.photoDate ? String(body.photoDate).trim() : null;
    if (photoDate && !isValidMemoryDate(photoDate)) {
      return json({ error: "Photo date must be a valid calendar date." }, 400);
    }
    if (photoDate !== (media.photo_date || null)) {
      await env.DB.prepare("UPDATE family_media SET photo_date = ?, updated_at = ? WHERE id = ? AND family_id = ?")
        .bind(photoDate, now, mediaId, session.family_id).run();
      contentChanged = true;
    }
  }
  if (Object.prototype.hasOwnProperty.call(body, "albumId")) {
    const albumId = body.albumId === null || body.albumId === "" ? null : String(body.albumId);
    if (!albumId) return json({ error: "Choose a destination album." }, 400);
    const destination = await env.DB.prepare("SELECT id, drive_folder_id FROM family_memory_albums WHERE id = ? AND family_id = ?")
      .bind(albumId, session.family_id).first();
    if (!destination) return json({ error: "Destination album not found." }, 404);
    if (albumId !== media.album_id) {
      const sourceAccount=await driveAccountForAlbum(env,session.family_id,media.album_id),destinationAccount=await driveAccountForAlbum(env,session.family_id,albumId);
      if(sourceAccount!==destinationAccount)return json({error:"These albums are stored in different Drive accounts. Cross-Drive moves are not supported."},409);
      const token = await getDriveAccessToken(env, session.family_id,media.album_id);
      for (const fileId of [media.drive_file_id, media.thumbnail_drive_file_id, media.viewer_drive_file_id].filter(Boolean)) {
        const metaResponse = await googleApi(env,session.family_id,token, "/files/" + encodeURIComponent(fileId) + "?fields=id,parents");
        const meta = await metaResponse.json();
        if (!metaResponse.ok) throw new Error("Could not read Drive file location.");
        const oldParents = (meta.parents || []).join(",");
        const moveResponse = await googleApi(env,session.family_id,token, "/files/" + encodeURIComponent(fileId) + "?addParents=" + encodeURIComponent(destination.drive_folder_id) + (oldParents ? "&removeParents=" + encodeURIComponent(oldParents) : ""), { method: "PATCH" });
        if (!moveResponse.ok) throw new Error("Could not move media into the selected Drive album.");
      }
      await env.DB.prepare("UPDATE family_media SET album_id = ?, updated_at = ? WHERE id = ? AND family_id = ?")
        .bind(albumId, now, mediaId, session.family_id).run();
      nextAlbumId = albumId;
      contentChanged = true;
    }
  }
  if(["photoDate","photoTime","photoLocation","locationHidden"].some(key=>Object.prototype.hasOwnProperty.call(body,key))){
    const details=await readMemoryMetadata(env,session.family_id,"photo",mediaId);
    if(Object.prototype.hasOwnProperty.call(body,"photoDate")){details.manualDate=true;if(body.photoDate!==media.photo_date&&!Object.prototype.hasOwnProperty.call(body,"photoTime"))delete details.photoTime;}
    if(Object.prototype.hasOwnProperty.call(body,"photoTime")){details.photoTime=body.photoTime||null;details.manualDate=true;}
    if(Object.prototype.hasOwnProperty.call(body,"photoLocation"))setManualPhotoLocation(details,body.photoLocation);
    if(Object.prototype.hasOwnProperty.call(body,"locationHidden"))details.locationHidden=body.locationHidden===true;
    // Clearing a custom name restores automatic GPS lookup, instead of permanently locking an empty value.
    if(Object.prototype.hasOwnProperty.call(body,"photoLocation")&&!details.photoLocation&&!details.locationHidden)try{await resolvePhotoPlace(env,session.family_id,details);}catch{/* Manual edits still save when lookup is unavailable. */}
    await writeMemoryMetadata(env,session.family_id,"photo",mediaId,details);locationResult=publicMemoryLocation(details);contentChanged=true;
  }
  const affectedAlbums = contentChanged ? [...new Set([media.album_id, nextAlbumId].filter(Boolean))] : [];
  if (contentChanged) {
    await Promise.all([
      ...affectedAlbums.map(id => markMemoryAlbumNeedsBinding(env, session.family_id, id, "Photo details or album membership changed")),
      clearFamilyMediaCache(request, session.family_id, mediaId),
      clearFamilyMemoryListCaches(request, session.family_id)
    ]);
  }
  return json({ ok: true, ...(locationResult?{location:locationResult}:{}) });
}
function isValidMemoryDate(value) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function normalizeMemoryBookStyle(value) {
  const style = String(value || "automatic").trim().toLowerCase();
  return ["automatic", "classic", "scrapbook", "editorial", "botanical"].includes(style) ? style : "";
}
const MEMORY_BOOK_DEFAULT_FONT = "MasterpieceUniRound--MasterpieceUniRound";
const MEMORY_BOOK_LAYOUT_VALUES = new Set(["single", "two-horizontal", "two-vertical", "three-feature-left", "three-feature-top"]);
function normalizeMemoryBookConfig(value) {
  let input = value && typeof value === "object" ? value : {};
  if (typeof value === "string") { try { input = JSON.parse(value) || {}; } catch (_) { input = {}; } }
  const rawFont = String(input.font || MEMORY_BOOK_DEFAULT_FONT).trim();
  const font = /^[A-Za-z0-9_-]{1,100}$/.test(rawFont) ? rawFont : MEMORY_BOOK_DEFAULT_FONT;
  const coverThemeValue = String(input.coverTheme || input.coverStyle || "heirloom");
  const coverTheme = ["heirloom", "scrapbook", "editorial", "botanical"].includes(coverThemeValue) ? coverThemeValue : "heirloom";
  const coverStyle = coverTheme; // Backward-compatible alias for existing album settings.
  const coverFormatValue = String(input.coverFormat || "classic-frame");
  const coverFormat = ["classic-frame", "photo-led", "editorial-minimal"].includes(coverFormatValue) ? coverFormatValue : "classic-frame";
  const paperTextureValue = String(input.paperTexture || "paper-fiber");
  const paperTexture = ["paper-fiber", "canson-charcoal", "kraft-atelier", "golden-parchment", "snow-cotton"].includes(paperTextureValue) ? paperTextureValue : "paper-fiber";
  const stickyTextureValue = String(input.stickyTexture || "paper-fiber");
  const stickyTexture = ["paper-fiber", "canson-charcoal", "kraft-atelier", "golden-parchment", "snow-cotton"].includes(stickyTextureValue) ? stickyTextureValue : "paper-fiber";
  const photoOrder = Array.isArray(input.photoOrder)
    ? [...new Set(input.photoOrder.map(id => String(id || "").trim()).filter(id => id && id.length <= 160))].slice(0, 2000) : [];
  const pageLayouts = Array.isArray(input.pageLayouts)
    ? input.pageLayouts.map(layout => MEMORY_BOOK_LAYOUT_VALUES.has(String(layout)) ? String(layout) : "").slice(0, 2000) : [];
  return { font, coverStyle, coverTheme, coverFormat, paperTexture, stickyTexture, photoOrder, pageLayouts };
}
function memoryAlbumBookConfigKey(familyId, albumId) { return "memory_album_config:" + familyId + ":" + albumId; }
async function readMemoryAlbumBookConfig(env, familyId, albumId) {
  const row = await env.DB.prepare("SELECT value_json FROM app_settings WHERE key = ? AND family_id = ? AND scope = 'family'")
    .bind(memoryAlbumBookConfigKey(familyId, albumId), familyId).first();
  if (!row?.value_json) return normalizeMemoryBookConfig({});
  try { return normalizeMemoryBookConfig(JSON.parse(row.value_json)); } catch (_) { return normalizeMemoryBookConfig({}); }
}
async function writeMemoryAlbumBookConfig(env, familyId, albumId, value) {
  const config = normalizeMemoryBookConfig(value);
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO app_settings (key, value_json, scope, family_id, updated_at)
    VALUES (?, ?, 'family', ?, ?)
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, scope = 'family',
      family_id = excluded.family_id, updated_at = excluded.updated_at`)
    .bind(memoryAlbumBookConfigKey(familyId, albumId), JSON.stringify(config), familyId, now).run();
  return config;
}
function memoryBookLayoutPhotoCount(layout) {
  return layout === "two-horizontal" || layout === "two-vertical" ? 2
    : layout === "three-feature-left" || layout === "three-feature-top" ? 3 : 1;
}
function memoryBookDefaultPageLayout(style, index) {
  const layouts = {
    classic: ["single", "two-vertical", "three-feature-left"],
    scrapbook: ["three-feature-top", "two-horizontal", "single"],
    editorial: ["single", "two-horizontal", "three-feature-left"],
    botanical: ["two-vertical", "three-feature-top", "single"],
    automatic: ["single", "two-horizontal", "three-feature-left"]
  };
  const sequence = layouts[style] || layouts.automatic;
  return sequence[index % sequence.length];
}
function memoryAlbumPreparationKey(familyId, albumId) {
  return "memory_album_book:" + familyId + ":" + albumId;
}
async function readMemoryAlbumPreparation(env, familyId, albumId) {
  const row = await env.DB.prepare("SELECT value_json FROM app_settings WHERE key = ? AND family_id = ? AND scope = 'family'")
    .bind(memoryAlbumPreparationKey(familyId, albumId), familyId).first();
  if (!row?.value_json) return null;
  try { return JSON.parse(row.value_json); } catch (_) { return null; }
}
async function writeMemoryAlbumPreparation(env, familyId, albumId, value) {
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO app_settings (key, value_json, scope, family_id, updated_at)
    VALUES (?, ?, 'family', ?, ?)
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, scope = 'family',
      family_id = excluded.family_id, updated_at = excluded.updated_at`)
    .bind(memoryAlbumPreparationKey(familyId, albumId), JSON.stringify(value), familyId, now).run();
}
async function writeMemoryAlbumPreparationIfCurrent(env, familyId, albumId, expectedVersion, expectedStatus, expectedProcessedCount, value) {
  const now = new Date().toISOString();
  const result = await env.DB.prepare(`UPDATE app_settings
    SET value_json = ?, updated_at = ?
    WHERE key = ? AND family_id = ? AND scope = 'family'
      AND COALESCE(CAST(json_extract(value_json, '$.pendingVersion') AS INTEGER), 0) = ?
      AND COALESCE(json_extract(value_json, '$.status'), '') = ?
      AND COALESCE(CAST(json_extract(value_json, '$.processedCount') AS INTEGER), 0) = ?`)
    .bind(
      JSON.stringify(value),
      now,
      memoryAlbumPreparationKey(familyId, albumId),
      familyId,
      Number(expectedVersion),
      expectedStatus,
      Number(expectedProcessedCount) || 0
    ).run();
  return Number(result.meta?.changes || 0) === 1;
}
async function markMemoryAlbumNeedsBinding(env, familyId, albumId, reason = "Album content changed") {
  if (!albumId) return null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const previous = await readMemoryAlbumPreparation(env, familyId, albumId);
    const source = previous || {};
    const now = new Date().toISOString();
    const next = {
      status: source.activeManifest ? "needs_binding" : "not_bound",
      activeVersion: Number(source.activeVersion) || 0,
      activeManifest: source.activeManifest || null,
      pendingVersion: null,
      pendingManifest: null,
      workingPages: null,
      processedCount: 0,
      totalCount: 0,
      progress: 0,
      diff: null,
      dirtyAt: now,
      dirtyReason: String(reason || "Album content changed").slice(0, 180),
      updatedAt: now,
      error: null
    };
    if (!previous) {
      await writeMemoryAlbumPreparation(env, familyId, albumId, next);
      return next;
    }
    const saved = await writeMemoryAlbumPreparationIfCurrent(
      env,
      familyId,
      albumId,
      Number(source.pendingVersion) || 0,
      String(source.status || ""),
      Number(source.processedCount) || 0,
      next
    );
    if (saved) return next;
  }
  throw new Error("The album changed while saving its binding status. Please retry.");
}

async function beginMemoryAlbumPreparation(env, familyId, albumId) {
  const previous = await readMemoryAlbumPreparation(env, familyId, albumId) || {};
  const album = await env.DB.prepare("SELECT name, moment_date, about_notes, book_style FROM family_memory_albums WHERE id = ? AND family_id = ?")
    .bind(albumId, familyId).first();
  if (!album) throw new Error("Album not found.");
  const bookConfig = await readMemoryAlbumBookConfig(env, familyId, albumId);
  const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM family_media WHERE family_id = ? AND album_id = ? AND moderation_status = 'approved'")
    .bind(familyId, albumId).first();
  const totalCount = Math.max(0, Number(count?.total) || 0);
  const now = new Date().toISOString();
  const next = {
    status: "preparing",
    activeVersion: Number(previous.activeVersion) || 0,
    activeManifest: previous.activeManifest || null,
    pendingVersion: Math.max(Number(previous.activeVersion) || 0, Number(previous.pendingVersion) || 0) + 1,
    pendingManifest: null,
    workingPages: [],
    processedCount: 0,
    totalCount,
    progress: totalCount ? 0 : 100,
    changedPages: 0,
    reusedPages: 0,
    removedPages: 0,
    bookSignature: JSON.stringify({
      name: album.name || "",
      momentDate: album.moment_date || "",
      aboutNotes: album.about_notes || "",
      story: album.about_notes || "",
      style: album.book_style || "automatic",
      font: bookConfig.font,
      bookConfig
    }),
    startedAt: now,
    updatedAt: now,
    dirtyReason: previous.dirtyReason || "New album",
    error: null
  };
  await writeMemoryAlbumPreparation(env, familyId, albumId, next);
  return next;
}
function memoryBookLayoutHash(value) {
  const source = String(value || "");
  let hash = 2166136261;
  for (let index = 0; index < source.length; index++) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
async function handleReadMemoryAlbumV2Source(env, session, albumId) {
  const album = await env.DB.prepare(`
    SELECT id, name, about_notes AS aboutNotes, moment_date AS momentDate,
           book_style AS bookStyle, created_at AS createdAt, updated_at AS updatedAt
    FROM family_memory_albums
    WHERE id = ? AND family_id = ?
  `).bind(albumId, session.family_id).first();
  if (!album) return json({ error: "Album not found." }, 404);

  const [bookConfig, rows] = await Promise.all([
    readMemoryAlbumBookConfig(env, session.family_id, albumId),
    env.DB.prepare(`
      SELECT id, caption, photo_date AS photoDate, mime_type AS mimeType,
             media_type AS mediaType,
             CASE WHEN thumbnail_drive_file_id IS NOT NULL THEN 1 ELSE 0 END AS hasThumbnail,
             created_at AS createdAt,
             COUNT(*) OVER() AS totalCount
      FROM family_media
      WHERE family_id = ? AND album_id = ? AND moderation_status = 'approved'
      ORDER BY created_at ASC, id ASC
      LIMIT 501
    `).bind(session.family_id, albumId).all()
  ]);

  const media = rows.results || [];
  // A window count keeps the total and the bounded page of media from one SQLite read.
  const totalMedia = Math.max(0, Number(media[0]?.totalCount) || 0);
  return json({
    sourceVersion: 1,
    album: {
      ...album,
      story: album.aboutNotes || "",
      description: album.aboutNotes || "",
      bookConfig
    },
    media,
    totalMedia,
    truncated: totalMedia > media.length
  });
}

async function handleMemoryAlbumPreparation(request, env, session, albumId) {
  const album = await env.DB.prepare("SELECT id FROM family_memory_albums WHERE id = ? AND family_id = ?")
    .bind(albumId, session.family_id).first();
  if (!album) return json({ error: "Album not found." }, 404);
  if (request.method === "GET") {
    const preparation = await readMemoryAlbumPreparation(env, session.family_id, albumId);
    return json({ preparation: preparation || { status: "not_bound", activeVersion: 0, activeManifest: null } });
  }
  const body = await readJson(request);
  const action = String(body.action || "");
  if (action === "start") {
    const preparation = await beginMemoryAlbumPreparation(env, session.family_id, albumId);
    await clearFamilyMemoryListCaches(request, session.family_id);
    return json({ ok: true, preparation }, 202);
  }
  const preparation = await readMemoryAlbumPreparation(env, session.family_id, albumId);
  if (!preparation || !preparation.pendingVersion ||
      Number(body.version) !== Number(preparation.pendingVersion)) {
    return json({ error: "This album preparation is no longer current. Please start again." }, 409);
  }
  if (action === "chunk") {
    if (preparation.status !== "preparing") {
      return json({ error: "This album is not accepting more preparation pages." }, 409);
    }
    const offset = Math.max(0, Number(preparation.processedCount) || 0);
    const rows = await env.DB.prepare(`SELECT id, caption, photo_date, viewer_drive_file_id, thumbnail_drive_file_id, updated_at, created_at
      FROM family_media WHERE family_id = ? AND album_id = ? AND moderation_status = 'approved'
      ORDER BY created_at ASC, id ASC`)
      .bind(session.family_id, albumId).all();
    const allMedia = rows.results || [];
    const signature = (() => { try { return JSON.parse(preparation.bookSignature || "{}"); } catch (_) { return {}; } })();
    const style = String(signature.style || "automatic");
    const bookConfig = normalizeMemoryBookConfig(signature.bookConfig || { font: signature.font });
    const orderRank = new Map(bookConfig.photoOrder.map((id, index) => [id, index]));
    const media = allMedia.slice().sort((a, b) => {
      const rankA = orderRank.has(a.id) ? orderRank.get(a.id) : Number.MAX_SAFE_INTEGER;
      const rankB = orderRank.has(b.id) ? orderRank.get(b.id) : Number.MAX_SAFE_INTEGER;
      return rankA - rankB || String(a.created_at || "").localeCompare(String(b.created_at || "")) ||
        String(a.id || "").localeCompare(String(b.id || ""));
    });
    const pagePlan = [];
    let cursor = 0;
    let pageIndex = 0;
    while (cursor < media.length) {
      const requestedLayout = bookConfig.pageLayouts[pageIndex];
      const layout = MEMORY_BOOK_LAYOUT_VALUES.has(requestedLayout)
        ? requestedLayout : memoryBookDefaultPageLayout(style, pageIndex);
      const pageItems = media.slice(cursor, cursor + memoryBookLayoutPhotoCount(layout));
      pagePlan.push({ startIndex: cursor, items: pageItems, layout });
      cursor += pageItems.length;
      pageIndex++;
    }
    const chunkPages = pagePlan.filter(page => page.startIndex >= offset).slice(0, 8);
    const oldPages = new Map((preparation.activeManifest?.pages || []).map(page => [page.pageKey, page]));
    const workingPages = Array.isArray(preparation.workingPages) ? preparation.workingPages.slice() : [];
    let changedPages = Number(preparation.changedPages) || 0;
    let reusedPages = Number(preparation.reusedPages) || 0;

    for (const group of chunkPages) {
      const pageItems = group.items;
      const mediaIds = pageItems.map(item => item.id);
      const pageKey = mediaIds.join("::");
      const fingerprint = JSON.stringify({
        style,
        font: bookConfig.font,
        layout: group.layout,
        items: pageItems.map(item => ({
          id: item.id,
          caption: item.caption || "",
          photoDate: item.photo_date || "",
          viewer: item.viewer_drive_file_id || "",
          thumbnail: item.thumbnail_drive_file_id || "",
          updatedAt: item.updated_at || ""
        }))
      });
      const oldPage = oldPages.get(pageKey);
      if (oldPage && oldPage.fingerprint === fingerprint) {
        workingPages.push({ ...oldPage, startIndex: group.startIndex, mediaIds, layout: group.layout, reused: true });
        reusedPages++;
      } else {
        const heroIndex = pageItems.length > 1
          ? memoryBookLayoutHash(albumId + "|" + pageKey + "|hero") % pageItems.length
          : 0;
        const notePositions = {};
        for (const item of pageItems) {
          notePositions[item.id] = (memoryBookLayoutHash(albumId + "|" + pageKey + "|" + item.id + "|note") % 5) + 1;
        }
        workingPages.push({
          pageKey,
          fingerprint,
          startIndex: group.startIndex,
          mediaIds,
          layout: group.layout,
          heroId: pageItems[heroIndex]?.id || null,
          notePositions,
          mediaSnapshots: pageItems.map(item => ({
            id: item.id,
            caption: item.caption || "",
            photoDate: item.photo_date || null
          })),
          reused: false
        });
        changedPages++;
      }
    }

    const lastGroup = chunkPages[chunkPages.length - 1];
    const processedCount = lastGroup ? lastGroup.startIndex + lastGroup.items.length : offset;
    const totalCount = Number(preparation.totalCount) || 0;
    const isComplete = processedCount >= totalCount || chunkPages.length === 0;
    const next = {
      ...preparation,
      workingPages,
      processedCount,
      progress: totalCount ? Math.min(99, Math.floor(processedCount / totalCount * 100)) : 100,
      changedPages,
      reusedPages,
      updatedAt: new Date().toISOString()
    };
    if (isComplete) {
      const oldKeys = new Set((preparation.activeManifest?.pages || []).map(page => page.pageKey));
      const newKeys = new Set(workingPages.map(page => page.pageKey));
      const removedPages = [...oldKeys].filter(key => !newKeys.has(key)).length;
      const manifest = {
        schemaVersion: 2,
        version: preparation.pendingVersion,
        albumId,
        style,
        font: bookConfig.font,
        bookConfig,
        bookSignature: preparation.bookSignature || "",
        preparedAt: new Date().toISOString(),
        memoryCount: totalCount,
        pages: workingPages.map(({ reused, ...page }) => page)
      };
      if (JSON.stringify(manifest).length > 450000) return json({ error: "This album layout is too large to bind in one book." }, 413);
      next.status = "awaiting_bind";
      next.pendingManifest = manifest;
      next.workingPages = null;
      next.progress = 100;
      next.removedPages = removedPages;
      next.diff = {
        changedPages,
        reusedPages,
        removedPages,
        metadataChanged: (preparation.activeManifest?.bookSignature || "") !== (preparation.bookSignature || "")
      };
    }
    const saved = await writeMemoryAlbumPreparationIfCurrent(
      env, session.family_id, albumId, preparation.pendingVersion, "preparing", preparation.processedCount, next
    );
    if (!saved) return json({ error: "The album changed during binding. Please press Bind again to prepare the latest changes." }, 409);
    return json({ ok: true, preparation: next });
  }
  if (action === "bind") {
    if (preparation.status !== "awaiting_bind" || !preparation.pendingManifest) {
      return json({ error: "The prepared book is not ready to bind yet." }, 409);
    }
    const next = {
      status: "ready",
      activeVersion: preparation.pendingVersion,
      activeManifest: preparation.pendingManifest,
      pendingVersion: null,
      pendingManifest: null,
      workingPages: null,
      processedCount: preparation.totalCount || 0,
      totalCount: preparation.totalCount || 0,
      progress: 100,
      diff: preparation.diff || null,
      boundAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      dirtyAt: null,
      dirtyReason: null,
      error: null
    };
    const saved = await writeMemoryAlbumPreparationIfCurrent(
      env, session.family_id, albumId, preparation.pendingVersion, "awaiting_bind", preparation.processedCount, next
    );
    if (!saved) return json({ error: "The album changed before it could be bound. Please bind the latest version again." }, 409);
    await clearFamilyMemoryListCaches(request, session.family_id);
    return json({ ok: true, preparation: next });
  }
  if (action === "failed") {
    const next = {
      ...preparation,
      status: preparation.activeManifest ? "needs_binding" : "not_bound",
      pendingVersion: null,
      pendingManifest: null,
      workingPages: null,
      progress: 0,
      updatedAt: new Date().toISOString(),
      error: String(body.error || "Album preparation failed.").slice(0, 240)
    };
    const saved = await writeMemoryAlbumPreparationIfCurrent(
      env, session.family_id, albumId, preparation.pendingVersion, preparation.status, preparation.processedCount, next
    );
    if (!saved) return json({ error: "A newer album change has already been saved. Start binding again to include it." }, 409);
    await clearFamilyMemoryListCaches(request, session.family_id);
    return json({ ok: true, preparation: next });
  }
  return json({ error: "Unsupported album preparation action." }, 400);
}
async function handleReadMemoryAlbumBookPdf(env, session, albumId) {
  const album = await env.DB.prepare("SELECT id FROM family_memory_albums WHERE id = ? AND family_id = ?").bind(albumId, session.family_id).first();
  if (!album) return json({ error: "Album not found." }, 404);
  const preparation = await readMemoryAlbumPreparation(env, session.family_id, albumId);
  const pdf = preparation?.pdfExport;
  // Serve the last successfully saved PDF even while a newer album version is being prepared.
  // The upload handler replaces this reference only after the new PDF has been saved successfully.
  if (!pdf?.fileId) return json({ error: "A saved PDF export is not available yet. Finish the book first." }, 404);
  const token = await getDriveAccessToken(env, session.family_id,albumId);
  const response = await budgetedDriveFetch(env,session.family_id,"https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(pdf.fileId) + "?alt=media", {
    headers: { Authorization: "Bearer " + token }
  });
  if (!response.ok) return json({ error: "Google Drive could not open this memory book PDF." }, 502);
  return new Response(response.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="memory-book.pdf"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin"
    }
  });
}
async function handleUploadMemoryAlbumBookPdf(request, env, session, albumId) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.TOKEN_ENCRYPTION_KEY) return json({ error: "Google Drive is not configured." }, 503);
  const album = await env.DB.prepare("SELECT id, name, drive_folder_id FROM family_memory_albums WHERE id = ? AND family_id = ?").bind(albumId, session.family_id).first();
  if (!album) return json({ error: "Album not found." }, 404);
  const form = await request.formData();
  const file = form.get("file");
  const version = Number(form.get("version"));
  if (!file || typeof file.arrayBuffer !== "function" || !Number.isInteger(version) || version < 1) return json({ error: "A PDF file and valid book version are required." }, 400);
  if (file.size < 8 || file.size > 40 * 1024 * 1024) return json({ error: "The finished PDF must be smaller than 40 MB." }, 413);
  const signature = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (new TextDecoder().decode(signature) !== "%PDF-") return json({ error: "The uploaded file is not a valid PDF." }, 400);
  const preparation = await readMemoryAlbumPreparation(env, session.family_id, albumId);
  if (!preparation?.activeManifest || Number(preparation.activeVersion) !== version || Number(preparation.activeManifest.version) !== version) {
    return json({ error: "The album changed. Bind the latest book before exporting its PDF." }, 409);
  }
  const safeBase = String(album.name || "Family Memories").replace(/[\\/:*?"<>|]+/g, "-").trim().slice(0, 90) || "Family Memories";
  const fileName = safeBase + " - Memory Book v" + version + ".pdf";
  const token = await getDriveAccessToken(env, session.family_id,albumId);
  const guard=await uploadStorageGuard(env,session.family_id,token,file.size);if(guard)return guard;
  const init = await budgetedDriveFetch(env,session.family_id,"https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,webViewLink,parents", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "application/pdf", "X-Upload-Content-Length": String(file.size) },
    body: JSON.stringify({ name: fileName, mimeType: "application/pdf", parents: [album.drive_folder_id], appProperties: { joyfulnestAlbumId: albumId, joyfulnestBookVersion: String(version), joyfulnestExport: "memory-book" } })
  });
  const uploadUrl = init.headers.get("Location");
  if (!init.ok || !uploadUrl) {
    console.error("Memory book PDF upload session failed", { status: init.status });
    return json({ error: "Google Drive could not start the PDF upload." }, 502);
  }
  const uploaded = await budgetedDriveFetch(env,session.family_id,uploadUrl, { method: "PUT", headers: { "Content-Type": "application/pdf" }, body: await file.arrayBuffer() });
  const driveFile = await uploaded.json().catch(() => ({}));
  if (!uploaded.ok || !driveFile.id) {
    console.error("Memory book PDF upload failed", { status: uploaded.status });
    return json({ error: "Google Drive could not save the finished PDF." }, 502);
  }
  const latestPreparation = await readMemoryAlbumPreparation(env, session.family_id, albumId);
  if (Number(latestPreparation?.activeVersion) !== version || Number(latestPreparation?.activeManifest?.version) !== version) {
    await googleApi(env,session.family_id,token, "/files/" + encodeURIComponent(driveFile.id), { method: "DELETE" }).catch(() => null);
    return json({ error: "The album changed while the PDF was uploading. Bind the latest book and export again." }, 409);
  }
  const previousFileId = latestPreparation.pdfExport?.fileId;
  const next = { ...latestPreparation, pdfExport: { fileId: driveFile.id, name: driveFile.name || fileName, version, size: Number(driveFile.size) || file.size, mimeType: "application/pdf", webViewLink: driveFile.webViewLink || null, createdAt: new Date().toISOString() }, updatedAt: new Date().toISOString() };
  await writeMemoryAlbumPreparation(env, session.family_id, albumId, next);
  if (previousFileId && previousFileId !== driveFile.id) await googleApi(env,session.family_id,token, "/files/" + encodeURIComponent(previousFileId), { method: "DELETE" }).catch(() => null);
  await clearFamilyMemoryListCaches(request, session.family_id);
  return json({ ok: true, pdfExport: next.pdfExport }, 201);
}
async function handleCreateMemoryAlbum(request, env, session) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.TOKEN_ENCRYPTION_KEY) {
    return json({ error: "Google Drive is not configured. Album creation is disabled." }, 503);
  }
  const body = await readJson(request);
  const name = String(body.name || "").trim().slice(0, 80);
  const momentDate = body.momentDate ? String(body.momentDate).trim() : null;
  const aboutNotes = String(body.aboutNotes ?? body.story ?? body.description ?? "").trim().slice(0, 5000) || null;
  const bookStyle = normalizeMemoryBookStyle(body.bookStyle);
  const bookConfig = normalizeMemoryBookConfig(body.bookConfig);
  if (name.length < 2) return json({ error: "Album name must be 2–80 characters." }, 400);
  if (!isValidMemoryDate(momentDate)) return json({ error: "Choose a valid moment date." }, 400);
  if (!bookStyle) return json({ error: "Choose a supported album book style." }, 400);

  const existing = await env.DB.prepare("SELECT id FROM family_memory_albums WHERE family_id = ? AND name = ?")
    .bind(session.family_id, name).first();
  if (existing) return json({ error: "An album with this name already exists.", code:"ALBUM_EXISTS", existingAlbum:{id:existing.id,name} }, 409);

  const target=await driveUploadTarget(env,session.family_id,name,0);if(target.error)return target.error;
  const {connection,token,accountId}=target;
  const folderResponse = await googleApi(env,session.family_id,token, "/files", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      mimeType: "application/vnd.google-apps.folder",
      parents: [connection.root_folder_id]
    })
  });
  const folder = await folderResponse.json().catch(() => ({}));
  if (!folderResponse.ok || !folder.id) {
    return json({ error: "Google Drive could not create the album folder." }, 502);
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await env.DB.prepare("INSERT INTO family_memory_albums (id, family_id, name, drive_folder_id, about_notes, moment_date, book_style, created_at, updated_at,drive_account_id,created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?,?,?)").bind(id, session.family_id, name, folder.id, aboutNotes, momentDate, bookStyle, now, now,accountId,session.user_id).run();
  } catch (error) {
    await googleApi(env,session.family_id,token, "/files/" + encodeURIComponent(folder.id), { method: "DELETE" }).catch(() => null);
    const winner = await env.DB.prepare("SELECT id FROM family_memory_albums WHERE family_id = ? AND name = ?")
      .bind(session.family_id, name).first();
    if (winner) return json({ error: "An album with this name already exists.", code:"ALBUM_EXISTS", existingAlbum:{id:winner.id,name} }, 409);
    throw error;
  }
  if(cleanLocation(body.location))await writeMemoryMetadata(env,session.family_id,"album",id,{location:cleanLocation(body.location)});
  await writeMemoryAlbumBookConfig(env, session.family_id, id, bookConfig);
  await markMemoryAlbumNeedsBinding(env, session.family_id, id, "New album");
  await clearFamilyMemoryListCaches(request, session.family_id);
  return json({
    ok: true,
    album: { id, name, location:cleanLocation(body.location), aboutNotes, story: aboutNotes || "", description: aboutNotes || "", momentDate, bookStyle, bookConfig, createdAt: now, updatedAt: now }
  }, 201);
}
async function handleUpdateMemoryAlbum(request, env, session, albumId) {
  const body = await readJson(request);
  const album = await env.DB.prepare("SELECT id, name, drive_folder_id, about_notes, moment_date, book_style FROM family_memory_albums WHERE id = ? AND family_id = ?")
    .bind(albumId, session.family_id).first();
  if (!album) return json({ error: "Album not found." }, 404);
  if(Object.prototype.hasOwnProperty.call(body,"coverMediaId")){
    const coverId=String(body.coverMediaId||"");
    const crop=body.coverCrop;
    if(crop!=null&&!validCrop(crop))return json({error:"Invalid crop."},400);
    const photo=await env.DB.prepare("SELECT id FROM family_media WHERE id=? AND family_id=? AND album_id=? AND moderation_status='approved' AND media_type='image'").bind(coverId,session.family_id,albumId).first();
    if(!photo)return json({error:"Choose a photo from this album."},400);
    await env.DB.prepare("INSERT INTO app_settings (key,value_json,scope,family_id,updated_at) VALUES (?,?,'family',?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at").bind("album_cover:"+session.family_id+":"+albumId,JSON.stringify(crop?{id:coverId,crop}:coverId),session.family_id,new Date().toISOString()).run();
    await clearFamilyMemoryListCaches(request,session.family_id);
    return json({ok:true,coverMediaId:coverId});
  }
  const storedBookConfig = await readMemoryAlbumBookConfig(env, session.family_id, albumId);

  const name = Object.prototype.hasOwnProperty.call(body, "name")
    ? String(body.name || "").trim().slice(0, 80)
    : album.name;
  const momentDate = Object.prototype.hasOwnProperty.call(body, "momentDate")
    ? (body.momentDate ? String(body.momentDate).trim() : null)
    : album.moment_date;
  const aboutNotes = Object.prototype.hasOwnProperty.call(body, "aboutNotes")
    ? (String(body.aboutNotes || "").trim().slice(0, 5000) || null)
    : Object.prototype.hasOwnProperty.call(body, "story")
      ? (String(body.story || "").trim().slice(0, 5000) || null)
      : Object.prototype.hasOwnProperty.call(body, "description")
        ? (String(body.description || "").trim().slice(0, 5000) || null)
        : album.about_notes;
  const bookStyle = Object.prototype.hasOwnProperty.call(body, "bookStyle")
    ? normalizeMemoryBookStyle(body.bookStyle)
    : normalizeMemoryBookStyle(album.book_style);
  const bookConfig = Object.prototype.hasOwnProperty.call(body, "bookConfig")
    ? normalizeMemoryBookConfig(body.bookConfig) : storedBookConfig;
  const bookConfigChanged = JSON.stringify(bookConfig) !== JSON.stringify(storedBookConfig);
  if (name.length < 2) return json({ error: "Album name must be 2–80 characters." }, 400);
  if (!isValidMemoryDate(momentDate)) return json({ error: "Choose a valid moment date." }, 400);
  if (!bookStyle) return json({ error: "Choose a supported album book style." }, 400);

  if (name !== album.name) {
    const duplicate = await env.DB.prepare("SELECT id FROM family_memory_albums WHERE family_id = ? AND name = ? AND id <> ?")
      .bind(session.family_id, name, albumId).first();
    if (duplicate) return json({ error: "An album with this name already exists." }, 409);
    const token = await getDriveAccessToken(env, session.family_id,albumId);
    const driveRename = await googleApi(env,session.family_id,token, "/files/" + encodeURIComponent(album.drive_folder_id), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name })
    });
    if (!driveRename.ok) return json({ error: "Google Drive could not rename this album." }, 502);
  }
  const now = new Date().toISOString();
  if(Object.prototype.hasOwnProperty.call(body,"location")){await writeMemoryMetadata(env,session.family_id,"album",albumId,{location:cleanLocation(body.location)});await clearFamilyMemoryListCaches(request,session.family_id);}
  const albumSettingsChanged = name !== album.name ||
    aboutNotes !== (album.about_notes || null) ||
    momentDate !== (album.moment_date || null) ||
    bookStyle !== normalizeMemoryBookStyle(album.book_style) || bookConfigChanged;
  if (albumSettingsChanged) {
    try {
      await env.DB.prepare("UPDATE family_memory_albums SET name = ?, about_notes = ?, moment_date = ?, book_style = ?, updated_at = ? WHERE id = ? AND family_id = ?")
        .bind(name, aboutNotes, momentDate, bookStyle, now, albumId, session.family_id).run();
    } catch (error) {
      return json({ error: "Could not save this album. Check whether its name is already used." }, 409);
    }
    if (bookConfigChanged) await writeMemoryAlbumBookConfig(env, session.family_id, albumId, bookConfig);
    await markMemoryAlbumNeedsBinding(env, session.family_id, albumId, "Album settings changed");
    await clearFamilyMemoryListCaches(request, session.family_id);
  }
  return json({ ok: true, album: { id: albumId, name, aboutNotes, story: aboutNotes || "", description: aboutNotes || "", momentDate, bookStyle, bookConfig, updatedAt: now } });
}
// Only active non-guest family accounts receive content-free gallery invalidations.
function memoryLiveChange(env,session,ctx){
 if(!env.HUB_LIVE||!ctx||!session?.family_id||session.role==="guest")return;
 ctx.waitUntil((async()=>{
  const rows=await env.DB.prepare("SELECT fm.user_id AS id FROM family_members fm JOIN users u ON u.id=fm.user_id WHERE fm.family_id=? AND fm.status='active' AND fm.role<>'guest' AND u.status='active'").bind(session.family_id).all();
  await notifyRoomAccounts(env,(rows.results||[]).map(x=>x.id),"memories");
 })().catch(()=>console.warn("Memory live invalidation deferred to reconnect")));
}
async function memoryMutationResponse(env,session,ctx,result){
 if(result.ok){
  clearPrivateMemoryCaches(session?.family_id);
  memoryLiveChange(env,session,ctx);
 }
 return result;
}
// Explicit, same-album duplicate consolidation. Drive checks happen before the atomic D1 batch.
async function handleMergeDuplicateMemory(request,env,session,ctx) {
  if(!["owner","family_admin","admin"].includes(session.role)||request.headers.get("Origin")!==new URL(request.url).origin)return json({error:"Forbidden."},403);
  const {mediaId,keepId}=await readJson(request);
  if(typeof mediaId!=="string"||typeof keepId!=="string"||mediaId===keepId)return json({error:"Invalid duplicate pair."},400);
  const db=env.DB,f=session.family_id;
  const get=id=>db.prepare("SELECT id,album_id,drive_file_id FROM family_media WHERE id=? AND family_id=? AND moderation_status='approved' AND media_type='image'").bind(id,f).first();
  const [drop,keep]=await Promise.all([get(mediaId),get(keepId)]);
  if(!drop?.album_id||drop.album_id!==keep?.album_id||!drop.drive_file_id||!keep.drive_file_id)return json({error:"Pair must be approved photos in the same album."},409);
  const token=await getDriveAccessToken(env,f,keep.album_id);
  const checksum=async row=>{const r=await googleApi(env,f,token,"/files/"+encodeURIComponent(row.drive_file_id)+"?fields=id,trashed,sha256Checksum");if(!r.ok)return null;const m=await r.json();return !m.trashed&&/^[a-f0-9]{64}$/i.test(m.sha256Checksum||"")?m.sha256Checksum.toLowerCase():null;};
  const [a,b]=await Promise.all([checksum(drop),checksum(keep)]);
  if(!a||a!==b)return json({error:"Matching original file checksums could not be verified."},409);
  await ensureAlbumHashIndex(env);
  const now=new Date().toISOString(),job=crypto.randomUUID();
  // Claim in the same transaction; every subsequent write depends on this unique job.
  const guard="EXISTS(SELECT 1 FROM memory_delete_jobs WHERE id=?)";
  const statements=[
    db.prepare("INSERT INTO memory_delete_jobs(id,family_id,job_type,media_id,status,attempts,next_attempt_at,created_at,updated_at) SELECT ?,?,'media',?,'pending',0,?,?,? WHERE (SELECT COUNT(*) FROM family_media WHERE family_id=? AND album_id=? AND moderation_status='approved' AND media_type='image' AND ((id=? AND drive_file_id=?) OR (id=? AND drive_file_id=?)))=2").bind(job,f,mediaId,now,now,now,f,keep.album_id,mediaId,drop.drive_file_id,keepId,keep.drive_file_id),
    db.prepare("UPDATE memory_comments SET media_id=? WHERE family_id=? AND media_id=? AND "+guard).bind(keepId,f,mediaId,job),
    db.prepare("INSERT INTO memory_reactions(family_id,media_id,user_id,reaction,created_at) SELECT family_id,?,user_id,reaction,created_at FROM memory_reactions WHERE family_id=? AND media_id=? AND "+guard+" ON CONFLICT(family_id,media_id,user_id) DO NOTHING").bind(keepId,f,mediaId,job),
    db.prepare("DELETE FROM memory_reactions WHERE family_id=? AND media_id=? AND "+guard).bind(f,mediaId,job),
    db.prepare("UPDATE app_settings SET value_json=json_quote(?) WHERE family_id=? AND scope='family' AND key LIKE 'hub.memory.%' AND value_json=json_quote(?) AND "+guard).bind(keepId,f,mediaId,job),
    remapHubPhotoLinksStatement(db,f,mediaId,keepId,job),
    db.prepare("UPDATE app_settings SET value_json=json_set(value_json,'$.id',?) WHERE family_id=? AND scope='family' AND key=? AND json_valid(value_json) AND json_extract(value_json,'$.id')=? AND "+guard).bind(keepId,f,"album_cover:"+f+":"+keep.album_id,mediaId,job),
    db.prepare("UPDATE app_settings SET value_json=json_quote(?) WHERE family_id=? AND scope='family' AND key=? AND value_json=json_quote(?) AND "+guard).bind(keepId,f,"album_cover:"+f+":"+keep.album_id,mediaId,job),
    db.prepare("UPDATE app_settings SET value_json=json_set(value_json,'$.mediaId',?) WHERE scope='platform' AND key LIKE 'auth.notification.%' AND json_valid(value_json) AND json_extract(value_json,'$.type')='memory_comment' AND json_extract(value_json,'$.familyId')=? AND json_extract(value_json,'$.mediaId')=? AND "+guard).bind(keepId,f,mediaId,job),
    db.prepare("DELETE FROM album_upload_hashes WHERE family_id=? AND album_id=? AND media_id=? AND "+guard).bind(f,keep.album_id,mediaId,job),
    db.prepare("INSERT INTO album_upload_hashes(family_id,album_id,sha256,media_id) SELECT ?,?,?,? WHERE "+guard+" ON CONFLICT(family_id,album_id,sha256) DO UPDATE SET media_id=excluded.media_id").bind(f,keep.album_id,a,keepId,job),
    db.prepare("UPDATE family_media SET caption=COALESCE(NULLIF(caption,''),(SELECT caption FROM family_media WHERE id=? AND family_id=?)),story=COALESCE(NULLIF(story,''),(SELECT story FROM family_media WHERE id=? AND family_id=?)) WHERE id=? AND family_id=? AND "+guard).bind(mediaId,f,mediaId,f,keepId,f,job),
    db.prepare("UPDATE family_media SET moderation_status='deleting',updated_at=? WHERE family_id=? AND id=? AND "+guard).bind(now,f,mediaId,job)
  ];
  const results=await db.batch(statements);
  if(!results[0].meta?.changes)return json({error:"Pair changed; scan again."},409);
  await Promise.all([markMemoryAlbumNeedsBinding(env,f,keep.album_id,"Duplicate memory consolidated"),clearFamilyMediaCache(request,f,mediaId),clearFamilyMemoryListCaches(request,f),purgeFamilyMediaWorkerCache(ctx,f,[mediaId])]);
  return json({ok:true,queued:true,keepId},202);
}
async function handleDeleteMemory(request, env, session, mediaId, ctx) {
  const media = await env.DB.prepare("SELECT id, uploaded_by, drive_file_id, thumbnail_drive_file_id, viewer_drive_file_id, album_id, moderation_status FROM family_media WHERE id = ? AND family_id = ?")
    .bind(mediaId, session.family_id).first();
  if (!media) return json({ error: "Memory not found." }, 404);
  if (!["owner","admin"].includes(session.role) && media.uploaded_by !== session.user_id) return json({ error: "You can only delete photos and videos you added." }, 403);
  const now = new Date().toISOString(), jobId = crypto.randomUUID();
  const admin = ["owner","admin"].includes(session.role);
  const result = await env.DB.batch([
    env.DB.prepare("INSERT INTO memory_delete_jobs (id,family_id,job_type,media_id,status,attempts,next_attempt_at,created_at,updated_at) SELECT ?,family_id,'media',id,'pending',0,?,?,? FROM family_media m WHERE id=? AND family_id=? AND (?=1 OR uploaded_by=?) AND NOT EXISTS (SELECT 1 FROM memory_delete_jobs j WHERE j.family_id=m.family_id AND j.media_id=m.id AND j.job_type='media' AND j.status IN ('pending','retry'))").bind(jobId,now,now,now,mediaId,session.family_id,admin?1:0,session.user_id),
    env.DB.prepare("INSERT INTO audit_logs (id,family_id,actor_user_id,action,target_type,target_id,created_at) SELECT ?,family_id,?,'admin_delete','media',id,? FROM family_media WHERE id=? AND family_id=? AND uploaded_by IS NOT ? AND EXISTS (SELECT 1 FROM memory_delete_jobs WHERE id=?)").bind(crypto.randomUUID(),session.user_id,now,mediaId,session.family_id,session.user_id,jobId),
    env.DB.prepare("UPDATE family_media SET moderation_status='deleting',updated_at=? WHERE id=? AND family_id=? AND EXISTS (SELECT 1 FROM memory_delete_jobs WHERE id=?)").bind(now,mediaId,session.family_id,jobId)
  ]);
  const existingJob = !result[0]?.meta?.changes;
  if (existingJob && !await env.DB.prepare("SELECT id FROM memory_delete_jobs WHERE family_id=? AND media_id=? AND job_type='media' AND status IN ('pending','retry')").bind(session.family_id,mediaId).first()) return json({error:"Memory deletion could not be queued."},409);
  await Promise.all([
    media.album_id ? markMemoryAlbumNeedsBinding(env, session.family_id, media.album_id, "A memory was removed") : Promise.resolve(),
    clearFamilyMediaCache(request, session.family_id, mediaId),
    clearFamilyMemoryListCaches(request, session.family_id),
    purgeFamilyMediaWorkerCache(ctx, session.family_id, [mediaId])
  ]);
  return json({ ok: true, queued: true, alreadyQueued: Boolean(existingJob) }, 202);
}
async function handleDeleteMemoryAlbum(request, env, session, albumId, ctx) {
  const admin = ["owner","admin"].includes(session.role);
  const album = await env.DB.prepare("SELECT id,created_by,deletion_state FROM family_memory_albums WHERE id=? AND family_id=?").bind(albumId,session.family_id).first();
  if (!album) return json({error:"Album not found."},404);
  if (!admin && album.created_by !== session.user_id) return json({error:"You can only delete photos you added."},403);
  const now = new Date().toISOString(), jobId=crypto.randomUUID();
  const rows=await env.DB.prepare("SELECT id FROM family_media WHERE family_id=? AND album_id=?").bind(session.family_id,albumId).all();
  const result=await env.DB.batch([
    env.DB.prepare("INSERT INTO memory_delete_jobs (id,family_id,job_type,album_id,status,attempts,next_attempt_at,created_at,updated_at) SELECT ?,family_id,'album',id,'pending',0,?,?,? FROM family_memory_albums a WHERE a.id=? AND a.family_id=? AND a.deletion_state='active' AND (?=1 OR (a.created_by=? AND NOT EXISTS (SELECT 1 FROM family_media m WHERE m.family_id=a.family_id AND m.album_id=a.id AND m.uploaded_by IS NOT ?))) AND NOT EXISTS (SELECT 1 FROM memory_upload_sessions u WHERE u.family_id=a.family_id AND u.album_id=a.id AND u.status='pending') AND NOT EXISTS (SELECT 1 FROM memory_delete_jobs j WHERE j.family_id=a.family_id AND j.album_id=a.id AND j.job_type='album')").bind(jobId,now,now,now,albumId,session.family_id,admin?1:0,session.user_id,session.user_id),
    env.DB.prepare("INSERT INTO audit_logs (id,family_id,actor_user_id,action,target_type,target_id,created_at) SELECT ?,a.family_id,?,'admin_delete','album',a.id,? FROM family_memory_albums a WHERE a.id=? AND a.family_id=? AND ?=1 AND EXISTS (SELECT 1 FROM memory_delete_jobs WHERE id=?) AND (a.created_by IS NOT ? OR EXISTS (SELECT 1 FROM family_media m WHERE m.family_id=a.family_id AND m.album_id=a.id AND m.uploaded_by IS NOT ?))").bind(crypto.randomUUID(),session.user_id,now,albumId,session.family_id,admin?1:0,jobId,session.user_id,session.user_id),
    env.DB.prepare("UPDATE family_memory_albums SET deletion_state='deleting' WHERE id=? AND family_id=? AND EXISTS (SELECT 1 FROM memory_delete_jobs WHERE id=?)").bind(albumId,session.family_id,jobId),
    env.DB.prepare("INSERT INTO memory_delete_jobs (id,family_id,job_type,media_id,album_id,status,attempts,next_attempt_at,created_at,updated_at) SELECT lower(hex(randomblob(16))),family_id,'media',id,album_id,'pending',0,?,?,? FROM family_media WHERE family_id=? AND album_id=? AND moderation_status<>'deleting' AND EXISTS (SELECT 1 FROM memory_delete_jobs WHERE id=?)").bind(now,now,now,session.family_id,albumId,jobId),
    env.DB.prepare("UPDATE family_media SET moderation_status='deleting',updated_at=? WHERE family_id=? AND album_id=? AND EXISTS (SELECT 1 FROM memory_delete_jobs WHERE id=?)").bind(now,session.family_id,albumId,jobId)
  ]);
  if (!result[0]?.meta?.changes) return json({error:"This album cannot be deleted while other family members' photos or active uploads are present.",code:"ALBUM_DELETE_BLOCKED"},409);
  await Promise.all([Promise.all((rows.results||[]).map(row=>clearFamilyMediaCache(request,session.family_id,row.id))),clearFamilyMemoryListCaches(request,session.family_id),purgeFamilyMediaWorkerCache(ctx,session.family_id,(rows.results||[]).map(row=>row.id))]);
  return json({ok:true,queued:true},202);
}
async function processMemoryDeleteJobs(env) {
  const now = new Date().toISOString();
  const jobs = await env.DB.prepare("SELECT id, family_id, job_type, media_id, album_id, attempts,next_attempt_at FROM memory_delete_jobs WHERE status IN ('pending','retry') AND next_attempt_at <= ? ORDER BY CASE WHEN job_type = 'media' THEN 0 ELSE 1 END, created_at LIMIT 5")
    .bind(now).all();
  for (const job of jobs.results || []) {
    // Claim using the existing retry deadline. A crashed worker becomes retryable after the lease.
    const lease=new Date(Date.now()+10*60000).toISOString();
    const claim=await env.DB.prepare("UPDATE memory_delete_jobs SET next_attempt_at=?,updated_at=? WHERE id=? AND status IN ('pending','retry') AND next_attempt_at=? AND next_attempt_at<=?").bind(lease,new Date().toISOString(),job.id,job.next_attempt_at,now).run();
    if(!claim.meta?.changes)continue;
    try {
      if (job.job_type === "media") {
        const media = await env.DB.prepare("SELECT album_id,drive_file_id, thumbnail_drive_file_id, viewer_drive_file_id FROM family_media WHERE id = ? AND family_id = ? AND moderation_status = 'deleting'")
          .bind(job.media_id, job.family_id).first();
        if (media) {
          const token=await getDriveAccessToken(env,job.family_id,media.album_id);
          for (const fileId of new Set([media.drive_file_id, media.thumbnail_drive_file_id, media.viewer_drive_file_id].filter(Boolean))) {
            const duplicate = await env.DB.prepare("SELECT COUNT(*) AS total FROM family_media WHERE (family_id <> ? OR id <> ?) AND (drive_file_id = ? OR thumbnail_drive_file_id = ? OR viewer_drive_file_id = ?) AND (family_id <> ? OR moderation_status <> 'deleting')")
              .bind(job.family_id, job.media_id, fileId, fileId,fileId,job.family_id).first();
            const referenced = await env.DB.prepare("SELECT COUNT(*) AS total FROM family_media_references WHERE drive_file_id = ?")
              .bind(fileId).first();
            if (Number(duplicate?.total || 0) > 0 || Number(referenced?.total || 0) > 0) continue;
            const del = await googleApi(env,job.family_id,token, "/files/" + encodeURIComponent(fileId), { method: "DELETE" },'background-delete');
            if (!del.ok && del.status !== 404) throw new Error("Google Drive permanent deletion failed (" + del.status + ").");
          }
          await purgeDeletedMediaCache(env,job.family_id,job.media_id);
          await env.DB.batch([
            env.DB.prepare("DELETE FROM album_upload_hashes WHERE family_id=? AND media_id=? AND EXISTS (SELECT 1 FROM family_media WHERE id=? AND family_id=? AND moderation_status='deleting')").bind(job.family_id,job.media_id,job.media_id,job.family_id),
            env.DB.prepare("DELETE FROM family_media WHERE id = ? AND family_id = ? AND moderation_status = 'deleting'").bind(job.media_id,job.family_id)
          ]);
        }
      } else if (job.job_type === "album") {
        const remaining = await env.DB.prepare("SELECT COUNT(*) AS total FROM family_media WHERE family_id = ? AND album_id = ?")
          .bind(job.family_id, job.album_id).first();
        const referenced = await env.DB.prepare("SELECT COUNT(*) AS total FROM family_media_references WHERE family_id = ? AND album_id = ?")
          .bind(job.family_id, job.album_id).first();
        if (Number(remaining?.total || 0) > 0 || Number(referenced?.total || 0) > 0) throw new Error("Album still contains media or shared references; its folder was retained.");
        const album = await env.DB.prepare("SELECT drive_folder_id FROM family_memory_albums WHERE id = ? AND family_id = ? AND deletion_state='deleting'")
          .bind(job.album_id, job.family_id).first();
        if (album?.drive_folder_id) {
          // Never recursively delete a Drive folder: it may contain files outside the database,
          // including unfinished uploads or files added directly by the family.
          // Retain the physical folder; individually authorized media jobs remove known files.
          console.info("Retaining Drive album folder for safe cleanup", { albumId: job.album_id });
        }
        await env.DB.prepare("DELETE FROM family_memory_albums WHERE id = ? AND family_id = ? AND deletion_state='deleting'").bind(job.album_id, job.family_id).run();
      }
      await env.DB.prepare("DELETE FROM memory_delete_jobs WHERE id = ? AND next_attempt_at=?").bind(job.id,lease).run();
    } catch (error) {
      const attempts = Number(job.attempts || 0) + 1;
      const delayMinutes = Math.min(1440, Math.pow(2, Math.min(attempts, 10)));
      await env.DB.prepare("UPDATE memory_delete_jobs SET status = 'retry', attempts = ?, last_error = ?, next_attempt_at = ?, updated_at = ? WHERE id = ? AND next_attempt_at=?")
        .bind(attempts, String(error?.message || error).slice(0, 500), new Date(Date.now() + delayMinutes * 60000).toISOString(), new Date().toISOString(), job.id,lease).run();
    }
  }
}

async function handleListApprovedMemories(request, env, session, anniversary=null) {
  // Listing must not change moderation decisions or expose pending items.
  const params = new URL(request.url).searchParams;
  const mediaId = anniversary ? null : params.get("mediaId");
  const albumId = anniversary ? null : params.get("albumId");
  const mediaTypeParam = params.get("mediaType");
  const mediaType = mediaTypeParam === "image" || mediaTypeParam === "video" ? mediaTypeParam : null;
  const sort = params.get("sort") === "date" ? "date" : "created";
  const rawOffset = Number(params.get("offset") || 0);
  const rawLimit = params.has("limit") ? Number(params.get("limit")) : 48;
  if (!Number.isSafeInteger(rawOffset) || rawOffset < 0) return json({ error: "Invalid archive offset." }, 400);
  if (!Number.isSafeInteger(rawLimit) || rawLimit < 1 || rawLimit > 200) return json({ error: "Invalid archive limit." }, 400);
  if (albumId && !/^[A-Za-z0-9_-]{1,128}$/.test(albumId)) return json({ error: "Invalid album ID." }, 400);
  let signingKey = null;
  if (typeof env.TOKEN_ENCRYPTION_KEY === "string" && /^[0-9a-f]{64}$/i.test(env.TOKEN_ENCRYPTION_KEY)) {
    try { signingKey = await getFamilyMediaSigningKey(env); }
    catch (error) { console.warn("Gallery media signing unavailable", { errorName: error?.name || "Error" }); }
  }
  const data = await listCanonicalMemories(env, request, session, {
    albumId,
    mediaId,
    anniversary,
    offset: rawOffset,
    limit: rawLimit,
    mediaType,
    sort,
    fresh: params.get("fresh") === "1",
    signingKey,
    signFamilyMediaPath
  });
  return json(data);
}
async function handleModerationQueue(request, env, session) {
  if (session.role !== "owner") return json({ error: "Only the family owner can review pending memories." }, 403);
  const rows = await env.DB.prepare(`
    SELECT id, drive_file_id AS driveFileId, album_id AS albumId, file_name AS fileName,
           caption, mime_type AS mimeType, media_type AS mediaType, moderation_status AS moderationStatus,
           created_at AS createdAt
    FROM family_media
    WHERE family_id = ? AND moderation_status IN ('pending_review', 'manual_review')
    ORDER BY created_at ASC
    LIMIT 100
  `).bind(session.family_id).all();
  return json({ items: rows.results || [] });
}
async function handleReviewMemory(request, env, session, mediaId) {
  if (session.role !== "owner") return json({ error: "Only the family owner can review pending memories." }, 403);
  const body = await readJson(request);
  const decision = String(body.decision || "");
  const reason = String(body.reason || "").trim().slice(0, 500);
  if (!["approved", "rejected"].includes(decision)) {
    return json({ error: "Decision must be approved or rejected." }, 400);
  }
  const now = new Date().toISOString();
  const result = await env.DB.prepare(`
    UPDATE family_media
    SET moderation_status = ?, moderation_reason = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
    WHERE id = ? AND family_id = ? AND moderation_status IN ('pending_review', 'manual_review')
  `).bind(decision, reason || null, session.user_id, now, now, mediaId, session.family_id).run();
  if (!result.meta?.changes) return json({ error: "Pending memory not found." }, 404);
  await clearFamilyMemoryListCaches(request, session.family_id);
  return json({ ok: true, mediaId, moderationStatus: decision });
}


function hexBytes(hex) {
  const isString = typeof hex === "string";
  const isHex64 = isString && /^[0-9a-f]{64}$/i.test(hex);
  if (!isHex64) {
    // Safe diagnostic: never log or expose the secret value itself.
    console.error("TOKEN_ENCRYPTION_KEY format diagnostic", {
      present: isString && hex.length > 0,
      valueType: typeof hex,
      length: isString ? hex.length : null,
      trimmedLength: isString ? hex.trim().length : null,
      hasOuterWhitespace: isString ? hex !== hex.trim() : null,
      isHex64
    });
    throw new Error("TOKEN_ENCRYPTION_KEY must be 64 hexadecimal characters.");
  }
  return new Uint8Array(hex.match(/.{2}/g).map(v => parseInt(v, 16)));
}
async function queueInvitationEmail(env,{invitationId,email,code,expiresAt,familyName}){
 const settings=await loadEmailSettings(env.DB),lang="en";
 const t=settings.templates.invitation[lang]||{subject:"You're invited to Joyfulnest",heading:"Join your family on Joyfulnest",body:"You have been invited to join a family space.",buttonText:"View invitation",footer:settings.brand.name};
 const actionUrl="https://joyfulnest.life/#invite="+encodeURIComponent(code);
 const rendered=renderEmail({...t,body:t.body+"\n\nFamily: "+String(familyName||"Joyfulnest")+"\nExpires: "+expiresAt,actionUrl,brand:settings.brand,lang});
 const encryptedPayload=await encryptSecret(JSON.stringify({to:email,subject:t.subject,...rendered}),env);
 return enqueueEmail(env.DB,{id:"invitation:"+invitationId,type:"invitation",encryptedPayload});
}
async function encryptSecret(value, env) {
  const key = await crypto.subtle.importKey("raw", hexBytes(env.TOKEN_ENCRYPTION_KEY), "AES-GCM", false, ["encrypt"]);
  const iv = randomBytes(12);
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(value));
  return toHex(iv) + "." + toHex(new Uint8Array(encrypted));
}
async function decryptSecret(value, env) {
  const [ivHex, dataHex] = String(value || "").split(".");
  const key = await crypto.subtle.importKey("raw", hexBytes(env.TOKEN_ENCRYPTION_KEY), "AES-GCM", false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromHex(ivHex) }, key, fromHex(dataHex));
  return new TextDecoder().decode(plain);
}
function driveRedirectUri(env) {
  return (env.APP_ORIGIN || "").replace(/\/$/, "") + "/api/drive/callback";
}
async function handleDriveConnect(request, env, session) {
  if (session.role !== "owner") return json({ error: "Only the family owner can connect Google Drive." }, 403);
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.TOKEN_ENCRYPTION_KEY) {
    return json({ error: "Google Drive is not configured yet. Add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and TOKEN_ENCRYPTION_KEY as Worker secrets." }, 503);
  }
  const paramsIn=new URL(request.url).searchParams;
  const mode=paramsIn.get("mode")==="add"?"add":"reconnect";
  const accountId=paramsIn.get("account")||null;
  if(accountId&&!(await getDriveConnection(env,session.family_id,accountId)))return json({error:"Drive account not found."},404);
  const state = toHex(randomBytes(32));
  const now = new Date();
  await env.DB.prepare("DELETE FROM google_oauth_states WHERE expires_at <= ?").bind(now.toISOString()).run();
  await env.DB.prepare("INSERT INTO google_oauth_states (state_hash, family_id, user_id, expires_at, created_at, drive_mode, drive_account_id) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(await sha256(state), session.family_id, session.user_id, new Date(now.getTime() + 10 * 60 * 1000).toISOString(), now.toISOString(),mode,accountId).run();
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: driveRedirectUri(env),
    response_type: "code",
    scope: "openid email https://www.googleapis.com/auth/drive.file",
    access_type: "offline",
    prompt: "consent select_account",
    include_granted_scopes: "true",
    state
  });
  return json({ ok: true, authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth?" + params.toString() });
}
async function googleApi(env,familyId,accessToken, path, options = {}, source='drive-management') {
  return budgetedDriveFetch(env,familyId,"https://www.googleapis.com/drive/v3" + path, {
    ...options,
    headers: { Authorization: "Bearer " + accessToken, ...(options.headers || {}) }
  },source);
}
async function handleDriveCallback(request, env) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state") || "";
  const code = url.searchParams.get("code") || "";
  const fail = (reason) => Response.redirect((env.APP_ORIGIN || "/") + "/?drive=" + encodeURIComponent(reason) + "#family/settings/general", 302);
  if (!state || !code || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.TOKEN_ENCRYPTION_KEY) return fail("setup_error");
  const stateHash = await sha256(state);
  const pending = await env.DB.prepare("SELECT family_id, user_id,drive_mode,drive_account_id FROM google_oauth_states WHERE state_hash = ? AND expires_at > ?")
    .bind(stateHash, new Date().toISOString()).first();
  if (!pending) return fail("invalid_state");
  const owner = await env.DB.prepare("SELECT user_id FROM family_members WHERE family_id=? AND user_id=? AND role='owner' AND status='active'").bind(pending.family_id,pending.user_id).first();
  if (!owner) return fail("invalid_state");
  await env.DB.prepare("DELETE FROM google_oauth_states WHERE state_hash = ?").bind(stateHash).run();
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: driveRedirectUri(env),
      grant_type: "authorization_code"
    })
  });
  const tokens = await tokenResponse.json();
  if (!tokenResponse.ok || !tokens.access_token) return fail("token_error");
  const profileResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: "Bearer " + tokens.access_token }
  });
  const profile = profileResponse.ok ? await profileResponse.json() : {};
  const primary=await getDriveConnection(env,pending.family_id);
  const email=String(profile.email||"").toLowerCase();
  if(!email||profile.verified_email!==true)return fail("token_error");
  let existing=primary,secondary=false;
  if(pending.drive_account_id){
    existing=await getDriveConnection(env,pending.family_id,pending.drive_account_id);
    if(!existing)return fail("different_account");
    secondary=true;
  }else if(primary&&pending.drive_mode==="add"){
    if(email===String(primary.google_account_email||"").toLowerCase())return fail("already_connected");
    existing=await env.DB.prepare("SELECT * FROM family_drive_accounts WHERE family_id=? AND lower(google_account_email)=?").bind(pending.family_id,email).first();
    if(existing)return fail("already_connected");
    const number=await env.DB.prepare("SELECT COUNT(*) AS total FROM family_drive_accounts WHERE family_id=?").bind(pending.family_id).first();
    if(Number(number?.total)>=4)return fail("account_limit");
    secondary=true;
  }
  if(existing&&email!==String(existing.google_account_email||"").toLowerCase())return fail("different_account");
  let refreshToken = tokens.refresh_token || null;
  let rootFolderId = null;
  if (existing && existing.google_account_email && email === String(existing.google_account_email).toLowerCase()) {
    if(!refreshToken){try{await getDriveAccessToken(env,pending.family_id,null,pending.drive_account_id||null);refreshToken=await decryptSecret(existing.refresh_token_encrypted,env);}catch{return fail("token_error");}}
    rootFolderId = existing.root_folder_id;
  }
  if (!refreshToken) return fail("token_error");
  if(existing&&!rootFolderId)return fail("folder_error");
  if (!rootFolderId) {
    const folderResponse = await googleApi(env,pending.family_id,tokens.access_token, "/files", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Joyfulnest Family", mimeType: "application/vnd.google-apps.folder" })
    });
    const folder = await folderResponse.json();
    if (!folderResponse.ok || !folder.id) return fail("folder_error");
    rootFolderId = folder.id;
  }
  const encryptedRefreshToken = await encryptSecret(refreshToken, env);
  const now = new Date().toISOString();
  drivePoolQuotaCache.delete(pending.family_id+":"+(pending.drive_account_id||"primary"));
  for(const key of originalStatusCache.keys())if(key.startsWith(pending.family_id+":"))originalStatusCache.delete(key);
  if(secondary){
    if(existing)await env.DB.prepare("UPDATE family_drive_accounts SET refresh_token_encrypted=?,updated_at=? WHERE family_id=? AND id=?").bind(encryptedRefreshToken,now,pending.family_id,existing.id).run();
    else await env.DB.prepare("INSERT INTO family_drive_accounts(id,family_id,google_account_email,refresh_token_encrypted,root_folder_id,connected_at,updated_at,is_active) VALUES(?,?,?,?,?,?,?,0)").bind(crypto.randomUUID(),pending.family_id,email,encryptedRefreshToken,rootFolderId,now,now).run();
    return Response.redirect((env.APP_ORIGIN||"/")+"/?drive=connected#family/settings/general",302);
  }
  await env.DB.prepare(`
    INSERT INTO family_drive_connections
      (family_id, google_account_email, refresh_token_encrypted, root_folder_id, connected_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(family_id) DO UPDATE SET
      google_account_email = excluded.google_account_email,
      refresh_token_encrypted = excluded.refresh_token_encrypted,
      root_folder_id = excluded.root_folder_id,
      connected_at = family_drive_connections.connected_at,
      updated_at = excluded.updated_at
  `).bind(pending.family_id, profile.email || null, encryptedRefreshToken, rootFolderId, now, now).run();
  return Response.redirect((env.APP_ORIGIN || "/") + "/?drive=connected#family/settings/general", 302);
}
async function driveStorageHealth(env, familyId, token) {
 const response=await googleApi(env,familyId,token,"/about?fields=storageQuota",{},"storage-quota");
 if(!response.ok)throw Error("Drive capacity unavailable");
 const {storageQuota:q}=await response.json();
 const limit=Number(q?.limit),used=Number(q?.usage);
 if(!Number.isFinite(limit)||limit<=0||!Number.isFinite(used)||used<0)return {known:false};
 const policy=await storagePolicy(env),free=Math.max(0,limit-used),ratio=used/limit;
 return {known:true,limit,used,free,ratio,blocked:free<=Math.max(policy.driveReserveMB*1000000,limit*policy.driveReservePercent/100)};
}
async function uploadStorageGuard(env,familyId,token,bytes){
 try{
 const policy=await storagePolicy(env),health=await driveStorageHealth(env,familyId,token);
 if(!health.known)return json({error:"Drive capacity unavailable. Please retry later."},503);
 if(health.blocked||health.free<bytes+Math.max(policy.driveReserveMB*1000000,health.limit*policy.driveReservePercent/100))return json({error:"This album’s Google Drive is nearly full. Ask your family owner to free space or select another Drive for a new album."},409);
 }catch{return json({error:"Family storage could not be checked. Please retry later."},503);}
 return null;
}
async function handleDriveStatus(env, session) {
  const row = await env.DB.prepare(
    "SELECT google_account_email, root_folder_id, connected_at, refresh_token_encrypted FROM family_drive_connections WHERE family_id=?"
  ).bind(session.family_id).first();

  if(session.role==="guest"){
    return json({
      connected:Boolean(row),
      accountEmail:row?.google_account_email||null,
      connectedAt:row?.connected_at||null,
      storage:null
    });
  }

  let status="disconnected";

  if(row){
    if(!row.refresh_token_encrypted){
      status="reconnect_required";
    }else{
      try{
        await getDriveAccessToken(env,session.family_id);
        status="connected";
      }catch(error){
        status=error?.code==="drive_reconnect_required"
          ?"reconnect_required":"unavailable";
      }
    }
  }

  return json({
    connected:status==="connected",
    status,
    accountEmail:row?.google_account_email||null,
    connectedAt:row?.connected_at||null,
    storage:null
  });
}
const drivePoolQuotaCache=new Map();
async function drivePoolHealth(env,familyId,accountId){
  const key=familyId+":"+(accountId||"primary"),entry=drivePoolQuotaCache.get(key);
  if(entry&&Date.now()-entry.at<60000)return entry.storage;
  const storage=await driveStorageHealth(env,familyId,await getDriveAccessToken(env,familyId,null,accountId));
  if(drivePoolQuotaCache.size>=200)drivePoolQuotaCache.delete(drivePoolQuotaCache.keys().next().value);
  drivePoolQuotaCache.set(key,{at:Date.now(),storage});
  return storage;
}
async function handleDrivePool(request,env,session){
  if(session.role!=="owner")return json({error:"Only the family owner can manage storage."},403);
  if(request.method==="POST"){
    const body=await readJson(request),id=body.accountId||null;
    const connection=await getDriveConnection(env,session.family_id,id);
    if(!connection)return json({error:"Drive account not found."},404);
    let health;try{health=await driveStorageHealth(env,session.family_id,await getDriveAccessToken(env,session.family_id,null,id));}catch{return json({error:"Reconnect this Drive before selecting it."},409);}
    const policy=await storagePolicy(env);
    if(!health.known||health.free<=Math.max(policy.driveReserveMB*1000000,health.limit*policy.driveReservePercent/100))return json({error:"This Drive does not have enough available space."},409);
    const statements=[env.DB.prepare("UPDATE family_drive_accounts SET is_active=0 WHERE family_id=?").bind(session.family_id)];
    if(id)statements.push(env.DB.prepare("UPDATE family_drive_accounts SET is_active=1 WHERE family_id=? AND id=?").bind(session.family_id,id));
    await env.DB.batch(statements);
    return json({ok:true});
  }
  if(request.method!=="GET")return json({error:"Method not allowed."},405);
  const primary=await getDriveConnection(env,session.family_id);
  const secondary=(await env.DB.prepare("SELECT id,google_account_email,connected_at,is_active FROM family_drive_accounts WHERE family_id=? ORDER BY connected_at").bind(session.family_id).all()).results||[];
  const selected=secondary.find(r=>r.is_active)?.id||null;
  const rows=[...(primary?[{id:null,google_account_email:primary.google_account_email,connected_at:primary.connected_at}]:[]),...secondary];
  const accounts=await Promise.all(rows.map(async row=>{
    let storage={known:false},status="unavailable";
    const count=await env.DB.prepare("SELECT COUNT(*) AS total FROM family_memory_albums WHERE family_id=? AND drive_account_id IS ?").bind(session.family_id,row.id).first();
    try{
      storage=await drivePoolHealth(env,session.family_id,row.id);
      status=storage.known?"connected":"unavailable";
    }catch(error){if(error?.code==="drive_reconnect_required")status="reconnect_required";}
    return {id:row.id,accountEmail:row.google_account_email,connectedAt:row.connected_at,primary:row.id===null,active:row.id===selected,albumCount:Number(count?.total||0),storage,status};
  }));
  return json({accounts,maxAccounts:5});
}
async function handleDriveDisconnect(env, session, ctx) {
  if (session.role !== "owner") return json({ error: "Only the family owner can disconnect Google Drive." }, 403);
  const primary=await getDriveConnection(env,session.family_id);
  if(primary)return json({error:"Drive connections are retained to protect existing memories. Reconnect the same account or select another Drive for new albums."},409);
  await env.DB.prepare("DELETE FROM family_drive_connections WHERE family_id = ?").bind(session.family_id).run();
  await purgeFamilyMediaWorkerCache(ctx, session.family_id);
  return json({ ok: true, connected: false, note: "Files remain in Google Drive; Joyfulnest access has been disconnected." });
}

async function handleLogout(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (token && token.length === 64) {
    const tokenHash = await sha256(token);
    evictSessionCache({ tokenHash });
    const revoked=await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ? RETURNING id,user_id,family_id").bind(tokenHash).first();
    if(revoked){
      lastSeenTouchCache.delete(revoked.id);
      await revokeLiveAccess(env,{userId:revoked.user_id,familyId:revoked.family_id,sessionId:revoked.id});
    }
  }
  return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie() });
}
async function runRecoveryPipeline(env, options = {}) {
  if (env.FAMILY_RECOVERY_ENABLED !== "true") return 0;

  return runRecoveryBatch(async () => {
    const verified = await processRecoveryJobs(env, {
      verifyPage: verifyRecoveryDrivePage
    });
    if (verified === true) return true;
    const backedUp = await processRecoveryBackup(env, {
      getConnection: getDriveConnection,
      getToken: getDriveAccessToken
    });
    if (backedUp === true) return true;
    const readBack = await processRecoveryReadback(env, {
      getConnection: getDriveConnection,
      getToken: getDriveAccessToken
    });
    return verified === true ||
      backedUp === true ||
      readBack === true;
  }, options);
}

let ownerReviewTablesReady=false;
let ownerReviewTablesFailedUntil=0;
let ownerReviewTablesInFlight=null;
async function checkOwnerReviewTables(db){
  if(isAssumeSchemaReady())return true;
  const useCache=PRIVATE_CACHE_RUNTIME();
  if(useCache&&ownerReviewTablesReady)return true;
  if(useCache&&ownerReviewTablesFailedUntil>Date.now())return false;
  if(useCache&&ownerReviewTablesInFlight)return ownerReviewTablesInFlight;
  const work=(async()=>{
    try{
      const ready=await db.prepare(
        "SELECT CASE WHEN COUNT(*)=2 THEN 1 ELSE 0 END AS ok FROM sqlite_schema WHERE type='table' AND name IN ('owner_review_requests','owner_review_staging_intents')"
      ).first();
      const ok=ready?.ok===1;
      if(useCache){
        if(ok){ownerReviewTablesReady=true;ownerReviewTablesFailedUntil=0;}
        else ownerReviewTablesFailedUntil=Date.now()+300000;
      }
      return ok;
    }catch{
      if(useCache)ownerReviewTablesFailedUntil=Date.now()+300000;
      return false;
    }
  })().finally(()=>{if(useCache)ownerReviewTablesInFlight=null;});
  if(useCache)ownerReviewTablesInFlight=work;
  return work;
}
async function handleSecureOwnerReview(request,env,session){
  if(env.OWNER_REVIEW_ENABLED!=='true')
    return json({error:'Owner Review is not enabled.'},503);
  if(!session)return json({error:"Unauthorized."},401);
  const url=new URL(request.url),parts=url.pathname.split('/').filter(Boolean),requestId=parts[3]||null;
  try {
    if(!await checkOwnerReviewTables(env.DB))return json({error:'Owner Review is not ready.'},503);
    if(parts.length>4){
      if(parts.length!==5||parts[4]!=='preview'||
         !requestId||request.method!=='GET')
        return json({error:'Not found.'},404);

      const review=await getOwnerReviewRequest({
        db:env.DB,session,requestId
      });

      if(!review)
        return json({error:'Review request not found.'},404);

      if(review.status!=='pending'||
         !(Date.parse(review.expiresAt)>Date.now()))
        return json({error:'Review preview unavailable.'},409);

      if(review.mimeType!=='image/jpeg')
        return json({error:'Unsupported preview.'},415);

      let bytes;
      try{
        bytes=await createOwnerReviewStaging(env.PHOTOS).read({
          familyId:review.familyId,
          requestId:review.requestId,
          sha256:review.archiveSha256,
          size:review.archiveBytes
        });
      }catch{
        return json({error:'Review media unavailable.'},503);
      }

      if(!bytes)
        return json({error:'Review media unavailable.'},503);

      const current=await getOwnerReviewRequest({
        db:env.DB,session,requestId
      });

      if(!current)
        return json({error:'Review request not found.'},404);

      if(current.status!=='pending'||
         !(Date.parse(current.expiresAt)>Date.now())||
         current.archiveSha256!==review.archiveSha256)
        return json({error:'Review preview unavailable.'},409);

      let previewBytes;
      try{
        previewBytes=sanitizeOwnerReviewPreview(bytes,review.mimeType);
      }catch{
        return json({error:'Review preview unavailable.'},503);
      }

      return new Response(previewBytes,{
        headers:{
          'Content-Type':'image/jpeg',
          'Cache-Control':'private, no-store, max-age=0',
          'X-Content-Type-Options':'nosniff',
          'Cross-Origin-Resource-Policy':'same-origin',
          'Content-Security-Policy':"default-src 'none'",
          'Referrer-Policy':'no-referrer'
        }
      });
    }

    if(request.method==='GET'){
      if(requestId)return json({request:await getOwnerReviewRequest({db:env.DB,session,requestId})});
      const status=url.searchParams.get('status')||'pending';
      return json({requests:await listOwnerReviewRequests({db:env.DB,session,status})});
    }
    if(request.headers.get('Origin')!==url.origin)return json({error:'Invalid request origin.'},403);
    if(request.method==='POST'&&!requestId){
      return json({
        error:'Review requests must originate from the verified moderation pipeline.'
      },405);
    }
    if(request.method==='PATCH'&&requestId){
      const body=await readJson(request);

      if(body?.decision==='approved'){
        const review=await getOwnerReviewRequest({
          db:env.DB,session,requestId
        });

        if(!review)
          return json({error:'Review request not found.'},404);

        if(!['pending','approved'].includes(review.status)||
           !(Date.parse(review.expiresAt)>Date.now()))
          return json({error:'Review approval unavailable.'},409);

        if(review.mimeType!=='image/jpeg')
          return json({error:'Unsupported review media.'},415);

        try{
          const bytes=await createOwnerReviewStaging(env.PHOTOS).read({
            familyId:review.familyId,
            requestId:review.requestId,
            sha256:review.archiveSha256,
            size:review.archiveBytes
          });

          if(!bytes)
            return json({error:'Review media unavailable.'},503);

          sanitizeOwnerReviewPreview(bytes,review.mimeType);
        }catch{
          return json({error:'Review media unavailable.'},503);
        }
      }

      const decisionReview=await getOwnerReviewRequest({
        db:env.DB,session,requestId
      });

      if(!decisionReview)
        return json({error:'Review request not found.'},404);

      const decisionPayload=JSON.stringify([
        'owner-review-decision-v1',
        decisionReview.familyId,
        decisionReview.requestId,
        decisionReview.archiveSha256,
        decisionReview.archiveBytes,
        decisionReview.policyVersion,
        session.user_id,
        body?.decision,
        body?.decisionId
      ]);

      const decisionHash=Array.from(
        new Uint8Array(await crypto.subtle.digest(
          'SHA-256',new TextEncoder().encode(decisionPayload)
        )),
        b=>b.toString(16).padStart(2,'0')
      ).join('');

      return json(await decideOwnerReview({
        db:env.DB,session,requestId,
        decision:body?.decision,
        decisionId:body?.decisionId,
        decisionHash
      }));
    }
    return json({error:'Method not allowed.'},405);
  } catch(error) {
    const code=error?.code;
    if(code==='owner-review-forbidden')return json({error:'Owner Review is not permitted.'},403);
    if(code==='owner-review-not-found')return json({error:'Review request not found.'},404);
    if(code==='owner-review-expired')return json({error:'Review request has expired.',code},409);
    if(code?.startsWith('owner-review-')||code==='invalid-owner-review')return json({error:'Owner Review request conflict. Retry the same request safely.',code},409);
    throw error;
  }
}

async function processOwnerReviewCleanup(env){
  if(env.OWNER_REVIEW_ENABLED!=='true'||!env.DB||!env.PHOTOS)return;
  if(!await checkOwnerReviewTables(env.DB))return;
  await expireOwnerReviewRequests({db:env.DB,limit:50});
  const rows=await env.DB.prepare(
    "SELECT request_id FROM owner_review_requests WHERE (status IN ('rejected','expired') AND cleaned_at IS NULL) OR (status='cleaned' AND EXISTS(SELECT 1 FROM owner_review_staging_intents i WHERE i.request_id=owner_review_requests.request_id AND i.state='cleanup_pending' AND i.writer_token IS NULL)) ORDER BY expires_at ASC LIMIT 20"
  ).all();
  const list=rows?.results||[];
  if(!list.length)return;
  const staging=createOwnerReviewStaging(env.PHOTOS);
  for(const row of list){
    try{await cleanupOwnerReviewRequest({db:env.DB,requestId:row.request_id,staging});}
    catch{console.warn("Owner review cleanup deferred");}
  }
}

export default {
  async scheduled(controller, env, ctx) {
    setAssumeSchemaReady(env.JN_ASSUME_SCHEMA_READY === "true");
    if (env.JN_MAINTENANCE_MODE === "true") return;
    // Keep deletion retries responsive; disposable cache and old budget rows need less frequent maintenance.
    const minute = Math.floor(controller.scheduledTime / 60000);
    const jobs = [processMemoryDeleteJobs(env),dispatchEvents(env.DB,20,(ids,signals)=>notifyDeliveredEvents(env,ids,signals))];
    if (minute % 15 === 0) jobs.push(expireCache(env,minute % 60 === 0));
    if (minute % 15 === 0 && env.OWNER_REVIEW_ENABLED === "true") jobs.push(processOwnerReviewCleanup(env));
    if (minute % 60 === 0) jobs.push(expireDriveBudget(env),recoverCompletedMemoryUploads(env,ctx),recoverPendingCache(env));
    // Explicit opt-in after D1 migration and sender verification.
    if (env.EMAIL_GATEWAY_ENABLED === "true" && env.TOKEN_ENCRYPTION_KEY) jobs.push(processEmailQueue(env,{decrypt:async value=>JSON.parse(await decryptSecret(value,env))}));
    if(env.FAMILY_RECOVERY_ENABLED==="true")
      jobs.push(runRecoveryPipeline(env));
    if(env.FAMILY_RECOVERY_ENABLED==="true")
      jobs.push(processRecoveryLiveRetry(env));
    if(env.FAMILY_RECOVERY_ENABLED==="true")
      jobs.push(processRecoverySessionRetry(env));
    if(env.FAMILY_RECOVERY_ENABLED==="true")
      jobs.push(processRecoveryDriveIsolation(env));
    if(env.FAMILY_RECOVERY_ENABLED==="true") jobs.push((async()=>{await processRecoveryD1Cleanup(env);await processRecoveryExternalCleanup(env);await processRecoveryMetadataPurge(env);})());
    const results = await Promise.allSettled(jobs);
    for (const result of results) if (result.status === "rejected") console.warn("Scheduled maintenance job failed");
  },
  async fetch(request, env, ctx) {
    setAssumeSchemaReady(env.JN_ASSUME_SCHEMA_READY === "true");
    if (env.JN_MAINTENANCE_MODE === "true") {
      const path = new URL(request.url).pathname;
      if (request.method === "GET" && path === "/api/health") {
        return json({ok:true, service:"joyfulnest-api", maintenance:true});
      }
      return json(
        {error:"Scheduled maintenance.", maintenance:true},
        503,
        {"Retry-After":"120"}
      );
    }
    const url = new URL(request.url);
    if(url.pathname.startsWith("/api/family/photo-v2-recovery-review/"))return await handlePhotoV2RecoveryReview(request,env,getSession);
    if(url.pathname==='/api/family/owner-review'||url.pathname.startsWith('/api/family/owner-review/'))return await handleSecureOwnerReview(request,env,await getSession(request,env));
    if(url.pathname.startsWith("/api/family/recovery-history/"))return await handleRecoveryHistoryReview(request,env,getSession);
    if(url.pathname.startsWith("/api/family/recovery-reconciliation/"))return await handleRecoveryReconciliation(request,env,getSession);
    if(url.pathname.startsWith(PHOTO_V2_FIXTURE_BASE)){
      if(url.origin===PHOTO_V2_PRODUCTION_ORIGIN)return await handleProductionPhotoV2(request,env,{
        getSession,decrypt:value=>decryptSecret(value,env),
        approveArchive:async(bytes,mime)=>{
          const result=await moderatePhotoV2(
            env.OPENAI_API_KEY,
            "data:"+mime+";base64,"+bytesToBase64(bytes),
            {fetcher:fetch,...moderationPolicyOptions(env)}
          );
          return result;
        },geoFetcher:fetch
      });
      return await handleLocalPhotoV2Fixture(request,env,getSession);
    }
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "Allow": "GET, POST, OPTIONS" } });
    if (url.pathname === "/api/health" && request.method === "GET") return json({ ok: true, service: "joyfulnest-api" });
    const mutating = ["POST", "PUT", "PATCH", "DELETE"].includes(request.method);
    if (mutating && !validOrigin(request, env)) return json({ error: "Invalid request origin." }, 403);
    try {
      // Member-specific restrictions only subtract access; they never grant a role new privileges.
      if(!["GET","HEAD","OPTIONS"].includes(request.method)){
        const p=url.pathname;
        const permission=p.startsWith("/api/family/rooms/calendar")?"calendarWrite":p.startsWith("/api/family/rooms/kitchen")?"kitchenWrite":p.startsWith("/api/family/whiteboard")?"whiteboardWrite":p.startsWith("/api/family/hub/posts")&&request.method==="POST"?"hubPost":p==="/api/memories/upload"||p.startsWith("/api/memories/upload-sessions")?"memoryUpload":null;
        if(permission){const member=await getSession(request,env);if(member&&["parent","child"].includes(member.role)){const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key=? AND scope='platform'").bind("auth.permissions."+member.family_id+"."+member.user_id).first();let denied=[];try{denied=JSON.parse(row?.value_json||"{}").denied||[]}catch{}if(Array.isArray(denied)&&denied.includes(permission))return json({error:"Your family owner has restricted this action."},403);}}
      }
      if (url.pathname === "/api/platform/appearance") return await handlePlatformAppearance(request,env);
      if (url.pathname === "/api/admin/email") return await handleEmailAdmin(request,env,await getSession(request,env),{encrypt:value=>encryptSecret(value,env)});
      if (url.pathname === "/api/admin/appearance") return await handlePlatformAppearance(request,env,await getSession(request,env));
      if (url.pathname === "/api/admin/storage/audit") return await storageConsistencyAudit(request,env,await getSession(request,env));
      if (url.pathname === "/api/admin/storage") return await storageAdmin(request,env,await getSession(request,env));
      if (url.pathname === "/api/admin/family-beta") return await handleFamilyBetaAdmin(request,env,await getSession(request,env));
      if (url.pathname === "/api/admin/memory-intelligence") return await getAdminMemoryAccess(request,env,await getSession(request,env));
      if(url.pathname.startsWith("/api/family/hub/device/")){
        if(!deviceStageConfigured(env,request))return json({error:"Device photo pilot unavailable."},404);
        const session=await getSession(request,env);
        const response=await handleDeviceStage(request,env,session,{getConnection:getDriveConnection,getToken:getDriveAccessToken,request:budgetedDriveFetch,checkCapacity:uploadStorageGuard,approvePhoto:bytes=>approveHubDevicePhoto(env,bytes,"image/webp",session?.family_id)});
        if(url.pathname.endsWith("/publish")&&response.status===201)ctx.waitUntil(dispatchEvents(env.DB,20,(ids,signals)=>notifyDeliveredEvents(env,ids,signals)).catch(()=>console.warn("Event dispatch deferred")));
        return response;
      }
      // Private routes require an active non-guest membership, including signed media links.
      if (url.pathname !== "/api/drive/callback" && /^\/(?:api\/(?:memories|memory-albums|drive|family\/hub)(?:\/|$)|media\/family\/)/.test(url.pathname)) {
        const access = await getSession(request, env);
        if (!access) return json({ error: "Unauthorized." }, 401);
        if (access.role === "guest" && !["/api/family/hub/posts","/api/family/hub/interactions","/api/family/hub/post-media"].includes(url.pathname)) return json({ error: "Family directory access only." }, 403);
        if (url.pathname.startsWith("/media/family/") && url.pathname.split("/")[3] !== access.family_id) return json({ error: "Memory not found." }, 404);
      }
      if (["/api/platform/content","/api/admin/content"].includes(url.pathname)) return await handlePortalCopy(request,env,url.pathname==="/api/admin/content"?await getSession(request,env):null);
      if(url.pathname==="/api/family/appearance/profile-photo"&&request.method==="POST")return await handleProfilePhotoUpload(request,env,await getSession(request,env));
      const profileAssetMatch=url.pathname.match(/^\/api\/family\/appearance\/photo\/([a-f0-9-]{36})$/);
      if(profileAssetMatch&&request.method==="GET")return await handleProfilePhotoContent(request,env,await getSession(request,env),profileAssetMatch[1]);
      if (url.pathname==="/api/family/appearance") return await handleSpaceCustomization(request,env,await getSession(request,env));
      const interactionMatch=url.pathname.match(/^\/api\/family\/memory-interactions\/([^/]+)$/);if(interactionMatch)return await handleMemoryInteractions(request,env,await getSession(request,env),interactionMatch[1],{notify:ids=>ctx.waitUntil(notifyInboxes(env,ids)),waitUntil:job=>ctx.waitUntil(job),json,readJson,guestAllowed});
      const audienceMatch=url.pathname.match(/^\/api\/family\/album-audience\/([^/]+)$/);if(audienceMatch)return await handleAlbumAudience(request,env,await getSession(request,env),audienceMatch[1]);
      const guestMemoryMatch=url.pathname.match(/^\/api\/family\/shared-memories(?:\/([^/]+))?$/);if(guestMemoryMatch&&request.method==="GET")return await handleGuestMemories(request,env,await getSession(request,env),guestMemoryMatch[1]);
      if (url.pathname === "/api/family/relations") return await handleFamilyRelations(request,env,await getSession(request,env),{json,readJson});
      if (url.pathname === "/api/family/persons") return await handleFamilyPersons(request,env,await getSession(request,env),{json,readJson});
      if (url.pathname.startsWith("/api/family/rooms/")) {
        const session = await getSession(request, env);
        return await handleFamilyRooms(request, env, session, ctx);
      }
      if (url.pathname === "/api/family/whiteboard" || url.pathname.startsWith("/api/family/whiteboard/")) {
        const session = await getSession(request, env);
        return await handleFamilyWhiteboard(request, env, session, ctx);
      }
      if (url.pathname === "/api/family/weather") {
        const session = await getSession(request, env);
        return await handleFamilyWeather(request, env, session);
      }
      if (url.pathname === "/api/family/home" && request.method === "GET") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleFamilyHome(request, env, session);
      }
      if (url.pathname.startsWith("/api/auth/")) {const result=await registrationHandlers({ctx,json,readJson,validOrigin,validEmail,randomBytes,toHex,sha256,passwordHash,createSession,sessionCookie,cookieValue,getSession,safeEqual,queueInvitationEmail,verifyRecoveryDrivePage,runRecoveryPipeline})(request,env);if(result)return result;}
      if (url.pathname === "/api/auth/bootstrap" && request.method === "POST") return await handleBootstrap(request, env);
      if (url.pathname === "/api/auth/login" && request.method === "POST") return await handleLogin(request, env);
      if (url.pathname === "/api/auth/me" && request.method === "GET") return await handleMe(request, env);
      if(url.pathname==="/api/family/hub/live"&&request.method==="GET"){
        if(!validOrigin(request,env)||request.headers.get("Upgrade")?.toLowerCase()!=="websocket")return json({error:"Invalid connection."},403);
        return connectHub(request,env,await getSession(request,env));
      }
      if (url.pathname === "/api/family/hub/post-media" && request.method === "GET") {
        const session=await getSession(request,env);
        if(!session)return json({error:"Unauthorized."},401);
        if(!await familyFeedAllowed(env,session))return feedDenied();
        const id=url.searchParams.get("postId");
        if(!id||id.length>128)return json({error:"Invalid post."},400);
        const visible=await (await handleListFamilyHubPosts(env,session,id,null,deviceFamilyAllowed(env,request,session))).json();
        const post=visible.posts?.find(p=>p.id===id);
        const photoId=url.searchParams.get('photoId');
        const mediaId=photoId===null?post?.memoryId:(hubPhotosEnabled(env)?hubPhotoMediaId(post,photoId):null);
        if(!mediaId)return json({error:"Memory not found."},404);
        const response=await handleServeApprovedMemory(request,env,session,mediaId,true,async fresh=>{
          const latest=await (await handleListFamilyHubPosts(env,fresh,id,null,deviceFamilyAllowed(env,request,fresh))).json();
          const current=latest.posts?.find(p=>p.id===id);
          const linked=photoId===null?current?.memoryId:(hubPhotosEnabled(env)?hubPhotoMediaId(current,photoId):null);
          return linked===mediaId;
        });
        const headers=new Headers(response.headers);headers.set("Cache-Control","private, no-store");
        return new Response(response.body,{status:response.status,headers});
      }
      if (url.pathname === "/api/family/hub/interactions") {
        const session=await getSession(request,env);
        if(!session)return json({error:"Unauthorized."},401);
        if(!await familyFeedAllowed(env,session))return feedDenied();
        const id=url.searchParams.get("postId");
        if(!id||id.length>128)return json({error:"Invalid post."},400);
        const interactionPost=await hubPostVisibleForInteractions(env,session,id);
        if(!interactionPost)return json({error:"Post not found."},404);
        let interactionChanged=false;
        if(request.method==="POST"){
          const data=await readJson(request);
          const body=typeof data.body==="string"?data.body.trim():"";
          if(!body||body.length>2000)return json({error:"A comment must contain 1–2000 characters."},400);
          await env.DB.prepare("INSERT INTO hub_post_comments(id,family_id,post_id,author_user_id,body,created_at) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),session.family_id,id,session.user_id,body,new Date().toISOString()).run();
          interactionChanged=true;
        }else if(request.method==="PUT"){
          const data=await readJson(request);
          if(typeof data.active!=="boolean")return json({error:"Invalid reaction."},400);
          const result=data.active
            ? await env.DB.prepare("INSERT OR IGNORE INTO hub_post_reactions(family_id,post_id,user_id,created_at) VALUES(?,?,?,?)").bind(session.family_id,id,session.user_id,new Date().toISOString()).run()
            : await env.DB.prepare("DELETE FROM hub_post_reactions WHERE family_id=? AND post_id=? AND user_id=?").bind(session.family_id,id,session.user_id).run();
          interactionChanged=Boolean(result.meta?.changes);
        }else if(request.method==="DELETE"){
          const commentId=url.searchParams.get("commentId"), reactionUserId=url.searchParams.get("reactionUserId");
          const admin=["owner","admin"].includes(session.role), now=new Date().toISOString();
          if(Boolean(commentId)===Boolean(reactionUserId))return json({error:"Specify one interaction."},400);
          const target=commentId||reactionUserId;
          if(target.length>128)return json({error:"Invalid interaction."},400);
          const result=await env.DB.batch([
            env.DB.prepare(commentId?"INSERT INTO audit_logs (id,family_id,actor_user_id,action,target_type,target_id,created_at) SELECT ?,family_id,?,'admin_delete','comment',id,? FROM hub_post_comments WHERE family_id=? AND post_id=? AND id=? AND author_user_id<>? AND ?=1":"INSERT INTO audit_logs (id,family_id,actor_user_id,action,target_type,target_id,created_at) SELECT ?,family_id,?,'admin_delete','reaction',user_id,? FROM hub_post_reactions WHERE family_id=? AND post_id=? AND user_id=? AND user_id<>? AND ?=1").bind(crypto.randomUUID(),session.user_id,now,session.family_id,id,target,session.user_id,admin?1:0),
            env.DB.prepare(commentId?"DELETE FROM hub_post_comments WHERE family_id=? AND post_id=? AND id=? AND (author_user_id=? OR ?=1)":"DELETE FROM hub_post_reactions WHERE family_id=? AND post_id=? AND user_id=? AND (user_id=? OR ?=1)").bind(session.family_id,id,target,session.user_id,admin?1:0)
          ]);
          if(!result[1]?.meta?.changes)return json({error:"Interaction not found."},404);
          interactionChanged=true;
        }else if(request.method!=="GET")return json({error:"Method not allowed."},405);

        if(interactionChanged&&env.HUB_LIVE){
          ctx.waitUntil((async()=>{
            const guestView=interactionPost.audience==="guests"
              ? await (await handleListFamilyHubPosts(
                  env,{...session,role:"guest"},id
                )).json()
              : null;
            const guestVisible=Boolean(
              guestView?.posts?.some(p=>p.id===id)
            );
            const recipients=await env.DB.prepare(`
              SELECT fm.user_id AS id
              FROM family_members fm
              JOIN users u ON u.id=fm.user_id
              WHERE fm.family_id=?
              AND fm.status='active'
              AND u.status='active'
              AND (fm.role<>'guest' OR ?=1)
            `).bind(session.family_id,guestVisible?1:0).all();
            await notifyHubInteractions(
              env,
              (recipients.results||[]).map(r=>r.id),
              session.family_id
            );
          })().catch(()=>console.warn(
            "Hub interaction signal unavailable"
          )));
        }
        const comments=await env.DB.prepare("SELECT c.id,c.body,c.created_at AS createdAt,c.author_user_id AS authorId,u.display_name AS authorName FROM hub_post_comments c JOIN users u ON u.id=c.author_user_id JOIN family_members fm ON fm.user_id=u.id AND fm.family_id=c.family_id AND fm.status='active' WHERE c.family_id=? AND c.post_id=? AND u.status='active' ORDER BY c.created_at DESC,c.id DESC LIMIT 100").bind(session.family_id,id).all();
        const reactions=await env.DB.prepare("SELECT COUNT(*) AS count,COALESCE(MAX(r.user_id=?),0) AS mine FROM hub_post_reactions r JOIN family_members fm ON fm.user_id=r.user_id AND fm.family_id=r.family_id AND fm.status='active' JOIN users u ON u.id=r.user_id AND u.status='active' WHERE r.family_id=? AND r.post_id=?").bind(session.user_id,session.family_id,id).first();
        return json({comments:(comments.results||[]).reverse(),count:reactions.count,mine:!!reactions.mine});
      }
      if (url.pathname === "/api/family/hub/posts" && request.method === "GET") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        if(url.searchParams.get("head")==="1"){
          if(session.role==="guest")return json({error:"Family members only."},403);
          const latest=await env.DB.prepare(`SELECT p.id FROM family_hub_posts p
            JOIN users u ON u.id=p.author_user_id AND u.status='active'
            JOIN family_members fm ON fm.family_id=p.family_id AND fm.user_id=p.author_user_id AND fm.status='active'
            WHERE p.family_id=? AND p.deleted_at IS NULL AND p.visibility='family'
            ORDER BY p.created_at DESC LIMIT 1`).bind(session.family_id).first();
          return json({id:latest?.id||null});
        }
        return await handleListFamilyHubPosts(env, session, url.searchParams.get('postId'),url.searchParams.get('after'),deviceFamilyAllowed(env,request,session),photoV2UiConfigured(env,request,session));
      }
      if (url.pathname === "/api/family/hub/posts" && request.method === "DELETE") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        if(!await familyFeedAllowed(env,session))return feedDenied();
        const id = url.searchParams.get("postId");
        if (!id || id.length > 128) return json({error:"Invalid post."},400);
        const admin=["owner","admin"].includes(session.role), now=new Date().toISOString();
        const result=await env.DB.batch([
          env.DB.prepare("INSERT INTO audit_logs (id,family_id,actor_user_id,action,target_type,target_id,created_at) SELECT ?,family_id,?,'admin_delete','post',id,? FROM family_hub_posts WHERE id=? AND family_id=? AND author_user_id<>? AND deleted_at IS NULL AND ?=1").bind(crypto.randomUUID(),session.user_id,now,id,session.family_id,session.user_id,admin?1:0),
          env.DB.prepare("UPDATE family_hub_posts SET deleted_at=?,updated_at=? WHERE id=? AND family_id=? AND (author_user_id=? OR ?=1) AND deleted_at IS NULL").bind(now,now,id,session.family_id,session.user_id,admin?1:0),
          env.DB.prepare("DELETE FROM hub_post_comments WHERE family_id=? AND post_id=? AND EXISTS (SELECT 1 FROM family_hub_posts WHERE family_id=? AND id=? AND deleted_at=? AND (author_user_id=? OR ?=1))").bind(session.family_id,id,session.family_id,id,now,session.user_id,admin?1:0),
          env.DB.prepare("DELETE FROM hub_post_reactions WHERE family_id=? AND post_id=? AND EXISTS (SELECT 1 FROM family_hub_posts WHERE family_id=? AND id=? AND deleted_at=? AND (author_user_id=? OR ?=1))").bind(session.family_id,id,session.family_id,id,now,session.user_id,admin?1:0),
          env.DB.prepare("DELETE FROM notifications WHERE family_id=? AND event_type='family_post' AND resource_id=? AND EXISTS (SELECT 1 FROM family_hub_posts WHERE family_id=? AND id=? AND deleted_at=? AND (author_user_id=? OR ?=1))").bind(session.family_id,id,session.family_id,id,now,session.user_id,admin?1:0),
          ...(hubPhotosEnabled(env)?[env.DB.prepare("DELETE FROM app_settings WHERE family_id=? AND scope='family' AND key=? AND EXISTS (SELECT 1 FROM family_hub_posts WHERE family_id=? AND id=? AND deleted_at=? AND (author_user_id=? OR ?=1))").bind(session.family_id,'hub.photos.'+id,session.family_id,id,now,session.user_id,admin?1:0)]:[])
        ]);
        return result[1]?.meta?.changes ? json({ok:true}) : json({error:"Post not found."},404);
      }
      if (url.pathname === "/api/family/hub/posts" && request.method === "POST") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleCreateFamilyHubPost(request, env, session, ctx);
      }
      if (url.pathname === "/api/family/presence" && request.method==="POST") return await handleFamilyPresence(request,env,await getSession(request,env));
      if (url.pathname === "/api/family/members" && request.method === "GET") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleListFamilyMembers(env, session);
      }
      if (url.pathname === "/api/family/profile" && request.method === "PATCH") { const session = await getSession(request, env); if (!session) return json({ error: "Unauthorized." }, 401); return await handleUpdateFamilyProfile(request, env, session); }

      if (url.pathname === "/api/drive/callback" && request.method === "GET") {
        return await handleDriveCallback(request, env);
      }
      if (url.pathname === "/api/drive/connect" && request.method === "GET") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleDriveConnect(request, env, session);
      }
      if(url.pathname==="/api/drive/pool"){
        const session=await getSession(request,env);if(!session)return json({error:"Unauthorized."},401);
        return await handleDrivePool(request,env,session);
      }
      if (url.pathname === "/api/drive/status" && request.method === "GET") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleDriveStatus(env, session);
      }
      if (url.pathname === "/api/drive/disconnect" && request.method === "DELETE") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleDriveDisconnect(env, session, ctx);
      }


      if(url.pathname.startsWith("/__jn_photo_v2_internal_edge/")||url.pathname.startsWith("/__joyfulnest_private_media_cache/"))return json({error:"Not found."},404);
      const signedMediaMatch = url.pathname.match(/^\/media\/family\/([^/]+)\/([^/]+)\/(image|video|thumbnail|viewer)\/(\d+)\/([A-Za-z0-9_-]+)$/);
      if (signedMediaMatch && request.method === "GET") {
        return await handleServeSignedFamilyMedia(request, env, signedMediaMatch[1], signedMediaMatch[2], signedMediaMatch[3], signedMediaMatch[4], signedMediaMatch[5]);
      }
      if(url.pathname==="/api/memories/metadata-access"&&request.method==="GET"){
        const session=await getSession(request,env);
        return json({enabled:await memoryIntelligenceEnabled(env,session.family_id)});
      }
      const importMatch=url.pathname.match(/^\/api\/memory-albums\/([^/]+)\/import-metadata$/);
      if(importMatch&&request.method==="POST"){
        const session=await getSession(request,env);
        if(!session)return json({error:"Unauthorized."},401);
        if(!["owner","family_admin"].includes(session.role)||!await memoryIntelligenceEnabled(env,session.family_id))return json({error:"Metadata import is not enabled for this family."},403);
        const albumId=importMatch[1],body=await readJson(request),offset=Number(body.offset||0);
        if(!Number.isSafeInteger(offset)||offset<0)return json({error:"Invalid offset."},400);
        const album=await env.DB.prepare("SELECT id FROM family_memory_albums WHERE id=? AND family_id=?").bind(albumId,session.family_id).first();
        if(!album)return json({error:"Album not found."},404);
        const rows=await env.DB.prepare("SELECT id,drive_file_id,photo_date FROM family_media WHERE album_id=? AND family_id=? AND moderation_status='approved' AND media_type='image' ORDER BY id LIMIT 5 OFFSET ?").bind(albumId,session.family_id,offset).all();
        let token=null;try{token=await getDriveAccessToken(env,session.family_id,albumId)}catch{/* Saved GPS can still be resolved without Drive access. */}
        let updated=0,failed=0;const placeStats={};
        for(const item of rows.results||[]){
          let data={};try{if(!token)failed++;else{const response=await googleApi(env,session.family_id,token,"/files/"+encodeURIComponent(item.drive_file_id)+"?fields=imageMediaMetadata(time,location)");if(response.ok)data=await response.json();else failed++;}}catch{failed++;}
          try{if(await importDriveMetadata(env,session,item,data.imageMediaMetadata,{allowLocation:true,report:status=>{placeStats[status]=(placeStats[status]||0)+1;}}))updated++;}catch{failed++;}
        }
        await clearFamilyMemoryListCaches(request,session.family_id);
        const processed=(rows.results||[]).length;
        return json({processed,updated,failed,placeStats,nextOffset:processed===5?offset+5:null});
      }
      if(url.pathname==="/api/memories/upload-batch/complete"&&request.method==="POST"){
        const session=await getSession(request,env);
        if(!session||session.role==="guest")return json({error:"Unauthorized."},403);
        const batchId=uploadBatchId((await readJson(request)).batchId);
        if(!batchId)return json({error:"Invalid upload batch."},400);
        const result=await finishMemoryUploadBatch(env.DB,{familyId:session.family_id,actorId:session.user_id,batchId,now:new Date().toISOString()});
        if(result.meta?.changes){ctx.waitUntil(dispatchEvents(env.DB,20,(ids,signals)=>notifyDeliveredEvents(env,ids,signals)).catch(()=>console.warn("Memory event dispatch deferred")));}
        return json({ok:true});
      }
      if (url.pathname === "/api/memories/upload-sessions" && request.method === "POST") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleCreateMemoryUploadSession(request, env, session);
      }
      const uploadSessionMatch = url.pathname.match(/^\/api\/memories\/upload-sessions\/([^/]+)\/(status|complete|chunk)$/);
      if (uploadSessionMatch && request.method === "GET" && uploadSessionMatch[2] === "status") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleMemoryUploadSessionStatus(env, session, uploadSessionMatch[1]);
      }
      if (uploadSessionMatch && request.method === "POST" && uploadSessionMatch[2] === "chunk") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleMemoryUploadSessionChunk(request, env, session, uploadSessionMatch[1]);
      }
      if (uploadSessionMatch && request.method === "POST" && uploadSessionMatch[2] === "complete") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleCompleteMemoryUploadSession(request, env, session, uploadSessionMatch[1], ctx);
      }
      if(url.pathname==="/api/memories/on-this-day"&&request.method==="GET"){
        const session=await getSession(request,env);if(!session||session.role==="guest")return json({error:"Unauthorized."},403);
        const date=url.searchParams.get("date")||"";
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+"T00:00:00Z"))||new Date(date+"T00:00:00Z").toISOString().slice(0,10)!==date)return json({error:"Invalid date."},400);
        return await handleListApprovedMemories(request,env,session,date);
      }
      if(url.pathname==="/api/memories/photo-storage"&&request.method==="GET"){const session=await getSession(request,env);if(!session||session.role==="guest")return json({error:"Unauthorized."},403);return json({...await cacheStatus(env,session.family_id),owner:session.role==="owner",driveUsage:photoPilotEnabled(env)?await driveUsage(env,session.family_id):null});}
      if(url.pathname==="/api/memories/archive-photos"&&request.method==="POST"){const session=await getSession(request,env);if(!session||session.role!=="owner"||request.headers.get("Origin")!==url.origin)return json({error:"Unauthorized."},403);try{return json(await archivePilot(env,session,getDriveAccessToken,googleApi));}catch(error){return json({error:"Archive could not be verified. Your memories are unchanged."},409);}}
      if (url.pathname === "/api/memories/upload" && request.method === "POST") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleMemoryUpload(request, env, session, ctx);
      }
      if (url.pathname === "/api/memories" && request.method === "GET") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        if(session.role==="guest")return json({error:"Forbidden."},403);
        const reqLimit = url.searchParams.get("limit");
        const filtered = url.searchParams.has("mediaId") || url.searchParams.has("albumId") || url.searchParams.has("mediaType") || url.searchParams.has("sort") || (reqLimit !== null && reqLimit !== "48");
        const firstPage = !filtered && (!url.searchParams.has("offset") || url.searchParams.get("offset") === "0");
        const usePrivateCache = PRIVATE_CACHE_RUNTIME() && firstPage && url.searchParams.get("fresh") !== "1";
        const ck = session.family_id + ":" + session.role + ":48";
        if (usePrivateCache) {
          const hit = memoriesListCache.get(ck);
          if (hit && hit.until > Date.now()) {
            return new Response(hit.body, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" } });
          }
        }
        const result = await handleListApprovedMemories(request, env, session);
        if (usePrivateCache && result.ok) {
          const bodyText = await result.clone().text();
          if (memoriesListCache.size >= 300) {
            const t = Date.now();
            for (const [k, v] of memoriesListCache) { if (v.until <= t) memoriesListCache.delete(k); }
          }
          memoriesListCache.set(ck, { body: bodyText, until: Date.now() + MEMORIES_LIST_CACHE_TTL_MS });
        }
        return result;
      }

      const viewerImageMatch = url.pathname.match(/^\/api\/memories\/([^/]+)\/viewer$/);
      if (viewerImageMatch && request.method === "GET") {
        const session = await getSession(request, env);
        if (!session) return json({error:"Unauthorized."},401);
        if (session.role === "guest") return json({error:"Forbidden."},403);
        const media = await env.DB.prepare("SELECT id, album_id, drive_file_id, thumbnail_drive_file_id, viewer_drive_file_id, mime_type, file_name, moderation_status, media_type FROM family_media WHERE id=? AND family_id=? AND moderation_status='approved' AND media_type='image'").bind(viewerImageMatch[1],session.family_id).first();
        if (!media) return json({error:"Memory not found."},404);
        return await handleServeSignedFamilyMedia(request,env,session.family_id,media.id,"viewer",0,"",media);
      }
      if (viewerImageMatch && request.method === "POST") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleSaveMemoryViewerImage(request, env, session, viewerImageMatch[1]);
      }
      if(url.pathname==="/api/memory-albums/merge-duplicate"&&request.method==="POST"){
        const session=await getSession(request,env);if(!session)return json({error:"Unauthorized."},401);
        return await memoryMutationResponse(env,session,ctx,await handleMergeDuplicateMemory(request,env,session,ctx));
      }
      const mediaEditMatch = url.pathname.match(/^\/api\/memories\/([^/]+)$/);
      if (mediaEditMatch && request.method === "PATCH") { const session = await getSession(request, env); if (!session) return json({ error: "Unauthorized." }, 401); if(session.role==="guest")return json({error:"Forbidden."},403); return await memoryMutationResponse(env,session,ctx,await handleUpdateMemory(request, env, session, mediaEditMatch[1])); }
      if (mediaEditMatch && request.method === "DELETE") { const session = await getSession(request, env); if (!session) return json({ error: "Unauthorized." }, 401); if(session.role==="guest")return json({error:"Forbidden."},403); return await memoryMutationResponse(env,session,ctx,await handleDeleteMemory(request, env, session, mediaEditMatch[1], ctx)); }
      const albumV2SourceMatch = url.pathname.match(/^\/api\/memory-albums\/([^/]+)\/v2-source$/);
      if (albumV2SourceMatch && request.method === "GET") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleReadMemoryAlbumV2Source(env, session, albumV2SourceMatch[1]);
      }
      const albumPreparationMatch = url.pathname.match(/^\/api\/memory-albums\/([^/]+)\/preparation$/);
      if (albumPreparationMatch && ["GET", "POST"].includes(request.method)) {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleMemoryAlbumPreparation(request, env, session, albumPreparationMatch[1]);
      }
      const albumPdfMatch = url.pathname.match(/^\/api\/memory-albums\/([^/]+)\/book\.pdf$/);
      if (albumPdfMatch && request.method === "GET") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleReadMemoryAlbumBookPdf(env, session, albumPdfMatch[1]);
      }
      if (albumPdfMatch && request.method === "POST") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleUploadMemoryAlbumBookPdf(request, env, session, albumPdfMatch[1]);
      }
      if (url.pathname === "/api/memory-albums/hash-backfill" && request.method === "POST") {
        const session=await getSession(request,env);
        if(!session)return json({error:"Unauthorized."},401);
        return await handleBackfillAlbumHashes(request,env,session);
      }
      const albumEditMatch = url.pathname.match(/^\/api\/memory-albums\/([^/]+)$/);
      if (albumEditMatch && request.method === "PATCH") { const session = await getSession(request, env); if (!session) return json({ error: "Unauthorized." }, 401); if(session.role==="guest")return json({error:"Forbidden."},403); return await memoryMutationResponse(env,session,ctx,await handleUpdateMemoryAlbum(request, env, session, albumEditMatch[1])); }
      if (albumEditMatch && request.method === "DELETE") { const session = await getSession(request, env); if (!session) return json({ error: "Unauthorized." }, 401); if(session.role==="guest")return json({error:"Forbidden."},403); return await memoryMutationResponse(env,session,ctx,await handleDeleteMemoryAlbum(request, env, session, albumEditMatch[1], ctx)); }
      if (url.pathname === "/api/memory-albums" && request.method === "POST") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        if(session.role==="guest")return json({error:"Forbidden."},403); return await memoryMutationResponse(env,session,ctx,await handleCreateMemoryAlbum(request, env, session));
      }
      if (url.pathname === "/api/memory-albums" && request.method === "GET") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        if (session.role === "guest") return json({error:"Forbidden."},403);
        const usePrivateCache = PRIVATE_CACHE_RUNTIME() && url.searchParams.get("fresh") !== "1";
        const ck = session.family_id + ":" + session.role;
        if (usePrivateCache) {
          const hit = albumsListCache.get(ck);
          if (hit && hit.until > Date.now()) {
            return new Response(hit.body, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" } });
          }
        }
        const rows = await env.DB.prepare(`
          SELECT a.id, a.name, a.about_notes AS aboutNotes, a.moment_date AS momentDate,
                 a.book_style AS bookStyle, a.created_by AS creatorId,
                 CASE WHEN oc.album_id IS NOT NULL THEN 1 ELSE 0 END AS hasOtherContributors,
                 CASE WHEN pu.album_id IS NOT NULL THEN 1 ELSE 0 END AS hasPendingUploads,
                 a.created_at AS createdAt, a.updated_at AS updatedAt
          FROM family_memory_albums a
          LEFT JOIN (
            SELECT m.album_id, 1 AS flag
            FROM family_media m
            JOIN family_memory_albums aa ON aa.id = m.album_id AND aa.family_id = m.family_id
            WHERE m.family_id = ? AND m.uploaded_by IS NOT aa.created_by
            GROUP BY m.album_id
          ) oc ON oc.album_id = a.id
          LEFT JOIN (
            SELECT u.album_id, 1 AS flag
            FROM memory_upload_sessions u
            WHERE u.family_id = ? AND u.status = 'pending'
            GROUP BY u.album_id
          ) pu ON pu.album_id = a.id
          LEFT JOIN (
            SELECT j.album_id, 1 AS flag
            FROM memory_delete_jobs j
            WHERE j.family_id = ? AND j.job_type = 'album' AND j.status IN ('pending','retry')
            GROUP BY j.album_id
          ) dj ON dj.album_id = a.id
          WHERE a.family_id = ? AND a.deletion_state = 'active' AND dj.album_id IS NULL
          ORDER BY a.name COLLATE NOCASE
        `).bind(session.family_id, session.family_id, session.family_id, session.family_id).all();
        const configPrefix = "memory_album_config:" + session.family_id + ":";
        const albumBookPrefix = "memory_album_book:" + session.family_id + ":";
        const coverPrefix = "album_cover:" + session.family_id + ":";
        const settingRows = await env.DB.prepare(`
          SELECT key, value_json FROM app_settings WHERE family_id = ? AND scope = 'family' AND key >= ? AND key < ?
          UNION ALL
          SELECT key, value_json FROM app_settings WHERE family_id = ? AND scope = 'family' AND key >= ? AND key < ?
          UNION ALL
          SELECT key, value_json FROM app_settings WHERE family_id = ? AND scope = 'family' AND key >= ? AND key < ?
        `).bind(
          session.family_id, configPrefix, configPrefix.slice(0, -1) + ";",
          session.family_id, albumBookPrefix, albumBookPrefix.slice(0, -1) + ";",
          session.family_id, coverPrefix, coverPrefix.slice(0, -1) + ";"
        ).all();
        const bookConfigs = new Map();
        const preparations = new Map();
        const covers = new Map();
        for (const row of settingRows.results || []) {
          try {
            if (row.key.startsWith(configPrefix)) {
              bookConfigs.set(row.key.slice(configPrefix.length), normalizeMemoryBookConfig(JSON.parse(row.value_json)));
            } else if (row.key.startsWith(albumBookPrefix)) {
              preparations.set(row.key.slice(albumBookPrefix.length), JSON.parse(row.value_json));
            } else if (row.key.startsWith(coverPrefix)) {
              covers.set(row.key.slice(coverPrefix.length), JSON.parse(row.value_json));
            }
          } catch (_) {}
        }
        const locationDetails=await readMemoryMetadataMap(env,session.family_id,"album",(rows.results||[]).map(album=>album.id));
        const albums = (rows.results || []).map(album => {
          const stored = preparations.get(album.id) || { status: "not_bound", activeVersion: 0, activeManifest: null };
          // Recover legacy auto-preparation records written before the explicit Bind workflow.
          const preparation = stored.status === "preparing" && !Array.isArray(stored.workingPages)
            ? { ...stored, status: stored.activeManifest ? "needs_binding" : "not_bound",
                pendingVersion: null, pendingManifest: null, error: null }
            : stored;
          return { ...album, coverMediaId:covers.get(album.id)?.id||covers.get(album.id)||null, coverCrop:covers.get(album.id)?.crop||null, location:locationDetails.get(album.id)?.location||"", story: album.aboutNotes || "", description: album.aboutNotes || "", bookConfig: bookConfigs.get(album.id) || normalizeMemoryBookConfig({}), preparation };
        });
        const enrichedAlbums = await enrichCanonicalAlbums(env, request, session, albums);
        const result = json({ albums: enrichedAlbums });
        if (usePrivateCache && result.ok) {
          const bodyText = await result.clone().text();
          if (albumsListCache.size >= 300) {
            const t = Date.now();
            for (const [k, v] of albumsListCache) { if (v.until <= t) albumsListCache.delete(k); }
          }
          albumsListCache.set(ck, { body: bodyText, until: Date.now() + ALBUMS_LIST_CACHE_TTL_MS });
        }
        return result;
      }
      if (url.pathname === "/api/memories/moderation" && request.method === "POST") {
        // The verified upload workflow is the only supported media registration path.
        return json({ error: "Legacy media registration is retired. Use the verified memory upload workflow.", code: "LEGACY_UPLOAD_RETIRED" }, 410);
      }

      const mediaModerationMatch = url.pathname.match(/^\/api\/memories\/([^/]+)\/moderate$/);
      if (mediaModerationMatch && request.method === "POST") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleModerateMemory(request, env, session, mediaModerationMatch[1]);
      }
      const memoryThumbnailMatch = url.pathname.match(/^\/api\/memories\/([^/]+)\/thumbnail$/);
      if(memoryThumbnailMatch && request.method==="POST"){
        const session=await getSession(request,env);if(!session)return json({error:"Unauthorized."},401);
        return await handleSaveMemoryThumbnail(request,env,session,memoryThumbnailMatch[1]);
      }
      if(memoryThumbnailMatch && request.method==="GET"){
        const session=await getSession(request,env);if(!session)return json({error:"Unauthorized."},401);
        if(session.role==="guest")return json({error:"Forbidden."},403);
        const media=await env.DB.prepare("SELECT id, album_id, drive_file_id, thumbnail_drive_file_id, viewer_drive_file_id, mime_type, file_name, moderation_status, media_type FROM family_media WHERE id=? AND family_id=? AND moderation_status='approved'").bind(memoryThumbnailMatch[1],session.family_id).first();
        if(!media)return json({error:"Memory not found."},404);
        return await handleServeSignedFamilyMedia(request,env,session.family_id,media.id,"thumbnail",0,"",media);
      }
      const originalStatusMatch=url.pathname.match(/^\/api\/memories\/([^/]+)\/original-status$/);
      if(originalStatusMatch&&request.method==="GET"){const session=await getSession(request,env);if(!session)return json({error:"Unauthorized."},401);return await handleOriginalStatus(env,session,originalStatusMatch[1]);}
      const memoryContentMatch = url.pathname.match(/^\/api\/memories\/([^/]+)\/content$/);
      if (memoryContentMatch && request.method === "GET") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        if(session.role==="guest"){
          return await handleGuestMemories(
            request,env,session,memoryContentMatch[1]
          );
        }
        return await handleServeApprovedMemory(request, env, session, memoryContentMatch[1]);
      }
      if (url.pathname === "/api/memories/moderation" && request.method === "GET") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleModerationQueue(request, env, session);
      }
      const moderationReviewMatch = url.pathname.match(/^\/api\/memories\/([^/]+)\/review$/);
      if (moderationReviewMatch && request.method === "PATCH") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleReviewMemory(request, env, session, moderationReviewMatch[1]);
      }
      if (url.pathname === "/api/auth/logout" && request.method === "POST") return await handleLogout(request, env);
      return json({ error: "Not found." }, 404);
    } catch (error) {
      // Log the server-side cause for diagnosis; never log request bodies, tokens, or passwords.
      console.error("Joyfulnest API request failed", {
        method: request.method,
        path: url.pathname,
        errorName: error?.name || "Error",
        errorMessage: error?.message || String(error)
      });
      if(error?.code==="drive_reconnect_required"){
        return json({
          error:"Google Drive reconnection required. Ask your family owner to reconnect the Drive in Settings.",
          code:"drive_reconnect_required"
        },409);
      }
      if(error?.code==="drive_unavailable"){
        return json({
          error:"Google Drive is temporarily unavailable. Please try again later.",
          code:"drive_unavailable"
        },503);
      }
      return json({ error: "The request could not be completed.", requestId: crypto.randomUUID() }, 500);
    }
  }
};
