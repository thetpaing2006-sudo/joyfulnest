import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

import {
  reserveDriveRequest,
  countKpis,
  expireDriveBudget
} from './drive-budget.js';

const MIN = 60000;
const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 16, 3, 30);

const policy = {
  driveEnforced: 1,
  familyMinute: 2,
  globalMinute: 4,
  familyDay: 5,
  globalDay: 10
};

function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());

  db.exec(readFileSync(
    new URL(
      '../migrations/0014_drive_request_budget.sql',
      import.meta.url
    ),
    'utf8'
  ));

  const DB = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        bind(...args) {
          return {
            async run() {
              const r = stmt.run(...args);
              return { meta: { changes: r.changes } };
            },
            async first() {
              return stmt.get(...args) ?? null;
            },
            async all() {
              return { results: stmt.all(...args) };
            }
          };
        }
      };
    },
    async batch(statements) {
      db.exec('BEGIN');
      try {
        const results = [];
        for (const stmt of statements) {
          results.push(await stmt.run());
        }
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };

  function counter(scope, period, now = NOW) {
    const bucket = Math.floor(now / period) * period;
    return db.prepare(
      'SELECT requests FROM drive_request_budget ' +
      'WHERE scope=? AND bucket=? AND period=?'
    ).get(scope, bucket, period)?.requests ?? 0;
  }

  return { env: { DB }, db, counter };
}

test('reservation increments all four counters', async t => {
  const { env, counter } = setup(t);

  assert.equal(
    await reserveDriveRequest(env, 'A', NOW, policy),
    true
  );

  for (const scope of ['global', 'family:A']) {
    assert.equal(counter(scope, MIN), 1);
    assert.equal(counter(scope, DAY), 1);
  }
});

test('family minute cap blocks without partial writes', async t => {
  const { env, counter } = setup(t);

  for (let i = 0; i < 2; i++) {
    assert.equal(
      await reserveDriveRequest(env, 'A', NOW, policy),
      true
    );
  }

  assert.equal(
    await reserveDriveRequest(env, 'A', NOW, policy),
    false
  );

  assert.equal(counter('global', MIN), 2);
  assert.equal(counter('global', DAY), 2);
  assert.equal(counter('family:A', MIN), 2);
  assert.equal(counter('family:A', DAY), 2);
});

test('global minute cap applies across families', async t => {
  const { env, counter } = setup(t);

  for (const family of ['A', 'A', 'B', 'B']) {
    assert.equal(
      await reserveDriveRequest(env, family, NOW, policy),
      true
    );
  }

  assert.equal(
    await reserveDriveRequest(env, 'C', NOW, policy),
    false
  );

  assert.equal(counter('global', MIN), 4);
  assert.equal(counter('family:C', DAY), 0);
});

test('disabled enforcement preserves all usage counters', async t => {
  const { env, counter } = setup(t);
  const disabled = { ...policy, driveEnforced: 0 };

  for (let i = 0; i < 6; i++) {
    assert.equal(
      await reserveDriveRequest(env, 'A', NOW, disabled),
      true
    );
  }

  for (const scope of ['global', 'family:A']) {
    assert.equal(counter(scope, MIN), 6);
    assert.equal(counter(scope, DAY), 6);
  }

  assert.equal(
    await reserveDriveRequest(env, 'A', NOW, policy),
    false
  );
});

test('minute rollover preserves daily usage', async t => {
  const { env, counter } = setup(t);

  await reserveDriveRequest(env, 'A', NOW, policy);
  await reserveDriveRequest(env, 'A', NOW, policy);

  assert.equal(
    await reserveDriveRequest(env, 'A', NOW + MIN, policy),
    true
  );

  assert.equal(counter('family:A', MIN, NOW + MIN), 1);
  assert.equal(counter('family:A', DAY), 3);
});

test('family day cap survives minute rollover', async t => {
  const { env, counter } = setup(t);

  for (let i = 0; i < 5; i++) {
    assert.equal(
      await reserveDriveRequest(env, 'A', NOW + i * MIN, policy),
      true
    );
  }

  assert.equal(
    await reserveDriveRequest(env, 'A', NOW + 5 * MIN, policy),
    false
  );

  assert.equal(counter('family:A', DAY), 5);
  assert.equal(counter('global', DAY), 5);
});

test('daily rollover resets daily budget', async t => {
  const { env, counter } = setup(t);

  await reserveDriveRequest(env, 'A', NOW, policy);

  assert.equal(
    await reserveDriveRequest(env, 'A', NOW + DAY, policy),
    true
  );

  assert.equal(counter('family:A', DAY, NOW + DAY), 1);
  assert.equal(counter('family:A', DAY, NOW), 1);
});

test('parallel reservations respect family cap', async t => {
  const { env, counter } = setup(t);

  const results = await Promise.all(
    Array.from({ length: 20 }, () =>
      reserveDriveRequest(env, 'A', NOW, policy)
    )
  );

  assert.equal(results.filter(Boolean).length, 2);
  assert.equal(counter('family:A', MIN), 2);
  assert.equal(counter('global', DAY), 2);
});

