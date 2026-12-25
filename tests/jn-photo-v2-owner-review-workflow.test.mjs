import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLocalPhotoStorageExecutor } from '../worker/pilots/hub-device-photos/photo-storage-v2.mjs';
import { createOwnerReviewRequest, listOwnerReviewRequests, decideOwnerReview, cleanupOwnerReviewRequest } from '../worker/src/secure-owner-review.mjs';
import { createOwnerReviewStaging } from '../worker/src/owner-review-staging.mjs';
import { runOwnerReviewStaging } from '../worker/src/owner-review-staging-intents.mjs';
import { createPhotoV2DurableJournal, photoV2PublicationIntentHash } from '../worker/src/photo-v2-durable-journal.mjs';
import { buildPhotoTransportV2 } from '../assets/js/v8/photo-transport-v2.mjs';
import { DatabaseSync } from 'node:sqlite';

// Minimal valid JPEG (SOI + APP0 + SOF0 1x1 + SOS + EOI) sufficient for planPhotoTransportV2
// tests use the local executor directly with mocked context/drive/cache and real D1 SQLite Owner Review tables.
function makeReviewDb() {
  const raw = new DatabaseSync(':memory:');
  raw.exec(readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8'));
  raw.exec('CREATE TABLE photo_v2_recovery_locks(family_id TEXT PRIMARY KEY);');
  raw.exec(readFileSync(new URL('../worker/migrations/0025_secure_owner_review.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../worker/migrations/0026_owner_review_staging_intents.sql', import.meta.url), 'utf8'));
  const now = '2026-12-25T00:00:00.000Z';
  for (const [id, name] of [['famStd', 'Standard Family'], ['famAdv', 'Advanced Family']]) {
    raw.prepare('INSERT INTO families(id,name,created_at) VALUES(?,?,?)').run(id, name, now);
    raw.prepare("INSERT INTO users(id,email,display_name,password_hash,password_salt,status,created_at) VALUES(?,?,?,'x','x','active',?)").run(id + '-owner', id + '-owner@example.test', 'Owner', now);
    raw.prepare("INSERT INTO users(id,email,display_name,password_hash,password_salt,status,created_at) VALUES(?,?,?,'x','x','active',?)").run(id + '-parent', id + '-parent@example.test', 'Parent', now);
    raw.prepare("INSERT INTO family_members(id,family_id,user_id,role,status,created_at) VALUES(?,?,?,'owner','active',?)").run(id + '-mo', id, id + '-owner', now);
    raw.prepare("INSERT INTO family_members(id,family_id,user_id,role,status,created_at) VALUES(?,?,?,'parent','active',?)").run(id + '-mp', id, id + '-parent', now);
    raw.prepare("INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES(?,?,?,?,'2099-01-01T00:00:00.000Z',?)").run(id + '-so', id + '-owner', id, id + '-to', now);
    raw.prepare("INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES(?,?,?,?,'2099-01-01T00:00:00.000Z',?)").run(id + '-sp', id + '-parent', id, id + '-tp', now);
  }
  raw.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES('feature:controlled_family_beta:famAdv','true','platform',NULL,?)").run(now);
  const db = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            first: async () => raw.prepare(sql).get(...args) ?? null,
            all: async () => ({ success: true, results: raw.prepare(sql).all(...args) }),
            run: async () => ({ success: true, meta: { changes: Number(raw.prepare(sql).run(...args).changes) } })
          };
        }
      };
    }
  };
  return { raw, db };
}

function makeMemoryR2() {
  const objects = new Map();
  return {
    objects,
    async get(key) {
      const b = objects.get(key);
      return b ? { size: b.length, arrayBuffer: async () => b.slice().buffer } : null;
    },
    async put(key, bytes, opts) {
      if (opts?.onlyIf?.etagDoesNotMatch === '*' && objects.has(key)) return null;
      objects.set(key, new Uint8Array(bytes));
      return {};
    },
    async delete(key) {
      objects.delete(key);
    }
  };
}

function makePhotoStore() {
  const data = new Map();
  return {
    data,
    async read(loc) { return data.get(loc.key) ?? null; },
    async putIfAbsent(loc, bytes) { if (!data.has(loc.key)) data.set(loc.key, new Uint8Array(bytes)); }
  };
}

