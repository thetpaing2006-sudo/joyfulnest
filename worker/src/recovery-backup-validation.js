import {recoveryKinds,recoveryTables} from "./recovery-kinds.js";
// Validate persisted receipt chains against the locked source snapshot.
export function validateReceiptChain(rows,expected){
 if(!Number.isSafeInteger(expected)||expected<0||!rows.length)throw new Error("Missing manifest receipts");
 const byCursor=new Map(rows.map(row=>[row.cursor,row]));
 if(byCursor.size!==rows.length)throw new Error("Duplicate cursor");
 let cursor="",count=0,visited=0;
 const ids=new Set();
 while(true){
  const row=byCursor.get(cursor);
  if(!row||!row.drive_file_id||!row.drive_folder_id||ids.has(row.drive_file_id))throw new Error("Invalid manifest receipt");
  ids.add(row.drive_file_id);
  if(!Number.isInteger(row.item_count)||row.item_count<0||row.item_count>100)throw new Error("Invalid manifest count");
  count+=row.item_count;visited++;
  if(row.next_cursor===null)break;
  if(typeof row.next_cursor!=="string"||row.next_cursor<=cursor||row.item_count!==100)throw new Error("Invalid manifest continuity");
  cursor=row.next_cursor;
 }
 if(visited!==rows.length||count!==expected)throw new Error("Manifest count mismatch");
 return ids;
}
export async function validateRecoveryBackup(env,job,{requireReadback=false}={}){
 const db=env.DB;
 if(job.verified_count!==job.expected_count)throw new Error("Original verification incomplete");
 const seen=new Set();
 for(const kind of recoveryKinds){
  const table=recoveryTables[kind];
  const total=await db.prepare("SELECT COUNT(*) AS total FROM "+table+" WHERE family_id=?").bind(job.source_family_id).first();
  if(!total||!Number.isSafeInteger(total.total))throw new Error("Missing source count");
  if(kind==="media"&&total.total!==job.expected_count)throw new Error("Source media count changed");
  const rows=(await db.prepare("SELECT cursor,next_cursor,drive_file_id,drive_folder_id,item_count,readback_at FROM family_recovery_manifest_pages WHERE job_id=? AND kind=?").bind(job.id,kind).all()).results||[];
  if(requireReadback&&rows.some(row=>!row.readback_at))throw new Error("Manifest readback incomplete");
  for(const id of validateReceiptChain(rows,total.total)){
   if(seen.has(id))throw new Error("Reused manifest file");
   seen.add(id);
  }
 }
}
