// Family-local managed profiles. Never copy or merge another family's data.
const relations={parent:"child",child:"parent",spouse:"spouse",sibling:"sibling",grandparent:"grandchild",grandchild:"grandparent",aunt_uncle:"niece_nephew",niece_nephew:"aunt_uncle",cousin:"cousin",in_law:"in_law",other:"other"};
export async function handleFamilyPersons(request,env,session,{json,readJson}){
 if(!session)return json({error:"Unauthorized."},401);
 if(!["owner","family_admin"].includes(session.role))return json({error:"Owner or Admin required."},403);
 const db=env.DB,f=session.family_id,now=new Date().toISOString();
 await db.prepare("INSERT OR IGNORE INTO family_persons(id,family_id,user_id,display_name,created_at,updated_at) SELECT 'member:'||fm.id,fm.family_id,fm.user_id,u.display_name,fm.created_at,fm.created_at FROM family_members fm JOIN users u ON u.id=fm.user_id WHERE fm.family_id=? AND fm.status IN ('active','suspended')").bind(f).run();
 if(request.method==="GET"){
 const people=await db.prepare("SELECT id,user_id,display_name,birth_date,gender,biography,photo_ref FROM family_persons WHERE family_id=? ORDER BY display_name").bind(f).all();
 const edges=await db.prepare("SELECT person_id,related_person_id,relation FROM family_relationships WHERE family_id=?").bind(f).all();
 return json({people:people.results,relationships:edges.results,relationOptions:Object.keys(relations)});
 }
 if(request.method!=="POST")return json({error:"Method not allowed."},405);
 const b=await readJson(request);if(!b||typeof b!=="object")return json({error:"Invalid body."},400);
 const prepared=await prepareManagedPerson(db,f,b,now);
 if(prepared.error)return json({error:prepared.error},prepared.status);
 await db.batch(prepared.statements);
 return json({id:prepared.id,displayName:prepared.displayName},201);
}

