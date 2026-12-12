import {notifyRoomAccounts} from "./hub-live.js";
// Live room API uses the existing validated session; client family/user IDs are never trusted.
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
const str=(v,n=200)=>typeof v==="string"?v.trim().slice(0,n):"";
const day=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const clock=v=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const kinds={kitchen:["meal","recipe","grocery"],personal:["task","note","goal","reminder"]};
const types=["family","birthday","appointment","school","work","travel","meal","bill","task","milestone","anniversary"];
const eventFields="id, created_by AS createdBy, title, type, event_date AS date, time, end_time AS endTime, timezone, visibility, location, notes, participant_ids AS participantIds, linked_album_id AS linkedAlbumId, linked_room AS linkedRoom, recurrence_rule AS recurrenceRule, reminder_at AS reminderAt, created_at AS createdAt, updated_at AS updatedAt";
const itemFields="id, created_by AS createdBy, room, kind, title, detail, due_date AS dueDate, completed, related_id AS relatedId, created_at AS createdAt, updated_at AS updatedAt";
function unpack(row){if(!row)return null;return {...row,participantIds:JSON.parse(row.participantIds||"[]")}}
async function readBody(req){const raw=await req.text();if(raw.length>12000)throw Error("invalid body");return JSON.parse(raw)}
async function activeMembers(db,family){return (await db.prepare("SELECT u.id,u.display_name AS displayName,fm.role FROM family_members fm JOIN users u ON u.id=fm.user_id WHERE fm.family_id=? AND fm.status='active' AND u.status='active'").bind(family).all()).results||[]}
export async function handleFamilyRooms(req,env,session,ctx){
 if(!session)return json({error:"Unauthorized."},401);
 const url=new URL(req.url), m=url.pathname.match(/^\/api\/family\/rooms\/(calendar|kitchen|personal)(?:\/([^/]+))?$/);
 if(!m)return json({error:"Not found."},404);
 const [,room,id]=m,db=env.DB,family=session.family_id,user=session.user_id,method=req.method,now=new Date().toISOString();
 if(session.role==="guest"&&(room!=="calendar"||method!=="GET"||id))return json({error:"Guest access is limited to invited family events."},403);
 function signal(scope,knownMembers){
  if(!ctx||!env.HUB_LIVE)return;
  ctx.waitUntil((async()=>{
   const privateScope=scope==="personal"||scope==="calendar-private";
   const ids=privateScope?[user]:knownMembers?knownMembers.filter(m=>m.role!=="guest").map(m=>m.id):(await db.prepare("SELECT fm.user_id AS id FROM family_members fm JOIN users u ON u.id=fm.user_id WHERE fm.family_id=? AND fm.status='active' AND fm.role<>'guest' AND u.status='active'").bind(family).all()).results.map(m=>m.id);
   await notifyRoomAccounts(env,ids,scope);
  })().catch(()=>console.warn("Room live signal unavailable; retry on reconnect")));
 }
 try{
  if(room==="calendar"){
   if(method==="GET"&&!id){
    const from=url.searchParams.get("from"),to=url.searchParams.get("to");
    if(!day(from)||!day(to)||from>to||Date.parse(to)-Date.parse(from)>100*86400000)return json({error:"Choose a date range up to 100 days."},400);
    if(session.role==="guest"){const rows=await db.prepare("SELECT id,title,type,event_date AS date,time,end_time AS endTime,timezone,location,notes FROM family_calendar_events WHERE family_id=? AND deleted_at IS NULL AND visibility='family' AND event_date BETWEEN ? AND ? AND EXISTS(SELECT 1 FROM json_each(participant_ids) WHERE value=?) ORDER BY event_date,time,id LIMIT 1000").bind(family,from,to,user).all();return json({events:rows.results||[],members:[]});}
    const rows=await db.prepare("SELECT "+eventFields+" FROM family_calendar_events WHERE family_id=? AND deleted_at IS NULL AND (visibility='family' OR created_by=?) AND event_date BETWEEN ? AND ? ORDER BY event_date,time,id LIMIT 1000").bind(family,user,from,to).all();
    const members=await activeMembers(db,family);
    return json({events:(rows.results||[]).map(unpack),members:members.map(({id,displayName})=>({id,displayName}))});
   }
   if(method==="POST"&&!id){
    const body=await readBody(req),title=str(body.title),type=str(body.type),date=body.date,visibility=body.visibility==="private"?"private":"family",time=body.time||"",end=body.endTime||"";
    if(!title||!types.includes(type)||!day(date)||(time&&!clock(time))||(end&&(!clock(end)||!time||end<time)))return json({error:"Invalid event title, type, date or time."},400);
    let timezone=str(body.timezone,80);try{new Intl.DateTimeFormat("en",{timeZone:timezone})}catch{return json({error:"Invalid timezone."},400)}
    const members=await activeMembers(db,family),active=new Set(members.map(x=>x.id));
    const participants=visibility==="private"?[user]:Array.isArray(body.participantIds)?[...new Set(body.participantIds)].filter(x=>active.has(x)):[]; 
    let album=str(body.linkedAlbumId),linkedRoom=["Memories","Dining","Finance"].includes(body.linkedRoom)?body.linkedRoom:"";
    if(album){const a=await db.prepare("SELECT id FROM family_memory_albums WHERE id=? AND family_id=?").bind(album,family).first();if(!a)return json({error:"Album not found."},404);linkedRoom="Memories";}
    if(linkedRoom==="Finance"&&!["owner","family_admin","parent","adult","admin"].includes(session.role))return json({error:"Finance is not available to this member."},403);
    const eventId=crypto.randomUUID();
    await db.prepare("INSERT INTO family_calendar_events(id,family_id,created_by,title,type,event_date,time,end_time,timezone,visibility,location,notes,participant_ids,linked_album_id,linked_room,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(eventId,family,user,title,type,date,time||null,end||null,timezone,visibility,str(body.location),str(body.notes,2000),JSON.stringify(participants),album||null,linkedRoom||null,now,now).run();
    signal(visibility==='private'?'calendar-private':'calendar',members);
    return json({id:eventId},201);
   }
   if(method==="DELETE"&&id){
    const res=await db.prepare("UPDATE family_calendar_events SET deleted_at=?,updated_at=? WHERE id=? AND family_id=? AND created_by=? AND deleted_at IS NULL RETURNING visibility").bind(now,now,id,family,user).first();
    if(res)signal(res.visibility==="private"?"calendar-private":"calendar");
    return res?json({ok:true}):json({error:"Event not found or not yours."},404);
   }
   return json({error:"Method not allowed."},405);
  }
  const personal=room==="personal";
  if(method==="GET"&&!id){
   const rows=await db.prepare("SELECT "+itemFields+",(SELECT display_name FROM users WHERE id=family_room_items.created_by) AS contributorName FROM family_room_items WHERE family_id=? AND room=? AND deleted_at IS NULL"+(personal?" AND created_by=?":"")+" ORDER BY created_at DESC LIMIT 500").bind(...(personal?[family,room,user]:[family,room])).all();
   return json({items:rows.results||[]});
  }
  if(method==="POST"&&!id){
   const body=await readBody(req),title=str(body.title),kind=str(body.kind),date=body.dueDate||null;
   if(!title||!kinds[room].includes(kind)||(date&&!day(date))||(kind==="meal"&&!date))return json({error:"Invalid title, type or date."},400);
   let related=str(body.relatedId);
   if(related){if(personal)return json({error:"Private items cannot link to shared records."},400);
    const row=await db.prepare("SELECT id FROM family_room_items WHERE id=? AND family_id=? AND room='kitchen' AND kind='recipe' AND deleted_at IS NULL").bind(related,family).first();if(!row)return json({error:"Recipe not found."},404);}
   const itemId=crypto.randomUUID();
   await db.prepare("INSERT INTO family_room_items(id,family_id,created_by,room,kind,title,detail,due_date,related_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(itemId,family,user,room,kind,title,str(body.detail,4000),date,related||null,now,now).run();
   signal(room);
   return json({id:itemId},201);
  }
  if(method==="PATCH"&&id){
   const body=await readBody(req);if(typeof body.completed!=="boolean")return json({error:"Invalid completion state."},400);
   const res=await db.prepare("UPDATE family_room_items SET completed=?,updated_at=? WHERE id=? AND family_id=? AND room=? AND deleted_at IS NULL"+(personal?" AND created_by=?":" AND kind='grocery'")).bind(...(personal?[+body.completed,now,id,family,room,user]:[+body.completed,now,id,family,room])).run();
   if(res.meta?.changes)signal(room);
   return res.meta?.changes?json({ok:true}):json({error:"Item not found."},404);
  }
  if(method==="DELETE"&&id){
   const res=await db.prepare("UPDATE family_room_items SET deleted_at=?,updated_at=? WHERE id=? AND family_id=? AND room=? AND created_by=? AND deleted_at IS NULL").bind(now,now,id,family,room,user).run();
   if(res.meta?.changes)signal(room);
   return res.meta?.changes?json({ok:true}):json({error:"Item not found or not yours."},404);
  }
  return json({error:"Method not allowed."},405);
 }catch(error){
  if(/no such table: family_(calendar_events|room_items)/i.test(String(error?.message)))return json({error:"Room storage is not set up yet.",code:"ROOM_MIGRATION_REQUIRED"},503);
  if(error instanceof SyntaxError||error.message==="invalid body")return json({error:"Invalid request."},400);
  console.error("Family room request failed",{room,errorName:error?.name});return json({error:"Room could not be loaded or saved."},500);
 }
}
