// Family Memory Frame V2. All candidates are approved images in active albums
// of the authenticated non-guest family. Store only selection IDs/reasons, not
// copies of media, credentials, location or metadata.
const DAY=86400000, DEFAULT=6, MAX=8, WINDOW=8, SAMPLE_ALBUMS=10, SAMPLE_PER_ALBUM=8;
export const ANNIVERSARY_INDEX="idx_memory_frame_anniversary";
const dateValue=value=>{
 const s=String(value||"").slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return NaN;
 const n=Date.parse(s+"T00:00:00Z");
 return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n:NaN;
};
const validDate=v=>Number.isFinite(dateValue(v))?String(v).slice(0,10):"";
const days=(today,value)=>Number.isFinite(dateValue(value))?(dateValue(today)-dateValue(value))/DAY:Infinity;
const recent=(today,value)=>days(today,value)>=0&&days(today,value)<=7;
const anniversary=(today,value)=>validDate(value)&&String(value).slice(5,10)===today.slice(5,10)&&String(value).slice(0,4)<today.slice(0,4);
export function stableMemoryHash(value){let n=2166136261;for(const ch of String(value)){n=Math.imul(n^ch.charCodeAt(0),16777619)}return n>>>0}
const special=r=>["on_this_day","birthday","anniversary","milestone"].includes(r);
export function frameReason(photo,today,occasions=new Map()){
 const date=validDate(photo.photoDate)||validDate(photo.momentDate);
 if(anniversary(today,date))return "on_this_day";
 const occasion=occasions.get(photo.albumId);
 if(["birthday","anniversary","milestone"].includes(occasion))return occasion;
 if(recent(today,photo.createdAt)||recent(today,date))return "new_photos";
 if(String(photo.caption||"").trim()||String(photo.aboutNotes||"").trim()||date)return "meaningful";
 return "rediscover";
}
const priorities={on_this_day:0,birthday:1,anniversary:1,milestone:1,new_photos:2,meaningful:3,rediscover:4};
function cleanHistory(raw){
 try{
  const entries=JSON.parse(raw||"[]");
  if(!Array.isArray(entries))return [];
  return entries.filter(x=>x&&validDate(x.day)===x.day&&Array.isArray(x.slides)).map(x=>({day:x.day,slides:[...new Map(x.slides.filter(y=>y&&typeof y.id==="string"&&y.id.length<=160).map(y=>[y.id,{id:y.id,reason:Object.hasOwn(priorities,y.reason)?y.reason:"rediscover"}])).values()].slice(0,MAX)})).sort((a,b)=>a.day.localeCompare(b.day)).slice(-WINDOW);
 }catch{return []}
}
export function chooseMemorySlides(candidates,today,history=[],occasions=new Map(),fixed=[],requestedCount=0){
 const unique=[...new Map(candidates.filter(p=>p?.id&&p.albumId).map(p=>[p.id,{...p,reason:frameReason(p,today,occasions)}])).values()];
 const past=new Map();
 for(const h of history)if(days(today,h.day)>=1&&days(today,h.day)<=7)for(const s of h.slides||[])if(!past.has(s.id)||past.get(s.id)<h.day)past.set(s.id,h.day);
 const compare=(a,b)=>priorities[a.reason]-priorities[b.reason]||String(past.get(a.id)||"").localeCompare(String(past.get(b.id)||""))||stableMemoryHash(today+":"+a.id)-stableMemoryHash(today+":"+b.id)||a.id.localeCompare(b.id);
 unique.sort(compare);
 const target=Math.min(unique.length,requestedCount||((unique.length>=8&&unique.filter(p=>special(p.reason)).length>=4&&new Set(unique.map(p=>p.albumId)).size>=3)?MAX:DEFAULT));
 const selected=[],ids=new Set(),albumCounts=new Map();
 const take=p=>{selected.push(p);ids.add(p.id);albumCounts.set(p.albumId,(albumCounts.get(p.albumId)||0)+1)};
 for(const f of fixed){const p=unique.find(x=>x.id===f.id);if(p&&!ids.has(p.id)&&selected.length<target)take(p)}
 const fresh=p=>special(p.reason)||!past.has(p.id);
 // Prefer no more than two photos per album/event and no repeat in seven days.
 // Relax cooldown and diversity only when there are too few eligible photos.
 for(const [allowRepeat,allowMore] of [[false,false],[true,false],[false,true],[true,true]]){
  while(selected.length<target){
   const pool=unique.filter(p=>!ids.has(p.id)&&(allowRepeat||fresh(p))&&(allowMore||(albumCounts.get(p.albumId)||0)<2));
   if(!pool.length)break;
   const last=selected.at(-1),priority=priorities[pool[0].reason];
   // Avoid adjacent pictures of the same album where the next equally ranked
   // candidate belongs to a different album.
   take(pool.find(p=>priorities[p.reason]===priority&&p.albumId!==last?.albumId)||pool[0]);
  }
 }
 return selected;
}
const columns=`m.id, m.album_id AS albumId, a.name AS albumName, a.moment_date AS momentDate,
 substr(a.about_notes,1,160) AS aboutNotes, m.photo_date AS photoDate, substr(m.caption,1,160) AS caption,
 m.created_at AS createdAt, u.id AS contributorId, u.display_name AS contributorName`;
