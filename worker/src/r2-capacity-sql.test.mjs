import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const source = readFileSync(
  new URL('./photo-r2-pilot.js', import.meta.url),
  'utf8'
);

const schema = readFileSync(
  new URL('../migrations/0013_photo_r2_pilot.sql',
    import.meta.url),
  'utf8'
);

const optimized = source.match(
  /const admit=\(\)=>env\.DB\.prepare\("([^"]+)"\)/
)?.[1];

assert.ok(optimized, 'Production admission SQL found');

const original = "INSERT INTO photo_r2_pilot_objects(object_key,family_id,media_id,kind,bytes,drive_file_id,state,expires_at) SELECT ?,?,?,?,?,?,'pending',? WHERE NOT EXISTS (SELECT 1 FROM photo_r2_pilot_archives WHERE family_id=?) AND (SELECT COALESCE(SUM(bytes),0) FROM photo_r2_pilot_objects)+?<=? AND (SELECT COALESCE(SUM(bytes),0) FROM photo_r2_pilot_objects WHERE family_id=?)+?<=? AND (SELECT COALESCE(SUM(bytes),0) FROM photo_r2_pilot_objects WHERE kind=?)+?<=? ON CONFLICT(object_key) DO NOTHING";

function setup(t) {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  t.after(() => db.close());
  return db;
}

function seed(db, key, family, kind, bytes,
              state = 'ready') {
  db.prepare(
    'INSERT INTO photo_r2_pilot_objects VALUES ' +
    '(?,?,?,?,?,?,?,?)'
  ).run(key,family,key,kind,bytes,key,state,100);
}

function admit(db, sql = optimized, opts = {}) {
  const {
    key = 'new',
    family = 'A',
    kind = 'thumbnail',
    size = 100,
    globalCap = 1000,
    familyCap = 500,
    kindCap = 500
  } = opts;

  return db.prepare(sql).run(
    key,family,key,kind,size,key,100,
    family,size,globalCap,
    family,size,familyCap,
    kind,size,kindCap
  ).changes;
}

test('empty cache accepts valid reservation', t => {
  const db = setup(t);
  assert.equal(admit(db),1);
});

test('global capacity cannot be exceeded', t => {
  const db = setup(t);
  seed(db,'old','B','viewer',950);
  assert.equal(admit(db),0);
});

test('family capacity cannot be exceeded', t => {
  const db = setup(t);
  seed(db,'old','A','viewer',450);
  assert.equal(admit(db),0);
});

test('kind capacity cannot be exceeded', t => {
  const db = setup(t);
  seed(db,'old','B','thumbnail',450);
  assert.equal(admit(db),0);
});

test('exact capacity boundary is accepted', t => {
  const db = setup(t);
  seed(db,'old','A','thumbnail',400);
  assert.equal(admit(db),1);
});

test('archived family cannot reserve cache', t => {
  const db = setup(t);
  db.prepare(
    'INSERT INTO photo_r2_pilot_archives VALUES (?,?)'
  ).run('A','2026-12-16');
  assert.equal(admit(db),0);
});

test('duplicate object cannot reserve twice', t => {
  const db = setup(t);
  assert.equal(admit(db),1);
  assert.equal(admit(db),0);
});

test('pending reservations count toward capacity', t => {
  const db = setup(t);
  seed(db,'old','A','viewer',450,'pending');
  assert.equal(admit(db),0);
});

test('deleting reservations count toward capacity', t => {
  const db = setup(t);
  seed(db,'old','A','viewer',450,'deleting');
  assert.equal(admit(db),0);
});

test('sequential admissions cannot exceed quota', t => {
  const db = setup(t);
  let accepted = 0;

  for(let i=0;i<20;i++){
    accepted += admit(db,optimized,{key:'new-'+i});
  }

  assert.equal(accepted,5);

  assert.equal(db.prepare(
    'SELECT SUM(bytes) AS n FROM photo_r2_pilot_objects'
  ).get().n,500);
});

test('optimized SQL matches original admission decisions', t => {
  const a = setup(t);
  const b = setup(t);

  for(const db of [a,b]){
    seed(db,'a','A','thumbnail',120);
    seed(db,'b','B','viewer',200,'pending');
    seed(db,'c','C','thumbnail',150,'deleting');
  }

  for(let i=0;i<100;i++){
    const opts = {
      key:'test-'+i,
      family:['A','B','C'][i%3],
      kind:i%2?'viewer':'thumbnail',
      size:1+(i*37)%250,
      globalCap:1000+(i%4)*100,
      familyCap:300+(i%5)*50,
      kindCap:400+(i%6)*50
    };

    assert.equal(
      admit(a,original,opts),
      admit(b,optimized,opts),
      'Admission mismatch at case '+i
    );
  }

  const query =
    'SELECT * FROM photo_r2_pilot_objects ORDER BY object_key';

  assert.deepEqual(
    a.prepare(query).all(),
    b.prepare(query).all()
  );
});