function jpegBytes(seed = 1) {
  // Valid minimal SOF0 baseline JPEG structure accepted by inspectRasterHeader
  const header = [
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00,
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00,
    seed & 0xff, 0x00,
    0xff, 0xd9
  ];
  return new Uint8Array(header);
}

async function shaHex(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
}

async function makeInput(requestId, seeds) {
  const items = [];
  for (let i = 0; i < seeds.length; i++) {
    const raw = jpegBytes(seeds[i]);
    const h = await shaHex(raw);
    items.push({
      id: 'p' + i,
      caption: 'Photo ' + i,
      result: {
        productionReady: false,
        status: 'candidate',
        privateAssets: {
          sourceHash: h,
          archive: new Blob([raw], { type: 'image/jpeg' }),
          supplement: null
        },
        cacheCandidates: {
          viewer: new Blob([raw], { type: 'image/jpeg' }),
          thumbnail: new Blob([raw], { type: 'image/jpeg' })
        }
      }
    });
  }
  return buildPhotoTransportV2({ destination: 'living', albumId: null, audience: 'family', requestId, items });
}

for (const [label, familyId] of [['Standard family', 'famStd'], ['Advanced Sharing Enabled family', 'famAdv']]) {
  test(`${label}: multi-photo child-protection-review stages ALL photos in one pass, approves, publishes cleanly`, async () => {
    const { raw, db } = makeReviewDb();
    const r2 = makeMemoryR2();
    const staging = createOwnerReviewStaging(r2);
    const drive = makePhotoStore();
    const cache = makePhotoStore();
    const owner = { family_id: familyId, user_id: familyId + '-owner', session_id: familyId + '-so', role: 'owner' };
    const parent = { family_id: familyId, user_id: familyId + '-parent', session_id: familyId + '-sp', role: 'parent' };
    const otherOwner = { family_id: familyId === 'famStd' ? 'famAdv' : 'famStd', user_id: (familyId === 'famStd' ? 'famAdv' : 'famStd') + '-owner', session_id: (familyId === 'famStd' ? 'famAdv' : 'famStd') + '-so', role: 'owner' };

    const executor = createLocalPhotoStorageExecutor({
      enabled: true,
      allowJpegFallback: true,
      drive,
      cache,
      resolveContext: async s => ({
        active: true, familyId: s.family_id, primaryFamilyId: s.family_id,
        userId: s.user_id, role: s.role, canWrite: true, writeUnlocked: true,
        canShareWithGuests: familyId === 'famAdv',
        driveAccountId: null, driveFamilyId: s.family_id,
        archiveFolderId: 'arch-1', privateFolderId: 'priv-1',
        privateFolderRestricted: true
      }),
      approveArchive: async () => ({ approved: false, status: 'review', reason: 'child-protection-review' }),
      onOwnerReviewRequired: async ({ session: rs, input: ri, photoIndex, reason, archiveSha256, archiveBytes, mimeType, manifestHash, routeHash, destination, stagedBatchId, position, reviewBytes }) => {
        const requestId = `or-${ri.requestId}-${photoIndex}`;
        const identity = { destination: destination === 'memory' ? 'photo-v2' : 'living-room', stagedBatchId, stagedPhotoId: 'photo-' + photoIndex, position, archiveSha256, archiveBytes, mimeType, policyVersion: 'photo-v2-moderation-v1', routeHash, manifestHash, payloadHash: 'a'.repeat(64) };
        const mediaId = { familyId: rs.family_id, requestId, sha256: archiveSha256, size: archiveBytes };
        const identityHash = await shaHex(new TextEncoder().encode(JSON.stringify(identity)));
        await runOwnerReviewStaging({
          db,
          identity: { ...mediaId, requesterUserId: rs.user_id, identityHash },
          stage: () => staging.stage(mediaId, reviewBytes),
          attach: async () => { await createOwnerReviewRequest({ db, session: rs, input: { requestId, ...identity, moderationReason: reason } }); return { attached: true }; },
          replay: async () => ({ verified: true, attached: true })
        });
        return { requestId, identity, approved: false };
      },
      ownerReviewApproval: async ({ session: rs, input: ri, photoIndex, archiveSha256, archiveBytes, mimeType, manifestHash, routeHash, destination, stagedBatchId, position }) => {
        const requestId = `or-${ri.requestId}-${photoIndex}`;
        const row = await db.prepare('SELECT status FROM owner_review_requests WHERE request_id=? AND family_id=?').bind(requestId, rs.family_id).first();
        if (!row) return { state: 'absent', approved: false };
        const identity = { destination: destination === 'memory' ? 'photo-v2' : 'living-room', stagedBatchId, stagedPhotoId: 'photo-' + photoIndex, position, archiveSha256, archiveBytes, mimeType, policyVersion: 'photo-v2-moderation-v1', routeHash, manifestHash, payloadHash: 'a'.repeat(64) };
        return { requestId, identity, state: row.status, approved: row.status === 'approved' };
      }
    });

    const input = await makeInput('batch-' + familyId, [11, 22, 33]);

    // 1. First attempt: NEVER auto-approved (even when Advanced Sharing is enabled).
    // All 3 photos must be staged in ONE pass!
    await assert.rejects(
      () => executor.execute(parent, input),
      e => e.code === 'archive-moderation-required' && e.photoIndex === 0 && e.ownerReviewRequestId === `or-batch-${familyId}-0`
    );
    const pending = await listOwnerReviewRequests({ db, session: owner, status: 'pending' });
    assert.equal(pending.length, 3, 'all 3 photos must be staged in one pass');
    assert.equal(r2.objects.size, 3);

    // Cross-family & non-owner cannot view pending requests.
    await assert.rejects(() => listOwnerReviewRequests({ db, session: parent }), /owner-review-forbidden/);
    assert.equal((await listOwnerReviewRequests({ db, session: otherOwner })).length, 0);

    // 2. Approve all 3 pending reviews as same-family owner.
    for (const req of pending) {
      const dec = await decideOwnerReview({ db, session: owner, requestId: req.requestId, decision: 'approved', decisionId: 'dec-' + req.requestId, decisionHash: 'd'.repeat(64) });
      assert.equal(dec.request.status, 'approved');
    }

    // 3. Single unchanged retry succeeds with NO moderation/review loop!
    const sealed = await executor.execute(parent, input);
    assert.equal(sealed.state, 'sealed');
    assert.equal(drive.data.size, 3);
    assert.equal(cache.data.size, 6);
    assert.equal(raw.prepare('SELECT count(*) AS n FROM owner_review_requests WHERE status=\'approved\'').get().n, 3);
  });
}

