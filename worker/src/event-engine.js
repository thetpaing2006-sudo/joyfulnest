// Global inbox and outbox currently share DB. Keep writes atomic until physical sharding.
export function familyPostEvent(db,{familyId,actorId,resourceId,now}){
 return db.prepare("INSERT INTO event_outbox(id,family_id,actor_user_id,event_type,resource_id,created_at,available_at) VALUES(?,?,?,'family_post',?,?,?)").bind(crypto.randomUUID(),familyId,actorId,resourceId,now,now);
}
// One UUID per browser upload action, scoped to family and uploader.
export function uploadBatchId(value){
 const id=String(value||"").toLowerCase();
 return /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)?id:null;
}
function memoryEventId(familyId,actorId,batchId){return "memory:"+familyId+":"+actorId+":"+batchId;}
export function memoryUploadEvent(db,{familyId,actorId,albumId,mediaId,batchId,now}){
 const batch=uploadBatchId(batchId),key=batch||mediaId;
 // Lost tabs still deliver via the scheduled dispatcher after the fallback delay.
 const available=batch?new Date(Date.parse(now)+60*60*1000).toISOString():now;
 return db.prepare("INSERT OR IGNORE INTO event_outbox(id,family_id,actor_user_id,event_type,resource_id,created_at,available_at) VALUES(?,?,?,'memory_upload',?,?,?)")
  .bind(memoryEventId(familyId,actorId,key),familyId,actorId,albumId+":"+actorId+":"+key,now,available);
}
export function finishMemoryUploadBatch(db,{familyId,actorId,batchId,now}){
 return db.prepare("UPDATE event_outbox SET available_at=? WHERE id=? AND family_id=? AND actor_user_id=? AND event_type='memory_upload' AND status='pending' AND attempts=0 AND available_at>?")
  .bind(now,memoryEventId(familyId,actorId,batchId),familyId,actorId,now).run();
}
export async function dispatchEvents(db,limit=20,onDelivery=null){
 const recipients=new Set(),signals=new Map();
 const add=(id,kind)=>{if(!signals.has(id))signals.set(id,new Set());signals.get(id).add(kind);};
 const now=new Date().toISOString(),lease=new Date(Date.now()+120000).toISOString(),token=crypto.randomUUID();
 const claimed=await db.prepare("UPDATE event_outbox SET status='processing',lease_until=?,lease_token=?,attempts=attempts+1 WHERE id IN (SELECT id FROM event_outbox WHERE (status='pending' AND available_at<=?) OR (status='processing' AND lease_until<=?) ORDER BY available_at,id LIMIT ?) RETURNING *").bind(lease,token,now,now,Math.min(50,Math.max(1,limit))).all();
 for(const e of claimed.results||[]){
  try{
   const resourceJoin=e.event_type==='family_post'
    ?"JOIN family_hub_posts p ON p.id=e.resource_id AND p.family_id=e.family_id AND p.deleted_at IS NULL AND p.visibility='family'"
    :e.event_type==='memory_upload'
    ?"JOIN family_memory_albums a ON a.id=substr(e.resource_id,1,instr(e.resource_id,':')-1) AND a.family_id=e.family_id AND a.deletion_state='active'"
    :null;
   if(!resourceJoin)throw Error('Unsupported event type');
   const delivery=await db.batch([
    db.prepare("INSERT INTO notifications(id,recipient_user_id,family_id,actor_user_id,event_type,resource_id,created_at) SELECT lower(hex(randomblob(16))),m.user_id,m.family_id,e.actor_user_id,e.event_type,e.resource_id,e.created_at FROM event_outbox e "+resourceJoin+" JOIN family_members m ON m.family_id=e.family_id AND m.status='active' AND m.role<>'guest' AND m.user_id<>e.actor_user_id JOIN users u ON u.id=m.user_id AND u.status='active' WHERE e.id=? AND e.status='processing' AND e.lease_token=? ON CONFLICT(recipient_user_id,event_type,resource_id) DO NOTHING RETURNING recipient_user_id").bind(e.id,token),
    db.prepare("UPDATE event_outbox SET status='delivered',lease_until=NULL,lease_token=NULL,last_error=NULL WHERE id=? AND status='processing' AND lease_token=?").bind(e.id,token)
   ]);
   for(const row of delivery?.[0]?.results||[]){recipients.add(row.recipient_user_id);add(row.recipient_user_id,'refresh');if(e.event_type==='memory_upload')add(row.recipient_user_id,'room-memories');}
   if(e.event_type==='memory_upload')add(e.actor_user_id,'room-memories');
   if(e.event_type==='family_post')add(e.actor_user_id,'hub');
  }catch(err){
   const retry=new Date(Date.now()+Math.min(3600000,1000*2**Math.min(e.attempts,12))).toISOString();
   await db.prepare("UPDATE event_outbox SET status=?,available_at=?,lease_until=NULL,lease_token=NULL,last_error=? WHERE id=? AND lease_token=?").bind(e.attempts>=8?'failed':'pending',retry,String(err.message||err).slice(0,300),e.id,token).run();
  }
 }
 if(onDelivery&&signals.size)await onDelivery([...recipients],signals);
 return (claimed.results||[]).length;
}
