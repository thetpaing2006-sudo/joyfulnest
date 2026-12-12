// Global inbox and outbox currently share DB. Keep writes atomic until physical sharding.
export function familyPostEvent(db,{familyId,actorId,resourceId,now}){
 return db.prepare("INSERT INTO event_outbox(id,family_id,actor_user_id,event_type,resource_id,created_at,available_at) VALUES(?,?,?,'family_post',?,?,?)").bind(crypto.randomUUID(),familyId,actorId,resourceId,now,now);
}
export async function dispatchEvents(db,limit=20){
 const now=new Date().toISOString(),lease=new Date(Date.now()+120000).toISOString(),token=crypto.randomUUID();
 const claimed=await db.prepare("UPDATE event_outbox SET status='processing',lease_until=?,lease_token=?,attempts=attempts+1 WHERE id IN (SELECT id FROM event_outbox WHERE (status='pending' AND available_at<=?) OR (status='processing' AND lease_until<=?) ORDER BY available_at,id LIMIT ?) RETURNING *").bind(lease,token,now,now,Math.min(50,Math.max(1,limit))).all();
 for(const e of claimed.results||[]){
  try{
   if(e.event_type!=='family_post')throw Error('Unsupported event type');
   await db.batch([
    db.prepare("INSERT OR IGNORE INTO notifications(id,recipient_user_id,family_id,actor_user_id,event_type,resource_id,created_at) SELECT lower(hex(randomblob(16))),m.user_id,m.family_id,e.actor_user_id,e.event_type,e.resource_id,e.created_at FROM event_outbox e JOIN family_hub_posts p ON p.id=e.resource_id AND p.family_id=e.family_id AND p.deleted_at IS NULL AND p.visibility='family' JOIN family_members m ON m.family_id=e.family_id AND m.status='active' AND m.role<>'guest' AND m.user_id<>e.actor_user_id JOIN users u ON u.id=m.user_id AND u.status='active' WHERE e.id=? AND e.status='processing' AND e.lease_token=?").bind(e.id,token),
    db.prepare("UPDATE event_outbox SET status='delivered',lease_until=NULL,lease_token=NULL,last_error=NULL WHERE id=? AND status='processing' AND lease_token=?").bind(e.id,token)
   ]);
  }catch(err){
   const retry=new Date(Date.now()+Math.min(3600000,1000*2**Math.min(e.attempts,12))).toISOString();
   await db.prepare("UPDATE event_outbox SET status=?,available_at=?,lease_until=NULL,lease_token=NULL,last_error=? WHERE id=? AND lease_token=?").bind(e.attempts>=8?'failed':'pending',retry,String(err.message||err).slice(0,300),e.id,token).run();
  }
 }
 return (claimed.results||[]).length;
}
