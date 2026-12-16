import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";

test("settings prefix range preserves results and isolation", () => {
  const db = new DatabaseSync(":memory:");

  try {
    db.exec(`
      CREATE TABLE app_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT,
        scope TEXT,
        family_id TEXT,
        updated_at TEXT
      );
      CREATE INDEX idx_app_settings_family
      ON app_settings(family_id,key);
    `);

    const insert = db.prepare(
      "INSERT INTO app_settings VALUES(?,?,?,?,?)"
    );

    const prefixes = [
      "memory_album_config:f1:",
      "memory_album_book:f1:",
      "album_cover:f1:",
      "family.bio.note.f1.u1.",
      "family.presence.f1.",
      "family.member.appearance.f1.",
      "auth.notification.u1."
    ];

    for (const prefix of prefixes) {
      const platform = prefix.startsWith("auth.");
      const scope = platform ? "platform" : "family";
      const family = platform ? null : "f1";
      const upper = prefix.slice(0,-1) +
        (prefix.endsWith(":") ? ";" : "/");

      for (let i=0; i<120; i++) {
        insert.run(
          prefix + String(i).padStart(3,"0"),
          "{}",
          scope,
          family,
          String(i).padStart(4,"0")
        );
      }

      insert.run(prefix,"{}",scope,family,"0000");
      insert.run(prefix+"မြန်မာ","{}",scope,family,"9999");
      insert.run(upper,"{}",scope,family,"9999");
      insert.run(upper+"foreign","{}",scope,family,"9999");
      insert.run(prefix+"wrong-scope","{}",
        platform ? "family" : "platform",family,"9999");

      if (!platform) {
        insert.run(prefix+"foreign-family",
          "{}",scope,"f2","9999");
      }

      const filter = platform
        ? "scope='platform'"
        : "scope='family' AND family_id='f1'";

      const oldRows = db.prepare(
        `SELECT key FROM app_settings WHERE ${filter}
         AND substr(key,1,?)=?
         ORDER BY updated_at DESC,key LIMIT 100`
      ).all(prefix.length,prefix);

      const newRows = db.prepare(
        `SELECT key FROM app_settings WHERE ${filter}
         AND key>=? AND key<?
         ORDER BY updated_at DESC,key LIMIT 100`
      ).all(prefix,upper);

      assert.deepEqual(newRows,oldRows,prefix);
      assert.equal(newRows.length,100);
      assert.ok(newRows.every(r=>r.key.startsWith(prefix)));
    }
  } finally {
    db.close();
  }
});
