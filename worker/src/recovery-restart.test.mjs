import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

test('repeated recovery restart preserves historical jobs', () => {
  const source = readFileSync(
    new URL('./registration.js', import.meta.url), 'utf8'
  );

  const sql = name => {
    const match = source.match(
      new RegExp(`const ${name}\\s*=\\s*env\\.DB\\.prepare\\(\\s*"([^"]+)"`)
    );
    assert.ok(match, name);
    return match[1];
  };

  const db = new DatabaseSync(':memory:');

  try {
    db.exec(`
      CREATE TABLE family_recovery_jobs (
        id TEXT PRIMARY KEY,
        invitation_id TEXT UNIQUE,
        user_id TEXT,
        state TEXT,
        switched_at TEXT
      );
      INSERT INTO family_recovery_jobs VALUES
        ('job1','invite','owner','cancelled',NULL);
    `);

    const archive = db.prepare(sql('archive'));
    const restore = db.prepare(sql('restore'));

    function attempt(next, success) {
      db.exec('BEGIN');
      try {
        archive.run(next,'invite','owner');
        if (success) {
          db.prepare(
            "INSERT INTO family_recovery_jobs VALUES (?,?,'owner','cancelled',NULL)"
          ).run(next,'invite');
        }
        restore.run('invite',next,'invite','owner','invite');
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }

    const current = () => db.prepare(
      "SELECT id FROM family_recovery_jobs WHERE invitation_id='invite'"
    ).get().id;

    attempt('job2',true);
    assert.equal(current(),'job2');

    attempt('job3',true);
    assert.equal(current(),'job3');

    attempt('failed1',false);
    assert.equal(current(),'job3');

    attempt('failed2',false);
    assert.equal(current(),'job3');

    attempt('job4',true);
    assert.equal(current(),'job4');

    assert.equal(db.prepare(
      'SELECT COUNT(*) AS n FROM family_recovery_jobs'
    ).get().n,4);
  } finally {
    db.close();
  }
});
