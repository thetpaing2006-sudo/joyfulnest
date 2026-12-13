// Viewer-private household descriptions. Membership, not a supplied user ID,
// is the authority. These metadata never grant access to a household or its tree.
const kinds=new Set(["acquaintance","my_parents","spouse_parents","my_elder_brother","my_younger_brother","my_elder_sister","my_younger_sister","spouse_siblings","extended_family","friend"]);
export const familyLabelKinds=Object.freeze([...kinds]);
const key=(uid,membershipId)=>"auth.family-selector-label."+uid+"."+membershipId;
export async function listSelectorFamilies(db,uid){
 const result=await db.prepare("SELECT f.id,f.name,m.role,s.value_json AS label_json FROM family_members m JOIN families f ON f.id=m.family_id LEFT JOIN app_settings s ON s.key='auth.family-selector-label.'||m.user_id||'.'||m.id AND s.scope='platform' AND s.updated_by=m.user_id WHERE m.user_id=? AND m.status='active' ORDER BY CASE m.role WHEN 'guest' THEN 1 ELSE 0 END,f.name").bind(uid).all();
 return (result.results||[]).map(({label_json,...m})=>{let saved={};try{saved=JSON.parse(label_json||"{}")||{}}catch{}return {...m,relationshipKind:m.role==="guest"?(kinds.has(saved.relationshipKind)?saved.relationshipKind:"acquaintance"):"my_family",nickname:typeof saved.nickname==="string"?saved.nickname:""}});
}
export async function saveSelectorLabel(db,uid,body){
 if(!body||typeof body!=="object"||Array.isArray(body)||typeof body.familyId!=="string"||typeof body.nickname!=="string"||typeof body.relationshipKind!=="string")return {status:400,error:"Invalid family label."};
 const nickname=body.nickname.trim(),target=body.familyId,relationshipKind=body.relationshipKind;
 if(nickname.length>80||target.length>128)return {status:400,error:"Invalid family label."};
 const member=await db.prepare("SELECT id,role FROM family_members WHERE user_id=? AND family_id=? AND status='active'").bind(uid,target).first();
 if(!member)return {status:403,error:"Family access unavailable."};
 if(member.role==="guest"?!kinds.has(relationshipKind):relationshipKind!=="my_family")return {status:400,error:"Invalid family relationship."};
 const value=JSON.stringify({nickname,relationshipKind});
 // Recheck active membership in the write itself; no client identity can be substituted.
 await db.prepare("INSERT INTO app_settings(key,value_json,scope,updated_by,updated_at) SELECT ?,?,'platform',?,? WHERE EXISTS(SELECT 1 FROM family_members WHERE id=? AND user_id=? AND family_id=? AND status='active' AND role=?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at WHERE app_settings.scope='platform' AND app_settings.updated_by=excluded.updated_by").bind(key(uid,member.id),value,uid,new Date().toISOString(),member.id,uid,target,member.role).run();
 return {status:200,ok:true};
}