test('KPI counts and estimated units remain additive', async t => {
  const { env, counter } = setup(t);

  await countKpis(env, ['drive:attempt', 'family:A'], NOW, 5);
  await countKpis(env, ['drive:attempt', 'family:A'], NOW, 100);
  await countKpis(env, ['drive:attempt'], NOW, null);

  assert.equal(counter('kpi:drive:attempt', DAY), 3);
  assert.equal(counter('kpi:family:A', DAY), 1);
  assert.equal(counter('kpi:drive:estimated-units', MIN), 105);
});

test('KPI duplicate keys preserve additive semantics', async t => {
  const { env, counter } = setup(t);

  await countKpis(env, ['sample', 'sample'], NOW);

  assert.equal(counter('kpi:sample', DAY), 2);
});

test('cleanup preserves active and monthly counters', async t => {
  const { env, db } = setup(t);
  const now = Date.now();
  const insert = db.prepare(
    'INSERT INTO drive_request_budget VALUES (?,?,?,?)'
  );

  insert.run('global', now - 3 * DAY, MIN, 1);
  insert.run('global', now, MIN, 1);
  insert.run('r2:write', now - 10 * DAY, 32 * DAY, 10);
  insert.run('kpi:drive:attempt', now - 10 * DAY, DAY, 10);
  insert.run('kpi:drive:attempt', now - 32 * DAY, DAY, 10);
  insert.run('kpi:drive:estimated-units', now - 8 * DAY, MIN, 5);

  await expireDriveBudget(env);

  const rows = db.prepare(
    'SELECT scope FROM drive_request_budget ORDER BY scope'
  ).all().map(row => row.scope);

  assert.deepEqual(rows, [
    'global',
    'kpi:drive:attempt',
    'r2:write'
  ]);
});

test('KPI aggregation reduces duplicate D1 statements', async t => {
  const { env, counter } = setup(t);
  const originalBatch = env.DB.batch.bind(env.DB);
  let statements = 0;

  env.DB.batch = async rows => {
    statements += rows.length;
    return originalBatch(rows);
  };

  await countKpis(
    env,
    ['sample', 'sample', 'sample', 'other', 'other'],
    NOW,
    5
  );

  assert.equal(statements, 3);
  assert.equal(counter('kpi:sample', DAY), 3);
  assert.equal(counter('kpi:other', DAY), 2);
  assert.equal(
    counter('kpi:drive:estimated-units', MIN),
    5
  );
});

import { restoreObservedDriveKpis } from './storage-policy.js';

test('observed KPI derives from classified counters', () => {
  const days = {
    today: {
      'drive:attempt': 10,
      'drive:classified': 7,
      'drive:unclassified': 3
    }
  };
  restoreObservedDriveKpis(days);
  assert.equal(days.today['drive:observed-v2'], 10);
});

test('observed KPI supports mixed historical data', () => {
  const days = {
    today: {
      'drive:observed-v2': 4,
      'drive:classified': 7,
      'drive:unclassified': 3
    }
  };
  restoreObservedDriveKpis(days);
  assert.equal(days.today['drive:observed-v2'], 10);
});

test('observed KPI preserves historical counters', () => {
  const days = {
    yesterday: {
      'drive:observed-v2': 12
    }
  };
  restoreObservedDriveKpis(days);
  assert.equal(days.yesterday['drive:observed-v2'], 12);
});

test('legacy attempts do not imply classification coverage', () => {
  const days = {
    legacy: {
      'drive:attempt': 20
    }
  };
  restoreObservedDriveKpis(days);
  assert.equal(days.legacy['drive:observed-v2'], undefined);
});

test('observed KPI reconstruction is idempotent', () => {
  const days = {
    today: {
      'drive:classified': 8,
      'drive:unclassified': 2
    }
  };
  restoreObservedDriveKpis(days);
  restoreObservedDriveKpis(days);
  assert.equal(days.today['drive:observed-v2'], 10);
});

test('active family KPI writes only once per day', async t => {
  const { env, counter, db } = setup(t);

  await countKpis(env, ['family:A'], NOW);
  const before = db.prepare(
    'SELECT total_changes() AS n'
  ).get().n;

  for(let i=0;i<10;i++){
    await countKpis(env, ['family:A'], NOW);
  }

  const after = db.prepare(
    'SELECT total_changes() AS n'
  ).get().n;

  assert.equal(after, before);
  assert.equal(counter('kpi:family:A', DAY), 1);
});

test('active family KPI preserves family isolation', async t => {
  const { env, counter } = setup(t);

  await countKpis(env, ['family:A'], NOW);
  await countKpis(env, ['family:B'], NOW);
  await countKpis(env, ['family:A'], NOW);

  assert.equal(counter('kpi:family:A', DAY), 1);
  assert.equal(counter('kpi:family:B', DAY), 1);
});

test('active family KPI resets on UTC day rollover', async t => {
  const { env, counter } = setup(t);

  await countKpis(env, ['family:A'], NOW);
  await countKpis(env, ['family:A'], NOW + DAY);

  assert.equal(counter('kpi:family:A', DAY, NOW), 1);
  assert.equal(counter('kpi:family:A', DAY, NOW + DAY), 1);
});

test('active family KPI preserves historical rows', async t => {
  const { env, counter, db } = setup(t);

  db.prepare(
    'INSERT INTO drive_request_budget VALUES (?,?,?,?)'
  ).run(
    'kpi:family:A',
    Math.floor(NOW / DAY) * DAY,
    DAY,
    25
  );

  await countKpis(env, ['family:A'], NOW);

  assert.equal(counter('kpi:family:A', DAY), 25);
});