const joins=`JOIN family_memory_albums a ON a.id=m.album_id AND a.family_id=m.family_id AND a.deletion_state='active'
 LEFT JOIN family_members fm ON fm.family_id=m.family_id AND fm.user_id=m.uploaded_by AND fm.status='active'
 LEFT JOIN users u ON u.id=fm.user_id AND u.status='active'`;
const eligible=`m.family_id=? AND m.moderation_status='approved' AND m.media_type='image' AND m.album_id IS NOT NULL`;
const select=(hint="")=>`SELECT ${columns} FROM family_media m ${hint} ${joins} WHERE ${eligible}`;
export const anniversarySQL=`${select("INDEXED BY "+ANNIVERSARY_INDEX)} AND m.photo_date IS NOT NULL AND substr(m.photo_date,6,5)=? AND m.photo_date<? ORDER BY m.photo_date DESC,m.id DESC LIMIT 48`;
const recentSQL=`${select()} ORDER BY m.created_at DESC,m.id DESC LIMIT 48`;
const albumSampleSQL=(direction)=>`${select("INDEXED BY idx_media_album_summary")} AND m.album_id=? AND m.created_at ${direction==="forward"?">=":"<"} ? ORDER BY m.created_at ${direction==="forward"?"ASC":"DESC"},m.id ${direction==="forward"?"ASC":"DESC"} LIMIT ${SAMPLE_PER_ALBUM}`;
async function occasionsFor(db,familyId,today){
 const q=await db.prepare(`SELECT DISTINCT linked_album_id AS id,type FROM family_calendar_events WHERE family_id=?
 AND visibility='family' AND deleted_at IS NULL AND linked_album_id IS NOT NULL
 AND type IN ('birthday','anniversary','milestone') AND (event_date=? OR (type IN ('birthday','anniversary') AND event_date<? AND substr(event_date,6,5)=substr(?,6,5)))`).bind(familyId,today,today,today).all();
 const priority={birthday:0,anniversary:1,milestone:2},map=new Map();
 for(const row of q.results||[])if(!map.has(row.id)||priority[row.type]<priority[map.get(row.id)])map.set(row.id,row.type);
 return map;
}
async function readSelected(db,familyId,entries){
 const ids=entries.map(e=>e.id);if(!ids.length)return [];
 const q=await db.prepare(`${select()} AND m.id IN (${ids.map(()=>"?").join(",")})`).bind(familyId,...ids).all();
 const byId=new Map((q.results||[]).map(p=>[p.id,p]));
 return ids.map(id=>byId.get(id)).filter(Boolean);
}
function albumAnchor(album,today){
 const end=dateValue(today)+DAY,start=Math.min(end-1,Number.isFinite(Date.parse(album.createdAt))?Date.parse(album.createdAt):end-DAY*365);
 return new Date(start+Math.floor((end-start)*(stableMemoryHash(today+":"+album.id)/4294967296))).toISOString();
}
async function loadCandidates(db,familyId,today,occasions){
 // The anniversary expression index is required. Its absence fails closed
 // to the legacy Home path instead of scanning the entire family archive.
 const [anniversaryRows,recentRows,albumRows]=await db.batch([
  db.prepare(anniversarySQL).bind(familyId,today.slice(5,10),today),
  db.prepare(recentSQL).bind(familyId),
  db.prepare("SELECT id,moment_date AS momentDate,created_at AS createdAt FROM family_memory_albums WHERE family_id=? AND deletion_state='active' ORDER BY id").bind(familyId)
 ]);
 const albums=(albumRows.results||[]).sort((a,b)=>Number(Boolean(anniversary(today,b.momentDate)||occasions.has(b.id)))-Number(Boolean(anniversary(today,a.momentDate)||occasions.has(a.id)))||stableMemoryHash(today+":"+a.id)-stableMemoryHash(today+":"+b.id)||a.id.localeCompare(b.id)).slice(0,SAMPLE_ALBUMS);
 const samples=albums.length?await db.batch(albums.flatMap(a=>{const anchor=albumAnchor(a,today);return [db.prepare(albumSampleSQL("forward")).bind(familyId,a.id,anchor),db.prepare(albumSampleSQL("backward")).bind(familyId,a.id,anchor)]})):[];
 return [...(anniversaryRows.results||[]),...(recentRows.results||[]),...samples.flatMap(q=>q.results||[])];
}
function slideDTO(row){
 return {id:row.id,albumId:row.albumId,albumName:row.albumName||"",photoDate:validDate(row.photoDate),momentDate:validDate(row.momentDate),caption:row.caption||"",aboutNotes:row.aboutNotes||"",contributorId:row.contributorId||null,contributorName:row.contributorName||"",reason:row.reason};
}
export async function pickMemoryFrameV2(db,familyId,today){
 if(!familyId||validDate(today)!==today)return null;
 const key="family.memory-frame-v2:"+familyId;
 const read=()=>db.prepare("SELECT value_json FROM app_settings WHERE key=? AND family_id=? AND scope='family'").bind(key,familyId).first();
 // One CAS attempt followed by a readback avoids expensive re-election during
 // simultaneous Home opens. Missing/index-incompatible DBs use legacy Home.
 try{
  const row=await read(),history=cleanHistory(row?.value_json);
  const prior=history.find(h=>h.day===today),fixed=prior?await readSelected(db,familyId,prior.slides):[];
  let selected;
  if(prior?.slides.length&&fixed.length===prior.slides.length){
   const occasions=prior.slides.some(s=>["birthday","anniversary","milestone"].includes(s.reason))?await occasionsFor(db,familyId,today):new Map();
   selected=fixed.map(p=>({...p,reason:frameReason(p,today,occasions)}));
   return {version:2,day:today,slides:selected.map(slideDTO)};
  }
  const occasions=await occasionsFor(db,familyId,today);
  const candidates=[...fixed,...await loadCandidates(db,familyId,today,occasions)];
  selected=chooseMemorySlides(candidates,today,history,occasions,fixed,prior?.slides.length||0);
  if(!selected.length)return {version:2,day:today,slides:[]};
  const entry={day:today,slides:selected.map(p=>({id:p.id,reason:p.reason}))};
  const next=[...history.filter(h=>h.day!==today),entry].sort((a,b)=>a.day.localeCompare(b.day)).slice(-WINDOW);
  const write=await db.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES(?,?,'family',?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at WHERE app_settings.scope='family' AND app_settings.family_id=excluded.family_id AND app_settings.value_json=?").bind(key,JSON.stringify(next),familyId,new Date().toISOString(),row?.value_json??null).run();
  if(write.meta?.changes)return {version:2,day:today,slides:selected.map(slideDTO)};
  const winner=cleanHistory((await read())?.value_json).find(h=>h.day===today);
  if(!winner)return null;
  const rows=await readSelected(db,familyId,winner.slides);
  return {version:2,day:today,slides:rows.map(p=>slideDTO({...p,reason:frameReason(p,today,occasions)}))};
 }catch{return null}
}