test('multi-photo batch with one blocked photo fails closed with ZERO staged owner reviews', async () => {
  const { db } = makeReviewDb();
  const r2 = makeMemoryR2();
  const parent = { family_id: 'famAdv', user_id: 'famAdv-parent', session_id: 'famAdv-sp', role: 'parent' };
  let calls = 0;
  let stageCalls = 0;

  const executor = createLocalPhotoStorageExecutor({
    enabled: true,
    allowJpegFallback: true,
    drive: makePhotoStore(),
    cache: makePhotoStore(),
    resolveContext: async s => ({
      active: true, familyId: s.family_id, primaryFamilyId: s.family_id,
      userId: s.user_id, role: s.role, canWrite: true, writeUnlocked: true,
      canShareWithGuests: true, driveAccountId: null, driveFamilyId: s.family_id,
      archiveFolderId: 'arch-1', privateFolderId: 'priv-1', privateFolderRestricted: true
    }),
    approveArchive: async () => {
      calls++;
      return calls === 2
        ? { approved: false, status: 'blocked', reason: 'sexual-content' }
        : { approved: false, status: 'review', reason: 'child-protection-review' };
    },
    onOwnerReviewRequired: async () => { stageCalls++; return { requestId: 'should-not-happen' }; }
  });

  const input = await makeInput('batch-blocked', [41, 42, 43]);
  await assert.rejects(
    () => executor.execute(parent, input),
    e => e.code === 'archive-moderation-required' && e.photoIndex === 1 && e.moderationStatus === 'blocked' && e.reason === 'sexual-content'
  );
  assert.equal(stageCalls, 0, 'blocked batch must not stage any photo for owner review');
  assert.equal(r2.objects.size, 0);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM owner_review_requests').bind().first()).n, 0);
});

