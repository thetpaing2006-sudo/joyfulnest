import {cleanupRecoverySessions} from "./recovery-session-cleanup.js";
import {isolateRecoveryDrive} from "./recovery-drive-isolation.js";
import {switchRecoveredMembership} from "./recovery-switch.js";
import {prepareManagedPerson} from "./family-persons.js";
import {listSelectorFamilies,saveSelectorLabel} from "./family-selector-labels.js";
import {connectInbox,notifyInboxes,revokeLiveAccess} from "./hub-live.js";
// Account registration and Google identity are separate from Google Drive authorization.
export function registrationHandlers({ctx,json,readJson,validOrigin,validEmail,randomBytes,toHex,sha256,passwordHash,createSession,sessionCookie,cookieValue,getSession,safeEqual,queueInvitationEmail,verifyRecoveryDrivePage,runRecoveryPipeline}){
 function admins(env,familyId){
  ctx.waitUntil((async()=>{
   const rows=await env.DB.prepare("SELECT user_id FROM family_members WHERE family_id=? AND status='active' AND role IN ('owner','family_admin')").bind(familyId).all();
   await notifyInboxes(env,rows.results.map(row=>row.user_id));
  })().catch(()=>console.warn("Admin inbox refresh deferred")));
 }
 const stateCookie="jn_google_state",pendingCookie="jn_google_pending",waitingCookie="jn_waiting";
 const cookie=(name,value,age=600)=>name+"="+value+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+age;
 const clear=name=>cookie(name,"",0);
 const redirect=(path,cookies=[])=>{const headers=new Headers({Location:path,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"});for(const c of cookies)headers.append("Set-Cookie",c);return new Response(null,{status:303,headers})};
 const error=(code)=>redirect("/?auth="+encodeURIComponent(code)+"#loginPage",[clear(stateCookie),clear(pendingCookie)]);
 const credentials=env=>({id:env.GOOGLE_AUTH_CLIENT_ID||env.GOOGLE_CLIENT_ID,secret:env.GOOGLE_AUTH_CLIENT_SECRET||env.GOOGLE_CLIENT_SECRET});
 const cb=request=>new URL("/api/auth/google/callback",new URL(request.url).origin).href;
 const key=(kind,id)=>"auth."+kind+"."+id;
 const store=(env,k,v)=>env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,updated_at) VALUES (?,?,'platform',?)").bind(k,JSON.stringify(v),new Date().toISOString());
 async function consume(env,k){const row=await env.DB.prepare("DELETE FROM app_settings WHERE key=? AND scope='platform' RETURNING value_json").bind(k).first();try{const v=JSON.parse(row?.value_json||"null");return v&&v.expires>Date.now()?v:null}catch{return null}}
 async function lookup(env,k){const r=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key=? AND scope='platform'").bind(k).first();try{return JSON.parse(r?.value_json||"null")}catch{return null}}
 async function activeUser(env,id){return env.DB.prepare("SELECT u.id,u.email,u.display_name,fm.family_id,fm.role,f.name AS family_name FROM users u JOIN family_members fm ON fm.user_id=u.id JOIN families f ON f.id=fm.family_id WHERE u.id=? AND u.status='active' AND fm.status='active' ORDER BY CASE fm.role WHEN 'guest' THEN 2 WHEN 'owner' THEN 0 ELSE 1 END LIMIT 1").bind(id).first()}
 const userShape=u=>({id:u.id,email:u.email,displayName:u.display_name,familyId:u.family_id,familyName:u.family_name,role:u.role});

 async function waitingSession(env,id){const t=toHex(randomBytes(32));await store(env,key("waiting",await sha256(t)),{userId:id,expires:Date.now()+7*86400000}).run();return cookie(waitingCookie,t,7*86400)}
 async function waitingUser(request,env){const t=cookieValue(request,waitingCookie);if(!t||t.length!==64)return null;const d=await lookup(env,key("waiting",await sha256(t)));if(!d||d.expires<=Date.now())return null;return env.DB.prepare("SELECT id,email,display_name FROM users WHERE id=? AND status='active'").bind(d.userId).first()}
 function respond(data,cookies,status=200){const h=new Headers({"Content-Type":"application/json","Cache-Control":"no-store"});for(const c of cookies)h.append("Set-Cookie",c);return new Response(JSON.stringify(data),{status,headers:h})}
 async function claim(env,u,code){if(!/^[a-f0-9]{32}$/i.test(code))return false;const now=new Date().toISOString();const inv=await env.DB.prepare("SELECT id,family_id,role FROM invitations WHERE token_hash=? AND email=? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>?").bind(await sha256(code.toLowerCase()),u.email,now).first();if(!inv)return false;const profile=await env.DB.prepare("SELECT p.id,p.user_id FROM family_profile_claims c JOIN family_persons p ON p.family_id=c.family_id AND p.id=c.person_id WHERE c.invitation_id=? AND c.family_id=?").bind(inv.id,inv.family_id).first();if(profile&&(profile.user_id&&profile.user_id!==u.id||await env.DB.prepare("SELECT id FROM family_persons WHERE family_id=? AND user_id=? AND id<>?").bind(inv.family_id,u.id,profile.id).first()))return false;try{await env.DB.batch([env.DB.prepare("INSERT INTO family_members(id,family_id,user_id,role,status,created_at) SELECT ?,family_id,?,role,'invited',? FROM invitations WHERE id=? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>? ON CONFLICT(family_id,user_id) DO UPDATE SET role=excluded.role,status='invited' WHERE family_members.status='removed'").bind(crypto.randomUUID(),u.id,now,inv.id,now),env.DB.prepare("UPDATE invitations SET accepted_at=? WHERE id=? AND accepted_at IS NULL AND EXISTS (SELECT 1 FROM family_members WHERE family_id=? AND user_id=? AND status='invited')").bind(now,inv.id,inv.family_id,u.id)]);admins(env,inv.family_id);return !!(await env.DB.prepare("SELECT id FROM family_members WHERE family_id=? AND user_id=? AND status='invited'").bind(inv.family_id,u.id).first())}catch{return false}}
 async function waitingResult(env,u,request){const active=await activeUser(env,u.id);if(active){const t=cookieValue(request,waitingCookie);const state=t&&await consume(env,key('waiting',await sha256(t)));if(!state)return json({error:'Sign in again.'},401);return respond({authenticated:true,ok:true,user:userShape(active)},[sessionCookie(await createSession(env.DB,u.id,active.family_id)),clear(waitingCookie)])}const p=await env.DB.prepare("SELECT f.name FROM family_members m JOIN families f ON f.id=m.family_id WHERE m.user_id=? AND m.status='invited' LIMIT 1").bind(u.id).first();return json({authenticated:false,waiting:true,email:u.email,displayName:u.display_name,pendingFamily:p?.name||null})}
 async function makeWaiting(env,b,g){const fullName=String(b.fullName||b.displayName||g?.name||"").trim(),birth=String(b.birthDate||""),gender=String(b.gender||""),language=String(b.preferredLanguage||"");
 if(fullName.length<2||fullName.length>120||!/^\d{4}-\d{2}-\d{2}$/.test(birth)||!Number.isFinite(Date.parse(birth))||new Date(birth).toISOString().slice(0,10)!==birth||birth>new Date().toISOString().slice(0,10)||!["female","male","nonbinary","self_described","prefer_not_to_say"].includes(gender)||!["my","en"].includes(language))return json({error:"Complete your name, birth date, gender and preferred language."},400);
 const name=String(b.displayName||g?.name||"").trim(),email=String(g?.email||b.email||"").trim().toLowerCase(),pw=String(b.password||"");if(name.length<2||name.length>100||!validEmail(email)||b.acceptTerms!==true||(!g&&(pw.length<12||pw.length>128)))return json({error:"Enter valid account details and accept the terms."},400);const id=crypto.randomUUID(),now=new Date().toISOString(),salt=toHex(randomBytes(16)),hash=await passwordHash(g?toHex(randomBytes(32)):pw,salt);const st=[env.DB.prepare("INSERT INTO users(id,email,display_name,password_hash,password_salt,status,created_at) VALUES(?,?,?,?,?,'active',?)").bind(id,email,name,hash,salt,now),env.DB.prepare("INSERT INTO audit_logs(id,actor_user_id,action,target_type,target_id,metadata_json,created_at) VALUES(?,?,'account_registered','user',?,?,?)").bind(crypto.randomUUID(),id,id,JSON.stringify({termsAcceptedAt:now,method:g?"google":"password"}),now)];st.push(env.DB.prepare("INSERT INTO account_profiles(user_id,full_name,birth_date,gender,preferred_language,updated_at) VALUES(?,?,?,?,?,?)").bind(id,fullName,birth,gender,language,now));st.push(store(env,key("standalone",id),{enabled:true}));if(g)st.push(store(env,key("google.identity",g.sub),{userId:id}));try{await env.DB.batch(st)}catch{return json({error:"Account already exists. Please sign in."},409)}const joined=b.mode==="join"&&await claim(env,{id,email},String(b.inviteCode||"").trim());return respond({ok:true,waiting:true,inviteInvalid:b.mode==="join"&&!joined},[await waitingSession(env,id),clear(pendingCookie)],201)}
 async function makeFamily(env,body,google){
  if(["join","wait"].includes(body.mode))return makeWaiting(env,body,google);
  const familyName=String(body.familyName||"").trim(),displayName=String(body.displayName||google?.name||"").trim(),email=String(google?.email||body.email||"").trim().toLowerCase(),password=String(body.password||"");
  if(familyName.length<2||familyName.length>80||displayName.length<2||displayName.length>100||!validEmail(email)||body.acceptTerms!==true||(!google&&(password.length<12||password.length>128)))return json({error:"Enter a valid name, family name, email and password (at least 12 characters), and accept the terms."},400);
  if(await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first())return json({error:"An account already exists for this email. Please sign in."},409);
  const id=crypto.randomUUID(),familyId=crypto.randomUUID(),now=new Date().toISOString(),salt=toHex(randomBytes(16)),hash=await passwordHash(google?toHex(randomBytes(32)):password,salt);
  const statements=[env.DB.prepare("INSERT INTO families(id,name,created_at) VALUES(?,?,?)").bind(familyId,familyName,now),env.DB.prepare("INSERT INTO users(id,email,display_name,password_hash,password_salt,status,created_at) VALUES(?,?,?,?,?,'active',?)").bind(id,email,displayName,hash,salt,now),env.DB.prepare("INSERT INTO family_members(id,family_id,user_id,role,status,created_at) VALUES(?,?,?,'owner','active',?)").bind(crypto.randomUUID(),familyId,id,now),env.DB.prepare("INSERT INTO audit_logs(id,family_id,actor_user_id,action,target_type,target_id,metadata_json,created_at) VALUES(?,?,?,'account_registered','user',?,?,?)").bind(crypto.randomUUID(),familyId,id,id,JSON.stringify({termsAcceptedAt:now,method:google?"google":"password",emailVerified:!!google}),now)];
  if(google)statements.push(store(env,key("google.identity",google.sub),{userId:id}));
  try{await env.DB.batch(statements)}catch{return json({error:"Could not create the account. The email may already be registered."},409)}
  const token=await createSession(env.DB,id,familyId);const headers=new Headers({"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});headers.append("Set-Cookie",sessionCookie(token));headers.append("Set-Cookie",clear(pendingCookie));return new Response(JSON.stringify({ok:true,user:{id,email,displayName,familyId,familyName,role:"owner"}}),{status:201,headers});
 }
 return async function route(request,env){
  const url=new URL(request.url),path=url.pathname;

  if(path==="/api/auth/me"&&request.method==="GET"){if(await getSession(request,env))return null;const u=await waitingUser(request,env);if(u)return waitingResult(env,u,request)}
  if(path==="/api/auth/login"&&request.method==="POST"){const b=await readJson(request.clone()),email=String(b.email||"").trim().toLowerCase(),pw=String(b.password||"");if(validEmail(email)&&pw.length>0&&pw.length<=128){const u=await env.DB.prepare("SELECT id,password_hash,password_salt FROM users WHERE email=? AND status='active' AND NOT EXISTS (SELECT 1 FROM family_members WHERE user_id=users.id AND status='active')").bind(email).first();if(u&&await lookup(env,key("standalone",u.id))&&safeEqual(await passwordHash(pw,u.password_salt),u.password_hash))return respond({ok:true,waiting:true},[await waitingSession(env,u.id)])}}
  if(path==="/api/auth/ownership-request"){
   const session=await getSession(request,env);if(!session||!["owner","family_admin"].includes(session.role))return json({error:"Owner or Admin required."},403);
   const f=session.family_id,db=env.DB,prefix="ownership.request.",uid=session.user_id;
   if(request.method==="GET"){
    const rows=await db.prepare("SELECT m.user_id AS userId,u.display_name AS name,s.updated_at AS requestedAt FROM app_settings s JOIN family_members m ON s.key=?||m.user_id AND m.family_id=s.family_id AND m.role='family_admin' AND m.status='active' JOIN users u ON u.id=m.user_id AND u.status='active' WHERE s.family_id=? AND s.scope='family' AND s.value_json='true' AND (?='owner' OR m.user_id=?)").bind(prefix+f+".",f,session.role,uid).all();return json({requests:rows.results||[]});
   }
   if(!validOrigin(request,env))return json({error:"Invalid origin."},403);
   if(request.method!=="POST"||session.role!=="family_admin")return json({error:"Admin required."},403);
   const now=new Date().toISOString();
   await db.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_by,updated_at) SELECT ?,'true','family',?,?,? WHERE EXISTS(SELECT 1 FROM family_members WHERE family_id=? AND user_id=? AND role='family_admin' AND status='active') ON CONFLICT(key) DO NOTHING").bind(prefix+f+"."+uid,f,uid,now,f,uid).run();
   return json({ok:true});
  }
  if(path==="/api/auth/guest-permissions"){
   const session=await getSession(request,env);if(!session||!["owner","family_admin"].includes(session.role))return json({error:"Owner or Admin required."},403);
   const features=["living_room_comment","living_room_post","memories_react","memories_comment","memories_upload","memories_share","calendar_read","calendar_participate","tasks_assigned","kitchen_read","kitchen_request","notifications"];
   if(request.method==="GET"){const rows=await env.DB.prepare("SELECT m.user_id AS userId,u.display_name AS name,p.permission,p.enabled FROM family_members m JOIN users u ON u.id=m.user_id LEFT JOIN family_guest_permissions p ON p.family_id=m.family_id AND p.user_id=m.user_id WHERE m.family_id=? AND m.role='guest' AND m.status='active'").bind(session.family_id).all();const guests={};for(const r of rows.results||[]){const g=guests[r.userId]||=( {userId:r.userId,name:r.name,permissions:{}} );if(r.permission)g.permissions[r.permission]=!!r.enabled}return json({guests:Object.values(guests),features,enforced:['living_room_post'],automatic:['living_room_read','memories_read']})}
   if(request.method!=="PATCH")return json({error:"Method not allowed."},405);
   if(!validOrigin(request,env))return json({error:"Invalid origin."},403);
   const b=await readJson(request),uid=String(b.userId||""),p=b.permissions;
   if(!p||typeof p!=="object"||Array.isArray(p)||Object.keys(p).some(k=>!features.includes(k)||typeof p[k]!=="boolean"))return json({error:"Invalid permissions."},400);
   if(!await env.DB.prepare("SELECT id FROM family_members WHERE family_id=? AND user_id=? AND role='guest' AND status='active'").bind(session.family_id,uid).first())return json({error:"Guest not found."},404);
   const statements=features.map(k=>env.DB.prepare("INSERT INTO family_guest_permissions(family_id,user_id,permission,enabled) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM family_members WHERE family_id=? AND user_id=? AND role='guest' AND status='active') ON CONFLICT(family_id,user_id,permission) DO UPDATE SET enabled=excluded.enabled").bind(session.family_id,uid,k,p[k]===true?1:0,session.family_id,uid));await env.DB.batch(statements);return json({ok:true,enforced:['living_room_post'],automatic:['living_room_read','memories_read']});
  }
  if(path==="/api/auth/families"){
   const session=await getSession(request,env);if(!session)return json({error:"Unauthorized."},401);
   if(request.method==="GET")return json({families:await listSelectorFamilies(env.DB,session.user_id),currentFamilyId:session.family_id});
   if(request.method==="PATCH"){if(!validOrigin(request,env))return json({error:"Invalid origin."},403);const {status,...data}=await saveSelectorLabel(env.DB,session.user_id,await readJson(request));return json(data,status);}
   if(request.method!=="POST")return json({error:"Method not allowed."},405);
   if(!validOrigin(request,env))return json({error:"Invalid origin."},403);
   const b=await readJson(request),target=String(b.familyId||"");
   const m=await env.DB.prepare("SELECT family_id FROM family_members WHERE user_id=? AND family_id=? AND status='active'").bind(session.user_id,target).first();if(!m)return json({error:"Family access unavailable."},403);
   const token=await createSession(env.DB,session.user_id,target);if(session.session_id){await env.DB.prepare("DELETE FROM sessions WHERE id=? AND user_id=?").bind(session.session_id,session.user_id).run();await revokeLiveAccess(env,{userId:session.user_id,familyId:session.family_id,sessionId:session.session_id});}return respond({ok:true},[sessionCookie(token)]);
  }
  if(path==="/api/auth/guest-invitation"&&request.method==="POST"){
   const session=await getSession(request,env);if(!session)return json({error:"Unauthorized."},401);
   if(!validOrigin(request,env))return json({error:"Invalid origin."},403);
   const b=await readJson(request),code=String(b.code||"").trim().toLowerCase();if(!/^[a-f0-9]{32}$/.test(code))return json({error:"Invalid invitation code."},400);
   const inv=await env.DB.prepare("SELECT id FROM invitations WHERE token_hash=? AND email=? AND role='guest' AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>?").bind(await sha256(code),session.email,new Date().toISOString()).first();
   if(!inv||!await claim(env,{id:session.user_id,email:session.email},code))return json({error:"Invalid or expired guest invitation."},400);
   return json({ok:true,pending:true});
  }
  // Account registration is independent of household membership. All mutations are same-origin.
  // User-scoped notification inbox. Membership requests remain actionable until resolved.
  if(path==="/api/auth/notifications/live"&&request.method==="GET"){
   if(!validOrigin(request,env)||request.headers.get("Upgrade")?.toLowerCase()!=="websocket")return json({error:"Invalid connection."},403);
   const session=await getSession(request,env);
   const waiting=session?null:await waitingUser(request,env);
   return connectInbox(request,env,session?.user_id||waiting?.id,session,waiting?await sha256(cookieValue(request,waitingCookie)):null);
  }
  if(path==="/api/auth/notifications"){
   const session=await getSession(request,env),waiting=session?null:await waitingUser(request,env),uid=session?.user_id||waiting?.id;if(!uid)return json({error:"Unauthorized."},401);
   const prefix=key("notification",uid+".");
   if(request.method==="GET"){
    const saved=await env.DB.prepare("SELECT key,value_json FROM app_settings WHERE scope='platform' AND key>=? AND key<? ORDER BY updated_at DESC LIMIT 100").bind(prefix,prefix.slice(0,-1)+"/").all();
    const items=[],memoryRows=[];for(const row of saved.results||[]){try{const n=JSON.parse(row.value_json);if(n.type==="memory_comment")memoryRows.push(row.key);else if(n.type!=="read_marker")items.push({...n,id:row.key.slice(prefix.length)})}catch{}}
    if(memoryRows.length){const visible=await env.DB.prepare("SELECT n.key,n.value_json,f.name AS familyName FROM app_settings n JOIN family_members fm ON fm.family_id=json_extract(n.value_json,'$.familyId') AND fm.user_id=? AND fm.status='active' JOIN families f ON f.id=fm.family_id JOIN family_media media ON media.id=json_extract(n.value_json,'$.mediaId') AND media.family_id=fm.family_id AND media.moderation_status='approved' WHERE n.key IN (SELECT value FROM json_each(?)) AND (fm.role<>'guest' OR (EXISTS(SELECT 1 FROM app_settings a WHERE a.key='album.audience.'||media.album_id AND a.family_id=media.family_id AND a.scope='family' AND a.value_json='true') AND EXISTS(SELECT 1 FROM family_guest_permissions p WHERE p.family_id=media.family_id AND p.user_id=fm.user_id AND p.permission='notifications' AND p.enabled=1)))").bind(uid,JSON.stringify(memoryRows)).all();for(const row of visible.results||[]){items.push({...JSON.parse(row.value_json),familyName:row.familyName,id:row.key.slice(prefix.length)})}}
    if(session&&["owner","family_admin"].includes(session.role)){
     const pending=await env.DB.prepare("SELECT m.id,u.display_name AS name,m.created_at AS createdAt FROM family_members m JOIN users u ON u.id=m.user_id WHERE m.family_id=? AND m.status='invited' AND u.status='active' ORDER BY m.created_at DESC LIMIT 100").bind(session.family_id).all();
     for(const p of pending.results||[]){const id="request."+p.id,mark=await lookup(env,prefix+id);items.push({id,type:"join_request",actorName:p.name,createdAt:p.createdAt,read:!!mark?.read,actionRequired:true})}
    }
    const postNotifications=await env.DB.prepare("SELECT n.id,n.actor_user_id AS actorId,legacy.id AS legacyId,n.event_type AS type,n.family_id AS familyId,n.resource_id AS resourceId,n.created_at AS createdAt,n.read_at AS readAt,f.name AS familyName,u.display_name AS actorName,album.id AS albumId,album.name AS albumName FROM notifications n JOIN family_members m ON m.family_id=n.family_id AND m.user_id=n.recipient_user_id AND m.status='active' AND m.role<>'guest' JOIN families f ON f.id=n.family_id LEFT JOIN family_hub_posts p ON n.event_type='family_post' AND p.id=n.resource_id AND p.family_id=n.family_id AND p.deleted_at IS NULL AND p.visibility='family' LEFT JOIN family_memory_albums album ON n.event_type='memory_upload' AND album.id=substr(n.resource_id,1,instr(n.resource_id,':')-1) AND album.family_id=n.family_id LEFT JOIN family_media legacy ON legacy.id=substr(n.resource_id,-36) AND legacy.family_id=n.family_id AND legacy.uploaded_by=n.actor_user_id AND legacy.album_id=album.id JOIN users u ON u.id=n.actor_user_id AND u.status='active' JOIN family_members a ON a.family_id=n.family_id AND a.user_id=n.actor_user_id AND a.status='active' WHERE n.recipient_user_id=? AND (p.id IS NOT NULL OR album.id IS NOT NULL) ORDER BY n.created_at DESC,n.id DESC LIMIT 100").bind(uid).all();
    // Older uploaders used the individual media UUID instead of a batch UUID.
    const groups=new Map();
    for(const {actorId,legacyId,...n} of postNotifications.results||[]){
     const item={...n,id:"event:"+n.id,read:!!n.readAt};
     if(legacyId && n.type==="memory_upload"){
      const key=JSON.stringify([n.familyId,actorId,n.albumId,item.read]);
      const group=groups.get(key);
      if(group && Date.parse(group.createdAt)-Date.parse(n.createdAt)<=120000){
       group.relatedIds.push(n.id);
       continue;
      }
      item.relatedIds=[];
      groups.set(key,item);
     }
     items.push(item);
    }
    items.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));return json({items,unread:items.filter(n=>!n.read).length});
   }
   if(request.method==="PATCH"){if(!validOrigin(request,env))return json({error:"Invalid origin."},403);const body=await readJson(request),id=String(body.id||"");if(!/^[a-zA-Z0-9.:-]{1,120}$/.test(id))return json({error:"Invalid notification."},400);if(/^event:[a-f0-9]{32}$/.test(id)){const ids=[id.slice(6)];
    if(Array.isArray(body.relatedIds))ids.push(...body.relatedIds.slice(0,99).filter(x=>typeof x==="string"&&/^[a-f0-9]{32}$/.test(x)));
    const result=await env.DB.prepare("UPDATE notifications SET read_at=? WHERE id IN (SELECT value FROM json_each(?)) AND recipient_user_id=? AND read_at IS NULL").bind(new Date().toISOString(),JSON.stringify(ids),uid).run();if(result.meta?.changes)ctx.waitUntil(notifyInboxes(env,[uid]));if(!result.meta?.changes&&await env.DB.prepare("SELECT 1 FROM notifications WHERE id=? AND recipient_user_id=?").bind(ids[0],uid).first())return json({ok:true});return result.meta?.changes?json({ok:true}):json({error:"Notification not found."},404)}let n=await lookup(env,prefix+id);if(!n&&id.startsWith("request.")&&session&&["owner","family_admin"].includes(session.role)){const p=await env.DB.prepare("SELECT id FROM family_members WHERE id=? AND family_id=? AND status='invited'").bind(id.slice(8),session.family_id).first();if(p)n={type:"read_marker"}}if(!n)return json({error:"Notification not found."},404);await env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,updated_at) VALUES (?,?,'platform',?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at").bind(prefix+id,JSON.stringify({...n,read:true}),new Date().toISOString()).run();ctx.waitUntil(notifyInboxes(env,[uid]));return json({ok:true})}
   return json({error:"Method not allowed."},405)
  }
  if(path.startsWith("/api/auth/family-setup/")){
   const session=await getSession(request,env);
   const guest=session?.role==="guest";
   if(session&&!guest)return json({error:"You already have a primary family."},409);
   const u=guest?{id:session.user_id,email:session.email}:await waitingUser(request,env);if(!u)return json({error:"Sign in again."},401);
   if(!guest&&await activeUser(env,u.id))return waitingResult(env,u,request);
   if(guest&&await env.DB.prepare("SELECT 1 FROM family_members WHERE user_id=? AND role<>'guest' AND status IN ('active','suspended','invited')").bind(u.id).first())return json({error:"You already have a primary family or a pending request."},409);
   const action=path.split("/").pop(),now=new Date().toISOString();
   if(request.method!=="GET"&&!validOrigin(request,env))return json({error:"Invalid origin."},403);
   if(action==="search"&&request.method==="GET"){
    const q=String(url.searchParams.get("q")||"").trim();if(q.length<2||q.length>100)return json({families:[]});
    const rate=await env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,updated_at) VALUES (?,?,'platform',?) ON CONFLICT(key) DO UPDATE SET updated_at=excluded.updated_at WHERE app_settings.updated_at<? RETURNING key").bind(key("family.search",u.id),"{}",now,new Date(Date.now()-800).toISOString()).first();if(!rate)return json({error:"Please wait before searching again."},429);
    const rows=await env.DB.prepare("SELECT f.id,f.name FROM families f WHERE (instr(lower(f.name),lower(?))>0 OR lower(f.id)=lower(?)) AND EXISTS(SELECT 1 FROM family_members m WHERE m.family_id=f.id AND m.role='owner' AND m.status='active') AND NOT EXISTS(SELECT 1 FROM app_settings a WHERE a.key='auth.family.hidden.'||f.id AND a.value_json='true') ORDER BY f.name,f.id LIMIT 20").bind(q,q.replace(/^JN-/i,"")).all();
    return json({families:(rows.results||[]).map(f=>({name:f.name,code:"JN-"+f.id.toUpperCase()}))});
   }
   if(action==="join"&&request.method==="POST"){
    const b=await readJson(request),id=String(b.code||"").replace(/^JN-/i,"").toLowerCase();if(!/^[a-f0-9-]{36}$/.test(id))return json({error:"Invalid family code."},400);
    if(guest){
     const existing=await env.DB.prepare("SELECT role,status FROM family_members WHERE user_id=? AND family_id=?").bind(u.id,id).first();
     if(existing?.status==="active")return json({error:"You already visit this family. Ask its owner to change your membership to a family member."},409);
     const result=await env.DB.prepare("INSERT INTO family_members(id,family_id,user_id,role,status,created_at) SELECT ?,f.id,?,'parent','invited',? FROM families f WHERE f.id=? AND EXISTS(SELECT 1 FROM family_members m WHERE m.family_id=f.id AND m.role='owner' AND m.status='active') AND NOT EXISTS(SELECT 1 FROM app_settings a WHERE a.key='auth.family.hidden.'||f.id AND a.value_json='true') AND NOT EXISTS(SELECT 1 FROM family_members WHERE user_id=? AND role<>'guest' AND status IN ('active','invited','suspended')) ON CONFLICT(family_id,user_id) DO UPDATE SET status='invited',role='parent' WHERE family_members.status='removed'").bind(crypto.randomUUID(),u.id,now,id,u.id).run();
     if(!result.meta?.changes)return json({error:"Family unavailable or a request already exists."},409);
     admins(env,id);return json({ok:true,pending:true});
    }
    const result=await env.DB.prepare("INSERT INTO family_members(id,family_id,user_id,role,status,created_at) SELECT ?,f.id,?,'guest','invited',? FROM families f WHERE f.id=? AND EXISTS(SELECT 1 FROM family_members m WHERE m.family_id=f.id AND m.role='owner' AND m.status='active') AND NOT EXISTS(SELECT 1 FROM app_settings a WHERE a.key='auth.family.hidden.'||f.id AND a.value_json='true') AND NOT EXISTS(SELECT 1 FROM family_members WHERE user_id=? AND status IN ('active','invited','suspended')) ON CONFLICT(family_id,user_id) DO UPDATE SET status='invited',role='guest' WHERE family_members.status='removed'").bind(crypto.randomUUID(),u.id,now,id,u.id).run();
    if(!result.meta?.changes)return json({error:"Family unavailable or a request already exists."},409);admins(env,id);return waitingResult(env,u,request);
   }
   if(action==="cancel"&&request.method==="POST"){if(guest)return json({error:"Only waiting accounts can cancel here."},403);const cancelled=await env.DB.prepare("UPDATE family_members SET status='removed' WHERE user_id=? AND status='invited' RETURNING family_id").bind(u.id).all();for(const row of cancelled.results)admins(env,row.family_id);return waitingResult(env,u,request)}
   if(action==="create"&&request.method==="POST"){
    const b=await readJson(request),name=String(b.familyName||"").trim();if(b.confirmOneFamily!==true||b.confirmNewFamily!==true||name.length<2||name.length>80)return json({error:"Confirm that your family does not already have a space."},400);
    if(guest){
     const id=crypto.randomUUID();
     try{await env.DB.batch([env.DB.prepare("INSERT INTO families(id,name,created_at) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM family_members WHERE user_id=? AND role<>'guest' AND status IN ('active','invited','suspended'))").bind(id,name,now,u.id),env.DB.prepare("INSERT INTO family_members(id,family_id,user_id,role,status,created_at) SELECT ?,id,?,'owner','active',? FROM families WHERE id=?").bind(crypto.randomUUID(),u.id,now,id)])}catch{return json({error:"Could not create the family."},409)}
     if(!await env.DB.prepare("SELECT id FROM family_members WHERE family_id=? AND user_id=? AND role='owner' AND status='active'").bind(id,u.id).first())return json({error:"A primary family or request already exists."},409);
     return json({ok:true,familyId:id},201);
    }
    const id=crypto.randomUUID();try{await env.DB.batch([env.DB.prepare("INSERT INTO families(id,name,created_at) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM family_members WHERE user_id=? AND status IN ('active','invited','suspended'))").bind(id,name,now,u.id),env.DB.prepare("INSERT INTO family_members(id,family_id,user_id,role,status,created_at) SELECT ?,id,?,'owner','active',? FROM families WHERE id=?").bind(crypto.randomUUID(),u.id,now,id)])}catch{return json({error:"Could not create the family."},409)}if(!await activeUser(env,u.id))return json({error:"Resolve your existing family request first."},409);return waitingResult(env,u,request);
   }
   return json({error:"Not found."},404);
  }
  if(path==="/api/auth/waiting"&&request.method==="GET"){const u=await waitingUser(request,env);return u?waitingResult(env,u,request):json({error:"Sign in again."},401)}
  if(path==="/api/auth/waiting/join"&&request.method==="POST"){if(!validOrigin(request,env))return json({error:"Invalid origin."},403);const u=await waitingUser(request,env);if(!u)return json({error:"Sign in again."},401);if(await activeUser(env,u.id))return waitingResult(env,u,request);const b=await readJson(request);return await claim(env,u,String(b.code||"").trim())?waitingResult(env,u,request):json({error:"Invalid, expired or used code, or email does not match."},400)}
  if(path==="/api/auth/waiting/logout"&&request.method==="POST"){if(!validOrigin(request,env))return json({error:"Invalid origin."},403);const t=cookieValue(request,waitingCookie);if(t){const waiting=await waitingUser(request,env),hash=await sha256(t);await env.DB.prepare("DELETE FROM app_settings WHERE key=?").bind(key("waiting",hash)).run();if(waiting)await revokeLiveAccess(env,{userId:waiting.id,waitingHash:hash});}return respond({ok:true},[clear(waitingCookie)])}
  if(path==="/api/auth/invite-preview"&&request.method==="POST"){
   if(!validOrigin(request,env))return json({error:"Invalid origin."},403);
   const b=await readJson(request),code=String(b.code||"").toLowerCase();if(!/^[a-f0-9]{32}$/.test(code))return json({error:"Invalid invitation."},400);
   const inv=await env.DB.prepare("SELECT f.name AS familyName,u.display_name AS inviter FROM invitations i JOIN families f ON f.id=i.family_id JOIN users u ON u.id=i.invited_by WHERE i.token_hash=? AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>?").bind(await sha256(code),new Date().toISOString()).first();
   return inv?json(inv):json({error:"Invitation expired or already used."},404);
  }
  if(path==="/api/auth/invitation-search"&&request.method==="POST"){
   const session=await getSession(request,env);
   if(!session||!["owner","family_admin"].includes(session.role)||!validOrigin(request,env))return json({error:"Unauthorized."},403);
   const b=await readJson(request),email=String(b.email||"").trim().toLowerCase();
   if(!validEmail(email)||email.length>254)return json({error:"Enter an exact email address."},400);
   const bucket=Math.floor(Date.now()/60000),k=key("invite.search",session.user_id+"."+bucket),now=new Date().toISOString();
   const count=await env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,updated_at) VALUES (?,'1','platform',?) ON CONFLICT(key) DO UPDATE SET value_json=CAST(value_json AS INTEGER)+1 WHERE CAST(value_json AS INTEGER)<10 RETURNING value_json").bind(k,now).first();
   if(!count)return json({error:"Too many searches. Try again in a minute."},429);
   await env.DB.prepare("DELETE FROM app_settings WHERE scope='platform' AND key GLOB ? AND updated_at<?").bind(key("invite.search",session.user_id+".")+"*",new Date(Date.now()-120000).toISOString()).run();
   const user=await env.DB.prepare("SELECT id,email,display_name FROM users WHERE email=? AND status='active'").bind(email).first();
   if(user?.id===session.user_id)return json({error:"You cannot invite yourself."},400);
   const member=user&&await env.DB.prepare("SELECT 1 AS found FROM family_members WHERE family_id=? AND user_id=? AND status<>'removed'").bind(session.family_id,user.id).first();
   const pending=await env.DB.prepare("SELECT 1 AS found FROM invitations WHERE family_id=? AND email=? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>?").bind(session.family_id,email,now).first();
   return json({registered:!!user,account:user?{email:user.email,displayName:user.display_name}:null,alreadyMember:!!member,pendingInvitation:!!pending});
  }
  if(path==="/api/auth/invitation-inbox"&&request.method==="GET"){
   const session=await getSession(request,env);if(!session)return json({error:"Sign in required."},401);
   const rows=await env.DB.prepare("SELECT i.id,i.role,i.expires_at AS expiresAt,f.name AS familyName,u.display_name AS inviter FROM invitations i JOIN families f ON f.id=i.family_id JOIN users u ON u.id=i.invited_by JOIN users recipient ON recipient.email=i.email WHERE recipient.id=? AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>? ORDER BY i.created_at DESC LIMIT 100").bind(session.user_id,new Date().toISOString()).all();
   return json({invitations:rows.results||[]});
  }
  if(path==="/api/auth/invitation-inbox"&&request.method==="POST"){
   const session=await getSession(request,env);if(!session||!validOrigin(request,env))return json({error:"Unauthorized."},403);
   const b=await readJson(request),now=new Date().toISOString();
   if(["start-recovery","recovery-status","cancel-recovery"].includes(b.action)){
    if(session.role!=="owner")
     return json({error:"Owner recovery unavailable."},403);
    if(b.action==="start-recovery"&&env.FAMILY_RECOVERY_ENABLED!=="true")return json({error:"Recovery is not enabled."},503);
    const id=String(b.id||"");
    if(b.action==="start-recovery"){
     const newJobId=crypto.randomUUID();
      const insert=env.DB.prepare("INSERT INTO family_recovery_jobs(id,invitation_id,user_id,source_family_id,target_family_id,expected_count,available_at,created_at,updated_at) SELECT ?,i.id,u.id,m.family_id,i.family_id,(SELECT COUNT(*) FROM family_media WHERE family_id=m.family_id),?,?,? FROM invitations i JOIN users u ON u.email=i.email JOIN family_members m ON m.user_id=u.id WHERE i.id=? AND u.id=? AND i.role<>'guest' AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>? AND m.role='owner' AND m.status='active' AND m.family_id<>i.family_id AND m.family_id=? AND NOT EXISTS(SELECT 1 FROM memory_delete_jobs d WHERE d.family_id=m.family_id) AND NOT EXISTS(SELECT 1 FROM family_members x WHERE x.family_id=m.family_id AND x.user_id<>u.id AND x.status<>'removed') AND NOT EXISTS(SELECT 1 FROM memory_upload_sessions x WHERE x.family_id=m.family_id AND x.status='pending') ON CONFLICT DO NOTHING").bind(newJobId,now,now,now,id,session.user_id,now,session.family_id);
      const archive=env.DB.prepare(
        "UPDATE family_recovery_jobs SET invitation_id='cancelled:'||?||':'||id||':'||invitation_id WHERE invitation_id=? AND user_id=? AND state='cancelled' AND switched_at IS NULL"
      ).bind(newJobId,id,session.user_id);
      const restore=env.DB.prepare(
        "UPDATE family_recovery_jobs SET invitation_id=? WHERE invitation_id='cancelled:'||?||':'||id||':'||? AND user_id=? AND state='cancelled' AND NOT EXISTS(SELECT 1 FROM family_recovery_jobs WHERE invitation_id=?)"
      ).bind(id,newJobId,id,session.user_id,id);
      const [,result]=await env.DB.batch([archive,insert,restore]);
     if (
       result.meta?.changes > 0 &&
       typeof runRecoveryPipeline === "function"
     ) {
       ctx.waitUntil(
         runRecoveryPipeline(env, {
           maxSteps: 3,
           maxDurationMs: 10000
         }).catch(() => {
           console.warn("Immediate recovery deferred to scheduler");
         })
       );
     }
    }
    if(b.action==="cancel-recovery")await env.DB.prepare("UPDATE family_recovery_jobs SET state='cancelled',lease_token=NULL,lease_until=NULL,updated_at=? WHERE invitation_id=? AND user_id=? AND id=? AND source_family_id=? AND switched_at IS NULL AND state IN ('pending','verifying','blocked','verified')").bind(now,id,session.user_id,String(b.jobId||''),session.family_id).run();
    const job=await env.DB.prepare("SELECT id,state,expected_count AS total,verified_count AS verified,failed_count AS failed,updated_at AS updatedAt,backup_stage AS backupStage,backup_completed_at AS backupCompletedAt,readback_completed_at AS readbackCompletedAt,switched_at AS switchedAt FROM family_recovery_jobs WHERE invitation_id=? AND user_id=? AND source_family_id=?").bind(id,session.user_id,session.family_id).first();
    if(!job)return json({error:"Recovery unavailable."},409);
    if (
      b.action === "recovery-status" &&
      env.FAMILY_RECOVERY_ENABLED === "true" &&
      !job.switchedAt &&
      ["pending","verifying","verified"].includes(job.state) &&
      !(job.backupCompletedAt && job.readbackCompletedAt) &&
      typeof runRecoveryPipeline === "function" &&
      typeof ctx?.waitUntil === "function"
    ) {
      ctx.waitUntil(
        runRecoveryPipeline(env, {
          maxSteps: 6,
          maxDurationMs: 20000
        }).catch(() => {
          console.warn("Recovery continuation deferred to scheduler");
        })
      );
    }

    return json({job,canSwitch:env.FAMILY_RECOVERY_ENABLED==="true"&&env.FAMILY_RECOVERY_SWITCH_ENABLED==="true"&&job.state==="verified"&&!!job.backupCompletedAt&&!!job.readbackCompletedAt&&!job.switchedAt,backupVerified:job.state==="verified"&&!!job.backupCompletedAt&&!!job.readbackCompletedAt});
   }
   if(b.action==="switch-recovery"){
    if(env.FAMILY_RECOVERY_ENABLED!=="true"||env.FAMILY_RECOVERY_SWITCH_ENABLED!=="true")return json({error:"Recovery switch is not enabled."},503);
    if(b.confirm!==true)return json({error:"Explicit switch confirmation required."},400);
    const source=await env.DB.prepare("SELECT id FROM family_recovery_jobs WHERE invitation_id=? AND user_id=? AND source_family_id=? AND id=? AND switched_at IS NULL").bind(String(b.id||""),session.user_id,session.family_id,String(b.jobId||"")).first();
    if(!source)return json({error:"Recovery switch unavailable."},409);
    try{
     const result=await switchRecoveredMembership(env,session.user_id,String(b.id||""),{
     jobId:String(b.jobId||""),
     sourceFamilyId:session.family_id
    });
     if(!result)return json({error:"Recovery switch unavailable."},409);
     // Membership has committed. Revoke old access first.

     try {
      await cleanupRecoverySessions(env,String(b.jobId||""));
     } catch { console.warn("Recovery session cleanup deferred"); }
     try {
      await revokeLiveAccess(env,{
       userId:session.user_id,
       familyId:session.family_id,
       strict:true
      });
     } catch { console.warn("Recovery live revocation deferred"); }
      try {
       await isolateRecoveryDrive(env,String(b.jobId||""));
      } catch {
       console.warn("Recovery Drive isolation deferred");
      }

     try {
      const token=await createSession(env.DB,session.user_id,result.familyId);
      return respond({ok:true,...result,reauthRequired:false},[sessionCookie(token)]);
     } catch {
      return respond({ok:true,...result,reauthRequired:true},[]);
     }
    }catch{return json({error:"Recovery switch could not be validated."},409);}
   }
   if(b.action==="metadata-page"){
    const inv=await env.DB.prepare("SELECT i.family_id FROM invitations i JOIN users u ON u.email=i.email WHERE i.id=? AND u.id=? AND i.role<>'guest' AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>?").bind(String(b.id||""),session.user_id,now).first();
    if(!inv)return json({error:"Invitation unavailable."},409);
    const primary=await env.DB.prepare("SELECT family_id FROM family_members WHERE user_id=? AND role='owner' AND status='active' AND family_id<>?").bind(session.user_id,inv.family_id).first();
    if(!primary)return json({error:"Owner recovery unavailable."},409);
    const other=await env.DB.prepare("SELECT 1 AS found FROM family_members WHERE family_id=? AND user_id<>? AND status<>'removed' LIMIT 1").bind(primary.family_id,session.user_id).first();
    if(other)return json({error:"Ownership transfer required."},409);
    const cursor=String(b.cursor||"");if(cursor.length>128||!["albums","media"].includes(b.kind))return json({error:"Invalid page."},400);
    const sql=b.kind==="albums"?"SELECT id,name,moment_date,about_notes,book_style,drive_folder_id,drive_account_id FROM family_memory_albums WHERE family_id=? AND id>? ORDER BY id LIMIT 101":"SELECT id,album_id,drive_file_id,file_name,mime_type,caption,story,photo_date,created_at FROM family_media WHERE family_id=? AND id>? ORDER BY id LIMIT 101";
    const rows=(await env.DB.prepare(sql).bind(primary.family_id,cursor).all()).results||[];
    return json({kind:b.kind,items:rows.slice(0,100),nextCursor:rows.length>100?rows[99].id:null,backupVerified:false,canSwitch:false});
   }
   if(b.action==="verify-drive"){
    const inv=await env.DB.prepare("SELECT i.family_id FROM invitations i JOIN users u ON u.email=i.email WHERE i.id=? AND u.id=? AND i.role<>'guest' AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>?").bind(String(b.id||""),session.user_id,now).first();
    if(!inv)return json({error:"Invitation unavailable."},409);
    const primary=await env.DB.prepare("SELECT family_id FROM family_members WHERE user_id=? AND role='owner' AND status='active' AND family_id<>?").bind(session.user_id,inv.family_id).first();
    if(!primary)return json({error:"Owner recovery unavailable."},409);
    const blocked=await env.DB.prepare("SELECT 1 AS found FROM family_members WHERE family_id=? AND user_id<>? AND status<>'removed' UNION ALL SELECT 1 FROM memory_upload_sessions WHERE family_id=? AND status='pending' LIMIT 1").bind(primary.family_id,session.user_id,primary.family_id).first();
    if(blocked)return json({error:"Resolve other memberships or pending uploads first."},409);
    const cursor=String(b.cursor||"");if(cursor.length>128)return json({error:"Invalid cursor."},400);
    if(typeof verifyRecoveryDrivePage!=="function")return json({error:"Verification unavailable."},503);
    const result=await verifyRecoveryDrivePage(env,primary.family_id,cursor);
    return json({...result,backupVerified:false,canSwitch:false});
   }
   if(b.action==="inspect"){
    const inv=await env.DB.prepare("SELECT i.id,i.family_id,i.role,f.name AS familyName FROM invitations i JOIN families f ON f.id=i.family_id JOIN users u ON u.email=i.email WHERE i.id=? AND u.id=? AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>?").bind(String(b.id||""),session.user_id,now).first();
    if(!inv)return json({error:"Invitation unavailable."},409);
    const primary=await env.DB.prepare("SELECT m.family_id,m.role,f.name AS familyName FROM family_members m JOIN families f ON f.id=m.family_id WHERE m.user_id=? AND m.status IN ('active','suspended') AND m.role<>'guest' AND m.family_id<>? LIMIT 1").bind(session.user_id,inv.family_id).first();
    const recoveryRequired=inv.role!=="guest"&&!!primary;
    let recovery=null;
    if(recoveryRequired){
     const members=await env.DB.prepare("SELECT COUNT(*) AS total FROM family_members WHERE family_id=? AND user_id<>? AND status<>'removed'").bind(primary.family_id,session.user_id).first();
     recovery={otherMembers:Number(members?.total||0),ownershipTransferRequired:primary.role==="owner"&&Number(members?.total||0)>0,backupVerificationRequired:primary.role==="owner",destructiveActionsAllowed:false};
     if(primary.role==="owner"&&!recovery.ownershipTransferRequired){
      const [media,albums,uploads,drive,secondary]=await Promise.all([
       env.DB.prepare("SELECT COUNT(*) AS total FROM family_media WHERE family_id=?").bind(primary.family_id).first(),
       env.DB.prepare("SELECT COUNT(*) AS total FROM family_memory_albums WHERE family_id=?").bind(primary.family_id).first(),
       env.DB.prepare("SELECT COUNT(*) AS total FROM memory_upload_sessions WHERE family_id=? AND status='pending'").bind(primary.family_id).first(),
       env.DB.prepare("SELECT root_folder_id FROM family_drive_connections WHERE family_id=?").bind(primary.family_id).first(),
       env.DB.prepare("SELECT root_folder_id FROM family_drive_accounts WHERE family_id=?").bind(primary.family_id).all()
      ]);
      recovery.mediaCount=Number(media?.total||0);recovery.albumCount=Number(albums?.total||0);recovery.pendingUploads=Number(uploads?.total||0);
      recovery.driveFolders=[...new Set([drive?.root_folder_id,...(secondary.results||[]).map(x=>x.root_folder_id)].filter(x=>typeof x==="string"&&/^[A-Za-z0-9_-]+$/.test(x)))].map(id=>"https://drive.google.com/drive/folders/"+id);
      recovery.backupVerified=false;
      recovery.enabled=env.FAMILY_RECOVERY_ENABLED==="true";
      recovery.job=await env.DB.prepare("SELECT id,state,expected_count AS total,verified_count AS verified,failed_count AS failed,updated_at AS updatedAt,backup_stage AS backupStage,backup_completed_at AS backupCompletedAt,readback_completed_at AS readbackCompletedAt,switched_at AS switchedAt FROM family_recovery_jobs WHERE invitation_id=? AND user_id=? AND source_family_id=?").bind(inv.id,session.user_id,primary.family_id).first();
      recovery.backupVerified=Boolean(
       recovery.job?.state==="verified"&&
       recovery.job.backupCompletedAt&&
       recovery.job.readbackCompletedAt
      );
     }
    }
    const canSwitch=Boolean(
     recoveryRequired&&
     primary?.role==="owner"&&
     primary.family_id===session.family_id&&
     recovery?.enabled&&
     env.FAMILY_RECOVERY_SWITCH_ENABLED==="true"&&
     !recovery.ownershipTransferRequired&&
     !recovery.pendingUploads&&
     recovery.backupVerified&&
     !recovery.job?.switchedAt
    );
    return json({invitation:inv,recoveryRequired,currentFamily:recoveryRequired?primary:null,recovery,canSwitch});
   }
   if(b.action==="accept"){
    const inv=await env.DB.prepare("SELECT i.id,i.family_id,i.role FROM invitations i JOIN users u ON u.email=i.email WHERE i.id=? AND u.id=? AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>?").bind(String(b.id||""),session.user_id,now).first();
    if(!inv)return json({error:"Invitation unavailable."},409);
    if(inv.role!=="guest"){
     const primary=await env.DB.prepare("SELECT family_id FROM family_members WHERE user_id=? AND status IN ('active','suspended') AND role<>'guest' LIMIT 1").bind(session.user_id).first();
     if(primary)return json({error:"Primary membership acceptance requires recovery validation.",recoveryRequired:true},409);
    }
    const profile=await env.DB.prepare("SELECT 1 AS found FROM family_profile_claims WHERE invitation_id=?").bind(inv.id).first();
    if(profile)return json({error:"Profile-linked invitation requires additional validation."},409);
    const existing=await env.DB.prepare("SELECT role,status FROM family_members WHERE family_id=? AND user_id=?").bind(inv.family_id,session.user_id).first();
    if(existing&&existing.status!=="removed")return json({error:"Membership already exists."},409);
    const results=await env.DB.batch([
     env.DB.prepare("INSERT INTO family_members(id,family_id,user_id,role,status,created_at) SELECT ?,i.family_id,?,i.role,'active',? FROM invitations i JOIN users u ON u.email=i.email WHERE i.id=? AND u.id=? AND (i.role='guest' OR NOT EXISTS(SELECT 1 FROM family_members p WHERE p.user_id=u.id AND p.status IN ('active','suspended') AND p.role<>'guest')) AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>? AND NOT EXISTS(SELECT 1 FROM family_profile_claims WHERE invitation_id=i.id) ON CONFLICT(family_id,user_id) DO UPDATE SET role=excluded.role,status='active' WHERE family_members.status='removed'").bind(crypto.randomUUID(),session.user_id,now,inv.id,session.user_id,now),
     env.DB.prepare("UPDATE invitations SET accepted_at=? WHERE id=? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>? AND changes()=1 AND EXISTS(SELECT 1 FROM family_members WHERE family_id=? AND user_id=? AND role=? AND status='active')").bind(now,inv.id,now,inv.family_id,session.user_id,inv.role)
    ]);
    if(!results[1]?.meta?.changes)return json({error:"Invitation unavailable."},409);
    return json({ok:true,familyId:inv.family_id,role:inv.role});
   }
   if(b.action!=="decline")return json({error:"Unsupported action."},400);
   const result=await env.DB.prepare("UPDATE invitations SET revoked_at=? WHERE id=? AND email=(SELECT email FROM users WHERE id=?) AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>?").bind(now,String(b.id||""),session.user_id,now).run();
   if(!result.meta?.changes)return json({error:"Invitation unavailable."},409);
   return json({ok:true});
  }
  if(path==="/api/auth/invitations"||path==="/api/auth/members"){
   const session=await getSession(request,env);if(!session||!["owner","family_admin"].includes(session.role))return json({error:"Unauthorized."},403);
   const roles=session.role==="owner"?["family_admin","parent","child","guest"]:["parent","child","guest"];
   const now=new Date().toISOString();
   if(request.method==="GET"){
    const rows=await env.DB.prepare("SELECT m.id,m.user_id AS userId,u.display_name AS name,u.email,m.role,m.status FROM family_members m JOIN users u ON u.id=m.user_id WHERE m.family_id=? ORDER BY m.created_at").bind(session.family_id).all();
    const members=rows.results||[]; for(const m of members){const rel=await lookup(env,key("relationship",session.family_id+"."+m.userId));m.relationship=rel?.label||"";m.parentId=rel?.parentId||"";const p=await lookup(env,key("permissions",session.family_id+"."+m.userId));m.restrictions=Array.isArray(p?.denied)?p.denied:[];}
    if(path.endsWith("/members"))return json({members});
    const inv=await env.DB.prepare("SELECT id,email,role,created_at AS createdAt,expires_at AS expiresAt,accepted_at AS acceptedAt,revoked_at AS revokedAt FROM invitations WHERE family_id=? ORDER BY created_at DESC LIMIT 100").bind(session.family_id).all();
    return json({requests:members.filter(m=>m.status==="invited"),invitations:(inv.results||[]).map(i=>({...i,status:i.revokedAt?"revoked":i.acceptedAt?(members.find(m=>m.email===i.email)?.status==="active"?"accepted":members.find(m=>m.email===i.email)?.status==="removed"?"declined":"pending"):i.expiresAt<=now?"expired":"invited"}))});
   }
   if(!validOrigin(request,env))return json({error:"Invalid origin."},403);
   const b=await readJson(request);
   if(path.endsWith("/members")||request.method==="PATCH"&&["active","removed"].includes(b.status)){
    if(request.method!=="PATCH")return json({error:"Method not allowed."},405);
    const m=await env.DB.prepare("SELECT id,user_id,role,status FROM family_members WHERE id=? AND family_id=?").bind(String(b.id),session.family_id).first();
    if(!m||m.user_id===session.user_id||!roles.includes(m.role))return json({error:"Member cannot be managed."},403);
    if(b.restrictions!==undefined){
     if(session.role!=="owner"||m.status!=="active"||!["parent","child"].includes(m.role)||!Array.isArray(b.restrictions)||b.restrictions.some(x=>!["calendarWrite","kitchenWrite","hubPost","memoryUpload"].includes(x)))return json({error:"Invalid permission change."},403);
     const k=key("permissions",session.family_id+"."+m.user_id);
     await env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,updated_at) VALUES (?,?,'platform',?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at").bind(k,JSON.stringify({denied:[...new Set(b.restrictions)]}),now).run();return json({ok:true});
    }
    if(b.relationship!==undefined||b.parentId!==undefined){
     if(m.status!=="active"||b.role!==undefined||b.status!==undefined)return json({error:"Update relationship separately."},400);
     const k=key("relationship",session.family_id+"."+m.user_id),previous=await lookup(env,k)||{};
     const label=b.relationship===undefined?(previous.label||""):b.relationship,parentId=b.parentId===undefined?(previous.parentId||""):b.parentId;
     if(typeof label!=="string"||label.length>100||typeof parentId!=="string"||parentId===m.user_id)return json({error:"Invalid relationship."},400);
     if(parentId){const rows=await env.DB.prepare("SELECT user_id FROM family_members WHERE family_id=? AND status='active' AND role<>'guest'").bind(session.family_id).all();const valid=new Set((rows.results||[]).map(x=>x.user_id));const seen=new Set([m.user_id]);let p=parentId;while(p){if(!valid.has(p)||seen.has(p))return json({error:"Choose a valid parent without forming a cycle."},400);seen.add(p);p=(await lookup(env,key("relationship",session.family_id+"."+p)))?.parentId||"";}}
     await env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,updated_at) VALUES (?,?,'platform',?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at").bind(k,JSON.stringify({label:label.trim(),parentId}),now).run();return json({ok:true});
    }
    if(b.role!==undefined&&(!roles.includes(b.role)||!(m.status==="active"||m.status==="invited"&&b.status==="active")))return json({error:"Invalid role."},400);
    if(b.status!==undefined&&(!["active","suspended","removed"].includes(b.status)||m.status==="removed"||m.status==="invited"&&b.status==="suspended"))return json({error:"Invalid status."},400);
    if(path.endsWith("/invitations")&&m.status!=="invited")return json({error:"Request already resolved."},409);
    let profileClaim=null;
    if(m.status==="invited"&&b.status==="active"){profileClaim=await env.DB.prepare("SELECT p.id,p.user_id FROM family_profile_claims c JOIN invitations i ON i.id=c.invitation_id JOIN users u ON u.email=i.email JOIN family_persons p ON p.family_id=c.family_id AND p.id=c.person_id WHERE c.family_id=? AND u.id=? AND i.accepted_at IS NOT NULL AND i.revoked_at IS NULL ORDER BY i.accepted_at DESC LIMIT 1").bind(session.family_id,m.user_id).first();if(profileClaim&&(profileClaim.user_id&&profileClaim.user_id!==m.user_id||await env.DB.prepare("SELECT id FROM family_persons WHERE family_id=? AND user_id=? AND id<>?").bind(session.family_id,m.user_id,profileClaim.id).first()))return json({error:"Profile already linked or conflicting profile exists."},409);}
    const membershipChange=await env.DB.batch([env.DB.prepare("UPDATE family_members SET role=?,status=? WHERE id=? AND family_id=? AND role=? AND status=? AND (? IS NULL OR EXISTS(SELECT 1 FROM family_persons p WHERE p.family_id=family_members.family_id AND p.id=? AND (p.user_id IS NULL OR p.user_id=family_members.user_id))) AND (?<>\'active\' OR ?=\'guest\' OR NOT EXISTS(SELECT 1 FROM family_members other WHERE other.user_id=family_members.user_id AND other.id<>family_members.id AND other.role<>\'guest\' AND other.status IN (\'active\',\'suspended\')))").bind(b.role||m.role,b.status||m.status,m.id,session.family_id,m.role,m.status,profileClaim?.id||null,profileClaim?.id||null,b.status||m.status,b.role||m.role),...(b.status==="removed"||m.status==="invited"&&b.status==="active"||b.role!==undefined&&b.role!==m.role?[env.DB.prepare("DELETE FROM family_guest_permissions WHERE family_id=? AND user_id=? AND changes()=1").bind(session.family_id,m.user_id)]:[]),env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND family_id=? AND EXISTS(SELECT 1 FROM family_members WHERE id=? AND status<>'active')").bind(m.user_id,session.family_id,m.id),...(profileClaim?[env.DB.prepare("UPDATE family_persons SET user_id=?,updated_at=? WHERE family_id=? AND id=? AND user_id IS NULL AND EXISTS(SELECT 1 FROM family_members WHERE id=? AND status=\'active\')").bind(m.user_id,now,session.family_id,profileClaim.id,m.id)]:[])]);
    if(!membershipChange[0].meta?.changes)return json({error:"Membership changed or another primary family exists."},409);
    if(b.status==="removed"||b.status==="suspended"||(b.role!==undefined&&b.role!==m.role))await revokeLiveAccess(env,{userId:m.user_id,familyId:session.family_id});
    if(m.status==="invited"&&["active","removed"].includes(b.status)){await store(env,key("notification",m.user_id+"."+crypto.randomUUID()),{type:b.status==="active"?"join_approved":"join_declined",familyId:session.family_id,familyName:session.family_name,createdAt:now,read:false}).run();ctx.waitUntil(notifyInboxes(env,[m.user_id]));admins(env,session.family_id);}
    return json({ok:true});
   }
   if(request.method==="POST"||request.method==="PATCH"&&["renew","revoke"].includes(b.action)){
    let email=String(b.email||"").trim().toLowerCase(),role=String(b.role||"");
    if(request.method==="PATCH"){
     const old=await env.DB.prepare("SELECT id,email,role,accepted_at,revoked_at FROM invitations WHERE id=? AND family_id=?").bind(String(b.id),session.family_id).first();
     if(!old||old.accepted_at||!roles.includes(old.role))return json({error:"Invitation cannot be changed."},403);
     email=old.email;role=old.role;
     if(b.action==="revoke"){await env.DB.prepare("UPDATE invitations SET revoked_at=? WHERE id=? AND family_id=? AND accepted_at IS NULL").bind(now,old.id,session.family_id).run();return json({ok:true});}
    }
    if(!validEmail(email)||!roles.includes(role))return json({error:"Valid email and role required."},400);
    if(await env.DB.prepare("SELECT 1 AS found FROM users WHERE id=? AND email=?").bind(session.user_id,email).first())return json({error:"You cannot invite yourself."},400);
    if(request.method==="POST"&&await env.DB.prepare("SELECT 1 AS found FROM invitations WHERE family_id=? AND email=? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>?").bind(session.family_id,email,now).first())return json({error:"An active invitation already exists. Use the existing invitation or renew it."},409);

    const existing=await env.DB.prepare("SELECT m.status FROM family_members m JOIN users u ON u.id=m.user_id WHERE m.family_id=? AND u.email=?").bind(session.family_id,email).first();
    if(existing&&existing.status!=="removed")return json({error:"This person already belongs to the family or has a pending request."},409);
    let personId=String(b.personId||"");if(request.method==="PATCH"){const prior=await env.DB.prepare("SELECT person_id FROM family_profile_claims WHERE invitation_id=? AND family_id=?").bind(String(b.id),session.family_id).first();personId=prior?.person_id||""}
    if(personId&&!await env.DB.prepare("SELECT id FROM family_persons WHERE id=? AND family_id=? AND user_id IS NULL").bind(personId,session.family_id).first())return json({error:"Managed profile unavailable."},409);
    let newProfile=null;
    if(request.method==="POST"&&b.newPerson!==undefined){
     if(personId)return json({error:"Choose an existing profile or create a new one, not both."},400);
     const previous=await env.DB.prepare("SELECT p.id FROM family_profile_claims c JOIN invitations i ON i.id=c.invitation_id AND i.family_id=c.family_id JOIN family_persons p ON p.id=c.person_id AND p.family_id=c.family_id WHERE c.family_id=? AND i.email=? AND p.user_id IS NULL LIMIT 1").bind(session.family_id,email).first();
     if(previous)return json({error:"An unlinked profile already exists for this email. Choose the existing profile instead."},409);
     newProfile=await prepareManagedPerson(env.DB,session.family_id,b.newPerson,now);
     if(newProfile.error)return json({error:newProfile.error},newProfile.status);
     personId=newProfile.id;
    }

    const invitationId=crypto.randomUUID(),code=toHex(randomBytes(16)),expiresAt=new Date(Date.now()+7*86400000).toISOString();
    await env.DB.batch([...(newProfile?.statements||[]),env.DB.prepare("UPDATE invitations SET revoked_at=? WHERE family_id=? AND email=? AND accepted_at IS NULL AND revoked_at IS NULL AND role IN ("+roles.map(()=>"?").join(",")+")").bind(now,session.family_id,email,...roles),env.DB.prepare("INSERT INTO invitations(id,family_id,email,role,token_hash,invited_by,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?)").bind(invitationId,session.family_id,email,role,await sha256(code),session.user_id,expiresAt,now),...(personId?[env.DB.prepare("INSERT INTO family_profile_claims(invitation_id,family_id,person_id) VALUES(?,?,?)").bind(invitationId,session.family_id,personId)]:[])]);
    let delivery="share";
    try{
     const account=await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first();
     if(account){
      await store(env,key("notification",account.id+"."+invitationId),{type:"family_invitation",invitationId,familyId:session.family_id,familyName:session.family_name,role,expiresAt,createdAt:now,read:false}).run();
      ctx.waitUntil(notifyInboxes(env,[account.id]).catch(()=>{}));delivery="in_app";
     }else if(queueInvitationEmail&&env.EMAIL_GATEWAY_ENABLED==="true"){
      await queueInvitationEmail(env,{invitationId,email,code,expiresAt,familyName:session.family_name});delivery="queued";
     }
    }catch{console.warn("Invitation delivery deferred; share link remains available");}
    return json({code,expiresAt,expiresInDays:7,delivery},201);
   }
   return json({error:"Method not allowed."},405);
  }
  if(path==="/api/auth/register"&&request.method==="POST"){
   if(!validOrigin(request,env))return json({error:"Invalid request origin."},403);
   const body=await readJson(request);return makeWaiting(env,{...body,mode:body.mode==="join"?"join":"wait"},null);
  }
  if(path==="/api/auth/google/status"&&request.method==="GET"){
   const session=await getSession(request,env);if(!session)return json({error:"Unauthorized."},401);
   const identity=await env.DB.prepare("SELECT 1 AS linked FROM app_settings WHERE scope='platform' AND key GLOB 'auth.google.identity.*' AND CASE WHEN json_valid(value_json) THEN json_extract(value_json,'$.userId') END=? LIMIT 1").bind(session.user_id).first();
   return respond({linked:!!identity},[]);
  }
  if(path==="/api/auth/google/start"&&request.method==="GET"){
   const c=credentials(env);if(!c.id||!c.secret)return error("google_setup");
   let linkSession=null;if(url.searchParams.get("mode")==="link"){const session=await getSession(request,env);if(!session||!await env.DB.prepare("SELECT id FROM sessions WHERE id=? AND user_id=? AND created_at>?").bind(session.session_id,session.user_id,new Date(Date.now()-15*60000).toISOString()).first())return error("google_link_relogin");linkSession={id:session.session_id,userId:session.user_id,email:session.email.toLowerCase()};}
   const state=toHex(randomBytes(32)),verifier=toHex(randomBytes(48)),digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier)),challenge=btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
   const stateId=await sha256(state);await env.DB.prepare("DELETE FROM app_settings WHERE scope='platform' AND (key LIKE 'auth.google.state.%' OR key LIKE 'auth.google.pending.%') AND updated_at<?").bind(new Date(Date.now()-15*60000).toISOString()).run();
   await store(env,key("google.state",stateId),{verifier,linkSession,expires:Date.now()+600000}).run();
   const params=new URLSearchParams({client_id:c.id,redirect_uri:cb(request),response_type:"code",scope:"openid email profile",state,code_challenge:challenge,code_challenge_method:"S256",prompt:"select_account"});
   return redirect("https://accounts.google.com/o/oauth2/v2/auth?"+params.toString(),[cookie(stateCookie,state)]);
  }
  if(path==="/api/auth/google/callback"&&request.method==="GET"){
   const state=url.searchParams.get("state"),code=url.searchParams.get("code"),c=credentials(env);if(!state||state!==cookieValue(request,stateCookie)||!code||!c.id||!c.secret)return error("google_cancelled");
   const stored=await consume(env,key("google.state",await sha256(state)));if(!stored)return error("google_expired");
   const tokenResponse=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:c.id,client_secret:c.secret,code,redirect_uri:cb(request),grant_type:"authorization_code",code_verifier:stored.verifier})});if(!tokenResponse.ok)return error("google_token");
   const tokens=await tokenResponse.json();if(!tokens.access_token)return error("google_token");
   const profileResponse=await fetch("https://openidconnect.googleapis.com/v1/userinfo",{headers:{Authorization:"Bearer "+tokens.access_token}});if(!profileResponse.ok)return error("google_profile");
   const p=await profileResponse.json();if(p.email_verified!==true||typeof p.sub!=="string"||!p.sub||p.sub.length>255||!validEmail(p.email))return error("google_unverified");
   if(stored.linkSession){
    const target=stored.linkSession;if(p.email.toLowerCase()!==target.email)return error("google_link_email_mismatch");
    const identity=await lookup(env,key("google.identity",p.sub));if(identity&&identity.userId!==target.userId)return error("google_link_conflict");
    const pending=toHex(randomBytes(32));await store(env,key("google.pending",await sha256(pending)),{sub:p.sub,email:target.email,name:String(p.name||"").slice(0,100),linkUserId:target.userId,linkSessionId:target.id,expires:Date.now()+600000}).run();
    return redirect("/?auth=google_link_session#loginPage",[clear(stateCookie),cookie(pendingCookie,pending)]);
   }
   const linked=await lookup(env,key("google.identity",p.sub));if(linked){const user=await activeUser(env,linked.userId);if(!user){const w=await env.DB.prepare("SELECT id FROM users WHERE id=? AND status='active' AND NOT EXISTS (SELECT 1 FROM family_members WHERE user_id=users.id AND status='active')").bind(linked.userId).first();if(!w||!await lookup(env,key("standalone",w.id)))return error("google_disabled");return redirect("/?auth=waiting#loginPage",[await waitingSession(env,w.id),clear(stateCookie),clear(pendingCookie)])}const token=await createSession(env.DB,user.id,user.family_id);return redirect("/",[sessionCookie(token),clear(stateCookie),clear(pendingCookie)])}
   const existing=await env.DB.prepare("SELECT id,status FROM users WHERE email=?").bind(p.email.toLowerCase()).first();if(existing&&existing.status!=="active")return error("google_disabled");
   const pending=toHex(randomBytes(32));await store(env,key("google.pending",await sha256(pending)),{sub:p.sub,email:p.email.toLowerCase(),name:String(p.name||"").slice(0,100),linkUserId:existing?.id||null,expires:Date.now()+600000}).run();
   return redirect("/?auth="+(existing?"google_link":"google_register")+"#loginPage",[clear(stateCookie),cookie(pendingCookie,pending)]);
  }
  if(path==="/api/auth/google/pending"&&request.method==="GET"){const p=cookieValue(request,pendingCookie);if(!p)return json({error:"Google registration expired."},401);const v=await lookup(env,key("google.pending",await sha256(p)));return v&&v.expires>Date.now()?json({email:v.email,name:v.name}):json({error:"Google registration expired."},401)}
  if(path==="/api/auth/google/link-session"&&request.method==="POST"){
   if(!validOrigin(request,env))return json({error:"Invalid request origin."},403);
   const session=await getSession(request,env),pending=cookieValue(request,pendingCookie);
   if(!session||!pending||pending.length!==64)return json({error:"Sign in again before linking Google."},401);
   const k=key("google.pending",await sha256(pending)),v=await lookup(env,k);
   if(!v?.linkSessionId||v.expires<=Date.now()||v.linkSessionId!==session.session_id||v.linkUserId!==session.user_id||v.email!==session.email.toLowerCase())return json({error:"Google linking session does not match. Sign in again."},403);
   if(!await env.DB.prepare("SELECT id FROM sessions WHERE id=? AND user_id=? AND created_at>?").bind(session.session_id,session.user_id,new Date(Date.now()-15*60000).toISOString()).first())return json({error:"For security, sign out and sign in again before linking Google."},401);
   if(!await consume(env,k))return json({error:"Google linking expired. Try again."},401);
   const identity=await lookup(env,key("google.identity",v.sub));if(identity&&identity.userId!==session.user_id)return respond({error:"Google identity is linked to another account."},[clear(pendingCookie)],409);
   if(!identity){try{await env.DB.batch([store(env,key("google.identity",v.sub),{userId:session.user_id}),env.DB.prepare("INSERT INTO audit_logs(id,actor_user_id,action,target_type,target_id,metadata_json,created_at) VALUES(?,?,'google_identity_linked','user',?,?,?)").bind(crypto.randomUUID(),session.user_id,session.user_id,JSON.stringify({method:"recent_authenticated_session"}),new Date().toISOString())]);}catch{return respond({error:"Google identity could not be linked. Try again."},[clear(pendingCookie)],409)}}
   return respond({ok:true},[clear(pendingCookie)]);
  }
  if(path==="/api/auth/google/link"&&request.method==="POST"){
   if(!validOrigin(request,env))return json({error:"Invalid request origin."},403);
   const pending=cookieValue(request,pendingCookie);if(!pending||pending.length!==64)return json({error:"Google sign-in expired. Try again."},401);
   const body=await readJson(request),password=String(body.password||"");if(!password||password.length>128)return json({error:"Enter your existing Joyfulnest password."},400);
   // One password attempt per verified OAuth transaction; never accept a client-selected account ID.
   const v=await consume(env,key("google.pending",await sha256(pending)));
   if(!v?.linkUserId||v.linkSessionId)return json({error:"Google linking expired. Start Google sign-in again."},401);
   const account=await env.DB.prepare("SELECT id,password_hash,password_salt FROM users WHERE id=? AND email=? AND status='active'").bind(v.linkUserId,v.email).first();
   const candidate=await passwordHash(password,account?.password_salt||"00000000000000000000000000000000");
   if(!account||!safeEqual(candidate,account.password_hash))return respond({error:"Incorrect password. Start Google sign-in again."},[clear(pendingCookie)],401);
   const active=await activeUser(env,account.id);
   if(!active&&!await lookup(env,key("standalone",account.id)))return respond({error:"This account is not active."},[clear(pendingCookie)],403);
   try{await env.DB.batch([store(env,key("google.identity",v.sub),{userId:account.id}),env.DB.prepare("INSERT INTO audit_logs(id,actor_user_id,action,target_type,target_id,metadata_json,created_at) VALUES(?,?,'google_identity_linked','user',?,?,?)").bind(crypto.randomUUID(),account.id,account.id,JSON.stringify({method:"existing_password"}),new Date().toISOString())]);}
   catch{return respond({error:"Google identity is already linked or could not be saved. Sign in again."},[clear(pendingCookie)],409);}
   if(active)return respond({ok:true,user:userShape(active)},[sessionCookie(await createSession(env.DB,account.id,active.family_id)),clear(pendingCookie)]);
   return respond({ok:true,waiting:true},[await waitingSession(env,account.id),clear(pendingCookie)]);
  }
  if(path==="/api/auth/google/register"&&request.method==="POST"){if(!validOrigin(request,env))return json({error:"Invalid request origin."},403);const p=cookieValue(request,pendingCookie);if(!p)return json({error:"Google registration expired."},401);const body=await readJson(request);const k=key("google.pending",await sha256(p)),v=await lookup(env,k);if(!v||v.expires<=Date.now()||v.linkUserId)return json({error:"Google registration expired or existing account requires linking."},401);const result=await makeWaiting(env,{...body,mode:body.mode==="join"?"join":"wait"},v);if(result.ok)await consume(env,k);return result}
  return null;
 }
}
