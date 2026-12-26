// Family-scoped daily memory selection. No AI or image downloads.
const DAY=86400000;
const dayValue=value=>Date.parse(String(value||"").slice(0,10)+"T00:00:00Z");
const age=(today,value)=>Number.isFinite(dayValue(value))?Math.floor((dayValue(today)-dayValue(value))/DAY):Infinity;
const recent=(today,value,days)=>{const n=age(today,value);return n>=0&&n<=days};
const anniversary=(today,date)=>typeof date==="string"&&date.slice(5,10)===today.slice(5,10)&&date.slice(0,4)<today.slice(0,4);
function stableHash(value){let n=2166136261;for(const ch of value){n=Math.imul(n^ch.charCodeAt(0),16777619)}return n>>>0}
export function chooseFeaturedMemory(albums,today,history=[],occasionIds=[]){
 const eligible=albums.filter(a=>a.coverId);
 if(!eligible.length)return null;
 const seenToday=history.find(h=>h.day===today);
 const fixed=eligible.find(a=>a.id===seenToday?.albumId);
 const occasions=new Map();for(const entry of occasionIds){const id=typeof entry==="string"?entry:entry.id,type=typeof entry==="string"?"occasion":entry.type;if(id&&(!occasions.has(id)||type==="birthday"))occasions.set(id,type)}
 const reasons=a=>anniversary(today,a.momentDate)?"on_this_day":occasions.has(a.id)?"occasion":recent(today,a.createdAt,7)?"new_album":recent(today,a.latestPhotoAt,3)?"new_photos":"rediscover";
 const result=a=>({...a,onThisDay:reasons(a)==="on_this_day"?1:0,featuredReason:reasons(a),featuredLabel:occasions.get(a.id)||reasons(a)});
 if(fixed)return result(fixed);
 const prior=history.filter(h=>h.day<today);
 const mostRecent=new Map();for(const h of prior){if(!mostRecent.has(h.albumId)||mostRecent.get(h.albumId)<h.day)mostRecent.set(h.albumId,h.day)}
 // Honour a genuine anniversary first, but avoid showing yesterday's album for ordinary discovery.
 const special=eligible.filter(a=>["on_this_day","occasion"].includes(reasons(a)));
 const fresh=eligible.filter(a=>age(today,mostRecent.get(a.id))>1);
 let pool=special.length?special:(fresh.length?fresh:eligible);
 const notRecentlyShown=pool.filter(a=>age(today,mostRecent.get(a.id))>6);
 if(!special.length&&notRecentlyShown.length)pool=notRecentlyShown;
 const priority={on_this_day:0,occasion:1,new_album:2,new_photos:3,rediscover:4};
 pool.sort((a,b)=>priority[reasons(a)]-priority[reasons(b)]||String(mostRecent.get(a.id)||"").localeCompare(String(mostRecent.get(b.id)||""))||stableHash(today+":"+b.id)-stableHash(today+":"+a.id)||a.id.localeCompare(b.id));
 return result(pool[0]);
}
function parseHistory(raw){try{const list=JSON.parse(raw||"[]");return Array.isArray(list)?list.filter(h=>h&&/^\d{4}-\d{2}-\d{2}$/.test(h.day)&&typeof h.albumId==="string").slice(-60):[]}catch{return []}}
const FEATURED_CACHE_TTL_MS=60000;
const featuredCache=new Map();
const inWorkersRuntime=()=>typeof globalThis.caches?.default==="object"||typeof globalThis.WebSocketPair==="function";
export function invalidateFeaturedMemoryCache(familyId){
 if(!familyId){featuredCache.clear();return;}
 const p=familyId+":";
 for(const k of featuredCache.keys()){if(k.startsWith(p))featuredCache.delete(k);}
}
export async function pickFamilyFeaturedMemory(db,familyId,today){
 const useCache=inWorkersRuntime(),ck=familyId+":"+today,now=Date.now();
 if(useCache){
  const hit=featuredCache.get(ck);
  if(hit&&hit.until>now)return hit.value?{...hit.value}:null;
 }
 const [rows,occasions]=await Promise.all([
  db.prepare(`SELECT a.id,a.name,a.moment_date AS momentDate,a.about_notes AS aboutNotes,a.created_at AS createdAt,
   COALESCE(ms.cnt,0) AS count,
   CASE WHEN ms.cover_key IS NOT NULL THEN substr(ms.cover_key, instr(ms.cover_key,'|')+1) ELSE NULL END AS coverId,
   CASE WHEN ms.cover_key IS NOT NULL THEN substr(ms.cover_key, 1, instr(ms.cover_key,'|')-1) ELSE NULL END AS latestPhotoAt
   FROM family_memory_albums a
   LEFT JOIN (
     SELECT album_id,
       COUNT(*) AS cnt,
       MAX(CASE WHEN media_type='image' THEN created_at || '|' || id ELSE NULL END) AS cover_key
     FROM family_media
     WHERE family_id=? AND moderation_status='approved'
     GROUP BY album_id
   ) ms ON ms.album_id=a.id
   WHERE a.family_id=?`).bind(familyId,familyId).all(),
  db.prepare("SELECT DISTINCT linked_album_id AS id,type FROM family_calendar_events WHERE family_id=? AND visibility='family' AND deleted_at IS NULL AND type IN ('birthday','anniversary') AND linked_album_id IS NOT NULL AND (event_date=? OR (event_date<? AND substr(event_date,6,5)=substr(?,6,5)))").bind(familyId,today,today,today).all().catch(()=>({results:[]}))
 ]);
 const albums=rows.results||[],ids=occasions.results||[];
 const key="family.featured-memory.history:"+familyId;
 const read=()=>db.prepare("SELECT value_json FROM app_settings WHERE key=? AND family_id=? AND scope='family'").bind(key,familyId).first();
 const remember=val=>{
  if(useCache){
   if(featuredCache.size>=500){for(const [k,v] of featuredCache){if(v.until<=now)featuredCache.delete(k);}}
   featuredCache.set(ck,{value:val?{...val}:null,until:Date.now()+FEATURED_CACHE_TTL_MS});
  }
  return val;
 };
 // Conditional update prevents simultaneous family members from choosing different albums.
 let choice=null;
 try{for(let attempt=0;attempt<3;attempt++){
  const row=await read(),history=parseHistory(row?.value_json);
  choice=chooseFeaturedMemory(albums,today,history,ids);
  if(!choice||history.some(h=>h.day===today&&h.albumId===choice.id))return remember(choice);
  const next=[...history.filter(h=>h.day!==today),{day:today,albumId:choice.id}].sort((a,b)=>a.day.localeCompare(b.day)).slice(-60);
  const write=await db.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES(?,?,'family',?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at WHERE app_settings.scope='family' AND app_settings.family_id=excluded.family_id AND app_settings.value_json=?").bind(key,JSON.stringify(next),familyId,new Date().toISOString(),row?.value_json??null).run();
  if(write.meta?.changes)return remember(choice);
 }
 return remember(chooseFeaturedMemory(albums,today,parseHistory((await read())?.value_json),ids));
 }catch{return choice||chooseFeaturedMemory(albums,today,[],ids)}
}