test('rejected review blocks retry and cleanup deletes staged R2 object', async () => {
  const { db } = makeReviewDb();
  const r2 = makeMemoryR2();
  const staging = createOwnerReviewStaging(r2);
  const owner = { family_id: 'famAdv', user_id: 'famAdv-owner', session_id: 'famAdv-so', role: 'owner' };
  const parent = { family_id: 'famAdv', user_id: 'famAdv-parent', session_id: 'famAdv-sp', role: 'parent' };

  let reqId = '';
  const executor = createLocalPhotoStorageExecutor({
    enabled: true,
    allowJpegFallback: true,
    drive: makePhotoStore(),
    cache: makePhotoStore(),
    resolveContext: async s => ({
      active: true, familyId: s.family_id, primaryFamilyId: s.family_id,
      userId: s.user_id, role: s.role, canWrite: true, writeUnlocked: true,
      canShareWithGuests: true, driveAccountId: null, driveFamilyId: s.family_id,
      archiveFolderId: 'arch-1', privateFolderId: 'priv-1', privateFolderRestricted: true
    }),
    approveArchive: async () => ({ approved: false, status: 'review', reason: 'child-protection-review' }),
    onOwnerReviewRequired: async ({ session: rs, input: ri, photoIndex, reason, archiveSha256, archiveBytes, mimeType, manifestHash, routeHash, destination, stagedBatchId, position, reviewBytes }) => {
      reqId = `or-${ri.requestId}-${photoIndex}`;
      const identity = { destination: destination === 'memory' ? 'photo-v2' : 'living-room', stagedBatchId, stagedPhotoId: 'photo-' + photoIndex, position, archiveSha256, archiveBytes, mimeType, policyVersion: 'photo-v2-moderation-v1', routeHash, manifestHash, payloadHash: 'b'.repeat(64) };
      const mediaId = { familyId: rs.family_id, requestId: reqId, sha256: archiveSha256, size: archiveBytes };
      const identityHash = await shaHex(new TextEncoder().encode(JSON.stringify(identity)));
      await runOwnerReviewStaging({
        db,
        identity: { ...mediaId, requesterUserId: rs.user_id, identityHash },
        stage: () => staging.stage(mediaId, reviewBytes),
        attach: async () => { await createOwnerReviewRequest({ db, session: rs, input: { requestId: reqId, ...identity, moderationReason: reason } }); return { attached: true }; },
        replay: async () => ({ verified: true, attached: true })
      });
      return { requestId: reqId, identity, approved: false };
    },
    ownerReviewApproval: async ({ session: rs, input: ri, photoIndex }) => {
      const id = `or-${ri.requestId}-${photoIndex}`;
      const row = await db.prepare('SELECT status FROM owner_review_requests WHERE request_id=? AND family_id=?').bind(id, rs.family_id).first();
      return row ? { requestId: id, state: row.status, approved: row.status === 'approved' } : { state: 'absent', approved: false };
    }
  });

  const input = await makeInput('batch-reject', [55]);
  await assert.rejects(() => executor.execute(parent, input), e => e.ownerReviewRequestId === 'or-batch-reject-0');
  assert.equal(r2.objects.size, 1);

  await decideOwnerReview({ db, session: owner, requestId: reqId, decision: 'rejected', decisionId: 'dec-rej-1', decisionHash: 'e'.repeat(64) });
  await assert.rejects(() => executor.execute(parent, input), e => e.code === 'archive-moderation-required' && !e.ownerReviewRequestId && e.draftUnlockAllowed === false);

  const cleaned = await cleanupOwnerReviewRequest({ db, requestId: reqId, staging });
  assert.equal(cleaned.cleaned, true);
  assert.equal(r2.objects.size, 0);
  const intent = await db.prepare('SELECT state FROM owner_review_staging_intents WHERE request_id=?').bind(reqId).first();
  assert.equal(intent.state, 'cleaned');
});
