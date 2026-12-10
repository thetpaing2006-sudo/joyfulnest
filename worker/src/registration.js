// Account registration and Google identity are separate from Google Drive authorization.
export function registrationHandlers({json,readJson,validOrigin,validEmail,randomBytes,toHex,sha256,passwordHash,createSession,sessionCookie,cookieValue,getSession}){
 const stateCookie="jn_google_state",pendingCookie="jn_google_pending";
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
 async function activeUser(env,id){return env.DB.prepare("SELECT u.id,u.email,u.display_name,fm.family_id,fm.role,f.name AS family_name FROM users u JOIN family_members fm ON fm.user_id=u.id JOIN families f ON f.id=fm.family_id WHERE u.id=? AND u.status='active' AND fm.status='active' ORDER BY CASE fm.role WHEN 'owner' THEN 0 ELSE 1 END LIMIT 1").bind(id).first()}
 const userShape=u=>({id:u.id,email:u.email,displayName:u.display_name,familyId:u.family_id,familyName:u.family_name,role:u.role});
 async function makeFamily(env,body,google){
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
  if(path==="/api/auth/register"&&request.method==="POST"){
   if(!validOrigin(request,env))return json({error:"Invalid request origin."},403);
   const body=await readJson(request);return makeFamily(env,body,null);
  }
  if(path==="/api/auth/google/start"&&request.method==="GET"){
   const c=credentials(env);if(!c.id||!c.secret)return error("google_setup");
   const state=toHex(randomBytes(32)),verifier=toHex(randomBytes(48)),digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier)),challenge=btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
   const stateId=await sha256(state);await env.DB.prepare("DELETE FROM app_settings WHERE scope='platform' AND (key LIKE 'auth.google.state.%' OR key LIKE 'auth.google.pending.%') AND updated_at<?").bind(new Date(Date.now()-15*60000).toISOString()).run();
   await store(env,key("google.state",stateId),{verifier,expires:Date.now()+600000}).run();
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
   const linked=await lookup(env,key("google.identity",p.sub));if(linked){const user=await activeUser(env,linked.userId);if(!user)return error("google_disabled");const token=await createSession(env.DB,user.id,user.family_id);return redirect("/",[sessionCookie(token),clear(stateCookie),clear(pendingCookie)])}
   if(await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(p.email.toLowerCase()).first())return error("google_existing");
   const pending=toHex(randomBytes(32));await store(env,key("google.pending",await sha256(pending)),{sub:p.sub,email:p.email.toLowerCase(),name:String(p.name||"").slice(0,100),expires:Date.now()+600000}).run();
   return redirect("/?auth=google_register#loginPage",[clear(stateCookie),cookie(pendingCookie,pending)]);
  }
  if(path==="/api/auth/google/pending"&&request.method==="GET"){const p=cookieValue(request,pendingCookie);if(!p)return json({error:"Google registration expired."},401);const v=await lookup(env,key("google.pending",await sha256(p)));return v&&v.expires>Date.now()?json({email:v.email,name:v.name}):json({error:"Google registration expired."},401)}
  if(path==="/api/auth/google/register"&&request.method==="POST"){if(!validOrigin(request,env))return json({error:"Invalid request origin."},403);const p=cookieValue(request,pendingCookie);if(!p)return json({error:"Google registration expired."},401);const body=await readJson(request);const k=key("google.pending",await sha256(p)),v=await lookup(env,k);if(!v||v.expires<=Date.now())return json({error:"Google registration expired."},401);const result=await makeFamily(env,body,v);if(result.ok)await consume(env,k);return result}
  return null;
 }
}
