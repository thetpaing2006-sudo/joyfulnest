import {mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {automaticMetadataStatement,metadataBindings} from '../worker/src/photo-v2-metadata-persistence.mjs';
const dir=mkdtempSync(join(tmpdir(),'jn-p5d-'));
const config=join(dir,'wrangler.json');
writeFileSync(config,JSON.stringify({name:'jn-p5d-isolated',compatibility_date:'2025-01-01',d1_databases:[{binding:'DB',database_name:'jn-p5d-fixture',database_id:'00000000-0000-4000-8000-000000000024'}]}));
const hash='a'.repeat(64);
function execute(sql){const file=join(dir,'query.sql');writeFileSync(file,sql);const r=spawnSync('npx',['--no-install','wrangler','d1','execute','jn-p5d-fixture','--local','--config',config,'--persist-to',join(dir,'state'),'--file',file,'--json'],{encoding:'utf8',cwd:process.cwd()});if(r.status!==0)throw Error(r.stderr||r.stdout||String(r.error));return JSON.parse(r.stdout);}
function check(sql,expected){const r=execute(sql);assert.equal(r.at(-1).results[0].n,expected);}
const literal=v=>v===null?'NULL':typeof v==='number'?String(v):"'"+v.replaceAll("'","''")+"'";
function write(iso){const b=metadataBindings({photoId:'p',familyId:'f',archiveSha256:hash},{iso},'2026-12-23T00:00:00Z');let i=0;return automaticMetadataStatement('SELECT photoId,familyId,archiveSha256 FROM permitted').replace(/\?/g,()=>literal(b[i++]))+';';}
execute(`CREATE TABLE photo_v2_photos(id TEXT PRIMARY KEY,family_id TEXT,archive_sha256 TEXT); CREATE TABLE locks(family_id TEXT); CREATE VIEW photo_v2_recovery_locks AS SELECT family_id FROM locks; CREATE TABLE permitted(photoId TEXT,familyId TEXT,archiveSha256 TEXT); INSERT INTO photo_v2_photos VALUES('p','f','${hash}'); INSERT INTO permitted VALUES('p','f','${hash}');\n`+readFileSync(new URL('../worker/migrations/0024_photo_v2_metadata.sql',import.meta.url),'utf8'));
check(write(100)+' SELECT count(*) AS n FROM photo_v2_metadata WHERE iso=100;',1);console.log('PASS D1 insertion');
check(write(100)+' SELECT count(*) AS n FROM photo_v2_metadata;',1);console.log('PASS duplicate row protection');
check("UPDATE photo_v2_metadata SET place_name='Manual',place_source='manual',location_hidden=1;"+write(200)+" SELECT count(*) AS n FROM photo_v2_metadata WHERE iso=200 AND place_name='Manual' AND location_hidden=1;",1);console.log('PASS manual and hidden preservation');
check("INSERT INTO locks VALUES('f');"+write(300)+' SELECT count(*) AS n FROM photo_v2_metadata WHERE iso=200;',1);console.log('PASS recovery guard');
check('DELETE FROM locks; DELETE FROM permitted;'+write(400)+' SELECT count(*) AS n FROM photo_v2_metadata WHERE iso=200;',1);console.log('PASS revoked scope');
console.log('===== ISOLATED D1 SQL FIXTURE 5/5 PASS =====');console.log('Temporary fixture:',dir);
