import {notifyRoomAccounts} from "./hub-live.js";

// Dedicated Family Whiteboard API (quick shared notes, reminders, and to-dos).
// Uses the existing authenticated session; client family/user IDs are never trusted.
const json=(data,status=200)=>new Response(JSON.stringify(data),{
  status,
  headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}
});

const KINDS=new Set(["note","reminder","todo"]);
const COLORS=new Set(["cream","sage","amber","sky","rose"]);
const ADMIN_ROLES=new Set(["owner","family_admin","admin"]);
const MAX_BODY=280;
const LOCAL_HOSTS=new Set(["127.0.0.1","localhost","[::1]"]);
const SCHEMA_STATEMENTS=[
  "CREATE TABLE IF NOT EXISTS family_whiteboard_items (id TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id), created_by TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL DEFAULT 'note' CHECK(kind IN ('note','reminder','todo')), body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 280), color TEXT NOT NULL DEFAULT 'cream' CHECK(color IN ('cream','sage','amber','sky','rose')), pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)), completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0,1)), due_date TEXT, due_time TEXT, linked_event_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT)",
  "CREATE INDEX IF NOT EXISTS idx_whiteboard_family_active ON family_whiteboard_items(family_id, deleted_at, pinned, created_at)"
];
const LOCAL_ALTERS=[
  "ALTER TABLE family_whiteboard_items ADD COLUMN due_date TEXT",
  "ALTER TABLE family_whiteboard_items ADD COLUMN due_time TEXT",
  "ALTER TABLE family_whiteboard_items ADD COLUMN linked_event_id TEXT"
];
async function ensureLocalSchema(db){
  for(const sql of SCHEMA_STATEMENTS)await db.prepare(sql).run();
  for(const sql of LOCAL_ALTERS){try{await db.prepare(sql).run();}catch{}}
}
const isDay=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const isClock=v=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);

const str=(v,max=MAX_BODY)=>typeof v==="string"?v.trim().slice(0,max):"";

async function readBody(req){
  const raw=await req.text();
  if(raw.length>4000)throw Error("invalid body");
  return raw?JSON.parse(raw):{};
}

const fields="w.id, w.created_by AS createdBy, w.kind, w.body, w.color, w.pinned, w.completed, w.due_date AS dueDate, w.due_time AS dueTime, w.linked_event_id AS linkedEventId, w.created_at AS createdAt, w.updated_at AS updatedAt, u.display_name AS authorName";

function normalizeRow(row){
  return {
    id:row.id,
    createdBy:row.createdBy,
    authorName:row.authorName||"",
    kind:row.kind,
    body:row.body,
    color:row.color,
    pinned:row.pinned===1,
    completed:row.completed===1,
    dueDate:row.dueDate||null,
    dueTime:row.dueTime||null,
    linkedEventId:row.linkedEventId||null,
    createdAt:row.createdAt,
    updatedAt:row.updatedAt
  };
}

const WHITEBOARD_CACHE_TTL_MS=30000;
const whiteboardCache=new Map();
const inWorkersRuntime=()=>typeof globalThis.caches?.default==="object"||typeof globalThis.WebSocketPair==="function";
const invalidateWhiteboardCache=family=>whiteboardCache.delete(family);

