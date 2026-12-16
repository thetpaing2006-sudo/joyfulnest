import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

test("featured memory SQL equivalence and composite index", () => {
  const db = new DatabaseSync(":memory:");

  try {
    db.exec(`
      CREATE TABLE family_memory_albums (
        id TEXT PRIMARY KEY,
        family_id TEXT
      );

      CREATE TABLE family_media (
        id TEXT PRIMARY KEY,
        family_id TEXT,
        album_id TEXT,
        moderation_status TEXT,
        media_type TEXT,
        created_at TEXT
      );

      INSERT INTO family_memory_albums VALUES
        ('a1','f1'),
        ('a2','f1'),
        ('a3','f1'),
        ('a4','f2');

      INSERT INTO family_media VALUES
        ('p1','f1','a1','approved','image','2026-01-01'),
        ('p2','f1','a1','approved','image','2026-02-01'),
        ('p3','f1','a1','approved','image','2026-02-01'),
        ('v1','f1','a1','approved','video','2026-03-01'),
        ('p4','f1','a1','pending_review','image','2026-04-01'),
        ('p5','f1','a1','deleting','image','2026-05-01'),
        ('v2','f1','a3','approved','video','2026-01-01'),
        ('p6','f2','a4','approved','image','2026-06-01');
    `);

    const oldSQL = `
      SELECT a.id,
        (SELECT COUNT(*) FROM family_media m
         WHERE m.family_id=a.family_id
         AND m.album_id=a.id
         AND m.moderation_status='approved') AS count,
        (SELECT m.id FROM family_media m
         WHERE m.family_id=a.family_id
         AND m.album_id=a.id
         AND m.moderation_status='approved'
         AND m.media_type='image'
         ORDER BY m.created_at DESC,m.id DESC
         LIMIT 1) AS coverId,
        (SELECT MAX(m.created_at) FROM family_media m
         WHERE m.family_id=a.family_id
         AND m.album_id=a.id
         AND m.moderation_status='approved'
         AND m.media_type='image') AS latestPhotoAt
      FROM family_memory_albums a
      WHERE a.family_id=?
      ORDER BY a.id
    `;

    const newSQL = `
      SELECT a.id,
        (SELECT COUNT(*) FROM family_media m
         WHERE m.family_id=a.family_id
         AND m.album_id=a.id
         AND m.moderation_status='approved') AS count,
        cover.id AS coverId,
        cover.created_at AS latestPhotoAt
      FROM family_memory_albums a
      LEFT JOIN family_media cover
        ON cover.family_id=a.family_id
        AND cover.album_id=a.id
        AND cover.moderation_status='approved'
        AND cover.media_type='image'
        AND cover.id=(
          SELECT m.id FROM family_media m
          WHERE m.family_id=a.family_id
          AND m.album_id=a.id
          AND m.moderation_status='approved'
          AND m.media_type='image'
          ORDER BY m.created_at DESC,m.id DESC LIMIT 1
        )
      WHERE a.family_id=?
      ORDER BY a.id
    `;

    const expected = db.prepare(oldSQL).all("f1");

    assert.deepEqual(
      db.prepare(newSQL).all("f1"), expected
    );

    db.exec(readFileSync(
      new URL(
        "../migrations/0019_family_media_summary_index.sql",
        import.meta.url
      ), "utf8"
    ));

    const actual = db.prepare(newSQL).all("f1");

    assert.deepEqual(actual, expected);
    assert.equal(actual.length, 3);
    assert.equal(actual[0].count, 4);
    assert.equal(actual[0].coverId, "p3");
    assert.equal(actual[1].count, 0);
    assert.equal(actual[1].coverId, null);
    assert.equal(actual[2].count, 1);
    assert.equal(actual[2].coverId, null);

    const plan = db.prepare(
      "EXPLAIN QUERY PLAN " + newSQL
    ).all("f1");

    console.log(plan.map(r => r.detail).join("\n"));

    assert.ok(plan.some(r =>
      r.detail.includes("idx_media_album_summary")
    ));

  } finally {
    db.close();
  }
});
