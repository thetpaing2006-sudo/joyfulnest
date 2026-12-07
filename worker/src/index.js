const SESSION_COOKIE = "jn_session";
const SESSION_DAYS = 7;
const PBKDF2_ITERATIONS = 100000;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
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
  return Boolean(origin && env.APP_ORIGIN && origin === env.APP_ORIGIN);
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
async function getSession(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token || token.length !== 64) return null;
  const tokenHash = await sha256(token);
  const now = new Date().toISOString();
  const row = await env.DB.prepare(`
    SELECT u.id AS user_id, u.email, u.display_name, fm.family_id, fm.role, f.name AS family_name,
           s.id AS session_id
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    JOIN family_members fm ON fm.user_id = u.id AND fm.family_id = s.family_id
    JOIN families f ON f.id = fm.family_id
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active' AND fm.status = 'active'
    LIMIT 1
  `).bind(tokenHash, now).first();
  return row || null;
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
    ORDER BY CASE fm.role WHEN 'owner' THEN 0 WHEN 'family_admin' THEN 1 ELSE 2 END
    LIMIT 1
  `).bind(email).first();
  const candidate = user ? await passwordHash(password, user.password_salt) : await passwordHash(password, "00000000000000000000000000000000");
  if (!user || !safeEqual(candidate, user.password_hash)) return json({ error: "Invalid email or password." }, 401);
  const token = await createSession(env.DB, user.id, user.family_id);
  return json({ ok: true, user: { id: user.id, email: user.email, displayName: user.display_name, role: user.role, familyName: user.family_name } }, 200, { "Set-Cookie": sessionCookie(token) });
}
async function handleMe(request, env) {
  const session = await getSession(request, env);
  if (!session) return json({ authenticated: false }, 401);
  return json({ authenticated: true, user: {
    id: session.user_id, email: session.email, displayName: session.display_name,
    familyId: session.family_id, familyName: session.family_name, role: session.role
  } });
}
async function handleUpdateFamilyProfile(request, env, session) {
  if (session.role !== "owner") return json({ error: "Only the family owner can change family settings." }, 403);
  const body = await readJson(request);
  const familyName = String(body.familyName || "").trim();
  if (familyName.length < 2 || familyName.length > 80) return json({ error: "Family name must be between 2 and 80 characters." }, 400);
  await env.DB.prepare("UPDATE families SET name = ? WHERE id = ?").bind(familyName, session.family_id).run();
  return json({ ok: true, familyName });
}

async function handleRegisterMemoryForModeration(request, env, session) {
  const body = await readJson(request);
  const driveFileId = String(body.driveFileId || "").trim();
  const fileName = String(body.fileName || "").trim().slice(0, 180);
  const mimeType = String(body.mimeType || "").trim().toLowerCase();
  const albumId = body.albumId == null ? null : String(body.albumId).trim().slice(0, 100);
  const mediaType = mimeType.startsWith("image/") ? "image" : mimeType.startsWith("video/") ? "video" : "";
  if (!driveFileId || driveFileId.length > 256 || !mediaType || !fileName) {
    return json({ error: "A valid Google Drive file, image/video MIME type and file name are required." }, 400);
  }
  const existing = await env.DB.prepare(
    "SELECT id, moderation_status FROM family_media WHERE family_id = ? AND drive_file_id = ?"
  ).bind(session.family_id, driveFileId).first();
  if (existing) return json({ error: "This file is already registered.", mediaId: existing.id, status: existing.moderation_status }, 409);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.prepare(`
    INSERT INTO family_media
      (id, family_id, uploaded_by, drive_file_id, album_id, file_name, mime_type, media_type,
       moderation_status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?, ?)
  `).bind(id, session.family_id, session.user_id, driveFileId, albumId, fileName, mimeType, mediaType, now, now).run();
  return json({
    ok: true,
    mediaId: id,
    moderationStatus: "pending_review",
    visibleInGallery: false,
    message: "This memory is hidden until it passes the Family Safe review."
  }, 202);
}
async function handleListApprovedMemories(request, env, session) {
  const rows = await env.DB.prepare(`
    SELECT id, drive_file_id AS driveFileId, album_id AS albumId, file_name AS fileName,
           mime_type AS mimeType, media_type AS mediaType, created_at AS createdAt
    FROM family_media
    WHERE family_id = ? AND moderation_status = 'approved'
    ORDER BY created_at DESC
    LIMIT 200
  `).bind(session.family_id).all();
  return json({ memories: rows.results || [] });
}
async function handleModerationQueue(request, env, session) {
  if (session.role !== "owner") return json({ error: "Only the family owner can review pending memories." }, 403);
  const rows = await env.DB.prepare(`
    SELECT id, drive_file_id AS driveFileId, album_id AS albumId, file_name AS fileName,
           mime_type AS mimeType, media_type AS mediaType, moderation_status AS moderationStatus,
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
  return json({ ok: true, mediaId, moderationStatus: decision });
}

async function handleLogout(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (token && token.length === 64) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  }
  return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie() });
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "Allow": "GET, POST, OPTIONS" } });
    if (url.pathname === "/api/health" && request.method === "GET") return json({ ok: true, service: "joyfulnest-api" });
    const mutating = ["POST", "PUT", "PATCH", "DELETE"].includes(request.method);
    if (mutating && !validOrigin(request, env)) return json({ error: "Invalid request origin." }, 403);
    try {
      if (url.pathname === "/api/auth/bootstrap" && request.method === "POST") return await handleBootstrap(request, env);
      if (url.pathname === "/api/auth/login" && request.method === "POST") return await handleLogin(request, env);
      if (url.pathname === "/api/auth/me" && request.method === "GET") return await handleMe(request, env);
      if (url.pathname === "/api/family/profile" && request.method === "PATCH") { const session = await getSession(request, env); if (!session) return json({ error: "Unauthorized." }, 401); return await handleUpdateFamilyProfile(request, env, session); }

      if (url.pathname === "/api/memories" && request.method === "GET") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleListApprovedMemories(request, env, session);
      }
      if (url.pathname === "/api/memories/moderation" && request.method === "POST") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleRegisterMemoryForModeration(request, env, session);
      }
      if (url.pathname === "/api/memories/moderation" && request.method === "GET") {
        const session = await getSession(request, env);
        if (!session) return json({ error: "Unauthorized." }, 401);
        return await handleModerationQueue(request, env, session);
      }
      const moderationReviewMatch = url.pathname.match(/^\\/api\\/memories\\/([^/]+)\\/review$/);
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
      return json({ error: "The request could not be completed.", requestId: crypto.randomUUID() }, 500);
    }
  }
};