export async function handleFamilyWhiteboard(req,env,session,ctx,retried=false){
  if(!session)return json({error:"Unauthorized."},401);
  if(session.role==="guest")return json({error:"Whiteboard is private to family members."},403);

  const url=new URL(req.url);
  const match=url.pathname.match(/^\/api\/family\/whiteboard(?:\/([^/]+))?$/);
  if(!match)return json({error:"Not found."},404);
  const itemId=match[1]||null;
  const db=env.DB,family=session.family_id,user=session.user_id,method=req.method,now=new Date().toISOString();

  function signal(){
    if(!ctx||!env.HUB_LIVE)return;
    ctx.waitUntil((async()=>{
      const rows=await db.prepare(
        "SELECT fm.user_id AS id FROM family_members fm JOIN users u ON u.id=fm.user_id WHERE fm.family_id=? AND fm.status='active' AND fm.role<>'guest' AND u.status='active'"
      ).bind(family).all();
      await notifyRoomAccounts(env,(rows.results||[]).map(r=>r.id),"whiteboard");
    })().catch(()=>console.warn("Whiteboard live signal unavailable; retry on reconnect")));
  }

  try{
    if(method==="GET"&&!itemId){
      const useCache=inWorkersRuntime(),nowMs=Date.now();
      if(useCache){
        const hit=whiteboardCache.get(family);
        if(hit&&hit.until>nowMs)return json({items:hit.items});
      }
      const rows=await db.prepare(
        "SELECT "+fields+" FROM family_whiteboard_items w LEFT JOIN users u ON u.id=w.created_by WHERE w.family_id=? AND w.deleted_at IS NULL ORDER BY w.pinned DESC, w.created_at DESC LIMIT 100"
      ).bind(family).all();
      const items=(rows.results||[]).map(normalizeRow);
      if(useCache){
        if(whiteboardCache.size>=500){for(const [k,v] of whiteboardCache){if(v.until<=nowMs)whiteboardCache.delete(k);}}
        whiteboardCache.set(family,{items,until:nowMs+WHITEBOARD_CACHE_TTL_MS});
      }
      return json({items});
    }

    if(method==="POST"&&!itemId){
      const body=await readBody(req);
      const text=str(body.body,MAX_BODY);
      const kind=body.kind===undefined?"note":str(body.kind,20);
      const color=body.color===undefined?"cream":str(body.color,20);
      const pinned=body.pinned===true?1:0;
      const dueDate=body.dueDate?str(body.dueDate,10):null;
      const dueTime=body.dueTime?str(body.dueTime,5):null;
      const linkedEventId=body.linkedEventId?str(body.linkedEventId,120):null;
      if(!text)return json({error:"Write a short note before posting."},400);
      if(!KINDS.has(kind))return json({error:"Invalid note type."},400);
      if(!COLORS.has(color))return json({error:"Invalid note color."},400);
      if(dueDate&&!isDay(dueDate))return json({error:"Invalid date."},400);
      if(dueTime&&!isClock(dueTime))return json({error:"Invalid time."},400);
      const id=crypto.randomUUID();
      await db.prepare(
        "INSERT INTO family_whiteboard_items(id,family_id,created_by,kind,body,color,pinned,completed,due_date,due_time,linked_event_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,0,?,?,?,?,?)"
      ).bind(id,family,user,kind,text,color,pinned,dueDate,dueTime,linkedEventId,now,now).run();
      const created=await db.prepare(
        "SELECT "+fields+" FROM family_whiteboard_items w LEFT JOIN users u ON u.id=w.created_by WHERE w.id=? AND w.family_id=?"
      ).bind(id,family).first();
      invalidateWhiteboardCache(family);
      signal();
      return json({id,item:normalizeRow(created)},201);
    }

    if(method==="PATCH"&&itemId){
      const existing=await db.prepare(
        "SELECT id,created_by,kind,body,color,pinned,completed FROM family_whiteboard_items WHERE id=? AND family_id=? AND deleted_at IS NULL"
      ).bind(itemId,family).first();
      if(!existing)return json({error:"Note not found."},404);
      const body=await readBody(req);
      const isPrivileged=existing.created_by===user||ADMIN_ROLES.has(session.role);

      let nextBody=existing.body;
      let nextKind=existing.kind;
      let nextColor=existing.color;
      let nextPinned=existing.pinned;
      let nextCompleted=existing.completed;

      if("body" in body||"kind" in body||"color" in body){
        if(!isPrivileged)return json({error:"Only the author or family admin can edit this note."},403);
        if("body" in body){
          const text=str(body.body,MAX_BODY);
          if(!text)return json({error:"Note text cannot be empty."},400);
          nextBody=text;
        }
        if("kind" in body){
          const k=str(body.kind,20);
          if(!KINDS.has(k))return json({error:"Invalid note type."},400);
          nextKind=k;
        }
        if("color" in body){
          const c=str(body.color,20);
          if(!COLORS.has(c))return json({error:"Invalid note color."},400);
          nextColor=c;
        }
      }
      if("pinned" in body){
        if(typeof body.pinned!=="boolean")return json({error:"Invalid pinned state."},400);
        nextPinned=body.pinned?1:0;
      }
      if("completed" in body){
        if(typeof body.completed!=="boolean")return json({error:"Invalid completion state."},400);
        nextCompleted=body.completed?1:0;
      }

      await db.prepare(
        "UPDATE family_whiteboard_items SET body=?,kind=?,color=?,pinned=?,completed=?,updated_at=? WHERE id=? AND family_id=? AND deleted_at IS NULL"
      ).bind(nextBody,nextKind,nextColor,nextPinned,nextCompleted,now,itemId,family).run();
      const updated=await db.prepare(
        "SELECT "+fields+" FROM family_whiteboard_items w LEFT JOIN users u ON u.id=w.created_by WHERE w.id=? AND w.family_id=?"
      ).bind(itemId,family).first();
      invalidateWhiteboardCache(family);
      signal();
      return json({ok:true,item:normalizeRow(updated)});
    }

    if(method==="DELETE"&&itemId){
      const existing=await db.prepare(
        "SELECT id,created_by FROM family_whiteboard_items WHERE id=? AND family_id=? AND deleted_at IS NULL"
      ).bind(itemId,family).first();
      if(!existing)return json({error:"Note not found."},404);
      if(existing.created_by!==user&&!ADMIN_ROLES.has(session.role)){
        return json({error:"Only the author or family admin can remove this note."},403);
      }
      await db.prepare(
        "UPDATE family_whiteboard_items SET deleted_at=?,updated_at=? WHERE id=? AND family_id=? AND deleted_at IS NULL"
      ).bind(now,now,itemId,family).run();
      invalidateWhiteboardCache(family);
      signal();
      return json({ok:true});
    }

    return json({error:"Method not allowed."},405);
  }catch(error){
    if(/no such table: family_whiteboard_items|no such column:.*(due_date|due_time|linked_event_id)/i.test(String(error?.message))){
      if(!retried&&LOCAL_HOSTS.has(url.hostname)){
        try{
          await ensureLocalSchema(db);
          return await handleFamilyWhiteboard(req,env,session,ctx,true);
        }catch{}
      }
      return json({error:"Whiteboard storage is not set up yet.",code:"WHITEBOARD_MIGRATION_REQUIRED"},503);
    }
    if(error instanceof SyntaxError||error.message==="invalid body"){
      return json({error:"Invalid request."},400);
    }
    console.error("Whiteboard request failed",{errorName:error?.name});
    return json({error:"Whiteboard could not be loaded or saved."},500);
  }
}
