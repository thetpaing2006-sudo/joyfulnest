// Recovery staging contract, not registered in the current recovery scheduler.
// A future integration must hold the same recovery write lock for every page.
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export async function deviceRecoveryPage(db,family,cursor='',limit=10){
 if(!validId(family)||(cursor!==''&&!validId(cursor))||!Number.isInteger(limit)||limit<1||limit>10)throw Error('Invalid recovery cursor');
 const unresolved=await db.prepare("SELECT id FROM hub_device_batches WHERE family_id=? AND state<>'sealed' LIMIT 1").bind(family).first();
 if(unresolved)throw Error('Unresolved Living Room upload; recovery must wait for reconciliation');
 const broken=await db.prepare("SELECT b.id FROM hub_device_batches b LEFT JOIN hub_device_drive_targets t ON t.batch_id=b.id AND t.family_id=b.family_id WHERE b.family_id=? AND (t.batch_id IS NULL OR t.drive_account_id IS NOT b.drive_account_id OR (SELECT count(*) FROM hub_device_photos p WHERE p.batch_id=b.id AND p.family_id=b.family_id AND p.state='verified')<>b.photo_count OR (SELECT count(*) FROM hub_device_photos p WHERE p.batch_id=b.id AND p.family_id=b.family_id)<>b.photo_count OR (SELECT coalesce(sum(bytes),0) FROM hub_device_photos p WHERE p.batch_id=b.id AND p.family_id=b.family_id)<>b.total_bytes) LIMIT 1").bind(family).first();
 if(broken)throw Error('Incomplete Living Room backup metadata');
 const {results=[]}=await db.prepare("SELECT p.id,p.batch_id,p.family_id,p.position,p.caption,p.sha256,p.bytes,p.width,p.height,p.drive_file_id,p.state,b.user_id,b.request_id,b.created_at,b.expires_at,b.photo_count,b.total_bytes,b.drive_account_id,b.state AS batch_state,t.root_folder_id,t.folder_id FROM hub_device_photos p JOIN hub_device_batches b ON b.id=p.batch_id AND b.family_id=p.family_id JOIN hub_device_drive_targets t ON t.batch_id=b.id AND t.family_id=b.family_id WHERE p.family_id=? AND p.id>? AND p.state='verified' AND b.state='sealed' ORDER BY p.id LIMIT ?").bind(family,cursor,limit+1).all();
 const rows=results.slice(0,limit);
 return {version:1,kind:'hub-device-photos',items:rows,nextCursor:results.length>limit?rows.at(-1).id:null};
}
// Validate the actual durable bytes for each bounded manifest page before a future
// recovery checkpoint may advance. Never changes the source Drive or D1.
export async function verifyDeviceRecoveryPage(adapter,page){
 if(page?.kind!=='hub-device-photos'||page.version!==1||!Array.isArray(page.items)||page.items.length>10)throw Error('Invalid device recovery page');
 for(const p of page.items){
  const b={id:p.batch_id,family_id:p.family_id,drive_account_id:p.drive_account_id,state:p.batch_state};
  if(await adapter.verifyRecoveryPhoto(b,p)!==true)throw Error('Device photo recovery verification failed');
 }
 return true;
}