// Reusable validated, uncommitted statements. The caller must authorize owner/admin
// and commit them atomically with any associated invitation/claim.
export async function prepareManagedPerson(db,f,b,now=new Date().toISOString()){
 if(!b||typeof b!=="object"||Array.isArray(b))return {error:"Invalid member details.",status:400};
 const name=String(b.displayName||"").trim(),birth=String(b.birthDate||""),gender=String(b.gender||""),bio=String(b.biography||"").trim(),related=String(b.relatedPersonId||""),relation=String(b.relation||"");
 if(!name||name.length>120||bio.length>2000||!Object.hasOwn(relations,relation)||!related)return {error:"Name and valid relationship required.",status:400};
 if(birth&&(!/^\d{4}-\d{2}-\d{2}$/.test(birth)||!Number.isFinite(Date.parse(birth))||new Date(birth).toISOString().slice(0,10)!==birth||birth>now.slice(0,10)))return {error:"Invalid birth date.",status:400};
 if(gender&&!["female","male","nonbinary","self_described","prefer_not_to_say"].includes(gender))return {error:"Invalid gender.",status:400};
 if(!await db.prepare("SELECT id FROM family_persons WHERE family_id=? AND id=?").bind(f,related).first())return {error:"Related person not found.",status:404};
 const other=String(b.otherParentId||"");if(other&&(relation!=="child"||other===related||!await db.prepare("SELECT id FROM family_persons WHERE family_id=? AND id=?").bind(f,other).first()))return {error:"Invalid additional parent.",status:400};
 const id=crypto.randomUUID();
 const statements=[
 db.prepare("INSERT INTO family_persons(id,family_id,display_name,birth_date,gender,biography,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind(id,f,name,birth||null,gender||null,bio||null,now,now),
 db.prepare("INSERT INTO family_relationships(family_id,person_id,related_person_id,relation) VALUES(?,?,?,?)").bind(f,id,related,relation),
 db.prepare("INSERT INTO family_relationships(family_id,person_id,related_person_id,relation) VALUES(?,?,?,?)").bind(f,related,id,relations[relation]),
 ...(other?[db.prepare("INSERT INTO family_relationships(family_id,person_id,related_person_id,relation) VALUES(?,?,?,?)").bind(f,id,other,"child"),db.prepare("INSERT INTO family_relationships(family_id,person_id,related_person_id,relation) VALUES(?,?,?,?)").bind(f,other,id,"parent")]:[])
 ];
 return {id,displayName:name,statements};
}

// Relations describe the target from the viewer's point of view.
export function resolveRelation(viewer,target,edges){
 if(viewer===target)return "self";
 const direct=edges.find(e=>e.related_person_id===viewer&&e.person_id===target);
 if(direct)return direct.relation;
 const patterns={"parent,parent":"grandparent","child,child":"grandchild","parent,child":"sibling","parent,sibling":"aunt_uncle","sibling,child":"niece_nephew","parent,sibling,child":"cousin","parent,parent,child":"aunt_uncle","parent,parent,child,child":"cousin","spouse,parent":"in_law","spouse,sibling":"in_law","child,spouse":"in_law","sibling,spouse":"in_law"};
 const found=new Set();
 function walk(id,path,seen){if(path.length>4)return;if(id===target){if(patterns[path.join(",")])found.add(patterns[path.join(",")]);return}for(const e of edges){if(e.related_person_id!==id||seen.has(e.person_id))continue;walk(e.person_id,[...path,e.relation],new Set([...seen,e.person_id]))}}
 walk(viewer,[],new Set([viewer]));return found.size===1?[...found][0]:null;
}
// Validate proposed parent edges against the family-local graph, not names or ages.
export function createsParentCycle(existing, proposed){
 const replaced=new Set(proposed.map(e=>JSON.stringify([e.person_id,e.related_person_id])));
 const edges=[...existing.filter(e=>!replaced.has(JSON.stringify([e.person_id,e.related_person_id]))),...proposed];
 const children=new Map();
 for(const e of edges){if(e.relation!=="parent")continue;if(!children.has(e.person_id))children.set(e.person_id,new Set());children.get(e.person_id).add(e.related_person_id);}
 for(const e of proposed){if(e.relation!=="parent")continue;const seen=new Set(),stack=[e.related_person_id];while(stack.length){const id=stack.pop();if(id===e.person_id)return true;if(seen.has(id))continue;seen.add(id);stack.push(...(children.get(id)||[]));}}
 return false;
}
export function defaultRelationshipLabels(viewerId,people,edges){
 const viewer=people.find(p=>p.id===viewerId);
 const rel=new Map(people.map(p=>[p.id,resolveRelation(viewerId,p.id,edges)]));
 const knownDate=p=>typeof p.birth_date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(p.birth_date);
 const labels={parent:[["Father","ဖေဖေ"],["Mother","မေမေ"],["Parent","မိဘ"]],child:[["Son","သား"],["Daughter","သမီး"],["Child","သားသမီး"]],spouse:[["Husband","ခင်ပွန်း"],["Wife","ဇနီး"],["Spouse","အိမ်ထောင်ဖက်"]],grandparent:[["Grandfather","အဘိုး"],["Grandmother","အဘွား"],["Grandparent","အဘိုးအဘွား"]],grandchild:[["Grandson","မြေးသား"],["Granddaughter","မြေးသမီး"],["Grandchild","မြေး"]],sibling:[["Brother","အစ်ကို/ညီ"],["Sister","အစ်မ/ညီမ"],["Sibling","မောင်နှမ"]],aunt_uncle:[["Uncle","ဦးလေး"],["Aunt","အဒေါ်"],["Aunt/Uncle","ဦးလေး/အဒေါ်"]],niece_nephew:[["Nephew","တူ"],["Niece","တူမ"],["Niece/Nephew","တူ/တူမ"]],cousin:[["Cousin","တစ်ဝမ်းကွဲ"],["Cousin","တစ်ဝမ်းကွဲ"],["Cousin","တစ်ဝမ်းကွဲ"]],in_law:[["In-law","အိမ်ထောင်ဘက်ဆွေမျိုး"],["In-law","အိမ်ထောင်ဘက်ဆွေမျိုး"],["In-law","အိမ်ထောင်ဘက်ဆွေမျိုး"]]};
 return new Map(people.map(p=>{
  const r=rel.get(p.id),g=p.gender==="male"?0:p.gender==="female"?1:2;
  let pair=labels[r]?.[g]||["Relationship not set","တော်စပ်ပုံ မသတ်မှတ်ရသေးပါ"];
  if(r==="self")pair=["Me","မိမိ"];
  if(r==="sibling"&&g<2&&knownDate(p)&&knownDate(viewer)&&p.birth_date!==viewer.birth_date){const older=p.birth_date<viewer.birth_date;pair=g===0?(older?["Older brother","အစ်ကို"]:["Younger brother","ညီ"]):(older?["Older sister","အစ်မ"]:["Younger sister","ညီမ"]);}
  if(r==="child"){
   const peers=people.filter(x=>rel.get(x.id)==="child"&&x.gender===p.gender);
   if(peers.length>1&&peers.every(knownDate)&&new Set(peers.map(x=>x.birth_date)).size===peers.length){
    peers.sort((x,y)=>x.birth_date.localeCompare(y.birth_date));const i=peers.findIndex(x=>x.id===p.id);
    pair=i===0?["Eldest "+pair[0].toLowerCase(),pair[1]+"ကြီး"]:i===peers.length-1?["Youngest "+pair[0].toLowerCase(),pair[1]+"ငယ်"]:[pair[0]+" "+(i+1),pair[1]+" "+(i+1)];
   }
  }
  return [p.id,{en:pair[0],my:pair[1]}];
 }));
}
export async function handleFamilyRelations(request,env,session,{json,readJson}){
 if(!session)return json({error:"Unauthorized."},401);
 if(session.role==="guest")return json({error:"Family relation tree is private."},403);
 const db=env.DB,f=session.family_id;
 await db.prepare("INSERT OR IGNORE INTO family_persons(id,family_id,user_id,display_name,created_at,updated_at) SELECT 'member:'||fm.id,fm.family_id,fm.user_id,u.display_name,fm.created_at,fm.created_at FROM family_members fm JOIN users u ON u.id=fm.user_id WHERE fm.family_id=? AND fm.status='active'").bind(f).run();
 const viewer=await db.prepare("SELECT id FROM family_persons WHERE family_id=? AND user_id=?").bind(f,session.user_id).first();if(!viewer)return json({error:"Profile unavailable."},404);
 const people=(await db.prepare("SELECT p.id,p.user_id,p.display_name,COALESCE(p.gender,a.gender) AS gender,COALESCE(p.birth_date,a.birth_date) AS birth_date FROM family_persons p LEFT JOIN account_profiles a ON a.user_id=p.user_id AND EXISTS(SELECT 1 FROM family_members m WHERE m.family_id=p.family_id AND m.user_id=p.user_id AND m.role<>'guest') WHERE p.family_id=? AND (p.user_id IS NULL OR EXISTS(SELECT 1 FROM family_members m WHERE m.family_id=p.family_id AND m.user_id=p.user_id AND m.status='active'))").bind(f).all()).results||[];
 const ids=new Set(people.map(p=>p.id));
 if(request.method==="GET"){const edges=(await db.prepare("SELECT person_id,related_person_id,relation FROM family_relationships WHERE family_id=?").bind(f).all()).results.filter(e=>ids.has(e.person_id)&&ids.has(e.related_person_id));const labels=(await db.prepare("SELECT target_person_id,label FROM family_relationship_labels WHERE family_id=? AND viewer_person_id=?").bind(f,viewer.id).all()).results;const map=new Map(labels.map(l=>[l.target_person_id,l.label]));const defaults=defaultRelationshipLabels(viewer.id,people,edges);return json({viewerId:viewer.id,edges:edges.filter(e=>e.relation==='parent'||e.relation==='spouse'),people:people.map(p=>({id:p.id,userId:p.user_id,displayName:p.display_name,gender:p.gender,relation:resolveRelation(viewer.id,p.id,edges),customLabel:map.get(p.id)||null,defaultLabel:defaults.get(p.id),older:p.birth_date&&people.find(x=>x.id===viewer.id)?.birth_date&&p.birth_date!==people.find(x=>x.id===viewer.id).birth_date?p.birth_date<people.find(x=>x.id===viewer.id).birth_date:null}))})}
 if(!["PUT","PATCH"].includes(request.method))return json({error:"Method not allowed."},405);const b=await readJson(request);if(!b||typeof b!=="object"||Array.isArray(b))return json({error:"Invalid body."},400);const target=String(b.personId||"");if(!ids.has(target)||(request.method==="PUT"&&target===viewer.id))return json({error:"Invalid person."},400);
 if(request.method==="PUT"){const label=String(b.label||"").trim();if(label.length>80)return json({error:"Label too long."},400);if(label)await db.prepare("INSERT INTO family_relationship_labels(family_id,viewer_person_id,target_person_id,label) VALUES(?,?,?,?) ON CONFLICT(family_id,viewer_person_id,target_person_id) DO UPDATE SET label=excluded.label").bind(f,viewer.id,target,label).run();else await db.prepare("DELETE FROM family_relationship_labels WHERE family_id=? AND viewer_person_id=? AND target_person_id=?").bind(f,viewer.id,target).run();return json({ok:true})}
 if(request.method==="PATCH"){if(!["owner","family_admin"].includes(session.role))return json({error:"Owner or Admin required."},403);if(Array.isArray(b.parentIds)){
 const parents=[...new Set(b.parentIds.map(String))];if(parents.length>2||parents.length!==b.parentIds.length||parents.some(id=>id===target||!ids.has(id)))return json({error:"Invalid parents."},400);
 const current=(await db.prepare("SELECT person_id,related_person_id,relation FROM family_relationships WHERE family_id=?").bind(f).all()).results||[];
 const old=current.filter(e=>e.related_person_id===target&&e.relation==="parent").map(e=>e.person_id);
 if(old.length>2)return json({error:"More than two existing parents; manual review required."},409);
 const remain=current.filter(e=>!((e.related_person_id===target&&e.relation==="parent")||(e.person_id===target&&e.relation==="child")));
 const proposed=parents.flatMap(id=>[{person_id:id,related_person_id:target,relation:"parent"},{person_id:target,related_person_id:id,relation:"child"}]);
 if(proposed.some(e=>remain.some(x=>x.person_id===e.person_id&&x.related_person_id===e.related_person_id&&x.relation!==e.relation))||createsParentCycle(remain,proposed))return json({error:"Parent relationship conflicts with the family tree."},409);
 const changes=old.filter(id=>!parents.includes(id)).map(id=>db.prepare("DELETE FROM family_relationships WHERE family_id=? AND ((person_id=? AND related_person_id=? AND relation='parent') OR (person_id=? AND related_person_id=? AND relation='child'))").bind(f,id,target,target,id));
 changes.push(...proposed.map(e=>db.prepare("INSERT INTO family_relationships VALUES(?,?,?,?) ON CONFLICT(family_id,person_id,related_person_id) DO UPDATE SET relation=excluded.relation").bind(f,e.person_id,e.related_person_id,e.relation)));
 if(changes.length)await db.batch(changes);return json({ok:true});
 }const related=String(b.relatedPersonId||""),relation=String(b.relation||"");if(!ids.has(related)||related===target||!Object.hasOwn(relations,relation))return json({error:"Invalid relationship."},400);const other=String(b.otherParentId||"");const child=relation==="parent"?related:target;if(other&&(!["child","parent"].includes(relation)||!ids.has(other)||other===target||other===related))return json({error:"Invalid additional parent."},400);const upsert=(person,relative,kind)=>db.prepare("INSERT INTO family_relationships VALUES(?,?,?,?) ON CONFLICT(family_id,person_id,related_person_id) DO UPDATE SET relation=excluded.relation").bind(f,person,relative,kind);if(other){const existing=await db.prepare("SELECT relation FROM family_relationships WHERE family_id=? AND person_id=? AND related_person_id=?").bind(f,child,other).first();if(existing&&existing.relation!=="child")return json({error:"Additional parent conflicts with an existing relationship."},409);}const proposed=[{person_id:target,related_person_id:related,relation},{person_id:related,related_person_id:target,relation:relations[relation]}];if(other)proposed.push({person_id:child,related_person_id:other,relation:"child"},{person_id:other,related_person_id:child,relation:"parent"});if(proposed.some(e=>e.relation==="parent")){const current=(await db.prepare("SELECT person_id,related_person_id,relation FROM family_relationships WHERE family_id=?").bind(f).all()).results||[];if(createsParentCycle(current,proposed))return json({error:"A parent relationship cannot create a cycle in the family tree."},409);}await db.batch(proposed.map(e=>upsert(e.person_id,e.related_person_id,e.relation)));return json({ok:true})}
 return json({error:"Method not allowed."},405);
}
