import {recoveryKinds} from "./recovery-kinds.js";
import {validateRecoveryBackup} from "./recovery-backup-validation.js";
import {checkpointRecoveryManifestPage} from "./recovery-manifest.js";

// A verified job remains write-locked throughout backup. No destructive actions here.
export async function processRecoveryBackup(env,{getConnection,getToken,clock=()=>new Date(),checkpoint=checkpointRecoveryManifestPage}){
 const db=env.DB,now=clock().toISOString();
 let job=await db.prepare("SELECT * FROM family_recovery_jobs WHERE state='verified' AND backup_completed_at IS NULL AND available_at<=? AND (lease_until IS NULL OR lease_until<=?) ORDER BY available_at,id LIMIT 1").bind(now,now).first();
 if(!job)return;
 const token=crypto.randomUUID(),until=new Date(Date.parse(now)+120000).toISOString();
 const claim=await db.prepare("UPDATE family_recovery_jobs SET lease_token=?,lease_until=? WHERE id=? AND state='verified' AND backup_completed_at IS NULL AND available_at<=? AND (lease_until IS NULL OR lease_until<=?)").bind(token,until,job.id,now,now).run();
 if(!claim.meta?.changes)return;
 job=await db.prepare("SELECT * FROM family_recovery_jobs WHERE id=? AND state='verified' AND lease_token=? AND lease_until>?").bind(job.id,token,clock().toISOString()).first();
 if(!job)return;
 const finish=async(kind,cursor,completed,failures,state,delay=0)=>(await db.prepare("UPDATE family_recovery_jobs SET backup_kind=?,backup_stage=?,backup_cursor=?,backup_completed_at=?,failed_count=?,state=?,available_at=?,updated_at=?,lease_token=NULL,lease_until=NULL WHERE id=? AND state='verified' AND lease_token=? AND lease_until>?").bind(kind==="albums"?"albums":"media",kind,cursor,completed,failures,state,new Date(clock().getTime()+delay).toISOString(),clock().toISOString(),job.id,token,clock().toISOString()).run()).meta?.changes > 0;
 try{
  const valid=await db.prepare("SELECT 1 AS ok FROM invitations i JOIN users u ON u.email=i.email JOIN family_members m ON m.user_id=u.id WHERE i.id=? AND u.id=? AND i.family_id=? AND i.role<>'guest' AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>? AND m.family_id=? AND m.role='owner' AND m.status='active' AND NOT EXISTS(SELECT 1 FROM family_members x WHERE x.family_id=m.family_id AND x.user_id<>u.id AND x.status<>'removed') AND NOT EXISTS(SELECT 1 FROM memory_upload_sessions x WHERE x.family_id=m.family_id AND x.status='pending')").bind(job.invitation_id,job.user_id,job.target_family_id,now,job.source_family_id).first();
  if(!valid)return await finish((job.backup_stage||job.backup_kind),job.backup_cursor,null,job.failed_count,'blocked');
  const page=await checkpoint(env,{...job,lease_token:token},{kind:(job.backup_stage||job.backup_kind),cursor:job.backup_cursor,getConnection,getToken});
  if(page.nextCursor!==null){
   if(typeof page.nextCursor!=="string"||page.nextCursor<=job.backup_cursor)throw new Error("Invalid backup cursor");
   return await finish((job.backup_stage||job.backup_kind),page.nextCursor,null,0,'verified');
  }
  const next=recoveryKinds[recoveryKinds.indexOf(job.backup_stage||job.backup_kind)+1];
  if(next)return await finish(next,'',null,0,'verified');
  await validateRecoveryBackup(env,job);
  // Completion is a scheduler checkpoint, not authorization for cleanup.
  return await finish('reactions',job.backup_cursor,clock().toISOString(),0,'verified');
 }catch{
  const failures=job.failed_count+1;
  // Stop after five consecutive failures; blocked jobs cannot switch and release the snapshot lock.
  return await finish((job.backup_stage||job.backup_kind),job.backup_cursor,null,failures,failures>=5?'blocked':'verified',Math.min(3600000,60000*2**Math.min(failures-1,6)));
 }
}
