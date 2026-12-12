// Family-local managed profiles. Never copy or merge another family's data.
const relations={parent:"child",child:"parent",spouse:"spouse",sibling:"sibling",grandparent:"grandchild",grandchild:"grandparent",aunt_uncle:"niece_nephew",niece_nephew:"aunt_uncle",cousin:"cousin",in_law:"in_law",other:"other"};
export async function handleFamilyPersons(request,env,session,{json,readJson}){
 if(!session)return json({error:"Unauthorized."},401);
 if(!["owner","family_admin"].includes(session.role))return json({error:"Owner or Admin required."},403);
 const db=env.DB,f=session.family_id,now=new Date().toISOString();
 await db.prepare("INSERT OR IGNORE INTO family_persons(id,family_id,user_id,display_name,created_at,updated_at) SELECT 'member:'||fm.id,fm.family_id,fm.user_id,u.display_name,fm.created_at,fm.created_at FROM family_members fm JOIN users u ON u.id=fm.user_id WHERE fm.family_id=? AND fm.status IN ('active','invited','suspended')").bind(f).run();
 if(request.method==="GET"){
 const people=await db.prepare("SELECT id,user_id,display_name,birth_date,gender,biography,photo_ref FROM family_persons WHERE family_id=? ORDER BY display_name").bind(f).all();
 const edges=await db.prepare("SELECT person_id,related_person_id,relation FROM family_relationships WHERE family_id=?").bind(f).all();
 return json({people:people.results,relationships:edges.results,relationOptions:Object.keys(relations)});
 }
 if(request.method!=="POST")return json({error:"Method not allowed."},405);
 const b=await readJson(request);if(!b||typeof b!=="object")return json({error:"Invalid body."},400);
 const name=String(b.displayName||"").trim(),birth=String(b.birthDate||""),gender=String(b.gender||""),bio=String(b.biography||"").trim(),related=String(b.relatedPersonId||""),relation=String(b.relation||"");
 if(!name||name.length>120||bio.length>2000||!Object.hasOwn(relations,relation)||!related)return json({error:"Name and valid relationship required."},400);
 if(birth&&(!/^\d{4}-\d{2}-\d{2}$/.test(birth)||!Number.isFinite(Date.parse(birth))||new Date(birth).toISOString().slice(0,10)!==birth||birth>now.slice(0,10)))return json({error:"Invalid birth date."},400);
 if(gender&&!["female","male","nonbinary","self_described","prefer_not_to_say"].includes(gender))return json({error:"Invalid gender."},400);
 if(!await db.prepare("SELECT id FROM family_persons WHERE family_id=? AND id=?").bind(f,related).first())return json({error:"Related person not found."},404);
 const id=crypto.randomUUID();
 await db.batch([
 db.prepare("INSERT INTO family_persons(id,family_id,display_name,birth_date,gender,biography,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind(id,f,name,birth||null,gender||null,bio||null,now,now),
 db.prepare("INSERT INTO family_relationships(family_id,person_id,related_person_id,relation) VALUES(?,?,?,?)").bind(f,id,related,relation),
 db.prepare("INSERT INTO family_relationships(family_id,person_id,related_person_id,relation) VALUES(?,?,?,?)").bind(f,related,id,relations[relation])
 ]);
 return json({id,displayName:name},201);
}
