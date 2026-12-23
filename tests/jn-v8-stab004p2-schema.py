import sqlite3, pathlib, unittest
SQL=(pathlib.Path(__file__).resolve().parents[1]/'worker/migrations/0024_photo_v2_metadata.sql').read_text()
class Schema(unittest.TestCase):
 def setUp(self):
  self.db=sqlite3.connect(':memory:'); self.db.execute('PRAGMA foreign_keys=ON')
  self.db.executescript('CREATE TABLE photo_v2_photos(id TEXT PRIMARY KEY,family_id TEXT,archive_sha256 TEXT); CREATE TABLE photo_v2_recovery_locks(family_id TEXT PRIMARY KEY);')
  self.db.execute('INSERT INTO photo_v2_photos VALUES(?,?,?)',('p','f','a'*64)); self.db.executescript(SQL)
 def add(self,f='f',h='a'*64): self.db.execute('INSERT INTO photo_v2_metadata(photo_id,family_id,archive_sha256,updated_at) VALUES(?,?,?,?)',('p',f,h,'2026-12-23'))
 def test_valid(self): self.add(); self.assertEqual(self.db.execute('SELECT location_hidden FROM photo_v2_metadata').fetchone(),(0,))
 def test_family(self):
  with self.assertRaises(sqlite3.IntegrityError): self.add('other')
 def test_hash(self):
  with self.assertRaises(sqlite3.IntegrityError): self.add(h='b'*64)
 def test_duplicate(self):
  self.add()
  with self.assertRaises(sqlite3.IntegrityError): self.add()
 def test_lock_insert(self):
  self.db.execute("INSERT INTO photo_v2_recovery_locks VALUES('f')")
  with self.assertRaises(sqlite3.IntegrityError): self.add()
 def test_lock_mutations(self):
  self.add(); self.db.execute("INSERT INTO photo_v2_recovery_locks VALUES('f')")
  for sql in ['UPDATE photo_v2_metadata SET location_hidden=1','DELETE FROM photo_v2_metadata']:
   with self.assertRaises(sqlite3.IntegrityError): self.db.execute(sql)
 def test_identity(self):
  self.add()
  with self.assertRaises(sqlite3.IntegrityError): self.db.execute("UPDATE photo_v2_metadata SET family_id='other'")
 def test_rollback_empty_fixture(self):
  self.db.execute('DROP TABLE photo_v2_metadata'); self.assertEqual(self.db.execute('SELECT count(*) FROM photo_v2_photos').fetchone(),(1,))
if __name__=='__main__': unittest.main(verbosity=2)
