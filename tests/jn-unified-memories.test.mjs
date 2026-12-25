import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { listCanonicalMemories, enrichCanonicalAlbums } from "../worker/src/canonical-photos.mjs";

function makeD1(sqlite) {
  return {
    prepare(sql) {
      let args = [];
      const stmt = {
        bind(...a) { args = a; return stmt; },
        async first() {
          const row = sqlite.prepare(sql).get(...args);
          return row === undefined ? null : row;
        },
        async all() {
          return { success: true, results: sqlite.prepare(sql).all(...args) };
        },
        async run() {
          const r = sqlite.prepare(sql).run(...args);
          return { success: true, meta: { changes: Number(r.changes || 0) } };
        }
      };
      return stmt;
    }
  };
}

function seedDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY, display_name TEXT, status TEXT);
    CREATE TABLE family_members(family_id TEXT, user_id TEXT, role TEXT, status TEXT);
    CREATE TABLE sessions(id TEXT PRIMARY KEY, user_id TEXT, family_id TEXT, expires_at TEXT);
    CREATE TABLE app_settings(key TEXT PRIMARY KEY, value_json TEXT, scope TEXT, family_id TEXT, updated_at TEXT);
    CREATE TABLE family_drive_connections(family_id TEXT PRIMARY KEY, root_folder_id TEXT, refresh_token_encrypted TEXT);
    CREATE TABLE family_drive_accounts(id TEXT PRIMARY KEY, family_id TEXT, root_folder_id TEXT, refresh_token_encrypted TEXT);
    CREATE TABLE family_memory_albums(id TEXT PRIMARY KEY, family_id TEXT, name TEXT, drive_account_id TEXT, drive_folder_id TEXT, deletion_state TEXT, moment_date TEXT, about_notes TEXT);
    CREATE TABLE family_media(id TEXT PRIMARY KEY, family_id TEXT, album_id TEXT, drive_file_id TEXT, thumbnail_drive_file_id TEXT, viewer_drive_file_id TEXT, file_name TEXT, caption TEXT, story TEXT, photo_date TEXT, mime_type TEXT, media_type TEXT, moderation_status TEXT, created_at TEXT, uploaded_by TEXT);
    CREATE TABLE photo_v2_private_folders(family_id TEXT, drive_account_id TEXT, root_folder_id TEXT, folder_id TEXT, state TEXT);
    CREATE TABLE hub_device_folders(family_id TEXT, drive_account_id TEXT, root_folder_id TEXT, folder_id TEXT, state TEXT);
    CREATE TABLE photo_v2_batches(id TEXT PRIMARY KEY, family_id TEXT, user_id TEXT, request_id TEXT, manifest_hash TEXT, destination TEXT, album_id TEXT, post_id TEXT, audience TEXT, drive_account_id TEXT, archive_folder_id TEXT, private_folder_id TEXT, photo_count INTEGER, created_at TEXT);
    CREATE TABLE photo_v2_photos(id TEXT PRIMARY KEY, batch_id TEXT, family_id TEXT, position INTEGER, caption TEXT, archive_ref TEXT, archive_sha256 TEXT, archive_bytes INTEGER, private_ref TEXT, private_sha256 TEXT, viewer_ref TEXT, viewer_sha256 TEXT, viewer_mime TEXT, thumbnail_ref TEXT, thumbnail_sha256 TEXT, thumbnail_mime TEXT);
    CREATE TABLE photo_v2_album_refs(family_id TEXT, album_id TEXT, photo_id TEXT, added_by TEXT, album_folder_id TEXT, created_at TEXT);
    CREATE TABLE photo_v2_private_folders_dummy(x TEXT);
    CREATE TABLE photo_v2_recovery_locks(family_id TEXT);
    CREATE TABLE photo_v2_recovery_history_receipts(id TEXT);
    CREATE TABLE photo_r2_pilot_archives(family_id TEXT);
    CREATE TABLE photo_r2_pilot_objects(object_key TEXT, family_id TEXT, media_id TEXT, kind TEXT, bytes INTEGER, drive_file_id TEXT, state TEXT, expires_at INTEGER);
    CREATE TABLE photo_v2_metadata(photo_id TEXT, family_id TEXT, archive_sha256 TEXT, metadata_status TEXT, captured_at TEXT, camera_make TEXT, camera_model TEXT, iso INTEGER, place_name TEXT, place_source TEXT, location_hidden INTEGER, geo_dataset_version TEXT, updated_at TEXT);
    CREATE TABLE event_outbox(id TEXT);
    CREATE TABLE family_hub_posts(id TEXT, family_id TEXT, author_user_id TEXT, body TEXT, visibility TEXT, created_at TEXT, updated_at TEXT, deleted_at TEXT, photo_batch_id TEXT);
  `);

  const future = new Date(Date.now() + 3600_000).toISOString();
  db.prepare("INSERT INTO users VALUES(?,?,?)").run("u1", "Owner One", "active");
  db.prepare("INSERT INTO users VALUES(?,?,?)").run("u2", "Other Family", "active");
  db.prepare("INSERT INTO users VALUES(?,?,?)").run("g1", "Guest One", "active");
  db.prepare("INSERT INTO family_members VALUES(?,?,?,?)").run("famA", "u1", "owner", "active");
  db.prepare("INSERT INTO family_members VALUES(?,?,?,?)").run("famB", "u2", "owner", "active");
  db.prepare("INSERT INTO family_members VALUES(?,?,?,?)").run("famA", "g1", "guest", "active");
  db.prepare("INSERT INTO sessions VALUES(?,?,?,?)").run("s1", "u1", "famA", future);
  db.prepare("INSERT INTO sessions VALUES(?,?,?,?)").run("s2", "u2", "famB", future);
  db.prepare("INSERT INTO sessions VALUES(?,?,?,?)").run("sg", "g1", "famA", future);
  db.prepare("INSERT INTO family_drive_connections VALUES(?,?,?)").run("famA", "rootA", "enc-token");
  db.prepare("INSERT INTO photo_v2_private_folders VALUES(?,?,?,?,?)").run("famA", null, "rootA", "privA", "ready");
  db.prepare("INSERT INTO hub_device_folders VALUES(?,?,?,?,?)").run("famA", null, "rootA", "hubA", "ready");

  // Albums: mixed Test Album (17 legacy + 14 V2 = 31), legacy-only, v2-only, empty, video, large-65
  const alb = db.prepare("INSERT INTO family_memory_albums VALUES(?,?,?,?,?,?,?,?)");
  alb.run("72b88801-82d9-4140-bd74-96e56ee29543", "famA", "Test Album", null, "fld-test", "active", "2026-12-20", "Mixed legacy + V2");
  alb.run("alb-leg", "famA", "Legacy Only", null, "fld-leg", "active", "2024-05-01", "");
  alb.run("alb-v2", "famA", "V2 Only", null, "fld-v2", "active", "2026-12-24", "");
  alb.run("alb-empty", "famA", "Empty Album", null, "fld-emp", "active", null, "");
  alb.run("alb-vid", "famA", "Video Album", null, "fld-vid", "active", "2025-01-01", "");
  alb.run("alb-65", "famA", "Large 65", null, "fld-65", "active", "2025-06-01", "");
  alb.run("alb-B", "famB", "Family B Album", null, "fld-B", "active", "2026-01-01", "");

  const insLeg = db.prepare("INSERT INTO family_media VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  for (let i = 0; i < 17; i++) {
    insLeg.run(`leg-test-${i}`, "famA", "72b88801-82d9-4140-bd74-96e56ee29543", `drv-${i}`, null, null, `p${i}.jpg`, `Legacy ${i}`, "", "2026-12-10", "image/jpeg", "image", "approved", `2026-12-10T10:${String(i).padStart(2,"0")}:00Z`, "u1");
  }
  insLeg.run("leg-only-1", "famA", "alb-leg", "drv-lo1", null, null, "lo.jpg", "Legacy solo", "", "2024-05-01", "image/jpeg", "image", "approved", "2024-05-01T08:00:00Z", "u1");
  insLeg.run("vid-1", "famA", "alb-vid", "drv-v1", null, null, "clip.mp4", "Family clip", "", "2025-01-01", "video/mp4", "video", "approved", "2025-01-01T12:00:00Z", "u1");
  for (let i = 0; i < 65; i++) {
    insLeg.run(`big-${i}`, "famA", "alb-65", `drv-b${i}`, null, null, `b${i}.jpg`, `Big ${i}`, "", "2025-06-01", "image/jpeg", "image", "approved", `2025-06-01T${String(Math.floor(i/60)).padStart(2,"0")}:${String(i%60).padStart(2,"0")}:00Z`, "u1");
  }
  insLeg.run("famB-1", "famB", "alb-B", "drv-B1", null, null, "b.jpg", "Secret B", "", "2026-01-01", "image/jpeg", "image", "approved", "2026-01-01T00:00:00Z", "u2");

  // V2 batches: 14 in Test Album (12 direct + 2 saved from living room), 2 in V2-only
  const insB = db.prepare("INSERT INTO photo_v2_batches VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  const insP = db.prepare("INSERT INTO photo_v2_photos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  insB.run("b-test", "famA", "u1", "req-test", "mh", "memory", "72b88801-82d9-4140-bd74-96e56ee29543", null, "family", null, "fld-test", "privA", 12, "2026-12-23T15:00:00Z");
  for (let i = 0; i < 12; i++) {
    const pid = `v2-test-${i}`;
    insP.run(pid, "b-test", "famA", i, `V2 ${i}`, `arc-${i}`, "a".repeat(64), 1000, null, null, `v-${i}`, "b".repeat(64), "image/webp", `t-${i}`, "c".repeat(64), "image/webp");
  }
  db.prepare("INSERT INTO photo_v2_metadata VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(
    "v2-test-0", "famA", "a".repeat(64), "extracted", "2026-12-22 14:30:00", "Apple", "iPhone 15", 125, "Dagon, Yangon", "automatic", 0, "1.0.0", "2026-12-23T15:00:00Z"
  );
  db.prepare("INSERT INTO photo_v2_metadata VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(
    "v2-test-1", "famA", "a".repeat(64), "extracted", "2026-12-22 14:31:00", "Apple", "iPhone 15", 200, "Secret Home", "manual", 1, "1.0.0", "2026-12-23T15:00:00Z"
  );
  // 2 living room photos saved via photo_v2_album_refs
  insB.run("b-liv", "famA", "u1", "req-liv", "mh", "living", null, "post-1", "family", null, "hubA", "privA", 2, "2026-12-24T05:00:00Z");
  for (let i = 0; i < 2; i++) {
    const pid = `v2-liv-${i}`;
    insP.run(pid, "b-liv", "famA", i, `Living ${i}`, `al-${i}`, "d".repeat(64), 1000, null, null, `vl-${i}`, "e".repeat(64), "image/webp", `tl-${i}`, "f".repeat(64), "image/webp");
    db.prepare("INSERT INTO photo_v2_album_refs VALUES(?,?,?,?,?,?)").run("famA", "72b88801-82d9-4140-bd74-96e56ee29543", pid, "u1", "fld-test", "2026-12-24T05:05:00Z");
  }
  insB.run("b-v2only", "famA", "u1", "req-v2o", "mh", "memory", "alb-v2", null, "family", null, "fld-v2", "privA", 2, "2026-12-24T09:00:00Z");
  for (let i = 0; i < 2; i++) {
    insP.run(`v2-only-${i}`, "b-v2only", "famA", i, `Only ${i}`, `ao-${i}`, "1".repeat(64), 1000, null, null, `vo-${i}`, "2".repeat(64), "image/webp", `to-${i}`, "3".repeat(64), "image/webp");
  }
  return db;
}

const req = new Request("https://joyfulnest.life/api/memories");
const sessA = { family_id: "famA", user_id: "u1", session_id: "s1", role: "owner" };
const sessB = { family_id: "famB", user_id: "u2", session_id: "s2", role: "owner" };
const sessGuest = { family_id: "famA", user_id: "g1", session_id: "sg", role: "guest" };
const testSchema = async () => true;

test("MEM-002: Test Album returns exact 31 canonical records (17 legacy + 12 direct V2 + 2 saved Living Room V2)", async () => {
  const env = { DB: makeD1(seedDb()), PHOTO_V2_METADATA_EDIT_ENABLED: "true" };
  const res = await listCanonicalMemories(env, req, sessA, { albumId: "72b88801-82d9-4140-bd74-96e56ee29543", limit: 100, verifySchema: testSchema });
  assert.equal(res.total, 31);
  assert.equal(res.memories.length, 31);
  assert.equal(new Set(res.memories.map(m => m.id)).size, 31);
  const v2 = res.memories.filter(m => m.storageAdapter === "v2");
  assert.equal(v2.length, 14);
  const metaPhoto = v2.find(m => m.id === "v2-test-0");
  assert.equal(metaPhoto.photoDate, "2026-12-22");
  assert.equal(metaPhoto.photoTime, "14:30:00");
  assert.equal(metaPhoto.cameraModel, "iPhone 15");
  assert.equal(metaPhoto.iso, 125);
  assert.equal(metaPhoto.photoLocation, "Dagon, Yangon");
  const hiddenPhoto = v2.find(m => m.id === "v2-test-1");
  assert.equal(hiddenPhoto.locationHidden, true);
  assert.equal(hiddenPhoto.photoLocation, "");
  assert.match(metaPhoto.thumbnailUrl, /^\/api\/family\/photo-v2\/media\?scope=album&scopeId=72b88801/);
});

test("MEM-002: handles legacy-only, v2-only, empty, video, pagination (>50), and isolation", async () => {
  const env = { DB: makeD1(seedDb()) };
  assert.equal((await listCanonicalMemories(env, req, sessA, { albumId: "alb-leg", verifySchema: testSchema })).total, 1);
  assert.equal((await listCanonicalMemories(env, req, sessA, { albumId: "alb-v2", verifySchema: testSchema })).total, 2);
  assert.equal((await listCanonicalMemories(env, req, sessA, { albumId: "alb-empty", verifySchema: testSchema })).total, 0);
  const vid = await listCanonicalMemories(env, req, sessA, { albumId: "alb-vid", verifySchema: testSchema });
  assert.equal(vid.total, 1);
  assert.equal(vid.memories[0].mediaType, "video");

  const p1 = await listCanonicalMemories(env, req, sessA, { albumId: "alb-65", offset: 0, limit: 40, verifySchema: testSchema });
  const p2 = await listCanonicalMemories(env, req, sessA, { albumId: "alb-65", offset: p1.nextOffset, limit: 40, verifySchema: testSchema });
  assert.equal(p1.total, 65);
  assert.equal(p1.memories.length, 40);
  assert.equal(p1.nextOffset, 40);
  assert.equal(p2.memories.length, 25);
  assert.equal(p2.nextOffset, null);

  // Cross-family & guest isolation
  const bReadA = await listCanonicalMemories(env, req, sessB, { albumId: "72b88801-82d9-4140-bd74-96e56ee29543", verifySchema: testSchema });
  assert.equal(bReadA.total, 0);
  const guestRead = await listCanonicalMemories(env, req, sessGuest, { albumId: "alb-v2", verifySchema: testSchema });
  assert.equal(guestRead.total, 0);
});

test("MEM-002: enrichCanonicalAlbums computes unified counts and V2 cover fallback", async () => {
  const env = { DB: makeD1(seedDb()) };
  const out = await enrichCanonicalAlbums(env, req, sessA, [
    { id: "72b88801-82d9-4140-bd74-96e56ee29543", name: "Test Album", coverMediaId: null },
    { id: "alb-v2", name: "V2 Only", coverMediaId: null },
    { id: "alb-vid", name: "Video Album", coverMediaId: null },
    { id: "alb-empty", name: "Empty", coverMediaId: null }
  ], { verifySchema: testSchema });
  assert.equal(out[0].photoCount, 31);
  assert.equal(out[0].videoCount, 0);
  assert.equal(out[0].totalCount, 31);
  assert.equal(out[1].photoCount, 2);
  assert.match(out[1].coverUrl, /photo-v2\/media/);
  assert.equal(out[2].videoCount, 1);
  assert.equal(out[3].totalCount, 0);
});

test("HOME-001: permanent approved Home guard removes 5s timeout fallback and shows themed skeleton", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const homeBridge = fs.readFileSync("assets/js/v8-approved-home.js", "utf8");
  const appJs = fs.readFileSync("app.js", "utf8");
  assert.match(html, /data-jn-approved-home/);
  assert.match(html, /id="jnHomeLoadingSkeleton"/);
  assert.doesNotMatch(html, /setTimeout\(window\.JNReleaseHomeStartup,\s*5000\)/);
  assert.match(homeBridge, /data-jn-home-ready/);
  assert.match(homeBridge, /frame\.dataset\.jnHydrated="1"/);
  assert.match(appJs, /document\.documentElement\.dataset\.jnRole=user\?\.role\|\|""/);
});

test("MEM-001 & MEM-002: unified Memories module wired and obsolete gallery import retired from app.js", () => {
  const appJs = fs.readFileSync("app.js", "utf8");
  const html = fs.readFileSync("index.html", "utf8");
  const mod = fs.readFileSync("assets/js/memories/memories-module.js", "utf8");
  const viewer = fs.readFileSync("assets/js/memories/memories-viewer.js", "utf8");
  const room = fs.readFileSync("assets/js/rooms/room-client.js", "utf8");
  assert.doesNotMatch(appJs, /hub-shared-gallery\.mjs/);
  assert.doesNotMatch(appJs, /liveItems\.length - videos\+\(album\.photoV2Count\|\|0\)/);
  assert.match(html, /jn-memories-v2\.css\?v=jn-mem-007/);
  assert.match(html, /memories-module\.js\?v=jn-mem-007/);
  assert.doesNotMatch(html, /memories-theatre\.js/);
  assert.equal(fs.existsSync("assets/js/memories/memories-theatre.js"), false);
  assert.match(mod, /JNMemoriesApp/);
  assert.match(mod, /buildPhotoOverlay/);
  assert.match(mod, /jn-mem-album-photos/);
  assert.match(mod, /renderEditorialMode/);
  assert.match(mod, /renderBookMode/);
  assert.match(mod, /renderTimelineView/);
  assert.doesNotMatch(mod, /JNMemoriesTheatre/);
  assert.match(viewer, /JNMemoriesViewer/);
  assert.match(viewer, /jn-mem-viewer-overlay/);
  assert.match(viewer, /jn-mem-ov-caption/);
  assert.match(viewer, /jn-mem-ov-story/);
  assert.match(viewer, /patch\.story/);
  assert.doesNotMatch(viewer, /prevBtn|nextBtn/);
  assert.match(room, /library\|albums\|timeline/);
});
