import {resolveRelation} from "./family-persons.js";
// Viewer-private household descriptions. Membership, not a supplied user ID,
// is the authority. These metadata never grant access to a household or its tree.
const kinds=new Set(["acquaintance","my_parents","spouse_parents","my_elder_brother","my_younger_brother","my_elder_sister","my_younger_sister","spouse_siblings","my_sibling","spouse_family","extended_family","friend"]);
export const familyLabelKinds=Object.freeze([...kinds]);
const key=(uid,membershipId)=>"auth.family-selector-label."+uid+"."+membershipId;
// Infer only from confirmed edges in the viewer's own active non-guest household.
// The visited family's graph, ages and biographies are never queried.
export function householdKind(viewer,target,edges){
 const type=resolveRelation(viewer.id,target.id,edges);
 if(type==="parent")return "my_parents";
 if(type==="spouse")return "spouse_family";
 const spouses=new Set(edges.filter(e=>e.related_person_id===viewer.id&&e.relation==="spouse").map(e=>e.person_id));
 if([...spouses].some(id=>edges.some(e=>e.related_person_id===id&&e.person_id===target.id&&e.relation==="parent")))return "spouse_parents";
 if([...spouses].some(id=>resolveRelation(id,target.id,edges)==="sibling"))return "spouse_siblings";
 if(type==="sibling"){
  if(!viewer.birth_date||!target.birth_date||viewer.birth_date===target.birth_date||!["male","female"].includes(target.gender))return "my_sibling";
  return "my_"+(target.birth_date<viewer.birth_date?"elder":"younger")+"_"+(target.gender==="male"?"brother":"sister");
 }
 if(["grandparent","grandchild","child","aunt_uncle","niece_nephew","cousin","in_law","other"].includes(type))return "extended_family";
 return "acquaintance";
}
async function inferGuestLabels(db,uid){
 const home=await db.prepare("SELECT family_id FROM family_members WHERE user_id=? AND status='active' AND role<>'guest' ORDER BY created_at LIMIT 1").bind(uid).first();
 if(!home)return new Map();
 const people=(await db.prepare("SELECT p.id,p.user_id,COALESCE(p.birth_date,a.birth_date) AS birth_date,COALESCE(p.gender,a.gender) AS gender FROM family_persons p LEFT JOIN account_profiles a ON a.user_id=p.user_id AND EXISTS(SELECT 1 FROM family_members s WHERE s.family_id=p.family_id AND s.user_id=p.user_id AND s.status='active' AND s.role<>'guest') WHERE p.family_id=? AND (p.user_id IS NULL OR EXISTS(SELECT 1 FROM family_members m WHERE m.family_id=p.family_id AND m.user_id=p.user_id AND m.status='active'))").bind(home.family_id).all()).results||[];
 const viewer=people.find(p=>p.user_id===uid);if(!viewer)return new Map();
 const ids=new Set(people.map(p=>p.id));
 const edges=((await db.prepare("SELECT person_id,related_person_id,relation FROM family_relationships WHERE family_id=?").bind(home.family_id).all()).results||[]).filter(e=>ids.has(e.person_id)&&ids.has(e.related_person_id));
 // Only intersect known home graph identities with an owner of an active visited membership.
 const owners=(await db.prepare("SELECT guest.family_id,owner.user_id FROM family_members guest JOIN family_members owner ON owner.family_id=guest.family_id AND owner.role='owner' AND owner.status='active' WHERE guest.user_id=? AND guest.role='guest' AND guest.status='active'").bind(uid).all()).results||[];
 const labels=new Map();for(const owner of owners){const known=people.find(p=>p.user_id===owner.user_id);if(!known)continue;const kind=householdKind(viewer,known,edges);if(kind!=="acquaintance"){const existing=labels.get(owner.family_id);labels.set(owner.family_id,existing&&existing!==kind?"acquaintance":kind);}}
 return labels;
}
export async function listSelectorFamilies(db,uid){
 const result=await db.prepare("SELECT f.id,f.name,m.role,s.value_json AS label_json FROM family_members m JOIN families f ON f.id=m.family_id LEFT JOIN app_settings s ON s.key='auth.family-selector-label.'||m.user_id||'.'||m.id AND s.scope='platform' AND s.updated_by=m.user_id WHERE m.user_id=? AND m.status='active' ORDER BY CASE m.role WHEN 'guest' THEN 1 ELSE 0 END,f.name").bind(uid).all();
 const inferred=(result.results||[]).some(m=>m.role==="guest")?await inferGuestLabels(db,uid):new Map();
 return (result.results||[]).map(({label_json,...m})=>{let saved={};try{saved=JSON.parse(label_json||"{}")||{}}catch{}return {...m,relationshipKind:m.role==="guest"?(kinds.has(saved.relationshipKind)?saved.relationshipKind:inferred.get(m.id)||"acquaintance"):"my_family",relationshipOverride:m.role==="guest"&&kinds.has(saved.relationshipKind)?saved.relationshipKind:m.role==="guest"?"auto":"my_family",suggestedRelationshipKind:m.role==="guest"?inferred.get(m.id)||"acquaintance":"my_family",nickname:typeof saved.nickname==="string"?saved.nickname:""}});
}
export async function saveSelectorLabel(db,uid,body){
 if(!body||typeof body!=="object"||Array.isArray(body)||typeof body.familyId!=="string"||typeof body.nickname!=="string"||typeof body.relationshipKind!=="string")return {status:400,error:"Invalid family label."};
 const nickname=body.nickname.trim(),target=body.familyId,relationshipKind=body.relationshipKind;
 if(nickname.length>80||target.length>128)return {status:400,error:"Invalid family label."};
 const member=await db.prepare("SELECT id,role FROM family_members WHERE user_id=? AND family_id=? AND status='active'").bind(uid,target).first();
 if(!member)return {status:403,error:"Family access unavailable."};
 if(member.role==="guest"?relationshipKind!=="auto"&&!kinds.has(relationshipKind):relationshipKind!=="my_family")return {status:400,error:"Invalid family relationship."};
 const value=JSON.stringify({nickname,relationshipKind});
 // Recheck active membership in the write itself; no client identity can be substituted.
 await db.prepare("INSERT INTO app_settings(key,value_json,scope,updated_by,updated_at) SELECT ?,?,'platform',?,? WHERE EXISTS(SELECT 1 FROM family_members WHERE id=? AND user_id=? AND family_id=? AND status='active' AND role=?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at WHERE app_settings.scope='platform' AND app_settings.updated_by=excluded.updated_by").bind(key(uid,member.id),value,uid,new Date().toISOString(),member.id,uid,target,member.role).run();
 return {status:200,ok:true};
}
